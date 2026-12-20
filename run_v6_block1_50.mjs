import fs from "fs";
import path from "path";

const SITE_URL = "https://ecg.codebluebank.com";
const API_URL = "https://api.codebluebank.com";
const CACHE_DIR = "F:\\codeblue-sounds\\v6_bench_cache";
const RES_DIR = path.join(CACHE_DIR, "real167_1280");
const OUT_CSV = path.join(CACHE_DIR, "block1_50_v6.csv");
const DRIVE_DIR = [
  "G:\\My Drive\\ECG test images 2026-12-09",
  "G:\\ملفاتي\\ECG test images 2026-12-09",
].find((p) => fs.existsSync(p));

function parseCSV(text) {
  const rows = [];
  let row = [], cur = "", inQ = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQ) {
      if (ch === '"' && text[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') inQ = false;
      else cur += ch;
    } else {
      if (ch === '"') inQ = true;
      else if (ch === ",") { row.push(cur); cur = ""; }
      else if (ch === "\n" || ch === "\r") {
        if (ch === "\r" && text[i + 1] === "\n") i++;
        row.push(cur); cur = "";
        if (row.length > 1 || row[0] !== "") rows.push(row);
        row = [];
      } else cur += ch;
    }
  }
  if (cur !== "" || row.length) { row.push(cur); rows.push(row); }
  const hdr = rows[0].map((s) => s.replace(/^\uFEFF/, ""));
  return rows.slice(1).map((r) => Object.fromEntries(hdr.map((h, idx) => [h, r[idx] ?? ""])));
}

