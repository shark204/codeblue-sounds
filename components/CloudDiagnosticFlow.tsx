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
  visualKind: "icon" | "analytics" | "calendar";
  artworkSrc?: string;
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
    <div className="relative flex items-center justify-center w-full max-w-[148px] aspect-square sm:max-w-none sm:w-[285px] sm:h-[285px] md:w-[345px] md:h-[345px] lg:w-[385px] lg:h-[385px] group">
      <div
        aria-hidden="true"
        style={{
          background: isLight
            ? "radial-gradient(circle, rgba(190,18,60,0.14) 0%, transparent 68%)"
            : "radial-gradient(circle, rgba(159,18,57,0.28) 0%, transparent 68%)",
        }}
        className="pointer-events-none absolute inset-2 rounded-full"
      />
      <div className="relative w-full h-full sm:transition-transform sm:duration-500 sm:group-hover:-translate-y-1.5 sm:group-hover:scale-[1.03]">
        <img
          src={src}
          alt={alt}
          loading="lazy"
          decoding="async"
          draggable={false}
          className={`relative w-full h-full object-contain select-none ${
            isLight
              ? "sm:brightness-95 sm:contrast-110 sm:drop-shadow-[0_14px_24px_rgba(136,19,55,0.26)]"
              : "opacity-95 sm:drop-shadow-[0_0_24px_rgba(190,18,60,0.48)]"
          }`}
        />
        <div
          aria-hidden="true"
          style={maskStyle}
          className="hidden sm:block cb-emblem-impulse pointer-events-none absolute inset-0 mix-blend-screen"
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
  const [showTopBtn, setShowTopBtn] = useState<boolean>(false);
  const sectionRef = useRef<HTMLElement | null>(null);
  const rowRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const scrollTargetRef = useRef<HTMLElement | null>(null);

  const stages: FlowStage[] = [
    {
      id: "step1-capture-grid",
      visualKind: "icon",
      artworkSrc: "/flow-step-1.webp",
      guideTagEn: "01 · CAPTURE, GRID & HEADER OCR",
      guideTagAr: "01 · الالتقاط ومعايرة الشبكة والقياسات",
      guideHeadingEn: "Real-world ECG capture with millimeter-grade grid calibration",
      guideHeadingAr: "التقاط واقعي لأي تخطيط مع معايرة ملليمترية دقيقة للشبكة",
      paragraphsEn: [
        "Snap tilted paper strips, dark ICU monitors, or drop in a PDF.",
        "The preprocessing pipeline dewarps phone photos, inverts dark screens, detects LA–RA limb-lead reversals automatically, and locks millimeter scale with automated grid calibration while extracting HR, PR, QRS, QT/QTc, and electrical axis from machine headers or calibrated waveforms at 25 or 50 mm/s.",
      ],
      paragraphsAr: [
        "صوّر أي ورقة رسم قلب مايلة أو شاشة مونيتور داكنة أو ارفع ملف PDF فوراً.",
        "تقوم مرحلة التجهيز بفرد الورق المائل، عكس شاشات العناية، كشف تبديل أقطاب الأطراف (LA–RA) تلقائياً، وضبط مقياس الملليمتر بمعايرة الشبكة التلقائية مع قراءة HR وPR وQRS وQT/QTc والمحور الكهربائي من الهيدر أو قياسها آلياً مع مراعاة سرعة 25 أو 50 مم/ثانية.",
      ],
    },
    {
      id: "step2-four-models",
      visualKind: "icon",
      artworkSrc: "/flow-step-2.webp",
      guideTagEn: "02 · 9-MODEL SPECIALIST ENSEMBLE",
      guideTagAr: "02 · منظومة الـ 9 نماذج المتخصصة",
      guideHeadingEn: "Nine coordinated neural modules mapped to 100+ clinical diagnoses",
      guideHeadingAr: "تسعة نماذج متخصصة تعمل بالتوازي لتغطية +100 تشخيص سريري",
      paragraphsEn: [
        "No single model is asked to do everything alone.",
        "Code Blue v6 runs nine specialized neural diagnostic modules in parallel—including a Core Multi-Label Engine, Broad-Spectrum Morphology Classifier, Rhythm & Conduction Specialist (trained on 45,000+ multi-center ECGs), Acute Coronary & ST-Mimic Specialist, Rare Emergency & Channelopathy Specialist, 12-Lead Cardiac Arrest Specialist (VF, Torsades, VT & Asystole), and dedicated real-photo domain specialists—unified into 100+ clinical diagnoses across 37 canonical AI families.",
      ],
      paragraphsAr: [
        "لا نعتمد على نموذج واحد يحاول قراءة كل شيء بمفرده.",
        "يشغّل محرك Code Blue v6 تسعة نماذج تشخيصية متخصصة بالتوازي—تشمل محرك التشخيص الأساسي متعدد الفئات، ومصنّف المورفولوجيا الواسع، ومتخصص النظم والتوصيل القلبي (مُدرّب على +45,000 تخطيط متعدد المراكز)، ومتخصص الجلطات الحادة والمتشابهات، ومتخصص الطوارئ النادرة والـ Channelopathies، ومتخصص توقف القلب والرجفان البطيني (VF / Torsades / VT / Asystole)، ونماذج التكيّف مع الصور الواقعية—لتخرج موحّدة في +100 تشخيص سريري عبر 37 عائلة تشخيصية أساسية.",
      ],
    },
    {
      id: "step3-fusion-cards",
      visualKind: "icon",
      artworkSrc: "/flow-step-3.webp",
      guideTagEn: "03 · CLINICAL CARDS & HYBRID FUSION",
      guideTagAr: "03 · الكروت السريرية وقواعد الدمج الحتمية",
      guideHeadingEn: "Adaptive clinical context, deterministic rules, and active Grad-CAM",
      guideHeadingAr: "سياق إكلينيكي تكيفي وقواعد طوارئ حتمية مع خريطة Grad-CAM",
      paragraphsEn: [
        "Patterns alone can mislead without the patient in front of you.",
        "Scoped clinical cards activate only when vitals or symptoms change management—resolving look-alikes such as Pericarditis vs STEMI, pain-free Wellens, and Hyperkalemia—while deterministic emergency rules enforce STEMI-over-NSTEMI precedence and active Grad-CAM highlights the diagnostic culprit leads with interactive lead-by-lead wave inspection.",
      ],
      paragraphsAr: [
        "الشكل وحده قد يخدع العين بدون السياق السريري للمريض.",
        "تُستخدم البطاقات السريرية التكيفية عندما تؤثر الأعراض أو العلامات الحيوية على القرار لحسم المتشابهات مثل Pericarditis مقابل STEMI وWellens وHyperkalemia، بينما تفرض قواعد الطوارئ الحتمية أولوية STEMI فوق NSTEMI وتحدد خريطة Grad-CAM الأقطاب المسؤولة عن التشخيص مع عرض تفاعلي لموجات كل قطب.",
      ],
    },
    {
      id: "step4-ovh-certainty",
      visualKind: "icon",
      artworkSrc: "/flow-step-4.webp",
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
      visualKind: "icon",
      artworkSrc: "/flow-step-5-ecg.webp",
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
      actionType: "ecg",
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
        "Verified across 1,281+ real ECGs on 2 continents: on 1,114 completely unseen external hospital ECGs (SPHDB China 287 + CODE-test Brazil 827), the hybrid engine reaches 92.6%–100% sensitivity on STEMI, CHB, AFib, RBBB, LBBB, and Sinus Tachycardia.",
        "On the v6 167-case live real-world benchmark, Top-1 accuracy reaches 82.0% and Top-3 reaches 89.2% (94.0% Top-3 on real camera photos)—backed by 100% safety with 0/36 false positives on normal ECGs and 100% blind acute injury catch.",
      ],
      paragraphsAr: [
        "مُختبَر على +1,281 رسم قلب حقيقي عبر قارتين: في التحقق الخارجي الأعمى (1,114 حالة من الصين SPHDB والبرازيل CODE-test) وصلت حساسية المحرك الهجين إلى 92.6%–100% في STEMI والإحصار التام والرجفان الأذيني وحصر الحزم والتسارع الجيبي.",
        "في اختبار v6 الواقعي المباشر (167 حالة)، وصلت الدقة الأولى (Top-1) إلى 82.0% وTop-3 إلى 89.2% (و94.0% Top-3 لصور الكاميرا الحقيقية)—مع 100% أمان (0/36 إنذار كاذب على التخطيط الطبيعي) والتقاط 100% لحالات الإصابة الحادة.",
      ],
    },
    {
      id: "clinical-calendar",
      visualKind: "calendar",
      guideTagEn: "07 · FULL DIAGNOSTIC CALENDAR & + CARDS",
      guideTagAr: "07 · تقويم كل الأمراض وكروت السياق (+ Cards)",
      guideHeadingEn: "100+ clinical ECG diagnoses mapped—37 canonical AI families + sub-variants & + Cards",
      guideHeadingAr: "+100 تشخيص ونمط قلبي في خريطة واحدة—37 عائلة أساسية وتشخيصات فرعية مع + Cards",
      paragraphsEn: [
        "Not every dangerous ECG declares itself on paper alone.",
        "Our 9-model specialist ensemble maps 100+ clinical ECG diagnoses organized across 37 canonical AI families and a rich clinical library covering specialized territories, composite blocks, and sub-variants. The 35-tile calendar highlights core bedside conditions, while green-circled + Cards tiles mark context-gated traps like Hyperkalemia (CKD/DKA), HCM (young athlete), Pulmonary Embolism, Pericarditis, and unstable AFib/OMI that safely unlock or escalate once you tap the patient's bedside card.",
      ],
      paragraphsAr: [
        "ليس كل تخطيط خطير يكشف عن نفسه بالورقة وحدها.",
        "تغطي منظومتنا ذات الـ 9 نماذج متخصصة أكثر من 100 تشخيص سريري موزعة على 37 عائلة تشخيصية أساسية ومكتبة سريرية متكاملة تشمل مواقع الجلطات الدقيقة، وحصر الحزم المركّب، ومتشابهات الطوارئ. يعرض التقويم أبرز 35 حالة أساسية، بينما الدوائر الخضراء وفوقها + Cards تميّز الحالات المعتمدة على السياق مثل Hyperkalemia (CKD/DKA) وتضخم العضلة HCM والجلطة الرئوية PE وPericarditis وOMI فتُحسم بدقة وأمان فور تفعيل كارت المريض.",
      ],
    },
    {
      id: "breath",
      visualKind: "icon",
      artworkSrc: "/flow-step-8-lungs.webp",
      badge: "free",
      actionType: "breath",
      guideTagEn: "08 · BREATH SOUNDS (FREE)",
      guideTagAr: "08 · أصوات التنفس (مجاني)",
      guideHeadingEn: "Explore every thoracic zone across three views",
      guideHeadingAr: "استكشف كل نقطة تسمّع بالصدر عبر ثلاث زوايا",
      paragraphsEn: [
        "All respiratory sounds and 3-view chest landmarks are 100% free.",
        "Switch smoothly between anterior, posterior, and lateral views with numbered intercostal spaces and special landmarks like Traube's space, Krönig's isthmus, and the Triangle of Auscultation while listening to clean, fade-in breath audio.",
      ],
      paragraphsAr: [
        "كل أصوات التنفس ومجسم الصدر ثلاثي الزوايا متاح مجاناً بالكامل.",
        "تنقّل بسهولة بين الصدر الأمامي والخلفي والجانبي مع ترقيم الأضلاع ونقاط تشريحية مميزة مثل Traube's space وKrönig's isthmus وTriangle of Auscultation أثناء استماعك للأصوات التنفسية بنقاء عالٍ.",
      ],
    },
    {
      id: "heart",
      visualKind: "icon",
      artworkSrc: "/flow-step-9-heart.webp",
      badge: "pro",
      actionType: "heart",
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
    let scrollRaf = 0;

    const updateProgress = () => {
      scrollRaf = 0;
      const el = scrollTargetRef.current || document.getElementById("cb-landing-scroll");
      const currentTop = el ? el.scrollTop : window.scrollY || 0;
      const shouldShow = currentTop > 320;
      setShowTopBtn((prev) => (prev === shouldShow ? prev : shouldShow));

      // On mobile (< 768px), skip per-frame scroll-progress opacity/transform mutations
      // so text & cards stay 100% crisp between sections with native 60fps momentum scroll.
      if ((window.innerWidth || 1024) < 768) return;

      const vh = window.innerHeight || 900;
      for (const s of stages) {
        const rowEl = rowRefs.current[s.id];
        if (!rowEl) continue;
        const r = rowEl.getBoundingClientRect();
        // Smooth progressive reveal from bottom of viewport upward
        const raw = (vh * 0.90 - r.top) / (vh * 0.54);
        const clamped = Math.max(0, Math.min(1, raw));
        rowEl.style.setProperty("--p", clamped.toFixed(3));
      }
    };

    const scheduleUpdate = (ev?: Event) => {
      if (ev?.target instanceof HTMLElement && ev.target.scrollHeight > ev.target.clientHeight) {
        scrollTargetRef.current = ev.target;
      }
      if (!scrollRaf) {
        scrollRaf = window.requestAnimationFrame(updateProgress);
      }
    };

    scrollRaf = window.requestAnimationFrame(updateProgress);

    const scrollHost = document.getElementById("cb-landing-scroll");
    if (scrollHost) {
      scrollHost.addEventListener("scroll", scheduleUpdate, { passive: true });
    } else {
      window.addEventListener("scroll", scheduleUpdate, { passive: true });
    }
    window.addEventListener("resize", scheduleUpdate, { passive: true });

    return () => {
      if (scrollRaf) window.cancelAnimationFrame(scrollRaf);
      if (scrollHost) {
        scrollHost.removeEventListener("scroll", scheduleUpdate);
      } else {
        window.removeEventListener("scroll", scheduleUpdate);
      }
      window.removeEventListener("resize", scheduleUpdate);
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
        .cb-flow-row {
          --p: 0;
        }
        .cb-flow-visual {
          opacity: clamp(0.18, calc(var(--p, 0) * 1.45), 1);
          transform: translate3d(0, calc((1 - var(--p, 0)) * 20px), 0) scale(calc(0.91 + var(--p, 0) * 0.09));
          will-change: transform, opacity;
        }
        .cb-flow-tag {
          opacity: clamp(0.22, calc(var(--p, 0) * 1.75), 1);
          transform: translate3d(0, calc((1 - clamp(0, calc(var(--p, 0) * 1.6), 1)) * 8px), 0);
        }
        .cb-flow-heading {
          opacity: clamp(0.24, calc((var(--p, 0) - 0.04) * 1.65), 1);
          transform: translate3d(0, calc((1 - clamp(0, calc((var(--p, 0) - 0.04) * 1.5), 1)) * 10px), 0);
        }
        .cb-flow-word {
          opacity: clamp(0.20, calc(0.20 + (var(--p, 0) - var(--ws, 0)) * 3.636), 1);
        }
        @media (max-width: 767px) {
          .cb-flow-visual,
          .cb-flow-tag,
          .cb-flow-heading,
          .cb-flow-word {
            opacity: 1 !important;
            transform: none !important;
            will-change: auto !important;
          }
        }
      `}</style>

      <div className="relative z-10 space-y-14 sm:space-y-20 lg:space-y-24">
        {stages.map((stage, idx) => {
          const paragraphs = isAr ? stage.paragraphsAr : stage.paragraphsEn;
          const swapSides = idx % 2 === 1;
          const stepNum = String(idx + 1).padStart(2, "0");
          const isWideVisual = stage.visualKind === "analytics" || stage.visualKind === "calendar";

          const paraWords = paragraphs.map((p) => p.trim().split(/\s+/).filter(Boolean));
          const totalWords = Math.max(1, paraWords.reduce((acc, w) => acc + w.length, 0));

          const isHighlightToken = (raw: string) =>
            /^(HR|PR|QRS|QT\/QTc|QTc|ECG|ICU|PDF|OCR|LA–RA|STEMI|NSTEMI|Grad-CAM|CRITICAL|URGENT|PRO|FREE|mm\/s|25|50|37|45|73|36|grid-consensus-v5|12-lead|Wellens|Sgarbossa|Pericarditis|Hyperkalemia|Channelopathies|v5\.11|OMI|VT|CHB|HCM|Cards|243|100%)[.,;:،؟)]*$/i.test(raw);

          return (
            <div
              key={stage.id}
              data-stage-id={stage.id}
              ref={(el) => {
                rowRefs.current[stage.id] = el;
              }}
              className="cb-flow-row relative grid grid-cols-12 items-center gap-3 sm:gap-5 lg:gap-7"
            >
              {stage.visualKind === "icon" && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[72%] h-[160px] sm:h-[220px] rounded-full blur-3xl"
                  style={{
                    background: isLight
                      ? "radial-gradient(ellipse at center, rgba(190,18,60,0.08) 0%, transparent 72%)"
                      : "radial-gradient(ellipse at center, rgba(225,29,72,0.14) 0%, transparent 72%)",
                  }}
                />
              )}

              <div
                className={`cb-flow-visual ${
                  isWideVisual
                    ? `col-span-12 lg:col-span-6 ${swapSides ? "lg:order-2" : "lg:order-1"}`
                    : `col-span-5 ${swapSides ? "order-2" : "order-1"}`
                } relative z-10 flex flex-col items-center justify-center`}
              >
                {stage.visualKind === "analytics" ? (
                  <CriticalAnalyticsVisual progress={1} isLight={isLight} isAr={isAr} />
                ) : stage.visualKind === "calendar" ? (
                  <ClinicalCoverageCalendarVisual progress={1} isLight={isLight} isAr={isAr} />
                ) : stage.artworkSrc ? (
                  <div className="w-full flex justify-center">
                    <BurgundyCrystalEmblem
                      src={stage.artworkSrc}
                      alt={isAr ? stage.guideHeadingAr : stage.guideHeadingEn}
                      isLight={isLight}
                      index={idx}
                    />
                  </div>
                ) : null}
              </div>

              <div
                className={`${
                  isWideVisual
                    ? `col-span-12 lg:col-span-6 ${swapSides ? "lg:order-1 md:ms-auto" : "lg:order-2 md:me-auto"}`
                    : `col-span-7 ${swapSides ? "order-1 md:ms-auto" : "order-2 md:me-auto"}`
                } relative z-10 w-full max-w-[600px] space-y-2 sm:space-y-3.5`}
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

                <div className="cb-flow-tag relative flex flex-wrap items-center gap-2 sm:gap-2.5">
                  <span
                    aria-hidden="true"
                    className="hidden sm:inline-block h-[1.5px] w-7 lg:w-10 rounded-full"
                    style={{
                      background: `linear-gradient(90deg, ${rim}, transparent)`,
                    }}
                  />
                  <span
                    className="text-[9.5px] sm:text-[12px] font-black tracking-wider sm:tracking-[0.16em] uppercase"
                    style={{ color: rim }}
                  >
                    {isAr ? stage.guideTagAr : stage.guideTagEn}
                  </span>
                  {stage.badge === "free" && (
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[9.5px] font-black ${
                        isLight
                          ? "bg-emerald-100 border-emerald-400/70 text-emerald-800"
                          : "bg-emerald-500/20 border-emerald-400/50 text-emerald-300"
                      }`}
                    >
                      {isAr ? "مجاني" : "FREE"}
                    </span>
                  )}
                  {stage.badge === "pro" && (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9.5px] font-black ${
                        isLight
                          ? "bg-rose-100 border-rose-400/70 text-rose-800"
                          : "bg-rose-500/25 border-rose-400/55 text-rose-200"
                      }`}
                    >
                      <Lock className="w-2.5 h-2.5" />
                      PRO
                    </span>
                  )}
                </div>

                <h4
                  className={`cb-flow-heading relative text-[13.5px] sm:text-2xl lg:text-[26px] font-black leading-[1.24] sm:leading-[1.28] tracking-tight ${
                    isLight ? "text-slate-900" : "text-white"
                  }`}
                >
                  {isAr ? stage.guideHeadingAr : stage.guideHeadingEn}
                </h4>

                <div
                  className={`relative space-y-2 sm:space-y-3 text-[11.5px] sm:text-[15.5px] lg:text-[16.5px] leading-[1.58] sm:leading-[1.8] ${
                    isLight ? "text-slate-700" : "text-slate-200"
                  }`}
                >
                  {(() => {
                    let wordCursor = 0;
                    return paraWords.map((words, pIdx) => (
                      <p key={pIdx} className="m-0">
                        {words.map((word, wIdx) => {
                          const globalIdx = wordCursor++;
                          const ws = ((globalIdx / totalWords) * 0.78).toFixed(3);
                          const highlight = isHighlightToken(word);
                          return (
                            <React.Fragment key={wIdx}>
                              <span
                                className={`cb-flow-word${
                                  highlight
                                    ? isLight
                                      ? " font-semibold text-rose-700"
                                      : " font-semibold text-rose-200"
                                    : ""
                                }`}
                                style={{ "--ws": ws } as React.CSSProperties}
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

                {stage.actionType === "ecg" && (
                  <div className="pt-2 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={onLaunchEcg}
                      className="cb-btn-primary min-h-[38px] sm:min-h-[42px] px-4 sm:px-5 py-2 rounded-2xl font-black text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4 shrink-0" />
                      <span>{isAr ? "ابدأ تشخيص ECG" : "Launch ECG Studio"}</span>
                    </button>
                  </div>
                )}

                {stage.actionType === "breath" && (
                  <div className="pt-2 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={onLaunchBreath}
                      className={`min-h-[38px] sm:min-h-[42px] px-4 sm:px-5 py-2 rounded-2xl border font-black text-xs sm:text-sm inline-flex items-center gap-2 transition cursor-pointer ${
                        isLight
                          ? "bg-emerald-50 hover:bg-emerald-100 border-emerald-400/70 text-emerald-800"
                          : "bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-400/55 text-emerald-200"
                      }`}
                    >
                      <Wind className="w-4 h-4 shrink-0" />
                      <span>{isAr ? "أصوات التنفس (مجاني)" : "Breath Sounds (Free)"}</span>
                    </button>
                  </div>
                )}

                {stage.actionType === "heart" && (
                  <div className="pt-2 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={onLaunchHeart}
                      className="cb-btn-primary min-h-[38px] sm:min-h-[42px] px-4 sm:px-5 py-2 rounded-2xl font-black text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Heart className="w-4 h-4 shrink-0" />
                      <span>{isAr ? "أصوات القلب (PRO)" : "Heart Sounds (PRO)"}</span>
                    </button>
                  </div>
                )}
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
                    {isAr ? "قريباً" : "Coming Soon"}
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
                    {isAr ? "قريباً" : "Coming Soon"}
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
                    {isAr ? "قريباً" : "Coming Soon"}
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
        className={`fixed bottom-5 z-50 flex h-11 w-11 items-center justify-center rounded-full border sm:backdrop-blur-xl transition-all duration-300 cursor-pointer ${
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
