import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin, verifyBearerUser } from "@/lib/supabaseAdmin";
import { acquireEcgSlot, releaseEcgSlot } from "@/lib/ecgSlotGate";

export const runtime = "nodejs";

// Always hand the browser a public HTTPS endpoint (never an internal loopback like http://127.0.0.1:8080)
const PUBLIC_BACKEND_URL = (
  process.env.NEXT_PUBLIC_ECG_BACKEND_URL ||
  (process.env.ECG_BACKEND_URL && process.env.ECG_BACKEND_URL.startsWith("https://")
    ? process.env.ECG_BACKEND_URL
    : "") ||
  "https://api.codebluebank.com"
).replace(/\/+$/, "");

function signTicket(userId: string): string {
  const secret = process.env.ECG_TICKET_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || "codeblue-direct";
  const exp = Math.floor(Date.now() / 1000) + 180; // 3-minute validity for slow mobile uploads
  const payload = `${userId}.${exp}`;
  const sig = crypto.createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

async function refundDailyQuota(
  admin: ReturnType<typeof getSupabaseAdmin>,
  userId: string,
  usageDateUtc: string
): Promise<void> {
  if (!admin) return;
  try {
    const { data: row } = await admin
      .from("ai_usage_daily")
      .select("usage_count")
      .eq("user_id", userId)
      .eq("feature", "ecg")
      .eq("usage_date", usageDateUtc)
      .maybeSingle();
    const cur = Number(row?.usage_count ?? 0);
    if (cur > 0) {
      await admin
        .from("ai_usage_daily")
        .update({ usage_count: cur - 1, updated_at: new Date().toISOString() })
        .eq("user_id", userId)
        .eq("feature", "ecg")
        .eq("usage_date", usageDateUtc);
    }
  } catch {
    // non-blocking
  }
}

/**
 * Issues a lightweight (<500 B) authorized upload ticket so the browser can send
 * the compressed ECG image directly to OVH (api.codebluebank.com), bypassing
 * Vercel Fast Origin Transfer for both the uploaded image and the ~5 MB Grad-CAM response.
 */
export async function POST(req: NextRequest) {
  const authUser = await verifyBearerUser(req.headers.get("authorization"));
  if (!authUser) {
    return NextResponse.json(
      {
        ok: false,
        auth_required: true,
        error: "Please sign in to analyze ECG images.",
        error_ar: "يرجى تسجيل الدخول أولاً لتحليل صور رسم القلب.",
      },
      { status: 401 }
    );
  }

  const admin = getSupabaseAdmin();
  const usageDateUtc = new Date().toISOString().slice(0, 10);
  let quotaInfo: { is_pro: boolean; daily_limit: number; used: number; remaining: number } | null = null;
  let quotaConsumed = false;

  if (admin && !authUser.isAdmin) {
    const { data: rpcData, error: rpcErr } = await admin.rpc("check_and_increment_usage", {
      p_user_id: authUser.id,
      p_feature: "ecg",
      p_free_limit: 1,
      p_pro_limit: 20,
    });

    if (rpcErr) {
      return NextResponse.json(
        {
          ok: false,
          error: "Unable to verify daily subscription quota. Please try again.",
          error_ar: "تعذر التحقق من رصيدك اليومي مؤقتًا. يرجى المحاولة مجددًا.",
        },
        { status: 503 }
      );
    }

    if (rpcData) {
      quotaInfo = {
        is_pro: Boolean(rpcData.is_pro),
        daily_limit: Number(rpcData.daily_limit ?? 1),
        used: Number(rpcData.used ?? 0),
        remaining: Number(rpcData.remaining ?? 0),
      };
      if (rpcData.allowed) quotaConsumed = true;
      if (!rpcData.allowed) {
        return NextResponse.json(
          {
            ok: false,
            quota_exceeded: true,
            quota: quotaInfo,
            error: rpcData.is_pro
              ? "Daily Pro limit reached (20 analyses/day). Resets at midnight UTC."
              : "Daily free limit reached (1 ECG analysis/day). Upgrade to Pro for 20 analyses/day.",
            error_ar: rpcData.is_pro
              ? "وصلت للحد اليومي لباقة Pro (20 تحليلًا يوميًا). يتجدد تلقائيًا غدًا."
              : "انتهى التحليل المجاني اليومي (تحليل واحد يوميًا). اشترك في Pro للحصول على 20 تحليلًا يوميًا.",
          },
          { status: 429 }
        );
      }
    }
  }

  const slotRes = await acquireEcgSlot(
    admin,
    authUser.id,
    quotaInfo?.daily_limit ?? (authUser.isAdmin ? 999999 : 20),
    authUser.isAdmin
  );
  if (!slotRes.ok) {
    if (quotaConsumed) await refundDailyQuota(admin, authUser.id, usageDateUtc);
    return slotRes.response;
  }

  return NextResponse.json({
    ok: true,
    backend_url: PUBLIC_BACKEND_URL,
    ticket: signTicket(authUser.id),
    job_id: slotRes.slot.jobId,
    slot_released_flag: slotRes.slot.released,
    usage_date: usageDateUtc,
    quota: quotaInfo,
  });
}

/** Releases a reserved slot and refunds daily quota if the direct OVH call failed or fell back. */
export async function DELETE(req: NextRequest) {
  const authUser = await verifyBearerUser(req.headers.get("authorization"));
  if (!authUser) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const admin = getSupabaseAdmin();
  try {
    const body = await req.json();
    const jobId = typeof body?.job_id === "string" ? body.job_id : "";
    const usageDate = typeof body?.usage_date === "string" ? body.usage_date : new Date().toISOString().slice(0, 10);
    if (jobId) {
      await releaseEcgSlot(
        admin,
        { jobId, userId: authUser.id, slotPosition: 1, etaSec: 15, released: false },
        false
      );
    }
    if (!authUser.isAdmin) {
      await refundDailyQuota(admin, authUser.id, usageDate);
    }
  } catch {
    // ignore malformed cancel
  }
  return NextResponse.json({ ok: true });
}
