"use client";

import type { SerialEcgDeltaReport } from "@/lib/ecgSerialDelta";

import { HybridDiagnosisResult } from "@/lib/ecgHybridEngine";
import { getPrimaryQtcDisplay } from "@/lib/ecgRules";
import { getClinicalInvTtt } from "@/lib/ecgClinicalLibrary";
import {
  MeasurementValueKey,
  measurementSourceBadgeLabel,
  measurementSourceTag,
  orderMeasurementSources,
  resolveMeasurementDisplaySources,
  type ProvenancedLike,
} from "@/lib/ecgMeasurementSourceDisplay";

export interface ReportSlideOptions {
  result: HybridDiagnosisResult;
  isAr: boolean;
  ecgImageDataUrl?: string | null;
  measurementSource?: "device_ocr" | "auto_waveform" | "manual" | null;
  /** Per-measurement provenance from the API, so each value on the slide carries the source that produced it. */
  measurementProvenance?: Partial<Record<MeasurementValueKey, ProvenancedLike>> | null;
  /** Raw model intervals (`ai_intervals`); tells a model value apart from an image-only estimate. */
  aiIntervals?: Partial<Record<MeasurementValueKey, number | null>> | null;
  /** Values the clinician typed by hand. */
  manualMeasurementKeys?: MeasurementValueKey[] | null;
  /** Server-side QTc provenance (`rules_qtc.source`). */
  qtcSource?: "printed_header" | "ai_intervals" | "manual" | null;
  /** "dark" (default aurora slide) or "light" (clean clinical print report). */
  theme?: "dark" | "light";
}

function extractCardWarning(result: HybridDiagnosisResult, isAr: boolean): string | null {
  for (const f of result.primaryFindings ?? []) {
    const w = isAr ? (f.cardWarningAr || f.cardWarningEn) : (f.cardWarningEn || f.cardWarningAr);
    if (w) return w;
  }
  const sw = result.standaloneWarnings?.[0];
  if (sw) {
    return isAr ? (sw.text_ar || sw.text_en) : (sw.text_en || sw.text_ar);
  }
  return null;
}

// Verified ISO/IEC 18004 Version 3-M QR matrix for https://ecg.codebluebank.com
const SITE_URL = "https://ecg.codebluebank.com";
const SITE_QR_MATRIX: readonly string[] = [
  "#######..##..#..####..#######",
  "#.....#.#...#.###.###.#.....#",
  "#.###.#..#...##.#.#.#.#.###.#",
  "#.###.#...#.####..##..#.###.#",
  "#.###.#.##.##.#..###..#.###.#",
  "#.....#...#.##.....#..#.....#",
  "#######.#.#.#.#.#.#.#.#######",
  ".........######.###..........",
  "#.#.#.#...#...##.##.#...#..#.",
  "###..#.##.##..##....###..#..#",
  "..#...#....#.#...#....#...###",
  ".....#..#.###..#.#.##.#.#..#.",
  "##.#.##.#.......##..###..#.##",
  "#..#.#.#.#.#.#.###..####.#..#",
  "..###.######..#####..#.#.#.##",
  "##.#......#.###.#####.#..#.#.",
  ".##.###...###.##.#...##..#.##",
  ".#.#.#.####.#.##....###..##.#",
  "#.##.###..##.#...#..####...##",
  ".####.....##...#.#####.#.#.#.",
  "#.#...###.......##.######....",
  "...........###.##..##...#.###",
  "#######..#..#.###..##.#.##.##",
  "#.....#...#..##.###.#...##.#.",
  "#.###.#.###...##..#.#####..#.",
  "#.###.#..##...##...##..##.#..",
  "#.###.#.##..#.#..#..#..###..#",
  "#.....#...####.#...##......#.",
  "#######.##.##.#.#..######..##"
];

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.replace(/\s+/g, " ").trim().split(" ");
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  if (lines.length === maxLines && words.join(" ").length > lines.join(" ").length) {
    lines[maxLines - 1] = lines[maxLines - 1].replace(/.{0,3}$/, "...");
  }
  return lines;
}

function drawCodeBlueLogo(ctx: CanvasRenderingContext2D, cx: number, cy: number) {
  // Burgundy rounded shield badge
  const s = 54;
  const x = cx - s / 2;
  const y = cy - s / 2;
  const grad = ctx.createLinearGradient(x, y, x + s, y + s);
  grad.addColorStop(0, "#881337");
  grad.addColorStop(0.5, "#9F1239");
  grad.addColorStop(1, "#BE123C");
  drawRoundedRect(ctx, x, y, s, s, 14);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.28)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Crisp ECG QRS pulse inside badge
  ctx.save();
  ctx.strokeStyle = "#FFFFFF";
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(x + 9, cy + 2);
  ctx.lineTo(x + 17, cy + 2);
  ctx.lineTo(x + 21, cy - 13);
  ctx.lineTo(x + 26, cy + 14);
  ctx.lineTo(x + 31, cy - 6);
  ctx.lineTo(x + 36, cy + 2);
  ctx.lineTo(x + 45, cy + 2);
  ctx.stroke();
  ctx.restore();
}

