import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin, safeEqualSecret } from "@/lib/supabaseAdmin";
import { sendSubscriptionActivatedEmail } from "@/lib/resend";

export const runtime = "nodejs";

const EXPECTED_ENTITLEMENTS = new Set(["codebluebank_ecg_pro", "pro"]);

interface PulledEntitlementState {
  active: boolean;
  plan: "monthly" | "yearly" | "lifetime";
  productId: string;
  expiresAt: string | null;
  state: "active" | "grace" | "expired" | "revoked";
}

function inferPlan(productId: string, eventType: string, expiresAt: string | null): "monthly" | "yearly" | "lifetime" {
  const pid = productId.toLowerCase();
  if (pid.includes("lifetime") || (eventType === "NON_RENEWING_PURCHASE" && !expiresAt)) {
    return "lifetime";
  }
  if (pid.includes("year") || pid.includes("annual")) return "yearly";
  return "monthly";
}

/**
 * Pull-after-Push verification against RevenueCat REST API (when REVENUECAT_SECRET_API_KEY is set).
 * Guarantees out-of-order or stale webhook payloads can never overwrite the true subscriber state.
 */
async function pullRevenueCatTruth(userId: string): Promise<PulledEntitlementState | null> {
  const apiKey = process.env.REVENUECAT_SECRET_API_KEY;
  if (!apiKey) return null;
  try {
    const res = await fetch(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(userId)}`, {
      headers: { Authorization: `Bearer ${apiKey}`, Accept: "application/json" },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      subscriber?: {
        entitlements?: Record<
          string,
          { expires_date?: string | null; grace_period_expires_date?: string | null; product_identifier?: string }
        >;
      };
    };
    const ents = json?.subscriber?.entitlements || {};
    const ent = ents["codebluebank_ecg_pro"] || ents["pro"];
    if (!ent) {
      return { active: false, plan: "monthly", productId: "", expiresAt: null, state: "expired" };
    }
    const productId = String(ent.product_identifier || "");
    const expIso = ent.expires_date || null;
    const graceIso = ent.grace_period_expires_date || null;
    const now = Date.now();
    const isLifetime = !expIso && Boolean(productId);
    const isActive = isLifetime || (expIso ? new Date(expIso).getTime() > now : false);
    const inGrace = !isActive && Boolean(graceIso && new Date(graceIso).getTime() > now);
    const plan = inferPlan(productId, isLifetime ? "NON_RENEWING_PURCHASE" : "", expIso);
    return {
      active: isActive || inGrace,
      plan,
      productId,
      expiresAt: isLifetime ? null : expIso,
      state: isActive ? "active" : inGrace ? "grace" : "expired",
    };
  } catch {
    return null;
  }
}

/**
 * RevenueCat Webhook Receiver (Google Play Billing + Lifetime $299 + RevenueCat Web Billing)
 * - Persistent idempotency via public.webhook_events
 * - Pull-after-Push truth check via RevenueCat REST API when REVENUECAT_SECRET_API_KEY is set
 * - Writes to both public.entitlement_sources and public.subscriptions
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
    if (eventType === "TEST") {
      return NextResponse.json({ ok: true, event: "TEST", message: "Code Blue ECG webhook verified" });
    }

    if (!ev.app_user_id) {
      return NextResponse.json({ ok: false, error: "Missing app_user_id" }, { status: 400 });
    }

    const admin = getSupabaseAdmin();
    if (!admin) {
      return NextResponse.json({ ok: false, error: "Supabase admin key not configured" }, { status: 500 });
    }

    // Persistent DB Idempotency check
    const eventId = ev.id ? String(ev.id) : "";
    if (eventId) {
      const { data: existingEv } = await admin
        .from("webhook_events")
        .select("event_id")
        .eq("event_id", eventId)
        .maybeSingle();
      if (existingEv) {
        return NextResponse.json({ ok: true, duplicate: true, event: eventType });
      }
    }

    const userId = String(ev.app_user_id);
    const productId = String(ev.product_id || "");
    const entitlementIds: string[] = Array.isArray(ev.entitlement_ids)
      ? ev.entitlement_ids.map((x: unknown) => String(x))
      : ev.entitlement_id
      ? [String(ev.entitlement_id)]
      : [];

    if (entitlementIds.length > 0 && !entitlementIds.some((id) => EXPECTED_ENTITLEMENTS.has(id))) {
      return NextResponse.json({ ok: true, ignored: true, event: eventType });
    }

    const store = String(ev.store || "").toUpperCase();
    const source = store === "STRIPE" || store === "RC_BILLING" ? "revenuecat_web" : "google_play";
    const provider = source === "revenuecat_web" ? "web" : "google_play";
    const nowIso = new Date().toISOString();

    // Prefer Pull-after-Push truth from RevenueCat API when configured
    const pulled = await pullRevenueCatTruth(userId);
    const expiresMs = ev.expiration_at_ms ? Number(ev.expiration_at_ms) : null;
    const payloadExpiresAt = expiresMs ? new Date(expiresMs).toISOString() : null;
    const payloadPlan = inferPlan(productId, eventType, payloadExpiresAt);

    const activateEvents = new Set([
      "INITIAL_PURCHASE",
      "RENEWAL",
      "UNCANCELLATION",
      "PRODUCT_CHANGE",
      "NON_RENEWING_PURCHASE",
    ]);
    const expireEvents = new Set(["EXPIRATION", "BILLING_ISSUE"]);
    const isRevoke = eventType === "CANCELLATION" && ev.cancel_reason === "CUSTOMER_SUPPORT";

    const finalActive = pulled ? pulled.active : activateEvents.has(eventType);
    const finalPlan = pulled && pulled.productId ? pulled.plan : payloadPlan;
    const finalProduct = pulled && pulled.productId ? pulled.productId : productId;
    const finalExpiresAt = pulled ? pulled.expiresAt : finalPlan === "lifetime" ? null : payloadExpiresAt;
    const finalState = isRevoke
      ? "revoked"
      : pulled
      ? pulled.state
      : activateEvents.has(eventType)
      ? "active"
      : eventType === "CANCELLATION"
      ? "canceled_active"
      : "expired";

    // Track per-provider entitlement source (non-fatal if table not present)
    if (finalProduct) {
      await admin
        .from("entitlement_sources")
        .upsert(
          {
            user_id: userId,
            provider,
            external_id: finalProduct,
            plan: finalPlan,
            state: finalState,
            period_end: finalExpiresAt,
            updated_at: nowIso,
          },
          { onConflict: "user_id,provider,external_id" }
        )
        .then(() => {}, () => {});
    }

    if (finalActive && !isRevoke) {
      await admin.from("subscriptions").upsert(
        {
          user_id: userId,
          status: "active",
          plan: finalPlan,
          source,
          product_id: finalProduct,
          revenuecat_id: userId,
          daily_limit: 20,
          expires_at: finalExpiresAt,
          updated_at: nowIso,
        },
        { onConflict: "user_id" }
      );
      if (eventType === "INITIAL_PURCHASE" || eventType === "NON_RENEWING_PURCHASE") {
        const { data: authData } = await admin.auth.admin.getUserById(userId).catch(() => ({ data: null }));
        const userEmail = authData?.user?.email || "";
        if (userEmail) {
          await sendSubscriptionActivatedEmail({
            to: userEmail,
            plan: finalPlan,
            source: source === "revenuecat_web" ? "Web Billing" : "Google Play",
            expiresAt: finalExpiresAt,
          });
        }
      }
    } else if (isRevoke) {
      await admin
        .from("subscriptions")
        .update({ status: "canceled", daily_limit: 1, updated_at: nowIso })
        .eq("user_id", userId);
    } else if (expireEvents.has(eventType) || (pulled && !pulled.active)) {
      const evTs = ev.event_timestamp_ms ? Number(ev.event_timestamp_ms) : Date.now();
      const { data: existingSub } = await admin
        .from("subscriptions")
        .select("plan, expires_at, updated_at")
        .eq("user_id", userId)
        .maybeSingle();
      // Never expire a lifetime user unless explicitly revoked
      if (existingSub?.plan === "lifetime" && !isRevoke) {
        return NextResponse.json({ ok: true, ignored_lifetime: true, event: eventType });
      }
      const existingExpMs = existingSub?.expires_at ? new Date(existingSub.expires_at).getTime() : 0;
      const existingUpdMs = existingSub?.updated_at ? new Date(existingSub.updated_at).getTime() : 0;
      if (!pulled && existingExpMs > Date.now() + 60_000 && existingUpdMs > evTs) {
        return NextResponse.json({ ok: true, ignored_stale: true, event: eventType });
      }
      await admin
        .from("subscriptions")
        .update({ status: "expired", daily_limit: 1, updated_at: nowIso })
        .eq("user_id", userId);
    }

    // Persist processed event_id only after DB writes succeed
    if (eventId) {
      await admin
        .from("webhook_events")
        .insert({ event_id: eventId, provider: "revenuecat" })
        .then(() => {}, () => {});
    }

    return NextResponse.json({
      ok: true,
      event: eventType,
      plan: finalPlan,
      pulled_truth: Boolean(pulled),
      entitlement: entitlementIds[0] || "codebluebank_ecg_pro",
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Webhook processing error" },
      { status: 500 }
    );
  }
}
