import React from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { Mail, Phone, MapPin, ShieldCheck, ArrowLeft, MessageCircle, UserCheck } from "lucide-react";
import ThemeRainControls from "@/components/ThemeRainControls";

export const metadata: Metadata = {
  title: "Contact Us & Merchant Information | Code Blue Bank",
  description:
    "Official contact details for Code Blue Bank by M.SHARKAWY — Cairo, Egypt address, support phone 01036074403, email support@codebluebank.com, and refund policy.",
};

export default function ContactPage() {
  return (
    <main className="h-[100dvh] w-full overflow-y-auto bg-transparent text-slate-100 px-4 py-10 sm:py-16">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/10"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Code Blue Bank</span>
          </Link>
          <div className="flex items-center gap-2.5">
            <Link
              href="/privacy"
              className="text-xs font-semibold text-rose-300 underline-offset-4 hover:underline"
            >
              Privacy &amp; Terms
            </Link>
            <ThemeRainControls size="sm" />
          </div>
        </div>

        <section className="rounded-3xl border border-white/15 bg-slate-900/80 p-6 sm:p-8 shadow-2xl space-y-6">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-bold text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Official Merchant &amp; Support Information</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white">
              Contact Code Blue Bank
            </h1>
            <p className="text-sm text-slate-300">
              تواصل معنا — البيانات الرسمية للمطور والدعم الفني والفواتير لمنصة Code Blue Bank التعليمية والطبية.
            </p>
          </div>

          <div className="grid gap-3">
            <div className="flex items-start gap-3 rounded-2xl border border-white/10 bg-slate-950/70 p-4">
              <UserCheck className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Developer &amp; Founder · المطور
                </div>
                <div className="mt-0.5 text-sm sm:text-base font-bold text-white">
                  M.SHARKAWY (Code Blue Bank)
                </div>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-2xl border border-white/10 bg-slate-950/70 p-4">
              <Mail className="h-5 w-5 text-rose-400 shrink-0 mt-0.5" />
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Support Email · البريد الإلكتروني للدعم
                </div>
                <a
                  href="mailto:support@codebluebank.com"
                  className="mt-0.5 block font-mono text-sm sm:text-base font-bold text-white hover:text-rose-300"
                >
                  support@codebluebank.com
                </a>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-2xl border border-white/10 bg-slate-950/70 p-4">
              <Phone className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Phone Number (Egypt) · رقم التواصل في مصر
                </div>
                <a
                  href="tel:+201036074403"
                  className="mt-0.5 block font-mono text-sm sm:text-base font-bold text-white hover:text-emerald-300"
                >
                  +20 103 607 4403 (01036074403)
                </a>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-2xl border border-white/10 bg-slate-950/70 p-4">
              <MapPin className="h-5 w-5 text-sky-400 shrink-0 mt-0.5" />
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Location Address · العنوان في مصر
                </div>
                <div className="mt-0.5 text-sm sm:text-base font-bold text-white">
                  Cairo, Egypt — القاهرة - مصر
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/5 p-4 space-y-2 text-xs text-slate-300 leading-relaxed">
            <h2 className="text-sm font-bold text-white">
              Billing, Cancellation &amp; Refund Policy · سياسة الاشتراكات والاسترجاع
            </h2>
            <p>
              Code Blue Bank offers digital educational subscriptions (Heart &amp; Lung Auscultation,
              12-Lead ECG Studio, 3D Anatomy Atlas, Radiology Studio, and Medical Question Bank).
              Subscriptions can be canceled at any time before the next renewal date. Refund requests
              for verified technical or duplicate billing issues are reviewed within 7 days of purchase
              via{" "}
              <a href="mailto:support@codebluebank.com" className="text-rose-300 underline">
                support@codebluebank.com
              </a>{" "}
              or{" "}
              <a href="tel:+201036074403" className="text-emerald-300 underline">
                01036074403
              </a>
              .
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <a
              href="https://wa.me/201036074403"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-xs font-bold text-white"
            >
              <MessageCircle className="h-4 w-4" />
              <span>WhatsApp Support · واتساب الدعم</span>
            </a>
            <a
              href="mailto:support@codebluebank.com"
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 hover:bg-white/15 px-4 py-2.5 text-xs font-bold text-white"
            >
              <Mail className="h-4 w-4" />
              <span>Email Support</span>
            </a>
          </div>
        </section>
      </div>
    </main>
  );
}
