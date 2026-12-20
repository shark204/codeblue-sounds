import fs from "fs";
import path from "path";

const SITE_URL = "https://ecg.codebluebank.com";
const API_URL = "https://api.codebluebank.com";
const CACHE_DIR = "F:\\codeblue-sounds\\v6_bench_cache";
const RES_DIR = path.join(CACHE_DIR, "real167_1280");
const RAW_DIR = path.join(CACHE_DIR, "real167");
const BLOCK1_CSV = path.join(CACHE_DIR, "block1_50_v6.csv");
const OUT_CSV = path.join(CACHE_DIR, "full_167_v6.csv");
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

function walkFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walkFiles(p, out);
    else out.push(p);
  }
  return out;
}
const rawFiles = walkFiles(RAW_DIR);
const rawByBase = new Map(rawFiles.map((f) => [path.parse(f).name.toLowerCase(), f]));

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
  ["PAC_ECTOPY", (d) => "PAC" in d && !("AFIB" in d), ["PAC_ECTOPY","PAC","SUPRAVENTRICULAR_ECTOPY","ATRIAL_ECTOPY"], ["palpitations"]],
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

function classifySsmch(lbl) {
  const s = (lbl || "").toLowerCase();
  // Check abnormal / MI / history BEFORE normal (because "abnormal" contains "normal"!)
  if (s.includes("history") || s.includes("pmi") || s.includes("old mi")) {
    return ["HISTORY_OF_MI", ["OLD_MI","OLD_MI_WIDE","STEMI","ANTERIOR_SEPTAL_MI","INFERIOR_POSTERIOR_MI","NSTEMI_ISCHEMIA","PRINTED_INFARCTION","ANY_ABNORMAL"], ["chest_pain"]];
  }
  if (s.includes("myocardial") || s.includes("stemi") || /\bmi\b/.test(s)) {
    return ["HOSP_MI_ACS", ["STEMI","ANTERIOR_SEPTAL_MI","INFERIOR_POSTERIOR_MI","LATERAL_MI","POSTERIOR_STEMI","NSTEMI_ISCHEMIA","WELLENS_SYNDROME","OLD_MI","PRINTED_INFARCTION","PRINTED_ISCHEMIA","PRINTED_ST_T_ABNORMALITY"], ["chest_pain"]];
  }
  if (s.includes("abnormal") || s.includes("arrhyth") || /\bhb\b/.test(s)) {
    return ["HOSP_ABNORMAL_HB", ["ANY_ABNORMAL"], ["palpitations"]];
  }
  if (/\bnormal\b/.test(s)) return ["NORMAL_PURE", ["NORMAL_SINUS_RHYTHM"], []];
  return ["OTHER_ABNORMAL", ["ANY_ABNORMAL"], []];
}

const m167 = parseCSV(fs.readFileSync(path.join(DRIVE_DIR, "manifest.csv"), "utf8"));
const queue = [];
for (const row of m167) {
  const fname = row.filename || "";
  const ds = (row.dataset || "").toLowerCase();
  const lbl = row.label_or_superclass || "";
  const isCam = ds.includes("rasu22") || fname.toLowerCase().includes("ptbxl_phone") || ds.includes("pm-ecg") || fname.toLowerCase().includes("pm_ecg");
  const block = isCam ? "REAL_CAMERA_PHOTO" : "SSMCH_HOSPITAL_SCAN";
  const base = path.parse(fname).name;
  let imgPath = path.join(RES_DIR, base + ".jpg");
  if (!fs.existsSync(imgPath)) imgPath = rawByBase.get(base.toLowerCase()) || imgPath;

  let cls, exp, cards, gt;
  if (isCam) {
    const mId = lbl.match(/ecg_id=(\d+)/i) || lbl.match(/LPAE_(\d+)/) || fname.match(/(\d{4,5})_C/);
    const eid = mId ? Number(mId[1]) : null;
    if (eid && ptbById.has(eid)) {
      const sc = ptbById.get(eid);
      [cls, exp, cards] = classifyScp(sc);
      gt = Object.entries(sc).map(([k, v]) => `${k}:${Math.trunc(v)}`).join(",");
    } else {
      cls = "REAL_PHOTO_UNMAPPED"; exp = ["ANY_ABNORMAL","NORMAL_SINUS_RHYTHM"]; cards = []; gt = lbl.slice(0, 80);
    }
  } else {
    [cls, exp, cards] = classifySsmch(lbl);
    gt = lbl.slice(0, 80);
  }
  const case_id = isCam ? `CAM_${base}` : `HOSP_${base}`;
  queue.push({ case_id, block, cls, imgPath, exp, cards, gt, isNormal: cls === "NORMAL_PURE" });
}
const queueById = new Map(queue.map((q) => [q.case_id, q]));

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
  if (exp.includes("ANY_ABNORMAL")) return top.some((c) => c && c !== "NORMAL_SINUS_RHYTHM");
  for (const c of top) {
    if (exp.includes(c)) return true;
    for (const e of exp) if (e.length >= 4 && (c.includes(e) || e.includes(c))) return true;
  }
  return false;
}

