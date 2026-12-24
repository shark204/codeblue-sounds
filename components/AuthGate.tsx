"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { User } from "@supabase/supabase-js";
import {
  HeartPulse,
  Mail,
  Lock,
  User as UserIcon,
  LogIn,
  LogOut,
  ShieldCheck,
  Loader2,
  Eye,
  EyeOff,
  Languages,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  X,
  Settings,
  Sun,
  Moon,
  CloudRain,
  Globe,
  ChevronRight,
} from "lucide-react";
import { Crown } from "lucide-react";
import { AccountMenuModals, type AccountModalType } from "./AccountMenuModals";
import { PricingModal } from "./PricingModal";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { useUIStore } from "@/stores/uiStore";
import { useLanguageStore } from "@/stores/languageStore";

const ADMIN_EMAILS = new Set(["mohama2468d@gmail.com"]);

type AuthMode = "signin" | "signup" | "reset";

export type ActivePlanType = "monthly" | "yearly" | "lifetime" | null;

export interface AppAuthState {
  user: User | null;
  isAdmin: boolean;
  isPro: boolean;
  activePlan: ActivePlanType;
  hasAccess: boolean;
  loading: boolean;
  signOut: () => Promise<void>;
  openAuthModal: (initialMode?: "signin" | "signup") => void;
  openPricingModal: () => void;
  requireAuth: (action: () => void) => void;
}

const AuthContext = createContext<AppAuthState>({
  user: null,
  isAdmin: false,
  isPro: false,
  activePlan: null,
  hasAccess: false,
  loading: true,
  signOut: async () => {},
  openAuthModal: () => {},
  openPricingModal: () => {},
  requireAuth: () => {},
});

export function useAppAuth() {
  return useContext(AuthContext);
}

function isAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return ADMIN_EMAILS.has(email.trim().toLowerCase());
}

