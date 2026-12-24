"use client";

import React from "react";
import Link from "next/link";
import { Check, X, Crown, Sparkles, ShieldCheck, ArrowLeft, Languages, Clock } from "lucide-react";
import ThemeRainControls from "@/components/ThemeRainControls";
import { useLanguageStore } from "@/stores/languageStore";

const PLAY_STORE_URL =
  process.env.NEXT_PUBLIC_PLAY_STORE_URL ||
  "https://play.google.com/store/apps/details?id=com.codebluebank.ecg";

export default function PricingPage() {
  const locale = useLanguageStore((s) => s.locale);
  const toggleLocale = useLanguageStore((s) => s.toggleLocale);
  const isAr = locale === "ar";

  return (
    <main
      dir={isAr ? "rtl" : "ltr"}
      className="h-[100dvh] w-full overflow-y-auto bg-transparent text-slate-100 px-4 py-10 sm:py-14"
    >
      <div className="mx-auto max-w-6xl space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/10"
          >
            <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
            <span>{isAr ? "العودة إلى Code Blue: ECG & Sounds" : "Back to Code Blue: ECG & Sounds"}</span>
          </Link>
          <div className="flex flex-wrap items-center gap-2.5 text-xs font-semibold">
            <button
              type="button"
              onClick={toggleLocale}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-1.5 text-xs font-bold text-rose-100 hover:bg-rose-500/25 cursor-pointer"
            >
              <Languages className="h-3.5 w-3.5" />
              <span>{isAr ? "English" : "العربية"}</span>
            </button>
            <Link href="/contact" className="text-slate-300 hover:text-white">
              {isAr ? "تواصل معنا" : "Contact Us"}
            </Link>
            <Link href="/privacy" className="text-rose-300 hover:underline">
              {isAr ? "الخصوصية والشروط" : "Privacy & Terms"}
            </Link>
            <ThemeRainControls isAr={isAr} size="sm" />
          </div>
        </div>

        <header className="text-center space-y-3">
          <h1 className="text-3xl sm:text-4xl font-black text-white tracking-tight">
            {isAr ? "باقات وأسعار الاشتراك — Code Blue: ECG & Sounds" : "Code Blue: ECG & Sounds — Pricing & Plans"}
          </h1>
          <p className="text-sm text-slate-300 max-w-2xl mx-auto">
            {isAr
              ? "الباقات الرسمية لمنصة Code Blue: ECG & Sounds — محرك تشخيص تخطيط القلب الهجين (v6) ومختبر أصوات القلب والتنفس."
              : "Official subscription plans for Code Blue: ECG & Sounds — Hybrid 12-Lead ECG Diagnostic Engine (v6) and 3D Heart & Breath Sounds Lab."}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 text-xs pt-1">
            <span
              style={{
                backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='120' height='120' filter='url(%23n)' opacity='0.16'/%3E%3C/svg%3E")`,
                backgroundBlendMode: "overlay",
              }}
              className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 font-extrabold border bg-[#3a1622]/95 text-[#f5dce1] border-[#8b3a4f]/65 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
            >
              <span>{isAr ? "حتى 20 تحليل ECG يومياً في Pro" : "Up to 20 Fine-Tuned ECGs / Day"}</span>
            </span>
            <span
              style={{
                backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='120' height='120' filter='url(%23n)' opacity='0.16'/%3E%3C/svg%3E")`,
                backgroundBlendMode: "overlay",
              }}
              className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 font-extrabold border bg-[#133326]/95 text-[#cdebd9] border-[#2e7d5b]/70 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
            >
              <span>{isAr ? "أصوات التنفس مجاناً + 1 تحليل ECG يومياً" : "Free Breath Sounds + 1 ECG / Day"}</span>
            </span>
          </div>
        </header>

        <section className="grid items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-[0.88fr_1.18fr_1.18fr_0.88fr]">
          {/* Starter Free */}
          <div className="flex flex-col rounded-2xl border border-white/12 bg-slate-900/80 p-5 text-center shadow-lg">
            <h2 className="text-base font-extrabold text-white">
              {isAr ? "الباقة المجانية" : "Starter Free"}
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              {isAr ? "تحليل ECG واحد كل 24 ساعة" : "1 Fine-Tuned Model ECG / 24h"}
            </p>
            <div className="mt-4 flex items-baseline justify-center gap-1" dir="ltr">
              <span className="text-3xl font-black text-white">$0</span>
              <span className="text-xs text-slate-400">{isAr ? "/ للأبد" : "/ forever"}</span>
            </div>
            <Link
              href="/"
              className="mt-5 w-full rounded-xl border border-rose-400/45 px-3 py-2.5 text-xs font-extrabold text-rose-200 hover:bg-rose-500/10"
            >
              {isAr ? "ابدأ مجاناً" : "Start Free"}
            </Link>
            <ul className="mt-6 space-y-2.5 text-start text-xs text-slate-300 flex-1">
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>{isAr ? "أصوات الصدر والتنفس (3 زوايا)" : "Chest & Breath Sounds (3 Views)"}</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>{isAr ? "1 تحليل ECG يومياً (+ محاولة تعويضية بعد 60 دقيقة لو الصورة غير واضحة)" : "1 ECG scan / 24h (+ 1 recovery retry after 60m on Low Confidence)"}</span>
              </li>
              <li className="flex items-start gap-2 opacity-45">
                <X className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                <span className="line-through">{isAr ? "أصوات القلب والنفخات الكاملة" : "Full Heart Sounds & Murmurs"}</span>
              </li>
            </ul>
          </div>

          {/* Pro Yearly (Center Large #1) */}
          <div className="relative flex flex-col rounded-2xl border-2 border-[#f43f5e]/85 bg-gradient-to-b from-[#1e1022] via-[#140e1f] to-[#0a0f1d] p-6 text-center shadow-[0_0_45px_rgba(225,29,72,0.28)] lg:-my-3">
            <div className="mx-auto mb-2 inline-flex items-center gap-1 rounded-full bg-rose-500/20 border border-rose-400/45 px-3 py-0.5 text-[10px] font-black uppercase tracking-wider text-rose-200">
              <Crown className="h-3 w-3" />
              <span>{isAr ? "الأكثر اختياراً" : "MOST POPULAR"}</span>
            </div>
            <h2 className="text-lg font-extrabold text-white">
              {isAr ? "Pro السنوي" : "Pro Yearly"}
            </h2>
            <p className="text-xs text-rose-300 font-bold mt-1">
              {isAr ? "حتى 20 تحليل ECG يومياً" : "Up to 20 Fine-Tuned Model ECGs / Day"}
            </p>
            <div className="mt-4 flex items-baseline justify-center gap-1.5 flex-wrap" dir="ltr">
              <span className="text-3xl sm:text-4xl font-black text-rose-300">$89.99</span>
              <span className="text-[11px] font-bold text-emerald-300">
                {isAr ? "(وفّر 37%)" : "(Save 37%)"}
              </span>
              <span className="text-xs text-slate-300">{isAr ? "/ سنة" : "/ year"}</span>
            </div>

            <a
              href={PLAY_STORE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="cb-btn-primary mt-5 w-full rounded-xl px-4 py-3 text-xs font-black text-white shadow-lg hover:brightness-110"
              style={{ background: "linear-gradient(135deg, #be123c 0%, #881337 100%)" }}
            >
              {isAr ? "اشترك سنوياً عبر Google Play" : "Subscribe Yearly via Google Play"}
            </a>
            <ul className="mt-6 space-y-2.5 text-start text-xs text-slate-200 flex-1">
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>{isAr ? "أصوات الصدر والتنفس الكاملة" : "Chest & Breath Sounds"}</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span className="font-bold">
                  {isAr ? "20 تحليل ECG يومياً (بفاصل 5 دقائق بين الفحوصات)" : "20 Fine-Tuned Model ECGs / day (5-min cooldown)"}
                </span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>{isAr ? "أصوات القلب والنفخات (Murmurs) الكاملة" : "Full Heart Sounds & Murmurs"}</span>
              </li>
            </ul>
          </div>

          {/* Pro Lifetime $299 (Center Large #2) */}
          <div className="relative flex flex-col rounded-2xl border-2 border-amber-400/80 bg-gradient-to-b from-[#23190d] via-[#151218] to-[#0a0f1d] p-6 text-center shadow-[0_0_45px_rgba(245,158,11,0.24)] lg:-my-3">
            <div className="mx-auto mb-2 inline-flex items-center gap-1 rounded-full bg-amber-500/20 border border-amber-400/45 px-3 py-0.5 text-[10px] font-black uppercase tracking-wider text-amber-200">
              <Sparkles className="h-3 w-3" />
              <span>{isAr ? "مدى الحياة" : "LIFETIME ACCESS"}</span>
            </div>
            <h2 className="text-lg font-extrabold text-white">
              {isAr ? "Pro مدى الحياة" : "Pro Lifetime"}
            </h2>
            <p className="text-xs text-amber-300 font-bold mt-1">
              {isAr ? "ادفع مرة واحدة · بدون تجديد" : "Pay Once · No Recurring Fees"}
            </p>
            <div className="mt-4 flex items-baseline justify-center gap-1.5 flex-wrap" dir="ltr">
              <span className="text-3xl sm:text-4xl font-black text-amber-300">$299</span>
              <span className="text-xs text-slate-300">{isAr ? "/ مرة واحدة" : "/ once"}</span>
            </div>

            <a
              href={PLAY_STORE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-5 w-full rounded-xl px-4 py-3 text-xs font-black text-slate-950 shadow-lg hover:brightness-110"
              style={{ background: "linear-gradient(135deg, #fbbf24 0%, #d97706 100%)" }}
            >
              {isAr ? "امتلك الباقة عبر Google Play" : "Get Lifetime on Google Play"}
            </a>
            <ul className="mt-6 space-y-2.5 text-start text-xs text-slate-200 flex-1">
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span className="font-bold">
                  {isAr ? "كل ميزات Pro مدى عمر الخدمة" : "All Pro features for service lifetime"}
                </span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>{isAr ? "20 تحليل ECG يومياً + أصوات القلب والتنفس" : "20 ECGs/day (5-min cooldown) + Heart & Breath Sounds"}</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>{isAr ? "جميع تحديثات محرك ECG المستقبلية" : "All future ECG engine updates"}</span>
              </li>
            </ul>
          </div>

          {/* Pro Monthly */}
          <div className="flex flex-col rounded-2xl border border-white/12 bg-slate-900/80 p-5 text-center shadow-lg">
            <h2 className="text-base font-extrabold text-white">
              {isAr ? "Pro الشهري" : "Pro Monthly"}
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              {isAr ? "حتى 20 تحليل ECG يومياً" : "Up to 20 Fine-Tuned ECGs / day"}
            </p>
            <div className="mt-4 flex items-baseline justify-center gap-1" dir="ltr">
              <span className="text-3xl font-black text-rose-300">$11.99</span>
              <span className="text-xs text-slate-400">{isAr ? "/ شهر" : "/ month"}</span>
            </div>
            <a
              href={PLAY_STORE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-5 w-full rounded-xl border border-rose-400/60 px-3 py-2.5 text-xs font-extrabold text-rose-200 hover:bg-rose-500/15 leading-snug"
            >
              {isAr ? "اشترك شهرياً عبر Google Play" : "Subscribe via Google Play"}
            </a>
            <ul className="mt-6 space-y-2.5 text-start text-xs text-slate-300 flex-1">
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>{isAr ? "أصوات الصدر والتنفس" : "Chest & Breath Sounds"}</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span className="font-bold">
                  {isAr ? "20 تحليل ECG يومياً (بفاصل 5 دقائق)" : "20 Fine-Tuned ECGs / day (5-min cooldown)"}
                </span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>{isAr ? "أصوات القلب والنفخات الكاملة" : "Full Heart Sounds & Murmurs"}</span>
              </li>
            </ul>
          </div>
        </section>

        {/* Fair-Use Cooldown & Refund Transparency */}
        <section className="rounded-2xl border border-white/12 bg-slate-900/75 p-5 sm:p-6 text-xs text-slate-300 space-y-3 leading-relaxed">
          <h2 className="text-sm font-extrabold text-white flex items-center gap-2">
            <Clock className="h-4 w-4 text-rose-400 shrink-0" />
            <span>
              {isAr
                ? "سياسة الاستخدام العادل وفترات الانتظار والاسترجاع"
                : "Fair-Use Cooldowns, Refund Policy & Terms"}
            </span>
          </h2>
          <ul className="list-disc ps-5 space-y-1.5 text-slate-300">
            <li>
              <strong className="text-white">
                {isAr ? "باقة Pro (انتظار 5 دقائق بين الفحوصات): " : "Pro Fair-Use (5-Minute Cooldown): "}
              </strong>
              {isAr
                ? "تتيح حتى 20 تحليلاً يومياً مع فترة انتظار إجبارية 5 دقائق بين كل فحص وآخر لضمان سرعة واستقرار المحرك للجميع."
                : "Up to 20 ECG analyses per day with a mandatory 5-minute cooldown between consecutive scans to keep inference fast and stable for all users."}
            </li>
            <li>
              <strong className="text-white">
                {isAr ? "الباقة المجانية (محاولة كل 24 ساعة + تعويض بعد 60 دقيقة): " : "Free Tier (24-Hour Window + 60-Min Recovery): "}
              </strong>
              {isAr
                ? "إذا كانت الصورة غير واضحة (Low Confidence)، تُفتح تلقائياً محاولة تعويضية واحدة بعد 60 دقيقة (مع بقاء تجديد الـ24 ساعة محسوباً من المحاولة الأولى)."
                : "If your first scan returns Low Confidence (blurry/unreadable image), 1 replacement recovery retry unlocks automatically after 60 minutes (24h reset remains anchored to the first attempt)."}
            </li>
            <li>
              <strong className="text-white">
                {isAr ? "الإلغاء والاسترجاع: " : "Cancellation & Refunds: "}
              </strong>
              {isAr ? (
                <>
                  يمكن إلغاء التجديد التلقائي في أي وقت قبل 24 ساعة من موعد التجديد عبر إعدادات Google Play. طلبات الاسترجاع للخصم المكرر أو العطل التقني المؤكد تُراجع خلال 7 أيام من الشراء عبر{" "}
                  <a href="mailto:support@codebluebank.com" className="text-rose-300 underline">
                    support@codebluebank.com
                  </a>{" "}
                  أو{" "}
                  <a href="tel:+201036074403" className="text-emerald-300 underline" dir="ltr">
                    +20 103 607 4403
                  </a>
                  .
                </>
              ) : (
                <>
                  Monthly and yearly subscriptions auto-renew unless canceled at least 24 hours before renewal via Google Play Account Settings. Refund requests for verified technical or duplicate billing issues are reviewed within 7 days of purchase via{" "}
                  <a href="mailto:support@codebluebank.com" className="text-rose-300 underline">
                    support@codebluebank.com
                  </a>{" "}
                  or{" "}
                  <a href="tel:+201036074403" className="text-emerald-300 underline">
                    +20 103 607 4403 (01036074403)
                  </a>
                  .
                </>
              )}
            </li>
          </ul>
        </section>

        <footer className="rounded-2xl border border-white/10 bg-slate-900/60 p-4 text-center text-xs text-slate-300 space-y-1">
          <div className="inline-flex items-center gap-1.5 font-semibold text-emerald-300">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>
              {isAr
                ? "تُدار جميع اشتراكات Pro حصرياً عبر Google Play Billing وتُزامن تلقائياً مع حسابك على الويب والتطبيق"
                : "All Pro subscriptions are processed exclusively via Google Play Billing and sync automatically to your account"}
            </span>
          </div>
          <p className="text-slate-400">
            {isAr
              ? "المطور: M.SHARKAWY (Code Blue Bank) · القاهرة - مصر · الهاتف: 01036074403 · البريد: support@codebluebank.com"
              : "Developer: M.SHARKAWY (Code Blue Bank) · Cairo, Egypt · Phone: +20 103 607 4403 (01036074403) · Email: support@codebluebank.com"}
          </p>
        </footer>
      </div>
    </main>
  );
}
