"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  X,
  ArrowLeft,
  Settings,
  RotateCcw,
  Mail,
  Phone,
  MapPin,
  MessageCircle,
  HelpCircle,
  BookOpen,
  Info,
  ChevronDown,
  ChevronRight,
  ShieldAlert,
  ExternalLink,
  Clock,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { isInsideAndroidApp, isNativeAndroidBillingAvailable, restoreNativePlayPurchases } from "@/lib/revenuecatNative";

export type AccountModalType =
  | null
  | "settings"
  | "contact"
  | "help"
  | "ifu";

export const DEVELOPER_NAME_EN = "M.SHARKAWY";
export const DEVELOPER_NAME_AR = "M.SHARKAWY";
export const SUPPORT_EMAIL = "support@codebluebank.com";
export const SUPPORT_PHONE_LOCAL = "01036074403";
export const SUPPORT_PHONE_INTL = "+20 103 607 4403";
export const SUPPORT_ADDRESS_AR = "القاهرة - مصر";
export const SUPPORT_ADDRESS_EN = "Cairo, Egypt";

export function AccountMenuModals({
  modal,
  onNavigate,
  onClose,
  isAr,
  isAdmin,
  userId,
  userEmail,
}: {
  modal: AccountModalType;
  onNavigate: (next: AccountModalType) => void;
  onClose: () => void;
  isAr: boolean;
  isAdmin: boolean;
  userId: string;
  userEmail: string;
}) {
  void userEmail;
  const [mounted, setMounted] = useState(false);
  const [restoreMsg, setRestoreMsg] = useState<string | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [deleteStep, setDeleteStep] = useState<"idle" | "confirm" | "deleting">("idle");
  const [deleteMsg, setDeleteMsg] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!modal || !mounted) return null;

  const handleRestorePurchase = async () => {
    setRestoreMsg(isAr ? "جاري فحص حالة اشتراكك على السيرفر..." : "Verifying your subscription...");
    try {
      if (isAdmin) {
        setRestoreMsg(isAr ? "حسابك مفعّل بصلاحية الأدمن الكاملة بدون قيود." : "Full Admin Access is active with unlimited usage.");
        return;
      }
      if (!userId || !isSupabaseConfigured) {
        setRestoreMsg(isAr ? "لا يوجد اشتراك مدفوع نشط حاليًا." : "No active paid subscription found.");
        return;
      }
      if (isNativeAndroidBillingAvailable()) {
        const rcRes = await restoreNativePlayPurchases(userId);
        if (rcRes.ok && rcRes.active) {
          setRestoreMsg(
            isAr
              ? "تم استعادة اشتراكك بنجاح من Google Play! جاري التحديث..."
              : "Google Play Pro subscription restored! Refreshing..."
          );
          window.setTimeout(() => window.location.reload(), 1400);
          return;
        }
      }
      const { data } = await supabase
        .from("subscriptions")
        .select("status, plan, expires_at")
        .eq("user_id", userId)
        .maybeSingle();
      if (data && data.status === "active") {
        setRestoreMsg(
          isAr ? `تم استعادة وتأكيد اشتراكك (${data.plan}) بنجاح.` : `Active subscription verified (${data.plan}).`
        );
      } else {
        setRestoreMsg(isAr ? "حسابك حاليًا على الباقة المجانية (1 تحليل ECG يوميًا + أصوات التنفس مجانًا)." : "Your account is currently on the Free plan (1 Fine-Tuned ECG/day + free breath sounds).");
      }
    } catch {
      setRestoreMsg(isAr ? "حسابك حاليًا على الباقة المجانية." : "Your account is currently on the Free plan.");
    }
  };

  const handleDeleteAccount = async () => {
    if (isAdmin) {
      setDeleteMsg(isAr ? "لا يمكن حذف حساب الأدمن الرئيسي من التطبيق." : "Admin account cannot be deleted from inside the app.");
      return;
    }
    setDeleteStep("deleting");
    setDeleteMsg(null);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess.session?.access_token || "";
      const res = await fetch("/api/account/delete", {
        method: "DELETE",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        await supabase.auth.signOut().catch(() => {});
        try { localStorage.clear(); } catch {}
        window.location.href = "/";
        return;
      }
      setDeleteMsg((isAr ? data.error_ar || data.error : data.error) || (isAr ? "تعذر حذف الحساب حاليًا." : "Unable to delete account right now."));
      setDeleteStep("idle");
    } catch {
      setDeleteMsg(isAr ? "تعذر الاتصال بالسيرفر لحذف الحساب." : "Network error while deleting account.");
      setDeleteStep("idle");
    }
  };

  const faqs = isAr
    ? [
        {
          q: "ما هو الاستخدام المقصود للمنصة (Intended Use)؟",
          a: "منصة Code Blue Bank أداة تعليمية وتدريبية ومرجعية لدعم التفكير السريري لطلاب الطب والأطباء في قراءة تخطيط القلب (ECG) وأصوات القلب والصدر. المنصة ليست جهازاً طبياً معتمداً (غير مصنّفة كـ SaMD تشخيصي مستقل) ولا تُغني عن التقييم المستقل للطبيب المختص أو قرارات الطوارئ السريرية؛ يجب دائماً مراجعة جميع المخرجات والقياسات الآلية ومطابقتها مع الحالة الإكلينيكية الكاملة للمريض.",
        },
        {
          q: "ما هو المجاني وما هو المدفوع في Code Blue Bank؟",
          a: "أصوات الصدر والتنفس (أمامي/خلفي/جانبي) مجانية بالكامل بلا حدود، مع تحليل ECG واحد مجاني يوميًا. باقة Pro تفتح أصوات القلب واللغط القلبي كاملةً، و20 تحليلًا يوميًا بمحرك التشخيص المتخصص ووصولاً موحدًا عبر تطبيقات Code Blue بحساب واحد.",
        },
        {
          q: "كيف يعمل محرك تحليل الـ ECG في Code Blue؟",
          a: "يعمل المحرك بمنظومة هجينة متعددة المتخصصين (6 وحدات عصبية متخصصة تشمل متخصص توقف القلب والرجفان البطيني + معايرة شبكية + خرائط Grad-CAM + قواعد طوارئ حتمية) مدربة على قواعد بيانات سريرية مفتوحة مرخّصة للاستخدام التجاري (PTB-XL وChapman–Shaoxing–Ningbo وPhysioNet Challenge 2021 وMIT-BIH/VFDB/CUDB وMIMIC-IV-ECG). يمكنك مراجعة تفاصيل التدقيق والرخص كاملة في صفحة التحقق العلمي (/validations).",
        },
        {
          q: "كيف ألتقط أفضل صورة لورقة رسم القلب (12-Lead)؟",
          a: "ضع الورقة على سطح مستوٍ بإضاءة متساوية بدون انعكاس فلاش، وأمسك الهاتف بشكل عمودي تمامًا بحيث تظهر الـ 12 Lead وشريط النظم السفلي كاملة داخل الإطار.",
        },
        {
          q: isInsideAndroidApp() ? "كيف تتم الاشتراكات داخل التطبيق؟" : "ما هي طرق الدفع المتاحة في مصر وخارجها؟",
          a: isInsideAndroidApp()
            ? "داخل تطبيق أندرويد تتم جميع الاشتراكات وإدارتها وإلغاؤها حصريًا وبأمان عبر Google Play Billing."
            : "تتم جميع الاشتراكات حصريًا وبأمان عبر تطبيق Code Blue على Google Play، ويتفعّل اشتراك Pro تلقائيًا على حسابك في الموقع والتطبيق معًا.",
        },
        {
          q: "ما هي سياسة الإلغاء والاسترجاع؟",
          a: "يمكنك إلغاء التجديد التلقائي في أي وقت قبل موعد التجديد التالي. وفي حالة وجود مشكلة تقنية مثبتة أو خصم مكرر، يمكنك طلب مراجعة واسترجاع خلال 7 أيام عبر support@codebluebank.com أو 01036074403.",
        },
      ]
    : [
        {
          q: "What is the Intended Use of Code Blue Bank?",
          a: "Code Blue Bank is an educational, training, and clinical reference tool designed for medical students and healthcare professionals practicing ECG interpretation and cardiopulmonary auscultation. It is NOT a standalone medical device (not FDA-cleared or CE-marked SaMD) and does not replace independent physician interpretation or emergency clinical judgment. All automated outputs and measurements must be verified by a qualified clinician in the full clinical context.",
        },
        {
          q: "What is included in Free vs. Pro?",
          a: "Chest & Breath auscultation audio across all 3 thoracic views (Anterior/Posterior/Lateral) is 100% free, plus 1 free specialist ECG analysis per day. Pro unlocks full Heart Sounds & Murmurs, 20 specialist ECG analyses/day, and unified access across Code Blue Bank apps.",
        },
        {
          q: "How does the Code Blue 12-Lead ECG Engine work?",
          a: "It uses a multi-specialist hybrid architecture (6 specialized neural modules including a dedicated 12-lead Cardiac Arrest specialist, grid-physics calibration, Grad-CAM localization, and deterministic clinical rules) trained on open commercially permissive datasets (PTB-XL, Chapman–Shaoxing–Ningbo, PhysioNet Challenge 2021, MIT-BIH/VFDB/CUDB, and MIMIC-IV-ECG). Full technical audits and dataset licenses are published at /validations.",
        },
        {
          q: "How do I capture the cleanest ECG photo?",
          a: "Place the printout flat under even lighting without flash glare, holding your phone parallel so all 12 leads and the rhythm strip are crisp and uncropped.",
        },
        {
          q: isInsideAndroidApp() ? "How are in-app subscriptions billed?" : "What payment methods are supported?",
          a: isInsideAndroidApp()
            ? "Inside the Android app, all subscriptions, renewals, and cancellations are managed exclusively and securely through Google Play Billing."
            : "All subscriptions are processed exclusively and securely via the Code Blue Android app on Google Play, and your Pro access syncs automatically to your account across web and mobile.",
        },
        {
          q: "What is the cancellation and refund policy?",
          a: "You may cancel renewal anytime. Verified technical or duplicate billing issues are eligible for review within 7 days via support@codebluebank.com or +20 103 607 4403.",
        },
      ];

  const isSubView = modal !== "settings";

  const content = (
    <div
      className="cb-glass cb-modal-backdrop fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/80 p-3 sm:p-4 backdrop-blur-md"
      dir={isAr ? "rtl" : "ltr"}
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md max-h-[86dvh] overflow-y-auto rounded-3xl border border-white/15 bg-slate-950/98 p-5 text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Navigation Bar */}
        <div className="mb-4 flex items-center justify-between gap-2 border-b border-white/10 pb-3">
          {isSubView ? (
            <button
              type="button"
              onClick={() => onNavigate("settings")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-2.5 py-1 text-xs font-bold text-slate-200 hover:bg-white/10 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
              <span>{isAr ? "الإعدادات" : "Settings"}</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <Settings className="h-4 w-4 text-rose-400" />
              <span className="text-sm font-extrabold text-white">
                {isAr ? "الإعدادات والحساب" : "Settings & Account"}
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-xl border border-white/10 bg-white/5 p-1.5 text-slate-300 hover:bg-white/15 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 0. MAIN SETTINGS HUB (PMcardio Style — No Notifications) */}
        {modal === "settings" && (
          <div className="space-y-3.5">
            {/* Brand & Developer Card */}
            <div className="rounded-2xl border border-rose-400/25 bg-gradient-to-br from-rose-950/60 via-slate-900/90 to-slate-950 p-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-white">Code Blue Bank</div>
                <div className="text-[11px] text-slate-300 mt-0.5">
                  {isAr ? `المطور: ${DEVELOPER_NAME_AR}` : `Developer: ${DEVELOPER_NAME_EN}`}
                </div>
                <div className="text-[10.5px] font-mono text-rose-300 truncate">{SUPPORT_EMAIL}</div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate("contact")}
                className="shrink-0 rounded-xl bg-rose-600 hover:bg-rose-500 px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer"
              >
                {isAr ? "تواصل معنا" : "Contact Us"}
              </button>
            </div>

            {/* Group 1: Restore Subscription */}
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] divide-y divide-white/10 overflow-hidden text-xs">
              <button
                type="button"
                onClick={handleRestorePurchase}
                className="flex w-full items-center justify-between px-3.5 py-3 hover:bg-white/5 cursor-pointer"
              >
                <span className="flex items-center gap-2.5 font-semibold text-slate-100">
                  <RotateCcw className="h-4 w-4 text-slate-400" />
                  <span>{isAr ? "استعادة الاشتراك" : "Restore Purchase"}</span>
                </span>
                <ChevronRight className="h-4 w-4 text-slate-500 rtl:rotate-180" />
              </button>

            </div>

            {restoreMsg && (
              <div className="rounded-xl border border-sky-400/30 bg-sky-500/10 px-3 py-2 text-xs text-sky-200">
                {restoreMsg}
              </div>
            )}

            {/* Group 2: Contact, Help Center, IFU, Privacy & Terms */}
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] divide-y divide-white/10 overflow-hidden text-xs">
              <button
                type="button"
                onClick={() => onNavigate("contact")}
                className="flex w-full items-center justify-between px-3.5 py-3 hover:bg-white/5 cursor-pointer"
              >
                <span className="flex items-center gap-2.5 font-semibold text-slate-100">
                  <MessageCircle className="h-4 w-4 text-emerald-400" />
                  <span>{isAr ? "تواصل معنا (الدعم الفني)" : "Contact Us"}</span>
                </span>
                <ChevronRight className="h-4 w-4 text-slate-500 rtl:rotate-180" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate("help")}
                className="flex w-full items-center justify-between px-3.5 py-3 hover:bg-white/5 cursor-pointer"
              >
                <span className="flex items-center gap-2.5 font-semibold text-slate-100">
                  <HelpCircle className="h-4 w-4 text-sky-400" />
                  <span>{isAr ? "مركز المساعدة والأسئلة الشائعة" : "Help Center & FAQ"}</span>
                </span>
                <ChevronRight className="h-4 w-4 text-slate-500 rtl:rotate-180" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate("ifu")}
                className="flex w-full items-center justify-between px-3.5 py-3 hover:bg-white/5 cursor-pointer"
              >
                <span className="flex items-center gap-2.5 font-semibold text-slate-100">
                  <BookOpen className="h-4 w-4 text-indigo-400" />
                  <span>{isAr ? "إرشادات الاستخدام (IFU)" : "Instructions for Use"}</span>
                </span>
                <ChevronRight className="h-4 w-4 text-slate-500 rtl:rotate-180" />
              </button>

              <Link prefetch
                href="/validations"
                onClick={onClose}
                className="flex w-full items-center justify-between px-3.5 py-3 hover:bg-white/5"
              >
                <span className="flex items-center gap-2.5 font-semibold text-emerald-200">
                  <BookOpen className="h-4 w-4 text-emerald-400" />
                  <span>{isAr ? "التحقق العلمي (STARD-AI)" : "Clinical Validations (STARD-AI)"}</span>
                </span>
                <ChevronRight className="h-4 w-4 text-slate-500 rtl:rotate-180" />
              </Link>

              <Link prefetch
                href="/privacy"
                onClick={onClose}
                className="flex w-full items-center justify-between px-3.5 py-3 hover:bg-white/5"
              >
                <span className="flex items-center gap-2.5 font-semibold text-slate-100">
                  <Info className="h-4 w-4 text-slate-400" />
                  <span>{isAr ? "الخصوصية والشروط" : "Privacy & Terms"}</span>
                </span>
                <ChevronRight className="h-4 w-4 text-slate-500 rtl:rotate-180" />
              </Link>
            </div>

            {!isAdmin && (
              <div className="rounded-2xl border border-rose-500/25 bg-rose-950/20 p-3 space-y-2">
                {deleteStep === "idle" ? (
                  <button
                    type="button"
                    onClick={() => setDeleteStep("confirm")}
                    className="flex w-full items-center justify-between text-xs font-bold text-rose-300 hover:text-rose-200 cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <Trash2 className="h-3.5 w-3.5 text-rose-400" />
                      <span>{isAr ? "حذف الحساب والبيانات نهائيًا" : "Delete Account Permanently"}</span>
                    </span>
                    <ChevronRight className="h-3.5 w-3.5 text-rose-400/70 rtl:rotate-180" />
                  </button>
                ) : (
                  <div className="space-y-2 text-[11px] text-rose-200">
                    <p className="leading-relaxed">
                      {isAr
                        ? "سيتم حذف حسابك وسجل الاستخدام نهائيًا (صور الـ ECG لا تُخزن لدينا أبدًا). تنبيه: حذف الحساب لا يلغي اشتراك Google Play تلقائيًا — يرجى إلغاؤه من إعدادات Google Play لإيقاف التجديد. هل أنت متأكد؟"
                        : "This permanently deletes your account and usage history (ECG images are never stored). Note: deleting your account does not auto-cancel Google Play subscriptions—please cancel in Google Play Account Settings. Are you sure?"}
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={deleteStep === "deleting"}
                        onClick={handleDeleteAccount}
                        className="rounded-xl bg-rose-600 hover:bg-rose-500 px-3 py-1.5 text-[11px] font-extrabold text-white cursor-pointer disabled:opacity-50"
                      >
                        {deleteStep === "deleting"
                          ? isAr ? "جاري الحذف..." : "Deleting..."
                          : isAr ? "تأكيد الحذف النهائي" : "Confirm Delete"}
                      </button>
                      <button
                        type="button"
                        disabled={deleteStep === "deleting"}
                        onClick={() => setDeleteStep("idle")}
                        className="rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-slate-200 cursor-pointer"
                      >
                        {isAr ? "إلغاء" : "Cancel"}
                      </button>
                    </div>
                  </div>
                )}
                {deleteMsg && <div className="text-[11px] text-amber-300">{deleteMsg}</div>}
              </div>
            )}
          </div>
        )}

        {/* 3. CONTACT US MODAL (DEVELOPER + SUPPORT EMAIL + EGYPT PHONE + CAIRO ADDRESS) */}
        {modal === "contact" && (
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-300">
                <MessageCircle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-white">
                  {isAr ? "تواصل معنا — الدعم الفني" : "Contact Us & Support"}
                </h3>
                <p className="text-xs text-slate-300">
                  {isAr
                    ? `المطور: ${DEVELOPER_NAME_AR} (Code Blue Bank)`
                    : `Developer: ${DEVELOPER_NAME_EN} (Code Blue Bank)`}
                </p>
              </div>
            </div>

            <div className="space-y-2.5 rounded-2xl border border-white/10 bg-white/5 p-3.5 text-xs">
              <div className="flex items-center gap-2.5 text-slate-200">
                <ShieldCheck className="h-4 w-4 text-rose-300 shrink-0" />
                <span className="font-bold">
                  {isAr ? `المطور: ${DEVELOPER_NAME_AR}` : `Developer: ${DEVELOPER_NAME_EN}`}
                </span>
              </div>
              <a
                href={`mailto:${SUPPORT_EMAIL}`}
                className="flex items-center gap-2.5 text-slate-200 hover:text-white"
              >
                <Mail className="h-4 w-4 text-rose-400 shrink-0" />
                <div>
                  <div className="text-[10px] text-slate-400">{isAr ? "بريد الدعم الفني" : "Support Email"}</div>
                  <div className="font-mono font-bold">{SUPPORT_EMAIL}</div>
                </div>
              </a>
              <a
                href="tel:+201036074403"
                className="flex items-center gap-2.5 text-slate-200 hover:text-white"
              >
                <Phone className="h-4 w-4 text-emerald-400 shrink-0" />
                <div>
                  <div className="text-[10px] text-slate-400">{isAr ? "هاتف التواصل / واتساب" : "Phone / WhatsApp (Egypt)"}</div>
                  <div className="font-mono font-bold" dir="ltr">
                    {SUPPORT_PHONE_INTL} ({SUPPORT_PHONE_LOCAL})
                  </div>
                </div>
              </a>
              <div className="flex items-center gap-2.5 text-slate-200">
                <MapPin className="h-4 w-4 text-sky-400 shrink-0" />
                <div>
                  <div className="text-[10px] text-slate-400">{isAr ? "العنوان" : "Address"}</div>
                  <div className="font-semibold">{isAr ? SUPPORT_ADDRESS_AR : SUPPORT_ADDRESS_EN}</div>
                </div>
              </div>
              <div className="flex items-center gap-2.5 text-slate-300 border-t border-white/10 pt-2 text-[11px]">
                <Clock className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                <span>
                  {isAr ? "متوسط وقت الرد: خلال 24 ساعة يوميًا" : "Average response time: within 24 hours daily"}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <a
                href="https://wa.me/201036074403"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600/90 hover:bg-emerald-500 py-2.5 text-xs font-bold text-white"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span>{isAr ? "واتساب مباشر" : "WhatsApp"}</span>
              </a>
              <a
                href="/contact"
                onClick={onClose}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/10 hover:bg-white/15 py-2.5 text-xs font-bold text-slate-100"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>{isAr ? "صفحة التواصل الرسمية" : "Official Contact Page"}</span>
              </a>
            </div>
          </div>
        )}

        {/* 4. HELP CENTER MODAL */}
        {modal === "help" && (
          <div className="space-y-3.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-sky-500/15 border border-sky-400/30 text-sky-300">
                <HelpCircle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-white">
                  {isAr ? "مركز المساعدة" : "Help Center"}
                </h3>
                <p className="text-xs text-slate-400">
                  {isAr ? "كل ما تحتاج معرفته عن التطبيق والاشتراكات" : "Everything about Code Blue ECG Engine, Auscultation & Billing"}
                </p>
              </div>
            </div>

            <div className="space-y-2">
              {faqs.map((item, idx) => {
                const open = openFaq === idx;
                return (
                  <div key={idx} className="rounded-xl border border-white/10 bg-white/5 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setOpenFaq(open ? null : idx)}
                      className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-start text-xs font-bold text-white cursor-pointer"
                    >
                      <span>{item.q}</span>
                      <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`} />
                    </button>
                    {open && (
                      <div className="border-t border-white/10 px-3.5 py-2.5 text-xs text-slate-300 leading-relaxed">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 5. INSTRUCTIONS FOR USE (IFU) MODAL */}
        {modal === "ifu" && (
          <div className="space-y-3.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-indigo-500/15 border border-indigo-400/30 text-indigo-300">
                <BookOpen className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-white">
                  {isAr ? "دليل وتعليمات الاستخدام (IFU)" : "Instructions for Use (IFU)"}
                </h3>
                <p className="text-xs text-slate-400">
                  {isAr ? "شرح تفصيلي لاستخدام محرك الـ ECG ومحاكي الأصوات بأعلى دقة" : "Complete step-by-step guide for ECG Studio & 3D Auscultation"}
                </p>
              </div>
            </div>

            <div className="space-y-2.5 text-xs text-slate-200 leading-relaxed max-h-[58vh] overflow-y-auto pe-1">
              <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                <div className="font-bold text-sky-300 mb-1">
                  {isAr ? "1. الفئة المستهدفة والغرض من المنصة" : "1. Intended Use & Target Audience"}
                </div>
                <p className="text-slate-300">
                  {isAr
                    ? "منصة Code Blue Bank مصممة لطلبة الطب وأطباء الامتياز والنواب والممارسين الصحيين للتدريب العملي على سماع أصوات القلب والرئة، ومراجعة قراءة تخطيط القلب (12-Lead ECG) مع تشخيص تفريقي مرتّب ونقاط إكلينيكية مركّزة."
                    : "Code Blue Bank is built for medical students, house officers, residents, and clinicians to practice 3D cardiopulmonary auscultation and review 12-lead ECGs with ranked differentials and focused bedside pearls."}
                </p>
              </div>

              <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                <div className="font-bold text-rose-300 mb-1.5">
                  {isAr ? "2. أفضل طريقة لتصوير وتحليل رسم القلب (12-Lead ECG)" : "2. 12-Lead ECG Capture & Analysis Checklist"}
                </div>
                <ul className="list-disc list-inside space-y-1.5 text-slate-300">
                  <li>
                    {isAr
                      ? "الإضاءة والزاوية: افرد الورقة على سطح مستوٍ بإضاءة متوازنة بدون فلاش أو ظل، وصوّرها عمودياً مع ظهور الـ 12 Lead وشريط الإيقاع بالكامل."
                      : "Lighting & Angle: Lay the tracing flat under even lighting without flash glare, and hold the camera parallel with all 12 leads and rhythm strip visible."}
                  </li>
                  <li>
                    {isAr
                      ? "القص والتدوير السريع: استخدم أداة القص قبل التحليل لإزالة أي خلفية زائدة أو تدوير الورقة المائلة للحصول على أدق قراءة."
                      : "Quick Crop & Rotate: Trim clutter around the paper or straighten tilted photos before running analysis."}
                  </li>
                  <li>
                    {isAr
                      ? "دمج أكثر من صورة: لو الورقة طويلة أو مقسومة على صورتين، ارفع الصورتين معاً ليقوم المحرك بدمجهما في قراءة واحدة."
                      : "Multi-Image Fusion: If a tracing is split across two shots, upload both images together for a unified analysis."}
                  </li>
                  <li>
                    {isAr
                      ? "مراجعة السرعة والمعايرة: تأكد دائماً من سرعة الورقة (25 أو 50 mm/s) والمعايرة (10 mm/mV) المكتوبة في رأس التخطيط للتأكد من دقة قياسات HR وQRS وQTc."
                      : "Verify Paper Speed & Gain: Always confirm printed speed (25 vs 50 mm/s) and gain (10 mm/mV) so HR, QRS, and QTc estimates stay accurate."}
                  </li>
                </ul>
              </div>

              <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                <div className="font-bold text-amber-300 mb-1.5">
                  {isAr ? "3. الكروت السريرية (+ Cards)، مستويات الخطورة، والمقارنة التسلسلية" : "3. Adaptive +Cards, Urgency Tiers & Serial Comparison"}
                </div>
                <ul className="list-disc list-inside space-y-1.5 text-slate-300">
                  <li>
                    {isAr
                      ? "تفعيل + Cards: عند وجود ألم صدر، إغماء، ضيق تنفس، مريض CKD/DKA، أو رياضي شاب، فعّل الكارت المناسب لحسم التشخيصات المتشابهة مثل STEMI مقابل Pericarditis وHyperkalemia وWellens وHCM."
                      : "Use +Cards: Whenever chest pain, syncope, dyspnea, CKD/DKA, or a young athlete applies, tap the matching card to resolve mimics such as STEMI vs. Pericarditis, Hyperkalemia, Wellens, or HCM."}
                  </li>
                  <li>
                    {isAr
                      ? "قراءة التقرير وخريطة Grad-CAM: راجع مستوى الخطورة (طبيعي / غير طبيعي / عاجل / حرج)، وتابع الأقطاب المحددة بـ Grad-CAM لمطابقتها بعينك على الورقة."
                      : "Reading Results & Grad-CAM: Review the 4-tier urgency badge (Normal / Abnormal / Urgent / Critical) and inspect the highlighted Grad-CAM culprit leads on your tracing."}
                  </li>
                  <li>
                    {isAr
                      ? "المقارنة التسلسلية (Serial ECG): يمكنك مقارنة تخطيط جديد مع تخطيط سابق لنفس المريض لرصد التغيرات الديناميكية في ST أو موجة T."
                      : "Serial Comparison: Compare a new tracing against a prior ECG from the same patient to track dynamic ST-segment or T-wave evolution."}
                  </li>
                </ul>
              </div>

              <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                <div className="font-bold text-emerald-300 mb-1.5">
                  {isAr ? "4. محاكي أصوات القلب والرئة ثلاثي الأبعاد واختبار OSCE" : "4. 3D Heart & Lung Auscultation + OSCE Mode"}
                </div>
                <ul className="list-disc list-inside space-y-1.5 text-slate-300">
                  <li>
                    {isAr
                      ? "وضع القلب: اضغط على البؤر النابضة (1–8) من الأورطي والرئوي وErb's point والميترالي حتى السباتي والـ Left Mid-Axillary Line، مع تزامن مباشر للصوت مع شريط الـ ECG والـ Phonocardiogram."
                      : "Heart Mode: Tap pulsing landmarks (1–8) across Aortic, Pulmonic, Erb's point, Tricuspid, Mitral, Carotid, and Left Mid-Axillary Line with live ECG and phonocardiogram sync."}
                  </li>
                  <li>
                    {isAr
                      ? "وضع الصدر والتنفس: بدّل بين المنظور الأمامي والخلفي والجانبي لاستكشاف النقاط التشريحية مثل Triangle of Auscultation وTraube's space مع حركة التنفس المتزامنة."
                      : "Lung Mode: Switch Anterior, Posterior, and Lateral views to explore landmarks including Triangle of Auscultation and Traube's space synced to the breath cycle."}
                  </li>
                  <li>
                    {isAr
                      ? "وضع OSCE: اختبر أذنك بدون إظهار اسم الصوت قبل الامتحانات العملية والنبطشيات."
                      : "OSCE Quiz Mode: Practice blind auscultation without labels to sharpen bedside recognition before exams."}
                  </li>
                </ul>
              </div>

              <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                <div className="font-bold text-violet-300 mb-1">
                  {isAr ? "5. الخصوصية التامة والتحكم في المظهر" : "5. Zero-Storage Privacy & Theme Controls"}
                </div>
                <p className="text-slate-300">
                  {isAr
                    ? "تُعالج صور الـ ECG لحظياً في الذاكرة فقط ولا تُحفظ أو تُخزّن على أي سيرفر. كما يمكنك التبديل في أي وقت بين الوضع النهاري والليلي وتأثير المطر من الشريط العلوي أو قائمة الحساب."
                    : "All ECG photos are processed strictly in memory and are never stored on any server. Switch freely between Day Mode, Night Mode, and Rain ambience from the top bar or Account menu."}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2 rounded-2xl border border-amber-400/30 bg-amber-500/10 p-3 text-[11px] text-amber-200 leading-relaxed">
              <ShieldAlert className="h-4 w-4 shrink-0 text-amber-300 mt-0.5" />
              <span>
                {isAr
                  ? "تنويه طبي إلزامي: Code Blue Bank أداة تعليمية ومساعدة للقرار السريري، وليست جهازًا طبيًا معتمدًا ولا تغني أبدًا عن التشخيص الطبي المباشر أو بروتوكولات الطوارئ."
                  : "Mandatory Medical Disclaimer: Code Blue Bank is an educational and decision-support platform. It is not a certified medical device and never replaces independent clinical judgment or emergency care."}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return createPortal(content, document.body);
}
