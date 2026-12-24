"use client";

import React from "react";
import Link from "next/link";
import { Mail, Phone, MapPin, ShieldCheck, ArrowLeft, MessageCircle, UserCheck, Languages } from "lucide-react";
import ThemeRainControls from "@/components/ThemeRainControls";
import { useLanguageStore } from "@/stores/languageStore";

export default function ContactPage() {
  const locale = useLanguageStore((s) => s.locale);
  const toggleLocale = useLanguageStore((s) => s.toggleLocale);
  const isAr = locale === "ar";

  return (
    <main
      dir={isAr ? "rtl" : "ltr"}
      className="h-[100dvh] w-full overflow-y-auto bg-transparent text-slate-100 px-4 py-10 sm:py-16"
    >
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/10"
          >
            <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
            <span>{isAr ? "العودة إلى Code Blue: ECG & Sounds" : "Back to Code Blue: ECG & Sounds"}</span>
          </Link>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={toggleLocale}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-1.5 text-xs font-bold text-rose-100 hover:bg-rose-500/25 cursor-pointer"
            >
              <Languages className="h-3.5 w-3.5" />
              <span>{isAr ? "English" : "العربية"}</span>
            </button>
            <Link
              href="/privacy"
              className="text-xs font-semibold text-rose-300 underline-offset-4 hover:underline"
            >
              {isAr ? "الخصوصية والشروط" : "Privacy & Terms"}
            </Link>
            <ThemeRainControls isAr={isAr} size="sm" />
          </div>
        </div>

        <section className="rounded-3xl border border-white/15 bg-slate-900/80 p-6 sm:p-8 shadow-2xl space-y-6">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-bold text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>
                {isAr ? "البيانات الرسمية للمطور والدعم الفني" : "Official Merchant & Support Information"}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white">
              {isAr ? "تواصل مع Code Blue: ECG & Sounds" : "Contact Code Blue: ECG & Sounds"}
            </h1>
            <p className="text-sm text-slate-300">
              {isAr
                ? "البيانات الرسمية للمطور والدعم الفني والفواتير لمنصة Code Blue: ECG & Sounds التعليمية والطبية."
                : "Official developer, technical support, and billing contact details for Code Blue: ECG & Sounds."}
            </p>
          </div>

          <div className="grid gap-3">
            <div className="flex items-start gap-3 rounded-2xl border border-white/10 bg-slate-950/70 p-4">
              <UserCheck className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  {isAr ? "المطور والمؤسس" : "Developer & Founder"}
                </div>
                <div className="mt-0.5 text-sm sm:text-base font-bold text-white" dir="ltr">
                  M.SHARKAWY (Code Blue Bank)
                </div>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-2xl border border-white/10 bg-slate-950/70 p-4">
              <Mail className="h-5 w-5 text-rose-400 shrink-0 mt-0.5" />
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  {isAr ? "البريد الإلكتروني للدعم" : "Support Email"}
                </div>
                <a
                  href="mailto:support@codebluebank.com"
                  dir="ltr"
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
                  {isAr ? "رقم التواصل في مصر" : "Phone Number (Egypt)"}
                </div>
                <a
                  href="tel:+201036074403"
                  dir="ltr"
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
                  {isAr ? "العنوان" : "Location Address"}
                </div>
                <div className="mt-0.5 text-sm sm:text-base font-bold text-white">
                  {isAr ? "القاهرة - مصر" : "Cairo, Egypt"}
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/5 p-4 space-y-2.5 text-xs text-slate-300 leading-relaxed">
            <h2 className="text-sm font-bold text-white">
              {isAr ? "سياسة الاشتراكات والإلغاء والاسترجاع" : "Billing, Cancellation & Refund Policy"}
            </h2>
            {isAr ? (
              <p>
                تقدّم منصة <strong>Code Blue: ECG &amp; Sounds</strong> اشتراكات رقمية تعليمية لاستوديو
                تحليل رسم القلب (12-Lead ECG)، وأصوات القلب والـ Murmurs ثلاثية الأبعاد، ومختبر أصوات
                التنفس. يمكن إلغاء التجديد التلقائي لاشتراكات Google Play في أي وقت قبل موعد التجديد
                القادم لإيقاف الخصم المستقبلي (مع استمرار الصلاحية حتى نهاية الفترة المدفوعة). ونظرًا
                لأن الخدمة رقمية وتُفعَّل فورًا، لا تُرد المبالغ بعد التفعيل إلا في حالات الخصم المكرر
                أو وجود عطل تقني مؤكد منع الاستفادة من الاشتراك خلال 7 أيام من الشراء عبر{" "}
                <a href="mailto:support@codebluebank.com" className="text-rose-300 underline">
                  support@codebluebank.com
                </a>{" "}
                أو{" "}
                <a href="tel:+201036074403" className="text-emerald-300 underline" dir="ltr">
                  01036074403
                </a>
                .
              </p>
            ) : (
              <p>
                <strong>Code Blue: ECG &amp; Sounds</strong> offers digital educational access to the
                12-Lead ECG Diagnostic Studio, Interactive 3D Heart Auscultation &amp; Murmurs, and
                Breath Sounds Lab. Auto-renewing Google Play subscriptions can be canceled at any time
                before the next billing date to stop future renewals (access continues until the end of
                the paid period). Because digital access is delivered immediately, completed payments
                are non-refundable except for verified duplicate charges or unresolved technical
                activation issues reported within 7 days of purchase via{" "}
                <a href="mailto:support@codebluebank.com" className="text-rose-300 underline">
                  support@codebluebank.com
                </a>{" "}
                or{" "}
                <a href="tel:+201036074403" className="text-emerald-300 underline">
                  01036074403
                </a>
                .
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <a
              href="https://wa.me/201036074403"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-xs font-bold text-white"
            >
              <MessageCircle className="h-4 w-4" />
              <span>{isAr ? "واتساب الدعم" : "WhatsApp Support"}</span>
            </a>
            <a
              href="mailto:support@codebluebank.com"
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 hover:bg-white/15 px-4 py-2.5 text-xs font-bold text-white"
            >
              <Mail className="h-4 w-4" />
              <span>{isAr ? "مراسلة بالبريد" : "Email Support"}</span>
            </a>
          </div>
        </section>
      </div>
    </main>
  );
}
