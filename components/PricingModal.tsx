"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  X,
  Crown,
  Check,
  ShieldCheck,
  Tag,
  Loader2,
  MessageCircle,
  Globe,
} from "lucide-react";
import { supabase } from "@/lib/supabase";

type CurrencyMode = "EGP" | "USD";
type PlanId = "monthly" | "yearly";

export function PricingModal({
  open,
  onClose,
  isAr,
  isAdmin,
  userEmail,
  onRequireLogin,
}: {
  open: boolean;
  onClose: () => void;
  isAr: boolean;
  isAdmin: boolean;
  userEmail: string | null;
  onRequireLogin: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  const [currency, setCurrency] = useState<CurrencyMode>("EGP");
  const [promoCode, setPromoCode] = useState("");
  const [appliedCode, setAppliedCode] = useState<string | null>(null);
  const [loadingPlan, setLoadingPlan] = useState<PlanId | null>(null);
  const [statusMsg, setStatusMsg] = useState<{
    ok: boolean;
    text: string;
    showManual?: boolean;
    plan?: PlanId;
  } | null>(null);

  useEffect(() => {
    setMounted(true);
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
      if (tz.includes("Cairo") || isAr) setCurrency("EGP");
      else setCurrency("USD");
      const saved = localStorage.getItem("codeblue_pending_promo");
      if (saved && saved.length >= 4) {
        setAppliedCode(saved.toUpperCase());
        setPromoCode(saved.toUpperCase());
      }
    } catch {}
  }, [isAr, open]);

  if (!open || !mounted) return null;

  const isEgp = currency === "EGP";
  const hasDiscount = Boolean(appliedCode);
  const unit = isEgp ? (isAr ? "ج.م" : "EGP") : "";

  const monthlyList = isEgp ? "189" : "$14.99";
  const monthlyPrice = isEgp ? "149" : "$11.99";
  const yearlyList = isEgp ? "1,129" : "$89.99";
  const yearlyFinal = hasDiscount ? (isEgp ? "899" : "$71.99") : yearlyList;

  const handleApplyCode = (e: React.FormEvent) => {
    e.preventDefault();
    const c = promoCode.trim().toUpperCase();
    if (c.length < 4) {
      setStatusMsg({
        ok: false,
        text: isAr ? "أدخل كود دعوة أو خصم صحيح (4 أحرف على الأقل)." : "Enter a valid referral or promo code (min 4 characters).",
      });
      return;
    }
    setAppliedCode(c);
    try {
      localStorage.setItem("codeblue_pending_promo", c);
    } catch {}
    setStatusMsg({
      ok: true,
      text: isAr
        ? `تم تفعيل خصم 20% بالكود ${c} — سعر السنوي أصبح ${isEgp ? "899 ج.م" : "$71.99"}!`
        : `20% off applied with ${c} — Yearly Pro is now ${isEgp ? "899 EGP" : "$71.99"}!`,
    });
  };

  const startCheckout = async (plan: PlanId) => {
    setStatusMsg(null);
    if (!userEmail) {
      onClose();
      onRequireLogin();
      return;
    }
    if (isAdmin) {
      setStatusMsg({
        ok: true,
        text: isAr ? "حسابك مفعّل بالفعل بصلاحية الأدمن الكاملة (غير محدود)." : "Your Admin account already has Unlimited Pro Access.",
      });
      return;
    }
    setLoadingPlan(plan);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess.session?.access_token || "";
      const res = await fetch("/api/checkout/xpay", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ plan, currency, promo_code: appliedCode }),
      });
      const data = await res.json();
      if (res.ok && data.checkout_url) {
        window.location.href = data.checkout_url;
        return;
      }
      setStatusMsg({
        ok: Boolean(data.pending_gateway),
        showManual: true,
        plan,
        text: data.pending_gateway
          ? isAr
            ? "بوابة XPay قيد التفعيل النهائي الآن — يمكنك التفعيل الفوري عبر InstaPay أو فودافون كاش على 01036074403 وإرسال الإيصال على واتساب."
            : "XPay checkout is finalizing activation — activate immediately via WhatsApp / InstaPay support (01036074403)."
          : data.error || (isAr ? "تعذر فتح صفحة الدفع الآن." : "Unable to open checkout right now."),
      });
    } catch {
      setStatusMsg({
        ok: false,
        showManual: true,
        plan,
        text: isAr ? "تعذر الاتصال بالسيرفر، استخدم التفعيل الفوري عبر واتساب." : "Connection error. Activate directly via WhatsApp.",
      });
    } finally {
      setLoadingPlan(null);
    }
  };

  const waPlan = statusMsg?.plan || "yearly";
  const waText = encodeURIComponent(
    `Hello Code Blue Bank, I want to activate Pro (${waPlan.toUpperCase()} - ${currency}${appliedCode ? ` - Code: ${appliedCode}` : ""}) for: ${userEmail || ""}`
  );

  const modalNode = (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/84 p-3 sm:p-5 backdrop-blur-md"
      dir={isAr ? "rtl" : "ltr"}
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-4xl max-h-[92dvh] overflow-y-auto rounded-3xl border border-white/15 bg-gradient-to-b from-[#0f172a] via-[#0b1120] to-[#070b14] p-5 sm:p-8 text-slate-100 shadow-[0_30px_90px_rgba(0,0,0,0.88)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-4 ltr:right-4 rtl:left-4 rounded-xl border border-white/10 bg-white/5 p-1.5 text-slate-300 hover:bg-white/15 hover:text-white cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Top Headline & 3 Highlight Badges (matching reference style) */}
        <div className="text-center space-y-3 pb-6">
          <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
            {isAr ? "اشترك الآن وافتح كامل قدرات Code Blue AI" : "Join Code Blue Pro & Save Big"}
          </h2>

          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs text-slate-200">
            <span className="rounded-md bg-amber-400/15 px-2.5 py-0.5 font-bold text-amber-200 border border-amber-400/25">
              {isAr ? "وفّر 20% بكود الدعوة على السنوي" : "Save 20% on Yearly with Referral"}
            </span>
            <span className="rounded-md bg-emerald-400/12 px-2.5 py-0.5 font-semibold text-emerald-200 border border-emerald-400/25">
              {isAr ? "الأصوات والمجسمات مجانًا بالكامل" : "Free Heart & Lung Auscultation"}
            </span>
            <span className="text-slate-300 font-medium">
              {isAr ? "إلغاء في أي وقت" : "Cancel anytime"}
            </span>
          </div>

          {/* Currency Switcher */}
          <div className="pt-1 flex justify-center">
            <div className="inline-flex items-center rounded-full border border-white/15 bg-slate-900/90 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setCurrency("EGP")}
                className={`px-3.5 py-1 rounded-full font-bold transition cursor-pointer ${
                  isEgp ? "bg-rose-600 text-white shadow" : "text-slate-400 hover:text-white"
                }`}
              >
                {isAr ? "مصر (EGP)" : "Egypt (EGP)"}
              </button>
              <button
                type="button"
                onClick={() => setCurrency("USD")}
                className={`inline-flex items-center gap-1 px-3.5 py-1 rounded-full font-bold transition cursor-pointer ${
                  !isEgp ? "bg-rose-600 text-white shadow" : "text-slate-400 hover:text-white"
                }`}
              >
                <Globe className="h-3 w-3" />
                <span>{isAr ? "عالمي (USD)" : "Global (USD)"}</span>
              </button>
            </div>
          </div>
        </div>

        {/* 3-Column Pricing Cards with Elevated Recommended Center Card */}
        <div className="mt-2 grid items-stretch gap-4 md:grid-cols-3 md:gap-3">
          {/* LEFT CARD: FREE */}
          <div className="flex flex-col rounded-2xl border border-white/12 bg-slate-900/75 p-5 text-center shadow-lg">
            <div className="text-sm font-extrabold text-white">
              {isAr ? "الباقة المجانية" : "Starter Free"}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {isAr ? "1 تحليل ECG يوميًا" : "1 AI ECG analysis / day"}
            </div>

            <div className="mt-4 flex items-baseline justify-center gap-1">
              <span className="text-3xl font-black text-slate-100">{isEgp ? "0" : "$0"}</span>
              {unit && <span className="text-xs font-bold text-slate-400">{unit}</span>}
              <span className="text-[11px] text-slate-400">{isAr ? "/ للأبد" : "/ forever"}</span>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="mt-5 w-full rounded-xl border border-teal-400/50 bg-transparent hover:bg-teal-500/10 py-2.5 text-xs font-extrabold text-teal-300 transition cursor-pointer"
            >
              {isAr ? "الاستمرار بالمجاني" : "Continue Free"}
            </button>

            <ul className="mt-5 space-y-2.5 text-start text-xs text-slate-300 flex-1">
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-teal-400 shrink-0 mt-0.5" />
                <span>{isAr ? "أصوات القلب والرئة والمجسمات بلا حدود" : "Unlimited Heart & Lung Auscultation"}</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-teal-400 shrink-0 mt-0.5" />
                <span>{isAr ? "تحليل ECG واحد مجاني بالذكاء الاصطناعي يوميًا" : "1 free AI 12-Lead ECG analysis daily"}</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-teal-400 shrink-0 mt-0.5" />
                <span>{isAr ? "بدون إعلانات مزعجة" : "Zero intrusive ads"}</span>
              </li>
            </ul>
          </div>

          {/* CENTER ELEVATED CARD: PRO YEARLY (RECOMMENDED) */}
          <div className="relative flex flex-col rounded-2xl border-2 border-amber-400/85 bg-gradient-to-b from-slate-900 via-[#151329] to-slate-950 p-6 text-center shadow-[0_0_45px_rgba(245,158,11,0.22)] md:-my-3 md:z-10">
            <div className="mx-auto mb-2 inline-flex items-center gap-1 rounded-full bg-amber-400/15 border border-amber-400/40 px-3 py-0.5 text-[10px] font-black uppercase tracking-wider text-amber-300">
              <Crown className="h-3 w-3" />
              <span>{isAr ? "الأكثر اختيارًا · RECOMMENDED" : "RECOMMENDED"}</span>
            </div>

            <div className="text-base font-extrabold text-white">
              {isAr ? "Pro سنوي (600 تحليل/شهر)" : "Pro Yearly (20 / day)"}
            </div>
            <div className="text-[11px] text-amber-200/85 mt-0.5">
              {isAr ? "وصول شامل لكل تطبيقات Code Blue الـ 4" : "All 4 Code Blue Apps · 1 Unified Account"}
            </div>

            <div className="mt-4 flex items-baseline justify-center gap-2 flex-wrap">
              {hasDiscount && (
                <span className="text-lg font-bold text-slate-500 line-through">{yearlyList}</span>
              )}
              <span className="text-3xl font-black text-amber-300">{yearlyFinal}</span>
              {unit && <span className="text-xs font-bold text-amber-200">{unit}</span>}
              <span className="text-[11px] text-slate-300">{isAr ? "/ سنويًا" : "/ YR"}</span>
            </div>
            {!hasDiscount && (
              <div className="mt-1 text-[10.5px] text-emerald-300 font-semibold">
                {isAr
                  ? `أو ${isEgp ? "899 ج.م" : "$71.99"} بكود دعوة صديق (-20%)`
                  : `Only ${isEgp ? "899 EGP" : "$71.99"} with a friend's 20% code`}
              </div>
            )}

            <button
              type="button"
              disabled={loadingPlan !== null}
              onClick={() => startCheckout("yearly")}
              className="mt-5 flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-600 hover:brightness-110 py-3 text-xs font-black text-white shadow-lg shadow-emerald-950/50 transition cursor-pointer disabled:opacity-60"
            >
              {loadingPlan === "yearly" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <span>{isAr ? "اشترك سنويًا الآن" : "Get Started — Yearly"}</span>
              )}
            </button>

            <ul className="mt-5 space-y-2.5 text-start text-xs text-slate-200 flex-1">
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>{isAr ? "20 تحليل ECG يوميًا + Grad-CAM + OCR" : "20 AI ECG analyses/day + Grad-CAM + OCR"}</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>{isAr ? "فتح QBank + ECG + 3D Atlas + Radiology" : "Unlocks QBank + ECG + 3D Atlas + Radiology"}</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>{isAr ? "خصم إضافي 20% عند استخدام كود صديق" : "Extra 20% off with any referral code"}</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>{isAr ? "ضمان مراجعة 7 أيام وإلغاء في أي وقت" : "7-day technical refund review · Cancel anytime"}</span>
              </li>
            </ul>
          </div>

          {/* RIGHT CARD: PRO MONTHLY */}
          <div className="flex flex-col rounded-2xl border border-white/12 bg-slate-900/75 p-5 text-center shadow-lg">
            <div className="text-sm font-extrabold text-white">
              {isAr ? "Pro شهري" : "Pro Monthly"}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {isAr ? "20 تحليل ECG يوميًا" : "20 AI ECG analyses / day"}
            </div>

            <div className="mt-4 flex items-baseline justify-center gap-1.5">
              <span className="text-sm font-bold text-slate-500 line-through">{monthlyList}</span>
              <span className="text-3xl font-black text-rose-300">{monthlyPrice}</span>
              {unit && <span className="text-xs font-bold text-slate-300">{unit}</span>}
              <span className="text-[11px] text-slate-400">{isAr ? "/ شهر" : "/ MO"}</span>
            </div>

            <button
              type="button"
              disabled={loadingPlan !== null}
              onClick={() => startCheckout("monthly")}
              className="mt-5 flex w-full items-center justify-center gap-1.5 rounded-xl border border-teal-400/55 bg-transparent hover:bg-teal-500/12 py-2.5 text-xs font-extrabold text-teal-300 transition cursor-pointer disabled:opacity-60"
            >
              {loadingPlan === "monthly" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <span>{isAr ? "ابدأ شهريًا" : "Get Started"}</span>
              )}
            </button>

            <ul className="mt-5 space-y-2.5 text-start text-xs text-slate-300 flex-1">
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-teal-400 shrink-0 mt-0.5" />
                <span>{isAr ? "20 تحليل ECG يوميًا + خرائط Grad-CAM" : "20 AI ECG analyses/day + Grad-CAM"}</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-teal-400 shrink-0 mt-0.5" />
                <span>{isAr ? "وصول موحد للـ 4 تطبيقات بحساب واحد" : "Unified access across all 4 Code Blue apps"}</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-teal-400 shrink-0 mt-0.5" />
                <span>{isAr ? "إلغاء التجديد في أي وقت" : "Cancel anytime"}</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Inline Promo / Referral Code Bar */}
        <form onSubmit={handleApplyCode} className="mt-6 flex items-center gap-2 max-w-lg mx-auto">
          <div className="relative flex-1">
            <Tag className="pointer-events-none absolute top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 ltr:left-3 rtl:right-3" />
            <input
              type="text"
              value={promoCode}
              onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
              placeholder={isAr ? "عندك كود دعوة أو برومو كود؟ (خصم 20% على السنوي)" : "Have a referral or promo code? (20% off yearly)"}
              className="w-full rounded-xl border border-white/15 bg-slate-900/90 py-2 text-xs font-mono uppercase text-white placeholder:text-slate-500 outline-none ltr:pl-8 ltr:pr-3 rtl:pr-8 rtl:pl-3 focus:border-amber-400/70"
            />
          </div>
          <button
            type="submit"
            className="shrink-0 rounded-xl border border-amber-400/45 bg-amber-500/15 hover:bg-amber-500/25 px-3.5 py-2 text-xs font-bold text-amber-200 cursor-pointer"
          >
            {isAr ? "تطبيق الكود" : "Apply"}
          </button>
        </form>

        {statusMsg && (
          <div
            className={`mt-3 max-w-lg mx-auto rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed ${
              statusMsg.ok
                ? "border-emerald-400/35 bg-emerald-500/12 text-emerald-200"
                : "border-rose-400/35 bg-rose-500/12 text-rose-200"
            }`}
          >
            <div>{statusMsg.text}</div>
            {statusMsg.showManual && (
              <a
                href={`https://wa.me/201036074403?text=${waText}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-[11px] font-bold text-white"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span>{isAr ? "تفعيل فوري عبر واتساب (InstaPay / فودافون كاش)" : "Instant Activation via WhatsApp"}</span>
              </a>
            )}
          </div>
        )}

        {/* Trust Footer */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[10.5px] text-slate-400">
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            <span>{isAr ? "دفع آمن عبر XPay (فيزا · ميزة · فوري · محافظ) و Google Play" : "Secured via XPay (Visa · Mastercard · Meeza · Fawry) & Google Play"}</span>
          </span>
          <span>•</span>
          <span>support@codebluebank.com</span>
        </div>
      </div>
    </div>
  );

  return createPortal(modalNode, document.body);
}
