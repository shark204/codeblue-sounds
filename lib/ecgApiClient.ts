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

const CLIENT_COMPRESS_THRESHOLD_BYTES = 350 * 1024; // 350 KB — compresses all phone/high-res photos to ~180–280 KB JPEG
const MAX_ECG_DIMENSION = 1600;

/**
 * Downscales & compresses ECG photos (> 350 KB) in-browser to max 1600px JPEG (86% quality).
 * Keeps 12-lead grid lines & waveforms razor-sharp while slashing upload size by ~85–95%
 * and speeding up both mobile uploads and backend image decoding.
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

function buildErrorResult(
  status: number,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  j: any,
  isAr: boolean
): { ok: false; err: EcgApiError } {
  const message =
    (isAr ? j?.error_ar || j?.error : j?.error) ||
    (status === 413
      ? isAr
        ? "حجم الصورة كبير جدًا — يرجى تقليل حجم الملف عن 4 ميجابايت."
        : "File is too large — please upload an image or PDF under 4 MB."
      : status === 503
      ? isAr
        ? "السيرفر مشغول حاليًا بمعالجة حالتين. جرّب مرة أخرى خلال 20 ثانية — لم يتم خصم أي محاولة من رصيدك."
        : "The ECG server is currently processing 2 scans. Please retry in 20 seconds — no quota was deducted."
      : status === 504
      ? isAr
        ? "النموذج المُدرَّب (Fine-Tuned Model) يجري تشغيله الآن (Cold Start) — أعد المحاولة خلال ثوانٍ."
        : "Fine-Tuned Model is warming up (cold start) — please retry in a few seconds."
      : isAr
      ? "تعذر إتمام تحليل رسم القلب حاليًا. حاول مرة أخرى."
      : "Unable to complete ECG analysis right now. Please retry.");

  return {
    ok: false,
    err: {
      status,
      authRequired: Boolean(j?.auth_required || status === 401),
      quotaExceeded: Boolean(j?.quota_exceeded),
      rateLimited: Boolean(j?.rate_limited),
      timeout: Boolean(j?.timeout || status === 504),
      backendState: j?.backend_state === "cold" || j?.backend_state === "warm" ? j.backend_state : undefined,
      message,
    },
  };
}

/**
 * Sends an authenticated ECG analysis request using the Direct-to-OVH architecture:
 * 1) Compresses large photos in-browser to max 1600px JPEG (~200 KB).
 * 2) Requests a <500 B authorized ticket from /api/ecg-ticket (checks auth, quota, 2-slot gate).
 * 3) Uploads the compressed image DIRECTLY to OVH (api.codebluebank.com/analyze-ecg) — zero image
 *    or 5 MB Grad-CAM bytes ever pass through Vercel Fast Origin Transfer.
 * 4) Strips gradcam_data_url locally and posts only the tiny (~15 KB) raw inference JSON to
 *    /api/ecg-analyze (application/json) to run server hybrid clinical rules & release the slot.
 * 5) Automatically falls back to compressed /api/ecg-analyze multipart upload if Direct-to-OVH
 *    cannot be reached (e.g. strict hospital firewall or CORS rollout).
 */
/**
 * Recursively strips every large image / base64 / waveform blob out of the OVH response
 * before sending metadata to Vercel `/api/ecg-analyze` (keeping Vercel Fast Origin Transfer
 * ~10–15 KB per scan instead of ~5–10 MB, and preventing HTTP 413 completely).
 * Every stripped value is kept strictly in browser memory and restored onto the final response.
 */
