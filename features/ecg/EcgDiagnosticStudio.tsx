"use client";
import { postEcgAnalyze, postEcgGradcam, formatUtcResetCountdown } from "@/lib/ecgApiClient";
import { useAppAuth } from "@/components/AuthGate";
import React, { useEffect, useMemo, useState, useRef } from "react";
import {
  AlertTriangle, ArrowDown, Activity, CheckCircle2, ChevronLeft, ChevronRight, Eye, FileText, HeartPulse, History, ImagePlus, Camera, ClipboardPaste, Layers, Loader2, RotateCcw, ShieldCheck, SlidersHorizontal, Sparkles, Trash2, UserCheck, Zap, Crop, X } from "lucide-react";
import { INITIAL_WIZARD_FEATURES, WizardFeatures, HybridDiagnosisResult, runHybridEcgDiagnosis } from "@/lib/ecgHybridEngine";
import { getPrimaryQtcDisplay } from "@/lib/ecgRules";
import { LocalECGAnalysisResult, analyzeEcgImageLocally } from "@/lib/ecgImageEngine";
import { EcgResultsPanel, EcgGradCamPanel, EcgMeasurementsPanel, EcgPitfallsStack } from "@/features/ecg/EcgDiagnosisView";
import { assessEcgImageQuality, type EcgImageQualityReport } from "@/lib/ecgImageQuality";
import {
  listEcgScans,
  saveEcgScan,
  deleteEcgScan,
  createCompressedThumbnail,
  type EcgHistoryRecord,
} from "@/lib/ecgHistoryDb";
import type { RhythmId } from "@/features/viewer/rhythms";
import { EcgSmartCameraModal } from "@/features/ecg/EcgSmartCameraModal";
import { EcgQuickCropModal } from "@/features/ecg/EcgQuickCropModal";
import { EcgSmartConfirmCard, getSmartConfirmGroup } from "@/features/ecg/EcgSmartConfirmCard";
import { makeProvenanced } from "@/lib/ecgMeasurementUncertainty";
import { type MeasurementValueKey } from "@/lib/ecgMeasurementSourceDisplay";
import { fuseMultiImageAnalyses, PerImageAnalysis } from "@/lib/ecgMultiImageFusion";
import { useAtlasLocale } from "@/lib/atlasI18n";
import { useUIStore } from "@/stores/uiStore";
interface UploadedImage {
  id: string;
  name: string;
  dataUrl: string;
  /** PDFs are analysed by the engine (it renders page 1), but they cannot be shown in an <img> preview. */
  kind: "image" | "pdf";
  sizeBytes?: number;
}

const MAX_MULTI_IMAGES = 4;
const MAX_TOTAL_UPLOAD_BYTES = 20 * 1024 * 1024; // 20 MB total

const SUPPORTED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
  "image/heic-sequence",
  "image/heif-sequence",
  "image/bmp",
  "image/x-ms-bmp",
  "image/gif",
  "image/tiff",
  "image/avif",
]);

/** What the uploader will do with a file: analyse an image, analyse a PDF page, or refuse it. */
const uploadKindOf = (file: File): "image" | "pdf" | "unsupported" => {
  const type = (file.type || "").toLowerCase();
  const name = (file.name || "").toLowerCase();
  if (type === "application/pdf" || name.endsWith(".pdf")) return "pdf";
  if (SUPPORTED_IMAGE_TYPES.has(type)) return "image";
  if (/\.(jpe?g|png|webp|heic|heif|bmp|gif|tiff?|avif)$/.test(name)) return "image";
  return "unsupported";
};

const unsupportedUploadMessage = (fileName: string, isAr: boolean) =>
  isAr
    ? `⚠️ الملف "${fileName}" نوعه غير مدعوم. ارفع صورة رسم قلب (JPG / PNG / WebP / HEIC / BMP / TIFF) أو ملف PDF.`
    : `⚠️ "${fileName}" is not a supported upload. Please upload an ECG image (JPG, PNG, WebP, HEIC, BMP, TIFF) or a PDF.`;

async function compressImageForUpload(blob: Blob, maxBytes = Math.floor(0.9 * 1024 * 1024)): Promise<Blob> {
  const t = (blob.type || "").toLowerCase();
  const forceJpegConvert =
    t === "image/heic" || t === "image/heif" || t === "image/bmp" || t === "image/x-ms-bmp" || t === "image/gif" || t === "image/tiff" || t === "image/avif";
  if ((!forceJpegConvert && blob.size <= maxBytes) || (!t.startsWith("image/") && !forceJpegConvert) || typeof document === "undefined") return blob;
  try {
    const bmp = await createImageBitmap(blob);
    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * scale));
    const h = Math.max(1, Math.round(bmp.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) { bmp.close(); return blob; }
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bmp, 0, 0, w, h);
    bmp.close();
    for (const q of [0.88, 0.80, 0.72]) {
      const out = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", q));
      if (out && out.size <= maxBytes) return out;
      if (out && q === 0.72) return out;
    }
    return blob;
  } catch {
    return blob;
  }
}

const pdfNotEcgMessage = (isAr: boolean) =>
  isAr
    ? "⚠️ الملف المرفوع مستند PDF مش صورة ECG مقروءة. النظام بيحوّل أول صفحة من المستند لصورة للتحليل، فلو المستند مش تخطيط ECG ارفع صورة أو سكرين شوت للتخطيط نفسه (JPG / PNG / WebP)."
    : "⚠️ That PDF is a document, not a readable ECG. Only the first page is rendered for analysis, so if it is not an ECG tracing, upload an image or a screenshot of the ECG itself (JPG / PNG / WebP).";
const MEDICAL_CONTEXT_CHIPS: { key: keyof WizardFeatures; labelAr: string; labelEn: string }[] = [
  { key: "on_digoxin", labelAr: "يتناول ديجوكسين (Digoxin)", labelEn: "On Digoxin / Digitalis" },
  { key: "hypo_k_or_diuretics", labelAr: "مدرات بول / قيء أو إسهال شديد", labelEn: "Diuretics / Severe Vomiting or Diarrhea" },
  { key: "dka_ckd_or_high_k", labelAr: "فشل كلوي / غسيل كلى / عدم انتظام سكر شديد", labelEn: "Kidney Failure (CKD) / Dialysis / Severe Hyperglycemia" },
  { key: "has_pacemaker", labelAr: "مركّب منظم ضربات قلب (Pacemaker)", labelEn: "Has Pacemaker" },
  { key: "fever_or_cocaine_or_sodium_blocker", labelAr: "مضادات اكتئاب (TCA) / أدوية نظم القلب / كوكايين أو جرعة زائدة", labelEn: "TCA / Antiarrhythmics / Cocaine or Drug Overdose" },
  { key: "tremor_or_nebulizer_or_loose_lead", labelAr: "رعشة / يستخدم نيبولايزر / حركة أثناء التخطيط", labelEn: "Tremor / Nebulizer / Movement" },
  { key: "syncope_or_family_scd", labelAr: "تاريخ عائلي لموت مفاجئ أو إغماء متكرر", labelEn: "Recurrent Syncope / Family SCD" },
  { key: "post_emotional_stress", labelAr: "صدمة عاطفية أو ضغط نفسي/جسدي شديد", labelEn: "Severe Emotional / Physical Stress" },
  { key: "is_competitive_athlete", labelAr: "مجهود بدني كبير يومياً / رياضي", labelEn: "Heavy Daily Physical Exertion / Athlete" },
];
type PrintedUrgency = "CRITICAL" | "URGENT" | "ABNORMAL" | "NORMAL";
const URGENCY_ORDER: Record<PrintedUrgency, number> = { CRITICAL: 0, URGENT: 1, ABNORMAL: 2, NORMAL: 3 };

