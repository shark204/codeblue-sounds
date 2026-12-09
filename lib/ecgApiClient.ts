"use client";

import { supabase } from "@/lib/supabase";

export interface EcgApiError {
  status: number;
  authRequired?: boolean;
  quotaExceeded?: boolean;
  rateLimited?: boolean;
  timeout?: boolean;
  /** The route's own read on the backend it could not get an answer from, when it reports one. */
  backendState?: "cold" | "warm";
  message: string;
}

const CLIENT_COMPRESS_THRESHOLD_BYTES = 2 * 1024 * 1024; // 2 MB (safe below Vercel 4.5 MB limit)
const MAX_ECG_DIMENSION = 2400;

/**
 * Downscales & compresses large phone-camera ECG photos (> 2 MB) in-browser
 * so uploads stay well below Vercel's 4.5 MB serverless body cap while keeping
 * ECG grid lines & waveforms crisp.
 */
async function compressImageBlobIfNeeded(file: Blob, fileName: string): Promise<{ blob: Blob; name: string }> {
  const type = (file.type || "").toLowerCase();
  if (type === "application/pdf" || file.size <= CLIENT_COMPRESS_THRESHOLD_BYTES) {
    return { blob: file, name: fileName };
  }
  if (!type.startsWith("image/") || typeof window === "undefined" || typeof document === "undefined") {
    return { blob: file, name: fileName };
  }

  try {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("Image decode failed"));
        el.src = url;
      });
      const scale = Math.min(1, MAX_ECG_DIMENSION / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      const w = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
      const h = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) return { blob: file, name: fileName };
      ctx.drawImage(img, 0, 0, w, h);

      const compressed = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), "image/jpeg", 0.86)
      );
      if (compressed && compressed.size > 0 && compressed.size < file.size) {
        const nextName = fileName.replace(/\.[a-z0-9]+$/i, "") + ".jpg";
        return { blob: compressed, name: nextName };
      }
      return { blob: file, name: fileName };
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch {
    return { blob: file, name: fileName };
  }
}

/**
 * Sends an authenticated ECG analysis request to /api/ecg-analyze
 * attaching the user's Supabase Bearer JWT, compressing >2MB phone photos,
 * and handling cold-start timeouts.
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
          ? "يرجى تسجيل الدخول أولاً لاستخدام محرك تحليل رسم القلب (Fine-Tuned Model)."
          : "Please sign in first to use the Fine-Tuned Model ECG Engine.",
      },
    };
  }

  // Compress large phone photos before upload to avoid Vercel's 4.5 MB body cap
  const rawFile = fd.get("file");
  let uploadFd = fd;
  if (rawFile instanceof Blob && rawFile.size > CLIENT_COMPRESS_THRESHOLD_BYTES) {
    const origName = (rawFile as File).name || "ecg.jpg";
    const { blob, name } = await compressImageBlobIfNeeded(rawFile, origName);
    uploadFd = new FormData();
    uploadFd.append("file", blob, name);
    const hint = fd.get("layout_hint");
    if (typeof hint === "string" && hint) uploadFd.append("layout_hint", hint);
  }

  const resp = await fetch("/api/ecg-analyze", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: uploadFd,
    signal: AbortSignal.timeout(56_000),
  });

  const j = await resp.json().catch(() => null);
  if (resp.ok && j && j.ok) {
    return { ok: true, data: j as Record<string, unknown> };
  }

  const message =
    (isAr ? j?.error_ar || j?.error : j?.error) ||
    (resp.status === 413
      ? isAr
        ? "حجم الصورة كبير جدًا — يرجى تقليل حجم الملف عن 4 ميجابايت."
        : "File is too large — please upload an image or PDF under 4 MB."
      : resp.status === 504
      ? isAr
        ? "النموذج المُدرَّب (Fine-Tuned Model) يجري تشغيله الآن (Cold Start) — أعد المحاولة خلال ثوانٍ."
        : "Fine-Tuned Model is warming up (cold start) — please retry in a few seconds."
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
      backendState: j?.backend_state === "cold" || j?.backend_state === "warm" ? j.backend_state : undefined,
      message,
    },
  };
}

export function formatUtcResetCountdown(isAr: boolean): string {
  const now = new Date();
  const nextMid = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0);
  const diff = Math.max(0, Math.floor((nextMid - now.getTime()) / 1000));
  const h = String(Math.floor(diff / 3600)).padStart(2, "0");
  const m = String(Math.floor((diff % 3600) / 60)).padStart(2, "0");
  const sLeft = String(diff % 60).padStart(2, "0");
  return isAr ? `تتجدد محاولتك المجانية خلال ${h}:${m}:${sLeft}` : `Free reset in ${h}:${m}:${sLeft}`;
}
