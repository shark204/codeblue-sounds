"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Smartphone, Download, Share, PlusSquare, X, CheckCircle2 } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const PLAY_STORE_URL = process.env.NEXT_PUBLIC_PLAY_STORE_URL || "";

export function InstallAppButton({
  isAr,
  isLight,
}: {
  isAr: boolean;
  isLight: boolean;
}) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    try {
      const standalone =
        window.matchMedia("(display-mode: standalone)").matches ||
        Boolean((window.navigator as unknown as { standalone?: boolean }).standalone);
      if (standalone) {
        setIsInstalled(true);
        return;
      }
      const ua = window.navigator.userAgent.toLowerCase();
      setIsIos(/iphone|ipad|ipod/.test(ua));
      setIsAndroid(/android/.test(ua));
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.register("/sw.js").catch(() => {});
      }
    } catch {}

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setGuideOpen(false);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isAndroid && PLAY_STORE_URL) {
      window.open(PLAY_STORE_URL, "_blank", "noopener,noreferrer");
      return;
    }
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") setIsInstalled(true);
      setDeferredPrompt(null);
      return;
    }
    setGuideOpen(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-bold whitespace-nowrap shrink-0 transition cursor-pointer ${
          isLight
            ? "bg-rose-50 hover:bg-rose-100 text-[#9f1239] border-rose-300"
            : "bg-[#be123c]/25 hover:bg-[#be123c]/40 text-rose-100 border-rose-400/45"
        }`}
        title={isAr ? "تحميل التطبيق للأندرويد والآيفون" : "Install App (Android & iPhone)"}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden sm:inline">
          {isAr ? "تحميل التطبيق" : "Install App"}
        </span>
      </button>

      {guideOpen &&
        mounted &&
        createPortal(
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md"
            dir={isAr ? "rtl" : "ltr"}
            onClick={() => setGuideOpen(false)}
          >
            <div
              className={`relative w-full max-w-sm rounded-3xl border p-5 shadow-2xl space-y-4 ${
                isLight
                  ? "border-rose-200 bg-white text-slate-900"
                  : "border-rose-400/30 bg-slate-950/98 text-slate-100"
              }`}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                aria-label="Close"
                className={`absolute top-4 ltr:right-4 rtl:left-4 rounded-xl border p-1.5 cursor-pointer ${
                  isLight
                    ? "border-slate-200 bg-slate-100 text-slate-600"
                    : "border-white/10 bg-white/5 text-slate-300"
                }`}
              >
                <X className="h-4 w-4" />
              </button>

              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#be123c]/20 border border-rose-400/35 text-rose-400">
                  <Smartphone className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold">
                    {isAr ? "تثبيت تطبيق Code Blue ECG" : "Install Code Blue ECG"}
                  </h3>
                  <p className={`text-xs ${isLight ? "text-slate-500" : "text-slate-400"}`}>
                    {isIos
                      ? isAr
                        ? "للآيفون والآيباد (Safari)"
                        : "For iPhone & iPad (Safari)"
                      : isAr
                        ? "للأندرويد والكمبيوتر (Chrome)"
                        : "For Android & Desktop (Chrome)"}
                  </p>
                </div>
              </div>

              {isIos ? (
                <ol className="space-y-2.5 text-xs leading-relaxed">
                  <li className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-rose-500/10 p-3">
                    <Share className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                    <span>
                      {isAr
                        ? "1. اضغط على زر المشاركة (Share ⬆) أسفل متصفح Safari."
                        : "1. Tap the Share button at the bottom of Safari."}
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-rose-500/10 p-3">
                    <PlusSquare className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                    <span>
                      {isAr
                        ? '2. اختر "إضافة إلى الشاشة الرئيسية" (Add to Home Screen) ثم اضغط إضافة.'
                        : '2. Scroll down, tap "Add to Home Screen", then tap Add.'}
                    </span>
                  </li>
                </ol>
              ) : (
                <ol className="space-y-2.5 text-xs leading-relaxed">
                  <li className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-rose-500/10 p-3">
                    <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>
                      {isAr
                        ? "1. افتح قائمة المتصفح (⋮) في الأعلى في Google Chrome."
                        : "1. Tap the browser menu (⋮) in Google Chrome."}
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-rose-500/10 p-3">
                    <Download className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                    <span>
                      {isAr
                        ? '2. اختر "تثبيت التطبيق" (Install App / Add to Home screen) ليظهر كأيقونة مستقلة.'
                        : '2. Tap "Install App" or "Add to Home screen" for full-screen native access.'}
                    </span>
                  </li>
                </ol>
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
