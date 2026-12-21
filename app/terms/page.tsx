import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Terms of Service — Code Blue Bank",
  description:
    "Terms of Service, clinical decision-support disclaimer, and subscription terms for Code Blue Bank ECG & Auscultation platform.",
};

export default function TermsPage() {
  return (
    <main className="min-h-screen bg-[#070b14] text-slate-100 px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl space-y-8 rounded-3xl border border-white/10 bg-slate-900/70 p-6 sm:p-10 shadow-2xl backdrop-blur-xl">
        <header className="space-y-3 border-b border-white/10 pb-6">
          <div className="flex items-center justify-between gap-4">
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-bold text-slate-200 hover:bg-white/10 transition"
            >
              ← Back to Code Blue
            </Link>
            <span className="text-xs font-semibold text-slate-400">
              Effective: December 2026
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
            Terms of Service — شروط الاستخدام
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            By accessing or using Code Blue Bank (ecg.codebluebank.com, the Code Blue Android app, and related services), you agree to these Terms of Service.
          </p>
        </header>

        <section className="space-y-3">
          <h2 className="text-lg font-extrabold text-rose-400">
            1. Clinical Decision Support & Educational Use Only
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Code Blue Bank provides AI-assisted ECG interpretation, auscultation training, and clinical pitfall alerts strictly for{" "}
            <strong className="text-white">educational and clinical decision-support purposes</strong> for healthcare professionals and medical students. It is{" "}
            <strong className="text-white">not a substitute</strong> for independent physician judgment, formal diagnostic cardiology review, or emergency medical care. High-risk interventions (defibrillation, cardioversion, reperfusion, pacing, or medication changes) always require treating physician verification.
          </p>
          <p dir="rtl" className="text-sm text-slate-300 leading-relaxed bg-white/5 rounded-2xl p-4 border border-white/10">
            تُقدّم منصة Code Blue Bank أدوات دعم قرار سريري وتدريب طبي لتحليل رسم القلب وأصوات القلب والرئة، ولا تُغني بأي حال عن التقييم الطبي المستقل أو قرار الطبيب المعالج في الحالات الطارئة.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-extrabold text-teal-300">
            2. Patient Privacy & De-Identification
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Users must remove or obscure personally identifiable patient information (full name, national ID, phone number, medical record number) before uploading ECG images. Uploaded images are processed solely to generate your diagnostic analysis and are not sold to third parties. See our{" "}
            <Link href="/privacy" className="text-teal-300 underline hover:text-teal-200">
              Privacy Policy
            </Link>{" "}
            for details.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-extrabold text-teal-300">
            3. Accounts, Quotas & Subscriptions
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Access to analysis quotas and Pro features requires an authenticated account. Subscriptions purchased via Google Play or authorized payment channels renew according to the selected billing cycle and may be managed or canceled at any time through your account or Google Play Subscriptions settings. Failed analyses due to server timeouts or connectivity issues are not deducted from your active quota.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-extrabold text-teal-300">
            4. Acceptable Use & Intellectual Property
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            You agree not to reverse-engineer, scrape, overload, or redistribute the Code Blue diagnostic models, UI assets, or audio libraries. All software, diagnostic engines, and branding remain the intellectual property of Code Blue Bank.
          </p>
        </section>

        <section className="space-y-3 border-t border-white/10 pt-6">
          <h2 className="text-lg font-extrabold text-white">5. Contact</h2>
          <p className="text-sm text-slate-300">
            Questions about these Terms or your subscription? Contact us at{" "}
            <a
              href="mailto:support@codebluebank.com"
              className="text-teal-300 underline hover:text-teal-200"
            >
              support@codebluebank.com
            </a>
            .
          </p>
        </section>
      </div>
    </main>
  );
}
