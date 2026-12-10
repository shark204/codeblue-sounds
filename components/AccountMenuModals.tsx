"use client";

import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  X,
  ArrowLeft,
  Settings,
  Heart,
  Copy,
  Check,
  Share2,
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
  Sparkles,
  Award,
  ExternalLink,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Wallet,
  Lock,
  Trash2,
} from "lucide-react";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { isNativeAndroidBillingAvailable, restoreNativePlayPurchases } from "@/lib/revenuecatNative";

export type AccountModalType =
  | null
  | "settings"
  | "invite"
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

export function buildReferralCode(userId: string): string {
  const clean = userId.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  const base = (clean.slice(0, 6) + clean.slice(-2)).padEnd(6, "X").slice(0, 6);
  return `CB${base}`;
}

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
  const [mounted, setMounted] = useState(false);
  const [copied, setCopied] = useState(false);
  const [promoInput, setPromoInput] = useState("");
  const [promoStatus, setPromoStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [restoreMsg, setRestoreMsg] = useState<string | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [isYearlyPro, setIsYearlyPro] = useState(false);
  const [confirmedInvites, setConfirmedInvites] = useState(0);
  const [walletEgp, setWalletEgp] = useState(0);
  const [payoutDest, setPayoutDest] = useState("");
  const [payoutMethod, setPayoutMethod] = useState("instapay");
  const [claimMsg, setClaimMsg] = useState<string | null>(null);
  const [showAmbPop, setShowAmbPop] = useState(false);
  const [deleteStep, setDeleteStep] = useState<"idle" | "confirm" | "deleting">("idle");
  const [deleteMsg, setDeleteMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!userId || !isSupabaseConfigured || (modal !== "settings" && modal !== "invite")) return;
    let active = true;
    (async () => {
      try {
        const [subRes, refRes] = await Promise.all([
          supabase.from("subscriptions").select("status, plan, expires_at").eq("user_id", userId).maybeSingle(),
          supabase.from("referral_profiles").select("successful_invites, wallet_balance_egp, is_ambassador").eq("user_id", userId).maybeSingle(),
        ]);
        if (!active) return;
        const s = subRes.data;
        const activeYearly = Boolean(
          isAdmin ||
            (s && s.status === "active" && s.plan === "yearly" && (!s.expires_at || new Date(s.expires_at).getTime() > Date.now()))
        );
        setIsYearlyPro(activeYearly);
        if (refRes.data) {
          setConfirmedInvites(Number(refRes.data.successful_invites || 0));
          setWalletEgp(Number(refRes.data.wallet_balance_egp || 0));
        }
      } catch {}
    })();
    return () => {
      active = false;
    };
  }, [userId, isAdmin, modal]);

  useEffect(() => {
    setMounted(true);
  }, []);

  const referralCode = useMemo(() => buildReferralCode(userId || userEmail), [userId, userEmail]);
  const shareUrl = `https://ecg.codebluebank.com/?ref=${referralCode}`;

  if (!modal || !mounted) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(referralCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  const handleShare = async () => {
    const text = isAr
      ? `استخدم كودي ${referralCode} على Code Blue Bank واحصل على خصم 20% على الاشتراك السنوي (أصوات القلب والرئة + تحليل ECG بنموذج Fine-Tuned): ${shareUrl}`
      : `Use my Code Blue Bank referral code ${referralCode} for 20% off your yearly Pro subscription (Heart/Lung Auscultation + 12-Lead ECG Fine-Tuned Model): ${shareUrl}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "Code Blue Bank — 20% Off", text, url: shareUrl });
        return;
      }
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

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
        text: isAr ? "أدخل كود خصم أو دعوة صحيح (4 أحرف على الأقل)." : "Enter a valid promo or referral code (min 4 characters).",
      });
      return;
    }
    if (code === referralCode) {
      setPromoStatus({
        ok: false,
        text: isAr ? "لا يمكنك استخدام كود الدعوة الخاص بك لنفس الحساب." : "You cannot redeem your own referral code.",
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
          q: "كيف يعمل نظام الدعوات ومكافآت السفير؟",
          a: "صديقك يحصل على خصم 20% على الاشتراك السنوي. بعد تأكيد اشتراكه ومرور 7 أيام بدون استرجاع تحصل على: الصديق 1 (+شهر Pro)، الصديق 2 (+شهرين)، الصديق 3 (+3 شهور). وعند 5 مشتركين مؤكدين يمكنك تفعيل عضوية السفير بعمولة نقدية 20% بعد فترة تأكيد 14 يومًا.",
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
          q: "How does the Referral & Ambassador program work?",
          a: "Friends get 20% off their yearly subscription. After their payment clears the 7-day verification hold, you receive +1 month Pro (1st), +2 months (2nd), +3 months (3rd). At 5+ confirmed paid invites, you qualify for Verified Ambassador 20% cash commissions (14-day hold).",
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

            {/* Group 1: Invite, Promo, Restore */}
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] divide-y divide-white/10 overflow-hidden text-xs">
              <button
                type="button"
                onClick={() => onNavigate("invite")}
                className="flex w-full items-center justify-between px-3.5 py-3 hover:bg-white/5 cursor-pointer"
              >
                <span className="flex items-center gap-2.5 font-semibold text-slate-100">
                  <Heart className="h-4 w-4 text-rose-400" />
                  <span>{isAr ? "دعوة الأصدقاء ونظام السفراء" : "Invite Friends & Ambassadors"}</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="rounded-full bg-sky-500/20 px-2 py-0.5 text-[10px] font-bold text-sky-300">
                    20%
                  </span>
                  <ChevronRight className="h-4 w-4 text-slate-500 rtl:rotate-180" />
                </span>
              </button>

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

              <div className="relative flex w-full items-center justify-between px-3.5 py-3 hover:bg-white/5">
                <button
                  type="button"
                  onClick={() => onNavigate("invite")}
                  className="flex flex-1 items-center gap-2.5 font-semibold text-slate-100 text-start cursor-pointer"
                >
                  <CheckCircle2 className={`h-4 w-4 ${isYearlyPro ? "text-emerald-400" : "text-slate-500"}`} />
                  <span>{isAr ? "السفير المعتمد" : "Verified Ambassador"}</span>
                </button>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowAmbPop((v) => !v)}
                    aria-label="Verified Ambassador Rules"
                    className="flex h-5 w-5 items-center justify-center rounded-full border border-emerald-400/50 bg-emerald-500/15 text-[10px] font-black text-emerald-300 hover:bg-emerald-500/30 cursor-pointer"
                  >
                    !
                  </button>
                  <ChevronRight className="h-4 w-4 text-slate-500 rtl:rotate-180" />
                </div>
                {showAmbPop && (
                  <div className="absolute top-full mt-1 ltr:right-3 rtl:left-3 z-50 w-72 rounded-2xl border border-emerald-400/35 bg-slate-950/98 p-3 text-[11px] text-slate-200 leading-relaxed shadow-2xl">
                    <div className="font-bold text-emerald-300 mb-1">
                      {isAr ? "نظام السفير المعتمد" : "Verified Ambassador Program"}
                    </div>
                    <p>
                      {isAr
                        ? "يتفعّل تلقائيًا لمشتركي Pro السنوي: يمنح أصدقاءك خصم 20% (في مصر بـ EGP وخارجها بـ USD)، وتكسب أيام Pro ثم عمولة 20% كاش قابلة للمطالبة بعد 5 دعوات مؤكدة وفترة تأكيد 14 يومًا."
                        : "Activates automatically for Yearly Pro subscribers: friends save 20% in their local currency, you earn Pro days and unlock 20% cash payout claims at 5 confirmed yearly invites (14-day refund hold)."}
                    </p>
                  </div>
                )}
              </div>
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
                        ? "سيتم حذف حسابك وسجل الاستخدام والإحالات نهائيًا (صور الـ ECG لا تُخزن لدينا أبدًا). تنبيه: حذف الحساب لا يلغي اشتراك Google Play/App Store تلقائيًا — يرجى إلغاؤه من المتجر لإيقاف التجديد. هل أنت متأكد؟"
                        : "This permanently deletes your account, usage history, and referral data (ECG images are never stored). Note: deleting your account does not auto-cancel Google Play / App Store subscriptions—please cancel in your store settings. Are you sure?"}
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

        {/* 1. VERIFIED AMBASSADOR & REFERRAL MODAL */}
        {modal === "invite" && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-rose-400/30 bg-gradient-to-br from-[#be123c]/25 via-slate-900/90 to-slate-950 p-4 text-center">
              <div className="mx-auto mb-2 inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-3 py-0.5 text-[10.5px] font-extrabold text-emerald-300">
                {isYearlyPro ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5 text-amber-300" />}
                <span>
                  {isYearlyPro
                    ? isAr
                      ? "سفير معتمد مفعّل"
                      : "Verified Ambassador · Active"
                    : isAr
                      ? "مغلق — يتفعّل بالاشتراك في Pro السنوي"
                      : "Locked — Subscribe to Pro Yearly to Activate"}
                </span>
              </div>
              <h3 className="text-base font-extrabold text-white">
                {isAr ? "ادعُ زملاءك — خصم 20% لهم ومكافآت وأرباح لك" : "Invite Colleagues — 20% Off & Ambassador Rewards"}
              </h3>
              <p className="mt-1 text-[11.5px] text-slate-200 leading-relaxed">
                {isAr
                  ? "زميلك يحصل على خصم 20% بعملة بلده، وأنت تكسب مكافآت وأرباح بعد 14 يومًا من اشتراكه بدون استرداد."
                  : "Your colleague gets 20% off in their local currency, and you earn rewards after a 14-day refund-free hold."}
              </p>
            </div>

            {/* Progress Bar toward 5 Confirmed Invites (Cash Claim Unlock) */}
            <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-300 flex items-center gap-1.5 font-semibold">
                  <Award className="h-3.5 w-3.5 text-rose-400" />
                  {isAr ? "الدعوات السنوية المؤكدة" : "Confirmed Yearly Invites"}
                </span>
                <span className="font-mono font-extrabold text-white">{confirmedInvites} / 5</span>
              </div>

              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                <div className="h-full rounded-full bg-gradient-to-r from-[#be123c] to-emerald-400 transition-all duration-300" style={{ width: `${Math.min(100, (confirmedInvites / 5) * 100)}%` }} />
              </div>

              <div className="grid grid-cols-4 gap-1.5 pt-1 text-center text-[10px]">
                <div className={`rounded-lg border p-1.5 ${confirmedInvites >= 1 ? "bg-emerald-500/15 border-emerald-400/40" : "bg-slate-900/80 border-white/10"}`}>
                  <div className="font-bold text-rose-300">1</div>
                  <div className="text-slate-300">{isAr ? "+شهر" : "+1 Mo Pro"}</div>
                </div>
                <div className={`rounded-lg border p-1.5 ${confirmedInvites >= 2 ? "bg-emerald-500/15 border-emerald-400/40" : "bg-slate-900/80 border-white/10"}`}>
                  <div className="font-bold text-rose-300">2</div>
                  <div className="text-slate-300">{isAr ? "+شهرين" : "+2 Mo Pro"}</div>
                </div>
                <div className={`rounded-lg border p-1.5 ${confirmedInvites >= 3 ? "bg-emerald-500/15 border-emerald-400/40" : "bg-slate-900/80 border-white/10"}`}>
                  <div className="font-bold text-emerald-300">3</div>
                  <div className="text-slate-300">{isAr ? "+3 شهور" : "+3 Mo Pro"}</div>
                </div>
                <div className={`rounded-lg border p-1.5 ${confirmedInvites >= 5 ? "bg-emerald-500/20 border-emerald-400/50" : "bg-rose-500/12 border-rose-400/30"}`}>
                  <div className="font-bold text-emerald-300">5+</div>
                  <div className="text-emerald-200">{isAr ? "سحب 20%" : "20% Cash"}</div>
                </div>
              </div>

              <p className="text-[10.5px] text-slate-300 leading-relaxed pt-1">
                {isAr
                  ? "أول 3 دعوات = شهور Pro مجانية، ومن الدعوة الـ 5 تبدأ عمولة 20% كاش على كل اشتراك جديد (مثال: 1,249 ج.م = 250 ج.م لك)."
                  : "Invites 1–3 earn bonus Pro months; from the 5th invite onward you earn 20% cash per new subscription (e.g. 1,249 EGP → 250 EGP)."}
              </p>

              <div className="border-t border-white/10 pt-2 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-slate-300 flex items-center gap-1.5">
                    <Wallet className="h-3.5 w-3.5 text-emerald-400" />
                    {isAr ? "رصيد المحفظة (حد السحب 500 ج.م)" : "Ambassador Wallet (Min 500 EGP)"}
                  </span>
                  <span className="font-mono font-extrabold text-emerald-300">{walletEgp.toFixed(0)} / 500 EGP</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div className="h-full rounded-full bg-emerald-400 transition-all duration-300" style={{ width: `${Math.min(100, (walletEgp / 500) * 100)}%` }} />
                </div>
              </div>
            </div>

            {/* Verified Ambassador Code Box */}
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-rose-400/35 bg-slate-900/90 px-3.5 py-2.5">
              <div>
                <div className="text-[10px] text-slate-300">{isAr ? "كود السفير الخاص بك" : "Your Ambassador Code"}</div>
                <span className="font-mono text-base font-extrabold tracking-widest text-rose-300">
                  {isYearlyPro ? referralCode : "••••••••"}
                </span>
              </div>
              {isYearlyPro ? (
                <button type="button" onClick={handleCopy} className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/20 cursor-pointer">
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copied ? (isAr ? "تم النسخ" : "Copied") : isAr ? "نسخ الكود" : "Copy Code"}</span>
                </button>
              ) : (
                <button type="button" onClick={() => { onClose(); window.dispatchEvent(new CustomEvent("codeblue:open-pricing")); }} className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 px-3 py-1.5 text-xs font-extrabold text-white cursor-pointer">
                  <span>{isAr ? "اشترك سنويًا لفتح كودك" : "Subscribe Yearly to Unlock"}</span>
                </button>
              )}
            </div>

            <button
              type="button"
              disabled={!isYearlyPro}
              onClick={handleShare}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#be123c] to-[#881337] py-2.5 text-sm font-bold text-white shadow-lg hover:brightness-110 disabled:opacity-45 cursor-pointer"
            >
              <Share2 className="h-4 w-4" />
              <span>{isAr ? "مشاركة رابط الدعوة" : "Share Invite Link"}</span>
            </button>

            {/* Claim Payout Form (Unlocks automatically once 5+ confirmed invites & >= 500 EGP) */}
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3.5 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-white flex items-center gap-1.5">
                  <Wallet className="h-3.5 w-3.5 text-emerald-400" />
                  <span>{isAr ? "سحب الأرباح" : "Claim Ambassador Payout"}</span>
                </span>
                <span className="text-[10px] text-slate-400">
                  {isAr ? "الحد الأدنى: 5 دعوات + 500 ج.م" : "Min: 5 invites + 500 EGP"}
                </span>
              </div>

              {confirmedInvites >= 5 && walletEgp >= 500 ? (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={payoutMethod}
                      onChange={(e) => setPayoutMethod(e.target.value)}
                      className="rounded-xl border border-white/15 bg-slate-900 px-2.5 py-2 text-xs text-white"
                    >
                      <option value="instapay">InstaPay (Egypt)</option>
                      <option value="vodafone_cash">Vodafone Cash</option>
                      <option value="paypal">PayPal / Wise (Intl)</option>
                    </select>
                    <input
                      type="text"
                      value={payoutDest}
                      onChange={(e) => setPayoutDest(e.target.value)}
                      placeholder={isAr ? "رقم المحفظة / إنستاباي / إيميل" : "Phone / InstaPay / PayPal"}
                      className="rounded-xl border border-white/15 bg-slate-900 px-2.5 py-2 text-xs text-white outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (payoutDest.trim().length < 5) {
                        setClaimMsg(isAr ? "أدخل بيانات الاستلام بشكل صحيح." : "Enter valid payout destination.");
                        return;
                      }
                      const msg = encodeURIComponent(
                        `Ambassador Payout Claim — Code: ${referralCode} | Method: ${payoutMethod} | Dest: ${payoutDest} | Balance: ${walletEgp} EGP | Email: ${userEmail}`
                      );
                      window.open(`https://wa.me/201036074403?text=${msg}`, "_blank", "noopener,noreferrer");
                      setClaimMsg(isAr ? "تم فتح طلب المطالبة لمراجعته وصرفه خلال 48 ساعة." : "Claim opened for review & payout within 48h.");
                    }}
                    className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-500 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    {isAr ? `طلب سحب ${walletEgp.toFixed(0)} ج.م` : `Request Payout (${walletEgp.toFixed(0)} EGP)`}
                  </button>
                  {claimMsg && <div className="text-[11px] text-emerald-300">{claimMsg}</div>}
                </div>
              ) : (
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  {isAr
                    ? "يُفتح السحب (InstaPay / فودافون كاش / PayPal) عند الوصول لـ 5 دعوات مؤكدة + 500 ج.م بعد 14 يومًا بدون استرداد. يُمنع استخدام الكود لنفس الحساب أو الجهاز أو الكارت، وتُخصم أي عمولة في حال الاسترجاع (Chargeback) مع مراجعة يدوية لأول سحب."
                    : "Payouts (InstaPay / Vodafone Cash / PayPal) unlock at 5 confirmed invites + 500 EGP after the 14-day hold. Self-referrals (same account/device/card) are blocked, chargebacks are deducted, and first payout undergoes manual review."}
                </p>
              )}
            </div>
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
                  {isAr ? "إضافة برومو كود أو كود دعوة" : "Add Promo or Referral Code"}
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
                  ? "أكواد السفراء المعتمدين المشتركين في Pro السنوي (تبدأ بـ CB) وأكواد الحملات الرسمية — تعمل على الباقة السنوية عبر الويب و Google Play."
                  : "Verified Pro Yearly Ambassador codes (starting with CB) and official campaign promo codes — valid for Web & Google Play Yearly."}
              </p>
            </div>

            <form onSubmit={handleApplyPromo} className="space-y-3">
              <input
                type="text"
                value={promoInput}
                onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                placeholder={isAr ? "أدخل الكود هنا (مثال: CB9A4F2K)" : "Enter code (e.g. CB9A4F2K)"}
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
