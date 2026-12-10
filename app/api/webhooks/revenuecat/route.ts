import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin, safeEqualSecret } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";

const EXPECTED_ENTITLEMENTS = new Set(["codebluebank_ecg_pro", "pro"]);
const seenEventIds = new Set<string>();

/**
 * RevenueCat Webhook Receiver (Google Play Billing + RevenueCat Web Billing)
 * Set REVENUECAT_WEBHOOK_SECRET in Vercel & RevenueCat Dashboard Authorization header.
 */
export async function POST(req: NextRequest) {
  const secret = process.env.REVENUECAT_WEBHOOK_SECRET;
  if (!secret) {
    return NextResponse.json({ ok: false, error: "REVENUECAT_WEBHOOK_SECRET is not configured" }, { status: 500 });
  }
  const auth = req.headers.get("authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : auth;
  if (!safeEqualSecret(token, secret)) {
    return NextResponse.json({ ok: false, error: "Unauthorized webhook" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const ev = body?.event;
    if (!ev) {
      return NextResponse.json({ ok: false, error: "Invalid RevenueCat payload" }, { status: 400 });
    }

    const eventType = String(ev.type || "").toUpperCase();

    // Handle RevenueCat dashboard "Send test event" cleanly
    if (eventType === "TEST") {
      return NextResponse.json({ ok: true, event: "TEST", message: "Code Blue ECG webhook verified" });
    }

    // Idempotency check (recorded ONLY after DB write succeeds so transient failures still retry)
    const eventId = ev.id ? String(ev.id) : "";
    if (eventId && seenEventIds.has(eventId)) {
      return NextResponse.json({ ok: true, duplicate: true, event: eventType });
    }

    if (!ev.app_user_id) {
      return NextResponse.json({ ok: false, error: "Missing app_user_id" }, { status: 400 });
    }

    const admin = getSupabaseAdmin();
    if (!admin) {
      return NextResponse.json({ ok: false, error: "Supabase admin key not configured" }, { status: 500 });
    }

    const userId = String(ev.app_user_id);
    const productId = String(ev.product_id || "");
    const entitlementIds: string[] = Array.isArray(ev.entitlement_ids)
      ? ev.entitlement_ids.map((x: unknown) => String(x))
      : ev.entitlement_id
      ? [String(ev.entitlement_id)]
      : [];

    // Ignore unrelated entitlements if explicitly present and none match
    if (entitlementIds.length > 0 && !entitlementIds.some((id) => EXPECTED_ENTITLEMENTS.has(id))) {
      return NextResponse.json({ ok: true, ignored: true, event: eventType });
    }

    const expiresMs = ev.expiration_at_ms ? Number(ev.expiration_at_ms) : null;
    const expiresAt = expiresMs ? new Date(expiresMs).toISOString() : null;
    const plan = productId.toLowerCase().includes("year") || productId.toLowerCase().includes("annual")
      ? "yearly"
      : "monthly";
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

      // Put any applied referral for this user into 14-day verification hold with real net commission
      const priceUsd = Number(ev.price || 0);
      const fxRate = Number(process.env.USD_TO_EGP_RATE || 50);
      const paidEgp = Number((priceUsd * fxRate).toFixed(2));
      const storeFeeRate = source === "google_play" ? 0.15 : 0.05;
      const netEgp = Math.max(0, Number((paidEgp * (1 - storeFeeRate)).toFixed(2)));
      const holdUntil = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
      await admin
        .from("referrals")
        .update({
          status: "pending_hold",
          payment_source: source,
          paid_amount_egp: netEgp,
          commission_egp: Number((netEgp * 0.2).toFixed(2)),
          hold_until: holdUntil,
        })
        .eq("referee_id", userId)
        .eq("status", "applied");
    } else if (eventType === "CANCELLATION" && ev.cancel_reason === "CUSTOMER_SUPPORT") {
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
      // Out-of-order protection: ignore delayed expiration if a newer active expiry is already stored
      const evTs = ev.event_timestamp_ms ? Number(ev.event_timestamp_ms) : Date.now();
      const { data: existingSub } = await admin
        .from("subscriptions")
        .select("expires_at, updated_at")
        .eq("user_id", userId)
        .maybeSingle();
      const existingExpMs = existingSub?.expires_at ? new Date(existingSub.expires_at).getTime() : 0;
      const existingUpdMs = existingSub?.updated_at ? new Date(existingSub.updated_at).getTime() : 0;
      if (existingExpMs > Date.now() + 60_000 && existingUpdMs > evTs) {
        return NextResponse.json({ ok: true, ignored_stale: true, event: eventType });
      }
      await admin
        .from("subscriptions")
        .update({ status: "expired", daily_limit: 1, updated_at: new Date().toISOString() })
        .eq("user_id", userId);
    }

    // Mark event.id processed only after DB operations succeed
    if (eventId) {
      seenEventIds.add(eventId);
      if (seenEventIds.size > 1000) {
        const first = seenEventIds.values().next().value;
        if (first) seenEventIds.delete(first);
      }
    }

    return NextResponse.json({ ok: true, event: eventType, entitlement: entitlementIds[0] || "codebluebank_ecg_pro" });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Webhook processing error" },
      { status: 500 }
    );
  }
}
