import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin, verifyBearerUser } from "@/lib/supabaseAdmin";
import { sendInstaPaySubmittedEmails } from "@/lib/resend";

export const runtime = "nodejs";

const PLAN_PRICES_EGP: Record<string, number> = {
  monthly: 149,
  yearly: 1249,
  lifetime: 4999,
};

const ALLOWED_MIME = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);
const MAX_RECEIPT_BYTES = 5 * 1024 * 1024; // 5 MB

export async function GET(req: NextRequest) {
  const user = await verifyBearerUser(req.headers.get("authorization"));
  if (!user) {
    return NextResponse.json({ ok: false, error: "Sign in required" }, { status: 401 });
  }
  const admin = getSupabaseAdmin();
  if (!admin) {
    return NextResponse.json({ ok: false, error: "Server storage not configured" }, { status: 500 });
  }
  const { data, error } = await admin
    .from("instapay_payment_requests")
    .select("id, plan, amount_egp, sender_handle, reference_note, status, admin_notes, created_at, reviewed_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(5);
  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true, requests: data || [] });
}

export async function POST(req: NextRequest) {
  const user = await verifyBearerUser(req.headers.get("authorization"));
  if (!user) {
    return NextResponse.json({ ok: false, error: "Please sign in first to submit payment." }, { status: 401 });
  }
  const admin = getSupabaseAdmin();
  if (!admin) {
    return NextResponse.json({ ok: false, error: "SUPABASE_SERVICE_ROLE_KEY not configured" }, { status: 500 });
  }

  try {
    const form = await req.formData();
    const rawPlan = String(form.get("plan") || "").trim().toLowerCase();
    const plan = rawPlan === "lifetime" ? "lifetime" : rawPlan === "yearly" ? "yearly" : rawPlan === "monthly" ? "monthly" : "";
    if (!plan) {
      return NextResponse.json({ ok: false, error: "Invalid subscription plan." }, { status: 400 });
    }

    const senderHandle = String(form.get("sender_handle") || "").trim().slice(0, 120);
    const referenceNote = String(form.get("reference_note") || "").trim().slice(0, 240);
    const receiptFile = form.get("receipt");

    if (!senderHandle && !(receiptFile instanceof File && receiptFile.size > 0)) {
      return NextResponse.json(
        { ok: false, error: "Please attach the InstaPay receipt screenshot or enter your InstaPay handle/phone." },
        { status: 400 }
      );
    }

    let receiptPath: string | null = null;
    if (receiptFile instanceof File && receiptFile.size > 0) {
      if (receiptFile.size > MAX_RECEIPT_BYTES) {
        return NextResponse.json({ ok: false, error: "Receipt image must be smaller than 5 MB." }, { status: 400 });
      }
      const mime = (receiptFile.type || "").toLowerCase();
      if (mime && !ALLOWED_MIME.has(mime)) {
        return NextResponse.json({ ok: false, error: "Only JPG, PNG, or WEBP receipt images are allowed." }, { status: 400 });
      }
      const ext = mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
      const filePath = `${user.id}/${Date.now()}_${plan}.${ext}`;
      const buf = Buffer.from(await receiptFile.arrayBuffer());
      const { error: upErr } = await admin.storage
        .from("payment-receipts")
        .upload(filePath, buf, {
          contentType: mime || "image/jpeg",
          upsert: false,
        });
      if (upErr) {
        return NextResponse.json(
          { ok: false, error: `Receipt upload failed: ${upErr.message}` },
          { status: 500 }
        );
      }
      receiptPath = filePath;
    }

    const { data: inserted, error: insErr } = await admin
      .from("instapay_payment_requests")
      .insert({
        user_id: user.id,
        email: user.email || "",
        plan,
        amount_egp: PLAN_PRICES_EGP[plan],
        sender_handle: senderHandle || null,
        reference_note: referenceNote || null,
        receipt_path: receiptPath,
        status: "pending",
      })
      .select("id, plan, amount_egp, status, created_at")
      .single();

    if (insErr) {
      return NextResponse.json({ ok: false, error: insErr.message }, { status: 500 });
    }

    await sendInstaPaySubmittedEmails({
      userEmail: user.email || "",
      plan,
      amountEgp: PLAN_PRICES_EGP[plan],
      senderHandle: senderHandle || null,
      referenceNote: referenceNote || null,
      requestId: inserted?.id ?? null,
    });

    return NextResponse.json({
      ok: true,
      request: inserted,
      message: "InstaPay payment receipt submitted for instant admin verification.",
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to submit InstaPay request." },
      { status: 500 }
    );
  }
}
