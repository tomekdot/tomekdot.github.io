/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';

interface HeroStar {
  x: number;
  y: number;
  r: number;
  opacity: number;
  color: 'accent' | 'post' | 'tag' | 'muted';
  ph: number;
}

const HERO_STARS: HeroStar[] = [
  { x: 0.14, y: 0.18, r: 1.8, opacity: 0.32, color: 'muted', ph: 0.4 },
  { x: 0.28, y: 0.7, r: 2.0, opacity: 0.28, color: 'muted', ph: 1.1 },
  { x: 0.44, y: 0.26, r: 2.4, opacity: 0.45, color: 'accent', ph: 1.9 },
  { x: 0.56, y: 0.66, r: 2.2, opacity: 0.5, color: 'muted', ph: 2.6 },
  { x: 0.64, y: 0.2, r: 3.1, opacity: 0.72, color: 'accent', ph: 0.8 },
  { x: 0.71, y: 0.48, r: 3.8, opacity: 0.85, color: 'accent', ph: 3.1 },
  { x: 0.78, y: 0.24, r: 2.9, opacity: 0.7, color: 'post', ph: 4.0 },
  { x: 0.85, y: 0.68, r: 3.0, opacity: 0.68, color: 'tag', ph: 4.8 },
  { x: 0.91, y: 0.28, r: 2.7, opacity: 0.62, color: 'accent', ph: 5.2 },
  { x: 0.94, y: 0.54, r: 2.3, opacity: 0.55, color: 'muted', ph: 2.2 },
  { x: 0.61, y: 0.8, r: 2.5, opacity: 0.55, color: 'tag', ph: 3.7 },
  { x: 0.76, y: 0.78, r: 2.8, opacity: 0.65, color: 'post', ph: 1.5 },
  { x: 0.84, y: 0.42, r: 2.8, opacity: 0.7, color: 'post', ph: 5.8 },
];

const HERO_EDGES: Array<[number, number]> = [
  [2, 4],
  [4, 5],
  [5, 6],
  [6, 8],
  [8, 9],
  [5, 12],
  [12, 9],
  [12, 7],
  [5, 3],
  [3, 10],
  [10, 11],
  [11, 7],
  [5, 11],
];

