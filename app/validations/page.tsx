"use client";

import React, { useState } from "react";
import Link from "next/link";
import ThemeRainControls from "@/components/ThemeRainControls";
import { useUIStore } from "@/stores/uiStore";
import { useLanguageStore } from "@/stores/languageStore";
import {
  ArrowLeft,
  ArrowRight,
  Languages,
  ScanLine,
  Activity,
  Cpu,
  Eye,
  FlaskConical,
  Wrench,
  ShieldCheck,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  Layers,
  Zap,
} from "lucide-react";

type ChapterId =
  | "pipeline_scale"
  | "measurements"
  | "models_taxonomy"
  | "modes_explainability"
  | "benchmarks"
  | "engineering_story"
  | "governance";

export default function ValidationsPage() {
  const locale = useLanguageStore((s) => s.locale);
  const toggleLocale = useLanguageStore((s) => s.toggleLocale);
  const isAr = locale === "ar";
  const isLight = useUIStore((s) => s.theme === "light");
  const [activeChapter, setActiveChapter] = useState<ChapterId>("pipeline_scale");

  const chapters: {
    id: ChapterId;
    num: string;
    labelAr: string;
    labelEn: string;
    subAr: string;
    subEn: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    {
      id: "pipeline_scale",
      num: "01",
      labelAr: "القراءة والمقاييس والليدات",
      labelEn: "Ingestion, Scale & Leads",
      subAr: "OCR + مربع المعايرة + تمييز المسارات",
      subEn: "OCR, Calibration Pulse & Lead ID",
      icon: ScanLine,
    },
    {
      id: "measurements",
      num: "02",
      labelAr: "القياسات والتماسك الموجي",
      labelEn: "Measurements & Physics",
      subAr: "استنباط الأرقام والمربعات ووظائف الإشارة",
      subEn: "Intervals, Axis & Waveform Coherence",
      icon: Activity,
    },
    {
      id: "models_taxonomy",
      num: "03",
      labelAr: "معمارية النماذج والتشخيصات",
      labelEn: "Models & Taxonomy",
      subAr: "9 نماذج متخصصة + 100+ تشخيص موحد",
      subEn: "9 Specialist Models · 100+ Diagnoses",
      icon: Cpu,
    },
    {
      id: "modes_explainability",
      num: "04",
      labelAr: "أوضاع التشغيل و Grad-CAM",
      labelEn: "Modes & Explainability",
      subAr: "وضع الطوارئ السريع vs السريري + الخرائط الحرارية",
      subEn: "Emergency ER Fast-Path vs. Clinical + Grad-CAM",
      icon: Eye,
    },
    {
      id: "benchmarks",
      num: "05",
      labelAr: "التحقق الخارجي والأرقام الموثقة",
      labelEn: "Global Benchmarks",
      subAr: "167 حقيقي + 1,114 عبر قارتين + 2,065 اختبار",
      subEn: "167 Real-World · 1,114 External · 2,065 Held-Out",
      icon: FlaskConical,
    },
    {
      id: "engineering_story",
      num: "06",
      labelAr: "قصة التطوير والمشاكل وحلولها",
      labelEn: "Engineering Chronicle",
      subAr: "كل عطل حقيقي اكتشفناه وإزاي حليناه من الجذر",
      subEn: "Real Failures Caught & Root-Cause Fixes",
      icon: Wrench,
    },
    {
      id: "governance",
      num: "07",
      labelAr: "الحوكمة والتراخيص وبطاقة النموذج",
      labelEn: "Governance & Model Card",
      subAr: "0% تسريب + التراخيص + الحدود + الخصوصية",
      subEn: "Zero Leakage · Licenses · Boundaries · Privacy",
      icon: ShieldCheck,
    },
  ];

  const activeIdx = chapters.findIndex((c) => c.id === activeChapter);
  const prevChapter = activeIdx > 0 ? chapters[activeIdx - 1] : null;
  const nextChapter = activeIdx < chapters.length - 1 ? chapters[activeIdx + 1] : null;

  const surfaceCard = isLight
    ? "border-slate-300/80 bg-slate-50/90 text-slate-800"
    : "border-slate-800 bg-slate-900/40 text-slate-300";

  const subtleBox = isLight
    ? "border-slate-200 bg-white/80 text-slate-700"
    : "border-slate-800/80 bg-slate-950/45 text-slate-300";

  const headingText = isLight ? "text-slate-900" : "text-slate-100";
  const bodyText = isLight ? "text-slate-700" : "text-slate-300";
  const mutedText = isLight ? "text-slate-500" : "text-slate-400";

  const jumpTo = (id: ChapterId) => {
    setActiveChapter(id);
    if (typeof window !== "undefined") {
      const el = document.getElementById("validation-top-anchor");
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <div
      dir="ltr"
      style={{
        scrollbarWidth: "thin",
        scrollbarColor: isLight
          ? "rgba(190,18,60,0.45) transparent"
          : "rgba(244,63,94,0.5) transparent",
      }}
      className={`h-[100dvh] w-full overflow-y-scroll overflow-x-hidden bg-transparent selection:bg-[#881337] selection:text-white ${
        isLight ? "text-slate-800" : "text-slate-200"
      }`}
    >
      <div dir={isAr ? "rtl" : "ltr"} className="min-h-full w-full">
        {/* Sticky Top Bar */}
        <header
          className={`sticky top-0 z-30 border-b backdrop-blur-xl ${
            isLight
              ? "border-slate-200/90 bg-white/85"
              : "border-slate-800/90 bg-[#0b0e14]/85"
          }`}
        >
          <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
            <Link
              href="/"
              className={`inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-medium transition ${
                isLight
                  ? "border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200"
                  : "border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700 hover:text-white"
              }`}
            >
              <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
              <span>{isAr ? "العودة للمنصة" : "Back to Platform"}</span>
            </Link>

            <div className="hidden text-[11px] font-mono tracking-wider text-slate-500 md:block">
              CODE BLUE ECG ENGINE · SEQUENTIAL ARCHITECTURE &amp; VALIDATION DOSSIER
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={toggleLocale}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                  isLight
                    ? "border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200"
                    : "border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700 hover:text-white"
                }`}
              >
                <Languages className="h-3.5 w-3.5" />
                <span>{isAr ? "English" : "العربية"}</span>
              </button>
              <ThemeRainControls isAr={isAr} size="sm" />
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-3 py-6 sm:px-6 sm:py-8">
          <div
            id="validation-top-anchor"
            className={`rounded-3xl border p-5 sm:p-8 backdrop-blur-xl transition-colors ${
              isLight
                ? "bg-white/92 border-slate-300/80 shadow-xl"
                : "bg-[#0b0e14]/82 border-slate-800/85 shadow-2xl"
            }`}
          >
            {/* Hero Header */}
            <section
              className={`border-b pb-6 ${
                isLight ? "border-slate-200" : "border-slate-800"
              }`}
            >
              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-widest text-rose-500">
                <Sparkles className="h-3.5 w-3.5" />
                <span>
                  {isAr
                    ? "الملف الهندسي والسريري المتكامل · مراجعة ديسمبر 2026"
                    : "END-TO-END ENGINEERING & CLINICAL VALIDATION DOSSIER · DEC 2026"}
                </span>
              </div>

              <h1
                className={`mt-2 text-2xl font-bold tracking-tight sm:text-3xl ${headingText}`}
              >
                {isAr
                  ? "كيف يعمل محرك Code Blue ECG؟ من التقاط الصورة حتى القرار السريري الموثّق"
                  : "Inside Code Blue ECG: From Raw Smartphone Photo to Validated Clinical Decision"}
              </h1>

              <p className={`mt-3 max-w-4xl text-sm leading-relaxed ${mutedText}`}>
                {isAr
                  ? "بدلاً من تشتيت القارئ بين أرقام وجداول متفرقة، يوثّق هذا الملف الرحلة الكاملة بالترتيب المنطقي الفعلي الذي تمر به كل ورقة تخطيط قلب داخل المحرك: قراءة المقياس و OCR ومربع المعايرة، تمييز المسارات (Leads)، استنباط القياسات والفيزياء الموجية، تشغيل 9 نماذج ذكاء اصطناعي متخصصة لأكثر من 100 تشخيص، الفصل الصارم بين وضع الطوارئ والوضع السريري، ثم نتائج الاختبارات الحقيقية وقصة كل مشكلة هندسية واجهتنا وكيف حُلّت من جذورها."
                  : "Rather than scattering disconnected tables, this dossier walks sequentially through the exact pipeline every ECG tracing travels inside Code Blue: image ingestion, paper-scale OCR & calibration-pulse geometry, lead recognition, waveform physics & interval extraction, our 9-model specialist ensemble covering 100+ diagnoses, strict separation between Rapid-ER and Full Clinical modes, multi-continent blinded benchmarks, and the transparent engineering chronicle of every failure mode we caught and fixed."}
              </p>

              {/* Top-Level Verified Production Strip */}
              <div className="mt-5 grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
                {[
                  {
                    kAr: "AUROC (نظيف)",
                    kEn: "Clean AUROC",
                    v: "97.41%",
                    s: "Multi-machine 97.12%",
                    accent: "text-emerald-400",
                  },
                  {
                    kAr: "تصوير موبايل حقيقي",
                    kEn: "Real-Photo AUROC",
                    v: "95.28%",
                    s: "Rare ER 94.49%",
                    accent: "text-emerald-400",
                  },
                  {
                    kAr: "معايرة الثقة (ECE)",
                    kEn: "Calibration (ECE)",
                    v: "0.0053",
                    s: isAr ? "دقة احتمالية فائقة" : "Verified calibration",
                    accent: "text-sky-400",
                  },
                  {
                    kAr: "حساسية VF/VT",
                    kEn: "VF/VT Sensitivity",
                    v: "96.0%",
                    s: "AFib Spec 100% (0/100)",
                    accent: "text-rose-400",
                  },
                  {
                    kAr: "اختبار لايف (167 حالة)",
                    kEn: "Live 167 Benchmark",
                    v: "89.2%",
                    s: "Photo T3 94% · 0/36 FP",
                    accent: "text-amber-400",
                  },
                  {
                    kAr: "التحقق الخارجي",
                    kEn: "External Blinded",
                    v: "1,114",
                    s: "China + Brazil · 0% leak",
                    accent: "text-violet-400",
                  },
                ].map((m) => (
                  <div
                    key={m.kEn}
                    className={`rounded-xl border p-3 ${surfaceCard}`}
                  >
                    <div className={`text-[10px] font-medium ${mutedText}`}>
                      {isAr ? m.kAr : m.kEn}
                    </div>
                    <div className={`mt-1 font-mono text-lg font-bold ${m.accent}`}>
                      {m.v}
                    </div>
                    <div className={`mt-0.5 font-mono text-[10px] ${mutedText}`}>
                      {m.s}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Sequential Chapter Stepper Navigation */}
            <nav
              aria-label={isAr ? "فصول التوثيق المتسلسلة" : "Sequential Dossier Chapters"}
              className="mt-6 grid gap-2 sm:grid-cols-2 lg:grid-cols-4"
            >
              {chapters.map((ch) => {
                const Icon = ch.icon;
                const active = activeChapter === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    aria-current={active ? "step" : undefined}
                    onClick={() => jumpTo(ch.id)}
                    style={{
                      borderColor: active
                        ? isLight
                          ? "rgba(244, 63, 94, 0.75)"
                          : "rgba(244, 63, 94, 0.65)"
                        : isLight
                        ? "rgba(226, 232, 240, 1)"
                        : "rgba(30, 41, 59, 1)",
                    }}
                    className={`group flex items-start gap-3 rounded-xl border p-3 text-start transition cursor-pointer ${
                      active
                        ? isLight
                          ? "border-rose-500/70 bg-rose-50 text-rose-950 shadow-sm"
                          : "border-rose-500/60 bg-rose-500/12 text-white shadow-sm"
                        : isLight
                        ? "border-slate-200 bg-slate-50/70 text-slate-700 hover:border-slate-300 hover:bg-slate-100"
                        : "border-slate-800 bg-slate-900/35 text-slate-300 hover:border-slate-700 hover:bg-slate-900/70"
                    }`}
                  >
                    <div
                      className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border font-mono text-xs font-bold ${
                        active
                          ? "border-rose-500/60 bg-rose-500/20 text-rose-400"
                          : isLight
                          ? "border-slate-300 bg-white text-slate-500"
                          : "border-slate-700 bg-slate-950/60 text-slate-400"
                      }`}
                    >
                      {ch.num}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-xs font-semibold">
                        <Icon className="h-3.5 w-3.5 shrink-0 opacity-80" />
                        <span className="truncate">
                          {isAr ? ch.labelAr : ch.labelEn}
                        </span>
                      </div>
                      <div
                        className={`mt-0.5 truncate text-[10px] ${
                          active
                            ? isLight
                              ? "text-rose-800/80"
                              : "text-rose-200/80"
                            : mutedText
                        }`}
                      >
                        {isAr ? ch.subAr : ch.subEn}
                      </div>
                    </div>
                  </button>
                );
              })}
            </nav>

            {/* Chapter Content Container */}
            <div className="mt-8">
              {/* ============================================================ */}
              {/* CHAPTER 01: INGESTION, SCALE (OCR + CAL PULSE) & LEADS       */}
              {/* ============================================================ */}
              {activeChapter === "pipeline_scale" && (
                <article className="space-y-6">
                  <div className="space-y-2">
                    <div className="font-mono text-xs text-rose-400">
                      STAGE 01 · IMAGE INGESTION → PAPER SCALE → LEAD RECOGNITION
                    </div>
                    <h2 className={`text-xl font-bold sm:text-2xl ${headingText}`}>
                      {isAr
                        ? "المرحلة الأولى: كيف يفهم المحرك الصورة، ويقرأ المقياس (OCR + مربع المعايرة)، ويميّز الـ 12 مساراً؟"
                        : "Stage 01: Image Ingestion, Dual-Layer Scale Detection (OCR + Calibration Pulse) & Lead Recognition"}
                    </h2>
                    <p className={`text-sm leading-relaxed ${mutedText}`}>
                      {isAr
                        ? "أغلب أخطاء أنظمة تخطيط القلب التجارية لا تبدأ في الشبكة العصبية، بل قبلها: صورة ملتقطة بزاوية خاطئة، سرعة ورق 50 mm/s يُفترض خطأً أنها 25 mm/s، أو صورة مقصوصة لعدد محدود من المسارات يُعاملها النظام كأنها 12-Lead كاملة. لذلك بنينا 3 بوابات هندسية متتالية قبل دخول أي بكسل إلى نماذج التشخيص."
                        : "Most real-world ECG AI errors happen before a neural network ever runs: a portrait smartphone photo rotated 90°, a 50 mm/s tracing silently assumed to be 25 mm/s, or a cropped 3-lead photo forced into a 12-lead template. Code Blue runs three strict deterministic gates before diagnostic inference begins."}
                    </p>
                  </div>

                  {/* 1.1 Ingestion & EXIF */}
                  <div className={`rounded-2xl border p-5 space-y-3 ${surfaceCard}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className={`text-sm font-bold ${headingText}`}>
                        {isAr
                          ? "1.1 استيعاب الصيغ وبوابة الجودة وإصلاح اتجاه الكاميرا (EXIF Orientation)"
                          : "1.1 Multi-Format Ingestion, Quality Gate & EXIF Orientation Repair"}
                      </h3>
                      <span className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[10px] text-emerald-400">
                        {isAr ? "0 أعطال صيغ · دعم PDF و HEIC" : "Zero Format Crashes · PDF & HEIC"}
                      </span>
                    </div>
                    <p className={`text-xs leading-relaxed ${bodyText}`}>
                      {isAr
                        ? "يدعم المحرك جميع صيغ الصور الطبية والهواتف (JPG, PNG, WEBP, HEIC/HEIF عبر pillow-heif 1.9.0, BMP, TIFF, AVIF) بالإضافة إلى ملفات PDF متعددة الصفحات مع حماية ضد الملفات التالفة أو المشفرة (LOAD_TRUNCATED_IMAGES)، وبوابة جودة دنيا (160×80 بكسل) ترفض الصور غير الصالحة بدلاً من اختلاق تشخيص."
                        : "The ingestion pipeline accepts smartphone and hospital formats (JPG, PNG, WEBP, HEIC/HEIF via pillow-heif 1.9.0, BMP, TIFF, AVIF) plus multi-page PDFs with hardened encrypted/truncated-file guards and a 160×80 minimum quality gate that rejects unreadable images rather than hallucinating."}
                    </p>
                    <div className={`rounded-xl border p-3.5 text-xs leading-relaxed ${subtleBox}`}>
                      <strong className="text-amber-400">
                        {isAr ? "المشكلة التي اكتشفناها وحللناها: " : "Production Bug Caught & Solved: "}
                      </strong>
                      {isAr
                        ? "بعض هواتف آيفون وأندرويد تحفظ صورة الورقة أفقياً مع وسم EXIF=6 أو EXIF=8؛ وكان النظام القديم يطبق exif_transpose ثم يقلب الصورة 180 درجة خطأً بشرط up_bot >= 2، مما جعل موجات QRS مقلوبة. أصلحنا الجذر بالتقاط _raw_exif_ori قبل التحويل، وإعادة الدوران الدقيق (ROTATE_90 لـ EXIF=6 و ROTATE_270 لـ EXIF=8) وإلغاء القلب العشوائي تماماً."
                        : "Smartphones frequently store landscape ECG photos with EXIF=6 or EXIF=8 tags; an earlier heuristic applied exif_transpose and then triggered an erroneous 180° flip (up_bot >= 2). We fixed the root cause by capturing _raw_exif_ori prior to transpose, applying exact 90°/270° restoration, and removing the inverted flip."}
                    </div>
                  </div>

                  {/* 1.2 Dual-Layer Paper Speed & Voltage Gain */}
                  <div className={`rounded-2xl border p-5 space-y-4 ${surfaceCard}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className={`text-sm font-bold ${headingText}`}>
                        {isAr
                          ? "1.2 التعرف المزدوج على سرعة الورق (Paper Speed) ومقياس الجهد (Voltage Gain)"
                          : "1.2 Dual-Layer Paper Speed (25/50/12.5 mm/s) & Voltage Gain (5/10/20 mm/mV) Detection"}
                      </h3>
                      <span className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[10px] text-emerald-400">
                        {isAr ? "100% Gain مطبوع · 100% مربع معايرة" : "100% Printed Gain · 100% Cal-Pulse"}
                      </span>
                    </div>

                    <p className={`text-xs leading-relaxed ${bodyText}`}>
                      {isAr
                        ? "لضمان عدم خطأ قياسات معدل القلب (HR) وارتفاع ST أو الجهد (LVH/Low Voltage)، لا نعتمد على مصدر واحد للمقياس بل ندمج طبقتين بترتيب أولوية صارم (resolve_paper_scale):"
                        : "To prevent silent errors in Heart Rate, QRS duration, ST elevation, or LVH voltage, scale resolution never trusts a single cue—it runs a deterministic priority cascade (resolve_paper_scale):"}
                    </p>

                    <div className="grid gap-3 md:grid-cols-3">
                      <div className={`rounded-xl border p-3.5 space-y-1.5 ${subtleBox}`}>
                        <div className="font-mono text-[11px] font-bold text-sky-400">
                          LAYER 1 · HEADER OCR
                        </div>
                        <div className={`text-xs font-semibold ${headingText}`}>
                          {isAr ? "قراءة النص المطبوع على الورقة" : "Printed Header & Footer OCR"}
                        </div>
                        <p className={`text-[11px] leading-relaxed ${mutedText}`}>
                          {isAr
                            ? "يمسح هوامش الورقة العليا والسفلى بحثاً عن 25/50/12.5 mm/s و 5/10/20 mm/mV، مع تعبيرات قياسية مرنة تتحمل أخطاء الـ OCR الشائعة مثل قراءة الصفر كحرف O (5O mm/s) أو صيغة mm/sec. حقق 6/6 (100%) على الـ Voltage Gain المطبوع."
                            : "Scans top/bottom paper margins for 25/50/12.5 mm/s and 5/10/20 mm/mV using OCR-resilient regex patterns (tolerating 5O mm/s, 2O mm/mV, mm/sec). Verified 6/6 (100%) on printed Voltage Gain."}
                        </p>
                      </div>

                      <div className={`rounded-xl border p-3.5 space-y-1.5 ${subtleBox}`}>
                        <div className="font-mono text-[11px] font-bold text-emerald-400">
                          LAYER 2 · CALIBRATION PULSE
                        </div>
                        <div className={`text-xs font-semibold ${headingText}`}>
                          {isAr ? "كاشف مربع المعايرة الهندسي (1 mV × 0.20 s)" : "Geometric Calibration Pulse Detector"}
                        </div>
                        <p className={`text-[11px] leading-relaxed ${mutedText}`}>
                          {isAr
                            ? "إذا غاب النص تماماً أو كان مقصوصاً، تفحص دالة detect_calibration_pulse أول وآخر 25 mm من كل صف للعثور على المستطيل القياسي (حافتين رأسيتين حادتين + سقف مستوٍ) وتتطلب تطابق صفّين على الأقل ضمن 15%. العرض يحدد السرعة والارتفاع يحدد الجهد بدقة 6/6 (100%) بدون أي نص."
                            : "When header text is absent or cropped, detect_calibration_pulse scans the first and last 25 mm of each row for the standard rectangle (two steep vertical edges + flat plateau), requiring >=2 agreeing rows within 15%. Width yields speed and height yields gain—verified 6/6 (100%) with zero printed text."}
                        </p>
                      </div>

                      <div className={`rounded-xl border p-3.5 space-y-1.5 ${subtleBox}`}>
                        <div className="font-mono text-[11px] font-bold text-amber-400">
                          LAYER 3 · PHYSIO PRIOR
                        </div>
                        <div className={`text-xs font-semibold ${headingText}`}>
                          {isAr ? "التحقق الفسيولوجي والشفافية الكاملة" : "Physiological Prior & Source Tracking"}
                        </div>
                        <p className={`text-[11px] leading-relaxed ${mutedText}`}>
                          {isAr
                            ? "إذا لم يُعثر على نص ولا مربع معايرة، يُسجّل السيرفر صراحةً speed_source = assumed_default أو physio_prior (لرصد شرائط السرعة النصفية 12.5 mm/s) بدلاً من إخفاء الافتراض."
                            : "If neither text nor calibration pulse exists, the API explicitly tags speed_source / gain_source as assumed_default or physio_prior (catching half-speed 12.5 mm/s strips) with full transparency."}
                        </p>
                      </div>
                    </div>

                    <div className={`rounded-xl border p-3.5 text-xs leading-relaxed ${subtleBox}`}>
                      <strong className="text-emerald-400">
                        {isAr ? "التطوير الحقيقي من اختبار ديسمبر 2026: " : "Dec 2026 Live Benchmark Breakthrough: "}
                      </strong>
                      {isAr
                        ? "عند اختبار 12 حالة مضبوطة (25 و 50 mm/s × 5 و 10 و 20 mm/mV، بنص وبدون نص)، كشف الاختبار سببين جذريين لفشل الوضع بدون نص: (1) دالة _cal_pulse_rows كانت تمرر إحداثيات رأسية Y بدل أفقية X عندما تملأ الورقة الإطار فتفوّت حافة السطر تماماً، و (2) نافذة البحث 15 mm كانت تقص الحافة الثانية لمربع 50 mm/s (عرضه 10 mm + هامش). بإصلاح الإحداثيات وتوسيع النافذة إلى 25 mm وتليين سماحية السقف (sd <= 0.55) وميل الحافة (> 3.0)، قفزت دقة مربع المعايرة بدون أي نص من 58.3%/66.7% إلى 6/6 (100%) في السرعة والجهد معاً."
                        : "Running a controlled 12-case ground-truth benchmark (25/50 mm/s × 5/10/20 mm/mV, text vs. no-text) exposed two exact root-cause bugs: (1) _cal_pulse_rows passed vertical Y coordinates as horizontal x1/x2 on full-bleed images, skipping the strip edges; (2) window_mm=15.0 mm clipped the falling edge of 10 mm wide (50 mm/s) pulses. Fixing both and calibrating plateau/slope thresholds lifted zero-text calibration-pulse accuracy to 6/6 (100%) on both Speed and Gain."}
                    </div>
                  </div>

                  {/* 1.3 Lead Recognition */}
                  <div className={`rounded-2xl border p-5 space-y-3 ${surfaceCard}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className={`text-sm font-bold ${headingText}`}>
                        {isAr
                          ? "1.3 كيف يميّز المحرك أسماء المسارات (I, II, III, aVR, aVL, aVF, V1–V6) والصور المقصوصة؟"
                          : "1.3 Automatic Lead Identification (I–III, aVR–aVF, V1–V6) & Partial-Lead Handling"}
                      </h3>
                      <span className="rounded-full border border-sky-500/40 bg-sky-500/10 px-2.5 py-0.5 font-mono text-[10px] text-sky-400">
                        OCR + Neural Subset Head + Multi-Shot
                      </span>
                    </div>
                    <p className={`text-xs leading-relaxed ${bodyText}`}>
                      {isAr
                        ? "يدرك المحرك المسارات الموجودة فعلياً في الصورة عبر طبقتين متكاملتين: الأولى مسح OCR للأسماء المطبوعة (_detect_lead_subset) لتمييز I, II, III, aVR, aVL, aVF, V1–V6 وتحديد موقع كل صندوق مسار على الورقة؛ والثانية رأس عصبي متخصص (v3_neural_subset_head) يتعرف بصرياً على تخطيط المسارات حتى لو كانت الحروف باهتة أو مقصوصة، مدعوماً بدمج متعدد اللقطات (Multi-Shot Fusion). وبذلك لا يفترض النظام عميانياً أن كل صورة مرفوعة هي 12-Lead كاملة، بل يقيّد التحليل التضاريسي (مثل تحديد جدار الجلطة Anterior/Inferior/Lateral) على المسارات المرصودة فعلياً."
                        : "Lead awareness combines two independent layers: printed label OCR (_detect_lead_subset) mapping I, II, III, aVR, aVL, aVF, and V1–V6 bounding boxes, paired with a dedicated neural layout/subset head (v3_neural_subset_head) and multi-shot fusion that stays resilient when labels are faint or cropped. This prevents the engine from blindly assuming every upload is a complete 12-lead sheet and anchors territorial localization (Anterior, Inferior, Lateral, Posterior) to the actual visible leads."}
                    </p>
                  </div>
                </article>
              )}

              {/* ============================================================ */}
              {/* CHAPTER 02: MEASUREMENTS, GRID & WAVEFORM PHYSICS            */}
              {/* ============================================================ */}
              {activeChapter === "measurements" && (
                <article className="space-y-6">
                  <div className="space-y-2">
                    <div className="font-mono text-xs text-rose-400">
                      STAGE 02 · GRID DIGITIZATION → CLINICAL INTERVALS → WAVEFORM COHERENCE
                    </div>
                    <h2 className={`text-xl font-bold sm:text-2xl ${headingText}`}>
                      {isAr
                        ? "المرحلة الثانية: استنباط المربعات والأرقام والقياسات (HR, PR, QRS, QTc, Axis) وفيزياء الموجة"
                        : "Stage 02: Grid Digitization, Interval/Axis Extraction & Deterministic Waveform Physics"}
                    </h2>
                    <p className={`text-sm leading-relaxed ${mutedText}`}>
                      {isAr
                        ? "لا يكتفي Code Blue بتصنيف الصورة كصندوق أسود (Black Box)، بل يستخرج شبكة القياسات المليمترية ويحسب الأرقام السريرية (معدل القلب، الفترات الزمنية، المحور الكهربائي، وتماسك الإيقاع) ثم يستخدم هذه الفيزياء كخط دفاع يتحقق من مخرجات الذكاء العصبي ويمنع الهلوسة."
                        : "Code Blue never treats an ECG as a pure black-box image. It separates ink from pink paper grids, measures pixel-per-millimetre spacing, computes clinical intervals and electrical axis, and runs deterministic waveform physics to cross-check neural predictions and block hallucinations."}
                    </p>
                  </div>

                  {/* Step-by-step measurement pipeline */}
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className={`rounded-2xl border p-5 space-y-2.5 ${surfaceCard}`}>
                      <div className="font-mono text-[11px] font-bold text-sky-400">
                        2.1 GRID &amp; INK SEPARATION
                      </div>
                      <h3 className={`text-sm font-bold ${headingText}`}>
                        {isAr ? "فصل الشبكة الوردية وقياس كثافة المليمتر (px/mm)" : "Pink-Grid Suppression & Local px/mm Estimation"}
                      </h3>
                      <p className={`text-xs leading-relaxed ${bodyText}`}>
                        {isAr
                          ? "تعزل الخوارزمية لون الشبكة الحمراء/الوردية عن حبر الموجة الأسود عبر معادلة لونية مخصصة (luma + pink suppression) مع طرح الخلفية الغاوسية (Gaussian background subtraction)، ثم تحسب دالة _estimate_local_px_per_mm المسافة الدقيقة بالبكسل لكل مليمتر صغير (1 mm) وكبير (5 mm) حتى في الصور الملتقطة بهاتف محمول أو ذات إضاءة غير متجانسة."
                          : "Color-channel decomposition (luma + pink grid suppression + Gaussian background subtraction) isolates dark trace ink from red/pink thermal grids. _estimate_local_px_per_mm then computes exact pixel-per-millimetre calibration across both 1 mm and 5 mm grid harmonics—even under uneven smartphone lighting."}
                      </p>
                    </div>

                    <div className={`rounded-2xl border p-5 space-y-2.5 ${surfaceCard}`}>
                      <div className="font-mono text-[11px] font-bold text-emerald-400">
                        2.2 INTERVALS &amp; BAZETT INTEGRITY
                      </div>
                      <h3 className={`text-sm font-bold ${headingText}`}>
                        {isAr ? "استخراج HR و PR و QRS و QT/QTc والمحور الكهربائي" : "HR, PR, QRS, QT/QTc & Limb-Lead Axis Integrity"}
                      </h3>
                      <p className={`text-xs leading-relaxed ${bodyText}`}>
                        {isAr
                          ? "يُدمج الاستخراج من 3 مصادر مرتبة بالأولوية: (1) القياسات المطبوعة في رأس التخطيط عبر OCR، (2) القياس الشبكي المباشر من الموجة الرقمية، (3) رأس الفترات العصبي المساعد (aux_onnx_int8 intervals). وضعنا قاعدة صارمة تمنع خلط HR مطبوع مع QT تقديري داخل معادلة Bazett لـ QTc، وتُلغي عرض PR/QTc تماماً عند رصد VF عشوائي حتى لا تظهر أرقام وهمية."
                          : "Measurements fuse three ranked sources: printed header OCR, direct grid-based waveform digitization, and the auxiliary neural intervals head (aux_onnx_int8). A strict clinical integrity guard forbids mixing a printed-header HR with a fallback QT inside Bazett QTc, and suppresses illusory PR/QT/QTc values during chaotic Ventricular Fibrillation."}
                      </p>
                    </div>
                  </div>

                  {/* Waveform Coherence Engine */}
                  <div className={`rounded-2xl border p-5 space-y-3 ${surfaceCard}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className={`text-sm font-bold ${headingText}`}>
                        {isAr
                          ? "2.3 محرك التماسك الموجي (waveform_metrics.py — assess_rhythm_coherence)"
                          : "2.3 Deterministic Waveform Coherence Engine (waveform_metrics.py)"}
                      </h3>
                      <span className="rounded-full border border-rose-500/40 bg-rose-500/10 px-2.5 py-0.5 font-mono text-[10px] text-rose-400">
                        crest_factor · quiet_baseline_frac · zc_hz · rms
                      </span>
                    </div>
                    <p className={`text-xs leading-relaxed ${bodyText}`}>
                      {isAr
                        ? "لتمييز التوقف القلبي الحقيقي (VF أو Asystole) عن الإيقاعات السريعة المنظمة (مثل AFib أو Atrial Flutter أو SVT) بدقة فيزيائية لا تخدعها جودة التصوير، يحسب المحرك 4 مؤشرات رياضية مباشرة على الإشارة الرقمية: معامل القمة (crest_factor لقياس حدة مركبات QRS)، نسبة الخط القاعدي الهادئ (quiet_baseline_frac)، تردد عبور الصفر (zc_hz)، وجذر متوسط المربع (rms). هذه المؤشرات تعمل كـ بوابة مزدوجة (Dual-Gate) مع نموذج التوقف القلبي العصبي."
                        : "To separate true cardiac arrest (chaotic VF or flatline Asystole) from organized tachyarrhythmias (AFib, AFlutter, SVT) using signal physics rather than texture alone, assess_rhythm_coherence computes four deterministic descriptors: crest_factor (QRS sharpness), quiet_baseline_frac (isoelectric rest ratio), zero-crossing rate (zc_hz), and RMS amplitude—forming a dual-gated triad with our neural arrest specialist."}
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className={`rounded-xl border p-3.5 text-xs leading-relaxed ${subtleBox}`}>
                        <strong className="text-emerald-400">
                          {isAr ? "حماية من التوقفات (87× حجم أصغر): " : "87× Payload Optimization: "}
                        </strong>
                        {isAr
                          ? "اكتشفنا أن إرجاع مصفوفات البكسل الخام داخل rhythm_strip كان يضخم استجابة الـ API إلى 10.8 MB ويسبب انقطاعاً للاتصال. بعد تصفيتها إلى ملخصات رقمية مضغوطة هبط الحجم إلى ~125 KB فقط ووصلت نسبة استقرار السيرفر إلى 100% (0/167 timeout)."
                          : "Raw per-pixel arrays inside rhythm_strip previously bloated API payloads to 10.8 MB, causing timeouts. Filtering to compact scalar summaries shrank responses 87× to ~125 KB and achieved 0/167 timeouts in live production."}
                      </div>
                      <div className={`rounded-xl border p-3.5 text-xs leading-relaxed ${subtleBox}`}>
                        <strong className="text-sky-400">
                          {isAr ? "حراس فسيولوجيون ضد الإنذارات الكاذبة: " : "Physiological False-Positive Guards: "}
                        </strong>
                        {isAr
                          ? "تُمنع إشارة IVCD إذا كان QRS أقل من 105 ms، وتُمنع IRBBB غير المؤكدة إذا كان QRS < 90 ms والطبيعي >= 85%، ويُكتم إنذار عكس الأقطاب (lead_rev_alert) إذا كان المحور الكهربائي طبيعياً (-15° إلى +80°)."
                          : "Deterministic guards suppress y_IVCD when QRS < 105 ms, suppress uncorroborated y_IRBBB when QRS < 90 ms with strong NSR (>=85%), and silence lead-reversal alerts whenever electrical axis is normal (-15° to +80°)."}
                      </div>
                    </div>
                  </div>
                </article>
              )}

              {/* ============================================================ */}
              {/* CHAPTER 03: MULTI-MODEL ARCHITECTURE & TAXONOMY              */}
              {/* ============================================================ */}
              {activeChapter === "models_taxonomy" && (
                <article className="space-y-6">
                  <div className="space-y-2">
                    <div className="font-mono text-xs text-rose-400">
                      STAGE 03 · 9 SPECIALIST ONNX MODELS → UNIFIED CANONICAL TAXONOMY → HYBRID FUSION
                    </div>
                    <h2 className={`text-xl font-bold sm:text-2xl ${headingText}`}>
                      {isAr
                        ? "المرحلة الثالثة: كيف يعمل كل موديل داخل المحرك؟ وكم تشخيصاً نغطّي بدقة؟"
                        : "Stage 03: Inside the 9-Model Specialist Ensemble & Unified 100+ Diagnosis Taxonomy"}
                    </h2>
                    <p className={`text-sm leading-relaxed ${mutedText}`}>
                      {isAr
                        ? "نموذج واحد كبير يفشل عادةً في الموازنة بين الحالات الشائعة (مثل NSR و AFib) والحالات النادرة القاتلة (مثل Wellens و Brugada و VF و Asystole). لذلك صمّمنا معمارية متعددة المتخصصين: 9 نماذج عصبية مُضغوطة بـ ONNX INT8 تعمل بتناغم على خادم الإنتاج، وتُوحَّد جميع مخرجاتها عبر قاموس سريري واحد (ecgCanonicalCodes.ts) يغطي أكثر من 100 تشخيص ونمط سريري بدون أي تضارب مسمّيات."
                        : "A single monolithic classifier struggles to balance common rhythms (NSR, AFib) against rare life-threatening emergencies (Wellens, Brugada, VF, Asystole). Code Blue solves this with a 9-model INT8 ONNX specialist architecture unified at the API boundary through a single canonical clinical taxonomy (ecgCanonicalCodes.ts) covering 100+ diagnoses and clinical variants without alias collisions."}
                    </p>
                  </div>

                  {/* 9-Model Table */}
                  <div className={`rounded-2xl border overflow-hidden ${surfaceCard}`}>
                    <div
                      className={`border-b px-4 py-3 flex flex-wrap items-center justify-between gap-2 ${
                        isLight ? "border-slate-200 bg-slate-100/70" : "border-slate-800 bg-slate-900/60"
                      }`}
                    >
                      <div className={`text-xs font-bold ${headingText}`}>
                        {isAr
                          ? "خريطة النماذج التسعة العاملة فعلياً في الإنتاج (OVHcloud VPS · ONNX INT8)"
                          : "Production 9-Model Specialist Architecture (OVHcloud VPS · ONNX INT8)"}
                      </div>
                      <span className="font-mono text-[10px] text-emerald-400">
                        Single Canonical Taxonomy · ecgCanonicalCodes.ts
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-start text-xs">
                        <thead
                          className={`border-b ${
                            isLight
                              ? "border-slate-200 bg-slate-100 text-slate-600"
                              : "border-slate-800 bg-slate-950/60 text-slate-400"
                          }`}
                        >
                          <tr>
                            <th className="px-3.5 py-2.5 text-start font-semibold">
                              {isAr ? "النموذج" : "Model / Module"}
                            </th>
                            <th className="px-3.5 py-2.5 text-center font-semibold">
                              {isAr ? "عدد الفئات" : "Classes"}
                            </th>
                            <th className="px-3.5 py-2.5 text-start font-semibold">
                              {isAr ? "الدور السريري الدقيق" : "Exact Clinical Role"}
                            </th>
                            <th className="px-3.5 py-2.5 text-start font-semibold">
                              {isAr ? "الأداء الموثّق" : "Verified Metric"}
                            </th>
                          </tr>
                        </thead>
                        <tbody
                          className={`divide-y text-[11px] ${
                            isLight ? "divide-slate-200" : "divide-slate-800/80"
                          }`}
                        >
                          {[
                            [
                              "v3_unified",
                              "25",
                              isAr
                                ? "العمود الفقري متعدد المهام (التشخيص الأساسي + التعرف على تخطيط المسارات)"
                                : "Multi-task ConvNeXt backbone (core 25 classes + lead-subset layout head)",
                              "AUROC 97.41% clean · 95.28% photo · ECE 0.0053",
                            ],
                            [
                              "v2_onnx",
                              "26",
                              isAr
                                ? "شريك التنوع المعماري للتحقق المتبادل ورفع استقرار الاحتمالات"
                                : "Independent architectural ensemble partner for cross-model consensus",
                              isAr ? "يرفع استقرار الإجماع العصبي" : "Cross-architecture consensus",
                            ],
                            [
                              "v4_stemi",
                              "10",
                              isAr
                                ? "متخصص الجلطات الحادة ومكافئات OMI (Anterior/Inferior/Lateral/Posterior/Wellens/De Winter)"
                                : "Acute Coronary / STEMI & OMI territory specialist (Ant/Inf/Lat/Post/Wellens/De Winter)",
                              isAr ? "تحديد الجدار التشريحي + Grad-CAM" : "Territorial localization + Grad-CAM",
                            ],
                            [
                              "v4_rhythm / v5.12",
                              "18",
                              isAr
                                ? "متخصص النظم والتوصيل بدقة 448×672 (AFib, AFlutter, SVT, AV Blocks, BBB, Pacemaker, WPW)"
                                : "High-res 448×672 Rhythm & Conduction specialist (AFib, Flutter, SVT, AVB, BBB, Paced, WPW)",
                              "Val Macro-AUC 0.9608 · Pacemaker 0.9825 · SVT 0.9782",
                            ],
                            [
                              "v4_qt_specialist",
                              "QT/QTc",
                              isAr
                                ? "متخصص إطالة/قصر فترة QT واضطرابات إعادة الاستقطاب"
                                : "Dedicated Long-QT / Short-QT & repolarization specialist",
                              isAr ? "مربوط بحارس Bazett الموحّد" : "Paired with Bazett integrity guard",
                            ],
                            [
                              "rare_er_v5",
                              "10",
                              isAr
                                ? "متخصص طوارئ القلب النادرة (Brugada, Hyperkalemia, PE/S1Q3T3, Pericarditis, Digitalis)"
                                : "Rare high-stakes ER patterns (Brugada, Hyperkalemia, PE/S1Q3T3, Pericarditis, Digitalis)",
                              "Rare-Test AUROC 94.49%",
                            ],
                            [
                              "chamber_voltage_v5",
                              "7",
                              isAr
                                ? "متخصص تضخم الحجرات والجهد (LVH, RVH, LAE, RAE, Low QRS Voltage)"
                                : "Chamber hypertrophy & voltage specialist (LVH, RVH, LAE, RAE, Low Voltage)",
                              isAr ? "مدمج مع معايير الجهد المليمترية" : "Fused with mm voltage rules",
                            ],
                            [
                              "v4.1 Arrest Specialist",
                              "5",
                              isAr
                                ? "متخصص التوقف القلبي (12-Lead INT8 مُدرّب على PhysioNet vfdb+cudb+mitdb): VF, VT, Asystole"
                                : "Real-PhysioNet 12-lead Arrest Specialist (vfdb+cudb+mitdb): VF/VFL, Monomorphic VT, Asystole",
                              "VF/VT Sens 96.0% · AFib Spec 100% (0/100) · Asystole 93%",
                            ],
                            [
                              "aux_onnx_int8 + Rules",
                              "40 Rules",
                              isAr
                                ? "رؤوس مساعدة (عكس الأقطاب rev_v4 + المورفولوجيا + الفترات) + محرك الدمج والقواعد الهجين"
                                : "Auxiliary heads (lead reversal rev_v4, morphology, intervals) + deterministic fusion engine",
                              "40 / 40 (100%) clinical rule audit verified",
                            ],
                          ].map(([name, cls, role, perf]) => (
                            <tr key={name}>
                              <td className={`px-3.5 py-2.5 font-mono font-semibold ${headingText}`}>
                                {name}
                              </td>
                              <td className="px-3.5 py-2.5 text-center font-mono text-rose-400">
                                {cls}
                              </td>
                              <td className={`px-3.5 py-2.5 leading-relaxed ${bodyText}`}>
                                {role}
                              </td>
                              <td className="px-3.5 py-2.5 font-mono text-emerald-400">
                                {perf}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* 8 Clinical Domains Covered (100+ Diagnoses) */}
                  <div className={`rounded-2xl border p-5 space-y-3 ${surfaceCard}`}>
                    <div className="flex items-center gap-2">
                      <Layers className="h-4 w-4 text-rose-400" />
                      <h3 className={`text-sm font-bold ${headingText}`}>
                        {isAr
                          ? "نطاق التغطية السريرية: 8 عائلات تشخيصية كبرى (أكثر من 100 تشخيص ونمط سريري موحّد)"
                          : "Clinical Coverage Envelope: 8 Major Diagnostic Families (100+ Unified Diagnoses & Patterns)"}
                      </h3>
                    </div>
                    <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4 text-[11px]">
                      {[
                        [
                          isAr ? "1. الجلطات ومكافئات OMI" : "1. Acute Coronary & OMI",
                          "Anterior/Septal/Inferior/Lateral/Posterior/RV STEMI, NSTEMI, Wellens A/B, De Winter, Sgarbossa, Old MI",
                        ],
                        [
                          isAr ? "2. التوقف القلبي والطوارئ القاتلة" : "2. Cardiac Arrest & Lethal Rhythms",
                          "VF, Polymorphic VT / Torsades, Monomorphic VT, Asystole / Sinus Arrest, Complete Heart Block",
                        ],
                        [
                          isAr ? "3. اضطرابات النظم فوق البطينية" : "3. Supraventricular & Atrial",
                          "AFib (RVR/Controlled/Slow), Atrial Flutter, SVT/AVNRT, MAT, Sinus Tachy/Brady, PACs, Junctional",
                        ],
                        [
                          isAr ? "4. إحصارات التوصيل والحزم" : "4. Conduction & Fascicular Blocks",
                          "1st/2nd (Mobitz I & II)/3rd Degree AVB, LBBB, RBBB, LAFB, LPFB, Bifascicular/Trifascicular, IVCD",
                        ],
                        [
                          isAr ? "5. اضطرابات الاستقطاب والقنوات" : "5. Channelopathies & Electrolytes",
                          "Brugada Type 1/2, Long QT, Short QT, Hyperkalemia (peaked T → sine wave), Hypokalemia, Hyper/Hypocalcemia",
                        ],
                        [
                          isAr ? "6. تضخم الحجرات والجهد" : "6. Hypertrophy & Voltage",
                          "LVH (with/without strain), RVH, LAE, RAE, Low QRS Voltage, Electrical Alternans",
                        ],
                        [
                          isAr ? "7. أنماط طوارئ قلبية خاصة" : "7. Critical Non-ACS Patterns",
                          "Acute Pericarditis, Pulmonary Embolism (S1Q3T3/RV strain), WPW Pre-excitation, Digitalis Effect, Early Repol",
                        ],
                        [
                          isAr ? "8. منظم القلب والطبيعي وجودة التسجيل" : "8. Paced, Normal & Technical QA",
                          "Atrial/Ventricular/Dual Paced Rhythms, Normal Sinus Rhythm, Lead Reversal Detection, Artifact Flagging",
                        ],
                      ].map(([title, items]) => (
                        <div key={title} className={`rounded-xl border p-3 space-y-1 ${subtleBox}`}>
                          <div className={`font-semibold ${headingText}`}>{title}</div>
                          <div className={`leading-relaxed ${mutedText}`}>{items}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </article>
              )}

              {/* ============================================================ */}
              {/* CHAPTER 04: OPERATING MODES & GRAD-CAM EXPLAINABILITY        */}
              {/* ============================================================ */}
              {activeChapter === "modes_explainability" && (
                <article className="space-y-6">
                  <div className="space-y-2">
                    <div className="font-mono text-xs text-rose-400">
                      STAGE 04 · STRICT MODE ISOLATION &amp; ORGANIC GRAD-CAM EXPLAINABILITY
                    </div>
                    <h2 className={`text-xl font-bold sm:text-2xl ${headingText}`}>
                      {isAr
                        ? "المرحلة الرابعة: الفصل الصارم بين وضع الطوارئ (Emergency) والوضع السريري (12-Lead) والخرائط الحرارية"
                        : "Stage 04: Strict Mode Separation (Emergency Fast-Path vs. Full 12-Lead) & Grad-CAM Explainability"}
                    </h2>
                    <p className={`text-sm leading-relaxed ${mutedText}`}>
                      {isAr
                        ? "طبيب الاستقبال في حالة توقف قلبي أو ألم صدر حاد لا يملك وقتاً لملء بطاقات أعراض أو انتظار خرائط بصرية، بينما طبيب العيادة أو المتدرب يحتاج التفسير المنهجي الكامل. لذلك فصلنا النظام هندسياً إلى مسارين مستقلين تماماً بدون أي تسريب بينهما."
                        : "An ER clinician facing an unstable patient cannot stop to fill symptom forms or wait extra seconds for visual overlays, whereas a teaching or ward clinician needs full clinical context and explainability. We engineered two strictly isolated pathways with zero cross-leakage."}
                    </p>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    <div className={`rounded-2xl border p-5 space-y-3 ${surfaceCard}`}>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 text-sm font-bold text-rose-400">
                          <Zap className="h-4 w-4" />
                          <span>{isAr ? "وضع الطوارئ السريع (🚨 Emergency)" : "Emergency Rapid-ER Mode (🚨 Emergency)"}</span>
                        </div>
                        <span className="rounded-full border border-rose-500/40 bg-rose-500/10 px-2 py-0.5 font-mono text-[10px] text-rose-400">
                          ~5–7s Faster
                        </span>
                      </div>
                      <ul className={`space-y-2 text-xs leading-relaxed ${bodyText}`}>
                        <li>
                          • <strong>{isAr ? "عزل 100% عن كروت الأعراض:" : "100% Card-Free Isolation:"}</strong>{" "}
                          {isAr
                            ? "يمرر bypass_clinical_cards = true في الواجهة والمحرك، فلا تتدخل أي بيانات سريرية قديمة أو كروت أعراض في القرار."
                            : "Enforces bypass_clinical_cards = true across both UI and hybrid engine so zero prior cards can bias emergency triage."}
                        </li>
                        <li>
                          • <strong>{isAr ? "مسار السرعة (emergency_12_lead Fast-Path):" : "Grad-CAM Skip Fast-Path:"}</strong>{" "}
                          {isAr
                            ? "يتخطى مرحلة توليد Grad-CAM على المعالج (يوفر 5–7 ثوانٍ لكل فحص) مع إبقاء 100% من النماذج التشخيصية التسعة نشطة بكامل دقتها."
                            : "Skips CPU Grad-CAM rendering (~5–7 seconds saved per scan) while keeping 100% of all 9 diagnostic AI models active at full precision."}
                        </li>
                        <li>
                          • <strong>{isAr ? "مؤشر ثقة الطوارئ المعاير (Emergency Confidence Level):" : "Calibrated Emergency Confidence Meter:"}</strong>{" "}
                          {isAr
                            ? "يعرض نسبة الثقة المعايرة مع شريط مرئي و 3 مستويات واضحة وعدد النماذج المتوافقة على التشخيص، مع إظهار نسبة الثقة لكل تشخيص مصاحب مؤكد."
                            : "Surfaces calibrated percentage confidence, a 3-tier progress meter, concordant specialist count, and individual percentages on co-existing confirmed findings."}
                        </li>
                      </ul>
                    </div>

                    <div className={`rounded-2xl border p-5 space-y-3 ${surfaceCard}`}>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 text-sm font-bold text-sky-400">
                          <Activity className="h-4 w-4" />
                          <span>{isAr ? "الوضع السريري الكامل (12-Lead Clinical)" : "Full 12-Lead Clinical Mode"}</span>
                        </div>
                        <span className="rounded-full border border-sky-500/40 bg-sky-500/10 px-2 py-0.5 font-mono text-[10px] text-sky-400">
                          Full Decision Support
                        </span>
                      </div>
                      <ul className={`space-y-2 text-xs leading-relaxed ${bodyText}`}>
                        <li>
                          • <strong>{isAr ? "الدمج السريري الذكي (Clinical Context Cards):" : "Optional Clinical Context Fusion:"}</strong>{" "}
                          {isAr
                            ? "يدمج الأعراض والعلامات الحيوية والتحاليل (إن أدخلها الطبيب) لرفع دقة Top-3 من 86.2% إلى 89.2% مع 0/36 إنذاراً كاذباً في حالات ألم الصدر ذات التخطيط الطبيعي."
                            : "Integrates optional symptoms, vitals, and labs to lift Top-3 accuracy from 86.2% to 89.2% while preserving 0/36 false critical alarms on chest-pain normals."}
                        </li>
                        <li>
                          • <strong>{isAr ? "قياسات منهجية مبسطة ونظيفة:" : "Clean Systematic Measurements:"}</strong>{" "}
                          {isAr
                            ? "يعرض Rate, Rhythm, P/PR, QRS, QT/QTc, Axis, ST-T بوضوح مباشر بدون ضوضاء بصرية أو شارات مشتتة."
                            : "Presents Rate, Rhythm, P/PR, QRS, QT/QTc, Axis, and ST-T in a clean clinical grid free of visual clutter."}
                        </li>
                        <li>
                          • <strong>{isAr ? "تفسير بصري فوري (Grad-CAM Explainability):" : "Visual Grad-CAM Focus Overlay:"}</strong>{" "}
                          {isAr
                            ? "يلوّن الموجات والمسارات الدقيقة التي استند إليها النموذج في قراره ليراجعها الطبيب بعينه فوراً."
                            : "Highlights the exact waveforms and leads driving the model's decision for rapid visual clinician verification."}
                        </li>
                      </ul>
                    </div>
                  </div>

                  {/* Grad-CAM Artifact Fix */}
                  <div className={`rounded-2xl border p-5 space-y-2.5 ${surfaceCard}`}>
                    <h3 className={`text-sm font-bold ${headingText}`}>
                      {isAr
                        ? "إصلاح خريطة Grad-CAM: من «خطوط الليزر الأفقية» إلى سُحب تركيز عضوية دقيقة"
                        : "Grad-CAM Visual Upgrade: Eliminating Horizontal Laser-Stripe Artifacts"}
                    </h3>
                    <p className={`text-xs leading-relaxed ${bodyText}`}>
                      {isAr
                        ? "في النسخة السابقة من الخريطة الحرارية، كان ضيق الانتشار الرأسي (0.14 × ارتفاع الصندوق) مع القص المستطيل الحاد (_in_box) يُنتج شرائط أفقية تشبه خطوط الليزر فوق المسارات ولا تعبر بدقة عن شكل الموجة. أعدنا بناء التوليد داخل modal_app.py باستخدام سُحب غاوسية بيضاوية ناعمة (Elliptical Gaussian Clouds) مدمجة بـ cv2.GaussianBlur، فباتت الخريطة تلتف بسلاسة طبيعية حول موجات ST و QRS المقصودة."
                        : "Earlier Grad-CAM overlays suffered from unnatural horizontal laser-stripe bands caused by a narrow vertical sigma (0.14 × box height) combined with hard rectangular lead-box clipping. We re-engineered the renderer in modal_app.py using smooth elliptical Gaussian attention clouds blended with cv2.GaussianBlur, producing clinically intuitive focus regions."}
                    </p>
                  </div>
                </article>
              )}

              {/* ============================================================ */}
              {/* CHAPTER 05: VERIFIED BENCHMARKS & EXTERNAL VALIDATION        */}
              {/* ============================================================ */}
              {activeChapter === "benchmarks" && (
                <article className="space-y-6">
                  <div className="space-y-2">
                    <div className="font-mono text-xs text-rose-400">
                      STAGE 05 · REAL-WORLD LIVE BENCHMARKS &amp; 2-CONTINENT BLINDED VALIDATION
                    </div>
                    <h2 className={`text-xl font-bold sm:text-2xl ${headingText}`}>
                      {isAr
                        ? "المرحلة الخامسة: نتائج التحقق السريري والخارجي الموثّقة (أرقام حقيقية بنسبة تسريب 0%)"
                        : "Stage 05: Verified Live Real-World & Multi-Continent Blinded Benchmarks (0% Overlap)"}
                    </h2>
                    <p className={`text-sm leading-relaxed ${mutedText}`}>
                      {isAr
                        ? "كل رقم في هذه الصفحة مستخرج مباشرة من تشغيلات حقيقية بأوزان وعتبات مجمّدة على مرضى لم يرهم النموذج مطلقاً: 167 تخطيطاً حقيقياً في اختبار الإنتاج الكامل (مستشفيات + تصوير موبايل)، و 1,114 تخطيطاً خارجياً من قارتين (الصين والبرازيل)، و 2,065 مريضاً معزولاً في اختبار النظم، و 500 حالة حقيقية في اختبار التوقف القلبي."
                        : "Every figure below comes directly from frozen-weight evaluations on completely unseen patients: 167 real-world hospital/smartphone ECGs on the live production API, 1,114 external blinded ECGs across China and Brazil, 2,065 held-out rhythm test patients, and 500 real PhysioNet arrest validation tracings."}
                    </p>
                  </div>

                  {/* Cohort 1: Live 167 Real-World Benchmark */}
                  <div className={`rounded-2xl border p-5 space-y-4 ${surfaceCard}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className={`text-sm font-bold ${headingText}`}>
                        {isAr
                          ? "1. الاختبار الحي الشامل على 167 تخطيط قلب حقيقي (مستشفيات + كاميرا موبايل · v6)"
                          : "1. Live End-to-End 167-Case Real-World Benchmark (Hospital Scans + Smartphone Photos · v6)"}
                      </h3>
                      <span className="font-mono text-[10px] text-emerald-400">
                        167 / 167 HTTP 200 · 0 Timeouts · Median 22.27s
                      </span>
                    </div>
                    <p className={`text-xs leading-relaxed ${mutedText}`}>
                      {isAr
                        ? "يضم 117 مسحاً مستشفياً من مستشفى شهيد سهروردي (SSMCH Dhaka) + 40 صورة موبايل حقيقية لتخطيطات مطبوعة (ptbxl_phone) + 10 صور مطبوعة (PM-ECG-ID)، مع اختبار ضغط سريري مضاد (36 حالة طبيعية مصحوبة بشكوى ألم صدر) لقياس منع الإنذارات الكاذبة."
                        : "Comprises 117 SSMCH Dhaka hospital scans + 40 real smartphone photos of printed PTB-XL ECGs (ptbxl_phone) + 10 PM-ECG-ID printed photos, plus an adversarial chest-pain stress test on 36 normal ECGs to verify false-critical resistance."}
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      {[
                        [
                          isAr ? "الإجمالي (167 حالة)" : "Overall (N = 167)",
                          "T1 82.0% · T3 89.2%",
                          isAr ? "بدون كروت: T1 77.2% · T3 86.2% (ساعَد 10، أضر 0)" : "Blind: T1 77.2% · T3 86.2% (Helped 10, Hurt 0)",
                        ],
                        [
                          isAr ? "تصوير الموبايل (N = 50)" : "Real Camera Photos (N = 50)",
                          "T1 78.0% · T3 94.0%",
                          isAr ? "نوعية الطبيعي 100% (4/4) · إنذار كاذب 0/4" : "Normal Spec 100% (4/4) · Adv FalseCRIT 0/4",
                        ],
                        [
                          isAr ? "مسوحات المستشفى (N = 117)" : "Hospital Scans (N = 117)",
                          "T3 87.2% · Abn 100%",
                          isAr ? "حساسية غير الطبيعي 78/78 (100%) · إنذار كاذب 0/32" : "Abnormal Sens 78/78 (100%) · Adv FalseCRIT 0/32",
                        ],
                        [
                          isAr ? "اختبار ألم الصدر المضاد" : "Adversarial Chest-Pain Test",
                          "0 / 36 (0.0% FP)",
                          isAr ? "صفر إنذارات جلطة/طوارئ كاذبة على الطبيعي" : "Zero false critical alarms across all 36 normals",
                        ],
                      ].map(([t, v, s]) => (
                        <div key={t} className={`rounded-xl border p-3.5 ${subtleBox}`}>
                          <div className={`text-[11px] font-medium ${mutedText}`}>{t}</div>
                          <div className="mt-1 font-mono text-sm font-bold text-emerald-400">{v}</div>
                          <div className={`mt-1 text-[10px] leading-snug ${mutedText}`}>{s}</div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Cohort 2: V4.1 Arrest Specialist */}
                  <div className={`rounded-2xl border p-5 space-y-3 ${surfaceCard}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className={`text-sm font-bold ${headingText}`}>
                        {isAr
                          ? "2. متخصص التوقف القلبي 12-Lead (V4.1 Arrest Specialist · PhysioNet vfdb+cudb+mitdb · N = 500)"
                          : "2. V4.1 Real-PhysioNet 12-Lead Arrest Specialist (Patient-Held-Out Validation · N = 500)"}
                      </h3>
                      <span className="font-mono text-[10px] text-rose-400">
                        21 MB INT8 ONNX · 6-Palette Multi-Layout
                      </span>
                    </div>
                    <div className="grid gap-3 grid-cols-2 sm:grid-cols-5">
                      {[
                        [isAr ? "حساسية VF/VT" : "Shockable VF/VT", "96.0%", "VF 99% · VT 93%"],
                        [isAr ? "نوعية AFib/Flutter" : "AFib/Flutter Spec", "100.0%", "0 / 100 false alarms"],
                        [isAr ? "نوعية NSR/BBB" : "NSR/BBB Spec", "99.0%", "Zero arrest drift"],
                        [isAr ? "حساسية Asystole" : "Asystole Sens", "93.0%", "Dual-gated flatline"],
                        [isAr ? "اختبار Wikimedia VF" : "Real Wikimedia VF", "89.5%", "INT8 live confidence"],
                      ].map(([l, v, s]) => (
                        <div key={l} className={`rounded-xl border p-3 ${subtleBox}`}>
                          <div className={`text-[10px] ${mutedText}`}>{l}</div>
                          <div className="mt-1 font-mono text-base font-bold text-rose-400">{v}</div>
                          <div className={`mt-0.5 font-mono text-[10px] ${mutedText}`}>{s}</div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Cohort 3: SPHDB China (N=287) */}
                  <div className={`rounded-2xl border overflow-hidden ${surfaceCard}`}>
                    <div
                      className={`border-b px-4 py-3 flex flex-wrap items-center justify-between gap-2 ${
                        isLight ? "border-slate-200 bg-slate-100/70" : "border-slate-800 bg-slate-900/60"
                      }`}
                    >
                      <div className={`text-xs font-bold ${headingText}`}>
                        {isAr
                          ? "3. التحقق الخارجي الأعمى — مستشفى شاندونغ، الصين (SPHDB · N = 287 مريضاً · المحرك الهجين الكامل)"
                          : "3. Blinded External Cohort — Shandong Provincial Hospital, China (SPHDB · N = 287 · Full Hybrid)"}
                      </div>
                      <span className="font-mono text-[10px] text-emerald-400">
                        CC BY 4.0 · 0% Overlap · 92.6–100% Core Sens.
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-start text-xs">
                        <thead
                          className={`border-b ${
                            isLight
                              ? "border-slate-200 bg-slate-100 text-slate-600"
                              : "border-slate-800 bg-slate-950/60 text-slate-400"
                          }`}
                        >
                          <tr>
                            <th className="px-3 py-2 text-start font-medium">{isAr ? "الفئة السريرية" : "Clinical Class"}</th>
                            <th className="px-3 py-2 text-center font-medium">N</th>
                            <th className="px-3 py-2 text-center font-medium">Sensitivity (95% CI)</th>
                            <th className="px-3 py-2 text-center font-medium">Specificity (95% CI)</th>
                            <th className="px-3 py-2 text-center font-medium">NPV</th>
                            <th className="px-3 py-2 text-center font-medium">F1</th>
                          </tr>
                        </thead>
                        <tbody className={`divide-y font-mono text-[11px] ${isLight ? "divide-slate-200" : "divide-slate-800/80"}`}>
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
                            ["HIGH_GRADE / COMPLETE AVB*", 28, "92.9% (77.4–98.0%)", "100.0% NSR (0/30 FP)", "93.8%", "96.3%"],
                            ["ATRIAL_FLUTTER", 27, "92.6% (76.6–97.9%)", "94.6% (91.2–96.8%)", "99.2%", "75.8%"],
                            ["MYOCARDIAL_INFARCTION", 26, "84.6% (66.5–93.8%)", "62.1% (56.0–67.7%)", "97.6%", "29.9%"],
                            ["WPW_PATTERN*", 27, "66.7% (47.8–81.4%)", "100.0% NSR (0/30 FP)", "76.9%", "80.0%"],
                            ["NORMAL_SINUS_RHYTHM", 25, "52.0% (33.5–70.0%)", "95.4% (92.2–97.4%)", "95.4%", "52.0%"],
                          ].map(([cls, n, sens, spec, npv, f1]) => (
                            <tr key={String(cls)}>
                              <td className={`px-3 py-2 font-medium ${headingText}`}>{cls}</td>
                              <td className={`px-3 py-2 text-center ${mutedText}`}>{n}</td>
                              <td className="px-3 py-2 text-center">{sens}</td>
                              <td className="px-3 py-2 text-center">{spec}</td>
                              <td className="px-3 py-2 text-center text-emerald-400">{npv}</td>
                              <td className="px-3 py-2 text-center">{f1}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Cohort 4 & 5: CODE-test Brazil (N=827) + Chapman Held-Out (N=2,065) */}
                  <div className="grid gap-4 lg:grid-cols-2">
                    <div className={`rounded-2xl border overflow-hidden ${surfaceCard}`}>
                      <div
                        className={`border-b px-4 py-3 ${
                          isLight ? "border-slate-200 bg-slate-100/70" : "border-slate-800 bg-slate-900/60"
                        }`}
                      >
                        <div className={`text-xs font-bold ${headingText}`}>
                          {isAr
                            ? "4. مجموعة CODE-test البرازيلية (N = 827 · الشبكة العصبية الخام)"
                            : "4. CODE-test Brazil (N = 827 · Raw Neural Backend)"}
                        </div>
                        <div className="mt-0.5 font-mono text-[10px] text-emerald-400">
                          827 / 827 · 0 errors · Spec 96.6–99.7%
                        </div>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-start text-xs">
                          <thead className={`border-b ${isLight ? "border-slate-200 bg-slate-100 text-slate-600" : "border-slate-800 bg-slate-950/60 text-slate-400"}`}>
                            <tr>
                              <th className="px-3 py-2 text-start">Class</th>
                              <th className="px-3 py-2 text-center">Raw Sens</th>
                              <th className="px-3 py-2 text-center">Raw Spec</th>
                              <th className="px-3 py-2 text-start">Hybrid Lift</th>
                            </tr>
                          </thead>
                          <tbody className={`divide-y font-mono text-[11px] ${isLight ? "divide-slate-200" : "divide-slate-800/80"}`}>
                            {[
                              ["RBBB", "82.4%", "96.6%", "100.0% Sens"],
                              ["SINUS_TACHY", "78.4%", "97.6%", "100.0% Sens"],
                              ["AFIB", "76.9%", "96.7%", "100.0% Sens"],
                              ["LBBB", "73.3%", "99.7%", "96.2% Sens"],
                              ["1ST_DEG_AVB", "64.3%", "—", "96.8% Sens"],
                              ["SINUS_BRADY", "6.2%", "—", "93.5% (HR rescue)"],
                            ].map(([c, s, sp, h]) => (
                              <tr key={c}>
                                <td className={`px-3 py-2 font-medium ${headingText}`}>{c}</td>
                                <td className="px-3 py-2 text-center">{s}</td>
                                <td className="px-3 py-2 text-center">{sp}</td>
                                <td className="px-3 py-2 text-emerald-400">{h}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <div className={`rounded-2xl border overflow-hidden ${surfaceCard}`}>
                      <div
                        className={`border-b px-4 py-3 ${
                          isLight ? "border-slate-200 bg-slate-100/70" : "border-slate-800 bg-slate-900/60"
                        }`}
                      >
                        <div className={`text-xs font-bold ${headingText}`}>
                          {isAr
                            ? "5. اختبار Chapman–Shaoxing–Ningbo المعزول (N = 2,065 مريض)"
                            : "5. Chapman–Shaoxing–Ningbo Held-Out Test (N = 2,065 Patients)"}
                        </div>
                        <div className="mt-0.5 font-mono text-[10px] text-emerald-400">
                          v5.12 Rhythm Specialist · Val Macro-AUC 0.9608
                        </div>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-start text-xs">
                          <thead className={`border-b ${isLight ? "border-slate-200 bg-slate-100 text-slate-600" : "border-slate-800 bg-slate-950/60 text-slate-400"}`}>
                            <tr>
                              <th className="px-3 py-2 text-start">Class</th>
                              <th className="px-3 py-2 text-center">N</th>
                              <th className="px-3 py-2 text-center">AUROC</th>
                              <th className="px-3 py-2 text-center">Sens / Spec</th>
                            </tr>
                          </thead>
                          <tbody className={`divide-y font-mono text-[11px] ${isLight ? "divide-slate-200" : "divide-slate-800/80"}`}>
                            {[
                              ["PACEMAKER_RHYTHM", 300, "0.9825", "90.0% / 98.6%"],
                              ["SVT_NARROW", 238, "0.9782", "85.7% / 96.4%"],
                              ["SINUS_BRADYCARDIA", 477, "0.9960", "93.7% / 99.1%"],
                              ["EARLY_REPOL", 91, "0.9851", "87.9% / 99.5%"],
                              ["1ST_DEG_AVB", 288, "0.9816", "87.2% / 96.7%"],
                              ["WPW_PATTERN", 21, "0.9905", "61.9% / 99.9%"],
                            ].map(([c, n, a, ss]) => (
                              <tr key={String(c)}>
                                <td className={`px-3 py-2 font-medium ${headingText}`}>{c}</td>
                                <td className={`px-3 py-2 text-center ${mutedText}`}>{n}</td>
                                <td className="px-3 py-2 text-center text-emerald-400">{a}</td>
                                <td className="px-3 py-2 text-center">{ss}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                </article>
              )}

              {/* ============================================================ */}
              {/* CHAPTER 06: ENGINEERING STORY — FAILURES CAUGHT & SOLVED     */}
              {/* ============================================================ */}
              {activeChapter === "engineering_story" && (
                <article className="space-y-6">
                  <div className="space-y-2">
                    <div className="font-mono text-xs text-rose-400">
                      STAGE 06 · REAL ENGINEERING CHRONICLE · PROBLEM → ROOT CAUSE → VERIFIED FIX
                    </div>
                    <h2 className={`text-xl font-bold sm:text-2xl ${headingText}`}>
                      {isAr
                        ? "المرحلة السادسة: قصة التطوير الحقيقية — كل مشكلة اكتشفناها في الاختبارات وإزاي حليناها من الجذر"
                        : "Stage 06: The Engineering Chronicle — Real Failures Caught in Testing & Exact Root-Cause Fixes"}
                    </h2>
                    <p className={`text-sm leading-relaxed ${mutedText}`}>
                      {isAr
                        ? "الثقة العلمية لا تُبنى بإخفاء العيوب بل بإثبات القدرة على اكتشافها قبل وصولها للطبيب. هذا السجل يوثّق 7 تحديات هندسية وسريرية حقيقية واجهناها أثناء التطوير والاختبارات الحية، والقرار الهندسي الصارم الذي حسم كل مشكلة."
                        : "Clinical trust is earned not by hiding failure modes, but by catching them systematically before they ever reach a clinician. This chronicle documents seven real engineering and clinical challenges we uncovered during live testing and the exact root-cause fix for each."}
                    </p>
                  </div>

                  <div className="space-y-4">
                    {[
                      {
                        num: "CASE 01",
                        badge: isAr ? "بوابة الإنتاج · منع انزياح البيانات" : "PRODUCTION GATE · DOMAIN SHIFT BLOCKED",
                        color: "text-amber-400 border-amber-500/40 bg-amber-500/10",
                        titleAr: "إيقاف نماذج v6.2 المُدرّبة صناعياً بعد اكتشاف انزياح المجال على 100 تخطيط حقيقي",
                        titleEn: "Blocking Synthetic-Trained v6.2 Models After Catching Severe Domain Shift on 100 Real ECGs",
                        problemAr:
                          "بعد تدريب نماذج v6.2 INT8 ONNX (rare_er_v62 و low_n_v62) على بيانات مولّدة، مررناها على بوابة اختبار الإنتاج الحقيقية (benchmark_v62_onnx.py على 100 تخطيط قلب حقيقي). كشفت البوابة أن rare_er_v62 أطلق إنذار ELECTRICAL_ALTERNANS خطأً على 38 من 100 ورقة حقيقية؛ وعندما جربنا ضبطها على صور حقيقية بدون تصنيف (unlabeled fine-tuning) انهارت إلى اختصار NSR على 20/20 حالة.",
                        problemEn:
                          "Newly trained v6.2 INT8 ONNX models (rare_er_v62, low_n_v62) were evaluated on our Real-ECG Production Gate (100 real ECGs). The gate caught severe synthetic-to-real shift: rare_er_v62 false-fired ELECTRICAL_ALTERNANS on 38/100 real ECGs, and unlabeled real-photo fine-tuning collapsed into a 20/20 NSR shortcut.",
                        fixAr:
                          "رفضنا نشر v6.2 ووضعناها على HOLD تماماً، وأبقينا نماذج الإنتاج المُتحقق منها على الورق الحقيقي لحين ربط قاعدة صور حقيقية بتصنيف طبي مؤكد — تطبيقاً لقاعدة «الأمان السريري قبل أرقام التدريب الوهمية».",
                        fixEn:
                          "Placed v6.2 on strict HOLD and protected live production with verified real-ECG models until physician-labeled real ground-truth data is linked—prioritizing real-world clinical safety over synthetic validation scores.",
                      },
                      {
                        num: "CASE 02",
                        badge: isAr ? "المقياس والمعايرة · 58% ← 100%" : "SCALE & CAL-PULSE · 58% → 100%",
                        color: "text-emerald-400 border-emerald-500/40 bg-emerald-500/10",
                        titleAr: "اكتشاف خطأ إحداثيات مربع المعايرة وقص سرعة 50 mm/s في الوضع بدون نص",
                        titleEn: "Fixing _cal_pulse_rows Coordinate Bug & 50 mm/s Window Clipping",
                        problemAr:
                          "في اختبار 12 حالة مضبوطة (25 و 50 mm/s × 5 و 10 و 20 mm/mV)، نجح الـ Gain المطبوع بنسبة 6/6 (100%) لكن كاشف مربع المعايرة بدون نص فشل في 5 و 20 mm/mV وفي كل حالات 50 mm/s.",
                        problemEn:
                          "A 12-case controlled benchmark scored 6/6 (100%) on printed Voltage Gain, yet zero-text calibration-pulse detection missed 5/20 mm/mV and every 50 mm/s case.",
                        fixAr:
                          "التحقيق في الكود كشف خطأين جذريين: دالة _cal_pulse_rows كانت تمرر إحداثيات Y بدل X عند ملء الورقة للإطار، ونافذة البحث 15 mm كانت تقص الحافة الثانية لمربع 50 mm/s (عرضه 10 mm + هامش). بعد إصلاح الإحداثيات وتوسيع النافذة إلى 25 mm وتوسيع فلتر الـ OCR لـ 5O mm/s، حقق الكاشف 6/6 (100%) بدون أي نص.",
                        fixEn:
                          "Root-cause inspection uncovered Y-for-X coordinate swapping in _cal_pulse_rows on full-bleed images and 15 mm window clipping on 10 mm wide 50 mm/s pulses. Fixing both, widening window_mm to 25 mm, and hardening OCR regex lifted zero-text detection to 6/6 (100%).",
                      },
                      {
                        num: "CASE 03",
                        badge: isAr ? "التوقف القلبي · 96% حساسية / 0% خطأ" : "ARREST SPECIALIST · 96% SENS / 0% FP",
                        color: "text-rose-400 border-rose-500/40 bg-rose-500/10",
                        titleAr: "منع التباس الرفرفة والرجفان الأذيني (AFib/Flutter) مع الرجفان البطيني القاتل (VF)",
                        titleEn: "Eliminating AFib/AFlutter False Arrest Alarms While Achieving 96% VF/VT Sensitivity",
                        problemAr:
                          "التخطيطات السريعة غير المنتظمة (AFib RVR أو Atrial Flutter) قد تخدع النماذج العامة فتطلق إنذار VF كاذب، بينما التهاون في العتبة قد يفوّت توقفاً قلبياً حقيقياً.",
                        problemEn:
                          "Rapid irregular rhythms (AFib RVR, AFlutter) can trigger false VF alarms in generic classifiers, whereas overly conservative thresholds risk missing lethal arrest.",
                        fixAr:
                          "بنينا متخصص التوقف القلبي V4.1 على بيانات PhysioNet الحقيقية (vfdb+cudb+mitdb) بعزل كامل على مستوى المريض مع 6 ألوان ورقية وربطناه بفيزياء التماسك الموجي (waveform_metrics.py). النتيجة على 500 حالة معزولة: 96.0% حساسية VF/VT (99% VF) مع 100.0% نوعية على AFib/Flutter (0/100 إنذار كاذب).",
                        fixEn:
                          "Built V4.1 12-lead Arrest Specialist on real PhysioNet vfdb+cudb+mitdb with patient-level splits and dual-gated it with waveform_metrics.py coherence. Held-out validation (N=500): 96.0% VF/VT sensitivity (99% VF) with 100.0% specificity on AFib/AFlutter (0/100 false alarms).",
                      },
                      {
                        num: "CASE 04",
                        badge: isAr ? "الشرح البصري · Grad-CAM" : "VISUAL EXPLAINABILITY · GRAD-CAM",
                        color: "text-sky-400 border-sky-500/40 bg-sky-500/10",
                        titleAr: "إصلاح تشوّه «خطوط الليزر الأفقية» في خريطة التركيز الحرارية Grad-CAM",
                        titleEn: "Eliminating Horizontal Laser-Stripe Artifacts in Grad-CAM Overlays",
                        problemAr:
                          "أظهرت لقطات الشاشة الحية أن خريطة Grad-CAM كانت ترسم خطوطاً أفقية حادة تشبه أشعة الليزر عبر المسارات بسبب القص المستطيل الصارم وضيق الانتشار الرأسي.",
                        problemEn:
                          "Live screenshots revealed artificial horizontal laser-like bands across leads caused by tight vertical sigma (0.14 × height) and hard rectangular box clipping.",
                        fixAr:
                          "استبدلنا القص الحاد بسُحب غاوسية بيضاوية ناعمة مع تنعيم cv2.GaussianBlur، فصارت الخريطة تركز بدقة بصرية طبيعية على الموجات المرضية فقط.",
                        fixEn:
                          "Replaced hard rectangular clipping with smooth elliptical Gaussian clouds blended via cv2.GaussianBlur for natural, wave-aligned clinical heatmaps.",
                      },
                      {
                        num: "CASE 05",
                        badge: isAr ? "الاستقرار والسرعة · 87× أصغر" : "RELIABILITY · 87× SMALLER PAYLOAD",
                        color: "text-violet-400 border-violet-500/40 bg-violet-500/10",
                        titleAr: "تقليص تضخم استجابة الـ API من 10.8 MB إلى 125 KB والقضاء على التوقفات",
                        titleEn: "Cutting 10.8 MB API Payload Bloat by 87× to Eliminate Production Timeouts",
                        problemAr:
                          "كانت استجابة /analyze-ecg تصل إلى 10.8 MB بسبب إرسال مصفوفات البكسل الكاملة داخل rhythm_strip، مما تسبب في انقطاعات اتصال (timeouts) على الشبكات البطيئة وتحت الضغط.",
                        problemEn:
                          "Serializing raw per-pixel arrays inside rhythm_strip inflated /analyze-ecg responses to 10.8 MB, triggering timeouts under load and slow mobile connections.",
                        fixAr:
                          "صفّينا rhythm_strip إلى ملخصات رقمية مضغوطة (~125 KB — أصغر بـ 87 مرة) بالتوازي مع الانتقال إلى خادم OVHcloud المخصص، فانخفض زمن الاستجابة الوسيط إلى 22.27 ثانية وسجل اختبار 167 حالة 0 انقطاعات (100% HTTP 200).",
                        fixEn:
                          "Filtered rhythm_strip to compact scalar summaries (~125 KB, 87× reduction) alongside dedicated OVHcloud hosting—bringing median latency to 22.27s with 0/167 timeouts.",
                      },
                      {
                        num: "CASE 06",
                        badge: isAr ? "المعالجة المسبقة · STARD-AI" : "PREPROCESSING AUDIT · STARD-AI",
                        color: "text-emerald-400 border-emerald-500/40 bg-emerald-500/10",
                        titleAr: "كشف وتصحيح عدم تطابق المعالجة المسبقة (clean_ink مقابل RGB) والانحياز القياسي",
                        titleEn: "Resolving clean_ink vs. Raw RGB Preprocessing Mismatch & Interval Bias",
                        problemAr:
                          "كشف تدقيق STARD-AI الأولي في 10 ديسمبر 2026 انحيازاً منهجياً (-9.22 bpm في HR و +28.79 ms في QRS) وانخفاض نوعية الطبيعي إلى 51.4% بسبب تمرير صور clean_ink إلى نماذج مُدرّبة على RGB خام.",
                        problemEn:
                          "Our Dec 10, 2026 STARD-AI baseline audit caught a -9.22 bpm HR bias, +28.79 ms QRS bias, and 51.4% normal specificity caused by feeding clean_ink normalized images into RGB-trained weights.",
                        fixAr:
                          "وحدنا مسار المعالجة المسبقة ورفعنا التوافق المعماري إلى v6 مع حراس فسيولوجيين، فقفزت نوعية الطبيعي على صور الموبايل إلى 100% (4/4) وتراجعت الإنذارات الحرجة الكاذبة في ألم الصدر إلى 0/36.",
                        fixEn:
                          "Harmonized preprocessing pipelines and added physiological guards in v6, restoring 100% normal specificity on smartphone photos and 0/36 adversarial chest-pain false criticals.",
                      },
                      {
                        num: "CASE 07",
                        badge: isAr ? "الفصل الصارم وتبسيط الواجهة" : "UX & MODE ISOLATION",
                        color: "text-sky-400 border-sky-500/40 bg-sky-500/10",
                        titleAr: "فصل وضع الطوارئ بالكامل وتنظيف واجهة القياسات المنهجية",
                        titleEn: "Strict Emergency Mode Isolation & Decluttering Clinical Measurements",
                        problemAr:
                          "اختلاط كروت الأعراض مع وضع الطوارئ السريع ووجود نصوص مرجعية وشارات متكررة داخل صندوق القياسات كان يبطئ قراءة الطبيب في الثواني الحرجة.",
                        problemEn:
                          "Clinical context cards overlapping rapid ER triage and repetitive reference pills inside measurements slowed down rapid bedside reading.",
                        fixAr:
                          "فصلنا وضع Emergency كمسار مستقل تماماً (مع زر تبديل مدمج داخل لوحة الصورة، تخطي Grad-CAM لتوفير 5–7 ثوانٍ، ومؤشر ثقة بارز) ونظّفنا صندوق القياسات ليعرض القيم السريرية مباشرة بوضوح.",
                        fixEn:
                          "Isolated Emergency Mode into a dedicated card-free fast-path with an integrated switcher, ~5–7s Grad-CAM skip, prominent Emergency Confidence meter, and a clean measurement grid.",
                      },
                    ].map((item) => (
                      <div key={item.num} className={`rounded-2xl border p-5 space-y-3 ${surfaceCard}`}>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[11px] font-bold text-slate-400">
                            {item.num}
                          </span>
                          <span className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold ${item.color}`}>
                            {item.badge}
                          </span>
                        </div>
                        <h3 className={`text-sm font-bold ${headingText}`}>
                          {isAr ? item.titleAr : item.titleEn}
                        </h3>
                        <div className="grid gap-3 md:grid-cols-2">
                          <div className={`rounded-xl border p-3.5 text-xs leading-relaxed ${subtleBox}`}>
                            <div className="mb-1 flex items-center gap-1.5 font-semibold text-rose-400">
                              <AlertTriangle className="h-3.5 w-3.5" />
                              <span>{isAr ? "المشكلة المرصودة" : "Observed Problem"}</span>
                            </div>
                            <p className={bodyText}>{isAr ? item.problemAr : item.problemEn}</p>
                          </div>
                          <div className={`rounded-xl border p-3.5 text-xs leading-relaxed ${subtleBox}`}>
                            <div className="mb-1 flex items-center gap-1.5 font-semibold text-emerald-400">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>{isAr ? "الحل الجذري والنتيجة" : "Root-Cause Fix & Outcome"}</span>
                            </div>
                            <p className={bodyText}>{isAr ? item.fixAr : item.fixEn}</p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </article>
              )}

              {/* ============================================================ */}
              {/* CHAPTER 07: DATA INTEGRITY, LICENSES & MODEL CARD            */}
              {/* ============================================================ */}
              {activeChapter === "governance" && (
                <article className="space-y-6">
                  <div className="space-y-2">
                    <div className="font-mono text-xs text-rose-400">
                      STAGE 07 · ZERO PATIENT LEAKAGE · CLEAN LICENSES · CLINICAL MODEL CARD
                    </div>
                    <h2 className={`text-xl font-bold sm:text-2xl ${headingText}`}>
                      {isAr
                        ? "المرحلة السابعة: حوكمة البيانات، التراخيص القانونية، الحدود الصريحة، وخصوصية RAM-Only"
                        : "Stage 07: Zero Patient Leakage, Clean Commercial Licenses, Boundaries & Zero-Retention Privacy"}
                    </h2>
                    <p className={`text-sm leading-relaxed ${mutedText}`}>
                      {isAr
                        ? "الأساس القانوني والمنهجي الذي يضمن نظافة التدريب، عدم تسريب أي مريض بين التدريب والاختبار، والتوافق الكامل مع معايير الشفافية الطبية (WHO / FDA Model Card)."
                        : "The methodological and legal foundation guaranteeing zero patient overlap between training and testing, clean commercial-safe dataset licensing, and WHO/FDA-aligned clinical transparency."}
                    </p>
                  </div>

                  {/* Leakage & Isolation Summary */}
                  <div className={`rounded-2xl border p-5 space-y-3 ${surfaceCard}`}>
                    <h3 className={`text-sm font-bold ${headingText}`}>
                      {isAr
                        ? "7.1 عزل المرضى بنسبة 100% (Zero Patient Leakage Audit)"
                        : "7.1 Strict Patient-Level Isolation (0% Patient Leakage)"}
                    </h3>
                    <div className="grid gap-3 sm:grid-cols-3 text-xs">
                      <div className={`rounded-xl border p-3.5 space-y-1 ${subtleBox}`}>
                        <div className="font-mono font-bold text-emerald-400">PTB-XL v1.0.3</div>
                        <div className={bodyText}>
                          {isAr
                            ? "21,799 تسجيلاً / 18,869 مريضاً: تقسيم رسمي صارم (Folds 1–8 تدريب، Fold 9 تحقق 2,183 حالة، Fold 10 اختبار مجمّد) بنسبة تداخل مرضى 0%."
                            : "21,799 records / 18,869 unique patients: official stratified patient split (Folds 1–8 train, Fold 9 val n=2,183, Fold 10 frozen test) with 0% overlap."}
                        </div>
                      </div>
                      <div className={`rounded-xl border p-3.5 space-y-1 ${subtleBox}`}>
                        <div className="font-mono font-bold text-sky-400">Chapman–Shaoxing–Ningbo</div>
                        <div className={bodyText}>
                          {isAr
                            ? "45,152 تخطيط قلب: عزل كامل على مستوى المريض مع مجموعة اختبار محجوزة تماماً (N = 2,065 مريضاً) لتقييم Pacemaker و SVT والنظم."
                            : "45,152 ECGs: strict patient-level split with a locked held-out test set (N = 2,065 patients) for Pacemaker, SVT, and rhythm validation."}
                        </div>
                      </div>
                      <div className={`rounded-xl border p-3.5 space-y-1 ${subtleBox}`}>
                        <div className="font-mono font-bold text-rose-400">PhysioNet MIT / VFDB / CUDB</div>
                        <div className={bodyText}>
                          {isAr
                            ? "عزل صارم لكل رقم مريض (Record-ID Split) في تدريب وتحقق متخصص التوقف القلبي V4.1 لضمان تعميم حقيقي على مرضى جدد."
                            : "Strict record/patient-ID separation in V4.1 Arrest Specialist training and N=500 validation to prevent waveform memorization."}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Clean Dataset Licenses Table */}
                  <div className={`rounded-2xl border overflow-hidden ${surfaceCard}`}>
                    <div
                      className={`border-b px-4 py-3 ${
                        isLight ? "border-slate-200 bg-slate-100/70" : "border-slate-800 bg-slate-900/60"
                      }`}
                    >
                      <div className={`text-xs font-bold ${headingText}`}>
                        {isAr
                          ? "7.2 سجل التراخيص القانونية النظيفة (استبعاد تام لتراخيص ShareAlike)"
                          : "7.2 Dataset License Hygiene (Zero ShareAlike / Copyleft Contamination)"}
                      </div>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-start text-xs">
                        <thead className={`border-b ${isLight ? "border-slate-200 bg-slate-100 text-slate-600" : "border-slate-800 bg-slate-950/60 text-slate-400"}`}>
                          <tr>
                            <th className="px-4 py-2 text-start">{isAr ? "قاعدة البيانات" : "Dataset"}</th>
                            <th className="px-4 py-2 text-center">{isAr ? "الترخيص" : "License"}</th>
                            <th className="px-4 py-2 text-start">{isAr ? "الحالة والدور" : "Status & Role"}</th>
                          </tr>
                        </thead>
                        <tbody className={`divide-y text-[11px] ${isLight ? "divide-slate-200" : "divide-slate-800/80"}`}>
                          {[
                            ["PTB-XL v1.0.3 (Wagner et al.)", "CC BY 4.0", isAr ? "مُعتمد · العمود الفقري الأساسي للتشخيص" : "Approved · Core diagnostic training & frozen Fold 10 test"],
                            ["Chapman–Shaoxing–Ningbo v1.0.0", "CC BY 4.0", isAr ? "مُعتمد · متخصص النظم والتوصيل (45,152 حالة)" : "Approved · Rhythm & conduction specialist (45,152 ECGs)"],
                            ["PhysioNet / CinC Challenge 2021", "CC BY 4.0", isAr ? "مُعتمد · تنوع الأجهزة والمسارات" : "Approved · Multi-vendor generalization"],
                            ["MIT-BIH Arrhythmia, SVDB, VFDB, CUDB", "ODC-By / PhysioNet", isAr ? "مُعتمد · متخصص التوقف القلبي V4.1" : "Approved · V4.1 Arrest Specialist (VF/VT/Asystole)"],
                            ["MIMIC-IV-ECG", "PhysioNet Credentialed", isAr ? "مُعتمد · بديل نظيف لقواعد ShareAlike منذ v5.4" : "Approved · Clean replacement for excluded ShareAlike sources since v5.4"],
                            ["SPHDB (China) & CODE-test (Brazil)", "CC BY 4.0", isAr ? "اختبار خارجي أعمى فقط (0% تدريب)" : "External blinded validation ONLY (0% training)"],
                          ].map(([ds, lic, role]) => (
                            <tr key={ds}>
                              <td className={`px-4 py-2 font-medium ${headingText}`}>{ds}</td>
                              <td className="px-4 py-2 text-center font-mono text-emerald-400">{lic}</td>
                              <td className={`px-4 py-2 ${bodyText}`}>{role}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Model Card: Intended Use, Out-of-Scope, Privacy */}
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className={`rounded-2xl border p-5 space-y-2.5 ${surfaceCard}`}>
                      <div className="text-xs font-bold text-emerald-400">
                        {isAr ? "7.3 الغرض المقصود والنطاق السريري" : "7.3 Intended Use & Clinical Governance"}
                      </div>
                      <ul className={`space-y-1.5 text-xs leading-relaxed ${bodyText}`}>
                        <li>
                          • <strong>{isAr ? "الدور:" : "Role:"}</strong>{" "}
                          {isAr
                            ? "أداة دعم قرار سريري وتعليمي مساعدة للأطباء وأطباء الامتياز وطلاب الطب لقراءة تخطيطات القلب للبالغين."
                            : "Clinical decision-support and educational aid for physicians, house officers, and trainees interpreting adult ECGs."}
                        </li>
                        <li>
                          • <strong>{isAr ? "التصنيف التنظيمي:" : "Regulatory Posture:"}</strong>{" "}
                          {isAr
                            ? "ليست جهازاً طبياً تشخيصياً مستقلاً (Non-SaMD) ولا تُستخدم لاتخاذ قرارات علاجية دون مراجعة وتوقيع الطبيب المعالج."
                            : "Non-SaMD clinical support tool; never intended for autonomous treatment decisions without physician verification."}
                        </li>
                        <li>
                          • <strong>{isAr ? "الإشراف السريري:" : "Clinical Curation:"}</strong>{" "}
                          {isAr
                            ? "تطوير ومراجعة د. محمد إبراهيم عباس (Code Blue Bank) وفق إرشادات AHA/ACC/ESC القياسية."
                            : "Developed and clinically curated by Dr. Mohamed Ibrahim Abbas (Code Blue Bank), aligned with AHA/ACC/ESC guidelines."}
                        </li>
                      </ul>
                    </div>

                    <div className={`rounded-2xl border p-5 space-y-2.5 ${surfaceCard}`}>
                      <div className="text-xs font-bold text-rose-400">
                        {isAr ? "7.4 الحدود الصريحة (Out-of-Scope) والقيود الشفافة" : "7.4 Explicit Out-of-Scope Boundaries & Honest Caveats"}
                      </div>
                      <ul className={`space-y-1.5 text-xs leading-relaxed ${bodyText}`}>
                        <li>
                          • <strong>{isAr ? "الأطفال (< 18 سنة) والهولتر/الساعات الذكية:" : "Pediatrics (<18y) & Wearables/Holter:"}</strong>{" "}
                          {isAr
                            ? "غير معاير للقيم الفسيولوجية للأطفال أو لشرائط المراقبة المستمرة غير المعايرة."
                            : "Not validated for pediatric/neonatal norms or uncalibrated continuous telemetry/wearable strips."}
                        </li>
                        <li>
                          • <strong>{isAr ? "برمجة منظم القلب:" : "Pacemaker Interrogation:"}</strong>{" "}
                          {isAr
                            ? "يرصد النمط المنظّم بدقة عالية (AUROC 0.9825) لكنه لا يفحص أعطال الالتقاط/الاستشعار."
                            : "Detects paced rhythms (AUROC 0.9825) but does not perform device interrogation or failure-to-capture diagnostics."}
                        </li>
                        <li>
                          • <strong>{isAr ? "نقاط التطوير المستمرة:" : "Ongoing Calibration Targets:"}</strong>{" "}
                          {isAr
                            ? "رفع نوعية LVH على الرسوم الرقمية النظيفة (41.9% في SPHDB) وتحسين حساسية موجات دلتا الطفيفة في WPW (66.7%) مع الحفاظ على 0% إنذار كاذب على الطبيعي."
                            : "Tightening LVH voltage specificity on clean digital strips (41.9% on SPHDB) and subtle WPW delta sensitivity (66.7%) while preserving 0% false alarms on normals."}
                        </li>
                      </ul>
                    </div>
                  </div>

                  {/* Zero-Retention Privacy Banner */}
                  <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/8 p-5 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-emerald-400">
                      <ShieldCheck className="h-4 w-4 shrink-0" />
                      <span>
                        {isAr
                          ? "7.5 بنية الخصوصية وعدم الاحتفاظ بالبيانات (Zero-Retention RAM-Only Architecture)"
                          : "7.5 Zero-Retention RAM-Only Privacy Architecture"}
                      </span>
                    </div>
                    <p className={`text-xs leading-relaxed ${bodyText}`}>
                      {isAr
                        ? "تُعالج صور التخطيط لحظياً داخل الذاكرة العشوائية (RAM) فقط على خادم الاستدلال وتُحذف فور إرجاع النتيجة؛ لا يُحفظ أي رسم قلب أو بيانات مريض (PHI) على السيرفر ولا يُعاد استخدام صور المستخدمين في التدريب. سجل الفحوصات الاختياري يُخزّن محلياً داخل متصفح المستخدم فقط (IndexedDB)."
                        : "Uploaded ECG images are processed strictly in volatile server RAM and discarded immediately after inference; zero patient images or PHI are persisted on backend disks or reused for training. Optional scan history stays exclusively inside the user's local browser (IndexedDB)."}
                    </p>
                  </div>
                </article>
              )}

              {/* Sequential Previous / Next Chapter Footer Controls */}
              <div
                className={`mt-8 flex flex-wrap items-center justify-between gap-3 border-t pt-5 ${
                  isLight ? "border-slate-200" : "border-slate-800"
                }`}
              >
                {prevChapter ? (
                  <button
                    type="button"
                    onClick={() => jumpTo(prevChapter.id)}
                    className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold transition cursor-pointer ${
                      isLight
                        ? "border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200"
                        : "border-slate-800 bg-slate-900/70 text-slate-200 hover:border-slate-700 hover:bg-slate-800"
                    }`}
                  >
                    <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
                    <span>
                      {prevChapter.num} · {isAr ? prevChapter.labelAr : prevChapter.labelEn}
                    </span>
                  </button>
                ) : (
                  <div />
                )}

                {nextChapter ? (
                  <button
                    type="button"
                    onClick={() => jumpTo(nextChapter.id)}
                    className="inline-flex items-center gap-2 rounded-xl border border-rose-500/50 bg-rose-500/15 px-4 py-2 text-xs font-semibold text-rose-400 transition hover:bg-rose-500/25 cursor-pointer"
                  >
                    <span>
                      {isAr ? "التالي:" : "Next:"} {nextChapter.num} ·{" "}
                      {isAr ? nextChapter.labelAr : nextChapter.labelEn}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
                  </button>
                ) : (
                  <Link
                    href="/ecg"
                    className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/50 bg-emerald-500/15 px-4 py-2 text-xs font-semibold text-emerald-400 transition hover:bg-emerald-500/25"
                  >
                    <span>{isAr ? "جرّب المحرك الآن" : "Try the ECG Engine Now"}</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                )}
              </div>
            </div>

            {/* Minimal Scientific Footer */}
            <footer
              className={`mt-8 flex flex-wrap items-center justify-between gap-4 border-t pt-5 text-xs ${
                isLight ? "border-slate-200 text-slate-500" : "border-slate-800 text-slate-500"
              }`}
            >
              <div>
                {isAr
                  ? "أداة تعليمية وداعمة للقرار السريري — ليست بديلاً عن تقييم الطبيب المختص."
                  : "Educational & clinical decision-support tool — not a substitute for independent physician judgment."}
              </div>
              <div className="flex items-center gap-4">
                <Link
                  href="/privacy"
                  className="font-medium text-[#fb7185] underline decoration-[#fb7185]/60 hover:text-[#fda4af]"
                >
                  {isAr ? "الخصوصية وإسناد البيانات" : "Privacy & Attributions"}
                </Link>
                <Link
                  href="/contact"
                  className="font-medium text-[#fb7185] underline decoration-[#fb7185]/60 hover:text-[#fda4af]"
                >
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
