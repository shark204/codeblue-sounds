import ast, glob, io, json, os, re, shutil, sys, time, zipfile
from datetime import datetime, timezone
import pandas as pd
import requests
from PIL import Image, ImageOps

SITE_URL = "https://ecg.codebluebank.com"
API_URL = "https://api.codebluebank.com"
MAX_IMAGE_EDGE = 1280

CACHE_DIR = r"F:\codeblue-sounds\v6_bench_cache"
EXTRACT_DIR = os.path.join(CACHE_DIR, "real167")
OUT_CSV = os.path.join(CACHE_DIR, "block1_50_v6.csv")
os.makedirs(CACHE_DIR, exist_ok=True)

# 1) Health check
rh = requests.get(f"{API_URL}/health", timeout=25)
rh.raise_for_status()
h = rh.json()
print("Backend /health OK | v4_specialists:", h.get("v4_specialists_ready"))

# 2) Locate real167 folder on G:
drive_candidates = [
    r"G:\My Drive\ECG test images 2026-12-09",
    r"G:\ملفاتي\ECG test images 2026-12-09",
]
REAL167_DIR = next((p for p in drive_candidates if os.path.isdir(p)), None)
if not REAL167_DIR:
    raise FileNotFoundError("مش لاقي فولدر 'ECG test images 2026-12-09' على G:")
manifest_path = os.path.join(REAL167_DIR, "manifest.csv")

# Extract zip parts once
if not (os.path.isdir(EXTRACT_DIR) and len(glob.glob(os.path.join(EXTRACT_DIR, "**", "*"), recursive=True)) > 150):
    parts = sorted(glob.glob(os.path.join(REAL167_DIR, "ecg_test_images_unique_167.zip.part-*")))
    print(f"Extracting {len(parts)} zip parts to {EXTRACT_DIR} ...")
    combined = os.path.join(CACHE_DIR, "cb_real_167.zip")
    with open(combined, "wb") as out_f:
        for p in parts:
            with open(p, "rb") as in_f:
                shutil.copyfileobj(in_f, out_f)
    os.makedirs(EXTRACT_DIR, exist_ok=True)
    with zipfile.ZipFile(combined, "r") as zf:
        zf.extractall(EXTRACT_DIR)

# 3) Load PTB-XL metadata
ptb_meta = os.path.join(CACHE_DIR, "ptbxl_database.csv")
if not os.path.exists(ptb_meta):
    print("Downloading ptbxl_database.csv (~3 MB)...")
    r = requests.get("https://physionet.org/files/ptb-xl/1.0.3/ptbxl_database.csv", timeout=60)
    r.raise_for_status()
    open(ptb_meta, "wb").write(r.content)

df_ptb = pd.read_csv(ptb_meta)
df_ptb["scp_dict"] = df_ptb["scp_codes"].apply(ast.literal_eval)
ptb_by_id = df_ptb.set_index("ecg_id").to_dict(orient="index")

