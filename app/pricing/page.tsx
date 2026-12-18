import React from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { Check, X, Crown, Sparkles, ShieldCheck, ArrowLeft } from "lucide-react";
import ThemeRainControls from "@/components/ThemeRainControls";

const PLAY_STORE_URL =
  process.env.NEXT_PUBLIC_PLAY_STORE_URL ||
  "https://play.google.com/store/apps/details?id=com.codebluebank.ecg";

export const metadata: Metadata = {
  title: "Pricing & Plans | Code Blue: ECG & Sounds",
  description:
    "Official subscription plans for Code Blue: ECG & Sounds — Free ($0), Pro Monthly ($11.99/month), Pro Yearly ($89.99/year), and Pro Lifetime ($299).",
};

export default function PricingPage() {
  return (
    <main className="h-[100dvh] w-full overflow-y-auto bg-transparent text-slate-100 px-4 py-10 sm:py-14">
      <div className="mx-auto max-w-6xl space-y-8">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/10"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Code Blue: ECG &amp; Sounds</span>
          </Link>
          <div className="flex items-center gap-3 text-xs font-semibold">
            <Link href="/contact" className="text-slate-300 hover:text-white">
              Contact Us
            </Link>
            <Link href="/privacy" className="text-rose-300 hover:underline">
              Privacy &amp; Terms
            </Link>
            <ThemeRainControls size="sm" />
          </div>
        </div>

        <header className="text-center space-y-3">
          <h1 className="text-3xl sm:text-4xl font-black text-white tracking-tight">
            Code Blue: ECG &amp; Sounds — Pricing &amp; Plans
          </h1>
          <p className="text-sm text-slate-300 max-w-2xl mx-auto">
            باقات وأسعار الاشتراك الرسمية لمنصة Code Blue: ECG &amp; Sounds — تشخيص تخطيط القلب بنموذج Fine-Tuned مُدرَّب بدقة وأصوات القلب والتنفس.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 text-xs pt-1">
            <span
              style={{
                backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='120' height='120' filter='url(%23n)' opacity='0.16'/%3E%3C/svg%3E")`,
                backgroundBlendMode: "overlay",
              }}
              className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 font-extrabold border bg-[#3a1622]/95 text-[#f5dce1] border-[#8b3a4f]/65 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
            >
              <span>20 Fine-Tuned Model ECGs / Day</span>
            </span>
            <span
              style={{
                backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='120' height='120' filter='url(%23n)' opacity='0.16'/%3E%3C/svg%3E")`,
                backgroundBlendMode: "overlay",
              }}
              className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 font-extrabold border bg-[#133326]/95 text-[#cdebd9] border-[#2e7d5b]/70 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
            >
              <span>Free Breath Sounds + 1 ECG / Day</span>
            </span>
          </div>
        </header>

        <section className="grid items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-[0.88fr_1.18fr_1.18fr_0.88fr]">
          {/* Starter Free */}
          <div className="flex flex-col rounded-2xl border border-white/12 bg-slate-900/80 p-5 text-center shadow-lg">
            <h2 className="text-base font-extrabold text-white">Starter Free · المجانية</h2>
            <p className="text-xs text-slate-400 mt-1">1 Fine-Tuned Model ECG / day</p>
            <div className="mt-4 flex items-baseline justify-center gap-1">
              <span className="text-3xl font-black text-white">$0</span>
              <span className="text-xs text-slate-400">/ forever</span>
            </div>
            <Link
              href="/"
              className="mt-5 w-full rounded-xl border border-rose-400/45 py-2.5 text-xs font-extrabold text-rose-200 hover:bg-rose-500/10"
            >
              Start Free · ابدأ مجانًا
            </Link>
            <ul className="mt-6 space-y-2.5 text-start text-xs text-slate-300 flex-1">
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>Chest &amp; Breath Sounds</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>1 Fine-Tuned Model ECG image / day</span>
              </li>
              <li className="flex items-start gap-2 opacity-45">
                <X className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                <span className="line-through">Full Heart Sounds &amp; Murmurs</span>
              </li>
            </ul>
          </div>

          {/* Pro Yearly (Center Large #1) */}
          <div className="relative flex flex-col rounded-2xl border-2 border-[#f43f5e]/85 bg-gradient-to-b from-[#1e1022] via-[#140e1f] to-[#0a0f1d] p-6 text-center shadow-[0_0_45px_rgba(225,29,72,0.28)] lg:-my-3">
            <div className="mx-auto mb-2 inline-flex items-center gap-1 rounded-full bg-rose-500/20 border border-rose-400/45 px-3 py-0.5 text-[10px] font-black uppercase tracking-wider text-rose-200">
              <Crown className="h-3 w-3" />
              <span>MOST POPULAR</span>
            </div>
            <h2 className="text-lg font-extrabold text-white">Pro Yearly · سنوي</h2>
            <p className="text-xs text-rose-300 font-bold mt-1">20 Fine-Tuned Model ECGs / Day</p>
            <div className="mt-4 flex items-baseline justify-center gap-1.5 flex-wrap">
              <span className="text-3xl sm:text-4xl font-black text-rose-300">$89.99</span>
              <span className="text-[11px] font-bold text-emerald-300">(Save 30%)</span>
              <span className="text-xs text-slate-300">/ year</span>
            </div>

            <a
              href={PLAY_STORE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="cb-btn-primary mt-5 w-full rounded-xl py-3 text-xs font-black text-white shadow-lg hover:brightness-110"
              style={{ background: "linear-gradient(135deg, #be123c 0%, #881337 100%)" }}
            >
              Subscribe via Google Play · اشترك سنويًا
            </a>
            <ul className="mt-6 space-y-2.5 text-start text-xs text-slate-200 flex-1">
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>Chest &amp; Breath Sounds</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span className="font-bold">20 Fine-Tuned Model ECGs / day</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>Full Heart Sounds &amp; Murmurs</span>
              </li>
            </ul>
          </div>

          {/* Pro Lifetime $299 (Center Large #2) */}
          <div className="relative flex flex-col rounded-2xl border-2 border-amber-400/80 bg-gradient-to-b from-[#23190d] via-[#151218] to-[#0a0f1d] p-6 text-center shadow-[0_0_45px_rgba(245,158,11,0.24)] lg:-my-3">
            <div className="mx-auto mb-2 inline-flex items-center gap-1 rounded-full bg-amber-500/20 border border-amber-400/45 px-3 py-0.5 text-[10px] font-black uppercase tracking-wider text-amber-200">
              <Sparkles className="h-3 w-3" />
              <span>LIFETIME ACCESS</span>
            </div>
            <h2 className="text-lg font-extrabold text-white">Pro Lifetime · مدى الحياة</h2>
            <p className="text-xs text-amber-300 font-bold mt-1">Pay Once · No Recurring Fees</p>
            <div className="mt-4 flex items-baseline justify-center gap-1.5 flex-wrap">
              <span className="text-3xl sm:text-4xl font-black text-amber-300">$299</span>
                            <span className="text-xs text-slate-300">/ once</span>
            </div>

            <a
              href={PLAY_STORE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-5 w-full rounded-xl py-3 text-xs font-black text-slate-950 shadow-lg hover:brightness-110"
              style={{ background: "linear-gradient(135deg, #fbbf24 0%, #d97706 100%)" }}
            >
              Get Lifetime on Google Play · امتلك الباقة
            </a>
            <ul className="mt-6 space-y-2.5 text-start text-xs text-slate-200 flex-1">
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span className="font-bold">All Pro features for service lifetime</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>20 ECGs/day + Heart &amp; Breath Sounds</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>All future ECG engine updates</span>
              </li>
            </ul>
          </div>

          {/* Pro Monthly */}
          <div className="flex flex-col rounded-2xl border border-white/12 bg-slate-900/80 p-5 text-center shadow-lg">
            <h2 className="text-base font-extrabold text-white">Pro Monthly · شهري</h2>
            <p className="text-xs text-slate-400 mt-1">20 Fine-Tuned Model ECGs / day</p>
            <div className="mt-4 flex items-baseline justify-center gap-1">
              <span className="text-3xl font-black text-rose-300">$11.99</span>
              <span className="text-xs text-slate-400">/ month</span>
            </div>
            <a
              href={PLAY_STORE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-5 w-full rounded-xl border border-rose-400/60 py-2.5 text-xs font-extrabold text-rose-200 hover:bg-rose-500/15"
            >
              Subscribe via Google Play · شهريًا
            </a>
            <ul className="mt-6 space-y-2.5 text-start text-xs text-slate-300 flex-1">
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>Chest &amp; Breath Sounds</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span className="font-bold">20 Fine-Tuned Model ECGs / day</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>Full Heart Sounds &amp; Murmurs</span>
              </li>
            </ul>
          </div>
        </section>

        <section className="rounded-2xl border border-white/12 bg-slate-900/75 p-5 sm:p-6 text-xs text-slate-300 space-y-3 leading-relaxed">
          <h2 className="text-sm font-extrabold text-white">
            Refund Policy &amp; Terms of Service · سياسة الاسترجاع والشروط والأحكام
          </h2>
          <p>
            Plans: Starter Free ($0), Pro Monthly ($11.99/month), Pro Yearly ($89.99/year), and Pro Lifetime
            ($299 one-time for the lifetime of the service, subject to fair-use daily caps). Monthly and yearly
            subscriptions auto-renew unless canceled at least 24 hours before the end of the current billing period
            via Google Play Account Settings (Android app) or support. Refund requests for verified technical or duplicate
            billing issues are reviewed within 7 days of purchase via{" "}
            <a href="mailto:support@codebluebank.com" className="text-rose-300 underline">
              support@codebluebank.com
            </a>{" "}
            or{" "}
            <a href="tel:+201036074403" className="text-emerald-300 underline">
              +20 103 607 4403 (01036074403)
            </a>
            .
          </p>
          <p dir="rtl" className="text-slate-300">
            الباقات الرسمية: المجانية ($0)، الشهري ($11.99/شهر)، السنوي ($89.99/سنة)، وباقة مدى الحياة ($299 دفعة واحدة مدى عمر الخدمة وتخضع لسياسة الاستخدام العادل اليومي). يمكن إلغاء التجديد في أي وقت قبل موعد التجديد التالي عبر Google Play أو support@codebluebank.com.
          </p>
        </section>

        <footer className="rounded-2xl border border-white/10 bg-slate-900/60 p-4 text-center text-xs text-slate-300 space-y-1">
          <div className="inline-flex items-center gap-1.5 font-semibold text-emerald-300">
            <ShieldCheck className="h-4 w-4" />
            <span>All Pro subscriptions are processed exclusively via Google Play Billing and sync automatically to your account</span>
          </div>
          <p className="text-slate-400">
            Developer: M.SHARKAWY (Code Blue Bank) · Cairo, Egypt (القاهرة - مصر) · Phone: +20 103 607 4403 (01036074403) · Email: support@codebluebank.com
          </p>
        </footer>
      </div>
    </main>
  );
}
