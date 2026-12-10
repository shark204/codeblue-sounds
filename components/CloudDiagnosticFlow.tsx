"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Camera,
  Activity,
  ShieldAlert,
  Stethoscope,
  Sparkles,
  Heart,
  Wind,
  Lock,
  ArrowUp,
  ArrowRight,
  Mail,
} from "lucide-react";

interface FlowStage {
  id: string;
  icon: React.ReactNode;
  cloudTitleEn: string;
  cloudTitleAr: string;
  cloudSubEn: string;
  cloudSubAr: string;
  nodesEn: [string, string, string];
  nodesAr: [string, string, string];
  guideTagEn: string;
  guideTagAr: string;
  guideHeadingEn: string;
  guideHeadingAr: string;
  paragraphsEn: string[];
  paragraphsAr: string[];
  badge?: "free" | "pro";
  actionType?: "breath" | "heart" | "ecg";
  isFinal?: boolean;
}

const BURGUNDY = {
  core: "#fda4af",
  rim: "#fb7185",
  strokeLight: "#be123c",
};

/**
 * Open-bottom Cloud outline with ultra-thin, translucent, misty contour
 * AND a luminous light beam travelling directly along the cloud itself.
 */
function OpenBottomCloudSvg({
  uid,
  rim,
  core,
  isLight,
  index,
}: {
  uid: string;
  rim: string;
  core: string;
  isLight: boolean;
  index: number;
}) {
  const openCloudPath =
    "M95 222 H58 C24 222 8 198 8 168 C8 140 26 118 52 112 C50 78 74 52 108 50 C122 20 156 8 196 8 C236 8 268 22 280 50 C316 50 342 76 344 110 C372 116 392 140 392 168 C392 198 374 222 340 222 H305";

  return (
    <svg
      viewBox="0 0 400 235"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-0 w-full h-full overflow-visible"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <filter id={`cb-mist-${uid}`} x="-35%" y="-35%" width="170%" height="170%">
          <feGaussianBlur stdDeviation="4" />
        </filter>
        <filter id={`cb-beam-${uid}`} x="-35%" y="-35%" width="170%" height="170%">
          <feGaussianBlur stdDeviation="3" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Soft misty outer aura */}
      <path
        d={openCloudPath}
        stroke={rim}
        strokeWidth="5.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        opacity={isLight ? 0.18 : 0.28}
        filter={`url(#cb-mist-${uid})`}
      />
      {/* Thin, translucent base contour */}
      <path
        d={openCloudPath}
        stroke={rim}
        strokeWidth="1.3"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        opacity={isLight ? 0.42 : 0.48}
      />
      {/* Short inline light streak (1/4 of previous beam length) racing along the cloud outline */}
      <path
        d={openCloudPath}
        stroke={core}
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        pathLength={1000}
        strokeDasharray="38 1000"
        filter={`url(#cb-beam-${uid})`}
      >
        <animate
          attributeName="stroke-dashoffset"
          from="1038"
          to="-38"
          dur="4.2s"
          begin={`${index * 0.6}s`}
          repeatCount="indefinite"
        />
      </path>
    </svg>
  );
}

