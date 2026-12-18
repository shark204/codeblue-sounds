import { NextRequest, NextResponse } from "next/server";
import { findAuthUserByEmail, getSupabaseAdmin, verifyBearerUser } from "@/lib/supabaseAdmin";
import { sendInstaPayRejectedEmail, sendSubscriptionActivatedEmail } from "@/lib/resend";

export const runtime = "nodejs";

/** Strictly Admin-only API (mohama2468d@gmail.com) for managing subscriptions, InstaPay requests & model usage. */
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
  const [subsRes, usageRes, reqsRes] = await Promise.all([
    admin.from("subscriptions").select("*").order("updated_at", { ascending: false }).limit(100),
    admin.from("ai_usage_daily").select("*").eq("usage_date", today).order("usage_count", { ascending: false }).limit(100),
    admin
      .from("instapay_payment_requests")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  const rawReqs = reqsRes.error ? [] : reqsRes.data || [];
  const paymentRequests = await Promise.all(
    rawReqs.map(async (r: Record<string, unknown>) => {
      let receipt_url: string | null = null;
      if (typeof r.receipt_path === "string" && r.receipt_path) {
        const signed = await admin.storage
          .from("payment-receipts")
          .createSignedUrl(r.receipt_path, 3600);
        if (!signed.error && signed.data?.signedUrl) {
          receipt_url = signed.data.signedUrl;
        }
      }
      return { ...r, receipt_url };
    })
  );

  const totalTodayAi = (usageRes.data || []).reduce((acc, r) => acc + Number(r.usage_count || 0), 0);
  return NextResponse.json({
    ok: true,
    today,
    total_ai_today: totalTodayAi,
    subscriptions: subsRes.data || [],
    usage_today: usageRes.data || [],
    payment_requests: paymentRequests,
  });
}

async function activateUserPlan(
  admin: NonNullable<ReturnType<typeof getSupabaseAdmin>>,
  opts: { userId: string; email: string; plan: "monthly" | "yearly" | "lifetime"; source: string; notes: string; dailyLimit?: number }
) {
  const nowIso = new Date().toISOString();
  const isLifetime = opts.plan === "lifetime";
  const days = opts.plan === "yearly" ? 365 : 30;
  const expiresAt = isLifetime ? null : new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

  await admin.from("subscriptions").upsert(
    {
      user_id: opts.userId,
      email: opts.email,
      status: "active",
      plan: opts.plan,
      source: opts.source,
      daily_limit: opts.dailyLimit ?? 20,
      expires_at: expiresAt,
      notes: opts.notes,
      updated_at: nowIso,
    },
    { onConflict: "user_id" }
  );

  // Best-effort sync to unified entitlement_sources table
  try {
    await admin.from("entitlement_sources").upsert(
      {
        user_id: opts.userId,
        source: opts.source,
        product_id: `instapay_${opts.plan}`,
        plan: opts.plan,
        status: "active",
        expires_at: expiresAt,
        is_lifetime: isLifetime,
        updated_at: nowIso,
      },
      { onConflict: "user_id,source" }
    );
  } catch {
    // Non-blocking if entitlement_sources has different constraints
  }

  return { expiresAt, isLifetime, days };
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

    // 1) Approve pending InstaPay request (1-click activation)
    if (action === "approve_request") {
      const requestId = String(body?.request_id || "").trim();
      if (!requestId) {
        return NextResponse.json({ ok: false, error: "request_id is required" }, { status: 400 });
      }
      const { data: reqRow, error: fetchErr } = await admin
        .from("instapay_payment_requests")
        .select("*")
        .eq("id", requestId)
        .maybeSingle();
      if (fetchErr || !reqRow) {
        return NextResponse.json({ ok: false, error: "Payment request not found" }, { status: 404 });
      }
      const plan: "monthly" | "yearly" | "lifetime" =
        reqRow.plan === "lifetime" ? "lifetime" : reqRow.plan === "yearly" ? "yearly" : "monthly";
      const note =
        String(body?.notes || "").trim() ||
        `InstaPay approved (${reqRow.amount_egp} EGP${reqRow.sender_handle ? ` · ${reqRow.sender_handle}` : ""})`;

      const { expiresAt, isLifetime, days } = await activateUserPlan(admin, {
        userId: String(reqRow.user_id),
        email: String(reqRow.email || ""),
        plan,
        source: "instapay",
        notes: note,
      });

      await admin
        .from("instapay_payment_requests")
        .update({
          status: "approved",
          admin_notes: note,
          reviewed_at: new Date().toISOString(),
        })
        .eq("id", requestId);

      if (reqRow.email) {
        await sendSubscriptionActivatedEmail({
          to: String(reqRow.email),
          plan,
          source: "InstaPay",
          expiresAt,
        });
      }

      return NextResponse.json({
        ok: true,
        message: isLifetime
          ? `تم تفعيل باقة مدى الحياة (Lifetime) للحساب ${reqRow.email}`
          : `تم تفعيل باقة ${plan} (${days} يوم) للحساب ${reqRow.email}`,
        expires_at: expiresAt,
      });
    }

    // 2) Reject pending InstaPay request
    if (action === "reject_request") {
      const requestId = String(body?.request_id || "").trim();
      if (!requestId) {
        return NextResponse.json({ ok: false, error: "request_id is required" }, { status: 400 });
      }
      const { data: reqRow } = await admin
        .from("instapay_payment_requests")
        .select("email, plan")
        .eq("id", requestId)
        .maybeSingle();
      const rejectReason = String(body?.notes || "Rejected by admin");
      await admin
        .from("instapay_payment_requests")
        .update({
          status: "rejected",
          admin_notes: rejectReason,
          reviewed_at: new Date().toISOString(),
        })
        .eq("id", requestId);
      if (reqRow?.email) {
        await sendInstaPayRejectedEmail({
          to: String(reqRow.email),
          plan: reqRow.plan ? String(reqRow.plan) : null,
          reason: rejectReason,
        });
      }
      return NextResponse.json({ ok: true, message: "تم رفض الطلب." });
    }

    // 3) Manual grant / revoke by email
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

    const plan: "monthly" | "yearly" | "lifetime" =
      body?.plan === "lifetime" ? "lifetime" : body?.plan === "yearly" ? "yearly" : "monthly";
    const source = String(body?.source || "instapay");
    const { expiresAt, isLifetime, days } = await activateUserPlan(admin, {
      userId: targetUser.id,
      email: targetEmail,
      plan,
      source,
      dailyLimit: Number(body?.daily_limit || 20),
      notes: String(body?.notes || (isLifetime ? "Granted Lifetime via Admin" : `Granted ${days}d via Admin`)),
    });

    await sendSubscriptionActivatedEmail({
      to: targetEmail,
      plan,
      source,
      expiresAt,
    });

    return NextResponse.json({
      ok: true,
      message: isLifetime ? `Activated Lifetime Pro for ${targetEmail}` : `Activated ${plan} (${days}d) for ${targetEmail}`,
      expires_at: expiresAt,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Admin action failed" },
      { status: 500 }
    );
  }
}
