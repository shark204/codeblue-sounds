"use client";

import React, { useEffect, useRef, useState } from "react";
import { Award, CheckCircle2, HelpCircle, Play, RotateCcw, Square, Stethoscope, Volume2, X, XCircle } from "lucide-react";
import { RhythmPlayer, rhythm, type RhythmId } from "@/features/viewer/rhythms";
import {
  playDub,
  playExtra,
  playLub,
  playMurmur,
  primeHeartSound,
  stopAsystoleTone,
} from "@/features/viewer/heartSound";

interface OsceCase {
  id: string;
  rhythmId: RhythmId;
  vignette_ar: string;
  vignette_en: string;
  bestSite: "aortic" | "pulmonic" | "tricuspid" | "mitral";
  correctLabel_ar: string;
  correctLabel_en: string;
  distractors_ar: string[];
  distractors_en: string[];
  pearl_ar: string;
  pearl_en: string;
}

const SITES: Array<{ id: OsceCase["bestSite"]; ar: string; en: string }> = [
  { id: "aortic", ar: "الأورطي (2nd RICS)", en: "Aortic (2nd RICS)" },
  { id: "pulmonic", ar: "الرئوي (2nd LICS)", en: "Pulmonic (2nd LICS)" },
  { id: "tricuspid", ar: "ثلاثي الشرفات (4th LICS)", en: "Tricuspid (4th LICS)" },
  { id: "mitral", ar: "الميترالي / القمة (5th LMCL)", en: "Mitral / Apex (5th LMCL)" },
];

