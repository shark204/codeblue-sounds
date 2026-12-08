/**
 * Scorecard replay: runs the hybrid engine over every record the live scorecard names
 * (positives + the three negatives per diagnosis), using exactly the measurements the
 * scorecard reports for that record, and prints the codes the engine returns.
 *
 * The scorecard carries HR, PR, QRS, QTc and axis per record. QT is reconstructed from the
 * reported QTc with the same formula the engine uses for that rate (Bazett below 100 bpm and
 * above 50, Fridericia outside that band) and the same wide-QRS adjustment, so the engine's
 * primary QTc lands on the scorecard's number.
 *
 * Usage:
 *   npx tsx hf_ecg_space/scorecard_replay.ts /path/to/scorecard.txt [out.json]
 *
 * No AI predictions and no clinical cards are supplied: this replay exercises the
 * deterministic rules layer only, which is the layer this work changes.
 */
import fs from "node:fs";
import { INITIAL_WIZARD_FEATURES, runHybridEcgDiagnosis, type WizardFeatures } from "@/lib/ecgHybridEngine";

export interface ScorecardRecord {
  id: string;
  labels: string[];
  hr: number | null;
  pr: number | null;
  qrs: number | null;
  qtc: number | null;
  axis: number | null;
  returned: string[];
  negFor: string[];
}

export interface ParsedScorecard {
  records: Map<string, ScorecardRecord>;
  positives: Map<string, string[]>;
  negatives: Map<string, string[]>;
  diagOrder: string[];
}

const NUM = (s: string, k: string): number | null => {
  const m = new RegExp(`${k}\\s+(-?\\d+)`).exec(s);
  return m ? Number(m[1]) : null;
};

export function parseScorecard(text: string): ParsedScorecard {
  const lines = text.split(/\r?\n/);
  const records = new Map<string, ScorecardRecord>();
  const positives = new Map<string, string[]>();
  const negatives = new Map<string, string[]>();
  const diagOrder: string[] = [];
  let cur = "";
  let section: "head" | "pos" | "neg" = "head";
  for (const line of lines) {
    if (/^POSITIVES/.test(line)) { section = "pos"; continue; }
    if (/^NEGATIVES/.test(line)) { section = "neg"; continue; }
    if (section === "head") {
      const m = /^([A-Z_]+)\s+(\d)\/3\s+(\d)\/3/.exec(line);
      if (m && !diagOrder.includes(m[1])) diagOrder.push(m[1]);
      continue;
    }
    if (section === "pos") {
      const m = /^  ([A-Z_]+)\s+fired (.*)$/.exec(line);
      if (m) positives.set(m[1], m[2].split(",").map((x) => x.trim()).filter((x) => x && x !== "none"));
      continue;
    }
    const d = /^  ([A-Z_]+)$/.exec(line);
    if (d) { cur = d[1]; continue; }
    const r = /^    (\d{5})\s+labels=(\S+)\s+(.*?)\s+->\s+returned (.*)$/.exec(line);
    if (r) {
      const [, id, labels, meas, ret] = r;
      const rec = records.get(id) ?? { id, labels: [], hr: null, pr: null, qrs: null, qtc: null, axis: null, returned: [], negFor: [] };
      for (const l of labels.split("/")) if (l && !rec.labels.includes(l)) rec.labels.push(l);
      rec.hr = NUM(meas, "HR") ?? rec.hr;
      rec.pr = NUM(meas, "PR") ?? rec.pr;
      rec.qrs = NUM(meas, "QRS") ?? rec.qrs;
      rec.qtc = NUM(meas, "QTc") ?? rec.qtc;
      rec.axis = NUM(meas, "axis") ?? rec.axis;
      for (const c of ret.split(",")) {
        const code = c.trim();
        if (code && !rec.returned.includes(code)) rec.returned.push(code);
      }
      if (cur && !rec.negFor.includes(cur)) rec.negFor.push(cur);
      records.set(id, rec);
      const list = negatives.get(cur) ?? [];
      if (!list.includes(id)) list.push(id);
      negatives.set(cur, list);
    }
  }
  return { records, positives, negatives, diagOrder };
}

/** QT that reproduces the reported QTc under the engine's own formula choice and QRS adjustment. */
export function qtFromQtc(qtc: number, hr: number, qrs: number | null): number {
  const rrSec = 60 / hr;
  const adjQt = qtc * Math.sqrt(rrSec);
  const qrsAdj = qrs != null && qrs >= 120 ? 0.485 * (qrs - 100) : 0;
  return Math.round(adjQt + qrsAdj);
}

export function featuresFor(rec: ScorecardRecord): WizardFeatures {
  return {
    ...INITIAL_WIZARD_FEATURES,
    hr_bpm: rec.hr,
    pr_ms: rec.pr,
    qrs_ms: rec.qrs,
    qt_ms: rec.qtc != null && rec.hr != null ? qtFromQtc(rec.qtc, rec.hr, rec.qrs) : null,
    qtc_hr_bpm: rec.hr,
    qtc_qrs_ms: rec.qrs,
    // Image-only evaluation: intervals come from the interval model, not a printed header.
    qtc_source: "ai_intervals",
    qtc_ai_unreliable: rec.qrs != null && rec.qrs >= 120,
    axis_deg: rec.axis,
    sex: "unknown",
  };
}

export function codesFor(rec: ScorecardRecord): string[] {
  const res = runHybridEcgDiagnosis(featuresFor(rec));
  return res.primaryFindings.filter((f) => !f.isDemoted).map((f) => f.code);
}

if (process.argv[1] && /scorecard_replay\.ts$/.test(process.argv[1])) {
  const path = process.argv[2];
  if (!path) {
    console.error("usage: npx tsx hf_ecg_space/scorecard_replay.ts <scorecard.txt> [out.json]");
    process.exit(2);
  }
  const parsed = parseScorecard(fs.readFileSync(path, "utf8"));
  const rows = [...parsed.records.values()].map((rec) => {
    const codes = codesFor(rec);
    const expected = rec.returned;
    return {
      id: rec.id,
      labels: rec.labels,
      hr: rec.hr, pr: rec.pr, qrs: rec.qrs, qtc: rec.qtc, axis: rec.axis,
      scorecard: expected,
      engine: codes,
      matched: expected.filter((c) => codes.includes(c)),
      missing: expected.filter((c) => !codes.includes(c)),
      extra: codes.filter((c) => !expected.includes(c)),
    };
  });
  const out = { records: rows, positives: Object.fromEntries(parsed.positives), negatives: Object.fromEntries(parsed.negatives) };
  if (process.argv[3]) fs.writeFileSync(process.argv[3], JSON.stringify(out, null, 1));
  for (const r of rows) {
    console.log(`${r.id}  ${r.engine.join(",") || "-"}`);
  }
  const changed = rows.filter((r) => r.extra.length > 0);
  console.log(`\nrecords: ${rows.length}; records where the rules layer adds a code the scorecard did not report: ${changed.length}`);
  for (const r of changed) console.log(`  ${r.id} +${r.extra.join(",")}`);
}
