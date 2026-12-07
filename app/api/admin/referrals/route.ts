import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin, verifyBearerUser } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";

/**
 * Admin-only Referrals & Ambassador Payout Management API
 * Strictly locked to ADMIN_EMAILS (mohama2468d@gmail.com) via Bearer JWT verification.
 */
export async function GET(req: NextRequest) {
  try {
    const authUser = await verifyBearerUser(req.headers.get("authorization"));
    if (!authUser || !authUser.isAdmin) {
      return NextResponse.json({ ok: false, error: "Forbidden — Admin only." }, { status: 403 });
    }
    const admin = getSupabaseAdmin();
    if (!admin) {
      return NextResponse.json({ ok: false, error: "Supabase admin not configured." }, { status: 500 });
    }

    const [profRes, refRes, subRes, payRes] = await Promise.allSettled([
      admin.from("referral_profiles").select("*").order("wallet_balance_egp", { ascending: false }).limit(200),
      admin.from("referrals").select("*").order("created_at", { ascending: false }).limit(300),
      admin.from("subscriptions").select("user_id, email, status, plan, expires_at").limit(500),
      admin.from("payout_requests").select("*").order("created_at", { ascending: false }).limit(100),
    ]);

    const profiles = profRes.status === "fulfilled" && Array.isArray(profRes.value.data) ? profRes.value.data : [];
    const referrals = refRes.status === "fulfilled" && Array.isArray(refRes.value.data) ? refRes.value.data : [];
    const subs = subRes.status === "fulfilled" && Array.isArray(subRes.value.data) ? subRes.value.data : [];
    const payouts = payRes.status === "fulfilled" && Array.isArray(payRes.value.data) ? payRes.value.data : [];

    const subByUser = new Map<string, { email?: string; status?: string; plan?: string; expires_at?: string | null }>();
    for (const s of subs) {
      if (s?.user_id) subByUser.set(String(s.user_id), s);
    }
    const codeByUser = new Map<string, string>();
    for (const p of profiles) {
      if (p?.user_id && p?.code) codeByUser.set(String(p.user_id), String(p.code));
    }

    const nowMs = Date.now();
    const enrichedProfiles = profiles.map((p) => {
      const sub = subByUser.get(String(p.user_id)) || null;
      const isActiveYearly = Boolean(
        sub && sub.status === "active" && sub.plan === "yearly" && (!sub.expires_at || new Date(sub.expires_at).getTime() > nowMs)
      );
      return {
        user_id: String(p.user_id),
        code: String(p.code || ""),
        email: sub?.email || p.email || "—",
        plan: sub?.plan || "free",
        sub_status: sub?.status || "none",
        is_active_yearly: isActiveYearly,
        is_ambassador: Boolean(p.is_ambassador || isActiveYearly),
        successful_invites: Number(p.successful_invites || 0),
        wallet_balance_egp: Number(p.wallet_balance_egp || 0),
      };
    });

    const enrichedReferrals = referrals.map((r) => {
      const createdMs = r.created_at ? new Date(r.created_at).getTime() : 0;
      const ageDays = createdMs > 0 ? Math.floor((nowMs - createdMs) / 86400000) : 0;
      const refSub = r.referee_id ? subByUser.get(String(r.referee_id)) : null;
      return {
        id: String(r.id || `${r.referrer_id}-${r.referee_id}`),
        referrer_id: String(r.referrer_id || ""),
        referrer_code: codeByUser.get(String(r.referrer_id || "")) || String(r.code || "—"),
        referee_email: refSub?.email || r.referee_email || String(r.referee_id || "—").slice(0, 8),
        referee_status: refSub?.status || r.status || "unknown",
        status: String(r.status || "pending"),
        amount_egp: Number(r.commission_egp ?? r.amount_egp ?? 0),
        created_at: r.created_at || null,
        age_days: ageDays,
        hold_cleared: ageDays >= 14,
      };
    });

    return NextResponse.json({
      ok: true,
      profiles: enrichedProfiles,
      referrals: enrichedReferrals,
      payouts,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Server error" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const authUser = await verifyBearerUser(req.headers.get("authorization"));
    if (!authUser || !authUser.isAdmin) {
      return NextResponse.json({ ok: false, error: "Forbidden — Admin only." }, { status: 403 });
    }
    const admin = getSupabaseAdmin();
    if (!admin) {
      return NextResponse.json({ ok: false, error: "Supabase admin not configured." }, { status: 500 });
    }

    const body = await req.json();
    const action = body?.action;
    const targetUserId = typeof body?.user_id === "string" ? body.user_id.trim() : "";
    const amountEgp = Number(body?.amount_egp || 0);
    const note = typeof body?.note === "string" ? body.note.trim().slice(0, 200) : "Paid via WhatsApp";

    if (action !== "mark_paid" || !targetUserId || !Number.isFinite(amountEgp) || amountEgp <= 0) {
      return NextResponse.json({ ok: false, error: "Invalid payout parameters." }, { status: 400 });
    }

    const { data: prof, error: readErr } = await admin
      .from("referral_profiles")
      .select("wallet_balance_egp, code")
      .eq("user_id", targetUserId)
      .maybeSingle();

    if (readErr || !prof) {
      return NextResponse.json({ ok: false, error: "Ambassador profile not found." }, { status: 404 });
    }

    const currentBal = Number(prof.wallet_balance_egp || 0);
    const nextBal = Math.max(0, Number((currentBal - amountEgp).toFixed(2)));

    const { error: updErr } = await admin
      .from("referral_profiles")
      .update({ wallet_balance_egp: nextBal })
      .eq("user_id", targetUserId);

    if (updErr) {
      return NextResponse.json({ ok: false, error: updErr.message }, { status: 500 });
    }

    // Best-effort audit log in payout_requests
    await admin
      .from("payout_requests")
      .insert({
        user_id: targetUserId,
        amount_egp: amountEgp,
        status: "paid",
        method: note,
      })
      .then(() => {}, () => {});

    return NextResponse.json({ ok: true, previous_balance: currentBal, new_balance: nextBal });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Server error" },
      { status: 500 }
    );
  }
}
