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

export const useUIStore = create<UIState>((set, get) => ({
  theme: 'dark',
  rain: false,
  hydrated: false,

  hydrate: () => {
    if (typeof window === 'undefined' || get().hydrated) return;
    let savedTheme: AppTheme = 'dark';
    let savedRain = false;
    try {
      const t = localStorage.getItem('codeblue_theme');
      if (t === 'light' || t === 'dark') savedTheme = t;
      else if (document.documentElement.dataset.theme === 'light') savedTheme = 'light';
      savedRain = localStorage.getItem('sky:rain-override') === 'on';
    } catch {}
    applyThemeToDom(savedTheme);
    set({ theme: savedTheme, rain: savedRain, hydrated: true });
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
