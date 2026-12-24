"use client";

import React from "react";
import Link from "next/link";
import ThemeRainControls from "@/components/ThemeRainControls";
import { useLanguageStore } from "@/stores/languageStore";

export default function PrivacyAndTermsPage() {
  const locale = useLanguageStore((s) => s.locale);
  const toggleLocale = useLanguageStore((s) => s.toggleLocale);
  const isAr = locale === "ar";

  return (
    <main className="h-[100dvh] w-full overflow-y-auto px-4 py-8 sm:py-10 text-slate-100">
      <div
        dir={isAr ? "rtl" : "ltr"}
        className="mx-auto max-w-4xl rounded-3xl border border-white/15 bg-slate-950/85 p-6 sm:p-10 shadow-2xl backdrop-blur-xl space-y-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-white">
              {isAr ? "الخصوصية، شروط الاستخدام، وسياسة الاستخدام العادل" : "Privacy Policy, Terms of Use & Fair-Use Policy"}
            </h1>
            <p className="text-xs text-rose-300 mt-1">
              Code Blue: ECG &amp; Sounds · Code Blue Bank · {isAr ? "آخر تحديث: 14 ديسمبر 2026" : "Updated December 14, 2026"}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ThemeRainControls isAr={isAr} size="sm" />
            <button
              type="button"
              onClick={toggleLocale}
              className="rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-2 text-xs font-bold text-rose-100 hover:bg-rose-500/25 cursor-pointer"
            >
              {isAr ? "English" : "العربية"}
            </button>
            <Link href="/contact" className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/20">
              {isAr ? "تواصل معنا" : "Contact Us"}
            </Link>
            <Link href="/" className="rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-bold text-slate-200 hover:bg-white/10">
              {isAr ? "العودة للتطبيق" : "Back to App"}
            </Link>
          </div>
        </div>

        {/* Critical Medical Caution Box */}
        <section className="rounded-2xl border border-amber-400/40 bg-amber-500/12 p-4 sm:p-5 text-xs sm:text-sm leading-relaxed text-amber-100 space-y-1.5">
          <div className="font-black text-amber-200">
            {isAr ? "⚠️ تنبيه طبي وإخلاء مسؤولية إلزامي (Clinical Caution)" : "⚠️ Mandatory Medical Disclaimer & Clinical Caution"}
          </div>
          <p>
            {isAr
              ? "منصة Code Blue: ECG & Sounds مصممة حصرياً لأغراض التعليم الطبي والتدريب السريري ودعم القرار (Clinical Decision Support) لطلبة الطب والأطباء. المنصة ليست جهازاً طبياً معتمداً من FDA أو CE-MDR ولا يجوز استخدامها كبديل عن تقييم الطبيب المختص أو بروتوكولات الطوارئ. في حالات الطوارئ أو عدم الاستقرار الديناميكي (ألم صدر حاد، هبوط ضغط، إغماء، اضطراب وعي)، يجب التدخل الطبي الفوري دون انتظار أي تحليل آلي."
              : "Code Blue: ECG & Sounds is intended strictly for medical education, clinical training, and clinical decision support (CDS) for healthcare students and professionals. It is NOT an FDA 510(k) or CE-MDR cleared medical device and must never replace independent physician judgment or emergency care. In unstable or emergency presentations (acute chest pain, hypotension, syncope, altered mental status), initiate immediate medical care without waiting for automated analysis."}
          </p>
        </section>

        {/* Section 1: Fair Use & Rate Limits */}
        <section className="space-y-2.5 text-sm leading-relaxed text-slate-200">
          <h2 className="text-base sm:text-lg font-extrabold text-white">
            {isAr ? "1. سياسة الاستخدام العادل، فترات الانتظار، وتعويض الصور غير الواضحة" : "1. Fair-Use Rate Limits, Cooldowns & Low-Confidence Recovery"}
          </h2>
          <ul className="list-disc ps-5 space-y-2 text-slate-300">
            <li>
              <strong className="text-white">{isAr ? "مشتركو باقة Pro (فترة انتظار إجبارية 5 دقائق): " : "Pro Subscribers (Mandatory 5-Minute Cooldown): "}</strong>
              {isAr
                ? "للحفاظ على سرعة المحرك واستقراره لجميع المستخدمين، يُطبّق انتظار إجباري لمدة 5 دقائق بين كل فحص وآخر على حسابات Pro (بحد أقصى 20 تحليلاً يومياً)."
                : "To maintain fast, stable inference for all users, a mandatory 5-minute cooldown applies between consecutive scans on Pro accounts (up to 20 analyses/day)."}
            </li>
            <li>
              <strong className="text-white">{isAr ? "المستخدمون في الباقة المجانية (نافذة 24 ساعة + محاولة تعويضية): " : "Free Tier (24-Hour Window + Low-Confidence Recovery): "}</strong>
              {isAr
                ? "تُمنح محاولة مجانية واحدة كل 24 ساعة. إذا ظهرت نتيجة المحاولة الأولى بأن الصورة غير واضحة (Low Confidence أو غير مقروءة)، يُفتح تلقائياً للمستخدم محاولة تعويضية واحدة بعد مرور ساعة واحدة (60 دقيقة). في حال فشلت المحاولة التعويضية أيضاً أو اكتملت، ينتظر المستخدم باقي فترة الـ24 ساعة محسوبةً من وقت المحاولة الأولى (وليس من وقت المحاولة الثانية)."
                : "Free accounts receive 1 analysis per 24 hours. If the first upload returns Low Confidence (blurry or unreadable photo), 1 replacement recovery retry automatically unlocks after 1 hour (60 minutes). Whether that recovery retry succeeds or also fails, the 24-hour reset remains strictly anchored to the FIRST attempt timestamp."}
            </li>
            <li>
              <strong className="text-white">{isAr ? "انتهاء المهلة أو ضغط السيرفر (Timeout): " : "High-Traffic Timeouts: "}</strong>
              {isAr
                ? "يستغرق التحليل عادة 15–30 ثانية. في حال حدث ضغط مرتفع وانتهت المهلة (Timeout)، يُنصح بإعادة المحاولة بعد دقيقتين — ولا يتم خصم المحاولة الفاشلة من رصيدك ولا تفعيل فترة الانتظار."
                : "Analysis typically completes in 15–30 seconds. If a high-traffic timeout occurs, please retry after 2 minutes — failed timeouts are never deducted from your daily quota or cooldown."}
            </li>
          </ul>
        </section>

        {/* Section 2: Clinical & Photo Quality Cautions */}
        <section className="space-y-2.5 text-sm leading-relaxed text-slate-200">
          <h2 className="text-base sm:text-lg font-extrabold text-white">
            {isAr ? "2. تحذيرات جودة الصور والاستخدام المقبول (Cautions & Acceptable Use)" : "2. Image Quality Cautions & Acceptable Use"}
          </h2>
          <ul className="list-disc ps-5 space-y-1.5 text-slate-300">
            <li>
              {isAr
                ? "يجب رفع صور واضحة لتخطيط قلب حقيقي (JPG, PNG, WebP, HEIC/HEIF, BMP, TIFF, AVIF أو PDF بحد أقصى 4 ميجابايت). يتم رفض الملفات التالفة أو غير الصالحة أو صور الضوضاء العشوائية تلقائياً."
                : "Upload only clear images of genuine ECG tracings (JPG, PNG, WebP, HEIC/HEIF, BMP, TIFF, AVIF, or PDF, max 4 MB). Corrupted files, non-ECG uploads, and random noise are automatically rejected or flagged Low Confidence."}
            </li>
            <li>
              {isAr
                ? "في الأنماط النادرة جداً (مثل Brugada Type 1 وde Winter وHyperkalemia وPericarditis)، يُنصح دائماً بتفعيل البطاقات السريرية المناسبة (ألم الصدر، DKA/بوتاسيوم، الألم الجنبي، نافذة خلو الألم) لرفع دقة الفرز السريري."
                : "For ultra-rare emergency patterns (Brugada Type 1, de Winter, Hyperkalemia, Pericarditis), always select the relevant bedside clinical cards (chest pain, DKA/K+, pleuritic pain, pain-free window) to maximize triage accuracy."}
            </li>
            <li>
              {isAr
                ? "يُمنع إساءة استخدام الخدمة عبر الأتمتة العشوائية أو إغراق السيرفر بالطلبات، ويحتفظ الموقع بحق تقييد الحسابات المخالفة."
                : "Automated scraping, flooding, or abusive traffic is prohibited; accounts violating fair-use terms may be rate-limited or suspended."}
            </li>
          </ul>
        </section>

        {/* Section 3: Zero PHI Privacy */}
        <section className="space-y-2 text-sm leading-relaxed text-slate-200">
          <h2 className="text-base sm:text-lg font-extrabold text-white">
            {isAr ? "3. الخصوصية وعدم تخزين بيانات المرضى (Zero PHI Storage)" : "3. Privacy & Zero Storage of Personal Health Information (PHI)"}
          </h2>
          <p className="text-slate-300">
            {isAr
              ? "جميع صور وملفات الـECG تُرسل مشفّرة عبر HTTPS/TLS وتُعالج لحظياً في الذاكرة المؤقتة (RAM) ثم تُحذف فوراً بمجرد انتهاء التحليل. لا نحتفظ بأي صور مرضى على السيرفرات. يُنصح المستخدم دائماً بقص اسم المريض أو رقمه القومي قبل الرفع."
              : "All uploaded ECG images and PDFs are transmitted over HTTPS/TLS, processed ephemerally in RAM, and immediately discarded upon completion. Zero clinical images are stored, archived, or shared. Users are advised to crop patient names and IDs before uploading."}
          </p>
        </section>

        {/* Section 4: Account & Deletion */}
        <section id="delete-account" className="space-y-2 text-sm leading-relaxed text-slate-200">
          <h2 className="text-base sm:text-lg font-extrabold text-white">
            {isAr ? "4. الحسابات، الاشتراكات، وحذف البيانات" : "4. Accounts, Subscriptions & Permanent Data Deletion"}
          </h2>
          <p className="text-slate-300">
            {isAr
              ? "تُدار الحسابات والاشتراكات عبر Supabase Auth وGoogle Play Billing. يمكنك حذف حسابك وبياناتك نهائياً في أي وقت من داخل التطبيق أو عبر الويب (حتى بعد حذف التطبيق) بتسجيل الدخول على ecg.codebluebank.com ← قائمة الحساب ← الإعدادات ← حذف الحساب نهائياً، أو بمراسلة support@codebluebank.com من بريدك المسجّل (يُنفّذ الحذف الكامل خلال 48 ساعة). ملاحظة: حذف الحساب لا يلغي اشتراك Google Play تلقائياً ويجب إلغاؤه من إعدادات Google Play."
              : "Accounts and subscriptions are securely managed via Supabase Auth and Google Play Billing. You may permanently delete your account and all associated records anytime inside the app or from the web (even after uninstalling the app) by signing in at ecg.codebluebank.com → Account Menu → Settings → Delete Account Permanently, or by emailing support@codebluebank.com from your registered email (completed within 48 hours). Note: deleting your account does not automatically cancel an active Google Play subscription; cancel it in Google Play Account Settings."}
          </p>
        </section>

        {/* Section 5: Open-Data & Dataset Attributions */}
        <section id="dataset-attributions" className="space-y-3 text-sm leading-relaxed text-slate-200">
          <h2 className="text-base sm:text-lg font-extrabold text-white">
            {isAr
              ? "5. إسناد قواعد البيانات والتراخيص المفتوحة (Dataset Attributions)"
              : "5. Open-Data &amp; Dataset Attributions (CC BY 4.0 / ODC-By / ODbL)"}
          </h2>
          <p className="text-slate-300">
            {isAr
              ? "يعتمد تدريب ومعايرة نماذج Code Blue ECG على قواعد بيانات تخطيط قلب علنية ومفتوحة المصدر تُجيز الاستخدام التجاري، مع الالتزام الكامل بشروط الإسناد (Attribution) وعدم تضمين أي بيانات تعريفية للمرضى:"
              : "Code Blue ECG models are trained and calibrated on publicly available, de-identified ECG datasets whose open licenses permit commercial applications, with full attribution:"}
          </p>
          <ul className="list-disc ps-5 space-y-2 text-xs sm:text-sm text-slate-300">
            <li>
              <strong>PTB-XL v1.0.3</strong> — Wagner P, Strodthoff N, Bousseljot RD, et al. PhysioNet (2022).{" "}
              <a href="https://doi.org/10.13026/kfzx-aw45" target="_blank" rel="noopener noreferrer" className="text-rose-300 underline">
                DOI: 10.13026/kfzx-aw45
              </a>{" "}
              ·{" "}
              <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer" className="text-emerald-300 underline">
                CC BY 4.0
              </a>
            </li>
            <li>
              <strong>Chapman–Shaoxing–Ningbo 12-Lead ECG Arrhythmia Database v1.0.0</strong> — Zheng J, Chu H, Struppa D, et al. PhysioNet (2022).{" "}
              <a href="https://doi.org/10.13026/wgex-er52" target="_blank" rel="noopener noreferrer" className="text-rose-300 underline">
                DOI: 10.13026/wgex-er52
              </a>{" "}
              ·{" "}
              <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer" className="text-emerald-300 underline">
                CC BY 4.0
              </a>
            </li>
            <li>
              <strong>PhysioNet / Computing in Cardiology Challenge 2021 v1.0.3</strong> (CPSC 2018, Georgia G12EC, St Petersburg INCART, PTB) — Reyna MA, Sadr N, Perez Alday EA, et al. PhysioNet (2022).{" "}
              <a href="https://physionet.org/content/challenge-2021/1.0.3/" target="_blank" rel="noopener noreferrer" className="text-rose-300 underline">
                PhysioNet Challenge 2021
              </a>{" "}
              ·{" "}
              <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer" className="text-emerald-300 underline">
                CC BY 4.0
              </a>
            </li>
            <li>
              <strong>MIT-BIH Arrhythmia, Malignant Ventricular Ectopy (VFDB), Supraventricular &amp; CU Ventricular Tachyarrhythmia (CUDB) Databases</strong> — Moody GB, Mark RG, Greenwald SD, Nolle FM. PhysioNet.{" "}
              <a href="https://physionet.org/content/mitdb/1.0.0/" target="_blank" rel="noopener noreferrer" className="text-rose-300 underline">
                PhysioNet MIT-BIH
              </a>{" "}
              ·{" "}
              <a href="https://opendatacommons.org/licenses/by/1-0/" target="_blank" rel="noopener noreferrer" className="text-emerald-300 underline">
                ODC-By 1.0
              </a>
            </li>
            <li>
              <strong>MIMIC-IV-ECG: Diagnostic Electrocardiogram Matched Subset v1.0</strong> — Gow B, Pollard T, Nathanson LA, et al. PhysioNet (2023).{" "}
              <a href="https://physionet.org/content/mimic-iv-ecg/1.0/" target="_blank" rel="noopener noreferrer" className="text-rose-300 underline">
                PhysioNet MIMIC-IV-ECG
              </a>{" "}
              ·{" "}
              <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener noreferrer" className="text-emerald-300 underline">
                ODbL 1.0
              </a>
            </li>
            <li>
              <strong>Human Atlas 3D Viewer Architecture (ashemag/human-atlas)</strong> — Open-source 3D anatomy viewer foundation.{" "}
              <a href="https://github.com/ashemag/human-atlas" target="_blank" rel="noopener noreferrer" className="text-rose-300 underline">
                GitHub (ashemag/human-atlas)
              </a>{" "}
              ·{" "}
              <a href="https://opensource.org/licenses/MIT" target="_blank" rel="noopener noreferrer" className="text-emerald-300 underline">
                MIT License
              </a>
            </li>
            <li>
              <strong>BodyParts3D / Anatomography 3D Anatomical Models (v4.0)</strong> — Database Center for Life Science (DBCLS), Research Organization of Information and Systems.{" "}
              <a href="https://lifesciencedb.jp/bp3d/" target="_blank" rel="noopener noreferrer" className="text-rose-300 underline">
                DBCLS BodyParts3D
              </a>{" "}
              ·{" "}
              <a href="https://creativecommons.org/licenses/by-sa/2.1/jp/deed.en" target="_blank" rel="noopener noreferrer" className="text-emerald-300 underline">
                CC BY-SA 2.1 JP
              </a>
            </li>
            <li>
              <strong>Breath Auscultation Clinical Audio</strong> — Wikimedia Commons / PDSounds (Public Domain CC0; stethoscope-mastered); Wikimedia Commons respiratory recordings by James Heilman, MD and IPFeditor (stethoscope-mastered derivatives under{" "}
              <a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noopener noreferrer" className="text-emerald-300 underline">
                CC BY-SA 3.0
              </a>
              ); and HLS-CMDS Clinical Manikin Dataset (Torabiy, IEEE 2025) under{" "}
              <a href="https://opensource.org/licenses/MIT" target="_blank" rel="noopener noreferrer" className="text-emerald-300 underline">
                MIT License
              </a>
              . All heart sounds and murmurs are 100% original real-time Web Audio API synthesis.
            </li>
          </ul>
          <p className="text-[11px] text-slate-400">
            {isAr
              ? "ملاحظة: ذكر هذه القواعد والمصادر الصوتية للالتزام بالتراخيص المفتوحة فقط، ولا يعني أي شراكة أو اعتماد رسمي من مؤلفيها أو من PhysioNet أو Wikimedia أو أي علامة تجارية لأجهزة طبية."
              : "Attribution is provided strictly to comply with open-data and open-audio licenses and does not imply endorsement or affiliation with PhysioNet, Wikimedia, or any medical device or stethoscope trademark holder."}
          </p>
        </section>

        {/* Section 6: Contact */}
        <section className="space-y-2 text-sm leading-relaxed text-slate-200 border-t border-white/10 pt-4">
          <h2 className="text-base font-extrabold text-white">
            {isAr ? "6. المطور والتواصل" : "6. Developer & Support Contact"}
          </h2>
          <p className="text-slate-300">
            <strong>M.SHARKAWY</strong> (Code Blue Bank) ·{" "}
            <a href="mailto:support@codebluebank.com" className="text-rose-300 underline">
              support@codebluebank.com
            </a>{" "}
            ·{" "}
            <a href="tel:+201036074403" className="text-emerald-300 underline">
              +20 103 607 4403 (01036074403)
            </a>{" "}
            · {isAr ? "القاهرة، مصر" : "Cairo, Egypt"}.
          </p>
        </section>
      </div>
    </main>
  );
}
