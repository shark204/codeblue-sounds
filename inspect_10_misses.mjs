import fs from "fs";
import path from "path";

const ROOT = "F:\\codeblue-sounds\\v6_bench_cache";
const API_URL = "https://api.codebluebank.com/analyze-ecg";
const TARGETS = [
  "01197_C", "01806_C", "img_58_page_0", "02289_C",
  "02620_C", "08038_C", "11087_C", "13557_C", "18003_C"
];

function findFiles(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) findFiles(p, out);
    else out.push(p);
  }
  return out;
}

const allFiles = findFiles(ROOT);
for (const id of TARGETS) {
  const file = allFiles.find(f => f.toLowerCase().includes(id.toLowerCase()));
  if (!file) { console.log(`\n[${id}] FILE NOT FOUND`); continue; }

  const buf = fs.readFileSync(file);
  const ext = path.extname(file).toLowerCase();
  const mime = ext === ".png" ? "image/png" : "image/jpeg";
  const fd = new FormData();
  fd.append("file", new Blob([buf], { type: mime }), path.basename(file));

  const res = await fetch(API_URL, { method: "POST", body: fd });
  if (!res.ok) {
    console.log(`\n=== ${id} HTTP ${res.status}: ${(await res.text()).slice(0, 150)}`);
    continue;
  }
  const j = await res.json();

  const m = j.measurements || {};
  const ai = j.ai_intervals || {};
  const v4qt = j.v4_specialists?.qt || {};
  const v4rc = j.v4_specialists?.rhythm_conduction?.fired || [];
  const v4st = j.v4_specialists?.stemi_nstemi?.fired || [];
  const v5cv = j.v5_chamber_voltage?.fired || [];
  const v5re = j.v5_rare_er?.fired || [];

  console.log(`\n=== ${id} (${path.basename(file)}) ===`);
  console.log(`  axis: hdr=${m.axis_deg ?? "null"} | ai=${ai.axis_deg ?? "null"}`);
  console.log(`  ai_iv: hr=${ai.hr_bpm} pr=${ai.pr_ms} qrs=${ai.qrs_ms} qt=${ai.qt_ms} qtc=${ai.qtc_ms}`);
  console.log(`  v4_qt: rel=${v4qt.qtc_reliable} sig=${v4qt.qtc_sigma_ms} baz=${v4qt.qtc_bazett_ms} p480=${v4qt.p_long_qt_480} p500=${v4qt.p_long_qt_500} f480=${v4qt.long_qt_480_fired} f500=${v4qt.long_qt_500_fired}`);
  console.log(`  lead_rev: prob=${j.lead_reversal_prob} alert=${j.lead_reversal_alert}`);
  console.log(`  fired: rc=[${v4rc}] st=[${v4st}] cv=[${v5cv}] re=[${v5re}]`);
}
