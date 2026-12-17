/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useLayoutEffect, useMemo, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Play,
  Pause,
  Search,
  BookOpen,
  Tag as TagIcon,
  Bot,
  Calendar,
  Compass,
  SkipBack,
  SkipForward,
  HelpCircle,
  MoreHorizontal,
} from 'lucide-react';
import { BlogPost, Repository } from '../types';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { formatDisplayDate } from '../lib/repoUtils';

interface GalaxyGraphModalProps {
  isOpen: boolean;
  onClose: () => void;
  blogPosts: BlogPost[];
  repositories?: Repository[];
  lang: 'en' | 'pl';
  initialFilterMode?: 'all' | 'posts' | 'tags';
  onSelectBlogPost?: (post: BlogPost) => void;
  onSelectTag?: (tag: string) => void;
  onOpenAiDiscussion?: (post: BlogPost) => void;
}

interface GalaxyNode {
  id: string;
  type: 'post' | 'tag' | 'repo';
  labelEn: string;
  labelPl: string;
  dateStr?: string;
  timestamp: number;
  firstPostTimestamp: number;
  radius: number;
  angle: number;
  x: number;
  y: number;
  size: number;
  color: string;
  connectedIds: string[];
  rawPost?: BlogPost;
  rawTag?: string;
  rawRepo?: Repository;
  excerpt?: string;
  readingTime?: string;
}

interface GalaxyEdge {
  id: string;
  source: string;
  target: string;
  sourceNode: GalaxyNode;
  targetNode: GalaxyNode;
}

const MONTH_NAMES_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_NAMES_PL = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'];

function formatRingDate(timestamp: number, lang: 'en' | 'pl' = 'en', includeYear = true): string {
  const d = new Date(timestamp);
  const day = d.getDate();
  const month = (lang === 'pl' ? MONTH_NAMES_PL : MONTH_NAMES_EN)[d.getMonth()];
  return includeYear ? `${day} ${month} ${d.getFullYear()}` : `${day} ${month}`;
}

interface ScreenBox {
  x1: number;
  x2: number;
  y1: number;
  y2: number;
}

interface OrbitalRingItem {
  dateStr: string;
  timestamp: number;
  radius: number;
  label: string;
  shortLabel: string;
}

function boxesOverlap(a: ScreenBox, b: ScreenBox, margin = 2): boolean {
  return !(a.x2 + margin <= b.x1 || a.x1 - margin >= b.x2 || a.y2 + margin <= b.y1 || a.y1 - margin >= b.y2);
}

function getPlotLayout(width: number, height: number) {
  const safeW = Math.max(220, width);
  const safeH = Math.max(180, height);
  const isMobile = safeW < 640;
  const pad = isMobile ? 12 : 16;
  const verticalZoomReserveRight = 56;
  const isHorizontalZoom = (safeW - pad * 2 - verticalZoomReserveRight) < 340 || safeH < 360;
  const btnSize = isMobile ? 44 : 40;
  const rightReserve = isHorizontalZoom ? pad : Math.max(pad, verticalZoomReserveRight + 12);
  const bottomReserve = isHorizontalZoom ? (btnSize + 14) : (pad + 30);

  const usableRect = {
    left: pad,
    right: Math.max(pad + 120, safeW - rightReserve),
    top: pad,
    bottom: Math.max(pad + 84, safeH - bottomReserve),
  };

  const controlsBox: ScreenBox = isHorizontalZoom
    ? {
        x1: Math.max(0, safeW - (btnSize * 3 + 12 + 12)),
        x2: safeW,
        y1: Math.max(0, safeH - (btnSize + 12)),
        y2: safeH,
      }
    : {
        x1: Math.max(0, safeW - (btnSize + 18)),
        x2: safeW,
        y1: Math.max(0, safeH - (btnSize * 3 + 16 + 18)),
        y2: safeH,
      };

  const captionBox: ScreenBox = isHorizontalZoom
    ? {
        x1: 0,
        x2: Math.min(180, Math.max(120, controlsBox.x1 - 8)),
        y1: Math.max(0, safeH - 44),
        y2: safeH,
      }
    : {
        x1: 0,
        x2: Math.min(340, Math.max(220, controlsBox.x1 - 8)),
        y1: Math.max(0, safeH - 44),
        y2: safeH,
      };

  return {
    safeW,
    safeH,
    isMobile,
    isHorizontalZoom,
    usableRect,
    controlsBox,
    captionBox,
  };
}

function computeRingDateLabels(params: {
  orbitalRings: OrbitalRingItem[];
  width: number;
  height: number;
  panX: number;
  panY: number;
  zoom: number;
  timelineProgress: number;
  currentTimelineDate: number;
  nodeBoxes?: ScreenBox[];
  showAllRings?: boolean;
}) {
  const {
    orbitalRings,
    width,
    height,
    panX,
    panY,
    zoom,
    timelineProgress,
    currentTimelineDate,
    nodeBoxes = [],
    showAllRings = false,
  } = params;
  const safeZ = Math.max(0.2, zoom);
  const invZ = 1 / safeZ;
  const layout = getPlotLayout(width, height);
  const { isMobile, usableRect, controlsBox, captionBox } = layout;
  const cx = width / 2 + panX;
  const cy = height / 2 + panY;

  const halfW = isMobile ? 22 : 34;
  const halfH = isMobile ? 8 : 9;
  const sunScreenR = Math.max(24, 34 * safeZ);
  const sunBox: ScreenBox = {
    x1: cx - sunScreenR,
    x2: cx + sunScreenR,
    y1: cy - sunScreenR,
    y2: cy + sunScreenR,
  };

  // Spread candidate angles cleanly around upper/left/right/lower arcs so consecutive rings don't bunch up
  const candidateAngles = [
    -Math.PI / 2,
    -Math.PI / 2 - 0.62,
    -Math.PI / 2 + 0.62,
    -Math.PI + 0.36,
    -0.36,
    Math.PI / 2 + 0.62,
    Math.PI / 2 - 0.62,
    -Math.PI / 2 - 0.31,
    -Math.PI / 2 + 0.31,
    -Math.PI / 2 - 0.96,
    -Math.PI / 2 + 0.96,
    Math.PI - 0.36,
    0.36,
    -Math.PI + 0.72,
    -0.72,
    Math.PI / 2,
    Math.PI / 2 + 0.96,
    Math.PI / 2 - 0.96,
  ];

  const ordered = [...orbitalRings].sort((a, b) => b.radius - a.radius);
  const placedBoxes: ScreenBox[] = [];
  const ticks: Array<{
    dateStr: string;
    label: string;
    worldX: number;
    worldY: number;
    dotWorldX: number;
    dotWorldY: number;
    box: ScreenBox;
  }> = [];

  for (let idx = 0; idx < ordered.length; idx++) {
    const ring = ordered[idx];
    if (!showAllRings && timelineProgress < 0.99 && ring.timestamp > currentTimelineDate + 1) {
      continue;
    }

    const rotatedStart = (idx * 2) % candidateAngles.length;
    const anglesToTry = [
      ...candidateAngles.slice(rotatedStart),
      ...candidateAngles.slice(0, rotatedStart),
    ];

    let bestSpot: {
      worldX: number;
      worldY: number;
      dotWorldX: number;
      dotWorldY: number;
      box: ScreenBox;
    } | null = null;

    for (const angle of anglesToTry) {
      const dotWorldX = Math.cos(angle) * ring.radius;
      const dotWorldY = Math.sin(angle) * ring.radius;
      const worldX = dotWorldX;
      const worldY = dotWorldY;
      const sx = cx + worldX * safeZ;
      const sy = cy + worldY * safeZ;

      const box: ScreenBox = {
        x1: sx - halfW,
        x2: sx + halfW,
        y1: sy - halfH,
        y2: sy + halfH,
      };

      const inBounds =
        box.x1 >= usableRect.left &&
        box.x2 <= usableRect.right &&
        box.y1 >= usableRect.top &&
        box.y2 <= usableRect.bottom;

      if (!inBounds) continue;
      if (boxesOverlap(box, sunBox, 4)) continue;
      if (boxesOverlap(box, controlsBox, 4) || boxesOverlap(box, captionBox, 4)) continue;
      if (nodeBoxes.some((nb) => boxesOverlap(box, nb, 4))) continue;
      if (placedBoxes.some((pb) => boxesOverlap(box, pb, 6))) continue;

      bestSpot = { worldX, worldY, dotWorldX, dotWorldY, box };
      break;
    }

    // Fallback: relax node proximity slightly (keep inside bounds and clear of controls/sun/other ring dates)
    if (!bestSpot) {
      for (const angle of candidateAngles) {
        const dotWorldX = Math.cos(angle) * ring.radius;
        const dotWorldY = Math.sin(angle) * ring.radius;
        const sx = cx + dotWorldX * safeZ;
        const sy = cy + dotWorldY * safeZ;
        const box: ScreenBox = {
          x1: sx - halfW,
          x2: sx + halfW,
          y1: sy - halfH,
          y2: sy + halfH,
        };
        const inBounds =
          box.x1 >= usableRect.left &&
          box.x2 <= usableRect.right &&
          box.y1 >= usableRect.top &&
          box.y2 <= usableRect.bottom;
        if (!inBounds) continue;
        if (boxesOverlap(box, sunBox, 2) || boxesOverlap(box, controlsBox, 2) || boxesOverlap(box, captionBox, 2)) continue;
        if (placedBoxes.some((pb) => boxesOverlap(box, pb, 4))) continue;
        bestSpot = { worldX: dotWorldX, worldY: dotWorldY, dotWorldX, dotWorldY, box };
        break;
      }
    }

    if (!bestSpot) {
      const angle = -Math.PI / 2 + (idx - (ordered.length - 1) / 2) * 0.42;
      const dotWorldX = Math.cos(angle) * ring.radius;
      const dotWorldY = Math.sin(angle) * ring.radius;
      const sx = cx + dotWorldX * safeZ;
      const sy = cy + dotWorldY * safeZ;
      bestSpot = {
        worldX: dotWorldX,
        worldY: dotWorldY,
        dotWorldX,
        dotWorldY,
        box: { x1: sx - halfW, x2: sx + halfW, y1: sy - halfH, y2: sy + halfH },
      };
    }

    placedBoxes.push(bestSpot.box);
    ticks.push({
      dateStr: ring.dateStr,
      label: isMobile ? ring.shortLabel : ring.label,
      worldX: bestSpot.worldX,
      worldY: bestSpot.worldY,
      dotWorldX: bestSpot.dotWorldX,
      dotWorldY: bestSpot.dotWorldY,
      box: bestSpot.box,
    });
  }

  return { invZ, isMobile, ticks };
}

function appendEllipsisCleanly(text: string, maxChars: number): string {
  const cleaned = text.replace(/[\s:,\-–—/]+$/, '');
  const base = cleaned || text.trim();
  if (base.length <= maxChars - 1) {
    return `${base}…`;
  }
  const sliced = base.slice(0, maxChars - 1).replace(/[\s:,\-–—/]+$/, '');
  return `${sliced}…`;
}

function wrapLabelLines(raw: string, maxCharsPerLine: number, maxLines = 2): string[] {
  const words = raw.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = '';

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    if (!current) {
      if (word.length > maxCharsPerLine) {
        if (lines.length === maxLines - 1) {
          lines.push(appendEllipsisCleanly(word, maxCharsPerLine));
          return lines;
        }
        lines.push(word.slice(0, maxCharsPerLine));
        current = word.slice(maxCharsPerLine);
      } else {
        current = word;
      }
    } else if (current.length + 1 + word.length <= maxCharsPerLine) {
      current = `${current} ${word}`;
    } else {
      const remaining = maxCharsPerLine - current.length - 1;
      if (lines.length === maxLines - 1) {
        if (remaining >= 4) {
          const partial = `${current} ${word.slice(0, remaining - 1)}`;
          lines.push(appendEllipsisCleanly(partial, maxCharsPerLine));
        } else {
          lines.push(appendEllipsisCleanly(current, maxCharsPerLine));
        }
        return lines;
      }
      lines.push(current);
      current = word.length > maxCharsPerLine ? word.slice(0, maxCharsPerLine) : word;
    }
  }

  if (current) {
    if (lines.length < maxLines) {
      lines.push(current);
    } else {
      lines[maxLines - 1] = appendEllipsisCleanly(lines[maxLines - 1], maxCharsPerLine);
    }
  }

  return lines.slice(0, maxLines);
}

function getNodeLabelMetricsForViewport(
  n: GalaxyNode,
  lang: 'en' | 'pl',
  isMobile: boolean,
  maxBoxWidth: number
) {
  const rawText = lang === 'en' ? n.labelEn : n.labelPl;
  const charW = isMobile ? 6.4 : 7.3;
  const padX = isMobile ? 10 : 16;
  const widthChars = Math.max(12, Math.floor((maxBoxWidth - padX) / charW));
  const targetCharsPerLine = n.type === 'tag'
    ? Math.min(isMobile ? 16 : 22, widthChars)
    : Math.min(isMobile ? 22 : 28, widthChars);

  const lines = wrapLabelLines(rawText, targetCharsPerLine, n.type === 'tag' ? 1 : 2);
  const longestLine = lines.reduce((m, l) => Math.max(m, l.length), 0);
  const bw = Math.min(maxBoxWidth, Math.max(44, longestLine * charW + padX));
  const bh = lines.length > 1 ? (isMobile ? 30 : 36) : (isMobile ? 20 : 24);
  return { lines, displayText: lines.join(' '), bw, bh };
}

interface GalaxyThemeColors {
  bg1: string;
  bg2: string;
  accent: string;
  glow: string;
  border: string;
  borderStrong: string;
  text: string;
  textDim: string;
}

function readGalaxyThemeColors(): GalaxyThemeColors {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return {
      bg1: '#0e172a',
      bg2: '#132039',
      accent: '#3b82f6',
      glow: '#4f46e5',
      border: '#1e293b',
      borderStrong: '#334155',
      text: '#ebf3ff',
      textDim: '#9fb3d9',
    };
  }
  const s = getComputedStyle(document.documentElement);
  const glH = s.getPropertyValue('--gl-h').trim() || '245';
  const glS = s.getPropertyValue('--gl-s').trim() || '80%';
  const glL = s.getPropertyValue('--gl-l').trim() || '60%';
  return {
    bg1: s.getPropertyValue('--bg-1').trim() || '#0e172a',
    bg2: s.getPropertyValue('--bg-2').trim() || '#132039',
    accent: s.getPropertyValue('--accent').trim() || '#3b82f6',
    glow: `hsl(${glH} ${glS} ${glL})`,
    border: s.getPropertyValue('--border').trim() || '#1e293b',
    borderStrong: s.getPropertyValue('--border-strong').trim() || '#334155',
    text: s.getPropertyValue('--text').trim() || '#ebf3ff',
    textDim: s.getPropertyValue('--text-dim').trim() || '#9fb3d9',
  };
}

const SolarCoreLite = React.memo(function SolarCoreLite({
  animated = false,
  themeColors,
}: {
  animated?: boolean;
  themeColors: GalaxyThemeColors;
}) {
  return (
    <g className="pointer-events-none select-none">
      <circle r="84" fill="url(#sunCoreGlow)" opacity="0.72" />
      <circle
        r="58"
        fill="none"
        stroke={themeColors.borderStrong}
        strokeWidth="1.2"
        strokeDasharray="10,6"
        opacity="0.7"
        className={animated ? 'galaxy-spin-ccw' : undefined}
      />
      <circle r="38" fill={themeColors.bg2} fillOpacity="0.88" stroke={themeColors.borderStrong} strokeWidth="1.5" />
      <circle r="22" fill={themeColors.accent} fillOpacity="0.24" stroke={themeColors.accent} strokeOpacity="0.55" strokeWidth="1.2" />
      <circle r="11" fill={themeColors.accent} fillOpacity="0.78" />
      <circle r="3.5" fill={themeColors.text} fillOpacity="0.7" />
    </g>
  );
});

const SolarCore = React.memo(function SolarCore({
  animated = true,
  themeColors,
}: {
  animated?: boolean;
  themeColors: GalaxyThemeColors;
}) {
  return (
    <g className="pointer-events-none select-none">
      <circle cx="0" cy="0" r="64" fill="url(#sunCoreGlow)" opacity="0.82" />

      <g className={animated ? 'galaxy-spin-cw' : undefined}>
        <circle cx="0" cy="0" r="54" fill="none" stroke="none" />
        {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg, i) => {
          const rad = (deg * Math.PI) / 180;
          const x2 = Math.cos(rad) * 54;
          const y2 = Math.sin(rad) * 54;
          return (
            <line
              key={i}
              x1="0"
              y1="0"
              x2={x2}
              y2={y2}
              stroke={i % 2 === 0 ? themeColors.borderStrong : themeColors.border}
              strokeWidth={i % 3 === 0 ? '1.3' : '0.9'}
              opacity={i % 2 === 0 ? '0.52' : '0.35'}
              strokeDasharray={i % 2 === 0 ? 'none' : '3,5'}
            />
          );
        })}
      </g>

      <g className={animated ? 'galaxy-spin-ccw' : undefined}>
        <circle cx="0" cy="0" r="44" fill="none" stroke={themeColors.borderStrong} strokeWidth="1" strokeDasharray="10,5" opacity="0.68" />
        <circle cx="0" cy="0" r="36" fill="none" stroke={themeColors.border} strokeWidth="0.9" strokeDasharray="5,6" opacity="0.72" />
      </g>

      <circle cx="0" cy="0" r="28" fill={themeColors.bg2} fillOpacity="0.9" stroke={themeColors.borderStrong} strokeWidth="1.3" />
      <circle cx="0" cy="0" r="19" fill={themeColors.accent} opacity="0.18" />
      <circle cx="0" cy="0" r="11" fill={themeColors.accent} fillOpacity="0.72" stroke={themeColors.accent} strokeOpacity="0.85" strokeWidth="1" />
      <circle cx="0" cy="0" r="4" fill={themeColors.text} fillOpacity="0.72" />
    </g>
  );
});

