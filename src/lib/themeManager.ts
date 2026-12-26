/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type ResolvedThemeName = 'night' | 'morning' | 'day' | 'evening';
export type ThemeMode = 'auto' | ResolvedThemeName;

export interface ThemeSpec {
  bg: [number, number, number];
  ac: [number, number, number];
  gl: [number, number, number];
  text: number;
  dim: number;
}

export interface ResolvedTheme extends ThemeSpec {
  name: ResolvedThemeName;
  mode: ThemeMode;
}

export const THEMES: Record<ResolvedThemeName, ThemeSpec> = {
  night:   { bg: [223, 44, 10], ac: [216, 92, 68],  gl: [242, 78, 62], text: 96, dim: 78 },
  morning: { bg: [207, 56, 25], ac: [199, 95, 77],  gl: [32, 94, 62],  text: 98, dim: 86 },
  day:     { bg: [209, 64, 28], ac: [197, 98, 79],  gl: [195, 92, 62], text: 99, dim: 89 },
  evening: { bg: [229, 40, 17], ac: [220, 90, 73],  gl: [338, 86, 64], text: 97, dim: 82 },
};

// [hour, theme] — stable plateaus between identical adjacent entries, smooth blends between different ones
const SCHEDULE: Array<[number, ResolvedThemeName]> = [
  [0, 'night'],
  [5, 'night'],
  [6.5, 'morning'],
  [10.5, 'morning'],
  [12, 'day'],
  [16, 'day'],
  [18.5, 'evening'],
  [20.5, 'evening'],
  [21.5, 'night'],
  [24, 'night'],
];

const smooth = (t: number) => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpHue = (a: number, b: number, t: number) => {
  const d = ((b - a + 540) % 360) - 180;
  return (a + d * t + 360) % 360;
};
const mix3 = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] => [
  lerpHue(a[0], b[0], t),
  lerp(a[1], b[1], t),
  lerp(a[2], b[2], t),
];

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const sNorm = Math.max(0, Math.min(100, s)) / 100;
  const lNorm = Math.max(0, Math.min(100, l)) / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = sNorm * Math.min(lNorm, 1 - lNorm);
  const f = (n: number) => lNorm - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0), f(8), f(4)];
}

