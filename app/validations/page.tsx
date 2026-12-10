"use client";

import React, { useState } from "react";
import Link from "next/link";

export default function ValidationsPage() {
  const [isAr, setIsAr] = useState<boolean>(false);

  return (
    <>
      <style>{`
        #cb-validations-scroll {
          overflow-y: scroll !important;
          scrollbar-width: auto !important;
          scrollbar-color: #fb7185 #0f172a !important;
          -ms-overflow-style: auto !important;
        }
        #cb-validations-scroll::-webkit-scrollbar {
          display: block !important;
          width: 11px !important;
          height: 11px !important;
        }
        #cb-validations-scroll::-webkit-scrollbar-track {
          display: block !important;
          background: rgba(15, 23, 42, 0.92) !important;
        }
        #cb-validations-scroll::-webkit-scrollbar-thumb {
          display: block !important;
          background: rgba(244, 63, 94, 0.78) !important;
          border-radius: 9999px !important;
          border: 2px solid rgba(15, 23, 42, 0.92) !important;
        }
        #cb-validations-scroll::-webkit-scrollbar-thumb:hover {
          background: rgba(251, 113, 133, 0.98) !important;
        }
      `}</style>
      <main
        id="cb-validations-scroll"
        dir="ltr"
        className="h-[100dvh] w-full px-4 py-8 sm:py-10 text-slate-100"
      >
      <div
        dir={isAr ? "rtl" : "ltr"}
        className="mx-auto max-w-5xl rounded-3xl border border-white/15 bg-slate-950/85 p-5 sm:p-10 shadow-2xl backdrop-blur-xl space-y-8"
      >
        {/* Header */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-6">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-rose-400/35 bg-rose-500/15 px-3 py-1 text-[11px] font-bold text-rose-200 mb-2">
              <span>STARD-AI (2025)</span>
              <span>•</span>
              <span>TRIPOD+AI (2024)</span>
              <span>•</span>
              <span>IEC 60601-2-25</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
              {isAr
                ? "تقرير التحقق العلمي الخارجي — Code Blue v3"
                : "External Clinical AI Validation & Model Card — Code Blue v3"}
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 mt-1.5">
              {isAr
                ? "النسخة اللايف: codeblue-ecg-ai-00016-5ln · المحرك الموحّد: INT8 ONNX (48.8 MB) + Active Grad-CAM + قواعد طوارئ حتمية"
                : "Live Revision: codeblue-ecg-ai-00016-5ln · Engine: Unified 4-Head INT8 ONNX (48.8 MB) + Active Grad-CAM + Deterministic Rules"}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsAr((v) => !v)}
              className="rounded-xl border border-rose-400/35 bg-rose-500/15 px-3.5 py-2 text-xs font-bold text-rose-100 hover:bg-rose-500/25 transition"
            >
              {isAr ? "English" : "العربية"}
            </button>
            <Link
              href="/"
              className="rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-bold text-slate-200 hover:bg-white/10 transition"
            >
              {isAr ? "العودة للتطبيق" : "Back to App"}
            </Link>
          </div>
        </header>

        {/* Transparent Clinical Scope & Regulatory Notice */}
        <section className="rounded-2xl border border-amber-400/35 bg-amber-500/10 p-4 sm:p-5 text-xs sm:text-sm leading-relaxed text-amber-100">
          <strong className="font-extrabold text-amber-200">
            {isAr ? "إقرار الشفافية العلمية والنطاق الإكلينيكي: " : "Scientific Transparency & Regulatory Disclosure: "}
          </strong>
          {isAr
            ? "Code Blue v3 هو نموذج أولي لدعم القرار الإكلينيكي تم التحقق منه خارجيًا وفق معايير STARD-AI (2025) وTRIPOD+AI (2024) وIEC 60601-2-25. التحليل البصري مصمم أساسًا لتخطيط القلب القياسي 12-Lead للبالغين (مع دعم V4R وV7–V9 عبر محرك القواعد الحتمي). هذا النظام ليس حاصلًا على اعتماد FDA 510(k) أو CE-MDR، ولا يُغني عن تقييم الطبيب المختص. كل رقم في هذه الصفحة مقاس مباشرة من السيرفر اللايف أو بيانات تحقق مستقلة بصفر تسريب بيانات (Zero Data Leakage)."
            : "Code Blue v3 is an externally validated clinical decision-support prototype audited against STARD-AI (Nature Medicine, 2025), TRIPOD+AI (The BMJ, 2024), and IEC 60601-2-25 benchmarks. Visual inference is scoped primarily to standard adult 12-lead ECGs (with V4R and V7–V9 supported through deterministic rules). It is NOT FDA 510(k) or CE-MDR cleared and requires independent physician interpretation. Every metric below is directly measured from live production endpoints or strictly held-out splits with zero data leakage."}
        </section>

        {/* Top 6 Live Verified KPIs */}
        <section className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
          {[
            {
              label: isAr ? "دقة قياس QRS لايف" : "Live QRS MAE (IEC ≤12 ms)",
              value: "9.07 ms",
              sub: isAr ? "انخفاض -67.7% عن Stage 8 (28.07 ms)" : "-67.7% error vs Stage 8 (28.07 ms)",
              accent: "text-emerald-300",
            },
            {
              label: isAr ? "قوة التمييز (AUROC)" : "Overall External AUROC",
              value: "0.688",
              sub: isAr ? "+0.165 لايف (0.715 مستقل v3)" : "+0.165 vs Stage 8 (0.715 standalone)",
              accent: "text-rose-300",
            },
            {
              label: isAr ? "النوعية / القيمة التنبؤية" : "Live Specificity / PPV",
              value: "72.5% / 86.4%",
              sub: isAr ? "81.2% نوعية على صور المستشفى SSMCH" : "81.2% Spec on SSMCH hospital scans",
              accent: "text-sky-300",
            },
            {
              label: isAr ? "جودة المعايرة (Brier)" : "Calibration Brier Score",
              value: "0.227",
              sub: isAr ? "تحسّن -59% خطأ عن 0.553" : "-59.0% calibration error vs 0.553",
              accent: "text-emerald-300",
            },
            {
              label: isAr ? "اختبار قواعد الطوارئ" : "Deterministic Rules Suite",
              value: "40 / 40",
              sub: isAr ? "100% نجاح (Wellens, Brugada, De Winter...)" : "100% pass (Wellens, Brugada, De Winter...)",
              accent: "text-amber-300",
            },
            {
              label: isAr ? "الاستقرار والسرعة" : "Live HTTP 200 & Latency",
              value: "167 / 167",
              sub: isAr ? "0 Timeouts · 4.29s ONNX / 17.5s كامل" : "0 timeouts · 4.29s ONNX / 17.5s full",
              accent: "text-cyan-300",
            },
          ].map((kpi) => (
            <div
              key={kpi.label}
              className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 space-y-1"
            >
              <div className="text-[11px] font-bold text-slate-400">{kpi.label}</div>
              <div className={`text-2xl sm:text-3xl font-black ${kpi.accent}`}>{kpi.value}</div>
              <div className="text-[11px] text-slate-300">{kpi.sub}</div>
            </div>
          ))}
        </section>

        {/* Story & 4-Layer Architecture */}
        <section className="space-y-4 text-sm leading-relaxed text-slate-200">
          <h2 className="text-lg sm:text-xl font-black text-white">
            {isAr
              ? "1. ليه بنينا Code Blue v3؟ (من ورق الطوارئ الحقيقي إلى تشخيص منضبط)"
              : "1. Built for Real-World Bedside Reality: Four-Layer Hybrid Architecture"}
          </h2>
          <p>
            {isAr
              ? "معظم نماذج الذكاء الاصطناعي الأكاديمية لتخطيط القلب تُختبر على إشارات رقمية نظيفة (1D XML)، لكنها تتعثر فورًا في الطوارئ عندما يلتقط الطبيب صورة بالموبايل لورقة حرارية مثنية أو مائلة تحت إضاءة مستشفى أو مضغوطة عبر WhatsApp أو مصورة من شاشة مونيتور سوداء في العناية المركزة. لذلك صممنا Code Blue v3 كهندسة هجينة من 4 طبقات متكاملة:"
              : "Most academic ECG AI models are evaluated on pristine 1D digital waveforms—and break down in real emergency departments where clinicians photograph curled thermal paper under fluorescent lighting, compress images through messaging apps, shoot skewed desk angles, or capture glowing dark ICU bedside monitors. Code Blue v3 solves this with a four-layer hybrid architecture:"}
          </p>
          <div className="grid sm:grid-cols-2 gap-3">
            {[
              {
                t: isAr ? "الطبقة 1: التثبيت البصري الواقعي" : "Layer 1: Real-World Geometry & Lighting",
                d: isAr
                  ? "قلب تلقائي لشاشات المونيتور السوداء (dark_monitor_inverted)، فرد المنظور المايل 4-Corner Dewarping، تصحيح الصور المقلوبة 180° تلقائيًا، وتوجيه الليدز الجزئية (Limb / Precordial) مع حجب المناطق الغائبة."
                  : "Auto-inverts dark ICU monitor screens, rectifies skewed 4-corner paper perspective, corrects 180°-upside-down scans automatically, and routes partial-lead crops with absent-territory safety masking.",
              },
              {
                t: isAr ? "الطبقة 2: المحرك الموحّد Code Blue v3" : "Layer 2: Unified 4-Head INT8 ONNX Core",
                d: isAr
                  ? "شبكة ConvNeXt-Small واحدة (48.8 MB INT8 ONNX، زمن 4.29 ثانية على CPU) بـ 4 رؤوس مشتركة: 25 تشخيص (شاملة Brugada-HUCA)، قياس HR/QRS، كشف تبديل الأقطاب LA–RA، وكشف نوع الليدز."
                  : "Single 49.6M-param ConvNeXt-Small exported to 48.8 MB INT8 ONNX (4.29s on 4-thread CPU) with 4 shared heads: 25 diagnostic classes (incl. Brugada-HUCA), HR/QRS regression, LA–RA lead reversal, and lead-subset detection.",
              },
              {
                t: isAr ? "الطبقة 3: Active Grad-CAM وأولوية القياس" : "Layer 3: Active Grad-CAM & Precedence",
                d: isAr
                  ? "خريطة Grad-CAM تشخيصية تحسب تركيز الموديل على الـ 12 ليد وتحدد أعلى 3 ليدز وتكشف تركيز الهيدر الكاذب. مع أولوية قياس صارمة: هيدر الجهاز (OCR) > فيزياء الشبكة > المحرك العصبي."
                  : "Active 12-lead spatial Grad-CAM computes top-3 culprit leads and flags header-text shortcut artifacts (e.g., catching 48.6% header drift on noisy mobile photos). Enforces strict Printed OCR > Grid Physics > Neural precedence.",
              },
              {
                t: isAr ? "الطبقة 4: قواعد طوارئ حتمية (40/40)" : "Layer 4: Deterministic Emergency Rules (40/40)",
                d: isAr
                  ? "محرك قواعد إكلينيكي (ecgRules.ts + ecgCompositeRules.ts + ecgVitalsRules.ts) يطبّق Fridericia QTc وBogossian Wide-QRS وحماية Short-QT، واجتاز 40/40 اختبارًا (100%) بعد رصد وإصلاح حالة Wellens ذات ST المتعادل."
                  : "Deterministic TypeScript cardiology engine implementing Fridericia QTc, Bogossian wide-QRS, fail-closed Short-QT guards, and bilingual Inv/TTT cards—passing 40 / 40 (100%) critical emergency cases after fixing an isoelectric-ST Wellens edge case.",
              },
            ].map((item) => (
              <div key={item.t} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-1.5">
                <h3 className="text-sm font-extrabold text-rose-200">{item.t}</h3>
                <p className="text-xs leading-relaxed text-slate-300">{item.d}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Longitudinal Progression Table */}
        <section className="space-y-3">
          <h2 className="text-lg sm:text-xl font-black text-white">
            {isAr
              ? "2. مسار التطور اللايف على الـ 167 حالة الخارجية (صفر تسريب بيانات)"
              : "2. Longitudinal Live Benchmark Across 167 Independent External ECGs"}
          </h2>
          <p className="text-xs sm:text-sm text-slate-300">
            {isAr
              ? "تم استبعاد كل الـ 11 حالة المتقاطعة من PTB-XL قبل التكيف مع الصور الحقيقية (Phase 4B)، واختبار كل الـ 167 صورة من 3 مصادر مستقلة مباشرة ضد السيرفر اللايف."
              : "All 11 overlapping PTB-XL test IDs were strictly removed prior to Phase 4B real-photo adaptation. All 167 real ECGs across 3 independent cohorts were evaluated end-to-end against live Cloud Run."}
          </p>
          <div className="overflow-x-auto rounded-2xl border border-white/10">
            <table className="w-full text-xs sm:text-sm text-left border-collapse">
              <thead>
                <tr className="bg-rose-950/70 text-rose-100 border-b border-white/10">
                  <th className="p-3 font-extrabold">{isAr ? "المعيار (167 حالة)" : "Metric (n = 167 External)"}</th>
                  <th className="p-3 font-bold">Stage 7 (4 vCPU)</th>
                  <th className="p-3 font-bold">Stage 8 (00014-sxs)</th>
                  <th className="p-3 font-bold">v3 Standalone INT8</th>
                  <th className="p-3 font-extrabold text-emerald-300">Code Blue v3 LIVE</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10 text-slate-200">
                <tr>
                  <td className="p-3 font-bold">HTTP 200 / Valid</td>
                  <td className="p-3">150/167 (17 TO)</td>
                  <td className="p-3">167/167 (163)</td>
                  <td className="p-3">167/167 (offline)</td>
                  <td className="p-3 font-bold text-emerald-300">167/167 (165 valid)</td>
                </tr>
                <tr className="bg-white/[0.02]">
                  <td className="p-3 font-bold">Overall AUROC</td>
                  <td className="p-3">~0.52</td>
                  <td className="p-3">0.523</td>
                  <td className="p-3 font-bold">0.715</td>
                  <td className="p-3 font-bold text-emerald-300">0.688 (+0.165)</td>
                </tr>
                <tr>
                  <td className="p-3 font-bold">Brier Score</td>
                  <td className="p-3">&gt;0.55</td>
                  <td className="p-3">0.553</td>
                  <td className="p-3 font-bold">0.219</td>
                  <td className="p-3 font-bold text-emerald-300">0.227 (-59%)</td>
                </tr>
                <tr className="bg-white/[0.02]">
                  <td className="p-3 font-bold">Specificity (95% CI)</td>
                  <td className="p-3">51.4%</td>
                  <td className="p-3">69.2%</td>
                  <td className="p-3">72.5%</td>
                  <td className="p-3 font-bold text-emerald-300">72.5% (58.1–85.7%)</td>
                </tr>
                <tr>
                  <td className="p-3 font-bold">Sensitivity (95% CI)</td>
                  <td className="p-3">~54%</td>
                  <td className="p-3">54.0%</td>
                  <td className="p-3">56.7%</td>
                  <td className="p-3 font-bold text-emerald-300">56.0% (47.0–64.7%)</td>
                </tr>
                <tr className="bg-white/[0.02]">
                  <td className="p-3 font-bold">PPV / Balanced Acc</td>
                  <td className="p-3">~80% / ~53%</td>
                  <td className="p-3">84.8% / 61.6%</td>
                  <td className="p-3">86.7% / 64.6%</td>
                  <td className="p-3 font-bold text-emerald-300">86.4% / 64.2%</td>
                </tr>
                <tr>
                  <td className="p-3 font-bold">QRS MAE (IEC ≤12 ms)</td>
                  <td className="p-3">28.79 ms bias</td>
                  <td className="p-3">28.07 ms</td>
                  <td className="p-3">13.80 ms</td>
                  <td className="p-3 font-bold text-emerald-300">9.07 ms (-67.7%)</td>
                </tr>
                <tr className="bg-white/[0.02]">
                  <td className="p-3 font-bold">HR MAE</td>
                  <td className="p-3">-9.22 bpm bias</td>
                  <td className="p-3">13.01 bpm</td>
                  <td className="p-3">11.01 bpm</td>
                  <td className="p-3 font-bold text-emerald-300">12.26 bpm</td>
                </tr>
                <tr>
                  <td className="p-3 font-bold">Median / P95 Latency</td>
                  <td className="p-3">43.7s / TO</td>
                  <td className="p-3">21.0s / 34.6s</td>
                  <td className="p-3 font-bold">4.29s (pure AI)</td>
                  <td className="p-3 font-bold text-emerald-300">17.51s / 26.78s</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* Per-Cohort External Breakdown */}
        <section className="space-y-3">
          <h2 className="text-lg sm:text-xl font-black text-white">
            {isAr
              ? "3. تفصيل الأداء اللايف حسب كل مركز خارجي (2,000-Bootstrap 95% CI)"
              : "3. Per-Cohort Live External Validation Breakdown (2,000-Bootstrap 95% CI)"}
          </h2>
          <div className="overflow-x-auto rounded-2xl border border-white/10">
            <table className="w-full text-xs sm:text-sm text-left border-collapse">
              <thead>
                <tr className="bg-slate-900 text-slate-200 border-b border-white/10">
                  <th className="p-3 font-extrabold">{isAr ? "المجموعة الخارجية" : "External Cohort"}</th>
                  <th className="p-3">Valid / Total</th>
                  <th className="p-3">Sens (95% CI)</th>
                  <th className="p-3">Spec (95% CI)</th>
                  <th className="p-3">PPV</th>
                  <th className="p-3">BalAcc</th>
                  <th className="p-3">AUROC</th>
                  <th className="p-3">Brier</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10 text-slate-200">
                <tr>
                  <td className="p-3 font-bold">SSMCH Hospital Scans</td>
                  <td className="p-3">117 / 117</td>
                  <td className="p-3">36.5% (26.4–46.8%)</td>
                  <td className="p-3 font-bold text-emerald-300">81.2% (66.7–93.9%)</td>
                  <td className="p-3">83.8%</td>
                  <td className="p-3">58.9%</td>
                  <td className="p-3 font-bold">0.676</td>
                  <td className="p-3">0.264</td>
                </tr>
                <tr className="bg-white/[0.02]">
                  <td className="p-3 font-bold">PTB-XL Phone Photos</td>
                  <td className="p-3">40 / 40</td>
                  <td className="p-3 font-bold text-emerald-300">100.0% (100–100%)</td>
                  <td className="p-3">37.5% (0.0–75.0%)</td>
                  <td className="p-3 font-bold">86.5%</td>
                  <td className="p-3 font-bold text-emerald-300">68.8%</td>
                  <td className="p-3 font-bold">0.641</td>
                  <td className="p-3">0.145</td>
                </tr>
                <tr>
                  <td className="p-3 font-bold">PM-ECG-ID Real Prints</td>
                  <td className="p-3">8 / 10</td>
                  <td className="p-3 font-bold">87.5% (62.5–100%)</td>
                  <td className="p-3 text-slate-400">N/A (all abn)</td>
                  <td className="p-3 font-bold text-emerald-300">100.0%</td>
                  <td className="p-3 text-slate-400">N/A</td>
                  <td className="p-3 text-slate-400">N/A</td>
                  <td className="p-3 font-bold">0.099</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* Training Transparency & Limitations */}
        <section className="grid md:grid-cols-2 gap-4 text-xs sm:text-sm leading-relaxed text-slate-200">
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 space-y-2">
            <h2 className="text-base font-black text-white">
              {isAr ? "4. شفافية التدريب والتحقق الداخلي" : "4. Training Data & Internal Validation (n = 1,139)"}
            </h2>
            <ul className="list-disc ps-5 space-y-1.5 text-slate-300">
              <li>
                {isAr
                  ? "القاعدة الأساسية: +22,000 رسم قلب إكلينيكي حقيقي (PTB-XL 21,799 + جميع الـ 363 مريضًا في PhysioNet Brugada-HUCA v2.0.0 منهم 162 بروجادة + 126 حالة أطفال)."
                  : "Core data: 22,000+ unique clinical ECGs (PTB-XL 21,799 + all 363 patients from PhysioNet Brugada-HUCA v2.0.0 incl. 162 Brugada-positive + 126 pediatric records)."}
              </li>
              <li>
                {isAr
                  ? "التحقق الداخلي متعدد البيئات (1,139 صورة): Macro-AUROC = 0.9503 (على 21 فئة)، دقة HR MAE = 2.67 bpm، دقة QRS MAE = 6.68 ms، وكشف تبديل الأقطاب AUROC = 0.9998."
                  : "Internal multi-domain validation (n=1,139): Macro-AUROC 0.9503 (21 classes), HR MAE 2.67 bpm, QRS MAE 6.68 ms, Lead-Reversal AUROC 0.9998, Lead-Subset accuracy 100.0%."}
              </li>
            </ul>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 space-y-2">
            <h2 className="text-base font-black text-white">
              {isAr ? "5. القيود الصريحة وخارطة الاعتماد المستقبلي" : "5. Honest Limitations & Clinical Accreditation Roadmap"}
            </h2>
            <ul className="list-disc ps-5 space-y-1.5 text-slate-300">
              <li>
                {isAr
                  ? "حساسية صور المستشفى SSMCH (36.5% مقابل نوعية 81.2%) تعكس تشديد العتبة لتقليل الإنذارات الكاذبة؛ التوسع القادم لـ MIMIC-IV-ECG (~800,000 تخطيط طوارئ) يستهدف رفع الحساسية فوق 80%."
                  : "SSMCH hospital sensitivity (36.5% at 81.2% Spec) reflects conservative thresholding against alarm fatigue; expanding to MIMIC-IV-ECG (~800,000 ED/ICU ECGs) targets >80% sensitivity at ≥85% specificity."}
              </li>
              <li>
                {isAr
                  ? "الاعتماد التنظيمي الفعلي (DECIDE-AI / FDA / CE-MDR) يتطلب دراسة إكلينيكية استباقية متعددة المراكز بموافقة لجنة أخلاقيات (IRB) ومراجعة أطباء قلب مستقلين ونظام جودة ISO 13485."
                  : "Formal regulatory approval (DECIDE-AI / FDA / CE-MDR) requires an IRB-approved prospective multi-center clinical study with blinded cardiologist adjudication and ISO 13485 QMS documentation."}
              </li>
            </ul>
          </div>
        </section>

        {/* Footer */}
        <footer className="border-t border-white/10 pt-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-[11px] text-slate-400">
          <span>Code Blue Bank Clinical AI Engineering · Updated December 10, 2026</span>
          <div className="flex items-center gap-3">
            <Link href="/privacy" className="text-rose-300 hover:underline">
              {isAr ? "الخصوصية وإخلاء المسؤولية" : "Privacy & Disclaimer"}
            </Link>
            <Link href="/contact" className="text-rose-300 hover:underline">
              {isAr ? "تواصل معنا" : "Contact"}
            </Link>
          </div>
        </footer>
      </div>
      </main>
    </>
  );
}
