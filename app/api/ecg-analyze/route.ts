import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin, verifyBearerUser } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";
export const maxDuration = 60;

const DENSENET_BACKEND_URL = (
  process.env.ECG_BACKEND_URL ||
  process.env.NEXT_PUBLIC_ECG_BACKEND_URL ||
  "https://mohama2468d--codeblue-ecg-ai-fastapi-app.modal.run"
).replace(/\/+$/, "");

const MAX_FILE_BYTES = Math.floor(4.2 * 1024 * 1024); // 4.2 MB (Vercel 4.5 MB ceiling)
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQ = 6;

const ALLOWED_MIME = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

const burstHits = new Map<string, number[]>();

function checkBurstLimit(key: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const prev = (burstHits.get(key) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (prev.length >= RATE_MAX_REQ) {
    const oldest = prev[0] || now;
    const retryAfterSec = Math.max(1, Math.ceil((RATE_WINDOW_MS - (now - oldest)) / 1000));
    burstHits.set(key, prev);
    return { allowed: false, retryAfterSec };
  }
  prev.push(now);
  burstHits.set(key, prev);
  if (burstHits.size > 2000) {
    for (const [k, arr] of burstHits.entries()) {
      if (arr.every((t) => now - t >= RATE_WINDOW_MS)) burstHits.delete(k);
    }
  }
  return { allowed: true, retryAfterSec: 0 };
}

function hasValidMagicBytes(buf: Uint8Array): boolean {
  if (buf.length < 4) return false;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return true;
  // PNG: 89 50 4E 47
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return true;
  // PDF: %PDF
  if (buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46) return true;
  // WEBP: RIFF....WEBP
  if (
    buf.length >= 12 &&
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return true;
  }
  return false;
}

async function callModalWithRetry(
  fileBytes: ArrayBuffer,
  fileName: string,
  fileType: string,
  layoutHint: string | null
): Promise<{ resp: Response; attempts: number }> {
  const timeouts = [26_000, 22_000];
  let lastErr: unknown = null;

  for (let i = 0; i < timeouts.length; i++) {
    try {
      const outForm = new FormData();
      const blob = new Blob([fileBytes], { type: fileType || "image/png" });
      outForm.append("file", blob, fileName);
      if (layoutHint) outForm.append("layout_hint", layoutHint);

      const resp = await fetch(`${DENSENET_BACKEND_URL}/analyze-ecg`, {
        method: "POST",
        body: outForm,
        signal: AbortSignal.timeout(timeouts[i]),
      });

      if (resp.ok || (resp.status >= 400 && resp.status < 500)) {
        return { resp, attempts: i + 1 };
      }

      // Retry once on transient 502/503/504 (Modal cold start)
      if (i === 0 && (resp.status === 502 || resp.status === 503 || resp.status === 504)) {
        await new Promise((r) => setTimeout(r, 1400));
        continue;
      }
      return { resp, attempts: i + 1 };
    } catch (err) {
      lastErr = err;
      if (i === 0) {
        await new Promise((r) => setTimeout(r, 1400));
        continue;
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("Modal backend timeout");
}

async function refundDailyQuotaOnce(
  admin: ReturnType<typeof getSupabaseAdmin>,
  userId: string,
  usageDateUtc: string,
  state: { refunded: boolean }
) {
  if (!admin || state.refunded) return;
  state.refunded = true;
  try {
    const { data: rowsUpdated, error: rpcErr } = await admin.rpc("refund_daily_usage", {
      p_user_id: userId,
      p_feature: "ecg",
      p_usage_date: usageDateUtc,
    });
    if (!rpcErr) {
      if (Number(rowsUpdated ?? 0) === 0) {
        console.warn(JSON.stringify({ event: "ecg_quota_refund_noop", user: userId.slice(0, 8), usageDateUtc }));
      }
      return;
    }
    // Fallback if atomic SQL RPC has not been installed yet
    const { data } = await admin
      .from("ai_usage_daily")
      .select("usage_count")
      .eq("user_id", userId)
      .eq("feature", "ecg")
      .eq("usage_date", usageDateUtc)
      .maybeSingle();
    if (data && Number(data.usage_count) > 0) {
      await admin
        .from("ai_usage_daily")
        .update({ usage_count: Math.max(0, Number(data.usage_count) - 1) })
        .eq("user_id", userId)
        .eq("feature", "ecg")
        .eq("usage_date", usageDateUtc);
    }
  } catch (e) {
    console.error(JSON.stringify({ event: "ecg_quota_refund_err", user: userId.slice(0, 8), msg: e instanceof Error ? e.message : "err" }));
  }
}

export async function POST(req: NextRequest) {
  const startedAt = Date.now();
  let quotaConsumedForUser: string | null = null;
  const usageDateUtc = new Date().toISOString().slice(0, 10);
  const refundState = { refunded: false };
  try {
    // 1) Mandatory Authentication (prevents unauthenticated AI cost abuse)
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

    // 2) Burst Rate Limiting (6 req / min per user, bypassed for Admin)
    if (!authUser.isAdmin) {
      const rate = checkBurstLimit(authUser.id);
      if (!rate.allowed) {
        return NextResponse.json(
          {
            ok: false,
            rate_limited: true,
            error: `Too many requests. Please wait ${rate.retryAfterSec}s before analyzing another ECG.`,
            error_ar: `طلبات متكررة سريعة. يرجى الانتظار ${rate.retryAfterSec} ثانية قبل التحليل التالي.`,
          },
          { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
        );
      }
    }

    // 3) Validate File Presence, Size (<= 12 MB), MIME & Binary Magic Bytes BEFORE consuming quota
    const form = await req.formData();
    const file = form.get("file");
    if (!file || !(file instanceof Blob)) {
      return NextResponse.json({ ok: false, error: "Missing ECG image or PDF file." }, { status: 400 });
    }

    if (file.size === 0 || file.size > MAX_FILE_BYTES) {
      return NextResponse.json(
        {
          ok: false,
          error: "File exceeds 4 MB. If uploading a large PDF, please take a screenshot or photo of the ECG and upload it as an image.",
          error_ar: "حجم الملف أكبر من 4 ميجابايت. إذا كان ملف PDF كبيرًا، يرجى أخذ لقطة شاشة (Screenshot) أو تصوير الورقة ورفعها كصورة.",
        },
        { status: 413 }
      );
    }

    const fileName = (file as File).name || "ecg.png";
    const declaredType = (file.type || "").toLowerCase();
    const fileBuf = await file.arrayBuffer();
    const headerBytes = new Uint8Array(fileBuf.slice(0, 16));

    if ((declaredType && !ALLOWED_MIME.has(declaredType)) || !hasValidMagicBytes(headerBytes)) {
      return NextResponse.json(
        {
          ok: false,
          error: "Unsupported format (HEIC is not supported). Please upload a JPG, PNG, WebP image, or PDF.",
          error_ar: "صيغة الملف غير مدعومة (صيغة HEIC غير مدعومة مباشرة). يرجى رفع صورة JPG أو PNG أو WebP أو ملف PDF.",
        },
        { status: 415 }
      );
    }

    // 4) Atomic Server-Side Daily Quota Enforcement via Supabase RPC (bypassed for Admin)
    const admin = getSupabaseAdmin();
    let quotaInfo: { is_pro: boolean; daily_limit: number; used: number; remaining: number } | null = null;

    if (admin && !authUser.isAdmin) {
      const { data: rpcData, error: rpcErr } = await admin.rpc("check_and_increment_usage", {
        p_user_id: authUser.id,
        p_feature: "ecg",
        p_free_limit: 1,
        p_pro_limit: 20,
      });

      if (rpcErr) {
        console.error(JSON.stringify({ event: "ecg_quota_rpc_error", user: authUser.id.slice(0, 8), msg: rpcErr.message }));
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
        if (rpcData.allowed) quotaConsumedForUser = authUser.id;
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

    // 5) Forward ECG to Modal AI Engine with Cold-Start Retry & Structured Logging (zero PHI stored)
    const layoutHintRaw = form.get("layout_hint");
    const layoutHint = typeof layoutHintRaw === "string" && layoutHintRaw ? layoutHintRaw : null;

    const { resp, attempts } = await callModalWithRetry(fileBuf, fileName, declaredType, layoutHint);
    const elapsedMs = Date.now() - startedAt;

    if (!resp.ok) {
      if (quotaConsumedForUser) await refundDailyQuotaOnce(admin, quotaConsumedForUser, usageDateUtc, refundState);
      const errTxt = (await resp.text()).slice(0, 240);
      console.error(
        JSON.stringify({ event: "ecg_modal_error", user: authUser.id.slice(0, 8), status: resp.status, attempts, ms: elapsedMs })
      );
      return NextResponse.json(
        {
          ok: false,
          error: resp.status === 402 || resp.status === 429 || resp.status === 503
            ? "AI service is temporarily busy. Please try again shortly."
            : `AI engine temporary error (${resp.status}). Please retry in a few seconds.`,
          error_ar: resp.status === 402 || resp.status === 429 || resp.status === 503
            ? "الخدمة تشهد ضغطًا مؤقتًا الآن. يرجى المحاولة بعد قليل."
            : `حدث خطأ مؤقت في محرك الذكاء الاصطناعي (${resp.status}). أعد المحاولة خلال ثوانٍ.`,
          detail: errTxt,
        },
        { status: 502 }
      );
    }

    const data = await resp.json();
    if (quotaInfo) data.quota = quotaInfo;
    console.info(
      JSON.stringify({
        event: "ecg_analyze_ok",
        user: authUser.id.slice(0, 8),
        is_pro: quotaInfo?.is_pro ?? authUser.isAdmin,
        attempts,
        bytes: file.size,
        ms: elapsedMs,
      })
    );
    return NextResponse.json(data);
  } catch (err) {
    if (quotaConsumedForUser) await refundDailyQuotaOnce(getSupabaseAdmin(), quotaConsumedForUser, usageDateUtc, refundState);
    const elapsedMs = Date.now() - startedAt;
    const isTimeout = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
    console.error(JSON.stringify({ event: "ecg_analyze_exception", isTimeout, ms: elapsedMs, msg: err instanceof Error ? err.message : "unknown" }));
    return NextResponse.json(
      {
        ok: false,
        timeout: isTimeout,
        error: isTimeout
          ? "AI engine is warming up (cold start). Please tap Analyze again."
          : err instanceof Error
          ? err.message
          : "Failed to reach ECG AI backend.",
        error_ar: isTimeout
          ? "محرك الذكاء الاصطناعي كان في وضع السكون ويجري تشغيله الآن — أعد المحاولة خلال ثوانٍ."
          : "تعذر الاتصال بمحرك تحليل رسم القلب حاليًا. حاول مرة أخرى.",
      },
      { status: isTimeout ? 504 : 502 }
    );
  }
}
