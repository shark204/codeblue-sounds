"use client";

import { supabase } from "@/lib/supabase";

export interface EcgApiError {
  status: number;
  authRequired?: boolean;
  quotaExceeded?: boolean;
  rateLimited?: boolean;
  timeout?: boolean;
  message: string;
}

/**
 * Sends an authenticated ECG analysis request to /api/ecg-analyze
 * attaching the user's Supabase Bearer JWT and handling cold-start timeouts.
 */
export async function postEcgAnalyze(
  fd: FormData,
  isAr: boolean
): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; err: EcgApiError }> {
  const { data: sess } = await supabase.auth.getSession();
  const token = sess.session?.access_token || "";

  if (!token) {
    return {
      ok: false,
      err: {
        status: 401,
        authRequired: true,
        message: isAr
          ? "يرجى تسجيل الدخول أولاً لاستخدام محرك تحليل رسم القلب بالذكاء الاصطناعي."
          : "Please sign in first to use the AI ECG Diagnostic Engine.",
      },
    };
  }

  const resp = await fetch("/api/ecg-analyze", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: fd,
    signal: AbortSignal.timeout(58_000),
  });

  const j = await resp.json().catch(() => null);
  if (resp.ok && j && j.ok) {
    return { ok: true, data: j as Record<string, unknown> };
  }

  const message =
    (isAr ? j?.error_ar || j?.error : j?.error) ||
    (resp.status === 504
      ? isAr
        ? "محرك الذكاء الاصطناعي يجري تشغيله الآن (Cold Start) — أعد المحاولة خلال ثوانٍ."
        : "AI engine is warming up (cold start) — please retry in a few seconds."
      : isAr
      ? "تعذر إتمام تحليل رسم القلب حاليًا. حاول مرة أخرى."
      : "Unable to complete ECG analysis right now. Please retry.");

  return {
    ok: false,
    err: {
      status: resp.status,
      authRequired: Boolean(j?.auth_required || resp.status === 401),
      quotaExceeded: Boolean(j?.quota_exceeded),
      rateLimited: Boolean(j?.rate_limited),
      timeout: Boolean(j?.timeout || resp.status === 504),
      message,
    },
  };
}
