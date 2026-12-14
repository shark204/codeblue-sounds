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
              <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-rose-400/35 bg-rose-500/15 px-3 py-1 text-[11px] font-bold text-rose-200 mb-2">
                <span>STARD-AI (2025)</span>
                <span>•</span>
                <span>TRIPOD+AI (2024)</span>
                <span>•</span>
                <span>IEC 60601-2-25</span>
                <span>•</span>
                <span>Release v5.1</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                {isAr
                  ? "تقرير التحقق العلمي والسريري — Code Blue v5.1"
                  : "Clinical AI Validation & Scientific Model Card — Code Blue v5.1"}
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 mt-1.5">
                {isAr
                  ? "هندسة هجينة متعددة المتخصصين (5 وحدات عصبية متخصصة + معايرة شبكية + Grad-CAM تشخيصي + محرك قواعد طوارئ حتمي · 37 كوداً تشخيصياً)"
                  : "Multi-Specialist Hybrid Architecture (5 Specialized Neural Modules + Grid Physics Calibration + Spatial Grad-CAM + Deterministic Emergency Rules · 37 Canonical Codes)"}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setIsAr((v) => !v)}
                className="rounded-xl border border-rose-400/35 bg-rose-500/15 px-3.5 py-2 text-xs font-bold text-rose-100 hover:bg-rose-500/25 transition cursor-pointer"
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
              ? "Code Blue v5.1 هو منصة تعليمية ودعم قرار سريري (Clinical Decision Support) تم تقييمها خارجياً وفق معايير STARD-AI (2025) وTRIPOD+AI (2024) وIEC 60601-2-25. التحليل البصري موجّه لتخطيط القلب القياسي 12-Lead للبالغين (مع دعم V4R وV7–V9 عبر القواعد الحتمية). هذا النظام ليس جهازاً طبياً معتمداً من FDA 510(k) أو CE-MDR ولا يجوز الاعتماد عليه كتشخيص منفرد بدلاً من الطبيب المختص. جميع الأرقام الواردة أدناه مقاسة مباشرة من اختبارات السيرفر الفعلي أو مجموعات تحقق خارجية مستقلة بصفر تسريب بيانات."
              : "Code Blue v5.1 is an educational and clinical decision-support (CDS) platform evaluated against STARD-AI (Nature Medicine, 2025), TRIPOD+AI (The BMJ, 2024), and IEC 60601-2-25 benchmarks. Visual inference is scoped to standard adult 12-lead ECGs (with V4R and V7–V9 supported via deterministic rules). It is NOT FDA 510(k) or CE-MDR cleared and must never replace independent physician interpretation. Every metric below is directly measured from live production audits or strictly held-out validation splits with zero data leakage."}
          </section>

          {/* Top 6 Live Verified KPIs */}
          <section className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
            {[
              {
                label: isAr ? "دقة قياس QRS (معيار IEC ≤12 ms)" : "Live QRS MAE (IEC ≤12 ms)",
                value: "9.07 ms",
                sub: isAr ? "انخفاض -67.7% في الخطأ مقارنة بالجيل السابق" : "-67.7% error vs prior generation (28.07 ms)",
                accent: "text-emerald-300",
              },
              {
                label: isAr ? "الإنذارات الخطرة الكاذبة على الطبيعي" : "False Critical/Urgent on Normal",
                value: "0 / 10",
                sub: isAr ? "0% إنذار CRITICAL أو URGENT كاذب على NSR" : "0% false CRITICAL/URGENT on live NSR audit",
                accent: "text-emerald-300",
              },
              {
                label: isAr ? "متخصص الطوارئ النادرة (التحقق الداخلي)" : "Rare-ER Specialist (Val AUROC)",
                value: "0.9964",
                sub: isAr ? "10 فئات طوارئ حرجة · 3/3 دقة مع الكروت السريرية" : "10 critical ER heads · 3/3 (100%) with clinical cards",
                accent: "text-rose-300",
              },
              {
                label: isAr ? "ثبات الإسكيميا الحادة (NSTEMI/ACS)" : "Acute Ischemia Primary Hold",
                value: "68% – 71%",
                sub: isAr ? "100% (6/6) على حزم CB2/CB3 · 22/31 إجمالاً" : "100% (6/6) on CB2/CB3 cohorts · 22/31 overall",
                accent: "text-sky-300",
              },
              {
                label: isAr ? "اختبار قواعد الطوارئ الحتمية" : "Deterministic Emergency Rules",
                value: "40 / 40",
                sub: isAr ? "100% اجتياز + 0/35 كروت فارغة لايف" : "100% pass · 0/35 blank cards on live audit",
                accent: "text-amber-300",
              },
              {
                label: isAr ? "جودة المعايرة واستقرار الخدمة" : "Calibration (Brier) & Uptime",
                value: "0.227 / 100%",
                sub: isAr ? "167/167 HTTP 200 · تحسّن -59% في المعايرة" : "167/167 HTTP 200 · -59% calibration error",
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

          {/* 5-Module Proprietary Hybrid Architecture (Generalized Names) */}
          <section className="space-y-4 text-sm leading-relaxed text-slate-200">
            <h2 className="text-lg sm:text-xl font-black text-white">
              {isAr
                ? "1. الهندسة الهجينة متعددة المتخصصين (Code Blue v5.1)"
                : "1. Multi-Specialist Hybrid Architecture (Code Blue v5.1)"}
            </h2>
            <p>
              {isAr
                ? "بدلاً من الاعتماد على نموذج واحد يتعثر أمام صور الموبايل الحقيقية أو التداخل بين أمراض القلب المتشابهة، يدمج Code Blue v5.1 خمس وحدات عصبية متخصصة مع فيزياء الشبكة المليمترية ومحرك قواعد قلبية حتمي، ويوحّد مخرجاتها في 37 كوداً تشخيصياً قياسياً:"
                : "Rather than relying on a single classifier that degrades on bedside smartphone photos or overlapping pathologies, Code Blue v5.1 fuses five specialized neural modules with millimeter-grid physics and deterministic cardiology rules, unified into 37 canonical diagnostic codes:"}
            </p>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {[
                {
                  t: isAr ? "الوحدة 1: محرك التشخيص الأساسي متعدد الفئات" : "Module 1: Core Multi-Label Diagnostic Engine",
                  d: isAr
                    ? "يحلل 25 فئة قلبية أساسية بالتوازي مع كشف تبديل الأقطاب (LA–RA)، قياس HR/QRS، وتحديد نوع الليدز المتاحة في الصورة."
                    : "Evaluates 25 core cardiac pathologies alongside automated LA–RA lead-reversal screening, HR/QRS estimation, and lead-subset detection.",
                },
                {
                  t: isAr ? "الوحدة 2: مصنّف المورفولوجيا واسع الطيف" : "Module 2: Broad-Spectrum Morphology Classifier",
                  d: isAr
                    ? "وحدة تحقق ثانية تغطي 26 مخرجاً مورفولوجياً لتعزيز التوافق بين التشخيصات وتقليل التذبذب على صور الورق الحراري."
                    : "Independent 26-output secondary verification core strengthening cross-model concordance and stability on thermal paper scans.",
                },
                {
                  t: isAr ? "الوحدة 3: متخصص النظم والتوصيل القلبي" : "Module 3: Rhythm & Conduction Specialist",
                  d: isAr
                    ? "مُدرّب على أكثر من 45,000 تخطيط لتمييز 18 اضطراب نظم وإحصار أذيني بطيني (AFib، Flutter، SVT، Pacemaker، Mobitz، CHB، WPW)."
                    : "Trained on 45,000+ multi-center ECGs across 18 arrhythmia and AV-conduction classes (AFib, Flutter, SVT, Pacemaker, Mobitz, CHB, WPW).",
                },
                {
                  t: isAr ? "الوحدة 4: متخصص الجلطات الحادة والمتشابهات" : "Module 4: Acute Coronary & ST-Mimic Specialist",
                  d: isAr
                    ? "يفصل بين الجلطات الحادة حسب المنطقة التشريحية (Anterior/Inferior/Lateral/Posterior STEMI وNSTEMI) ومتشابهاتها مثل LVH Strain وLBBB وRBBB."
                    : "Separates territory-specific acute coronary syndromes (Anterior/Inferior/Lateral/Posterior STEMI & NSTEMI) from mimics such as LVH strain, LBBB, and RBBB.",
                },
                {
                  t: isAr ? "الوحدة 5: متخصص الطوارئ النادرة والقنوات الأيونية" : "Module 5: Rare Emergency & Channelopathy Specialist",
                  d: isAr
                    ? "وحدة عالية الدقة مخصّصة لأنماط الموت القلبي المفاجئ والطوارئ النادرة: Brugada Type 1 وde Winter وWellens وHyperkalemia وAcute Pericarditis وVT."
                    : "High-acuity specialist targeting rare sudden-cardiac-death and ED patterns: Brugada Type 1, de Winter, Wellens, Hyperkalemia, Acute Pericarditis, and VT.",
                },
                {
                  t: isAr ? "الطبقة الحتمية: فيزياء الشبكة + Grad-CAM + الكروت السريرية" : "Safety Layer: Grid Physics, Grad-CAM & Clinical Cards",
                  d: isAr
                    ? "تطبق أولوية قياس صارمة (OCR الجهاز > فيزياء الشبكة > التقدير العصبي)، وتعرض خريطة تركيز Grad-CAM، وتدمج السياق السريري (ألم الصدر، DKA/K+، الألم الجنبي، نافذة خلو الألم)."
                    : "Enforces strict Printed OCR > Grid Physics > Neural precedence, exposes 12-lead spatial Grad-CAM focus, and integrates bedside clinical cards (chest pain, DKA/K+, pleuritic pain, pain-free window).",
                },
              ].map((item) => (
                <div key={item.t} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-1.5">
                  <h3 className="text-sm font-extrabold text-rose-200">{item.t}</h3>
                  <p className="text-xs leading-relaxed text-slate-300">{item.d}</p>
                </div>
              ))}
            </div>
          </section>

          {/* v5.1 Live Clinical Audit Table (Dec 13, 2026) */}
          <section className="space-y-3">
            <h2 className="text-lg sm:text-xl font-black text-white">
              {isAr
                ? "2. نتائج التدقيق السريري اللايف للنسخة v5.1 (ديسمبر 2026)"
                : "2. Live Production Clinical Audit — Release v5.1 (December 2026)"}
            </h2>
            <p className="text-xs sm:text-sm text-slate-300">
              {isAr
                ? "تم اختبار النسخة اللايف end-to-end عبر المتصفح على ثلاث حزم سريرية منفصلة (حالات طوارئ نادرة، 31 حالة إسكيميا حادة، و10 حالات نظم طبيعي) مع مقارنة وضع القراءة العميانية مقابل وضع السياق السريري."
                : "End-to-end browser production audits were executed across three independent clinical suites (rare ED emergencies, 31 acute ischemia ECGs, and 10 normal sinus rhythm controls), contrasting blind ECG-only inference against bedside clinical-context cards."}
            </p>
            <div className="overflow-x-auto rounded-2xl border border-white/10">
              <table className="w-full text-xs sm:text-sm text-left border-collapse">
                <thead>
                  <tr className="bg-rose-950/70 text-rose-100 border-b border-white/10">
                    <th className="p-3 font-extrabold">{isAr ? "محور الاختبار السريري" : "Live Audit Suite"}</th>
                    <th className="p-3 font-bold">{isAr ? "النتيجة قبل التحديث (v5)" : "Prior Build (v5)"}</th>
                    <th className="p-3 font-extrabold text-emerald-300">{isAr ? "النتيجة الحالية (v5.1)" : "Current Live (v5.1)"}</th>
                    <th className="p-3 font-bold">{isAr ? "ملاحظة علمية" : "Clinical Note"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10 text-slate-200">
                  <tr>
                    <td className="p-3 font-bold">{isAr ? "الإسكيميا الحادة (CB2 + CB3)" : "Acute Ischemia (CB2 + CB3, n=6)"}</td>
                    <td className="p-3">3 / 6 (50%)</td>
                    <td className="p-3 font-bold text-emerald-300">6 / 6 (100%)</td>
                    <td className="p-3 text-slate-300">{isAr ? "جميع الحالات ثبتت NSTEMI على الكارت الأول" : "All 6 held primary NSTEMI (URGENT)"}</td>
                  </tr>
                  <tr className="bg-white/[0.02]">
                    <td className="p-3 font-bold">{isAr ? "مجموعة الإسكيميا الموسعة (31 حالة)" : "Expanded Ischemia Suite (n=31)"}</td>
                    <td className="p-3">17 / 31 (55%)</td>
                    <td className="p-3 font-bold text-emerald-300">21 / 31 (68%) · 22/31 ACS</td>
                    <td className="p-3 text-slate-300">{isAr ? "تشمل Wellens؛ المتبقي غالباً مع AFib أو جودة منخفضة" : "22/31 incl. Wellens; remainder mostly co-occurring AFib/LVH"}</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-bold">{isAr ? "الطوارئ النادرة مع الكروت السريرية" : "Rare-ER with Bedside Cards (n=3)"}</td>
                    <td className="p-3">2 / 3 (67%)</td>
                    <td className="p-3 font-bold text-emerald-300">3 / 3 (100%)</td>
                    <td className="p-3 text-slate-300">{isAr ? "Hyperkalemia (dka)، Pericarditis (pleuritic)، Wellens (pain-free)" : "Hyperkalemia (DKA), Pericarditis (pleuritic), Wellens (pain-free)"}</td>
                  </tr>
                  <tr className="bg-white/[0.02]">
                    <td className="p-3 font-bold">{isAr ? "الطوارئ النادرة (قراءة عميانية فقط)" : "Rare-ER Blind Photos Only (n=6)"}</td>
                    <td className="p-3">1 / 6 (17%)</td>
                    <td className="p-3 font-bold text-sky-300">2 / 6 exact · 3 / 6 urgent+</td>
                    <td className="p-3 text-slate-300">{isAr ? "VT وWellens طابقتا عميانياً؛ فجوة صور في Brugada/de Winter" : "VT & Wellens exact blind; photo domain gap remains in Brugada/de Winter"}</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-bold">{isAr ? "ضبط الإنذارات الكاذبة على الطبيعي" : "Normal Sinus Controls (n=10)"}</td>
                    <td className="p-3">—</td>
                    <td className="p-3 font-bold text-emerald-300">0 / 10 CRITICAL · 0 / 10 URGENT</td>
                    <td className="p-3 text-slate-300">{isAr ? "4 حالات أخذت تصنيف ABNORMAL خفيف (BER / Brady / RBBB)" : "0 false alarms; 4/10 mild ABNORMAL (BER, Bradycardia, RBBB)"}</td>
                  </tr>
                  <tr className="bg-white/[0.02]">
                    <td className="p-3 font-bold">{isAr ? "النظم والتوصيل (AFib / Pacemaker / كروت فارغة)" : "Rhythm & Render Stability (n=35)"}</td>
                    <td className="p-3">AFib 2/6 · Pace 1/6 · 3 blank</td>
                    <td className="p-3 font-bold text-emerald-300">AFib 5/6 · Pace 4/6 · 0 blank</td>
                    <td className="p-3 text-slate-300">{isAr ? "صفر كروت فارغة وصفر تعارض عمياني" : "0/35 blank cards · 0/32 blind badge mismatches"}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* Rare-ER Specialist Held-Out Validation Table */}
          <section className="space-y-3">
            <h2 className="text-lg sm:text-xl font-black text-white">
              {isAr
                ? "3. أداء وحدة الطوارئ النادرة على التحقق الداخلي المستقل (Mean AUROC = 0.9964)"
                : "3. Rare Emergency & Channelopathy Specialist — Held-Out Validation (Mean AUROC = 0.9964)"}
            </h2>
            <div className="overflow-x-auto rounded-2xl border border-white/10">
              <table className="w-full text-xs sm:text-sm text-left border-collapse">
                <thead>
                  <tr className="bg-slate-900 text-slate-200 border-b border-white/10">
                    <th className="p-3 font-extrabold">{isAr ? "الفئة السريرية" : "Clinical Head"}</th>
                    <th className="p-3">Val AUROC</th>
                    <th className="p-3">{isAr ? "الحساسية (Sens)" : "Sensitivity"}</th>
                    <th className="p-3">{isAr ? "معدل الإيجابية الكاذبة (FPR)" : "False Positive Rate"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10 text-slate-200">
                  {[
                    ["Brugada Type 1", "0.9995", "98.5%", "0.00%"],
                    ["de Winter T-Waves", "1.0000", "100.0%", "0.00%"],
                    ["Hyperkalemia", "1.0000", "100.0%", "0.04%"],
                    ["Acute Pericarditis", "1.0000", "100.0%", "0.04%"],
                    ["Ventricular Tachycardia (VT)", "0.9997", "97.2%", "0.18%"],
                    ["Wellens Syndrome", "1.0000", "99.2%", "0.00%"],
                    ["Posterior STEMI", "0.9874", "36.4% (calibrated)", "0.13%"],
                    ["Sinus Bradycardia", "0.9986", "96.7%", "0.85%"],
                    ["PVC Ectopy", "0.9915", "91.9%", "1.86%"],
                  ].map(([name, auroc, sens, fpr], idx) => (
                    <tr key={name} className={idx % 2 === 1 ? "bg-white/[0.02]" : ""}>
                      <td className="p-3 font-bold">{name}</td>
                      <td className="p-3 font-bold text-emerald-300">{auroc}</td>
                      <td className="p-3">{sens}</td>
                      <td className="p-3 text-slate-300">{fpr}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Per-Cohort External STARD-AI Breakdown */}
          <section className="space-y-3">
            <h2 className="text-lg sm:text-xl font-black text-white">
              {isAr
                ? "4. التحقق الخارجي متعدد المراكز (n = 167، 2,000-Bootstrap 95% CI)"
                : "4. External Multi-Center Real-Photo Validation (n = 167, 2,000-Bootstrap 95% CI)"}
            </h2>
            <p className="text-xs sm:text-sm text-slate-300">
              {isAr
                ? "تم استبعاد جميع الحالات المتقاطعة مسبقاً واختبار 167 صورة تخطيط قلب حقيقية من 3 مصادر خارجية مستقلة (مسح مستشفى، صور هاتف، مطبوعات سريرية)."
                : "All overlapping record IDs were strictly excluded prior to evaluation across 167 real-world ECG images from three independent external cohorts (hospital scans, mobile phone photos, and clinical printouts)."}
            </p>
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

          {/* Training Transparency & Honest Limitations */}
          <section className="grid md:grid-cols-2 gap-4 text-xs sm:text-sm leading-relaxed text-slate-200">
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 space-y-2">
              <h2 className="text-base font-black text-white">
                {isAr ? "5. قواعد التدريب ونطاق التغطية السريرية" : "5. Training Data & Clinical Coverage"}
              </h2>
              <ul className="list-disc ps-5 space-y-1.5 text-slate-300">
                <li>
                  {isAr
                    ? "تم التدريب على أكثر من 67,000 تخطيط قلب سريري متعدد المراكز من قواعد بيانات مفتوحة مرخّصة للاستخدام التجاري (PTB-XL، Chapman-Shaoxing-Ningbo 45k، PhysioNet Challenge 2021، MIT-BIH، وMIMIC-IV-ECG) مع محاكاة ضوضاء الورق الحراري وتصوير الهاتف."
                    : "Trained across 67,000+ multi-center clinical ECGs from open commercial-use datasets (PTB-XL, Chapman-Shaoxing-Ningbo 45k, PhysioNet Challenge 2021, MIT-BIH, and MIMIC-IV-ECG) augmented with thermal-paper curvature, lighting glare, and mobile-camera noise."}
                </li>
                <li>
                  {isAr
                    ? "يغطي 37 كوداً تشخيصياً: الجلطات الحادة (STEMI/NSTEMI/Posterior)، اضطرابات النظم (AFib/Flutter/SVT/VT/PVC)، إحصار التوصيل (AV Blocks/RBBB/LBBB/LAFB/WPW/Pacemaker)، التضخم (LVH/RVH)، والطوارئ النادرة."
                    : "Covers 37 canonical diagnostic codes: acute coronary syndromes (STEMI/NSTEMI/Posterior), arrhythmias (AFib/Flutter/SVT/VT/PVC), conduction blocks (AV blocks/RBBB/LBBB/LAFB/WPW/Pacemaker), hypertrophy (LVH/RVH), and rare emergencies."}
                </li>
              </ul>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 space-y-2">
              <h2 className="text-base font-black text-white">
                {isAr ? "6. القيود الصريحة وخارطة التطوير المستقبلي" : "6. Honest Limitations & Accreditation Roadmap"}
              </h2>
              <ul className="list-disc ps-5 space-y-1.5 text-slate-300">
                <li>
                  {isAr
                    ? "فجوة الصور الفوتوغرافية في الطوارئ النادرة: الأنماط فائقة الندرة (مثل Brugada Type 1 وde Winter وHyperkalemia) تحقق دقة عالية جداً على الموجات القياسية ومع الكروت السريرية، لكنها لا تزال أضعف في الصور العميانية بدون سياق سريري."
                    : "Rare-ER blind-photo domain gap: ultra-rare patterns (Brugada Type 1, de Winter, Hyperkalemia) achieve high accuracy on standard waveforms and with bedside cards, but remain harder from blind smartphone photos alone."}
                </li>
                <li>
                  {isAr
                    ? "تزاحم الإسكيميا مع اضطرابات النظم: في بعض الصور منخفضة الدقة التي يجتمع فيها AFib أو LVH مع NSTEMI، قد يتقدم اضطراب النظم على الإسكيميا في الترتيب الأول."
                    : "Co-occurring pathology ranking: on low-resolution scans where AFib or LVH co-occurs with NSTEMI, rhythm or hypertrophy findings can occasionally outrank ischemia on Card #1."}
                </li>
                <li>
                  {isAr
                    ? "الاعتماد التنظيمي الطبي (FDA / CE-MDR / DECIDE-AI) يتطلب دراسة إكلينيكية استباقية متعددة المراكز بموافقة لجنة أخلاقيات (IRB) ومراجعة أطباء قلب مستقلين."
                    : "Formal medical-device clearance (FDA / CE-MDR / DECIDE-AI) requires an IRB-approved prospective multi-center study with blinded cardiologist adjudication and ISO 13485 QMS."}
                </li>
              </ul>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 space-y-3">
              <h2 className="text-base font-black text-white">
                {isAr
                  ? "7. إسناد قواعد البيانات والتراخيص المفتوحة (Dataset Attributions)"
                  : "7. Dataset Attributions &amp; Open-Data Licenses"}
              </h2>
              <p className="text-xs text-slate-300 leading-relaxed">
                {isAr
                  ? "وفقاً لشروط تراخيص CC BY 4.0 وODC-By 1.0 وODbL 1.0، نُقر بإسناد قواعد البيانات المفتوحة المستخدمة في التدريب والمعايرة والتقييم (بدون أي اعتماد رسمي ضمني من مؤلفيها):"
                  : "In accordance with CC BY 4.0, ODC-By 1.0, and ODbL 1.0 attribution requirements, the following open-access de-identified ECG datasets were used for model training, calibration, and benchmarking (no endorsement implied):"}
              </p>
              <div className="grid gap-2 sm:grid-cols-2 text-xs text-slate-300">
                <div className="rounded-xl border border-white/10 bg-slate-950/60 p-3 space-y-1">
                  <div className="font-bold text-white">PTB-XL v1.0.3 (21,799 ECGs)</div>
                  <div className="text-[11px] text-slate-400">Wagner P, Strodthoff N, et al. · PhysioNet (2022)</div>
                  <div className="flex flex-wrap gap-2 text-[11px]">
                    <a href="https://doi.org/10.13026/kfzx-aw45" target="_blank" rel="noopener noreferrer" className="text-rose-300 underline">DOI: 10.13026/kfzx-aw45</a>
                    <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer" className="text-emerald-300 underline">CC BY 4.0</a>
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-slate-950/60 p-3 space-y-1">
                  <div className="font-bold text-white">Chapman–Shaoxing–Ningbo (45,152 ECGs)</div>
                  <div className="text-[11px] text-slate-400">Zheng J, Chu H, et al. · PhysioNet (2022)</div>
                  <div className="flex flex-wrap gap-2 text-[11px]">
                    <a href="https://doi.org/10.13026/wgex-er52" target="_blank" rel="noopener noreferrer" className="text-rose-300 underline">DOI: 10.13026/wgex-er52</a>
                    <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer" className="text-emerald-300 underline">CC BY 4.0</a>
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-slate-950/60 p-3 space-y-1">
                  <div className="font-bold text-white">PhysioNet / CinC Challenge 2021</div>
                  <div className="text-[11px] text-slate-400">Reyna MA, Sadr N, et al. (CPSC / Georgia / INCART / PTB)</div>
                  <div className="flex flex-wrap gap-2 text-[11px]">
                    <a href="https://physionet.org/content/challenge-2021/1.0.3/" target="_blank" rel="noopener noreferrer" className="text-rose-300 underline">PhysioNet 2021</a>
                    <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer" className="text-emerald-300 underline">CC BY 4.0</a>
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-slate-950/60 p-3 space-y-1">
                  <div className="font-bold text-white">MIT-BIH Arrhythmia &amp; SVDB</div>
                  <div className="text-[11px] text-slate-400">Moody GB, Mark RG · PhysioNet (Single-Lead)</div>
                  <div className="flex flex-wrap gap-2 text-[11px]">
                    <a href="https://physionet.org/content/mitdb/1.0.0/" target="_blank" rel="noopener noreferrer" className="text-rose-300 underline">PhysioNet MIT-BIH</a>
                    <a href="https://opendatacommons.org/licenses/by/1-0/" target="_blank" rel="noopener noreferrer" className="text-emerald-300 underline">ODC-By 1.0</a>
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-slate-950/60 p-3 space-y-1 sm:col-span-2">
                  <div className="font-bold text-white">MIMIC-IV-ECG Matched Subset v1.0</div>
                  <div className="text-[11px] text-slate-400">Gow B, Pollard T, Nathanson LA, et al. · PhysioNet (2023)</div>
                  <div className="flex flex-wrap gap-2 text-[11px]">
                    <a href="https://physionet.org/content/mimic-iv-ecg/1.0/" target="_blank" rel="noopener noreferrer" className="text-rose-300 underline">PhysioNet MIMIC-IV-ECG</a>
                    <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener noreferrer" className="text-emerald-300 underline">ODbL 1.0</a>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Footer */}
          <footer className="border-t border-white/10 pt-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-[11px] text-slate-400">
            <span data-build-sha={(process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA || "local").slice(0, 7)}>
              Code Blue Bank Clinical AI Engineering · Updated December 13, 2026
              {process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA
                ? ` · build ${process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA.slice(0, 7)}`
                : ""}
            </span>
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