export function AuthHeaderButton({
  isAr = false,
  isLight = false,
  onToggleLocale,
  onToggleTheme,
}: {
  isAr?: boolean;
  isLight?: boolean;
  onToggleLocale?: () => void;
  onToggleTheme?: () => void;
}) {
  const { user, isAdmin, isPro, activePlan, loading, openAuthModal, signOut } = useAppAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const uiTheme = useUIStore((s) => s.theme);
  const effectiveLight = isLight || uiTheme === "light";
  const rain = useUIStore((s) => s.rain);
  const toggleRain = useUIStore((s) => s.toggleRain);
  const [activeModal, setActiveModal] = useState<AccountModalType>(null);
  const [pricingOpen, setPricingOpen] = useState(false);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get("plans") === "1" || params.get("pricing") === "1") {
        setPricingOpen(true);
      }
    } catch {}
    const onOpenPricing = () => setPricingOpen(true);
    window.addEventListener("codeblue:open-pricing", onOpenPricing);
    return () => window.removeEventListener("codeblue:open-pricing", onOpenPricing);
  }, []);

  if (loading) {
    return (
      <div
        className={`inline-flex h-7 w-16 items-center justify-center rounded-xl border ${
          effectiveLight ? "border-slate-300/80 bg-slate-100/80" : "border-white/10 bg-white/5"
        }`}
      >
        <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => openAuthModal("signin")}
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border font-semibold transition cursor-pointer ${
            effectiveLight
              ? "bg-slate-100/90 hover:bg-slate-200/90 text-slate-800 border-slate-300/80"
              : "bg-white/8 hover:bg-white/15 text-slate-100 border-white/15"
          }`}
        >
          <LogIn className="h-3.5 w-3.5" />
          <span>{isAr ? "دخول" : "Sign In"}</span>
        </button>
        <button
          type="button"
          onClick={() => openAuthModal("signup")}
          className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border font-bold transition cursor-pointer hover:brightness-110 bg-gradient-to-r from-[#be123c] to-[#881337] text-white border-rose-400/40 shadow-md shadow-rose-950/40"
        >
          <span>{isAr ? "حساب جديد" : "Sign Up"}</span>
        </button>
        <PricingModal
          open={pricingOpen}
          onClose={() => setPricingOpen(false)}
          isAr={isAr}
          isLight={effectiveLight}
          isAdmin={false}
          userEmail={null}
          onRequireLogin={() => openAuthModal("signin")}
        />
      </div>
    );
  }

  const displayName =
    (user.user_metadata?.full_name as string | undefined) ||
    (user.user_metadata?.name as string | undefined) ||
    user.email?.split("@")[0] ||
    "User";

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setMenuOpen((v) => !v)}
        className={`inline-flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-2.5 py-1 rounded-xl border font-semibold transition cursor-pointer max-w-full ${
          effectiveLight
            ? "bg-slate-100/90 hover:bg-slate-200/90 text-slate-800 border-slate-300/80"
            : "bg-white/10 hover:bg-white/15 text-slate-100 border-white/15"
        }`}
        title={user.email || displayName}
      >
        {isAdmin ? (
          <ShieldCheck className={`h-3.5 w-3.5 shrink-0 ${effectiveLight ? "text-emerald-600" : "text-emerald-400"}`} />
        ) : isPro ? (
          <Crown className={`h-3.5 w-3.5 shrink-0 ${effectiveLight ? "text-amber-600" : "text-amber-400"}`} />
        ) : (
          <UserIcon className={`h-3.5 w-3.5 shrink-0 ${effectiveLight ? "text-slate-600" : "text-slate-300"}`} />
        )}
        <span className="max-w-[54px] sm:max-w-[110px] truncate">{displayName}</span>
        {isAdmin ? (
          <span
            className={`hidden sm:inline rounded-md px-1.5 py-0.5 text-[9px] font-bold border ${
              effectiveLight
                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                : "bg-emerald-500/20 text-emerald-300 border-emerald-400/30"
            }`}
          >
            ADMIN
          </span>
        ) : isPro ? (
          <span
            className={`inline-flex items-center gap-0.5 rounded-md px-1 sm:px-1.5 py-0.5 text-[8.5px] sm:text-[9px] font-black border leading-none shrink-0 ${
              effectiveLight
                ? "bg-amber-50 text-amber-700 border-amber-300"
                : "bg-gradient-to-r from-amber-500/25 to-rose-500/20 text-amber-300 border-amber-400/45"
            }`}
          >
            PRO
          </span>
        ) : null}
      </button>

      {menuOpen && typeof document !== "undefined" && createPortal(
        <>
          <div className="fixed inset-0 z-[9980] bg-black/25 sm:bg-transparent" onClick={() => setMenuOpen(false)} />
          <div
            className={`fixed top-[58px] inset-x-3 mx-auto w-auto max-w-[310px] sm:inset-x-auto sm:mx-0 sm:top-[64px] sm:ltr:right-5 sm:rtl:left-5 sm:w-64 z-[9990] rounded-2xl border p-3 text-xs backdrop-blur-xl space-y-2.5 ${
              effectiveLight
                ? "border-slate-200/90 bg-white/96 text-slate-900 shadow-[0_20px_50px_rgba(15,23,42,0.16)]"
                : "border-white/15 bg-slate-950/96 text-slate-100 shadow-2xl"
            }`}
            dir={isAr ? "rtl" : "ltr"}
          >
            {/* Profile Header */}
            <div className={`flex items-center gap-2.5 pb-2.5 border-b ${effectiveLight ? "border-slate-200/80" : "border-white/10"}`}>
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-extrabold"
                style={
                  effectiveLight
                    ? {
                        background: isPro ? "rgba(245, 158, 11, 0.16)" : "rgba(225, 29, 72, 0.12)",
                        color: isPro ? "#b45309" : "#be123c",
                      }
                    : {
                        background: isPro ? "rgba(245, 158, 11, 0.2)" : "rgba(244, 63, 94, 0.18)",
                        color: isPro ? "#fcd34d" : "#fda4af",
                      }
                }
              >
                {displayName.slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <div className={`flex items-center gap-1.5 font-bold truncate ${effectiveLight ? "text-slate-900" : "text-slate-100"}`}>
                  <span className="truncate">{displayName}</span>
                  {isAdmin ? (
                    <span
                      className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[9px] font-bold border shrink-0 ${
                        effectiveLight
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : "bg-emerald-500/20 text-emerald-300 border-emerald-400/30"
                      }`}
                    >
                      ADMIN
                    </span>
                  ) : isPro ? (
                    <span
                      className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[9px] font-black border shrink-0 ${
                        effectiveLight
                          ? "bg-amber-50 text-amber-700 border-amber-300"
                          : "bg-amber-500/20 text-amber-300 border-amber-400/40"
                      }`}
                    >
                      <Crown className="h-2.5 w-2.5" />
                      PRO
                    </span>
                  ) : null}
                </div>
                <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
                  <span className={`truncate text-[10.5px] ${effectiveLight ? "text-slate-500" : "text-slate-400"}`}>{user.email}</span>
                  {isPro && !isAdmin && (
                    <span
                      className={`shrink-0 rounded px-1 py-0.5 text-[8.5px] font-extrabold border ${
                        effectiveLight
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : "bg-emerald-500/20 text-emerald-300 border-emerald-400/30"
                      }`}
                    >
                      {activePlan === "lifetime"
                        ? isAr ? "مدى الحياة" : "Lifetime"
                        : activePlan === "yearly"
                          ? isAr ? "سنوي" : "Yearly"
                          : activePlan === "monthly"
                            ? isAr ? "شهري" : "Monthly"
                            : "PRO"}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {isAdmin ? (
              <div
                className={`rounded-xl px-2.5 py-1.5 text-[10.5px] border font-medium ${
                  effectiveLight
                    ? "bg-emerald-50/90 text-emerald-800 border-emerald-200/90"
                    : "bg-emerald-500/10 text-emerald-200/95 border-emerald-400/25"
                }`}
              >
                {isAr ? "دخول أدمن كامل — بدون قيود اشتراك" : "Full Admin Access — Unlimited"}
              </div>
            ) : isPro ? (
              <div
                className={`rounded-xl px-2.5 py-1.5 text-[10.5px] border font-medium flex items-center gap-1.5 ${
                  effectiveLight
                    ? "bg-emerald-50/90 text-emerald-800 border-emerald-200/90"
                    : "bg-emerald-500/10 text-emerald-200/95 border-emerald-400/25"
                }`}
              >
                <Crown className={`h-3.5 w-3.5 shrink-0 ${effectiveLight ? "text-amber-600" : "text-amber-300"}`} />
                <span>{isAr ? "اشتراك Pro نشط — 20 ECG يومياً + كل الأصوات" : "Pro Active — 20 ECGs/day + All Sounds"}</span>
              </div>
            ) : null}

            {/* Premium Upgrade / Plans Button */}
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setPricingOpen(true);
              }}
              className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 font-extrabold transition cursor-pointer ${
                effectiveLight
                  ? "border-amber-300/90 bg-gradient-to-r from-amber-50 via-rose-50/80 to-amber-50 hover:from-amber-100/90 hover:to-rose-100/70 text-amber-900"
                  : "border-amber-400/40 bg-gradient-to-r from-amber-500/20 via-rose-500/15 to-amber-500/10 hover:brightness-115 text-amber-200"
              }`}
            >
              <span className="flex items-center gap-2">
                <Crown className={`h-3.5 w-3.5 ${effectiveLight ? "text-amber-600" : "text-amber-300"}`} />
                <span>{isAr ? "الخطط والترقية لـ Pro" : "Plans & Upgrade to Pro"}</span>
              </span>
              <ChevronRight className={`h-3.5 w-3.5 rtl:rotate-180 ${effectiveLight ? "text-amber-600" : "text-amber-300"}`} />
            </button>

            {/* Settings Button (opens full portal-centered Settings Hub) */}
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setActiveModal("settings");
              }}
              className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 font-semibold transition cursor-pointer ${
                effectiveLight
                  ? "border-slate-200/90 bg-slate-50/90 hover:bg-slate-100 text-slate-800"
                  : "border-white/10 bg-white/5 hover:bg-white/10 text-slate-100"
              }`}
            >
              <span className="flex items-center gap-2">
                <Settings className={`h-3.5 w-3.5 ${effectiveLight ? "text-rose-600" : "text-rose-400"}`} />
                <span>{isAr ? "الإعدادات" : "Settings"}</span>
              </span>
              <ChevronRight className="h-3.5 w-3.5 text-slate-400 rtl:rotate-180" />
            </button>

            {/* Theme + Rain + Language Row */}
            <div className="grid grid-cols-3 gap-1.5">
              {onToggleTheme && (
                <button
                  type="button"
                  onClick={onToggleTheme}
                  className={`flex items-center justify-center gap-1 rounded-xl border py-2 text-[10.5px] font-semibold cursor-pointer transition ${
                    effectiveLight
                      ? "border-slate-200/90 bg-slate-50/90 hover:bg-slate-100 text-slate-700"
                      : "border-white/10 bg-white/5 hover:bg-white/10 text-slate-200"
                  }`}
                >
                  {effectiveLight ? (
                    <Moon className="h-3.5 w-3.5 text-indigo-600" />
                  ) : (
                    <Sun className="h-3.5 w-3.5 text-amber-300" />
                  )}
                  <span>{effectiveLight ? (isAr ? "داكن" : "Dark") : isAr ? "فاتح" : "Light"}</span>
                </button>
              )}
              <button
                type="button"
                onClick={toggleRain}
                aria-pressed={rain}
                className={`flex items-center justify-center gap-1 rounded-xl border py-2 text-[10.5px] font-semibold cursor-pointer transition ${
                  rain
                    ? effectiveLight
                      ? "border-sky-300 bg-sky-50 text-sky-800"
                      : "border-sky-400/50 bg-sky-500/20 text-sky-200"
                    : effectiveLight
                      ? "border-slate-200/90 bg-slate-50/90 hover:bg-slate-100 text-slate-700"
                      : "border-white/10 bg-white/5 hover:bg-white/10 text-slate-200"
                }`}
              >
                <CloudRain className={`h-3.5 w-3.5 ${effectiveLight ? "text-sky-600" : "text-sky-300"}`} />
                <span>{isAr ? "مطر" : "Rain"}</span>
              </button>
              {onToggleLocale && (
                <button
                  type="button"
                  onClick={onToggleLocale}
                  className={`flex items-center justify-center gap-1 rounded-xl border py-2 text-[10.5px] font-semibold cursor-pointer transition ${
                    effectiveLight
                      ? "border-slate-200/90 bg-slate-50/90 hover:bg-slate-100 text-slate-700"
                      : "border-white/10 bg-white/5 hover:bg-white/10 text-slate-200"
                  }`}
                >
                  <Globe className={`h-3.5 w-3.5 ${effectiveLight ? "text-rose-600" : "text-rose-300"}`} />
                  <span>{isAr ? "EN" : "عربي"}</span>
                </button>
              )}
            </div>

            {/* Sign Out */}
            <button
              type="button"
              onClick={async () => {
                setMenuOpen(false);
                await signOut();
              }}
              className={`flex w-full items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-[11.5px] font-bold transition cursor-pointer ${
                effectiveLight
                  ? "border-rose-200/90 bg-rose-50/90 text-rose-700 hover:bg-rose-100"
                  : "border-rose-500/30 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25"
              }`}
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{isAr ? "تسجيل الخروج" : "Sign Out"}</span>
            </button>
          </div>
        </>,
        document.body
      )}

      <AccountMenuModals
        modal={activeModal}
        onNavigate={setActiveModal}
        onClose={() => setActiveModal(null)}
        isAr={isAr}
        isAdmin={isAdmin}
        userId={user.id}
        userEmail={user.email || ""}
      />
      <PricingModal
        open={pricingOpen}
        onClose={() => setPricingOpen(false)}
        isAr={isAr}
        isLight={effectiveLight}
        isAdmin={isAdmin}
        isPro={isPro}
        activePlan={activePlan}
        userEmail={user.email || null}
        onRequireLogin={() => openAuthModal("signin")}
      />
    </div>
  );
}

export default function AuthGate({ children }: { children: React.ReactNode }) {
  const uiTheme = useUIStore((s) => s.theme);
  const hydrateUI = useUIStore((s) => s.hydrate);
  const isLightModal = uiTheme === "light";
  useEffect(() => { hydrateUI(); }, [hydrateUI]);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [mode, setMode] = useState<AuthMode>("signin");
  const storeLocale = useLanguageStore((s) => s.locale);
  const setStoreLocale = useLanguageStore((s) => s.setLocale);
  const [isAr, setIsAr] = useState(false);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPass, setShowPass] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const pendingActionRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    try {
      const savedLang =
        localStorage.getItem("cb_locale") ||
        localStorage.getItem("codeblue_lang") ||
        document.documentElement.dataset.locale ||
        document.documentElement.lang;
      if (savedLang === "ar" || storeLocale === "ar") {
        setIsAr(true);
      } else if (savedLang === "en" || storeLocale === "en") {
        setIsAr(false);
      }
    } catch {
      setIsAr(storeLocale === "ar");
    }
  }, [storeLocale, modalOpen]);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setUser(data.session?.user ?? null);
      setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      const nextUser = session?.user ?? null;
      setUser(nextUser);
      setLoading(false);
      if (nextUser) {
        setModalOpen(false);
        const pending = pendingActionRef.current;
        if (pending) {
          pendingActionRef.current = null;
          setTimeout(() => pending(), 40);
        }
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const isAdmin = useMemo(() => isAdminEmail(user?.email), [user]);
  const [subActive, setSubActive] = useState(false);
  const [activePlan, setActivePlan] = useState<ActivePlanType>(null);

  useEffect(() => {
    if (!user || isAdmin || !isSupabaseConfigured) {
      setSubActive(false);
      setActivePlan(null);
      return;
    }
    let alive = true;
    Promise.resolve(
      supabase.from("subscriptions").select("status, plan, expires_at").eq("user_id", user.id).maybeSingle()
    )
      .then(({ data }) => {
        if (!alive || !data) return;
        const valid =
          data.status === "active" &&
          (!data.expires_at || new Date(data.expires_at).getTime() > Date.now());
        setSubActive(Boolean(valid));
        if (valid) {
          const p = String(data.plan || "").toLowerCase();
          if (p.includes("life")) setActivePlan("lifetime");
          else if (p.includes("year") || p.includes("annual")) setActivePlan("yearly");
          else if (p.includes("month")) setActivePlan("monthly");
          else setActivePlan(null);
        } else {
          setActivePlan(null);
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [user, isAdmin]);

  const isPro = isAdmin || subActive;

  const openPricingModal = useCallback(() => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("codeblue:open-pricing"));
    }
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setUser(null);
  }, []);

  const openAuthModal = useCallback((initialMode: "signin" | "signup" = "signin") => {
    setErrorMsg(null);
    setInfoMsg(null);
    setMode(initialMode);
    setModalOpen(true);
  }, []);

  const requireAuth = useCallback(
    (action: () => void) => {
      if (user) {
        action();
        return;
      }
      pendingActionRef.current = action;
      setErrorMsg(null);
      setInfoMsg(null);
      setMode("signin");
      setModalOpen(true);
    },
    [user]
  );

  const authValue = useMemo<AppAuthState>(
    () => ({
      user,
      isAdmin,
      isPro,
      activePlan,
      hasAccess: Boolean(user),
      loading,
      signOut,
      openAuthModal,
      openPricingModal,
      requireAuth,
    }),
    [user, isAdmin, isPro, activePlan, loading, signOut, openAuthModal, openPricingModal, requireAuth]
  );

  const toggleLang = () => {
    const next = !isAr;
    setIsAr(next);
    const nextLocale = next ? "ar" : "en";
    try {
      setStoreLocale(nextLocale);
      localStorage.setItem("cb_locale", nextLocale);
      localStorage.setItem("codeblue_lang", nextLocale);
      document.documentElement.dataset.locale = nextLocale;
      document.documentElement.lang = nextLocale;
    } catch {}
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setGoogleLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: typeof window !== "undefined" ? window.location.origin : undefined,
        },
      });
      if (error) {
        setErrorMsg(error.message);
        setGoogleLoading(false);
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Google sign-in failed.");
      setGoogleLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrorMsg(isAr ? "اكتب البريد الإلكتروني أولاً." : "Please enter your email address.");
      return;
    }
    setSubmitting(true);
    try {
      if (mode === "reset") {
        const { error } = await supabase.auth.resetPasswordForEmail(trimmedEmail, {
          redirectTo: typeof window !== "undefined" ? window.location.origin : undefined,
        });
        if (error) throw error;
        setInfoMsg(
          isAr
            ? "تم إرسال رابط استعادة كلمة المرور على بريدك الإلكتروني."
            : "Password reset link sent to your email."
        );
      } else if (mode === "signup") {
        if (password.length < 6) {
          throw new Error(
            isAr
              ? "كلمة المرور يجب أن تكون 6 أحرف على الأقل."
              : "Password must be at least 6 characters."
          );
        }
        if (password !== confirmPassword) {
          throw new Error(
            isAr
              ? "كلمتا المرور غير متطابقتين."
              : "Passwords do not match."
          );
        }
        const { data, error } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: {
            data: { full_name: fullName.trim() || trimmedEmail.split("@")[0] },
            emailRedirectTo: typeof window !== "undefined" ? window.location.origin : undefined,
          },
        });
        if (error) throw error;
        if (!data.session) {
          setInfoMsg(
            isAr
              ? "تم إنشاء الحساب بنجاح — افحص بريدك الإلكتروني لتأكيد الحساب ثم سجل الدخول."
              : "Account created! Check your email to confirm, then sign in."
          );
          setMode("signin");
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });
        if (error) throw error;
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Authentication error.");
    } finally {
      setSubmitting(false);
    }
  };

  const pills = isAr ? ["تشخيص 12-Lead", "مختبر القلب والرئة 3D", "تقارير جاهزة"] : ["12-Lead Clinical Fine-Tuned Model", "3D Heart & Lung Lab", "Slide Reports"];

  return (
    <AuthContext.Provider value={authValue}>
      {children}

      {modalOpen && !user && (
        <div
          className={`fixed inset-0 z-[100] overflow-y-auto backdrop-blur-md ${isLightModal ? "bg-slate-900/35" : "bg-slate-950/75"}`}
          style={{
            backgroundImage: isLightModal
              ? "radial-gradient(circle at 20% 0%, rgba(225, 29, 72, 0.14), transparent 58%), radial-gradient(circle at 85% 100%, rgba(14, 165, 233, 0.14), transparent 55%)"
              : "radial-gradient(circle at 20% 0%, rgba(190, 18, 60, 0.35), transparent 58%), radial-gradient(circle at 85% 100%, rgba(136, 19, 55, 0.32), transparent 55%)",
          }}
          dir={isAr ? "rtl" : "ltr"}
          onClick={() => setModalOpen(false)}
        >
          <div className="flex min-h-full items-center justify-center p-4 sm:p-6">
            <div
              className="relative w-full max-w-md rounded-3xl p-6 sm:p-7 shadow-2xl"
              style={
                isLightModal
                  ? {
                      background: "linear-gradient(155deg, rgba(255, 255, 255, 0.96) 0%, rgba(248, 250, 252, 0.98) 100%)",
                      border: "1px solid rgba(225, 29, 72, 0.28)",
                      boxShadow: "0 24px 64px rgba(15, 23, 42, 0.18)",
                    }
                  : {
                      background: "linear-gradient(155deg, rgba(24, 10, 16, 0.96) 0%, rgba(15, 10, 18, 0.98) 100%)",
                      border: "1px solid rgba(244, 63, 94, 0.36)",
                      boxShadow: "0 24px 64px rgba(0, 0, 0, 0.72)",
                    }
              }
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-4 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div
                    className="flex h-10 w-10 items-center justify-center rounded-2xl border border-white/15"
                    style={{ background: "rgba(244, 63, 94, 0.15)", color: "#fda4af" }}
                  >
                    <HeartPulse className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold tracking-tight text-white">
                      {isAr ? "كود بلو — تخطيط القلب" : "Code Blue — ECG"}
                    </h2>
                    <p className="text-[11px] text-slate-400">Code Blue Bank Suite</p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={toggleLang}
                    className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-slate-200 transition hover:bg-white/10 cursor-pointer"
                  >
                    <Languages className="h-3.5 w-3.5" />
                    <span>{isAr ? "EN" : "عربي"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-white/15 bg-white/5 text-slate-300 transition hover:bg-white/15 hover:text-white cursor-pointer"
                    aria-label="Close"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <p className="mb-4 text-xs leading-relaxed text-slate-300">
                {isAr ? "سجل الدخول لفتح محرك تشخيص رسم القلب ومختبر السماعة 3D" : "Sign in to unlock the Hybrid 12-Lead ECG Engine & 3D Auscultation Lab"}
              </p>

            <div className="relative mb-4 overflow-hidden rounded-2xl border border-rose-500/20 bg-rose-950/35 px-4 py-2.5">
              <svg viewBox="0 0 360 54" className="h-9 w-full" fill="none" aria-hidden="true">
                <defs>
                  <linearGradient id="ecgPulseGrad" x1="0" y1="0" x2="360" y2="0" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#fb7185" stopOpacity="0.15" />
                    <stop offset="50%" stopColor="#f43f5e" stopOpacity="1" />
                    <stop offset="100%" stopColor="#fda4af" stopOpacity="0.2" />
                  </linearGradient>
                </defs>
                <path
                  d="M0 30 H62 L72 24 L80 30 H102 L110 35 L118 8 L127 48 L136 22 L144 30 H175 L186 20 L198 30 H232 L240 35 L248 9 L257 47 L266 23 L274 30 H305 L315 24 L324 30 H360"
                  stroke="url(#ecgPulseGrad)"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <div className="mt-1 flex items-center justify-between text-[10px] font-mono tracking-wider text-rose-200/70">
                <span>SINUS · 25 mm/s · 10 mm/mV</span>
                <span>ecg.codebluebank.com</span>
              </div>
            </div>
              <div className="mb-4 flex flex-wrap gap-1.5">
                {pills.map((pill) => (
                  <span
                    key={pill}
                    className="rounded-full px-2.5 py-0.5 text-[10px] font-semibold"
                    style={{ background: "rgba(244, 63, 94, 0.15)", color: "#fda4af" }}
                  >
                    {pill}
                  </span>
                ))}
              </div>

              {!isSupabaseConfigured && (
                <div className="mb-4 flex items-start gap-2 rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    {isAr
                      ? "متغيرات Supabase غير مضافة في هذا المشروع."
                      : "Supabase environment variables are not configured."}
                  </span>
                </div>
              )}

              {errorMsg && (
                <div className="mb-4 flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/15 p-3 text-xs text-rose-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {infoMsg && (
                <div className="mb-4 flex items-start gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/15 p-3 text-xs text-emerald-200">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{infoMsg}</span>
                </div>
              )}

              <button
                type="button"
                disabled={googleLoading || !isSupabaseConfigured}
                onClick={handleGoogleSignIn}
                className="mb-4 flex w-full items-center justify-center gap-2.5 rounded-2xl border border-white/20 bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 shadow-md transition hover:bg-slate-100 disabled:opacity-60 cursor-pointer"
              >
                {googleLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin text-slate-700" />
                ) : (
                  <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.29A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.29v-3.1H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4-3.1z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4 3.1C6.23 6.87 8.88 4.76 12 4.76z"
                    />
                  </svg>
                )}
                <span>{isAr ? "المتابعة بحساب Google" : "Continue with Google"}</span>
              </button>

              <div className="mb-4 flex items-center gap-3 text-[11px] text-slate-400">
                <div className="h-px flex-1 bg-white/10" />
                <span>{isAr ? "أو بالبريد الإلكتروني" : "or with email"}</span>
                <div className="h-px flex-1 bg-white/10" />
              </div>

              <form onSubmit={handleEmailSubmit} className="space-y-3">
                {mode === "signup" && (
                  <div className="relative">
                    <UserIcon className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 start-3.5" />
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder={isAr ? "الاسم الكامل (مثال: د. محمد)" : "Full name (e.g., Dr. Mohamed)"}
                      className="w-full rounded-xl border border-white/15 bg-white/5 py-2.5 text-sm text-white placeholder:text-slate-400 outline-none ring-2 ring-transparent transition ps-11 pe-3.5 focus:border-rose-400/70 focus:ring-rose-500/30"
                    />
                  </div>
                )}

                <div className="relative">
                  <Mail className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 start-3.5" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={isAr ? "البريد الإلكتروني" : "Email address"}
                    className="w-full rounded-xl border border-white/15 bg-white/5 py-2.5 text-sm text-white placeholder:text-slate-400 outline-none ring-2 ring-transparent transition ps-11 pe-3.5 focus:border-rose-400/70 focus:ring-rose-500/30"
                  />
                </div>

                {mode !== "reset" && (
                  <div className="relative">
                    <Lock className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 start-3.5" />
                    <input
                      type={showPass ? "text" : "password"}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={isAr ? "كلمة المرور" : "Password"}
                      className="w-full rounded-xl border border-white/15 bg-white/5 py-2.5 text-sm text-white placeholder:text-slate-400 outline-none ring-2 ring-transparent transition ps-11 pe-11 focus:border-rose-400/70 focus:ring-rose-500/30"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((v) => !v)}
                      className="absolute top-1/2 -translate-y-1/2 text-slate-400 hover:text-white end-3"
                      aria-label="Toggle password visibility"
                    >
                      {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                )}

                {mode === "signup" && (
                  <div className="relative">
                    <Lock className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 start-3.5" />
                    <input
                      type={showPass ? "text" : "password"}
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder={isAr ? "تأكيد كلمة المرور" : "Confirm password"}
                      className="w-full rounded-xl border border-white/15 bg-white/5 py-2.5 text-sm text-white placeholder:text-slate-400 outline-none ring-2 ring-transparent transition ps-11 pe-3.5 focus:border-rose-400/70 focus:ring-rose-500/30"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || !isSupabaseConfigured}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-60 cursor-pointer"
                  style={{
                    background: "linear-gradient(135deg, #be123c 0%, #881337 100%)",
                    boxShadow: "0 10px 28px rgba(190, 18, 60, 0.38)",
                  }}
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <>
                      <span>
                        {mode === "signin"
                          ? isAr
                            ? "تسجيل الدخول"
                            : "Sign In"
                          : mode === "signup"
                          ? isAr
                            ? "إنشاء حساب جديد"
                            : "Create Account"
                          : isAr
                          ? "إرسال رابط الاستعادة"
                          : "Send Reset Link"}
                      </span>
                      <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                    </>
                  )}
                </button>
              </form>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                {mode === "signin" ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMsg(null);
                        setInfoMsg(null);
                        setMode("signup");
                      }}
                      className="font-medium text-slate-200 underline-offset-4 hover:underline cursor-pointer"
                    >
                      {isAr ? "إنشاء حساب جديد" : "Create account"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMsg(null);
                        setInfoMsg(null);
                        setMode("reset");
                      }}
                      className="hover:text-slate-200 cursor-pointer"
                    >
                      {isAr ? "نسيت كلمة المرور؟" : "Forgot password?"}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      setInfoMsg(null);
                      setMode("signin");
                    }}
                    className="font-medium text-slate-200 underline-offset-4 hover:underline cursor-pointer"
                  >
                    {isAr ? "العودة لتسجيل الدخول" : "Back to Sign In"}
                  </button>
                )}
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-3 text-[10px] text-slate-400">
                <span>{isAr ? "حساب موحد لكل تطبيقات Code Blue" : "One account across all Code Blue apps"}</span>
                <a
                  href="/privacy"
                  className="underline-offset-2 hover:text-slate-200 hover:underline"
                >
                  {isAr ? "الخصوصية" : "Privacy"}
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </AuthContext.Provider>
  );
}
