'use client';

import React, { useEffect } from 'react';
import { CloudRain, Moon, Sun } from 'lucide-react';
import { useUIStore } from '@/stores/uiStore';

interface ThemeRainControlsProps {
  isAr?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}

export default function ThemeRainControls({
  isAr = false,
  size = 'sm',
  className = '',
}: ThemeRainControlsProps) {
  const theme = useUIStore((s) => s.theme);
  const rain = useUIStore((s) => s.rain);
  const hydrate = useUIStore((s) => s.hydrate);
  const toggleTheme = useUIStore((s) => s.toggleTheme);
  const toggleRain = useUIStore((s) => s.toggleRain);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  const isLight = theme === 'light';
  const iconCls = size === 'md' ? 'w-4 h-4' : 'w-3.5 h-3.5';
  const padCls = size === 'md' ? 'p-1.5 rounded-lg' : 'p-1.5 rounded-xl';

  const rainTitle = rain
    ? isAr
      ? 'إيقاف المطر'
      : 'Turn off rain'
    : isAr
      ? 'تشغيل المطر'
      : 'Turn on rain';

  const themeTitle =
    theme === 'dark'
      ? isAr
        ? 'الوضع النهاري'
        : 'Switch to Light Mode'
      : isAr
        ? 'الوضع الليلي'
        : 'Switch to Dark Mode';

  return (
    <div className={`inline-flex items-center gap-1 shrink-0 ${className}`}>
      <button
        type="button"
        onClick={toggleRain}
        aria-label={rainTitle}
        aria-pressed={rain}
        title={rainTitle}
        className={`${padCls} border transition cursor-pointer shrink-0 ${
          rain
            ? isLight
              ? 'bg-sky-100/95 hover:bg-sky-200/90 text-sky-800 border-sky-400/80 shadow-sm shadow-sky-300/40'
              : 'bg-sky-500/25 hover:bg-sky-500/35 text-sky-200 border-sky-400/60 shadow-sm shadow-sky-900/50'
            : isLight
              ? 'bg-slate-100/85 hover:bg-slate-200/85 text-slate-700 border-slate-300/80'
              : 'bg-white/5 hover:bg-white/10 text-slate-300 border-white/10'
        }`}
      >
        <CloudRain className={iconCls} />
      </button>

      <button
        type="button"
        onClick={toggleTheme}
        aria-label={themeTitle}
        title={themeTitle}
        className={`${padCls} border transition cursor-pointer shrink-0 ${
          isLight
            ? 'bg-slate-100/85 hover:bg-slate-200/85 text-slate-800 border-slate-300/80'
            : 'bg-white/5 hover:bg-white/10 text-slate-200 border-white/10'
        }`}
      >
        {theme === 'dark' ? <Sun className={iconCls} /> : <Moon className={iconCls} />}
      </button>
    </div>
  );
}