function parseColorRgb(raw: string, fallback: [number, number, number]): [number, number, number] {
  const c = raw.trim();
  if (!c) return fallback;
  if (c.startsWith('#')) {
    const hex = c.slice(1);
    if (hex.length >= 6) {
      return [
        parseInt(hex.slice(0, 2), 16),
        parseInt(hex.slice(2, 4), 16),
        parseInt(hex.slice(4, 6), 16),
      ];
    }
  }
  const hslMatch = c.match(/hsla?\(\s*([\d.]+)[\s,]+([\d.]+)%?[\s,]+([\d.]+)%?/i);
  if (hslMatch) {
    const h = Number(hslMatch[1]);
    const s = Math.max(0, Math.min(100, Number(hslMatch[2]))) / 100;
    const l = Math.max(0, Math.min(100, Number(hslMatch[3]))) / 100;
    const k = (n: number) => (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
  }
  return fallback;
}

function rgba([r, g, b]: [number, number, number], a: number): string {
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

export default function HeroBackdrop() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    const syncVisibility = () => {
      setIsPaused(document.hidden);
    };
    syncVisibility();
    document.addEventListener('visibilitychange', syncVisibility);
    return () => document.removeEventListener('visibilitychange', syncVisibility);
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduceQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let reduce = Boolean(reduceQuery?.matches);
    let w = 0;
    let h = 0;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let rafId = 0;
    let isVisible = true;
    let tSec = 0;
    let lastMs = performance.now();
    let lastDrawMs = 0;

    let themeName: 'morning' | 'day' | 'evening' | 'night' = 'night';
    let colors = {
      accent: [56, 189, 248] as [number, number, number],
      glow: [99, 102, 241] as [number, number, number],
      edge: [147, 197, 253] as [number, number, number],
      muted: [159, 179, 217] as [number, number, number],
    };

    const readColors = () => {
      const dsTheme = document.documentElement.dataset.theme;
      if (dsTheme === 'morning' || dsTheme === 'day' || dsTheme === 'evening' || dsTheme === 'night') {
        themeName = dsTheme;
      } else {
        themeName = 'night';
      }
      const s = getComputedStyle(document.documentElement);
      const glH = Number.parseFloat(s.getPropertyValue('--gl-h')) || 245;
      const glS = Number.parseFloat(s.getPropertyValue('--gl-s')) || 80;
      const glL = Number.parseFloat(s.getPropertyValue('--gl-l')) || 60;
      colors = {
        accent: parseColorRgb(s.getPropertyValue('--accent'), [56, 189, 248]),
        glow: parseColorRgb(`hsl(${glH}, ${glS}%, ${glL}%)`, [99, 102, 241]),
        edge: parseColorRgb(s.getPropertyValue('--border-strong'), [147, 197, 253]),
        muted: parseColorRgb(s.getPropertyValue('--text-dim'), [159, 179, 217]),
      };
    };

    let textClearBox: { x: number; y: number; w: number; h: number } | null = null;

    const measureTextClearBox = () => {
      const headerEl = container.parentElement;
      const canvasRect = canvas.getBoundingClientRect();
      if (!headerEl || canvasRect.width <= 0 || canvasRect.height <= 0) {
        textClearBox = null;
        return;
      }

      const targets = headerEl.querySelectorAll<HTMLElement>('[data-hero-clear], h1, #app_profile_hero p, #hero_cta_projects');
      if (targets.length === 0) {
        textClearBox = null;
        return;
      }

      let minL = Infinity;
      let minT = Infinity;
      let maxR = -Infinity;
      let maxB = -Infinity;
      targets.forEach((el) => {
        const rect = el.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        minL = Math.min(minL, rect.left - canvasRect.left);
        minT = Math.min(minT, rect.top - canvasRect.top);
        maxR = Math.max(maxR, rect.right - canvasRect.left);
        maxB = Math.max(maxB, rect.bottom - canvasRect.top);
      });

      if (!Number.isFinite(minL) || !Number.isFinite(maxR)) {
        textClearBox = null;
        return;
      }

      textClearBox = {
        x: minL,
        y: minT,
        w: Math.max(1, maxR - minL),
        h: Math.max(1, maxB - minT),
      };
    };

    const draw = (timeSec: number) => {
      if (w <= 0 || h <= 0) return;
      ctx.clearRect(0, 0, w, h);

      const isTabletOrSmaller = w < 1024;

      // Elevation & palette of the celestial body based on time-of-day theme
      const sunYRatio =
        themeName === 'day'
          ? 0.22
          : themeName === 'morning'
            ? 0.56
            : themeName === 'evening'
              ? 0.64
              : 0.28;
      const sunXRatio = isTabletOrSmaller ? 0.86 : themeName === 'day' ? 0.8 : 0.84;
      const sunX = w * sunXRatio;
      const sunY = h * sunYRatio;
      const breathe = reduce ? 0 : Math.sin(timeSec * 0.85) * 0.06;
      const sunDiscR = Math.max(13, Math.min(26, Math.min(w, h) * (themeName === 'day' ? 0.085 : 0.072)));

      const orbRgb: [number, number, number] =
        themeName === 'morning'
          ? [251, 191, 36]
          : themeName === 'day'
            ? [253, 224, 71]
            : themeName === 'evening'
              ? [244, 114, 182]
              : [191, 219, 254];

      // Broad calm atmospheric glow around the celestial anchor
      const haloR = sunDiscR * (themeName === 'day' ? 6.2 : 5.2);
      const haloGrad = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, haloR);
      haloGrad.addColorStop(0, rgba(orbRgb, (themeName === 'night' ? 0.16 : 0.26) + breathe * 0.25));
      haloGrad.addColorStop(0.38, rgba(colors.glow, themeName === 'night' ? 0.08 : 0.14));
      haloGrad.addColorStop(1, rgba(colors.glow, 0));
      ctx.fillStyle = haloGrad;
      ctx.beginPath();
      ctx.arc(sunX, sunY, haloR, 0, Math.PI * 2);
      ctx.fill();

      // Gentle solar/lunar disc + inner core ring
      const discGrad = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, sunDiscR);
      discGrad.addColorStop(0, rgba(orbRgb, themeName === 'night' ? 0.42 : 0.55));
      discGrad.addColorStop(0.7, rgba(orbRgb, themeName === 'night' ? 0.18 : 0.25));
      discGrad.addColorStop(1, rgba(orbRgb, 0));
      ctx.fillStyle = discGrad;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunDiscR, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = rgba(orbRgb, themeName === 'night' ? 0.22 : 0.34);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunDiscR * (1.35 + breathe * 0.5), 0, Math.PI * 2);
      ctx.stroke();

      const cx = isTabletOrSmaller ? w * 0.85 : w * 0.81;
      const cy = isTabletOrSmaller ? h * 0.38 : h * 0.5;
      const rotCW = reduce ? 0 : (timeSec / 75) * Math.PI * 2;
      const rotCCW = reduce ? 0 : -(timeSec / 92) * Math.PI * 2;

      // Subtle concentric orbital rings around the hero constellation core
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rotCW);
      ctx.strokeStyle = rgba(colors.edge, 0.28);
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.ellipse(0, 0, w * 0.12, h * 0.32, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rotCCW);
      ctx.strokeStyle = rgba(colors.edge, 0.22);
      ctx.lineWidth = 1;
      ctx.setLineDash([5, 7]);
      ctx.beginPath();
      ctx.ellipse(0, 0, w * 0.19, h * 0.48, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      const coords = HERO_STARS.map((st, idx) => {
        const dx = reduce ? 0 : Math.cos((timeSec * 2 * Math.PI) / (16 + idx) + st.ph) * 2.5;
        const dy = reduce ? 0 : Math.sin((timeSec * 2 * Math.PI) / (19 + idx) + st.ph) * 2.5;
        const shiftedX = 0.56 + st.x * 0.42;
        return [shiftedX * w + dx, st.y * h + dy] as const;
      });

      // Edges
      ctx.lineWidth = 1;
      ctx.strokeStyle = rgba(colors.edge, 0.34);
      HERO_EDGES.forEach(([a, b]) => {
        ctx.beginPath();
        ctx.moveTo(coords[a][0], coords[a][1]);
        ctx.lineTo(coords[b][0], coords[b][1]);
        ctx.stroke();
      });

      // Stars
      HERO_STARS.forEach((st, idx) => {
        const [x, y] = coords[idx];
        const rgb: [number, number, number] =
          st.color === 'accent'
            ? colors.accent
            : st.color === 'post'
              ? [74, 222, 128]
              : st.color === 'tag'
                ? [167, 139, 250]
                : colors.muted;

        const g = ctx.createRadialGradient(x, y, 0, x, y, st.r * 3);
        g.addColorStop(0, rgba(rgb, st.opacity * 0.45));
        g.addColorStop(1, rgba(rgb, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, st.r * 3, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = rgba(rgb, st.opacity);
        ctx.beginPath();
        ctx.arc(x, y, st.r, 0, Math.PI * 2);
        ctx.fill();
      });

      // Strictly fade out stars and orbital lines behind hero title, tagline ("tooling."), and CTAs
      if (textClearBox) {
        const padX = 36;
        const padY = 24;
        const ex = textClearBox.x + textClearBox.w * 0.5;
        const ey = textClearBox.y + textClearBox.h * 0.5;
        const rx = textClearBox.w * 0.5 + padX;
        const ry = textClearBox.h * 0.5 + padY;

        ctx.save();
        ctx.globalCompositeOperation = 'destination-out';
        ctx.translate(ex, ey);
        ctx.scale(rx, ry);
        const clearGrad = ctx.createRadialGradient(0, 0, 0.45, 0, 0, 1.05);
        clearGrad.addColorStop(0, 'rgba(0, 0, 0, 1)');
        clearGrad.addColorStop(0.75, 'rgba(0, 0, 0, 0.92)');
        clearGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = clearGrad;
        ctx.beginPath();
        ctx.arc(0, 0, 1.06, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    };

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = r.width;
      h = r.height;
      const tw = Math.max(1, Math.round(w * dpr));
      const th = Math.max(1, Math.round(h * dpr));
      if (canvas.width !== tw || canvas.height !== th) {
        canvas.width = tw;
        canvas.height = th;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      measureTextClearBox();
      draw(tSec);
    };

    const tick = (nowMs: number) => {
      rafId = window.requestAnimationFrame(tick);
      if (!isVisible || document.hidden || reduce) {
        lastMs = nowMs;
        return;
      }
      const minFrameMs = w < 768 ? 32 : 15.5;
      if (nowMs - lastDrawMs < minFrameMs) return;
      const dt = Math.min(0.05, Math.max(0, (nowMs - lastMs) / 1000));
      lastMs = nowMs;
      lastDrawMs = nowMs;
      tSec += dt;
      draw(tSec);
    };

    let dppxMql: MediaQueryList | null = null;
    const watchDpr = () => {
      dppxMql?.removeEventListener?.('change', handleDprChange);
      if (typeof window.matchMedia === 'function') {
        dppxMql = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
        dppxMql.addEventListener?.('change', handleDprChange);
      }
    };
    const handleDprChange = () => {
      resize();
      watchDpr();
    };

    const handleThemeChange = () => {
      readColors();
      draw(tSec);
    };

    const handleReduce = (e: MediaQueryListEvent) => {
      reduce = e.matches;
      draw(tSec);
    };

    let initRafId = 0;
    const init = () => {
      readColors();
      resize();
      watchDpr();
      if (!reduce) {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    initRafId = window.requestAnimationFrame(init);

    const ro = new ResizeObserver(resize);
    ro.observe(container);
    if (container.parentElement) {
      ro.observe(container.parentElement);
    }

    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver((entries) => {
            isVisible = entries.some((entry) => entry.isIntersecting);
            if (isVisible) {
              lastMs = performance.now();
              draw(tSec);
            }
          })
        : null;
    io?.observe(canvas);

    const mo = new MutationObserver(() => {
      handleThemeChange();
    });
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'style'],
    });

    window.addEventListener('themechange', handleThemeChange);
    reduceQuery?.addEventListener?.('change', handleReduce);

    return () => {
      window.cancelAnimationFrame(initRafId);
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      io?.disconnect();
      mo.disconnect();
      dppxMql?.removeEventListener?.('change', handleDprChange);
      window.removeEventListener('themechange', handleThemeChange);
      reduceQuery?.removeEventListener?.('change', handleReduce);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
    >
      {/* Dynamic time-of-day radial aurora glow */}
      <div
        className={`hero-aurora-drift absolute -top-24 right-[-6%] w-[480px] sm:w-[680px] h-[290px] sm:h-[360px] rounded-full ${
          isPaused ? 'hero-aurora-paused' : ''
        }`}
        style={{
          background:
            'radial-gradient(circle at 65% 45%, hsl(var(--gl-h) var(--gl-s) var(--gl-l) / 0.24) 0%, hsl(var(--ac-h) var(--ac-s) var(--ac-l) / 0.12) 45%, transparent 72%)',
        }}
      />
      <div
        className={`hero-aurora-drift absolute -bottom-28 left-[12%] w-[380px] h-[230px] rounded-full ${
          isPaused ? 'hero-aurora-paused' : ''
        }`}
        style={{
          animationDelay: '-6s',
          background:
            'radial-gradient(circle at 40% 50%, hsl(var(--ac-h) var(--ac-s) var(--ac-l) / 0.12) 0%, hsl(var(--gl-h) var(--gl-s) var(--gl-l) / 0.06) 45%, transparent 72%)',
        }}
      />

      {/* Crisp HiDPI Canvas Constellation starfield balanced on the right perimeter */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full block opacity-80 md:opacity-90"
        style={{
          maskImage:
            'linear-gradient(90deg, rgba(0, 0, 0, 0) 0%, rgba(0, 0, 0, 0.08) 46%, rgba(0, 0, 0, 0.65) 72%, rgba(0, 0, 0, 1) 88%)',
          WebkitMaskImage:
            'linear-gradient(90deg, rgba(0, 0, 0, 0) 0%, rgba(0, 0, 0, 0.08) 46%, rgba(0, 0, 0, 0.65) 72%, rgba(0, 0, 0, 1) 88%)',
        }}
      />

      {/* Bottom edge subtle fade into page canvas */}
      <div className="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-theme-bg0/75 to-transparent" />
    </div>
  );
}
