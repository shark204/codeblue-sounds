"use client";

import React, { useState } from "react";
import Link from "next/link";
import ThemeRainControls from "@/components/ThemeRainControls";
import { useUIStore } from "@/stores/uiStore";
import { useLanguageStore } from "@/stores/languageStore";
import {
  ArrowLeft,
  Languages,
  Database,
  Lock,
  Scale,
  ClipboardCheck,
  FlaskConical,
  ExternalLink,
  ShieldCheck,
} from "lucide-react";

type TabId = "leakage" | "test_set" | "licenses" | "labels" | "external" | "model_card";

export default function ValidationsPage() {
  const locale = useLanguageStore((s) => s.locale);
  const toggleLocale = useLanguageStore((s) => s.toggleLocale);
  const isAr = locale === "ar";
  const isLight = useUIStore((s) => s.theme === "light");
  const [activeTab, setActiveTab] = useState<TabId>("leakage");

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
    {
      id: "model_card",
      num: "06",
      labelAr: "بطاقة النموذج والحدود",
      labelEn: "Model Card & Scope",
      icon: ShieldCheck,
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
      dir="ltr"
      style={{
        scrollbarWidth: "thin",
        scrollbarColor: isLight
          ? "rgba(190,18,60,0.45) transparent"
          : "rgba(244,63,94,0.5) transparent",
      }}
      className="h-[100dvh] w-full overflow-y-scroll overflow-x-hidden bg-transparent text-slate-200 selection:bg-[#881337] selection:text-white"
    >
      <div dir={isAr ? "rtl" : "ltr"} className="min-h-full w-full">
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
          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <a
              href="https://doi.org/10.5281/zenodo.25288516"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/12 px-3 py-1.5 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/20"
            >
              <span className="rounded bg-emerald-500/25 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-200">
                DOI
              </span>
              <span className="font-mono">10.5281/zenodo.25288516</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0" />
            </a>
            <span className="text-[11px] text-slate-400">
              {isAr
                ? "التقرير العلمي الرسمي الموثّق على Zenodo (CC BY 4.0)"
                : "Official Archival Validation Preprint on Zenodo (CC BY 4.0)"}
            </span>
          </div>
        </section>

        {/* Top Navigation Report Buttons */}
        <nav
          aria-label={isAr ? "أقسام تقارير التحقق" : "Validation Report Sections"}
          className="mt-6 grid grid-cols-2 sm:flex sm:flex-wrap gap-2 border-b border-slate-800 pb-5"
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
                className="inline-flex items-center justify-center sm:justify-start gap-2 rounded-md border px-3 py-2 text-xs font-semibold transition hover:brightness-110 cursor-pointer last:col-span-2 sm:last:col-span-1"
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

              {/* Dataset Context Before Numbers: PTB-XL */}
              <div className="rounded-lg border border-slate-700/70 bg-slate-900/40 px-4 py-3 text-xs leading-relaxed text-slate-300">
                <span className="font-semibold text-slate-100">
                  {isAr ? "عن هذه المجموعة (PTB-XL v1.0.3): " : "About This Cohort (PTB-XL v1.0.3): "}
                </span>
                {isAr
                  ? "قاعدة بيانات مرجعية ألمانية مفتوحة على PhysioNet (رخصة CC BY 4.0) تضم 21,799 تخطيط قلب 12-lead لـ 18,869 مريضاً. تُستخدم الفولدات 1–8 للتدريب، وفولد 9 للتحقق الداخلي، وفولد 10 كعينة محتجزة مع عزل كامل على مستوى المريض."
                  : "An open German clinical reference database on PhysioNet (CC BY 4.0) containing 21,799 twelve-lead ECGs from 18,869 unique patients. Folds 1–8 are used for training, Fold 9 for internal validation, and Fold 10 as a held-out fold with strict patient-level isolation."}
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
                            ? "اختبار خارجي أعمى (مكتمل — التقرير 05: SPHDB و CODE-test)"
                            : "Blinded External Lockbox (Completed — Report 05: SPHDB & CODE-test)"}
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
                <div className="rounded-md border border-slate-700/70 bg-slate-950/40 px-3.5 py-2.5 text-xs leading-relaxed text-slate-300">
                  <span className="font-semibold text-slate-100">
                    {isAr ? "عن مجموعة الصور (243 رسم قلب مصوّر حقيقي): " : "About This Image Cohort (243 Real Clinical ECG Photos): "}
                  </span>
                  {isAr
                    ? "صور تخطيط قلب حقيقية (مطبوعة ومن شاشات أجهزة بإضاءات وزوايا وشبكات ورقية مختلفة) تضم 243 حالة مكتملة من أصل 244 (حالة واحدة رُفضت لتجاوز حجم الملف HTTP 413). تنقسم إلى قسمين: الجزء الأعمى A_BLIND (206 صور بدون أي أعراض) والجزء بالكروت السريرية B_CARDS (37 صورة منها 20 حالة طوارئ حرجة مع كروت أعراض مختصرة). تُصنَّف هذه المجموعة كمعيار تطوير داخلي (ليست اختباراً خارجياً أعمى)."
                    : "Real-world clinical ECG photographs and device prints (varying lighting, camera angles, and paper grids) with 243 completed cases out of 244 (1 oversized image rejected with HTTP 413). Split into A_BLIND (206 image-only cases with zero symptoms) and B_CARDS (37 cases including 20 critical ER cases paired with brief bedside symptom cards). Classified as an internal development benchmark rather than a blinded external lockbox."}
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
                            MIT-BIH Arrhythmia, SVDB, VFDB &amp; CUDB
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
          {/* TAB 5: EXTERNAL BLINDED VALIDATION (1,114 UNSEEN ECGs)         */}
          {/* ============================================================== */}
          {activeTab === "external" && (
            <article className="space-y-6">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-slate-500">
                  <span>REPORT 05 · EXTERNAL BLINDED VALIDATION (2 CONTINENTS)</span>
                  <span
                    style={{
                      backgroundColor: "rgba(6, 95, 70, 0.35)",
                      borderColor: "rgba(52, 211, 153, 0.45)",
                      color: "#a7f3d0",
                    }}
                    className="rounded border px-2 py-0.5 text-[10px] font-medium"
                  >
                    {isAr
                      ? "مُنفَّذ · 1,114 رسم قلب خارجي (0% تسريب)"
                      : "EXECUTED · 1,114 UNSEEN ECGs (ZERO OVERLAP)"}
                  </span>
                </div>
                <h2 className="text-xl font-semibold text-slate-100">
                  {isAr
                    ? "نتائج التحقق الخارجي الأعمى (الصين والبرازيل · v5.12)"
                    : "Blinded External Validation Results (China & Brazil · v5.12)"}
                </h2>
                <p className="text-sm leading-relaxed text-slate-400">
                  {isAr
                    ? "تم اختبار المحرك بدون أي تعديل أو إعادة تدريب على قاعدتي بيانات مستقلتين تماماً من قارتين مختلفتين: مجموعة SPHDB الصينية (287 مريضاً · المحرك الهجين الكامل) ومجموعة CODE-test البرازيلية (827 مريضاً · الشبكة العصبية الخام)، بنسبة تداخل 0% مع بيانات التدريب."
                    : "Evaluated with frozen weights and thresholds on two completely independent unseen hospital cohorts from two continents: SPHDB China (287 patients, full production hybrid engine) and CODE-test Brazil (827 patients, raw neural backend), with 0% overlap with training data."}
                </p>
              </div>

              {/* 4-Card Summary KPIs */}
              <div className="grid gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-slate-800 bg-slate-900/30 p-4">
                  <div className="text-[11px] text-slate-500">
                    {isAr ? "إجمالي الحالات الخارجية" : "Total External ECGs"}
                  </div>
                  <div className="mt-1 font-mono text-lg font-semibold text-slate-100">1,114</div>
                  <div className="mt-0.5 font-mono text-[11px] text-slate-500">827 BR + 287 CN</div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-900/30 p-4">
                  <div className="text-[11px] text-slate-500">
                    {isAr ? "حساسية الفئات الأساسية (SPHDB)" : "Core Class Sens. (SPHDB)"}
                  </div>
                  <div className="mt-1 font-mono text-lg font-semibold text-emerald-400">92.6–100%</div>
                  <div className="mt-0.5 font-mono text-[11px] text-slate-500">
                    {isAr ? "11 فئة كبرى · محرك v5.12 الهجين" : "11 major classes · v5.12 Hybrid"}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-900/30 p-4">
                  <div className="text-[11px] text-slate-500">
                    {isAr ? "النوعية في البرازيل (CODE-test)" : "Brazil Spec. (CODE-test)"}
                  </div>
                  <div className="mt-1 font-mono text-lg font-semibold text-slate-100">96.6–99.7%</div>
                  <div className="mt-0.5 font-mono text-[11px] text-slate-500">827 / 827 · 0 errors</div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-900/30 p-4">
                  <div className="text-[11px] text-slate-500">
                    {isAr ? "الترخيص والعزل" : "License & Isolation"}
                  </div>
                  <div className="mt-1 font-mono text-lg font-semibold text-slate-100">CC BY 4.0</div>
                  <div className="mt-0.5 font-mono text-[11px] text-slate-500">
                    {isAr ? "1 رسم / مريض · 0 أخطاء" : "1 ECG / patient · 0 errors"}
                  </div>
                </div>
              </div>

              {/* Table 1: SPHDB China Full-Site Hybrid (N=287) */}
              <div className="rounded-lg border border-slate-800 bg-slate-900/30">
                <div className="border-b border-slate-800 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-slate-200">
                    {isAr
                      ? "1. مجموعة SPHDB الصينية المتوازنة (Liu et al., Scientific Data 2022 · N = 287 · المحرك الهجين الكامل)"
                      : "1. SPHDB Stratified Balanced Subset (China, Liu et al., Scientific Data 2022 · N = 287 · Full Hybrid Engine)"}
                  </div>
                  <span className="font-mono text-[10px] text-emerald-400">287 / 287 · 0 errors</span>
                </div>
                <div className="border-b border-slate-800/80 bg-slate-950/35 px-4 py-3 text-xs leading-relaxed text-slate-300 space-y-1">
                  <div>
                    <strong className="text-slate-100">
                      {isAr ? "طبيعة مجموعة الصور والمصدر: " : "Cohort Description & Image Type: "}
                    </strong>
                    {isAr
                      ? "عينة متوازنة من قاعدة مستشفى شاندونغ الإقليمي بالصين (رخصة CC BY 4.0) تضم 287 مريضاً لم يَرَهُم النموذج مطلقاً (رسم واحد لكل مريض، 0% تداخل مع التدريب) موزعة على 16 فئة سريرية (~25–31 حالة لكل فئة). تم تحويل الإشارات الرقمية (500 Hz · 12-lead) إلى صور تخطيط قلب قياسية (3x4 + Lead II على شبكة ورقية طبية)."
                      : "A stratified balanced cohort from Shandong Provincial Hospital, China (CC BY 4.0), comprising 287 completely unseen patients (1 ECG per patient, 0% training overlap) across 16 clinical classes (~25–31 cases/class). Raw 500 Hz 12-lead waveforms were rendered into standard 3x4 + Lead II medical-grid ECG images."}
                  </div>
                  <div className="text-slate-400">
                    <strong className="text-slate-200">
                      {isAr ? "بروتوكول الاختبار: " : "Evaluation Protocol: "}
                    </strong>
                    {isAr
                      ? "مُرّرت الصور عبر المحرك الهجين الإنتاجي الكامل v5.12 (الشبكات العصبية + متخصص النظم والتوصيل v5.12 + محرك الدمج والقواعد) بأوزان وعتبات مجمّدة، لقياس الحساسية (Sensitivity)، النوعية (Specificity)، والقيمة التنبؤية السلبية (NPV)."
                      : "Evaluated end-to-end through the full production v5.12 hybrid engine (neural ensemble + v5.12 rhythm/conduction specialist + fusion/clinical rules) with frozen weights and thresholds to measure Sensitivity, Specificity, and NPV."}
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-start text-xs">
                    <thead className="border-b border-slate-800 bg-slate-900/60 text-slate-400">
                      <tr>
                        <th className="px-3 py-2.5 text-start font-medium">{isAr ? "الفئة السريرية" : "Clinical Class"}</th>
                        <th className="px-3 py-2.5 text-center font-medium">Pos (N)</th>
                        <th className="px-3 py-2.5 text-center font-medium">Sensitivity (95% CI)</th>
                        <th className="px-3 py-2.5 text-center font-medium">Specificity (95% CI)</th>
                        <th className="px-3 py-2.5 text-center font-medium">NPV</th>
                        <th className="px-3 py-2.5 text-center font-medium">F1</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80 text-slate-300 font-mono text-[11px]">
                      {[
                        ["SINUS_TACHYCARDIA", 25, "100.0% (86.7–100.0%)", "93.9% (90.3–96.2%)", "100.0%", "75.8%"],
                        ["ATRIAL_FIBRILLATION", 25, "100.0% (86.7–100.0%)", "89.7% (85.4–92.8%)", "100.0%", "64.9%"],
                        ["RBBB", 25, "100.0% (86.7–100.0%)", "91.6% (87.6–94.4%)", "100.0%", "69.4%"],
                        ["FIRST_DEGREE_AV_BLOCK", 31, "96.8% (83.8–99.4%)", "87.1% (82.4–90.7%)", "99.6%", "63.8%"],
                        ["LVH", 29, "96.6% (82.8–99.4%)", "41.9% (36.0–48.0%)", "99.1%", "27.1%"],
                        ["LBBB", 26, "96.2% (81.1–99.3%)", "97.3% (94.6–98.7%)", "99.6%", "86.2%"],
                        ["PVC_ECTOPY", 25, "96.0% (80.5–99.3%)", "98.8% (96.7–99.6%)", "99.6%", "92.3%"],
                        ["LAFB", 25, "96.0% (80.5–99.3%)", "85.5% (80.7–89.2%)", "99.6%", "55.2%"],
                        ["SINUS_BRADYCARDIA", 31, "93.5% (79.3–98.2%)", "98.0% (95.5–99.2%)", "99.2%", "89.2%"],
                        ["HIGH_GRADE / COMPLETE AVB (AHA 84/87/88)*", 28, "92.9% (77.4–98.0%)", "100.0% NSR (0/30 FP)", "93.8%", "96.3%"],
                        ["ATRIAL_FLUTTER", 27, "92.6% (76.6–97.9%)", "94.6% (91.2–96.8%)", "99.2%", "75.8%"],
                        ["MYOCARDIAL_INFARCTION", 26, "84.6% (66.5–93.8%)", "62.1% (56.0–67.7%)", "97.6%", "29.9%"],
                        ["WPW_PATTERN (AHA 108)*", 27, "66.7% (47.8–81.4%)", "100.0% NSR (0/30 FP)", "76.9%", "80.0%"],
                        ["NORMAL_SINUS_RHYTHM", 25, "52.0% (33.5–70.0%)", "95.4% (92.2–97.4%)", "95.4%", "52.0%"],
                      ].map(([cls, n, sens, spec, npv, f1]) => (
                        <tr key={String(cls)}>
                          <td className="px-3 py-2 font-medium text-slate-100">{cls}</td>
                          <td className="px-3 py-2 text-center text-slate-400">{n}</td>
                          <td className="px-3 py-2 text-center text-slate-200">{sens}</td>
                          <td className="px-3 py-2 text-center text-slate-300">{spec}</td>
                          <td className="px-3 py-2 text-center text-emerald-400">{npv}</td>
                          <td className="px-3 py-2 text-center text-slate-200">{f1}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="border-t border-slate-800/80 bg-slate-950/35 px-4 py-2.5 text-[11px] leading-relaxed text-slate-400">
                  {isAr
                    ? "* ملاحظة منهجية على SPHDB (وفق Table 2 & 3 في Liu et al., Scientific Data 2022): تم تقييم الإحصار القلبي عالي الدرجة/التام (28 حالة: AHA 84/87/88) و WPW (27 حالة: AHA 108) باستبعاد حالات الرفرفة الأذينية المصحوبة بتوصيل 2:1 الفسيولوجي (AHA 51+85/86) مقابل 30 حالة طبيعية (NSR). كما لا تحتوي قاعدة SPHDB على أي حالات Pacemaker (الفئة N = 0) أو SVT كلاسيكي (AHA 55/56 = 0)، لذا يتم تقييمهما في الجدول 3 على مجموعة اختبار Chapman–Shaoxing–Ningbo المعزولة (N = 2,065)."
                    : "* SPHDB Cohort Audit Note (per Tables 2–3, Liu et al., Scientific Data 2022): True High-Grade/Complete AV Block (all 28 non-Flutter AHA 84/87/88 records) and WPW (all 27 AHA 108 records) were evaluated via the v5.12 rhythm specialist against 30 unseen NSR controls, excluding Atrial Flutter with physiological 2:1/variable AV conduction (AHA 51+85/86). SPHDB contains 0 Pacemaker ECGs (Category N = 0) and 0 classic SVT (AHA 55/56 = 0) records; Pacemaker and SVT are benchmarked in Table 3 on the held-out Chapman–Shaoxing–Ningbo test set (N = 2,065)."}
                </div>
              </div>

              {/* Table 2: CODE-test Brazil (N=827) */}
              <div className="rounded-lg border border-slate-800 bg-slate-900/30">
                <div className="border-b border-slate-800 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-slate-200">
                    {isAr
                      ? "2. مجموعة CODE-test البرازيلية (Ribeiro et al., Nature Communications 2020 · N = 827 · الشبكة العصبية الخام)"
                      : "2. CODE-test Hospital Cohort (Brazil, Ribeiro et al., Nature Communications 2020 · N = 827 · Raw Neural Backend)"}
                  </div>
                  <span className="font-mono text-[10px] text-emerald-400">827 / 827 · 0 errors</span>
                </div>
                <div className="border-b border-slate-800/80 bg-slate-950/35 px-4 py-3 text-xs leading-relaxed text-slate-300 space-y-1">
                  <div>
                    <strong className="text-slate-100">
                      {isAr ? "طبيعة مجموعة الصور والمصدر: " : "Cohort Description & Image Type: "}
                    </strong>
                    {isAr
                      ? "مجموعة الاختبار المرجعية لجامعة ميناس جيرايس بالبرازيل (رخصة CC BY 4.0) وتضم 827 تخطيطاً حقيقياً من شبكة الرعاية الأولية والطوارئ مُراجعة من أطباء قلب مستقلين (0% تداخل مع التدريب)، بنسبة انتشار طبيعية واقعية للأمراض (ليست متوازنة اصطناعياً)."
                      : "The benchmark hospital cohort from the Telehealth Network of Minas Gerais, Brazil (CC BY 4.0), containing 827 real-world primary and emergency care ECGs annotated by independent cardiologists (0% training overlap) with natural real-world disease prevalence."}
                  </div>
                  <div className="text-slate-400">
                    <strong className="text-slate-200">
                      {isAr ? "بروتوكول الاختبار: " : "Evaluation Protocol: "}
                    </strong>
                    {isAr
                      ? "مُرّرت الصور على الشبكة العصبية الخام فقط (بدون طبقة القواعد الهجينة أو كروت الأعراض) لقياس نقاء الرؤية العصبية وحدها؛ ويوضح العمود الأخير أثر تفعيل المحرك الهجين الكامل على نفس الفئة في مجموعة SPHDB."
                      : "Evaluated on the raw neural backend alone (without hybrid HR/clinical rules or symptom cards) to isolate pure neural vision performance; the final column shows the lift achieved when the full hybrid engine runs on SPHDB."}
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-start text-xs">
                    <thead className="border-b border-slate-800 bg-slate-900/60 text-slate-400">
                      <tr>
                        <th className="px-4 py-2.5 text-start font-medium">{isAr ? "الفئة السريرية" : "Clinical Class"}</th>
                        <th className="px-4 py-2.5 text-center font-medium">Sensitivity (Raw AI)</th>
                        <th className="px-4 py-2.5 text-center font-medium">Specificity (Raw AI)</th>
                        <th className="px-4 py-2.5 text-start font-medium">{isAr ? "أثر المحرك الهجين (SPHDB)" : "Full Hybrid Impact (SPHDB)"}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80 text-slate-300 font-mono text-[11px]">
                      {[
                        ["RBBB", "82.4%", "96.6%", "100.0% Sens (Hybrid)"],
                        ["SINUS_TACHYCARDIA", "78.4%", "97.6%", "100.0% Sens (Hybrid)"],
                        ["ATRIAL_FIBRILLATION", "76.9%", "96.7%", "100.0% Sens (Hybrid)"],
                        ["LBBB", "73.3%", "99.7% (PPV 91.7%, F1 81.5%)", "96.2% Sens (Hybrid)"],
                        ["FIRST_DEGREE_AV_BLOCK", "64.3%", "—", "96.8% Sens (Hybrid)"],
                        ["SINUS_BRADYCARDIA", "6.2%", "—", "93.5% Sens (HR-rule rescue)"],
                      ].map(([cls, sens, spec, hybrid]) => (
                        <tr key={cls}>
                          <td className="px-4 py-2 font-medium text-slate-100">{cls}</td>
                          <td className="px-4 py-2 text-center">{sens}</td>
                          <td className="px-4 py-2 text-center">{spec}</td>
                          <td className="px-4 py-2 text-emerald-400">{hybrid}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Table 3: Chapman-Shaoxing-Ningbo Held-Out Test Set (v5.12 Rhythm Specialist, N=2,065) */}
              <div className="rounded-lg border border-slate-800 bg-slate-900/30">
                <div className="border-b border-slate-800 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-slate-200">
                    {isAr
                      ? "3. مجموعة اختبار Chapman–Shaoxing–Ningbo المعزولة (v5.12 Rhythm & Conduction Specialist · N = 2,065 مريض)"
                      : "3. Chapman–Shaoxing–Ningbo Held-Out Test Set (v5.12 Rhythm & Conduction Specialist · N = 2,065 Patients)"}
                  </div>
                  <span className="font-mono text-[10px] text-emerald-400">Val Macro-AUC 0.9608 · ConvNeXt-Tiny 448×672</span>
                </div>
                <div className="border-b border-slate-800/80 bg-slate-950/35 px-4 py-3 text-xs leading-relaxed text-slate-300">
                  {isAr
                    ? "تقييم متخصص النظم والتوصيل v5.12 على مجموعة اختبار معزولة تماماً على مستوى المريض (N = 2,065، تضم 300 حالة Pacemaker و 238 حالة SVT حقيقية غير موجودة في SPHDB)."
                    : "Patient-isolated held-out test evaluation of the v5.12 Rhythm & Conduction Specialist (N = 2,065 unseen test patients, covering 300 real Pacemaker and 238 real SVT cases absent from SPHDB)."}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-start text-xs">
                    <thead className="border-b border-slate-800 bg-slate-900/60 text-slate-400">
                      <tr>
                        <th className="px-3 py-2.5 text-start font-medium">{isAr ? "الفئة السريرية" : "Clinical Class"}</th>
                        <th className="px-3 py-2.5 text-center font-medium">Pos (N)</th>
                        <th className="px-3 py-2.5 text-center font-medium">AUROC</th>
                        <th className="px-3 py-2.5 text-center font-medium">Sensitivity</th>
                        <th className="px-3 py-2.5 text-center font-medium">Specificity</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80 text-slate-300 font-mono text-[11px]">
                      {[
                        ["PACEMAKER_RHYTHM", 300, "0.9825", "90.0%", "98.6%"],
                        ["SVT_NARROW", 238, "0.9782", "85.7%", "96.4%"],
                        ["SINUS_BRADYCARDIA", 477, "0.9960", "93.7%", "99.1%"],
                        ["EARLY_REPOLARIZATION", 91, "0.9851", "87.9%", "99.5%"],
                        ["FIRST_DEGREE_AV_BLOCK", 288, "0.9816", "87.2%", "96.7%"],
                        ["SINUS_TACHYCARDIA", 221, "0.9867", "86.9%", "99.0%"],
                        ["RBBB", 473, "0.9843", "85.4%", "98.3%"],
                        ["ATRIAL_FIBRILLATION", 395, "0.9340", "84.3%", "89.1%"],
                        ["PVC_ECTOPY", 267, "0.9511", "83.9%", "94.8%"],
                        ["LBBB", 110, "0.9614", "70.0%", "99.4%"],
                        ["WPW_PATTERN", 21, "0.9905", "61.9%", "99.9%"],
                        ["VENTRICULAR_TACHYCARDIA", 27, "0.9768", "48.2%", "99.1%"],
                      ].map(([cls, n, auc, sens, spec]) => (
                        <tr key={String(cls)}>
                          <td className="px-3 py-2 font-medium text-slate-100">{cls}</td>
                          <td className="px-3 py-2 text-center text-slate-400">{n}</td>
                          <td className="px-3 py-2 text-center text-emerald-400">{auc}</td>
                          <td className="px-3 py-2 text-center text-slate-200">{sens}</td>
                          <td className="px-3 py-2 text-center text-slate-300">{spec}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Honest Failure-Mode Disclosure + Phase 2 Roadmap */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-lg border border-slate-800 bg-slate-900/30 p-4 space-y-2">
                  <div className="text-xs font-semibold text-rose-300">
                    {isAr
                      ? "الإفصاح الشفاف عن نقاط الضعف المرصودة"
                      : "Transparent Disclosure of Observed Limitations"}
                  </div>
                  <ul className="space-y-1.5 text-xs leading-relaxed text-slate-400">
                    <li>
                      • <strong className="text-slate-200">SPHDB Scope (Pacemaker & Classic SVT):</strong>{" "}
                      {isAr
                        ? "قاعدة SPHDB لا تضم حالات Pacemaker (0 حالة) أو SVT كلاسيكي (0 حالة)، لذا جرى التحقق منهما على مجموعة Chapman المعزولة (90.0% Pacemaker · 85.7% SVT) مع استمرار الحاجة لاختبار خارجي مستقل لهما."
                        : "SPHDB contains 0 Pacemaker and 0 classic SVT records; both are verified on the held-out Chapman test set (90.0% Pacemaker, 85.7% SVT) with an independent external hospital cohort queued next."}
                    </li>
                    <li>
                      • <strong className="text-slate-200">WPW Sensitivity (66.7% at 100% NSR Spec) & VT (48.2%):</strong>{" "}
                      {isAr
                        ? "موجات دلتا الطفيفة وحالات VT النادرة (n=27) لا تزال محافظة نسبياً حفاظاً على صفر إنذارات كاذبة في التخطيطات الطبيعية."
                        : "Subtle delta waves and rare VT episodes (n=27) remain calibrated conservatively to preserve near-100% specificity on normal tracings."}
                    </li>
                    <li>
                      • <strong className="text-slate-200">LVH Specificity (41.9%) & NSR Recall (52.0%):</strong>{" "}
                      {isAr
                        ? "ارتفاع حساسية LVH على الرسوم الرقمية النظيفة يقلل نسبة تصنيف الطبيعي الخالص إلى 52%، وجارٍ معايرة عتبات الجهد."
                        : "Elevated LVH voltage sensitivity on clean digital strips lowers strict NSR recall to 52%; ongoing voltage calibration targets higher specificity."}
                    </li>
                  </ul>
                </div>

                <div className="rounded-lg border border-slate-800 bg-slate-900/30 p-4 space-y-2">
                  <div className="text-xs font-semibold text-slate-200">
                    {isAr
                      ? "المرحلة الثانية القادمة (التحقق السريري التوسعي)"
                      : "Phase 2 Roadmap (Expanded Clinical Study)"}
                  </div>
                  <ul className="space-y-1.5 text-xs leading-relaxed text-slate-400">
                    <li>
                      • {isAr ? "تفكيك الأداء حسب العمر، الجنس، ونوع جهاز التخطيط (Subgroup Analysis)." : "Subgroup stratification by age, sex, comorbidities, and ECG vendor hardware."}
                    </li>
                    <li>
                      • {isAr ? "منحنيات المعايرة الاحتمالية (Reliability Diagrams · ECE · Brier Score)." : "Probability calibration curves (Reliability Diagrams, ECE, and Brier Score)."}
                    </li>
                    <li>
                      • {isAr ? "مقارنة مباشرة أمام خوارزميات أجهزة تخطيط القلب التقليدية بمراجعة أطباء قلب." : "Head-to-head comparison against native ECG machine algorithms with cardiologist review."}
                    </li>
                  </ul>
                </div>
              </div>
            </article>
          )}

          {/* ============================================================== */}
          {/* TAB 6: MODEL CARD — INTENDED USE, OUT-OF-SCOPE & PRIVACY       */}
          {/* ============================================================== */}
          {activeTab === "model_card" && (
            <article className="space-y-6">
              <div className="space-y-2">
                <div className="font-mono text-xs text-slate-500">
                  REPORT 06 · CLINICAL MODEL CARD (WHO / FDA TRANSPARENCY FORMAT)
                </div>
                <h2 className="text-xl font-semibold text-slate-100">
                  {isAr
                    ? "بطاقة النموذج: نطاق الاستخدام، الحدود الصريحة، وحوكمة الخصوصية"
                    : "Model Card: Intended Use, Explicit Boundaries & Privacy Governance"}
                </h2>
                <p className="text-sm leading-relaxed text-slate-400">
                  {isAr
                    ? "يلخّص هذا القسم الحدود السريرية والتقنية لتشغيل محرك Code Blue ECG بوضوح دون تكرار نتائج التحقق أو قيود قواعد البيانات الموثّقة في الأقسام 01–05."
                    : "This section defines the clinical operating envelope, out-of-scope exclusions, and data-handling architecture of Code Blue ECG without repeating the benchmark metrics or cohort caveats documented in Sections 01–05."}
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                {/* Intended Use */}
                <div className="rounded-lg border border-slate-800 bg-slate-900/30 p-4 space-y-2">
                  <div className="text-xs font-semibold text-emerald-300">
                    {isAr ? "1. الغرض المقصود والمستخدمون المستهدفون" : "1. Intended Use & Target Users"}
                  </div>
                  <ul className="space-y-1.5 text-xs leading-relaxed text-slate-300">
                    <li>
                      • <strong className="text-slate-100">{isAr ? "الدور السريري:" : "Clinical Role:"}</strong>{" "}
                      {isAr
                        ? "أداة تعليمية ودعم قرار سريري (Clinical Decision Support) مساعدة للأطباء، أطباء الامتياز، وطلاب الطب في قراءة تخطيطات القلب القياسية للبالغين (12-Lead · 25 mm/s · 10 mm/mV)."
                        : "Educational and clinical decision-support aid for physicians, house officers, and medical trainees interpreting standard adult 12-lead ECGs (25 mm/s, 10 mm/mV)."}
                    </li>
                    <li>
                      • <strong className="text-slate-100">{isAr ? "التصنيف التنظيمي:" : "Regulatory Posture:"}</strong>{" "}
                      {isAr
                        ? "ليس جهازاً طبياً تشخيصياً مستقلاً (Non-SaMD)، ولا يُستخدم لاتخاذ قرارات علاجية أو تداخلية دون مراجعة وتوقيع الطبيب المعالج."
                        : "Not a standalone Software as a Medical Device (Non-SaMD); never intended to initiate autonomous treatment without independent physician verification."}
                    </li>
                    <li>
                      • <strong className="text-slate-100">{isAr ? "الإشراف والمرجعية:" : "Clinical Curation:"}</strong>{" "}
                      {isAr
                        ? "تطوير ومراجعة د. محمد إبراهيم عباس (Code Blue Bank)، مع ربط بطاقات التشخيص بالإرشادات القياسية لجمعيات AHA/ACC/ESC."
                        : "Developed and clinically curated by Dr. Mohamed Ibrahim Abbas (Code Blue Bank), with diagnosis cards anchored to AHA/ACC/ESC clinical practice guidelines."}
                    </li>
                  </ul>
                </div>

                {/* Out-of-Scope */}
                <div className="rounded-lg border border-slate-800 bg-slate-900/30 p-4 space-y-2">
                  <div className="text-xs font-semibold text-rose-300">
                    {isAr ? "2. حالات خارج النطاق (Out-of-Scope)" : "2. Explicit Out-of-Scope Boundaries"}
                  </div>
                  <ul className="space-y-1.5 text-xs leading-relaxed text-slate-300">
                    <li>
                      • <strong className="text-slate-100">{isAr ? "طب الأطفال (< 18 سنة):" : "Pediatrics (< 18 years):"}</strong>{" "}
                      {isAr
                        ? "لم يُعاير النموذج على القيم المرجعية الفسيولوجية لتخطيطات الأطفال أو حديثي الولادة."
                        : "Not calibrated or validated for pediatric or neonatal age-specific ECG norms."}
                    </li>
                    <li>
                      • <strong className="text-slate-100">{isAr ? "الساعات الذكية والهولتر:" : "Wearables & Continuous Telemetry:"}</strong>{" "}
                      {isAr
                        ? "غير مخصص لشرائط المراقبة المستمرة (ICU Telemetry / Holter) أو تسجيلات المسار الواحد غير المعايرة."
                        : "Not validated for continuous ICU telemetry, Holter recordings, or uncalibrated single-lead consumer strips."}
                    </li>
                    <li>
                      • <strong className="text-slate-100">{isAr ? "فحص أعطال منظم القلب:" : "Pacemaker Interrogation:"}</strong>{" "}
                      {isAr
                        ? "يرصد وجود نمط منظم القلب، لكنه لا يقيّم أعطال الالتقاط (Failure to Capture/Sense) أو برمجة الجهاز."
                        : "Detects paced rhythm patterns, but does not perform device interrogation or failure-to-capture/sense troubleshooting."}
                    </li>
                    <li>
                      • <strong className="text-slate-100">{isAr ? "الإعدادات غير القياسية:" : "Non-Standard Calibration:"}</strong>{" "}
                      {isAr
                        ? "التخطيطات ذات السرعة أو المعايرة غير القياسية (مثل 50 mm/s أو 5 mm/mV) تتطلب تأكيداً يدوياً للقياسات."
                        : "Tracings recorded at non-standard paper speed (50 mm/s) or gain (5 mm/mV) require manual interval/voltage verification."}
                    </li>
                  </ul>
                </div>
              </div>

              {/* Zero-Retention Privacy & Governance Card */}
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  <span>
                    {isAr
                      ? "3. بنية الخصوصية وعدم الاحتفاظ بالبيانات (Zero-Retention Architecture)"
                      : "3. Zero-Retention Privacy & Data-Handling Architecture"}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-slate-300">
                  {isAr
                    ? "تُعالج صور التخطيط لحظياً في الذاكرة (RAM) على خادم الاستدلال وتُحذف فور إرجاع النتيجة؛ ولا يتم حفظ أي صور مرضى أو بيانات تعريفية شخصية (PHI) على السيرفر أو إعادة استخدامها في التدريب. في حال تفعيل سجل الفحوصات، يُحفظ السجل محلياً داخل متصفح المستخدم فقط (IndexedDB)."
                    : "Uploaded ECG images are processed transiently in volatile server memory (RAM) and discarded immediately after inference; no patient images or personally identifiable health information (PHI) are persisted on backend storage or reused for training. Optional scan history is stored strictly locally in the user's browser (IndexedDB)."}
                </p>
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
    </div>
  );
}