const RadialSpokes = React.memo(function RadialSpokes({ strokeColor }: { strokeColor: string }) {
  return (
    <g className="pointer-events-none select-none">
      {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
        const rad = (deg * Math.PI) / 180;
        const x2 = Math.cos(rad) * 245;
        const y2 = Math.sin(rad) * 245;
        return (
          <line
            key={deg}
            x1="0"
            y1="0"
            x2={x2}
            y2={y2}
            stroke={strokeColor}
            strokeWidth="0.75"
            strokeDasharray="2,8"
            opacity="0.4"
          />
        );
      })}
    </g>
  );
});

interface DimCutoutRect {
  key: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rx: number;
}

const OrbitalRingsBackdropLayer = React.memo(function OrbitalRingsBackdropLayer({
  orbitalRings,
  strokeColor,
  dimCutouts,
}: {
  orbitalRings: Array<{
    dateStr: string;
    timestamp: number;
    radius: number;
    label: string;
    shortLabel: string;
  }>;
  strokeColor: string;
  dimCutouts: DimCutoutRect[];
}) {
  return (
    <g className="pointer-events-none select-none">
      <defs>
        <mask id="orbitalRingDimMask" maskUnits="userSpaceOnUse" x="-1400" y="-1400" width="2800" height="2800">
          <rect x="-1400" y="-1400" width="2800" height="2800" fill="#ffffff" />
          {dimCutouts.map((c) => (
            <rect
              key={c.key}
              x={c.x}
              y={c.y}
              width={c.w}
              height={c.h}
              rx={c.rx}
              fill="#2e2e2e"
            />
          ))}
        </mask>
      </defs>

      <circle cx="0" cy="0" r="245" fill="url(#galaxyCoreGlow)" />

      <g mask="url(#orbitalRingDimMask)">
        {orbitalRings.map((ring, idx) => (
          <circle
            key={ring.dateStr}
            cx="0"
            cy="0"
            r={ring.radius}
            fill="none"
            stroke={strokeColor}
            strokeWidth="0.95"
            strokeDasharray={idx % 2 === 0 ? '4,4' : '2,6'}
            opacity="0.72"
          />
        ))}
      </g>
    </g>
  );
});

interface ConstellationEdgesProps {
  edges: GalaxyEdge[];
  reachedNodeIds: Set<string>;
  allowedNodeIds: Set<string>;
  activeFocusNode: GalaxyNode | null;
  accentColor: string;
  borderStrongColor: string;
  invZoom?: number;
}

const ConstellationEdges = React.memo(function ConstellationEdges({
  edges,
  reachedNodeIds,
  allowedNodeIds,
  activeFocusNode,
  accentColor,
  borderStrongColor,
  invZoom = 1,
}: ConstellationEdgesProps) {
  const { normalPath, focusedPath } = useMemo(() => {
    let nPath = '';
    let fPath = '';

    for (let i = 0; i < edges.length; i++) {
      const edge = edges[i];
      if (!allowedNodeIds.has(edge.source) || !allowedNodeIds.has(edge.target)) {
        continue;
      }
      if (!reachedNodeIds.has(edge.source) || !reachedNodeIds.has(edge.target)) {
        continue;
      }

      const isConnectedToFocus =
        activeFocusNode && (edge.source === activeFocusNode.id || edge.target === activeFocusNode.id);

      const segment = `M${edge.sourceNode.x.toFixed(1)},${edge.sourceNode.y.toFixed(1)}L${edge.targetNode.x.toFixed(1)},${edge.targetNode.y.toFixed(1)}`;
      if (isConnectedToFocus) {
        fPath += segment;
      } else {
        nPath += segment;
      }
    }

    return { normalPath: nPath, focusedPath: fPath };
  }, [edges, reachedNodeIds, allowedNodeIds, activeFocusNode]);

  return (
    <g className="pointer-events-none select-none">
      {normalPath && (
        <path
          d={normalPath}
          stroke={borderStrongColor}
          strokeWidth={(1 * invZoom).toFixed(2)}
          strokeDasharray={`${(3 * invZoom).toFixed(2)},${(3 * invZoom).toFixed(2)}`}
          opacity={activeFocusNode ? 0.16 : 0.42}
          fill="none"
        />
      )}

      {focusedPath && (
        <path
          d={focusedPath}
          stroke={accentColor}
          strokeWidth={(2 * invZoom).toFixed(2)}
          opacity="0.95"
          fill="none"
        />
      )}
    </g>
  );
});

