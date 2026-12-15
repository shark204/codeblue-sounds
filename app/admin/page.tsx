"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import ThemeRainControls from "@/components/ThemeRainControls";
import {
  ShieldCheck,
  RefreshCw,
  UserPlus,
  UserX,
  Activity,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Clock,
  XCircle,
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

interface PaymentReqRow {
  id: string;
  user_id: string;
  email: string;
  plan: "monthly" | "yearly" | "lifetime";
  amount_egp: number;
  sender_handle: string | null;
  reference_note: string | null;
  receipt_url: string | null;
  status: "pending" | "approved" | "rejected";
  admin_notes: string | null;
  created_at: string;
}

export default function AdminDashboardPage() {
  const { user, isAdmin, loading, openAuthModal } = useAppAuth();
  const [subs, setSubs] = useState<SubRow[]>([]);
  const [paymentReqs, setPaymentReqs] = useState<PaymentReqRow[]>([]);
  const [totalAiToday, setTotalAiToday] = useState(0);
  const [fetching, setFetching] = useState(false);

  const [emailInput, setEmailInput] = useState("");
  const [planInput, setPlanInput] = useState<"monthly" | "yearly" | "lifetime">("monthly");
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
        setPaymentReqs(data.payment_requests || []);
        setTotalAiToday(Number(data.total_ai_today || 0));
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
          msg: data.message || "Action completed successfully.",
        });
        void loadData();
      }
    } catch (e) {
      setFeedback({ ok: false, msg: e instanceof Error ? e.message : "Network error" });
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-transparent text-slate-200 flex items-center justify-center text-sm">
        Checking Admin Access...
      </div>
    );
  }

  if (!user || !isAdmin) {
    return (
      <div className="min-h-screen bg-transparent text-slate-100 flex flex-col items-center justify-center gap-4 p-6 text-center">
        <ShieldCheck className="h-10 w-10 text-rose-400" />
        <h1 className="text-xl font-extrabold">Admin Access Only</h1>
        <p className="text-xs text-slate-400 max-w-sm">
          Sign in with the administrator account to manage Code Blue Bank subscriptions and model usage.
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
  const pendingReqs = paymentReqs.filter((r) => r.status === "pending");

  return (
    <main className="h-[100dvh] w-full overflow-y-auto bg-transparent text-slate-100 px-4 py-8" dir="rtl">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-6 w-6 text-emerald-400" />
            <div>
              <h1 className="text-xl font-extrabold text-white">لوحة تحكم الاشتراكات — Code Blue Admin</h1>
              <p className="text-xs text-slate-400">إدارة InstaPay · Google Play · استهلاك الموديل</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <ThemeRainControls isAr size="sm" />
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
          <div className="rounded-2xl border border-purple-400/25 bg-slate-900/80 p-4">
            <div className="text-[11px] text-purple-300 flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" />
              <span>طلبات InstaPay المعلقة</span>
            </div>
            <div className="mt-1 text-2xl font-black text-purple-300">{pendingReqs.length}</div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-4">
            <div className="text-[11px] text-slate-400 flex items-center gap-1">
              <Activity className="h-3.5 w-3.5 text-sky-400" />
              <span>تحليلات الموديل اليوم</span>
            </div>
            <div className="mt-1 text-2xl font-black text-sky-300">{totalAiToday}</div>
          </div>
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

        {/* InstaPay Payment Requests Queue */}
        <section className="rounded-2xl border border-purple-400/30 bg-slate-900/85 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-white">طلبات الدفع عبر InstaPay ({pendingReqs.length} بانتظار المراجعة)</h2>
          </div>

          {paymentReqs.length === 0 ? (
            <p className="text-xs text-slate-400">لا توجد طلبات InstaPay مسجلة بعد.</p>
          ) : (
            <div className="space-y-2.5">
              {paymentReqs.map((r) => (
                <div
                  key={r.id}
                  className={`rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-3 ${
                    r.status === "pending"
                      ? "border-purple-400/35 bg-purple-950/20"
                      : "border-white/10 bg-slate-950/50 opacity-75"
                  }`}
                >
                  <div className="space-y-1 text-xs min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-white" dir="ltr">
                        {r.email}
                      </span>
                      <span className="rounded-full bg-amber-500/20 border border-amber-400/40 px-2 py-0.5 text-[10px] font-black text-amber-300">
                        {r.plan === "lifetime" ? "Lifetime · مدى الحياة" : r.plan === "yearly" ? "Yearly · سنوي" : "Monthly · شهري"} — {r.amount_egp} ج.م
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          r.status === "pending"
                            ? "bg-purple-500/20 text-purple-200"
                            : r.status === "approved"
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-rose-500/20 text-rose-300"
                        }`}
                      >
                        {r.status === "pending" ? "قيد المراجعة" : r.status === "approved" ? "مُفعّل" : "مرفوض"}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-300 flex flex-wrap gap-3">
                      {r.sender_handle && <span>المحوّل: <strong className="text-white">{r.sender_handle}</strong></span>}
                      {r.reference_note && <span>ملاحظة: {r.reference_note}</span>}
                      <span className="text-slate-500">{new Date(r.created_at).toLocaleString("ar-EG")}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {r.receipt_url && (
                      <a
                        href={r.receipt_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-sky-400/40 bg-sky-500/15 hover:bg-sky-500/25 px-3 py-1.5 text-[11px] font-bold text-sky-200"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>عرض الإيصال</span>
                      </a>
                    )}
                    {r.status === "pending" && (
                      <>
                        <button
                          type="button"
                          onClick={() => runAction({ action: "approve_request", request_id: r.id })}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-[11px] font-extrabold text-white cursor-pointer"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>موافقة وتفعيل فوري</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => runAction({ action: "reject_request", request_id: r.id })}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/15 hover:bg-rose-500/25 px-3 py-1.5 text-[11px] font-bold text-rose-200 cursor-pointer"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>رفض</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Quick Grant / Revoke Subscription Form */}
        <section className="rounded-2xl border border-white/15 bg-slate-900/85 p-5 space-y-3">
          <h2 className="text-sm font-extrabold text-white">تفعيل / إلغاء اشتراك يدوي بالإيميل</h2>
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
              onChange={(e) => setPlanInput(e.target.value as "monthly" | "yearly" | "lifetime")}
              className="rounded-xl border border-white/15 bg-slate-950/80 px-3 py-2 text-xs text-white"
            >
              <option value="monthly">شهري (30 يوم · 149 ج.م)</option>
              <option value="yearly">سنوي (365 يوم · 1,249 ج.م)</option>
              <option value="lifetime">مدى الحياة (Lifetime · 4,999 ج.م)</option>
            </select>
            <select
              value={sourceInput}
              onChange={(e) => setSourceInput(e.target.value)}
              className="rounded-xl border border-white/15 bg-slate-950/80 px-3 py-2 text-xs text-white"
            >
              <option value="instapay">InstaPay / كاش</option>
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
              onClick={() => runAction({ action: "revoke", email: emailInput, notes: notesInput })}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/15 hover:bg-rose-500/25 px-4 py-2 text-xs font-bold text-rose-200 cursor-pointer"
            >
              <UserX className="h-3.5 w-3.5" />
              <span>إلغاء الاشتراك</span>
            </button>
          </div>
        </section>

        {/* Subscriptions Table */}
        <section className="rounded-2xl border border-white/10 bg-slate-900/80 p-5 space-y-3">
          <h2 className="text-sm font-extrabold text-white">جدول المشتركين ({subs.length})</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="border-b border-white/10 text-slate-400">
                <tr>
                  <th className="py-2 px-2">الإيميل</th>
                  <th className="py-2 px-2">الباقة</th>
                  <th className="py-2 px-2">الحالة</th>
                  <th className="py-2 px-2">المصدر</th>
                  <th className="py-2 px-2">الانتهاء</th>
                  <th className="py-2 px-2">ملاحظات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {subs.map((s) => (
                  <tr key={s.user_id} className="hover:bg-white/[0.02]">
                    <td className="py-2 px-2 font-mono text-slate-200" dir="ltr">
                      {s.email || s.user_id.slice(0, 8)}
                    </td>
                    <td className="py-2 px-2 font-bold text-amber-300">{s.plan}</td>
                    <td className="py-2 px-2">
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
                    <td className="py-2 px-2 text-slate-300">{s.source}</td>
                    <td className="py-2 px-2 text-slate-400" dir="ltr">
                      {s.plan === "lifetime" ? "Lifetime ∞" : s.expires_at ? s.expires_at.slice(0, 10) : "—"}
                    </td>
                    <td className="py-2 px-2 text-slate-400 max-w-[180px] truncate">{s.notes || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
}
