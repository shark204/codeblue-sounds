import React from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { Check, Plus, X, Crown, ShieldCheck, ArrowLeft } from "lucide-react";

export const metadata: Metadata = {
  title: "Pricing & Plans | Code Blue: ECG & Sounds",
  description:
    "Official subscription plans and EGP pricing for Code Blue: ECG & Sounds — Free (0 EGP), Pro Monthly (149 EGP/month), and Pro Yearly (1,249 EGP/year, or 999 EGP/year with Verified Ambassador 20% code).",
};

export default function PricingPage() {
  return (
    <main className="h-[100dvh] w-full overflow-y-auto bg-[#070b14] text-slate-100 px-4 py-10 sm:py-14">
      <div className="mx-auto max-w-5xl space-y-8">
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
              <Plus className="h-3.5 w-3.5 text-rose-500 stroke-[3] shrink-0" aria-hidden="true" />
              <span>Save 20% with Verified Ambassador Code</span>
            </span>
            <span
              style={{
                backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='120' height='120' filter='url(%23n)' opacity='0.16'/%3E%3C/svg%3E")`,
                backgroundBlendMode: "overlay",
              }}
              className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 font-extrabold border bg-[#3a1622]/95 text-[#f5dce1] border-[#8b3a4f]/65 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
            >
              <Plus className="h-3.5 w-3.5 text-rose-500 stroke-[3] shrink-0" aria-hidden="true" />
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

        <section className="grid items-stretch gap-5 md:grid-cols-3">
          {/* Starter Free */}
          <div className="flex flex-col rounded-2xl border border-white/12 bg-slate-900/80 p-6 text-center shadow-lg">
            <h2 className="text-base font-extrabold text-white">Starter Free · المجانية</h2>
            <p className="text-xs text-slate-400 mt-1">1 Fine-Tuned Model ECG / day</p>
            <div className="mt-4 flex items-baseline justify-center gap-1">
              <span className="text-3xl font-black text-white">0 EGP</span>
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
                <span>Chest &amp; Breath Sounds — 3 Thoracic Views (أصوات الصدر والتنفس)</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>1 Fine-Tuned Model ECG image / day (صورة تشخيص يوميًا)</span>
              </li>
              <li className="flex items-start gap-2 opacity-45">
                <X className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                <span className="line-through">Full Heart Sounds &amp; Murmurs</span>
              </li>
              <li className="flex items-start gap-2 opacity-45">
                <X className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                <span className="line-through">Verified Ambassador Code</span>
              </li>
            </ul>
          </div>

          {/* Pro Yearly (Recommended) */}
          <div className="relative flex flex-col rounded-2xl border-2 border-[#f43f5e]/85 bg-gradient-to-b from-[#1e1022] via-[#140e1f] to-[#0a0f1d] p-6 text-center shadow-[0_0_45px_rgba(225,29,72,0.28)] md:-my-3">
            <div className="mx-auto mb-2 inline-flex items-center gap-1 rounded-full bg-rose-500/20 border border-rose-400/45 px-3 py-0.5 text-[10px] font-black uppercase tracking-wider text-rose-200">
              <Crown className="h-3 w-3" />
              <span>RECOMMENDED · الأكثر اختيارًا</span>
            </div>
            <h2 className="text-lg font-extrabold text-white">Pro Yearly · سنوي</h2>
            <p className="text-xs text-rose-300 font-bold mt-1">20 Fine-Tuned Model ECGs / Day</p>
            <div className="mt-4 flex items-baseline justify-center gap-1.5">
              <span className="text-3xl font-black text-rose-300">1,249 EGP</span>
              <span className="text-xs text-slate-300">/ year</span>
            </div>

            <Link
              href="/"
              className="mt-5 w-full rounded-xl py-3 text-xs font-black text-white shadow-lg hover:brightness-110"
              style={{ background: "linear-gradient(135deg, #be123c 0%, #881337 100%)" }}
            >
              Subscribe Yearly · اشترك سنويًا
            </Link>
            <ul className="mt-6 space-y-2.5 text-start text-xs text-slate-200 flex-1">
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>Chest &amp; Breath Sounds (3 Thoracic Views)</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span className="font-bold">20 Fine-Tuned Model ECG images / day (20 صورة تشخيص يوميًا)</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>Full Heart Sounds &amp; Murmurs (أصوات القلب واللغط القلبي)</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span className="font-bold text-emerald-400">
                  Verified Ambassador Code (20% off for friends + 1/2/3 mo Pro &amp; 20% rewards)
                </span>
              </li>
            </ul>
          </div>

          {/* Pro Monthly */}
          <div className="flex flex-col rounded-2xl border border-white/12 bg-slate-900/80 p-6 text-center shadow-lg">
            <h2 className="text-base font-extrabold text-white">Pro Monthly · شهري</h2>
            <p className="text-xs text-slate-400 mt-1">20 Fine-Tuned Model ECGs / day</p>
            <div className="mt-4 flex items-baseline justify-center gap-1">
              <span className="text-3xl font-black text-rose-300">149 EGP</span>
              <span className="text-xs text-slate-400">/ month</span>
            </div>
            <Link
              href="/"
              className="mt-5 w-full rounded-xl border border-rose-400/60 py-2.5 text-xs font-extrabold text-rose-200 hover:bg-rose-500/15"
            >
              Subscribe Monthly · ابدأ شهريًا
            </Link>
            <ul className="mt-6 space-y-2.5 text-start text-xs text-slate-300 flex-1">
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>Chest &amp; Breath Sounds (3 Thoracic Views)</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span className="font-bold">20 Fine-Tuned Model ECG images / day</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>Full Heart Sounds &amp; Murmurs</span>
              </li>
              <li className="flex items-start gap-2 opacity-45">
                <X className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                <span className="line-through">Verified Ambassador Code</span>
              </li>
            </ul>
          </div>
        </section>

        <section className="rounded-2xl border border-white/12 bg-slate-900/75 p-5 sm:p-6 text-xs text-slate-300 space-y-3 leading-relaxed">
          <h2 className="text-sm font-extrabold text-white">
            Refund Policy &amp; Terms of Service · سياسة الاسترجاع والشروط والأحكام
          </h2>
          <p>
            All Egypt subscriptions are billed in Egyptian Pounds (EGP): Starter Free (0 EGP), Pro Monthly (149 EGP/month),
            and Pro Yearly (1,249 EGP/year). Subscriptions may be canceled at any time before the next renewal cycle.
            Refund requests for verified technical or duplicate billing issues are reviewed within 7 days of purchase by
            contacting{" "}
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
            تُحصّل جميع اشتراكات مصر بالجنيه المصري (ج.م / EGP): المجانية (0 ج.م)، الشهري (149 ج.م/شهر)، السنوي (1,249 ج.م/سنة).
            يمكن إلغاء التجديد في أي وقت قبل موعد التجديد التالي، وتتوفر مراجعة الاسترجاع خلال 7 أيام من الشراء في حالة وجود مشكلة
            تقنية مثبتة أو خصم مكرر عبر البريد الإلكتروني support@codebluebank.com أو الهاتف 01036074403.
          </p>
        </section>

        <footer className="rounded-2xl border border-white/10 bg-slate-900/60 p-4 text-center text-xs text-slate-300 space-y-1">
          <div className="inline-flex items-center gap-1.5 font-semibold text-emerald-300">
            <ShieldCheck className="h-4 w-4" />
            <span>Payments processed securely via Web Checkout (Visa, Mastercard, Meeza, Fawry, Mobile Wallets)</span>
          </div>
          <p className="text-slate-400">
            Developer: M.SHARKAWY (Code Blue Bank) · Cairo, Egypt (القاهرة - مصر) · Phone: +20 103 607 4403 (01036074403) · Email: support@codebluebank.com
          </p>
        </footer>
      </div>
    </main>
  );
}