export function CloudDiagnosticFlow({
  isAr,
  isLight,
  onLaunchEcg,
  onLaunchBreath,
  onLaunchHeart,
}: {
  isAr: boolean;
  isLight: boolean;
  onLaunchEcg: () => void;
  onLaunchBreath: () => void;
  onLaunchHeart: () => void;
}) {
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [scrollDir, setScrollDir] = useState<"down" | "up">("down");
  const [hasReachedBottom, setHasReachedBottom] = useState<boolean>(false);
  const [showTopBtn, setShowTopBtn] = useState<boolean>(false);

  const sectionRef = useRef<HTMLElement | null>(null);
  const rowRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const scrollTargetRef = useRef<HTMLElement | null>(null);
  const lastTopRef = useRef<number>(0);

  const stages: FlowStage[] = [
    {
      id: "capture",
      icon: <Camera className="w-4 h-4" />,
      cloudTitleEn: "Smart ECG Capture",
      cloudTitleAr: "التقاط وتجهيز رسم القلب",
      cloudSubEn: "Paper, monitor, or PDF in seconds",
      cloudSubAr: "تصوير أو رفع أي تخطيط في ثوانٍ",
      nodesEn: ["Smart Camera Frame", "12-Lead & Single-Lead", "Quick Crop & Compare"],
      nodesAr: ["الكاميرا الذكية وإطار الضبط", "12 قطب أو شريط مفرد", "القص السريع ومقارنة تخطيطين"],
      guideTagEn: "01 · CAPTURE TOOLS",
      guideTagAr: "01 · أدوات الالتقاط",
      guideHeadingEn: "Turn any ECG sheet into a clean bedside study",
      guideHeadingAr: "حوّل أي ورقة رسم قلب إلى حالة تدريبية واضحة",
      paragraphsEn: [
        "Snap any paper strip on the ward. Paste a monitor screenshot, or drop in a PDF.",
        "The guided camera frame removes tilt and harsh flash glare automatically before review begins, while quick cropping and side-by-side serial comparison let you track evolving changes across 12-lead ECGs and single-lead strips.",
      ],
      paragraphsAr: [
        "صوّر أي ورقة رسم قلب في الطوارئ. أو الصق لقطة شاشة أو ارفع ملف PDF فوراً.",
        "يتكفّل إطار الكاميرا الذكي بضبط الميل وإزالة انعكاس الفلاش قبل بدء القراءة، بينما تمنحك أداة القص السريع والمقارنة المتجاورة قدرة واضحة على متابعة تطور التخطيط سواء كان 12 قطب كاملاً أو شريط نظم مفرد.",
      ],
    },
    {
      id: "signals",
      icon: <Activity className="w-4 h-4" />,
      cloudTitleEn: "Measurements & Rhythm",
      cloudTitleAr: "القياسات وانتظام النبض",
      cloudSubEn: "Intervals & rhythm screening",
      cloudSubAr: "استخراج القياسات وفحص انتظام النبض",
      nodesEn: ["HR · PR · QRS · QT", "25 / 50 mm/s Calibration", "Irregular Rhythm Guard"],
      nodesAr: ["النبض والفترات PR / QRS / QT", "ضبط سرعة الورقة 25 / 50", "كشف عدم انتظام النبض (AFib)"],
      guideTagEn: "02 · MEASUREMENTS",
      guideTagAr: "02 · القياسات السريرية",
      guideHeadingEn: "Clear clinical numbers without counting tiny boxes",
      guideHeadingAr: "قياسات دقيقة بدون إضاعة وقت في عدّ المربعات",
      paragraphsEn: [
        "Skip tedious millimeter counting.",
        "Printed intervals at the top of the sheet—HR, PR, QRS, QT, and electrical axis—are extracted cleanly while honoring 25 or 50 mm/s calibration. On single-lead strips, an automatic irregularity guard flags narrow-QRS variability early, and manual overrides stay open whenever you want to verify an interval yourself.",
      ],
      paragraphsAr: [
        "وفّر وقت عدّ المربعات الصغيرة.",
        "تُقرأ قياسات الجهاز المطبوعة أعلى الورقة مثل معدل النبض وفترات PR وQRS وQT والمحور الكهربائي بدقة مع مراعاة سرعة الورقة 25 أو 50 مم/ثانية، كما ينبّهك فاحص الانتظام في الشرائط المفردة مبكراً لاحتمالات الرجفان الأذيني مع بقاء التعديل اليدوي متاحاً للتدريب.",
      ],
    },
    {
      id: "rules",
      icon: <ShieldAlert className="w-4 h-4" />,
      cloudTitleEn: "Fine-Tuned Model & Pitfalls",
      cloudTitleAr: "Clinical Fine-Tuned Model وكشف الفخاخ",
      cloudSubEn: "Explainable patterns + clinical rules",
      cloudSubAr: "رؤية بصرية مدعومة بالقواعد الطبية",
      nodesEn: ["Visual Attention Map", "Lead Reversal Alert", "Clinical Pitfall Rules"],
      nodesAr: ["خريطة تركيز التشخيص", "تنبيه عكس الأقطاب", "قواعد كشف الفخاخ السريرية"],
      guideTagEn: "03 · CLINICAL REASONING",
      guideTagAr: "03 · التفكير الإكلينيكي",
      guideHeadingEn: "See why a diagnosis fits—and catch hidden mimics",
      guideHeadingAr: "اعرف سبب التشخيص واكتشف الفخاخ التي تخدع العين",
      paragraphsEn: [
        "Never settle for a blind answer.",
        "A visual attention overlay highlights the exact leads behind every impression so your eye learns where to look on real patients, while built-in clinical rules screen for limb-lead reversals and dangerous mimics that routinely fool trainees on night shifts.",
      ],
      paragraphsAr: [
        "لا تكتفِ بنتيجة صماء بلا تفسير.",
        "تُظهر لك خريطة التركيز البصري الأقطاب الدقيقة التي بُني عليها الانطباع مباشرة فوق التخطيط، وبالتوازي تفحص القواعد السريرية احتمالات عكس الأقطاب والتشابهات المخادعة التي تربك الأطباء في النبطشيات الليلية.",
      ],
    },
    {
      id: "diagnosis",
      icon: <Sparkles className="w-4 h-4" />,
      cloudTitleEn: "Final ECG Diagnosis",
      cloudTitleAr: "التشخيص النهائي لرسم القلب",
      cloudSubEn: "Ranked differential & bedside plan",
      cloudSubAr: "التشخيص التفريقي وخطة التعامل",
      nodesEn: ["Ranked Differential", "Bedside Pearls", "Investigations & Plan"],
      nodesAr: ["التشخيص التفريقي المرتّب", "درر وملاحظات سريرية", "الفحوصات وخطة التعامل"],
      guideTagEn: "04 · ECG CONCLUSION",
      guideTagAr: "04 · خلاصة تشخيص الـ ECG",
      guideHeadingEn: "From raw ECG tracing to confident clinical mastery",
      guideHeadingAr: "من ورقة رسم القلب إلى قرار إكلينيكي واثق",
      paragraphsEn: [
        "Everything converges here.",
        "Ranked differential possibilities, concise bedside pearls, confirmatory tests, and practical next steps appear in both Arabic and English—built for ward rounds and exam prep, with full privacy because your ECG images are processed in memory and never stored.",
      ],
      paragraphsAr: [
        "هنا تكتمل قراءة التخطيط.",
        "تشخيص تفريقي مرتّب، درر طبية مركّزة، الفحوصات التأكيدية، وخطوات التعامل العملية بالعربية والإنجليزية لمرافقتك في النبطشيات والامتحانات، مع خصوصية تامة لأن صور التخطيط تُعالج لحظياً ولا تُخزّن على أي سيرفر.",
      ],
      isFinal: true,
    },
    {
      id: "breath",
      icon: <Wind className="w-4 h-4" />,
      badge: "free",
      actionType: "breath",
      cloudTitleEn: "Lung & Breath Sounds",
      cloudTitleAr: "أصوات الصدر والتنفس",
      cloudSubEn: "3-View Thoracic Auscultation",
      cloudSubAr: "تسمّع الصدر بثلاث زوايا كاملة",
      nodesEn: ["Anterior / Posterior / Lateral", "Crackles · Wheezes · Rubs", "Numbered Rib Landmarks"],
      nodesAr: ["أمامي · خلفي · جانبي", "خرخرة · أزيز · احتكاك", "ترقيم الأضلاع التشريحي"],
      guideTagEn: "05 · BREATH SOUNDS (FREE)",
      guideTagAr: "05 · أصوات التنفس (مجاني)",
      guideHeadingEn: "Explore every thoracic zone across three views",
      guideHeadingAr: "استكشف كل نقطة تسمّع بالصدر عبر ثلاث زوايا",
      paragraphsEn: [
        "All respiratory sounds and 3-view chest landmarks are 100% free.",
        "Switch smoothly between anterior, posterior, and lateral views with numbered intercostal spaces and special landmarks like Traube's space and Krönig's isthmus while listening to clean, fade-in breath audio.",
      ],
      paragraphsAr: [
        "كل أصوات التنفس ومجسم الصدر ثلاثي الزوايا متاح مجاناً بالكامل.",
        "تنقّل بسهولة بين الصدر الأمامي والخلفي والجانبي مع ترقيم الأضلاع ونقاط مميزة مثل مثلث التسمّع ومساحة تراوب أثناء استماعك للأصوات التنفسية بنقاء عالٍ.",
      ],
    },
    {
      id: "heart",
      icon: <Heart className="w-4 h-4" />,
      badge: "pro",
      actionType: "heart",
      cloudTitleEn: "Heart Sounds & Murmurs",
      cloudTitleAr: "أصوات ولغط القلب",
      cloudSubEn: "Valvular Areas & Radiation",
      cloudSubAr: "البؤر الصمامية ومناطق الانتشار",
      nodesEn: ["Aortic · Pulmonic · Mitral", "S3 / S4 Gallops & Rubs", "Synchronized Pulsing Spots"],
      nodesAr: ["الأورطي · الرئوي · الميترالي", "أصوات S3 / S4 واللغط", "نبض متزامن مع الصوت"],
      guideTagEn: "06 · HEART SOUNDS (PRO)",
      guideTagAr: "06 · أصوات القلب (PRO)",
      guideHeadingEn: "Train your ear on murmurs, gallops, and valve radiation",
      guideHeadingAr: "درّب أذنك على اللغط القلبي ومناطق انتشاره",
      paragraphsEn: [
        "Included exclusively in Code Blue Pro.",
        "Listen across Aortic, Pulmonic, Erb's, Tricuspid, and Mitral areas as active cardiac and carotid radiation spots pulse in real time beside concise clinical notes.",
      ],
      paragraphsAr: [
        "متاحة حصرياً لمشتركي باقة Code Blue Pro.",
        "استمع لكل بؤر القلب من الأورطي والميترالي إلى السباتي والإبط الأيسر، مع نبض متزامن على المجسم وملاحظات سريرية دقيقة لكل لغط قلبي.",
      ],
    },
  ];

  useEffect(() => {
    const syncScrollState = (ev?: Event) => {
      if (ev?.target instanceof HTMLElement && ev.target.scrollHeight > ev.target.clientHeight) {
        scrollTargetRef.current = ev.target;
      }
      const el = scrollTargetRef.current || document.getElementById("cb-landing-scroll");
      const currentTop = el ? el.scrollTop : window.scrollY || 0;
      const maxScroll = el
        ? Math.max(1, el.scrollHeight - el.clientHeight)
        : Math.max(1, document.documentElement.scrollHeight - window.innerHeight);

      if (currentTop > lastTopRef.current + 2) {
        setScrollDir("down");
      } else if (currentTop < lastTopRef.current - 2) {
        setScrollDir("up");
      }
      lastTopRef.current = currentTop;

      if (currentTop >= maxScroll - 80) {
        setHasReachedBottom(true);
      } else if (currentTop < 120) {
        setHasReachedBottom(false);
      }

      const secTop = sectionRef.current?.getBoundingClientRect().top ?? 9999;
      setShowTopBtn(currentTop > 260 || secTop < window.innerHeight * 0.35);

      const vh = window.innerHeight || 900;
      setRevealed((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const s of stages) {
          const rowEl = rowRefs.current[s.id];
          if (!rowEl) continue;
          const r = rowEl.getBoundingClientRect();
          const inView = r.top <= vh * 0.88 && r.bottom >= vh * 0.1;
          if (Boolean(next[s.id]) !== inView) {
            next[s.id] = inView;
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    };

    const rafId = window.requestAnimationFrame(() => {
      const vhInit = window.innerHeight || 900;
      const initVis: Record<string, boolean> = {};
      for (const s of stages) {
        const el = rowRefs.current[s.id];
        if (!el) continue;
        const r = el.getBoundingClientRect();
        initVis[s.id] = r.top <= vhInit * 0.88 && r.bottom >= vhInit * 0.1;
      }
      setRevealed(initVis);
    });

    document.addEventListener("scroll", syncScrollState, { capture: true, passive: true });
    window.addEventListener("resize", () => syncScrollState());
    return () => {
      window.cancelAnimationFrame(rafId);
      document.removeEventListener("scroll", syncScrollState, { capture: true });
    };
  }, []);

  const scrollToTop = () => {
    const target =
      scrollTargetRef.current ||
      document.getElementById("cb-landing-scroll") ||
      (sectionRef.current?.closest('[class*="overflow-y"]') as HTMLElement | null);
    if (target) target.scrollTo({ top: 0, behavior: "smooth" });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const rim = isLight ? BURGUNDY.strokeLight : BURGUNDY.rim;
  const reverseReveal = hasReachedBottom && scrollDir === "up";

  return (
    <section
      ref={sectionRef}
      aria-label={isAr ? "مسار التشخيص والتدريب التفاعلي" : "Interactive Clinical Flow"}
      className="relative w-full max-w-[1440px] mx-auto px-2.5 sm:px-6 md:px-8 lg:px-10 pt-14 pb-12"
    >
      {/* Guaranteed visible slim burgundy scrollbar */}
      <style>{`
        #cb-landing-scroll {
          scrollbar-width: thin !important;
          scrollbar-color: rgba(244, 63, 94, 0.75) rgba(255, 255, 255, 0.05) !important;
        }
        #cb-landing-scroll::-webkit-scrollbar {
          display: block !important;
          width: 8px !important;
        }
        #cb-landing-scroll::-webkit-scrollbar-track {
          background: rgba(255, 255, 255, 0.05) !important;
        }
        #cb-landing-scroll::-webkit-scrollbar-thumb {
          background: linear-gradient(180deg, #e11d48, #9f1239) !important;
          border-radius: 9999px !important;
          border: 1px solid rgba(253, 164, 175, 0.35) !important;
        }
      `}</style>

      {/* No lines between clouds; each cloud glows with its own internal travelling light beam */}
      <div className="relative z-10 space-y-9 sm:space-y-16 lg:space-y-20">
        {stages.map((stage, idx) => {
          const isVis = Boolean(revealed[stage.id]);
          const nodes = isAr ? stage.nodesAr : stage.nodesEn;
          const paragraphs = isAr ? stage.paragraphsAr : stage.paragraphsEn;
          const swapSides = idx % 2 === 1;

          // Smooth, snappy line-by-line vertical fade (top->bottom when scrolling down, bottom->top when scrolling up)
          const bodyLines = paragraphs.flatMap((para) =>
            para
              .split(/(?<=[.!?؟،,])\s+|(?<=—)\s*/)
              .map((s) => s.trim())
              .filter(Boolean)
          );
          const totalLines = 2 + bodyLines.length;
          const stepMs = 75;
          const lineDelay = (idxOrder: number) =>
            (reverseReveal ? Math.max(0, totalLines - 1 - idxOrder) : idxOrder) * stepMs;
          const smoothTrans = (delayMs: number) =>
            `opacity 520ms cubic-bezier(0.16,1,0.3,1) ${delayMs}ms, transform 520ms cubic-bezier(0.16,1,0.3,1) ${delayMs}ms`;

          return (
            <div
              key={stage.id}
              data-stage-id={stage.id}
              ref={(el) => {
                rowRefs.current[stage.id] = el;
              }}
              className="grid grid-cols-12 items-center gap-2 sm:gap-6 lg:gap-10"
            >
              {/* Cloud Column (6 cols on mobile & desktop, alternating sides) */}
              <div
                className={`col-span-6 flex flex-col items-center ${
                  swapSides ? "order-2" : "order-1"
                }`}
              >
                <div
                  className={`relative w-full ${
                    stage.isFinal
                      ? "max-w-[395px] pt-5 sm:pt-10 pb-2.5 sm:pb-5 px-3 sm:px-6"
                      : "max-w-[375px] pt-5 sm:pt-9 pb-2.5 sm:pb-4 px-3 sm:px-6"
                  } text-center`}
                >
                  <OpenBottomCloudSvg
                    uid={stage.id}
                    rim={rim}
                    core={BURGUNDY.core}
                    isLight={isLight}
                    index={idx}
                  />

                  {/* Stepped cloud-shaped text layout: narrow top crown -> wider middle -> widest lower belly */}
                  <div className="relative z-10 flex flex-col items-center">
                    {/* Top Crown Puff (narrowest) */}
                    <div className="max-w-[96px] sm:max-w-[180px] mx-auto flex flex-col items-center">
                      <span className="scale-75 sm:scale-100 mb-0.5" style={{ color: rim }}>{stage.icon}</span>
                      <div className="flex flex-wrap items-center justify-center gap-1">
                        <h3
                          className={`text-[10px] sm:text-[17px] lg:text-[18px] font-black leading-[1.15] tracking-tight ${
                            isLight ? "text-slate-900" : "text-white"
                          }`}
                        >
                          {isAr ? stage.cloudTitleAr : stage.cloudTitleEn}
                        </h3>
                        {stage.badge === "free" && (
                          <span className="rounded-full bg-emerald-500/20 border border-emerald-400/50 px-1.5 py-0.2 text-[7.5px] sm:text-[9.5px] font-black text-emerald-300">
                            {isAr ? "مجاني" : "FREE"}
                          </span>
                        )}
                        {stage.badge === "pro" && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-rose-500/25 border border-rose-400/55 px-1.5 py-0.2 text-[7.5px] sm:text-[9.5px] font-black text-rose-200">
                            <Lock className="w-2 h-2 sm:w-2.5 sm:h-2.5" />
                            PRO
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Upper-Middle Puff (medium width) */}
                    <p
                      className={`max-w-[122px] sm:max-w-[230px] mx-auto mt-0.5 sm:mt-1 mb-1.5 sm:mb-2.5 text-[8px] sm:text-xs leading-[1.2] sm:leading-snug ${
                        isLight ? "text-slate-600" : "text-slate-300"
                      }`}
                    >
                      {isAr ? stage.cloudSubAr : stage.cloudSubEn}
                    </p>

                    {/* Wide Belly (widest part of the cloud) */}
                    <div className="w-full max-w-[144px] sm:max-w-[285px] mx-auto flex flex-col items-center gap-1 sm:gap-2">
                      <div
                        className={`inline-flex items-center justify-center gap-1 sm:gap-1.5 text-[8.5px] sm:text-[13px] font-extrabold leading-tight ${
                          isLight ? "text-slate-900" : "text-white"
                        }`}
                      >
                        <span
                          className="h-1 w-1 sm:h-1.5 sm:w-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: BURGUNDY.core, boxShadow: `0 0 6px ${rim}` }}
                        />
                        <span>{nodes[0]}</span>
                      </div>

                      <div className="grid grid-cols-2 gap-1 sm:gap-3 w-full">
                        {[nodes[1], nodes[2]].map((node, nIdx) => (
                          <div
                            key={nIdx}
                            className={`inline-flex items-center justify-center gap-1 text-[7.5px] sm:text-xs font-semibold leading-[1.15] ${
                              isLight ? "text-slate-700" : "text-slate-200"
                            }`}
                          >
                            <span className="h-1 w-1 sm:h-1.5 sm:w-1.5 rounded-full shrink-0" style={{ backgroundColor: rim }} />
                            <span>{node}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Open-Bottom Action CTA */}
                    {stage.actionType === "breath" && (
                      <div className="mt-1.5 sm:mt-3 flex justify-center">
                        <button
                          type="button"
                          onClick={onLaunchBreath}
                          className="min-h-[22px] sm:min-h-[34px] px-2 sm:px-4 py-0.5 sm:py-1.5 rounded-full border border-emerald-400/55 bg-emerald-500/15 hover:bg-emerald-500/25 font-black text-[8px] sm:text-xs text-emerald-200 inline-flex items-center gap-1 sm:gap-1.5 transition cursor-pointer"
                        >
                          <Wind className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 shrink-0" />
                          <span>{isAr ? "أصوات التنفس (مجاني)" : "Breath Sounds (Free)"}</span>
                        </button>
                      </div>
                    )}

                    {stage.actionType === "heart" && (
                      <div className="mt-1.5 sm:mt-3 flex justify-center">
                        <button
                          type="button"
                          onClick={onLaunchHeart}
                          className="cb-btn-primary min-h-[22px] sm:min-h-[34px] px-2 sm:px-4 py-0.5 sm:py-1.5 rounded-full font-black text-[8px] sm:text-xs inline-flex items-center gap-1 sm:gap-1.5 cursor-pointer"
                        >
                          <Heart className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 shrink-0" />
                          <span>{isAr ? "أصوات القلب (PRO)" : "Heart Sounds (PRO)"}</span>
                        </button>
                      </div>
                    )}

                    {stage.isFinal && (
                      <div className="mt-1.5 sm:mt-3.5 flex justify-center">
                        <button
                          type="button"
                          onClick={onLaunchEcg}
                          className="cb-btn-primary min-h-[24px] sm:min-h-[36px] px-2.5 sm:px-5 py-0.5 sm:py-1.5 rounded-full font-black text-[8.5px] sm:text-xs inline-flex items-center gap-1 sm:gap-1.5 cursor-pointer"
                        >
                          <Sparkles className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 shrink-0" />
                          <span>{isAr ? "ابدأ تشخيص ECG" : "Launch ECG Studio"}</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Explanation Column (6 cols on mobile & desktop, alternating opposite the cloud) */}
              <div
                className={`col-span-6 w-full max-w-[580px] mx-auto space-y-1 sm:space-y-2.5 ${
                  swapSides ? "order-1" : "order-2"
                }`}
              >
                <div
                  className="text-[9px] sm:text-[12.5px] font-black tracking-wider sm:tracking-widest uppercase will-change-[opacity,transform]"
                  style={{
                    color: rim,
                    opacity: isVis ? 1 : 0,
                    transform: isVis ? "translate3d(0,0,0)" : `translate3d(0,${reverseReveal ? "-6px" : "6px"},0)`,
                    transition: smoothTrans(lineDelay(0)),
                  }}
                >
                  {isAr ? stage.guideTagAr : stage.guideTagEn}
                </div>

                <h4
                  className={`text-[12.5px] sm:text-xl lg:text-[22px] font-black leading-[1.25] sm:leading-[1.35] will-change-[opacity,transform] ${
                    isLight ? "text-slate-900" : "text-white"
                  }`}
                  style={{
                    opacity: isVis ? 1 : 0,
                    transform: isVis ? "translate3d(0,0,0)" : `translate3d(0,${reverseReveal ? "-6px" : "6px"},0)`,
                    transition: smoothTrans(lineDelay(1)),
                  }}
                >
                  {isAr ? stage.guideHeadingAr : stage.guideHeadingEn}
                </h4>

                <div className={`space-y-1 text-[10.5px] sm:text-[15px] lg:text-[15.5px] leading-[1.45] sm:leading-[1.75] ${isLight ? "text-slate-600" : "text-slate-300"}`}>
                  {bodyLines.map((line, lIdx) => (
                    <span
                      key={lIdx}
                      className="block will-change-[opacity,transform]"
                      style={{
                        opacity: isVis ? 1 : 0,
                        transform: isVis ? "translate3d(0,0,0)" : `translate3d(0,${reverseReveal ? "-6px" : "6px"},0)`,
                        transition: smoothTrans(lineDelay(2 + lIdx)),
                      }}
                    >
                      {line}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Editorial Footer (Rankdar-style layout, grounded 100% in real Code Blue ECG & Sounds features) */}
      <footer
        className={`mt-24 pt-12 pb-6 border-t ${
          isLight ? "border-slate-200/90 text-slate-700" : "border-white/10 text-slate-300"
        }`}
      >
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 pb-10">
          {/* Brand Column */}
          <div className="md:col-span-3 space-y-3.5">
            <div className="flex items-center gap-2.5">
              <img
                src="/icon-192.png"
                alt="Code Blue: ECG & Sounds"
                className="w-8 h-8 rounded-xl border border-rose-500/40"
              />
              <span className={`font-black text-base tracking-tight ${isLight ? "text-slate-900" : "text-white"}`}>
                Code Blue: ECG &amp; Sounds
              </span>
            </div>
            <p className={`text-xs sm:text-[13px] leading-relaxed max-w-xs ${isLight ? "text-slate-600" : "text-slate-400"}`}>
              {isAr
                ? "منصة تعليمية طبية للأطباء وطلاب الطب: تحليل رسم القلب بنموذج مُدرَّب بدقة (Fine-Tuned Model) ومعمل تفاعلي لأصوات القلب والصدر."
                : "Medical education platform for clinicians and medical students: Fine-Tuned Model ECG analysis paired with interactive heart and lung auscultation."}
            </p>
            <div>
              <button
                type="button"
                onClick={onLaunchEcg}
                className="cb-btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-black cursor-pointer"
              >
                <span>{isAr ? "ابدأ مجاناً" : "Start free"}</span>
                <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
              </button>
              <div className={`mt-2 text-[11px] ${isLight ? "text-slate-500" : "text-slate-400"}`}>
                {isAr
                  ? "تحليل ECG يومي مجاني · أصوات التنفس مجاناً"
                  : "1 free Fine-Tuned Model ECG / day · Free Breath Sounds"}
              </div>
            </div>
            <a
              href="mailto:support@codebluebank.com"
              className={`inline-flex items-center gap-1.5 text-xs font-semibold hover:underline ${
                isLight ? "text-slate-700" : "text-slate-300"
              }`}
            >
              <Mail className="w-3.5 h-3.5 text-rose-400" />
              <span>support@codebluebank.com</span>
            </a>
          </div>

          {/* 4 Grounded Feature, Products & Policy Columns */}
          <div className="md:col-span-9 grid grid-cols-2 lg:grid-cols-4 gap-5 text-xs">
            <div className="space-y-2.5">
              <div className={`font-black tracking-wider uppercase text-[11px] ${isLight ? "text-slate-900" : "text-white"}`}>
                {isAr ? "محرك رسم القلب" : "ECG Fine-Tuned Engine"}
              </div>
              <ul className={`space-y-2 select-none ${isLight ? "text-slate-600" : "text-slate-400"}`}>
                <li>{isAr ? "استوديو الـ 12 قطب" : "12-Lead ECG Studio"}</li>
                <li>{isAr ? "قراءة الشريط المفرد" : "Single-Lead Rhythm Strip"}</li>
                <li>{isAr ? "الكاميرا الذكية والمقارنة" : "Smart Camera & Comparison"}</li>
                <li>{isAr ? "قواعد كشف الفخاخ السريرية" : "Clinical Pitfall Rules"}</li>
              </ul>
            </div>

            <div className="space-y-2.5">
              <div className={`font-black tracking-wider uppercase text-[11px] ${isLight ? "text-slate-900" : "text-white"}`}>
                {isAr ? "معمل السماعة" : "Auscultation Lab"}
              </div>
              <ul className={`space-y-2 select-none ${isLight ? "text-slate-600" : "text-slate-400"}`}>
                <li className="flex items-center gap-1.5">
                  <span>{isAr ? "أصوات التنفس" : "Breath Sounds"}</span>
                  <span className="rounded-full bg-emerald-500/20 border border-emerald-400/45 px-1.5 py-0.2 text-[9px] font-black text-emerald-300">
                    {isAr ? "مجاني" : "FREE"}
                  </span>
                </li>
                <li className="flex items-center gap-1.5">
                  <span>{isAr ? "أصوات ولغط القلب" : "Heart Murmurs"}</span>
                  <span className="rounded-full bg-rose-500/25 border border-rose-400/50 px-1.5 py-0.2 text-[9px] font-black text-rose-200">
                    PRO
                  </span>
                </li>

              </ul>
            </div>

            <div className="space-y-2.5">
              <div className={`font-black tracking-wider uppercase text-[11px] ${isLight ? "text-slate-900" : "text-white"}`}>
                {isAr ? "الخطط والسياسات" : "Plans & Policies"}
              </div>
              <ul className="space-y-2">
                <li>
                  <Link href="/pricing" className="hover:text-rose-400 transition block">
                    {isAr ? "الباقات والأسعار" : "Pricing & Pro Plans"}
                  </Link>
                </li>
                <li>
                  <Link href="/privacy" className="hover:text-rose-400 transition block">
                    {isAr ? "سياسة الخصوصية" : "Privacy Policy"}
                  </Link>
                </li>
                <li>
                  <Link href="/privacy#delete-account" className="hover:text-rose-400 transition block">
                    {isAr ? "حذف الحساب والبيانات" : "Account Deletion"}
                  </Link>
                </li>
                <li>
                  <Link href="/contact" className="hover:text-rose-400 transition block">
                    {isAr ? "تواصل معنا" : "Contact Us"}
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-2.5">
              <div className={`font-black tracking-wider uppercase text-[11px] ${isLight ? "text-slate-900" : "text-white"}`}>
                {isAr ? "منتجاتنا" : "Our Products"}
              </div>
              <ul className={`space-y-2 select-none ${isLight ? "text-slate-600" : "text-slate-400"}`}>
                <li className="flex flex-wrap items-center gap-1.5">
                  <span>{isAr ? "الموقع الرئيسي" : "Code Blue Main QBank"}</span>
                  <span className={`rounded-full border px-1.5 py-0.2 text-[9px] font-black whitespace-nowrap ${isLight ? "bg-amber-100 border-amber-300 text-amber-800" : "bg-amber-500/15 border-amber-400/40 text-amber-300"}`}>
                    {isAr ? "قريبًا" : "Coming Soon"}
                  </span>
                </li>
                <li className="flex flex-wrap items-center gap-1.5">
                  <span>{isAr ? "الأطلس الطبي" : "Code Blue Atlas"}</span>
                  <span className={`rounded-full border px-1.5 py-0.2 text-[9px] font-black whitespace-nowrap ${isLight ? "bg-amber-100 border-amber-300 text-amber-800" : "bg-amber-500/15 border-amber-400/40 text-amber-300"}`}>
                    {isAr ? "قريبًا" : "Coming Soon"}
                  </span>
                </li>
                <li className="flex flex-wrap items-center gap-1.5">
                  <span>{isAr ? "قارئ الأشعة (Radiology Reader)" : "Radiology Reader"}</span>
                  <span className={`rounded-full border px-1.5 py-0.2 text-[9px] font-black whitespace-nowrap ${isLight ? "bg-amber-100 border-amber-300 text-amber-800" : "bg-amber-500/15 border-amber-400/40 text-amber-300"}`}>
                    {isAr ? "قريبًا" : "Coming Soon"}
                  </span>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div
          className={`pt-4 border-t flex flex-wrap items-center justify-between gap-2 text-[11px] ${
            isLight ? "border-slate-200/80 text-slate-500" : "border-white/10 text-slate-400"
          }`}
        >
          <span data-build-sha={(process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA || "local").slice(0, 7)}>© 2026 Code Blue Bank · M.SHARKAWY{process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ? ` · build ${process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA.slice(0, 7)}` : ""}</span>
          <div className="flex flex-wrap items-center gap-3 font-bold">
            <a
              href="/validations"
              className={`hover:underline ${isLight ? "text-emerald-700" : "text-emerald-300"}`}
            >
              {isAr ? "التحقق العلمي (STARD-AI)" : "Clinical Validations (STARD-AI)"}
            </a>
            <span className="opacity-35">•</span>
            <a href="/privacy" className="hover:underline">
              {isAr ? "الخصوصية" : "Privacy"}
            </a>
            <span className="opacity-35">•</span>
            <a href="/contact" className="hover:underline">
              {isAr ? "تواصل معنا" : "Contact"}
            </a>
          </div>
          <span>{isAr ? "للتعليم الطبي والتدريب السريري فقط" : "For medical education & clinical training only"}</span>
        </div>
      </footer>

      {/* Floating Scroll-to-Top Button */}
      <button
        type="button"
        onClick={scrollToTop}
        aria-label={isAr ? "العودة لأعلى الصفحة" : "Back to top"}
        title={isAr ? "العودة لأعلى الصفحة" : "Back to top"}
        className={`fixed bottom-5 z-50 flex h-11 w-11 items-center justify-center rounded-full border backdrop-blur-xl transition-all duration-300 cursor-pointer ${
          isAr ? "left-5" : "right-5"
        } ${
          showTopBtn ? "opacity-100 translate-y-0 pointer-events-auto" : "opacity-0 translate-y-4 pointer-events-none"
        } ${
          isLight
            ? "bg-white/90 border-rose-300 text-[#9f1239] shadow-lg hover:bg-rose-50"
            : "bg-slate-950/85 border-rose-400/45 text-rose-200 shadow-[0_0_24px_rgba(244,63,94,0.35)] hover:bg-rose-950/80"
        }`}
      >
        <ArrowUp className="w-5 h-5" />
      </button>
    </section>
  );
}