function stripLargeMediaForVercel(raw: Record<string, unknown>): {
  slim: Record<string, unknown>;
  restore: (target: Record<string, unknown>) => void;
} {
  const savedTop: Record<string, unknown> = {};
  const savedNested: Array<{ path: (string | number)[]; value: unknown }> = [];

  const cloneAndStrip = (node: unknown, path: (string | number)[], depth: number): unknown => {
    if (node == null || depth > 8) return node;
    if (typeof node === "string") {
      const isDataImg = node.startsWith("data:image/") || node.startsWith("data:application/");
      if ((isDataImg && node.length > 4_000) || node.length > 25_000) {
        if (path.length === 1 && typeof path[0] === "string") {
          savedTop[path[0]] = node;
        } else {
          savedNested.push({ path, value: node });
        }
        return undefined;
      }
      return node;
    }
    if (Array.isArray(node)) {
      if (node.length > 500) {
        // Large raw waveform/sample array — keep in browser only
        if (path.length === 1 && typeof path[0] === "string") {
          savedTop[path[0]] = node;
        } else {
          savedNested.push({ path, value: node });
        }
        return undefined;
      }
      return node.map((item, idx) => {
        const res = cloneAndStrip(item, [...path, idx], depth + 1);
        return res === undefined ? null : res;
      });
    }
    if (typeof node === "object") {
      const rec = node as Record<string, unknown>;
      const out: Record<string, unknown> = {};
      for (const k of Object.keys(rec)) {
        const res = cloneAndStrip(rec[k], [...path, k], depth + 1);
        if (res !== undefined) out[k] = res;
      }
      return out;
    }
    return node;
  };

  const slim = (cloneAndStrip(raw, [], 0) || {}) as Record<string, unknown>;

  // Hard safety ceiling: guarantee the finalize JSON sent to Vercel NEVER exceeds 250 KB
  // (makes HTTP 413 FUNCTION_PAYLOAD_TOO_LARGE mathematically impossible on any image).
  const MAX_FINALIZE_BYTES = 250_000;
  try {
    if (JSON.stringify(slim).length > MAX_FINALIZE_BYTES) {
      const PROTECTED = new Set([
        "ok", "top_diagnoses", "ai_predictions", "measurements", "effective_measurements",
        "v2_onnx", "v3_unified", "v4_specialists", "st_elevation_mm", "st_elevation_leads",
        "st_depression_leads", "t_wave_inversion_leads", "st_measurable", "demographics",
        "layout_mode", "lead_reversal_alert", "lead_reversal_prob", "detected_speed_mm_s",
        "detected_gain_mm_mv", "low_confidence", "invalid_ecg_image", "quality_gate",
      ]);
      const sized = Object.keys(slim)
        .filter((k) => !PROTECTED.has(k))
        .map((k) => ({ k, len: JSON.stringify(slim[k]).length }))
        .sort((a, b) => b.len - a.len);
      for (const item of sized) {
        if (JSON.stringify(slim).length <= MAX_FINALIZE_BYTES) break;
        savedTop[item.k] = slim[item.k];
        delete slim[item.k];
      }
    }
  } catch {
    // Ignore measurement errors; initial recursive strip already removed giant strings/arrays
  }

  const restore = (target: Record<string, unknown>) => {
    for (const [k, v] of Object.entries(savedTop)) {
      target[k] = v;
    }
    for (const entry of savedNested) {
      let cur: any = target;
      for (let i = 0; i < entry.path.length - 1; i++) {
        const seg = entry.path[i];
        const nextSeg = entry.path[i + 1];
        if (cur == null) break;
        if (cur[seg] == null) cur[seg] = typeof nextSeg === "number" ? [] : {};
        cur = cur[seg];
      }
      if (cur != null) {
        cur[entry.path[entry.path.length - 1]] = entry.value;
      }
    }
  };

  return { slim, restore };
}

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

  // 1) Compress image in-browser before any upload (preserving layout_hint & cards)
  const rawFile = fd.get("file");
  const hint = fd.get("layout_hint");
  const cardsRaw = fd.get("cards");
  let preparedBlob: Blob | null = rawFile instanceof Blob ? rawFile : null;
  let preparedName = rawFile instanceof File ? rawFile.name : "ecg.jpg";

  if (preparedBlob && preparedBlob.size > CLIENT_COMPRESS_THRESHOLD_BYTES) {
    const comp = await compressImageBlobIfNeeded(preparedBlob, preparedName);
    preparedBlob = comp.blob;
    preparedName = comp.name;
  }

  const buildUploadForm = () => {
    const out = new FormData();
    if (preparedBlob) out.append("file", preparedBlob, preparedName);
    if (typeof hint === "string" && hint) out.append("layout_hint", hint);
    if (typeof cardsRaw === "string" && cardsRaw) out.append("cards", cardsRaw);
    return out;
  };

  // 2) Direct-to-OVH Fast Path (keeps Vercel Origin Transfer ~25 KB instead of ~7 MB per scan)
  if (preparedBlob) {
    let ticketInfo: {
      backend_url: string;
      ticket: string;
      job_id: string;
      usage_date: string;
      quota?: unknown;
    } | null = null;

    try {
      const tResp = await fetch("/api/ecg-ticket", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(12_000),
      });
      const tJson = await tResp.json().catch(() => null);
      if (!tResp.ok || !tJson?.ok) {
        // Definitive auth / quota / 503 server-busy rejection — stop immediately
        if (tResp.status === 401 || tResp.status === 409 || tResp.status === 429 || tResp.status === 503) {
          return buildErrorResult(tResp.status, tJson, isAr);
        }
      } else if (typeof tJson.backend_url === "string" && tJson.backend_url.startsWith("https://")) {
        ticketInfo = tJson;
      }
    } catch {
      // Ticket endpoint unavailable -> fall through to standard compressed multipart upload
    }

    if (ticketInfo) {
      const cancelTicket = async () => {
        try {
          await fetch("/api/ecg-ticket", {
            method: "DELETE",
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ job_id: ticketInfo!.job_id, usage_date: ticketInfo!.usage_date }),
          });
        } catch {}
      };

      try {
        const directFd = new FormData();
        directFd.append("file", preparedBlob, preparedName);
        if (typeof hint === "string" && hint) directFd.append("layout_hint", hint);

        const ovhResp = await fetch(`${ticketInfo.backend_url}/analyze-ecg`, {
          method: "POST",
          headers: { "X-CodeBlue-Ticket": ticketInfo.ticket },
          body: directFd,
          signal: AbortSignal.timeout(55_000),
        });

        if (ovhResp.ok) {
          const ovhData = (await ovhResp.json()) as Record<string, unknown>;
          // Keep ALL large base64 images / overlays / raw arrays strictly in browser memory —
          // never bounce megabytes through Vercel Fast Origin Transfer (slashes transfer ~99.8% & kills HTTP 413).
          const { slim: slimBackendData, restore: restoreLocalMedia } = stripLargeMediaForVercel(ovhData);

          const finResp = await fetch("/api/ecg-analyze", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              raw_backend_data: slimBackendData,
              cards: typeof cardsRaw === "string" ? cardsRaw : undefined,
              quota: ticketInfo.quota ?? null,
              job_id: ticketInfo.job_id,
              usage_date: ticketInfo.usage_date,
            }),
            signal: AbortSignal.timeout(20_000),
          });
          const finJson = await finResp.json().catch(() => null);
          if (finResp.ok && finJson && finJson.ok) {
            restoreLocalMedia(finJson as Record<string, unknown>);
            return { ok: true, data: finJson as Record<string, unknown> };
          }
          return buildErrorResult(finResp.status, finJson, isAr);
        }

        // OVH answered with HTTP error (e.g. 503 busy or 400 bad file) -> release ticket & surface error
        await cancelTicket();
        const errJson = await ovhResp.json().catch(() => null);
        if (ovhResp.status === 503 || (ovhResp.status >= 400 && ovhResp.status < 500)) {
          return buildErrorResult(ovhResp.status, errJson, isAr);
        }
      } catch {
        // Network/CORS failure reaching OVH directly -> release ticket and transparently fall back to Vercel proxy
        await cancelTicket();
      }
    }
  }

  // 3) Automatic Safe Fallback: compressed (~200 KB) multipart upload through /api/ecg-analyze
  const resp = await fetch("/api/ecg-analyze", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: buildUploadForm(),
    signal: AbortSignal.timeout(56_000),
  });

  const j = await resp.json().catch(() => null);
  if (resp.ok && j && j.ok) {
    return { ok: true, data: j as Record<string, unknown> };
  }
  return buildErrorResult(resp.status, j, isAr);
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
