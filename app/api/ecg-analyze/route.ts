import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin, verifyBearerUser } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";
export const maxDuration = 45;

const DENSENET_BACKEND_URL = (
  process.env.ECG_BACKEND_URL ||
  process.env.NEXT_PUBLIC_ECG_BACKEND_URL ||
  "https://mohama2468d--codeblue-ecg-ai-fastapi-app.modal.run"
).replace(/\/+$/, "");

export async function POST(req: NextRequest) {
  try {
    // 1) Atomic server-side daily quota enforcement via Supabase RPC (bypassed for Admin)
    const admin = getSupabaseAdmin();
    const authUser = await verifyBearerUser(req.headers.get("authorization"));
    let quotaInfo: { is_pro: boolean; daily_limit: number; used: number; remaining: number } | null = null;

    if (admin && authUser && !authUser.isAdmin) {
      const { data: rpcData, error: rpcErr } = await admin.rpc("check_and_increment_usage", {
        p_user_id: authUser.id,
        p_feature: "ecg",
        p_free_limit: 1,
        p_pro_limit: 20,
      });

      if (!rpcErr && rpcData) {
        quotaInfo = {
          is_pro: Boolean(rpcData.is_pro),
          daily_limit: Number(rpcData.daily_limit ?? 1),
          used: Number(rpcData.used ?? 0),
          remaining: Number(rpcData.remaining ?? 0),
        };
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

    // 2) Forward ECG image/PDF to Modal AI backend
    const form = await req.formData();
    const file = form.get("file");
    if (!file || !(file instanceof Blob)) {
      return NextResponse.json({ ok: false, error: "Missing ECG image or PDF file." }, { status: 400 });
    }

    const outForm = new FormData();
    const fileName = (file as File).name || "ecg.png";
    outForm.append("file", file, fileName);
    const layoutHint = form.get("layout_hint");
    if (typeof layoutHint === "string" && layoutHint) outForm.append("layout_hint", layoutHint);

    const resp = await fetch(`${DENSENET_BACKEND_URL}/analyze-ecg`, {
      method: "POST",
      body: outForm,
      signal: AbortSignal.timeout(40000),
    });

    if (!resp.ok) {
      const errTxt = (await resp.text()).slice(0, 300);
      return NextResponse.json(
        { ok: false, error: `DenseNet backend error (${resp.status}): ${errTxt}` },
        { status: 502 }
      );
    }

    const data = await resp.json();
    if (quotaInfo) data.quota = quotaInfo;
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to reach ECG AI backend." },
      { status: 502 }
    );
  }
}