const csvEsc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
const COLS = ["case_id","block","diagnosis_class","is_normal","gt_detail","blind_top1","blind_all","blind_urg","blind_hit_top1","blind_hit_top3","card_top1","card_all","card_urg","card_hit_top1","card_hit_top3","card_helped","card_hurt","adv_false_critical","latency_s","status"];

let results = [];
const doneIds = new Set();
const loadExisting = (p, defaultBlock) => {
  if (!fs.existsSync(p)) return;
  for (const r of parseCSV(fs.readFileSync(p, "utf8"))) {
    if (r.status === "OK" && !doneIds.has(r.case_id)) {
      doneIds.add(r.case_id);
      const q = queueById.get(r.case_id);
      const bc = (r.blind_all || "").split("|").filter(Boolean);
      const cc = (r.card_all || "").split("|").filter(Boolean);
      const cls = q ? q.cls : r.diagnosis_class;
      const isNorm = q ? q.isNormal : (r.is_normal === "true");
      const bt1 = q ? isHit(bc, q.exp, 1) : (r.blind_hit_top1 === "true");
      const bt3 = q ? isHit(bc, q.exp, 3) : (r.blind_hit_top3 === "true");
      const ct1 = q ? isHit(cc, q.exp, 1) : (r.card_hit_top1 === "true");
      const ct3 = q ? isHit(cc, q.exp, 3) : (r.card_hit_top3 === "true");
      results.push({
        ...r,
        block: q ? q.block : (r.block || defaultBlock),
        diagnosis_class: cls,
        is_normal: isNorm,
        blind_hit_top1: bt1,
        blind_hit_top3: bt3,
        card_hit_top1: ct1,
        card_hit_top3: ct3,
        card_helped: (!bt1 && ct1) || (!bt3 && ct3),
        card_hurt: bt3 && !ct3,
        adv_false_critical: isNorm && (r.adv_false_critical === "true"),
        latency_s: Number(r.latency_s),
      });
    }
  }
};
loadExisting(OUT_CSV, "SSMCH_HOSPITAL_SCAN");
loadExisting(BLOCK1_CSV, "REAL_CAMERA_PHOTO");

const saveCsv = () => {
  const lines = [COLS.join(","), ...results.map((r) => COLS.map((c) => csvEsc(r[c])).join(","))];
  fs.writeFileSync(OUT_CSV, "\uFEFF" + lines.join("\n"), "utf8");
};
saveCsv();

const hResp = await fetch(`${API_URL}/health`, { signal: AbortSignal.timeout(15000) });
const hJson = await hResp.json();
console.log("Backend /health OK | v4_specialists:", JSON.stringify(hJson.v4_specialists_ready));

const pending = queue.filter((x) => !doneIds.has(x.case_id));
console.log(`Total 167 Manifest: ${queue.length} | Already done (re-scored): ${doneIds.size} | Pending: ${pending.length}\n`);

