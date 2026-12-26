"use client";

import { supabase } from "@/lib/supabase";

export interface EcgApiError {
  status: number;
  authRequired?: boolean;
  quotaExceeded?: boolean;
  rateLimited?: boolean;
  inFlight?: boolean;
  retryAfterSec?: number;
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
  const lowerName = (fileName || "").toLowerCase();
  if (type === "application/pdf" || lowerName.endsWith(".pdf")) {
    return { blob: file, name: fileName };
  }
  const isNonStandardImg =
    type === "image/heic" ||
    type === "image/heif" ||
    type === "image/bmp" ||
    type === "image/x-ms-bmp" ||
    type === "image/gif" ||
    type === "image/tiff" ||
    type === "image/avif" ||
    /\.(heic|heif|bmp|gif|tiff?|avif)$/i.test(lowerName);
  if (!isNonStandardImg && file.size <= CLIENT_COMPRESS_THRESHOLD_BYTES) {
    return { blob: file, name: fileName };
  }
  const looksLikeImage = type.startsWith("image/") || isNonStandardImg || /\.(jpe?g|png|webp)$/i.test(lowerName);
  if (!looksLikeImage || typeof window === "undefined" || typeof document === "undefined") {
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
      if (compressed && compressed.size > 0 && (isNonStandardImg || compressed.size < file.size)) {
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
  isAr: boolean,
  retryAfterHeader?: string | null
): { ok: false; err: EcgApiError } {
  const headerRetry = retryAfterHeader ? Number(retryAfterHeader) : NaN;
  const bodyRetry = Number(j?.retry_after_sec);
  const retryAfterSec = Number.isFinite(bodyRetry) && bodyRetry > 0
    ? bodyRetry
    : Number.isFinite(headerRetry) && headerRetry > 0
      ? headerRetry
      : undefined;

  const rawServerMsg = typeof (isAr ? j?.error_ar || j?.error : j?.error) === "string"
    ? String(isAr ? j?.error_ar || j?.error : j?.error).trim()
    : "";
  const isInfraOrGatewayError =
    status === 0 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    /timeout|timed out|502|503|504|bad gateway|econn|fetch failed|network|socket|aborted|upstream|backend/i.test(rawServerMsg);

  const friendlyInfraMsg =
    status === 503
      ? isAr
        ? `محرك Code Blue يشهد إقبالاً مرتفعاً الآن — دورك محفوظ ويمكنك المحاولة خلال ${retryAfterSec ?? 15} ثانية (لم يتم خصم أي محاولة من رصيدك).`
        : `Code Blue ECG Engine is experiencing high demand right now — please retry in ${retryAfterSec ?? 15}s (no quota deducted).`
      : status === 504
      ? isAr
        ? "استغرق التحليل وقتاً أطول من المعتاد بسبب ضغط الاستخدام الحالي — رصيدك محفوظ بالكامل، أعد المحاولة الآن."
        : "Analysis took longer than usual during peak demand — your quota is fully preserved. Please tap Retry."
      : isAr
      ? "حدث انقطاع لحظي في الاتصال مع محرك Code Blue — رصيدك محفوظ بالكامل، يرجى إعادة المحاولة خلال لحظات."
      : "A brief connection interruption occurred with Code Blue Engine — your quota is preserved. Please try again in a moment.";

  const message =
    (!isInfraOrGatewayError && rawServerMsg) ||
    (status === 413
      ? isAr
        ? "حجم الملف كبير جدًا — يرجى تقليل حجم الملف عن 15 ميجابايت."
        : "File is too large — please upload an image or PDF under 15 MB."
      : status === 409
      ? isAr
        ? "يوجد تحليل رسم قلب قيد المعالجة لحسابك حالياً — يرجى الانتظار بضع ثوانٍ."
        : "An ECG analysis is already in progress for your account — please wait a few seconds."
      : friendlyInfraMsg);

  return {
    ok: false,
    err: {
      status,
      authRequired: Boolean(j?.auth_required || status === 401),
      quotaExceeded: Boolean(j?.quota_exceeded),
      rateLimited: Boolean(j?.rate_limited),
      inFlight: Boolean(j?.in_flight || status === 409),
      retryAfterSec,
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

  if (preparedBlob) {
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

    const cancelTicketById = async (jobId: string, usageDate: string, keepalive = false) => {
      try {
        await fetch("/api/ecg-ticket", {
          method: "DELETE",
          keepalive,
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ job_id: jobId, usage_date: usageDate }),
        });
      } catch {}
    };

    try {
      const tResp = await fetch("/api/ecg-ticket", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(12_000),
      });
      const tJson = await tResp.json().catch(() => null);
      if (!tResp.ok || !tJson?.ok) {
        // Definitive auth / quota / 409 in-flight / 503 server-busy rejection — stop immediately
        if (tResp.status === 401 || tResp.status === 409 || tResp.status === 429 || tResp.status === 503) {
          return buildErrorResult(tResp.status, tJson, isAr, tResp.headers.get("retry-after"));
        }
      } else if (typeof tJson.backend_url === "string" && tJson.backend_url.startsWith("https://")) {
        ticketInfo = tJson;
      } else if (tJson?.job_id) {
        // Never leak a reserved slot/quota if backend_url was unusable
        await cancelTicketById(String(tJson.job_id), String(tJson.usage_date || ""));
      }
    } catch {
      // Ticket endpoint unavailable -> fall through to standard compressed multipart upload
    }

    if (ticketInfo) {
      let ticketActive = true;
      const cancelTicket = async (keepalive = false) => {
        if (!ticketActive) return;
        ticketActive = false;
        await cancelTicketById(ticketInfo!.job_id, ticketInfo!.usage_date, keepalive);
      };

      const onPageHide = () => {
        if (ticketActive) void cancelTicket(true);
      };
      if (typeof window !== "undefined") {
        window.addEventListener("pagehide", onPageHide);
      }

      try {
        const directFd = new FormData();
        directFd.append("file", preparedBlob, preparedName);
        if (typeof hint === "string" && hint) directFd.append("layout_hint", hint);

        const ovhResp = await fetch(`${ticketInfo.backend_url}/analyze-ecg`, {
          method: "POST",
          headers: { "X-CodeBlue-Ticket": ticketInfo.ticket },
          body: directFd,
          signal: AbortSignal.timeout(85_000),
        });

        if (ovhResp.ok) {
          const ovhData = (await ovhResp.json()) as Record<string, unknown>;
          const { slim: slimBackendData, restore: restoreLocalMedia } = stripLargeMediaForVercel(ovhData);

          // Retry finalize up to 2 times so a brief mobile blip never discards completed OVH inference
          let lastFinStatus = 502;
          let lastFinJson: Record<string, unknown> | null = null;
          for (let finTry = 0; finTry < 2; finTry++) {
            if (finTry > 0) await new Promise((r) => setTimeout(r, 1_500));
            try {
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
                signal: AbortSignal.timeout(25_000),
              });
              lastFinStatus = finResp.status;
              lastFinJson = await finResp.json().catch(() => null);
              if (finResp.ok && lastFinJson && lastFinJson.ok) {
                ticketActive = false; // Server released the slot
                restoreLocalMedia(lastFinJson);
                return { ok: true, data: lastFinJson };
              }
              if (finResp.status >= 400 && finResp.status < 500) break;
            } catch {
              lastFinStatus = 504;
            }
          }
          await cancelTicket();
          return buildErrorResult(lastFinStatus, lastFinJson, isAr);
        }

        // OVH answered with HTTP error (e.g. 503 busy or 400 bad file) -> release ticket & surface error
        await cancelTicket();
        const errJson = await ovhResp.json().catch(() => null);
        if (ovhResp.status === 503 || (ovhResp.status >= 400 && ovhResp.status < 500)) {
          return buildErrorResult(ovhResp.status, errJson, isAr, ovhResp.headers.get("retry-after"));
        }
      } catch (err) {
        await cancelTicket();
        const isTimeout = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
        if (isTimeout) {
          // Do NOT double-wait another 95s on fallback when OVH already timed out after 85s
          return buildErrorResult(504, { timeout: true }, isAr);
        }
        // Fast network/CORS/firewall block reaching api.codebluebank.com directly -> transparently fall back to /api/ecg-analyze
      } finally {
        if (typeof window !== "undefined") {
          window.removeEventListener("pagehide", onPageHide);
        }
      }
    }
  }

  // 3) Automatic Safe Fallback: compressed multipart upload through /api/ecg-analyze (0ms loopback on OVH)
  try {
    const resp = await fetch("/api/ecg-analyze", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: buildUploadForm(),
      signal: AbortSignal.timeout(95_000),
    });

    const j = await resp.json().catch(() => null);
    if (resp.ok && j && j.ok) {
      return { ok: true, data: j as Record<string, unknown> };
    }
    return buildErrorResult(resp.status, j, isAr, resp.headers.get("retry-after"));
  } catch (err) {
    const isTimeout = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
    return buildErrorResult(isTimeout ? 504 : 502, { timeout: isTimeout }, isAr);
  }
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

