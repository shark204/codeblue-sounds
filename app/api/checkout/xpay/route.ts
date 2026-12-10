import { NextRequest, NextResponse } from "next/server";
import { ADMIN_EMAILS, getSupabaseAdmin, verifyBearerUser } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";

/** Detects Egypt vs International strictly from Vercel/Cloudflare server geo headers (prevents price arbitrage). */
function detectServerCurrency(req: NextRequest): { country: string; currency: "EGP" | "USD" } {
  const country = (
    req.headers.get("x-vercel-ip-country") ||
    req.headers.get("cf-ipcountry") ||
    ""
  )
    .trim()
    .toUpperCase();

  // Localhost dev fallback (no geo header present) -> EGP; in production outside EG -> USD
  if (!country || country === "EG") {
    return { country: country || "EG", currency: "EGP" };
  }
  return { country, currency: "USD" };
}

/** GET /api/checkout/xpay -> returns server-verified region currency and optional promo/referral validation */
export async function GET(req: NextRequest) {
  const { country, currency } = detectServerCurrency(req);
  const rawPromo = (req.nextUrl.searchParams.get("promo_code") || "").trim().toUpperCase();
  if (!rawPromo) {
    return NextResponse.json({ ok: true, country, currency });
  }
  const admin = getSupabaseAdmin();
  if (!admin || rawPromo.length < 4) {
    return NextResponse.json({ ok: true, country, currency, promo_valid: false, discount_percent: 0 });
  }
  const authUser = await verifyBearerUser(req.headers.get("authorization"));
  const { data: promo } = await admin
    .from("promo_codes")
    .select("code, active, max_uses, used_count, expires_at")
    .eq("code", rawPromo)
    .maybeSingle();
  if (
    promo &&
    promo.active &&
    (!promo.expires_at || new Date(promo.expires_at).getTime() > Date.now()) &&
    (!promo.max_uses || promo.used_count < promo.max_uses)
  ) {
    return NextResponse.json({ ok: true, country, currency, promo_valid: true, discount_percent: 20, kind: "promo" });
  }
  const { data: refProf } = await admin
    .from("referral_profiles")
    .select("user_id, is_ambassador")
    .eq("code", rawPromo)
    .maybeSingle();
  if (refProf && (!authUser || refProf.user_id !== authUser.id)) {
    const { data: ownerSub } = await admin
      .from("subscriptions")
      .select("status, plan, email, expires_at")
      .eq("user_id", refProf.user_id)
      .maybeSingle();
    const ownerIsActiveYearly = Boolean(
      refProf.is_ambassador ||
        (ownerSub?.email && ADMIN_EMAILS.has(ownerSub.email.toLowerCase())) ||
        (ownerSub &&
          ownerSub.status === "active" &&
          ownerSub.plan === "yearly" &&
          (!ownerSub.expires_at || new Date(ownerSub.expires_at).getTime() > Date.now()))
    );
    if (ownerIsActiveYearly) {
      return NextResponse.json({ ok: true, country, currency, promo_valid: true, discount_percent: 20, kind: "ambassador" });
    }
  }
  return NextResponse.json({ ok: true, country, currency, promo_valid: false, discount_percent: 0 });
}

/**
 * POST /api/checkout/xpay -> creates a hosted XPay checkout session for Code Blue: ECG & Sounds Pro.
 * Currency is enforced server-side from IP country so international users cannot pay Egypt EGP pricing.
 */
