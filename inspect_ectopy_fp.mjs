import fs from "fs";
import path from "path";

const API_URL = "https://api.codebluebank.com/analyze-ecg";
const ROOT = "F:\\codeblue-sounds\\v6_bench_cache";
const TARGETS = ["Normal-162", "Normal-178", "MI-43", "06176_C"];

function findFiles(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) findFiles(p, out);
    else out.push(p);
  }
  return out;
}

const files = findFiles(ROOT);
for (const t of TARGETS) {
  const f = files.find(x => path.parse(x).name.toLowerCase() === t.toLowerCase())
    || files.find(x => x.toLowerCase().includes(t.toLowerCase()));
  if (!f) continue;
  const buf = fs.readFileSync(f);
  const fd = new FormData();
  fd.append("file", new Blob([buf], { type: "image/jpeg" }), path.basename(f));
  const res = await fetch(API_URL, { method: "POST", body: fd, signal: AbortSignal.timeout(90000) });
  const j = await res.json();

  const wf = j.waveform || j.waveform_measurements || j.waveform_analysis || {};
  const v4r = j.v4_specialists?.rhythm || {};
  const v4s = j.v4_specialists?.stemi || {};
  console.log(`\n=== ${t} ===`);
  console.log(`  top keys with wf: ${Object.keys(j).filter(k => k.includes("wave") || k.includes("ectopy") || k.includes("arrhy")).join(", ")}`);
  console.log(`  v4.rhythm: fired=[${v4r.fired_v4_rhythm}] | PVC=${v4r.probs_v4_rhythm?.PVC_ECTOPY} | PURE_NSR=${v4r.probs_v4_rhythm?.PURE_NSR}`);
  console.log(`  v4.stemi: fired=[${v4s.fired_v4_stemi}] | PURE_NSR=${v4s.probs_v4_stemi?.PURE_NSR}`);
  console.log(`  wf.ectopy: pattern=${wf.ectopy_pattern} wide=${wf.premature_beats_wide} arrhy_q=${JSON.stringify(wf.arrhythmia_quality)}`);
  console.log(`  root.ectopy: pattern=${j.ectopy_pattern} wide=${j.premature_beats_wide}`);
}
