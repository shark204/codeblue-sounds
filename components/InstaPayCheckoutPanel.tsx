"use client";

import React, { useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  ExternalLink,
  ImagePlus,
  Loader2,
  MessageCircle,
  Send,
  ShieldCheck,
} from "lucide-react";
import { supabase } from "@/lib/supabase";

export const INSTAPAY_LINK = "https://ipn.eg/S/mohama2468d/instapay/55WkuK";

const PLAN_META: Record<
  "monthly" | "yearly" | "lifetime",
  { egpAr: string; egpEn: string; ar: string; en: string }
> = {
  monthly: {
    egpAr: "149 ج.م",
    egpEn: "149 EGP",
    ar: "Pro شهري (30 يوم)",
    en: "Pro Monthly (30 days)",
  },
  yearly: {
    egpAr: "1,249 ج.م",
    egpEn: "1,249 EGP",
    ar: "Pro سنوي (365 يوم)",
    en: "Pro Yearly (365 days)",
  },
  lifetime: {
    egpAr: "4,999 ج.م",
    egpEn: "4,999 EGP",
    ar: "شراء كامل مدى الحياة",
    en: "Pro Lifetime (One-Time)",
  },
};

export function InstaPayCheckoutPanel({
  plan,
  isAr,
  isLight,
  userEmail,
  onBack,
  onOpenWhatsApp,
}: {
  plan: "monthly" | "yearly" | "lifetime";
  isAr: boolean;
  isLight: boolean;
  userEmail: string;
  onBack: () => void;
  onOpenWhatsApp: () => void;
}) {
  const meta = PLAN_META[plan];
  const priceLabel = isAr ? meta.egpAr : meta.egpEn;
  const [senderHandle, setSenderHandle] = useState("");
  const [referenceNote, setReferenceNote] = useState("");
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [copied, setCopied] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedOk, setSubmittedOk] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(INSTAPAY_LINK);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!senderHandle.trim() && !receiptFile) {
      setErrorMsg(
        isAr
          ? "برجاء رفع صورة إيصال التحويل أو كتابة حساب/رقم InstaPay المحوّل منه."
          : "Please attach your InstaPay receipt screenshot or enter your sender IPA/phone."
      );
      return;
    }
    setSubmitting(true);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess.session?.access_token || "";
      if (!token) {
        setErrorMsg(isAr ? "برجاء تسجيل الدخول أولاً." : "Please sign in first.");
        return;
      }
      const fd = new FormData();
      fd.append("plan", plan);
      fd.append("sender_handle", senderHandle.trim());
      fd.append("reference_note", referenceNote.trim());
      if (receiptFile) fd.append("receipt", receiptFile);

      const res = await fetch("/api/payments/instapay", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || (isAr ? "تعذر إرسال الطلب الآن." : "Unable to submit request right now."));
        return;
      }
      setSubmittedOk(true);
    } catch {
      setErrorMsg(isAr ? "حدث خطأ في الاتصال. حاول مرة أخرى." : "Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const cardBg = isLight
    ? "bg-white/95 border-rose-200/80 text-slate-900 shadow-lg"
    : "bg-slate-900/90 border-white/12 text-slate-100 shadow-xl";
  const inputCls = isLight
    ? "w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-900 placeholder:text-slate-500 outline-none focus:border-[#be123c] focus:ring-2 focus:ring-rose-500/15"
    : "w-full rounded-xl border border-white/15 bg-slate-950/85 px-3.5 py-2.5 text-xs text-white placeholder:text-slate-400 outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-400/20";

  if (submittedOk) {
    return (
      <div className={`mx-auto max-w-lg rounded-2xl border p-6 text-center space-y-4 ${cardBg}`}>
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15 border border-emerald-500/35">
          <CheckCircle2 className="h-6 w-6 text-emerald-500" />
        </div>
        <h3 className="text-base font-black">
          {isAr ? "تم استلام طلب التفعيل بنجاح!" : "Payment Request Submitted!"}
        </h3>
        <p className={`text-xs leading-relaxed ${isLight ? "text-slate-600" : "text-slate-300"}`}>
          {isAr
            ? `وصلنا طلب تفعيل باقة (${meta.ar}) لحسابك (${userEmail}). هيتم مراجعة الإيصال وتفعيل اشتراكك فورًا خلال دقائق.`
            : `We received your ${meta.en} request for ${userEmail}. Your Pro access will be activated right after quick verification.`}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          <button
            type="button"
            onClick={onOpenWhatsApp}
            style={{ background: "linear-gradient(135deg, #059669 0%, #047857 100%)", color: "#ffffff" }}
            className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold !text-white shadow-md hover:brightness-110 cursor-pointer"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            <span>{isAr ? "تأكيد أسرع عبر واتساب" : "Fast-track via WhatsApp"}</span>
          </button>
          <button
            type="button"
            onClick={onBack}
            className={`rounded-xl border px-4 py-2 text-xs font-bold cursor-pointer ${
              isLight ? "border-slate-300 bg-white text-slate-700 hover:bg-slate-100" : "border-white/15 bg-white/5 text-slate-200 hover:bg-white/10"
            }`}
          >
            {isAr ? "العودة للباقات" : "Back to Plans"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={`mx-auto max-w-xl rounded-2xl border p-5 sm:p-6 space-y-4 ${cardBg}`}>
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold cursor-pointer transition ${
            isLight
              ? "border-slate-300 bg-white text-slate-800 hover:bg-slate-100"
              : "border-white/15 bg-white/5 text-slate-200 hover:bg-white/10"
          }`}
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{isAr ? "الباقات" : "Back"}</span>
        </button>
        <div
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-extrabold ${
            isLight
              ? "bg-rose-100 border-rose-300 text-[#9f1239]"
              : "bg-rose-500/20 border-rose-400/45 text-rose-200"
          }`}
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>{isAr ? "الدفع الفوري عبر InstaPay" : "Instant InstaPay Checkout"}</span>
        </div>
      </div>

      {/* Selected Plan & Local EGP Amount Only */}
      <div
        className={`rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-2 ${
          isLight
            ? "bg-rose-50/80 border-rose-200/90"
            : "bg-rose-950/35 border-rose-400/25"
        }`}
      >
        <div>
          <div className={`text-xs font-extrabold ${isLight ? "text-slate-900" : "text-white"}`}>
            {isAr ? meta.ar : meta.en}
          </div>
          <div className={`text-[11px] ${isLight ? "text-slate-600" : "text-slate-300"}`} dir="ltr">
            {userEmail}
          </div>
        </div>
        <div className="text-end">
          <div className={`text-xl font-black ${isLight ? "text-[#9f1239]" : "text-rose-300"}`}>
            {priceLabel}
          </div>
          <div className={`text-[10px] font-semibold ${isLight ? "text-slate-600" : "text-slate-400"}`}>
            {isAr ? "تحويل InstaPay داخل مصر" : "InstaPay Egypt (EGP)"}
          </div>
        </div>
      </div>

      {/* Step 1: Open InstaPay Link */}
      <div className="space-y-2">
        <div className={`text-xs font-extrabold ${isLight ? "text-slate-800" : "text-slate-100"}`}>
          {isAr ? "1) اضغط للتحويل مباشرة عبر رابط InstaPay الرسمي:" : "1) Tap to pay via our official InstaPay link:"}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={INSTAPAY_LINK}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              background: "linear-gradient(135deg, #be123c 0%, #881337 100%)",
              color: "#ffffff",
              boxShadow: "0 8px 22px rgba(190, 18, 60, 0.30)",
            }}
            className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-extrabold !text-white transition hover:brightness-110"
          >
            <ExternalLink className="h-3.5 w-3.5 shrink-0" />
            <span>{isAr ? `فتح InstaPay ودفع ${priceLabel}` : `Open InstaPay (${priceLabel})`}</span>
          </a>
          <button
            type="button"
            onClick={handleCopy}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs font-bold cursor-pointer transition ${
              isLight
                ? "border-slate-300 bg-white text-slate-800 hover:bg-slate-100"
                : "border-white/15 bg-white/5 text-slate-200 hover:bg-white/10"
            }`}
          >
            <Copy className="h-3.5 w-3.5" />
            <span>{copied ? (isAr ? "تم النسخ" : "Copied") : (isAr ? "نسخ الرابط" : "Copy Link")}</span>
          </button>
        </div>
      </div>

      {/* Step 2: Upload Receipt & Submit */}
      <form onSubmit={handleSubmit} className="space-y-3 pt-1">
        <div className={`text-xs font-extrabold ${isLight ? "text-slate-800" : "text-slate-100"}`}>
          {isAr ? "2) بعد التحويل، ارفع صورة الإيصال عشان نفعل حسابك فورًا:" : "2) After transfer, attach your receipt for instant activation:"}
        </div>

        <input
          type="text"
          value={senderHandle}
          onChange={(e) => setSenderHandle(e.target.value)}
          placeholder={isAr ? "اسم/حساب InstaPay أو رقم الموبايل المحوّل منه" : "Your InstaPay handle (IPA) or phone number"}
          className={inputCls}
        />

        <input
          type="text"
          value={referenceNote}
          onChange={(e) => setReferenceNote(e.target.value)}
          placeholder={isAr ? "رقم العملية أو ملاحظة (اختياري)" : "Transaction reference / note (optional)"}
          className={inputCls}
        />

        <label
          className={`flex items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-3 text-xs font-bold cursor-pointer transition ${
            receiptFile
              ? isLight
                ? "border-emerald-500 bg-emerald-50 text-emerald-800"
                : "border-emerald-500/60 bg-emerald-500/10 text-emerald-300"
              : isLight
                ? "border-slate-300 bg-slate-50/90 text-slate-700 hover:border-[#be123c] hover:bg-rose-50/40"
                : "border-white/15 bg-white/[0.03] text-slate-300 hover:border-rose-400/60"
          }`}
        >
          <ImagePlus className="h-4 w-4 shrink-0" />
          <span className="truncate">
            {receiptFile
              ? receiptFile.name
              : isAr
                ? "اختر صورة إيصال InstaPay (JPG / PNG)"
                : "Upload InstaPay Receipt Screenshot (JPG / PNG)"}
          </span>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => setReceiptFile(e.target.files?.[0] || null)}
          />
        </label>

        {errorMsg && (
          <div
            className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
              isLight
                ? "border-rose-300 bg-rose-50 text-rose-800"
                : "border-rose-500/40 bg-rose-500/10 text-rose-300"
            }`}
          >
            {errorMsg}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          style={{
            background: "linear-gradient(135deg, #059669 0%, #047857 100%)",
            color: "#ffffff",
            boxShadow: "0 8px 20px rgba(5, 150, 105, 0.28)",
          }}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl disabled:opacity-60 px-4 py-2.5 text-xs font-extrabold !text-white transition hover:brightness-110 cursor-pointer"
        >
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
          <span>{isAr ? "إرسال الإيصال وطلب التفعيل" : "Submit Receipt & Request Activation"}</span>
        </button>
      </form>
    </div>
  );
}