function drawQrCode(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  const n = SITE_QR_MATRIX.length;
  const quiet = 2;
  const cell = size / (n + quiet * 2);
  drawRoundedRect(ctx, x, y, size, size, 10);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.fillStyle = "#0B1120";
  for (let r = 0; r < n; r++) {
    const row = SITE_QR_MATRIX[r];
    for (let c = 0; c < n; c++) {
      if (row[c] === "#") {
        ctx.fillRect(
          x + (c + quiet) * cell,
          y + (r + quiet) * cell,
          Math.ceil(cell),
          Math.ceil(cell)
        );
      }
    }
  }
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function downloadEcgReportSlide(opts: ReportSlideOptions): Promise<void> {
  const { result, isAr, ecgImageDataUrl, measurementSource, measurementProvenance, aiIntervals, manualMeasurementKeys, qtcSource } = opts;
  const W = 1600;
  const H = 900;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const isLightTheme = opts.theme === "light";
  // 1. Background (Aurora Night Sky vs Clean Light Clinical Print)
  if (isLightTheme) {
    ctx.fillStyle = "#F8FAFC";
    ctx.fillRect(0, 0, W, H);
  } else {
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, "#070B14");
    bg.addColorStop(0.55, "#0F172A");
    bg.addColorStop(1, "#180B16");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
  }

  // Subtle Burgundy + Teal aurora glow
  const glow1 = ctx.createRadialGradient(220, 120, 10, 220, 120, 420);
  glow1.addColorStop(0, "rgba(190, 18, 60, 0.22)");
  glow1.addColorStop(1, "rgba(190, 18, 60, 0)");
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, W, H);

  const glow2 = ctx.createRadialGradient(1380, 760, 10, 1380, 760, 460);
  glow2.addColorStop(0, "rgba(20, 184, 166, 0.14)");
  glow2.addColorStop(1, "rgba(20, 184, 166, 0)");
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, W, H);

  // Outer Glass Frame
  drawRoundedRect(ctx, 28, 28, W - 56, H - 56, 28);
  ctx.fillStyle = isLightTheme ? "rgba(255, 255, 255, 0.96)" : "rgba(15, 23, 42, 0.72)";
  ctx.fill();
  ctx.strokeStyle = isLightTheme ? "rgba(15, 23, 42, 0.14)" : "rgba(255, 255, 255, 0.14)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Top Burgundy Accent Strip
  const accent = ctx.createLinearGradient(28, 28, W - 28, 28);
  accent.addColorStop(0, "#881337");
  accent.addColorStop(0.5, "#BE123C");
  accent.addColorStop(1, "#14B8A6");
  drawRoundedRect(ctx, 28, 28, W - 56, 8, 4);
  ctx.fillStyle = accent;
  ctx.fill();

  // 2. Header: Logo with Site Name Underneath + Report Title + Date
  drawCodeBlueLogo(ctx, 98, 86);
  ctx.fillStyle = "#F8FAFC";
  ctx.font = "800 18px system-ui, -apple-system, Segoe UI, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("Code Blue ECG", 98, 134);

  ctx.textAlign = isAr ? "right" : "left";
  ctx.fillStyle = "#F1F5F9";
  ctx.font = "800 28px system-ui, -apple-system, Segoe UI, sans-serif";
  const titleX = isAr ? W - 64 : 184;
  ctx.fillText(
    isAr ? "تقرير تحليل تخطيط القلب الهجين" : "Hybrid 12-Lead ECG Clinical Summary",
    titleX,
    84
  );

  const nowStr = new Date().toLocaleString(isAr ? "ar-EG" : "en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  ctx.fillStyle = "#94A3B8";
  ctx.font = "600 15px system-ui, -apple-system, Segoe UI, sans-serif";
  ctx.fillText(
    isAr ? `تاريخ التقرير: ${nowStr}` : `Generated: ${nowStr}  •  ${SITE_URL}`,
    titleX,
    114
  );

  // Header divider
  ctx.strokeStyle = "rgba(255,255,255,0.10)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(56, 152);
  ctx.lineTo(W - 56, 152);
  ctx.stroke();

  // 3. Left Column: ECG Image Preview + Measurements Card
  const leftX = 56;
  const leftW = 600;
  const imgBoxY = 176;
  const imgBoxH = 390;

  drawRoundedRect(ctx, leftX, imgBoxY, leftW, imgBoxH, 20);
  ctx.fillStyle = "rgba(2, 6, 23, 0.72)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  if (ecgImageDataUrl) {
    const loaded = await loadImage(ecgImageDataUrl);
    if (loaded) {
      ctx.save();
      drawRoundedRect(ctx, leftX + 10, imgBoxY + 10, leftW - 20, imgBoxH - 20, 14);
      ctx.clip();
      const scale = Math.min((leftW - 20) / loaded.width, (imgBoxH - 20) / loaded.height);
      const dw = loaded.width * scale;
      const dh = loaded.height * scale;
      ctx.drawImage(
        loaded,
        leftX + (leftW - dw) / 2,
        imgBoxY + (imgBoxH - dh) / 2,
        dw,
        dh
      );
      ctx.restore();
    }
  } else {
    ctx.fillStyle = "#64748B";
    ctx.textAlign = "center";
    ctx.font = "600 18px system-ui, sans-serif";
    ctx.fillText(
      isAr ? "لا توجد صورة ECG مرفقة" : "No ECG Image Attached",
      leftX + leftW / 2,
      imgBoxY + imgBoxH / 2
    );
  }

  // Measurements / Verification Box below ECG image (taller than before: each value now carries its source)
  const mBoxY = 584;
  const mBoxH = 140;
  drawRoundedRect(ctx, leftX, mBoxY, leftW, mBoxH, 18);
  ctx.fillStyle = "rgba(30, 41, 59, 0.52)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
  ctx.stroke();

  const meas = result.rulesResult?.measurements;
  // Same provenance logic as the on-screen measurements card: the slide must not claim one source
  // for values that came from different places (e.g. header HR/PR/QRS with a model-derived QT).
  const displaySources = resolveMeasurementDisplaySources({
    values: { hr_bpm: meas?.hr_bpm, pr_ms: meas?.pr_ms, qrs_ms: meas?.qrs_ms, qt_ms: meas?.qt_ms, axis_deg: meas?.axis_deg },
    provenance: measurementProvenance,
    aiIntervals,
    manualKeys: manualMeasurementKeys,
    qtcSource,
    fallbackSource: measurementSource,
  });
  const cells = [
    { key: "hr_bpm" as const, k: "HR", v: meas?.hr_bpm != null ? `${Math.round(meas.hr_bpm)} bpm` : "—" },
    { key: "pr_ms" as const, k: "PR", v: meas?.pr_ms != null ? `${Math.round(meas.pr_ms)} ms` : "—" },
    { key: "qrs_ms" as const, k: "QRS", v: meas?.qrs_ms != null ? `${Math.round(meas.qrs_ms)} ms` : "—" },
    { key: "qt_ms" as const, k: "QT", v: meas?.qt_ms != null ? `${Math.round(meas.qt_ms)} ms` : "—" },
    (() => {
      const qtcDisp = getPrimaryQtcDisplay(meas);
      return { key: "qtc" as const, k: qtcDisp.label, v: qtcDisp.formatted };
    })(),
    { key: "axis_deg" as const, k: "Axis", v: meas?.axis_deg != null ? `${Math.round(meas.axis_deg)}°` : "—" },
  ];
  const cellW = (leftW - 32) / 6;
  ctx.textAlign = "center";
  cells.forEach((c, idx) => {
    const cx = leftX + 16 + idx * cellW + cellW / 2;
    ctx.fillStyle = "#94A3B8";
    ctx.font = "700 12px system-ui, sans-serif";
    ctx.fillText(c.k, cx, mBoxY + 34);
    ctx.fillStyle = c.v === "—" ? "#64748B" : "#38BDF8";
    ctx.font = "800 16px system-ui, sans-serif";
    ctx.fillText(c.v, cx, mBoxY + 62);
    const tag = measurementSourceTag(displaySources[c.key], isAr);
    if (tag) {
      ctx.fillStyle = "#7C8AA5";
      ctx.font = "600 10px system-ui, sans-serif";
      ctx.fillText(tag, cx, mBoxY + 82);
    }
  });
  const sourceBadge = measurementSourceBadgeLabel(orderMeasurementSources(displaySources), isAr);
  const srcNote = sourceBadge ? `${isAr ? "المصدر" : "Source"}: ${sourceBadge}` : null;
  if (srcNote) {
    ctx.textAlign = isAr ? "right" : "left";
    ctx.fillStyle = "#94A3B8";
    ctx.font = "500 12.5px system-ui, sans-serif";
    ctx.fillText(srcNote, isAr ? leftX + leftW - 18 : leftX + 18, mBoxY + 116);
  }

  // 4. Right Column: Confirmed Diagnosis + Co-existing + Inv / TTT
  const rightX = 684;
  const rightW = W - rightX - 56;
  const activeOnly = result.primaryFindings.filter((f) => !("isDemoted" in f && f.isDemoted));
  const primary = activeOnly[0] ?? result.primaryFindings[0];
  const isInsufficient = !primary || primary.code === "INSUFFICIENT_DATA";
  const unverifiedList = (result.unverifiedSignals || []).map((u) => ({
    ...u,
    name_en: `${u.name_en} (${u.urgency} — Auto Estimate)`,
    name_ar: `${u.name_ar} (${u.urgency} — تقدير آلي)`,
  }));
  const coExisting = isInsufficient
    ? unverifiedList
    : [
        ...activeOnly.slice(1).filter((f) => !("isConfirmed" in f) || f.isConfirmed),
        ...unverifiedList,
      ];
  const urgency = result.finalUrgency || "MODERATE";

  // Diagnosis Hero Card
  const heroY = 176;
  const heroH = 222;
  drawRoundedRect(ctx, rightX, heroY, rightW, heroH, 20);
  ctx.fillStyle = isInsufficient
    ? "rgba(217, 119, 6, 0.22)"
    : urgency === "CRITICAL"
    ? "rgba(190, 18, 60, 0.26)"
    : urgency === "URGENT"
    ? "rgba(217, 119, 6, 0.20)"
    : "rgba(13, 148, 136, 0.20)";
  ctx.fill();
  ctx.strokeStyle = isInsufficient
    ? "rgba(251, 191, 36, 0.70)"
    : urgency === "CRITICAL"
    ? "rgba(251, 113, 133, 0.75)"
    : urgency === "URGENT"
    ? "rgba(251, 191, 36, 0.65)"
    : "rgba(45, 212, 191, 0.65)";
  ctx.lineWidth = 1.8;
  ctx.stroke();

  const rTextX = isAr ? rightX + rightW - 24 : rightX + 24;
  ctx.textAlign = isAr ? "right" : "left";

  // Urgency + Evidence Level pill text (NO raw uncalibrated %)
  const concLevel = primary && "concordanceLevel" in primary ? primary.concordanceLevel : "moderate";
  const evLabel = isInsufficient
    ? isAr
      ? "يقين غير كافٍ — راجع يدوياً"
      : "INSUFFICIENT CERTAINTY"
    : concLevel === "strong"
    ? isAr
      ? "مستوى الدليل: قوي"
      : "Evidence Level: HIGH"
    : concLevel === "moderate"
    ? isAr
      ? "مستوى الدليل: متوسط"
      : "Evidence Level: MODERATE"
    : isAr
    ? "مستوى الدليل: مبدئي"
    : "Evidence Level: LOW";

  ctx.fillStyle = isInsufficient
    ? "#FCD34D"
    : urgency === "CRITICAL"
    ? "#FDA4AF"
    : "#5EEAD4";
  ctx.font = "800 14px system-ui, sans-serif";
  ctx.fillText(`${urgency}  •  ${evLabel}`, rTextX, heroY + 34);

  // Primary Diagnosis Name
  ctx.fillStyle = isLightTheme ? "#0F172A" : "#FFFFFF";
  ctx.font = "800 22px system-ui, -apple-system, Segoe UI, sans-serif";
  const primaryTitle = primary
    ? (isAr ? primary.name_ar : primary.name_en)
    : (isAr ? "لا يوجد تشخيص مؤكد" : "No Confirmed Diagnosis");
  const titleLines = wrapText(ctx, primaryTitle, rightW - 48, 2);
  titleLines.forEach((ln, idx) => {
    ctx.fillText(ln, rTextX, heroY + 68 + idx * 29);
  });

  let afterTitleY = heroY + 68 + titleLines.length * 29 + 4;
  const cardWarnText = extractCardWarning(result, isAr);
  if (cardWarnText && !isInsufficient) {
    ctx.fillStyle = isLightTheme ? "#9F1239" : "#FDE68A";
    ctx.font = "700 12.5px system-ui, sans-serif";
    const warnLines = wrapText(ctx, `⚠ ${cardWarnText}`, rightW - 48, 2);
    warnLines.forEach((ln, idx) => {
      ctx.fillText(ln, rTextX, afterTitleY + idx * 17);
    });
    afterTitleY += warnLines.length * 17 + 6;
  }
  if (isInsufficient) {
    ctx.fillStyle = "#FEF3C7";
    ctx.font = "700 14px system-ui, sans-serif";
    const warn = isAr
      ? "هذا لا يستبعد وجود حالة طارئة — راجع التخطيط يدوياً أو صعّد الحالة فوراً."
      : "This does NOT rule out an emergency — verify manually / escalate immediately.";
    wrapText(ctx, warn, rightW - 48, 2).forEach((ln, idx) => {
      ctx.fillText(ln, rTextX, afterTitleY + idx * 20);
    });
  } else if (coExisting.length > 0) {
    ctx.fillStyle = "#FDA4AF";
    ctx.font = "700 12.5px system-ui, sans-serif";
    ctx.fillText(isAr ? "تشخيصات مصاحبة مؤكدة:" : "Co-existing Confirmed Diagnoses:", rTextX, afterTitleY);
    ctx.fillStyle = isLightTheme ? "#334155" : "#E2E8F0";
    ctx.font = "600 13px system-ui, sans-serif";
    coExisting.slice(0, cardWarnText ? 3 : 5).forEach((d, idx) => {
      const lbl = `• ${isAr ? d.name_ar : d.name_en}`;
      const line = wrapText(ctx, lbl, rightW - 48, 1)[0] || lbl;
      ctx.fillText(line, rTextX, afterTitleY + 20 + idx * 20);
    });
  }

  // Inv & TTT Split Cards
  const invTtt = primary
    ? getClinicalInvTtt(primary.code, primary.immediate_action_en, primary.immediate_action_ar, primary.name_en)
    : null;
  const splitY = 414;
  const splitH = 298;
  const halfW = (rightW - 18) / 2;

  const drawClinicalListCard = (
    x: number,
    title: string,
    accentColor: string,
    items: string[]
  ) => {
    drawRoundedRect(ctx, x, splitY, halfW, splitH, 18);
    ctx.fillStyle = "rgba(30, 41, 59, 0.55)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    const tx = isAr ? x + halfW - 20 : x + 20;
    ctx.textAlign = isAr ? "right" : "left";
    ctx.fillStyle = accentColor;
    ctx.font = "800 16px system-ui, sans-serif";
    ctx.fillText(title, tx, splitY + 34);

    ctx.fillStyle = "#E2E8F0";
    ctx.font = "500 14px system-ui, sans-serif";
    let curY = splitY + 66;
    for (const item of items.slice(0, 5)) {
      const wrapped = wrapText(ctx, `• ${item}`, halfW - 40, 6);
      for (const ln of wrapped) {
        if (curY > splitY + splitH - 18) break;
        ctx.fillText(ln, tx, curY);
        curY += 22;
      }
      curY += 6;
    }
  };

  const splitPoints = (raw: string): string[] =>
    raw
      .split(/[\n•;]+|\.\s+/)
      .map((s) => s.trim())
      .filter(Boolean);

  const invItems = invTtt
    ? splitPoints(isAr ? invTtt.inv_ar : invTtt.inv_en)
    : [isAr ? "تأكيد التخطيط بـ 12-lead ومقارنته بتخطيط سابق" : "Verify 12-lead ECG and compare with prior tracing"];
  const tttItems = invTtt
    ? splitPoints(isAr ? invTtt.ttt_ar : invTtt.ttt_en)
    : [isAr ? "تقييم سريري مباشر وتصعيد الحالة عند وجود أعراض خطورة" : "Direct clinical correlation and escalate if red-flag symptoms present"];

  drawClinicalListCard(
    rightX,
    isAr ? "الفحوصات المطلوبة" : "Investigations (Inv)",
    "#38BDF8",
    invItems
  );
  drawClinicalListCard(
    rightX + halfW + 18,
    isAr ? "خطة التعامل والعلاج" : "Management (TTT)",
    "#FDA4AF",
    tttItems
  );

  // 5. Footer Bar + Verified Scannable QR Code to https://ecg.codebluebank.com
  const footY = 736;
  ctx.strokeStyle = "rgba(255,255,255,0.10)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(56, footY);
  ctx.lineTo(W - 56, footY);
  ctx.stroke();

  const qrSize = 112;
  const qrX = W - 56 - qrSize;
  const qrY = footY + 14;
  drawQrCode(ctx, qrX, qrY, qrSize);

  ctx.textAlign = "right";
  ctx.fillStyle = "#F8FAFC";
  ctx.font = "700 14px system-ui, sans-serif";
  ctx.fillText(
    isAr ? "امسح الباركود لفتح الموقع" : "Scan QR to Open Code Blue ECG",
    qrX - 18,
    qrY + 46
  );
  ctx.fillStyle = "#38BDF8";
  ctx.font = "600 13px ui-monospace, SFMono-Regular, monospace";
  ctx.fillText(SITE_URL, qrX - 18, qrY + 70);

  ctx.textAlign = "left";
  ctx.fillStyle = "#94A3B8";
  ctx.font = "600 13px system-ui, sans-serif";
  ctx.fillText(
    "Educational & Clinical Decision Support Only — Not a standalone medical diagnosis.",
    56,
    qrY + 46
  );
  ctx.fillText(
    "للدعم السريري والتعليم الطبي فقط — لا يغني عن التقييم الطبي المباشر ومراجعة الطبيب المختص.",
    56,
    qrY + 72
  );

  // Trigger instant PNG download
  const ts = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 12);
  const link = document.createElement("a");
  link.download = `CodeBlue-ECG-${isLightTheme ? "PrintReport" : "Slide"}-${ts}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}


/**
 * Generates a clean, structured consultation summary ready for WhatsApp / ER handoff.
 * Always reflects `result.finalUrgency`, active clinical card warnings, and exact measurement provenance.
 */
export function buildClinicalHandoffText(opts: ReportSlideOptions): string {
  const { result, isAr, aiIntervals, measurementProvenance, qtcSource } = opts;
  const active = (result.primaryFindings ?? []).filter(
    (f) => !("isDemoted" in f && f.isDemoted),
  );
  const topList = active.slice(0, 3);
  const coList = (result.coExistingFindings ?? []).slice(0, 2);
  const urgency = result.finalUrgency;
  const lines: string[] = [];

  lines.push(
    isAr
      ? `🫀 *استشارة قلب SBAR — Code Blue ECG* | الخطورة: *${urgency}*`
      : `🫀 *Cardiology Consult (SBAR) — Code Blue ECG* | Urgency: *${urgency}*`,
  );

  if (topList.length > 0) {
    lines.push(isAr ? "📌 *التشخيص الأساسي (Assessment):*" : "📌 *Primary Assessment:*");
    topList.forEach((f, idx) => {
      const name = isAr ? f.name_ar || f.name_en : f.name_en;
      lines.push(`${idx + 1}. ${name} (${f.urgency})`);
    });
  }
  if (coList.length > 0) {
    const coNames = coList.map((f) => (isAr ? f.name_ar || f.name_en : f.name_en)).join(isAr ? "، " : ", ");
    lines.push(isAr ? `📎 *ملاحظات مصاحبة:* ${coNames}` : `📎 *Co-existing:* ${coNames}`);
  }

  const m = result.rulesResult?.measurements;
  const iv = aiIntervals;
  const hrVal = m?.hr_bpm ?? iv?.hr_bpm ?? null;
  const prVal = m?.pr_ms ?? iv?.pr_ms ?? null;
  const qrsVal = m?.qrs_ms ?? iv?.qrs_ms ?? null;
  const axisVal = m?.axis_deg ?? iv?.axis_deg ?? null;
  const qtcMs = getPrimaryQtcDisplay(m).valueMs;
  const parts: string[] = [];
  if (hrVal) parts.push(`HR: ${Math.round(hrVal)} bpm`);
  if (prVal) parts.push(`PR: ${Math.round(prVal)} ms`);
  if (qrsVal) parts.push(`QRS: ${Math.round(qrsVal)} ms`);
  if (qtcMs) {
    const qTag = qtcSource === "printed_header" ? "printed" : qtcSource === "manual" ? "manual" : "AI";
    parts.push(`QTc: ${Math.round(qtcMs)} ms (${qTag})`);
  }
  if (axisVal != null && Number.isFinite(axisVal)) parts.push(`Axis: ${Math.round(axisVal)}°`);

  if (parts.length > 0) {
    const provLabel =
      measurementProvenance && Object.values(measurementProvenance).some((v) => v?.source === "device_ocr" || v?.source === "printed_header")
        ? isAr ? "مطبوع/هجين" : "Printed/Hybrid"
        : isAr ? "تقدير AI" : "AI Estimate";
    lines.push(
      isAr
        ? `📏 *القياسات (${provLabel}):* ${parts.join(" | ")}`
        : `📏 *Intervals (${provLabel}):* ${parts.join(" | ")}`,
    );
  }

  const cardWarn = extractCardWarning(result, isAr);
  if (cardWarn) {
    lines.push(
      isAr
        ? `⚠️ *تنبيه السياق السريري:* ${cardWarn}`
        : `⚠️ *Clinical Context Alert:* ${cardWarn}`,
    );
  }

  const topPitfall = (result.aggregatedPitfalls ?? [])[0];
  if (topPitfall) {
    const pTxt = isAr ? topPitfall.trap_ar || topPitfall.trap_en : topPitfall.trap_en;
    if (pTxt) {
      lines.push(isAr ? `🛡️ *فخ تشخيصي (Pitfall):* ${pTxt}` : `🛡️ *Key Pitfall:* ${pTxt}`);
    }
  }

  const primaryCode = topList[0]?.code;
  if (primaryCode) {
    const invTtt = getClinicalInvTtt(primaryCode);
    const firstAction = isAr ? invTtt?.ttt_ar?.[0] : invTtt?.ttt_en?.[0];
    if (firstAction) {
      lines.push(
        isAr
          ? `✅ *الإجراء المقترح (Recommendation):* ${firstAction}`
          : `✅ *Immediate Action (Recommendation):* ${firstAction}`,
      );
    }
  }

  lines.push(
    isAr
      ? "⚖️ _دعم قرار سريري — يُراجع التخطيط الأصلي مع الطبيب المعالج قبل اتخاذ القرار._"
      : "⚖️ _AI clinical decision-support only — verify against the original tracing before action._",
  );
  lines.push("https://ecg.codebluebank.com");
  return lines.join("\n");
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Opens a clean 1-page A4 clinical ER PDF / print sheet with the ECG image,
 * systematic measurements, confirmed findings, red-flag pitfalls, and immediate management.
 */
export function openPrintableEcgPdfReport(opts: ReportSlideOptions): void {
  if (typeof window === "undefined") return;
  const { result, isAr, ecgImageDataUrl, aiIntervals, qtcSource } = opts;
  const active = (result.primaryFindings ?? []).filter(
    (f) => !("isDemoted" in f && f.isDemoted),
  );
  const m = result.rulesResult?.measurements;
  const hr = m?.hr_bpm ?? aiIntervals?.hr_bpm ?? null;
  const pr = m?.pr_ms ?? aiIntervals?.pr_ms ?? null;
  const qrs = m?.qrs_ms ?? aiIntervals?.qrs_ms ?? null;
  const axis = m?.axis_deg ?? aiIntervals?.axis_deg ?? null;
  const qtc = getPrimaryQtcDisplay(m).valueMs;
  const qTag = qtcSource === "printed_header" ? "Printed" : qtcSource === "manual" ? "Manual" : "AI Est.";
  const primary = active[0];
  const invTtt = primary?.code ? getClinicalInvTtt(primary.code) : null;
  const actions = (isAr ? invTtt?.ttt_ar : invTtt?.ttt_en)?.slice(0, 4) ?? [];
  const pitfalls = (result.aggregatedPitfalls ?? []).slice(0, 3);
  const nowStr = new Date().toLocaleString(isAr ? "ar-EG" : "en-US", {
    year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
  });

  const urgencyColor =
    result.finalUrgency === "CRITICAL" ? "#b91c1c"
    : result.finalUrgency === "URGENT" ? "#b45309"
    : result.finalUrgency === "ABNORMAL" ? "#1d4ed8"
    : "#047857";

  const html = `<!doctype html>