SCP_RULES = [
    ("ANTERIOR_STEMI", lambda d: any(k in d and d[k] >= 80 for k in ("AMI", "ASMI", "ALMI")) and "CLBBB" not in d,
     {"STEMI", "ANTERIOR_SEPTAL_MI", "STEMI_ANTERIOR", "OLD_MI"}, ["chest_pain"]),
    ("INFERIOR_STEMI", lambda d: any(k in d and d[k] >= 80 for k in ("IMI", "ILMI", "IPMI")) and "CLBBB" not in d,
     {"STEMI", "INFERIOR_POSTERIOR_MI", "STEMI_INFERIOR", "OLD_MI"}, ["chest_pain"]),
    ("LATERAL_MI", lambda d: any(k in d and d[k] >= 80 for k in ("LMI",)) and "CLBBB" not in d,
     {"STEMI", "LATERAL_MI", "NSTEMI_ISCHEMIA", "OLD_MI"}, ["chest_pain"]),
    ("POSTERIOR_MI", lambda d: any(k in d and d[k] >= 50 for k in ("PMI", "IPLMI")),
     {"STEMI", "INFERIOR_POSTERIOR_MI", "POSTERIOR_MI", "NSTEMI_ISCHEMIA"}, ["chest_pain"]),
    ("NSTEMI_ISCHEMIA", lambda d: any(k in d and d[k] >= 80 for k in ("ISC_", "ISCAL", "ISCAN", "ISCIN", "ISCLA", "ISCAS", "STD_", "NST_")) and not any(k in d for k in ("AMI", "IMI", "ASMI", "ALMI")),
     {"NSTEMI_ISCHEMIA", "WELLENS_SYNDROME", "ST_DEPRESSION", "T_WAVE_INVERSION", "STEMI"}, ["chest_pain"]),
    ("AFIB", lambda d: "AFIB" in d, {"ATRIAL_FIBRILLATION", "AFIB"}, ["palpitations"]),
    ("AFLUTTER", lambda d: "AFLT" in d, {"ATRIAL_FLUTTER", "AFLUTTER", "ATRIAL_FIBRILLATION"}, ["palpitations"]),
    ("SVT", lambda d: any(k in d for k in ("SVTAC", "PSVT")), {"SVT_NARROW", "SVT_TACHYCARDIA", "SVT", "SINUS_TACHYCARDIA"}, ["palpitations"]),
    ("SINUS_TACHYCARDIA", lambda d: "STACH" in d and "AFIB" not in d and "AFLT" not in d, {"SINUS_TACHYCARDIA", "SVT_TACHYCARDIA"}, ["palpitations"]),
    ("SINUS_BRADYCARDIA", lambda d: "SBRAD" in d and "3AVB" not in d and "2AVB" not in d, {"SINUS_BRADYCARDIA"}, ["syncope"]),
    ("PVC_ECTOPY", lambda d: "PVC" in d and "BIGU" not in d and "TRIGU" not in d, {"VENTRICULAR_ECTOPY", "PVC_ECTOPY", "PVC", "LONG_QT_OR_ECTOPY"}, ["palpitations"]),
    ("PAC_ECTOPY", lambda d: "PAC" in d and "AFIB" not in d, {"PAC_ECTOPY", "PAC", "SUPRAVENTRICULAR_ECTOPY"}, ["palpitations"]),
    ("BIGEMINY_TRIGEMINY", lambda d: "BIGU" in d or "TRIGU" in d, {"VENTRICULAR_ECTOPY", "BIGEMINY", "PVC_ECTOPY"}, ["palpitations"]),
    ("AV_BLOCK_1ST", lambda d: "1AVB" in d and "2AVB" not in d and "3AVB" not in d, {"FIRST_DEGREE_AV_BLOCK", "AV_BLOCK_1"}, ["syncope"]),
    ("AV_BLOCK_HIGH_GRADE", lambda d: "2AVB" in d or "3AVB" in d, {"HIGH_GRADE_AV_BLOCK", "SECOND_DEGREE_AV_BLOCK", "COMPLETE_HEART_BLOCK", "AV_BLOCK_3"}, ["syncope"]),
    ("CRBBB", lambda d: "CRBBB" in d, {"RBBB", "CRBBB"}, []),
    ("IRBBB", lambda d: "IRBBB" in d and "CRBBB" not in d, {"IRBBB", "RBBB"}, []),
    ("CLBBB", lambda d: "CLBBB" in d, {"LBBB", "CLBBB"}, ["chest_pain"]),
    ("ILBBB", lambda d: "ILBBB" in d and "CLBBB" not in d, {"ILBBB", "LBBB", "IVCD"}, []),
    ("LAFB", lambda d: "LAFB" in d and "CLBBB" not in d and "CRBBB" not in d, {"LAFB", "LAFB_LPFB"}, []),
    ("LPFB", lambda d: "LPFB" in d, {"LPFB", "LAFB_LPFB"}, []),
    ("IVCD", lambda d: "IVCD" in d and "CLBBB" not in d and "CRBBB" not in d, {"IVCD", "LBBB", "RBBB"}, []),
    ("WPW", lambda d: "WPW" in d, {"WPW_PATTERN", "WPW", "WPW_PREEXCITATION"}, ["palpitations"]),
    ("PACEMAKER", lambda d: "PACE" in d, {"PACEMAKER_RHYTHM", "PACEMAKER"}, ["has_pacemaker"]),
    ("LVH", lambda d: "LVH" in d and d["LVH"] >= 80 and "CLBBB" not in d, {"LVH", "LVH_RVH"}, []),
    ("RVH", lambda d: "RVH" in d and d["RVH"] >= 50, {"RVH", "LVH_RVH"}, []),
    ("LAE_RAE", lambda d: ("LAO/LAE" in d and d["LAO/LAE"] >= 50) or ("RAO/RAE" in d and d["RAO/RAE"] >= 50), {"LAE", "RAE", "ATRIAL_ENLARGEMENT", "LVH_RVH"}, []),
    ("LONG_QT", lambda d: "LNGQT" in d, {"LONG_QT", "LONG_QT_OR_ECTOPY"}, ["syncope"]),
    ("DIGOXIN_EFFECT", lambda d: "DIG" in d, {"DIGOXIN_EFFECT", "DIGOXIN_TOXICITY", "NSTEMI_ISCHEMIA"}, ["on_digoxin"]),
    ("NORMAL_PURE", lambda d: list(d.keys()) == ["NORM"] or (set(d.keys()) <= {"NORM", "SR"} and d.get("NORM", 0) >= 80), {"NORMAL_SINUS_RHYTHM"}, []),
]

