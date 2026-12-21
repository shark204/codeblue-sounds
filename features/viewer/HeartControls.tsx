'use client';

import { useAtlasLocale } from "@/lib/atlasI18n";
import { HeartPulse, Minimize2, Pause, Play, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { useBreathStore } from "@/stores/breathStore";
import { useHeartStore } from "@/stores/heartStore";
import { useSceneStore } from "@/stores/sceneStore";

import { EcgStrip, HEART_TRACE } from "./EcgStrip";
import { LivePhonoSyncBar, pushPhonoEvent } from "./LivePhonoSyncBar";
import { OsceAuscultationModal } from "./OsceAuscultationModal";
import {
  playDub,
  playExtra,
  playLub,
  playMurmur,
  playVentricularFibrillationTick,
  primeHeartSound,
  startAsystoleTone,
  stopAsystoleTone,
} from "./heartSound";
import { OVERLAY_CHIP, OVERLAY_CHIP_ACTION } from "./overlayChrome";
import { RHYTHM_GROUPS, RHYTHMS, RhythmPlayer, rhythm } from "./rhythms";
import { breathNote } from "./sinusArrhythmia";
import type { SelectedSpotPayload } from "./SoundsSpecimenCanvas";

/**
 * Full Heartbeat & Auscultation (Heart Sounds) Panel (`HeartControls.tsx`).
 * Displays live ECG telemetry, S1/S2 & murmur audio toggle, clinical description,
 * and the complete interactive list of all 8 cardiac rhythms and murmurs.
 */

type HeartClinicalCard = {
  timingEn: string; timingAr: string;
  soundEn: string; soundAr: string;
  bestHeardEn: string; bestHeardAr: string;
  radiatesEn: string; radiatesAr: string;
  maneuversEn: string; maneuversAr: string;
  cluesEn: string; cluesAr: string;
  causesEn: string; causesAr: string;
};

const HEART_CLINICAL_INFO: Record<string, HeartClinicalCard> = {
  normal: {
    timingEn: "Regular S1 (systole onset) and S2 (end-systole); diastole longer than systole",
    timingAr: "S1 منتظم (بداية الـ systole) وS2 (نهاية الـ systole)، والـ diastole أطول من الـ systole",
    soundEn: "Crisp 'lub-dub', no murmurs, no extra sounds",
    soundAr: "صوت 'lub-dub' واضح، من غير murmurs أو extra sounds",
    bestHeardEn: "S1 loudest at Apex (5th LICS); S2 loudest at Base (2nd RICS & LICS)",
    bestHeardAr: "S1 أوضح عند الـ Apex (5th LICS)؛ وS2 أوضح عند الـ Base (2nd RICS & LICS)",
    radiatesEn: "None (no abnormal radiation)",
    radiatesAr: "مفيش radiation غير طبيعي",
    maneuversEn: "Physiological S2 splitting (A2–P2) widens on deep inspiration at Pulmonic area",
    maneuversAr: "الـ physiological S2 splitting بيزيد مع الـ deep inspiration عند الـ Pulmonic area",
    cluesEn: "HR 60–100 bpm, upright P before every QRS, PR 120–200 ms, narrow QRS",
    cluesAr: "HR 60–100 bpm، موجة P قبل كل QRS، PR 120–200 ms، وnarrow QRS",
    causesEn: "Normal physiological cardiac conduction",
    causesAr: "توصيل كهربي طبيعي للقلب",
  },
  aortic_stenosis: {
    timingEn: "Mid-systolic, crescendo–decrescendo (diamond). The later it peaks, the more severe",
    timingAr: "Mid-systolic، crescendo–decrescendo (diamond). كل ما الـ peak يتأخر كل ما الحالة أشد",
    soundEn: "Harsh, medium pitch",
    soundAr: "Harsh، medium pitch",
    bestHeardEn: "Aortic area, 2nd right intercostal space",
    bestHeardAr: "Aortic area، 2nd right ICS",
    radiatesEn: "Carotid arteries",
    radiatesAr: "Carotid arteries (أحياناً للـ Apex في كبار السن — Gallavardin)",
    maneuversEn: "Louder with squatting or leg raise; softer with Valsalva, standing and handgrip",
    maneuversAr: "أعلى مع Squatting أو leg raise؛ أقل مع Valsalva والوقوف والـ handgrip",
    cluesEn: "Ejection click (bicuspid valve), soft A2, S4, slow-rising weak pulse (pulsus parvus et tardus); angina, syncope and heart failure on exertion",
    cluesAr: "Ejection click (في bicuspid valve)، soft A2، S4، نبض ضعيف بطيء (pulsus parvus et tardus)؛ angina وsyncope وHF مع المجهود",
    causesEn: "Age-related calcification, bicuspid aortic valve, rheumatic heart disease",
    causesAr: "Age-related calcification، bicuspid aortic valve، rheumatic heart disease",
  },
  mitral_regurgitation: {
    timingEn: "Holosystolic (pansystolic), plateau-shaped from S1 through S2",
    timingAr: "Holosystolic (pansystolic)، ثابت الشدة من S1 لحد S2",
    soundEn: "High-pitched, blowing",
    soundAr: "High-pitched، blowing",
    bestHeardEn: "Mitral area (Apex), 5th left intercostal space, midclavicular line",
    bestHeardAr: "Mitral area (Apex)، 5th left ICS على الـ MCL",
    radiatesEn: "Left axilla and left infrascapular area",
    radiatesAr: "Left axilla وأسفل الـ left scapula",
    maneuversEn: "Louder with handgrip, squatting, and left lateral decubitus; softer with standing or Valsalva",
    maneuversAr: "أعلى مع Handgrip وSquatting وLeft lateral decubitus؛ أقل مع الوقوف أو Valsalva",
    cluesEn: "Soft S1, laterally displaced hyperdynamic apex, S3 in severe MR; dyspnea and orthopnea",
    cluesAr: "Soft S1، displaced hyperdynamic apex، ووجود S3 علامة Severe MR؛ dyspnea وorthopnea",
    causesEn: "Mitral valve prolapse, ischemic papillary muscle dysfunction, LV dilation, rheumatic disease, endocarditis",
    causesAr: "MVP، ischemic papillary muscle dysfunction، LV dilation، rheumatic heart disease، endocarditis",
  },
  aortic_regurgitation: {
    timingEn: "Early diastolic, decrescendo immediately after A2",
    timingAr: "Early diastolic، decrescendo مباشرة بعد A2",
    soundEn: "Soft, high-pitched, blowing",
    soundAr: "Soft، high-pitched، blowing",
    bestHeardEn: "Erb's point (3rd left ICS) and Aortic area (2nd right ICS)",
    bestHeardAr: "Erb's point (3rd left ICS) وAortic area (2nd right ICS)",
    radiatesEn: "Downward along the left sternal border",
    radiatesAr: "لتحت على طول الـ left sternal border",
    maneuversEn: "Louder sitting upright, leaning forward in full expiration, and with handgrip",
    maneuversAr: "أوضح والمريض قاعد ومايل لقدام في نهاية الـ expiration، وبتعلى مع الـ handgrip",
    cluesEn: "Wide pulse pressure, bounding water-hammer pulse, head bobbing (de Musset), Austin Flint rumble at apex",
    cluesAr: "Wide pulse pressure، water-hammer pulse، de Musset sign، وAustin Flint rumble عند الـ Apex",
    causesEn: "Aortic root dilation or dissection, bicuspid valve, infective endocarditis, rheumatic disease",
    causesAr: "Aortic root dilation أو dissection، bicuspid valve، endocarditis، rheumatic heart disease",
  },
  mitral_stenosis: {
    timingEn: "Mid-diastolic, opening snap followed by a rumbling murmur with presystolic accentuation",
    timingAr: "Mid-diastolic، Opening Snap يتبعها rumble مع presystolic accentuation",
    soundEn: "Low-pitched, rumbling (heard with the Bell)",
    soundAr: "Low-pitched، rumbling (بالـ Bell فقط)",
    bestHeardEn: "Mitral area (Apex), 5th left ICS, midclavicular line",
    bestHeardAr: "Mitral area (Apex)، 5th left ICS، MCL",
    radiatesEn: "None (localized to a coin-sized spot at the apex)",
    radiatesAr: "مفيش radiation (localized في نقطة صغيرة عند الـ Apex)",
    maneuversEn: "Louder in left lateral decubitus, full expiration, and after brief exercise",
    maneuversAr: "أعلى في Left lateral decubitus مع expiration وبعد مجهود بسيط",
    cluesEn: "Loud snapping S1, Opening Snap (shorter S2–OS = more severe), malar flush, often AFib and hemoptysis",
    cluesAr: "Loud S1، Opening Snap (كل ما يقرب من S2 الحالة أشد)، malar flush، وغالباً AFib وhemoptysis",
    causesEn: "Rheumatic heart disease (most common), mitral annular calcification",
    causesAr: "Rheumatic heart disease (الأشهر)، mitral annular calcification",
  },
  third_heart_sound: {
    timingEn: "Early diastole, immediately after S2 ('Ken-tuc-ky' cadence)",
    timingAr: "Early diastole، بعد S2 مباشرة (إيقاع 'Ken-tuc-ky')",
    soundEn: "Low-pitched, dull thud (heard with the Bell)",
    soundAr: "Low-pitched، dull thud (بالـ Bell بلمسة خفيفة)",
    bestHeardEn: "Apex (LV S3) or lower left sternal border (RV S3)",
    bestHeardAr: "الـ Apex (LV S3) أو 4th LICS (RV S3)",
    radiatesEn: "None (localized; disappears with firm pressure)",
    radiatesAr: "مفيش radiation (وبيختفي لو ضغطت جامد)",
    maneuversEn: "Louder in left lateral decubitus + end-expiration (LV S3) or inspiration (RV S3)",
    maneuversAr: "أوضح في Left lateral decubitus مع expiration لـ LV S3، ومع inspiration لـ RV S3",
    cluesEn: "Raised JVP, displaced apex, bibasilar crackles, peripheral edema; physiologic in young adults <35 and pregnancy",
    cluesAr: "Raised JVP، displaced apex، bibasilar crackles، edema؛ وممكن يكون طبيعي تحت سن 35 أو في الحمل",
    causesEn: "HFrEF (systolic heart failure), volume overload, severe MR or AR, high-output states",
    causesAr: "HFrEF، volume overload، Severe MR أو AR، high-output states",
  },
  fourth_heart_sound: {
    timingEn: "Late diastole, just before S1 ('Ten-nes-see' cadence)",
    timingAr: "Late diastole، قبل S1 مباشرة (إيقاع 'Ten-nes-see')",
    soundEn: "Low-pitched, soft atrial gallop (heard with the Bell)",
    soundAr: "Low-pitched، atrial gallop (بالـ Bell بلمسة خفيفة)",
    bestHeardEn: "Apex (LV S4) or lower left sternal border (RV S4)",
    bestHeardAr: "الـ Apex (LV S4) أو 4th LICS (RV S4)",
    radiatesEn: "None (localized; disappears with firm pressure)",
    radiatesAr: "مفيش radiation (بيختفي بالضغط عكس split S1)",
    maneuversEn: "Louder in left lateral decubitus + end-expiration; absent in AFib (needs atrial kick)",
    maneuversAr: "أوضح في Left lateral decubitus مع expiration؛ ومستحيل يظهر في AFib",
    cluesEn: "Sustained heaving apex, LVH on ECG, stiff non-compliant ventricle",
    cluesAr: "Heaving apex، علامات LVH على الـ ECG، بطين متيبّس (stiff LV)",
    causesEn: "Chronic hypertension, aortic stenosis, HCM, ischemic heart disease, HFpEF",
    causesAr: "Hypertension، Aortic Stenosis، HCM، IHD، HFpEF",
  },
  atrial_fibrillation: {
    timingEn: "Irregularly irregular rhythm with no repeating pattern",
    timingAr: "Irregularly irregular من غير أي نمط ثابت",
    soundEn: "Variable S1 loudness from beat to beat; absent S4",
    soundAr: "تفاوت شدة S1 من ضربة للتانية، مع غياب S4",
    bestHeardEn: "Apex (count for a full 60 seconds)",
    bestHeardAr: "الـ Apex (تتعد دقيقة كاملة)",
    radiatesEn: "None (generalized rhythm finding)",
    radiatesAr: "مفيش radiation (علامة rhythm عامة)",
    maneuversEn: "Compare apical rate vs radial pulse simultaneously to detect Apical–Radial Pulse Deficit",
    maneuversAr: "قارن الـ apical rate مع الـ radial pulse في نفس اللحظة عشان تلقط الـ Pulse Deficit",
    cluesEn: "Absent P waves and irregular R-R on ECG; always check Apex with Bell for underlying MS",
    cluesAr: "غياب الـ P waves وirregular R-R على الـ ECG؛ وافحص الـ Apex بالـ Bell لاستبعاد MS",
    causesEn: "Hypertension, CAD, mitral valve disease, thyrotoxicosis, alcohol, heart failure",
    causesAr: "HTN، CAD، mitral valve disease، thyrotoxicosis، alcohol، HF",
  },
  atrial_flutter: {
    timingEn: "Regular rapid ventricular rhythm (typically ~150 bpm in 2:1 conduction)",
    timingAr: "Regular rapid rhythm (غالباً ~150 bpm في 2:1 conduction)",
    soundEn: "Rapid crisp S1/S2; steady cadence",
    soundAr: "S1/S2 سريعة وواضحة بإيقاع ثابت",
    bestHeardEn: "Apex and Erb's point (3rd left ICS)",
    bestHeardAr: "الـ Apex وErb's point (3rd left ICS)",
    radiatesEn: "None",
    radiatesAr: "مفيش radiation",
    maneuversEn: "Vagal maneuvers or Adenosine transiently increase AV block and unmask sawtooth flutter waves on ECG",
    maneuversAr: "الـ Vagal maneuvers أو Adenosine بيزودوا الـ AV block مؤقتاً ويظهروا الـ sawtooth waves على الـ ECG",
    cluesEn: "Sawtooth baseline (~300 bpm atrial rate) on inferior leads; rapid regular flutter waves in JVP",
    cluesAr: "Sawtooth flutter waves (~300 bpm) في الـ inferior leads مع موجات سريعة منتظمة في الـ JVP",
    causesEn: "COPD, heart failure, HTN, post-cardiac surgery, ischemic heart disease",
    causesAr: "COPD، HF، HTN، post-cardiac surgery، IHD",
  },
  sinus_tachycardia: {
    timingEn: "Regular fast rhythm (>100 bpm); shortened diastole ('tic-tac' cadence)",
    timingAr: "Regular fast rhythm (> 100 bpm)؛ الـ diastole قصير (إيقاع 'tic-tac')",
    soundEn: "Rapid crisp S1 and S2",
    soundAr: "S1 وS2 سريعين وواضحين",
    bestHeardEn: "Apex and Erb's point",
    bestHeardAr: "الـ Apex وErb's point",
    radiatesEn: "None",
    radiatesAr: "مفيش radiation",
    maneuversEn: "Rate slows gradually with rest, fluids, or analgesia (unlike abrupt-onset SVT)",
    maneuversAr: "النبض بيهدى تدريجياً مع الراحة أو السوائل (عكس SVT اللي بيبدأ ويقف فجأة)",
    cluesEn: "Upright P before every QRS on ECG; always check temperature, BP, SpO2, and Hb",
    cluesAr: "P wave طبيعية قبل كل QRS؛ راجع الحرارة والضغط والـ SpO2 والـ Hb",
    causesEn: "Fever, hypovolemia, pain, anxiety, anemia, thyrotoxicosis, PE, sepsis",
    causesAr: "Fever، hypovolemia، pain، anxiety، anemia، thyrotoxicosis، PE، sepsis",
  },
  sinus_bradycardia: {
    timingEn: "Regular slow rhythm (<60 bpm) with long quiet diastolic pauses",
    timingAr: "Regular slow rhythm (< 60 bpm) مع diastole طويل وهادي",
    soundEn: "Clear, well-spaced S1 and S2",
    soundAr: "S1 وS2 واضحين ومتباعدين",
    bestHeardEn: "Apex and Erb's point",
    bestHeardAr: "الـ Apex وErb's point",
    radiatesEn: "None",
    radiatesAr: "مفيش radiation",
    maneuversEn: "Rate rises appropriately with mild exertion or deep inspiration",
    maneuversAr: "النبض بيزيد طبيعي مع الحركة البسيطة أو الـ deep inspiration",
    cluesEn: "Normal P–QRS relationship on ECG; assess perfusion, dizziness, or hypotension",
    cluesAr: "علاقة P–QRS طبيعية؛ قيّم الـ perfusion أو لو فيه دوخة أو hypotension",
    causesEn: "Athletes, beta-blockers/CCBs, hypothyroidism, inferior MI, raised ICP",
    causesAr: "Athletes، beta-blockers/CCBs، hypothyroidism، inferior MI، raised ICP",
  },
  av_block_1: {
    timingEn: "Regular rhythm; every atrial beat conducted with a fixed delay",
    timingAr: "Regular rhythm؛ كل P wave بتوصل لكن بتأخير ثابت",
    soundEn: "Characteristically soft S1",
    soundAr: "S1 ضعيف شوية بشكل مميز",
    bestHeardEn: "Apex (5th left ICS)",
    bestHeardAr: "الـ Apex (5th left ICS)",
    radiatesEn: "None",
    radiatesAr: "مفيش radiation",
    maneuversEn: "No dropped beats; confirm PR >200 ms on 12-lead ECG",
    maneuversAr: "مفيش dropped beats؛ التأكيد بـ PR > 200 ms على الـ ECG",
    cluesEn: "Usually asymptomatic; review rate-controlling medications",
    cluesAr: "غالباً من غير أعراض؛ راجع أدوية الـ AV nodal blockers",
    causesEn: "High vagal tone, beta-blockers/CCBs/digoxin, ischemic heart disease",
    causesAr: "High vagal tone، beta-blockers/CCBs/digoxin، IHD",
  },
  mobitz_1: {
    timingEn: "Grouped beating: progressive delay followed by a dropped beat",
    timingAr: "Grouped beating: تأخير تدريجي يتبعه dropped beat",
    soundEn: "S1 progressively softens before each silent dropped beat",
    soundAr: "S1 بيضعف تدريجياً قبل كل dropped beat",
    bestHeardEn: "Apex and Erb's point",
    bestHeardAr: "الـ Apex وErb's point",
    radiatesEn: "None",
    radiatesAr: "مفيش radiation",
    maneuversEn: "Pause is shorter than twice the preceding R-R interval; improves with Atropine if symptomatic",
    maneuversAr: "الـ pause أقصر من ضعف الـ R-R اللي قبلها؛ بتستجيب لـ Atropine لو فيه أعراض",
    cluesEn: "Progressive PR prolongation on ECG until QRS drops (Wenckebach)",
    cluesAr: "PR بيطول تدريجياً على الـ ECG لحد ما QRS تقع (Wenckebach)",
    causesEn: "Inferior MI, beta-blockers/CCBs/digoxin, high vagal tone",
    causesAr: "Inferior MI، beta-blockers/CCBs/digoxin، high vagal tone",
  },
  mobitz_2: {
    timingEn: "Regularly or irregularly dropped beats with no preceding warning",
    timingAr: "Dropped beats مفاجئة من غير أي تمهيد",
    soundEn: "Constant S1 intensity on conducted beats, then sudden silent gap",
    soundAr: "شدة S1 ثابتة في الضربات العادية وبعدها فجوة صامتة فجأة",
    bestHeardEn: "Apex and Erb's point",
    bestHeardAr: "الـ Apex وErb's point",
    radiatesEn: "None",
    radiatesAr: "مفيش radiation",
    maneuversEn: "Palpate radial pulse to confirm sudden missed beats; do not rely on Atropine (infranodal)",
    maneuversAr: "جس الـ radial pulse للتأكيد؛ الـ Atropine غالباً غير فعال لأنه infranodal",
    cluesEn: "Constant PR interval with abrupt dropped QRS (2:1 / 3:1); high risk of Complete Heart Block — prepare pacing",
    cluesAr: "PR ثابت مع سقوط مفاجئ لـ QRS؛ خطر عالي يدخل في Complete Heart Block — جهّز pacing",
    causesEn: "Anterior MI, His-Purkinje fibrosis/degeneration",
    causesAr: "Anterior MI، His-Purkinje fibrosis/degeneration",
  },
  av_block_3: {
    timingEn: "Very slow regular ventricular escape rhythm (30–45 bpm), independent of atria",
    timingAr: "Escape rhythm بطيء جداً ومنتظم (30–45 bpm) منفصل عن الأذين",
    soundEn: "Dramatic beat-to-beat S1 variation (intermittent booming 'bruit de canon')",
    soundAr: "تفاوت حاد في شدة S1 (ضربات عالية متقطعة 'bruit de canon')",
    bestHeardEn: "Apex and Erb's point",
    bestHeardAr: "الـ Apex وErb's point",
    radiatesEn: "None",
    radiatesAr: "مفيش radiation",
    maneuversEn: "Inspect neck veins for irregular Cannon A waves — pathognomonic for AV dissociation",
    maneuversAr: "بص على الرقبة هتلاقي Cannon A waves غير منتظمة — علامة قاطعة للـ AV dissociation",
    cluesEn: "Complete AV dissociation on ECG; syncope/fatigue — needs urgent transcutaneous → permanent pacing",
    cluesAr: "Complete AV dissociation على الـ ECG؛ دوخة أو syncope — محتاج pacing فوراً",
    causesEn: "Acute MI, Lev/Lenègre degeneration, drug toxicity, Lyme carditis",
    causesAr: "Acute MI، Lev/Lenègre degeneration، drug toxicity، Lyme carditis",
  },
  premature_ventricular: {
    timingEn: "Early beat interrupting a regular rhythm, followed by a full compensatory pause",
    timingAr: "ضربة بدري تقطع الإيقاع المنتظم وبعدها compensatory pause كاملة",
    soundEn: "Early softer beat, pause, then a louder post-ectopic S1",
    soundAr: "ضربة بدري أضعف، بعدها pause، ثم S1 أعلى في الضربة التالية",
    bestHeardEn: "Apex",
    bestHeardAr: "الـ Apex",
    radiatesEn: "None",
    radiatesAr: "مفيش radiation",
    maneuversEn: "Palpate radial pulse while listening — the early beat is often weak/absent at the wrist ('skipped beat')",
    maneuversAr: "جس الـ radial pulse وإنت بتسمع — الضربة البدري غالباً مبتوصلش كويس للرسغ",
    cluesEn: "Wide bizarre QRS >120 ms without preceding P wave; check K+ and Mg2+",
    cluesAr: "Wide bizarre QRS > 120 ms من غير P قبلها؛ افحص K+ وMg2+",
    causesEn: "Hypokalemia/hypomagnesemia, ischemia, caffeine, stress, structural heart disease",
    causesAr: "Hypokalemia/hypomagnesemia، ischemia، caffeine، stress، structural heart disease",
  },
  ventricular_tachycardia: {
    timingEn: "Very rapid regular wide-complex tachycardia (150–220 bpm)",
    timingAr: "Regular wide-complex tachycardia سريع جداً (150–220 bpm)",
    soundEn: "Rapid pounding heart sounds with subtle S1 loudness variation",
    soundAr: "ضربات سريعة وقوية مع تفاوت بسيط في S1",
    bestHeardEn: "Apex and Erb's point",
    bestHeardAr: "الـ Apex وErb's point",
    radiatesEn: "None",
    radiatesAr: "مفيش radiation",
    maneuversEn: "EMERGENCY: Assess pulse and BP immediately — never delay cardioversion/defibrillation",
    maneuversAr: "طوارئ: قيّم النبض والضغط فوراً ومتأخّرش الـ cardioversion أو الـ defibrillation",
    cluesEn: "AV dissociation, capture/fusion beats; pulseless → Defib + CPR; stable → Amiodarone / Procainamide",
    cluesAr: "AV dissociation وcapture/fusion beats؛ لو pulseless ← Defib + CPR؛ لو stable ← Amiodarone",
    causesEn: "Acute MI / ischemic scar, cardiomyopathy, electrolyte derangement, long QT",
    causesAr: "Acute MI / scar، cardiomyopathy، electrolyte imbalance، Long QT",
  },
  ventricular_fibrillation: {
    timingEn: "Chaotic, completely disorganized — no effective beats",
    timingAr: "عشوائي تماماً من غير أي نبض فعّال",
    soundEn: "No audible organized S1/S2",
    soundAr: "غياب تام لـ S1/S2",
    bestHeardEn: "None — cardiac arrest",
    bestHeardAr: "مفيش — Cardiac Arrest",
    radiatesEn: "None",
    radiatesAr: "مفيش",
    maneuversEn: "Immediate high-quality CPR + unsynchronized defibrillation + IV Epinephrine",
    maneuversAr: "CPR فوري + unsynchronized defibrillation + IV Epinephrine",
    cluesEn: "No central pulse, unresponsive, chaotic undulating baseline on ECG",
    cluesAr: "مفيش central pulse، المريض فاقد الوعي، وخط عشوائي على الـ ECG",
    causesEn: "Acute myocardial ischemia/MI, severe hypoxia, electrolyte derangement, electrocution",
    causesAr: "Acute MI/ischemia، severe hypoxia، electrolyte imbalance، electrocution",
  },
  asystole: {
    timingEn: "Complete electrical and mechanical standstill",
    timingAr: "توقف كهربي وميكانيكي كامل",
    soundEn: "Complete silence on auscultation",
    soundAr: "صمت كامل بالسماعة",
    bestHeardEn: "None — flatline arrest",
    bestHeardAr: "مفيش — Flatline Arrest",
    radiatesEn: "None",
    radiatesAr: "مفيش",
    maneuversEn: "Non-shockable: verify in ≥2 leads, immediate CPR + IV Epinephrine q3–5 min",
    maneuversAr: "Non-shockable: أكّد في 2 leads، ابدأ CPR + IV Epinephrine كل 3–5 دقايق",
    cluesEn: "Flat isoelectric line, no carotid pulse",
    cluesAr: "Flat line على الـ ECG وغياب الـ carotid pulse",
    causesEn: "Reversible H's & T's (Hypoxia, Hypovolemia, H+ acidosis, Hyper/Hypo-K, Tamponade, Tension PTX, Toxins, Thrombosis)",
    causesAr: "الـ H's & T's (Hypoxia، Hypovolemia، Acidosis، K+، Tamponade، Tension PTX، Toxins، Thrombosis)",
  },
};

export function HeartControls({
  onClose,
  selectedSpot,
  onClearSpot,
}: {
  onClose?: () => void;
  selectedSpot?: SelectedSpotPayload | null;
  onClearSpot?: () => void;
} = {}) {
  const { isAr, at } = useAtlasLocale();
  const enabled = useHeartStore((s) => s.enabled);
  const sound = useHeartStore((s) => s.sound);
  const rhythmId = useHeartStore((s) => s.rhythm);
  const toggle = useHeartStore((s) => s.toggle);
  const setSound = useHeartStore((s) => s.setSound);
  const setRhythm = useHeartStore((s) => s.setRhythm);
  const breathing = useBreathStore((s) => s.enabled);
  const clearSelection = useSceneStore((s) => s.clearSelection);
  const clearIsolation = useSceneStore((s) => s.clearIsolation);
  const hideAllSystems = useSceneStore((s) => s.hideAllSystems);

  const [panelMinimized, setPanelMinimized] = useState(false);
  const [osceOpen, setOsceOpen] = useState(false);

  useEffect(() => {
    if (enabled) {
      setPanelMinimized(false);
      clearSelection();
      primeHeartSound();
      setSound(false);
    }
  }, [enabled, clearSelection, setSound]);

  const current = rhythm(rhythmId);
  const info = HEART_CLINICAL_INFO[current.id] ?? HEART_CLINICAL_INFO.normal!;

  // Self-contained zero-WebGL Heart Audio + Live ECG Strip driver (works instantly on Mobile & Desktop)
  const playerRef = useRef<RhythmPlayer | null>(null);
  const lastRhythmRef = useRef<string>("");
  const clockRef = useRef(0);
  const realRef = useRef(0);
  const lastVfRef = useRef(0);

  useEffect(() => {
    if (!enabled) {
      stopAsystoleTone();
      HEART_TRACE.player = null;
      return;
    }
    let raf = 0;
    let prev = performance.now();
    const tick = (nowMs: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - prev) / 1000));
      prev = nowMs;
      const hState = useHeartStore.getState();
      if (!playerRef.current || lastRhythmRef.current !== hState.rhythm) {
        playerRef.current = new RhythmPlayer(rhythm(hState.rhythm));
        lastRhythmRef.current = hState.rhythm;
        clockRef.current = 0;
        realRef.current = 0;
        lastVfRef.current = 0;
        HEART_TRACE.clock.reset();
        stopAsystoleTone();
      }
      const before = clockRef.current;
      const after = before + dt;
      clockRef.current = after;
      realRef.current += dt;
      const nowSec = realRef.current;
      const beat = playerRef.current.advance(before, after);
      HEART_TRACE.player = playerRef.current;
      HEART_TRACE.now = nowSec;
      HEART_TRACE.clock.push(nowSec, after);
      if (before > 0.02) {
        if (hState.rhythm === "ventricular_fibrillation") {
          if (nowSec - lastVfRef.current >= 0.13) {
            pushPhonoEvent("vf", 0.9);
            if (hState.sound) {
              stopAsystoleTone();
              lastVfRef.current = nowSec;
              playVentricularFibrillationTick(0.85);
            } else {
              lastVfRef.current = nowSec;
            }
          }
        } else if (hState.rhythm === "asystole") {
          if (hState.sound) startAsystoleTone();
          else stopAsystoleTone();
        } else {
          for (const level of beat.lub) { pushPhonoEvent("s1", level); if (hState.sound) playLub(level); }
          for (const level of beat.dub) { pushPhonoEvent("s2", level); if (hState.sound) playDub(level); }
          for (const murmur of beat.murmurs) { pushPhonoEvent("murmur", 0.9); if (hState.sound) playMurmur(murmur); }
          for (const kind of beat.extras) { pushPhonoEvent("extra", 0.8); if (hState.sound) playExtra(kind); }
          stopAsystoleTone();
        }
      } else {
        stopAsystoleTone();
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      stopAsystoleTone();
    };
  }, [enabled]);

  const stopAndClose = () => {
    setSound(false);
    stopAsystoleTone();
    setPanelMinimized(false);
    clearIsolation();
    clearSelection();
    hideAllSystems();
    if (enabled) toggle();
    onClose?.();
  };

  if (!enabled) return null;

  return (
    <div dir={isAr ? "rtl" : "ltr"} className="pointer-events-auto w-full flex flex-col items-stretch md:items-start gap-1.5">
      {panelMinimized && (
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setPanelMinimized(false)}
            className={`pointer-events-auto flex items-center gap-1 ${OVERLAY_CHIP} ${OVERLAY_CHIP_ACTION}`}
            title={at("إظهار نافذة تخطيط وأصوات القلب", "Show Heart Sounds panel")}
          >
            <span className="inline-flex items-center gap-1">
              <HeartPulse size={12} className="text-[#d98a96]" />
              <span>{at("إظهار نافذة أصوات القلب", "Heart Sounds")}</span>
            </span>
          </button>
          <button
            type="button"
            onClick={stopAndClose}
            title={at("إغلاق النافذة وإيقاف صوت ونبض القلب", "Close and stop heartbeat")}
            className="flex h-6 w-6 items-center justify-center rounded-lg border border-[#26324d] bg-[#131c31] text-xs font-bold text-[#f1f5f9] shadow transition hover:border-[#d98a96]"
          >
            <X size={12} />
          </button>
        </div>
      )}

      {!panelMinimized && (
        <div
          onWheel={(e) => e.stopPropagation()}
          className="cb-ausc-panel pointer-events-auto atlas-scrollbar w-full md:w-[390px] md:max-h-[calc(100dvh-80px)] md:overflow-y-auto md:overscroll-contain rounded-2xl border border-[#26324d] bg-[#131c31]/98 p-3.5 text-[11px] leading-snug text-[#f1f5f9] shadow-2xl backdrop-blur-md"
        >
          <div className="mb-2 flex items-center justify-between border-b border-[#26324d] pb-2">
            <span className="font-bold text-[#d98a96]">
              <span className="inline-flex items-center gap-1.5">
                <HeartPulse size={13} className="text-[#d98a96]" />
                <span>{current.rate} · {at("تخطيط وأصوات القلب", "ECG & Heart Sounds")}</span>
              </span>
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPanelMinimized(true)}
                title={at("تصغير النافذة مع استمرار النبض والصوت", "Minimize panel")}
                className="inline-flex items-center gap-1 rounded-lg border border-[#26324d] bg-[#0f172a] px-2 py-0.5 text-[9.5px] font-bold text-[#94a3b8] transition hover:border-[#3b4d71] hover:text-[#f1f5f9]"
              >
                <Minimize2 size={10} />
                <span>{at("تصغير", "Hide")}</span>
              </button>
              <button
                type="button"
                onClick={stopAndClose}
                title={at("إغلاق النافذة وإيقاف الصوت والنبض", "Close and stop")}
                className="inline-flex items-center gap-1 rounded-lg border border-[#26324d] bg-[#0f172a] px-2 py-0.5 text-[9.5px] font-bold text-[#f1f5f9] transition hover:border-[#d98a96]"
              >
                <X size={10} />
                <span>{at("إغلاق", "Close")}</span>
              </button>
            </div>
          </div>

          <p className="text-xs font-bold text-[#d98a96]">{current.label}</p>
          <p className="mt-0.5 text-[10px] leading-relaxed text-[#94a3b8]">{current.what}</p>

          <div className="my-2 rounded-xl border border-[#26324d] bg-[#0b1120] p-1.5">
            <EcgStrip />
            <LivePhonoSyncBar isAr={isAr} soundOn={sound} rhythmId={rhythmId} />
          </div>

          {breathing && (
            <p className="mb-1.5 text-[9.5px] text-[#94a3b8]">
              {breathNote(current.followsBreath ?? 0)}
            </p>
          )}

          <button
            type="button"
            onClick={() => {
              const next = !sound;
              if (next) {
                primeHeartSound();
              }
              setSound(next);
            }}
            className={`mt-1 flex w-full items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-[10.5px] font-black shadow transition ${
              sound
                ? "border-[#d98a96] bg-[#d98a96]/20 text-[#f1f5f9] hover:bg-[#d98a96]/30"
                : "border-emerald-500/60 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30"
            }`}
          >
            {sound ? (
              <>
                <Pause size={13} className="shrink-0 text-[#d98a96]" />
                <span>{at("إيقاف صوت القلب مؤقتاً — Pause Heart Audio", "Pause Heart Sounds")}</span>
              </>
            ) : (
              <>
                <Play size={13} className="shrink-0 text-emerald-300" />
                <span>{at("تشغيل أصوات القلب والنفخات (S1/S2 & Murmurs)", "Play Heart Sounds (S1/S2 & Murmurs)")}</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => { setSound(false); setOsceOpen(true); }}
            className="mt-1.5 flex w-full items-center justify-center gap-1.5 rounded-xl border border-cyan-400/50 bg-cyan-500/15 px-3 py-1.5 text-[10.5px] font-black text-cyan-200 hover:bg-cyan-500/25 transition cursor-pointer"
          >
            <span>{at("🩺 امتحان OSCE المجهول للتسمّع (اختبر نفسك)", "🩺 Blind Auscultation OSCE Exam")}</span>
          </button>
          {selectedSpot && (
            <div className="mt-2 rounded-xl border border-[#e11d48]/40 bg-[#0b1120]/95 p-2.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="inline-flex items-center justify-center h-5 min-w-[22px] px-1.5 rounded-full border border-[#e11d48]/70 bg-[#e11d48]/15 text-[10px] font-black text-[#fda4af] shrink-0">
                    {selectedSpot.code}
                  </span>
                  <span className="text-[11px] font-extrabold text-[#f1f5f9] truncate">
                    {isAr ? selectedSpot.point.nameAr : selectedSpot.point.nameEn}
                  </span>
                </div>
                {onClearSpot && (
                  <button
                    type="button"
                    onClick={onClearSpot}
                    className="p-0.5 rounded text-[#94a3b8] hover:text-[#f1f5f9] transition cursor-pointer shrink-0"
                    title={at("إخفاء معلومات النقطة", "Dismiss point details")}
                  >
                    <X size={11} />
                  </button>
                )}
              </div>
              <div className="space-y-1 text-[10px] leading-snug text-[#cbd5e1]">
                <div>
                  <span className="font-bold text-[#94a3b8]">{at("الموقع: ", "Site: ")}</span>
                  <span>{isAr ? selectedSpot.point.landmarkAr : selectedSpot.point.landmarkEn}</span>
                </div>
                <div>
                  <span className="font-bold text-[#94a3b8]">{at("ما يُسمع هنا: ", "Best heard: ")}</span>
                  <span className="text-[#fda4af] font-semibold">{isAr ? selectedSpot.point.bestHeardAr : selectedSpot.point.bestHeardEn}</span>
                </div>
                <div>
                  <span className="font-bold text-[#94a3b8]">{at("وضعية الفحص: ", "Position: ")}</span>
                  <span>{isAr ? selectedSpot.point.positionAr : selectedSpot.point.positionEn}</span>
                </div>
              </div>
            </div>
          )}

          {/* Direct Complete List of all 8 Heart Rhythms & Valvular Murmurs */}
          <div className="mt-2.5">
            <p className="mb-1 font-mono text-[9.5px] font-bold text-[#d98a90]">
              {at("النظم واللغط القلبي (8 أنماط سريرية):", "Cardiac Rhythms & Murmurs (8 patterns):")}
            </p>
            <div
              role="radiogroup"
              aria-label="Heart rhythm"
              className="space-y-1.5 rounded-xl border border-[#26324d] bg-[#0b1120] p-2"
            >
              {RHYTHM_GROUPS.map((group) => {
                const accentBar = "border-s-[2.5px] border-s-[#be123c]/70";
                return (
                  <div key={group} className="space-y-1">
                    <p className="px-1 font-mono text-[8.5px] font-medium uppercase tracking-[0.15em] text-[#d98a96]">
                      {group}
                    </p>
                    <div className="relative space-y-1 ps-3.5">
                      {RHYTHMS.filter((candidate) => candidate.group === group && candidate.id !== "ventricular_fibrillation" && candidate.id !== "asystole").map((candidate) => {
                        const active = candidate.id === rhythmId;
                        return (
                          <div key={candidate.id} className="relative flex items-center">
                            <svg
                              aria-hidden
                              viewBox="0 0 14 24"
                              className="pointer-events-none absolute -start-3.5 top-1/2 h-5 w-3.5 -translate-y-1/2 overflow-visible"
                            >
                              <path
                                d="M 1 2 C 1 12, 6 12, 13 12"
                                fill="none"
                                stroke={active ? "#d98a96" : "rgba(163, 155, 144, 0.42)"}
                                strokeWidth={active ? "1.6" : "1.15"}
                                strokeLinecap="round"
                              />
                            </svg>
                            <button
                              type="button"
                              role="radio"
                              aria-checked={active}
                              onClick={() => {
                                primeHeartSound();
                                setRhythm(candidate.id);
                                if (!sound) {
                                  setSound(true);
                                }
                              }}
                              className={`flex w-full items-center justify-between gap-1.5 rounded-xl border ${accentBar} px-2.5 py-1.5 text-start text-[10px] font-medium transition ${
                                active
                                  ? "border-[#3b4d71] bg-[#1e293b] font-semibold text-[#f1f5f9]"
                                  : "border-[#26324d] bg-[#131c31]/85 text-[#f1f5f9] hover:border-[#3b4d71] hover:bg-[#1e293b]"
                              }`}
                            >
                              <span className="truncate">{candidate.label}</span>
                              <span className="shrink-0 font-mono text-[8.5px] text-[#d98a96]">
                                {candidate.rate}
                              </span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={stopAndClose}
            className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#26324d] bg-[#0f172a] py-1.5 text-[10px] font-bold text-[#f1f5f9] transition hover:border-[#d98a96]"
          >
            <X size={11} className="text-[#d98a96]" />
            <span>{at("إيقاف الصوت والنبض وإغلاق النافذة", "Stop Heartbeat & Close")}</span>
          </button>
        </div>
      )}

      {!panelMinimized && (
        <div
          onWheel={(e) => e.stopPropagation()}
          className="cb-ausc-panel pointer-events-auto atlas-scrollbar mt-2 w-full md:mt-0 md:fixed md:right-4 lg:right-12 xl:right-20 md:top-16 md:z-30 md:w-[300px] lg:w-[325px] md:max-h-[calc(100dvh-90px)] md:overflow-y-auto md:overscroll-contain rounded-2xl border border-[#26324d] bg-[#131c31]/96 p-3.5 text-[11px] leading-relaxed text-[#f1f5f9] shadow-2xl backdrop-blur-md"
        >
          <div className="mb-2 flex items-center justify-between border-b border-[#26324d] pb-2">
            <span className="font-bold text-[#d98a96]">{at("بطاقة المعلومات السريرية", "Clinical Disease Card")}</span>
            <span className="rounded-md border border-[#d98a96]/40 bg-[#d98a96]/15 px-2 py-0.5 font-mono text-[9px] font-bold text-[#d98a96]">
              {current.rate}
            </span>
          </div>
          <p className="text-[13px] font-bold text-slate-100 tracking-tight">{current.label}</p>
          <div className="mt-2.5 divide-y divide-slate-800/80 rounded-xl border border-slate-800/90 bg-[#0b1120]/90 px-3 py-1">
            {(
              [
                { label: isAr ? "Timing · التوقيت" : "Timing", val: isAr ? info.timingAr : info.timingEn },
                { label: isAr ? "Sound · الصوت" : "Sound", val: isAr ? info.soundAr : info.soundEn },
                { label: isAr ? "Best heard · أفضل مكان" : "Best heard", val: isAr ? info.bestHeardAr : info.bestHeardEn },
                { label: isAr ? "Radiates to · الانتشار" : "Radiates to", val: isAr ? info.radiatesAr : info.radiatesEn },
                { label: isAr ? "Maneuvers · المناورات" : "Maneuvers", val: isAr ? info.maneuversAr : info.maneuversEn },
                { label: isAr ? "Other clues · علامات مساعدة" : "Other clues", val: isAr ? info.cluesAr : info.cluesEn },
                { label: isAr ? "Causes · الأسباب" : "Causes", val: isAr ? info.causesAr : info.causesEn },
              ] as const
            ).map((row) => (
              <div key={row.label} className="py-2 first:pt-1.5 last:pb-1.5">
                <div className="text-[9.5px] font-medium text-slate-400">{row.label}</div>
                <div className="mt-0.5 text-[11px] font-medium leading-snug text-slate-100">{row.val}</div>
              </div>
            ))}
          </div>
        </div>
      )}
      <OsceAuscultationModal isOpen={osceOpen} isAr={isAr} onClose={() => setOsceOpen(false)} />
    </div>
  );
}