<html lang="${isAr ? "ar" : "en"}" dir="${isAr ? "rtl" : "ltr"}">
<head>
  <meta charset="utf-8" />
  <title>Code Blue ECG Report</title>
  <style>
    @page { size: A4; margin: 12mm; }
    * { box-sizing: border-box; }
    body { font-family: system-ui, -apple-system, 'Segoe UI', Tahoma, sans-serif; color: #0f172a; margin: 0; padding: 0; font-size: 12px; line-height: 1.5; }
    .hdr { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #0f172a; padding-bottom: 8px; margin-bottom: 12px; }
    .brand { font-size: 17px; font-weight: 900; color: #881337; }
    .badge { display: inline-block; padding: 4px 10px; border-radius: 999px; color: #fff; font-weight: 800; font-size: 11px; background: ${urgencyColor}; }
    .ecg-box { border: 1px solid #cbd5e1; border-radius: 10px; padding: 8px; margin-bottom: 12px; text-align: center; background: #f8fafc; }
    .ecg-box img { max-width: 100%; max-height: 235px; object-fit: contain; border-radius: 6px; }
    .grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; margin-bottom: 12px; }
    .metric { border: 1px solid #cbd5e1; border-radius: 8px; padding: 6px 8px; background: #f8fafc; }
    .metric .k { font-size: 10px; color: #475569; font-weight: 700; text-transform: uppercase; }
    .metric .v { font-size: 14px; font-weight: 900; margin-top: 2px; }
    .sec { border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 12px; margin-bottom: 10px; }
    .sec h3 { margin: 0 0 6px; font-size: 13px; font-weight: 900; color: #0f172a; }
    ul { margin: 0; padding-inline-start: 18px; }
    li { margin-bottom: 4px; }
    .foot { margin-top: 12px; padding-top: 8px; border-top: 1px solid #cbd5e1; font-size: 10px; color: #475569; display: flex; justify-content: space-between; }
  </style>
</head>
<body>
  <div class="hdr">
    <div>
      <div class="brand">Code Blue Bank — Clinical ECG Report</div>
      <div style="font-size:11px;color:#475569;">${escapeHtml(nowStr)} · https://ecg.codebluebank.com</div>
    </div>
    <span class="badge">${escapeHtml(result.finalUrgency)}</span>
  </div>
  ${ecgImageDataUrl ? `<div class="ecg-box"><img src="${ecgImageDataUrl}" alt="ECG" /></div>` : ""}
  <div class="grid">
    <div class="metric"><div class="k">Rate</div><div class="v">${hr ? `${Math.round(hr)} bpm` : "—"}</div></div>
    <div class="metric"><div class="k">PR</div><div class="v">${pr ? `${Math.round(pr)} ms` : "—"}</div></div>
    <div class="metric"><div class="k">QRS</div><div class="v">${qrs ? `${Math.round(qrs)} ms` : "—"}</div></div>
    <div class="metric"><div class="k">QTc (${qTag})</div><div class="v">${qtc ? `${Math.round(qtc)} ms` : "—"}</div></div>
    <div class="metric"><div class="k">Axis</div><div class="v">${axis != null && Number.isFinite(axis) ? `${Math.round(axis)}°` : "—"}</div></div>
  </div>
  <div class="sec">
    <h3>${isAr ? "التشخيصات المؤكدة (Confirmed Findings)" : "Confirmed Findings"}</h3>
    <ul>
      ${active.slice(0, 4).map((f) => `<li><strong>${escapeHtml(isAr ? f.name_ar || f.name_en : f.name_en)}</strong> (${escapeHtml(f.urgency)})</li>`).join("")}
    </ul>
  </div>
  ${actions.length > 0 ? `<div class="sec"><h3>${isAr ? "التدخلات والإجراءات المقترحة (Immediate Management)" : "Immediate Management & Next Steps"}</h3><ul>${actions.map((a) => `<li>${escapeHtml(a)}</li>`).join("")}</ul></div>` : ""}
  ${pitfalls.length > 0 ? `<div class="sec"><h3>${isAr ? "أخطاء شائعة وتنبيهات حرجة (Clinical Pitfalls)" : "Case-Specific Clinical Pitfalls"}</h3><ul>${pitfalls.map((p) => `<li>${escapeHtml(isAr ? p.trap_ar || p.trap_en : p.trap_en)}</li>`).join("")}</ul></div>` : ""}
  <div class="foot">
    <span>${isAr ? "دعم قرار سريري للتعليم والمساعدة فقط — يُراجع التخطيط الأصلي مع الطبيب المعالج." : "AI clinical decision-support only — verify against the original tracing before clinical action."}</span>
    <span>Code Blue ECG Engine</span>
  </div>
  <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 250); };</script>
</body>
</html>`;

  const w = window.open("", "_blank", "width=920,height=1080");
  if (!w) return;
  w.document.open();
  w.document.write(html);
  w.document.close();
}

export function buildSerialDeltaHandoffText(
  delta: SerialEcgDeltaReport,
  baselineTime: string,
  followupTime: string,
  isAr: boolean,
): string {
  const lines: string[] = [];
  lines.push(
    isAr
      ? `🔄 *مقارنة Serial ECG (Code Blue)* — ${delta.verdictTitleAr}`
      : `🔄 *Serial ECG Comparison (Code Blue)* — ${delta.verdictTitleEn}`,
  );
  lines.push(
    isAr
      ? `الخطورة: ${delta.baselineUrgency} ← ${delta.followupUrgency} (${baselineTime} ← ${followupTime})`
      : `Urgency: ${delta.baselineUrgency} -> ${delta.followupUrgency} (${baselineTime} -> ${followupTime})`,
  );

  if (delta.newFindings.length > 0) {
    lines.push(
      (isAr ? "➕ *جديد:* " : "➕ *New:* ") +
        delta.newFindings.map((f) => (isAr ? f.nameAr : f.nameEn)).join(", "),
    );
  }
  if (delta.resolvedFindings.length > 0) {
    lines.push(
      (isAr ? "➖ *اختفى:* " : "➖ *Resolved:* ") +
        delta.resolvedFindings.map((f) => (isAr ? f.nameAr : f.nameEn)).join(", "),
    );
  }
  if (delta.clinicalAlerts.length > 0) {
    delta.clinicalAlerts.forEach((a) => {
      lines.push(`⚠️ ${isAr ? a.titleAr : a.titleEn}: ${isAr ? a.detailAr : a.detailEn}`);
    });
  }

  const ivParts = delta.intervalDeltas
    .filter((d) => d.delta !== null)
    .map((d) => `${d.labelEn}: ${d.baseline}->${d.followup} (${d.delta! > 0 ? "+" : ""}${d.delta} ${d.unit})`);
  if (ivParts.length > 0) {
    lines.push(`📏 ${ivParts.join(" | ")}`);
  }
  lines.push("https://ecg.codebluebank.com");
  return lines.join("\n");
}
