"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  RefreshCw,
  Search,
  ShieldAlert,
  Users,
  Wallet,
} from "lucide-react";
import { supabase } from "@/lib/supabase";

interface AmbassadorRow {
  user_id: string;
  code: string;
  email: string;
  plan: string;
  sub_status: string;
  is_active_yearly: boolean;
  is_ambassador: boolean;
  successful_invites: number;
  wallet_balance_egp: number;
}

interface ReferralRow {
  id: string;
  referrer_id: string;
  referrer_code: string;
  referee_email: string;
  referee_status: string;
  status: string;
  amount_egp: number;
  created_at: string | null;
  age_days: number;
  hold_cleared: boolean;
}

export default function AdminReferralsPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [profiles, setProfiles] = useState<AmbassadorRow[]>([]);
  const [referrals, setReferrals] = useState<ReferralRow[]>([]);
  const [query, setQuery] = useState("");
  const [payingId, setPayingId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess.session?.access_token;
      if (!token) {
        setError("سجّل دخولك أولاً بحساب الأدمن (mohama2468d@gmail.com).");
        return;
      }
      const res = await fetch("/api/admin/referrals", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const j = await res.json();
      if (!res.ok || !j.ok) {
        setError(j.error || "غير مصرح لك بالوصول لهذه الصفحة.");
        return;
      }
      setProfiles(j.profiles || []);
      setReferrals(j.referrals || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "تعذر تحميل البيانات.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleMarkPaid = async (row: AmbassadorRow) => {
    if (row.wallet_balance_egp <= 0) return;
    const confirmed = window.confirm(
      `تأكيد صرف ${row.wallet_balance_egp.toFixed(0)} ج.م للسفير ${row.code} (${row.email}) وتصفير الرصيد؟`
    );
    if (!confirmed) return;

    setPayingId(row.user_id);
    setToast(null);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess.session?.access_token;
      if (!token) return;
      const res = await fetch("/api/admin/referrals", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "mark_paid",
          user_id: row.user_id,
          amount_egp: row.wallet_balance_egp,
          note: "Paid via WhatsApp / Admin Dashboard",
        }),
      });
      const j = await res.json();
      if (!res.ok || !j.ok) {
        setToast(`❌ ${j.error || "فشل التحديث"}`);
        return;
      }
      setToast(`✅ تم تسجيل دفع ${row.wallet_balance_egp.toFixed(0)} ج.م للكود ${row.code} وتصفير الرصيد.`);
      await loadData();
    } finally {
      setPayingId(null);
    }
  };

  const filteredProfiles = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return profiles;
    return profiles.filter(
      (p) => p.code.toLowerCase().includes(q) || p.email.toLowerCase().includes(q)
    );
  }, [profiles, query]);

  const filteredReferrals = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return referrals;
    return referrals.filter(
      (r) =>
        r.referrer_code.toLowerCase().includes(q) ||
        r.referee_email.toLowerCase().includes(q)
    );
  }, [referrals, query]);

  const totalWallet = profiles.reduce((acc, p) => acc + p.wallet_balance_egp, 0);
  const totalInvites = profiles.reduce((acc, p) => acc + p.successful_invites, 0);
  const readyCount = profiles.filter((p) => p.successful_invites >= 5 && p.wallet_balance_egp >= 500).length;

  return (
    <div dir="rtl" className="min-h-screen bg-[#070b14] text-slate-100 p-4 sm:p-8">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Link
                href="/"
                className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-bold text-slate-200 hover:bg-white/10"
              >
                <ArrowLeft className="h-3.5 w-3.5 rotate-180" />
                <span>العودة للتطبيق</span>
              </Link>
              <Link
                href="/admin"
                className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-bold text-slate-200 hover:bg-white/10"
              >
                <span>لوحة الأدمن</span>
              </Link>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-white pt-1">
              لوحة متابعة السفراء والريفيرال (Admin)
            </h1>
          </div>

          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 px-4 py-2 text-xs font-extrabold text-white cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>تحديث</span>
          </button>
        </div>

        {error && (
          <div className="rounded-2xl border border-rose-500/40 bg-rose-500/15 p-4 text-sm font-bold text-rose-200 flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {toast && (
          <div className="rounded-2xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-3 text-xs font-bold text-emerald-200">
            {toast}
          </div>
        )}

        {!error && (
          <>
            {/* KPI Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-4">
                <div className="text-xs text-slate-400 flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-rose-400" />
                  <span>إجمالي السفراء</span>
                </div>
                <div className="mt-1 text-2xl font-black font-mono">{profiles.length}</div>
              </div>
              <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-4">
                <div className="text-xs text-slate-400">إجمالي الدعوات المؤكدة</div>
                <div className="mt-1 text-2xl font-black font-mono text-sky-300">{totalInvites}</div>
              </div>
              <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-4">
                <div className="text-xs text-slate-400 flex items-center gap-1.5">
                  <Wallet className="h-3.5 w-3.5 text-emerald-400" />
                  <span>إجمالي الأرصدة المستحقة</span>
                </div>
                <div className="mt-1 text-2xl font-black font-mono text-emerald-300">
                  {totalWallet.toFixed(0)} ج.م
                </div>
              </div>
              <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-4">
                <div className="text-xs text-emerald-200">جاهزين للسحب (5+ و500+ ج.م)</div>
                <div className="mt-1 text-2xl font-black font-mono text-emerald-300">{readyCount}</div>
              </div>
            </div>

            {/* Search */}
            <div className="relative max-w-md">
              <Search className="pointer-events-none absolute top-1/2 -translate-y-1/2 right-3 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="ابحث بكود السفير (CB...) أو الإيميل..."
                className="w-full rounded-xl border border-white/15 bg-slate-900/90 py-2.5 pr-9 pl-3 text-xs text-white placeholder:text-slate-400 outline-none focus:border-rose-500"
              />
            </div>

            {/* Ambassadors Table */}
            <div className="rounded-2xl border border-white/10 bg-slate-900/75 overflow-hidden">
              <div className="border-b border-white/10 px-4 py-3 text-sm font-extrabold text-white">
                قائمة السفراء والأرصدة ({filteredProfiles.length})
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-white/5 text-slate-300">
                    <tr>
                      <th className="px-4 py-2.5">الكود</th>
                      <th className="px-4 py-2.5">الإيميل</th>
                      <th className="px-4 py-2.5">الاشتراك</th>
                      <th className="px-4 py-2.5">الدعوات</th>
                      <th className="px-4 py-2.5">الرصيد</th>
                      <th className="px-4 py-2.5">إجراء</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {filteredProfiles.map((p) => (
                      <tr key={p.user_id} className="hover:bg-white/[0.03]">
                        <td className="px-4 py-3 font-mono font-extrabold text-rose-300">{p.code || "—"}</td>
                        <td className="px-4 py-3 text-slate-200">{p.email}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              p.is_active_yearly
                                ? "bg-emerald-500/20 text-emerald-300"
                                : "bg-slate-700 text-slate-300"
                            }`}
                          >
                            {p.is_active_yearly ? "Pro سنوي نشط" : `${p.plan} (${p.sub_status})`}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono font-bold">{p.successful_invites} / 5</td>
                        <td className="px-4 py-3 font-mono font-extrabold text-emerald-300">
                          {p.wallet_balance_egp.toFixed(0)} ج.م
                        </td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            disabled={p.wallet_balance_egp <= 0 || payingId === p.user_id}
                            onClick={() => void handleMarkPaid(p)}
                            className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-[11px] font-extrabold text-white cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                          >
                            {payingId === p.user_id ? "جاري الحفظ..." : "تم الدفع ✓"}
                          </button>
                        </td>
                      </tr>
                    ))}
                    {filteredProfiles.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                          لا يوجد سفراء مسجلون حالياً.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Referrals Hold Log */}
            <div className="rounded-2xl border border-white/10 bg-slate-900/75 overflow-hidden">
              <div className="border-b border-white/10 px-4 py-3 text-sm font-extrabold text-white">
                سجل الدعوات وفترة الاحتجاز 14 يوم ({filteredReferrals.length})
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-white/5 text-slate-300">
                    <tr>
                      <th className="px-4 py-2.5">كود السفير</th>
                      <th className="px-4 py-2.5">المشترك المدعو</th>
                      <th className="px-4 py-2.5">حالة اشتراكه</th>
                      <th className="px-4 py-2.5">التاريخ</th>
                      <th className="px-4 py-2.5">فترة الاحتجاز (14 يوم)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {filteredReferrals.map((r) => (
                      <tr key={r.id} className="hover:bg-white/[0.03]">
                        <td className="px-4 py-3 font-mono font-bold text-rose-300">{r.referrer_code}</td>
                        <td className="px-4 py-3 text-slate-200">{r.referee_email}</td>
                        <td className="px-4 py-3 text-slate-300">{r.referee_status}</td>
                        <td className="px-4 py-3 font-mono text-slate-400">
                          {r.created_at ? new Date(r.created_at).toLocaleDateString("ar-EG") : "—"}
                        </td>
                        <td className="px-4 py-3">
                          {r.hold_cleared ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                              <CheckCircle2 className="h-3 w-3" />
                              <span>عدّى 14 يوم ({r.age_days} يوم)</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[10px] font-bold text-amber-300">
                              <Clock className="h-3 w-3" />
                              <span>باقي {Math.max(1, 14 - r.age_days)} يوم</span>
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                    {filteredReferrals.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                          لا توجد دعوات مسجلة حتى الآن.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
