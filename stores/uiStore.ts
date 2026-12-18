'use client';
import { create } from 'zustand';

export type AppTheme = 'light' | 'dark';

interface UIState {
  theme: AppTheme;
  rain: boolean;
  hydrated: boolean;
  hydrate: () => void;
  setTheme: (next: AppTheme) => void;
  toggleTheme: () => void;
  setRain: (next: boolean) => void;
  toggleRain: () => void;
}

function readInitialTheme(): AppTheme {
  if (typeof window === 'undefined') return 'dark';
  try {
    const saved = localStorage.getItem('codeblue_theme');
    if (saved === 'light' || saved === 'dark') return saved;
    const attr = document.documentElement.dataset.theme;
    if (attr === 'light' || attr === 'dark') return attr;
  } catch {}
  return 'dark';
}

function readInitialRain(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem('sky:rain-override') === 'on';
  } catch {}
  return false;
}

function applyThemeToDom(theme: AppTheme) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem('codeblue_theme', theme);
    localStorage.removeItem('sky:manual-mode');
    localStorage.removeItem('sky:mode-override');
    const root = document.documentElement;
    root.dataset.theme = theme;
    root.classList.toggle('dark', theme === 'dark');
    root.classList.toggle('light', theme === 'light');
  } catch {}
}

function applyRainToSky(rain: boolean) {
  if (typeof window === 'undefined') return;
  try {
    const val = rain ? 'on' : 'off';
    localStorage.setItem('sky:rain-override', val);
    window.dispatchEvent(new CustomEvent('sky:rain', { detail: val }));
  } catch {}
}

function releasePendingVeil() {
  if (typeof window === 'undefined') return;
  try {
    requestAnimationFrame(() => {
      document.documentElement.removeAttribute('data-cb-pending');
    });
  } catch {}
}

// Deterministic SSR-safe defaults prevent React #418 hydration mismatches;
// client components sync localStorage via hydrate() inside useEffect.
export const useUIStore = create<UIState>((set, get) => ({
  theme: 'dark',
  rain: false,
  hydrated: false,

  hydrate: () => {
    if (typeof window === 'undefined') return;
    const savedTheme = readInitialTheme();
    const savedRain = readInitialRain();
    applyThemeToDom(savedTheme);
    set({ theme: savedTheme, rain: savedRain, hydrated: true });
    releasePendingVeil();
  },

  setTheme: (next) => {
    applyThemeToDom(next);
    set({ theme: next, hydrated: true });
  },

  toggleTheme: () => {
    const next: AppTheme = get().theme === 'dark' ? 'light' : 'dark';
    applyThemeToDom(next);
    set({ theme: next, hydrated: true });
  },

  setRain: (next) => {
    applyRainToSky(next);
    set({ rain: next, hydrated: true });
  },

  toggleRain: () => {
    const next = !get().rain;
    applyRainToSky(next);
    set({ rain: next, hydrated: true });
  },
}));
