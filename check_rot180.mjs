import fs from "fs";
import path from "path";

const ROOT = "F:\\codeblue-sounds\\v6_bench_cache";
const API_URL = "https://api.codebluebank.com/analyze-ecg";
const TARGETS = ["01806_C", "06176_C", "img_58_page_0"];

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
  const buf = fs.readFileSync(file);
  const fd = new FormData();
  fd.append("file", new Blob([buf], { type: "image/jpeg" }), path.basename(file));
  const res = await fetch(API_URL, { method: "POST", body: fd });
  const j = await res.json();
  console.log(id, {
    auto_rotated_180: j.auto_rotated_180,
    auto_dewarped: j.auto_dewarped,
    invalid_ecg_image: j.invalid_ecg_image,
    invalid_reason: j.invalid_reason,
    lead_reversal_prob: j.lead_reversal_prob,
    ocr_header_snippet: (j.ocr_text || j.raw_header_text || "").slice(0, 120),
  });
}