export async function POST(req: NextRequest) {
  try {
    const user = await verifyBearerUser(req.headers.get("authorization"));
    if (!user) {
      return NextResponse.json({ ok: false, error: "Please sign in first." }, { status: 401 });
    }

    const body = await req.json();
    const plan = body?.plan === "monthly" ? "monthly" : "yearly";
    const { country, currency } = detectServerCurrency(req);
    const promoCode = typeof body?.promo_code === "string" ? body.promo_code.trim().toUpperCase() : "";
    let hasYearlyDiscount = false;

    // Server-side verification: discount ONLY applies if code belongs to an active promo OR a Verified Pro Yearly Ambassador (never self-referral!)
    if (plan === "yearly" && promoCode.length >= 4) {
      const admin = getSupabaseAdmin();
      if (admin) {
        const { data: promo } = await admin
          .from("promo_codes")
          .select("code, active, max_uses, used_count, expires_at")
          .eq("code", promoCode)
          .maybeSingle();

        if (
          promo &&
          promo.active &&
          (!promo.expires_at || new Date(promo.expires_at).getTime() > Date.now()) &&
          (!promo.max_uses || promo.used_count < promo.max_uses)
        ) {
          hasYearlyDiscount = true;
        } else {
          const { data: refProf } = await admin
            .from("referral_profiles")
            .select("user_id, is_ambassador")
            .eq("code", promoCode)
            .maybeSingle();

          if (refProf && refProf.user_id !== user.id) {
            const { data: ownerSub } = await admin
              .from("subscriptions")
              .select("status, plan, email, expires_at")
              .eq("user_id", refProf.user_id)
              .maybeSingle();

            const ownerIsActiveYearly = Boolean(
              refProf.is_ambassador ||
                (ownerSub?.email && ADMIN_EMAILS.has(ownerSub.email.toLowerCase())) ||
                (ownerSub &&
                  ownerSub.status === "active" &&
                  ownerSub.plan === "yearly" &&
                  (!ownerSub.expires_at || new Date(ownerSub.expires_at).getTime() > Date.now()))
            );
            if (ownerIsActiveYearly) {
              hasYearlyDiscount = true;
              await admin.from("referrals").upsert(
                {
                  referrer_id: refProf.user_id,
                  referee_id: user.id,
                  code_used: promoCode,
                  status: "applied",
                  discount_percent: 20,
                },
                { onConflict: "referee_id" }
              );
            }
          }
        }
      }
    }

    const amount =
      currency === "EGP"
        ? plan === "monthly"
          ? 149
          : hasYearlyDiscount
            ? 999
            : 1249
        : plan === "monthly"
          ? 11.99
          : hasYearlyDiscount
            ? 71.99
            : 89.99;

    const apiKey = process.env.XPAY_API_KEY;
    const communityId = process.env.XPAY_COMMUNITY_ID;
    const variableAmountId = process.env.XPAY_VARIABLE_AMOUNT_ID;

    if (!apiKey || !communityId || !variableAmountId) {
      return NextResponse.json(
        {
          ok: false,
          pending_gateway: true,
          country,
          plan,
          currency,
          amount,
          error: "XPay merchant credentials are not configured yet.",
        },
        { status: 503 }
      );
    }

    const payload = {
      billing_data: {
        name: user.email.split("@")[0] || "Code Blue User",
        email: user.email,
        phone_number: "+201000000000",
      },
      amount,
      currency,
      variable_amount_id: Number(variableAmountId),
      community_id: communityId,
      pay_using: "card",
      custom_fields: [
        { field_label: "user_id", field_value: user.id },
        { field_label: "plan", field_value: plan },
        { field_label: "country", field_value: country },
        { field_label: "promo_code", field_value: promoCode || "none" },
      ],
    };

    const resp = await fetch("https://community.xpay.app/api/v1/payments/pay/variable-amount", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15000),
    });

    const data = await resp.json();
    const checkoutUrl = data?.data?.iframe_url || data?.data?.payment_url || null;
    if (!resp.ok || !checkoutUrl) {
      return NextResponse.json(
        { ok: false, error: data?.status?.errors?.[0] || "Failed to initialize XPay checkout." },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      checkout_url: checkoutUrl,
      transaction_id: data?.data?.transaction_id || null,
      amount,
      currency,
      plan,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Checkout error" },
      { status: 500 }
    );
  }
}