def classify_scp(scp_dict):
    for cls_name, fn, exp_codes, cards in SCP_RULES:
        if fn(scp_dict):
            return cls_name, sorted(exp_codes), cards
    return "OTHER_ABNORMAL", ["ANY_ABNORMAL"], []

def find_file(root, rel_or_base):
    p1 = os.path.join(root, rel_or_base)
    if os.path.isfile(p1):
        return p1
    base = os.path.basename(rel_or_base)
    for r, _, fs in os.walk(root):
        if base in fs:
            return os.path.join(r, base)
    return None

m167 = pd.read_csv(manifest_path)
queue = []
for _, row in m167.iterrows():
    fname = str(row["filename"])
    ds = str(row["dataset"])
    lbl = str(row.get("label_or_superclass", ""))
    is_rasu = "rasu22" in ds.lower() or "ptbxl_phone" in fname.lower()
    is_pm = "pm-ecg" in ds.lower() or "pm_ecg" in fname.lower()
    if not (is_rasu or is_pm):
        continue
    local_p = find_file(EXTRACT_DIR, fname)
    m_id = re.search(r"ecg_id=(\d+)", lbl, re.I) or re.search(r"LPAE_(\d+)", lbl) or re.search(r"(\d{4,5})_C", fname)
    ecg_id = int(m_id.group(1)) if m_id else None
    if ecg_id and ecg_id in ptb_by_id:
        scp_d = ptb_by_id[ecg_id]["scp_dict"]
        cls_name, exp_codes, cards = classify_scp(scp_d)
        gt_detail = ",".join(f"{k}:{int(v)}" for k, v in scp_d.items())
    else:
        cls_name, exp_codes, cards = "REAL_PHOTO_UNMAPPED", ["ANY_ABNORMAL", "NORMAL_SINUS_RHYTHM"], []
        gt_detail = lbl[:80]
    queue.append({
        "case_id": f"CAM_{os.path.splitext(os.path.basename(fname))[0]}",
        "diagnosis_class": cls_name,
        "local_path": local_p,
        "expected_codes": exp_codes,
        "clinical_cards": cards,
        "gt_detail": gt_detail,
        "is_normal": (cls_name == "NORMAL_PURE"),
    })