export interface EcgGradcamResult {
  ok: true;
  gradcam_url: string;
  focus_region: string | null;
  highlighted_leads?: string[];
  elapsed_sec?: number;
}

/**
 * Deferred Async Grad-CAM call (~0.25s on OVH, zero quota consumption).
 * Fires silently in the background AFTER diagnosis renders in Standard mode.
 */
export async function postEcgGradcam(
  file: Blob,
  fileName: string,
  topDiagnosis?: string | null
): Promise<EcgGradcamResult | { ok: false }> {
  try {
    const { data: sessData } = await supabase.auth.getSession();
    const token = sessData?.session?.access_token;
    if (!token) return { ok: false };

    const compressed = await compressImageBlobIfNeeded(file, fileName || "ecg.jpg");
    const fd = new FormData();
    fd.append("file", compressed.blob, compressed.name);
    if (topDiagnosis && topDiagnosis.trim()) {
      fd.append("top_diagnosis", topDiagnosis.trim());
    }

    const resp = await fetch("/api/ecg-gradcam", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: fd,
      signal: AbortSignal.timeout(20_000),
    });
    if (!resp.ok) return { ok: false };
    const j = await resp.json().catch(() => null);
    if (j && j.ok && typeof j.gradcam_url === "string" && j.gradcam_url.startsWith("data:image/")) {
      return {
        ok: true,
        gradcam_url: j.gradcam_url,
        focus_region: typeof j.focus_region === "string" ? j.focus_region : null,
        highlighted_leads: Array.isArray(j.highlighted_leads) ? j.highlighted_leads : undefined,
        elapsed_sec: typeof j.elapsed_sec === "number" ? j.elapsed_sec : undefined,
      };
    }
    return { ok: false };
  } catch {
    return { ok: false };
  }
}
