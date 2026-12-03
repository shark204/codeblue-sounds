import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";

/**
 * XPay Callback / Webhook Receiver (Egypt Cards, Meeza, Fawry, Wallets & 15 International Currencies)
 * Set XPAY_WEBHOOK_SECRET in Vercel and pass it via header `x-xpay-secret` or query `?secret=...`.
 */
export async function POST(req: NextRequest) {
  const secret = process.env.XPAY_WEBHOOK_SECRET;
  const provided =
    req.headers.get("x-xpay-secret") ||
    req.nextUrl.searchParams.get("secret") ||
    "";
  if (secret && provided !== secret) {
    return NextResponse.json({ ok: false, error: "Unauthorized XPay webhook" }, { status: 401 });
  }

  const admin = getSupabaseAdmin();
  if (!admin) {
    return NextResponse.json({ ok: false, error: "Supabase admin key not configured" }, { status: 500 });
  }

  try {
    const body = await req.json();
    const txStatus = String(body?.transaction_status || body?.status || "").toUpperCase();
    const txId = String(body?.transaction_id || body?.id || "");
    const amountEgp = Number(body?.total_amount || body?.amount || 0);
    const customFields = body?.custom_fields || body?.metadata || {};

    const userId = String(customFields?.user_id || body?.user_id || "");
    const email = String(body?.billing_data?.email || customFields?.email || body?.email || "").toLowerCase();
    const planRaw = String(customFields?.plan || body?.plan || (amountEgp >= 600 ? "yearly" : "monthly")).toLowerCase();
    const plan = planRaw === "yearly" ? "yearly" : "monthly";

    if (!userId && !email) {
      return NextResponse.json({ ok: false, error: "Missing user_id or email in XPay payload" }, { status: 400 });
    }

    let resolvedUserId = userId;
    if (!resolvedUserId && email) {
      const { data: usersPage } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
      const found = usersPage?.users?.find((u) => (u.email || "").toLowerCase() === email);
      if (found) resolvedUserId = found.id;
    }

    if (!resolvedUserId) {
      return NextResponse.json({ ok: false, error: "User not found for XPay payment" }, { status: 404 });
    }

    if (txStatus === "SUCCESSFUL" || txStatus === "SUCCESS" || txStatus === "PAID") {
      const durationDays = plan === "yearly" ? 365 : 30;
      const expiresAt = new Date(Date.now() + durationDays * 24 * 60 * 60 * 1000).toISOString();

      await admin.from("subscriptions").upsert(
        {
          user_id: resolvedUserId,
          email: email || null,
          status: "active",
          plan,
          source: "xpay",
          xpay_transaction_id: txId || null,
          daily_limit: 20,
          expires_at: expiresAt,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" }
      );

      // Move any applied referral for this user to 7-day hold (14 days if referrer is ambassador)
      const holdUntil = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
      await admin
        .from("referrals")
        .update({
          status: "pending_hold",
          payment_source: "xpay",
          paid_amount_egp: amountEgp,
          hold_until: holdUntil,
        })
        .eq("referee_id", resolvedUserId)
        .eq("status", "applied");
    } else if (txStatus === "REFUNDED" || txStatus === "VOIDED") {
      await admin
        .from("subscriptions")
        .update({ status: "canceled", daily_limit: 1, updated_at: new Date().toISOString() })
        .eq("user_id", resolvedUserId);
      await admin
        .from("referrals")
        .update({ status: "refunded" })
        .eq("referee_id", resolvedUserId)
        .in("status", ["applied", "pending_hold"]);
    }

    return NextResponse.json({ ok: true, status: txStatus, user_id: resolvedUserId });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "XPay webhook error" },
      { status: 500 }
    );
  }
}
