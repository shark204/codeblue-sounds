"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  X,
  Crown,
  Check,
  Plus,
  ShieldCheck,
  Tag,
  Loader2,
  MessageCircle,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import {
  isNativeAndroidBillingAvailable,
  fetchNativePlayPrices,
  purchaseNativePlayPlan,
} from "@/lib/revenuecatNative";

type CurrencyMode = "EGP" | "USD";
type PlanId = "monthly" | "yearly";

export function PricingModal({
  open,
  onClose,
  isAr,
  isLight = false,
  isAdmin,
  userEmail,
  onRequireLogin,
}: {
  open: boolean;
  onClose: () => void;
  isAr: boolean;
  isLight?: boolean;
  isAdmin: boolean;
  userEmail: string | null;
  onRequireLogin: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  const [currency, setCurrency] = useState<CurrencyMode>("EGP");
  const [promoCode, setPromoCode] = useState("");
  const [showRefTip, setShowRefTip] = useState(false);
  const [showAmbTip, setShowAmbTip] = useState(false);
  const [appliedCode, setAppliedCode] = useState<string | null>(null);
  const [loadingPlan, setLoadingPlan] = useState<PlanId | null>(null);
  const [isNativeAndroid, setIsNativeAndroid] = useState(false);
  const [resetTimer, setResetTimer] = useState("");
  const [nativePrices, setNativePrices] = useState<{ monthlyPrice: string | null; yearlyPrice: string | null }>({
    monthlyPrice: null,
    yearlyPrice: null,
  });
  const [statusMsg, setStatusMsg] = useState<{
    ok: boolean;
    text: string;
    showManual?: boolean;
    plan?: PlanId;
  } | null>(null);

  // Automatic silent region detection via server geo header (zero manual currency toggle = zero arbitrage)
  useEffect(() => {
    setMounted(true);
    if (!open) return;
    let active = true;
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
      setCurrency(tz.includes("Cairo") ? "EGP" : "USD");
      const saved = localStorage.getItem("codeblue_pending_promo");
      if (saved && saved.length >= 4) {
        setAppliedCode(saved.toUpperCase());
        setPromoCode(saved.toUpperCase());
      }
    } catch {}

    const nativeApp = isNativeAndroidBillingAvailable();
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

    fetch("/api/checkout/xpay")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d && (d.currency === "EGP" || d.currency === "USD")) {
          setCurrency(d.currency);
        }
      })
      .catch(() => {});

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
  const hasDiscount = Boolean(appliedCode);
  const unit = isEgp ? (isAr ? "ج.م" : "EGP") : "";

  const monthlyList = isEgp ? "189" : "$14.99";
  const monthlyPrice = isNativeAndroid && nativePrices.monthlyPrice
    ? nativePrices.monthlyPrice
    : isEgp
    ? "149"
    : "$11.99";
  const yearlyList = isNativeAndroid && nativePrices.yearlyPrice
    ? nativePrices.yearlyPrice
    : isEgp
    ? "1,249"
    : "$89.99";
  const yearlyFinal = isNativeAndroid && nativePrices.yearlyPrice
    ? nativePrices.yearlyPrice
    : hasDiscount
    ? isEgp
      ? "999"
      : "$71.99"
    : yearlyList;
  const showUnit = unit && !(isNativeAndroid && (nativePrices.monthlyPrice || nativePrices.yearlyPrice));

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
        ? `تم تفعيل خصم 20% بالكود ${c} — سعر السنوي أصبح ${isEgp ? "999 ج.م" : "$71.99"}!`
        : `20% off applied with ${c} — Yearly Pro is now ${isEgp ? "999 EGP" : "$71.99"}!`,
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
      const userId = sess.session?.user?.id || "";

      // Native Google Play Billing via RevenueCat inside Android Capacitor app (100% Play Policy compliant)
      if (isNativeAndroid && userId) {
        const res = await purchaseNativePlayPlan(plan, userId);
        if (res.ok) {
          setStatusMsg({
            ok: true,
            text: isAr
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

      const token = sess.session?.access_token || "";
      const res = await fetch("/api/checkout/xpay", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ plan, promo_code: appliedCode }),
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
            ? "بوابة الدفع الإلكتروني قيد التفعيل النهائي الآن — يمكنك التفعيل الفوري عبر InstaPay أو فودافون كاش على 01036074403 وإرسال الإيصال على واتساب."
            : "Web checkout is finalizing activation — activate immediately via WhatsApp / support (01036074403)."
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
    `Hello Code Blue ECG, I want to activate Pro (${waPlan.toUpperCase()} - ${currency}${appliedCode ? ` - Code: ${appliedCode}` : ""}) for: ${userEmail || ""}`
  );

  // Theme-aware Code Blue Burgundy + Glass surface tokens
  const shellClass = isLight
    ? "border-rose-200 bg-gradient-to-b from-white via-rose-50/40 to-slate-50 text-slate-900 shadow-[0_28px_80px_rgba(15,23,42,0.22)]"
    : "border-rose-500/25 bg-gradient-to-b from-[#111827] via-[#0c1220] to-[#070b14] text-slate-100 shadow-[0_30px_90px_rgba(0,0,0,0.88)]";

  const sideCardClass = isLight
    ? "border-slate-200 bg-white/95 text-slate-900 shadow-md"
    : "border-white/12 bg-slate-900/75 text-slate-100 shadow-lg";

  const centerCardClass = isLight
    ? "border-2 border-[#be123c] bg-gradient-to-b from-white via-rose-50/60 to-white text-slate-900 shadow-[0_14px_45px_rgba(190,18,60,0.18)]"
    : "border-2 border-[#f43f5e]/85 bg-gradient-to-b from-[#1e1022] via-[#140e1f] to-[#0a0f1d] text-slate-100 shadow-[0_0_45px_rgba(225,29,72,0.28)]";

  const mutedText = isLight ? "text-slate-500" : "text-slate-400";
  const bodyText = isLight ? "text-slate-700" : "text-slate-300";

  const modalNode = (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/75 p-3 sm:p-5 backdrop-blur-md"
      dir={isAr ? "rtl" : "ltr"}
      onClick={onClose}
    >
      <div
        className={`relative w-full max-w-4xl max-h-[92dvh] overflow-y-auto rounded-3xl border p-5 sm:p-8 ${shellClass}`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close */}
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

        {/* Top Headline & 3 Colored Benefit Badges (ECG & Sounds ONLY) */}
        <div className="text-center space-y-3 pb-6">
          <h2 className={`text-2xl sm:text-3xl font-black tracking-tight ${isLight ? "text-slate-900" : "text-white"}`}>
            {isAr ? "اشترك في Code Blue: ECG & Sounds Pro" : "Join Code Blue: ECG & Sounds Pro"}
          </h2>

          <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
            {[
              {
                label: isAr ? "وفّر 20% بكود سفير Pro سنوي" : "Save 20% with Verified Ambassador Code",
                isProOpt: true,
              },
              {
                label: isAr ? "20 تشخيص ECG يوميًا" : "20 Fine-Tuned Model ECGs / Day",
                isProOpt: true,
              },
              {
                label: isAr ? "أصوات التنفس مجانًا + صورة يوميًا" : "Free Breath Sounds + 1 ECG / Day",
                isProOpt: false,
              },
            ].map((item, idx) => (
              <span
                key={idx}
                style={{
                  backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='120' height='120' filter='url(%23n)' opacity='0.16'/%3E%3C/svg%3E")`,
                  backgroundBlendMode: "overlay",
                }}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 font-extrabold border shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] ${
                  item.isProOpt
                    ? isLight
                      ? "bg-[#f6eaec] text-[#7f1d2e] border-[#d8b4bc]"
                      : "bg-[#3a1622]/95 text-[#f5dce1] border-[#8b3a4f]/65"
                    : isLight
                      ? "bg-[#e7f3ec] text-[#14532d] border-[#9fd0b4]"
                      : "bg-[#133326]/95 text-[#cdebd9] border-[#2e7d5b]/70"
                }`}
              >
                {item.isProOpt && (
                  <Plus className="h-3.5 w-3.5 text-rose-500 stroke-[3] shrink-0" aria-hidden="true" />
                )}
                <span>{item.label}</span>
              </span>
            ))}
          </div>
        </div>

        {/* 3-Column Pricing Cards with Elevated Recommended Center Card */}
        <div className="mt-2 grid items-stretch gap-4 md:grid-cols-3 md:gap-3.5">
          {/* LEFT CARD: FREE */}
          <div className={`flex flex-col rounded-2xl border p-5 text-center ${sideCardClass}`}>
            <div className="text-sm font-extrabold">
              {isAr ? "الباقة المجانية" : "Starter Free"}
            </div>
            <div className={`text-[11px] mt-0.5 ${mutedText}`}>
              {isAr ? "1 تشخيص ECG يوميًا" : "1 Fine-Tuned Model ECG / day"}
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
              <span className="text-3xl font-black">{isEgp ? "0" : "$0"}</span>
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

            <ul className={`mt-5 space-y-2.5 text-start text-xs flex-1 ${bodyText}`}>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>{isAr ? "أصوات الصدر والتنفس (3 زوايا كاملة)" : "Chest & Breath Sounds (3 Thoracic Views)"}</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>{isAr ? "صورة تشخيص ECG واحدة يوميًا (مع مؤقت تجديد)" : "1 Fine-Tuned Model ECG / day (daily reset)"}</span>
              </li>
              <li className="flex items-start gap-2 opacity-45">
                <X className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                <span className="line-through">{isAr ? "أصوات القلب واللغط القلبي (Heart Murmurs)" : "Full Heart Sounds & Murmurs"}</span>
              </li>
              <li className="flex items-start gap-2 opacity-45">
                <X className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                <span className="line-through">{isAr ? "كود السفير المعتمد (Verified Ambassador)" : "Verified Ambassador Code"}</span>
              </li>
            </ul>
          </div>

          {/* CENTER ELEVATED CARD: PRO YEARLY (RECOMMENDED) */}
          <div className={`relative flex flex-col rounded-2xl p-6 text-center md:-my-3 md:z-10 ${centerCardClass}`}>
            <div
              className={`mx-auto mb-2 inline-flex items-center gap-1 rounded-full px-3 py-0.5 text-[10px] font-black uppercase tracking-wider border ${
                isLight
                  ? "bg-rose-100 text-[#9f1239] border-rose-300"
                  : "bg-rose-500/20 text-rose-200 border-rose-400/45"
              }`}
            >
              <Crown className="h-3 w-3" />
              <span>{isAr ? "الأكثر اختيارًا · RECOMMENDED" : "RECOMMENDED"}</span>
            </div>

            <div className="text-base font-extrabold">
              {isAr ? "Pro سنوي" : "Pro Yearly"}
            </div>
            <div className="mt-1 inline-flex mx-auto rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-bold text-rose-500 dark:text-rose-300">
              {isAr ? "20 تشخيص ECG يوميًا" : "20 Fine-Tuned Model ECGs / Day"}
            </div>

            <div className="mt-4 flex items-baseline justify-center gap-2 flex-wrap">
              {hasDiscount && (
                <span className="text-lg font-bold text-slate-400 line-through">{yearlyList}</span>
              )}
              <span className={`text-3xl font-black ${isLight ? "text-[#9f1239]" : "text-rose-300"}`}>
                {yearlyFinal}
              </span>
              {showUnit && <span className={`text-xs font-bold ${isLight ? "text-[#9f1239]" : "text-rose-200"}`}>{unit}</span>}
              <span className={`text-[11px] ${mutedText}`}>{isAr ? "/ سنويًا" : "/ YR"}</span>
            </div>


            <button
              type="button"
              disabled={loadingPlan !== null}
              onClick={() => startCheckout("yearly")}
              className="mt-5 flex w-full items-center justify-center gap-1.5 rounded-xl py-3 text-xs font-black text-white shadow-lg transition hover:brightness-110 cursor-pointer disabled:opacity-60"
              style={{
                background: "linear-gradient(135deg, #be123c 0%, #881337 100%)",
                boxShadow: "0 10px 26px rgba(190, 18, 60, 0.35)",
              }}
            >
              {loadingPlan === "yearly" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <span>{isAr ? "اشترك سنويًا الآن" : "Get Started — Yearly"}</span>
              )}
            </button>

            <ul className={`mt-5 space-y-2.5 text-start text-xs flex-1 ${bodyText}`}>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>{isAr ? "أصوات الصدر والتنفس (3 زوايا كاملة)" : "Chest & Breath Sounds (3 Thoracic Views)"}</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span className="font-bold">{isAr ? "20 صورة تشخيص ECG يوميًا" : "20 Fine-Tuned Model ECG images / day"}</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>{isAr ? "أصوات القلب واللغط القلبي (Heart Murmurs)" : "Full Heart Sounds & Murmurs"}</span>
              </li>
              <li className="relative flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span className="flex items-center gap-1.5 font-bold text-emerald-400">
                  <span>{isAr ? "كود السفير المعتمد (Verified Ambassador)" : "Verified Ambassador Code"}</span>
                  <button
                    type="button"
                    onClick={() => setShowAmbTip((v) => !v)}
                    aria-label="Verified Ambassador Explanation"
                    className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-emerald-400/55 bg-emerald-500/20 text-[10px] font-black text-emerald-200 hover:bg-emerald-500/35 cursor-pointer shrink-0"
                  >
                    !
                  </button>
                </span>
                {showAmbTip && (
                  <div
                    className={`absolute bottom-full mb-2 left-1/2 -translate-x-1/2 z-50 w-64 rounded-2xl border p-3 text-start text-[11px] leading-relaxed shadow-2xl ${
                      isLight
                        ? "border-slate-200 bg-white text-slate-700"
                        : "border-rose-400/35 bg-slate-950/98 text-slate-200"
                    }`}
                  >
                    <div className="font-extrabold text-emerald-400 mb-1">
                      {isAr ? "نظام السفير المعتمد (Verified Ambassador)" : "Verified Ambassador Program"}
                    </div>
                    <p>
                      {isAr
                        ? "يتفعّل تلقائيًا باشتراكك السنوي: أصدقاؤك يحصلون على خصم 20% (مصر EGP · دولي USD)، وأنت تكسب أيام Pro مجانية (1=+شهر، 2=+شهرين، 3=+3 شهور)، وعند 5 دعوات مؤكدة تُفتح لك خانة المطالبة بعمولة 20% كاش بعد فترة تأكيد 14 يومًا."
                        : "Activates automatically with Yearly Pro: friends get 20% off in their local currency, you unlock Pro milestones (+1/+2/+3 mo Pro), and at 5 confirmed yearly invites you unlock 20% cash payout claims after the 14-day hold."}
                    </p>
                  </div>
                )}
              </li>
            </ul>
          </div>

          {/* RIGHT CARD: PRO MONTHLY */}
          <div className={`flex flex-col rounded-2xl border p-5 text-center ${sideCardClass}`}>
            <div className="text-sm font-extrabold">
              {isAr ? "Pro شهري" : "Pro Monthly"}
            </div>
            <div className={`text-[11px] mt-0.5 ${mutedText}`}>
              {isAr ? "20 تشخيص ECG يوميًا" : "20 Fine-Tuned Model ECGs / day"}
            </div>

            <div className="mt-4 flex items-baseline justify-center gap-1.5">
              <span className="text-sm font-bold text-slate-400 line-through">{monthlyList}</span>
              <span className={`text-3xl font-black ${isLight ? "text-[#9f1239]" : "text-rose-300"}`}>
                {monthlyPrice}
              </span>
              {showUnit && <span className={`text-xs font-bold ${mutedText}`}>{unit}</span>}
              <span className={`text-[11px] ${mutedText}`}>{isAr ? "/ شهر" : "/ MO"}</span>
            </div>

            <button
              type="button"
              disabled={loadingPlan !== null}
              onClick={() => startCheckout("monthly")}
              className={`mt-5 flex w-full items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-extrabold transition cursor-pointer disabled:opacity-60 ${
                isLight
                  ? "border-[#be123c] text-[#9f1239] hover:bg-rose-50"
                  : "border-rose-400/60 text-rose-200 hover:bg-rose-500/15"
              }`}
            >
              {loadingPlan === "monthly" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <span>{isAr ? "ابدأ شهريًا" : "Get Started"}</span>
              )}
            </button>

            <ul className={`mt-5 space-y-2.5 text-start text-xs flex-1 ${bodyText}`}>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>{isAr ? "أصوات الصدر والتنفس (3 زوايا كاملة)" : "Chest & Breath Sounds (3 Thoracic Views)"}</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span className="font-bold">{isAr ? "20 صورة تشخيص ECG يوميًا" : "20 Fine-Tuned Model ECG images / day"}</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>{isAr ? "أصوات القلب واللغط القلبي (Heart Murmurs)" : "Full Heart Sounds & Murmurs"}</span>
              </li>
              <li className="flex items-start gap-2 opacity-45">
                <X className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                <span className="line-through">{isAr ? "كود السفير المعتمد (Verified Ambassador)" : "Verified Ambassador Code"}</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Inline Promo / Referral Code Bar (Web only — Google Play uses native offers) */}
        {!isNativeAndroid && <form onSubmit={handleApplyCode} className="mt-6 flex items-center gap-2 max-w-lg mx-auto">
          <div className="relative flex-1">
            <Tag className={`pointer-events-none absolute top-1/2 -translate-y-1/2 h-3.5 w-3.5 ltr:left-3 rtl:right-3 ${mutedText}`} />
            <input
              type="text"
              value={promoCode}
              onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
              placeholder={isAr ? "برومو كود" : "Promo Code"}
              className={`w-full rounded-xl border py-2 text-xs font-mono uppercase outline-none ltr:pl-8 ltr:pr-3 rtl:pr-8 rtl:pl-3 focus:border-rose-500 ${
                isLight
                  ? "border-slate-300 bg-white text-slate-900 placeholder:text-slate-400"
                  : "border-white/15 bg-slate-900/90 text-white placeholder:text-slate-500"
              }`}
            />
          </div>
          <button
            type="submit"
            className={`shrink-0 rounded-xl border px-3.5 py-2 text-xs font-bold cursor-pointer ${
              isLight
                ? "border-rose-300 bg-rose-50 text-[#9f1239] hover:bg-rose-100"
                : "border-rose-400/45 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25"
            }`}
          >
            {isAr ? "تطبيق الكود" : "Apply"}
          </button>
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowRefTip((v) => !v)}
              aria-label="Referral Code Info"
              className={`flex h-8 w-8 items-center justify-center rounded-xl border font-black text-xs cursor-pointer ${
                isLight
                  ? "border-rose-300 bg-rose-50 text-[#9f1239] hover:bg-rose-100"
                  : "border-rose-400/45 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25"
              }`}
            >
              <AlertCircle className="h-4 w-4" />
            </button>
            {showRefTip && (
              <div
                className={`absolute bottom-full mb-2 ltr:right-0 rtl:left-0 z-50 w-72 rounded-2xl border p-3 text-start text-[11px] leading-relaxed shadow-2xl ${
                  isLight
                    ? "border-slate-200 bg-white text-slate-700"
                    : "border-rose-400/35 bg-slate-950/98 text-slate-200"
                }`}
              >
                <div className="font-extrabold text-rose-400 mb-1">
                  {isAr ? "شروط كود الريفيرال (خصم 20%)" : "Referral Code Rules (20% Off)"}
                </div>
                <ul className="list-disc list-inside space-y-1">
                  <li>{isAr ? "يجب أن يكون صاحب الكود مشتركًا نشطًا في باقة Pro السنوية (Verified Ambassador)." : "Code must belong to an active Pro Yearly Verified Ambassador."}</li>
                  <li>{isAr ? "يُطبّق الخصم 20% على الباقة السنوية بعملة بلد المشتري (مصر EGP · دولي USD)." : "20% applies to Yearly Pro in the buyer's own geo currency (EGP in Egypt, USD globally)."}</li>
                  <li>{isAr ? "كود واحد فقط لكل عملية دفع ولا يُسمح بالإحالة الذاتية." : "One code per checkout; self-referrals are automatically blocked."}</li>
                </ul>
              </div>
            )}
          </div>
        </form>}

        {statusMsg && (
          <div
            className={`mt-3 max-w-lg mx-auto rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed ${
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
                <span>{isAr ? "تفعيل فوري عبر واتساب (InstaPay / فودافون كاش)" : "Instant Activation via WhatsApp"}</span>
              </a>
            )}
          </div>
        )}

        {/* Trust Footer */}
        <div className={`mt-5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[10.5px] ${mutedText}`}>
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
            <span>
              {isNativeAndroid
                ? isAr
                  ? "دفع واشتراك آمن عبر Google Play Billing"
                  : "Secured via Google Play Billing"
                : isEgp
                ? isAr
                  ? "دفع آمن عبر الويب (فيزا · ميزة · فوري · محافظ) و Google Play"
                  : "Secured Web Checkout (Visa · Mastercard · Meeza · Fawry) & Google Play"
                : "Secured International Web Checkout & Google Play"}
            </span>
          </span>
          <span>•</span>
          <span>support@codebluebank.com</span>
        </div>
      </div>
    </div>
  );

  return createPortal(modalNode, document.body);
}
