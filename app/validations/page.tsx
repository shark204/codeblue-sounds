"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import ThemeRainControls from "@/components/ThemeRainControls";
import { useUIStore } from "@/stores/uiStore";
import {
  ArrowLeft,
  Languages,
  Database,
  Lock,
  Scale,
  ClipboardCheck,
  FlaskConical,
  ExternalLink,
} from "lucide-react";

type TabId = "leakage" | "test_set" | "licenses" | "labels" | "external";

export default function ValidationsPage() {
  const [isAr, setIsAr] = useState(true);
  const isLight = useUIStore((s) => s.theme === "light");
  const [activeTab, setActiveTab] = useState<TabId>("leakage");

  useEffect(() => {
    try {
      const saved = localStorage.getItem("cb_locale");
      if (saved === "en") setIsAr(false);
    } catch {}
  }, []);

  const toggleLocale = () => {
    const next = !isAr;
    setIsAr(next);
    try {
      localStorage.setItem("cb_locale", next ? "ar" : "en");
    } catch {}
  };

  const tabs: {
    id: TabId;
    num: string;
    labelAr: string;
    labelEn: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    {
      id: "leakage",
      num: "01",
      labelAr: "تسريب البيانات",
      labelEn: "Data Leakage",
      icon: Database,
    },
    {
      id: "test_set",
      num: "02",
      labelAr: "عزل الاختبار",
      labelEn: "Test Set Integrity",
      icon: Lock,
    },
    {
      id: "licenses",
      num: "03",
      labelAr: "رخص البيانات",
      labelEn: "Dataset Licenses",
      icon: Scale,
    },
    {
      id: "labels",
      num: "04",
      labelAr: "جودة التصنيف",
      labelEn: "Label Quality Audit",
      icon: ClipboardCheck,
    },
    {
      id: "external",
      num: "05",
      labelAr: "تحقق تقني خارجي",
      labelEn: "External Validation",
      icon: FlaskConical,
    },
  ];

  const sampleAuditRows: [string, string, number, number, number, string][] = [
    ["NORM", "Normal Sinus Rhythm", 9, 0, 0, "Validated baseline"],
    ["AMI", "Anterior MI", 7, 0, 0, "Diagnostic statement"],
    ["IMI", "Inferior MI", 7, 0, 0, "Diagnostic statement"],
    ["AFIB", "Atrial Fibrillation", 8, 9, 0, "Rhythm tag (0.0 likelihood)"],
    ["CLBBB", "Complete LBBB", 7, 0, 0, "Conduction statement"],
    ["CRBBB", "Complete RBBB", 7, 0, 0, "Conduction statement"],
    ["LVH", "Left Ventricular Hypertrophy", 7, 0, 0, "Hypertrophy statement"],
    ["LVOLT", "Low QRS Voltage", 10, 10, 0, "Form tag (0.0 likelihood)"],
    ["LNGQT", "Long QT Interval", 6, 0, 0, "Form/diagnostic statement"],
    ["IVCD", "Non-Specific IVCD", 7, 0, 0, "Conduction statement"],
  ];

  return (
    <div
      dir={isAr ? "rtl" : "ltr"}
      className="h-[100dvh] w-full overflow-y-auto overflow-x-hidden bg-transparent text-slate-200 selection:bg-[#881337] selection:text-white"
    >
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-[#0b0e14]/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3 sm:px-6">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-md border border-slate-800 bg-slate-900/70 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-700 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
            <span>{isAr ? "العودة للمنصة" : "Back to Platform"}</span>
          </Link>

          <div className="hidden text-[11px] font-mono tracking-wider text-slate-500 sm:block">
            CODE BLUE BANK · TECHNICAL GOVERNANCE &amp; VALIDATION DOSSIER
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleLocale}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-700 hover:text-white cursor-pointer"
            >
              <Languages className="h-3.5 w-3.5" />
              <span>{isAr ? "English" : "العربية"}</span>
            </button>
            <ThemeRainControls isAr={isAr} size="sm" />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-3 py-6 sm:px-6 sm:py-8">
        <div className={`rounded-3xl border p-5 sm:p-8 backdrop-blur-xl transition-colors ${isLight ? "bg-white/88 border-slate-300/70 shadow-xl" : "bg-[#0b0e14]/78 border-slate-800/80 shadow-2xl"}`}>
        {/* Scientific Document Header */}
        <section className="border-b border-slate-800 pb-6">
          <div className="font-mono text-[11px] uppercase tracking-widest text-slate-500">
            {isAr
              ? "ملف الحوكمة التقنية والتحقق المنهجي · مراجعة ديسمبر 2026"
              : "TECHNICAL GOVERNANCE & METHODOLOGICAL AUDIT · REV. DECEMBER 2026"}
          </div>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-100 sm:text-3xl">
            {isAr
              ? "تقارير التحقق العلمي وجودة البيانات — محرك Code Blue ECG"
              : "Scientific Validation & Data Governance Dossier — Code Blue ECG"}
          </h1>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-slate-400">
            {isAr
              ? "توثّق هذه الصفحة المنهجية التقنية الكاملة للتدريب والتقييم دون مبالغات تسويقية: التحقق من غياب تسريب المرضى، سياسة عزل مجموعة الاختبار، التراخيص القانونية لقواعد البيانات، التدقيق اليدوي لجودة التصنيفات، وبروتوكول التحقق التقني الخارجي المستقل."
              : "This dossier documents the complete technical methodology without marketing claims: patient-level data leakage verification, test-set lockbox governance, open-data commercial licensing, empirical label-quality auditing, and the post-freeze external validation protocol."}
          </p>
        </section>

        {/* Top Navigation Report Buttons */}
        <nav
          aria-label={isAr ? "أقسام تقارير التحقق" : "Validation Report Sections"}
          className="mt-6 flex flex-wrap gap-2 border-b border-slate-800 pb-5"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                style={
                  active
                    ? {
                        backgroundColor: "#881337",
                        borderColor: "#fb7185",
                        color: "#ffffff",
                      }
                    : isLight
                      ? {
                          backgroundColor: "rgba(241, 245, 249, 0.92)",
                          borderColor: "#cbd5e1",
                          color: "#0f172a",
                        }
                      : {
                          backgroundColor: "rgba(15, 23, 42, 0.78)",
                          borderColor: "#1e293b",
                          color: "#cbd5e1",
                        }
                }
                className="inline-flex items-center gap-2 rounded-md border px-3.5 py-2 text-xs font-semibold transition hover:brightness-110 cursor-pointer"
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="font-mono text-[10px] opacity-70">{tab.num}</span>
                <span>{isAr ? tab.labelAr : tab.labelEn}</span>
              </button>
            );
          })}
        </nav>

        {/* Active Report Body */}
        <div className="mt-8 space-y-6">
          {/* ============================================================== */}
          {/* TAB 1: DATA LEAKAGE                                            */}
          {/* ============================================================== */}
          {activeTab === "leakage" && (
            <article className="space-y-6">
              <div className="space-y-2">
                <div className="font-mono text-xs text-slate-500">
                  REPORT 01 · PATIENT-LEVEL SPLIT INTEGRITY
                </div>
                <h2 className="text-xl font-semibold text-slate-100">
                  {isAr
                    ? "تدقيق تسريب البيانات (Data Leakage Audit)"
                    : "Data Leakage & Patient-Level Split Audit"}
                </h2>
                <p className="text-sm leading-relaxed text-slate-400">
                  {isAr
                    ? "تقسيم البيانات على مستوى التسجيل (recording-level) يؤدي إلى ظهور نفس المريض في التدريب والاختبار، مما ينفخ الأرقام بشكل مصطنع لأن النموذج يتعرف على البصمة الكهربائية للمريض لا على المرض. لذلك فُرض التقسيم الحصري على مستوى المريض (patient-level) عبر جميع قواعد التدريب."
                    : "Splitting ECG datasets at the recording level allows the same patient to appear in both training and test partitions, inflating accuracy via patient memorization. All training and evaluation partitions in Code Blue enforce strict patient-level grouping."}
                </p>
              </div>

              {/* Verified PTB-XL Split Table */}
              <div className="rounded-lg border border-slate-800 bg-slate-900/30">
                <div className="border-b border-slate-800 px-4 py-3 text-xs font-semibold text-slate-200">
                  {isAr
                    ? "التدقيق البرمجي المباشر على PTB-XL v1.0.3 (ptbxl_database.csv — 21,799 تسجيلاً / 18,869 مريضاً)"
                    : "Direct Programmatic Audit — PTB-XL v1.0.3 (ptbxl_database.csv · 21,799 records / 18,869 unique patients)"}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-start text-xs">
                    <thead className="border-b border-slate-800 bg-slate-900/60 text-slate-400">
                      <tr>
                        <th className="px-4 py-2.5 text-start font-medium">
                          {isAr ? "القسم" : "Partition"}
                        </th>
                        <th className="px-4 py-2.5 text-start font-medium">
                          {isAr ? "نطاق strat_fold" : "strat_fold"}
                        </th>
                        <th className="px-4 py-2.5 text-start font-medium">
                          {isAr ? "عدد التسجيلات" : "Recordings"}
                        </th>
                        <th className="px-4 py-2.5 text-start font-medium">
                          {isAr ? "عدد المرضى الفريدين" : "Unique Patients"}
                        </th>
                        <th className="px-4 py-2.5 text-start font-medium">
                          {isAr ? "تداخل المرضى مع الأقسام الأخرى" : "Cross-Split Patient Overlap"}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80 font-mono text-slate-300">
                      <tr>
                        <td className="px-4 py-2.5 font-sans text-slate-200">Train</td>
                        <td className="px-4 py-2.5">Folds 1 – 8</td>
                        <td className="px-4 py-2.5">17,418</td>
                        <td className="px-4 py-2.5">15,023</td>
                        <td className="px-4 py-2.5">0 (0.00%)</td>
                      </tr>
                      <tr>
                        <td className="px-4 py-2.5 font-sans text-slate-200">Validation</td>
                        <td className="px-4 py-2.5">Fold 9</td>
                        <td className="px-4 py-2.5">2,183</td>
                        <td className="px-4 py-2.5">1,942</td>
                        <td className="px-4 py-2.5">0 (0.00%)</td>
                      </tr>
                      <tr>
                        <td className="px-4 py-2.5 font-sans text-slate-200">Held-Out Fold</td>
                        <td className="px-4 py-2.5">Fold 10</td>
                        <td className="px-4 py-2.5">2,198</td>
                        <td className="px-4 py-2.5">1,904</td>
                        <td className="px-4 py-2.5">0 (0.00%)</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Other Cohorts Split Controls */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-lg border border-slate-800 bg-slate-900/30 p-4 space-y-2">
                  <div className="text-xs font-semibold text-slate-200">
                    {isAr
                      ? "عزل المرضى في قواعد البيانات الأخرى"
                      : "Patient Grouping Across Secondary Cohorts"}
                  </div>
                  <ul className="space-y-1.5 text-xs leading-relaxed text-slate-400">
                    <li>
                      • <strong className="text-slate-200">Chapman–Shaoxing–Ningbo (45,152 ECGs):</strong>{" "}
                      {isAr
                        ? "كل تسجيل يمثل مريضاً منفصلاً، والتقسيم يتم بمعرّف المريض."
                        : "One 12-lead recording per patient; splits are strictly patient-disjoint."}
                    </li>
                    <li>
                      • <strong className="text-slate-200">MIMIC-IV-ECG v1.0:</strong>{" "}
                      {isAr
                        ? "يتم تجميع جميع تخطيطات المريض الواحد عبر subject_id داخل نفس القسم (Train أو Val أو Test) باستخدام GroupKFold."
                        : "All ECGs sharing a subject_id are assigned strictly to the same fold via patient-grouped splitting."}
                    </li>
                    <li>
                      • <strong className="text-slate-200">MIT-BIH Arrhythmia / SVDB:</strong>{" "}
                      {isAr
                        ? "تقسيم على مستوى السجل/المريض (inter-patient) دون خلط النبضات من نفس المريض بين التدريب والاختبار."
                        : "Inter-patient record-level partitioning with no beat-level overlap across splits."}
                    </li>
                  </ul>
                </div>

                <div className="rounded-lg border border-slate-800 bg-slate-900/30 p-4 space-y-2">
                  <div className="text-xs font-semibold text-slate-200">
                    {isAr
                      ? "إفصاح منهجي شفاف حول النسخ السابقة"
                      : "Methodological Disclosure on Legacy Prototypes"}
                  </div>
                  <p className="text-xs leading-relaxed text-slate-400">
                    {isAr
                      ? "في النسخة التجريبية المبكرة v3، استُخدمت بيانات Brugada-HUCA مع تقسيم داخلي. تم إيقاف هذا المسار بالكامل واستبداله في الإصدار v5.4 بتدريب جديد مقسّم حصرياً حسب subject_id على MIMIC-IV-ECG وstrat_fold على PTB-XL، لضمان انعدام تسريب المرضى والتوافق الكامل مع التراخيص التجارية."
                      : "In early prototype v3, a Brugada-HUCA subset was included. This pathway has been deprecated and replaced in v5.4 by a strictly subject_id-grouped MIMIC-IV-ECG + strat_fold-disjoint PTB-XL pipeline, eliminating both leakage risk and ShareAlike license exposure."}
                  </p>
                </div>
              </div>
            </article>
          )}

          {/* ============================================================== */}
          {/* TAB 2: TEST SET INTEGRITY                                      */}
          {/* ============================================================== */}
          {activeTab === "test_set" && (
            <article className="space-y-6">
              <div className="space-y-2">
                <div className="font-mono text-xs text-slate-500">
                  REPORT 02 · LOCKBOX GOVERNANCE &amp; OVERFITTING DISCLOSURE
                </div>
                <h2 className="text-xl font-semibold text-slate-100">
                  {isAr
                    ? "هل تم لمس مجموعة الاختبار (Test Set) سابقاً؟"
                    : "Test Set Integrity & Lockbox Governance"}
                </h2>
                <p className="text-sm leading-relaxed text-slate-400">
                  {isAr
                    ? "أي مجموعة اختبار تُستخدم لاختيار العتبات (thresholds) أو تعديل قواعد الترتيب أو تحليل الأخطاء وتصحيحها تصبح عملياً جزءاً من التطوير (Validation) ولا يجوز تقديم أرقامها كاختبار أعمى نهائي."
                    : "Any test partition inspected to tune thresholds, adjust ranking logic, or guide error-driven fine-tuning effectively becomes part of model development and must not be reported as a blinded clinical lockbox."}
                </p>
              </div>

              {/* Honest Classification Table */}
              <div className="rounded-lg border border-slate-800 bg-slate-900/30">
                <div className="border-b border-slate-800 px-4 py-3 text-xs font-semibold text-slate-200">
                  {isAr
                    ? "التصنيف الصريح لحالة كل مجموعة تقييم في دورة التطوير"
                    : "Explicit Governance Status of Every Evaluation Partition"}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-start text-xs">
                    <thead className="border-b border-slate-800 bg-slate-900/60 text-slate-400">
                      <tr>
                        <th className="px-4 py-2.5 text-start font-medium">
                          {isAr ? "المجموعة" : "Partition"}
                        </th>
                        <th className="px-4 py-2.5 text-start font-medium">
                          {isAr ? "هل استُخدمت في التطوير؟" : "Touched During Iteration?"}
                        </th>
                        <th className="px-4 py-2.5 text-start font-medium">
                          {isAr ? "التصنيف العلمي المعتمد" : "Official Scientific Status"}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80 text-slate-300">
                      <tr>
                        <td className="px-4 py-3 font-medium text-slate-100">
                          PTB-XL Fold 9 (n = 2,183)
                        </td>
                        <td className="px-4 py-3 font-mono">
                          {isAr ? "نعم — اختيار العتبات وEarly Stopping" : "Yes — Early stopping & calibration"}
                        </td>
                        <td className="px-4 py-3">
                          {isAr ? "مجموعة تحقق داخلية (Validation)" : "Internal Validation Set"}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-4 py-3 font-medium text-slate-100">
                          PTB-XL Fold 10 &amp; 244-Case v5.11 Frozen Benchmark
                        </td>
                        <td className="px-4 py-3 font-mono">
                          {isAr
                            ? "نعم — لم تدخل في أوزان التدريب، لكنها فُحصت لتشخيص الأخطاء وضبط القواعد"
                            : "Yes — Excluded from gradients, but inspected for error analysis & rule tuning"}
                        </td>
                        <td className="px-4 py-3 text-slate-100">
                          {isAr
                            ? "معيار تطوير داخلي (ليست Lockbox مغلقة)"
                            : "Internal Development Benchmark (NOT a Blinded Lockbox)"}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-4 py-3 font-medium text-slate-100">
                          {isAr
                            ? "مجموعة التحقق الخارجي المقفولة (Post-Freeze)"
                            : "External Locked Test Cohort (Post-Freeze)"}
                        </td>
                        <td className="px-4 py-3 font-mono">
                          {isAr ? "لا — مغلقة بالكامل حتى تجميد المحرك" : "No — Strictly sealed until engine freeze"}
                        </td>
                        <td className="px-4 py-3 text-slate-100">
                          {isAr
                            ? "اختبار خارجي أعمى (مجدول بعد تجميد v5.11)"
                            : "Blinded External Lockbox (Scheduled Post-v5.11 Freeze)"}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>


              {/* Frozen v5.11 Internal Benchmark Scorecard */}
              <div className="rounded-lg border border-slate-800 bg-slate-900/30 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-slate-100">
                    {isAr
                      ? "نتائج معيار التطوير الداخلي المجمّد — محرك v5.11 (N = 243 تخطيط مكتمل / 244 إجمالي)"
                      : "Frozen v5.11 Internal Development Benchmark (N = 243 Completed / 244 Total · 1 HTTP 413 Oversized Image)"}
                  </div>
                  <span className="rounded-md border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                    v5.11 FROZEN · DEC 2026
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                  {[
                    { k: isAr ? "حماية بروجادا" : "Brugada FP", v: "0 / 243", s: "0.0% FP" },
                    { k: isAr ? "أمان الطبيعي (أعمى)" : "Blind Normal FP", v: "0 / 13", s: "0.0% Crit FP" },
                    { k: isAr ? "الحرج + كروت" : "CRITICAL (Cards)", v: "80.0%", s: "16 / 20" },
                    { k: isAr ? "Top-3 بالكروت" : "Top-3 (Cards)", v: "78.4%", s: "29 / 37" },
                    { k: isAr ? "Top-3 الشامل" : "Overall Top-3", v: "71.4%", s: "142 / 199" },
                    { k: isAr ? "دقة الخطورة" : "Urgency Match", v: "63.4%", s: "154 / 243" },
                  ].map((m) => (
                    <div key={m.k} className="rounded-md border border-slate-800 bg-slate-900/50 p-2.5">
                      <div className="text-[10px] text-slate-400">{m.k}</div>
                      <div className="mt-1 font-mono text-sm font-bold text-slate-100">{m.v}</div>
                      <div className="font-mono text-[10px] text-slate-400">{m.s}</div>
                    </div>
                  ))}
                </div>
                <p className="text-[11px] leading-relaxed text-slate-400">
                  {isAr
                    ? "تفصيلة الأداء: الجزء الأعمى A_BLIND (206 تخطيطاً): Top-1 = 48.8% (79/162)، Top-3 = 69.8% (113/162)، دقة الخطورة = 63.1% (130/206)، 0/13 إنذار حرج كاذب على الطبيعي، وكل حالات الإصابة الحادة العمياء الـ 5 التُقطت كـ URGENT (NSTEMI_ISCHEMIA). الجزء بالكروت السريرية B_CARDS (37 تخطيطاً): Top-1 = 51.4% (19/37)، Top-3 = 78.4% (29/37)، حساسية CRITICAL = 80.0% (16/20)."
                    : "Partition breakdown: A_BLIND (n = 206): Top-1 48.8% (79/162), Top-3 69.8% (113/162), Urgency 63.1% (130/206), 0/13 false CRITICAL on normal ECGs, and 5/5 blind acute injury cases caught as URGENT (NSTEMI_ISCHEMIA). B_CARDS (n = 37): Top-1 51.4% (19/37), Top-3 78.4% (29/37), CRITICAL sensitivity 80.0% (16/20)."}
                </p>
              </div>

              <div className="rounded-lg border border-slate-800 bg-slate-900/30 p-4 space-y-2">
                <div className="text-xs font-semibold text-slate-200">
                  {isAr ? "بروتوكول القفل الإلزامي (Lockbox Policy)" : "Mandatory Lockbox Protocol"}
                </div>
                <p className="text-xs leading-relaxed text-slate-400">
                  {isAr
                    ? "تلتزم المنصة بعدم نشر أي أرقام حساسية أو نوعية كـ «تحقق سريري خارجي نهائي» إلا من مجموعة اختبار مقفولة من البداية (zero hyperparameter tuning, zero threshold tweaking, zero error-driven patching) بعد تجميد أوزان وقواعد محرك التشخيص بالكامل."
                    : "Code Blue commits to reporting final external clinical accuracy exclusively from a pre-locked external test set evaluated exactly once after all model weights, calibration curves, and rule thresholds are frozen."}
                </p>
              </div>
            </article>
          )}

          {/* ============================================================== */}
          {/* TAB 3: DATASET LICENSES                                        */}
          {/* ============================================================== */}
          {activeTab === "licenses" && (
            <article className="space-y-6">
              <div className="space-y-2">
                <div className="font-mono text-xs text-slate-500">
                  REPORT 03 · OPEN-DATA LICENSING &amp; COMMERCIAL COMPLIANCE
                </div>
                <h2 className="text-xl font-semibold text-slate-100">
                  {isAr
                    ? "سجل رخص قواعد البيانات والاستخدام التجاري"
                    : "Dataset Licensing & Commercial Use Governance"}
                </h2>
                <p className="text-sm leading-relaxed text-slate-400">
                  {isAr
                    ? "تمت مراجعة جميع قواعد البيانات المستخدمة في تدريب ومعايرة نماذج Code Blue للتحقق من سماح الرخصة صراحةً بالاستخدام التجاري والوفاء الكامل بشرط الإسناد العلمي (Attribution)."
                    : "Every dataset used to train or calibrate Code Blue ECG models has been audited for explicit commercial-use permissibility and open-data attribution compliance."}
                </p>
              </div>

              {/* Active Datasets Table */}
              <div className="rounded-lg border border-slate-800 bg-slate-900/30">
                <div className="border-b border-slate-800 px-4 py-3 text-xs font-semibold text-slate-200">
                  {isAr
                    ? "أولاً: قواعد البيانات المعتمدة والمستخدمة حالياً"
                    : "1. Active Commercially Permissive Datasets"}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-start text-xs">
                    <thead className="border-b border-slate-800 bg-slate-900/60 text-slate-400">
                      <tr>
                        <th className="px-4 py-2.5 text-start font-medium">
                          {isAr ? "قاعدة البيانات" : "Dataset"}
                        </th>
                        <th className="px-4 py-2.5 text-start font-medium">
                          {isAr ? "الحجم / المصدر" : "Size & Source"}
                        </th>
                        <th className="px-4 py-2.5 text-start font-medium">
                          {isAr ? "الرخصة" : "License"}
                        </th>
                        <th className="px-4 py-2.5 text-start font-medium">
                          {isAr ? "الاستخدام التجاري" : "Commercial Use"}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80 text-slate-300">
                      <tr>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-100">PTB-XL v1.0.3</div>
                          <div className="text-[11px] text-slate-500">Wagner P, Strodthoff N, et al. (2022)</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-mono">21,799 ECGs</div>
                          <a
                            href="https://physionet.org/content/ptb-xl/1.0.3/"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-[#fb7185] underline decoration-[#fb7185]/60 hover:text-[#fda4af]"
                          >
                            DOI: 10.13026/kfzx-aw45 <ExternalLink className="h-3 w-3" />
                          </a>
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-100">CC BY 4.0</td>
                        <td className="px-4 py-3">
                          {isAr ? "مسموح (بشرط الإسناد)" : "Permitted (Attribution)"}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-100">
                            Chapman–Shaoxing–Ningbo v1.0.0
                          </div>
                          <div className="text-[11px] text-slate-500">Zheng J, Chu H, et al. (2022)</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-mono">45,152 ECGs</div>
                          <a
                            href="https://physionet.org/content/ecg-arrhythmia/1.0.0/"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-[#fb7185] underline decoration-[#fb7185]/60 hover:text-[#fda4af]"
                          >
                            DOI: 10.13026/wgex-er52 <ExternalLink className="h-3 w-3" />
                          </a>
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-100">CC BY 4.0</td>
                        <td className="px-4 py-3">
                          {isAr ? "مسموح (بشرط الإسناد)" : "Permitted (Attribution)"}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-100">
                            PhysioNet / CinC Challenge 2021 v1.0.3
                          </div>
                          <div className="text-[11px] text-slate-500">
                            CPSC 2018, Georgia G12EC, INCART, PTB
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-mono">Multi-Center</div>
                          <a
                            href="https://physionet.org/content/challenge-2021/1.0.3/"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-[#fb7185] underline decoration-[#fb7185]/60 hover:text-[#fda4af]"
                          >
                            PhysioNet Challenge 2021 <ExternalLink className="h-3 w-3" />
                          </a>
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-100">CC BY 4.0</td>
                        <td className="px-4 py-3">
                          {isAr ? "مسموح (بشرط الإسناد)" : "Permitted (Attribution)"}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-100">
                            MIT-BIH Arrhythmia &amp; SVDB
                          </div>
                          <div className="text-[11px] text-slate-500">Moody GB, Mark RG · PhysioNet</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-mono">Single-Lead Strips</div>
                          <a
                            href="https://physionet.org/content/mitdb/1.0.0/"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-[#fb7185] underline decoration-[#fb7185]/60 hover:text-[#fda4af]"
                          >
                            PhysioNet MIT-BIH <ExternalLink className="h-3 w-3" />
                          </a>
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-100">ODC-By 1.0</td>
                        <td className="px-4 py-3">
                          {isAr ? "مسموح (بشرط الإسناد)" : "Permitted (Attribution)"}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-100">MIMIC-IV-ECG v1.0</div>
                          <div className="text-[11px] text-slate-500">Gow B, Pollard T, et al. (2023)</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-mono">~800,000 ECGs</div>
                          <a
                            href="https://physionet.org/content/mimic-iv-ecg/1.0/"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-[#fb7185] underline decoration-[#fb7185]/60 hover:text-[#fda4af]"
                          >
                            PhysioNet MIMIC-IV-ECG <ExternalLink className="h-3 w-3" />
                          </a>
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-100">ODbL 1.0</td>
                        <td className="px-4 py-3">
                          {isAr ? "مسموح (Open Access)" : "Permitted (Open Access)"}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-100">Mendeley ECG Images Dataset</div>
                          <div className="text-[11px] text-slate-500">Khan AH, Hussain M (2021)</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-mono">928 Images</div>
                          <a
                            href="https://data.mendeley.com/datasets/gwbz3fsgp8/2"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-[#fb7185] underline decoration-[#fb7185]/60 hover:text-[#fda4af]"
                          >
                            Mendeley Data v2 <ExternalLink className="h-3 w-3" />
                          </a>
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-100">CC BY 4.0</td>
                        <td className="px-4 py-3">
                          {isAr ? "مسموح (بشرط الإسناد)" : "Permitted (Attribution)"}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Excluded Datasets Table */}
              <div className="rounded-lg border border-slate-800 bg-slate-900/30">
                <div className="border-b border-slate-800 px-4 py-3 text-xs font-semibold text-slate-200">
                  {isAr
                    ? "ثانياً: قواعد البيانات المستبعدة صراحةً (غير مستخدمة في الإنتاج)"
                    : "2. Explicitly Excluded / Deprecated Datasets (Zero Production Use)"}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-start text-xs">
                    <thead className="border-b border-slate-800 bg-slate-900/60 text-slate-400">
                      <tr>
                        <th className="px-4 py-2.5 text-start font-medium">
                          {isAr ? "المصدر" : "Source"}
                        </th>
                        <th className="px-4 py-2.5 text-start font-medium">
                          {isAr ? "الرخصة" : "License"}
                        </th>
                        <th className="px-4 py-2.5 text-start font-medium">
                          {isAr ? "الإجراء المتخذ" : "Governance Action"}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80 text-slate-400">
                      <tr>
                        <td className="px-4 py-2.5 font-medium text-slate-200">Brugada-HUCA</td>
                        <td className="px-4 py-2.5 font-mono">CC BY-SA 4.0</td>
                        <td className="px-4 py-2.5">
                          {isAr
                            ? "مستبعد ومُستبدل في v5.4 بـ MIMIC-IV-ECG + PTB-XL لتجنب التزامات ShareAlike."
                            : "Excluded & replaced in v5.4 with MIMIC-IV-ECG + PTB-XL to avoid ShareAlike copyleft obligations."}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-4 py-2.5 font-medium text-slate-200">
                          LITFL (Life in the Fast Lane)
                        </td>
                        <td className="px-4 py-2.5 font-mono">CC BY-NC-SA 4.0</td>
                        <td className="px-4 py-2.5">
                          {isAr
                            ? "مستبعد بالكامل (0 صور مستخدمة) بسبب شرط غير تجاري NC."
                            : "Strictly excluded (0 images used) due to Non-Commercial (NC) restriction."}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-4 py-2.5 font-medium text-slate-200">CODE-15% (Zenodo)</td>
                        <td className="px-4 py-2.5 font-mono">Non-Commercial</td>
                        <td className="px-4 py-2.5">
                          {isAr
                            ? "مستبعد بالكامل (0 تسجيلات مستخدمة) لعدم السماح بالاستخدام التجاري."
                            : "Strictly excluded (0 records used) due to Non-Commercial license."}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <p className="text-[11px] leading-relaxed text-slate-500">
                {isAr
                  ? "ملاحظة امتثال: يُذكر اسم قواعد البيانات المفتوحة ومؤلفوها للوفاء الكامل بشروط تراخيص CC BY 4.0 وODC-By 1.0 وODbL 1.0، ولا يعني ذلك أي اعتماد أو موافقة رسمية من PhysioNet أو المؤلفين الأصليين لمنصة Code Blue Bank."
                  : "Compliance Notice: Attribution is provided strictly to fulfill CC BY 4.0, ODC-By 1.0, and ODbL 1.0 requirements and does not imply endorsement by PhysioNet or the original dataset authors."}
              </p>
            </article>
          )}

          {/* ============================================================== */}
          {/* TAB 4: LABEL QUALITY AUDIT                                     */}
          {/* ============================================================== */}
          {activeTab === "labels" && (
            <article className="space-y-6">
              <div className="space-y-2">
                <div className="font-mono text-xs text-slate-500">
                  REPORT 04 · LABEL PROVENANCE &amp; EMPIRICAL SAMPLE AUDIT
                </div>
                <h2 className="text-xl font-semibold text-slate-100">
                  {isAr
                    ? "تدقيق جودة التصنيفات (Label Quality & Manual Sample Audit)"
                    : "Label Provenance & Stratified Sample Audit"}
                </h2>
                <p className="text-sm leading-relaxed text-slate-400">
                  {isAr
                    ? "قواعد البيانات العامة ليست كلها بمستوى توثيق واحد: بعضها مراجَع بشرياً من أطباء قلب، وبعضها يحمل تقارير آلية من جهاز التخطيط أو ترميزات خاصة (مثل likelihood = 0.0). فيما يلي نتائج التدقيق الكامل على PTB-XL v1.0.3 بالإضافة إلى فحص عينة طبقية من 100 تسجيل عبر 10 فئات سريرية."
                    : "Public ECG datasets vary significantly in annotation provenance: some carry cardiologist verification while others rely on automated machine statements or special likelihood conventions. Below are the full-corpus audit of PTB-XL v1.0.3 and our stratified sample audit of N = 100 records across 10 clinical classes."}
                </p>
              </div>

              {/* Full Corpus Provenance Summary */}
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-lg border border-slate-800 bg-slate-900/30 p-4">
                  <div className="text-[11px] text-slate-500">
                    {isAr ? "مراجعة بشرية (PTB-XL)" : "Human-Validated (PTB-XL)"}
                  </div>
                  <div className="mt-1 font-mono text-lg font-semibold text-slate-100">73.65%</div>
                  <div className="mt-0.5 font-mono text-[11px] text-slate-500">16,056 / 21,799</div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-900/30 p-4">
                  <div className="text-[11px] text-slate-500">
                    {isAr ? "رأي ثانٍ من طبيب قلب" : "Second Cardiologist Opinion"}
                  </div>
                  <div className="mt-1 font-mono text-lg font-semibold text-slate-100">2.55%</div>
                  <div className="mt-0.5 font-mono text-[11px] text-slate-500">555 / 21,799</div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-900/30 p-4">
                  <div className="text-[11px] text-slate-500">
                    {isAr ? "تقارير أولية آلية من الجهاز" : "Initial Auto-Generated Report"}
                  </div>
                  <div className="mt-1 font-mono text-lg font-semibold text-slate-100">31.25%</div>
                  <div className="mt-0.5 font-mono text-[11px] text-slate-500">6,813 / 21,799</div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-900/30 p-4">
                  <div className="text-[11px] text-slate-500">
                    {isAr ? "تعارض NORM + مرض رئيسي" : "NORM + Major Pathology Conflict"}
                  </div>
                  <div className="mt-1 font-mono text-lg font-semibold text-slate-100">0.17%</div>
                  <div className="mt-0.5 font-mono text-[11px] text-slate-500">38 / 21,799</div>
                </div>
              </div>

              {/* Critical Coding Finding + Signal Quality */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-lg border border-slate-800 bg-slate-900/30 p-4 space-y-2">
                  <div className="text-xs font-semibold text-slate-200">
                    {isAr
                      ? "ثغرة ترميز حرجة تم اكتشافها وتصحيحها (likelihood = 0.0)"
                      : "Critical Coding Pitfall Identified & Corrected (likelihood = 0.0)"}
                  </div>
                  <p className="text-xs leading-relaxed text-slate-400">
                    {isAr
                      ? "كشف التدقيق أن 95.27% من تسجيلات PTB-XL (20,768 تسجيلاً) تحتوي على أكواد شكل/نظم مخزّنة بقيمة احتمال 0.0 (خاصة LVOLT وTRIGU وAFIB). التصفية الساذجة (likelihood >= 50) كانت تحذف 100% من حالات Low Voltage (182 حالة) وTrigeminy (20 حالة). تم تصحيح محمّل البيانات لقبول وجود الكود الصريح في الفئات الشكلية والنظمية."
                      : "Our audit revealed that 95.27% of PTB-XL records (20,768) store form/rhythm SCP tags with likelihood = 0.0 (notably LVOLT, TRIGU, and AFIB). Naive likelihood >= 50 filtering silently drops 100% of Low Voltage (182) and Trigeminy (20) positives. Our training pipeline was corrected to parse presence explicitly for form/rhythm codes."}
                  </p>
                </div>

                <div className="rounded-lg border border-slate-800 bg-slate-900/30 p-4 space-y-2">
                  <div className="text-xs font-semibold text-slate-200">
                    {isAr
                      ? "جودة الإشارة والتشويش المسجل في PTB-XL"
                      : "Documented Signal Artifacts in PTB-XL Corpus"}
                  </div>
                  <ul className="space-y-1 font-mono text-xs text-slate-400">
                    <li>• static_noise: 3,260 (14.95%)</li>
                    <li>• baseline_drift: 1,598 (7.33%)</li>
                    <li>• burst_noise: 613 (2.81%)</li>
                    <li>• electrodes_problems: 30 (0.14%)</li>
                    <li>• AFIB + SR co-coded on same strip: 0 (0.00%)</li>
                  </ul>
                </div>
              </div>

              {/* Stratified Sample Audit Table (N=100) */}
              <div className="rounded-lg border border-slate-800 bg-slate-900/30">
                <div className="border-b border-slate-800 px-4 py-3 text-xs font-semibold text-slate-200">
                  {isAr
                    ? "تدقيق العينة الطبقية المنفَّذ (N = 100 تسجيل · 10 حالات × 10 فئات سريرية · seed = 42)"
                    : "Executed Stratified Sample Audit (N = 100 records · 10 per class × 10 clinical classes · seed = 42)"}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-start text-xs">
                    <thead className="border-b border-slate-800 bg-slate-900/60 text-slate-400">
                      <tr>
                        <th className="px-4 py-2.5 text-start font-medium">SCP Code</th>
                        <th className="px-4 py-2.5 text-start font-medium">
                          {isAr ? "الفئة السريرية" : "Clinical Class"}
                        </th>
                        <th className="px-4 py-2.5 text-start font-medium">
                          {isAr ? "مراجَع بشرياً" : "Human Val."}
                        </th>
                        <th className="px-4 py-2.5 text-start font-medium">
                          {isAr ? "وسم 0.0" : "Zero-Like"}
                        </th>
                        <th className="px-4 py-2.5 text-start font-medium">
                          {isAr ? "تعارض أكواد" : "Conflicts"}
                        </th>
                        <th className="px-4 py-2.5 text-start font-medium">
                          {isAr ? "ملاحظة التدقيق" : "Audit Note"}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80 text-slate-300">
                      {sampleAuditRows.map(([code, name, hv, zl, conf, note]) => (
                        <tr key={code}>
                          <td className="px-4 py-2 font-mono font-medium text-slate-100">{code}</td>
                          <td className="px-4 py-2">{name}</td>
                          <td className="px-4 py-2 font-mono">{hv} / 10</td>
                          <td className="px-4 py-2 font-mono">{zl} / 10</td>
                          <td className="px-4 py-2 font-mono">{conf} / 10</td>
                          <td className="px-4 py-2 text-slate-400">{note}</td>
                        </tr>
                      ))}
                      <tr className="bg-slate-900/60 font-semibold text-slate-100">
                        <td className="px-4 py-2.5 font-mono">TOTAL</td>
                        <td className="px-4 py-2.5">100 Stratified Records</td>
                        <td className="px-4 py-2.5 font-mono">75 / 100 (75%)</td>
                        <td className="px-4 py-2.5 font-mono">19 / 100 (19%)</td>
                        <td className="px-4 py-2.5 font-mono">0 / 100 (0%)</td>
                        <td className="px-4 py-2.5 font-normal text-slate-400">
                          {isAr ? "100% تحتوي نص تقرير طبيب" : "100% include free-text report"}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="rounded-lg border border-slate-800 bg-slate-900/30 p-4 text-xs leading-relaxed text-slate-400">
                <strong className="text-slate-200">
                  {isAr ? "ملاحظة حول قواعد البيانات الأخرى: " : "Note on Secondary Datasets: "}
                </strong>
                {isAr
                  ? "تعتمد MIMIC-IV-ECG على عبارات تشخيصية آلية من أجهزة التخطيط (machine-generated statements) وتتطلب تطبيعاً نصياً ومراجعة عينية من طبيب قبل استخلاص ادعاءات سريرية؛ بينما تحمل Chapman–Shaoxing–Ningbo تصنيفات SNOMED-CT مُراجعة من أطباء."
                  : "MIMIC-IV-ECG relies on automated ECG machine diagnostic statements requiring strict text normalization and clinician spot-checks prior to clinical reporting, whereas Chapman–Shaoxing–Ningbo provides physician-annotated SNOMED-CT labels."}
              </div>
            </article>
          )}

          {/* ============================================================== */}
          {/* TAB 5: EXTERNAL TECHNICAL VALIDATION (POST-ENGINE FREEZE)      */}
          {/* ============================================================== */}
          {activeTab === "external" && (
            <article className="space-y-6">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-slate-500">
                  <span>REPORT 05 · EXTERNAL TECHNICAL VALIDATION PROTOCOL (1 MONTH)</span>
                  <span style={{ backgroundColor: "rgba(136, 19, 55, 0.35)", borderColor: "rgba(251, 113, 133, 0.45)", color: "#fecdd3" }} className="rounded border px-2 py-0.5 text-[10px] font-medium">
                    {isAr
                      ? "مجدول بعد تجميد تعديلات التشخيص"
                      : "SCHEDULED POST-ENGINE FREEZE"}
                  </span>
                </div>
                <h2 className="text-xl font-semibold text-slate-100">
                  {isAr
                    ? "بروتوكول التحقق التقني الخارجي المستقل (مدة شهر)"
                    : "Independent External Technical Validation Protocol (1-Month Study)"}
                </h2>
                <p className="text-sm leading-relaxed text-slate-400">
                  {isAr
                    ? "يبدأ تنفيذ هذا البروتوكول فور الانتهاء من تعديلات محرك التشخيص وتجميد الأوزان والعتبات (Engine Freeze)، وذلك على بيانات خارجية مستقلة تماماً لم يرها النموذج من قبل ومن مصادر مختلفة."
                    : "Execution of this protocol commences immediately upon diagnostic engine freeze (locked weights and thresholds), evaluating the system on fully unseen external cohorts from independent institutions."}
                </p>
              </div>

              {/* 7-Pillar Structured Scientific Protocol Table */}
              <div className="rounded-lg border border-slate-800 bg-slate-900/30">
                <div className="border-b border-slate-800 px-4 py-3 text-xs font-semibold text-slate-200">
                  {isAr
                    ? "المحاور السبعة الإلزامية في دراسة التحقق الخارجي"
                    : "Seven Mandatory Pillars of the External Validation Study"}
                </div>
                <div className="divide-y divide-slate-800/80">
                  {[
                    {
                      num: "01",
                      titleAr: "قواعد بيانات خارجية مستقلة لم تُستخدم في التدريب",
                      titleEn: "Independent Unseen External Datasets",
                      descAr:
                        "اختبار المحرك على مجموعات بيانات عامة ومستشفيات مستقلة (مثل أقسام مستقلة من PhysioNet Challenge أو بيانات خارجية لم تدخل إطلاقاً في التدريب أو المعايرة)، مع التحقق الصارم من انعدام أي تداخل.",
                      descEn:
                        "Evaluate exclusively on external datasets and cohorts strictly excluded from all training, calibration, and rule-tuning phases, verifying zero record or patient overlap.",
                    },
                    {
                      num: "02",
                      titleAr: "مقاييس كل حالة مع فترات الثقة 95% CI",
                      titleEn: "Per-Condition Metrics with 95% Confidence Intervals",
                      descAr:
                        "الإبلاغ المنفصل لكل تشخيص عن الحساسية (Sensitivity)، النوعية (Specificity)، القيمة التنبؤية الموجبة (PPV)، القيمة التنبؤية السالبة (NPV)، وAUROC — مع فترات ثقة 95% CI عبر Bootstrap أو Wilson Score (لا يُنشر أي رقم دون فترة ثقة).",
                      descEn:
                        "Report per-condition Sensitivity, Specificity, PPV, NPV, and AUROC with 95% Confidence Intervals (2,000-resample bootstrap / Wilson score). No point estimate is published without a 95% CI.",
                    },
                    {
                      num: "03",
                      titleAr: "تحليل المجموعات الفرعية (Subgroup Analysis)",
                      titleEn: "Subgroup Performance Stratification",
                      descAr:
                        "تفكيك الأداء حسب الفئة العمرية، الجنس، وجود أمراض قلبية مصاحبة (comorbidities)، ونوع جهاز التخطيط (device/vendor) لاكتشاف أي تحيّز أو تراجع في فئة بعينها.",
                      descEn:
                        "Stratify diagnostic metrics across age brackets, sex, co-existing cardiac comorbidities, and ECG acquisition hardware/vendors to detect hidden subgroup degradation.",
                    },
                    {
                      num: "04",
                      titleAr: "اختبار المتانة (Robustness Stress Testing)",
                      titleEn: "Acquisition & Signal Robustness Testing",
                      descAr:
                        "قياس ثبات التشخيص تحت ظروف التصوير والتسجيل الصعبة: ضوضاء عضلية وكهربائية (EMG / 50–60 Hz)، انحراف خط الأساس (baseline wander)، تبديل الأقطاب، التسجيلات القصيرة، واختلاف معدل العينة (sampling rate).",
                      descEn:
                        "Quantify performance degradation under EMG/powerline noise, baseline wander, limb/precordial lead misplacement, shortened strips, and sampling-rate variations.",
                    },
                    {
                      num: "05",
                      titleAr: "فحص المعايرة الاحتمالية (Calibration)",
                      titleEn: "Probability Calibration Analysis",
                      descAr:
                        "التحقق عبر منحنيات المعايرة (Reliability Diagrams) ومؤشر ECE وBrier Score: عندما يقدّر المحرك ثقة 90%، هل تصيب النتيجة فعلياً في نحو 90% من الحالات؟",
                      descEn:
                        "Assess empirical calibration using reliability diagrams, Expected Calibration Error (ECE), and Brier score to verify that a 90% predicted probability corresponds to ~90% observed accuracy.",
                    },
                    {
                      num: "06",
                      titleAr: "تحليل الأخطاء بمشاركة طبيب قلب (Error Analysis)",
                      titleEn: "Cardiologist-Led Failure-Mode Analysis",
                      descAr:
                        "مراجعة جميع حالات الخطأ (False Negatives وFalse Positives الحرجة) مع طبيب قلب لتصنيف أنماط الفشل السريري بدلاً من الاكتفاء بالأرقام الإجمالية.",
                      descEn:
                        "Conduct structured case-by-case review of critical false negatives and false positives with a cardiologist to document root clinical failure modes.",
                    },
                    {
                      num: "07",
                      titleAr: "المقارنة بخط أساس (Baseline Comparison)",
                      titleEn: "Head-to-Head Baseline Comparison",
                      descAr:
                        "مقارنة نتائج المحرك مباشرة على نفس العينة المقفولة أمام خوارزمية جهاز تخطيط القلب التقليدية ونموذج مرجعي بسيط معروف (Simple Baseline) لإثبات القيمة المضافة الحقيقية.",
                      descEn:
                        "Benchmark directly on the same locked cohort against native ECG machine interpretation algorithms and a simple reference baseline model.",
                    },
                  ].map((item) => (
                    <div key={item.num} className="flex gap-4 px-4 py-4">
                      <div className="font-mono text-xs font-semibold text-slate-500 pt-0.5">
                        {item.num}
                      </div>
                      <div className="space-y-1">
                        <h3 className="text-sm font-semibold text-slate-100">
                          {isAr ? item.titleAr : item.titleEn}
                        </h3>
                        <p className="text-xs leading-relaxed text-slate-400">
                          {isAr ? item.descAr : item.descEn}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </article>
          )}
        </div>

        {/* Minimal Scientific Footer */}
        <footer className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-slate-800 pt-6 text-xs text-slate-500">
          <div>
            {isAr
              ? "أداة تعليمية وداعمة للتدريب السريري — ليست بديلاً عن تقييم الطبيب المختص."
              : "Educational & clinical reference tool — not a substitute for independent physician judgment."}
          </div>
          <div className="flex items-center gap-4">
            <Link href="/privacy" className="font-medium text-[#fb7185] underline decoration-[#fb7185]/60 hover:text-[#fda4af]">
              {isAr ? "الخصوصية وإسناد البيانات" : "Privacy & Attributions"}
            </Link>
            <Link href="/contact" className="font-medium text-[#fb7185] underline decoration-[#fb7185]/60 hover:text-[#fda4af]">
              {isAr ? "التواصل" : "Contact"}
            </Link>
          </div>
        </footer>
        </div>
      </main>
    </div>
  );
}