interface RemoteAnalysisSummary {
  hr_bpm: number | null;
  pr_ms: number | null;
  qrs_ms: number | null;
  qt_ms: number | null;
  axis_deg: number | null;
  rhythm_class: string | null;
  st_elevation_leads: string[];
  st_depression_leads: string[];
  t_wave_inversion_leads: string[];
  peaked_t_waves: boolean;
  detected_speed_mm_s: 25 | 50;
  detected_gain_mm_mv: 5 | 10 | 20;
  ai_diagnoses: { label: string; code: string | null; prob: number }[];
  elapsed_sec?: number;
  /** Where the QTc came from, straight from the server's rules_qtc block. */
  qtc_source?: "printed_header" | "ai_intervals" | "manual" | null;
  /** Per-measurement provenance the server used, so the results card can label each value. */
  measurement_provenance?: Partial<Record<MeasurementValueKey, { value?: number | null; source?: string | null }>> | null;
  /** Raw model intervals, kept so a model value is not mistaken for an image-only estimate. */
  ai_intervals?: Partial<Record<MeasurementValueKey, number | null>> | null;
  ai_qtc_suppressed?: boolean;
  ai_qtc_suppressed_reason?: string | null;
  /** Per field, what the record prints: read, printed but unreadable, or not printed at all. */
  header_print_state?: Record<string, "printed_and_read" | "printed_but_unreadable" | "not_printed"> | null;
  /** The interpretation the device printed on the record, read on the server. This is the diagnosis the card
   *  shows: the machine that made the trace wrote its own reading on the paper, and no model outranks it. */
  printed_statements?: { code: string; urgency: PrintedUrgency; label: string }[] | null;
  printed_abnormal?: boolean;
  /** The paper scale the analysis ran on, and where the gain came from: printed, the service, or a default. */
  paper_scale?: {
    speed_mm_s?: number | null;
    speed_source?: string | null;
    speed_assumed_default?: boolean;
    gain_mm_mv?: number | null;
    gain_source?: string | null;
    gain_assumed_default?: boolean;
  } | null;
  v2_fired_signals?: { head: string; code: string; label: string; prob: number; evaluated: boolean; reason?: string | null; source?: string }[] | null;
  nsr_suppression?: { blocked: boolean; reason: string | null } | null;
  card_input_advisory?: {
    recommended: boolean;
    reasons: string[];
    message_ar?: string | null;
    message_en?: string | null;
  } | null;
}
async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  return res.blob();
}
export function EcgDiagnosticStudio({ onOpenHeartRhythm }: { onOpenHeartRhythm?: (rhythmId: RhythmId) => void } = {}) {
  const { locale } = useAtlasLocale(); const { openPricingModal } = useAppAuth();
  const theme = useUIStore((s) => s.theme);
  const isAr = locale === "ar";
  const isLight = theme === "light";
  // Multi-image & auto-analysis state
  const [images, setImages] = useState<UploadedImage[]>([]);
  const [activeImgIdx, setActiveImgIdx] = useState<number>(0);
  const [highContrast, setHighContrast] = useState<boolean>(false);
  const [gradcamUrl, setGradcamUrl] = useState<string | null>(null);
  const [gradcamLoading, setGradcamLoading] = useState<boolean>(false);
  const [gradcamFocusRegion, setGradcamFocusRegion] = useState<string | null>(null); const perImgRef = useRef<Record<string, PerImageAnalysis>>({}); const uploadSeqRef = useRef(0); const manualIvRef = useRef<Partial<Record<"hr_bpm" | "pr_ms" | "qrs_ms" | "qt_ms" | "axis_deg", number>>>({});
  const [measurementSource, setMeasurementSource] = useState<"device_ocr" | "auto_waveform" | "manual" | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [pasteMenu, setPasteMenu] = useState<{ x: number; y: number } | null>(null);
  const [pasteHint, setPasteHint] = useState<string | null>(null);
  const [cameraOpen, setCameraOpen] = useState<boolean>(false); const [cropOpen, setCropOpen] = useState(false);
  // Client-side Image Quality Gate state (Soft Gate + <250px Hard Block)
  const [qualityGatePending, setQualityGatePending] = useState<{
    report: EcgImageQualityReport;
    dataUrl: string;
    file: File;
    imageId: string;
    batchSeq: number;
  } | null>(null);
  // Local IndexedDB History state
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyScans, setHistoryScans] = useState<EcgHistoryRecord[]>([]);
  const savedScanIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => { fetch("/api/ecg-analyze?warmup=1").catch(() => {}); }, []);
  useEffect(() => {
    void listEcgScans().then(setHistoryScans);
  }, []);
  const handlePasteFromClipboard = async () => {
    setPasteMenu(null);
    setPasteHint(null);
    try {
      if (navigator.clipboard && typeof navigator.clipboard.read === "function") {
        const items = await navigator.clipboard.read();
        const found: File[] = [];
        for (const item of items) {
          const imgType = item.types.find((t) => t.startsWith("image/"));
          if (imgType) {
            const blob = await item.getType(imgType);
            const ext = imgType.split("/")[1] || "png";
            found.push(new File([blob], `pasted-ecg-${Date.now()}.${ext}`, { type: imgType }));
          }
        }
        if (found.length > 0) {
          const dt = new DataTransfer();
          found.forEach((f) => dt.items.add(f));
          addFiles(dt.files);
          return;
        }
        setPasteHint(isAr ? "لا توجد صورة منسوخة في الحافظة — انسخ صورة ECG أولاً." : "No image found in clipboard — copy an ECG image first.");
      } else {
        setPasteHint(isAr ? "استخدم Ctrl+V للصق الصورة مباشرة." : "Press Ctrl+V to paste an image directly.");
      }
    } catch {
      setPasteHint(isAr ? "اسمح بالوصول للحافظة أو اضغط Ctrl+V للصق الصورة." : "Allow clipboard access or press Ctrl+V to paste.");
    }
  };
  useEffect(() => {
    if (!pasteMenu) return;
    const close = () => setPasteMenu(null);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setPasteMenu(null); };
    window.addEventListener("click", close);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [pasteMenu]);
  useEffect(() => {
    if (!pasteHint) return;
    const t = setTimeout(() => setPasteHint(null), 4000);
    return () => clearTimeout(t);
  }, [pasteHint]);
  const [analyzingImg, setAnalyzingImg] = useState<boolean>(false);
  // Holds either a full local analysis or a short user-facing message (quota, auth, image
  // quality). The renders below already tell them apart with `typeof imgAnalysis === "string"`.
  const [imgAnalysis, setImgAnalysis] = useState<LocalECGAnalysisResult | string | null>(null);
  // The request lifecycle, held as one value so the banner, the status pill and the number fields cannot
  // disagree: a failed or timed-out request lands on "failed" and never on "ready".
  const [analysisPhase, setAnalysisPhase] = useState<"idle" | "analyzing" | "queued" | "ready" | "failed">("idle");
  const [analyzeElapsedSec, setAnalyzeElapsedSec] = useState<number>(0);
  const [queueRetrySec, setQueueRetrySec] = useState<number>(0);
  const [queueRetryUntilMs, setQueueRetryUntilMs] = useState<number>(0);
  const [queueReason, setQueueReason] = useState<"busy" | "active_scan">("busy");
  const [queueAttempt, setQueueAttempt] = useState<number>(0);
  const queuePendingRef = useRef<{
    dataUrl: string;
    rawFile?: File;
    imageId?: string;
    reqSeq: number;
    kind: "image" | "pdf";
    attempt: number;
  } | null>(null);
  const [cooldownUntilMs, setCooldownUntilMs] = useState<number>(0);
  const [cooldownLeftSec, setCooldownLeftSec] = useState<number>(0);
  const [freeRecoveryBanner, setFreeRecoveryBanner] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = Number(window.localStorage.getItem("cb_pro_cooldown_until") || "0");
      if (saved > Date.now()) setCooldownUntilMs(saved);
    } catch {}
  }, []);

  useEffect(() => {
    if (analysisPhase !== "analyzing") {
      setAnalyzeElapsedSec(0);
      return;
    }
    const t0 = Date.now();
    const syncElapsed = () => setAnalyzeElapsedSec(Math.max(0, Math.floor((Date.now() - t0) / 1000)));
    syncElapsed();
    const id = setInterval(syncElapsed, 1000);
    document.addEventListener("visibilitychange", syncElapsed);
    window.addEventListener("focus", syncElapsed);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", syncElapsed);
      window.removeEventListener("focus", syncElapsed);
    };
  }, [analysisPhase]);

  useEffect(() => {
    if (analysisPhase !== "queued") return;
    const triggerNow = () => {
      const pending = queuePendingRef.current;
      queuePendingRef.current = null;
      setQueueRetryUntilMs(0);
      setQueueRetrySec(0);
      if (pending && pending.reqSeq === uploadSeqRef.current) {
        void runImageExtraction(
          pending.dataUrl,
          pending.rawFile,
          pending.imageId,
          pending.reqSeq,
          pending.kind,
          pending.attempt
        );
      }
    };
    if (queueRetryUntilMs <= Date.now()) {
      triggerNow();
      return;
    }
    const syncQueue = () => {
      const left = Math.max(0, Math.ceil((queueRetryUntilMs - Date.now()) / 1000));
      setQueueRetrySec(left);
      if (left <= 0) triggerNow();
    };
    syncQueue();
    const id = setInterval(syncQueue, 1000);
    document.addEventListener("visibilitychange", syncQueue);
    window.addEventListener("focus", syncQueue);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", syncQueue);
      window.removeEventListener("focus", syncQueue);
    };
  }, [analysisPhase, queueRetryUntilMs]);

  useEffect(() => {
    if (cooldownUntilMs <= Date.now()) {
      setCooldownLeftSec(0);
      return;
    }
    const tick = () => {
      const left = Math.max(0, Math.ceil((cooldownUntilMs - Date.now()) / 1000));
      setCooldownLeftSec(left);
      if (left <= 0) {
        setCooldownUntilMs(0);
        try { window.localStorage.removeItem("cb_pro_cooldown_until"); } catch {}
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("focus", tick);
    };
  }, [cooldownUntilMs]);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [analysisBackendState, setAnalysisBackendState] = useState<"cold" | "warm" | null>(null);
  // Non-blocking quality note: the analyzer read the file but flagged its quality. It never replaces
  // a diagnosis, it only sits next to it.
  const [imageQualityNote, setImageQualityNote] = useState<string | null>(null);
  const [backendSource, setBackendSource] = useState<"modal-ai" | "local" | null>(null);
  const [remoteAnalysis, setRemoteAnalysis] = useState<RemoteAnalysisSummary | null>(null);
  // ONLY 3 Patient-Context Cards (Zero ECG-reading cards!)
  const [step, setStep] = useState<number>(1);
  const [showResults, setShowResults] = useState<boolean>(false);
  const [awaitingImage, setAwaitingImage] = useState(false);
  const [smartConfirmOpen, setSmartConfirmOpen] = useState<boolean>(false);
  const userEditingInputsRef = useRef<boolean>(false);
  const cardsSectionRef = useRef<HTMLDivElement | null>(null);
  const [cardsInView, setCardsInView] = useState(false);
  useEffect(() => {
    const el = cardsSectionRef.current; if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setCardsInView(e.isIntersecting), { threshold: 0.15 });
    io.observe(el); return () => io.disconnect();
  }, [images.length, showResults]);
  const [features, setFeatures] = useState<WizardFeatures>(INITIAL_WIZARD_FEATURES); const featuresRef = useRef<WizardFeatures>(INITIAL_WIZARD_FEATURES); featuresRef.current = features;
  const rawServerModalDataRef = useRef<Record<string, unknown> | null>(null);
  const lastRecomputeCardSigRef = useRef<string>("");
  const recomputeSeqRef = useRef<number>(0);
  const [symptomChoice, setSymptomChoice] = useState<"chest_pain" | "pain_free" | "syncope" | "palpitations" | "secondary_trigger" | "asymptomatic" | null>(null);
  const [bpPicked, setBpPicked] = useState(false);
  const [spo2Picked, setSpo2Picked] = useState(false);
  const [coursePicked, setCoursePicked] = useState(false);
  const [hemoPicked, setHemoPicked] = useState(false);
  const [medicalPicked, setMedicalPicked] = useState(false);
  const [validationAttempted, setValidationAttempted] = useState(false);
  const [ecgMode, setEcgMode] = useState<"standard_12lead" | "emergency">("standard_12lead");
  const ecgModeRef = useRef<"standard_12lead" | "emergency">("standard_12lead");
  useEffect(() => { ecgModeRef.current = ecgMode; }, [ecgMode]);
  /** Drops an upload whose analysis failed, so no broken or stale preview is left behind. */
  const dropImage = (id: string | null | undefined) => {
    if (!id) return;
    delete perImgRef.current[id];
    setImages((prev) => {
      const next = prev.filter((im) => im.id !== id);
      setActiveImgIdx((cur) => Math.max(0, Math.min(cur, next.length - 1)));
      return next;
    });
  };
  // A header number is only shown once a request actually produced it, or the clinician typed it.
  // While the analysis is idle, running or failed the field stays empty.
  const displayHeaderNumber = (key: "hr_bpm" | "pr_ms" | "qrs_ms" | "qt_ms" | "axis_deg") => {
    const v = features[key];
    if (v == null) return "";
    if (analysisPhase === "ready" || manualIvRef.current[key] != null) return v;
    return "";
  };
  /**
   * Where the number in a header field came from. The field carries a visible marker for anything that is
   * not the printed record or the clinician's own typing, because an estimate and a printed number look the
   * same once they are a digit in a box. The route reports printed_header as device_ocr and model_fallback
   * as ai_model; anything the page cannot place is marked unknown rather than left looking printed.
   */
  const headerProvenanceOf = (key: "hr_bpm" | "pr_ms" | "qrs_ms" | "qt_ms" | "axis_deg"): "printed" | "manual" | "estimate" | "model" | "unknown" => {
    if (manualIvRef.current[key] != null) return "manual";
    const raw = features.measurement_provenance?.[key]?.source as string | undefined | null;
    if (!raw) return "unknown";
    if (raw === "device_ocr" || raw === "printed_header" || raw === "printed") return "printed";
    if (raw === "manual") return "manual";
    if (raw === "pixel_estimate") return "estimate";
    if (raw === "ai_model" || raw === "model_fallback" || raw === "ai_regressor") return "model";
    return "unknown";
  };
  /**
   * Drops every number this page derived from a request that did not finish. Only what the clinician
   * typed by hand survives, because that is the only number on screen that something actually measured.
   */
  const clearDerivedNumbers = () => {
    const man = manualIvRef.current;
    setFeatures((prev) => ({
      ...prev,
      hr_bpm: man.hr_bpm ?? null,
      pr_ms: man.pr_ms ?? null,
      qrs_ms: man.qrs_ms ?? null,
      qt_ms: man.qt_ms ?? null,
      axis_deg: man.axis_deg ?? null,
      ai_predictions: [],
      lead_reversal_alert: false,
      lead_reversal_prob: 0,
      measurement_provenance: {
        hr_bpm: makeProvenanced(man.hr_bpm ?? null, "manual", "hr_bpm"),
        pr_ms: makeProvenanced(man.pr_ms ?? null, "manual", "pr_ms"),
        qrs_ms: makeProvenanced(man.qrs_ms ?? null, "manual", "qrs_ms"),
        qt_ms: makeProvenanced(man.qt_ms ?? null, "manual", "qt_ms"),
        axis_deg: makeProvenanced(man.axis_deg ?? null, "manual", "axis_deg"),
      },
    }));
    setRemoteAnalysis(null);
    setImgAnalysis(null);
    setImageQualityNote(null);
    setGradcamUrl(null);
    setGradcamLoading(false);
    setGradcamFocusRegion(null);
    setShowResults(false);
    setMeasurementSource(null);
    setBackendSource(null);
  };
  /** The only way this page is allowed to say an analysis failed: no result, no numbers, and the reason. */
  const failAnalysis = (message: string, dropImageId?: string | null, backendState?: "cold" | "warm" | null) => {
    setAnalysisPhase("failed");
    setAnalysisError(message);
    setAnalysisBackendState(backendState ?? null);
    clearDerivedNumbers();
    if (dropImageId) dropImage(dropImageId);
  };
  const runImageExtraction = async (dataUrl: string, rawFile?: File, imageId?: string, reqSeq?: number, kind: "image" | "pdf" = "image", retryAttempt = 0, manualScale?: { speedMmS?: number | null; gainMmMv?: number | null }) => {
    const mySeq = reqSeq ?? ++uploadSeqRef.current;
    queuePendingRef.current = null; setQueueRetrySec(0); if (retryAttempt === 0) setQueueAttempt(0); rawServerModalDataRef.current = null; lastRecomputeCardSigRef.current = ""; setAnalyzingImg(true); setRemoteAnalysis(null); setGradcamUrl(null); setGradcamLoading(false); setGradcamFocusRegion(null); setAnalysisPhase("analyzing"); setAnalysisError(null); setAnalysisBackendState(null);
    try {
      try {
        const rawBlob = rawFile ?? (await dataUrlToBlob(dataUrl)); if (mySeq !== uploadSeqRef.current) return;
        const blob = kind === "image" ? await compressImageForUpload(rawBlob) : rawBlob; if (mySeq !== uploadSeqRef.current) return;
        const uploadName = blob !== rawBlob ? (rawFile?.name?.replace(/\.[^.]+$/, "") || "ecg") + ".jpg" : (rawFile?.name || "ecg.png");
        const fd = new FormData();
        fd.append("file", blob, uploadName); fd.append("layout_hint", ecgModeRef.current === "emergency" ? "emergency_12_lead" : "12_lead");
        if (manualScale?.speedMmS != null) fd.append("manual_speed_mm_s", String(manualScale.speedMmS));
        if (manualScale?.gainMmMv != null) fd.append("manual_gain_mm_mv", String(manualScale.gainMmMv));
        const cf = featuresRef.current; const cardPayload: Record<string, unknown> = {};
        (["age","age_band","sex","bp_status","glucose_status","spo2_status","temp_status","symptom_onset","chest_pain_or_shock","pleuritic_or_dehydration_or_bleed","palpitations","pain_free_window","hemodynamic_unstable","dka_ckd_or_high_k","on_digoxin","hypo_k_or_diuretics","fever_or_cocaine_or_sodium_blocker","has_pacemaker","tremor_or_nebulizer_or_loose_lead","syncope_or_family_scd","post_emotional_stress","is_competitive_athlete","asymptomatic_nocturnal"] as const).forEach((k) => { const v = cf[k]; if (v != null && v !== false && v !== "unknown" && v !== "normal" && !(k === "symptom_onset" && v === "acute")) cardPayload[k] = v; });
        if (ecgModeRef.current !== "emergency" && Object.keys(cardPayload).length > 0) fd.append("cards", JSON.stringify(cardPayload));
        const apiRes = await postEcgAnalyze(fd, isAr); if (mySeq !== uploadSeqRef.current) return;
        if (!apiRes.ok) {
          // Every non-2xx answer is a failure, including the route's own 504 after both backend attempts
          // time out. Its message is the only truthful account of why the request failed, so it goes on
          // screen. It used to be thrown into the fallback below, which then ran the in-browser estimator
          // and presented its rate as a finished analysis.
          const msg = apiRes.err.message;
          const dropId = apiRes.err.status === 413 || apiRes.err.status === 415 ? imageId : null;
          if (apiRes.err.quotaExceeded) {
            failAnalysis(`⚠️ ${msg} (${formatUtcResetCountdown(isAr)})`, dropId, apiRes.err.backendState ?? null);
            openPricingModal();
            return;
          }
          if ((apiRes.err.status === 503 || apiRes.err.status === 409) && retryAttempt < 3) {
            const rawRetry = (apiRes.err as { retryAfterSec?: number; retry_after_sec?: number }).retryAfterSec ?? (apiRes.err as { retry_after_sec?: number }).retry_after_sec;
            const defaultWait = 12;
            const waitSec = typeof rawRetry === "number" && Number.isFinite(rawRetry) ? Math.max(5, Math.min(25, Math.round(rawRetry))) : defaultWait;
            const nextAttempt = retryAttempt + 1;
            queuePendingRef.current = { dataUrl, rawFile, imageId, reqSeq: mySeq, kind, attempt: nextAttempt };
            setQueueReason(apiRes.err.status === 409 ? "active_scan" : "busy");
            setQueueAttempt(nextAttempt);
            setQueueRetrySec(waitSec);
            setQueueRetryUntilMs(Date.now() + waitSec * 1000);
            setAnalysisPhase("queued");
            setAnalysisError(null);
            setAnalysisBackendState(apiRes.err.backendState ?? null);
            return;
          }
          const actionableMsg =
            apiRes.err.status === 409
              ? isAr
                ? "لا يزال هناك تحليل سابق قيد المعالجة على السيرفر — انتظر 15–20 ثانية حتى ينتهي ثم اضغط «حالة جديدة» وأعد رفع الصورة (لم يُخصم شيء من رصيدك)."
                : "A previous ECG scan is still finishing on the server — wait 15–20 seconds, then tap 'New Case' and upload again (no quota was used)."
              : apiRes.err.status === 503
                ? isAr
                  ? "السيرفر مشغول حالياً بطلبات أخرى — انتظر 15 ثانية ثم أعد رفع الصورة أو اضغط «حالة جديدة» (رصيدك محفوظ بالكامل)."
                  : "The diagnostic server is briefly busy — wait 15 seconds and upload again or tap 'New Case' (your quota is fully protected)."
                : `⚠️ ${msg}`;
          failAnalysis(actionableMsg, dropId, apiRes.err.backendState ?? null);
          return;
        }
        { // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const j: any = apiRes.data; if (j && j.ok) {
            rawServerModalDataRef.current = j; lastRecomputeCardSigRef.current = JSON.stringify(cardPayload);
            const bm = j.measurements || {};
            const detSpeed: 25 | 50 = j.detected_speed_mm_s === 50 ? 50 : 25;
            const detGain: 5 | 10 | 20 = j.detected_gain_mm_mv === 5 ? 5 : j.detected_gain_mm_mv === 20 ? 20 : 10;
            const aiList: { label: string; code: string | null; prob: number; uncertainty?: number }[] = Array.isArray(j.ai_diagnoses)
              ? j.ai_diagnoses.map((d: { label: string; code: string | null; prob: number; uncertainty?: number; uncertainty_std?: number }) => ({
                  ...d,
                  uncertainty: typeof d.uncertainty === "number" ? d.uncertainty : typeof d.uncertainty_std === "number" ? Math.min(0.9, d.uncertainty_std * 2.5) : undefined,
                }))
              : [];
            // A clarity flag is a quality signal, not a verdict on the file. `low_confidence` only says the
            // classifier was unsure, and `invalid_ecg_image` is the backend's image gate; either can arrive on a
            // response that still carries measurements and a rules diagnosis for the same upload. When the engine
            // did read the tracing, the gate defers to it and the flag becomes a note instead of a retake prompt.
            const hybridFindings: unknown[] = Array.isArray((j.hybrid_diagnosis as { primaryFindings?: unknown[] } | undefined)?.primaryFindings)
              ? ((j.hybrid_diagnosis as { primaryFindings: unknown[] }).primaryFindings)
              : [];
            const readKeys = ["hr_bpm", "pr_ms", "qrs_ms", "qt_ms", "axis_deg"] as const;
            const hasNumber = (src: unknown) => {
              const o = (src || {}) as Record<string, unknown>;
              return readKeys.some((k) => typeof o[k] === "number" && Number.isFinite(o[k] as number));
            };
            const engineReadTheFile =
              aiList.length > 0 ||
              hybridFindings.length > 0 ||
              hasNumber(j.measurements) ||
              hasNumber(j.effective_measurements) ||
              hasNumber(j.ai_intervals) ||
              hasNumber(j.grid_measurements);
            if (j.pro_cooldown && typeof (j.pro_cooldown as { next_scan_available_at?: string }).next_scan_available_at === "string") {
              const ts = Date.parse((j.pro_cooldown as { next_scan_available_at: string }).next_scan_available_at);
              if (Number.isFinite(ts) && ts > Date.now()) {
                setCooldownUntilMs(ts);
                try { window.localStorage.setItem("cb_pro_cooldown_until", String(ts)); } catch {}
              }
            }
            if (j.free_low_conf_recovery && typeof j.free_low_conf_recovery === "object") {
              const rec = j.free_low_conf_recovery as { message_ar?: string; message_en?: string };
              setFreeRecoveryBanner(isAr ? (rec.message_ar || null) : (rec.message_en || null));
            } else {
              setFreeRecoveryBanner(null);
            }
            const clarityFlagged = Boolean(j.invalid_ecg_image) || Boolean(j.low_confidence);
            if (clarityFlagged && !engineReadTheFile) {
              const reason = typeof j.invalid_reason === "string" ? j.invalid_reason : "";
              const reasonMsgMap: Record<string, { ar: string; en: string }> = {
                pdf_encrypted: {
                  ar: "⚠️ ملف الـ PDF محمي بكلمة سر ولا يمكن فتحه تلقائيًا — افتحه وخذ لقطة شاشة (Screenshot) لتخطيط القلب وارفعها.",
                  en: "⚠️ This PDF is password-protected and cannot be opened — please open it and upload a screenshot of the ECG tracing.",
                },
                pdf_empty: {
                  ar: "⚠️ ملف الـ PDF فارغ ولا يحتوي على صفحات صالحة.",
                  en: "⚠️ This PDF is empty and contains no readable pages.",
                },
                pdf_corrupted: {
                  ar: "⚠️ ملف الـ PDF تالف أو غير مكتمل التحميل — جرّب إعادة تحميله أو رفع صورة للتخطيط.",
                  en: "⚠️ This PDF appears corrupted or incomplete — please re-export it or upload an image of the ECG.",
                },
                corrupted_image: {
                  ar: "⚠️ تعذر قراءة ملف الصورة (تالف أو غير مكتمل أو صيغة غير مدعومة بالكامل) — جرّب حفظها كـ JPG أو أخذ لقطة شاشة.",
                  en: "⚠️ Could not decode this image file (corrupted or unsupported encoding) — please save as JPG or upload a screenshot.",
                },
                blank_or_no_waveform_ink: {
                  ar: "⚠️ خطوط رسم القلب باهتة جداً أو يوجد انعكاس فلاش يطمس الموجات — أغلق الفلاش وصوّر الورقة بإضاءة متوازنة.",
                  en: "⚠️ ECG traces are too faint or washed out by glare — turn off flash and photograph under even lighting.",
                },
                extreme_blur_unreadable: {
                  ar: "⚠️ الصورة مهزوزة بشدة (Blur) وغير قابلة للقراءة — ثبّت يدك واضغط على الشاشة للتركيز (Focus) قبل التصوير.",
                  en: "⚠️ Photo is too blurry to read — hold steady and tap to focus on the ECG grid before shooting.",
                },
                non_ecg_dark_or_ui_image: {
                  ar: "⚠️ الصورة مظلمة جداً أو ليست ورقة تخطيط واضحة — صوّر ورقة رسم القلب في إضاءة جيدة أو اقترب من شاشة المونيتور.",
                  en: "⚠️ Image is too dark or does not show clear ECG traces — photograph under brighter lighting or closer to the monitor.",
                },
                non_ecg_blocky_or_qr_image: {
                  ar: "⚠️ يوجد ملصق/ختم كبير أو خلفية داكنة تغطي جزءاً كبيراً من الكادر — قصّ الصورة (Crop) على ورقة رسم القلب فقط.",
                  en: "⚠️ Large stickers, dark borders, or QR blocks dominate the frame — crop tightly to the ECG paper and retry.",
                },
                resolution_too_low: {
                  ar: "⚠️ دقة الصورة منخفضة جداً للقراءة — ارفع الصورة الأصلية بدلاً من صورة مصغّرة.",
                  en: "⚠️ Image resolution is too low to read — please upload the original photo instead of a thumbnail.",
                },
              };
              const mapped = reason ? reasonMsgMap[reason] : undefined;
              const retakeMsg = mapped
                ? (isAr ? mapped.ar : mapped.en)
                : kind === "pdf"
                  ? pdfNotEcgMessage(isAr)
                  : isAr
                    ? "⚠️ الصورة لا تبدو تخطيط ECG واضحاً (ورقة فارغة أو ضوضاء أو طمس شديد) — أعد التصوير بوضوح."
                    : "⚠️ Image does not appear to be a readable ECG (blank, noisy, or too blurry) — please retake clearly.";
              setImgAnalysis(retakeMsg);
              setImageQualityNote(null);
              setFeatures(INITIAL_WIZARD_FEATURES); setRemoteAnalysis(null); setGradcamUrl(null); setGradcamFocusRegion(null); setShowResults(false);
              setAnalysisPhase("failed"); setAnalysisError(retakeMsg); setAnalysisBackendState(null);
              dropImage(imageId);
              return;
            }
            setImageQualityNote(
              clarityFlagged
                ? isAr
                  ? "⚠️ جودة الصورة انتبه لها النظام، لكن التحليل قرأ التخطيط وأصدر تشخيصاً — راجع الأرقام والنتيجة."
                  : "⚠️ Image quality was flagged, but the analysis read this tracing and produced a diagnosis — review the numbers and the result."
                : null
            );
            if (typeof j.gradcam_data_url === "string" && j.gradcam_data_url.startsWith("data:image/")) setGradcamUrl(j.gradcam_data_url);
            if (typeof j.gradcam_focus_region === "string") setGradcamFocusRegion(j.gradcam_focus_region);
            setBackendSource("modal-ai");
            setRemoteAnalysis({
              hr_bpm: bm.hr_bpm ?? null,
              pr_ms: bm.pr_ms ?? null,
              qrs_ms: bm.qrs_ms ?? null,
              qt_ms: bm.qt_ms ?? null,
              axis_deg: bm.axis_deg ?? null,
              rhythm_class: null,
              st_elevation_leads: j.st_elevation_mm && typeof j.st_elevation_mm === "object" ? Object.keys(j.st_elevation_mm) : [],
              st_depression_leads: Array.isArray(j.st_depression_leads) ? (j.st_depression_leads as string[]) : [],
              t_wave_inversion_leads: Array.isArray(j.t_wave_inversion_leads) ? (j.t_wave_inversion_leads as string[]) : [],
              peaked_t_waves: false,
              detected_speed_mm_s: detSpeed,
              detected_gain_mm_mv: detGain,
              ai_diagnoses: aiList,
              elapsed_sec: typeof j.elapsed_sec === "number" ? j.elapsed_sec : undefined,
              qtc_source: j.hybrid_diagnosis?.rules_qtc?.source ?? null,
              header_print_state: (j.hybrid_diagnosis?.header_print_state as Record<string, "printed_and_read" | "printed_but_unreadable" | "not_printed"> | undefined) ?? null,
              measurement_provenance: j.measurement_provenance ?? null,
              ai_intervals: j.ai_intervals ?? null,
              printed_statements: Array.isArray(j.hybrid_diagnosis?.printed_interpretation?.statements)
                ? (j.hybrid_diagnosis.printed_interpretation.statements as { code?: unknown; urgency?: unknown; label?: unknown }[])
                    .filter((x) => typeof x?.code === "string" && typeof x?.label === "string")
                    .map((x) => ({ code: String(x.code), label: String(x.label), urgency: (x.urgency === "URGENT" ? "URGENT" : x.urgency === "ABNORMAL" ? "ABNORMAL" : "ABNORMAL") as PrintedUrgency }))
                : null,
              printed_abnormal: Boolean(j.hybrid_diagnosis?.printed_interpretation?.abnormal),
              paper_scale: j.paper_scale ?? j.hybrid_diagnosis?.paper_scale ?? null,
              ai_qtc_suppressed: Boolean(j.hybrid_diagnosis?.rules_qtc?.ai_alert_suppressed),
              ai_qtc_suppressed_reason: typeof j.hybrid_diagnosis?.rules_qtc?.ai_alert_suppressed_reason === "string" ? j.hybrid_diagnosis.rules_qtc.ai_alert_suppressed_reason : null,
              v2_fired_signals: Array.isArray(j.hybrid_diagnosis?.v2_fired_signals) ? j.hybrid_diagnosis.v2_fired_signals : null,
              nsr_suppression: j.hybrid_diagnosis?.nsr_suppression ?? null,
              card_input_advisory:
                j.card_input_advisory && typeof j.card_input_advisory === "object"
                  ? (j.card_input_advisory as RemoteAnalysisSummary["card_input_advisory"])
                  : null,
            });
            // Only run the in-browser pixel fallback when the server returned no HR at all (avoids wasted CPU / dead work)
            let fallbackM: { hr_bpm?: number | null; pr_ms?: number | null; qrs_ms?: number | null; qt_ms?: number | null } = {};
            let localFull: LocalECGAnalysisResult | null = null;
            const serverHasHr = bm.hr_bpm != null || (j.ai_intervals?.hr_bpm != null);
            if (!serverHasHr && dataUrl.startsWith("data:image/")) {
              try {
                localFull = await analyzeEcgImageLocally(dataUrl, { paperSpeedMmS: detSpeed, gainMmMv: detGain }); if (mySeq !== uploadSeqRef.current) return;
                const lm = localFull.interpretation.measurements;
                fallbackM = { hr_bpm: lm.hr_bpm != null ? Math.round(lm.hr_bpm) : null, pr_ms: lm.pr_ms != null ? Math.round(lm.pr_ms) : null, qrs_ms: lm.qrs_ms != null ? Math.round(lm.qrs_ms) : null, qt_ms: lm.qt_ms != null ? Math.round(lm.qt_ms) : null };
              } catch {}
            }
            if (mySeq !== uploadSeqRef.current) return;
            const aiIv = j.ai_intervals ?? {};
            const rq = j.hybrid_diagnosis?.rules_qtc;
            const rqQt = typeof rq?.qt_ms_in === "number" && Number.isFinite(rq.qt_ms_in) ? rq.qt_ms_in : null;
            const rqHr = typeof rq?.hr_bpm_in === "number" && Number.isFinite(rq.hr_bpm_in) ? rq.hr_bpm_in : null;
            const rqQrs = typeof rq?.qrs_ms_in === "number" && Number.isFinite(rq.qrs_ms_in) ? rq.qrs_ms_in : null;
            const nextHr = bm.hr_bpm ?? aiIv.hr_bpm ?? fallbackM.hr_bpm ?? null;
            const nextPr = bm.pr_ms ?? aiIv.pr_ms ?? null;
            const nextQrs = bm.qrs_ms ?? aiIv.qrs_ms ?? null;
            const nextQt = bm.qt_ms ?? rqQt ?? aiIv.qt_ms ?? fallbackM.qt_ms ?? null;
            const nextAx = bm.axis_deg ?? aiIv.axis_deg ?? null;
            const curKey = imageId || activeImage?.id || "img-0";
            const imgSrcTag: PerImageAnalysis["measurements"]["source"] = (bm.hr_bpm != null || bm.pr_ms != null || bm.qrs_ms != null || bm.qt_ms != null) ? "device_ocr" : (aiIv.hr_bpm != null || aiIv.qrs_ms != null) ? "ai_regressor" : (fallbackM.hr_bpm != null ? "auto_waveform" : null);
            const lrProb = typeof j.lead_reversal_prob === "number" ? j.lead_reversal_prob : 0;
            const lrAlert = Boolean(j.lead_reversal_alert);
            perImgRef.current[curKey] = { imageId: curKey, ai_diagnoses: aiList, measurements: { hr_bpm: nextHr, pr_ms: nextPr, qrs_ms: nextQrs, qt_ms: nextQt, axis_deg: nextAx, source: imgSrcTag, qtc_hr_mismatch: Boolean(j.hybrid_diagnosis?.rules_qtc?.hr_source_mismatch), qtc_hr_bpm: typeof j.hybrid_diagnosis?.rules_qtc?.hr_bpm_in === "number" ? j.hybrid_diagnosis.rules_qtc.hr_bpm_in : null }, gradcamUrl: typeof j.gradcam_data_url === "string" ? j.gradcam_data_url : null, gradcamFocusRegion: typeof j.gradcam_focus_region === "string" ? j.gradcam_focus_region : null, lead_reversal_alert: lrAlert, lead_reversal_prob: lrProb, detected_speed_mm_s: detSpeed, detected_gain_mm_mv: detGain };
            const fused = fuseMultiImageAnalyses(Object.values(perImgRef.current));
            const finalAi = fused ? fused.ai_diagnoses : aiList;
            const fm = fused ? fused.measurements : { hr_bpm: nextHr, pr_ms: nextPr, qrs_ms: nextQrs, qt_ms: nextQt, axis_deg: nextAx, source: imgSrcTag, qtc_hr_mismatch: Boolean(j.hybrid_diagnosis?.rules_qtc?.hr_source_mismatch), qtc_hr_bpm: typeof j.hybrid_diagnosis?.rules_qtc?.hr_bpm_in === "number" ? j.hybrid_diagnosis.rules_qtc.hr_bpm_in : null };
            const provKind = fm.source === "device_ocr" ? "device_ocr" : "pixel_estimate";
            const man = manualIvRef.current;
            const hasManual = Object.values(man).some((v) => v != null);
            const pickIv = (k: "hr_bpm" | "pr_ms" | "qrs_ms" | "qt_ms" | "axis_deg", autoVal: number | null | undefined, prevVal: number | null) =>
              man[k] != null ? man[k]! : (autoVal ?? prevVal);
            // The server resolves provenance per field (a card can mix a printed HR with a model QT), so its answer
            // wins over the single page-level kind: the rate-threshold rule reads this to know whether the rate is
            // printed or estimated.
            const serverProv = (j.measurement_provenance ?? {}) as Partial<Record<MeasurementValueKey, { value?: number | null; source?: string | null }>>;
            const pickProv = (k: "hr_bpm" | "pr_ms" | "qrs_ms" | "qt_ms" | "axis_deg", autoVal: number | null | undefined) =>
              man[k] != null
                ? makeProvenanced(man[k]!, "manual", k)
                : makeProvenanced(autoVal ?? null, (serverProv[k]?.source ?? provKind) as Parameters<typeof makeProvenanced>[1], k);
            const jDemo = (j.demographics || {}) as { age?: number | null; age_band?: WizardFeatures["age_band"]; sex?: "male" | "female" | "unknown" | null };
            const wfRaw = (j.waveform && typeof j.waveform === "object" ? j.waveform : {}) as Record<string, unknown>;
            const wfNum = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
            const wfR = (wfRaw.r_mm && typeof wfRaw.r_mm === "object" ? wfRaw.r_mm : {}) as Record<string, unknown>;
            const wfS = (wfRaw.s_mm && typeof wfRaw.s_mm === "object" ? wfRaw.s_mm : {}) as Record<string, unknown>;
            const wfAv = (wfRaw.av_block && typeof wfRaw.av_block === "object" ? wfRaw.av_block : {}) as Record<string, unknown>;
            const wfArr = (wfRaw.arrhythmia_quality && typeof wfRaw.arrhythmia_quality === "object" ? wfRaw.arrhythmia_quality : {}) as Record<string, unknown>;
            const wfAvAllowed = wfArr.av_reliable === true;
            const wfPauseAllowed = wfArr.rr_pause_reliable === true;
            const wfEctopyAllowed = wfArr.ectopy_reliable === true;
            const v2Pw = ((j.v2_onnx as { pwave?: Record<string, unknown> } | undefined)?.pwave && typeof (j.v2_onnx as { pwave?: Record<string, unknown> }).pwave === "object"
              ? (j.v2_onnx as { pwave: Record<string, unknown> }).pwave
              : null);
            const pwRatio = wfAvAllowed ? wfNum(wfAv.p_qrs_ratio) : (v2Pw && v2Pw.p_present === true ? wfNum(v2Pw.p_qrs_ratio) : null);
            const pwRate = wfAvAllowed ? wfNum(wfAv.p_rate_bpm) : (v2Pw && v2Pw.p_present === true ? wfNum(v2Pw.p_rate) : null);
            const pwDissoc = wfAvAllowed ? wfAv.av_dissociation === true : Boolean(v2Pw && v2Pw.p_present === true && v2Pw.av_dissociation === true);
            const pwNoncond = wfAvAllowed
              ? (wfNum(wfAv.p_qrs_ratio) ?? 0) >= 1.25
              : Boolean(v2Pw && v2Pw.p_present === true && ((wfNum(v2Pw.nonconducted_p_waves) ?? 0) >= 1 || (wfNum(v2Pw.p_qrs_ratio) ?? 0) >= 1.25));
            const nextStElev = j.st_measurable && j.st_elevation_mm && Object.keys(j.st_elevation_mm).length > 0 ? (j.st_elevation_mm as Record<string, number>) : {};
            const nextStDep = j.st_measurable && Array.isArray(j.st_depression_leads) ? (j.st_depression_leads as string[]) : [];
            const nextTwi = j.st_measurable && Array.isArray(j.t_wave_inversion_leads) ? (j.t_wave_inversion_leads as string[]) : [];
            const hasAnyAiSt = Object.keys(nextStElev).length > 0 || nextStDep.length > 0 || nextTwi.length > 0;
            const isSingleImageUpload = Object.keys(perImgRef.current).length <= 1;
            const serverCanon = (isSingleImageUpload && j.hybrid_diagnosis?.canonical_features && typeof j.hybrid_diagnosis.canonical_features === "object")
              ? (j.hybrid_diagnosis.canonical_features as Partial<WizardFeatures>)
              : null;
            setFeatures((prev) => {
              if (serverCanon) {
                // Single Source of Truth: hydrate directly from the exact WizardFeatures evaluated on the server,
                // preserving only clinician-entered manual intervals and any clinical cards already toggled.
                return {
                  ...prev,
                  ...serverCanon,
                  age: prev.age ?? serverCanon.age ?? jDemo.age ?? null,
                  age_band: prev.age_band ?? serverCanon.age_band ?? jDemo.age_band ?? null,
                  sex: (prev.sex && prev.sex !== "unknown") ? prev.sex : (serverCanon.sex ?? jDemo.sex ?? prev.sex ?? "unknown"),
                  bp_status: prev.bp_status ?? "normal",
                  glucose_status: prev.glucose_status ?? "normal",
                  spo2_status: prev.spo2_status ?? "normal",
                  temp_status: prev.temp_status ?? "normal",
                  symptom_onset: prev.symptom_onset ?? "acute",
                  chest_pain_or_shock: Boolean(prev.chest_pain_or_shock),
                  pleuritic_or_dehydration_or_bleed: Boolean(prev.pleuritic_or_dehydration_or_bleed),
                  palpitations: Boolean(prev.palpitations),
                  pain_free_window: Boolean(prev.pain_free_window),
                  hemodynamic_unstable: Boolean(prev.hemodynamic_unstable),
                  pulse_absent: Boolean(prev.pulse_absent),
                  dka_ckd_or_high_k: Boolean(prev.dka_ckd_or_high_k),
                  on_digoxin: Boolean(prev.on_digoxin),
                  hypo_k_or_diuretics: Boolean(prev.hypo_k_or_diuretics),
                  fever_or_cocaine_or_sodium_blocker: Boolean(prev.fever_or_cocaine_or_sodium_blocker),
                  has_pacemaker: Boolean(prev.has_pacemaker),
                  tremor_or_nebulizer_or_loose_lead: Boolean(prev.tremor_or_nebulizer_or_loose_lead),
                  syncope_or_family_scd: Boolean(prev.syncope_or_family_scd),
                  post_emotional_stress: Boolean(prev.post_emotional_stress),
                  is_competitive_athlete: Boolean(prev.is_competitive_athlete),
                  asymptomatic_nocturnal: Boolean(prev.asymptomatic_nocturnal),
                  hr_bpm: man.hr_bpm != null ? man.hr_bpm : (serverCanon.hr_bpm ?? null),
                  pr_ms: man.pr_ms != null ? man.pr_ms : (serverCanon.pr_ms ?? null),
                  qrs_ms: man.qrs_ms != null ? man.qrs_ms : (serverCanon.qrs_ms ?? null),
                  qt_ms: man.qt_ms != null ? man.qt_ms : (serverCanon.qt_ms ?? null),
                  axis_deg: man.axis_deg != null ? man.axis_deg : (serverCanon.axis_deg ?? null),
                  qtc_hr_bpm: man.qt_ms != null ? null : (serverCanon.qtc_hr_bpm ?? null),
                  qtc_qrs_ms: man.qt_ms != null ? null : (serverCanon.qtc_qrs_ms ?? null),
                  qtc_source: man.qt_ms != null ? "manual" : (serverCanon.qtc_source ?? null),
                  qtc_ai_unreliable: man.qt_ms != null ? false : Boolean(serverCanon.qtc_ai_unreliable),
                  qtc_ai_suppressed_reason: man.qt_ms != null ? null : (serverCanon.qtc_ai_suppressed_reason ?? null),
                  measurement_provenance: hasManual
                    ? {
                        ...(serverCanon.measurement_provenance ?? {}),
                        ...(man.hr_bpm != null ? { hr_bpm: makeProvenanced(man.hr_bpm, "manual", "hr_bpm") } : {}),
                        ...(man.pr_ms != null ? { pr_ms: makeProvenanced(man.pr_ms, "manual", "pr_ms") } : {}),
                        ...(man.qrs_ms != null ? { qrs_ms: makeProvenanced(man.qrs_ms, "manual", "qrs_ms") } : {}),
                        ...(man.qt_ms != null ? { qt_ms: makeProvenanced(man.qt_ms, "manual", "qt_ms") } : {}),
                        ...(man.axis_deg != null ? { axis_deg: makeProvenanced(man.axis_deg, "manual", "axis_deg") } : {}),
                      }
                    : serverCanon.measurement_provenance,
                };
              }
              return {
                ...prev, age: prev.age ?? jDemo.age ?? null, age_band: prev.age_band ?? jDemo.age_band ?? null, sex: (prev.sex && prev.sex !== "unknown") ? prev.sex : (jDemo.sex ?? prev.sex ?? "unknown"), paper_speed_mm_s: fused ? fused.detected_speed_mm_s : detSpeed, gain_mm_mv: fused ? fused.detected_gain_mm_mv : detGain,
                hr_bpm: pickIv("hr_bpm", fm.hr_bpm, prev.hr_bpm), pr_ms: pickIv("pr_ms", fm.pr_ms, prev.pr_ms), qrs_ms: pickIv("qrs_ms", fm.qrs_ms, prev.qrs_ms), qt_ms: pickIv("qt_ms", fm.qt_ms, prev.qt_ms), qtc_hr_bpm: man.qt_ms != null ? null : (bm.qt_ms == null ? (rqHr ?? ((aiIv.qt_ms != null && aiIv.hr_bpm != null) ? aiIv.hr_bpm : null)) : null), qtc_qrs_ms: man.qt_ms != null ? null : (bm.qt_ms == null ? (rqQrs ?? ((aiIv.qt_ms != null && aiIv.qrs_ms != null) ? aiIv.qrs_ms : null)) : null), qtc_source: man.qt_ms != null ? "manual" : (rq?.source ?? (bm.qt_ms != null ? "printed_header" : (fm.qt_ms != null ? "ai_intervals" : null))), qtc_ai_unreliable: man.qt_ms != null ? false : Boolean(rq?.ai_alert_suppressed || rq?.hr_source_mismatch || ((rq?.source === "ai_intervals" || rq?.source === "v4_qt_specialist" || (bm.qt_ms == null && fm.qt_ms != null)) && ((rqQrs ?? fm.qrs_ms) != null && (rqQrs ?? fm.qrs_ms)! >= 120))), qtc_ai_suppressed_reason: man.qt_ms != null ? null : (rq?.withheld_reason ?? rq?.ai_alert_suppressed_reason ?? null), axis_deg: pickIv("axis_deg", fm.axis_deg, prev.axis_deg),
                st_measurable: typeof j.st_measurable === "boolean" ? j.st_measurable : undefined,
                st_elevation_mm: nextStElev,
                st_elevation_leads: Object.keys(nextStElev),
                st_depression_leads: nextStDep,
                t_wave_inversion_leads: nextTwi,
                st_provenance: hasAnyAiSt ? ("ai_model" as const) : undefined,
                s_v1_mm: wfNum(wfS.V1),
                r_v1_mm: wfNum(wfR.V1),
                r_v5_mm: wfNum(wfR.V5),
                r_v6_mm: wfNum(wfR.V6),
                s_v3_mm: wfNum(wfS.V3),
                r_avl_mm: wfNum(wfR.aVL),
                v1_r_to_s_ratio: wfNum(wfRaw.v1_r_to_s_ratio),
                tall_r_v1_v2: ((wfNum(wfR.V1) ?? 0) >= 7 || (wfNum(wfR.V2) ?? 0) >= 7) ? true : undefined,
                rr_cv: wfNum(wfRaw.rr_cv),
                max_rr_ratio: wfPauseAllowed && wfAvAllowed ? wfNum(wfRaw.max_rr_ratio) : null,
                n_beats: wfNum(wfRaw.n_beats),
                ectopy_pattern: wfEctopyAllowed ? ((wfRaw.ectopy_pattern as "bigeminy" | "trigeminy" | "frequent" | null | undefined) ?? null) : null,
                p_qrs_ratio: pwRatio,
                atrial_rate_bpm: pwRate,
                av_dissociation: pwDissoc,
                nonconducted_p_waves: pwNoncond,
                premature_beats_wide: wfEctopyAllowed && typeof wfRaw.premature_beats_wide === "boolean" ? wfRaw.premature_beats_wide : undefined,
                measurement_provenance: { hr_bpm: pickProv("hr_bpm", fm.hr_bpm), pr_ms: pickProv("pr_ms", fm.pr_ms), qrs_ms: pickProv("qrs_ms", fm.qrs_ms), qt_ms: pickProv("qt_ms", fm.qt_ms), axis_deg: pickProv("axis_deg", fm.axis_deg) },
                ai_predictions: finalAi, lead_reversal_alert: fused ? fused.lead_reversal_alert : lrAlert, lead_reversal_prob: fused ? (fused.lead_reversal_prob ?? lrProb) : lrProb,
              };
            });
            const hasOcrNum = bm.hr_bpm != null || bm.pr_ms != null || bm.qrs_ms != null || bm.qt_ms != null || bm.axis_deg != null;
            const hasFallbackNum = aiIv.hr_bpm != null || aiIv.qrs_ms != null || aiIv.qt_ms != null || fallbackM.hr_bpm != null;
            setMeasurementSource(hasManual ? "manual" : hasOcrNum ? "device_ocr" : hasFallbackNum ? "auto_waveform" : null);
            setImgAnalysis(null);
            setAnalysisPhase("ready");
            setAnalysisError(null);
            setAnalysisBackendState(null);
            // Deferred Async Grad-CAM: fire silently in background in Standard mode when main response omitted Grad-CAM
            const hasInlineGc = typeof j.gradcam_data_url === "string" && j.gradcam_data_url.startsWith("data:image/");
            if (!hasInlineGc && ecgModeRef.current !== "emergency" && kind === "image") {
              const topDiagCode = finalAi?.[0]?.code ?? aiList?.[0]?.code ?? null;
              setGradcamLoading(true);
              void postEcgGradcam(blob, uploadName, topDiagCode).then((gcRes) => {
                if (mySeq !== uploadSeqRef.current) return;
                if (gcRes.ok) {
                  setGradcamUrl(gcRes.gradcam_url);
                  if (gcRes.focus_region) setGradcamFocusRegion(gcRes.focus_region);
                  if (perImgRef.current[curKey]) {
                    perImgRef.current[curKey].gradcamUrl = gcRes.gradcam_url;
                    if (gcRes.focus_region) perImgRef.current[curKey].gradcamFocusRegion = gcRes.focus_region;
                  }
                }
              }).finally(() => {
                if (mySeq === uploadSeqRef.current) setGradcamLoading(false);
              });
            }
            return;
          }
        }
      } catch (err) {
        if (mySeq !== uploadSeqRef.current) return;
        // A request that produced no response is a failure, not a reading. This is where the page used to
        // fall back to the in-browser estimator and show its rate as a finished analysis: on a 504 the
        // record printed 78 bpm and the field showed 137 bpm under a green "ECG Analyzed & Ready" banner.
        // Nothing on that path measures the tracing against the print, so it no longer runs and the route's
        // own message is what the user sees.
        const timedOut = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
        failAnalysis(
          timedOut
            ? isAr
              ? "استغرق التحليل وقتاً أطول من المعتاد (بسبب حجم الصورة أو الخروج من التطبيق أثناء الفحص). لم يُخصم من رصيدك — قصّ حواف الصورة (Crop) أو اضغط «حالة جديدة» وأعد الرفع."
              : "Analysis took longer than usual (often due to large image size or backgrounding the tab). No quota was deducted — try cropping the borders (Crop) or tap New Case and upload again."
            : err instanceof Error && err.message
              ? err.message
              : isAr
                ? "تعذر إتمام تحليل رسم القلب حاليًا. حاول مرة أخرى."
                : "Unable to complete ECG analysis right now. Please retry."
        );
      }
    } catch (err) {
      if (mySeq === uploadSeqRef.current) {
        failAnalysis(
          err instanceof Error && err.message
            ? err.message
            : isAr
              ? "تعذر إتمام تحليل رسم القلب حاليًا. حاول مرة أخرى."
              : "Unable to complete ECG analysis right now. Please retry."
        );
      }
    } finally {
      if (mySeq === uploadSeqRef.current && queuePendingRef.current === null) setAnalyzingImg(false);
    }
  };
  const addFiles = (fileList: FileList | null, options?: { append?: boolean }) => {
    if (!fileList || fileList.length === 0) return;
    const picked = Array.from(fileList);
    const rejected = picked.filter((f) => uploadKindOf(f) === "unsupported");
    const valid = picked.filter((f) => uploadKindOf(f) !== "unsupported");
    if (valid.length === 0) {
      // Never swallow an unsupported file silently: say what is accepted and send nothing.
      setImgAnalysis(unsupportedUploadMessage(rejected[0]?.name || "", isAr));
      return;
    }

    const maxAllowed = MAX_MULTI_IMAGES;
    const shouldAppend = Boolean(options?.append) && images.length > 0;
    const baseCount = shouldAppend ? images.length : 0;
    const baseBytes = shouldAppend ? images.reduce((acc, im) => acc + (im.sizeBytes ?? 0), 0) : 0;

    const accepted: File[] = [];
    let runningBytes = baseBytes;
    let skippedByCount = 0;
    let skippedBySize = 0;

    for (const f of valid) {
      if (baseCount + accepted.length >= maxAllowed) {
        skippedByCount++;
        continue;
      }
      if (runningBytes + f.size > MAX_TOTAL_UPLOAD_BYTES) {
        skippedBySize++;
        continue;
      }
      accepted.push(f);
      runningBytes += f.size;
    }

    const warnings: string[] = [];
    if (rejected.length > 0) warnings.push(unsupportedUploadMessage(rejected.map((f) => f.name).join(", "), isAr));
    if (skippedByCount > 0) {
      warnings.push(
        isAr
          ? `⚠️ الحد الأقصى المسموح به هو ${maxAllowed} صور فقط لنفس التخطيط (تم تجاهل ${skippedByCount}).`
          : `⚠️ Maximum ${maxAllowed} images allowed per ECG study (${skippedByCount} skipped).`
      );
    }
    if (skippedBySize > 0) {
      warnings.push(
        isAr
          ? "⚠️ الحجم الإجمالي للصور لا يجب أن يتعدى 20 ميجا (تم استبعاد الصور الزائدة)."
          : "⚠️ Total image size must not exceed 20 MB (excess files skipped)."
      );
    }
    if (warnings.length > 0) setPasteHint(warnings.join(" "));
    if (accepted.length === 0) return;

    let batchSeq: number;
    if (shouldAppend) {
      // Append mode: preserve existing images & perImgRef so all shots assist and fuse together
      batchSeq = uploadSeqRef.current || ++uploadSeqRef.current;
    } else {
      // Fresh upload: reset prior case state and stamp monotonic request ID
      batchSeq = ++uploadSeqRef.current; perImgRef.current = {}; const keepPre = images.length === 0 ? featuresRef.current : null; if (images.length > 0) manualIvRef.current = {}; const mInit = manualIvRef.current; setFeatures({ ...INITIAL_WIZARD_FEATURES, ...(keepPre ? { age: keepPre.age, age_band: keepPre.age_band, sex: keepPre.sex, bp_status: keepPre.bp_status, glucose_status: keepPre.glucose_status, spo2_status: keepPre.spo2_status, temp_status: keepPre.temp_status, symptom_onset: keepPre.symptom_onset, chest_pain_or_shock: keepPre.chest_pain_or_shock, pleuritic_or_dehydration_or_bleed: keepPre.pleuritic_or_dehydration_or_bleed, palpitations: keepPre.palpitations, pulse_absent: keepPre.pulse_absent, pain_free_window: keepPre.pain_free_window, hemodynamic_unstable: keepPre.hemodynamic_unstable, dka_ckd_or_high_k: keepPre.dka_ckd_or_high_k, on_digoxin: keepPre.on_digoxin, hypo_k_or_diuretics: keepPre.hypo_k_or_diuretics, fever_or_cocaine_or_sodium_blocker: keepPre.fever_or_cocaine_or_sodium_blocker, has_pacemaker: keepPre.has_pacemaker, tremor_or_nebulizer_or_loose_lead: keepPre.tremor_or_nebulizer_or_loose_lead, syncope_or_family_scd: keepPre.syncope_or_family_scd, post_emotional_stress: keepPre.post_emotional_stress, is_competitive_athlete: keepPre.is_competitive_athlete, asymptomatic_nocturnal: keepPre.asymptomatic_nocturnal } : {}), ...(mInit.hr_bpm != null ? { hr_bpm: mInit.hr_bpm } : {}), ...(mInit.pr_ms != null ? { pr_ms: mInit.pr_ms } : {}), ...(mInit.qrs_ms != null ? { qrs_ms: mInit.qrs_ms } : {}), ...(mInit.qt_ms != null ? { qt_ms: mInit.qt_ms } : {}), ...(mInit.axis_deg != null ? { axis_deg: mInit.axis_deg } : {}) }); setRemoteAnalysis(null); setImgAnalysis(null); setImageQualityNote(null); setGradcamUrl(null); setGradcamFocusRegion(null); userEditingInputsRef.current = false; setShowResults(false); setSmartConfirmOpen(false); if (!keepPre) { setSymptomChoice(null); setStep(1); setAwaitingImage(false); } setImages([]);
    }

    accepted.forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => { if (batchSeq !== uploadSeqRef.current) return;
        const dataUrl = String(reader.result || "");
        const newId = `${Date.now()}-${Math.random()}`;
        const kind: "image" | "pdf" = uploadKindOf(file) === "pdf" ? "pdf" : "image";
        setImages((prev) => { const next = [...prev, { id: newId, name: file.name, dataUrl, kind, sizeBytes: file.size }]; setActiveImgIdx(next.length - 1); return next; });
        if (kind === "image") {
          void assessEcgImageQuality(dataUrl).then((qReport) => {
            if (batchSeq !== uploadSeqRef.current) return;
            if (qReport.hardBlocked) {
              setQualityGatePending({ report: qReport, dataUrl, file, imageId: newId, batchSeq });
              return;
            }
            if (!qReport.ok && qReport.warnings.length > 0) {
              setQualityGatePending({ report: qReport, dataUrl, file, imageId: newId, batchSeq });
              return;
            }
            setQualityGatePending(null);
            void runImageExtraction(dataUrl, file, newId, batchSeq, kind);
          });
        } else {
          setQualityGatePending(null);
          void runImageExtraction(dataUrl, file, newId, batchSeq, kind);
        }
      };
      reader.readAsDataURL(file);
    });
  };
  const removeImage = (idx: number) => {
    setImages((prev) => {
      const removed = prev[idx];
      if (removed) delete perImgRef.current[removed.id];
      const next = prev.filter((_, i) => i !== idx);
      const fused = fuseMultiImageAnalyses(Object.values(perImgRef.current));
      if (fused) { setFeatures((f) => ({ ...f, ai_predictions: fused.ai_diagnoses, lead_reversal_alert: fused.lead_reversal_alert })); }
      const nextIdx = Math.max(0, Math.min(activeImgIdx, next.length - 1));
      setActiveImgIdx(nextIdx);
      if (next.length === 0) { setAnalyzingImg(false); setImgAnalysis(null); setRemoteAnalysis(null); setBackendSource(null); setGradcamUrl(null); setGradcamFocusRegion(null); setShowResults(false); setAnalysisPhase("idle"); setAnalysisError(null); setAnalysisBackendState(null); setFeatures((f) => ({ ...INITIAL_WIZARD_FEATURES, age: f.age, age_band: f.age_band, sex: f.sex, bp_status: f.bp_status, glucose_status: f.glucose_status, spo2_status: f.spo2_status, temp_status: f.temp_status, symptom_onset: f.symptom_onset, chest_pain_or_shock: f.chest_pain_or_shock, pleuritic_or_dehydration_or_bleed: f.pleuritic_or_dehydration_or_bleed, palpitations: f.palpitations, pulse_absent: f.pulse_absent, pain_free_window: f.pain_free_window, hemodynamic_unstable: f.hemodynamic_unstable, dka_ckd_or_high_k: f.dka_ckd_or_high_k, on_digoxin: f.on_digoxin, hypo_k_or_diuretics: f.hypo_k_or_diuretics, fever_or_cocaine_or_sodium_blocker: f.fever_or_cocaine_or_sodium_blocker, has_pacemaker: f.has_pacemaker, tremor_or_nebulizer_or_loose_lead: f.tremor_or_nebulizer_or_loose_lead, syncope_or_family_scd: f.syncope_or_family_scd, post_emotional_stress: f.post_emotional_stress, is_competitive_athlete: f.is_competitive_athlete, asymptomatic_nocturnal: f.asymptomatic_nocturnal })); }
      return next;
    });
  };
  const toggleFlag = (key: keyof WizardFeatures) => {
    setFeatures((prev) => ({ ...prev, [key]: !prev[key] }));
  };
  const handleApplyCheck = (checkId: string, flagKey: keyof WizardFeatures) => {
    if (checkId === "chk_athlete_vagal") {
      setFeatures((p) => ({ ...p, is_competitive_athlete: true, asymptomatic_nocturnal: true }));
    } else {
      toggleFlag(flagKey);
    }
  };
  const smartConfirmGroup = useMemo(
    () => getSmartConfirmGroup(remoteAnalysis?.ai_diagnoses),
    [remoteAnalysis]
  );
  const hasAnalyzedImage = images.length > 0 && !imgAnalysis && ((features.ai_predictions?.length ?? 0) > 0 || remoteAnalysis !== null);
  // Intervals the clinician typed by hand win over anything the engine derived, so they keep the "manual" tag.
  const manualMeasurementKeys = (Object.entries(features.measurement_provenance ?? {}) as [MeasurementValueKey, { source?: string } | undefined][])
    .filter(([, p]) => p?.source === "manual")
    .map(([k]) => k);
  const visibleSteps = useMemo(() => [1, 2], []);
  const stepIdx = Math.max(0, visibleSteps.indexOf(step));
  const hasAnyClinicalCardInput =
    symptomChoice !== null ||
    bpPicked ||
    spo2Picked ||
    coursePicked ||
    hemoPicked ||
    medicalPicked ||
    features.bp_status !== "normal" ||
    features.glucose_status !== "normal" ||
    features.spo2_status !== "normal" ||
    features.temp_status !== "normal" ||
    Boolean(features.hemodynamic_unstable) ||
    Boolean(features.chest_pain_or_shock) ||
    Boolean(features.syncope_or_family_scd) ||
    Boolean(features.palpitations) ||
    Boolean(features.asymptomatic_nocturnal) ||
    Boolean(features.pleuritic_or_dehydration_or_bleed) ||
    Boolean(features.dka_ckd_or_high_k) ||
    Boolean(features.on_digoxin) ||
    Boolean(features.hypo_k_or_diuretics) ||
    Boolean(features.fever_or_cocaine_or_sodium_blocker) ||
    Boolean(features.is_competitive_athlete);
  const agePicked = Boolean(features.age_band);
  const sexPicked = features.sex === "male" || features.sex === "female";
  const missingStep1 = !agePicked || !sexPicked || !coursePicked || !hemoPicked || !bpPicked || !spo2Picked;
  const missingStep2 = symptomChoice === null || !medicalPicked;
  const hasRequiredClinicalContext = !missingStep1 && !missingStep2;
  const requestShowResults = () => {
    if (ecgMode !== "emergency" && (missingStep1 || missingStep2)) {
      setValidationAttempted(true);
      if (missingStep1 && step !== 1) setStep(1);
      else if (!missingStep1 && missingStep2 && step !== 2) setStep(2);
      cardsSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      return;
    }
    setValidationAttempted(false);
    if (!hasAnalyzedImage) {
      setAwaitingImage(true);
      return;
    }
    userEditingInputsRef.current = false;
    // Never trap the user in a redundant SmartConfirm screen once ECG analysis is ready
    setSmartConfirmOpen(false);
    setShowResults(true);
  };
  const advanceFrom = (cur: number) => {
    const i = visibleSteps.indexOf(cur);
    if (i >= 0 && i < visibleSteps.length - 1) setStep(visibleSteps[i + 1]); else requestShowResults();
  };
  useEffect(() => { if (!visibleSteps.includes(step)) setStep(visibleSteps[0] ?? 1); }, [visibleSteps, step]);
  useEffect(() => {
    if (!hasAnalyzedImage || showResults || userEditingInputsRef.current) return;
    if (awaitingImage) {
      setAwaitingImage(false);
      setSmartConfirmOpen(false);
      setShowResults(true);
    }
  }, [awaitingImage, hasAnalyzedImage, showResults]);
  const resetAll = () => { uploadSeqRef.current += 1; manualIvRef.current = {};
    perImgRef.current = {};
    setFeatures(INITIAL_WIZARD_FEATURES);
    setSymptomChoice(null);
    setBpPicked(false);
    setSpo2Picked(false);
    setCoursePicked(false);
    setHemoPicked(false);
    setMedicalPicked(false);
    setValidationAttempted(false);
    setStep(1);
    userEditingInputsRef.current = false;
    setShowResults(false);
    setSmartConfirmOpen(false); setAwaitingImage(false);
    setImages([]);
    setImgAnalysis(null);
    setImageQualityNote(null);
    setRemoteAnalysis(null);
    setBackendSource(null);
    setGradcamUrl(null);
    setGradcamLoading(false);
    setGradcamFocusRegion(null);
    setMeasurementSource(null);
    queuePendingRef.current = null; setQueueRetrySec(0); setQueueAttempt(0);
    setAnalysisPhase("idle");
    setAnalysisError(null);
    setAnalysisBackendState(null);
  };
  const parseOptNum = (val: string): number | null => {
    const trimmed = val.trim();
    if (!trimmed) return null;
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : null;
  };
  const ecgAutoDisablesCards = useMemo(() => {
    if (!hasAnalyzedImage) return false;
    try {
      return Boolean(runHybridEcgDiagnosis(features, { cardMode: "scoped" }).cardsAutoDisabled);
    } catch {
      return false;
    }
  }, [hasAnalyzedImage, features]);
  useEffect(() => {
    if (!hasAnalyzedImage || showResults) return;
    if (ecgMode === "emergency") {
      setAwaitingImage(false);
      setSmartConfirmOpen(false);
      setShowResults(true);
      return;
    }
    if (!hasRequiredClinicalContext) return;
    if (ecgAutoDisablesCards && (awaitingImage || step === 3)) {
      setAwaitingImage(false);
      setSmartConfirmOpen(false);
      setShowResults(true);
    }
  }, [hasAnalyzedImage, showResults, ecgMode, ecgAutoDisablesCards, hasRequiredClinicalContext, awaitingImage, step]);
  // v5.9 Single-Source-of-Truth: whenever clinical cards change after /api/ecg-analyze returned,
  // recompute server-side hybrid_diagnosis in ~5ms via /api/ecg-recompute (zero AI cost, zero quota)
  // so network payload (cards_received, finalUrgency, cardWarningEn) and UI badge never diverge.
  const activeCardPayloadJson = useMemo(() => {
    const payload: Record<string, unknown> = {};
    (["age","age_band","sex","bp_status","glucose_status","spo2_status","temp_status","symptom_onset","chest_pain_or_shock","pleuritic_or_dehydration_or_bleed","palpitations","pain_free_window","hemodynamic_unstable","pulse_absent","dka_ckd_or_high_k","on_digoxin","hypo_k_or_diuretics","fever_or_cocaine_or_sodium_blocker","has_pacemaker","tremor_or_nebulizer_or_loose_lead","syncope_or_family_scd","post_emotional_stress","is_competitive_athlete","asymptomatic_nocturnal"] as const).forEach((k) => {
      const v = features[k];
      if (v != null && v !== false && v !== "unknown" && v !== "normal" && !(k === "symptom_onset" && v === "acute")) payload[k] = v;
    });
    return JSON.stringify(payload);
  }, [
    features.age, features.age_band, features.sex, features.bp_status, features.glucose_status,
    features.spo2_status, features.temp_status, features.symptom_onset, features.chest_pain_or_shock,
    features.pleuritic_or_dehydration_or_bleed, features.palpitations, features.pain_free_window,
    features.hemodynamic_unstable, features.pulse_absent, features.dka_ckd_or_high_k,
    features.on_digoxin, features.hypo_k_or_diuretics,
    features.fever_or_cocaine_or_sodium_blocker, features.has_pacemaker,
    features.tremor_or_nebulizer_or_loose_lead, features.syncope_or_family_scd,
    features.post_emotional_stress, features.is_competitive_athlete, features.asymptomatic_nocturnal,
  ]);
  useEffect(() => {
    if (ecgMode === "emergency" || analysisPhase !== "ready" || !rawServerModalDataRef.current) return;
    if (activeCardPayloadJson === lastRecomputeCardSigRef.current) return;
    lastRecomputeCardSigRef.current = activeCardPayloadJson;
    const myRecomputeSeq = ++recomputeSeqRef.current;
    const cm = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("cards") === "legacy" ? "legacy" : "scoped";
    let cardsObj: Record<string, unknown> = {};
    try { cardsObj = JSON.parse(activeCardPayloadJson); } catch { /* noop */ }
    void fetch("/api/ecg-recompute", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        modalData: JSON.parse(JSON.stringify(rawServerModalDataRef.current, (_k, v) => (typeof v === "string" && v.length > 20000 ? undefined : v))),
        cards: cardsObj,
        cardMode: cm,
      }),
    }).then((r) => (r.ok ? r.json() : null)).then((d) => {
      if (myRecomputeSeq !== recomputeSeqRef.current || !d?.ok || !d.hybrid_diagnosis) return;
      if (rawServerModalDataRef.current) {
        rawServerModalDataRef.current = {
          ...rawServerModalDataRef.current,
          card_mode: d.card_mode,
          cards_received: d.cards_received,
          ignored_card_tokens: d.ignored_card_tokens,
          hybrid_diagnosis: d.hybrid_diagnosis,
        };
      }
    }).catch(() => { /* local hybridResult still keeps UI responsive offline */ });
  }, [activeCardPayloadJson, analysisPhase]);
  const hybridResult = useMemo(() => {
    if (!showResults) return null;
    const cm = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("cards") === "legacy" ? "legacy" : "scoped";
    let base: ReturnType<typeof runHybridEcgDiagnosis>;
    try { base = runHybridEcgDiagnosis(features, { cardMode: cm, emergencyMode: ecgMode === "emergency" }); } catch (err) { console.error("Hybrid ECG diagnosis error:", err); return null; }
    // The engine reads the trace; only the server sees the interpretation printed on the record. Paper that
    // says "ST & T wave abnormality, consider lateral ischemia" is a diagnosis the device already made, so it
    // is shown as one, above the engine's own findings, and the urgency follows the words the paper printed.
    const printedAll = remoteAnalysis?.printed_statements ?? [];
    // "Abnormal ECG" is a classification, not a diagnosis: beside a named printed statement it adds nothing,
    // so it is shown only when the record prints nothing more specific. Same rule as the server's.
    const printedSpecific = printedAll.filter((p) => p.code !== "PRINTED_ABNORMAL_ECG");
    const printed = printedSpecific.length > 0 ? printedSpecific : printedAll;
    const NSR_CODES = new Set(["NORMAL_SINUS_RHYTHM", "NO_ABNORMALITY_IN_ASSESSED_PARAMETERS"]);
    const serverNsrBlocked = Boolean(remoteAnalysis?.nsr_suppression?.blocked || remoteAnalysis?.printed_abnormal);
    const serverNsrReason = remoteAnalysis?.nsr_suppression?.reason ?? "the interpretation printed on the record reads abnormal";
    const printedClinicalDetail = (code: string, label: string) => {
      switch (code) {
        case "PRINTED_STEMI":
          return {
            expEn: `Device printed "${label}". Correlate immediately with clinical symptoms, ST elevation distribution, and serial ECGs.`,
            expAr: `عبارة مطبوعة من جهاز الـ ECG («${label}»). قارنها فورًا بالأعراض السريرية وتوزيع ارتفاع ST وتخطيطات متتابعة.`,
            actEn: "Immediate bedside evaluation, serial 12-lead ECGs, troponin, and urgent cardiology/cath-lab activation if clinically concordant.",
            actAr: "تقييم طارئ فورًا مع تخطيطات متتابعة وتروبونين وتفعيل مسار القسطرة القلبية عند التوافق السريري.",
          };
        case "PRINTED_ST_T_ABNORMALITY":
        case "PRINTED_ISCHEMIA":
          return {
            expEn: `Device printed "${label}". Non-specific or regional ST-T changes require correlation with symptoms, prior ECGs, and electrolytes.`,
            expAr: `عبارة مطبوعة من الجهاز («${label}»). تغيرات ST-T تستدعي المقارنة بالأعراض والتخطيطات السابقة والشوارد.`,
            actEn: "Compare with prior ECG, assess chest pain/ischemic equivalents, and order serial ECGs + troponin if acute ischemia is suspected.",
            actAr: "قارن بتخطيط سابق، قيّم أعراض نقص التروية، واطلب تخطيطات متتابعة وتروبونين عند الاشتباه الإقفاري.",
          };
        default:
          return {
            expEn: `Automated reading printed directly on the ECG paper ("${label}"). Verify visually against the waveform before acting.`,
            expAr: `قراءة آلية مطبوعة على ورقة الـ ECG («${label}»). تحقّق منها بصريًا على الموجة قبل اتخاذ قرار علاجي.`,
            actEn: "Correlate with waveform morphology, lead placement, and clinical context; automated machine statements can occasionally over- or under-call.",
            actAr: "اربطها بشكل الموجة وتركيب الأقطاب والسياق السريري لأن قراءة الجهاز الآلية قد تخطئ أحيانًا.",
          };
      }
    };
    const QTC_DERIVED_CODES = new Set(["LONG_QT", "LONG_QT_CRITICAL", "SHORT_QT", "AI_SHORT_QT"]);
    const shouldWithholdQtc = Boolean(features.qtc_ai_unreliable);
    const qtcWithholdReason = features.qtc_ai_suppressed_reason ?? "AI Long-QT alert suppressed (wide QRS / HR mismatch)";
    const hasOtherActiveNonNsr = base.primaryFindings.some(
      (f) =>
        !NSR_CODES.has(String(f.code)) &&
        !(shouldWithholdQtc && QTC_DERIVED_CODES.has(String(f.code))) &&
        !("isDemoted" in f && f.isDemoted)
    );
    const shouldWithholdNsr = serverNsrBlocked && (printed.length > 0 || hasOtherActiveNonNsr);
    const syncedBaseFindings = base.primaryFindings.map((f) => {
      const codeStr = String(f.code);
      if (shouldWithholdQtc && QTC_DERIVED_CODES.has(codeStr)) {
        return {
          ...f,
          isDemoted: true,
          tier: 3 as const,
          demotionReason: qtcWithholdReason,
        } as HybridDiagnosisResult["primaryFindings"][number];
      }
      if (shouldWithholdNsr && NSR_CODES.has(codeStr)) {
        return {
          ...f,
          isDemoted: true,
          tier: 3 as const,
          demotionReason: `Normal Sinus Rhythm withheld: ${serverNsrReason}`,
        } as HybridDiagnosisResult["primaryFindings"][number];
      }
      return f;
    });
    const activeSynced = syncedBaseFindings.filter((f) => !("isDemoted" in f && f.isDemoted));
    const recomputedBaseUrgency: PrintedUrgency = activeSynced.length > 0
      ? activeSynced.reduce<PrintedUrgency>(
          (worst, f) => (URGENCY_ORDER[f.urgency as PrintedUrgency] < URGENCY_ORDER[worst] ? (f.urgency as PrintedUrgency) : worst),
          "NORMAL"
        )
      : "NORMAL";
    if (printed.length === 0) {
      return (shouldWithholdNsr || shouldWithholdQtc)
        ? { ...base, finalUrgency: recomputedBaseUrgency as HybridDiagnosisResult["finalUrgency"], primaryFindings: syncedBaseFindings }
        : base;
    }
    const printedFindings = printed.map((p, i) => {
      const det = printedClinicalDetail(p.code, p.label);
      return {
        code: p.code,
        urgency: p.urgency,
        priority: i,
        urgency_label_en: p.urgency,
        urgency_label_ar: p.urgency,
        name_en: p.label,
        name_ar: p.label,
        evidence: [`Device OCR: ${p.label}`],
        explanation_ar: det.expAr,
        explanation_en: det.expEn,
        immediate_action_ar: det.actAr,
        immediate_action_en: det.actEn,
        confidence: "high",
        source: "printed_interpretation",
        sourceLabel: "Device Reading (printed on the record)",
        canonicalParent: p.code,
        fusionConfidence: 1,
        rankScore: 1,
        tier: 2,
        nStrongSources: 1,
        isDemoted: false,
        concordanceLevel: "strong",
        concordanceLabelEn: "Printed by the device",
        concordanceLabelAr: "مطبوع على الجهاز",
        isConfirmed: true,
        certaintyTier: "confirmed",
        sourceBreakdown: [],
      };
    }) as unknown as HybridDiagnosisResult["primaryFindings"];
    const printedWorst = printed.reduce<PrintedUrgency>((worst, p) => (URGENCY_ORDER[p.urgency] < URGENCY_ORDER[worst] ? p.urgency : worst), "NORMAL");
    const lifted = URGENCY_ORDER[printedWorst] < URGENCY_ORDER[recomputedBaseUrgency] ? printedWorst : recomputedBaseUrgency;
    return { ...base, finalUrgency: lifted as HybridDiagnosisResult["finalUrgency"], primaryFindings: [...printedFindings, ...syncedBaseFindings] };
  }, [showResults, features, remoteAnalysis, ecgMode]);
  const cardCls = isLight
    ? "cb-glass-card text-slate-900"
    : "cb-glass-card text-slate-100";
  const btnOptionCls = (active?: boolean) =>
    `w-full min-h-[44px] text-start px-4 py-3.5 rounded-2xl border cb-hover-lift cursor-pointer flex items-center justify-between gap-3 ${
      active
        ? isLight
          ? "bg-rose-500/15 border-[#9f1239] text-[#881337] shadow-[0_0_18px_rgba(159,18,57,0.16)]"
          : "bg-[#9f1239]/28 border-rose-400/75 text-rose-50 shadow-[0_0_20px_rgba(159,18,57,0.28)]"
        : isLight
          ? "cb-glass-nested hover:bg-teal-50/80 hover:border-teal-400/70 text-slate-800"
          : "cb-glass-nested hover:bg-white/10 hover:border-teal-400/50 text-slate-100"
    }`;
  const activeImage = images[activeImgIdx] || null;
  useEffect(() => {
    const id = activeImage?.id;
    if (!id) return;
    const rec = perImgRef.current[id];
    if (rec) {
      setGradcamUrl(rec.gradcamUrl ?? null);
      setGradcamFocusRegion(rec.gradcamFocusRegion ?? null);
    }
  }, [activeImage?.id]);
  // Auto-save analyzed ECG scan into local IndexedDB history & launch Serial Compare if baseline is active
  useEffect(() => {
    if (!hybridResult || !activeImage || analysisPhase === "analyzing") return;
    const scanKey = `${activeImage.id}::${hybridResult.finalUrgency}::${hybridResult.primaryFindings?.[0]?.code ?? ""}`;
    if (savedScanIdsRef.current.has(scanKey)) return;
    savedScanIdsRef.current.add(scanKey);

    void (async () => {
      const thumb = activeImage.kind === "image" ? await createCompressedThumbnail(activeImage.dataUrl) : null;
      const top =
        hybridResult.primaryFindings.find((f) => !("isDemoted" in f && f.isDemoted)) ??
        hybridResult.primaryFindings[0];
      const rec: EcgHistoryRecord = {
        id: activeImage.id,
        createdAt: Date.now(),
        label: activeImage.name || "ECG Scan",
        thumbnailDataUrl: thumb,
        gradcamDataUrl: gradcamUrl,
        finalUrgency: hybridResult.finalUrgency,
        topFindingCode: top?.code ?? "UNKNOWN",
        topFindingEn: top?.name_en ?? "ECG Finding",
        topFindingAr: top?.name_ar ?? top?.name_en ?? "نتيجة التخطيط",
        result: hybridResult,
        measurements: {
          hr_bpm: features.hr_bpm ?? remoteAnalysis?.ai_intervals?.hr_bpm ?? null,
          pr_ms: features.pr_ms ?? remoteAnalysis?.ai_intervals?.pr_ms ?? null,
          qrs_ms: features.qrs_ms ?? remoteAnalysis?.ai_intervals?.qrs_ms ?? null,
          qt_ms: features.qt_ms ?? remoteAnalysis?.ai_intervals?.qt_ms ?? null,
          qtc_ms: getPrimaryQtcDisplay(hybridResult.rulesResult?.measurements).valueMs ?? null,
          axis_deg: features.axis_deg ?? remoteAnalysis?.ai_intervals?.axis_deg ?? null,
          st_provenance: features.st_provenance ?? null,
          per_lead_st_mm: null,
        },
      };
      await saveEcgScan(rec);
      const updated = await listEcgScans();
      setHistoryScans(updated);
    })();
  }, [hybridResult, activeImage, analysisPhase, gradcamUrl, features, remoteAnalysis]);

  return (
    <div
      dir={isAr ? "rtl" : "ltr"}
      className={`h-full w-full overflow-y-auto px-3 sm:px-5 py-2.5 ${
        isLight ? "bg-transparent text-slate-900" : "bg-transparent text-slate-100"
      }`}
    >
      <div className="max-w-[1440px] mx-auto space-y-2.5 pb-6">
        {/* Top Engine Floating Glass Bar (Compact Single-Row on Mobile) */}
        <div className="cb-glass-pill rounded-2xl sm:rounded-full px-3 sm:px-5 py-1.5 sm:py-2 flex items-center justify-between gap-2">
          <div className="hidden sm:flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-[#9f1239]/25 border border-rose-400/45 flex items-center justify-center text-rose-300">
              <Activity className="w-4 h-4" />
            </div>
            <h1 className="font-black text-base sm:text-lg leading-tight">
              {isAr ? "محرك تشخيص الـ ECG" : "ECG Diagnostic Engine"}
            </h1>
          </div>
          <div className="w-full sm:w-auto flex flex-wrap items-center justify-between sm:justify-end gap-2">
            {analysisPhase !== "analyzing" && (
              <div className={`inline-flex items-center gap-1.5 min-h-[34px] sm:min-h-[38px] px-3 py-1 rounded-full text-[11px] font-extrabold border truncate ${analysisPhase === "failed" ? (isLight ? "bg-rose-100 border-rose-400 text-rose-900" : "bg-rose-500/15 border-rose-400/45 text-rose-200") : showResults ? (isLight ? "bg-emerald-100 border-emerald-400 text-emerald-900" : "bg-emerald-500/15 border-emerald-400/40 text-emerald-300") : analysisPhase === "ready" && hasAnalyzedImage ? (isLight ? "bg-teal-100 border-teal-400 text-teal-900" : "bg-teal-500/15 border-teal-400/40 text-teal-200") : (isLight ? "bg-slate-100 border-slate-300 text-slate-700" : "bg-white/5 border-white/10 text-slate-300")}`}>
                {analysisPhase === "failed" ? <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> : <Activity className="w-3.5 h-3.5 shrink-0" />}
                <span className="truncate">{analysisPhase === "queued" ? (isAr ? `في انتظار الدور (${queueRetrySec}ث)` : `Queued (${queueRetrySec}s)`) : analysisPhase === "failed" ? (isAr ? "توقّف الفحص" : "Scan Incomplete") : showResults ? (isAr ? "تم التشخيص" : "Diagnosis Ready") : hasAnalyzedImage ? (isAr ? "تمت القراءة — أكمل البطاقات" : "ECG Read — Complete Cards") : (isAr ? "بانتظار صورة الـ ECG" : "Awaiting ECG Image")}</span>
              </div>
            )}
            <button
              type="button"
              disabled={images.length === 0 && step === 1 && !showResults && !awaitingImage && !symptomChoice}
              onClick={resetAll}
              className={`shrink-0 inline-flex items-center gap-1.5 min-h-[34px] sm:min-h-[38px] px-3 py-1 rounded-full text-[11px] sm:text-xs font-bold border cb-hover-lift disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer ${isLight ? "bg-white/70 border-slate-300/80 text-slate-800 hover:bg-white" : "cb-glass-nested text-slate-100 hover:border-teal-400/40"}`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{isAr ? "حالة جديدة" : "New Case"}</span>
            </button>
          </div>
        </div>
        {analysisPhase === "analyzing" && (
          <div className={`rounded-2xl border px-3.5 py-2.5 text-xs leading-relaxed flex items-start gap-2.5 ${isLight ? "bg-amber-50/95 border-amber-300 text-amber-950" : "bg-amber-500/12 border-amber-400/35 text-amber-100"}`}>
            <Loader2 className="w-4 h-4 shrink-0 mt-0.5 animate-spin text-amber-400" />
            <div className="space-y-0.5">
              <div className="font-extrabold">
                {isAr
                  ? `جاري التحليل متعدد المراحل... (${analyzeElapsedSec} ثانية)`
                  : `Multi-Stage ECG Analysis in Progress... (${analyzeElapsedSec}s)`}
              </div>
              <div className="opacity-90">
                {analyzeElapsedSec < 12
                  ? (isAr
                      ? "يتم الآن فحص جودة الصورة ومعايرة الشبكة المليمترية وتشغيل 5 وحدات تشخيصية متخصصة — يستغرق التحليل عادة 15 إلى 30 ثانية."
                      : "Checking image clarity, calibrating the millimeter grid, and running 5 specialized diagnostic modules — typically takes 15–30 seconds.")
                  : analyzeElapsedSec < 28
                  ? (isAr
                      ? "جاري دمج نتائج الوحدات المتخصصة مع خريطة Grad-CAM وقواعد الطوارئ — يرجى الانتظار وعدم إغلاق الصفحة."
                      : "Fusing specialist outputs with spatial Grad-CAM and emergency cardiology rules — please keep this page open.")
                  : (isAr
                      ? "جاري استكمال الفحص الدقيق للتخطيط وسط ضغط الاستخدام الحالي — ثوانٍ وتظهر النتيجة، ورصيدك محفوظ بالكامل."
                      : "Completing deep multi-model review during peak demand — results will appear shortly and your quota is fully protected.")}
              </div>
            </div>
          </div>
        )}
        {cooldownLeftSec > 0 && analysisPhase !== "analyzing" && (
          <div className={`rounded-2xl border px-3.5 py-2 text-xs font-bold flex items-center justify-between gap-2 ${isLight ? "bg-sky-50/95 border-sky-300 text-sky-950" : "bg-sky-500/12 border-sky-400/35 text-sky-100"}`}>
            <span>
              {isAr
                ? `⏳ فترة انتظار إجبارية (5 دقائق) لمشتركي Pro للحفاظ على سرعة المحرك — الفحص القادم متاح خلال ${Math.floor(cooldownLeftSec / 60)}:${String(cooldownLeftSec % 60).padStart(2, "0")}`
                : `⏳ Mandatory 5-minute Pro cooldown to preserve engine speed — next scan available in ${Math.floor(cooldownLeftSec / 60)}:${String(cooldownLeftSec % 60).padStart(2, "0")}`}
            </span>
          </div>
        )}
        {freeRecoveryBanner && analysisPhase !== "analyzing" && (
          <div className={`rounded-2xl border px-3.5 py-2 text-xs font-bold leading-relaxed ${isLight ? "bg-amber-50/95 border-amber-300 text-amber-950" : "bg-amber-500/15 border-amber-400/40 text-amber-100"}`}>
            ⚠️ {freeRecoveryBanner}
          </div>
        )}
        {/* Local IndexedDB History & Serial Compare Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setHistoryOpen((o) => !o)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-extrabold cursor-pointer transition ${
              isLight
                ? "bg-white border-slate-300 text-slate-800 hover:bg-slate-50"
                : "bg-slate-900/75 border-white/15 text-slate-100 hover:bg-slate-800"
            }`}
          >
            <History className="w-3.5 h-3.5 text-cyan-400" />
            <span>
              {isAr
                ? `سجل الفحوصات (${historyScans.length})`
                : `Local ECG History (${historyScans.length})`}
            </span>
          </button>


        </div>

        {historyOpen && (
          <div className={`rounded-2xl border p-3 space-y-2 ${cardCls}`}>
            {historyScans.length === 0 ? (
              <p className="text-xs opacity-70">
                {isAr
                  ? "لا توجد فحوصات محفوظة محلياً بعد — يتم الحفظ تلقائياً على جهازك (IndexedDB) بعد كل تحليل."
                  : "No local scans saved yet — completed ECG analyses are saved privately on this device (IndexedDB)."}
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-64 overflow-y-auto">
                {historyScans.map((scan) => (
                  <div
                    key={scan.id}
                    className={`rounded-xl border p-2.5 flex items-center gap-2.5 ${
                      isLight ? "bg-slate-50 border-slate-200" : "bg-black/30 border-white/10"
                    }`}
                  >
                    {scan.thumbnailDataUrl ? (
                      <img
                        src={scan.thumbnailDataUrl}
                        alt={scan.label}
                        className="w-12 h-12 rounded-lg object-cover shrink-0 border border-white/15"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-lg bg-slate-800 shrink-0 flex items-center justify-center text-[10px] opacity-60">
                        ECG
                      </div>
                    )}
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="text-xs font-extrabold truncate">
                        {isAr ? scan.topFindingAr : scan.topFindingEn}
                      </div>
                      <div className="text-[10px] opacity-70">
                        {scan.finalUrgency} · {new Date(scan.createdAt).toLocaleString(isAr ? "ar-EG" : "en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                      </div>
                      <div className="flex items-center gap-1.5 pt-0.5">

                        <button
                          type="button"
                          onClick={() => {
                            void deleteEcgScan(scan.id).then(() => listEcgScans().then(setHistoryScans));
                          }}
                          className="p-1 rounded-full hover:bg-rose-500/20 text-rose-300 cursor-pointer"
                          title={isAr ? "حذف" : "Delete"}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Client-Side Image Quality Gate Banner */}
        {qualityGatePending && (
          <div
            className={`rounded-2xl border-2 p-3.5 space-y-2.5 ${
              qualityGatePending.report.hardBlocked
                ? isLight
                  ? "bg-rose-50 border-rose-400 text-rose-950"
                  : "bg-rose-950/70 border-rose-500/70 text-rose-100"
                : isLight
                  ? "bg-amber-50 border-amber-400 text-amber-950"
                  : "bg-amber-950/60 border-amber-400/65 text-amber-100"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs sm:text-sm font-black">
                {qualityGatePending.report.hardBlocked
                  ? isAr
                    ? "⛔ الصورة غير صالحة للتحليل — الدقة أقل من الحد الأدنى (160×80px)"
                    : "⛔ Image unreadable — resolution below minimum (160×80px)"
                  : isAr
                    ? `⚠️ تنبيه جودة الصورة (التقييم: ${qualityGatePending.report.score}/100)`
                    : `⚠️ Image Quality Warning (Score: ${qualityGatePending.report.score}/100)`}
              </div>
            </div>
            <ul className="space-y-1 text-xs">
              {qualityGatePending.report.warnings.map((w) => (
                <li key={w.code} className="leading-relaxed">
                  <strong>• {isAr ? w.titleAr : w.titleEn}:</strong> {isAr ? w.tipAr : w.tipEn}
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setQualityGatePending(null);
                  setImages([]);
                }}
                className="px-3.5 py-1.5 rounded-full bg-white/15 hover:bg-white/25 border border-current/30 text-xs font-extrabold cursor-pointer"
              >
                {isAr ? "اختيار / تصوير صورة أوضح" : "Retake / Choose Clearer Photo"}
              </button>
              {!qualityGatePending.report.hardBlocked && (
                <button
                  type="button"
                  onClick={() => {
                    const p = qualityGatePending;
                    setQualityGatePending(null);
                    void runImageExtraction(p.dataUrl, p.file, p.imageId, p.batchSeq, "image");
                  }}
                  className="cb-btn-primary px-3.5 py-1.5 rounded-full text-xs font-extrabold cursor-pointer"
                >
                  {isAr ? "كمّل التحليل برضو" : "Proceed Anyway"}
                </button>
              )}
            </div>
          </div>
        )}



        {/* Main Layout: Unified Centered Panel in Emergency Mode (before results) | 2-Column in 12-Lead */}
        {(() => {
          const isEmergencyCentered = ecgMode === "emergency" && !showResults && !smartConfirmOpen;
          return (
        <div className={isEmergencyCentered ? "max-w-xl mx-auto w-full" : "grid grid-cols-1 lg:grid-cols-12 gap-3 items-start"}>
          {/* LEFT (or Unified Centered Panel in Emergency Mode): Auto-Analyzing ECG Image Uploader + Grad-CAM */}
          <div className={isEmergencyCentered ? "space-y-2.5 w-full" : `lg:col-span-4 space-y-2.5 ${showResults ? "order-2 lg:order-1" : ""}`}>
            <div className={`${showResults ? "hidden " : ""}rounded-2xl border ${isEmergencyCentered ? (isLight ? "p-5 space-y-3.5 bg-white/95 border-rose-200/80 shadow-sm text-slate-900" : "p-5 space-y-3.5 bg-slate-900/50 border-rose-300/20 shadow-sm text-slate-100") : `p-3 space-y-2 ${cardCls}`}`}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-extrabold">
                  {isEmergencyCentered ? (
                    <>
                      <span className={`inline-flex h-6 w-6 items-center justify-center rounded-lg text-xs ${isLight ? "bg-rose-50 text-rose-600" : "bg-rose-400/15 text-rose-300"}`}>🚨</span>
                      <span className="text-sm font-black">{isAr ? "طوارئ" : "Emergency"}</span>
                    </>
                  ) : (
                    <>
                      <Layers className="w-4 h-4 text-cyan-400" />
                      <span>{isAr ? "صورة تخطيط القلب" : "ECG Image"}</span>
                    </>
                  )}
                </div>
                {activeImage && activeImage.kind !== "pdf" && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setHighContrast((v) => !v)}
                      className={`p-1.5 rounded-lg border transition cursor-pointer ${
                        highContrast
                          ? (isLight ? "bg-cyan-100 text-cyan-900 border-cyan-400" : "bg-cyan-500/30 text-cyan-200 border-cyan-400/50")
                          : (isLight ? "bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300" : "bg-slate-800/80 hover:bg-slate-700 text-slate-200 border-white/10")
                      }`}
                      title={isAr ? "تباين عالٍ" : "High Contrast"}
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setCropOpen(true)}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-bold transition cursor-pointer ${
                        isLight
                          ? "bg-cyan-50 hover:bg-cyan-100 text-cyan-900 border-cyan-300"
                          : "bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border-cyan-400/40"
                      }`}
                      title={isAr ? "قصّ الصورة" : "Crop ECG"}
                    >
                      <Crop className="w-3 h-3" />
                      <span>{isAr ? "قصّ" : "Crop"}</span>
                    </button>

                  </div>
                )}
              </div>
              {/* 12-Lead vs Emergency Mode Switcher — locks to selected mode once an image is uploaded */}
              <div className={`grid ${images.length > 0 ? "grid-cols-1" : "grid-cols-2"} gap-1 p-1 rounded-xl border text-[11px] font-bold ${isLight ? "bg-slate-100 border-slate-200" : "bg-black/30 border-white/10"}`}>
                {(images.length === 0 || ecgMode === "standard_12lead") && (
                  <button
                    type="button"
                    disabled={images.length > 0}
                    onClick={() => {
                      setEcgMode("standard_12lead");
                      if (hasAnalyzedImage && !hasRequiredClinicalContext) setShowResults(false);
                    }}
                    className={`py-1.5 px-2 rounded-lg transition flex flex-col items-center justify-center gap-0.5 ${images.length > 0 ? "cursor-default" : "cursor-pointer"} ${
                      ecgMode === "standard_12lead"
                        ? isLight ? "bg-white text-slate-900 shadow-sm border-2 border-teal-500/70" : "bg-white/12 text-white border border-teal-400/60 shadow-sm"
                        : isLight ? "bg-white/60 text-slate-600 border border-slate-300/80 hover:border-slate-400 hover:text-slate-900" : "bg-white/[0.03] text-slate-300 border border-white/15 hover:border-white/30 hover:text-white"
                    }`}
                  >
                    <span className={`text-[9px] font-extrabold leading-tight tracking-wide ${isLight ? "text-teal-700" : "text-teal-300"}`}>
                      {isAr ? "الأعلى دقة" : "Most Accurate"}
                    </span>
                    <span className="font-black">{isAr ? "12-Lead" : "12-Lead"}</span>
                  </button>
                )}
                {(images.length === 0 || ecgMode === "emergency") && (
                  <button
                    type="button"
                    disabled={images.length > 0}
                    onClick={() => {
                      setEcgMode("emergency");
                      setValidationAttempted(false);
                      if (hasAnalyzedImage) {
                        setAwaitingImage(false);
                        setSmartConfirmOpen(false);
                        setShowResults(true);
                      }
                    }}
                    className={`py-1.5 px-2 rounded-lg transition flex flex-col items-center justify-center gap-0.5 ${images.length > 0 ? "cursor-default" : "cursor-pointer"} ${
                      ecgMode === "emergency"
                        ? isLight ? "bg-rose-50 text-rose-800 border-2 border-rose-400 shadow-sm" : "bg-rose-500/20 text-rose-100 border border-rose-400/70 shadow-sm"
                        : isLight ? "bg-white/60 text-slate-600 border border-rose-200/90 hover:border-rose-300 hover:text-rose-700" : "bg-white/[0.03] text-slate-300 border border-rose-400/25 hover:border-rose-400/50 hover:text-rose-200"
                    }`}
                  >
                    <span className={`text-[9px] font-extrabold leading-tight text-center ${isLight ? "text-rose-600" : "text-rose-300"}`}>
                      {isAr ? "أسرع وأدق لقرار عاجل" : "Most Rapid & Accurate for Urgent Decision"}
                    </span>
                    <span className="inline-flex items-center justify-center gap-1 font-black">
                      <span>🚨</span>
                      <span>{isAr ? "طوارئ" : "Emergency"}</span>
                    </span>
                  </button>
                )}
              </div>
              {activeImage ? (
                <div className="space-y-2">
                  <div className="relative w-full overflow-auto rounded-xl border border-slate-700/70 bg-black/60">
                    {activeImage.kind === "pdf" ? (
                      <div className="flex flex-col items-center justify-center gap-2 px-4 py-8 text-center">
                        <FileText className="w-8 h-8 text-rose-300 shrink-0" />
                        <div dir="ltr" className="text-xs font-bold text-slate-100 break-all">{activeImage.name}</div>
                        <div className="text-[11px] leading-snug text-slate-300">
                          {isAr
                            ? "ملف PDF — الصفحة الأولى تُحوّل لصورة للتحليل (ملف المستند نفسه مش بيتعرض هنا)."
                            : "PDF file — the first page is rendered for analysis (the document itself is not previewed here)."}
                        </div>
                      </div>
                    ) : (
                      <img
                        src={activeImage.dataUrl}
                        alt={activeImage.name}
                        style={{ filter: highContrast ? "contrast(1.45) saturate(1.2)" : undefined }}
                        className="w-full h-auto transition-transform duration-150"
                      />
                    )}
                  </div>
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    {images.map((img, idx) => (
                      <div
                        key={img.id}
                        className={`relative shrink-0 rounded-lg border overflow-hidden cursor-pointer ${idx === activeImgIdx ? "border-rose-400 ring-1 ring-rose-400" : "border-slate-700"}`}
                        onClick={() => {
                          setActiveImgIdx(idx);
                          const cached = perImgRef.current[img.id];
                          if (cached) {
                            setGradcamUrl(cached.gradcamUrl ?? null);
                            setGradcamFocusRegion(cached.gradcamFocusRegion ?? null);
                          } else {
                            void runImageExtraction(img.dataUrl, undefined, img.id, undefined, img.kind);
                          }
                        }}
                      >
                        {img.kind === "pdf" ? (
                          <div className="w-12 h-9 flex items-center justify-center bg-slate-900/80 text-rose-300">
                            <FileText className="w-4 h-4" />
                          </div>
                        ) : (
                          <img src={img.dataUrl} alt={img.name} className="w-12 h-9 object-cover" />
                        )}
                        <button type="button" onClick={(e) => { e.stopPropagation(); removeImage(idx); }} className="absolute top-0.5 end-0.5 p-0.5 rounded bg-black/70 text-rose-300 hover:text-rose-100">
                          <Trash2 className="w-2.5 h-2.5" />
                        </button>
                      </div>
                    ))}
                    <label onContextMenu={(e) => { e.preventDefault(); setPasteMenu({ x: e.clientX, y: e.clientY }); }} className="shrink-0 w-12 h-9 rounded-lg border border-dashed border-slate-600 hover:border-cyan-400 flex items-center justify-center text-slate-400 hover:text-cyan-300 cursor-pointer">
                      <ImagePlus className="w-4 h-4" />
                      <input type="file" accept="image/*,application/pdf" multiple className="hidden" onChange={(e) => addFiles(e.target.files, { append: true })} />
                    </label>
                  </div>
                </div>
              ) : (
                <label
                  onContextMenu={(e) => { e.preventDefault(); setPasteMenu({ x: e.clientX, y: e.clientY }); }}
                  onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => { e.preventDefault(); setIsDragging(false); addFiles(e.dataTransfer.files); }}
                  className={`flex flex-col items-center justify-center gap-2 min-h-[112px] py-5 px-4 rounded-2xl border-2 border-dashed cursor-pointer transition-all duration-200 ${isDragging ? "cb-dropzone-active" : isLight ? "border-slate-300 hover:border-teal-500/70 bg-white/45" : "border-white/20 hover:border-teal-400/60 bg-white/[0.03]"}`}
                >
                  <ImagePlus className="cb-drop-icon w-7 h-7 text-rose-400" />
                  {isEmergencyCentered ? (
                    <div className="text-center space-y-1">
                      <div className="text-sm font-black">
                        {isAr ? "ارفع أو الصق شريط الـ ECG — والتشخيص هيطلعلك في ثواني" : "Drop or paste the ECG strip — diagnosis in seconds"}
                      </div>
                      <div className={`text-[11px] font-semibold ${isLight ? "text-rose-600/85" : "text-rose-300/80"}`}>
                        {isAr ? "مخصص لحالات الطوارئ فقط" : "Dedicated to emergency cases only"}
                      </div>
                    </div>
                  ) : (
                    <div className="text-xs font-bold text-center">{isAr ? "اسحب صورة الـ ECG هنا أو اضغط للرفع — أو كليك يمين للصق" : "Drop ECG image(s) here, click to upload, or right-click to Paste"}</div>
                  )}
                  <input type="file" accept="image/*,application/pdf" multiple className="hidden" onChange={(e) => addFiles(e.target.files)} />
                </label>
              )}
              <button
                type="button"
                onClick={() => setCameraOpen(true)}
                className="md:hidden cb-btn-primary w-full min-h-[44px] py-2.5 px-4 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                <span>{isAr ? "مسح الـ ECG بالكاميرا الذكية (حتى 4 صور)" : "Smart Camera ECG Scan (Up to 4 Shots)"}</span>
              </button>
              {!isEmergencyCentered && (
                <>
                  <div className={`rounded-xl border px-3 py-2 text-[11px] font-semibold leading-relaxed flex items-start gap-2 ${isLight ? "bg-sky-50/90 border-sky-200 text-sky-900" : "bg-sky-500/10 border-sky-400/25 text-sky-200/95"}`}>
                    <span className="shrink-0">💡</span>
                    <span>
                      {isAr
                        ? "لأدق نتيجة: صوّر التخطيط مستقيماً بإضاءة جيدة بدون فلاش أو اهتزاز. وفي شرائط المستشفيات الطويلة بالعرض (مثل أجهزة الـ 3-channel)، لف الموبايل بالعرض وصوّره على لقطتين أو 3 بالكتير (مثلاً لقطة لـ I–aVF ولقطة لـ V1–V6) — بحد أقصى 4 صور وبإجمالي لا يتعدى 20 ميجا، والنظام يدمجهم معاً لدعم التشخيص."
                        : "For best accuracy: keep the ECG upright, well-lit, flash off, and steady. For long horizontal hospital strips (e.g., 3-channel), rotate your phone to landscape and take 2–3 shots max (Limb I–aVF, then Precordial V1–V6) — max 4 images (≤ 20 MB total); all shots fuse together to strengthen the diagnosis."}
                    </span>
                  </div>
                  {/* Zero-Retention Privacy Badge */}
                  <div className={`rounded-xl border px-3 py-2 text-[11px] font-semibold leading-relaxed flex items-start gap-2 ${isLight ? "bg-emerald-50/90 border-emerald-200 text-emerald-950" : "bg-emerald-500/10 border-emerald-400/30 text-emerald-200/95"}`}>
                    <ShieldCheck className={`w-4 h-4 shrink-0 mt-0.5 ${isLight ? "text-emerald-600" : "text-emerald-400"}`} />
                    <span>
                      {isAr
                        ? "تُعالج صور التخطيط لحظياً في الذاكرة ولا يتم حفظ أي صور مرضى أو بيانات تعريفية على السيرفر."
                        : "ECG images are processed transiently in memory — no patient images or personally identifiable data are stored on our servers."}
                    </span>
                  </div>
                </>
              )}
              {!analyzingImg && typeof imgAnalysis === "string" && (<div className="rounded-xl bg-amber-500/15 border border-amber-400/45 px-3 py-2 text-xs font-bold text-amber-200">{imgAnalysis}</div>)}
              {!analyzingImg && imageQualityNote && (
                <div className="rounded-xl bg-amber-500/10 border border-amber-400/30 px-3 py-2 text-[11px] font-semibold text-amber-200/95 flex items-start gap-2">
                  <span className="shrink-0">⚠️</span>
                  <span>{imageQualityNote}</span>
                </div>
              )}
              {activeImage && analysisPhase === "ready" && remoteAnalysis && (
                <div className="rounded-xl bg-emerald-500/12 border border-emerald-400/35 px-3 py-2 text-xs font-bold text-emerald-300 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    {images.length > 1
                      ? isAr
                        ? "تم تحليل التخطيطات بنجاح"
                        : "ECGs Analyzed & Ready"
                      : isAr
                        ? "تم تحليل التخطيط بنجاح"
                        : "ECG Analyzed & Ready"}
                  </span>
                </div>
              )}
              {analysisPhase === "queued" && (
                <div role="status" className={`rounded-xl border px-3 py-2.5 text-xs space-y-1.5 ${isLight ? "bg-sky-50 border-sky-300 text-sky-950" : "bg-sky-500/12 border-sky-400/40 text-sky-100"}`}>
                  <div className="flex items-center justify-between gap-2 font-extrabold">
                    <span className="flex items-center gap-1.5">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-500 shrink-0" />
                      <span>{isAr ? "يوجد ضغط لحظي — تم حجز دورك" : "High Traffic — Your Slot is Reserved"}</span>
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-mono font-black ${isLight ? "bg-sky-200/80 text-sky-900" : "bg-sky-400/20 text-sky-200"}`}>
                      {queueRetrySec}s
                    </span>
                  </div>
                  <p className={`text-[11px] leading-relaxed ${isLight ? "text-sky-800" : "text-sky-200/90"}`}>
                    {isAr
                      ? `سيبدأ التحليل تلقائياً خلال ${queueRetrySec} ثانية${queueAttempt > 1 ? ` (محاولة ${queueAttempt}/3)` : ""} — عدد محاولاتك اليومية محفوظ بعناية. يمكنك استكمال بطاقات المريض الآن.`
                      : `Analysis will start automatically in ${queueRetrySec}s${queueAttempt > 1 ? ` (attempt ${queueAttempt}/3)` : ""} — your daily analyses are safely preserved. You can fill in the patient cards now.`}
                  </p>
                  <div className="flex items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => { setQueueRetryUntilMs(0); setQueueRetrySec(0); }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${isLight ? "bg-sky-600 text-white border-sky-700 hover:bg-sky-700" : "bg-sky-500/25 text-sky-100 border-sky-400/40 hover:bg-sky-500/35"}`}
                    >
                      {isAr ? "جرّب الآن" : "Retry Now"}
                    </button>
                    <button
                      type="button"
                      onClick={() => { queuePendingRef.current = null; uploadSeqRef.current += 1; setQueueRetryUntilMs(0); setQueueRetrySec(0); setAnalyzingImg(false); setAnalysisPhase("idle"); }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${isLight ? "bg-white text-slate-700 border-slate-300 hover:bg-slate-100" : "bg-white/5 text-slate-300 border-white/15 hover:bg-white/10"}`}
                    >
                      {isAr ? "إلغاء" : "Cancel"}
                    </button>
                  </div>
                </div>
              )}
              {analysisPhase === "failed" && analysisError && (
                <div role="alert" className="rounded-xl bg-rose-500/12 border border-rose-400/40 px-3 py-2 text-xs font-bold text-rose-200 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div className="space-y-0.5 min-w-0">
                    <div>{isAr ? "تعذّر إتمام القراءة هذه المرة" : "Couldn't complete this scan"}</div>
                    <div className="font-semibold text-rose-100/90 break-words">{analysisError}</div>
                  </div>
                </div>
              )}
            </div>
            {/* Grad-CAM Visual Focus Panel directly below ECG Image inside the scrollable column */}
            {showResults && images.length > 1 && (
              <div className={`rounded-xl border px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] ${cardCls}`}>
                <span className="font-bold opacity-85">
                  {isAr
                    ? `خريطة Grad-CAM معروضة حالياً على: صورة ${activeImgIdx + 1} من ${images.length}`
                    : `Grad-CAM currently shown for: Image ${activeImgIdx + 1} of ${images.length}`}
                </span>
                <div className="flex flex-wrap items-center gap-1">
                  {images.map((im, i) => {
                    const hasGc = Boolean(perImgRef.current[im.id]?.gradcamUrl);
                    const isSel = i === activeImgIdx;
                    return (
                      <button
                        key={im.id}
                        type="button"
                        onClick={() => {
                          setActiveImgIdx(i);
                          const cached = perImgRef.current[im.id];
                          if (cached) {
                            setGradcamUrl(cached.gradcamUrl ?? null);
                            setGradcamFocusRegion(cached.gradcamFocusRegion ?? null);
                          } else {
                            void runImageExtraction(im.dataUrl, undefined, im.id, undefined, im.kind);
                          }
                        }}
                        className={`px-2 py-0.5 rounded-lg border font-bold transition cursor-pointer ${
                          isSel
                            ? "bg-cyan-500/25 border-cyan-400 text-cyan-200"
                            : isLight
                              ? "border-slate-300 text-slate-700 hover:border-cyan-500/50"
                              : "border-white/15 text-slate-300 hover:border-cyan-400/50"
                        }`}
                      >
                        {isAr ? `صورة ${i + 1}` : `Image ${i + 1}`}{hasGc ? " ✓" : ""}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            {showResults && ecgMode !== "emergency" && (gradcamUrl || gradcamLoading) && (
              <EcgGradCamPanel
                isAr={isAr} isLight={isLight} cardCls={cardCls} gradcamUrl={gradcamUrl} loading={gradcamLoading} originalImageUrl={activeImage?.dataUrl ?? null} gradcamFocusRegion={gradcamFocusRegion}
                primaryCode={(hybridResult?.primaryFindings?.find((f) => !("isDemoted" in f && f.isDemoted)) ?? hybridResult?.primaryFindings?.[0])?.code ?? features.ai_predictions?.[0]?.code ?? null}
                primaryLabel={(hybridResult?.primaryFindings?.find((f) => !("isDemoted" in f && f.isDemoted)) ?? hybridResult?.primaryFindings?.[0])?.name_en ?? features.ai_predictions?.[0]?.label ?? null}
                extractedFindings={(hybridResult?.primaryFindings ?? []).filter((f) => !("isDemoted" in f && f.isDemoted)).map((f) => ({ code: f.code, label: f.name_en }))} measurements={{
                  hr_bpm: hybridResult?.rulesResult?.measurements.hr_bpm ?? features.hr_bpm,
                  pr_ms: hybridResult?.rulesResult?.measurements.pr_ms ?? features.pr_ms,
                  qrs_ms: hybridResult?.rulesResult?.measurements.qrs_ms ?? features.qrs_ms,
                  qt_ms: hybridResult?.rulesResult?.measurements.qt_ms ?? features.qt_ms,
                  qtc_ms: hybridResult?.rulesResult?.measurements.qtc_primary_ms ?? null,
                  qtc_critical: (hybridResult?.primaryFindings ?? []).some((f) => f.code === "LONG_QT_CRITICAL" && f.urgency === "CRITICAL"),
                  axis_deg: hybridResult?.rulesResult?.measurements.axis_deg ?? features.axis_deg,
                }}
              />
            )}
            {showResults && hybridResult && (
              <EcgMeasurementsPanel
                result={hybridResult}
                isAr={isAr}
                isLight={isLight}
                cardCls={cardCls}
                measurementSource={measurementSource}
                measurementProvenance={remoteAnalysis?.measurement_provenance ?? features.measurement_provenance}
                aiIntervals={remoteAnalysis?.ai_intervals ?? null}
                manualMeasurementKeys={manualMeasurementKeys}
                leadReversalAlert={Boolean(features.lead_reversal_alert)}
                leadReversalProb={features.lead_reversal_prob ?? 0}
                qtcSource={remoteAnalysis?.qtc_source ?? null}
                paperScale={remoteAnalysis?.paper_scale ?? null}
                reanalyzingPaperScale={analyzingImg}
                onOverridePaperScale={activeImage ? (spd, gn) => {
                  void runImageExtraction(activeImage.dataUrl, undefined, activeImage.id, undefined, activeImage.kind, 0, { speedMmS: spd, gainMmMv: gn });
                } : undefined}
              />
            )}
            {showResults && hybridResult && ecgMode === "emergency" && (
              <EcgPitfallsStack
                result={hybridResult}
                isAr={isAr}
                isLight={isLight}
                cardCls={cardCls}
                onApplyCheck={handleApplyCheck}
              />
            )}
          </div>
          {/* RIGHT: Patient Clinical Context Cards OR Hybrid Results (hidden in unified centered Emergency upload view) */}
          {!isEmergencyCentered && (
          <div ref={cardsSectionRef} className={`lg:col-span-8 space-y-3 ${showResults ? "order-1 lg:order-2" : ""}`}>
            {!showResults && !smartConfirmOpen && awaitingImage ? (
              analysisPhase === "failed" ? (
                <div className={`rounded-2xl border p-8 flex flex-col items-center justify-center text-center space-y-4 min-h-[280px] ${cardCls}`}>
                  <AlertTriangle className="w-10 h-10 text-rose-400" />
                  <div className="space-y-1.5 max-w-md">
                    <h3 className="text-base font-black">{isAr ? "تعذّر إتمام قراءة التخطيط حالياً" : "Couldn't complete this ECG scan"}</h3>
                    <p className="text-xs leading-relaxed text-rose-200/90 break-words">{analysisError}</p>
                    <p className={`text-[11px] leading-relaxed ${isLight ? "text-slate-600" : "text-slate-400"}`}>
                      {isAr ? "لم يتم خصم أي محاولة من رصيدك — يمكنك إعادة المحاولة الآن أو رفع صورة أوضح." : "No quota was deducted — you can retry now or upload a clearer image."}
                    </p>
                  </div>
                  {activeImage && (
                    <button type="button" onClick={() => void runImageExtraction(activeImage.dataUrl, undefined, activeImage.id, undefined, activeImage.kind)} className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold border border-rose-400/40 bg-rose-500/15 hover:bg-rose-500/25 text-rose-100 cursor-pointer">
                      {isAr ? "إعادة المحاولة" : "Try again"}
                    </button>
                  )}
                  <button type="button" onClick={() => { setAwaitingImage(false); setStep(2); }} className="px-4 py-2 rounded-xl text-xs font-bold border border-white/15 bg-white/5 hover:bg-white/10 text-slate-200 cursor-pointer">
                    {isAr ? "تعديل الأعراض" : "Edit Symptoms"}
                  </button>
                </div>
              ) : analysisPhase === "queued" ? (
                <div className={`rounded-2xl border p-8 flex flex-col items-center justify-center text-center space-y-4 min-h-[280px] ${cardCls}`}>
                  <div className={`flex h-14 w-14 items-center justify-center rounded-2xl border ${isLight ? "bg-sky-50 border-sky-200 text-sky-600" : "bg-sky-500/15 border-sky-400/35 text-sky-300"}`}>
                    <Loader2 className="w-7 h-7 animate-spin" />
                  </div>
                  <div className="space-y-1.5 max-w-md">
                    <h3 className="text-base font-black">
                      {isAr ? "يوجد ضغط لحظي على المحرك — دورك محجوز" : "High Engine Traffic — Your Slot is Reserved"}
                    </h3>
                    <p className={`text-xs leading-relaxed ${isLight ? "text-slate-600" : "text-slate-300"}`}>
                      {isAr
                        ? `سيبدأ تحليل تخطيط القلب تلقائياً خلال ${queueRetrySec} ثانية — عدد محاولاتك اليومية محفوظ بعناية.`
                        : `Your ECG analysis will begin automatically in ${queueRetrySec}s — your daily analyses are safely preserved.`}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => { setQueueRetryUntilMs(0); setQueueRetrySec(0); }}
                      className="cb-btn-primary px-4 py-2 rounded-xl text-xs font-black cursor-pointer"
                    >
                      {isAr ? "ابدأ الآن" : "Try Now"}
                    </button>
                    <button
                      type="button"
                      onClick={() => { setAwaitingImage(false); setStep(2); }}
                      className={`px-4 py-2 rounded-xl text-xs font-bold border cursor-pointer ${isLight ? "border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200" : "border-white/15 bg-white/5 text-slate-200 hover:bg-white/10"}`}
                    >
                      {isAr ? "الرجوع لتعديل الأعراض" : "Back to Edit Symptoms"}
                    </button>
                  </div>
                </div>
              ) : (
              <div className={`rounded-2xl border p-8 flex flex-col items-center justify-center text-center space-y-4 min-h-[280px] ${cardCls}`}>
                <Loader2 className="w-10 h-10 text-rose-400 animate-spin" />
                <div className="space-y-1.5 max-w-md">
                  <h3 className="text-base font-black">{images.length > 0 ? (isAr ? "جاري قراءة وتحليل صورة الـ ECG..." : "Reading & Analyzing ECG Image...") : (isAr ? "بانتظار رفع صورة الـ ECG..." : "Waiting for ECG Image Upload...")}</h3>
                  <p className={`text-xs leading-relaxed ${isLight ? "text-slate-600" : "text-slate-300"}`}>
                    {images.length > 0
                      ? (isAr ? "تم تسجيل الفايتلز والأعراض. بمجرد انتهاء القراءة ستظهر البطاقات الخاصة بهذه الحالة أو صفحة التشخيص تلقائياً." : "Vitals & symptoms saved. Once analysis completes, relevant follow-up cards or the diagnosis page will open automatically.")
                      : (isAr ? "تم حفظ الفايتلز وحالة المريض. ارفع أو الصق صورة الـ ECG أو التقطها بالكاميرا الذكية، وبمجرد قراءتها ستظهر البطاقات المناسبة أو التشخيص تلقائياً." : "Vitals & symptoms saved. Upload, paste, or scan the ECG image — relevant cards or the diagnosis will appear automatically once read.")}
                  </p>
                </div>
                <button type="button" onClick={() => { setAwaitingImage(false); setStep(2); }} className="px-4 py-2 rounded-xl text-xs font-bold border border-white/15 bg-white/5 hover:bg-white/10 text-slate-200 cursor-pointer">
                  {isAr ? "الرجوع لتعديل الأعراض" : "Back to Edit Symptoms"}
                </button>
              </div>
              )
            ) : !showResults && !smartConfirmOpen ? (
              <div className={`rounded-2xl border p-4 sm:p-5 space-y-4 ${cardCls}`}>
                {/* Adaptive Progress Bar — ONLY Vitals (Card 1) before ECG image analysis; relevant ordered cards after */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs font-bold flex-wrap">
                    <span className="text-rose-300 flex items-center gap-1.5">
                      <UserCheck className="w-4 h-4 shrink-0" />
                      {hasAnalyzedImage
                        ? (isAr ? `حالة المريض — بطاقة ${stepIdx + 1} من ${visibleSteps.length}` : `Patient Context — Card ${stepIdx + 1} of ${visibleSteps.length}`)
                        : (isAr ? `حالة المريض — بطاقة ${stepIdx + 1} من ${visibleSteps.length}` : `Patient Context — Card ${stepIdx + 1} of ${visibleSteps.length}`)}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {visibleSteps.map((n, idx) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => setStep(n)}
                            className={`w-8 h-8 rounded-full text-xs font-bold cursor-pointer transition-all duration-200 ${
                              n === step
                                ? "bg-gradient-to-br from-[#881337] to-[#be123c] text-white shadow-[0_0_16px_rgba(159,18,57,0.5)]"
                                : idx < stepIdx
                                  ? isLight ? "bg-teal-500/20 text-teal-800 border border-teal-500/50" : "bg-teal-500/20 text-teal-200 border border-teal-400/45"
                                  : isLight ? "bg-slate-200/80 text-slate-600" : "bg-white/10 text-slate-300 border border-white/10"
                            }`}
                          >
                            {idx + 1}
                          </button>
                        ))}
                    </div>
                  </div>
                  <div className={`h-2 w-full rounded-full overflow-hidden border ${isLight ? "bg-slate-200/70 border-slate-300/60" : "bg-white/10 border-white/10"}`}>
                    <div className="h-full rounded-full bg-gradient-to-r from-[#9f1239] via-[#e11d48] to-teal-400 transition-all duration-250 ease-out" style={{ width: `${((stepIdx + 1) / visibleSteps.length) * 100}%` }} />
                  </div>
                </div>
                {/* CARD 1: Compact Vitals & Hemodynamic Stability Mini-Panels */}
                {step === 1 && (() => {
                  const errAge = validationAttempted && !agePicked;
                  const errSex = validationAttempted && !sexPicked;
                  const errCourse = validationAttempted && !coursePicked;
                  const errHemo = validationAttempted && !hemoPicked;
                  const reqBadge = (show: boolean) =>
                    show ? (
                      <span className="text-[11px] font-bold text-rose-500">
                        {isAr ? "اختيار واحد إجباري" : "Required — select one"}
                      </span>
                    ) : null;
                  const errPanelCls = "border border-rose-500/80 ring-1 ring-rose-500/40";
                  return (
                  <div className="space-y-2.5">
                    <h2 className="text-base font-black flex items-center gap-2"><HeartPulse className="w-5 h-5 text-cyan-400" /><span>{isAr ? "1. السن والنوع والعلامات الحيوية" : "1. Age, Sex & Hemodynamic Stability"}</span></h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className={`cb-glass-nested rounded-2xl p-3 space-y-2 transition ${errAge ? errPanelCls : ""}`}>
                        <div className="flex items-center justify-between gap-2">
                          <span className={`text-xs font-bold flex items-center gap-1 ${errAge ? "text-rose-500" : isLight ? "text-slate-700" : "text-slate-200"}`}>
                            <span>{isAr ? "الفئة العمرية (Age)" : "Age Group"}</span>
                            <span className="text-rose-500" aria-hidden="true">*</span>
                          </span>
                          {reqBadge(errAge)}
                        </div>
                        <div className="grid grid-cols-5 gap-1">
                          {([{ b: "age_paed", a: 8, l: "<13" }, { b: "age_adolescent", a: 15, l: "13–17" }, { b: "age_18_39", a: 28, l: "18–39" }, { b: "age_40_64", a: 50, l: "40–64" }, { b: "age_65_plus", a: 72, l: "65+" }] as const).map((o) => {
                            const act = features.age_band === o.b;
                            return <button key={o.b} type="button" onClick={() => setFeatures((p) => ({ ...p, age_band: act ? null : o.b, age: act ? null : o.a }))} className={`min-h-[38px] px-1 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer transition ${act ? (isLight ? "bg-rose-100 border-rose-500 text-[#881337]" : "bg-rose-600/30 border-rose-400 text-rose-100") : isLight ? "bg-white/85 border-slate-300 text-slate-700" : "bg-slate-800/70 border-slate-700 text-slate-300"}`}>{o.l}</button>;
                          })}
                        </div>
                      </div>
                      <div className={`cb-glass-nested rounded-2xl p-3 space-y-2 transition ${errSex ? errPanelCls : ""}`}>
                        <div className="flex items-center justify-between gap-2">
                          <span className={`text-xs font-bold flex items-center gap-1 ${errSex ? "text-rose-500" : isLight ? "text-slate-700" : "text-slate-200"}`}>
                            <span>{isAr ? "النوع (Sex)" : "Sex"}</span>
                            <span className="text-rose-500" aria-hidden="true">*</span>
                          </span>
                          {reqBadge(errSex)}
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          {([{ v: "male", ar: "ذكر", en: "Male" }, { v: "female", ar: "أنثى", en: "Female" }] as const).map((o) => {
                            const act = features.sex === o.v;
                            return <button key={o.v} type="button" onClick={() => setFeatures((p) => ({ ...p, sex: act ? "unknown" : o.v }))} className={`min-h-[38px] px-2 py-1.5 rounded-xl text-xs font-bold border cursor-pointer transition ${act ? (isLight ? "bg-rose-100 border-rose-500 text-[#881337]" : "bg-rose-600/30 border-rose-400 text-rose-100") : isLight ? "bg-white/85 border-slate-300 text-slate-700" : "bg-slate-800/70 border-slate-700 text-slate-300"}`}>{isAr ? o.ar : o.en}</button>;
                          })}
                        </div>
                      </div>
                    </div>

                    {/* Clinical Course & Hemodynamic Status — side-by-side right under Age & Sex, mandatory */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className={`cb-glass-nested rounded-2xl p-3 space-y-2 transition ${errCourse ? errPanelCls : ""}`}>
                        <div className="flex items-center justify-between gap-2">
                          <span className={`text-xs font-bold flex items-center gap-1 ${errCourse ? "text-rose-500" : isLight ? "text-slate-700" : "text-slate-200"}`}>
                            <span>{isAr ? "مدة الأعراض / الحالة" : "Clinical Course"}</span>
                            <span className="text-rose-500" aria-hidden="true">*</span>
                          </span>
                          {reqBadge(errCourse)}
                        </div>
                        <div className="grid grid-cols-3 gap-1">
                          {([{ v: "acute", ar: "حاد (<48س)", en: "Acute (<48h)" }, { v: "subacute", ar: "تحت حاد", en: "Subacute" }, { v: "chronic", ar: "مزمن (>2أ)", en: "Chronic" }] as const).map((o) => {
                            const act = coursePicked && features.symptom_onset === o.v;
                            return (
                              <button key={o.v} type="button" onClick={() => { setFeatures((p) => ({ ...p, symptom_onset: o.v })); setCoursePicked(true); }} className={`min-h-[38px] px-1.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer transition ${act ? (isLight ? "bg-rose-100 border-rose-500 text-[#881337]" : "bg-rose-600/30 border-rose-400 text-rose-100") : isLight ? "bg-white/85 border-slate-300 text-slate-700" : "bg-slate-800/70 border-slate-700 text-slate-300"}`}>{isAr ? o.ar : o.en}</button>
                            );
                          })}
                        </div>
                      </div>
                      <div className={`cb-glass-nested rounded-2xl p-3 space-y-2 transition ${errHemo ? errPanelCls : ""}`}>
                        <div className="flex items-center justify-between gap-2">
                          <span className={`text-xs font-bold flex items-center gap-1 ${errHemo ? "text-rose-500" : isLight ? "text-slate-700" : "text-slate-200"}`}>
                            <span>{isAr ? "الحالة العامة والوعي" : "Hemodynamic Status"}</span>
                            <span className="text-rose-500" aria-hidden="true">*</span>
                          </span>
                          {reqBadge(errHemo)}
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          <button type="button" onClick={() => { setFeatures((p) => ({ ...p, hemodynamic_unstable: false, pulse_absent: false })); setHemoPicked(true); }} className={`min-h-[38px] px-2 py-1.5 rounded-xl text-[11.5px] font-bold border cursor-pointer transition ${hemoPicked && !features.hemodynamic_unstable ? (isLight ? "bg-teal-100 border-teal-500 text-teal-900" : "bg-teal-500/25 border-teal-400 text-teal-100") : isLight ? "bg-white/85 border-slate-300 text-slate-700" : "bg-slate-800/70 border-slate-700 text-slate-300"}`}>{isAr ? "مستقر وواعٍ" : "Stable / Alert"}</button>
                          <button type="button" onClick={() => { setFeatures((p) => ({ ...p, hemodynamic_unstable: true, pulse_absent: false })); setHemoPicked(true); }} className={`min-h-[38px] px-2 py-1.5 rounded-xl text-[11.5px] font-bold border cursor-pointer transition ${hemoPicked && features.hemodynamic_unstable ? (isLight ? "bg-rose-100 border-rose-500 text-[#881337]" : "bg-rose-500/30 border-rose-400 text-rose-100") : isLight ? "bg-white/85 border-slate-300 text-slate-700" : "bg-slate-800/70 border-slate-700 text-slate-300"}`}>{isAr ? "غير مستقر (صدمة)" : "Unstable (Shock)"}</button>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {([
                        {
                          label: isAr ? "ضغط الدم (BP)" : "Blood Pressure",
                          required: true,
                          picked: bpPicked,
                          current: features.bp_status,
                          opts: [
                            { v: "normal", ar: "طبيعي", en: "Normal" },
                            { v: "high", ar: "مرتفع", en: "High" },
                            { v: "low", ar: "منخفض", en: "Low" },
                          ],
                          onSelect: (v: string) => { setFeatures((p) => ({ ...p, bp_status: v as "normal" | "high" | "low" })); setBpPicked(true); },
                        },
                        {
                          label: isAr ? "سكر الدم (Glucose)" : "Blood Glucose",
                          required: false,
                          picked: true,
                          current: features.glucose_status,
                          opts: [
                            { v: "normal", ar: "طبيعي", en: "Normal" },
                            { v: "high", ar: "مرتفع/DKA", en: "High/DKA" },
                            { v: "low", ar: "منخفض", en: "Low" },
                          ],
                          onSelect: (v: string) => setFeatures((p) => ({ ...p, glucose_status: v as "normal" | "high" | "low" })),
                        },
                        {
                          label: isAr ? "الأكسجين (SpO₂)" : "Oxygen (SpO₂)",
                          required: true,
                          picked: spo2Picked,
                          current: features.spo2_status,
                          opts: [
                            { v: "normal", ar: "طبيعي (≥95%)", en: "Normal (≥95%)" },
                            { v: "low", ar: "ناقص (<92%)", en: "Low (<92%)" },
                          ],
                          onSelect: (v: string) => { setFeatures((p) => ({ ...p, spo2_status: v as "normal" | "low" })); setSpo2Picked(true); },
                        },
                        {
                          label: isAr ? "الحرارة (Temp)" : "Temperature",
                          required: false,
                          picked: true,
                          current: features.temp_status,
                          opts: [
                            { v: "normal", ar: "طبيعية", en: "Normal" },
                            { v: "fever", ar: "حمى ≥38°", en: "Fever" },
                            { v: "hypothermia", ar: "برد <35°", en: "Hypoth." },
                          ],
                          onSelect: (v: string) => setFeatures((p) => ({ ...p, temp_status: v as "normal" | "fever" | "hypothermia" })),
                        },
                      ]).map((group) => {
                        const isErr = group.required && validationAttempted && !group.picked;
                        const activeIdx = group.picked ? Math.max(0, group.opts.findIndex((o) => o.v === group.current)) : -1;
                        const pctW = 100 / group.opts.length;
                        return (
                          <div key={group.label} className={`cb-glass-nested rounded-2xl p-3 space-y-2 transition ${isErr ? errPanelCls : ""}`}>
                            <div className="flex items-center justify-between gap-2">
                              <span className={`text-xs font-bold flex items-center gap-1 ${isErr ? "text-rose-500" : isLight ? "text-slate-700" : "text-slate-200"}`}>
                                <span>{group.label}</span>
                                {group.required && <span className="text-rose-500" aria-hidden="true">*</span>}
                              </span>
                              {reqBadge(isErr)}
                            </div>
                            <div
                              className="cb-segmented"
                              style={{ gridTemplateColumns: `repeat(${group.opts.length}, minmax(0, 1fr))` }}
                            >
                              {activeIdx >= 0 && (
                                <div
                                  aria-hidden="true"
                                  className="cb-segmented-thumb"
                                  style={{
                                    width: `calc(${pctW}% - 6px)`,
                                    insetInlineStart: `calc(${activeIdx * pctW}% + 3px)`,
                                  }}
                                />
                              )}
                              {group.opts.map((o) => {
                                const isSel = group.picked && group.current === o.v;
                                return (
                                  <button
                                    key={o.v}
                                    type="button"
                                    aria-pressed={isSel}
                                    onClick={() => group.onSelect(o.v)}
                                    className={`relative z-10 min-h-[40px] py-2 px-1 rounded-lg text-[11.5px] font-bold cursor-pointer transition-colors duration-150 ${
                                      isSel
                                        ? isLight
                                          ? "text-[#881337]"
                                          : "text-rose-50"
                                        : isLight
                                          ? "text-slate-600 hover:text-slate-900"
                                          : "text-slate-300 hover:text-white"
                                    }`}
                                  >
                                    {isAr ? o.ar : o.en}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  );
                })()}

                {/* STEP 2: Compact Card 2 (Current Symptoms) + Card 3 (Medical Background & Medications) stacked, both mandatory */}
                {step === 2 && (() => {
                  const errSymptoms = validationAttempted && symptomChoice === null;
                  const errMedical = validationAttempted && !medicalPicked;
                  const anyMedicalActive = MEDICAL_CONTEXT_CHIPS.some((c) => Boolean(features[c.key]));
                  const clearAllMedical = () => {
                    setFeatures((p) => ({
                      ...p,
                      on_digoxin: false,
                      hypo_k_or_diuretics: false,
                      dka_ckd_or_high_k: false,
                      has_pacemaker: false,
                      fever_or_cocaine_or_sodium_blocker: false,
                      tremor_or_nebulizer_or_loose_lead: false,
                      syncope_or_family_scd: symptomChoice === "syncope",
                      post_emotional_stress: false,
                      is_competitive_athlete: false,
                    }));
                    setMedicalPicked(true);
                  };
                  const handleToggleMedicalChip = (key: keyof WizardFeatures) => {
                    const willBeActive = !Boolean(features[key]);
                    const otherActive = MEDICAL_CONTEXT_CHIPS.some((c) => c.key !== key && Boolean(features[c.key]));
                    toggleFlag(key);
                    setMedicalPicked(willBeActive || otherActive);
                  };
                  return (
                  <div className="space-y-3">
                    {/* Compact Card 2: Current Symptoms */}
                    <div className={`cb-glass-nested rounded-2xl p-3 space-y-2 transition ${errSymptoms ? "border border-rose-500/80 ring-1 ring-rose-500/40" : ""}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2 className={`text-sm font-black flex items-center gap-1.5 ${errSymptoms ? "text-rose-500" : ""}`}>
                          <HeartPulse className="w-4 h-4 text-teal-400" />
                          <span>{isAr ? "2. الأعراض الحالية" : "2. Current Symptoms"}</span>
                          <span className="text-rose-500" aria-hidden="true">*</span>
                        </h2>
                        {errSymptoms && (
                          <span className="text-[11px] font-bold text-rose-500">
                            {isAr ? "اختيار واحد إجباري" : "Required — select one"}
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {([
                          { id: "asymptomatic", ar: "بدون أعراض (فحص روتيني / نوم)", en: "Asymptomatic (Routine / Nocturnal)", patch: { chest_pain_or_shock: false, pain_free_window: false, syncope_or_family_scd: false, palpitations: false, pleuritic_or_dehydration_or_bleed: false, asymptomatic_nocturnal: true } },
                          { id: "chest_pain", ar: "ألم صدري حاد / ضيق نفس / صدمة", en: "Acute Chest Pain / Dyspnea / Shock", patch: { chest_pain_or_shock: true, pain_free_window: false, syncope_or_family_scd: false, palpitations: false, pleuritic_or_dehydration_or_bleed: false, asymptomatic_nocturnal: false } },
                          { id: "pain_free", ar: "ألم صدري حديث واختفى الآن", en: "Recent Chest Pain — Now Pain-Free", patch: { chest_pain_or_shock: true, pain_free_window: true, syncope_or_family_scd: false, palpitations: false, pleuritic_or_dehydration_or_bleed: false, asymptomatic_nocturnal: false } },
                          { id: "syncope", ar: "دوخة شديدة / إغماء (Syncope)", en: "Severe Dizziness / Syncope", patch: { chest_pain_or_shock: false, pain_free_window: false, syncope_or_family_scd: true, palpitations: false, pleuritic_or_dehydration_or_bleed: false, asymptomatic_nocturnal: false } },
                          { id: "palpitations", ar: "خفقان / تسارع ضربات القلب", en: "Palpitations / Racing Heartbeat", patch: { chest_pain_or_shock: false, pain_free_window: false, syncope_or_family_scd: false, palpitations: true, pleuritic_or_dehydration_or_bleed: false, asymptomatic_nocturnal: false } },
                          { id: "secondary_trigger", ar: "ألم جنبي مع النفس / جفاف / نزيف / عدوى", en: "Pleuritic Pain / Dehydration / Bleed / Infection", patch: { chest_pain_or_shock: false, pain_free_window: false, syncope_or_family_scd: false, palpitations: false, pleuritic_or_dehydration_or_bleed: true, asymptomatic_nocturnal: false } },
                        ] as const).map((opt) => {
                          const isSel = symptomChoice === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => { setSymptomChoice(opt.id); setFeatures((p) => ({ ...p, ...opt.patch })); }}
                              className={`w-full min-h-[36px] text-start px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer transition flex items-center justify-between gap-2 ${
                                isSel
                                  ? opt.id === "asymptomatic"
                                    ? isLight ? "bg-teal-500/20 border-teal-600 text-teal-900 shadow-sm" : "bg-teal-500/22 border-teal-400 text-teal-100 shadow-sm"
                                    : isLight ? "bg-rose-100 border-rose-500 text-[#881337] shadow-sm" : "bg-rose-600/30 border-rose-400 text-rose-50 shadow-sm"
                                  : isLight ? "bg-white/85 border-slate-300 text-slate-700 hover:border-teal-500/50" : "bg-slate-800/70 border-slate-700 text-slate-200 hover:border-teal-400/50"
                              }`}
                            >
                              <span>{isSel ? "✓ " : ""}{isAr ? opt.ar : opt.en}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Card 3: Medical Background & Medications directly below Card 2 */}
                    <div className={`cb-glass-nested rounded-2xl p-3 space-y-2 transition ${errMedical ? "border border-rose-500/80 ring-1 ring-rose-500/40" : ""}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2 className={`text-sm font-black flex items-center gap-1.5 ${errMedical ? "text-rose-500" : ""}`}>
                          <span>{isAr ? "3. الخلفية الطبية والأدوية" : "3. Medical Background & Medications"}</span>
                          <span className="text-rose-500" aria-hidden="true">*</span>
                        </h2>
                        {errMedical && (
                          <span className="text-[11px] font-bold text-rose-500">
                            {isAr ? "اختيار واحد إجباري" : "Required — select one"}
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={clearAllMedical}
                          className={`min-h-[38px] px-3 py-2 rounded-xl text-xs font-bold border text-start cursor-pointer transition ${
                            medicalPicked && !anyMedicalActive
                              ? isLight
                                ? "bg-teal-500/20 border-teal-600 text-teal-900 shadow-sm"
                                : "bg-teal-500/22 border-teal-400 text-teal-100 shadow-sm"
                              : isLight
                                ? "bg-white/85 border-slate-300 text-slate-700 hover:border-teal-500/50"
                                : "bg-slate-800/70 border-slate-700 text-slate-200 hover:border-teal-400/50"
                          }`}
                        >
                          {medicalPicked && !anyMedicalActive ? "✓ " : ""}
                          {isAr ? "خالي — لا يوجد أي مما سبق (Free)" : "Free — None of the below"}
                        </button>
                        {MEDICAL_CONTEXT_CHIPS.map((chip) => {
                          const active = Boolean(features[chip.key]);
                          return (
                            <button
                              key={chip.key}
                              type="button"
                              onClick={() => handleToggleMedicalChip(chip.key)}
                              className={`min-h-[38px] px-3 py-2 rounded-xl text-xs font-bold border text-start cursor-pointer transition ${
                                active
                                  ? isLight
                                    ? "bg-teal-500/20 border-teal-600 text-[#881337] shadow-sm"
                                    : "bg-teal-500/22 border-teal-400 text-rose-50 shadow-sm"
                                  : isLight
                                    ? "bg-white/85 border-slate-300 text-slate-700 hover:border-teal-500/50"
                                    : "bg-slate-800/70 border-slate-700 text-slate-200 hover:border-teal-400/50"
                              }`}
                            >
                              {active ? "✓ " : "+ "}
                              {isAr ? chip.labelAr : chip.labelEn}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={requestShowResults}
                      className="cb-btn-primary w-full min-h-[48px] py-3 rounded-2xl font-black text-sm flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>
                        {hasAnalyzedImage
                          ? (isAr ? "اعرض التشخيص الهجين والفخاخ السريرية" : "Show Hybrid Diagnosis & Clinical Pitfalls")
                          : (analyzingImg || analysisPhase === "analyzing" || analysisPhase === "queued")
                            ? (isAr ? "احفظ الكروت واعرض النتيجة فور اكتمال التحليل" : "Save Cards & Show Result Once Ready")
                            : (isAr ? "تم حفظ الكروت — ارفع صورة التخطيط لعرض النتيجة" : "Cards Saved — Upload ECG Image for Result")}
                      </span>
                    </button>
                  </div>
                  );
                })()}

                {(visibleSteps.length > 1 || hasAnalyzedImage) && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/70">
                    <button
                      type="button"
                      disabled={stepIdx <= 0}
                      onClick={() => setStep(visibleSteps[Math.max(0, stepIdx - 1)] ?? 1)}
                      className="inline-flex items-center gap-1 min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold border border-white/10 bg-white/5 hover:bg-white/10 disabled:opacity-35 text-slate-200 cursor-pointer"
                    >
                      {isAr ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
                      <span>{isAr ? "السابق" : "Back"}</span>
                    </button>
                    <div className="flex flex-wrap items-center gap-2 flex-1 sm:flex-none justify-end">
                      {hasAnalyzedImage && step !== 4 && (
                        <button
                          type="button"
                          onClick={requestShowResults}
                          className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl text-xs font-black border border-teal-400/50 bg-teal-500/20 hover:bg-teal-500/30 text-teal-100 cursor-pointer"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>{isAr ? "اعرض التشخيص الآن" : "Show Diagnosis"}</span>
                        </button>
                      )}
                      {stepIdx < visibleSteps.length - 1 && (
                        <button
                          type="button"
                          onClick={() => setStep(visibleSteps[Math.min(visibleSteps.length - 1, stepIdx + 1)] ?? 1)}
                          className="cb-btn-primary inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl text-xs font-black cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          <span>{step === 1 ? (isAr ? "التالي: الأعراض الحالية" : "Next: Current Symptoms") : (isAr ? "التالي" : "Next")}</span>
                          {isAr ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ) : smartConfirmOpen && smartConfirmGroup ? (
              <EcgSmartConfirmCard
                group={smartConfirmGroup}
                features={features}
                isAr={isAr}
                isLight={isLight}
                onUpdateFeatures={setFeatures}
                onConfirm={() => { setSmartConfirmOpen(false); setShowResults(true); }}
                onSkip={() => { setSmartConfirmOpen(false); setShowResults(true); }}
              />
            ) : (
              hybridResult && (
                <div className="space-y-3">
                  {remoteAnalysis?.card_input_advisory?.recommended && ecgMode !== "emergency" && (
                    <div
                      dir={isAr ? "rtl" : "ltr"}
                      className={`rounded-2xl border p-3.5 space-y-2.5 ${
                        isLight
                          ? "bg-amber-50/95 border-amber-300 text-amber-950"
                          : "bg-amber-500/10 border-amber-400/35 text-amber-100"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2 min-w-0">
                          <SlidersHorizontal className={`w-4 h-4 mt-0.5 shrink-0 ${isLight ? "text-amber-700" : "text-amber-300"}`} />
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold">
                              {isAr ? "فرز سريري سريع (ضغطة واحدة لتأكيد النوادر)" : "Quick Clinical Triage (1-Tap Rare-ER Tie-Breaker)"}
                            </div>
                            <p className={`text-[11px] leading-relaxed ${isLight ? "text-amber-900/85" : "text-amber-100/80"}`}>
                              {isAr
                                ? "هل ينطبق أي من التالي على المريض؟ اضغط للتحديث الفوري للتشخيص:"
                                : "Does any of the following apply? Tap to refine the diagnosis instantly:"}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            userEditingInputsRef.current = true;
                            setShowResults(false);
                            setTimeout(() => cardsSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
                          }}
                          className={`shrink-0 text-[10px] font-bold underline underline-offset-2 cursor-pointer ${
                            isLight ? "text-amber-800 hover:text-amber-950" : "text-amber-300 hover:text-amber-100"
                          }`}
                        >
                          {isAr ? "كل البطاقات" : "All cards"}
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <button
                          type="button"
                          onClick={() => setFeatures((prev) => ({ ...prev, chest_pain_or_shock: !prev.chest_pain_or_shock }))}
                          className={`px-3 py-2 rounded-xl border text-start text-[11px] font-bold transition cursor-pointer active:scale-[0.98] ${
                            features.chest_pain_or_shock
                              ? isLight
                                ? "bg-rose-600 text-white border-rose-700 shadow-sm"
                                : "bg-rose-500/30 text-rose-100 border-rose-400 shadow-sm"
                              : isLight
                                ? "bg-white hover:bg-amber-100/70 text-slate-800 border-amber-300/80"
                                : "bg-slate-900/60 hover:bg-slate-800/80 text-slate-100 border-white/15"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span>{isAr ? "ألم صدر ضاغط حاد؟" : "Acute crushing chest pain?"}</span>
                            {features.chest_pain_or_shock && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                          </div>
                          <div className={`text-[10px] font-normal mt-0.5 ${features.chest_pain_or_shock ? "opacity-90" : "opacity-65"}`}>
                            {isAr ? "يرجّح de Winter / Wellens / ACS" : "Favors de Winter / Wellens / ACS"}
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => setFeatures((prev) => ({ ...prev, dka_ckd_or_high_k: !prev.dka_ckd_or_high_k }))}
                          className={`px-3 py-2 rounded-xl border text-start text-[11px] font-bold transition cursor-pointer active:scale-[0.98] ${
                            features.dka_ckd_or_high_k
                              ? isLight
                                ? "bg-amber-600 text-white border-amber-700 shadow-sm"
                                : "bg-amber-500/30 text-amber-100 border-amber-400 shadow-sm"
                              : isLight
                                ? "bg-white hover:bg-amber-100/70 text-slate-800 border-amber-300/80"
                                : "bg-slate-900/60 hover:bg-slate-800/80 text-slate-100 border-white/15"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span>{isAr ? "فشل كلوي / غسيل / K⁺ عالي؟" : "CKD / Dialysis / High K⁺?"}</span>
                            {features.dka_ckd_or_high_k && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                          </div>
                          <div className={`text-[10px] font-normal mt-0.5 ${features.dka_ckd_or_high_k ? "opacity-90" : "opacity-65"}`}>
                            {isAr ? "يحسم Hyperkalemia فوراً" : "Confirms Hyperkalemia rapidly"}
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => setFeatures((prev) => ({ ...prev, pleuritic_or_dehydration_or_bleed: !prev.pleuritic_or_dehydration_or_bleed }))}
                          className={`px-3 py-2 rounded-xl border text-start text-[11px] font-bold transition cursor-pointer active:scale-[0.98] ${
                            features.pleuritic_or_dehydration_or_bleed
                              ? isLight
                                ? "bg-cyan-600 text-white border-cyan-700 shadow-sm"
                                : "bg-cyan-500/30 text-cyan-100 border-cyan-400 shadow-sm"
                              : isLight
                                ? "bg-white hover:bg-amber-100/70 text-slate-800 border-amber-300/80"
                                : "bg-slate-900/60 hover:bg-slate-800/80 text-slate-100 border-white/15"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span>{isAr ? "ألم يزيد بالاستلقاء ويخف بالانحناء؟" : "Pleuritic / positional chest pain?"}</span>
                            {features.pleuritic_or_dehydration_or_bleed && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                          </div>
                          <div className={`text-[10px] font-normal mt-0.5 ${features.pleuritic_or_dehydration_or_bleed ? "opacity-90" : "opacity-65"}`}>
                            {isAr ? "يحسم Acute Pericarditis" : "Distinguishes Acute Pericarditis"}
                          </div>
                        </button>
                      </div>
                    </div>
                  )}
                  <EcgResultsPanel result={hybridResult} isAr={isAr} isLight={isLight} cardCls={cardCls} onEditInputs={() => { if (ecgMode === "emergency") { resetAll(); return; } userEditingInputsRef.current = true; setShowResults(false); }} onApplyCheck={handleApplyCheck} measurementSource={measurementSource} measurementProvenance={remoteAnalysis?.measurement_provenance ?? features.measurement_provenance} aiIntervals={remoteAnalysis?.ai_intervals ?? null} manualMeasurementKeys={manualMeasurementKeys} ecgImageDataUrl={activeImage && activeImage.kind !== "pdf" ? activeImage.dataUrl : null} leadReversalAlert={Boolean(features.lead_reversal_alert)} leadReversalProb={features.lead_reversal_prob ?? 0} qtcSource={remoteAnalysis?.qtc_source ?? null} headerPrintState={remoteAnalysis?.header_print_state ?? null} paperScale={remoteAnalysis?.paper_scale ?? null} v2FiredSignals={remoteAnalysis?.v2_fired_signals ?? null} onListenRhythm={onOpenHeartRhythm} emergencyMode={ecgMode === "emergency"} showCalibratedPercent={ecgMode === "emergency"} />
                </div>
              )
            )}
          </div>
          )}
        </div>
          );
        })()}

      </div>
      <EcgSmartCameraModal isOpen={cameraOpen} isAr={isAr} maxImages={MAX_MULTI_IMAGES} existingCount={images.length} existingBytes={images.reduce((acc, im) => acc + (im.sizeBytes ?? 0), 0)} onClose={() => setCameraOpen(false)} onCapture={(files) => { if (!files.length) return; const dt = new DataTransfer(); files.forEach((f) => dt.items.add(f)); addFiles(dt.files, { append: images.length > 0 }); }} />
      {activeImage && <EcgQuickCropModal isOpen={cropOpen} isAr={isAr} imageDataUrl={activeImage.dataUrl} onClose={() => setCropOpen(false)} onApplyCrop={(url, file) => { setImages((prev) => prev.map((im, i) => (i === activeImgIdx ? { ...im, dataUrl: url, name: file.name } : im))); void runImageExtraction(url, file); }} />}
      {activeImage && !showResults && !cardsInView && !cameraOpen && ecgMode !== "emergency" && (
        <button type="button" onClick={() => cardsSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })} className={`lg:hidden fixed bottom-5 left-1/2 -translate-x-1/2 z-40 min-h-[44px] px-5 py-2.5 rounded-full border text-xs font-extrabold flex items-center justify-center gap-2 whitespace-nowrap shadow-2xl backdrop-blur-xl cursor-pointer transition active:scale-95 ${isLight ? "border-cyan-600 bg-cyan-600/95 hover:bg-cyan-700 text-white shadow-cyan-900/25" : "border-cyan-400/60 bg-slate-900/90 hover:bg-slate-800/95 text-cyan-100 shadow-cyan-950/60"}`}>
          <ArrowDown className="w-4 h-4 animate-bounce shrink-0" />
          <span>{isAr ? `انتقل للبطاقة ${step} (${step === 1 ? "العلامات الحيوية" : step === 2 ? "الأعراض" : "المتابعة السريرية"})` : `Go to Card ${step} (${step === 1 ? "Vitals" : step === 2 ? "Symptoms" : "Clinical Follow-up"})`}</span>
        </button>
      )}
      {pasteHint && (
        <div className="fixed bottom-5 end-5 z-50 rounded-xl border border-amber-400/50 bg-slate-950/95 px-4 py-2.5 text-xs font-bold text-amber-200 shadow-2xl backdrop-blur-md">
          {pasteHint}
        </div>
      )}
      {pasteMenu && (
        <div
          style={{ top: pasteMenu.y, left: pasteMenu.x }}
          onClick={(e) => e.stopPropagation()}
          className="fixed z-50 min-w-[180px] rounded-xl border border-white/20 bg-slate-950/95 p-1.5 shadow-2xl backdrop-blur-xl"
        >
          <button
            type="button"
            onClick={() => void handlePasteFromClipboard()}
            className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-bold text-slate-100 hover:bg-rose-700/70 transition-colors cursor-pointer"
          >
            <ClipboardPaste className="w-4 h-4 text-rose-300" />
            <span>{isAr ? "لصق صورة (Paste)" : "Paste Image"}</span>
          </button>
        </div>
      )}
    </div>
  );
}