print(f"Queued Block 1 REAL_CAMERA_PHOTO: {len(queue)} cases")

CARD_TOKEN_TO_KEY = {
    "chest_pain": "chest_pain_or_shock",
    "palpitations": "palpitations",
    "syncope": "syncope_or_family_scd",
    "has_pacemaker": "has_pacemaker",
    "on_digoxin": "dka_ckd_or_high_k",
}

def strip_heavy(obj):
    if isinstance(obj, dict):
        return {k: strip_heavy(v) for k, v in obj.items() if not (isinstance(v, str) and len(v) > 20000)}
    if isinstance(obj, list):
        return [strip_heavy(x) for x in obj]
    return obj

def extract_codes_and_urg(res):
    if not isinstance(res, dict) or "error" in res:
        return [], "ERROR"
    hd = res.get("hybrid_diagnosis") if isinstance(res.get("hybrid_diagnosis"), dict) else res
    diags = hd.get("primaryFindings") or hd.get("diagnoses") or hd.get("findings") or []
    codes = []
    for d in diags:
        if isinstance(d, dict):
            c = d.get("code") or d.get("id") or d.get("diagnosis_code") or ""
            if c: codes.append(str(c).upper())
        elif isinstance(d, str) and d:
            codes.append(d.upper())
    urg = str(hd.get("finalUrgency") or hd.get("urgency") or res.get("finalUrgency") or "UNKNOWN").upper()
    return codes, urg

def is_hit(pred_codes, expected_list, top_k=3):
    top = pred_codes[:top_k]
    if "ANY_ABNORMAL" in expected_list:
        return any(c != "NORMAL_SINUS_RHYTHM" for c in top)
    exp_set = set(expected_list)
    for c in top:
        if c in exp_set: return True
        for e in exp_set:
            if len(e) >= 4 and (e in c or c in e): return True
    return False

# Resume support
if os.path.isfile(OUT_CSV):
    df_done = pd.read_csv(OUT_CSV)
    df_done = df_done[df_done["status"] == "OK"].copy()
    done_ids = set(df_done["case_id"])
    results = df_done.to_dict(orient="records")
    print(f"Resuming: {len(results)} done")
else:
    done_ids, results = set(), []

pending = [x for x in queue if x["case_id"] not in done_ids]
print(f"Pending: {len(pending)} / {len(queue)}\n")

