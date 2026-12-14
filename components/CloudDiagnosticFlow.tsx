"use client";
import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CriticalAnalyticsVisual, ClinicalCoverageCalendarVisual } from "@/components/DiagnosticFlowVisuals";
import {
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
  visualKind: "icon" | "cloud" | "analytics" | "calendar";
  artworkSrc?: string;
  icon?: React.ReactNode;
  cloudTitleEn?: string;
  cloudTitleAr?: string;
  cloudSubEn?: string;
  cloudSubAr?: string;
  nodesEn?: [string, string, string];
  nodesAr?: [string, string, string];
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
      <path
        d={openCloudPath}
        stroke={rim}
        strokeWidth="1.3"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        opacity={isLight ? 0.42 : 0.48}
      />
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
function BurgundyCrystalEmblem({
  src,
  alt,
  isLight,
  index,
}: {
  src: string;
  alt: string;
  isLight: boolean;
  index: number;
}) {
  const maskStyle: React.CSSProperties = {
    WebkitMaskImage: `url('${src}')`,
    maskImage: `url('${src}')`,
    WebkitMaskSize: "contain",
    maskSize: "contain",
    WebkitMaskRepeat: "no-repeat",
    maskRepeat: "no-repeat",
    WebkitMaskPosition: "center",
    maskPosition: "center",
    animationDelay: `${index * 1.6}s`,
  };
  return (
    <div className="relative flex items-center justify-center w-[180px] h-[180px] max-w-full aspect-square sm:w-[285px] sm:h-[285px] md:w-[345px] md:h-[345px] lg:w-[385px] lg:h-[385px] group">
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-4 rounded-full blur-3xl transition-opacity duration-500 ${
          isLight ? "bg-[#be123c]/14 group-hover:bg-[#be123c]/20" : "bg-[#9f1239]/30 group-hover:bg-[#be123c]/40"
        }`}
      />
      <div className="relative w-full h-full transition-transform duration-500 group-hover:-translate-y-1.5 group-hover:scale-[1.03]">
        <img
          src={src}
          alt={alt}
          draggable={false}
          className={`relative w-full h-full object-contain select-none ${
            isLight
              ? "brightness-95 contrast-110 drop-shadow-[0_14px_24px_rgba(136,19,55,0.26)]"
              : "opacity-95 drop-shadow-[0_0_28px_rgba(190,18,60,0.52)]"
          }`}
        />
        <div
          aria-hidden="true"
          style={maskStyle}
          className="cb-emblem-impulse pointer-events-none absolute inset-0 mix-blend-screen drop-shadow-[0_0_12px_rgba(251,113,133,0.9)]"
        />
      </div>
    </div>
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
  const [rowProgress, setRowProgress] = useState<Record<string, number>>({});
  const [scrollDir, setScrollDir] = useState<"down" | "up">("down");
  const [hasReachedBottom, setHasReachedBottom] = useState<boolean>(false);
  const [showTopBtn, setShowTopBtn] = useState<boolean>(false);
  const sectionRef = useRef<HTMLElement | null>(null);
  const rowRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const scrollTargetRef = useRef<HTMLElement | null>(null);
  const lastTopRef = useRef<number>(0);
  const stages: FlowStage[] = [
    {
      id: "step1-capture-grid",
      visualKind: "icon",
      artworkSrc: "/flow-step-1.png",
      guideTagEn: "01 · CAPTURE, GRID & HEADER OCR",
      guideTagAr: "01 · الالتقاط ومعايرة الشبكة والقياسات",
      guideHeadingEn: "Real-world ECG capture with millimeter-grade grid calibration",
      guideHeadingAr: "التقاط واقعي لأي تخطيط مع معايرة ملليمترية دقيقة للشبكة",
      paragraphsEn: [
        "Snap tilted paper strips, dark ICU monitors, or drop in a PDF.",
        "The preprocessing pipeline dewarps phone photos, inverts dark screens, detects LA–RA limb-lead reversals automatically, and locks millimeter scale with grid-consensus-v5 while extracting HR, PR, QRS, QT/QTc, and electrical axis from machine headers or calibrated waveforms at 25 or 50 mm/s.",
      ],
      paragraphsAr: [
        "صوّر أي ورقة رسم قلب مايلة أو شاشة مونيتور داكنة أو ارفع ملف PDF فوراً.",
        "تقوم مرحلة التجهيز بفرد الورق المائل، عكس شاشات العناية، كشف تبديل أقطاب الأطراف (LA–RA) تلقائياً، وضبط مقياس الملليمتر عبر grid-consensus-v5 مع قراءة HR وPR وQRS وQT/QTc والمحور الكهربائي من الهيدر أو قياسها آلياً مع مراعاة سرعة 25 أو 50 مم/ثانية.",
      ],
    },
    {
      id: "step2-four-models",
      visualKind: "icon",
      artworkSrc: "/flow-step-2.png",
      guideTagEn: "02 · 5-MODEL SPECIALIST ENSEMBLE",
      guideTagAr: "02 · منظومة الـ 5 نماذج المتخصصة",
      guideHeadingEn: "Five coordinated neural modules mapped to 37+ diagnostic codes",
      guideHeadingAr: "خمسة نماذج متخصصة تعمل بالتوازي لتغطية 37+ كوداً تشخيصياً",
      paragraphsEn: [
        "No single model is asked to do everything alone.",
        "Code Blue runs five specialized neural diagnostic modules in parallel—a Core Multi-Label Engine, a Broad-Spectrum Morphology Classifier, a Rhythm & Conduction Specialist (trained on 45,000+ multi-center ECGs), an Acute Coronary & ST-Mimic Specialist, and a Rare Emergency & Channelopathy Specialist—unified into 37 canonical diagnostic codes and 45 clinical display forms.",
      ],
      paragraphsAr: [
        "لا نعتمد على نموذج واحد يحاول قراءة كل شيء بمفرده.",
        "يشغّل Code Blue خمسة نماذج تشخيصية متخصصة بالتوازي: محرك التشخيص الأساسي متعدد الفئات، ومصنّف المورفولوجيا الواسع، ومتخصص النظم والتوصيل القلبي (مُدرّب على +45,000 تخطيط متعدد المراكز)، ومتخصص الجلطات الحادة والمتشابهات، ومتخصص الطوارئ النادرة والـ Channelopathies — لتخرج موحّدة في 37 كوداً تشخيصياً و45 صيغة سريرية.",
      ],
    },
    {
      id: "step3-fusion-cards",
      visualKind: "icon",
      artworkSrc: "/flow-step-3.png",
      guideTagEn: "03 · CLINICAL CARDS & HYBRID FUSION",
      guideTagAr: "03 · الكروت السريرية وقواعد الدمج الحتمية",
      guideHeadingEn: "Adaptive clinical context, deterministic rules, and active Grad-CAM",
      guideHeadingAr: "سياق إكلينيكي تكيفي وقواعد طوارئ حتمية مع خريطة Grad-CAM",
      paragraphsEn: [
        "Patterns alone can mislead without the patient in front of you.",
        "Scoped clinical cards activate only when vitals or symptoms change management—resolving look-alikes such as Pericarditis vs STEMI, pain-free Wellens, and Hyperkalemia—while deterministic emergency rules enforce STEMI-over-NSTEMI precedence and active Grad-CAM pinpoints the top-3 culprit leads on your tracing.",
      ],
      paragraphsAr: [
        "الشكل وحده قد يخدع العين بدون السياق السريري للمريض.",
        "تُستخدم البطاقات السريرية التكيفية عندما تؤثر الأعراض أو العلامات الحيوية على القرار لحسم المتشابهات مثل Pericarditis مقابل STEMI وWellens وHyperkalemia، بينما تفرض قواعد الطوارئ الحتمية أولوية STEMI فوق NSTEMI وتحدد خريطة Grad-CAM أعلى 3 أقطاب مسؤولة عن التشخيص.",
      ],
    },
    {
      id: "step4-ovh-certainty",
      visualKind: "icon",
      artworkSrc: "/flow-step-4.png",
      guideTagEn: "04 · DEDICATED ENGINE & CERTAINTY GATE",
      guideTagAr: "04 · بنية OVH المخصصة وبوابة اليقين",
      guideHeadingEn: "Dedicated OVHcloud inference with a certainty gate that refuses to guess",
      guideHeadingAr: "بنية إنتاج مخصصة على OVHcloud وبوابة يقين ترفض التخمين",
      paragraphsEn: [
        "Built for real speed, strict privacy, and audited clinical honesty.",
        "Inference runs on dedicated OVHcloud infrastructure with Platt-calibrated probabilities, explicit measurement provenance, and a STARD-AI certainty gate validated across 244+ unseen clinical cases—processing every ECG strictly in memory so your patient images are never stored.",
      ],
      paragraphsAr: [
        "مبني للسرعة الفعلية والخصوصية التامة والصدق الإكلينيكي المُختبَر.",
        "تعمل النماذج على خوادم OVHcloud مخصصة مع احتمالات معايرة بـ Platt Scaling ووسم صريح لمصدر كل قياس وبوابة يقين STARD-AI مُختبَرة على أكثر من 244 حالة سريرية غير مرئية، مع معالجة لحظية في الذاكرة فقط دون تخزين أي صورة تخطيط على الإطلاق.",
      ],
    },
    {
      id: "diagnosis",
      visualKind: "cloud",
      icon: <Sparkles className="w-4 h-4" />,
      cloudTitleEn: "Final ECG Diagnosis",
      cloudTitleAr: "التشخيص النهائي لرسم القلب",
      cloudSubEn: "Ranked differential & bedside plan",
      cloudSubAr: "التشخيص التفريقي وخطة التعامل",
      nodesEn: ["Ranked Differential", "Bedside Pearls", "Investigations & Plan"],
      nodesAr: ["التشخيص التفريقي المرتّب", "نقاط إكلينيكية مركّزة", "الفحوصات وخطة التعامل"],
      guideTagEn: "05 · LAUNCH ECG STUDIO",
      guideTagAr: "05 · ابدأ تشخيص رسم القلب",
      guideHeadingEn: "From raw ECG tracing to confident clinical mastery",
      guideHeadingAr: "من ورقة رسم القلب إلى قرار إكلينيكي واثق",
      paragraphsEn: [
        "Everything converges here.",
        "Ranked differential possibilities, concise bedside pearls, confirmatory tests, and practical next steps appear in both Arabic and English—built for ward rounds and exam prep, with full privacy because your ECG images are processed in memory and never stored.",
      ],
      paragraphsAr: [
        "هنا تكتمل قراءة التخطيط.",
        "تشخيص تفريقي مرتّب، نقاط إكلينيكية مركّزة، الفحوصات التأكيدية، وخطوات التعامل العملية بالعربية والإنجليزية لمرافقتك في النبطشيات والامتحانات، مع خصوصية تامة لأن صور التخطيط تُعالج لحظياً ولا تُخزّن على أي سيرفر.",
      ],
      isFinal: true,
    },
    {
      id: "analytics-critical",
      visualKind: "analytics",
      guideTagEn: "06 · CRITICAL ACCURACY",
      guideTagAr: "06 · دقة رصد أخطر الأمراض",
      guideHeadingEn: "Built first so life-threatening emergencies aren't missed",
      guideHeadingAr: "مصمّم أولاً لرصد أخطر طوارئ القلب دون تأخير",
      paragraphsEn: [
        "Each column shows real tested accuracy on 243 real ECGs—starting at 63.4% for urgency level and 71.4% from the image alone, then climbing to 78.4% once you add patient symptoms.",
        "For life-threatening emergencies like STEMI heart attacks, Ventricular Tachycardia (VT), and Complete Heart Block (CHB), critical detection reaches 80% with symptom cards—backed by 100% safety with zero false critical alarms on normal ECGs and 100% blind acute injury detection.",
      ],
      paragraphsAr: [
        "توضح الأعمدة نسب النجاح الحقيقية على 243 رسم قلب حقيقي: 63.4% لتحديد درجة الخطورة، و71.4% للتشخيص من الصورة وحدها، وترتفع إلى 78.4% عند إضافة أعراض المريض.",
        "في أخطر الطوارئ مثل الجلطة الحادة (STEMI) والتسارع البطيني (VT) وتوقف التوصيل الكامل (CHB)، يصل رصد الحالات الحرجة إلى 80% مع كروت الأعراض، مع 100% أمان دون أي إنذار حرج كاذب على التخطيط السليم، والتقاط 100% من حالات الإصابة الحادة.",
      ],
    },
    {
      id: "clinical-calendar",
      visualKind: "calendar",
      guideTagEn: "07 · FULL DIAGNOSTIC CALENDAR & + CARDS",
      guideTagAr: "07 · تقويم كل الأمراض وكروت السياق (+ Cards)",
      guideHeadingEn: "35+ cardiac conditions mapped—with + Cards unlocking context-dependent traps",
      guideHeadingAr: "أكثر من 35 تشخيصاً قلبياً في خريطة واحدة—مع + Cards لحسم التشخيصات المتشابهة",
      paragraphsEn: [
        "Not every dangerous ECG declares itself on paper alone.",
        "The calendar displays all 35+ conditions diagnosed by our 5-specialist engine, while the green-circled tiles marked + Cards highlight context-gated diagnoses like Hyperkalemia (CKD/DKA), HCM (young athlete), Pulmonary Embolism, Pericarditis, and unstable AFib/OMI that safely unlock or escalate once you tap the patient's bedside card.",
      ],
      paragraphsAr: [
        "ليس كل تخطيط خطير يكشف عن نفسه بالورقة وحدها.",
        "يعرض التقويم كل الأمراض التي يشخصها محركنا ذو الـ 5 نماذج متخصصة، بينما الدوائر الخضراء وفوقها + Cards تميّز الحالات التي تعتمد على السياق السريري مثل Hyperkalemia (CKD/DKA) وتضخم العضلة HCM والجلطة الرئوية PE وPericarditis وOMI، فتُحسم بدقة وأمان فور تفعيل كارت المريض.",
      ],
    },
    {
      id: "breath",
      visualKind: "cloud",
      icon: <Wind className="w-4 h-4" />,
      badge: "free",
      actionType: "breath",
      cloudTitleEn: "Lung & Breath Sounds",
      cloudTitleAr: "أصوات الصدر والتنفس",
      cloudSubEn: "3-View Thoracic Auscultation",
      cloudSubAr: "تسمّع الصدر بثلاث زوايا كاملة",
      nodesEn: ["Anterior / Posterior / Lateral", "Crackles · Wheezes · Rubs", "Numbered Rib Landmarks"],
      nodesAr: ["أمامي · خلفي · جانبي", "خرخرة · أزيز · احتكاك", "ترقيم الأضلاع التشريحي"],
      guideTagEn: "08 · BREATH SOUNDS (FREE)",
      guideTagAr: "08 · أصوات التنفس (مجاني)",
      guideHeadingEn: "Explore every thoracic zone across three views",
      guideHeadingAr: "استكشف كل نقطة تسمّع بالصدر عبر ثلاث زوايا",
      paragraphsEn: [
        "All respiratory sounds and 3-view chest landmarks are 100% free.",
        "Switch smoothly between anterior, posterior, and lateral views with numbered intercostal spaces and special landmarks like Traube's space and Krönig's isthmus while listening to clean, fade-in breath audio.",
      ],
      paragraphsAr: [
        "كل أصوات التنفس ومجسم الصدر ثلاثي الزوايا متاح مجاناً بالكامل.",
        "تنقّل بسهولة بين الصدر الأمامي والخلفي والجانبي مع ترقيم الأضلاع ونقاط تشريحية مميزة مثل Triangle of Auscultation وTraube's space أثناء استماعك للأصوات التنفسية بنقاء عالٍ.",
      ],
    },
    {
      id: "heart",
      visualKind: "cloud",
      icon: <Heart className="w-4 h-4" />,
      badge: "pro",
      actionType: "heart",
      cloudTitleEn: "Heart Sounds & Murmurs",
      cloudTitleAr: "أصوات واضطرابات القلب",
      cloudSubEn: "Valvular Areas & Radiation",
      cloudSubAr: "البؤر الصمامية ومناطق الانتشار",
      nodesEn: ["Aortic · Pulmonic · Mitral", "S3 / S4 Gallops & Rubs", "Synchronized Pulsing Spots"],
      nodesAr: ["الأورطي · الرئوي · الميترالي", "أصوات S3 / S4 والاضطرابات القلبية", "نبض متزامن مع الصوت"],
      guideTagEn: "09 · HEART SOUNDS (PRO)",
      guideTagAr: "09 · أصوات القلب (PRO)",
      guideHeadingEn: "Train your ear on murmurs, gallops, and valve radiation",
      guideHeadingAr: "درّب أذنك على الاضطرابات القلبية ومناطق انتشارها",
      paragraphsEn: [
        "Included exclusively in Code Blue Pro.",
        "Listen across Aortic, Pulmonic, Erb's, Tricuspid, and Mitral areas as active cardiac and carotid radiation spots pulse in real time beside concise clinical notes.",
      ],
      paragraphsAr: [
        "متاحة حصرياً لمشتركي باقة Code Blue Pro.",
        "استمع لكل بؤر القلب من الأورطي والميترالي إلى السباتي والـ Left Mid-Axillary Line، مع نبض متزامن على المجسم وملاحظات إكلينيكية دقيقة لكل اضطراب قلبي.",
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
      const nextProg: Record<string, number> = {};
      setRevealed((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const s of stages) {
          const rowEl = rowRefs.current[s.id];
          if (!rowEl) continue;
          const r = rowEl.getBoundingClientRect();
          const inView = r.top <= vh * 0.90 && r.bottom >= vh * 0.08;
          if (Boolean(next[s.id]) !== inView) {
            next[s.id] = inView;
            changed = true;
          }
          const raw = (vh * 0.88 - r.top) / (vh * 0.56);
          nextProg[s.id] = Math.round(Math.max(0, Math.min(1, raw)) * 100) / 100;
        }
        return changed ? next : prev;
      });
      setRowProgress((prev) => {
        let diff = false;
        for (const k of Object.keys(nextProg)) {
          if (prev[k] !== nextProg[k]) {
            diff = true;
            break;
          }
        }
        return diff ? { ...prev, ...nextProg } : prev;
      });
    };
    const rafId = window.requestAnimationFrame(() => {
      const vhInit = window.innerHeight || 900;
      const initVis: Record<string, boolean> = {};
      const initProg: Record<string, number> = {};
      for (const s of stages) {
        const el = rowRefs.current[s.id];
        if (!el) continue;
        const r = el.getBoundingClientRect();
        initVis[s.id] = r.top <= vhInit * 0.90 && r.bottom >= vhInit * 0.08;
        const raw = (vhInit * 0.88 - r.top) / (vhInit * 0.56);
        initProg[s.id] = Math.round(Math.max(0, Math.min(1, raw)) * 100) / 100;
      }
      setRevealed(initVis);
      setRowProgress(initProg);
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
      className="relative w-full max-w-[1220px] mx-auto px-3 sm:px-6 md:px-8 lg:px-10 pt-14 pb-12"
    >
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
        @keyframes cbEmblemImpulse {
          0% { background-position: 50% 135%; opacity: 0; }
          8% { opacity: 0.85; }
          52% { background-position: 50% -25%; opacity: 0.8; }
          62% { background-position: 50% -45%; opacity: 0; }
          100% { background-position: 50% -45%; opacity: 0; }
        }
        .cb-emblem-impulse {
          background-image: linear-gradient(
            to top,
            transparent 0%,
            rgba(190, 18, 60, 0.30) 36%,
            rgba(253, 164, 175, 0.88) 48%,
            rgba(255, 241, 242, 0.98) 51%,
            rgba(251, 113, 133, 0.78) 55%,
            transparent 70%
          );
          background-size: 100% 340%;
          background-repeat: no-repeat;
          animation: cbEmblemImpulse 9s cubic-bezier(0.32, 0.04, 0.25, 1) infinite;
        }
      `}</style>

      <div className="relative z-10 space-y-14 sm:space-y-20 lg:space-y-24">
        {stages.map((stage, idx) => {
          const isVis = Boolean(revealed[stage.id]);
          const prog = rowProgress[stage.id] ?? (isVis ? 1 : 0);
          const nodes = isAr ? stage.nodesAr : stage.nodesEn;
          const paragraphs = isAr ? stage.paragraphsAr : stage.paragraphsEn;
          const swapSides = idx % 2 === 1;
          const stepNum = String(idx + 1).padStart(2, "0");

          const paraWords = paragraphs.map((p) => p.trim().split(/\s+/).filter(Boolean));
          const totalWords = Math.max(1, paraWords.reduce((acc, w) => acc + w.length, 0));
          const isHighlightToken = (raw: string) =>
            /^(HR|PR|QRS|QT\/QTc|QTc|ECG|ICU|PDF|OCR|LA–RA|STEMI|NSTEMI|Grad-CAM|CRITICAL|URGENT|PRO|FREE|mm\/s|25|50|37|45|grid-consensus-v5|12-lead|Wellens|Sgarbossa|Pericarditis|Hyperkalemia|Channelopathies|v5\.11|OMI|VT|CHB|HCM|Cards|243|100%)[.,;:،؟)]*$/i.test(raw);

          const smoothTrans = (delayMs: number) =>
            `opacity 520ms cubic-bezier(0.16,1,0.3,1) ${delayMs}ms, transform 520ms cubic-bezier(0.16,1,0.3,1) ${delayMs}ms`;

          return (
            <div
              key={stage.id}
              data-stage-id={stage.id}
              ref={(el) => {
                rowRefs.current[stage.id] = el;
              }}
              className="relative grid grid-cols-12 items-center gap-3 sm:gap-5 lg:gap-7"
            >
              {stage.visualKind === "icon" && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[72%] h-[160px] sm:h-[220px] rounded-full blur-3xl transition-opacity duration-500"
                  style={{
                    background: isLight
                      ? "radial-gradient(ellipse at center, rgba(190,18,60,0.08) 0%, transparent 72%)"
                      : "radial-gradient(ellipse at center, rgba(225,29,72,0.14) 0%, transparent 72%)",
                    opacity: 0.35 + prog * 0.65,
                  }}
                />
              )}

              <div
                className={`${
                  stage.visualKind === "analytics" || stage.visualKind === "calendar"
                    ? "col-span-12 lg:col-span-6"
                    : stage.visualKind === "icon"
                      ? "col-span-5"
                      : "col-span-6"
                } relative z-10 flex flex-col items-center ${
                  swapSides ? "lg:order-2" : "lg:order-1"
                }`}
              >
                {stage.visualKind === "analytics" ? (
                  <CriticalAnalyticsVisual progress={prog} isLight={isLight} isAr={isAr} />
                ) : stage.visualKind === "calendar" ? (
                  <ClinicalCoverageCalendarVisual progress={prog} isLight={isLight} isAr={isAr} />
                ) : stage.visualKind === "icon" && stage.artworkSrc ? (
                  <div
                    className="w-full flex justify-center will-change-transform transition-transform duration-150 ease-out"
                    style={{
                      transform: `translate3d(0, ${((1 - prog) * 16).toFixed(1)}px, 0) scale(${(0.92 + prog * 0.1).toFixed(3)})`,
                      filter: isLight
                        ? "none"
                        : `drop-shadow(0 0 ${(14 + prog * 22).toFixed(0)}px rgba(244,63,94,${(0.18 + prog * 0.28).toFixed(2)}))`,
                    }}
                  >
                    <BurgundyCrystalEmblem
                      src={stage.artworkSrc}
                      alt={isAr ? stage.guideHeadingAr : stage.guideHeadingEn}
                      isLight={isLight}
                      index={idx}
                    />
                  </div>
                ) : (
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

                    <div className="relative z-10 flex flex-col items-center">
                      <div className="max-w-[96px] sm:max-w-[180px] mx-auto flex flex-col items-center">
                        <span className="scale-75 sm:scale-100 mb-0.5" style={{ color: rim }}>
                          {stage.icon}
                        </span>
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

                      <p
                        className={`max-w-[122px] sm:max-w-[230px] mx-auto mt-0.5 sm:mt-1 mb-1.5 sm:mb-2.5 text-[8px] sm:text-xs leading-[1.2] sm:leading-snug ${
                          isLight ? "text-slate-600" : "text-slate-300"
                        }`}
                      >
                        {isAr ? stage.cloudSubAr : stage.cloudSubEn}
                      </p>

                      {nodes && (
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
                                <span
                                  className="h-1 w-1 sm:h-1.5 sm:w-1.5 rounded-full shrink-0"
                                  style={{ backgroundColor: rim }}
                                />
                                <span>{node}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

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
                )}
              </div>

              <div
                className={`${
                  stage.visualKind === "analytics" || stage.visualKind === "calendar"
                    ? "col-span-12 lg:col-span-6"
                    : stage.visualKind === "icon"
                      ? "col-span-7"
                      : "col-span-6"
                } relative z-10 w-full max-w-[600px] ${
                  swapSides ? "lg:order-1 md:ms-auto" : "lg:order-2 md:me-auto"
                } space-y-2 sm:space-y-3.5`}
              >
                <span
                  aria-hidden="true"
                  className={`pointer-events-none select-none hidden sm:block absolute -top-9 ${
                    isAr ? "right-0" : "left-0"
                  } font-black text-[76px] lg:text-[96px] leading-none tracking-tighter ${
                    isLight ? "text-rose-900/[0.06]" : "text-rose-200/[0.055]"
                  }`}
                >
                  {stepNum}
                </span>

                <div
                  className="relative flex items-center gap-2.5 will-change-[opacity,transform]"
                  style={{
                    opacity: Math.max(0.25, Math.min(1, prog * 1.8)),
                    transform: `translate3d(0, ${((1 - Math.min(1, prog * 1.8)) * (reverseReveal ? -6 : 6)).toFixed(1)}px, 0)`,
                    transition: smoothTrans(0),
                  }}
                >
                  <span
                    aria-hidden="true"
                    className="hidden sm:inline-block h-[1.5px] w-7 lg:w-10 rounded-full origin-left transition-transform duration-200"
                    style={{
                      background: `linear-gradient(90deg, ${rim}, transparent)`,
                      transform: `scaleX(${Math.max(0.15, Math.min(1, prog * 1.4)).toFixed(2)})`,
                    }}
                  />
                  <span
                    className="text-[9.5px] sm:text-[12px] font-black tracking-wider sm:tracking-[0.16em] uppercase"
                    style={{ color: rim }}
                  >
                    {isAr ? stage.guideTagAr : stage.guideTagEn}
                  </span>
                </div>

                <h4
                  className={`relative text-[13.5px] sm:text-2xl lg:text-[26px] font-black leading-[1.22] sm:leading-[1.28] tracking-tight will-change-[opacity,transform] ${
                    isLight ? "text-slate-900" : "text-white"
                  }`}
                  style={{
                    opacity: Math.max(0.28, Math.min(1, (prog - 0.04) * 1.7)),
                    transform: `translate3d(0, ${((1 - Math.min(1, prog * 1.5)) * (reverseReveal ? -8 : 8)).toFixed(1)}px, 0)`,
                    transition: smoothTrans(40),
                  }}
                >
                  {isAr ? stage.guideHeadingAr : stage.guideHeadingEn}
                </h4>

                <div
                  className={`relative space-y-2.5 sm:space-y-3 text-[11px] sm:text-[15.5px] lg:text-[16.5px] leading-[1.6] sm:leading-[1.8] ${
                    isLight ? "text-slate-700" : "text-slate-200"
                  }`}
                >
                  {(() => {
                    let wordCursor = 0;
                    return paraWords.map((words, pIdx) => (
                      <p key={pIdx} className="m-0">
                        {words.map((word, wIdx) => {
                          const globalIdx = wordCursor++;
                          const wordStart = (globalIdx / totalWords) * 0.78;
                          const lit = Math.max(0, Math.min(1, (prog - wordStart) / 0.22));
                          const opacityVal = Number((0.2 + lit * 0.8).toFixed(2));
                          const highlight = isHighlightToken(word);
                          return (
                            <React.Fragment key={wIdx}>
                              <span
                                className={
                                  highlight
                                    ? isLight
                                      ? "font-semibold text-rose-700"
                                      : "font-semibold text-rose-200"
                                    : undefined
                                }
                                style={{
                                  opacity: opacityVal,
                                  transition: "opacity 160ms ease-out",
                                }}
                              >
                                {word}
                              </span>
                              {wIdx < words.length - 1 ? " " : ""}
                            </React.Fragment>
                          );
                        })}
                      </p>
                    ));
                  })()}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <footer
        className={`mt-24 pt-12 pb-6 border-t ${
          isLight ? "border-slate-200/90 text-slate-700" : "border-white/10 text-slate-300"
        }`}
      >
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 pb-10">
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
                ? "منصة تعليمية طبية للأطباء وطلاب الطب: تحليل رسم القلب بمنظومة نماذج متخصصة ومعمل تفاعلي لأصوات القلب والصدر."
                : "Medical education platform for clinicians and medical students: multi-specialist ECG analysis paired with interactive heart and lung auscultation."}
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
                  : "1 free ECG analysis / day · Free Breath Sounds"}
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

          <div className="md:col-span-9 grid grid-cols-2 lg:grid-cols-4 gap-5 text-xs">
            <div className="space-y-2.5">
              <div className={`font-black tracking-wider uppercase text-[11px] ${isLight ? "text-slate-900" : "text-white"}`}>
                {isAr ? "محرك رسم القلب" : "ECG Diagnostic Engine"}
              </div>
              <ul className={`space-y-2 select-none ${isLight ? "text-slate-600" : "text-slate-400"}`}>
                <li>{isAr ? "استوديو الـ 12 قطب" : "12-Lead ECG Studio"}</li>
                <li>{isAr ? "قراءة الشريط المفرد" : "Single-Lead Rhythm Strip"}</li>
                <li>{isAr ? "الكاميرا الذكية والمقارنة" : "Smart Camera & Comparison"}</li>
                <li>{isAr ? "قواعد كشف التشخيصات المتشابهة" : "Clinical Pitfall Rules"}</li>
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
                  <span>{isAr ? "أصوات واضطرابات القلب" : "Heart Murmurs"}</span>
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
                  <span
                    className={`rounded-full border px-1.5 py-0.2 text-[9px] font-black whitespace-nowrap ${
                      isLight
                        ? "bg-amber-100 border-amber-300 text-amber-800"
                        : "bg-amber-500/15 border-amber-400/40 text-amber-300"
                    }`}
                  >
                    {isAr ? "قريبًا" : "Coming Soon"}
                  </span>
                </li>
                <li className="flex flex-wrap items-center gap-1.5">
                  <span>{isAr ? "الأطلس الطبي" : "Code Blue Atlas"}</span>
                  <span
                    className={`rounded-full border px-1.5 py-0.2 text-[9px] font-black whitespace-nowrap ${
                      isLight
                        ? "bg-amber-100 border-amber-300 text-amber-800"
                        : "bg-amber-500/15 border-amber-400/40 text-amber-300"
                    }`}
                  >
                    {isAr ? "قريبًا" : "Coming Soon"}
                  </span>
                </li>
                <li className="flex flex-wrap items-center gap-1.5">
                  <span>{isAr ? "قارئ الأشعة (Radiology Reader)" : "Radiology Reader"}</span>
                  <span
                    className={`rounded-full border px-1.5 py-0.2 text-[9px] font-black whitespace-nowrap ${
                      isLight
                        ? "bg-amber-100 border-amber-300 text-amber-800"
                        : "bg-amber-500/15 border-amber-400/40 text-amber-300"
                    }`}
                  >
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
          <span>{isAr ? "للتعليم الطبي والتدريب السريري فقط" : "For medical education & clinical training only"}</span>
        </div>
      </footer>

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