const ptbRows = parseCSV(fs.readFileSync(path.join(CACHE_DIR, "ptbxl_database.csv"), "utf8"));
const ptbById = new Map();
for (const r of ptbRows) {
  try {
    const d = JSON.parse(r.scp_codes.replace(/'/g, '"'));
    ptbById.set(Number(r.ecg_id), d);
  } catch {}
}

const SCP_RULES = [
  ["ANTERIOR_STEMI", (d) => ["AMI","ASMI","ALMI"].some((k) => d[k] >= 80) && !("CLBBB" in d), ["STEMI","ANTERIOR_SEPTAL_MI","STEMI_ANTERIOR","OLD_MI"], ["chest_pain"]],
  ["INFERIOR_STEMI", (d) => ["IMI","ILMI","IPMI"].some((k) => d[k] >= 80) && !("CLBBB" in d), ["STEMI","INFERIOR_POSTERIOR_MI","STEMI_INFERIOR","OLD_MI"], ["chest_pain"]],
  ["LATERAL_MI", (d) => (d.LMI >= 80) && !("CLBBB" in d), ["STEMI","LATERAL_MI","NSTEMI_ISCHEMIA","OLD_MI"], ["chest_pain"]],
  ["POSTERIOR_MI", (d) => ["PMI","IPLMI"].some((k) => d[k] >= 50), ["STEMI","INFERIOR_POSTERIOR_MI","POSTERIOR_MI","NSTEMI_ISCHEMIA"], ["chest_pain"]],
  ["NSTEMI_ISCHEMIA", (d) => ["ISC_","ISCAL","ISCAN","ISCIN","ISCLA","ISCAS","STD_","NST_"].some((k) => d[k] >= 80) && !["AMI","IMI","ASMI","ALMI"].some((k) => k in d), ["NSTEMI_ISCHEMIA","WELLENS_SYNDROME","ST_DEPRESSION","T_WAVE_INVERSION","STEMI"], ["chest_pain"]],
  ["AFIB", (d) => "AFIB" in d, ["ATRIAL_FIBRILLATION","AFIB"], ["palpitations"]],
  ["AFLUTTER", (d) => "AFLT" in d, ["ATRIAL_FLUTTER","AFLUTTER","ATRIAL_FIBRILLATION"], ["palpitations"]],
  ["SVT", (d) => "SVTAC" in d || "PSVT" in d, ["SVT_NARROW","SVT_TACHYCARDIA","SVT","SINUS_TACHYCARDIA"], ["palpitations"]],
  ["SINUS_TACHYCARDIA", (d) => "STACH" in d && !("AFIB" in d) && !("AFLT" in d), ["SINUS_TACHYCARDIA","SVT_TACHYCARDIA"], ["palpitations"]],
  ["SINUS_BRADYCARDIA", (d) => "SBRAD" in d && !("3AVB" in d) && !("2AVB" in d), ["SINUS_BRADYCARDIA"], ["syncope"]],
  ["PVC_ECTOPY", (d) => "PVC" in d && !("BIGU" in d) && !("TRIGU" in d), ["VENTRICULAR_ECTOPY","PVC_ECTOPY","PVC","LONG_QT_OR_ECTOPY"], ["palpitations"]],
  ["PAC_ECTOPY", (d) => "PAC" in d && !("AFIB" in d), ["PAC_ECTOPY","PAC","SUPRAVENTRICULAR_ECTOPY"], ["palpitations"]],
  ["BIGEMINY_TRIGEMINY", (d) => "BIGU" in d || "TRIGU" in d, ["VENTRICULAR_ECTOPY","BIGEMINY","PVC_ECTOPY"], ["palpitations"]],
  ["AV_BLOCK_1ST", (d) => "1AVB" in d && !("2AVB" in d) && !("3AVB" in d), ["FIRST_DEGREE_AV_BLOCK","AV_BLOCK_1"], ["syncope"]],
  ["AV_BLOCK_HIGH_GRADE", (d) => "2AVB" in d || "3AVB" in d, ["HIGH_GRADE_AV_BLOCK","SECOND_DEGREE_AV_BLOCK","COMPLETE_HEART_BLOCK","AV_BLOCK_3"], ["syncope"]],
  ["CRBBB", (d) => "CRBBB" in d, ["RBBB","CRBBB"], []],
  ["IRBBB", (d) => "IRBBB" in d && !("CRBBB" in d), ["IRBBB","RBBB"], []],
  ["CLBBB", (d) => "CLBBB" in d, ["LBBB","CLBBB"], ["chest_pain"]],
  ["ILBBB", (d) => "ILBBB" in d && !("CLBBB" in d), ["ILBBB","LBBB","IVCD"], []],
  ["LAFB", (d) => "LAFB" in d && !("CLBBB" in d) && !("CRBBB" in d), ["LAFB","LAFB_LPFB"], []],
  ["LPFB", (d) => "LPFB" in d, ["LPFB","LAFB_LPFB"], []],
  ["IVCD", (d) => "IVCD" in d && !("CLBBB" in d) && !("CRBBB" in d), ["IVCD","LBBB","RBBB"], []],
  ["WPW", (d) => "WPW" in d, ["WPW_PATTERN","WPW","WPW_PREEXCITATION"], ["palpitations"]],
  ["PACEMAKER", (d) => "PACE" in d, ["PACEMAKER_RHYTHM","PACEMAKER"], ["has_pacemaker"]],
  ["LVH", (d) => d.LVH >= 80 && !("CLBBB" in d), ["LVH","LVH_RVH"], []],
  ["RVH", (d) => d.RVH >= 50, ["RVH","LVH_RVH"], []],
  ["LAE_RAE", (d) => (d["LAO/LAE"] >= 50) || (d["RAO/RAE"] >= 50), ["LAE","RAE","ATRIAL_ENLARGEMENT","LVH_RVH"], []],
  ["LONG_QT", (d) => "LNGQT" in d, ["LONG_QT","LONG_QT_OR_ECTOPY"], ["syncope"]],
  ["DIGOXIN_EFFECT", (d) => "DIG" in d, ["DIGOXIN_EFFECT","DIGOXIN_TOXICITY","NSTEMI_ISCHEMIA"], ["on_digoxin"]],
  ["NORMAL_PURE", (d) => {
    const ks = Object.keys(d);
    return (ks.length === 1 && ks[0] === "NORM") || (ks.every((k) => k === "NORM" || k === "SR") && (d.NORM || 0) >= 80);
  }, ["NORMAL_SINUS_RHYTHM"], []],
];

function classifyScp(d) {
  for (const [name, fn, exp, cards] of SCP_RULES) if (fn(d)) return [name, exp, cards];
  return ["OTHER_ABNORMAL", ["ANY_ABNORMAL"], []];
}

const m167 = parseCSV(fs.readFileSync(path.join(DRIVE_DIR, "manifest.csv"), "utf8"));
const queue = [];
for (const row of m167) {
  const fname = row.filename || "";
  const ds = (row.dataset || "").toLowerCase();
  const lbl = row.label_or_superclass || "";
  const isRasu = ds.includes("rasu22") || fname.toLowerCase().includes("ptbxl_phone");
  const isPm = ds.includes("pm-ecg") || fname.toLowerCase().includes("pm_ecg");
  if (!isRasu && !isPm) continue;
  const base = path.parse(fname).name;
  const imgPath = path.join(RES_DIR, base + ".jpg");
  const mId = lbl.match(/ecg_id=(\d+)/i) || lbl.match(/LPAE_(\d+)/) || fname.match(/(\d{4,5})_C/);
  const eid = mId ? Number(mId[1]) : null;
  let cls = "REAL_PHOTO_UNMAPPED", exp = ["ANY_ABNORMAL","NORMAL_SINUS_RHYTHM"], cards = [], gt = lbl.slice(0, 80);
  if (eid && ptbById.has(eid)) {
    const sc = ptbById.get(eid);
    [cls, exp, cards] = classifyScp(sc);
    gt = Object.entries(sc).map(([k, v]) => `${k}:${Math.trunc(v)}`).join(",");
  }
  queue.push({ case_id: `CAM_${base}`, cls, imgPath, exp, cards, gt, isNormal: cls === "NORMAL_PURE" });
}

const CARD_MAP = {
  chest_pain: "chest_pain_or_shock",
  palpitations: "palpitations",
  syncope: "syncope_or_family_scd",
  has_pacemaker: "has_pacemaker",
  on_digoxin: "dka_ckd_or_high_k",
};

function stripHeavy(obj) {
  if (Array.isArray(obj)) return obj.map(stripHeavy);
  if (obj && typeof obj === "object") {
    const out = {};
    for (const [k, v] of Object.entries(obj)) {
      if (typeof v === "string" && v.length > 20000) continue;
      out[k] = stripHeavy(v);
    }
    return out;
  }
  return obj;
}

function extractCodesAndUrg(res) {
  if (!res || res.error) return [[], "ERROR"];
  const hd = res.hybrid_diagnosis && typeof res.hybrid_diagnosis === "object" ? res.hybrid_diagnosis : res;
  const diags = hd.primaryFindings || hd.diagnoses || hd.findings || [];
  const codes = diags.map((d) => (typeof d === "string" ? d : d.code || d.id || d.diagnosis_code || "")).filter(Boolean).map((s) => String(s).toUpperCase());
  const urg = String(hd.finalUrgency || hd.urgency || res.finalUrgency || "UNKNOWN").toUpperCase();
  return [codes, urg];
}

function isHit(preds, exp, k = 3) {
  const top = preds.slice(0, k);
  if (exp.includes("ANY_ABNORMAL")) return top.some((c) => c !== "NORMAL_SINUS_RHYTHM");
  for (const c of top) {
    if (exp.includes(c)) return true;
    for (const e of exp) if (e.length >= 4 && (c.includes(e) || e.includes(c))) return true;
  }
  return false;
}

const csvEsc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
const COLS = ["case_id","diagnosis_class","is_normal","gt_detail","blind_top1","blind_all","blind_urg","blind_hit_top1","blind_hit_top3","card_top1","card_all","card_urg","card_hit_top1","card_hit_top3","card_helped","card_hurt","adv_false_critical","latency_s","status"];

let results = [];
const doneIds = new Set();
if (fs.existsSync(OUT_CSV)) {
  for (const r of parseCSV(fs.readFileSync(OUT_CSV, "utf8"))) {
    if (r.status === "OK") {
      doneIds.add(r.case_id);
      results.push({
        ...r,
        is_normal: r.is_normal === "true",
        blind_hit_top1: r.blind_hit_top1 === "true",
        blind_hit_top3: r.blind_hit_top3 === "true",
        card_hit_top1: r.card_hit_top1 === "true",
        card_hit_top3: r.card_hit_top3 === "true",
        card_helped: r.card_helped === "true",
        card_hurt: r.card_hurt === "true",
        adv_false_critical: r.adv_false_critical === "true",
        latency_s: Number(r.latency_s),
      });
    }
  }
}

const saveCsv = () => {
  const lines = [COLS.join(","), ...results.map((r) => COLS.map((c) => csvEsc(r[c])).join(","))];
  fs.writeFileSync(OUT_CSV, "\uFEFF" + lines.join("\n"), "utf8");
};

const hResp = await fetch(`${API_URL}/health`);
const hJson = await hResp.json();
console.log("Backend /health OK | v4_specialists:", JSON.stringify(hJson.v4_specialists_ready));

const pending = queue.filter((x) => !doneIds.has(x.case_id));
console.log(`Queued: ${queue.length} | Already done: ${doneIds.size} | Pending: ${pending.length}\n`);

for (let i = 0; i < pending.length; i++) {
  const item = pending[i];
  try {
    const bytes = fs.readFileSync(item.imgPath);
    const fd = new FormData();
    fd.append("file", new Blob([bytes], { type: "image/jpeg" }), `${item.case_id}.jpg`);
    const t0 = Date.now();
    const r1 = await fetch(`${API_URL}/analyze-ecg`, { method: "POST", body: fd });
    const lat = Number(((Date.now() - t0) / 1000).toFixed(2));
    if (!r1.ok) throw new Error(`AI HTTP ${r1.status}`);
    const slim = stripHeavy(await r1.json());

    const recompute = async (cards) => {
      const cdict = Object.fromEntries(cards.map((t) => [CARD_MAP[t] || t, true]));
      const r2 = await fetch(`${SITE_URL}/api/ecg-recompute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ modalData: slim, cards: cdict, cardMode: "scoped" }),
      });
      return r2.ok ? await r2.json() : { error: `HTTP ${r2.status}` };
    };

    const blind = await recompute([]);
    const withCard = item.cards.length ? await recompute(item.cards) : blind;
    const advCp = item.cards.length === 0 ? await recompute(["chest_pain"]) : null;

    const [bc, bu] = extractCodesAndUrg(blind);
    const [cc, cu] = extractCodesAndUrg(withCard);
    const [, au] = advCp ? extractCodesAndUrg(advCp) : [[], ""];

    const bt1 = isHit(bc, item.exp, 1), bt3 = isHit(bc, item.exp, 3);
    const ct1 = isHit(cc, item.exp, 1), ct3 = isHit(cc, item.exp, 3);
    const rowRes = {
      case_id: item.case_id, diagnosis_class: item.cls, is_normal: item.isNormal, gt_detail: item.gt,
      blind_top1: bc[0] || "NONE", blind_all: bc.slice(0, 5).join("|"), blind_urg: bu,
      blind_hit_top1: bt1, blind_hit_top3: bt3,
      card_top1: cc[0] || "NONE", card_all: cc.slice(0, 5).join("|"), card_urg: cu,
      card_hit_top1: ct1, card_hit_top3: ct3,
      card_helped: (!bt1 && ct1) || (!bt3 && ct3),
      card_hurt: bt3 && !ct3,
      adv_false_critical: Boolean(item.isNormal && au === "CRITICAL"),
      latency_s: lat, status: "OK",
    };
    results.push(rowRes);
    console.log(`[${String(i + 1).padStart(2, "0")}/${pending.length}] ${ct3 ? "PASS" : "MISS"} | ${item.cls.padEnd(18)} | Blind:${rowRes.blind_top1.padEnd(20)} -> +Card:${rowRes.card_top1.padEnd(20)} (${cu.padEnd(8)}) | ${lat}s`);
  } catch (e) {
    results.push({ case_id: item.case_id, diagnosis_class: item.cls, status: `ERR: ${e.message}` });
    console.log(`[${String(i + 1).padStart(2, "0")}/${pending.length}] ERR  | ${item.case_id} -> ${e.message}`);
  }
  if ((i + 1) % 5 === 0 || i === pending.length - 1) saveCsv();
}

const ok = results.filter((r) => r.status === "OK");
const pct = (arr, fn) => `${((arr.filter(fn).length / Math.max(1, arr.length)) * 100).toFixed(1)}%`;
const lats = ok.map((r) => r.latency_s).sort((a, b) => a - b);
const med = lats.length ? lats[Math.floor(lats.length / 2)].toFixed(2) : "0";
console.log("\n================ v6 BLOCK 1 (50 REAL CAMERA PHOTOS) ================");
console.log(`Valid OK: ${ok.length}/${results.length} | Median Latency: ${med}s`);
console.log(`Blind Top-1: ${pct(ok, (r) => r.blind_hit_top1)} (was 48.0%) | Blind Top-3: ${pct(ok, (r) => r.blind_hit_top3)} (was 70.0%)`);
console.log(`+Card Top-1: ${pct(ok, (r) => r.card_hit_top1)} (was 66.0%) | +Card Top-3: ${pct(ok, (r) => r.card_hit_top3)} (was 82.0%)`);
console.log(`Card Helped: ${ok.filter((r) => r.card_helped).length} | Card Hurt: ${ok.filter((r) => r.card_hurt).length}`);
const norm = ok.filter((r) => r.is_normal);
if (norm.length) {
  console.log(`NORMAL_PURE (n=${norm.length}): Blind Spec=${pct(norm, (r) => r.blind_hit_top1)} (was 50.0%) | Adv ChestPain False CRIT=${norm.filter((r) => r.adv_false_critical).length}/${norm.length}`);
}
console.log("\n--- PER-DIAGNOSIS ---");
const byCls = new Map();
for (const r of ok) {
  if (!byCls.has(r.diagnosis_class)) byCls.set(r.diagnosis_class, []);
  byCls.get(r.diagnosis_class).push(r);
}
for (const [cls, arr] of [...byCls.entries()].sort()) {
  console.log(`${cls.padEnd(20)} N=${String(arr.length).padStart(2)} | B1=${pct(arr, (r) => r.blind_hit_top1).padStart(5)} B3=${pct(arr, (r) => r.blind_hit_top3).padStart(5)} | C1=${pct(arr, (r) => r.card_hit_top1).padStart(5)} C3=${pct(arr, (r) => r.card_hit_top3).padStart(5)}`);
}
const misses = ok.filter((r) => !r.card_hit_top3);
console.log(`\n--- MISSES (${misses.length}/${ok.length}) ---`);
for (const r of misses) {
  console.log(`  ${r.case_id} | ${r.diagnosis_class.padEnd(18)} | GT=${r.gt_detail} | Pred=${r.card_all} (${r.card_urg})`);
}
