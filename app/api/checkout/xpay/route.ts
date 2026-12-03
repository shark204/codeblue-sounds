import { NextRequest, NextResponse } from "next/server";
import { verifyBearerUser } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";

/**
 * Creates a hosted XPay checkout session for Web subscriptions (Monthly / Yearly, EGP / USD)
 * with automatic 20% discount when a valid referral/promo code is applied on Yearly Pro.
 *
 * Required Vercel env vars once XPay account is approved:
 * - XPAY_API_KEY
 * - XPAY_COMMUNITY_ID
 * - XPAY_VARIABLE_AMOUNT_ID
 */
export async function POST(req: NextRequest) {
  try {
    const user = await verifyBearerUser(req.headers.get("authorization"));
    if (!user) {
      return NextResponse.json({ ok: false, error: "Please sign in first." }, { status: 401 });
    }

    const body = await req.json();
    const plan = body?.plan === "monthly" ? "monthly" : "yearly";
    const currency = body?.currency === "USD" ? "USD" : "EGP";
    const promoCode = typeof body?.promo_code === "string" ? body.promo_code.trim().toUpperCase() : "";
    const hasYearlyDiscount = plan === "yearly" && promoCode.length >= 4;

    // Exact approved pricing table
    const amount =
      currency === "EGP"
        ? plan === "monthly"
          ? 149
          : hasYearlyDiscount
            ? 899
            : 1129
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
