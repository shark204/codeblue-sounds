import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin, verifyBearerUser } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";

/**
 * Permanent Account & Personal Data Deletion Endpoint
 * Required by Google Play & Apple App Store Data Safety policies.
 * ECG images are never stored on servers; this removes auth + subscription + usage + referral records.
 */
export async function DELETE(req: NextRequest) {
  try {
    const authUser = await verifyBearerUser(req.headers.get("authorization"));
    if (!authUser) {
      return NextResponse.json(
        { ok: false, error: "Authentication required to delete account." },
        { status: 401 }
      );
    }

    if (authUser.isAdmin) {
      return NextResponse.json(
        {
          ok: false,
          error: "Admin account cannot be self-deleted from the app for safety.",
          error_ar: "لا يمكن حذف حساب الأدمن الرئيسي من داخل التطبيق حفاظًا على أمان النظام.",
        },
        { status: 403 }
      );
    }

    const admin = getSupabaseAdmin();
    if (!admin) {
      return NextResponse.json(
        { ok: false, error: "Server deletion service not configured." },
        { status: 500 }
      );
    }

    const uid = authUser.id;

    // 1) Remove associated user data across tables (best-effort per table)
    const cleanupOps = [
      admin.from("ai_usage_daily").delete().eq("user_id", uid),
      admin.from("payout_requests").delete().eq("user_id", uid),
      admin.from("referrals").delete().eq("referee_id", uid),
      admin.from("referrals").delete().eq("referrer_id", uid),
      admin.from("referral_profiles").delete().eq("user_id", uid),
      admin.from("subscriptions").delete().eq("user_id", uid),
    ];
    await Promise.allSettled(cleanupOps);

    // 1b) Best-effort RevenueCat subscriber deletion if REVENUECAT_SECRET_API_KEY is configured
    const rcSecret = process.env.REVENUECAT_SECRET_API_KEY;
    if (rcSecret) {
      try {
        const rcResp = await fetch(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(uid)}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${rcSecret}` },
          signal: AbortSignal.timeout(8000),
        });
        if (!rcResp.ok && rcResp.status !== 404) {
          console.error(JSON.stringify({ event: "rc_delete_non_ok", user: uid.slice(0, 8), status: rcResp.status }));
        }
      } catch (rcErr) {
        console.error(JSON.stringify({ event: "rc_delete_failed", user: uid.slice(0, 8), msg: rcErr instanceof Error ? rcErr.message : "err" }));
      }
    }

    // 2) Permanently delete user from Supabase Auth
    const { error: delErr } = await admin.auth.admin.deleteUser(uid);
    if (delErr) {
      console.error(JSON.stringify({ event: "account_delete_error", user: uid.slice(0, 8), msg: delErr.message }));
      return NextResponse.json(
        {
          ok: false,
          error: "Could not complete account deletion. Contact support@codebluebank.com.",
          error_ar: "تعذر إتمام حذف الحساب حاليًا. تواصل مع support@codebluebank.com.",
        },
        { status: 500 }
      );
    }

    console.info(JSON.stringify({ event: "account_deleted", user: uid.slice(0, 8) }));
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Deletion error" },
      { status: 500 }
    );
  }
}