for (let i = 0; i < pending.length; i++) {
  const item = pending[i];
  try {
    const bytes = fs.readFileSync(item.imgPath);
    const ext = path.extname(item.imgPath).toLowerCase();
    const mime = ext === ".png" ? "image/png" : "image/jpeg";
    const fd = new FormData();
    fd.append("file", new Blob([bytes], { type: mime }), path.basename(item.imgPath));
    const t0 = Date.now();
    const r1 = await fetch(`${API_URL}/analyze-ecg`, { method: "POST", body: fd, signal: AbortSignal.timeout(90000) });
    const lat = Number(((Date.now() - t0) / 1000).toFixed(2));
    if (!r1.ok) throw new Error(`AI HTTP ${r1.status}`);
    const slim = stripHeavy(await r1.json());

    const recompute = async (cards) => {
      const cdict = Object.fromEntries(cards.map((t) => [CARD_MAP[t] || t, true]));
      const r2 = await fetch(`${SITE_URL}/api/ecg-recompute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ modalData: slim, cards: cdict, cardMode: "scoped" }),
        signal: AbortSignal.timeout(30000),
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
      case_id: item.case_id, block: item.block, diagnosis_class: item.cls, is_normal: item.isNormal, gt_detail: item.gt,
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
    console.log(`[${String(i + 1).padStart(3, "0")}/${pending.length}] ${ct3 ? "PASS" : "MISS"} | ${item.cls.padEnd(18)} | Blind:${rowRes.blind_top1.padEnd(20)} -> +Card:${rowRes.card_top1.padEnd(20)} (${cu.padEnd(8)}) | ${lat}s`);
  } catch (e) {
    results.push({ case_id: item.case_id, block: item.block, diagnosis_class: item.cls, status: `ERR: ${e.message}` });
    console.log(`[${String(i + 1).padStart(3, "0")}/${pending.length}] ERR  | ${item.case_id} -> ${e.message}`);
  }
  if ((i + 1) % 5 === 0 || i === pending.length - 1) saveCsv();
}

const ok = results.filter((r) => r.status === "OK");
const pct = (arr, fn) => `${((arr.filter(fn).length / Math.max(1, arr.length)) * 100).toFixed(1)}%`;
const med = (arr) => { const s = [...arr].sort((a,b)=>a-b); return s[Math.floor(s.length/2)] ?? 0; };

console.log("\n================ v6 FULL 167 REAL-WORLD BENCHMARK ================");
console.log(`Valid OK: ${ok.length}/${results.length} | Median Latency: ${med(ok.map(r=>r.latency_s))}s`);
console.log(`OVERALL   | Blind T1=${pct(ok,r=>r.blind_hit_top1)} T3=${pct(ok,r=>r.blind_hit_top3)} | +Card T1=${pct(ok,r=>r.card_hit_top1)} T3=${pct(ok,r=>r.card_hit_top3)} | Helped=${ok.filter(r=>r.card_helped).length} Hurt=${ok.filter(r=>r.card_hurt).length}`);

for (const blk of ["REAL_CAMERA_PHOTO", "SSMCH_HOSPITAL_SCAN"]) {
  const sub = ok.filter(r => r.block === blk);
  if (!sub.length) continue;
  const norms = sub.filter(r => r.is_normal);
  console.log(`${blk.padEnd(20)} (N=${String(sub.length).padStart(3)}) | B1=${pct(sub,r=>r.blind_hit_top1)} B3=${pct(sub,r=>r.blind_hit_top3)} | C1=${pct(sub,r=>r.card_hit_top1)} C3=${pct(sub,r=>r.card_hit_top3)} | NormSpec=${pct(norms,r=>r.blind_hit_top1)} FalseCRIT=${norms.filter(r=>r.adv_false_critical).length}/${norms.length}`);
}

console.log("\n--- PER-DIAGNOSIS ---");
const classes = [...new Set(ok.map(r => r.diagnosis_class))].sort();
for (const c of classes) {
  const sub = ok.filter(r => r.diagnosis_class === c);
  console.log(`${c.padEnd(20)} N=${String(sub.length).padStart(3)} | B1=${pct(sub,r=>r.blind_hit_top1).padStart(6)} B3=${pct(sub,r=>r.blind_hit_top3).padStart(6)} | C1=${pct(sub,r=>r.card_hit_top1).padStart(6)} C3=${pct(sub,r=>r.card_hit_top3).padStart(6)}`);
}

const misses = ok.filter(r => !r.card_hit_top3);
console.log(`\n--- MISSES (${misses.length}/${ok.length}) ---`);
for (const m of misses) console.log(`  ${m.case_id} | ${m.diagnosis_class.padEnd(18)} | GT=${m.gt_detail} | Pred=${m.card_all} (${m.card_urg})`);