for i, item in enumerate(pending, 1):
    try:
        im = ImageOps.exif_transpose(Image.open(item["local_path"])).convert("RGB")
        if max(im.size) > MAX_IMAGE_EDGE:
            im.thumbnail((MAX_IMAGE_EDGE, MAX_IMAGE_EDGE), Image.LANCZOS)
        buf = io.BytesIO()
        im.save(buf, format="JPEG", quality=92)
        t0 = time.time()
        r1 = requests.post(f"{API_URL}/analyze-ecg", files={"file": (item["case_id"] + ".jpg", buf.getvalue(), "image/jpeg")}, timeout=90)
        lat = round(time.time() - t0, 2)
        if r1.status_code != 200:
            raise RuntimeError(f"AI HTTP {r1.status_code}")
        slim = strip_heavy(r1.json())

        def recompute(cards):
            cdict = {CARD_TOKEN_TO_KEY.get(t, t): True for t in cards}
            r2 = requests.post(f"{SITE_URL}/api/ecg-recompute", json={"modalData": slim, "cards": cdict, "cardMode": "scoped"}, timeout=30)
            return r2.json() if r2.status_code == 200 else {"error": f"HTTP {r2.status_code}"}

        blind = recompute([])
        with_card = recompute(item["clinical_cards"]) if item["clinical_cards"] else blind
        adv_cp = recompute(["chest_pain"]) if not item["clinical_cards"] else None

        bc, bu = extract_codes_and_urg(blind)
        cc, cu = extract_codes_and_urg(with_card)
        _, au = extract_codes_and_urg(adv_cp) if adv_cp else ([], "")

        bt1, bt3 = is_hit(bc, item["expected_codes"], 1), is_hit(bc, item["expected_codes"], 3)
        ct1, ct3 = is_hit(cc, item["expected_codes"], 1), is_hit(cc, item["expected_codes"], 3)
        row_res = {
            "case_id": item["case_id"], "diagnosis_class": item["diagnosis_class"],
            "is_normal": item["is_normal"], "gt_detail": item["gt_detail"],
            "blind_top1": bc[0] if bc else "NONE", "blind_all": "|".join(bc[:5]), "blind_urg": bu,
            "blind_hit_top1": bt1, "blind_hit_top3": bt3,
            "card_top1": cc[0] if cc else "NONE", "card_all": "|".join(cc[:5]), "card_urg": cu,
            "card_hit_top1": ct1, "card_hit_top3": ct3,
            "card_helped": (not bt1 and ct1) or (not bt3 and ct3),
            "card_hurt": (bt3 and not ct3),
            "adv_false_critical": bool(item["is_normal"] and au == "CRITICAL"),
            "latency_s": lat, "status": "OK",
        }
        sym = "PASS" if ct3 else "MISS"
        print(f"[{i:02d}/{len(pending):02d}] {sym} | {item['diagnosis_class']:18s} | Blind:{row_res['blind_top1']:20s} -> +Card:{row_res['card_top1']:20s} ({cu:8s}) | {lat}s", flush=True)
    except Exception as e:
        row_res = {"case_id": item["case_id"], "diagnosis_class": item["diagnosis_class"], "status": f"ERR: {e}"}
        print(f"[{i:02d}/{len(pending):02d}] ERR  | {item['case_id']} -> {e}", flush=True)
    results.append(row_res)
    if i % 5 == 0 or i == len(pending):
        pd.DataFrame(results).to_csv(OUT_CSV, index=False, encoding="utf-8-sig")

df = pd.DataFrame(results)
ok = df[df["status"] == "OK"]
print("\n================ v6 BLOCK 1 (50 REAL CAMERA PHOTOS) ================")
print(f"Valid OK: {len(ok)}/{len(df)} | Median Latency: {ok['latency_s'].median():.2f}s")
print(f"Blind Top-1: {ok['blind_hit_top1'].mean()*100:.1f}% (was 48.0%) | Blind Top-3: {ok['blind_hit_top3'].mean()*100:.1f}% (was 70.0%)")
print(f"+Card Top-1: {ok['card_hit_top1'].mean()*100:.1f}% (was 66.0%) | +Card Top-3: {ok['card_hit_top3'].mean()*100:.1f}% (was 82.0%)")
print(f"Card Helped: {int(ok['card_helped'].sum())} | Card Hurt: {int(ok['card_hurt'].sum())}")
norm = ok[ok["is_normal"] == True]
if len(norm):
    print(f"NORMAL_PURE (n={len(norm)}): Blind Spec={norm['blind_hit_top1'].mean()*100:.1f}% (was 50.0%) | Adv ChestPain False CRIT={int(norm['adv_false_critical'].sum())}/{len(norm)}")

print("\n--- PER-DIAGNOSIS ---")
g = ok.groupby("diagnosis_class").agg(
    N=("case_id", "count"),
    B1=("blind_hit_top1", lambda s: f"{s.mean()*100:.0f}%"),
    B3=("blind_hit_top3", lambda s: f"{s.mean()*100:.0f}%"),
    C1=("card_hit_top1", lambda s: f"{s.mean()*100:.0f}%"),
    C3=("card_hit_top3", lambda s: f"{s.mean()*100:.0f}%"),
)
print(g.to_string())

misses = ok[ok["card_hit_top3"] == False]
print(f"\n--- MISSES ({len(misses)}/{len(ok)}) ---")
for _, r in misses.iterrows():
    print(f"  {r['case_id']} | {r['diagnosis_class']:18s} | GT={r['gt_detail']} | Pred={r['card_all']} ({r['card_urg']})")
