"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ShieldCheck,
  RefreshCw,
  UserPlus,
  UserX,
  Award,
  Activity,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAppAuth } from "@/components/AuthGate";

interface SubRow {
  user_id: string;
  email: string | null;
  status: string;
  plan: string;
  source: string;
  daily_limit: number;
  expires_at: string | null;
  notes: string | null;
}

export default function AdminDashboardPage() {
  const { user, isAdmin, loading, openAuthModal } = useAppAuth();
  const [subs, setSubs] = useState<SubRow[]>([]);
  const [totalAiToday, setTotalAiToday] = useState(0);
  const [ambCount, setAmbCount] = useState(0);
  const [fetching, setFetching] = useState(false);

  const [emailInput, setEmailInput] = useState("");
  const [planInput, setPlanInput] = useState<"monthly" | "yearly">("monthly");
  const [sourceInput, setSourceInput] = useState("instapay");
  const [notesInput, setNotesInput] = useState("");
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const getToken = async () => {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token || "";
  };

  const loadData = useCallback(async () => {
    setFetching(true);
    try {
      const token = await getToken();
      const res = await fetch("/api/admin/subscriptions", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ ok: false, msg: data.error || "Failed to load admin data" });
      } else {
        setSubs(data.subscriptions || []);
        setTotalAiToday(Number(data.total_ai_today || 0));
        setAmbCount((data.ambassadors || []).filter((a: { is_ambassador?: boolean }) => a.is_ambassador).length);
      }
    } catch (e) {
      setFeedback({ ok: false, msg: e instanceof Error ? e.message : "Network error" });
    } finally {
      setFetching(false);
    }
  }, []);

  useEffect(() => {
    if (isAdmin) void loadData();
  }, [isAdmin, loadData]);

  const runAction = async (payload: Record<string, unknown>) => {
    setFeedback(null);
    try {
      const token = await getToken();
      const res = await fetch("/api/admin/subscriptions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ ok: false, msg: data.error || "Action failed" });
      } else {
        setFeedback({
          ok: true,
          msg: data.message || `Confirmed ${data.confirmed_count ?? 0} due referrals.`,
        });
        void loadData();
      }
    } catch (e) {
      setFeedback({ ok: false, msg: e instanceof Error ? e.message : "Network error" });
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#070b14] text-slate-200 flex items-center justify-center text-sm">
        Checking Admin Access...
      </div>
    );
  }

  if (!user || !isAdmin) {
    return (
      <div className="min-h-screen bg-[#070b14] text-slate-100 flex flex-col items-center justify-center gap-4 p-6 text-center">
        <ShieldCheck className="h-10 w-10 text-rose-400" />
        <h1 className="text-xl font-extrabold">Admin Access Only</h1>
        <p className="text-xs text-slate-400 max-w-sm">
          Sign in with the administrator account to manage Code Blue Bank subscriptions, model usage, and ambassadors.
        </p>
        <div className="flex gap-2">
          {!user && (
            <button
              type="button"
              onClick={() => openAuthModal("signin")}
              className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white cursor-pointer"
            >
              Sign In
            </button>
          )}
          <Link href="/" className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-bold">
            Back to App
          </Link>
        </div>
      </div>
    );
  }

  const activeCount = subs.filter((s) => s.status === "active").length;

  return (
    <main className="h-[100dvh] w-full overflow-y-auto bg-[#070b14] text-slate-100 px-4 py-8" dir="rtl">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-6 w-6 text-emerald-400" />
            <div>
              <h1 className="text-xl font-extrabold text-white">لوحة تحكم الاشتراكات — Code Blue Admin</h1>
              <p className="text-xs text-slate-400">إدارة XPay · Google Play · InstaPay · السفراء · استهلاك Modal</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => runAction({ action: "confirm_referrals" })}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-500/25 cursor-pointer"
            >
              <Award className="h-3.5 w-3.5" />
              <span>تأكيد الإحالات المستحقة</span>
            </button>
            <button
              type="button"
              onClick={() => loadData()}
              disabled={fetching}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-bold hover:bg-white/10 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${fetching ? "animate-spin" : ""}`} />
              <span>تحديث</span>
            </button>
            <Link
              href="/"
              className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-bold hover:bg-white/10"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>التطبيق</span>
            </Link>
          </div>
        </div>

        {/* KPI Row */}
        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-4">
            <div className="text-[11px] text-slate-400">المشتركون النشطون (Pro)</div>
            <div className="mt-1 text-2xl font-black text-emerald-300">{activeCount}</div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-4">
            <div className="text-[11px] text-slate-400 flex items-center gap-1">
              <Activity className="h-3.5 w-3.5 text-sky-400" />
              <span>تحليلات الموديل اليوم (Modal)</span>
            </div>
            <div className="mt-1 text-2xl font-black text-sky-300">{totalAiToday}</div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-4">
            <div className="text-[11px] text-slate-400">السفراء المعتمدون (20%)</div>
            <div className="mt-1 text-2xl font-black text-amber-300">{ambCount}</div>
          </div>
        </div>

        {/* Quick Grant / Revoke / Ambassador Form */}
        <section className="rounded-2xl border border-white/15 bg-slate-900/85 p-5 space-y-3">
          <h2 className="text-sm font-extrabold text-white">تفعيل / إلغاء اشتراك أو سفير بالإيميل</h2>
          <div className="grid gap-2.5 sm:grid-cols-4">
            <input
              type="email"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              placeholder="إيميل المستخدم (Gmail)"
              className="sm:col-span-2 rounded-xl border border-white/15 bg-slate-950/80 px-3 py-2 text-xs text-white outline-none focus:border-rose-400"
              dir="ltr"
            />
            <select
              value={planInput}
              onChange={(e) => setPlanInput(e.target.value as "monthly" | "yearly")}
              className="rounded-xl border border-white/15 bg-slate-950/80 px-3 py-2 text-xs text-white"
            >
              <option value="monthly">شهري (30 يوم)</option>
              <option value="yearly">سنوي (365 يوم)</option>
            </select>
            <select
              value={sourceInput}
              onChange={(e) => setSourceInput(e.target.value)}
              className="rounded-xl border border-white/15 bg-slate-950/80 px-3 py-2 text-xs text-white"
            >
              <option value="instapay">InstaPay / كاش</option>
              <option value="xpay">XPay</option>
              <option value="admin">هدية / أدمن</option>
            </select>
          </div>
          <input
            type="text"
            value={notesInput}
            onChange={(e) => setNotesInput(e.target.value)}
            placeholder="ملاحظة اختيارية (مثلاً: رقم عملية إنستاباي أو اسم الكلية)"
            className="w-full rounded-xl border border-white/15 bg-slate-950/80 px-3 py-2 text-xs text-white outline-none"
          />

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() => runAction({ action: "grant", email: emailInput, plan: planInput, source: sourceInput, notes: notesInput })}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-bold text-white cursor-pointer"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>تفعيل Pro</span>
            </button>
            <button
              type="button"
              onClick={() => runAction({ action: "toggle_ambassador", email: emailInput, is_ambassador: true })}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 px-4 py-2 text-xs font-bold text-white cursor-pointer"
            >
              <Award className="h-3.5 w-3.5" />
              <span>اعتماد كسفير (20%)</span>
            </button>
            <button
              type="button"
              onClick={() => runAction({ action: "revoke", email: emailInput, notes: notesInput })}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/15 hover:bg-rose-500/25 px-4 py-2 text-xs font-bold text-rose-200 cursor-pointer"
            >
              <UserX className="h-3.5 w-3.5" />
              <span>إلغاء الاشتراك</span>
            </button>
          </div>

          {feedback && (
            <div
              className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs ${
                feedback.ok
                  ? "border-emerald-400/35 bg-emerald-500/15 text-emerald-200"
                  : "border-rose-400/35 bg-rose-500/15 text-rose-200"
              }`}
            >
              {feedback.ok ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertCircle className="h-4 w-4 shrink-0" />}
              <span>{feedback.msg}</span>
            </div>
          )}
        </section>

        {/* Subscriptions Table */}
        <section className="rounded-2xl border border-white/10 bg-slate-900/75 overflow-x-auto">
          <table className="w-full text-xs text-right">
            <thead className="border-b border-white/10 text-slate-400">
              <tr>
                <th className="px-3 py-2.5">الإيميل</th>
                <th className="px-3 py-2.5">الحالة</th>
                <th className="px-3 py-2.5">الباقة</th>
                <th className="px-3 py-2.5">المصدر</th>
                <th className="px-3 py-2.5">ينتهي في</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {subs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                    لا توجد اشتراكات مسجلة بعد.
                  </td>
                </tr>
              ) : (
                subs.map((s) => (
                  <tr key={s.user_id} className="hover:bg-white/[0.03]">
                    <td className="px-3 py-2.5 font-mono" dir="ltr">{s.email || s.user_id.slice(0, 8)}</td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          s.status === "active"
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-slate-700/60 text-slate-300"
                        }`}
                      >
                        {s.status}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">{s.plan}</td>
                    <td className="px-3 py-2.5">{s.source}</td>
                    <td className="px-3 py-2.5 font-mono text-slate-300" dir="ltr">
                      {s.expires_at ? s.expires_at.slice(0, 10) : "—"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </section>
      </div>
    </main>
  );
}