export default function GalaxyGraphModal({
  isOpen,
  onClose,
  blogPosts,
  lang,
  initialFilterMode = 'all',
  onSelectBlogPost,
  onSelectTag,
  onOpenAiDiscussion,
}: GalaxyGraphModalProps) {
  const modalWindowRef = useRef<HTMLDivElement>(null);
  useFocusTrap(isOpen, modalWindowRef, onClose, { escapeDisabled: true });

  // Reactive prefers-reduced-motion check
  const [reducedMotion, setReducedMotion] = useState(() => {
    if (typeof window === 'undefined') return false;
    return !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReducedMotion(mql.matches);
    mql.addEventListener?.('change', onChange);
    return () => mql.removeEventListener?.('change', onChange);
  }, []);

  const [isPageHidden, setIsPageHidden] = useState(() =>
    typeof document !== 'undefined' ? document.hidden : false
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVis = () => setIsPageHidden(document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const isLowEnd = useMemo(() => {
    if (typeof window === 'undefined') return false;
    const cores = navigator.hardwareConcurrency ?? 8;
    const memory = (navigator as any).deviceMemory ?? 8;
    return cores <= 2 && memory <= 2;
  }, []);

  // Core UI state
  const [filterType, setFilterType] = useState<'all' | 'posts' | 'tags'>(initialFilterMode);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchCycleIndex, setSearchCycleIndex] = useState(0);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [chooserNodes, setChooserNodes] = useState<GalaxyNode[] | null>(null);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [isCanvasReady, setIsCanvasReady] = useState(false);
  const [showShortcutsPopover, setShowShortcutsPopover] = useState(false);
  const [showGestureHint, setShowGestureHint] = useState(false);
  const [themeColors, setThemeColors] = useState<GalaxyThemeColors>(() => readGalaxyThemeColors());
  const [isMobileTimelineMenuOpen, setIsMobileTimelineMenuOpen] = useState(false);
  const mobileTimelineMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined' || typeof document === 'undefined') return;
    const syncThemeColors = () => {
      setThemeColors(readGalaxyThemeColors());
    };
    syncThemeColors();
    window.addEventListener('themechange', syncThemeColors);
    const mo = new MutationObserver(syncThemeColors);
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'style'],
    });
    return () => {
      window.removeEventListener('themechange', syncThemeColors);
      mo.disconnect();
    };
  }, [isOpen]);

  // Sheet swipe-to-dismiss state
  const [sheetDragY, setSheetDragY] = useState(0);
  const sheetDragStartYRef = useRef<number | null>(null);
  const sheetScrollElRef = useRef<HTMLDivElement | null>(null);

  const mobileSearchInputRef = useRef<HTMLInputElement | null>(null);
  const desktopSearchInputRef = useRef<HTMLInputElement | null>(null);

  // High-performance direct DOM transform tracking
  const groupRef = useRef<SVGGElement | null>(null);
  const ringsGroupRef = useRef<SVGGElement | null>(null);
  const transformRef = useRef({ x: 0, y: 0, z: 1 });
  const fitZoomRef = useRef(1);
  const hasUserInteractedRef = useRef(false);
  const rafIdRef = useRef<number | null>(null);
  const debounceTimerRef = useRef<any>(null);
  const hasAutoFitRef = useRef(false);
  const lastMeasuredSizeRef = useRef({ width: 0, height: 0 });
  const hintTimerRef = useRef<any>(null);

  const dismissGestureHint = useCallback(() => {
    setShowGestureHint(false);
    if (hintTimerRef.current) {
      clearTimeout(hintTimerRef.current);
      hintTimerRef.current = null;
    }
  }, []);

  // Timeline playback state
  const [isPlayingTimeline, setIsPlayingTimeline] = useState(false);
  const [timelineProgress, setTimelineProgress] = useState(1);
  const [timelineSpeed, setTimelineSpeed] = useState<1 | 2 | 4>(1);
  const timelineIntervalRef = useRef<any>(null);

  // Canvas & SVG Container size references
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [dimensions, setDimensions] = useState(() => {
    if (typeof window !== 'undefined') {
      return { width: window.innerWidth, height: Math.max(220, window.innerHeight - 172) };
    }
    return { width: 900, height: 640 };
  });
  const dimensionsRef = useRef(dimensions);
  dimensionsRef.current = dimensions;

  // Date ranges calculation (center = oldest · outer = newest)
  const { minTime, maxTime, timelineMinTime, timelineMaxTime, sortedPosts } = useMemo(() => {
    const parsed = blogPosts
      .map((p) => {
        const parts = p.date.split('-');
        const t =
          parts.length === 3
            ? new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10)).getTime()
            : new Date(p.date).getTime();
        return {
          ...p,
          t: isNaN(t) ? new Date(2026, 5, 18).getTime() : t,
        };
      })
      .sort((a, b) => a.t - b.t);

    const minT = parsed.length > 0 ? parsed[0].t : new Date(2026, 5, 18).getTime();
    const maxT = parsed.length > 0 ? parsed[parsed.length - 1].t : new Date(2026, 7, 14).getTime();
    const timeSpan = maxT - minT || 30 * 24 * 60 * 60 * 1000;
    const buffer = timeSpan * 0.05;
    return {
      minTime: minT - buffer,
      maxTime: maxT + buffer,
      timelineMinTime: minT,
      timelineMaxTime: maxT,
      sortedPosts: parsed,
    };
  }, [blogPosts]);

  const minOrbitalRadius = 80;
  const maxOrbitalRadius = 210;

  const getTimeRadius = useCallback(
    (timestamp: number): number => {
      if (maxTime <= minTime) return (minOrbitalRadius + maxOrbitalRadius) / 2;
      const ratio = Math.max(0, Math.min(1, (timestamp - minTime) / (maxTime - minTime)));
      return minOrbitalRadius + ratio * (maxOrbitalRadius - minOrbitalRadius);
    },
    [minTime, maxTime]
  );

  // One orbital ring per post publication date
  const orbitalRings = useMemo(() => {
    if (sortedPosts.length === 0) return [];
    const uniqueDates = Array.from(new Set(sortedPosts.map((p) => p.date)));

    return uniqueDates
      .map((dateStr) => {
        const parts = dateStr.split('-');
        const t =
          parts.length === 3
            ? new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10)).getTime()
            : new Date(dateStr).getTime();
        const r = getTimeRadius(t);
        return {
          dateStr,
          timestamp: t,
          radius: r,
          label: formatRingDate(t, lang, true),
          shortLabel: formatRingDate(t, lang, false),
        };
      })
      .sort((a, b) => a.timestamp - b.timestamp);
  }, [sortedPosts, getTimeRadius, lang]);

  // Compute all galaxy nodes, run deterministic collision relaxation (>= 22px screen separation), and connect edges
  const { nodes, edges, allTagsList } = useMemo(() => {
    const calculatedNodes: GalaxyNode[] = [];
    const calculatedEdges: GalaxyEdge[] = [];
    const nodeMap = new Map<string, GalaxyNode>();

    const keepPostClearOfDateAxis = (n: GalaxyNode, seed: number) => {
      if (Math.abs(n.x) < 48 && n.y < -55) {
        const minClearAngle = Math.asin(Math.min(0.95, 50 / Math.max(54, n.radius)));
        const pushRight = n.x > 0 || (Math.abs(n.x) < 0.01 && seed % 2 === 0);
        n.angle = -Math.PI / 2 + (pushRight ? minClearAngle : -minClearAngle);
        n.x = Math.cos(n.angle) * n.radius;
        n.y = Math.sin(n.angle) * n.radius;
      }
    };

    // 1. Generate Post Nodes strictly on their chronological orbital rings
    sortedPosts.forEach((post, idx) => {
      const orbitalRadius = getTimeRadius(post.t);
      const goldenAngle = 2.39996323;
      let angle = idx * goldenAngle + (idx % 2 === 0 ? 0.35 : -0.25);

      let x = Math.cos(angle) * orbitalRadius;
      let y = Math.sin(angle) * orbitalRadius;
      if (Math.abs(x) < 48 && y < -55) {
        const minClearAngle = Math.asin(Math.min(0.95, 50 / Math.max(54, orbitalRadius)));
        const pushRight = x > 0 || (Math.abs(x) < 0.01 && idx % 2 === 0);
        angle = -Math.PI / 2 + (pushRight ? minClearAngle : -minClearAngle);
        x = Math.cos(angle) * orbitalRadius;
        y = Math.sin(angle) * orbitalRadius;
      }

      const readingTime = (lang === 'en' ? post.readingTimeEn : post.readingTimePl) || '3 min read';
      const excerpt = lang === 'en' ? post.excerptEn : post.excerptPl;

      const node: GalaxyNode = {
        id: `post-${post.id}`,
        type: 'post',
        labelEn: post.titleEn,
        labelPl: post.titlePl,
        dateStr: post.date,
        timestamp: post.t,
        firstPostTimestamp: post.t,
        radius: orbitalRadius,
        angle,
        x,
        y,
        size: 8.5,
        color: '#4ade80',
        connectedIds: post.tags.map((t) => `tag-${t}`),
        rawPost: post,
        excerpt,
        readingTime,
      };

      calculatedNodes.push(node);
      nodeMap.set(node.id, node);
    });

    // 2. Generate Tag Nodes
    const tagToPostsMap = new Map<string, string[]>();
    sortedPosts.forEach((p) => {
      p.tags.forEach((t) => {
        const arr = tagToPostsMap.get(t) || [];
        arr.push(`post-${p.id}`);
        tagToPostsMap.set(t, arr);
      });
    });

    const uniqueTags = Array.from(tagToPostsMap.keys());
    uniqueTags.forEach((tag, idx) => {
      const connectedPostIds = tagToPostsMap.get(tag) || [];
      let avgX = 0;
      let avgY = 0;
      let avgTime = 0;
      let earliestTime = Infinity;
      let count = 0;

      connectedPostIds.forEach((pId) => {
        const pNode = nodeMap.get(pId);
        if (pNode) {
          avgX += pNode.x;
          avgY += pNode.y;
          avgTime += pNode.timestamp;
          earliestTime = Math.min(earliestTime, pNode.timestamp);
          count++;
        }
      });

      if (count > 0) {
        avgX /= count;
        avgY /= count;
        avgTime /= count;
      }

      const tagAngle = Math.atan2(avgY, avgX) + ((idx % 3) - 1) * 0.38;
      const tagTimeRadius = getTimeRadius(avgTime || minTime + (maxTime - minTime) * 0.5);
      const tagDist = Math.min(220, Math.max(minOrbitalRadius - 10, tagTimeRadius + (idx % 2 === 0 ? 18 : -16)));

      const x = Math.cos(tagAngle) * tagDist;
      const y = Math.sin(tagAngle) * tagDist;

      const node: GalaxyNode = {
        id: `tag-${tag}`,
        type: 'tag',
        labelEn: `#${tag.toUpperCase()}`,
        labelPl: `#${tag.toUpperCase()}`,
        timestamp: avgTime || minTime + (maxTime - minTime) * 0.5,
        firstPostTimestamp: Number.isFinite(earliestTime) ? earliestTime : minTime,
        radius: tagDist,
        angle: tagAngle,
        x,
        y,
        size: 9,
        color: '#a78bfa',
        connectedIds: connectedPostIds,
        rawTag: tag,
        excerpt: `${connectedPostIds.length} ${lang === 'en' ? 'linked articles' : 'połączonych artykułów'}`,
      };

      calculatedNodes.push(node);
      nodeMap.set(node.id, node);
    });

    // 3. Deterministic collision relaxation: ensure minimum separation (>= 58 world units -> >= 22px even at 844x390 landscape)
    // while keeping posts pinned on their exact chronological orbital rings and keeping tags clear of top vertical date axis
    const MIN_NODE_WORLD_DIST = 58;
    const minTagRadius = minOrbitalRadius - 8;
    const maxTagRadius = maxOrbitalRadius + 18;

    const clampTagPosition = (n: GalaxyNode, seed = 0) => {
      if (Math.abs(n.x) < 48 && n.y < -55) {
        n.x = n.x > 0 || (Math.abs(n.x) < 0.01 && seed % 2 === 0) ? 50 : -50;
      }
      let r = Math.hypot(n.x, n.y);
      let a = Math.atan2(n.y, n.x);
      r = Math.max(minTagRadius, Math.min(maxTagRadius, r));
      n.radius = r;
      n.angle = a;
      n.x = Math.cos(a) * r;
      n.y = Math.sin(a) * r;
      if (Math.abs(n.x) < 48 && n.y < -55) {
        const minClearAngle = Math.asin(Math.min(0.95, 50 / Math.max(54, r)));
        const pushRight = n.x > 0 || (Math.abs(n.x) < 0.01 && seed % 2 === 0);
        n.angle = -Math.PI / 2 + (pushRight ? minClearAngle : -minClearAngle);
        n.x = Math.cos(n.angle) * r;
        n.y = Math.sin(n.angle) * r;
      }
    };

    const separateTagFromAnchor = (tag: GalaxyNode, anchor: GalaxyNode, targetDist: number, seed: number) => {
      const dx = tag.x - anchor.x;
      const dy = tag.y - anchor.y;
      const dist = Math.hypot(dx, dy);
      if (dist >= targetDist) return false;
      const overlap = targetDist - dist;
      const fallbackAngle = (seed % 12) * ((Math.PI * 2) / 12);
      const nx = dist > 0.01 ? dx / dist : Math.cos(fallbackAngle);
      const ny = dist > 0.01 ? dy / dist : Math.sin(fallbackAngle);
      tag.x += nx * (overlap + 1);
      tag.y += ny * (overlap + 1);
      clampTagPosition(tag, seed);

      const postClampDist = Math.hypot(tag.x - anchor.x, tag.y - anchor.y);
      if (postClampDist < targetDist) {
        const cross = anchor.x * tag.y - anchor.y * tag.x;
        const sign = cross !== 0 ? (cross > 0 ? 1 : -1) : (seed % 2 === 0 ? 1 : -1);
        const tangentialStep = (targetDist - postClampDist + 4) / Math.max(70, tag.radius);
        tag.angle += sign * tangentialStep;
        tag.x = Math.cos(tag.angle) * tag.radius;
        tag.y = Math.sin(tag.angle) * tag.radius;
        clampTagPosition(tag, seed);
      }
      return true;
    };

    for (let iter = 0; iter < 60; iter++) {
      let moved = false;
      for (let i = 0; i < calculatedNodes.length; i++) {
        for (let j = i + 1; j < calculatedNodes.length; j++) {
          const a = calculatedNodes[i];
          const b = calculatedNodes[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy);

          if (dist < MIN_NODE_WORLD_DIST) {
            moved = true;
            const overlap = MIN_NODE_WORLD_DIST - dist;

            if (a.type === 'post' && b.type === 'post') {
              const deltaAngle = overlap / (2 * Math.max(60, (a.radius + b.radius) / 2));
              const cross = a.x * b.y - a.y * b.x;
              const sign = cross >= 0 ? 1 : -1;
              a.angle -= sign * deltaAngle;
              b.angle += sign * deltaAngle;
              a.x = Math.cos(a.angle) * a.radius;
              a.y = Math.sin(a.angle) * a.radius;
              b.x = Math.cos(b.angle) * b.radius;
              b.y = Math.sin(b.angle) * b.radius;
              keepPostClearOfDateAxis(a, i);
              keepPostClearOfDateAxis(b, j);
            } else if (a.type === 'post' && b.type === 'tag') {
              separateTagFromAnchor(b, a, MIN_NODE_WORLD_DIST, i * 7 + j * 13);
            } else if (a.type === 'tag' && b.type === 'post') {
              separateTagFromAnchor(a, b, MIN_NODE_WORLD_DIST, i * 7 + j * 13);
            } else {
              const fallbackAngle = ((i * 7 + j * 13) % 12) * ((Math.PI * 2) / 12);
              const nx = dist > 0.01 ? dx / dist : Math.cos(fallbackAngle);
              const ny = dist > 0.01 ? dy / dist : Math.sin(fallbackAngle);
              const push = overlap * 0.55 + 0.5;
              a.x -= nx * push;
              a.y -= ny * push;
              b.x += nx * push;
              b.y += ny * push;
              clampTagPosition(a);
              clampTagPosition(b);

              // Tangential separation fallback if boundary radial clamp left two tags too close
              const postDist = Math.hypot(b.x - a.x, b.y - a.y);
              if (postDist < MIN_NODE_WORLD_DIST) {
                const cross = a.x * b.y - a.y * b.x;
                const sign = cross !== 0 ? (cross > 0 ? 1 : -1) : ((i + j) % 2 === 0 ? 1 : -1);
                const step = (MIN_NODE_WORLD_DIST - postDist + 3) / (2 * Math.max(70, (a.radius + b.radius) / 2));
                a.angle -= sign * step;
                b.angle += sign * step;
                a.x = Math.cos(a.angle) * a.radius;
                a.y = Math.sin(a.angle) * a.radius;
                b.x = Math.cos(b.angle) * b.radius;
                b.y = Math.sin(b.angle) * b.radius;
                clampTagPosition(a);
                clampTagPosition(b);
              }
            }
          }
        }
      }
      if (!moved) break;
    }

    // 4. Connect Edges (Posts to Tags) using relaxed final node coordinates
    calculatedNodes.forEach((sourceNode) => {
      if (sourceNode.type === 'post') {
        sourceNode.connectedIds.forEach((targetId) => {
          const targetNode = nodeMap.get(targetId);
          if (targetNode) {
            calculatedEdges.push({
              id: `${sourceNode.id}->${targetId}`,
              source: sourceNode.id,
              target: targetId,
              sourceNode,
              targetNode,
            });
          }
        });
      }
    });

    return {
      nodes: calculatedNodes,
      edges: calculatedEdges,
      allTagsList: uniqueTags,
    };
  }, [sortedPosts, minTime, maxTime, lang, getTimeRadius]);

  const getNodeLabelMetrics = useCallback(
    (n: GalaxyNode, isMobileViewport: boolean, maxBoxWidth = 220) =>
      getNodeLabelMetricsForViewport(n, lang, isMobileViewport, maxBoxWidth),
    [lang]
  );

  // Compute bounding-box auto-fit separating scaled world span from fixed screen-pixel label/control overhangs.
  // Always runs with showAllRings: true so the camera never jumps while scrubbing the timeline.
  const computeAutoFit = useCallback(
    (width: number, height: number, targetNodes: GalaxyNode[] = nodes) => {
      const layout = getPlotLayout(width, height);
      const { safeW, safeH, isMobile, usableRect, controlsBox, captionBox } = layout;
      if (targetNodes.length === 0) {
        return { x: 0, y: 0, z: 1 };
      }

      const usableW = Math.max(100, usableRect.right - usableRect.left);
      const usableH = Math.max(90, usableRect.bottom - usableRect.top);
      const targetCenterX = (usableRect.left + usableRect.right) / 2;
      const targetCenterY = (usableRect.top + usableRect.bottom) / 2;
      const maxLabelW = isMobile ? Math.min(156, usableW * 0.46) : Math.min(242, usableW * 0.50);
      const outerRingR = orbitalRings.length > 0 ? orbitalRings[orbitalRings.length - 1].radius : maxOrbitalRadius;

      const precomputed = targetNodes.map((n) => ({
        node: n,
        ...getNodeLabelMetrics(n, isMobile, maxLabelW),
        hasLabel: n.type === 'post' || targetNodes.every((item) => item.type === 'tag'),
      }));

      // Pure world bounds (solar core + nodes + top outer ring anchor)
      let wMinX = -34;
      let wMaxX = 34;
      let wMinY = Math.min(-34, -outerRingR);
      let wMaxY = 34;

      for (const item of precomputed) {
        wMinX = Math.min(wMinX, item.node.x);
        wMaxX = Math.max(wMaxX, item.node.x);
        wMinY = Math.min(wMinY, item.node.y);
        wMaxY = Math.max(wMaxY, item.node.y);
      }

      const worldSpanX = Math.max(120, wMaxX - wMinX);
      const worldSpanY = Math.max(120, wMaxY - wMinY);

      let z = Math.max(0.28, Math.min(1.55, Math.min((usableW - 40) / worldSpanX, (usableH - 28) / worldSpanY)));
      let panX = targetCenterX - safeW / 2 - ((wMinX + wMaxX) / 2) * z;
      let panY = targetCenterY - safeH / 2 - ((wMinY + wMaxY) / 2) * z;

      const evaluateAt = (candZ: number, candPanX: number, candPanY: number) => {
        const cx = safeW / 2 + candPanX;
        const cy = safeH / 2 + candPanY;
        const sunScreenR = Math.max(24, 34 * candZ);
        const sunBox: ScreenBox = {
          x1: cx - sunScreenR,
          x2: cx + sunScreenR,
          y1: cy - sunScreenR,
          y2: cy + sunScreenR,
        };

        const nodeBoxes = precomputed.map(({ node: n }) => {
          const sx = cx + n.x * candZ;
          const sy = cy + n.y * candZ;
          const r = n.size + 4;
          return { type: n.type, x1: sx - r, x2: sx + r, y1: sy - r, y2: sy + r };
        });

        const dateTicks = computeRingDateLabels({
          orbitalRings,
          width: safeW,
          height: safeH,
          panX: candPanX,
          panY: candPanY,
          zoom: candZ,
          timelineProgress: 1,
          currentTimelineDate: Infinity,
          nodeBoxes,
          showAllRings: true,
        });

        const fixedObstacles: ScreenBox[] = [
          controlsBox,
          captionBox,
          sunBox,
          ...dateTicks.ticks.map((t) => t.box),
        ];
        const hardObstacles: ScreenBox[] = [controlsBox, captionBox, sunBox];
        const postNodeBoxes = nodeBoxes.filter((nb) => nb.type === 'post');

        const placedRects: ScreenBox[] = [];
        let minSX = sunBox.x1;
        let maxSX = sunBox.x2;
        let minSY = sunBox.y1;
        let maxSY = sunBox.y2;

        nodeBoxes.forEach((nb) => {
          minSX = Math.min(minSX, nb.x1);
          maxSX = Math.max(maxSX, nb.x2);
          minSY = Math.min(minSY, nb.y1);
          maxSY = Math.max(maxSY, nb.y2);
        });

        dateTicks.ticks.forEach((t) => {
          minSX = Math.min(minSX, t.box.x1);
          maxSX = Math.max(maxSX, t.box.x2);
          minSY = Math.min(minSY, t.box.y1);
          maxSY = Math.max(maxSY, t.box.y2);
        });

        for (const item of precomputed) {
          if (!item.hasLabel) continue;
          const n = item.node;
          const sx = cx + n.x * candZ;
          const sy = cy + n.y * candZ;
          const nr = n.size + 7;
          const { bw, bh } = item;
          const diag = Math.round(nr * 0.72);

          const spots: ScreenBox[] = [
            { x1: sx + nr, y1: sy - bh / 2, x2: sx + nr + bw, y2: sy + bh / 2 },
            { x1: sx - nr - bw, y1: sy - bh / 2, x2: sx - nr, y2: sy + bh / 2 },
            { x1: sx - bw / 2, y1: sy - nr - bh, x2: sx + bw / 2, y2: sy - nr },
            { x1: sx - bw / 2, y1: sy + nr, x2: sx + bw / 2, y2: sy + nr + bh },
            { x1: sx + diag, y1: sy - diag - bh, x2: sx + diag + bw, y2: sy - diag },
            { x1: sx - diag - bw, y1: sy - diag - bh, x2: sx - diag, y2: sy - diag },
            { x1: sx + diag, y1: sy + diag, x2: sx + diag + bw, y2: sy + diag + bh },
            { x1: sx - diag - bw, y1: sy + diag, x2: sx - diag, y2: sy + diag + bh },
          ];

          let chosen = spots.find(
            (sp) =>
              sp.x1 >= usableRect.left &&
              sp.x2 <= usableRect.right &&
              sp.y1 >= usableRect.top &&
              sp.y2 <= usableRect.bottom &&
              !nodeBoxes.some((nb) => boxesOverlap(sp, nb, 2)) &&
              !fixedObstacles.some((ob) => boxesOverlap(sp, ob, 2)) &&
              !placedRects.some((lb) => boxesOverlap(sp, lb, 3))
          );

          if (!chosen && n.type === 'post') {
            chosen = spots.find(
              (sp) =>
                sp.x1 >= usableRect.left &&
                sp.x2 <= usableRect.right &&
                sp.y1 >= usableRect.top &&
                sp.y2 <= usableRect.bottom &&
                !postNodeBoxes.some((nb) => boxesOverlap(sp, nb, 1)) &&
                !hardObstacles.some((ob) => boxesOverlap(sp, ob, 1)) &&
                !placedRects.some((lb) => boxesOverlap(sp, lb, 2))
            );
          }

          if (!chosen) continue;
          placedRects.push(chosen);
          minSX = Math.min(minSX, chosen.x1);
          maxSX = Math.max(maxSX, chosen.x2);
          minSY = Math.min(minSY, chosen.y1);
          maxSY = Math.max(maxSY, chosen.y2);
        }

        const wLeftS = cx + wMinX * candZ;
        const wRightS = cx + wMaxX * candZ;
        const wTopS = cy + wMinY * candZ;
        const wBottomS = cy + wMaxY * candZ;

        return {
          minSX,
          maxSX,
          minSY,
          maxSY,
          leftOverhangPx: Math.max(10, wLeftS - minSX),
          rightOverhangPx: Math.max(10, maxSX - wRightS),
          topOverhangPx: Math.max(isMobile ? 16 : 18, wTopS - minSY),
          bottomOverhangPx: Math.max(12, maxSY - wBottomS),
        };
      };

      for (let pass = 0; pass < 5; pass++) {
        const m = evaluateAt(z, panX, panY);
        const availW = Math.max(60, usableW - m.leftOverhangPx - m.rightOverhangPx);
        const availH = Math.max(60, usableH - m.topOverhangPx - m.bottomOverhangPx);
        const solvedZ = Math.max(0.28, Math.min(1.55, Math.min(availW / worldSpanX, availH / worldSpanY) * 0.96));
        const nextZ = pass < 3 ? z * 0.3 + solvedZ * 0.7 : solvedZ;

        const worldMidX = ((m.minSX + m.maxSX) / 2 - (safeW / 2 + panX)) / z;
        const worldMidY = ((m.minSY + m.maxSY) / 2 - (safeH / 2 + panY)) / z;
        z = nextZ;
        panX = targetCenterX - safeW / 2 - worldMidX * z;
        panY = targetCenterY - safeH / 2 - worldMidY * z;
      }

      // Final exact centering of the combined screen bounds (sun + nodes + labels + date ticks) inside usableRect
      const finalM = evaluateAt(z, panX, panY);
      panX += targetCenterX - (finalM.minSX + finalM.maxSX) / 2;
      panY += targetCenterY - (finalM.minSY + finalM.maxSY) / 2;

      return { x: panX, y: panY, z };
    },
    [nodes, orbitalRings, getNodeLabelMetrics]
  );

  // Direct DOM transform helper
  const applyTransform = useCallback((w = dimensionsRef.current.width, h = dimensionsRef.current.height) => {
    const { x, y, z } = transformRef.current;
    const cx = w / 2 + x;
    const cy = h / 2 + y;
    const attr = `translate(${cx}, ${cy}) scale(${z})`;
    if (groupRef.current) groupRef.current.setAttribute('transform', attr);
    if (ringsGroupRef.current) ringsGroupRef.current.setAttribute('transform', attr);
  }, []);

  const requestTransformUpdate = useCallback(() => {
    if (rafIdRef.current !== null) return;
    rafIdRef.current = requestAnimationFrame(() => {
      applyTransform();
      rafIdRef.current = null;
    });
  }, [applyTransform]);

  const getFilteredNodesForFit = useCallback(
    (mode: 'all' | 'posts' | 'tags') => {
      if (mode === 'all') return nodes;
      return nodes.filter((n) => (mode === 'posts' ? n.type === 'post' : n.type === 'tag'));
    },
    [nodes]
  );

  const fitView = useCallback(
    (w = dimensionsRef.current.width, h = dimensionsRef.current.height, mode: 'all' | 'posts' | 'tags' = filterType) => {
      const targetNodes = getFilteredNodesForFit(mode);
      const fit = computeAutoFit(w, h, targetNodes);
      fitZoomRef.current = fit.z;
      transformRef.current = fit;
      applyTransform(w, h);
      setZoomLevel(fit.z);
      setPanOffset({ x: fit.x, y: fit.y });
    },
    [computeAutoFit, applyTransform, filterType, getFilteredNodesForFit]
  );

  const centerOnNode = useCallback(
    (targetNode: GalaxyNode | undefined | null, minZoom = 1.25) => {
      if (!targetNode) return;
      hasUserInteractedRef.current = true;
      dismissGestureHint();
      const nextZ = Math.min(6, Math.max(transformRef.current.z, minZoom));
      const nextX = -targetNode.x * nextZ;
      const nextY = -targetNode.y * nextZ;
      transformRef.current = { x: nextX, y: nextY, z: nextZ };
      applyTransform();
      setZoomLevel(nextZ);
      setPanOffset({ x: nextX, y: nextY });
    },
    [applyTransform, dismissGestureHint]
  );

  // Initialize modal state once when opened (starts at END date, all nodes visible)
  useLayoutEffect(() => {
    if (!isOpen) {
      setIsCanvasReady(false);
      hasAutoFitRef.current = false;
      hasUserInteractedRef.current = false;
      setMobileSearchOpen(false);
      setChooserNodes(null);
      dismissGestureHint();
      return;
    }

    hasUserInteractedRef.current = false;
    setFilterType(initialFilterMode);
    setSearchQuery('');
    setMobileSearchOpen(false);
    setHoveredNodeId(null);
    setSelectedNodeId(null);
    setChooserNodes(null);
    setSheetDragY(0);
    setShowShortcutsPopover(false);
    setTimelineProgress(1);
    setIsPlayingTimeline(false);
    setTimelineSpeed(1);

    // Show first-open gesture hint on compact/touch screens for 3 seconds or until first gesture
    const shouldShowHint = typeof window !== 'undefined' && (window.innerWidth < 640 || window.innerHeight <= 520 || 'ontouchstart' in window);
    if (shouldShowHint) {
      setShowGestureHint(true);
      if (hintTimerRef.current) clearTimeout(hintTimerRef.current);
      hintTimerRef.current = setTimeout(() => {
        setShowGestureHint(false);
      }, 3000);
    } else {
      setShowGestureHint(false);
    }

    const el = canvasRef.current || svgRef.current;
    const nextW = el?.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 900);
    const nextH = el?.clientHeight || (typeof window !== 'undefined' ? Math.max(220, window.innerHeight - 172) : 640);
    const targetNodes = getFilteredNodesForFit(initialFilterMode);
    const fit = computeAutoFit(nextW, nextH, targetNodes);

    hasAutoFitRef.current = true;
    fitZoomRef.current = fit.z;
    lastMeasuredSizeRef.current = { width: nextW, height: nextH };
    dimensionsRef.current = { width: nextW, height: nextH };
    transformRef.current = fit;
    setDimensions({ width: nextW, height: nextH });
    setZoomLevel(fit.z);
    setPanOffset({ x: fit.x, y: fit.y });
    applyTransform(nextW, nextH);
    setIsCanvasReady(true);

    return () => {
      if (hintTimerRef.current) clearTimeout(hintTimerRef.current);
    };
  }, [isOpen, initialFilterMode, computeAutoFit, applyTransform, getFilteredNodesForFit, dismissGestureHint]);

  useEffect(() => {
    if (!isOpen) return;
    hasUserInteractedRef.current = false;
    fitView(dimensionsRef.current.width, dimensionsRef.current.height, filterType);
  }, [filterType, isOpen, fitView]);

  useLayoutEffect(() => {
    if (isOpen) {
      applyTransform(dimensions.width, dimensions.height);
    }
  }, [isOpen, applyTransform, dimensions.width, dimensions.height]);

  useEffect(() => {
    if (mobileSearchOpen) {
      requestAnimationFrame(() => mobileSearchInputRef.current?.focus());
    }
  }, [mobileSearchOpen]);

  // Chronological timeline stops (exact 0..1 across first -> last post dates)
  const timelineStops = useMemo(() => {
    const denom = timelineMaxTime - timelineMinTime || 1;
    const stops = sortedPosts.map((p) => Math.max(0, Math.min(1, (p.t - timelineMinTime) / denom)));
    if (stops.length === 0) return [0, 1];
    return Array.from(new Set([...stops, 1])).sort((a, b) => a - b);
  }, [sortedPosts, timelineMinTime, timelineMaxTime]);

  const stepTimeline = useCallback(
    (direction: -1 | 1) => {
      setIsPlayingTimeline(false);
      setTimelineProgress((prev) => {
        if (direction < 0) {
          const earlier = timelineStops.filter((s) => s < prev - 0.005);
          return earlier.length > 0 ? earlier[earlier.length - 1] : 0;
        } else {
          const later = timelineStops.filter((s) => s > prev + 0.005);
          return later.length > 0 ? later[0] : 1;
        }
      });
    },
    [timelineStops]
  );

  const togglePlayTimeline = useCallback(() => {
    setIsPlayingTimeline((prev) => {
      if (!prev && timelineProgress >= 0.99) {
        setTimelineProgress(0);
      }
      return !prev;
    });
  }, [timelineProgress]);

  // Close mobile timeline overflow menu on outside tap
  useEffect(() => {
    if (!isMobileTimelineMenuOpen) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (mobileTimelineMenuRef.current && !mobileTimelineMenuRef.current.contains(e.target as Node)) {
        setIsMobileTimelineMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [isMobileTimelineMenuOpen]);

  // Keyboard shortcuts: Esc closes overlays/panel -> modal; + / - / 0 zoom & fit; arrows pan graph (while slider keeps scrubbing)
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        if (isMobileTimelineMenuOpen) {
          setIsMobileTimelineMenuOpen(false);
          return;
        }
        if (mobileSearchOpen) {
          setMobileSearchOpen(false);
          setSearchQuery('');
          return;
        }
        if (showShortcutsPopover) {
          setShowShortcutsPopover(false);
          return;
        }
        if (chooserNodes && chooserNodes.length > 0) {
          setChooserNodes(null);
          return;
        }
        if (selectedNodeId) {
          setSelectedNodeId(null);
          return;
        }
        onClose();
        return;
      }

      const target = e.target as HTMLElement | null;
      const isTextInput =
        (target instanceof HTMLInputElement && target.type !== 'range') ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement;

      if (isTextInput) return;

      const isSliderFocused = target instanceof HTMLInputElement && target.type === 'range';

      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        togglePlayTimeline();
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        hasUserInteractedRef.current = true;
        dismissGestureHint();
        const nextZoom = Math.min(6, transformRef.current.z * 1.25);
        transformRef.current.z = nextZoom;
        applyTransform();
        setZoomLevel(nextZoom);
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        hasUserInteractedRef.current = true;
        dismissGestureHint();
        const minZoom = Math.max(0.2, fitZoomRef.current * 0.5);
        const nextZoom = Math.max(minZoom, transformRef.current.z * 0.8);
        transformRef.current.z = nextZoom;
        applyTransform();
        setZoomLevel(nextZoom);
      } else if (e.key === '0') {
        e.preventDefault();
        hasUserInteractedRef.current = false;
        dismissGestureHint();
        fitView(dimensionsRef.current.width, dimensionsRef.current.height, filterType);
      } else if (!isSliderFocused && (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        e.preventDefault();
        hasUserInteractedRef.current = true;
        dismissGestureHint();
        const panStep = 36;
        if (e.key === 'ArrowLeft') transformRef.current.x += panStep;
        if (e.key === 'ArrowRight') transformRef.current.x -= panStep;
        if (e.key === 'ArrowUp') transformRef.current.y += panStep;
        if (e.key === 'ArrowDown') transformRef.current.y -= panStep;
        applyTransform();
        setPanOffset({ x: transformRef.current.x, y: transformRef.current.y });
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isOpen,
    onClose,
    togglePlayTimeline,
    mobileSearchOpen,
    showShortcutsPopover,
    isMobileTimelineMenuOpen,
    chooserNodes,
    selectedNodeId,
    dismissGestureHint,
    applyTransform,
    fitView,
    filterType,
  ]);

  // Pointer-centered wheel zoom (strictly contained inside plot)
  useEffect(() => {
    const el = canvasRef.current;
    if (!el || !isOpen) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      hasUserInteractedRef.current = true;
      dismissGestureHint();
      const minZoom = Math.max(0.2, fitZoomRef.current * 0.5);
      const maxZoom = 6;
      const oldZoom = transformRef.current.z;
      const zoomFactor = e.deltaY < 0 ? 1.12 : 0.88;
      const nextZoom = Math.min(maxZoom, Math.max(minZoom, oldZoom * zoomFactor));

      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        const cx = rect.width / 2 + transformRef.current.x;
        const cy = rect.height / 2 + transformRef.current.y;
        const wx = (mx - cx) / oldZoom;
        const wy = (my - cy) / oldZoom;
        transformRef.current.x = mx - rect.width / 2 - wx * nextZoom;
        transformRef.current.y = my - rect.height / 2 - wy * nextZoom;
      }

      transformRef.current.z = nextZoom;
      requestTransformUpdate();

      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = setTimeout(() => {
        setZoomLevel(nextZoom);
        setPanOffset({ x: transformRef.current.x, y: transformRef.current.y });
      }, 150);
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', onWheel);
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    };
  }, [isOpen, requestTransformUpdate, dismissGestureHint]);

  // ResizeObserver & orientation change re-measurement on plot container (div clientWidth/clientHeight is reliable across browsers)
  useEffect(() => {
    const el = canvasRef.current || svgRef.current;
    if (!el || !isOpen) return;

    const updateDimensions = (forceReFit = false) => {
      const nextW = el.clientWidth;
      const nextH = el.clientHeight;
      if (!nextW || !nextH) return;

      const prev = lastMeasuredSizeRef.current;
      if (!forceReFit && Math.abs(nextW - prev.width) < 2 && Math.abs(nextH - prev.height) < 2) {
        return;
      }

      lastMeasuredSizeRef.current = { width: nextW, height: nextH };
      dimensionsRef.current = { width: nextW, height: nextH };
      setDimensions({ width: nextW, height: nextH });

      if (forceReFit || !hasAutoFitRef.current || !hasUserInteractedRef.current) {
        hasAutoFitRef.current = true;
        fitView(nextW, nextH, filterType);
      } else {
        applyTransform(nextW, nextH);
      }
      setIsCanvasReady(true);
    };

    const handleOrientation = () => {
      hasUserInteractedRef.current = false;
      requestAnimationFrame(() => updateDimensions(true));
    };

    const ro = new ResizeObserver(() => updateDimensions(false));
    ro.observe(el);
    window.addEventListener('orientationchange', handleOrientation);
    return () => {
      ro.disconnect();
      window.removeEventListener('orientationchange', handleOrientation);
    };
  }, [isOpen, fitView, filterType, applyTransform]);

  // Timeline playback loop (pauses cleanly when tab is hidden)
  useEffect(() => {
    if (isPlayingTimeline && !isPageHidden) {
      timelineIntervalRef.current = setInterval(() => {
        setTimelineProgress((prev) => Math.min(1, prev + 0.012 * timelineSpeed));
      }, 100);
    } else if (timelineIntervalRef.current) {
      clearInterval(timelineIntervalRef.current);
    }
    return () => {
      if (timelineIntervalRef.current) clearInterval(timelineIntervalRef.current);
    };
  }, [isPlayingTimeline, timelineSpeed, isPageHidden]);

  useEffect(() => {
    if (timelineProgress >= 1 && isPlayingTimeline) {
      setIsPlayingTimeline(false);
    }
  }, [timelineProgress, isPlayingTimeline]);

  // Search matching (returns all matched nodes for Enter cycling)
  const { searchMatchedIds, matchedNodesList, firstSearchMatch } = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      return {
        searchMatchedIds: new Set<string>(),
        matchedNodesList: [] as GalaxyNode[],
        firstSearchMatch: null as GalaxyNode | null,
      };
    }
    const matched = new Set<string>();
    const list: GalaxyNode[] = [];
    for (const n of nodes) {
      if (filterType === 'posts' && n.type !== 'post') continue;
      if (filterType === 'tags' && n.type !== 'tag') continue;
      const label = (lang === 'en' ? n.labelEn : n.labelPl).toLowerCase();
      const excerpt = (n.excerpt || '').toLowerCase();
      const tag = (n.rawTag || '').toLowerCase();
      if (label.includes(q) || excerpt.includes(q) || tag.includes(q)) {
        matched.add(n.id);
        list.push(n);
      }
    }
    return {
      searchMatchedIds: matched,
      matchedNodesList: list,
      firstSearchMatch: list[0] || null,
    };
  }, [nodes, searchQuery, filterType, lang]);

  useEffect(() => {
    setSearchCycleIndex(0);
  }, [searchQuery, filterType]);

  const handleCycleSearchMatch = useCallback(() => {
    if (matchedNodesList.length === 0) return;
    const idx = searchCycleIndex % matchedNodesList.length;
    const target = matchedNodesList[idx];
    setSearchCycleIndex((idx + 1) % matchedNodesList.length);
    const denom = timelineMaxTime - timelineMinTime || 1;
    const nodeProgress = Math.max(0, Math.min(1, (target.firstPostTimestamp - timelineMinTime) / denom));
    if (timelineProgress < nodeProgress - 0.01) {
      setTimelineProgress(1);
    }
    setChooserNodes(null);
    setSelectedNodeId(target.id);
    centerOnNode(target, 1.4);
  }, [matchedNodesList, searchCycleIndex, timelineMaxTime, timelineMinTime, timelineProgress, centerOnNode]);

  useEffect(() => {
    if (!isOpen || !searchQuery.trim() || !firstSearchMatch) return;
    const denom = timelineMaxTime - timelineMinTime || 1;
    const nodeProgress = Math.max(0, Math.min(1, (firstSearchMatch.firstPostTimestamp - timelineMinTime) / denom));
    if (timelineProgress < nodeProgress - 0.01) {
      setTimelineProgress(1);
    }
    centerOnNode(firstSearchMatch, 1.35);
  }, [isOpen, searchQuery, firstSearchMatch?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Filtered nodes by tab + timeline reachability
  const { allowedNodes, allowedNodeIds, reachedNodeIds, activePostCount, activeTagCount } = useMemo(() => {
    const currentCutoffTime = timelineMinTime + (timelineMaxTime - timelineMinTime) * timelineProgress;
    const showAll = timelineProgress >= 0.99;

    const filteredByTab = nodes.filter((n) => {
      if (filterType === 'posts' && n.type !== 'post') return false;
      if (filterType === 'tags' && n.type !== 'tag') return false;
      return true;
    });

    const allowedIds = new Set(filteredByTab.map((n) => n.id));
    const reachedIds = new Set<string>();
    let postsVis = 0;
    let tagsVis = 0;

    for (const n of nodes) {
      const thresholdTime = n.type === 'tag' ? n.firstPostTimestamp : n.timestamp;
      if (showAll || thresholdTime <= currentCutoffTime + 1) {
        if (n.type === 'post') postsVis++;
        if (n.type === 'tag') tagsVis++;
        if (allowedIds.has(n.id)) {
          reachedIds.add(n.id);
        }
      }
    }

    return {
      allowedNodes: filteredByTab,
      allowedNodeIds: allowedIds,
      reachedNodeIds: reachedIds,
      activePostCount: postsVis,
      activeTagCount: tagsVis,
    };
  }, [nodes, filterType, timelineProgress, timelineMinTime, timelineMaxTime]);

  const currentTimelineDate = timelineMinTime + (timelineMaxTime - timelineMinTime) * timelineProgress;
  const currentTimelineDateLabel = useMemo(() => formatRingDate(currentTimelineDate, lang, true), [currentTimelineDate, lang]);

  const timelineAriaValueText = useMemo(() => {
    if (lang === 'pl') {
      const pWord = activePostCount === 1 ? 'wpis' : activePostCount >= 2 && activePostCount <= 4 ? 'wpisy' : 'wpisów';
      const tWord = activeTagCount === 1 ? 'tag' : activeTagCount >= 2 && activeTagCount <= 4 ? 'tagi' : 'tagów';
      return `${currentTimelineDateLabel} - ${activePostCount} ${pWord}, ${activeTagCount} ${tWord}`;
    }
    const pWord = activePostCount === 1 ? 'post' : 'posts';
    const tWord = activeTagCount === 1 ? 'tag' : 'tags';
    return `${currentTimelineDateLabel} - ${activePostCount} ${pWord}, ${activeTagCount} ${tWord} visible`;
  }, [lang, currentTimelineDateLabel, activePostCount, activeTagCount]);

  const activeFocusNode = useMemo(() => {
    const targetId = hoveredNodeId || selectedNodeId || (searchQuery.trim() ? firstSearchMatch?.id : null);
    if (!targetId) return null;
    return nodes.find((n) => n.id === targetId) || null;
  }, [hoveredNodeId, selectedNodeId, searchQuery, firstSearchMatch, nodes]);

  const hudNode = useMemo(() => {
    return nodes.find((n) => n.id === selectedNodeId) ?? null;
  }, [nodes, selectedNodeId]);

  const activeConnectedIds = useMemo(() => {
    if (!activeFocusNode) return new Set<string>();
    const set = new Set<string>();
    set.add(activeFocusNode.id);
    activeFocusNode.connectedIds.forEach((id) => set.add(id));
    return set;
  }, [activeFocusNode]);

  const jumpToPostMarker = useCallback(
    (post: BlogPost & { t: number }) => {
      const denom = timelineMaxTime - timelineMinTime || 1;
      const norm = Math.max(0, Math.min(1, (post.t - timelineMinTime) / denom));
      setIsPlayingTimeline(false);
      setTimelineProgress(norm);
      const nodeId = `post-${post.id}`;
      setChooserNodes(null);
      setSelectedNodeId(nodeId);
      const target = nodes.find((n) => n.id === nodeId);
      centerOnNode(target, 1.3);
    },
    [timelineMaxTime, timelineMinTime, nodes, centerOnNode]
  );

  // Unified tap / cluster picker at viewport clientX, clientY
  const handlePlotTap = useCallback(
    (clientX: number, clientY: number) => {
      dismissGestureHint();
      const svgEl = svgRef.current;
      if (!svgEl) return false;
      const rect = svgEl.getBoundingClientRect();
      const tapX = clientX - rect.left;
      const tapY = clientY - rect.top;
      const { x, y, z } = transformRef.current;
      const cx = rect.width / 2 + x;
      const cy = rect.height / 2 + y;

      const candidates = allowedNodes
        .filter((n) => reachedNodeIds.has(n.id))
        .map((n) => {
          const sx = cx + n.x * z;
          const sy = cy + n.y * z;
          return { node: n, dist: Math.hypot(tapX - sx, tapY - sy) };
        })
        .filter((item) => item.dist <= 28)
        .sort((a, b) => a.dist - b.dist);

      if (candidates.length === 0) {
        return false;
      }

      const within16 = candidates.filter((item) => item.dist <= 16);
      if (within16.length >= 2) {
        setSelectedNodeId(null);
        setSheetDragY(0);
        setChooserNodes(within16.map((item) => item.node));
        return true;
      }

      const picked = candidates[0].node;
      setChooserNodes(null);
      setSheetDragY(0);
      setSelectedNodeId((prev) => (prev === picked.id ? null : picked.id));
      return true;
    },
    [allowedNodes, reachedNodeIds, dismissGestureHint]
  );

  // Pan, Drag, Pinch Zoom, and Tap Handlers
  const isDraggingRef = useRef(false);
  const dragStartRef = useRef({ x: 0, y: 0 });
  const mouseDownOriginRef = useRef<{ x: number; y: number } | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const touchOriginRef = useRef<{ x: number; y: number } | null>(null);
  const touchMovedRef = useRef(false);
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartZoomRef = useRef<number>(1);
  const pinchWorldMidRef = useRef<{ wx: number; wy: number } | null>(null);
  const lastBgTapRef = useRef<{ time: number; x: number; y: number }>({ time: 0, x: 0, y: 0 });
  const lastTouchHandledRef = useRef(0);

  const handleMouseDown = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest('.galaxy__zoom') || target.closest('#galaxy_hud_card') || target.closest('#galaxy_cluster_chooser')) {
      return;
    }
    mouseDownOriginRef.current = { x: e.clientX, y: e.clientY };
    isDraggingRef.current = true;
    dragStartRef.current = {
      x: e.clientX - transformRef.current.x,
      y: e.clientY - transformRef.current.y,
    };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isDraggingRef.current) {
      if (e.buttons === 0) {
        isDraggingRef.current = false;
        mouseDownOriginRef.current = null;
        setPanOffset({ x: transformRef.current.x, y: transformRef.current.y });
        return;
      }
      const nextX = e.clientX - dragStartRef.current.x;
      const nextY = e.clientY - dragStartRef.current.y;
      if (Math.hypot(nextX - transformRef.current.x, nextY - transformRef.current.y) > 3) {
        hasUserInteractedRef.current = true;
        dismissGestureHint();
      }
      transformRef.current.x = nextX;
      transformRef.current.y = nextY;
      requestTransformUpdate();
    }
  };

  const handleMouseUp = (e: React.MouseEvent) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;

    const origin = mouseDownOriginRef.current;
    mouseDownOriginRef.current = null;
    setPanOffset({ x: transformRef.current.x, y: transformRef.current.y });

    // Ignore synthetic mouse events fired right after touch tap
    if (Date.now() - lastTouchHandledRef.current < 450) return;

    const target = e.target as HTMLElement;
    if (target.closest('.galaxy__zoom') || target.closest('#galaxy_hud_card') || target.closest('#galaxy_cluster_chooser')) {
      return;
    }

    if (origin && Math.hypot(e.clientX - origin.x, e.clientY - origin.y) <= 6) {
      const hitNode = handlePlotTap(e.clientX, e.clientY);
      if (!hitNode) {
        setSelectedNodeId(null);
        setChooserNodes(null);
      }
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest('.galaxy__zoom') || target.closest('#galaxy_hud_card') || target.closest('#galaxy_cluster_chooser')) {
      return;
    }
    touchMovedRef.current = false;
    if (e.touches.length === 1) {
      const touch = e.touches[0];
      isDraggingRef.current = true;
      touchOriginRef.current = { x: touch.clientX, y: touch.clientY };
      touchStartRef.current = {
        x: touch.clientX - transformRef.current.x,
        y: touch.clientY - transformRef.current.y,
      };
      pinchStartDistRef.current = null;
      pinchWorldMidRef.current = null;
    } else if (e.touches.length === 2) {
      isDraggingRef.current = false;
      touchStartRef.current = null;
      touchMovedRef.current = true;
      hasUserInteractedRef.current = true;
      dismissGestureHint();

      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchStartDistRef.current = Math.hypot(dx, dy);
      pinchStartZoomRef.current = transformRef.current.z;

      const svgEl = svgRef.current;
      if (svgEl) {
        const rect = svgEl.getBoundingClientRect();
        const midX = (e.touches[0].clientX + e.touches[1].clientX) / 2 - rect.left;
        const midY = (e.touches[0].clientY + e.touches[1].clientY) / 2 - rect.top;
        const cx = rect.width / 2 + transformRef.current.x;
        const cy = rect.height / 2 + transformRef.current.y;
        pinchWorldMidRef.current = {
          wx: (midX - cx) / transformRef.current.z,
          wy: (midY - cy) / transformRef.current.z,
        };
      }
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 1 && touchStartRef.current && isDraggingRef.current) {
      const touch = e.touches[0];
      if (touchOriginRef.current) {
        const dist = Math.hypot(touch.clientX - touchOriginRef.current.x, touch.clientY - touchOriginRef.current.y);
        if (dist > 8) {
          touchMovedRef.current = true;
          hasUserInteractedRef.current = true;
          dismissGestureHint();
        }
      }
      transformRef.current.x = touch.clientX - touchStartRef.current.x;
      transformRef.current.y = touch.clientY - touchStartRef.current.y;
      requestTransformUpdate();
    } else if (e.touches.length === 2 && pinchStartDistRef.current) {
      touchMovedRef.current = true;
      hasUserInteractedRef.current = true;
      dismissGestureHint();
      const minZoom = Math.max(0.2, fitZoomRef.current * 0.5);
      const maxZoom = 6;
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const currentDist = Math.hypot(dx, dy);
      const ratio = currentDist / Math.max(1, pinchStartDistRef.current);
      const nextZoom = Math.min(maxZoom, Math.max(minZoom, pinchStartZoomRef.current * ratio));

      const svgEl = svgRef.current;
      if (svgEl && pinchWorldMidRef.current) {
        const rect = svgEl.getBoundingClientRect();
        const midX = (e.touches[0].clientX + e.touches[1].clientX) / 2 - rect.left;
        const midY = (e.touches[0].clientY + e.touches[1].clientY) / 2 - rect.top;
        transformRef.current.x = midX - rect.width / 2 - pinchWorldMidRef.current.wx * nextZoom;
        transformRef.current.y = midY - rect.height / 2 - pinchWorldMidRef.current.wy * nextZoom;
      }

      transformRef.current.z = nextZoom;
      requestTransformUpdate();
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest('.galaxy__zoom') || target.closest('#galaxy_hud_card') || target.closest('#galaxy_cluster_chooser')) {
      return;
    }

    if (e.touches.length === 0) {
      lastTouchHandledRef.current = Date.now();
      const wasTap = !touchMovedRef.current;
      const changedTouch = e.changedTouches[0];

      isDraggingRef.current = false;
      touchStartRef.current = null;
      touchOriginRef.current = null;
      pinchStartDistRef.current = null;
      pinchWorldMidRef.current = null;

      if (wasTap && changedTouch) {
        const hitNode = handlePlotTap(changedTouch.clientX, changedTouch.clientY);
        if (!hitNode) {
          const now = Date.now();
          const dt = now - lastBgTapRef.current.time;
          const dist = Math.hypot(
            changedTouch.clientX - lastBgTapRef.current.x,
            changedTouch.clientY - lastBgTapRef.current.y
          );
          if (dt < 300 && dist < 36) {
            lastBgTapRef.current = { time: 0, x: 0, y: 0 };
            hasUserInteractedRef.current = false;
            setSelectedNodeId(null);
            setChooserNodes(null);
            fitView(dimensionsRef.current.width, dimensionsRef.current.height, filterType);
            return;
          }
          lastBgTapRef.current = { time: now, x: changedTouch.clientX, y: changedTouch.clientY };
          setSelectedNodeId(null);
          setChooserNodes(null);
        }
      }

      setPanOffset({ x: transformRef.current.x, y: transformRef.current.y });
      setZoomLevel(transformRef.current.z);
    } else if (e.touches.length === 1) {
      const touch = e.touches[0];
      isDraggingRef.current = true;
      touchStartRef.current = {
        x: touch.clientX - transformRef.current.x,
        y: touch.clientY - transformRef.current.y,
      };
      pinchStartDistRef.current = null;
      pinchWorldMidRef.current = null;
    }
  };

  // Bottom sheet swipe-down handlers (close on swipe down >= 48px)
  const handleSheetTouchStart = (e: React.TouchEvent) => {
    e.stopPropagation();
    const scrollTop = sheetScrollElRef.current?.scrollTop ?? 0;
    const isHeader = !!(e.target as HTMLElement).closest('[data-sheet-handle]');
    if (isHeader || scrollTop <= 2) {
      sheetDragStartYRef.current = e.touches[0].clientY;
    } else {
      sheetDragStartYRef.current = null;
    }
  };

  const handleSheetTouchMove = (e: React.TouchEvent) => {
    e.stopPropagation();
    if (sheetDragStartYRef.current === null) return;
    const dy = e.touches[0].clientY - sheetDragStartYRef.current;
    if (dy > 0) {
      setSheetDragY(dy);
    }
  };

  const handleSheetTouchEnd = (e: React.TouchEvent) => {
    e.stopPropagation();
    if (sheetDragY >= 48) {
      setSelectedNodeId(null);
      setChooserNodes(null);
    }
    sheetDragStartYRef.current = null;
    setSheetDragY(0);
  };

  // Zoom controls
  const handleZoomIn = () => {
    hasUserInteractedRef.current = true;
    dismissGestureHint();
    const nextZoom = Math.min(6, transformRef.current.z * 1.25);
    transformRef.current.z = nextZoom;
    applyTransform();
    setZoomLevel(nextZoom);
  };

  const handleZoomOut = () => {
    hasUserInteractedRef.current = true;
    dismissGestureHint();
    const minZoom = Math.max(0.2, fitZoomRef.current * 0.5);
    const nextZoom = Math.max(minZoom, transformRef.current.z * 0.8);
    transformRef.current.z = nextZoom;
    applyTransform();
    setZoomLevel(nextZoom);
  };

  const handleResetView = () => {
    hasUserInteractedRef.current = false;
    dismissGestureHint();
    setSelectedNodeId(null);
    setChooserNodes(null);
    setSearchQuery('');
    setMobileSearchOpen(false);
    setTimelineProgress(1);
    setIsPlayingTimeline(false);
    fitView(dimensionsRef.current.width, dimensionsRef.current.height, filterType);
  };

  const plotLayout = useMemo(
    () => getPlotLayout(dimensions.width, dimensions.height),
    [dimensions.width, dimensions.height]
  );

  const activeNodeBoxesForRings = useMemo(() => {
    const safeZ = Math.max(0.2, zoomLevel);
    const cx = dimensions.width / 2 + panOffset.x;
    const cy = dimensions.height / 2 + panOffset.y;
    return allowedNodes
      .filter((n) => reachedNodeIds.has(n.id))
      .map((n) => {
        const r = n.size + 4;
        const sx = cx + n.x * safeZ;
        const sy = cy + n.y * safeZ;
        return { x1: sx - r, x2: sx + r, y1: sy - r, y2: sy + r };
      });
  }, [allowedNodes, reachedNodeIds, zoomLevel, dimensions.width, dimensions.height, panOffset.x, panOffset.y]);

  // All reached orbital ring date labels placed directly on their concentric rings at least-crowded angles
  const ringDateLabelsScreen = useMemo(
    () =>
      computeRingDateLabels({
        orbitalRings,
        width: dimensions.width,
        height: dimensions.height,
        panX: panOffset.x,
        panY: panOffset.y,
        zoom: zoomLevel,
        timelineProgress,
        currentTimelineDate,
        nodeBoxes: activeNodeBoxesForRings,
        showAllRings: false,
      }),
    [orbitalRings, dimensions.width, dimensions.height, panOffset.x, panOffset.y, zoomLevel, timelineProgress, currentTimelineDate, activeNodeBoxesForRings]
  );

  // Strict 4-direction pill label placement: tries right, left, above, below with 8px gap inside usableRect;
  // Post labels wrap up to 2 lines (28 chars/line); Tag labels stay hidden by default until hovered/focused/selected/searched/Tags-tab
  const placedLabels = useMemo(() => {
    const safeZ = Math.max(0.2, zoomLevel);
    const invZ = 1 / safeZ;
    const { isMobile, usableRect, controlsBox, captionBox } = plotLayout;
    const showTagsAtZoom = filterType === 'tags';
    const isSearchActive = searchQuery.trim().length > 0;
    const cx = dimensions.width / 2 + panOffset.x;
    const cy = dimensions.height / 2 + panOffset.y;
    const usableW = Math.max(100, usableRect.right - usableRect.left);
    const maxBoxWidth = isMobile ? Math.min(156, usableW * 0.46) : Math.min(242, usableW * 0.50);

    const activeNodes = allowedNodes.filter((n) => reachedNodeIds.has(n.id));

    const nodeBoxes = activeNodes.map((n) => {
      const isFocusedNode = hoveredNodeId === n.id || selectedNodeId === n.id;
      const r = (isFocusedNode ? n.size * 1.28 : n.size) + 4;
      const sx = cx + n.x * safeZ;
      const sy = cy + n.y * safeZ;
      return {
        id: n.id,
        type: n.type,
        x1: sx - r,
        x2: sx + r,
        y1: sy - r,
        y2: sy + r,
      };
    });
    const postNodeBoxes = nodeBoxes.filter((nb) => nb.type === 'post');

    const sunScreenR = Math.max(24, 34 * safeZ);
    const sunBox: ScreenBox = {
      x1: cx - sunScreenR,
      x2: cx + sunScreenR,
      y1: cy - sunScreenR,
      y2: cy + sunScreenR,
    };

    const fixedObstacles: ScreenBox[] = [
      controlsBox,
      captionBox,
      sunBox,
      ...ringDateLabelsScreen.ticks.map((t) => t.box),
    ];
    const hardObstacles: ScreenBox[] = [controlsBox, captionBox, sunBox];

    const candidates = activeNodes
      .map((n) => {
        const isHovered = hoveredNodeId === n.id;
        const isSelected = selectedNodeId === n.id;
        const isSearchMatch = isSearchActive && searchMatchedIds.has(n.id);
        const isNeighbor = activeConnectedIds.has(n.id);
        const eligible =
          n.type === 'post' || isHovered || isSelected || isSearchMatch || showTagsAtZoom;
        if (!eligible) return null;

        const priority = isHovered || isSelected ? 4 : isSearchMatch ? 3 : isNeighbor ? 2 : n.type === 'post' ? 1 : 0;
        const { lines, displayText, bw, bh } = getNodeLabelMetrics(n, isMobile, maxBoxWidth);

        const sx = cx + n.x * safeZ;
        const sy = cy + n.y * safeZ;
        const nr = (isHovered || isSelected ? n.size * 1.28 : n.size) + 7;

        const diagOffset = Math.round(nr * 0.72);
        const spots: ScreenBox[] = [
          { x1: sx + nr, y1: sy - bh / 2, x2: sx + nr + bw, y2: sy + bh / 2 }, // right
          { x1: sx - nr - bw, y1: sy - bh / 2, x2: sx - nr, y2: sy + bh / 2 }, // left
          { x1: sx - bw / 2, y1: sy - nr - bh, x2: sx + bw / 2, y2: sy - nr }, // above
          { x1: sx - bw / 2, y1: sy + nr, x2: sx + bw / 2, y2: sy + nr + bh }, // below
          { x1: sx + diagOffset, y1: sy - diagOffset - bh, x2: sx + diagOffset + bw, y2: sy - diagOffset }, // top-right
          { x1: sx - diagOffset - bw, y1: sy - diagOffset - bh, x2: sx - diagOffset, y2: sy - diagOffset }, // top-left
          { x1: sx + diagOffset, y1: sy + diagOffset, x2: sx + diagOffset + bw, y2: sy + diagOffset + bh }, // bottom-right
          { x1: sx - diagOffset - bw, y1: sy + diagOffset, x2: sx - diagOffset, y2: sy + diagOffset + bh }, // bottom-left
        ];

        return {
          node: n,
          priority,
          lines,
          displayText,
          sx,
          sy,
          bw,
          bh,
          spots,
          isFocused: isHovered || isSelected || isSearchMatch,
          isNeighbor,
          isDimmed: Boolean(
            (activeFocusNode && !isNeighbor && !isSearchMatch) || (isSearchActive && !isSearchMatch && !isNeighbor)
          ),
        };
      })
      .filter((c): c is NonNullable<typeof c> => Boolean(c))
      .sort((a, b) => b.priority - a.priority);

    const acceptedLabelBoxes: ScreenBox[] = [];

    const isInsideUsable = (s: ScreenBox) =>
      s.x1 >= usableRect.left && s.x2 <= usableRect.right && s.y1 >= usableRect.top && s.y2 <= usableRect.bottom;

    const hitsObstacles = (s: ScreenBox) =>
      nodeBoxes.some((nb) => boxesOverlap(s, nb, 2)) || fixedObstacles.some((ob) => boxesOverlap(s, ob, 2));

    const hitsHardObstacles = (s: ScreenBox) =>
      postNodeBoxes.some((nb) => boxesOverlap(s, nb, 1)) || hardObstacles.some((ob) => boxesOverlap(s, ob, 1));

    const placed: Array<{
      node: GalaxyNode;
      lines: string[];
      displayText: string;
      rectX: number;
      rectY: number;
      rectW: number;
      rectH: number;
      textX: number;
      textY: number;
      fontSizePx: number;
      isFocused: boolean;
      isNeighbor: boolean;
      isDimmed: boolean;
    }> = [];

    for (const c of candidates) {
      if (!c.isFocused && (c.sx < -40 || c.sx > dimensions.width + 40 || c.sy < -40 || c.sy > dimensions.height + 40)) {
        continue;
      }

      let chosen = c.spots.find(
        (spot) =>
          isInsideUsable(spot) &&
          !hitsObstacles(spot) &&
          !acceptedLabelBoxes.some((lb) => boxesOverlap(spot, lb, 3))
      );

      if (!chosen && (c.node.type === 'post' || c.isFocused)) {
        chosen = c.spots.find(
          (spot) =>
            isInsideUsable(spot) &&
            !hitsHardObstacles(spot) &&
            !acceptedLabelBoxes.some((lb) => boxesOverlap(spot, lb, 2))
        );
      }

      if (!chosen && c.isFocused) {
        chosen = c.spots.find((spot) => isInsideUsable(spot));
      }

      if (!chosen) continue;

      acceptedLabelBoxes.push(chosen);
      const localX1 = (chosen.x1 - c.sx) * invZ;
      const localY1 = (chosen.y1 - c.sy) * invZ;
      const rectW = c.bw * invZ;
      const rectH = c.bh * invZ;
      placed.push({
        node: c.node,
        lines: c.lines,
        displayText: c.displayText,
        rectX: localX1,
        rectY: localY1,
        rectW,
        rectH,
        textX: localX1 + rectW / 2,
        textY: localY1 + rectH / 2,
        fontSizePx: isMobile ? 10.5 : 12,
        isFocused: c.isFocused,
        isNeighbor: c.isNeighbor,
        isDimmed: c.isDimmed,
      });
    }

    return placed;
  }, [
    allowedNodes,
    reachedNodeIds,
    filterType,
    zoomLevel,
    panOffset.x,
    panOffset.y,
    dimensions.width,
    dimensions.height,
    plotLayout,
    ringDateLabelsScreen.ticks,
    searchQuery,
    hoveredNodeId,
    selectedNodeId,
    searchMatchedIds,
    activeConnectedIds,
    activeFocusNode,
    getNodeLabelMetrics,
  ]);

  const firstPostTs = sortedPosts[0]?.t ?? minTime;
  const lastPostTs = sortedPosts[sortedPosts.length - 1]?.t ?? maxTime;
  const spansSameYear = new Date(firstPostTs).getFullYear() === new Date(lastPostTs).getFullYear();
  const earliestPostDateLabel = formatRingDate(firstPostTs, lang, true);
  const latestPostDateLabel = formatRingDate(lastPostTs, lang, true);
  const earliestPostDateShort = formatRingDate(firstPostTs, lang, !spansSameYear);
  const latestPostDateShort = formatRingDate(lastPostTs, lang, !spansSameYear);

  const modalContent = (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="galaxy_modal"
          id="galaxy_obsidian_modal_root"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={reducedMotion ? { duration: 0 } : { duration: 0.12 }}
          className="modal-overlay z-50 bg-[var(--backdrop)] backdrop-blur-[4px] select-none"
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
        >
          <motion.div
            ref={modalWindowRef}
            role="dialog"
            aria-modal="true"
            aria-label={lang === 'en' ? 'Constellation Knowledge Graph' : 'Graf Wiedzy Constellation'}
            tabIndex={-1}
            initial={reducedMotion ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97 }}
            transition={reducedMotion ? { duration: 0 } : { duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="galaxy modal-window bg-theme-bg1 border border-theme-border shadow-[0_0_0_1px_hsl(var(--bg-h)_var(--bg-s)_12%/0.55),0_24px_60px_-12px_hsl(var(--bg-h)_var(--bg-s)_6%/0.75)] overscroll-contain"
          >
            {/* 1) HEADER (56px on mobile): single-line title + search button (44px) + close button (44px); inline search replaces title row on mobile */}
            <div className="galaxy__header flex items-center justify-between bg-theme-bg1 border-b border-theme-border relative z-30 gap-2">
              {mobileSearchOpen ? (
                <div className="flex sm:hidden items-center gap-2 w-full min-w-0">
                  <div className="relative flex-1 min-w-0">
                    <Search
                      size={15}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-dim)] pointer-events-none"
                    />
                    <input
                      ref={mobileSearchInputRef}
                      type="text"
                      id="galaxy_mobile_search_input"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleCycleSearchMatch();
                        } else if (e.key === 'Escape') {
                          e.stopPropagation();
                          setMobileSearchOpen(false);
                          setSearchQuery('');
                        }
                      }}
                      placeholder={lang === 'en' ? 'Search posts or tags...' : 'Szukaj wpisów lub tagów...'}
                      className="w-full h-11 bg-theme-bg2 border border-theme-accent/70 rounded-[8px] pl-9 pr-24 text-base text-[var(--text)] font-mono placeholder:text-[var(--text-dim)] focus-visible:outline-2 focus-visible:outline-theme-accent focus-visible:outline-offset-2"
                    />
                    {searchQuery.trim() && (
                      <span
                        className={`absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-mono font-bold tabular-nums pointer-events-none ${
                          searchMatchedIds.size === 0 ? 'text-rose-400' : 'text-theme-accent'
                        }`}
                      >
                        {searchMatchedIds.size === 0
                          ? (lang === 'en' ? 'No matches' : 'Brak')
                          : `${((searchCycleIndex === 0 ? 1 : searchCycleIndex) > matchedNodesList.length ? 1 : (searchCycleIndex === 0 ? 1 : searchCycleIndex))}/${searchMatchedIds.size}`}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    id="galaxy_mobile_search_close_btn"
                    onClick={() => {
                      setMobileSearchOpen(false);
                      setSearchQuery('');
                    }}
                    className="w-11 h-11 rounded-[8px] flex items-center justify-center text-[var(--text-dim)] hover:text-[#f87171] hover:border-[#f87171] bg-[var(--bg-2)] border border-[var(--border)] transition-colors cursor-pointer touch-manipulation shrink-0"
                    aria-label={lang === 'en' ? 'Close search' : 'Zamknij wyszukiwanie'}
                  >
                    <X size={17} />
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div className="w-7 h-7 rounded-[6px] bg-theme-bg2 border border-theme-border text-theme-accent flex items-center justify-center shrink-0">
                      <Compass size={15} className={!reducedMotion && !isPageHidden ? 'animate-spin-slow' : ''} />
                    </div>
                    <h2 className="text-[13px] sm:text-sm font-bold font-mono text-[var(--text)] uppercase tracking-wider truncate whitespace-nowrap">
                      {lang === 'en' ? 'CONSTELLATION NETWORK' : 'SIEĆ POWIĄZAŃ WIEDZY'}
                    </h2>
                  </div>

                  <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 relative">
                    <button
                      type="button"
                      id="galaxy_mobile_search_btn"
                      onClick={() => {
                        dismissGestureHint();
                        setMobileSearchOpen(true);
                      }}
                      className="flex sm:hidden w-11 h-11 rounded-[8px] items-center justify-center text-[var(--text-dim)] hover:text-[var(--text)] bg-[var(--bg-2)] border border-[var(--border)] hover:border-theme-accent transition-colors cursor-pointer touch-manipulation"
                      aria-label={lang === 'en' ? 'Search nodes' : 'Szukaj węzłów'}
                    >
                      <Search size={17} />
                    </button>

                    <button
                      type="button"
                      id="galaxy_shortcuts_btn"
                      onClick={() => setShowShortcutsPopover((prev) => !prev)}
                      aria-expanded={showShortcutsPopover}
                      aria-label={lang === 'en' ? 'Keyboard shortcuts' : 'Skróty klawiszowe'}
                      className={`hidden sm:flex w-10 h-10 rounded-[6px] items-center justify-center border transition-colors cursor-pointer touch-manipulation ${
                        showShortcutsPopover
                          ? 'border-theme-accent bg-theme-accent/15 text-[var(--text)]'
                          : 'border-[var(--border)] bg-[var(--bg-2)] text-[var(--text-dim)] hover:text-[var(--text)] hover:border-theme-accent'
                      }`}
                    >
                      <HelpCircle size={16} />
                    </button>

                    {showShortcutsPopover && (
                      <div
                        role="region"
                        aria-label={lang === 'en' ? 'Shortcuts' : 'Skróty'}
                        className="hidden sm:block absolute top-12 right-0 w-64 p-3 rounded-[8px] bg-[var(--bg-2)] border border-[var(--border-strong)] shadow-xl z-50 font-mono text-xs space-y-2"
                      >
                        <div className="flex items-center justify-between border-b border-[var(--border)] pb-1.5">
                          <span className="font-bold text-[var(--text)] uppercase text-[11px]">
                            {lang === 'en' ? 'Controls & Shortcuts' : 'Sterowanie i skróty'}
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowShortcutsPopover(false)}
                            aria-label={lang === 'en' ? 'Close shortcuts' : 'Zamknij skróty'}
                            className="text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer p-0.5"
                          >
                            <X size={13} />
                          </button>
                        </div>
                        <div className="space-y-1.5 text-[11px] text-[var(--text-dim)]">
                          <div className="flex justify-between gap-2">
                            <span>{lang === 'en' ? 'Play / Pause' : 'Start / Pauza'}</span>
                            <kbd className="px-1.5 py-0.5 bg-[var(--bg-1)] border border-[var(--border)] rounded text-[var(--text)]">Space</kbd>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span>{lang === 'en' ? 'Step timeline' : 'Krok osi czasu'}</span>
                            <kbd className="px-1.5 py-0.5 bg-[var(--bg-1)] border border-[var(--border)] rounded text-[var(--text)]">← / →</kbd>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span>{lang === 'en' ? 'Zoom / Fit' : 'Powiększ / Dopasuj'}</span>
                            <kbd className="px-1.5 py-0.5 bg-[var(--bg-1)] border border-[var(--border)] rounded text-[var(--text)]">+ / - / 0</kbd>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span>{lang === 'en' ? 'Pan graph' : 'Przesuń graf'}</span>
                            <kbd className="px-1.5 py-0.5 bg-[var(--bg-1)] border border-[var(--border)] rounded text-[var(--text)]">← ↑ → ↓</kbd>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span>{lang === 'en' ? 'Cycle matches' : 'Następny wynik'}</span>
                            <kbd className="px-1.5 py-0.5 bg-[var(--bg-1)] border border-[var(--border)] rounded text-[var(--text)]">Enter</kbd>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span>{lang === 'en' ? 'Close panel / view' : 'Zamknij panel / widok'}</span>
                            <kbd className="px-1.5 py-0.5 bg-[var(--bg-1)] border border-[var(--border)] rounded text-[var(--text)]">Esc</kbd>
                          </div>
                        </div>
                      </div>
                    )}

                    <button
                      type="button"
                      id="galaxy_close_desktop_btn"
                      onClick={onClose}
                      className="w-11 h-11 sm:w-10 sm:h-10 rounded-[8px] sm:rounded-[6px] flex items-center justify-center text-[var(--text-dim)] hover:text-[#f87171] hover:border-[#f87171] hover:bg-[#f87171]/[0.08] focus-visible:text-[#f87171] focus-visible:border-[#f87171] bg-[var(--bg-2)] border border-[var(--border)] transition-colors cursor-pointer touch-manipulation"
                      aria-label={lang === 'en' ? 'Close (Esc)' : 'Zamknij (Esc)'}
                    >
                      <X size={17} />
                    </button>
                  </div>
                </>
              )}
            </div>

            {/* 2) FILTER ROW: clean segmented control All / Posts / Tags + desktop inline search */}
            <div className="galaxy__filters relative flex items-center justify-between gap-2 py-2 sm:py-1.5 short:py-0 bg-theme-bg1 border-b border-theme-border z-20 font-mono text-xs">
              <div
                role="tablist"
                aria-label={lang === 'en' ? 'Graph filter' : 'Filtr grafu'}
                className="grid grid-cols-3 sm:inline-flex items-center gap-1 bg-theme-bg2 p-1 rounded-[8px] border border-theme-border w-full sm:w-auto shrink-0 min-h-[42px] sm:min-h-0"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={filterType === 'all'}
                  id="galaxy_filter_all_btn"
                  onClick={() => setFilterType('all')}
                  className={`min-h-[34px] sm:h-7 sm:min-h-0 px-2 sm:px-2.5 rounded-[6px] text-[11px] uppercase font-bold cursor-pointer select-none touch-manipulation whitespace-nowrap flex items-center justify-center truncate transition-colors ${
                    filterType === 'all'
                      ? 'bg-theme-accent/[0.16] text-[var(--text)] shadow-[inset_0_0_0_1px_hsl(var(--ac-h)_var(--ac-s)_var(--ac-l)/0.55)]'
                      : 'text-[var(--text-dim)] hover:text-[var(--text)]'
                  }`}
                >
                  <span>
                    {lang === 'en' ? 'All' : 'Wszystko'} ({nodes.length})
                  </span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={filterType === 'posts'}
                  id="galaxy_filter_posts_btn"
                  onClick={() => setFilterType('posts')}
                  className={`min-h-[34px] sm:h-7 sm:min-h-0 px-2 sm:px-2.5 rounded-[6px] text-[11px] uppercase font-bold cursor-pointer select-none touch-manipulation whitespace-nowrap flex items-center justify-center gap-1.5 truncate transition-colors ${
                    filterType === 'posts'
                      ? 'bg-theme-accent/[0.16] text-[var(--text)] shadow-[inset_0_0_0_1px_hsl(var(--ac-h)_var(--ac-s)_var(--ac-l)/0.55)]'
                      : 'text-[var(--text-dim)] hover:text-[var(--text)]'
                  }`}
                >
                  <span className="text-[#4ade80]">●</span>
                  <span>
                    {lang === 'en' ? 'Posts' : 'Wpisy'} ({sortedPosts.length})
                  </span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={filterType === 'tags'}
                  id="galaxy_filter_tags_btn"
                  onClick={() => setFilterType('tags')}
                  className={`min-h-[34px] sm:h-7 sm:min-h-0 px-2 sm:px-2.5 rounded-[6px] text-[11px] uppercase font-bold cursor-pointer select-none touch-manipulation whitespace-nowrap flex items-center justify-center gap-1.5 truncate transition-colors ${
                    filterType === 'tags'
                      ? 'bg-theme-accent/[0.16] text-[var(--text)] shadow-[inset_0_0_0_1px_hsl(var(--ac-h)_var(--ac-s)_var(--ac-l)/0.55)]'
                      : 'text-[var(--text-dim)] hover:text-[var(--text)]'
                  }`}
                >
                  <span className="text-[#a78bfa]">◆</span>
                  <span>
                    {lang === 'en' ? 'Tags' : 'Tagi'} ({allTagsList.length})
                  </span>
                </button>
              </div>

              {/* Desktop/Tablet Inline Search */}
              <div className="hidden sm:block relative w-[260px] md:w-[310px] lg:w-[340px] shrink-0 min-w-0">
                <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-dim)] pointer-events-none" />
                <input
                  ref={desktopSearchInputRef}
                  type="text"
                  id="galaxy_nodes_search_input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleCycleSearchMatch();
                    }
                  }}
                  placeholder={lang === 'en' ? 'Search posts or tags (Enter)...' : 'Szukaj wpisów lub tagów (Enter)...'}
                  className={`w-full h-9 short:h-8 bg-theme-bg2 border border-theme-border rounded-[6px] pl-8 ${
                    searchQuery.trim() ? 'pr-20' : 'pr-3'
                  } text-xs text-[var(--text)] font-mono placeholder:text-[var(--text-dim)] focus:border-theme-accent focus-visible:outline-2 focus-visible:outline-theme-accent focus-visible:outline-offset-2`}
                />
                {searchQuery.trim() && (
                  <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center gap-1">
                    <span
                      className={`text-[11px] font-mono font-bold tabular-nums px-1.5 py-0.5 rounded-[4px] ${
                        searchMatchedIds.size === 0
                          ? 'bg-rose-500/15 text-rose-400'
                          : 'text-theme-accent'
                      }`}
                    >
                      {searchMatchedIds.size === 0
                        ? (lang === 'en' ? 'No matches' : 'Brak')
                        : `${searchMatchedIds.size}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="text-[var(--text-dim)] hover:text-[var(--text)] w-6 h-6 flex items-center justify-center cursor-pointer"
                      aria-label={lang === 'en' ? 'Clear search' : 'Wyczyść wyszukiwanie'}
                    >
                      <X size={14} />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* 3) GRAPH PLOT STAGE + DOCKED NODE DETAIL / CLUSTER CHOOSER SHEET */}
            <div className="relative min-h-0 flex flex-col sm:flex-row overflow-hidden bg-theme-bg1">
              <div
                ref={canvasRef}
                className="galaxy__plot flex-1 bg-theme-bg1 cursor-grab active:cursor-grabbing select-none touch-none"
                style={{
                  backgroundImage:
                    'radial-gradient(circle at 50% 50%, hsl(var(--gl-h) var(--gl-s) var(--gl-l) / 0.14) 0%, hsl(var(--ac-h) var(--ac-s) var(--ac-l) / 0.05) 45%, transparent 74%)',
                }}
                onMouseDown={handleMouseDown}
                onDoubleClick={(e) => {
                  const target = e.target as HTMLElement;
                  if (target.closest('.galaxy__zoom') || target.closest('#galaxy_hud_card') || target.closest('#galaxy_cluster_chooser')) {
                    return;
                  }
                  hasUserInteractedRef.current = false;
                  setSelectedNodeId(null);
                  setChooserNodes(null);
                  fitView(dimensionsRef.current.width, dimensionsRef.current.height, filterType);
                }}
                onTouchStart={handleTouchStart}
                onTouchMove={handleTouchMove}
                onTouchEnd={handleTouchEnd}
              >
                {/* Background Concentric Date Rings + Radial Spokes */}
                <svg
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 w-full h-full"
                  viewBox={`0 0 ${dimensions.width} ${dimensions.height}`}
                  style={{
                    WebkitMaskImage: 'radial-gradient(ellipse 94% 94% at 50% 50%, #000 66%, transparent 98%)',
                    maskImage: 'radial-gradient(ellipse 94% 94% at 50% 50%, #000 66%, transparent 98%)',
                  }}
                >
                  <defs>
                    <radialGradient id="galaxyCoreGlow" cx="50%" cy="50%" r="50%">
                      <stop offset="0%" stopColor={themeColors.accent} stopOpacity="0.13" />
                      <stop offset="48%" stopColor={themeColors.glow} stopOpacity="0.06" />
                      <stop offset="100%" stopColor={themeColors.bg1} stopOpacity="0" />
                    </radialGradient>
                  </defs>
                  <g
                    ref={ringsGroupRef}
                    transform={`translate(${dimensions.width / 2 + panOffset.x}, ${dimensions.height / 2 + panOffset.y}) scale(${zoomLevel})`}
                    style={{ opacity: isCanvasReady ? 1 : 0 }}
                  >
                    <OrbitalRingsBackdropLayer
                      orbitalRings={orbitalRings}
                      strokeColor={themeColors.border}
                      dimCutouts={[
                        ...ringDateLabelsScreen.ticks.map((tick) => {
                          const invZ = ringDateLabelsScreen.invZ;
                          const pillW = (ringDateLabelsScreen.isMobile ? 44 : 68) * invZ;
                          const pillH = (ringDateLabelsScreen.isMobile ? 13 : 16) * invZ;
                          return {
                            key: `ring-${tick.dateStr}`,
                            x: tick.worldX - pillW / 2 - 2 * invZ,
                            y: tick.worldY - pillH / 2 - 2 * invZ,
                            w: pillW + 4 * invZ,
                            h: pillH + 4 * invZ,
                            rx: 4 * invZ,
                          };
                        }),
                        ...placedLabels.map((lbl) => {
                          const invZ = 1 / Math.max(0.2, zoomLevel);
                          return {
                            key: `lbl-${lbl.node.id}`,
                            x: lbl.node.x + lbl.rectX - 2 * invZ,
                            y: lbl.node.y + lbl.rectY - 2 * invZ,
                            w: lbl.rectW + 4 * invZ,
                            h: lbl.rectH + 4 * invZ,
                            rx: 6 * invZ,
                          };
                        }),
                      ]}
                    />
                    <RadialSpokes strokeColor={themeColors.border} />
                  </g>
                </svg>

                {/* Main Interactive SVG Canvas */}
                <svg
                  id="galaxy_svg_canvas"
                  ref={svgRef}
                  className="relative z-10 block w-full h-full"
                  viewBox={`0 0 ${dimensions.width} ${dimensions.height}`}
                >
                  <defs>
                    <radialGradient id="sunCoreGlow" cx="50%" cy="50%" r="50%">
                      <stop offset="0%" stopColor={themeColors.glow} stopOpacity="0.24" />
                      <stop offset="42%" stopColor={themeColors.accent} stopOpacity="0.11" />
                      <stop offset="100%" stopColor={themeColors.bg1} stopOpacity="0" />
                    </radialGradient>
                  </defs>

                  <g
                    ref={groupRef}
                    transform={`translate(${dimensions.width / 2 + panOffset.x}, ${dimensions.height / 2 + panOffset.y}) scale(${zoomLevel})`}
                    style={{ opacity: isCanvasReady ? 1 : 0 }}
                  >
                    {isLowEnd ? (
                      <SolarCoreLite animated={!reducedMotion && !isPageHidden} themeColors={themeColors} />
                    ) : (
                      <SolarCore animated={!reducedMotion && !isPageHidden} themeColors={themeColors} />
                    )}

                    <ConstellationEdges
                      edges={edges}
                      reachedNodeIds={reachedNodeIds}
                      allowedNodeIds={allowedNodeIds}
                      activeFocusNode={activeFocusNode}
                      accentColor={themeColors.accent}
                      borderStrongColor={themeColors.borderStrong}
                      invZoom={1 / Math.max(0.2, zoomLevel)}
                    />

                    {/* WORLD-LOCKED CONCENTRIC RING DATE LABELS (clean borderless typographic ticks below nodes & labels) */}
                    {isCanvasReady && ringDateLabelsScreen.ticks.length > 0 && (
                      <g data-layer="ring-date-axis" className="pointer-events-none select-none">
                        {ringDateLabelsScreen.ticks.map((tick) => {
                          const invZ = ringDateLabelsScreen.invZ;
                          const fontPx = (ringDateLabelsScreen.isMobile ? 9.5 : 10.5) * invZ;
                          return (
                            <g key={tick.dateStr} opacity="0.88">
                              <circle
                                cx={tick.dotWorldX}
                                cy={tick.dotWorldY}
                                r={(1.9 * invZ).toFixed(2)}
                                fill={themeColors.textDim}
                                stroke={themeColors.bg1}
                                strokeWidth={(1 * invZ).toFixed(2)}
                              />
                              <text
                                x={tick.worldX}
                                y={tick.worldY}
                                textAnchor="middle"
                                dominantBaseline="central"
                                fill={themeColors.textDim}
                                paintOrder="stroke"
                                stroke={themeColors.bg1}
                                strokeWidth={(4 * invZ).toFixed(2)}
                                strokeLinejoin="round"
                                fontSize={fontPx.toFixed(2)}
                                fontFamily="monospace"
                                fontWeight="600"
                              >
                                {tick.label}
                              </text>
                            </g>
                          );
                        })}
                      </g>
                    )}

                    {/* Nodes Layer (unreached timeline nodes remain at 15% opacity in place so layout never jumps) */}
                    <g data-layer="nodes">
                      {allowedNodes.map((node) => {
                        const safeZoom = Math.max(0.2, zoomLevel);
                        const invZ = 1 / safeZoom;
                        const isReached = reachedNodeIds.has(node.id);
                        const isHovered = isReached && hoveredNodeId === node.id;
                        const isSelected = isReached && selectedNodeId === node.id;
                        const isSearchActive = searchQuery.trim().length > 0;
                        const isSearchMatch = isReached && isSearchActive && searchMatchedIds.has(node.id);
                        const isNeighbor = isReached && activeConnectedIds.has(node.id);
                        const isDimmed =
                          !isReached ||
                          Boolean(
                            (activeFocusNode && !isNeighbor && !isSearchMatch) ||
                              (isSearchActive && !isSearchMatch && !isNeighbor)
                          );

                        const visualR = (isHovered || isSelected ? node.size * 1.28 : node.size) * invZ;
                        const hitR = Math.max(22, node.size * 2.5) * invZ;
                        const nodeOpacity = !isReached ? 0.15 : isDimmed ? 0.25 : 1;
                        const fullLabelTitle = lang === 'en' ? node.labelEn : node.labelPl;

                        return (
                          <g
                            key={node.id}
                            data-node-id={node.id}
                            data-node-type={node.type}
                            data-reached={isReached ? 'true' : 'false'}
                            role={isReached ? 'button' : undefined}
                            tabIndex={isReached ? 0 : -1}
                            aria-label={
                              isReached
                                ? `${fullLabelTitle}${node.dateStr ? ` (${formatDisplayDate(node.dateStr, lang)})` : ''}`
                                : undefined
                            }
                            transform={`translate(${node.x}, ${node.y})`}
                            onMouseEnter={() => {
                              if (isReached) setHoveredNodeId(node.id);
                            }}
                            onMouseLeave={() => setHoveredNodeId(null)}
                            onFocus={() => {
                              if (isReached) setHoveredNodeId(node.id);
                            }}
                            onBlur={() => {
                              setHoveredNodeId((prev) => (prev === node.id ? null : prev));
                            }}
                            onKeyDown={(e) => {
                              if (!isReached) return;
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                e.stopPropagation();
                                dismissGestureHint();
                                setChooserNodes(null);
                                setSelectedNodeId((prev) => (prev === node.id ? null : node.id));
                              }
                            }}
                            className={isReached ? 'cursor-pointer transition-opacity duration-150 focus-visible:outline-2 focus-visible:outline-theme-accent focus-visible:outline-offset-2' : 'pointer-events-none'}
                            opacity={nodeOpacity}
                          >
                            {isReached && <title>{fullLabelTitle}</title>}
                            <circle cx="0" cy="0" r={hitR} fill="transparent" />
                            {!isLowEnd && !reducedMotion && !isPageHidden && isReached && (isHovered || isSelected || isSearchMatch) && (
                              <circle
                                cx="0"
                                cy="0"
                                r={visualR * 1.9}
                                fill="none"
                                stroke={isSearchMatch ? themeColors.accent : node.color}
                                strokeWidth={(1.6 * invZ).toFixed(2)}
                                className="animate-ping"
                                style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
                                opacity="0.75"
                              />
                            )}

                            {node.type === 'tag' ? (
                              <polygon
                                points={`0,${-visualR} ${visualR},0 0,${visualR} ${-visualR},0`}
                                fill={isHovered || isSelected ? '#ddd6fe' : node.color}
                                stroke={isSearchMatch ? themeColors.accent : themeColors.text}
                                strokeWidth={((isHovered || isSelected || isSearchMatch ? 2 : 1.1) * invZ).toFixed(2)}
                              />
                            ) : (
                              <circle
                                cx="0"
                                cy="0"
                                r={visualR}
                                fill={isHovered || isSelected ? '#86efac' : node.color}
                                stroke={isSearchMatch ? themeColors.accent : themeColors.text}
                                strokeWidth={((isHovered || isSelected || isSearchMatch ? 2.2 : 1.2) * invZ).toFixed(2)}
                              />
                            )}
                          </g>
                        );
                      })}
                    </g>

                    {/* Labels Layer (lightweight translucent surface halo without sticker borders when resting) */}
                    <g data-layer="labels" className="pointer-events-none select-none">
                      {placedLabels.map((lbl) => {
                        const safeZoom = Math.max(0.2, zoomLevel);
                        const invZ = 1 / safeZoom;
                        const lineHeightWorld = lbl.fontSizePx * 1.24 * invZ;
                        const fullTitle = lang === 'en' ? lbl.node.labelEn : lbl.node.labelPl;
                        return (
                          <g
                            key={`lbl-${lbl.node.id}`}
                            transform={`translate(${lbl.node.x}, ${lbl.node.y})`}
                            opacity={lbl.isDimmed ? 0.28 : 1}
                          >
                            <title>{fullTitle}</title>
                            <rect
                              x={lbl.rectX}
                              y={lbl.rectY}
                              width={lbl.rectW}
                              height={lbl.rectH}
                              rx={5 * invZ}
                              fill={lbl.isFocused ? themeColors.bg2 : themeColors.bg1}
                              fillOpacity={lbl.isFocused ? '0.94' : '0.80'}
                              stroke={lbl.isFocused ? themeColors.accent : 'transparent'}
                              strokeWidth={((lbl.isFocused ? 1.4 : 0) * invZ).toFixed(2)}
                            />
                            <text
                              x={lbl.textX}
                              y={lbl.lines.length > 1 ? lbl.textY - lineHeightWorld * 0.5 : lbl.textY}
                              textAnchor="middle"
                              dominantBaseline="central"
                              fill={themeColors.text}
                              fontSize={(lbl.fontSizePx * invZ).toFixed(2)}
                              fontFamily="monospace"
                              fontWeight={lbl.isFocused || lbl.node.type === 'post' ? '600' : '500'}
                            >
                              {lbl.lines.map((lineText, lineIdx) => (
                                <tspan
                                  key={lineIdx}
                                  x={lbl.textX}
                                  dy={lineIdx === 0 ? 0 : lineHeightWorld}
                                >
                                  {lineText}
                                </tspan>
                              ))}
                            </text>
                          </g>
                        );
                      })}
                    </g>
                  </g>
                </svg>

                {/* First-open compact gesture hint (auto-hides after 3s or first gesture) */}
                {showGestureHint && !hudNode && !chooserNodes && (
                  <div
                    role="status"
                    className="pointer-events-none select-none absolute top-2.5 left-1/2 -translate-x-1/2 max-w-[calc(100%-24px)] px-3 py-1 rounded-[6px] bg-[var(--bg-2)]/95 border border-[var(--border-strong)] font-mono text-[11px] text-[var(--text)] whitespace-nowrap truncate shadow-md z-20"
                  >
                    {lang === 'en'
                      ? 'Pinch to zoom · drag to move · tap a node'
                      : 'Uszczypnij, aby powiększyć · przesuń · dotknij węzeł'}
                  </div>
                )}

                {/* Bottom-left Visible Read-Only Legend Row (compact 1-line on narrow viewports) */}
                <div
                  role="note"
                  aria-label={lang === 'en' ? 'Graph legend' : 'Legenda grafu'}
                  className={`galaxy__caption ${plotLayout.isHorizontalZoom || dimensions.width < 560 ? 'galaxy__caption--compact' : ''}`}
                >
                  <span className="inline-flex items-center gap-1.5 text-[var(--text)] whitespace-nowrap">
                    <span className="text-[#4ade80]" aria-hidden="true">●</span>
                    <span>{lang === 'en' ? 'Posts' : 'Wpisy'}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[var(--text)] whitespace-nowrap">
                    <span className="text-[#a78bfa]" aria-hidden="true">◆</span>
                    <span>{lang === 'en' ? 'Tags' : 'Tagi'}</span>
                  </span>
                  {!plotLayout.isHorizontalZoom && dimensions.width >= 560 && (
                    <span className="inline-flex items-center gap-1.5 text-[var(--text-dim)] whitespace-nowrap">
                      <span aria-hidden="true">·</span>
                      <span>{lang === 'en' ? 'Centre = oldest, outer = newest' : 'Środek = najstarsze, zewnątrz = najnowsze'}</span>
                    </span>
                  )}
                </div>

                {/* Floating Zoom Controls inside Graph Bottom-Right (+, -, fit); horizontal when usable width < 340px */}
                <div
                  role="group"
                  aria-label={lang === 'en' ? 'Zoom controls' : 'Powiększenie'}
                  className={`galaxy__zoom ${plotLayout.isHorizontalZoom ? 'galaxy__zoom--horizontal' : ''}`}
                >
                  <button
                    type="button"
                    id="galaxy_zoom_in_btn"
                    onClick={handleZoomIn}
                    aria-label={lang === 'en' ? 'Zoom in' : 'Przybliż'}
                  >
                    <ZoomIn size={20} strokeWidth={1.75} />
                  </button>
                  <button
                    type="button"
                    id="galaxy_zoom_out_btn"
                    onClick={handleZoomOut}
                    aria-label={lang === 'en' ? 'Zoom out' : 'Oddal'}
                  >
                    <ZoomOut size={20} strokeWidth={1.75} />
                  </button>
                  <button
                    type="button"
                    id="galaxy_fit_btn"
                    onClick={handleResetView}
                    aria-label={lang === 'en' ? 'Fit graph to view' : 'Dopasuj graf'}
                  >
                    <Maximize2 size={20} strokeWidth={1.75} />
                  </button>
                </div>
              </div>

              {/* CLUSTER CHOOSER SHEET (shown when tap lands within 16px of multiple nodes) */}
              {chooserNodes && chooserNodes.length > 1 && (
                <div
                  id="galaxy_cluster_chooser"
                  role="region"
                  aria-label={lang === 'en' ? 'Choose overlapping node' : 'Wybierz nakładający się węzeł'}
                  className="absolute bottom-0 inset-x-0 z-30 max-h-[55%] rounded-t-xl border-t-2 border-theme-accent/70 shadow-[0_-12px_32px_rgba(2,6,23,0.85)] sm:static sm:inset-auto sm:z-auto sm:shrink-0 sm:w-64 md:w-72 sm:max-h-full sm:rounded-none sm:border-t-0 sm:border-l sm:border-theme-border sm:shadow-none bg-theme-bg1 font-mono text-xs flex flex-col overflow-hidden"
                  style={sheetDragY > 0 ? { transform: `translateY(${sheetDragY}px)` } : undefined}
                  onClick={(e) => e.stopPropagation()}
                  onMouseDown={(e) => e.stopPropagation()}
                  onTouchStart={handleSheetTouchStart}
                  onTouchMove={handleSheetTouchMove}
                  onTouchEnd={handleSheetTouchEnd}
                >
                  <div data-sheet-handle className="shrink-0 px-3.5 py-2 border-b border-theme-border bg-theme-bg2">
                    <div className="sm:hidden w-10 h-1 rounded-full bg-theme-border-strong mx-auto mb-1.5" />
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text)]">
                        {lang === 'en' ? 'Multiple nodes nearby' : 'Kilka węzłów obok siebie'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setChooserNodes(null)}
                        className="w-11 h-11 sm:w-8 sm:h-8 flex items-center justify-center rounded-[6px] text-[var(--text-dim)] hover:text-[#f87171] hover:border-[#f87171] bg-theme-bg2 border border-theme-border cursor-pointer shrink-0 touch-manipulation"
                        aria-label={lang === 'en' ? 'Close chooser' : 'Zamknij wybór'}
                      >
                        <X size={15} />
                      </button>
                    </div>
                  </div>
                  <div ref={sheetScrollElRef} className="flex-1 min-h-0 overflow-y-auto p-3 space-y-1.5">
                    {chooserNodes.map((candidate) => (
                      <button
                        key={candidate.id}
                        type="button"
                        onClick={() => {
                          setChooserNodes(null);
                          setSelectedNodeId(candidate.id);
                        }}
                        className="w-full min-h-[44px] px-3 py-2 rounded-[6px] bg-theme-bg2 border border-theme-border hover:border-theme-accent/60 hover:bg-theme-bg3 text-left flex items-center gap-2.5 cursor-pointer touch-manipulation"
                      >
                        <span
                          className={`shrink-0 ${
                            candidate.type === 'tag'
                              ? 'w-2.5 h-2.5 rotate-45 bg-[#a78bfa]'
                              : 'w-2.5 h-2.5 rounded-full bg-[#4ade80]'
                          }`}
                        />
                        <span className="flex-1 min-w-0 text-xs font-semibold text-[var(--text)] truncate">
                          {lang === 'en' ? candidate.labelEn : candidate.labelPl}
                        </span>
                        <span className="text-[11px] text-[var(--text-dim)] uppercase shrink-0">
                          {candidate.type}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* NODE DETAILS: Mobile Bottom Sheet (< 640px, swipe down or tap outside closes) / Desktop Docked Right Card */}
              {hudNode && !chooserNodes && (
                <motion.div
                  id="galaxy_hud_card"
                  initial={reducedMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
                  transition={reducedMotion ? { duration: 0 } : { duration: 0.14 }}
                  className="absolute bottom-0 inset-x-0 z-30 max-h-[62%] rounded-t-xl border-t-2 border-theme-accent/70 shadow-[0_-12px_32px_rgba(2,6,23,0.85)] sm:static sm:inset-auto sm:z-auto sm:shrink-0 sm:w-64 md:w-72 desk:w-80 sm:max-h-full sm:rounded-none sm:border-t-0 sm:border-l sm:border-theme-border sm:shadow-none bg-theme-bg1 font-mono text-xs flex flex-col overflow-hidden"
                  style={sheetDragY > 0 ? { transform: `translateY(${sheetDragY}px)` } : undefined}
                  onClick={(e) => e.stopPropagation()}
                  onMouseDown={(e) => e.stopPropagation()}
                  onTouchStart={handleSheetTouchStart}
                  onTouchMove={handleSheetTouchMove}
                  onTouchEnd={handleSheetTouchEnd}
                >
                  <div data-sheet-handle className="shrink-0 px-3.5 py-2 border-b border-theme-border bg-theme-bg2">
                    <div className="sm:hidden w-10 h-1 rounded-full bg-theme-border-strong mx-auto mb-1.5" />
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0 flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider truncate">
                        <span className={hudNode.type === 'tag' ? 'text-[#a78bfa] font-bold shrink-0' : 'text-[#4ade80] font-bold shrink-0'}>
                          {hudNode.type === 'tag' ? 'TAG' : lang === 'en' ? 'POST' : 'WPIS'}
                        </span>
                        {hudNode.dateStr && (
                          <span className="inline-flex items-center gap-1.5 truncate text-[var(--text-dim)] tabular-nums">
                            <span>·</span>
                            <Calendar size={11} className="text-theme-accent shrink-0" />
                            <span className="truncate">{formatDisplayDate(hudNode.dateStr, lang)}</span>
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        id="galaxy_hud_close_btn"
                        onClick={() => {
                          setSelectedNodeId(null);
                          setHoveredNodeId(null);
                        }}
                        className="w-11 h-11 sm:w-8 sm:h-8 flex items-center justify-center rounded-[6px] sm:rounded-[4px] text-[var(--text-dim)] hover:text-[#f87171] hover:border-[#f87171] bg-theme-bg2 hover:bg-theme-bg3 transition-colors cursor-pointer border border-theme-border shrink-0 touch-manipulation"
                        aria-label={lang === 'en' ? 'Close node details' : 'Zamknij szczegóły węzła'}
                      >
                        <X size={15} />
                      </button>
                    </div>
                  </div>

                  <div
                    ref={sheetScrollElRef}
                    className="flex-1 min-h-0 overflow-y-auto px-3.5 py-2.5 space-y-2.5 overscroll-contain scrollbar-thin scrollbar-thumb-theme-border"
                  >
                    <div className="space-y-1.5 pb-2 border-b border-theme-border">
                      <h3 className="font-bold text-[var(--text)] text-[14px] sm:text-xs desk:text-sm leading-snug break-words">
                        {lang === 'en' ? hudNode.labelEn : hudNode.labelPl}
                      </h3>
                      {hudNode.rawPost && hudNode.rawPost.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {hudNode.rawPost.tags.map((t) => (
                            <button
                              key={t}
                              type="button"
                              onClick={() => setSelectedNodeId(`tag-${t}`)}
                              className="px-2 py-1 rounded-[4px] bg-theme-bg2 border border-theme-border hover:border-[#a78bfa]/70 text-[11px] font-mono text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer touch-manipulation"
                            >
                              #{t.toLowerCase()}
                            </button>
                          ))}
                        </div>
                      )}
                      {hudNode.excerpt && (
                        <p className="text-[var(--text-dim)] text-[11px] font-sans leading-relaxed line-clamp-2 short:hidden">
                          {hudNode.excerpt}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <span className="text-[11px] uppercase tracking-wider text-[var(--text-dim)] font-bold block">
                        {hudNode.type === 'tag'
                          ? lang === 'en'
                            ? `Posts with this tag (${hudNode.connectedIds.length})`
                            : `Wpisy z tym tagiem (${hudNode.connectedIds.length})`
                          : lang === 'en'
                            ? `Connected (${hudNode.connectedIds.length})`
                            : `Powiązane (${hudNode.connectedIds.length})`}
                      </span>
                      <div className="flex flex-col gap-1.5">
                        {hudNode.connectedIds.map((id) => {
                          const target = nodes.find((n) => n.id === id);
                          if (!target) return null;
                          return (
                            <button
                              key={id}
                              type="button"
                              onClick={() => setSelectedNodeId(id)}
                              className="w-full text-left min-h-[44px] sm:min-h-[34px] px-2.5 py-1.5 rounded-[6px] bg-theme-bg2 border border-theme-border hover:border-theme-accent/60 hover:bg-theme-bg3 text-[var(--text)] text-xs cursor-pointer transition-colors select-none leading-snug flex items-center justify-between gap-2 touch-manipulation"
                            >
                              <span className="line-clamp-2">{lang === 'en' ? target.labelEn : target.labelPl}</span>
                              <span className="text-[11px] text-theme-accent shrink-0">→</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="shrink-0 px-3.5 py-2.5 border-t border-theme-border bg-theme-bg1 flex gap-2">
                    {hudNode.type === 'post' && hudNode.rawPost && (
                      <>
                        <button
                          type="button"
                          id="galaxy_hud_read_article_btn"
                          onClick={() => {
                            if (onSelectBlogPost && hudNode.rawPost) {
                              onSelectBlogPost(hudNode.rawPost);
                              onClose();
                            }
                          }}
                          className="flex-1 h-11 sm:h-9 bg-[#1d4ed8] hover:bg-[#1e40af] border border-[#1d4ed8] rounded-[6px] text-white font-bold uppercase tracking-wider text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors touch-manipulation"
                        >
                          <BookOpen size={14} />
                          <span>{lang === 'en' ? 'Open post' : 'Otwórz wpis'}</span>
                        </button>

                        {onOpenAiDiscussion && (
                          <button
                            type="button"
                            id="galaxy_hud_ai_discuss_btn"
                            onClick={() => {
                              if (onOpenAiDiscussion && hudNode.rawPost) {
                                onOpenAiDiscussion(hudNode.rawPost);
                                onClose();
                              }
                            }}
                            className="h-11 w-11 sm:h-9 sm:w-10 rounded-[6px] bg-theme-bg2 hover:bg-theme-bg3 border border-[#a78bfa] text-[var(--text)] flex items-center justify-center cursor-pointer transition-colors touch-manipulation shrink-0"
                            aria-label={lang === 'en' ? 'Discuss with AI' : 'Dyskutuj z AI'}
                          >
                            <Bot size={16} />
                          </button>
                        )}
                      </>
                    )}

                    {hudNode.type === 'tag' && hudNode.rawTag && onSelectTag && (
                      <button
                        type="button"
                        id="galaxy_hud_filter_tag_btn"
                        onClick={() => {
                          if (onSelectTag && hudNode.rawTag) {
                            onSelectTag(hudNode.rawTag);
                            onClose();
                          }
                        }}
                        className="w-full h-11 sm:h-9 rounded-[6px] bg-theme-bg2 hover:bg-theme-bg3 border border-[#a78bfa] text-[var(--text)] font-bold uppercase tracking-wider text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors touch-manipulation"
                      >
                        <TagIcon size={14} />
                        <span>{lang === 'en' ? `Filter posts by #${hudNode.rawTag.toLowerCase()}` : `Filtruj wpisy #${hudNode.rawTag.toLowerCase()}`}</span>
                      </button>
                    )}
                  </div>
                </motion.div>
              )}
            </div>

            {/* 4) TIMELINE BAR (grouped transport + inline date readout on mobile portrait; compact single-row on desktop & short landscape) */}
            <div className="timeline font-mono relative">
              {/* Transport group: Prev, Play/Pause, Next (on mobile portrait Next sits right alongside Play; on desktop/short kept cohesive) */}
              <div className="timeline__left">
                <button
                  type="button"
                  id="galaxy_timeline_prev_btn"
                  onClick={() => stepTimeline(-1)}
                  className="flex short:hidden w-10 h-10 sm:w-9 sm:h-9 rounded-full border border-theme-border bg-theme-bg2 hover:bg-theme-bg3 hover:border-theme-accent/60 text-[var(--text-dim)] hover:text-theme-accent items-center justify-center transition-colors cursor-pointer touch-manipulation shrink-0"
                  aria-label={lang === 'en' ? 'Previous milestone' : 'Poprzedni punkt'}
                >
                  <SkipBack size={14} />
                </button>

                <button
                  type="button"
                  id="galaxy_timeline_play_btn"
                  onClick={togglePlayTimeline}
                  className="w-11 h-11 sm:w-10 sm:h-10 short:w-10 short:h-10 rounded-full border border-theme-accent/60 bg-theme-accent/[0.12] hover:bg-theme-accent/25 text-theme-accent hover:text-[var(--text)] flex items-center justify-center transition-colors cursor-pointer touch-manipulation shrink-0"
                  aria-label={
                    isPlayingTimeline
                      ? lang === 'en'
                        ? 'Pause timeline'
                        : 'Pauza'
                      : lang === 'en'
                        ? 'Play timeline'
                        : 'Odtwórz'
                  }
                >
                  {isPlayingTimeline ? <Pause size={16} /> : <Play size={16} className="ml-0.5" />}
                </button>

                <button
                  type="button"
                  id="galaxy_timeline_next_btn"
                  onClick={() => stepTimeline(1)}
                  className="flex sm:hidden short:hidden w-10 h-10 rounded-full border border-theme-border bg-theme-bg2 hover:bg-theme-bg3 hover:border-theme-accent/60 text-[var(--text-dim)] hover:text-theme-accent items-center justify-center transition-colors cursor-pointer touch-manipulation shrink-0"
                  aria-label={lang === 'en' ? 'Next milestone' : 'Następny punkt'}
                >
                  <SkipForward size={14} />
                </button>
              </div>

              {/* Right group: desktop Next + Speed; mobile portrait active date + 1-tap Speed; short landscape ··· menu */}
              <div className="timeline__right">
                <button
                  type="button"
                  id="galaxy_timeline_next_desktop_btn"
                  onClick={() => stepTimeline(1)}
                  className="hidden sm:flex short:hidden w-9 h-9 rounded-full border border-theme-border bg-theme-bg2 hover:bg-theme-bg3 hover:border-theme-accent/60 text-[var(--text-dim)] hover:text-theme-accent items-center justify-center transition-colors cursor-pointer touch-manipulation shrink-0"
                  aria-label={lang === 'en' ? 'Next milestone' : 'Następny punkt'}
                >
                  <SkipForward size={14} />
                </button>

                <span className="sm:hidden short:hidden px-2.5 py-1 rounded-[6px] bg-theme-bg2 border border-theme-border text-[11px] font-mono font-semibold text-[var(--text)] whitespace-nowrap tabular-nums">
                  {currentTimelineDateLabel}
                </span>

                <button
                  type="button"
                  id="galaxy_timeline_speed_btn"
                  onClick={() => setTimelineSpeed((prev) => (prev === 1 ? 2 : prev === 2 ? 4 : 1))}
                  className="flex short:hidden w-10 h-10 sm:w-9 sm:h-9 rounded-full border border-theme-border bg-theme-bg2 hover:bg-theme-bg3 hover:border-theme-accent/60 text-[11px] font-bold text-theme-accent tabular-nums transition-colors cursor-pointer items-center justify-center shrink-0 touch-manipulation"
                  aria-label={lang === 'en' ? 'Playback speed' : 'Prędkość odtwarzania'}
                >
                  {timelineSpeed}×
                </button>

                {/* Short landscape ··· overflow menu */}
                <div ref={mobileTimelineMenuRef} className="hidden short:block relative shrink-0">
                  <button
                    type="button"
                    id="galaxy_timeline_more_btn"
                    onClick={() => setIsMobileTimelineMenuOpen((prev) => !prev)}
                    aria-haspopup="menu"
                    aria-expanded={isMobileTimelineMenuOpen}
                    aria-label={lang === 'en' ? 'Timeline options' : 'Opcje osi czasu'}
                    className="w-10 h-10 rounded-full border border-theme-border bg-theme-bg2 hover:bg-theme-bg3 text-[var(--text-dim)] hover:text-[var(--text)] flex items-center justify-center transition-colors cursor-pointer touch-manipulation"
                  >
                    <MoreHorizontal size={18} aria-hidden="true" />
                  </button>

                  {isMobileTimelineMenuOpen && (
                    <div
                      role="menu"
                      aria-label={lang === 'en' ? 'Timeline options' : 'Opcje osi czasu'}
                      className="absolute left-0 bottom-[calc(100%+8px)] w-56 rounded-[8px] bg-theme-bg1 border border-[var(--border-strong)] shadow-[0_14px_34px_rgba(2,6,23,0.92)] p-2 z-50 space-y-1.5"
                    >
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => stepTimeline(-1)}
                          className="min-h-[40px] px-2.5 rounded-[6px] bg-theme-bg2 border border-theme-border hover:border-theme-accent/60 text-xs text-[var(--text)] flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation"
                        >
                          <SkipBack size={13} aria-hidden="true" />
                          <span>{lang === 'en' ? 'Prev' : 'Poprz.'}</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => stepTimeline(1)}
                          className="min-h-[40px] px-2.5 rounded-[6px] bg-theme-bg2 border border-theme-border hover:border-theme-accent/60 text-xs text-[var(--text)] flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation"
                        >
                          <span>{lang === 'en' ? 'Next' : 'Nast.'}</span>
                          <SkipForward size={13} aria-hidden="true" />
                        </button>
                      </div>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => setTimelineSpeed((prev) => (prev === 1 ? 2 : prev === 2 ? 4 : 1))}
                        className="w-full min-h-[44px] px-3 rounded-[6px] bg-theme-bg2 border border-theme-border hover:border-theme-accent/60 text-xs text-[var(--text)] flex items-center justify-between cursor-pointer touch-manipulation"
                      >
                        <span>{lang === 'en' ? 'Playback speed' : 'Prędkość'}</span>
                        <span className="font-bold text-theme-accent tabular-nums">{timelineSpeed}×</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Timeline track: inline compact bounds on mobile portrait; thumb bubble + bottom bounds on desktop/landscape */}
              <div className="timeline__bar">
                <div className="flex items-center gap-2 sm:block w-full min-w-0">
                  <span className="timeline__end sm:hidden short:hidden">
                    {earliestPostDateShort}
                  </span>

                  <div className="timeline__slider-wrap flex-1 min-w-0">
                    <div className="timeline__track-pad">
                      <div
                        aria-hidden="true"
                        className="hidden sm:block short:block pointer-events-none absolute -top-5 -translate-x-1/2 px-2 py-0.5 rounded-[5px] bg-theme-bg2 border border-theme-accent/60 text-[11px] font-mono font-semibold text-[var(--text)] whitespace-nowrap tabular-nums shadow-sm z-20"
                        style={{ left: `clamp(44px, ${timelineProgress * 100}%, calc(100% - 44px))` }}
                      >
                        {currentTimelineDateLabel}
                      </div>
                      <div className="relative w-full h-1.5 rounded-full bg-theme-border">
                        <div
                          className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-[#2563eb] to-theme-accent"
                          style={{ width: `${timelineProgress * 100}%` }}
                        />
                        <input
                          type="range"
                          id="galaxy_timeline_slider"
                          role="slider"
                          min={0}
                          max={1}
                          step={0.01}
                          value={timelineProgress}
                          aria-valuemin={0}
                          aria-valuemax={1}
                          aria-valuenow={Number(timelineProgress.toFixed(2))}
                          aria-valuetext={timelineAriaValueText}
                          aria-label={lang === 'en' ? 'Timeline scrubber' : 'Suwak osi czasu'}
                          onChange={(e) => {
                            setTimelineProgress(parseFloat(e.target.value));
                            setIsPlayingTimeline(false);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
                              e.preventDefault();
                              stepTimeline(1);
                            } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
                              e.preventDefault();
                              stepTimeline(-1);
                            } else if (e.key === 'Home') {
                              e.preventDefault();
                              setIsPlayingTimeline(false);
                              setTimelineProgress(0);
                            } else if (e.key === 'End') {
                              e.preventDefault();
                              setIsPlayingTimeline(false);
                              setTimelineProgress(1);
                            }
                          }}
                          className="peer absolute top-1/2 -translate-y-1/2 inset-x-0 w-full h-10 opacity-0 cursor-ew-resize z-20"
                        />
                        {/* Thumb centered strictly on track */}
                        <div
                          className="pointer-events-none absolute top-1/2 w-5 h-5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_0_3px_hsl(var(--ac-h)_var(--ac-s)_var(--ac-l)/0.32)] peer-focus-visible:ring-2 peer-focus-visible:ring-theme-accent peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-[var(--bg-1)] z-10"
                          style={{ left: `${timelineProgress * 100}%` }}
                        />

                        {/* 44x44px hit-area markers centered vertically on the track */}
                        {sortedPosts.map((p) => {
                          const norm = Math.max(0, Math.min(1, (p.t - timelineMinTime) / (timelineMaxTime - timelineMinTime || 1)));
                          const isReached = norm <= timelineProgress + 0.005;
                          const pTitle = lang === 'en' ? p.titleEn : p.titlePl;
                          const pDateLabel = formatRingDate(p.t, lang, true);
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                jumpToPostMarker(p);
                              }}
                              className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-11 h-11 flex items-center justify-center cursor-pointer z-30 touch-manipulation"
                              style={{ left: `${norm * 100}%` }}
                              data-tip={`${pTitle} · ${pDateLabel}`}
                              aria-label={`${pTitle} · ${pDateLabel}`}
                            >
                              <span className={`timeline__marker ${isReached ? 'timeline__marker--reached' : ''}`} />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <span className="timeline__end sm:hidden short:hidden">
                    {latestPostDateShort}
                  </span>
                </div>

                <div className="hidden sm:flex short:flex items-center justify-between w-full px-[10px]">
                  <span
                    className={`timeline__end transition-opacity duration-150 ${
                      currentTimelineDateLabel === earliestPostDateLabel ? 'opacity-0 select-none' : ''
                    }`}
                    aria-hidden={currentTimelineDateLabel === earliestPostDateLabel ? true : undefined}
                  >
                    <span className="md:hidden">{earliestPostDateShort}</span>
                    <span className="hidden md:inline">{earliestPostDateLabel}</span>
                  </span>

                  <span
                    className={`timeline__end transition-opacity duration-150 ${
                      currentTimelineDateLabel === latestPostDateLabel ? 'opacity-0 select-none' : ''
                    }`}
                    aria-hidden={currentTimelineDateLabel === latestPostDateLabel ? true : undefined}
                  >
                    <span className="md:hidden">{latestPostDateShort}</span>
                    <span className="hidden md:inline">{latestPostDateLabel}</span>
                  </span>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
