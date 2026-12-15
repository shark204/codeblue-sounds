import crypto from "crypto";
import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";

export interface AcquiredEcgSlot {
  jobId: string;
  userId: string;
  slotPosition: number;
  etaSec: number;
  released: boolean;
}

export type SlotAcquireResult =
  | { ok: true; slot: AcquiredEcgSlot }
  | { ok: false; response: NextResponse };

/**
 * Atomic 2-slot server concurrency gate + rolling 24h Reserve/Commit/Release quota
 * backed by public.acquire_ecg_slot / public.release_ecg_slot in Supabase Postgres.
 *
 * - Max 2 active/queued ECG requests globally (1 running ~15s + 1 waiting ~30s)
 * - Any 3rd concurrent request gets immediate HTTP 503 SERVER_BUSY (no quota deducted)
 * - Max 1 in-flight request per user (HTTP 409 USER_IN_FLIGHT)
 * - Released immediately on completion (zero 5-minute cooldown after result appears)
 */
export async function acquireEcgSlot(
  admin: SupabaseClient | null,
  userId: string,
  dailyLimit: number,
  isAdmin: boolean
): Promise<SlotAcquireResult> {
  const jobId = crypto.randomUUID();
  if (!admin) {
    return {
      ok: true,
      slot: { jobId, userId, slotPosition: 1, etaSec: 15, released: false },
    };
  }

  const effectiveLimit = isAdmin ? 999999 : Math.max(1, dailyLimit);
  const { data, error } = await admin.rpc("acquire_ecg_slot", {
    p_user_id: userId,
    p_job_id: jobId,
    p_daily_limit: effectiveLimit,
  });

  if (error) {
    // Graceful fallback if SQL migration isn't applied yet so production never breaks
    console.error(JSON.stringify({ event: "ecg_slot_rpc_error", msg: error.message }));
    return {
      ok: true,
      slot: { jobId, userId, slotPosition: 1, etaSec: 15, released: true },
    };
  }

  const res = (data || {}) as {
    ok?: boolean;
    code?: string;
    retry_after_sec?: number;
    slot_position?: number;
    eta_sec?: number;
    used?: number;
    limit?: number;
  };

  if (res.ok) {
    return {
      ok: true,
      slot: {
        jobId,
        userId,
        slotPosition: Number(res.slot_position ?? 1),
        etaSec: Number(res.eta_sec ?? 15),
        released: false,
      },
    };
  }

  if (res.code === "SERVER_BUSY") {
    const retrySec = Number(res.retry_after_sec ?? 20);
    return {
      ok: false,
      response: NextResponse.json(
        {
          ok: false,
          server_busy: true,
          error_code: "SERVER_BUSY",
          retry_after_sec: retrySec,
          error: `The ECG server is currently processing 2 scans (max capacity). Please retry in ${retrySec} seconds — this attempt was NOT deducted from your quota.`,
          error_ar: `السيرفر مشغول حاليًا بمعالجة حالتين (الحد الأقصى). جرّب مرة أخرى خلال ${retrySec} ثانية — لم يتم خصم أي محاولة من رصيدك.`,
        },
        { status: 503, headers: { "Retry-After": String(retrySec) } }
      ),
    };
  }

  if (res.code === "USER_IN_FLIGHT") {
    return {
      ok: false,
      response: NextResponse.json(
        {
          ok: false,
          in_flight: true,
          error_code: "USER_IN_FLIGHT",
          error: "You already have an ECG analysis in progress. Please wait a few seconds for it to finish.",
          error_ar: "لديك تحليل رسم قلب قيد المعالجة حاليًا. يرجى الانتظار بضع ثوانٍ حتى تظهر النتيجة.",
        },
        { status: 409 }
      ),
    };
  }

  if (res.code === "QUOTA_EXCEEDED") {
    const limit = Number(res.limit ?? effectiveLimit);
    return {
      ok: false,
      response: NextResponse.json(
        {
          ok: false,
          quota_exceeded: true,
          error_code: "QUOTA_EXCEEDED",
          error:
            limit > 1
              ? `24-hour Pro limit reached (${limit} analyses). Your quota refills automatically as older scans pass 24 hours.`
              : "24-hour free limit reached (1 ECG analysis). Upgrade to Pro for 20 analyses/day.",
          error_ar:
            limit > 1
              ? `وصلت للحد اليومي لباقة Pro (${limit} تحليلًا خلال 24 ساعة). يتجدد رصيدك تلقائيًا.`
              : "انتهت محاولتك المجانية خلال 24 ساعة. اشترك في Pro للحصول على 20 تحليلًا يوميًا.",
        },
        { status: 429 }
      ),
    };
  }

  return {
    ok: true,
    slot: { jobId, userId, slotPosition: 1, etaSec: 15, released: true },
  };
}

/**
 * Releases the in-flight lock immediately (zero 5-minute cooldown after result appears)
 * and commits or refunds the reserved quota event atomically.
 */
export async function releaseEcgSlot(
  admin: SupabaseClient | null,
  slot: AcquiredEcgSlot | null,
  succeeded: boolean
): Promise<void> {
  if (!admin || !slot || slot.released) return;
  slot.released = true;
  try {
    await admin.rpc("release_ecg_slot", {
      p_job_id: slot.jobId,
      p_user_id: slot.userId,
      p_succeeded: succeeded,
    });
  } catch (err) {
    console.error(
      JSON.stringify({
        event: "ecg_slot_release_error",
        job_id: slot.jobId,
        msg: err instanceof Error ? err.message : "unknown",
      })
    );
  }
}