const OSCE_CASES: OsceCase[] = [
  {
    id: "osce_as",
    rhythmId: "aortic_stenosis",
    vignette_ar: "رجل 72 سنة يشكو من دوخة مع المجهود وألم صدر خفيف. استمع للنفخة وحدد موضع السماعة الأنسب والتشخيص.",
    vignette_en: "72yo male with exertional syncope and mild angina. Listen blindly, choose the optimal auscultation site and diagnosis.",
    bestSite: "aortic",
    correctLabel_ar: "تضيّق الصمام الأورطي (Aortic Stenosis)",
    correctLabel_en: "Aortic Stenosis (Crescendo-Decrescendo Systolic)",
    distractors_ar: ["ارتجاع الصمام الميترالي (MR)", "ارتجاع الصمام الأورطي (AR)", "رجفان أذيني (AFib)"],
    distractors_en: ["Mitral Regurgitation (Holosystolic)", "Aortic Regurgitation (Early Diastolic)", "Atrial Fibrillation"],
    pearl_ar: "نفخة انقباضية متصاعدة-متناقصة (Crescendo-Decrescendo) تُسمع بأعلى شدة في البؤرة الأورطية (2nd RICS) وتنتشر إلى الشرايين السباتية مع ضعف S2.",
    pearl_en: "Harsh crescendo-decrescendo systolic ejection murmur best heard at the Aortic area (2nd RICS), radiating to the carotids with a soft/delayed S2.",
  },
  {
    id: "osce_mr",
    rhythmId: "mitral_regurgitation",
    vignette_ar: "سيدة 58 سنة تعاني من ضيق نفس تدريجي وتورم خفيف بالساقين. استمع للنفخة التي تغطي كامل الانقباض.",
    vignette_en: "58yo female with progressive exertional dyspnea. Listen carefully to the systolic murmur.",
    bestSite: "mitral",
    correctLabel_ar: "ارتجاع الصمام الميترالي (Mitral Regurgitation)",
    correctLabel_en: "Mitral Regurgitation (Holosystolic)",
    distractors_ar: ["تضيّق الصمام الأورطي (AS)", "ارتجاع الصمام الأورطي (AR)", "إحصار أذيني بطيني كامل"],
    distractors_en: ["Aortic Stenosis", "Aortic Regurgitation", "Complete Heart Block"],
    pearl_ar: "نفخة شاملة للانقباض (Holosystolic / Pansystolic) عالية النبرة تُسمع بأوضح صورة عند القمة (Mitral Area) وتنتشر للإبط، وتزداد شدتها مع قبض اليد (Handgrip).",
    pearl_en: "Blowing holosystolic murmur best heard at the Apex (Mitral area) radiating to the axilla; increases with handgrip/squatting.",
  },
  {
    id: "osce_ar",
    rhythmId: "aortic_regurgitation",
    vignette_ar: "مريض 64 سنة لديه ضغط دم 165/55 (فارق نبض واسع). استمع للنفخة التي تبدأ مباشرة بعد S2.",
    vignette_en: "64yo male with BP 165/55 (wide pulse pressure). Listen closely right after S2.",
    bestSite: "aortic",
    correctLabel_ar: "ارتجاع الصمام الأورطي (Aortic Regurgitation)",
    correctLabel_en: "Aortic Regurgitation (Early Diastolic)",
    distractors_ar: ["تضيّق الصمام الأورطي (AS)", "ارتجاع الميترالي (MR)", "تسرّع جيبي (Sinus Tachycardia)"],
    distractors_en: ["Aortic Stenosis", "Mitral Regurgitation", "Sinus Tachycardia"],
    pearl_ar: "نفخة انبساطية مبكرة متناقصة (Early Diastolic Decrescendo) تُسمع بأوضح صورة عند البؤرة الأورطية أو الحافة اليسرى للقص مع انحناء المريض للأمام وحبس الزفير.",
    pearl_en: "High-pitched early diastolic decrescendo murmur best heard at the Aortic area / Erb's point while leaning forward in end-expiration.",
  },
  {
    id: "osce_afib",
    rhythmId: "atrial_fibrillation",
    vignette_ar: "مريض 68 سنة يشكو من خفقان مفاجئ. ركّز على انتظام المسافات بين ضربات S1 و S2.",
    vignette_en: "68yo patient with sudden palpitations. Focus on the beat-to-beat timing of S1 and S2.",
    bestSite: "mitral",
    correctLabel_ar: "رجفان أذيني (Atrial Fibrillation)",
    correctLabel_en: "Atrial Fibrillation (Irregularly Irregular)",
    distractors_ar: ["رفرفة أذينية منتظمة 2:1", "بطء قلب جيبي (Sinus Bradycardia)", "نظم جيبي طبيعي (NSR)"],
    distractors_en: ["Regular 2:1 Atrial Flutter", "Sinus Bradycardia", "Normal Sinus Rhythm"],
    pearl_ar: "ضربات غير منتظمة على الإطلاق (Irregularly Irregular) مع تباين في شدة S1 وغياب أي نمط متكرر — تُقيَّم بوضوح عند القمة (Apical pulse).",
    pearl_en: "Irregularly irregular heart sounds with varying S1 intensity and no repeatable cadence — classically assessed at the cardiac apex.",
  },
  {
    id: "osce_chb",
    rhythmId: "complete_heart_block",
    vignette_ar: "مريض 76 سنة حضر بإغماء مفاجئ وبطء شديد في النبض. استمع لمعدل النبض البطيء جداً.",
    vignette_en: "76yo patient presenting with syncope and severe bradycardia. Listen to the slow ventricular cadence.",
    bestSite: "mitral",
    correctLabel_ar: "إحصار أذيني بطيني كامل (3rd-Degree AV Block)",
    correctLabel_en: "Complete Heart Block (3rd-Degree AVB)",
    distractors_ar: ["رجفان أذيني سريع", "تسرّع بطيني (VT)", "نظم جيبي طبيعي"],
    distractors_en: ["Rapid Atrial Fibrillation", "Ventricular Tachycardia", "Normal Sinus Rhythm"],
    pearl_ar: "معدل بطيني بطيء جداً (30–40/دقيقة) ومنتظم مع تفاوت شدة S1 (Cannon A-waves سريرياً) بسبب الانفصال التام بين الأذين والبطين.",
    pearl_en: "Very slow regular ventricular escape rate (30–40 bpm) with variable S1 intensity due to complete AV dissociation.",
  },
  {
    id: "osce_nsr",
    rhythmId: "normal",
    vignette_ar: "شاب 25 سنة في فحص روتيني قبل الرياضة. استمع لوضوح S1 و S2 وعدم وجود أصوات إضافية.",
    vignette_en: "25yo healthy athlete at routine pre-participation exam. Assess S1, S2, and intervals.",
    bestSite: "mitral",
    correctLabel_ar: "نظم جيبي طبيعي (Normal S1/S2)",
    correctLabel_en: "Normal Sinus Rhythm (Clean S1/S2)",
    distractors_ar: ["ارتجاع الميترالي (MR)", "تضيّق الأورطي (AS)", "رجفان أذيني (AFib)"],
    distractors_en: ["Mitral Regurgitation", "Aortic Stenosis", "Atrial Fibrillation"],
    pearl_ar: "صوتان نقيّان ومنتظمان (Lub-Dub) بمعدل 60–100/دقيقة مع انقباض أقصر من الانبساط وغياب أي نفخات مرضية.",
    pearl_en: "Crisp, regular S1-S2 ('Lub-Dub') at 60–100 bpm with systole shorter than diastole and silent systolic/diastolic intervals.",
  },
];

