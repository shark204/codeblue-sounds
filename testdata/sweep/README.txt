clean20 - 20 clean digital 12-lead ECG prints
=============================================

These are the clean-image defence line for the structure gate (validate_ecg_image in
hf_ecg_space/modal_app.py). They are what catches a gate that got too strict: a patch can
look perfect on the phone photos and still reject every clean print, which is exactly what
v14 did (12/20 accepted, 7 prints newly rejected as non_ecg_no_trace_path).

They were NOT tracked in the GitHub repo, which is why they only ever showed up in one
person's measurements. They belong in the repo (testdata/sweep/) as a permanent row.

Source: synthetic 12-lead prints used as the local rig's sweep set (one per clinical
pattern). 725x358 to 900x477, JPEG.

Expected verdicts
-----------------
19 of 20 must be accepted. The one that must be REJECTED is
18_pericarditis_tamponade_img01.jpg (non_ecg_blocky_or_qr_image) - and it is rejected by
origin/main too, before any of this work, so it is the baseline, not a regression. Do not
"fix" it.

Measured (offline harness, no Modal needed)
------------------------------------------
set        origin/main   v14    v15
clean20      19/20     12/20   19/20
phone40      37/40     40/40   40/40
records14    14/14     14/14   14/14
clean_var    38/40     27/40   38/40
negatives     0/14      0/14    0/14

clean_var = these same 20 prints at 0.6 scale q70 and 0.85 scale q85 (40 files), to catch a
threshold that only holds at full resolution.

Reproducing
-----------
    cd /downloads/ecg-rig
    ./gate-suite.sh                          # working tree
    ./gate-suite.sh --patch <patch>           # any patch on top of origin/main
    ./gate-suite.sh --ref <sha> --only clean20

Per-image verdicts for the last run are in suite-out/clean20.tsv; manifest.tsv here lists
size, sha256 prefix and the v15 verdict for each file.
