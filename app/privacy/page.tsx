import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy Policy & Terms — Code Blue: ECG & Sounds",
  description: "Privacy Policy, Terms of Use, and Medical Disclaimer for Code Blue: ECG & Sounds.",
};

export default function PrivacyPolicyPage() {
  return (
    <main className="min-h-screen w-full overflow-y-auto px-4 py-10 text-slate-100">
      <div className="mx-auto max-w-3xl rounded-3xl border border-white/15 bg-slate-950/80 p-6 sm:p-10 shadow-2xl backdrop-blur-xl space-y-6">
        <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <h1 className="text-2xl font-black text-white">Privacy Policy &amp; Terms</h1>
            <p className="text-xs text-rose-300 mt-1">Code Blue: ECG &amp; Sounds · Code Blue Bank</p>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/contact" className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/20">
              Contact Us
            </Link>
            <Link href="/" className="rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-bold text-slate-200 hover:bg-white/10">
              Back to App
            </Link>
          </div>
        </div>

        <section className="space-y-2 text-sm leading-relaxed text-slate-200">
          <h2 className="text-base font-extrabold text-white">1. No Storage of Personal Health Information (PHI)</h2>
          <p>
            Any ECG image or PDF you upload or scan is transmitted securely over HTTPS/TLS solely to perform real-time
            automated visual analysis and is processed ephemerally in memory and immediately discarded. We do not store,
            archive, sell, or share uploaded ECG images, patient identifiers, or clinical inputs on any server.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-slate-200">
          <h2 className="text-base font-extrabold text-white">2. Accounts, Subscriptions &amp; Local Preferences</h2>
          <p>
            Authentication and subscription status are managed securely via Supabase Auth across Code Blue Bank apps.
            Camera access is used strictly on-device when you open the Smart Camera ECG Scanner. UI preferences
            (Arabic/English language and Dark/Light theme) are saved locally on your device.
          </p>
        </section>

        <section id="delete-account" className="space-y-2 text-sm leading-relaxed text-slate-200">
          <h2 className="text-base font-extrabold text-white">3. Account &amp; Data Deletion (Google Play &amp; App Store)</h2>
          <p>
            You may permanently delete your account and all associated account records (authentication profile,
            daily usage counts, referral profile, and subscription metadata) at any time directly inside the app via{" "}
            <strong>Account Menu &rarr; Settings &rarr; Delete Account Permanently</strong>. Because uploaded ECG
            images are never stored on our servers, zero clinical images exist to retain or erase. You may also
            request deletion by emailing{" "}
            <a href="mailto:support@codebluebank.com" className="text-rose-300 underline">
              support@codebluebank.com
            </a>{" "}
            from your registered email address (processed within 48 hours). Active Google Play subscriptions should
            also be canceled in Google Play Subscriptions to stop future renewals.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-slate-200">
          <h2 className="text-base font-extrabold text-white">4. Medical Disclaimer</h2>
          <p>
            Code Blue: ECG &amp; Sounds is intended strictly for medical education, training, and clinical reference for
            healthcare students and professionals. It is not a certified medical device and must not be used as a
            substitute for independent clinical judgment or emergency care.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-slate-200">
          <h2 className="text-base font-extrabold text-white">5. Contact &amp; Developer</h2>
          <p>
            Developer: <strong>Dr. Mohamed El-Sharkawy</strong> (Code Blue Bank) · Support Email:{" "}
            <a href="mailto:support@codebluebank.com" className="text-rose-300 underline">
              support@codebluebank.com
            </a>{" "}
            · Phone:{" "}
            <a href="tel:+201036074403" className="text-emerald-300 underline">
              +20 103 607 4403 (01036074403)
            </a>{" "}
            · Address: Cairo, Egypt.
          </p>
        </section>
      </div>
    </main>
  );
}
