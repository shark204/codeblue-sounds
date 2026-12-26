import { NextRequest, NextResponse } from "next/server";
import { verifyBearerUser } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";
export const maxDuration = 25;

const DENSENET_BACKEND_URL = (
  process.env.ECG_BACKEND_URL ||
  process.env.NEXT_PUBLIC_ECG_BACKEND_URL ||
  "https://api.codebluebank.com"
).replace(/\/+$/, "");

const MAX_FILE_BYTES = 15 * 1024 * 1024;

/**
 * Deferred Async Grad-CAM Proxy (Zero Quota, Zero Slot Lock, ~0.25s).
 * Called asynchronously from the browser in Standard mode AFTER the diagnosis
 * has already rendered, keeping main /analyze-ecg latency fast and ER mode clean.
 */
export async function POST(req: NextRequest) {
  try {
    const authUser = await verifyBearerUser(req.headers.get("authorization"));
    if (!authUser) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }

    const form = await req.formData();
    const file = form.get("file");
    if (!file || !(file instanceof Blob) || file.size === 0 || file.size > MAX_FILE_BYTES) {
      return NextResponse.json({ ok: false, error: "Invalid or missing ECG image." }, { status: 400 });
    }

    const topDiagnosis = form.get("top_diagnosis");
    const outForm = new FormData();
    const fileName = file instanceof File && file.name ? file.name : "ecg.jpg";
    outForm.append("file", file, fileName);
    if (typeof topDiagnosis === "string" && topDiagnosis.trim()) {
      outForm.append("top_diagnosis", topDiagnosis.trim().slice(0, 80));
    }

    const resp = await fetch(`${DENSENET_BACKEND_URL}/gradcam-ecg`, {
      method: "POST",
      body: outForm,
      signal: AbortSignal.timeout(18_000),
    });

    if (!resp.ok) {
      return NextResponse.json({ ok: false, error: `Grad-CAM upstream ${resp.status}` }, { status: 502 });
    }
    const data = await resp.json();
    return NextResponse.json(data);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Grad-CAM unavailable";
    return NextResponse.json({ ok: false, error: msg }, { status: 502 });
  }
}