function hslToHex(h: number, s: number, l: number): string {
  const [r, g, b] = hslToRgb(h, s, l);
  const toHex = (x: number) => Math.round(x * 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const toLinear = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function contrastRatio(hslA: [number, number, number], hslB: [number, number, number]): number {
  const l1 = relativeLuminance(hslToRgb(...hslA));
  const l2 = relativeLuminance(hslToRgb(...hslB));
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

let hasAuditedContrast = false;

export function auditThemeContrast(): void {
  const isDev = Boolean((import.meta as { env?: { DEV?: boolean } }).env?.DEV);
  if (!isDev || hasAuditedContrast) return;
  hasAuditedContrast = true;

  const surfaceOffsets: Array<[string, number]> = [
    ['--bg-0', 0],
    ['--bg-1', 3],
    ['--bg-2', 6],
    ['--bg-3', 9],
  ];

  (Object.entries(THEMES) as Array<[ResolvedThemeName, ThemeSpec]>).forEach(([name, th]) => {
    const baseBgL = Math.min(34, th.bg[2]);
    const isBright = name === 'day' || name === 'morning';
    const offsets: Array<[string, number]> = isBright
      ? [
          ['--bg-0', 0],
          ['--bg-1', 3],
          ['--bg-2', 1],
          ['--bg-3', 5],
        ]
      : surfaceOffsets;
    const textHsl: [number, number, number] = [214, 100, th.text];
    const dimHsl: [number, number, number] = [214, 45, th.dim];

    offsets.forEach(([surfaceName, offset]) => {
      const bgHsl: [number, number, number] = [th.bg[0], th.bg[1], baseBgL + offset];
      const textCr = contrastRatio(textHsl, bgHsl);
      const dimCr = contrastRatio(dimHsl, bgHsl);

      if (textCr < 4.5) {
        console.warn(`[theme-contrast] Theme "${name}" pair --text on ${surfaceName} failed WCAG AA 4.5:1 (${textCr.toFixed(2)}:1)`);
      }
      if (dimCr < 4.5) {
        console.warn(`[theme-contrast] Theme "${name}" pair --text-dim on ${surfaceName} failed WCAG AA 4.5:1 (${dimCr.toFixed(2)}:1)`);
      }
      if (surfaceName === '--bg-0' || surfaceName === '--bg-1') {
        const acCr = contrastRatio(th.ac, bgHsl);
        if (acCr < 4.5) {
          console.warn(`[theme-contrast] Theme "${name}" pair --accent on ${surfaceName} failed WCAG AA 4.5:1 (${acCr.toFixed(2)}:1)`);
        }
      }
    });
  });
}

function getQueryParam(key: string): string | null {
  if (typeof window === 'undefined') return null;
  const searchParam = new URLSearchParams(window.location.search).get(key);
  if (searchParam !== null) return searchParam;
  const hashIdx = window.location.hash.indexOf('?');
  if (hashIdx !== -1) {
    return new URLSearchParams(window.location.hash.slice(hashIdx)).get(key);
  }
  return null;
}

export function isValidThemeMode(val: string | null): val is ThemeMode {
  return val === 'auto' || val === 'night' || val === 'morning' || val === 'day' || val === 'evening';
}

export function hasHourQueryParam(): boolean {
  const q = getQueryParam('hour');
  if (!q) return false;
  const h = Number(q.split(':')[0]);
  return !Number.isNaN(h);
}

export function readHour(): number {
  if (typeof window === 'undefined') return 12;
  const q = getQueryParam('hour');
  if (q) {
    const parts = q.split(':').map(Number);
    const h = parts[0];
    const m = parts[1] || 0;
    if (!Number.isNaN(h)) {
      const wrapped = ((h % 24) + 24) % 24;
      const total = wrapped + Math.max(0, Math.min(59, m)) / 60;
      return Math.max(0, Math.min(24, h === 24 ? 24 : total));
    }
  }
  const d = new Date();
  return d.getHours() + d.getMinutes() / 60;
}

export function getSavedThemeMode(): ThemeMode {
  const urlTheme = getQueryParam('theme')?.toLowerCase() ?? null;
  if (isValidThemeMode(urlTheme)) {
    return urlTheme;
  }
  if (hasHourQueryParam()) {
    return 'auto';
  }
  try {
    const saved = localStorage.getItem('theme-mode');
    if (isValidThemeMode(saved)) {
      return saved;
    }
  } catch {}
  return 'auto';
}

export function saveThemeMode(mode: ThemeMode): void {
  try {
    localStorage.setItem('theme-mode', mode);
  } catch {}
}

export function resolveTheme(mode: ThemeMode = 'auto'): ResolvedTheme {
  if (mode !== 'auto' && THEMES[mode]) {
    const th = THEMES[mode];
    return {
      ...th,
      bg: [th.bg[0], th.bg[1], Math.min(34, th.bg[2])],
      name: mode,
      mode,
    };
  }

  const t = readHour();
  const idx = SCHEDULE.findIndex((k, i) => i < SCHEDULE.length - 1 && t >= k[0] && t < SCHEDULE[i + 1][0]);
  const safeIdx = idx === -1 ? (t >= 24 ? SCHEDULE.length - 2 : 0) : idx;
  const [h0, n0] = SCHEDULE[safeIdx];
  const [h1, n1] = SCHEDULE[safeIdx + 1];
  const a = THEMES[n0];
  const b = THEMES[n1];
  const p = n0 === n1 || h1 === h0 ? 0 : smooth((t - h0) / (h1 - h0));
  const mixedBg = mix3(a.bg, b.bg, p);

  return {
    bg: [mixedBg[0], mixedBg[1], Math.min(34, mixedBg[2])],
    ac: mix3(a.ac, b.ac, p),
    gl: mix3(a.gl, b.gl, p),
    text: lerp(a.text, b.text, p),
    dim: lerp(a.dim, b.dim, p),
    name: p < 0.5 ? n0 : n1,
    mode: 'auto',
  };
}

export function applyTheme(mode: ThemeMode = 'auto'): ResolvedTheme {
  const th = resolveTheme(mode);
  if (typeof document === 'undefined') return th;

  auditThemeContrast();

  const r = document.documentElement.style;
  const setTriple = (prefix: string, val: [number, number, number]) => {
    r.setProperty(`--${prefix}-h`, val[0].toFixed(1));
    r.setProperty(`--${prefix}-s`, `${val[1].toFixed(1)}%`);
    r.setProperty(`--${prefix}-l`, `${val[2].toFixed(1)}%`);
  };

  setTriple('bg', th.bg);
  setTriple('ac', th.ac);
  setTriple('gl', th.gl);
  r.setProperty('--text-l', `${th.text.toFixed(1)}%`);
  r.setProperty('--dim-l', `${th.dim.toFixed(1)}%`);

  document.documentElement.dataset.theme = th.name;
  document.documentElement.dataset.themeMode = th.mode;
  document.documentElement.dataset.themePhase = th.name;

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', hslToHex(th.bg[0], th.bg[1], th.bg[2]));
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('themechange', { detail: th }));
  }

  return th;
}
