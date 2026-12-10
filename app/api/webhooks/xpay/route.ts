import { NextRequest, NextResponse } from "next/server";
import { findAuthUserByEmail, getSupabaseAdmin, safeEqualSecret } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";

/**
 * XPay Callback / Webhook Receiver (Hardened v2):
 * 1) Verifies XPAY_WEBHOOK_SECRET signature/header
 * 2) Checks Card BIN / issuer country vs EGP pricing (anti-VPN arbitrage flag)
 * 3) Computes Net Settled Revenue after XPay MDR (2.5% + 2.5 EGP local / 2.75% + 2.5 EGP intl)
 * 4) Activates subscription & places referrals in 14-day hold
 * 5) Supports Negative Wallet Clawback on late Chargebacks / Refunds
 */
export async function POST(req: NextRequest) {
  const secret = process.env.XPAY_WEBHOOK_SECRET;
  if (!secret) {
    return NextResponse.json({ ok: false, error: "XPAY_WEBHOOK_SECRET is not configured" }, { status: 500 });
  }
  const provided =
    req.headers.get("x-xpay-secret") ||
    req.headers.get("x-webhook-signature") ||
    "";
  if (!safeEqualSecret(provided, secret)) {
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
    const grossAmount = Number(body?.total_amount || body?.amount || 0);
    const paidCurrency = String(body?.currency || "EGP").toUpperCase();
    const cardCountry = String(
      body?.card_country || body?.issuer_country || body?.bin_country || body?.payment_data?.card_country || ""
    )
      .trim()
      .toUpperCase();

    const rawCf = body?.custom_fields || body?.metadata || {};
    const customFields: Record<string, string> = {};
    if (Array.isArray(rawCf)) {
      for (const item of rawCf) {
        const k = String(item?.field_label || item?.label || item?.key || "").trim();
        const v = item?.field_value ?? item?.value;
        if (k && v != null) customFields[k] = String(v);
      }
    } else if (rawCf && typeof rawCf === "object") {
      for (const [k, v] of Object.entries(rawCf as Record<string, unknown>)) {
        if (v != null) customFields[k] = String(v);
      }
    }
    const userId = String(customFields.user_id || body?.user_id || "");
    const email = String(body?.billing_data?.email || customFields.email || body?.email || "").toLowerCase();
    const promoCodeUsed = String(customFields.promo_code || "").trim().toUpperCase();
    const planRaw = String(customFields.plan || body?.plan || (grossAmount >= 600 || (paidCurrency === "USD" && grossAmount >= 50) ? "yearly" : "monthly")).toLowerCase();
    const plan = planRaw === "yearly" ? "yearly" : "monthly";

    if (!userId && !email) {
      return NextResponse.json({ ok: false, error: "Missing user_id or email in XPay payload" }, { status: 400 });
    }

    let resolvedUserId = userId;
    if (!resolvedUserId && email) {
      const found = await findAuthUserByEmail(admin, email);
      if (found) resolvedUserId = found.id;
    }
    if (!resolvedUserId) {
      return NextResponse.json({ ok: false, error: "User not found for XPay payment" }, { status: 404 });
    }

    // Anti-VPN BIN check: EGP local pricing paid with non-Egyptian issued card
    const vpnBinMismatch = paidCurrency === "EGP" && Boolean(cardCountry) && cardCountry !== "EG";

    if (txStatus === "SUCCESSFUL" || txStatus === "SUCCESS" || txStatus === "PAID") {
      const durationDays = plan === "yearly" ? 365 : 30;
      const expiresAt = new Date(Date.now() + durationDays * 24 * 60 * 60 * 1000).toISOString();

      await admin.from("subscriptions").upsert(
        {
          user_id: resolvedUserId,
          email: email || null,
          status: vpnBinMismatch ? "canceled" : "active",
          plan: vpnBinMismatch ? "none" : plan,
          source: "xpay",
          xpay_transaction_id: txId || null,
          daily_limit: vpnBinMismatch ? 1 : 20,
          expires_at: vpnBinMismatch ? new Date().toISOString() : expiresAt,
          notes: vpnBinMismatch
            ? `FLAGGED_VPN_BIN_MISMATCH: paid EGP with ${cardCountry} card (tx ${txId})`
            : `XPay ${paidCurrency} ${grossAmount} (card: ${cardCountry || "N/A"})`,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" }
      );

      // Compute Net Settled Revenue in EGP (after XPay MDR: 2.5%+2.5 EGP local, 2.75%+2.5 EGP intl)
      const fxFallback = Number(process.env.USD_TO_EGP_RATE || 50);
      const grossEgp = paidCurrency === "USD" ? grossAmount * fxFallback : grossAmount;
      const mdrRate = paidCurrency === "EGP" && (!cardCountry || cardCountry === "EG") ? 0.025 : 0.0275;
      const netSettledEgp = Math.max(0, Number((grossEgp * (1 - mdrRate) - 2.5).toFixed(2)));

      if (vpnBinMismatch) {
        await admin
          .from("referrals")
          .update({ status: "fraud" })
          .eq("referee_id", resolvedUserId)
          .in("status", ["applied", "pending_hold"]);
      } else {
        // 14-day mandatory anti-fraud / refund hold before confirmation & commission credit
        const holdUntil = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
        await admin
          .from("referrals")
          .update({
            status: "pending_hold",
            payment_source: "xpay",
            paid_amount_egp: netSettledEgp,
            commission_egp: Number((netSettledEgp * 0.2).toFixed(2)),
            hold_until: holdUntil,
          })
          .eq("referee_id", resolvedUserId)
          .eq("status", "applied");

        if (promoCodeUsed && promoCodeUsed !== "NONE") {
          const { data: pRow } = await admin
            .from("promo_codes")
            .select("code, used_count")
            .eq("code", promoCodeUsed)
            .maybeSingle();
          if (pRow) {
            await admin
              .from("promo_codes")
              .update({ used_count: Number(pRow.used_count || 0) + 1 })
              .eq("code", promoCodeUsed);
          }
        }
      }
    } else if (txStatus === "REFUNDED" || txStatus === "VOIDED" || txStatus === "CHARGEBACK" || txStatus === "DISPUTED") {
      await admin
        .from("subscriptions")
        .update({
          status: "canceled",
          daily_limit: 1,
          notes: `Revoked due to XPay ${txStatus} (tx ${txId})`,
          updated_at: new Date().toISOString(),
        })
        .eq("user_id", resolvedUserId);

      // Handle both pending referrals AND late chargeback clawback (allows negative ambassador wallet balance)
      const { data: existingRef } = await admin
        .from("referrals")
        .select("id, referrer_id, status, commission_egp, reward_granted")
        .eq("referee_id", resolvedUserId)
        .maybeSingle();

      if (existingRef) {
        await admin
          .from("referrals")
          .update({ status: "refunded" })
          .eq("id", existingRef.id);

        if (existingRef.status === "confirmed" && existingRef.reward_granted && Number(existingRef.commission_egp) > 0) {
          const { data: prof } = await admin
            .from("referral_profiles")
            .select("wallet_balance_egp")
            .eq("user_id", existingRef.referrer_id)
            .maybeSingle();

          if (prof) {
            const nextBalance = Number((Number(prof.wallet_balance_egp || 0) - Number(existingRef.commission_egp)).toFixed(2));
            await admin
              .from("referral_profiles")
              .update({
                wallet_balance_egp: nextBalance, // Can go negative on late chargeback; blocks payout until repaid
                updated_at: new Date().toISOString(),
              })
              .eq("user_id", existingRef.referrer_id);
          }
        }
      }
    }

    return NextResponse.json({
      ok: true,
      status: txStatus,
      user_id: resolvedUserId,
      vpn_bin_mismatch: vpnBinMismatch,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "XPay webhook error" },
      { status: 500 }
    );
  }
}
