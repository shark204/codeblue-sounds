import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";

/**
 * RevenueCat Webhook Receiver (Google Play Billing + RevenueCat Web Billing)
 * Set REVENUECAT_WEBHOOK_SECRET in Vercel & RevenueCat Dashboard Authorization header.
 */
export async function POST(req: NextRequest) {
  const secret = process.env.REVENUECAT_WEBHOOK_SECRET;
  const auth = req.headers.get("authorization") || "";
  if (secret && auth !== `Bearer ${secret}` && auth !== secret) {
    return NextResponse.json({ ok: false, error: "Unauthorized webhook" }, { status: 401 });
  }

  const admin = getSupabaseAdmin();
  if (!admin) {
    return NextResponse.json({ ok: false, error: "Supabase admin key not configured" }, { status: 500 });
  }

  try {
    const body = await req.json();
    const ev = body?.event;
    if (!ev || !ev.app_user_id) {
      return NextResponse.json({ ok: false, error: "Invalid RevenueCat payload" }, { status: 400 });
    }

    const userId = String(ev.app_user_id);
    const eventType = String(ev.type || "").toUpperCase();
    const productId = String(ev.product_id || "");
    const expiresMs = ev.expiration_at_ms ? Number(ev.expiration_at_ms) : null;
    const expiresAt = expiresMs ? new Date(expiresMs).toISOString() : null;
    const plan = productId.toLowerCase().includes("year") ? "yearly" : "monthly";
    const store = String(ev.store || "").toUpperCase();
    const source = store === "STRIPE" || store === "RC_BILLING" ? "revenuecat_web" : "google_play";

    const activateEvents = new Set(["INITIAL_PURCHASE", "RENEWAL", "UNCANCELLATION", "PRODUCT_CHANGE"]);
    const expireEvents = new Set(["EXPIRATION", "BILLING_ISSUE"]);

    if (activateEvents.has(eventType)) {
      await admin.from("subscriptions").upsert(
        {
          user_id: userId,
          status: "active",
          plan,
          source,
          product_id: productId,
          revenuecat_id: userId,
          daily_limit: 20,
          expires_at: expiresAt,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" }
      );

      // Put any applied referral for this user into 7-day verification hold
      const priceUsd = Number(ev.price_in_purchased_currency || ev.price || 0);
      const holdUntil = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
      await admin
        .from("referrals")
        .update({
          status: "pending_hold",
          payment_source: source,
          paid_amount_egp: Math.round(priceUsd * 50),
          hold_until: holdUntil,
        })
        .eq("referee_id", userId)
        .eq("status", "applied");
    } else if (eventType === "CANCELLATION" && ev.cancel_reason === "CUSTOMER_SUPPORT") {
      // Refunded purchase -> revoke access and cancel pending referral reward
      await admin
        .from("subscriptions")
        .update({ status: "canceled", daily_limit: 1, updated_at: new Date().toISOString() })
        .eq("user_id", userId);
      await admin
        .from("referrals")
        .update({ status: "refunded" })
        .eq("referee_id", userId)
        .in("status", ["applied", "pending_hold"]);
    } else if (expireEvents.has(eventType)) {
      await admin
        .from("subscriptions")
        .update({ status: "expired", daily_limit: 1, updated_at: new Date().toISOString() })
        .eq("user_id", userId);
    }

    return NextResponse.json({ ok: true, event: eventType });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Webhook processing error" },
      { status: 500 }
    );
  }
}