interface Props {
  isOpen: boolean;
  isAr: boolean;
  onClose: () => void;
}

export function OsceAuscultationModal({ isOpen, isAr, onClose }: Props) {
  const [caseIdx, setCaseIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [selectedSite, setSelectedSite] = useState<OsceCase["bestSite"] | null>(null);
  const [selectedDx, setSelectedDx] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [score, setScore] = useState({ correct: 0, total: 0, streak: 0 });
  const [options, setOptions] = useState<string[]>([]);

  const activeCase = OSCE_CASES[caseIdx % OSCE_CASES.length];
  const playerRef = useRef<RhythmPlayer | null>(null);

  // Build deterministic shuffled answer choices per case
  useEffect(() => {
    const correct = isAr ? activeCase.correctLabel_ar : activeCase.correctLabel_en;
    const dists = isAr ? activeCase.distractors_ar : activeCase.distractors_en;
    const all = [correct, ...dists];
    // Deterministic rotate based on caseIdx so options don't jump on re-render
    const rot = (caseIdx * 3 + 1) % all.length;
    setOptions([...all.slice(rot), ...all.slice(0, rot)]);
    setSelectedSite(null);
    setSelectedDx(null);
    setSubmitted(false);
  }, [caseIdx, isAr, activeCase]);

  // Self-contained Blind WebAudio Playback Loop
  useEffect(() => {
    if (!isOpen || !playing) {
      stopAsystoleTone();
      return;
    }
    primeHeartSound();
    playerRef.current = new RhythmPlayer(rhythm(activeCase.rhythmId));
    let clock = 0;
    let prev = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - prev) / 1000));
      prev = now;
      const before = clock;
      clock += dt;
      const beat = playerRef.current!.advance(before, clock);
      if (before > 0.02) {
        for (const lvl of beat.lub) playLub(lvl);
        for (const lvl of beat.dub) playDub(lvl);
        for (const m of beat.murmurs) playMurmur(m);
        for (const ex of beat.extras) playExtra(ex);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      stopAsystoleTone();
    };
  }, [isOpen, playing, activeCase.rhythmId]);

  if (!isOpen) return null;

  const correctLabel = isAr ? activeCase.correctLabel_ar : activeCase.correctLabel_en;
  const isDxCorrect = selectedDx === correctLabel;
  const isSiteCorrect = selectedSite === activeCase.bestSite;

  const handleSubmit = () => {
    if (!selectedDx || !selectedSite || submitted) return;
    setSubmitted(true);
    const fullHit = isDxCorrect && isSiteCorrect;
    setScore((prev) => ({
      correct: prev.correct + (fullHit ? 1 : 0),
      total: prev.total + 1,
      streak: fullHit ? prev.streak + 1 : 0,
    }));
  };

  const handleNext = () => {
    setPlaying(false);
    setCaseIdx((i) => (i + 1) % OSCE_CASES.length);
  };

  return (
    <div dir={isAr ? "rtl" : "ltr"} className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-md">
      <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-2xl border border-rose-400/35 bg-[#0d1527] text-slate-100 shadow-2xl p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <Stethoscope className="w-5 h-5 text-rose-400" />
            <div>
              <h2 className="text-sm sm:text-base font-black">
                {isAr ? "محطة امتحان OSCE المجهول للتسمّع" : "Blind Auscultation OSCE Station"}
              </h2>
              <p className="text-[11px] text-slate-400">
                {isAr ? `الحالة ${caseIdx + 1} من ${OSCE_CASES.length} · صوت بدون اسم` : `Case ${caseIdx + 1} of ${OSCE_CASES.length} · Blind Audio`}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-400/40 px-3 py-1 text-xs font-bold text-emerald-200">
              <Award className="w-3.5 h-3.5" />
              <span>{score.correct}/{score.total}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setPlaying(false);
                onClose();
              }}
              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Clinical Vignette + Blind Audio Player */}
        <div className="rounded-xl border border-white/10 bg-slate-900/70 p-3.5 space-y-3">
          <p className="text-xs sm:text-[13px] leading-relaxed text-slate-200">
            {isAr ? activeCase.vignette_ar : activeCase.vignette_en}
          </p>
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            className={`w-full flex items-center justify-center gap-2 rounded-xl border py-2.5 px-4 text-xs sm:text-sm font-black cursor-pointer transition ${
              playing
                ? "border-rose-400 bg-rose-500/25 text-rose-100"
                : "border-emerald-400/60 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/30"
            }`}
          >
            {playing ? <Square className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <Volume2 className="w-4 h-4" />
            <span>
              {playing
                ? isAr ? "إيقاف الصوت المجهول" : "Stop Blind Audio"
                : isAr ? "استمع لصوت المريض (مجهول)" : "Listen to Blind Patient Audio"}
            </span>
          </button>
        </div>

        {/* Step 1: Choose Stethoscope Site */}
        <div className="space-y-2">
          <div className="text-xs font-bold text-cyan-300 flex items-center gap-1.5">
            <HelpCircle className="w-3.5 h-3.5" />
            <span>{isAr ? "1) اختر أفضل موضع للسماعة (Auscultation Area):" : "1) Select the Optimal Auscultation Site:"}</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {SITES.map((st) => {
              const active = selectedSite === st.id;
              const showRight = submitted && st.id === activeCase.bestSite;
              const showWrong = submitted && active && st.id !== activeCase.bestSite;
              return (
                <button
                  key={st.id}
                  type="button"
                  disabled={submitted}
                  onClick={() => setSelectedSite(st.id)}
                  className={`rounded-xl border px-3 py-2 text-xs font-bold text-start cursor-pointer transition ${
                    showRight
                      ? "border-emerald-400 bg-emerald-500/25 text-emerald-100"
                      : showWrong
                        ? "border-rose-500 bg-rose-500/25 text-rose-100"
                        : active
                          ? "border-cyan-400 bg-cyan-500/20 text-cyan-100"
                          : "border-white/15 bg-white/5 hover:bg-white/10"
                  }`}
                >
                  {isAr ? st.ar : st.en}
                </button>
              );
            })}
          </div>
        </div>

        {/* Step 2: Choose Diagnosis */}
        <div className="space-y-2">
          <div className="text-xs font-bold text-rose-300">
            {isAr ? "2) اختر التشخيص الصحيح:" : "2) Select the Diagnosis:"}
          </div>
          <div className="space-y-1.5">
            {options.map((opt) => {
              const active = selectedDx === opt;
              const showRight = submitted && opt === correctLabel;
              const showWrong = submitted && active && opt !== correctLabel;
              return (
                <button
                  key={opt}
                  type="button"
                  disabled={submitted}
                  onClick={() => setSelectedDx(opt)}
                  className={`w-full rounded-xl border px-3.5 py-2.5 text-xs sm:text-[13px] font-bold text-start flex items-center justify-between cursor-pointer transition ${
                    showRight
                      ? "border-emerald-400 bg-emerald-500/25 text-emerald-100"
                      : showWrong
                        ? "border-rose-500 bg-rose-500/25 text-rose-100"
                        : active
                          ? "border-rose-400 bg-rose-500/20 text-rose-100"
                          : "border-white/15 bg-white/5 hover:bg-white/10"
                  }`}
                >
                  <span>{opt}</span>
                  {showRight && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
                  {showWrong && <XCircle className="w-4 h-4 text-rose-400 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Feedback & Action */}
        {submitted ? (
          <div className="rounded-xl border border-indigo-400/40 bg-indigo-950/40 p-3.5 space-y-2.5">
            <div className={`text-xs font-black ${isDxCorrect && isSiteCorrect ? "text-emerald-300" : "text-amber-300"}`}>
              {isDxCorrect && isSiteCorrect
                ? isAr ? "✅ إجابة كاملة ممتازة (الموضع + التشخيص)!" : "✅ Perfect OSCE Station (Site + Diagnosis)!"
                : isDxCorrect
                  ? isAr ? "⚠️ التشخيص صحيح لكن راجع موضع السماعة الأفضل." : "⚠️ Correct diagnosis — review the optimal auscultation site."
                  : isAr ? `❌ الإجابة الصحيحة: ${correctLabel}` : `❌ Correct Diagnosis: ${correctLabel}`}
            </div>
            <p className="text-xs leading-relaxed text-slate-200">
              {isAr ? activeCase.pearl_ar : activeCase.pearl_en}
            </p>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={handleNext}
                className="cb-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{isAr ? "الحالة التالية" : "Next OSCE Case"}</span>
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            disabled={!selectedDx || !selectedSite}
            onClick={handleSubmit}
            className="w-full cb-btn-primary rounded-xl py-2.5 text-xs sm:text-sm font-black cursor-pointer disabled:opacity-40"
          >
            {isAr ? "تأكيد الإجابة وكشف النتيجة" : "Submit OSCE Answer"}
          </button>
        )}
      </div>
    </div>
  );
}
