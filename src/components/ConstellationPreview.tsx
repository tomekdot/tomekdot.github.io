/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Sparkles, ArrowUpRight } from 'lucide-react';
import { BlogPost } from '../types';
import { formatDisplayDate } from '../lib/repoUtils';

interface ConstellationPreviewProps {
  posts: BlogPost[];
  lang: 'en' | 'pl';
  onOpenGalaxy: () => void;
}

interface GraphNode {
  id: string;
  lx: number; // fixed logical coordinate X centered near 0
  ly: number; // fixed logical coordinate Y centered near 0
  type: 'center' | 'post' | 'tag';
  title: string;
  date?: string;
  ph: number;
  amp: number;
  per: number;
  staggerMs: number;
}

interface HoveredInfo {
  idx: number;
  title: string;
  date?: string;
  type: 'center' | 'post' | 'tag';
  x: number;
  y: number;
}

function parseColorRgb(raw: string, fallback: [number, number, number]): [number, number, number] {
  const c = raw.trim();
  if (!c) return fallback;

  if (c.startsWith('#')) {
    const hex = c.slice(1);
    if (hex.length === 3) {
      return [
        parseInt(hex[0] + hex[0], 16),
        parseInt(hex[1] + hex[1], 16),
        parseInt(hex[2] + hex[2], 16),
      ];
    }
    if (hex.length >= 6) {
      return [
        parseInt(hex.slice(0, 2), 16),
        parseInt(hex.slice(2, 4), 16),
        parseInt(hex.slice(4, 6), 16),
      ];
    }
  }

  const rgbMatch = c.match(/rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i);
  if (rgbMatch) {
    return [Number(rgbMatch[1]), Number(rgbMatch[2]), Number(rgbMatch[3])];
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

function rgba([r, g, b]: [number, number, number], alpha: number): string {
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

// Deterministic pseudo-random in [0, 1) so layout stays crisp and predictable across renders
function seeded(i: number, salt = 1): number {
  const x = Math.sin((i + 1) * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export default function ConstellationPreview({
  posts,
  lang,
  onOpenGalaxy,
}: ConstellationPreviewProps) {
  const plotRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const isCardHoveredRef = useRef(false);
  const [isCardHovered, setIsCardHovered] = useState(false);
  const [hoveredInfo, setHoveredInfo] = useState<HoveredInfo | null>(null);

  const graph = useMemo(() => {
    const tagPostIndices = new Map<string, number[]>();
    posts.forEach((p, pIdx) => {
      p.tags.forEach((tag) => {
        const list = tagPostIndices.get(tag) || [];
        list.push(pIdx);
        tagPostIndices.set(tag, list);
      });
    });

    const uniqueTags = Array.from(tagPostIndices.keys());

    // Build initial radial coordinates centered at (0, 0)
    const rawNodes: Array<{
      id: string;
      lx: number;
      ly: number;
      type: 'center' | 'post' | 'tag';
      title: string;
      date?: string;
    }> = [];

    // Index 0: Core Center Node
    rawNodes.push({
      id: 'core:constellation',
      lx: 0,
      ly: 0,
      type: 'center',
      title: lang === 'en' ? 'Constellation Core' : 'Rdzeń Constellation',
    });

    // Indices 1..posts.length: Posts on balanced inner circle (fixed logical coordinates)
    const postAngles: number[] = [];
    posts.forEach((post, pIdx) => {
      const angle = (pIdx / Math.max(1, posts.length)) * Math.PI * 2 - Math.PI * 0.35;
      postAngles.push(angle);
      const radius = 0.46 + (pIdx % 2 === 0 ? 0.04 : -0.04);
      rawNodes.push({
        id: `post:${post.id}`,
        lx: Math.cos(angle) * radius,
        ly: Math.sin(angle) * radius,
        type: 'post',
        title: lang === 'en' ? post.titleEn : post.titlePl,
        date: post.date,
      });
    });

    // Group tags angularly near their primary connected post so links read clearly without tangles
    const indexedTags = uniqueTags
      .map((tag, origIdx) => {
        const connectedPosts = tagPostIndices.get(tag) || [0];
        let avgSin = 0;
        let avgCos = 0;
        connectedPosts.forEach((pIdx) => {
          avgSin += Math.sin(postAngles[pIdx] ?? 0);
          avgCos += Math.cos(postAngles[pIdx] ?? 0);
        });
        const preferredAngle = Math.atan2(avgSin, avgCos);
        return { tag, origIdx, connectedPosts, preferredAngle };
      })
      .sort((a, b) => a.preferredAngle - b.preferredAngle);

    const tagNodeIndexMap = new Map<string, number>();
    indexedTags.forEach((item, sortedIdx) => {
      const uniformAngle = (sortedIdx / Math.max(1, indexedTags.length)) * Math.PI * 2 - Math.PI * 0.85;
      const blendedAngle = uniformAngle + Math.sin(item.preferredAngle - uniformAngle) * 0.16;
      const radialJitter = 0.9 + ((sortedIdx % 3) - 1) * 0.1;
      const nodeIdx = rawNodes.length;
      tagNodeIndexMap.set(item.tag, nodeIdx);
      rawNodes.push({
        id: `tag:${item.tag}`,
        lx: Math.cos(blendedAngle) * radialJitter,
        ly: Math.sin(blendedAngle) * radialJitter,
        type: 'tag',
        title: `#${item.tag}`,
      });
    });

    // Links: core -> posts, posts -> tags
    const links: Array<[number, number]> = [];
    posts.forEach((post, pIdx) => {
      const postNodeIdx = 1 + pIdx;
      links.push([0, postNodeIdx]);
      post.tags.forEach((tag) => {
        const tagNodeIdx = tagNodeIndexMap.get(tag);
        if (tagNodeIdx !== undefined) {
          links.push([postNodeIdx, tagNodeIdx]);
        }
      });
    });

    // Compute exact logical bounding box (symmetric enough to keep core centered)
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    rawNodes.forEach((n) => {
      if (n.lx < minX) minX = n.lx;
      if (n.lx > maxX) maxX = n.lx;
      if (n.ly < minY) minY = n.ly;
      if (n.ly > maxY) maxY = n.ly;
    });
    const bw = Math.max(0.2, maxX - minX);
    const bh = Math.max(0.2, maxY - minY);
    const cxLog = (minX + maxX) / 2;
    const cyLog = (minY + maxY) / 2;

    const nodes: GraphNode[] = rawNodes.map((n, i) => ({
      id: n.id,
      lx: n.lx,
      ly: n.ly,
      type: n.type,
      title: n.title,
      date: n.date,
      ph: seeded(i, 1) * Math.PI * 2,
      amp: n.type === 'center' ? 1.5 : 3 + seeded(i, 2) * 3,
      per: 12 + seeded(i, 3) * 12,
      staggerMs: Math.min(360, i * 19),
    }));

    return {
      nodes,
      links,
      bw,
      bh,
      cxLog,
      cyLog,
      postsCount: posts.length,
      tagsCount: uniqueTags.length,
    };
  }, [posts, lang]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const plotEl = plotRef.current;
    if (!canvas || !plotEl) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduceMotionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let reduce = Boolean(reduceMotionQuery?.matches);

    let w = 0;
    let h = 0;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let rafId = 0;
    let isVisible = true;
    let hoverIdx = -1;

    // Smooth phase accumulator so card hover 1.5x speedup never jumps node positions
    let animSeconds = 0;
    let lastFrameMs = performance.now();
    let lastDrawMs = 0;
    const entryStartMs = performance.now();

    // Signal particle state
    let signalLinkIdx = 0;
    let signalStartMs = entryStartMs + 900;
    const signalIntervalMs = 2400;
    const signalTravelMs = 950;

    // Theme-aware cached RGB tuples updated on 'themechange'
    let colors = {
      post: [74, 222, 128] as [number, number, number],
      tag: [167, 139, 250] as [number, number, number],
      center: [56, 189, 248] as [number, number, number],
      link: [96, 165, 250] as [number, number, number],
      ring: [147, 197, 253] as [number, number, number],
    };

    const readThemeColors = () => {
      const style = getComputedStyle(document.documentElement);
      const accentRaw = style.getPropertyValue('--accent');
      const blue400Raw = style.getPropertyValue('--blue-400');
      const borderStrongRaw = style.getPropertyValue('--border-strong');

      colors = {
        post: [74, 222, 128],
        tag: [167, 139, 250],
        center: parseColorRgb(accentRaw, [56, 189, 248]),
        link: parseColorRgb(blue400Raw, [96, 165, 250]),
        ring: parseColorRgb(borderStrongRaw, [147, 197, 253]),
      };
    };

    const getUniformScale = () => {
      const pad = 22;
      const availW = Math.max(40, w - pad * 2);
      const availH = Math.max(40, h - pad * 2);
      const fitScale = Math.min(availW / graph.bw, availH / graph.bh);
      const cap = 1.3 * (Math.min(w, h) / 2);
      return Math.max(12, Math.min(fitScale, cap));
    };

    const computePos = (n: GraphNode, tSec: number, uniformScale: number): [number, number] => {
      const a = tSec * ((Math.PI * 2) / n.per) + n.ph;
      const dx = reduce ? 0 : Math.cos(a) * n.amp;
      const dy = reduce ? 0 : Math.sin(a * 0.83) * n.amp;
      return [
        w / 2 + (n.lx - graph.cxLog) * uniformScale + dx,
        h / 2 + (n.ly - graph.cyLog) * uniformScale + dy,
      ];
    };

    const draw = (nowMs: number, tSec: number) => {
      if (w <= 0 || h <= 0) return;
      ctx.clearRect(0, 0, w, h);

      const s = getUniformScale();
      const positions = graph.nodes.map((n) => computePos(n, tSec, s));
      const [cx, cy] = positions[0] || [w / 2, h / 2];

      const linkedSet = new Set<number>();
      if (hoverIdx >= 0) {
        graph.links.forEach(([a, b]) => {
          if (a === hoverIdx) linkedSet.add(b);
          if (b === hoverIdx) linkedSet.add(a);
        });
      }

      // Faint rotating circular orbital rings around core center (uniform radius, zero axis distortion)
      const maxRingR = Math.max(24, Math.min(w, h) / 2 - 14);
      const innerR = Math.min(0.46 * s, maxRingR * 0.56);
      const outerR = Math.min(0.92 * s, maxRingR);

      const rotCW = reduce ? 0 : (tSec / 68) * Math.PI * 2;
      const rotCCW = reduce ? 0 : -(tSec / 86) * Math.PI * 2;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rotCW);
      ctx.strokeStyle = rgba(colors.ring, 0.22);
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, innerR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rotCCW);
      ctx.strokeStyle = rgba(colors.ring, 0.16);
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, outerR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Links (1px crisp, --blue-400 at 25-35% alpha)
      ctx.lineWidth = 1;
      graph.links.forEach(([a, b], idx) => {
        const nodeA = graph.nodes[a];
        const nodeB = graph.nodes[b];
        const elapsedA = reduce ? 1 : Math.max(0, Math.min(1, (nowMs - entryStartMs - nodeA.staggerMs) / 240));
        const elapsedB = reduce ? 1 : Math.max(0, Math.min(1, (nowMs - entryStartMs - nodeB.staggerMs) / 240));
        const linkEntry = Math.min(elapsedA, elapsedB);
        if (linkEntry <= 0.01) return;

        const isActive = hoverIdx < 0 || a === hoverIdx || b === hoverIdx;
        const baseAlpha = hoverIdx >= 0 ? (isActive ? 0.82 : 0.08) : 0.3;
        ctx.strokeStyle = rgba(colors.link, baseAlpha * linkEntry);
        ctx.beginPath();
        ctx.moveTo(positions[a][0], positions[a][1]);
        ctx.lineTo(positions[b][0], positions[b][1]);
        ctx.stroke();

        // Draw travelling "signal" particle along the chosen link
        if (!reduce && idx === signalLinkIdx && graph.links.length > 0) {
          const dtSig = nowMs - signalStartMs;
          if (dtSig >= 0 && dtSig <= signalTravelMs) {
            const p = dtSig / signalTravelMs;
            const eased = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
            const sx = positions[a][0] + (positions[b][0] - positions[a][0]) * eased;
            const sy = positions[a][1] + (positions[b][1] - positions[a][1]) * eased;
            const fade = Math.sin(p * Math.PI);

            const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, 8);
            sg.addColorStop(0, rgba(colors.center, 0.75 * fade));
            sg.addColorStop(1, rgba(colors.center, 0));
            ctx.fillStyle = sg;
            ctx.beginPath();
            ctx.arc(sx, sy, 8, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = rgba([255, 255, 255], 0.9 * fade);
            ctx.beginPath();
            ctx.arc(sx, sy, 1.8, 0, Math.PI * 2);
            ctx.fill();
          } else if (dtSig > signalIntervalMs) {
            signalStartMs = nowMs;
            signalLinkIdx = Math.floor(Math.random() * graph.links.length);
          }
        }
      });

      // Nodes
      graph.nodes.forEach((n, i) => {
        const [x, y] = positions[i];
        const rawProg = reduce ? 1 : Math.max(0, Math.min(1, (nowMs - entryStartMs - n.staggerMs) / 240));
        if (rawProg <= 0) return;

        // Cubic easeOut for entry animation (<= 600ms total)
        const entryEase = 1 - Math.pow(1 - rawProg, 3);
        const dim = hoverIdx >= 0 && i !== hoverIdx && !linkedSet.has(i);
        const nodeAlpha = (dim ? 0.3 : 1) * entryEase;

        const pulse = n.type === 'center' && !reduce
          ? 1 + 0.075 * (1 + Math.sin((tSec * Math.PI * 2) / 4))
          : 1;
        const baseR = n.type === 'center' ? 7 : 5;
        const hoverScale = i === hoverIdx ? 1.4 : 1;
        const r = baseR * pulse * hoverScale * (0.4 + 0.6 * entryEase);

        const rgb =
          n.type === 'post'
            ? colors.post
            : n.type === 'tag'
              ? colors.tag
              : colors.center;

        // Soft radial glow drawn cleanly in-canvas (never CSS filter: blur)
        const glowRadius = r * (i === hoverIdx ? 3.2 : 2.6);
        const g = ctx.createRadialGradient(x, y, 0, x, y, glowRadius);
        g.addColorStop(0, rgba(rgb, (i === hoverIdx ? 0.45 : 0.28) * nodeAlpha));
        g.addColorStop(1, rgba(rgb, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, glowRadius, 0, Math.PI * 2);
        ctx.fill();

        // Node glyph (diamond for tags, circle for posts & center)
        ctx.fillStyle = rgba(rgb, nodeAlpha);
        ctx.beginPath();
        if (n.type === 'tag') {
          const dr = r * 1.15;
          ctx.moveTo(x, y - dr);
          ctx.lineTo(x + dr, y);
          ctx.lineTo(x, y + dr);
          ctx.lineTo(x - dr, y);
          ctx.closePath();
        } else {
          ctx.arc(x, y, r, 0, Math.PI * 2);
        }
        ctx.fill();

        // Crisp subtle dark core border ring on highlighted or post/tag nodes
        if (i === hoverIdx || linkedSet.has(i)) {
          ctx.strokeStyle = rgba([255, 255, 255], 0.85 * nodeAlpha);
          ctx.lineWidth = 1.25;
          ctx.stroke();
        }
      });
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = rect.width;
      h = rect.height;
      const targetW = Math.max(1, Math.round(w * dpr));
      const targetH = Math.max(1, Math.round(h * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw(performance.now(), animSeconds);
    };

    const tick = (nowMs: number) => {
      rafId = window.requestAnimationFrame(tick);

      if (!isVisible || document.hidden || reduce) {
        lastFrameMs = nowMs;
        return;
      }

      // Cap redraw frequency cleanly (30fps on small mobile viewports, 60fps on desktop)
      const minFrameMs = w < 768 ? 32 : 15.5;
      if (nowMs - lastDrawMs < minFrameMs) return;
      const dtSec = Math.min(0.05, Math.max(0, (nowMs - lastFrameMs) / 1000));
      lastFrameMs = nowMs;
      lastDrawMs = nowMs;

      animSeconds += dtSec * (isCardHoveredRef.current ? 1.5 : 1);
      draw(nowMs, animSeconds);
    };

    // Hit-test pointer against current animated node positions
    const handlePointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const s = getUniformScale();

      let bestIdx = -1;
      let bestDist = 14;
      graph.nodes.forEach((n, i) => {
        const [nx, ny] = computePos(n, animSeconds, s);
        const d = Math.hypot(nx - mx, ny - my);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      });

      if (bestIdx !== hoverIdx) {
        hoverIdx = bestIdx;
        if (bestIdx >= 0) {
          const hit = graph.nodes[bestIdx];
          const [hx, hy] = computePos(hit, animSeconds, s);
          canvas.style.cursor = 'pointer';
          setHoveredInfo({
            idx: bestIdx,
            title: hit.title,
            date: hit.date,
            type: hit.type,
            x: hx,
            y: hy,
          });
        } else {
          canvas.style.cursor = 'pointer';
          setHoveredInfo(null);
        }
        if (reduce) draw(performance.now(), animSeconds);
      }
    };

    const handlePointerLeave = () => {
      if (hoverIdx !== -1) {
        hoverIdx = -1;
        setHoveredInfo(null);
        if (reduce) draw(performance.now(), animSeconds);
      }
    };

    // DPR zoom change observer (re-arms automatically whenever DPR shifts across 90%/110% zoom)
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
      readThemeColors();
      draw(performance.now(), animSeconds);
    };

    const handleReduceChange = (e: MediaQueryListEvent) => {
      reduce = e.matches;
      draw(performance.now(), animSeconds);
    };

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        lastFrameMs = performance.now();
        draw(lastFrameMs, animSeconds);
      }
    };

    let initRafId = 0;
    const init = () => {
      readThemeColors();
      resize();
      watchDpr();
      if (!reduce) {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    initRafId = window.requestAnimationFrame(init);

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(plotEl);

    const intersectionObserver =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              isVisible = entries.some((entry) => entry.isIntersecting);
              if (isVisible) {
                lastFrameMs = performance.now();
                draw(lastFrameMs, animSeconds);
              }
            },
            { threshold: 0.05 }
          )
        : null;
    intersectionObserver?.observe(canvas);

    canvas.addEventListener('pointermove', handlePointerMove);
    canvas.addEventListener('pointerleave', handlePointerLeave);
    window.addEventListener('themechange', handleThemeChange);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    reduceMotionQuery?.addEventListener?.('change', handleReduceChange);

    return () => {
      window.cancelAnimationFrame(initRafId);
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      intersectionObserver?.disconnect();
      dppxMql?.removeEventListener?.('change', handleDprChange);
      canvas.removeEventListener('pointermove', handlePointerMove);
      canvas.removeEventListener('pointerleave', handlePointerLeave);
      window.removeEventListener('themechange', handleThemeChange);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      reduceMotionQuery?.removeEventListener?.('change', handleReduceChange);
    };
  }, [graph]);

  useLayoutEffect(() => {
    const plotEl = plotRef.current;
    const tipEl = tooltipRef.current;
    if (!hoveredInfo || !plotEl || !tipEl) return;

    const pad = 8;
    const plotW = plotEl.clientWidth;
    const plotH = plotEl.clientHeight;
    const tipW = tipEl.offsetWidth;
    const tipH = tipEl.offsetHeight;

    const clampedLeft = Math.max(pad, Math.min(Math.max(pad, plotW - tipW - pad), hoveredInfo.x - tipW / 2));
    const preferAbove = hoveredInfo.y - tipH - 12 >= pad;
    const rawTop = preferAbove ? hoveredInfo.y - tipH - 12 : hoveredInfo.y + 14;
    const clampedTop = Math.max(pad, Math.min(Math.max(pad, plotH - tipH - pad), rawTop));

    tipEl.style.left = `${clampedLeft}px`;
    tipEl.style.top = `${clampedTop}px`;
  }, [hoveredInfo]);

  const ariaGraphLabel =
    lang === 'en'
      ? `Constellation graph: ${graph.postsCount} posts and ${graph.tagsCount} tags`
      : `Graf Constellation: ${graph.postsCount} wpisy i ${graph.tagsCount} tagów`;

  const handleCardKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onOpenGalaxy();
    }
  };

  return (
    <div
      role="button"
      tabIndex={0}
      id="constellation_live_preview"
      data-no-tip="true"
      onClick={onOpenGalaxy}
      onKeyDown={handleCardKeyDown}
      onMouseEnter={() => {
        isCardHoveredRef.current = true;
        setIsCardHovered(true);
      }}
      onMouseLeave={() => {
        isCardHoveredRef.current = false;
        setIsCardHovered(false);
        setHoveredInfo(null);
      }}
      aria-label={
        lang === 'en'
          ? `Open interactive Constellation Knowledge Graph (${graph.postsCount} posts and ${graph.tagsCount} tags)`
          : `Otwórz interaktywny graf wiedzy Constellation (${graph.postsCount} wpisy i ${graph.tagsCount} tagów)`
      }
      className="card group relative w-full h-full flex flex-col justify-between text-left border border-theme-border hover:border-[#3b82f6]/60 bg-theme-bg1 hover:bg-theme-bg2/80 p-3.5 sm:p-4 transition-[border-color,background-color,box-shadow] duration-150 hover:shadow-[0_12px_28px_-10px_rgba(59,130,246,0.22)] cursor-pointer overflow-hidden [contain:layout_style] focus-visible:outline-2 focus-visible:outline-theme-accent focus-visible:outline-offset-2"
    >
      {/* Top label row */}
      <div className="flex items-center justify-between gap-2 z-10 w-full shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles size={14} className="text-[#c084fc] shrink-0" />
          <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-[var(--text)] truncate">
            {lang === 'en' ? 'Constellation Graph' : 'Graf Constellation'}
          </span>
        </div>
        <span className="text-[11px] font-mono text-[var(--text-dim)] tabular-nums shrink-0">
          {graph.postsCount} {lang === 'en' ? (graph.postsCount === 1 ? 'post' : 'posts') : 'wpisów'} · {graph.tagsCount} {lang === 'en' ? (graph.tagsCount === 1 ? 'tag' : 'tags') : 'tagów'}
        </span>
      </div>

      {/* Crisp HiDPI Canvas Graph Plot Area */}
      <div ref={plotRef} className="graph-card__plot my-auto flex items-center justify-center overflow-hidden">
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={ariaGraphLabel}
          className="cursor-pointer"
        />

        {/* Dynamic hover tooltip with node title (+ date for posts), clamped inside plot bounds */}
        {hoveredInfo && (
          <div
            ref={tooltipRef}
            role="tooltip"
            style={{
              left: '8px',
              top: '8px',
            }}
            className="pointer-events-none absolute z-20 max-w-[calc(100%-16px)] px-2.5 py-1.5 rounded-[6px] bg-theme-bg0/95 border border-theme-border-strong shadow-lg font-mono text-[11px] leading-snug text-[var(--text)] whitespace-normal break-words"
          >
            <span
              className={`inline-block w-1.5 h-1.5 mr-1.5 align-middle ${
                hoveredInfo.type === 'post'
                  ? 'rounded-full bg-[#4ade80]'
                  : hoveredInfo.type === 'tag'
                    ? 'rotate-45 bg-[#a78bfa]'
                    : 'rounded-full bg-theme-accent'
              }`}
            />
            <span className="font-semibold">{hoveredInfo.title}</span>
            {hoveredInfo.date && (
              <span className="ml-1.5 text-[var(--text-dim)] font-normal whitespace-nowrap">· {formatDisplayDate(hoveredInfo.date, lang) || hoveredInfo.date}</span>
            )}
          </div>
        )}
      </div>

      {/* Bottom CTA row */}
      <div className="flex items-center justify-between gap-2 pt-2 border-t border-theme-border w-full z-10 shrink-0">
        <div className="flex items-center gap-3 text-[11px] font-mono text-[var(--text-dim)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#4ade80]" />
            <span>{lang === 'en' ? 'Posts' : 'Wpisy'}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rotate-45 bg-[#a78bfa]" />
            <span>{lang === 'en' ? 'Tags' : 'Tagi'}</span>
          </span>
        </div>
        <span
          className={`inline-flex items-center gap-1 text-[11px] font-mono font-bold uppercase tracking-wider transition-colors ${
            isCardHovered ? 'text-[#7dd3fc]' : 'text-theme-accent'
          }`}
        >
          <span>{lang === 'en' ? 'Explore' : 'Eksploruj'}</span>
          <ArrowUpRight
            size={12}
            className={`transition-transform duration-150 ${
              isCardHovered ? 'translate-x-0.5 -translate-y-0.5' : ''
            }`}
          />
        </span>
      </div>
    </div>
  );
}
