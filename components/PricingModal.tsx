"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  X,
  Crown,
  Sparkles,
  Check,
  ShieldCheck,
  Loader2,
  MessageCircle,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import {
  isInsideAndroidApp,
  isNativeAndroidBillingAvailable,
  fetchNativePlayPrices,
  purchaseNativePlayPlan,
} from "@/lib/revenuecatNative";
import { InstaPayCheckoutPanel } from "@/components/InstaPayCheckoutPanel";

type CurrencyMode = "EGP" | "USD";
type PlanId = "monthly" | "yearly" | "lifetime";

export function PricingModal({
  open,
  onClose,
  isAr,
  isLight = false,
  isAdmin,
  isPro = false,
  activePlan = null,
  userEmail,
  onRequireLogin,
}: {
  open: boolean;
  onClose: () => void;
  isAr: boolean;
  isLight?: boolean;
  isAdmin: boolean;
  isPro?: boolean;
  activePlan?: PlanId | null;
  userEmail: string | null;
  onRequireLogin: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  const [currency] = useState<CurrencyMode>("USD");
  const [loadingPlan, setLoadingPlan] = useState<PlanId | null>(null);
  const [justSubscribedPlan, setJustSubscribedPlan] = useState<PlanId | null>(null);
  const currentActivePlan: PlanId | null = justSubscribedPlan || activePlan || null;
  const [instaPayPlan, setInstaPayPlan] = useState<PlanId | null>(null);
  const [isNativeAndroid, setIsNativeAndroid] = useState(false);
  const [resetTimer, setResetTimer] = useState("");
  const [nativePrices, setNativePrices] = useState<{
    monthlyPrice: string | null;
    yearlyPrice: string | null;
    lifetimePrice: string | null;
  }>({
    monthlyPrice: null,
    yearlyPrice: null,
    lifetimePrice: null,
  });
  const [statusMsg, setStatusMsg] = useState<{
    ok: boolean;
    text: string;
    showManual?: boolean;
    plan?: PlanId;
  } | null>(null);

  useEffect(() => {
    setMounted(true);
    if (!open) {
      setInstaPayPlan(null);
      return;
    }
    let active = true;
    // Unified USD display for all regions (including Egypt) on web

    const nativeApp = isInsideAndroidApp() || isNativeAndroidBillingAvailable();
    setIsNativeAndroid(nativeApp);
    if (nativeApp) {
      supabase.auth
        .getSession()
        .then(({ data }) => fetchNativePlayPrices(data.session?.user?.id || null))
        .then((prices) => {
          if (active) setNativePrices(prices);
        })
        .catch(() => {});
    }

    // Keep currency unified in USD across all regions on web

    return () => {
      active = false;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const tick = () => {
      const now = new Date();
      const nextMid = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0);
      const diff = Math.max(0, Math.floor((nextMid - now.getTime()) / 1000));
      const h = String(Math.floor(diff / 3600)).padStart(2, "0");
      const m = String(Math.floor((diff % 3600) / 60)).padStart(2, "0");
      const sec = String(diff % 60).padStart(2, "0");
      setResetTimer(`${h}:${m}:${sec}`);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [open]);

  if (!open || !mounted) return null;

  const isEgp = currency === "EGP";
  const unit = isEgp ? (isAr ? "ج.م" : "EGP") : "";

  const monthlyList = isEgp ? "189" : "$14.99";
  const monthlyPrice = isNativeAndroid && nativePrices.monthlyPrice
    ? nativePrices.monthlyPrice
    : isEgp
    ? "149"
    : "$11.99";
  const yearlyFinal = isNativeAndroid && nativePrices.yearlyPrice
    ? nativePrices.yearlyPrice
    : isEgp
    ? "1,249"
    : "$89.99";
  const lifetimeFinal = isNativeAndroid && nativePrices.lifetimePrice
    ? nativePrices.lifetimePrice
    : isEgp
    ? "4,999"
    : "$299";
  const showUnit = unit && !(isNativeAndroid && (nativePrices.monthlyPrice || nativePrices.yearlyPrice || nativePrices.lifetimePrice));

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
      const userId = sess.session?.user?.id || "";

      // Native Google Play Billing via RevenueCat inside Android app (NEVER fall back to InstaPay/web checkout)
      const inAndroidApp = isInsideAndroidApp() || isNativeAndroidBillingAvailable() || isNativeAndroid;
      if (inAndroidApp) {
        if (!userId) {
          setStatusMsg({
            ok: false,
            text: isAr ? "يرجى تسجيل الدخول أولاً قبل الاشتراك عبر Google Play." : "Please sign in first before subscribing via Google Play.",
          });
          return;
        }
        const res = await purchaseNativePlayPlan(plan, userId);
        if (res.ok) {
          setJustSubscribedPlan(plan);
          setStatusMsg({
            ok: true,
            text:
              plan === "lifetime"
                ? isAr
                  ? "تم تفعيل باقة مدى الحياة بنجاح عبر Google Play! جاري تحديث حسابك..."
                  : "Lifetime Pro access activated via Google Play! Refreshing..."
                : isAr
                  ? "تم تفعيل اشتراكك بنجاح عبر Google Play! جاري تحديث حسابك..."
                  : "Pro subscription activated via Google Play! Refreshing your access...",
          });
          window.setTimeout(() => window.location.reload(), 1600);
          return;
        }
        if (res.cancelled) {
          setStatusMsg(null);
          return;
        }
        setStatusMsg({
          ok: false,
          text: res.error || (isAr ? "تعذر إتمام الشراء عبر Google Play الآن." : "Google Play purchase could not be completed."),
        });
        return;
      }

      // Egypt Web Checkout: Direct InstaPay flow (Egyptians only, never shown in Android Play app or to international users)
      if (isEgp) {
        setInstaPayPlan(plan);
        return;
      }

      // International Web Checkout (non-Egypt): never show InstaPay/EGP
      if (plan === "lifetime") {
        setStatusMsg({
          ok: true,
          showManual: true,
          plan,
          text: isAr
            ? "لتفعيل باقة مدى الحياة ($299)، يمكنك التفعيل عبر تطبيق Android (Google Play) أو التواصل معنا عبر واتساب."
            : "To activate Lifetime Pro ($299), purchase directly in our Android app via Google Play or message support on WhatsApp.",
        });
        return;
      }

      const token = sess.session?.access_token || "";
      const res = await fetch("/api/checkout/xpay", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ plan }),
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
            ? "بوابة الدفع الدولي على الويب قيد التفعيل النهائي الآن — يمكنك الاشتراك فورًا عبر تطبيق Android (Google Play) أو التواصل عبر واتساب."
            : "International web card checkout is finalizing activation — subscribe instantly in our Android app via Google Play or contact WhatsApp support."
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
    `Hello Code Blue ECG, I want to activate Pro (${waPlan.toUpperCase()} - ${currency}) for: ${userEmail || ""}`
  );

  const shellClass = isLight
    ? "border-rose-200 bg-gradient-to-b from-white via-rose-50/40 to-slate-50 text-slate-900 shadow-[0_28px_80px_rgba(15,23,42,0.22)]"
    : "border-rose-500/25 bg-gradient-to-b from-[#111827] via-[#0c1220] to-[#070b14] text-slate-100 shadow-[0_30px_90px_rgba(0,0,0,0.88)]";

  const sideCardClass = isLight
    ? "border-slate-200 bg-white/95 text-slate-900 shadow-md"
    : "border-white/12 bg-slate-900/75 text-slate-100 shadow-lg";

  const centerYearlyClass = isLight
    ? "border-2 border-[#be123c] bg-gradient-to-b from-white via-rose-50/65 to-white text-slate-900 shadow-[0_14px_45px_rgba(190,18,60,0.18)]"
    : "border-2 border-[#f43f5e]/85 bg-gradient-to-b from-[#1e1022] via-[#140e1f] to-[#0a0f1d] text-slate-100 shadow-[0_0_45px_rgba(225,29,72,0.28)]";

  const centerLifetimeClass = isLight
    ? "border-2 border-amber-500 bg-gradient-to-b from-amber-50/80 via-white to-amber-50/40 text-slate-900 shadow-[0_14px_45px_rgba(217,119,6,0.18)]"
    : "border-2 border-amber-400/80 bg-gradient-to-b from-[#23190d] via-[#151218] to-[#0a0f1d] text-slate-100 shadow-[0_0_45px_rgba(245,158,11,0.24)]";

  const subscribedCardClass = isLight
    ? "border-2 border-emerald-500 bg-gradient-to-b from-emerald-50/90 via-white to-emerald-50/50 text-slate-900 shadow-[0_14px_45px_rgba(16,185,129,0.22)] ring-2 ring-emerald-400/35"
    : "border-2 border-emerald-400 bg-gradient-to-b from-[#0b261f] via-[#0c1a1c] to-[#070b14] text-slate-100 shadow-[0_0_45px_rgba(16,185,129,0.32)] ring-2 ring-emerald-400/30";
  const isSubscribed = (p: PlanId) => currentActivePlan === p;

  const mutedText = isLight ? "text-slate-600" : "text-slate-300/90";
  const bodyText = isLight ? "text-slate-700" : "text-slate-300";

  const modalNode = (
    <div
      className={`cb-glass cb-modal-backdrop fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-5 backdrop-blur-md ${isLight ? "bg-slate-900/35" : "bg-slate-950/75"}`}
      dir={isAr ? "rtl" : "ltr"}
      onClick={onClose}
    >
      <div
        className={`relative w-full max-w-6xl max-h-[92dvh] overflow-y-auto rounded-3xl border p-5 sm:p-8 ${shellClass}`}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className={`absolute top-4 ltr:right-4 rtl:left-4 rounded-xl border p-1.5 cursor-pointer transition ${
            isLight
              ? "border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900"
              : "border-white/10 bg-white/5 text-slate-300 hover:bg-white/15 hover:text-white"
          }`}
        >
          <X className="h-4 w-4" />
        </button>

        <div className="text-center space-y-3 pb-6">
          <h2 className={`text-2xl sm:text-3xl font-black tracking-tight ${isLight ? "text-slate-900" : "text-white"}`}>
            {isAr ? "اشترك في Code Blue: ECG & Sounds Pro" : "Join Code Blue: ECG & Sounds Pro"}
          </h2>

          <div className="flex flex-wrap items-center justify-center gap-2.5 text-xs">
            {[
              {
                label: isAr ? "20 تحليل ECG يوميًا + أصوات القلب كاملة" : "20 Fine-Tuned Model ECGs / Day",
                isProOpt: true,
              },
              {
                label: isAr ? "أصوات التنفس + 1 ECG مجانًا يوميًا" : "Free Breath Sounds + 1 ECG / Day",
                isProOpt: false,
              },
            ].map((item, idx) => (
              <span
                key={idx}
                className={`inline-flex items-center rounded-full px-3.5 py-1 font-bold border ${
                  item.isProOpt
                    ? isLight
                      ? "bg-[#f6eaec] text-[#7f1d2e] border-[#d8b4bc]"
                      : "bg-[#3a1622]/90 text-[#f5dce1] border-[#8b3a4f]/65"
                    : isLight
                      ? "bg-slate-100 text-slate-700 border-slate-300"
                      : "bg-white/10 text-slate-200 border-white/20"
                }`}
              >
                <span>{item.label}</span>
              </span>
            ))}
          </div>
        </div>

        {instaPayPlan && !isNativeAndroid && isEgp && userEmail ? (
          <InstaPayCheckoutPanel
            plan={instaPayPlan}
            isAr={isAr}
            isLight={isLight}
            userEmail={userEmail}
            onBack={() => setInstaPayPlan(null)}
            onOpenWhatsApp={() => {
              const msg = encodeURIComponent(
                `Hello Code Blue ECG, I just paid via InstaPay for Pro (${instaPayPlan.toUpperCase()} - ${currency}) for: ${userEmail}`
              );
              window.open(`https://wa.me/201036074403?text=${msg}`, "_blank", "noopener,noreferrer");
            }}
          />
        ) : (
        <>
        {/* 4-Column Balanced Layout: 2 Larger Highlighted Center Cards (Yearly & Lifetime) + 2 Side Cards (Free & Monthly) */}
        <div className="mt-2 grid items-stretch gap-4 sm:grid-cols-2 lg:grid-cols-[0.88fr_1.18fr_1.18fr_0.88fr] lg:gap-3.5">
          {/* 1) STARTER FREE (Side Card) */}
          <div className={`flex flex-col rounded-2xl border p-4 sm:p-5 text-center lg:order-1 rtl:lg:order-4 ${sideCardClass}`}>
            <div className="text-sm font-extrabold">
              {isAr ? "الباقة المجانية" : "Starter Free"}
            </div>
            <div className={`text-[11px] mt-0.5 ${mutedText}`}>
              {isAr ? "1 تشخيص ECG يوميًا" : "1 ECG / day"}
            </div>
            {resetTimer && (
              <div
                className={`mt-1.5 inline-flex mx-auto items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-mono font-bold border ${
                  isLight
                    ? "bg-slate-100 border-slate-300 text-slate-700"
                    : "bg-white/5 border-white/15 text-slate-300"
                }`}
              >
                <span>{isAr ? "يتجدد خلال" : "Resets in"}</span>
                <span className="text-rose-400">{resetTimer}</span>
              </div>
            )}

            <div className="mt-4 flex items-baseline justify-center gap-1">
              <span className="text-2xl sm:text-3xl font-black">{isEgp ? "0" : "$0"}</span>
              {unit && <span className={`text-xs font-bold ${mutedText}`}>{unit}</span>}
              <span className={`text-[11px] ${mutedText}`}>{isAr ? "/ للأبد" : "/ forever"}</span>
            </div>

            <button
              type="button"
              onClick={onClose}
              className={`mt-5 w-full rounded-xl border py-2.5 text-xs font-extrabold transition cursor-pointer ${
                isLight
                  ? "border-rose-300 text-[#9f1239] hover:bg-rose-50"
                  : "border-rose-400/45 text-rose-200 hover:bg-rose-500/10"
              }`}
            >
              {isAr ? "الاستمرار بالمجاني" : "Continue Free"}
            </button>

            <ul className={`mt-5 space-y-2 text-start text-[11.5px] flex-1 ${bodyText}`}>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>{isAr ? "أصوات الصدر والتنفس كاملة" : "Chest & Breath Sounds"}</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>{isAr ? "1 تحليل ECG يوميًا" : "1 Fine-Tuned ECG / day"}</span>
              </li>
              <li className="flex items-start gap-2 opacity-55">
                <X className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                <span>{isAr ? "أصوات القلب (Pro فقط)" : "Heart Murmurs (Pro only)"}</span>
              </li>
            </ul>
          </div>

          {/* 2) CENTER LARGE CARD #1: PRO YEARLY */}
          <div className={`relative flex flex-col rounded-2xl p-5 sm:p-6 text-center lg:order-2 rtl:lg:order-3 lg:-my-2.5 lg:z-10 ${isSubscribed("yearly") ? subscribedCardClass : centerYearlyClass}`}>
            <div
              className={`mx-auto mb-2 inline-flex items-center gap-1 rounded-full px-3 py-0.5 text-[10px] font-black uppercase tracking-wider border ${
                isLight
                  ? "bg-rose-100 text-[#9f1239] border-rose-300"
                  : "bg-rose-500/20 text-rose-200 border-rose-400/45"
              }`}
            >
              <Crown className="h-3 w-3" />
              <span>{isSubscribed("yearly") ? (isAr ? "✓ باقتك الحالية · مُفعَّلة" : "✓ ACTIVE PLAN") : isAr ? "الأكثر اختيارًا" : "MOST POPULAR"}</span>
            </div>

            <div className="text-base sm:text-lg font-extrabold">
              {isAr ? "Pro سنوي" : "Pro Yearly"}
            </div>
            <div className={`mt-1 inline-flex mx-auto rounded-full px-2.5 py-0.5 text-[11px] font-extrabold border ${isLight ? "bg-emerald-50 text-emerald-800 border-emerald-200" : "bg-emerald-500/15 text-emerald-300 border-emerald-400/35"}`}>
              {isEgp
                ? isAr ? "وفّر 30% · ~104 ج.م/شهر" : "Save 30% · ~104 EGP/mo"
                : isAr ? "وفّر 37% · ~$7.50/شهر" : "Save 37% · ~$7.50/mo"}
            </div>

            <div className="mt-4 flex items-baseline justify-center gap-2 flex-wrap">
              <span className={`text-3xl sm:text-4xl font-black ${isLight ? "text-[#9f1239]" : "text-rose-300"}`}>
                {yearlyFinal}
              </span>
              {showUnit && <span className={`text-xs font-bold ${isLight ? "text-[#9f1239]" : "text-rose-200"}`}>{unit}</span>}
              <span className={`text-[11px] ${mutedText}`}>{isAr ? "/ سنويًا" : "/ YR"}</span>
            </div>

            <button
              type="button"
              disabled={loadingPlan !== null || isSubscribed("yearly")}
              onClick={() => startCheckout("yearly")}
              className={`mt-5 flex w-full items-center justify-center gap-1.5 rounded-xl py-3 text-xs font-black text-white shadow-lg transition ${isSubscribed("yearly") ? "cursor-default" : "hover:brightness-110 cursor-pointer"} disabled:opacity-90`}
              style={
                isSubscribed("yearly")
                  ? { background: "linear-gradient(135deg, #059669 0%, #047857 100%)", boxShadow: "0 10px 26px rgba(16, 185, 129, 0.35)" }
                  : { background: "linear-gradient(135deg, #be123c 0%, #881337 100%)", boxShadow: "0 10px 26px rgba(190, 18, 60, 0.35)" }
              }
            >
              {loadingPlan === "yearly" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : isSubscribed("yearly") ? (
                <span className="inline-flex items-center gap-1"><Check className="h-4 w-4" />{isAr ? "مشترك حالياً (مُفعَّل)" : "Subscribed (Active)"}</span>
              ) : (
                <span>{isAr ? "اشترك سنويًا" : "Get Started — Yearly"}</span>
              )}
            </button>

            <ul className={`mt-5 space-y-2.5 text-start text-xs flex-1 ${bodyText}`}>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>{isAr ? "أصوات الصدر والتنفس" : "Chest & Breath Sounds"}</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span className="font-bold">{isAr ? "20 صورة تشخيص ECG يوميًا" : "20 Fine-Tuned Model ECGs / day"}</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>{isAr ? "أصوات القلب والـ Murmurs كاملة" : "Full Heart Sounds & Murmurs"}</span>
              </li>
            </ul>
          </div>

          {/* 3) CENTER LARGE CARD #2: PRO LIFETIME ($299) */}
          <div className={`relative flex flex-col rounded-2xl p-5 sm:p-6 text-center lg:order-3 rtl:lg:order-2 lg:-my-2.5 lg:z-10 ${isSubscribed("lifetime") ? subscribedCardClass : centerLifetimeClass}`}>
            <div
              className={`mx-auto mb-2 inline-flex items-center gap-1 rounded-full px-3 py-0.5 text-[10px] font-black uppercase tracking-wider border ${
                isLight
                  ? "bg-amber-100 text-amber-900 border-amber-300"
                  : "bg-amber-500/20 text-amber-200 border-amber-400/45"
              }`}
            >
              <Sparkles className="h-3 w-3" />
              <span>{isSubscribed("lifetime") ? (isAr ? "✓ باقتك الحالية · مدى الحياة" : "✓ ACTIVE LIFETIME") : isAr ? "امتلاك كامل · دفعة واحدة" : "LIFETIME ACCESS"}</span>
            </div>

            <div className="text-base sm:text-lg font-extrabold">
              {isAr ? "شراء كامل مدى الحياة" : "Pro Lifetime"}
            </div>
            <div className={`mt-1 inline-flex mx-auto rounded-full px-2.5 py-0.5 text-[11px] font-extrabold border ${isLight ? "bg-amber-50 text-amber-900 border-amber-200" : "bg-amber-500/15 text-amber-200 border-amber-400/35"}`}>
              {isAr ? "بدون تجديد أو اشتراك شهري" : "Pay once · No recurring fees"}
            </div>

            <div className="mt-4 flex items-baseline justify-center gap-2 flex-wrap">
              <span className={`text-3xl sm:text-4xl font-black ${isLight ? "text-amber-700" : "text-amber-300"}`}>
                {lifetimeFinal}
              </span>
              {showUnit && <span className={`text-xs font-bold ${isLight ? "text-amber-800" : "text-amber-200"}`}>{unit}</span>}
              <span className={`text-[11px] ${mutedText}`}>{isAr ? "/ دفعة واحدة" : "/ one-time"}</span>
            </div>

            <button
              type="button"
              disabled={loadingPlan !== null || isSubscribed("lifetime")}
              onClick={() => startCheckout("lifetime")}
              className={`mt-5 flex w-full items-center justify-center gap-1.5 rounded-xl py-3 text-xs font-black shadow-lg transition ${isSubscribed("lifetime") ? "text-white cursor-default" : "text-slate-950 hover:brightness-110 cursor-pointer"} disabled:opacity-90`}
              style={
                isSubscribed("lifetime")
                  ? { background: "linear-gradient(135deg, #059669 0%, #047857 100%)", boxShadow: "0 10px 26px rgba(16, 185, 129, 0.35)" }
                  : { background: "linear-gradient(135deg, #fbbf24 0%, #d97706 100%)", boxShadow: "0 10px 26px rgba(217, 119, 6, 0.32)" }
              }
            >
              {loadingPlan === "lifetime" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : isSubscribed("lifetime") ? (
                <span className="inline-flex items-center gap-1"><Check className="h-4 w-4" />{isAr ? "مُفعَّلة مدى الحياة" : "Active Lifetime"}</span>
              ) : (
                <span>{isAr ? "امتلك الباقة مدى الحياة" : "Get Lifetime Access"}</span>
              )}
            </button>

            <ul className={`mt-5 space-y-2.5 text-start text-xs flex-1 ${bodyText}`}>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span className="font-bold">{isAr ? "جميع مزايا Pro مدى عمر الخدمة" : "All Pro features permanently"}</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>{isAr ? "20 صورة ECG يوميًا + كل الأصوات" : "20 ECGs/day + Heart & Breath Sounds"}</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>{isAr ? "أولوية في التحديثات القادمة" : "All future v5/v6 model updates"}</span>
              </li>
            </ul>
          </div>

          {/* 4) PRO MONTHLY (Side Card) */}
          <div className={`flex flex-col rounded-2xl border p-4 sm:p-5 text-center lg:order-4 rtl:lg:order-1 ${isSubscribed("monthly") ? subscribedCardClass : sideCardClass}`}>
            {isSubscribed("monthly") && (
              <div className="mx-auto mb-2 inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-400/50 px-2.5 py-0.5 text-[10px] font-black text-emerald-300">
                <Check className="h-3 w-3" />
                <span>{isAr ? "باقتك الحالية · مُفعَّلة" : "ACTIVE PLAN"}</span>
              </div>
            )}
            <div className="text-sm font-extrabold">
              {isAr ? "Pro شهري" : "Pro Monthly"}
            </div>
            <div className={`text-[11px] mt-0.5 ${mutedText}`}>
              {isAr ? "مرونة الدفع الشهري" : "Flexible monthly"}
            </div>

            <div className="mt-4 flex items-baseline justify-center gap-1.5 flex-wrap">
              <span className="text-xs font-bold text-slate-400 line-through">{monthlyList}</span>
              <span className={`text-2xl sm:text-3xl font-black ${isLight ? "text-[#9f1239]" : "text-rose-300"}`}>
                {monthlyPrice}
              </span>
              {showUnit && <span className={`text-xs font-bold ${mutedText}`}>{unit}</span>}
              <span className={`text-[11px] ${mutedText}`}>{isAr ? "/ شهر" : "/ MO"}</span>
            </div>

            <button
              type="button"
              disabled={loadingPlan !== null || isSubscribed("monthly")}
              onClick={() => startCheckout("monthly")}
              className={`mt-5 flex w-full items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-extrabold transition ${
                isSubscribed("monthly")
                  ? "bg-emerald-600 border-emerald-400 text-white cursor-default"
                  : isLight
                    ? "border-[#be123c] text-[#9f1239] hover:bg-rose-50 cursor-pointer"
                    : "border-rose-400/60 text-rose-200 hover:bg-rose-500/15 cursor-pointer"
              } disabled:opacity-90`}
            >
              {loadingPlan === "monthly" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : isSubscribed("monthly") ? (
                <span className="inline-flex items-center gap-1"><Check className="h-4 w-4" />{isAr ? "مشترك حالياً (مُفعَّل)" : "Subscribed (Active)"}</span>
              ) : (
                <span>{isAr ? "اشترك شهريًا" : "Subscribe Monthly"}</span>
              )}
            </button>

            <ul className={`mt-5 space-y-2 text-start text-[11.5px] flex-1 ${bodyText}`}>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>{isAr ? "أصوات الصدر والتنفس كاملة" : "Chest & Breath Sounds"}</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span className="font-bold">{isAr ? "20 تحليل ECG يوميًا" : "20 Fine-Tuned ECGs / day"}</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>{isAr ? "أصوات القلب والـ Murmurs" : "Full Heart Sounds & Murmurs"}</span>
              </li>
            </ul>
          </div>
        </div>

        </>
        )}

        {statusMsg && (
          <div
            className={`mt-4 max-w-xl mx-auto rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed ${
              statusMsg.ok
                ? isLight
                  ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                  : "border-emerald-400/35 bg-emerald-500/12 text-emerald-200"
                : isLight
                  ? "border-rose-300 bg-rose-50 text-rose-900"
                  : "border-rose-400/35 bg-rose-500/12 text-rose-200"
            }`}
          >
            <div>{statusMsg.text}</div>
            {statusMsg.showManual && !isNativeAndroid && (
              <a
                href={`https://wa.me/201036074403?text=${waText}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-[11px] font-bold text-white"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span>{isAr ? "تفعيل فوري عبر واتساب (01036074403)" : "Activate via WhatsApp (01036074403)"}</span>
              </a>
            )}
          </div>
        )}

        <div className={`mt-6 flex flex-col items-center justify-center gap-1.5 text-center text-[11px] ${mutedText}`}>
          <div className="flex items-center justify-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-emerald-500 shrink-0" />
            <span>
              {isNativeAndroid
                ? isAr
                  ? "إلغاء في أي وقت · دفع آمن عبر Google Play Billing"
                  : "Cancel anytime · Secured via Google Play Billing"
                : isEgp
                  ? isAr
                    ? "دفع فوري عبر InstaPay · تفعيل سريع ومضمون داخل مصر"
                    : "Instant payment via InstaPay · Fast & secure activation (Egypt)"
                  : isAr
                    ? "إلغاء في أي وقت · دفع آمن ومشفر بالكامل"
                    : "Cancel anytime · Secure encrypted checkout"}
            </span>
          </div>
          {isNativeAndroid && (
            <p className="max-w-lg text-[10px] leading-relaxed opacity-85">
              {isAr
                ? "تتجدد الباقات الشهرية والسنوية تلقائياً ما لم يتم الإلغاء قبل 24 ساعة على الأقل من نهاية الفترة الحالية عبر إعدادات حساب Google Play. "
                : "Monthly and yearly subscriptions auto-renew unless canceled at least 24 hours before the end of the current period in Google Play Account Settings. "}
              <a href="/privacy" className="underline text-rose-400 hover:text-rose-300">
                {isAr ? "الخصوصية والشروط" : "Privacy & Terms"}
              </a>
            </p>
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(modalNode, document.body);
}
