"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  X,
  ArrowLeft,
  Settings,
  Tag,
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
  CheckCircle2,
  Clock,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { isNativeAndroidBillingAvailable, restoreNativePlayPurchases } from "@/lib/revenuecatNative";

export type AccountModalType =
  | null
  | "settings"
  | "promo"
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
  const [promoInput, setPromoInput] = useState("");
  const [promoStatus, setPromoStatus] = useState<{ ok: boolean; text: string } | null>(null);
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
        setRestoreMsg(isAr ? "حسابك حاليًا على الباقة المجانية (1 تحليل ECG يوميًا + الأصوات مجانًا)." : "Your account is currently on the Free plan (1 Fine-Tuned ECG/day + free auscultation).");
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

  const handleApplyPromo = (e: React.FormEvent) => {
    e.preventDefault();
    const code = promoInput.trim().toUpperCase();
    if (code.length < 4) {
      setPromoStatus({
        ok: false,
        text: isAr ? "أدخل برومو كود صحيح (4 أحرف على الأقل)." : "Enter a valid promo code (min 4 characters).",
      });
      return;
    }
    try {
      localStorage.setItem("codeblue_pending_promo", code);
    } catch {}
    setPromoStatus({
      ok: true,
      text: isAr
        ? `تم حفظ الكود ${code} — سيتم تطبيق خصم 20% تلقائيًا عند الاشتراك السنوي عبر الدفع الإلكتروني على الويب أو Google Play.`
        : `Code ${code} saved — 20% discount will apply automatically on your yearly Web or Google Play checkout.`,
    });
  };

  const faqs = isAr
    ? [
        {
          q: "ما هو المجاني وما هو المدفوع في Code Blue Bank؟",
          a: "أصوات الصدر والتنفس (أمامي/خلفي/جانبي) مجانية بالكامل بلا حدود، مع تحليل ECG واحد مجاني يوميًا. باقة Pro تفتح أصوات القلب واللغط القلبي كاملةً، و20 تحليلًا يوميًا بنموذج Fine-Tuned ووصولاً موحدًا عبر تطبيقات Code Blue بحساب واحد.",
        },
        {
          q: "كيف يعمل محرك تحليل الـ ECG (Fine-Tuned Model)؟",
          a: "يعتمد المحرك على تجميع 3 شبكات عصبية عميقة (ConvNeXt-Small + EfficientNetV2-S + DenseNet121) مدربة على أكثر من 75,800 تخطيط ECG حقيقي، مع قراءة قياسات الجهاز (OCR) وخرائط الحرارة (Grad-CAM) وبطاقات إكلينيكية تكيفية.",
        },
        {
          q: "كيف ألتقط أفضل صورة لورقة رسم القلب (12-Lead)؟",
          a: "ضع الورقة على سطح مستوٍ بإضاءة متساوية بدون انعكاس فلاش، وأمسك الهاتف بشكل عمودي تمامًا بحيث تظهر الـ 12 Lead وشريط النظم السفلي كاملة داخل الإطار.",
        },
        {
          q: "ما هي طرق الدفع المتاحة في مصر وخارجها؟",
          a: "على الويب عبر بوابة الدفع الإلكتروني المعتمدة في مصر (فيزا، ماستركارد، ميزة، فوري، ومحافظ إلكترونية)، وداخل تطبيق أندرويد عبر Google Play Billing.",
        },
        {
          q: "ما هي سياسة الإلغاء والاسترجاع؟",
          a: "يمكنك إلغاء التجديد التلقائي في أي وقت قبل موعد التجديد التالي. وفي حالة وجود مشكلة تقنية مثبتة أو خصم مكرر، يمكنك طلب مراجعة واسترجاع خلال 7 أيام عبر support@codebluebank.com أو 01036074403.",
        },
      ]
    : [
        {
          q: "What is included in Free vs. Pro?",
          a: "Chest & Breath auscultation audio across all 3 thoracic views (Anterior/Posterior/Lateral) is 100% free, plus 1 free Fine-Tuned Model ECG per day. Pro unlocks full Heart Sounds & Murmurs, 20 Fine-Tuned Model ECGs/day, and unified access across Code Blue Bank apps.",
        },
        {
          q: "How does the Fine-Tuned 12-Lead ECG Model work?",
          a: "It runs a calibrated 3-model ensemble (ConvNeXt-Small + EfficientNetV2-S + DenseNet121) trained on 75,800+ real ECGs, combined with header OCR, Grad-CAM visual heatmaps, and clinical pitfall rules.",
        },
        {
          q: "How do I capture the cleanest ECG photo?",
          a: "Place the printout flat under even lighting without flash glare, holding your phone parallel so all 12 leads and the rhythm strip are crisp and uncropped.",
        },
        {
          q: "What payment methods are supported?",
          a: "Web checkout supports Visa, Mastercard, Meeza, Fawry, and Egyptian mobile wallets, and Android in-app subscriptions run via Google Play Billing.",
        },
        {
          q: "What is the cancellation and refund policy?",
          a: "You may cancel renewal anytime. Verified technical or duplicate billing issues are eligible for review within 7 days via support@codebluebank.com or +20 103 607 4403.",
        },
      ];

  const isSubView = modal !== "settings";

  const content = (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/80 p-3 sm:p-4 backdrop-blur-md"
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

            {/* Group 1: Promo & Restore */}
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] divide-y divide-white/10 overflow-hidden text-xs">
              <button
                type="button"
                onClick={() => onNavigate("promo")}
                className="flex w-full items-center justify-between px-3.5 py-3 hover:bg-white/5 cursor-pointer"
              >
                <span className="flex items-center gap-2.5 font-semibold text-slate-100">
                  <Tag className="h-4 w-4 text-amber-400" />
                  <span>{isAr ? "إضافة برومو كود" : "Add Promo Code"}</span>
                </span>
                <ChevronRight className="h-4 w-4 text-slate-500 rtl:rotate-180" />
              </button>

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

              <a
                href="/validations"
                onClick={onClose}
                className="flex w-full items-center justify-between px-3.5 py-3 hover:bg-white/5"
              >
                <span className="flex items-center gap-2.5 font-semibold text-emerald-200">
                  <BookOpen className="h-4 w-4 text-emerald-400" />
                  <span>{isAr ? "التحقق العلمي (STARD-AI)" : "Clinical Validations (STARD-AI)"}</span>
                </span>
                <ChevronRight className="h-4 w-4 text-slate-500 rtl:rotate-180" />
              </a>

              <a
                href="/privacy"
                onClick={onClose}
                className="flex w-full items-center justify-between px-3.5 py-3 hover:bg-white/5"
              >
                <span className="flex items-center gap-2.5 font-semibold text-slate-100">
                  <Info className="h-4 w-4 text-slate-400" />
                  <span>{isAr ? "الخصوصية والشروط" : "Privacy & Terms"}</span>
                </span>
                <ChevronRight className="h-4 w-4 text-slate-500 rtl:rotate-180" />
              </a>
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
                        ? "سيتم حذف حسابك وسجل الاستخدام نهائيًا (صور الـ ECG لا تُخزن لدينا أبدًا). تنبيه: حذف الحساب لا يلغي اشتراك Google Play/App Store تلقائيًا — يرجى إلغاؤه من المتجر لإيقاف التجديد. هل أنت متأكد؟"
                        : "This permanently deletes your account and usage history (ECG images are never stored). Note: deleting your account does not auto-cancel Google Play / App Store subscriptions—please cancel in your store settings. Are you sure?"}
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

        {/* 2. ADD PROMO CODE MODAL */}
        {modal === "promo" && (
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-rose-500/15 border border-rose-400/30 text-rose-300">
                <Tag className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-white">
                  {isAr ? "إضافة برومو كود" : "Add Promo Code"}
                </h3>
                <p className="text-xs text-slate-400">
                  {isAr ? "خصم 20% فوري على الاشتراك السنوي" : "Instant 20% off your yearly Pro subscription"}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-white/5 p-3 text-[11px] text-slate-300 space-y-1">
              <div className="flex items-center gap-1.5 text-emerald-300 font-semibold">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{isAr ? "الأكواد المدعومة:" : "Supported codes:"}</span>
              </div>
              <p>
                {isAr
                  ? "أكواد الحملات الرسمية فقط — تعمل على الباقة السنوية عبر الويب و Google Play."
                  : "Official campaign promo codes — valid for Web & Google Play Yearly."}
              </p>
            </div>

            <form onSubmit={handleApplyPromo} className="space-y-3">
              <input
                type="text"
                value={promoInput}
                onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                placeholder={isAr ? "أدخل البرومو كود هنا" : "Enter promo code"}
                className="w-full rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 font-mono text-sm uppercase tracking-wider text-white placeholder:text-slate-500 outline-none focus:border-rose-400/70"
              />
              {promoStatus && (
                <div
                  className={`rounded-xl border px-3 py-2.5 text-xs space-y-2.5 ${
                    promoStatus.ok
                      ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-100"
                      : "border-rose-400/35 bg-rose-500/15 text-rose-200"
                  }`}
                >
                  <div>{promoStatus.text}</div>
                  {promoStatus.ok && (
                    <div className="pt-1 border-t border-emerald-400/25 space-y-2">
                      <div className="font-bold text-amber-200">
                        {isAr
                          ? "أنت على بُعد خطوة واحدة فقط من الحصول على خصم 20%!"
                          : "You're just 1 step away from claiming your 20% discount!"}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          window.dispatchEvent(new CustomEvent("codeblue:open-pricing"));
                        }}
                        className="w-full rounded-xl bg-gradient-to-r from-amber-500 to-rose-600 py-2 px-3 text-xs font-black text-white shadow-md hover:brightness-110 cursor-pointer"
                      >
                        {isAr ? "الذهاب للخطط والاشتراك الآن" : "Go to Plans & Subscribe Now"}
                      </button>
                    </div>
                  )}
                </div>
              )}
              <button
                type="submit"
                className="w-full rounded-2xl bg-gradient-to-r from-[#be123c] to-[#881337] py-2.5 text-sm font-bold text-white shadow-lg hover:brightness-110 cursor-pointer"
              >
                {isAr ? "تطبيق الكود" : "Apply Code"}
              </button>
            </form>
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
                  {isAr ? "كل ما تحتاج معرفته عن التطبيق والاشتراكات" : "Everything about Fine-Tuned ECG Model, Auscultation & Billing"}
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
                  {isAr ? "إرشادات الاستخدام السريري (IFU)" : "Instructions for Use (IFU)"}
                </h3>
                <p className="text-xs text-slate-400">
                  {isAr ? "دليل الاستخدام الآمن لمنصة Code Blue ECG & Sounds" : "Clinical & educational usage guide"}
                </p>
              </div>
            </div>

            <div className="space-y-2.5 text-xs text-slate-200 leading-relaxed">
              <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                <div className="font-bold text-sky-300 mb-1">
                  {isAr ? "1. الفئة المستهدفة والغرض" : "1. Intended Use & Audience"}
                </div>
                <p className="text-slate-300">
                  {isAr
                    ? "مصمم لطلبة الطب، أطباء الامتياز، النواب، والممارسين الصحيين للتدريب على سماع القلب والرئة ومراجعة تفسير تخطيط القلب (12-Lead ECG)."
                    : "Designed for medical students, house officers, residents, and healthcare clinicians for auscultation training and 12-lead ECG interpretation support."}
                </p>
              </div>

              <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                <div className="font-bold text-rose-300 mb-1">
                  {isAr ? "2. خطوات تحليل الـ ECG بدقة عالية" : "2. 12-Lead ECG Capture Checklist"}
                </div>
                <ul className="list-disc list-inside space-y-1 text-slate-300">
                  <li>{isAr ? "تأكد من إضاءة واضحة وعدم وجود انعكاس فلاش على الشبكة." : "Use even lighting with zero flash glare on the ECG grid."}</li>
                  <li>{isAr ? "صوّر الورقة عموديًا مع ظهور الـ 12 Lead كاملة." : "Hold camera flat & parallel showing all 12 leads uncropped."}</li>
                  <li>{isAr ? "أدخل الأعراض والعلامات الحيوية عند وجودها لرفع دقة التمييز التفريقي." : "Enter vitals & symptoms to refine look-alike differentials (e.g., STEMI vs. Pericarditis)."}</li>
                </ul>
              </div>

              <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                <div className="font-bold text-emerald-300 mb-1">
                  {isAr ? "3. محاكي السماعة والمجسمات الهولوجرامية" : "3. Auscultation & Holographic Thorax"}
                </div>
                <p className="text-slate-300">
                  {isAr
                    ? "في القلب راقب النقاط النابضة (1–8) شاملة الإبط والسباتي؛ وفي الصدر بدّل بين الأمامي والخلفي والجانبي لمراجعة مثلث التسمع ومنطقة تروب."
                    : "In Heart mode, follow synced pulsing landmarks (1–8 incl. Axilla & Carotid); in Chest mode, switch Anterior/Posterior/Lateral views to review Traube's space & Triangle of Auscultation."}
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
