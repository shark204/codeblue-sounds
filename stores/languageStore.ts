'use client';
import { create } from 'zustand';

export type Locale = 'en' | 'ar';

interface LanguageState {
  locale: Locale;
  hydrated: boolean;
  hydrate: () => void;
  setLocale: (locale: Locale) => void;
  toggleLocale: () => void;
}

function readInitialLocale(): Locale {
  if (typeof window === 'undefined') return 'en';
  try {
    const attr = document.documentElement.dataset.locale;
    if (attr === 'ar' || attr === 'en') return attr;
    const saved = localStorage.getItem('cb_locale') || localStorage.getItem('codeblue_lang');
    if (saved === 'ar' || saved === 'en') return saved;
  } catch {}
  return 'en';
}

function persistLocale(locale: Locale) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem('cb_locale', locale);
    localStorage.setItem('codeblue_lang', locale);
    const root = document.documentElement;
    root.dataset.locale = locale;
    root.lang = locale;
  } catch {}
}

// Deterministic SSR-safe default ('en') prevents React #418 hydration mismatches;
// hydrate() restores saved locale inside useEffect after mount.
export const useLanguageStore = create<LanguageState>((set, get) => ({
  locale: 'en',
  hydrated: false,
  hydrate: () => {
    if (typeof window === 'undefined' || get().hydrated) return;
    const saved = readInitialLocale();
    persistLocale(saved);
    set({ locale: saved, hydrated: true });
  },
  setLocale: (locale) => {
    persistLocale(locale);
    set({ locale, hydrated: true });
  },
  toggleLocale: () =>
    set((s) => {
      const next: Locale = s.locale === 'ar' ? 'en' : 'ar';
      persistLocale(next);
      return { locale: next, hydrated: true };
    }),
}));
