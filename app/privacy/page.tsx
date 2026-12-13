"use client";

import React, { useState } from "react";
import Link from "next/link";

export default function PrivacyAndTermsPage() {
  const [isAr, setIsAr] = useState<boolean>(true);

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
              Code Blue: ECG &amp; Sounds · Code Blue Bank · {isAr ? "آخر تحديث: 13 ديسمبر 2026" : "Updated December 13, 2026"}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsAr((v) => !v)}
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
                ? "يجب رفع صور واضحة لتخطيط قلب حقيقي (JPG/PNG/WebP أو PDF بحد أقصى 4 ميجابايت). يتم رفض الملفات التالفة أو غير الصالحة أو صور الضوضاء العشوائية تلقائياً."
                : "Upload only clear images of genuine ECG tracings (JPG/PNG/WebP or PDF, max 4 MB). Corrupted files, non-ECG uploads, and random noise are automatically rejected or flagged Low Confidence."}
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
              ? "تُدار الحسابات والاشتراكات عبر Supabase Auth وGoogle Play / قنوات الدفع المعتمدة. يمكنك حذف حسابك وبياناتك نهائياً في أي وقت من داخل التطبيق عبر (قائمة الحساب ← الإعدادات ← حذف الحساب نهائياً) أو بمراسلة support@codebluebank.com من بريدك المسجّل (يُنفّذ خلال 48 ساعة)."
              : "Accounts and subscriptions are securely managed via Supabase Auth and Google Play / authorized payment channels. You may permanently delete your account and associated records anytime inside the app via Account Menu → Settings → Delete Account Permanently, or by emailing support@codebluebank.com from your registered email (processed within 48 hours)."}
          </p>
        </section>

        {/* Section 5: Contact */}
        <section className="space-y-2 text-sm leading-relaxed text-slate-200 border-t border-white/10 pt-4">
          <h2 className="text-base font-extrabold text-white">
            {isAr ? "5. المطور والتواصل" : "5. Developer & Support Contact"}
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
