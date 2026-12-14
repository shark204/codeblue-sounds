import { NextRequest, NextResponse } from "next/server";
import { findAuthUserByEmail, getSupabaseAdmin, verifyBearerUser } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";

/** Strictly Admin-only API (mohama2468d@gmail.com) for managing subscriptions & model usage. */
export async function GET(req: NextRequest) {
  const user = await verifyBearerUser(req.headers.get("authorization"));
  if (!user || !user.isAdmin) {
    return NextResponse.json({ ok: false, error: "Forbidden — Admin only" }, { status: 403 });
  }
  const admin = getSupabaseAdmin();
  if (!admin) {
    return NextResponse.json({ ok: false, error: "SUPABASE_SERVICE_ROLE_KEY not configured" }, { status: 500 });
  }

  const today = new Date().toISOString().slice(0, 10);
  const [subsRes, usageRes] = await Promise.all([
    admin.from("subscriptions").select("*").order("updated_at", { ascending: false }).limit(100),
    admin.from("ai_usage_daily").select("*").eq("usage_date", today).order("usage_count", { ascending: false }).limit(100),
  ]);

  const totalTodayAi = (usageRes.data || []).reduce((acc, r) => acc + Number(r.usage_count || 0), 0);
  return NextResponse.json({
    ok: true,
    today,
    total_ai_today: totalTodayAi,
    subscriptions: subsRes.data || [],
    usage_today: usageRes.data || [],
  });
}

export async function POST(req: NextRequest) {
  const user = await verifyBearerUser(req.headers.get("authorization"));
  if (!user || !user.isAdmin) {
    return NextResponse.json({ ok: false, error: "Forbidden — Admin only" }, { status: 403 });
  }
  const admin = getSupabaseAdmin();
  if (!admin) {
    return NextResponse.json({ ok: false, error: "SUPABASE_SERVICE_ROLE_KEY not configured" }, { status: 500 });
  }

  try {
    const body = await req.json();
    const action = String(body?.action || "grant");

    const targetEmail = String(body?.email || "").trim().toLowerCase();
    if (!targetEmail) {
      return NextResponse.json({ ok: false, error: "Email is required" }, { status: 400 });
    }

    const targetUser = await findAuthUserByEmail(admin, targetEmail);
    if (!targetUser) {
      return NextResponse.json(
        { ok: false, error: `No registered account found for ${targetEmail}. Ask user to Sign In once first.` },
        { status: 404 }
      );
    }

    if (action === "revoke") {
      await admin.from("subscriptions").upsert(
        {
          user_id: targetUser.id,
          email: targetEmail,
          status: "canceled",
          plan: "none",
          source: "admin",
          daily_limit: 1,
          expires_at: new Date().toISOString(),
          notes: String(body?.notes || "Revoked by admin"),
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" }
      );
      return NextResponse.json({ ok: true, message: `Revoked Pro for ${targetEmail}` });
    }

    // Default: grant or extend Pro subscription (monthly / yearly / custom days)
    const plan = body?.plan === "yearly" ? "yearly" : "monthly";
    const days = Number(body?.days || (plan === "yearly" ? 365 : 30));
    const source = String(body?.source || "instapay");
    const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

    await admin.from("subscriptions").upsert(
      {
        user_id: targetUser.id,
        email: targetEmail,
        status: "active",
        plan,
        source,
        daily_limit: Number(body?.daily_limit || 20),
        expires_at: expiresAt,
        notes: String(body?.notes || `Granted ${days}d via Admin`),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" }
    );

    return NextResponse.json({
      ok: true,
      message: `Activated ${plan} (${days}d) for ${targetEmail}`,
      expires_at: expiresAt,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Admin action failed" },
      { status: 500 }
    );
  }
}
