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
  RotateCcw, 
  Play, 
  Pause, 
  Search, 
  Layers, 
  Sparkles, 
  BookOpen, 
  Tag as TagIcon,
  ExternalLink,
  Bot,
  Filter,
  Maximize2,
  Minimize2,
  Calendar,
  Clock,
  Compass,
  SkipBack,
  SkipForward,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { BlogPost, Repository } from '../types';
import { useFocusTrap } from '../hooks/useFocusTrap';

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
  radius: number; // orbital distance from center
  angle: number;  // polar angle in radians
  x: number;      // cartesian x
  y: number;      // cartesian y
  size: number;   // rendered node radius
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

// Lightweight Solar Core for low-end / battery saver / reduced motion devices
const SolarCoreLite = React.memo(function SolarCoreLite({ animated = false }: { animated?: boolean }) {
  return (
    <g className="pointer-events-none select-none">
      <circle r="90" fill="url(#sunCoreGlow)" opacity="0.8" />
      <circle r="64" fill="none" stroke="#f59e0b" strokeWidth="1.5" strokeDasharray="12,6" opacity="0.8" className={animated ? "galaxy-spin-ccw" : undefined} />
      <circle r="48" fill="#170d04" stroke="#fbbf24" strokeWidth="2" />
      <circle r="20" fill="#fbbf24" />
      <circle r="5" fill="#ffffff" />
    </g>
  );
});

// Full Solar Core using GPU compositor CSS transform rotation instead of SMIL animateTransform
const SolarCore = React.memo(function SolarCore({ animated = true }: { animated?: boolean }) {
  return (
    <g className="pointer-events-none select-none">
      {/* Outer Solar Aura Corona Disc */}
      <circle cx="0" cy="0" r="64" fill="url(#sunCoreGlow)" filter="url(#sunGlow)" opacity="0.85" />

      {/* Outer Clockwise Rotating Solar Flare Beams (CSS GPU Transform) */}
      <g className={animated ? "galaxy-spin-cw" : undefined}>
        <circle cx="0" cy="0" r="56" fill="none" stroke="none" />
        {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg, i) => {
          const rad = (deg * Math.PI) / 180;
          const x2 = Math.cos(rad) * 56;
          const y2 = Math.sin(rad) * 56;
          return (
            <line
              key={i}
              x1="0"
              y1="0"
              x2={x2}
              y2={y2}
              stroke={i % 2 === 0 ? "#fbbf24" : "var(--accent)"}
              strokeWidth={i % 3 === 0 ? "2" : "1"}
              opacity={i % 2 === 0 ? "0.65" : "0.4"}
              strokeDasharray={i % 2 === 0 ? "none" : "3,5"}
            />
          );
        })}
      </g>

      {/* Counter-Clockwise Rotating Corona Plasma Ring (CSS GPU Transform) */}
      <g className={animated ? "galaxy-spin-ccw" : undefined}>
        <circle cx="0" cy="0" r="44" fill="none" stroke="#f59e0b" strokeWidth="1.2" strokeDasharray="10,5" opacity="0.75" />
        <circle cx="0" cy="0" r="36" fill="none" stroke="var(--accent)" strokeWidth="0.9" strokeDasharray="5,6" opacity="0.65" />
      </g>

      {/* Inner Solar Plasma Body */}
      <circle cx="0" cy="0" r="30" fill="#170d04" stroke="#fbbf24" strokeWidth="1.8" filter="url(#glow)" />
      <circle cx="0" cy="0" r="20" fill="#d97706" opacity="0.4" />
      <circle cx="0" cy="0" r="13" fill="#fbbf24" filter="url(#glow)" />
      <circle cx="0" cy="0" r="7" fill="#fffbebe6" />
      <circle cx="0" cy="0" r="3.5" fill="#ffffff" />
    </g>
  );
});

// Memoized Radial Spokes background (static - never recalculates on hover/drag)
const RadialSpokes = React.memo(function RadialSpokes() {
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
            stroke="var(--border)"
            strokeWidth="0.75"
            strokeDasharray="2,8"
            opacity="0.45"
          />
        );
      })}
    </g>
  );
});

// Memoized Orbital Rings layer (static - independent of node hover)
interface OrbitalRingsProps {
  orbitalRings: Array<{
    dateStr: string;
    timestamp: number;
    radius: number;
    label: string;
  }>;
  minOrbitalRadius: number;
  maxOrbitalRadius: number;
}

const OrbitalRingsLayer = React.memo(function OrbitalRingsLayer({
  orbitalRings,
  minOrbitalRadius,
  maxOrbitalRadius
}: OrbitalRingsProps) {
  return (
    <g className="pointer-events-none select-none">
      {/* Central Radial Cosmic Glow */}
      <circle cx="0" cy="0" r="245" fill="url(#galaxyCoreGlow)" />

      {orbitalRings.map((ring, idx) => {
        const r = ring.radius;
        return (
          <g key={ring.dateStr}>
            {/* Orbital line circle */}
            <circle
              cx="0"
              cy="0"
              r={r}
              fill="none"
              stroke="var(--border)"
              strokeWidth="0.9"
              strokeDasharray={idx % 2 === 0 ? "4,4" : "2,6"}
              opacity="0.75"
            />

            {/* Small axis tick on the vertical timeline axis */}
            <line
              x1="-4"
              y1={-r}
              x2="4"
              y2={-r}
              stroke="#60a5fa"
              strokeWidth="1.2"
              opacity="0.85"
            />

            {/* Date label on top axis (high-contrast legible size) */}
            <text
              x="0"
              y={-r - 5}
              textAnchor="middle"
              fill="#9fb3d9"
              stroke="var(--bg-0)"
              strokeWidth="2.5"
              paintOrder="stroke"
              fontSize="10"
              fontFamily="monospace"
              letterSpacing="0.6"
              opacity="0.95"
            >
              {ring.label}
            </text>
          </g>
        );
      })}

      {/* TIMELINE VERTICAL SPINE AXIS (Core -> Outer) */}
      <line
        x1="0"
        y1={-minOrbitalRadius + 12}
        x2="0"
        y2={-maxOrbitalRadius - 12}
        stroke="var(--border-strong)"
        strokeWidth="1"
        strokeDasharray="2,4"
        opacity="0.65"
      />
    </g>
  );
});

// Memoized Constellation Edges layer (compiled into optimized single path segments)
interface ConstellationEdgesProps {
  edges: GalaxyEdge[];
  visibleNodeIds: Set<string>;
  activeFocusNode: GalaxyNode | null;
}

const ConstellationEdges = React.memo(function ConstellationEdges({
  edges,
  visibleNodeIds,
  activeFocusNode
}: ConstellationEdgesProps) {
  // Split into inactive path and active focused path to minimize SVG DOM nodes
  const { normalPath, focusedPath } = useMemo(() => {
    let nPath = '';
    let fPath = '';

    for (let i = 0; i < edges.length; i++) {
      const edge = edges[i];
      if (!visibleNodeIds.has(edge.source) || !visibleNodeIds.has(edge.target)) {
        continue;
      }

      const isConnectedToFocus = activeFocusNode && 
        (edge.source === activeFocusNode.id || edge.target === activeFocusNode.id);

      const segment = `M${edge.sourceNode.x.toFixed(1)},${edge.sourceNode.y.toFixed(1)}L${edge.targetNode.x.toFixed(1)},${edge.targetNode.y.toFixed(1)}`;
      if (isConnectedToFocus) {
        fPath += segment;
      } else {
        nPath += segment;
      }
    }

    return { normalPath: nPath, focusedPath: fPath };
  }, [edges, visibleNodeIds, activeFocusNode]);

  return (
    <g className="pointer-events-none select-none">
      {/* Background normal edges (dim further when focusing a specific node) */}
      {normalPath && (
        <path
          d={normalPath}
          stroke="#60a5fa"
          strokeWidth="0.8"
          strokeDasharray="3,3"
          opacity={activeFocusNode ? 0.1 : 0.25}
          fill="none"
        />
      )}

      {/* Active/Highlighted focus edges */}
      {focusedPath && (
        <path
          d={focusedPath}
          stroke="var(--accent)"
          strokeWidth="1.9"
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
  repositories = [],
  lang,
  initialFilterMode = 'all',
  onSelectBlogPost,
  onSelectTag,
  onOpenAiDiscussion
}: GalaxyGraphModalProps) {
  const modalWindowRef = useRef<HTMLDivElement>(null);
  useFocusTrap(isOpen, modalWindowRef, onClose, { escapeDisabled: true });

  // User motion preference (animations are disabled only when prefers-reduced-motion is active)
  const reducedMotion = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  }, []);

  // Truly constrained hardware detection (e.g. <= 2 CPU cores AND <= 2GB RAM)
  const isLowEnd = useMemo(() => {
    if (typeof window === 'undefined') return false;
    const cores = navigator.hardwareConcurrency ?? 8;
    const memory = (navigator as any).deviceMemory ?? 8;
    return cores <= 2 && memory <= 2;
  }, []);

  // Node selection handler: switches immediately between nodes while suppressing synthetic click after touchEnd
  const lastNodeTapRef = useRef<{ id: string; time: number }>({ id: '', time: 0 });
  const handleNodeSelect = useCallback((nodeId: string, viaTouch = false) => {
    const now = Date.now();
    if (!viaTouch && lastNodeTapRef.current.id === nodeId && now - lastNodeTapRef.current.time < 400) {
      return;
    }
    lastNodeTapRef.current = { id: nodeId, time: now };
    setSelectedNodeId(prev => (prev === nodeId ? null : nodeId));
  }, []);

  // State
  const [filterType, setFilterType] = useState<'all' | 'posts' | 'tags'>(initialFilterMode);
  const [searchQuery, setSearchQuery] = useState('');
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [zoomLevel, setZoomLevel] = useState(1.25);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [isLegendOpenMobile, setIsLegendOpenMobile] = useState(false);
  const [isLegendCollapsedDesktop, setIsLegendCollapsedDesktop] = useState(false);
  const [mobileBarMode, setMobileBarMode] = useState<'search' | 'timeline'>('search');
  const [isCanvasReady, setIsCanvasReady] = useState(false);

  // High-performance direct DOM transform tracking
  const groupRef = useRef<SVGGElement | null>(null);
  const transformRef = useRef({ x: 0, y: 0, z: 1.25 });
  const rafIdRef = useRef<number | null>(null);
  const debounceTimerRef = useRef<any>(null);
  const hasAutoFitRef = useRef(false);
  const lastMeasuredSizeRef = useRef({ width: 0, height: 0 });

  // Timeline playback state
  const [isPlayingTimeline, setIsPlayingTimeline] = useState(false);
  const [timelineProgress, setTimelineProgress] = useState(1); // 0 to 1
  const [timelineSpeed, setTimelineSpeed] = useState<1 | 2 | 4>(1);
  const timelineIntervalRef = useRef<any>(null);

  // Canvas & SVG Container size references
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [dimensions, setDimensions] = useState(() => {
    if (typeof window !== 'undefined') {
      return { width: window.innerWidth, height: Math.max(260, window.innerHeight - 130) };
    }
    return { width: 900, height: 700 };
  });
  const dimensionsRef = useRef(dimensions);
  dimensionsRef.current = dimensions;

  // Date ranges calculation (core = oldest · outer = newer)
  const { minTime, maxTime, sortedPosts } = useMemo(() => {
    const parsed = blogPosts.map(p => {
      const parts = p.date.split('-');
      const t = parts.length === 3
        ? new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10)).getTime()
        : new Date(p.date).getTime();
      return {
        ...p,
        t: isNaN(t) ? new Date(2026, 5, 18).getTime() : t
      };
    }).sort((a, b) => a.t - b.t); // Rigorous ascending Unix Timestamp sort: oldest -> newest

    const minT = parsed.length > 0 ? parsed[0].t : new Date(2026, 5, 18).getTime();
    const maxT = parsed.length > 0 ? parsed[parsed.length - 1].t : new Date(2026, 7, 14).getTime();

    // Balanced buffer so earliest and latest nodes sit gracefully away from extremes
    const timeSpan = maxT - minT || (30 * 24 * 60 * 60 * 1000);
    const buffer = timeSpan * 0.05;
    return { minTime: minT - buffer, maxTime: maxT + buffer, sortedPosts: parsed };
  }, [blogPosts]);

  const minOrbitalRadius = 80;
  const maxOrbitalRadius = 210;

  // Pure time-to-radius mapping: core = oldest, outer = newer
  const getTimeRadius = useCallback((timestamp: number): number => {
    if (maxTime <= minTime) return (minOrbitalRadius + maxOrbitalRadius) / 2;
    const ratio = Math.max(0, Math.min(1, (timestamp - minTime) / (maxTime - minTime)));
    return minOrbitalRadius + ratio * (maxOrbitalRadius - minOrbitalRadius);
  }, [minTime, maxTime]);

  // Dynamic chronological orbital rings generated directly from the time scale
  const orbitalRings = useMemo(() => {
    if (sortedPosts.length === 0) return [];

    const uniqueDates = Array.from(new Set(sortedPosts.map(p => p.date)));

    return uniqueDates.map(dateStr => {
      const parts = dateStr.split('-');
      const t = parts.length === 3
        ? new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10)).getTime()
        : new Date(dateStr).getTime();
      const r = getTimeRadius(t);
      const d = new Date(t);
      const day = d.getDate();
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const label = `${day < 10 ? '0' + day : day} ${monthNames[d.getMonth()]} ${d.getFullYear()}`;
      return {
        dateStr,
        timestamp: t,
        radius: r,
        label
      };
    }).sort((a, b) => a.timestamp - b.timestamp);
  }, [sortedPosts, getTimeRadius]);

  // Compute all galaxy nodes and connected edges
  const { nodes, edges, allTagsList } = useMemo(() => {
    const calculatedNodes: GalaxyNode[] = [];
    const calculatedEdges: GalaxyEdge[] = [];
    const nodeMap = new Map<string, GalaxyNode>();

    // 1. Generate Post Nodes
    sortedPosts.forEach((post, idx) => {
      const orbitalRadius = getTimeRadius(post.t);
      const goldenAngle = 2.39996323; // radians
      const angle = (idx * goldenAngle) + (idx % 2 === 0 ? 0.35 : -0.25);

      const x = Math.cos(angle) * orbitalRadius;
      const y = Math.sin(angle) * orbitalRadius;

      const readingTime = (lang === 'en' ? post.readingTimeEn : post.readingTimePl) || '3 min read';
      const excerpt = lang === 'en' ? post.excerptEn : post.excerptPl;

      const node: GalaxyNode = {
        id: `post-${post.id}`,
        type: 'post',
        labelEn: post.titleEn,
        labelPl: post.titlePl,
        dateStr: post.date,
        timestamp: post.t,
        radius: orbitalRadius,
        angle,
        x,
        y,
        size: 8.5,
        color: '#4ade80',
        connectedIds: post.tags.map(t => `tag-${t}`),
        rawPost: post,
        excerpt,
        readingTime
      };

      calculatedNodes.push(node);
      nodeMap.set(node.id, node);
    });

    // 2. Generate Tag Nodes (Memory Hubs)
    const tagToPostsMap = new Map<string, string[]>();
    sortedPosts.forEach(p => {
      p.tags.forEach(t => {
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
      let count = 0;

      connectedPostIds.forEach(pId => {
        const pNode = nodeMap.get(pId);
        if (pNode) {
          avgX += pNode.x;
          avgY += pNode.y;
          avgTime += pNode.timestamp;
          count++;
        }
      });

      if (count > 0) {
        avgX /= count;
        avgY /= count;
        avgTime /= count;
      }

      const tagAngle = Math.atan2(avgY, avgX) + ((idx % 3 - 1) * 0.38);
      const tagTimeRadius = getTimeRadius(avgTime || (minTime + (maxTime - minTime) * 0.5));
      const tagDist = Math.min(220, Math.max(minOrbitalRadius - 10, tagTimeRadius + ((idx % 2 === 0 ? 18 : -16))));

      const x = Math.cos(tagAngle) * tagDist;
      const y = Math.sin(tagAngle) * tagDist;

      const node: GalaxyNode = {
        id: `tag-${tag}`,
        type: 'tag',
        labelEn: `#${tag.toUpperCase()}`,
        labelPl: `#${tag.toUpperCase()}`,
        timestamp: avgTime || minTime + (maxTime - minTime) * 0.5,
        radius: tagDist,
        angle: tagAngle,
        x,
        y,
        size: 9,
        color: '#a78bfa',
        connectedIds: connectedPostIds,
        rawTag: tag,
        excerpt: `${connectedPostIds.length} ${lang === 'en' ? 'linked articles' : 'połączonych artykułów'}`
      };

      calculatedNodes.push(node);
      nodeMap.set(node.id, node);
    });

    // 3. Connect Edges (Posts to Tags)
    calculatedNodes.forEach(sourceNode => {
      if (sourceNode.type === 'post') {
        sourceNode.connectedIds.forEach(targetId => {
          const targetNode = nodeMap.get(targetId);
          if (targetNode) {
            calculatedEdges.push({
              id: `${sourceNode.id}->${targetId}`,
              source: sourceNode.id,
              target: targetId,
              sourceNode,
              targetNode
            });
          }
        });
      }
    });

    return {
      nodes: calculatedNodes,
      edges: calculatedEdges,
      allTagsList: uniqueTags
    };
  }, [sortedPosts, minTime, maxTime, lang, getTimeRadius]);

  // Compute exact bounding-box auto-fit (centers & scales constellation ~2x larger so it fills viewport cleanly)
  const computeAutoFit = useCallback((width: number, height: number, targetNodes: GalaxyNode[] = nodes) => {
    const safeW = Math.max(240, width);
    const safeH = Math.max(200, height);
    if (targetNodes.length === 0) {
      return { x: 0, y: 0, z: 1.2 };
    }

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < targetNodes.length; i++) {
      const n = targetNodes[i];
      if (n.x < minX) minX = n.x;
      if (n.x > maxX) maxX = n.x;
      if (n.y < minY) minY = n.y;
      if (n.y > maxY) maxY = n.y;
    }

    // Include solar core origin and label margins
    minX = Math.min(minX, -55);
    maxX = Math.max(maxX, 55);
    minY = Math.min(minY, -55);
    maxY = Math.max(maxY, 55);

    const padX = safeW < 640 ? 64 : 88;
    const padY = safeH < 520 ? 44 : 64;
    const spanW = Math.max(220, (maxX - minX) + padX * 2);
    const spanH = Math.max(200, (maxY - minY) + padY * 2);

    const fitScale = Math.min((safeW - 24) / spanW, (safeH - 24) / spanH);
    const z = safeW < 640 || safeH < 540
      ? Math.max(0.45, Math.min(1.5, fitScale))
      : Math.max(0.85, Math.min(2.15, fitScale));

    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;

    return {
      x: -centerX * z,
      y: -centerY * z,
      z
    };
  }, [nodes]);

  // Stable direct DOM transform helper
  const applyTransform = useCallback((w = dimensionsRef.current.width, h = dimensionsRef.current.height) => {
    if (!groupRef.current) return;
    const { x, y, z } = transformRef.current;
    const cx = w / 2 + x;
    const cy = h / 2 + y;
    groupRef.current.setAttribute('transform', `translate(${cx}, ${cy}) scale(${z})`);
  }, []);

  const requestTransformUpdate = useCallback(() => {
    if (rafIdRef.current !== null) return;
    rafIdRef.current = requestAnimationFrame(() => {
      applyTransform();
      rafIdRef.current = null;
    });
  }, [applyTransform]);

  // Smoothly focus/center viewport on a specific node
  const centerOnNode = useCallback((targetNode: GalaxyNode | undefined | null, minZoom = 1.3) => {
    if (!targetNode) return;
    const nextZ = Math.max(transformRef.current.z, minZoom);
    const nextX = -targetNode.x * nextZ;
    const nextY = -targetNode.y * nextZ;
    transformRef.current = { x: nextX, y: nextY, z: nextZ };
    applyTransform();
    setZoomLevel(nextZ);
    setPanOffset({ x: nextX, y: nextY });
  }, [applyTransform]);

  // Synchronously initialize modal state ONCE when modal opens (with true node-bounds auto-fit)
  useLayoutEffect(() => {
    if (!isOpen) {
      setIsCanvasReady(false);
      hasAutoFitRef.current = false;
      return;
    }

    setFilterType(initialFilterMode);
    setSearchQuery('');
    setHoveredNodeId(null);
    setSelectedNodeId(null);
    setMobileBarMode('search');
    setIsLegendOpenMobile(false);
    setIsLegendCollapsedDesktop(false);
    setTimelineProgress(1);
    setIsPlayingTimeline(false);
    setTimelineSpeed(1);

    const el = svgRef.current;
    const nextW = el?.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 900);
    const nextH = el?.clientHeight || (typeof window !== 'undefined' ? Math.max(260, window.innerHeight - 130) : 700);
    const fit = computeAutoFit(nextW, nextH);

    hasAutoFitRef.current = true;
    lastMeasuredSizeRef.current = { width: nextW, height: nextH };
    dimensionsRef.current = { width: nextW, height: nextH };
    transformRef.current = fit;
    setDimensions({ width: nextW, height: nextH });
    setZoomLevel(fit.z);
    setPanOffset({ x: fit.x, y: fit.y });
    applyTransform(nextW, nextH);
    setIsCanvasReady(true);
  }, [isOpen, initialFilterMode, computeAutoFit, applyTransform]);

  // Sync transform synchronously whenever dimensions update
  useLayoutEffect(() => {
    if (isOpen) {
      applyTransform(dimensions.width, dimensions.height);
    }
  }, [isOpen, applyTransform, dimensions.width, dimensions.height]);

  // Helper: chronological stops & step forward/backward
  const timelineStops = useMemo(() => {
    const denom = maxTime - minTime || 1;
    const stops = sortedPosts.map(p => Math.max(0, Math.min(1, (p.t - minTime) / denom)));
    if (stops.length === 0) return [0, 1];
    return Array.from(new Set([...stops, 1])).sort((a, b) => a - b);
  }, [sortedPosts, minTime, maxTime]);

  const stepTimeline = useCallback((direction: -1 | 1) => {
    setIsPlayingTimeline(false);
    setTimelineProgress(prev => {
      if (direction < 0) {
        const earlier = timelineStops.filter(s => s < prev - 0.005);
        return earlier.length > 0 ? earlier[earlier.length - 1] : 0;
      } else {
        const later = timelineStops.filter(s => s > prev + 0.005);
        return later.length > 0 ? later[0] : 1;
      }
    });
  }, [timelineStops]);

  const togglePlayTimeline = useCallback(() => {
    setIsPlayingTimeline(prev => {
      if (!prev && timelineProgress >= 0.99) {
        setTimelineProgress(0);
      }
      return !prev;
    });
  }, [timelineProgress]);

  // Keyboard shortcuts: Esc closes modal, Space toggles Play/Pause, ArrowLeft/Right steps timeline
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }

      const target = e.target as HTMLElement | null;
      const isTextInput =
        target instanceof HTMLInputElement && target.type !== 'range' ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement;

      if (isTextInput) return;

      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        togglePlayTimeline();
      } else if (e.key === 'ArrowLeft') {
        if (!(target instanceof HTMLInputElement && target.type === 'range')) {
          e.preventDefault();
          stepTimeline(-1);
        }
      } else if (e.key === 'ArrowRight') {
        if (!(target instanceof HTMLInputElement && target.type === 'range')) {
          e.preventDefault();
          stepTimeline(1);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, togglePlayTimeline, stepTimeline]);

  // Native non-passive wheel listener on canvas for high-performance direct transform zooming
  useEffect(() => {
    const el = canvasRef.current;
    if (!el || !isOpen) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const zoomFactor = e.deltaY < 0 ? 1.12 : 0.88;
      const nextZoom = Math.min(3.2, Math.max(0.32, transformRef.current.z * zoomFactor));
      transformRef.current.z = nextZoom;
      requestTransformUpdate();

      // Debounce commit to React state to prevent re-rendering during wheel gesture
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = setTimeout(() => {
        setZoomLevel(nextZoom);
      }, 150);
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', onWheel);
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    };
  }, [isOpen, requestTransformUpdate]);

  // ResizeObserver using clientWidth & clientHeight + auto-recenter only on true device rotation (not soft keyboard open)
  useEffect(() => {
    const el = svgRef.current;
    if (!el || !isOpen) return;

    const updateDimensions = () => {
      const nextW = el.clientWidth;
      const nextH = el.clientHeight;
      if (!nextW || !nextH) return;

      const prev = lastMeasuredSizeRef.current;
      if (Math.abs(nextW - prev.width) < 2 && Math.abs(nextH - prev.height) < 2) {
        return;
      }

      const widthChangedSignificantly = Math.abs(nextW - prev.width) > 40;
      const flippedOrientation =
        prev.width > 0 &&
        prev.height > 0 &&
        widthChangedSignificantly &&
        (prev.width < prev.height) !== (nextW < nextH);

      lastMeasuredSizeRef.current = { width: nextW, height: nextH };
      dimensionsRef.current = { width: nextW, height: nextH };
      setDimensions({ width: nextW, height: nextH });

      if (!hasAutoFitRef.current || flippedOrientation) {
        hasAutoFitRef.current = true;
        const fit = computeAutoFit(nextW, nextH);
        transformRef.current = fit;
        setZoomLevel(fit.z);
        setPanOffset({ x: fit.x, y: fit.y });
        applyTransform(nextW, nextH);
      } else {
        applyTransform(nextW, nextH);
      }
      setIsCanvasReady(true);
    };

    const ro = new ResizeObserver(updateDimensions);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isOpen, computeAutoFit, applyTransform]);

  // Timeline playback loop with speed multiplier
  useEffect(() => {
    if (isPlayingTimeline) {
      timelineIntervalRef.current = setInterval(() => {
        setTimelineProgress(prev => Math.min(1, prev + 0.012 * timelineSpeed));
      }, 100);
    } else {
      if (timelineIntervalRef.current) {
        clearInterval(timelineIntervalRef.current);
      }
    }
    return () => {
      if (timelineIntervalRef.current) clearInterval(timelineIntervalRef.current);
    };
  }, [isPlayingTimeline, timelineSpeed]);

  // Turn off timeline playback when progress completes
  useEffect(() => {
    if (timelineProgress >= 1 && isPlayingTimeline) {
      setIsPlayingTimeline(false);
    }
  }, [timelineProgress, isPlayingTimeline]);

  // Search matching set + first match (highlights & auto-centers without erasing surrounding constellation)
  const { searchMatchedIds, firstSearchMatch } = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      return { searchMatchedIds: new Set<string>(), firstSearchMatch: null as GalaxyNode | null };
    }
    const matched = new Set<string>();
    let first: GalaxyNode | null = null;
    for (const n of nodes) {
      if (filterType === 'posts' && n.type !== 'post') continue;
      if (filterType === 'tags' && n.type !== 'tag') continue;
      const label = (lang === 'en' ? n.labelEn : n.labelPl).toLowerCase();
      const excerpt = (n.excerpt || '').toLowerCase();
      const tag = (n.rawTag || '').toLowerCase();
      if (label.includes(q) || excerpt.includes(q) || tag.includes(q)) {
        matched.add(n.id);
        if (!first) first = n;
      }
    }
    return { searchMatchedIds: matched, firstSearchMatch: first };
  }, [nodes, searchQuery, filterType, lang]);

  // Auto-center canvas onto the first matching node while typing in Search
  useEffect(() => {
    if (!isOpen || !searchQuery.trim() || !firstSearchMatch) return;
    const denom = maxTime - minTime || 1;
    const nodeProgress = Math.max(0, Math.min(1, (firstSearchMatch.timestamp - minTime) / denom));
    if (timelineProgress < nodeProgress - 0.01) {
      setTimelineProgress(1);
    }
    centerOnNode(firstSearchMatch, 1.35);
  }, [isOpen, searchQuery, firstSearchMatch?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Filtered nodes based on active filter and timeline progress (search dims non-matches instead of hiding graph)
  const visibleNodes = useMemo(() => {
    const currentCutoffTime = minTime + (maxTime - minTime) * timelineProgress;

    return nodes.filter(n => {
      if (n.timestamp > currentCutoffTime && timelineProgress < 0.99) return false;
      if (filterType === 'posts' && n.type !== 'post') return false;
      if (filterType === 'tags' && n.type !== 'tag') return false;
      return true;
    });
  }, [nodes, filterType, timelineProgress, minTime, maxTime]);

  const visibleNodeIds = useMemo(() => new Set(visibleNodes.map(n => n.id)), [visibleNodes]);

  // Hovered / selected / first-search connections highlighting for edges and neighbors
  const activeFocusNode = useMemo(() => {
    const targetId = hoveredNodeId || selectedNodeId || (searchQuery.trim() ? firstSearchMatch?.id : null);
    if (!targetId) return null;
    return nodes.find(n => n.id === targetId) || null;
  }, [hoveredNodeId, selectedNodeId, searchQuery, firstSearchMatch, nodes]);

  // HUD node: persistent based on selectedNodeId so moving cursor off the node to click buttons doesn't vanish
  const hudNode = useMemo(() => {
    return nodes.find(n => n.id === selectedNodeId) ?? null;
  }, [nodes, selectedNodeId]);

  const activeConnectedIds = useMemo(() => {
    if (!activeFocusNode) return new Set<string>();
    const set = new Set<string>();
    set.add(activeFocusNode.id);
    activeFocusNode.connectedIds.forEach(id => set.add(id));
    return set;
  }, [activeFocusNode]);

  // Jump timeline to a specific blog post marker, select its node, and center camera on it
  const jumpToPostMarker = useCallback((post: BlogPost & { t: number }) => {
    const denom = maxTime - minTime || 1;
    const norm = Math.max(0, Math.min(1, (post.t - minTime) / denom));
    setIsPlayingTimeline(false);
    setTimelineProgress(norm);
    const nodeId = `post-${post.id}`;
    setSelectedNodeId(nodeId);
    const target = nodes.find(n => n.id === nodeId);
    centerOnNode(target, 1.35);
  }, [maxTime, minTime, nodes, centerOnNode]);

  // Pan and Drag Handlers with RAF-driven DOM updates
  const isDraggingRef = useRef(false);
  const dragStartRef = useRef({ x: 0, y: 0 });
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const touchOriginRef = useRef<{ x: number; y: number } | null>(null);
  const touchMovedRef = useRef(false);
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartZoomRef = useRef<number>(1);

  const handleMouseDown = (e: React.MouseEvent) => {
    // If clicking background canvas, clear selected node
    const target = e.target as HTMLElement;
    if (target.tagName === 'svg' || target.getAttribute('id') === 'galaxy_canvas_bg') {
      setSelectedNodeId(null);
    }
    // Enable dragging anywhere on the canvas or background elements
    isDraggingRef.current = true;
    dragStartRef.current = { 
      x: e.clientX - transformRef.current.x, 
      y: e.clientY - transformRef.current.y 
    };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isDraggingRef.current) {
      transformRef.current.x = e.clientX - dragStartRef.current.x;
      transformRef.current.y = e.clientY - dragStartRef.current.y;
      requestTransformUpdate();
    }
  };

  const handleMouseUp = () => {
    if (isDraggingRef.current) {
      isDraggingRef.current = false;
      // Commit once to React state on mouse up
      setPanOffset({ x: transformRef.current.x, y: transformRef.current.y });
    }
  };

  // Touch Handlers for Mobile single-finger pan and 2-finger pinch zoom
  const handleTouchStart = (e: React.TouchEvent) => {
    touchMovedRef.current = false;
    if (e.touches.length === 1) {
      const touch = e.touches[0];
      const target = e.target as HTMLElement;
      if (target.tagName === 'svg' || target.getAttribute('id') === 'galaxy_canvas_bg') {
        setSelectedNodeId(null);
      }
      isDraggingRef.current = true;
      touchOriginRef.current = { x: touch.clientX, y: touch.clientY };
      touchStartRef.current = {
        x: touch.clientX - transformRef.current.x,
        y: touch.clientY - transformRef.current.y,
      };
      pinchStartDistRef.current = null;
    } else if (e.touches.length === 2) {
      isDraggingRef.current = false;
      touchStartRef.current = null;
      touchMovedRef.current = true;
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchStartDistRef.current = Math.hypot(dx, dy);
      pinchStartZoomRef.current = transformRef.current.z;
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 1 && touchStartRef.current && isDraggingRef.current) {
      const touch = e.touches[0];
      if (touchOriginRef.current) {
        const dist = Math.hypot(touch.clientX - touchOriginRef.current.x, touch.clientY - touchOriginRef.current.y);
        if (dist > 8) touchMovedRef.current = true;
      }
      transformRef.current.x = touch.clientX - touchStartRef.current.x;
      transformRef.current.y = touch.clientY - touchStartRef.current.y;
      requestTransformUpdate();
    } else if (e.touches.length === 2 && pinchStartDistRef.current) {
      touchMovedRef.current = true;
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const currentDist = Math.hypot(dx, dy);
      const ratio = currentDist / pinchStartDistRef.current;
      const nextZoom = Math.min(3.2, Math.max(0.35, pinchStartZoomRef.current * ratio));
      transformRef.current.z = nextZoom;
      requestTransformUpdate();
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (e.touches.length === 0) {
      isDraggingRef.current = false;
      touchStartRef.current = null;
      touchOriginRef.current = null;
      pinchStartDistRef.current = null;
      // Single state sync after touch ends
      setPanOffset({ x: transformRef.current.x, y: transformRef.current.y });
      setZoomLevel(transformRef.current.z);
    } else if (e.touches.length === 1) {
      const touch = e.touches[0];
      touchStartRef.current = {
        x: touch.clientX - transformRef.current.x,
        y: touch.clientY - transformRef.current.y,
      };
      pinchStartDistRef.current = null;
    }
  };

  // Zoom handlers (consistent bounds: 0.32 to 3.2)
  const handleZoomIn = () => {
    const nextZoom = Math.min(3.2, transformRef.current.z + 0.25);
    transformRef.current.z = nextZoom;
    applyTransform();
    setZoomLevel(nextZoom);
  };

  const handleZoomOut = () => {
    const nextZoom = Math.max(0.32, transformRef.current.z - 0.25);
    transformRef.current.z = nextZoom;
    applyTransform();
    setZoomLevel(nextZoom);
  };

  const handleResetView = () => {
    const fit = computeAutoFit(dimensions.width, dimensions.height);
    transformRef.current = fit;
    applyTransform();
    setZoomLevel(fit.z);
    setPanOffset({ x: fit.x, y: fit.y });
    setSelectedNodeId(null);
    setSearchQuery('');
    setTimelineProgress(1);
    setIsPlayingTimeline(false);
  };

  const modalContent = (
    <AnimatePresence>
      {isOpen && (
        <motion.div 
          key="galaxy_modal"
          id="galaxy_obsidian_modal_root" 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.12 }}
          className="modal-portal-viewport z-50 flex items-center justify-center p-2 short:p-1 bg-[#050a19]/75 backdrop-blur-[4px] select-none overscroll-contain"
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
        >
          <motion.div
            ref={modalWindowRef}
            role="dialog"
            aria-modal="true"
            aria-label={lang === 'en' ? 'Constellation Knowledge Graph' : 'Graf Wiedzy Constellation'}
            tabIndex={-1}
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="relative w-[95vw] sm:w-[90vw] md:w-[85vw] max-w-3xl lg:max-w-4xl land:w-[92vw] land:max-w-4xl short:w-[92vw] short:max-w-4xl h-[86dvh] max-h-[min(760px,calc(100dvh-1rem))] land:h-[calc(100dvh-1rem)] land:max-h-[calc(100dvh-1rem)] short:h-[calc(100dvh-1rem)] short:max-h-[calc(100dvh-1rem)] bg-theme-bg1 border border-theme-border flex flex-col overflow-hidden shadow-[0_0_0_1px_rgba(2,6,23,0.6),0_24px_60px_-12px_rgba(2,6,23,0.9),0_0_120px_rgba(2,6,23,0.6)] rounded-[12px] overscroll-contain my-auto"
          >
          {/* TOP HEADER */}
          <div className="flex items-center justify-between px-3 sm:px-4 desk:px-5 pt-3.5 sm:pt-4 pb-2.5 land:py-2 desk:pt-4 desk:pb-3 bg-theme-bg1 modal-header-glow border-b border-theme-border shadow-[0_12px_24px_-12px_rgba(2,6,23,0.8)] relative z-20 shrink-0 gap-2">
            
            <div className="flex items-center justify-between w-full sm:w-auto gap-2 min-w-0 shrink-0">
              {/* Left Title & Status */}
              <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                <div className="w-7 h-7 rounded-[6px] bg-theme-bg2 border border-theme-accent/40 text-theme-accent flex items-center justify-center shrink-0">
                  <Compass size={15} className="animate-spin-slow" />
                </div>
                <div className="min-w-0">
                  <div className="hidden desk:flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-[var(--text-dim)] font-mono">
                    <span className="text-[#4ade80] font-bold">@tomekdot</span>
                    <span>•</span>
                    <span>{lang === 'en' ? 'Knowledge Network' : 'Sieć Wiedzy'}</span>
                  </div>
                  <h2 className="text-xs sm:text-xs desk:text-sm font-bold font-mono text-[var(--text)] uppercase tracking-wider truncate">
                    <span className="sm:hidden">{lang === 'en' ? 'CONSTELLATION NETWORK' : 'SIEĆ KONSTELACJI'}</span>
                    <span className="hidden sm:inline">{lang === 'en' ? 'CONSTELLATION NETWORK' : 'SIEĆ POWIĄZAŃ WIEDZY'}</span>
                  </h2>
                </div>
              </div>

              {/* Clean Portrait Mobile Close Button Only (>=40px hit target) */}
              <button
                type="button"
                id="galaxy_close_mobile_btn"
                onClick={onClose}
                className="sm:hidden w-10 h-10 rounded-[6px] flex items-center justify-center text-[var(--text-dim)] hover:text-[#f87171] hover:border-[#f87171] hover:bg-[#f87171]/[0.08] bg-theme-bg2 border border-theme-border transition-colors cursor-pointer touch-manipulation shrink-0"
                aria-label={lang === 'en' ? 'Close view' : 'Zamknij widok'}
              >
                <X size={18} />
              </button>
            </div>

            {/* Right Window Close Button (sm+: landscape, tablet, desktop) */}
            <div className="hidden sm:flex items-center gap-2 shrink-0">
              <span className="hidden md:inline text-[11px] font-mono text-[var(--text-dim)] mr-1">
                {lang === 'en' ? 'Space play · ← → step · Esc close' : 'Spacja play · ← → krok · Esc zamknij'}
              </span>
              <div className="tooltip-trigger">
                <button
                  type="button"
                  id="galaxy_close_desktop_btn"
                  onClick={onClose}
                  className="w-9 h-9 rounded-[6px] flex items-center justify-center text-[var(--text-dim)] hover:text-[#f87171] hover:border-[#f87171] hover:bg-[#f87171]/[0.08] bg-theme-bg2 border border-theme-border transition-colors cursor-pointer"
                  aria-label={lang === 'en' ? 'Close view (Esc)' : 'Zamknij widok (Esc)'}
                >
                  <X size={17} />
                </button>
                <span className="tooltip" role="tooltip">
                  {lang === 'en' ? 'Close view (Esc)' : 'Zamknij widok (Esc)'}
                </span>
              </div>
            </div>
          </div>

          {/* SECONDARY TOOLBAR: FILTER SEGMENTED BAR + ADAPTIVE MORPHING BAR (MOBILE) / INLINE SEARCH & ZOOM (DESKTOP) */}
          <div className="relative flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 px-3 sm:px-4 desk:px-5 py-2 land:py-1 desk:py-2 bg-theme-bg1 border-b border-theme-border z-20 shrink-0 font-mono text-xs">
            {/* Filter Mode Segmented Bar */}
            <div className="grid grid-cols-3 sm:flex items-center gap-1 bg-theme-bg0 p-1 sm:p-0.5 border border-theme-border w-full sm:w-auto shrink-0">
              <button
                type="button"
                id="galaxy_filter_all_btn"
                onClick={() => setFilterType('all')}
                className={`h-8 sm:h-auto px-1.5 sm:px-2.5 sm:py-1 land:py-0.5 text-[11px] uppercase font-bold cursor-pointer select-none touch-manipulation whitespace-nowrap flex items-center justify-center truncate transition-colors ${
                  filterType === 'all'
                    ? 'bg-theme-accent/[0.12] text-theme-accent border border-theme-accent/60'
                    : 'text-[#9fb3d9] hover:text-white border border-transparent'
                }`}
              >
                <span className="lg:hidden">{lang === 'en' ? 'All' : 'Wszystko'} ({nodes.length})</span>
                <span className="hidden lg:inline">{lang === 'en' ? 'All Orbitals' : 'Wszystko'} ({nodes.length})</span>
              </button>
              <button
                type="button"
                id="galaxy_filter_posts_btn"
                onClick={() => setFilterType('posts')}
                className={`h-8 sm:h-auto px-1.5 sm:px-2.5 sm:py-1 land:py-0.5 text-[11px] uppercase font-bold cursor-pointer select-none touch-manipulation whitespace-nowrap flex items-center justify-center gap-1 truncate transition-colors ${
                  filterType === 'posts'
                    ? 'bg-[#4ade80]/[0.12] text-[#4ade80] border border-[#4ade80]/60'
                    : 'text-[#9fb3d9] hover:text-white border border-transparent'
                }`}
              >
                <span className="text-[#4ade80]">●</span>
                <span>{lang === 'en' ? 'Posts' : 'Wpisy'} ({sortedPosts.length})</span>
              </button>
              <button
                type="button"
                id="galaxy_filter_tags_btn"
                onClick={() => setFilterType('tags')}
                className={`h-8 sm:h-auto px-1.5 sm:px-2.5 sm:py-1 land:py-0.5 text-[11px] uppercase font-bold cursor-pointer select-none touch-manipulation whitespace-nowrap flex items-center justify-center gap-1 truncate transition-colors ${
                  filterType === 'tags'
                    ? 'bg-[#a78bfa]/[0.14] text-[#ddd6fe] border border-[#a78bfa]/60'
                    : 'text-[#9fb3d9] hover:text-white border border-transparent'
                }`}
              >
                <span className="text-[#a78bfa]">◆</span>
                <span>{lang === 'en' ? 'Tags' : 'Tagi'} ({allTagsList.length})</span>
              </button>
            </div>

            {/* Mobile Portrait Fixed-Height Morphing Utility Strip (< sm): switches smoothly in-place between Search and Timeline */}
            <div className="flex sm:hidden items-center gap-1.5 h-9 w-full min-w-0">
              {mobileBarMode === 'search' ? (
                <>
                  <div className="relative flex-1 h-9 min-w-0">
                    <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-theme-accent/80 pointer-events-none" />
                    <input
                      type="text"
                      id="galaxy_mobile_search_input"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={lang === 'en' ? 'Search posts or tags...' : 'Szukaj wpisów lub tagów...'}
                      className="w-full h-9 bg-theme-bg2 border border-theme-border pl-8 pr-8 text-xs text-[#e8f0ff] font-mono placeholder:text-[#9fb3d9]/60 focus:border-theme-accent outline-none"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 w-6 h-6 flex items-center justify-center text-[#9fb3d9] hover:text-white cursor-pointer touch-manipulation"
                        aria-label={lang === 'en' ? 'Clear search' : 'Wyczyść wyszukiwanie'}
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    id="galaxy_morph_to_timeline_btn"
                    onClick={() => setMobileBarMode('timeline')}
                    className={`h-9 px-2.5 flex items-center gap-1.5 border text-[11px] font-bold uppercase tracking-wider shrink-0 cursor-pointer touch-manipulation transition-colors ${
                      isPlayingTimeline || timelineProgress < 0.99
                        ? 'bg-theme-accent/[0.12] border-theme-accent text-theme-accent'
                        : 'bg-theme-bg2 border-theme-border text-[#e8f0ff] hover:text-white hover:border-theme-accent/60'
                    }`}
                    aria-label={lang === 'en' ? 'Switch bar to timeline' : 'Przełącz pasek na oś czasu'}
                  >
                    <Clock size={13} className="text-theme-accent shrink-0" />
                    <span className="whitespace-nowrap">
                      {new Date(minTime + (maxTime - minTime) * timelineProgress).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                    </span>
                  </button>
                </>
              ) : (
                <>
                  <div className="flex-1 h-9 flex items-center gap-2 bg-theme-bg2 border border-theme-accent/50 px-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={togglePlayTimeline}
                      className="w-6 h-6 flex items-center justify-center rounded-full bg-theme-accent/[0.14] hover:bg-theme-accent/25 border border-theme-accent/60 text-theme-accent hover:text-white transition-colors cursor-pointer touch-manipulation shrink-0"
                      aria-label={isPlayingTimeline ? 'Pause timeline' : 'Play timeline'}
                    >
                      {isPlayingTimeline ? <Pause size={11} /> : <Play size={11} className="ml-0.5" />}
                    </button>

                    <div className="relative flex-1 flex items-center h-6 cursor-pointer min-w-0">
                      <div className="w-full h-1.5 bg-theme-border relative rounded-full">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#2563eb] to-theme-accent"
                          style={{ width: `${timelineProgress * 100}%` }}
                        />
                        <div
                          className="pointer-events-none absolute top-1/2 w-3.5 h-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_0_3px_hsl(var(--ac-h)_var(--ac-s)_var(--ac-l)/0.28),0_0_10px_hsl(var(--ac-h)_var(--ac-s)_var(--ac-l)/0.6)] z-10"
                          style={{ left: `${timelineProgress * 100}%` }}
                        />
                      </div>
                      <div className="absolute inset-0 flex items-center justify-between pointer-events-none px-1">
                        {sortedPosts.map((p) => {
                          const norm = Math.max(0.02, Math.min(0.98, (p.t - minTime) / (maxTime - minTime || 1)));
                          return (
                            <div
                              key={p.id}
                              className={`w-2 h-2 rounded-full border border-theme-bg2 -translate-x-1/2 ${
                                norm <= timelineProgress + 0.005 ? 'bg-[#4ade80]' : 'bg-theme-border-strong'
                              }`}
                              style={{ position: 'absolute', left: `${norm * 100}%` }}
                            />
                          );
                        })}
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="1"
                        step="0.01"
                        value={timelineProgress}
                        onChange={(e) => {
                          setTimelineProgress(parseFloat(e.target.value));
                          setIsPlayingTimeline(false);
                        }}
                        aria-label="Timeline scrubber"
                        className="absolute inset-0 opacity-0 cursor-ew-resize w-full z-20"
                      />
                    </div>

                    <span className="text-[11px] text-theme-accent font-bold tracking-wider tabular-nums shrink-0 whitespace-nowrap min-w-[48px] text-right">
                      {new Date(minTime + (maxTime - minTime) * timelineProgress).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                    </span>
                  </div>

                  <button
                    type="button"
                    id="galaxy_morph_to_search_btn"
                    onClick={() => setMobileBarMode('search')}
                    className={`relative h-9 px-2.5 flex items-center gap-1.5 border text-[11px] font-bold uppercase tracking-wider shrink-0 cursor-pointer touch-manipulation transition-colors ${
                      searchQuery.trim()
                        ? 'bg-theme-accent/[0.12] border-theme-accent text-theme-accent'
                        : 'bg-theme-bg2 border-theme-border text-[#e8f0ff] hover:text-white hover:border-theme-accent/60'
                    }`}
                    aria-label={lang === 'en' ? 'Switch bar to search' : 'Przełącz pasek na wyszukiwanie'}
                  >
                    <Search size={13} className="text-theme-accent shrink-0" />
                    <span>{lang === 'en' ? 'Search' : 'Szukaj'}</span>
                    {searchQuery.trim() && (
                      <span className="w-1.5 h-1.5 rounded-full bg-theme-accent shrink-0" />
                    )}
                  </button>
                </>
              )}
            </div>

            {/* Search Input & Toolbar Zoom (Inline on sm+: landscape, tablet, desktop) */}
            <div className="hidden sm:flex items-center gap-2 w-auto flex-1 justify-end min-w-0">
              <div className="relative w-full flex-1 sm:max-w-[220px] md:max-w-xs min-w-0">
                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#9fb3d9] pointer-events-none" />
                <input
                  type="text"
                  id="galaxy_nodes_search_input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && firstSearchMatch) {
                      setSelectedNodeId(firstSearchMatch.id);
                      centerOnNode(firstSearchMatch, 1.4);
                    }
                  }}
                  placeholder={lang === 'en' ? 'Search posts or tags...' : 'Szukaj wpisów lub tagów...'}
                  className="w-full h-9 land:h-8 bg-theme-bg2 border border-theme-border pl-8 pr-16 text-xs text-[#e8f0ff] font-mono placeholder:text-[#9fb3d9]/60 focus:border-theme-accent outline-none"
                />
                {searchQuery && (
                  <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                    <span className="text-[11px] font-mono text-theme-accent font-bold tabular-nums">
                      {searchMatchedIds.size}
                    </span>
                    <button 
                      type="button" 
                      onClick={() => setSearchQuery('')}
                      className="text-[#9fb3d9] hover:text-white w-6 h-6 flex items-center justify-center cursor-pointer"
                      aria-label="Clear search"
                    >
                      <X size={13} />
                    </button>
                  </div>
                )}
              </div>

              {/* Toolbar Zoom Buttons (sm+: accessible >=36px hit targets) */}
              <div className="flex items-center gap-1 bg-theme-bg2 p-0.5 border border-theme-border shrink-0">
                <button
                  type="button"
                  onClick={handleZoomIn}
                  className="w-9 h-8 flex items-center justify-center text-[#9fb3d9] hover:text-white hover:bg-theme-bg3 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent"
                  title={lang === 'en' ? 'Zoom in' : 'Przybliż'}
                  aria-label="Zoom in"
                >
                  <ZoomIn size={15} />
                </button>
                <button
                  type="button"
                  onClick={handleZoomOut}
                  className="w-9 h-8 flex items-center justify-center text-[#9fb3d9] hover:text-white hover:bg-theme-bg3 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent"
                  title={lang === 'en' ? 'Zoom out' : 'Oddal'}
                  aria-label="Zoom out"
                >
                  <ZoomOut size={15} />
                </button>
                <button
                  type="button"
                  onClick={handleResetView}
                  className="w-9 h-8 flex items-center justify-center text-[#9fb3d9] hover:text-white hover:bg-theme-bg3 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent"
                  title={lang === 'en' ? 'Auto-fit & reset view' : 'Dopasuj widok i resetuj'}
                  aria-label="Reset view"
                >
                  <RotateCcw size={15} />
                </button>
              </div>
            </div>
          </div>

          {/* MAIN GRAPH CANVAS / SVG VIEW */}
          <div 
            ref={canvasRef}
            className="relative flex-1 bg-theme-bg0 overflow-hidden cursor-grab active:cursor-grabbing select-none touch-none"
            onMouseDown={handleMouseDown}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
          >
            <svg
              id="galaxy_svg_canvas"
              ref={svgRef}
              className="w-full h-full"
              viewBox={`0 0 ${dimensions.width} ${dimensions.height}`}
            >
              <defs>
                {/* Central Sun Radial Gradient Glow */}
                <radialGradient id="sunCoreGlow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.85" />
                  <stop offset="25%" stopColor="var(--accent)" stopOpacity="0.4" />
                  <stop offset="60%" stopColor="#a855f7" stopOpacity="0.15" />
                  <stop offset="100%" stopColor="var(--bg-0)" stopOpacity="0" />
                </radialGradient>

                {/* Solar Corona Ray Gradient */}
                <linearGradient id="solarRayGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.7" />
                  <stop offset="50%" stopColor="var(--accent)" stopOpacity="0.3" />
                  <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
                </linearGradient>

                {/* Radial background aura */}
                <radialGradient id="galaxyCoreGlow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.22" />
                  <stop offset="40%" stopColor="#a78bfa" stopOpacity="0.1" />
                  <stop offset="100%" stopColor="var(--bg-0)" stopOpacity="0" />
                </radialGradient>

                {/* Standard node and sun glow filters (always defined so SVG filter references never break) */}
                <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
                  <feGaussianBlur in="SourceGraphic" stdDeviation="3" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
                <filter id="sunGlow" x="-50%" y="-50%" width="200%" height="200%">
                  <feGaussianBlur in="SourceGraphic" stdDeviation="4" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              {/* TRANSFORM CONTAINER WITH PAN & ZOOM (Pre-centered on initial commit to prevent frame-1 jump) */}
              <g
                ref={groupRef}
                transform={`translate(${dimensions.width / 2 + panOffset.x}, ${dimensions.height / 2 + panOffset.y}) scale(${zoomLevel})`}
                style={{ opacity: isCanvasReady ? 1 : 0 }}
              >
                {/* CONCENTRIC ORBITAL RINGS & TIMELINE AXIS (MEMOIZED LAYER) */}
                <OrbitalRingsLayer
                  orbitalRings={orbitalRings}
                  minOrbitalRadius={minOrbitalRadius}
                  maxOrbitalRadius={maxOrbitalRadius}
                />

                {/* RADIAL AXIS SPOKES (MEMOIZED LAYER) */}
                <RadialSpokes />

                {/* CENTRAL SOLAR CORE (Animated by default; pauses only when prefers-reduced-motion is active) */}
                <SolarCore animated={!reducedMotion} />

                {/* CONSTELLATION CONNECTION EDGES (OPTIMIZED BATCHED PATHS) */}
                <ConstellationEdges
                  edges={edges}
                  visibleNodeIds={visibleNodeIds}
                  activeFocusNode={activeFocusNode}
                />

                {/* GALAXY NODES WITH SELECTIVE READABLE LABELS (>=11-12PX ON SCREEN) & NEIGHBOR HIGHLIGHTING */}
                {visibleNodes.map((node) => {
                  const screenX = dimensions.width / 2 + panOffset.x + node.x * zoomLevel;
                  const screenY = dimensions.height / 2 + panOffset.y + node.y * zoomLevel;
                  const isOffscreen = screenX < -80 || screenX > dimensions.width + 80 || screenY < -80 || screenY > dimensions.height + 80;
                  const isHovered = hoveredNodeId === node.id;
                  const isSelected = selectedNodeId === node.id;
                  const isSearchActive = searchQuery.trim().length > 0;
                  const isSearchMatch = isSearchActive && searchMatchedIds.has(node.id);

                  if (isOffscreen && !isHovered && !isSelected && !isSearchMatch) {
                    return null;
                  }

                  const isNeighbor = activeConnectedIds.has(node.id);
                  const isDimmed = (activeFocusNode && !isNeighbor && !isSearchMatch) || (isSearchActive && !isSearchMatch && !isNeighbor);
                  const nodeLabel = lang === 'en' ? node.labelEn : node.labelPl;

                  // Strict anti-overlap label rule:
                  // - Always show labels for Posts (and hovered/selected/neighbor/matched nodes)
                  // - Show Tag labels only on hover/selection/neighbor, search match, or when zoomed in / filtered to tags
                  const showLabel =
                    node.type === 'post' ||
                    filterType === 'tags' ||
                    zoomLevel >= 1.38 ||
                    isHovered ||
                    isSelected ||
                    isNeighbor ||
                    isSearchMatch;

                  // Keep rendered screen font size strictly >= 11.5px (tags) / 12px (posts) regardless of zoom
                  const safeZoom = Math.max(0.42, zoomLevel);
                  const minScreenPx = node.type === 'tag' ? 11.5 : 12.2;
                  const labelFontSize = (minScreenPx / safeZoom).toFixed(1);

                  return (
                    <g
                      key={node.id}
                      data-node-id={node.id}
                      data-node-type={node.type}
                      transform={`translate(${node.x}, ${node.y})`}
                      onMouseEnter={() => setHoveredNodeId(node.id)}
                      onMouseLeave={() => setHoveredNodeId(null)}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleNodeSelect(node.id, false);
                      }}
                      onTouchEnd={(e) => {
                        if (touchMovedRef.current) return;
                        e.stopPropagation();
                        handleNodeSelect(node.id, true);
                      }}
                      className="cursor-pointer transition-opacity duration-150"
                      opacity={isDimmed ? 0.16 : 1}
                    >
                      {/* Expanded touch hit area so nodes are easy to tap */}
                      <circle cx="0" cy="0" r={Math.max(22, node.size * 2.4)} fill="transparent" />
                      {/* Outer pulse aura when focused or matched by search */}
                      {!isLowEnd && (isHovered || isSelected || isSearchMatch) && (
                        <circle
                          cx="0"
                          cy="0"
                          r={node.size * 2.1}
                          fill="none"
                          stroke={isSearchMatch ? 'var(--accent)' : node.color}
                          strokeWidth="1.6"
                          className="animate-ping"
                          style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
                          opacity="0.75"
                        />
                      )}

                      {/* NODE SHAPE: Circle for Post / Diamond for Tag */}
                      {node.type === 'tag' ? (
                        <polygon
                          points={`0,${-node.size} ${node.size},0 0,${node.size} ${-node.size},0`}
                          fill={isHovered || isSelected ? '#ddd6fe' : node.color}
                          stroke={isSearchMatch ? 'var(--accent)' : '#ffffff'}
                          strokeWidth={isHovered || isSelected || isSearchMatch ? 2 : 1.1}
                        />
                      ) : (
                        <circle
                          cx="0"
                          cy="0"
                          r={isHovered || isSelected ? node.size * 1.28 : node.size}
                          fill={isHovered || isSelected ? '#86efac' : node.color}
                          stroke={isSearchMatch ? 'var(--accent)' : '#ffffff'}
                          strokeWidth={isHovered || isSelected || isSearchMatch ? 2.2 : 1.2}
                        />
                      )}

                      {/* Node Label Text with strong dark halo for clean contrast over lines & dots */}
                      {showLabel && (
                        <text
                          x="0"
                          y={node.size + Math.round(14 / safeZoom)}
                          textAnchor="middle"
                          fill={isHovered || isSelected || isSearchMatch ? '#ffffff' : isNeighbor ? '#e8f0ff' : '#cbd5e1'}
                          stroke="var(--bg-0)"
                          strokeWidth={(3.4 / safeZoom).toFixed(1)}
                          paintOrder="stroke"
                          fontSize={labelFontSize}
                          fontFamily="monospace"
                          fontWeight={isHovered || isSelected || isSearchMatch || node.type === 'post' ? 'bold' : '600'}
                          className="pointer-events-none select-none"
                        >
                          {node.type === 'tag'
                            ? nodeLabel
                            : (isHovered || isSelected
                                ? nodeLabel
                                : nodeLabel.length > 22
                                  ? `${nodeLabel.slice(0, 20)}…`
                                  : nodeLabel)}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            </svg>

            {/* FLOATING HUD INSPECTOR: Mobile Portrait Bottom Sheet / Mobile Landscape Side Panel / Desktop Right Panel */}
            {hudNode && (
              <motion.div
                id="galaxy_hud_card"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 6 }}
                transition={{ duration: 0.14 }}
                className="absolute inset-x-0 bottom-0 sm:inset-auto sm:top-2 sm:bottom-2 sm:right-2 desk:bottom-auto desk:top-4 desk:right-4 z-30 w-full sm:w-64 md:w-72 desk:w-80 max-h-[76%] sm:max-h-[calc(100%-1rem)] desk:max-h-[calc(100%-2rem)] bg-theme-bg1 border-t-2 sm:border border-theme-accent/60 sm:border-theme-border rounded-t-2xl sm:rounded-[8px] shadow-2xl font-mono text-xs flex flex-col overflow-hidden"
                onClick={(e) => e.stopPropagation()}
                onTouchStart={(e) => e.stopPropagation()}
                onTouchMove={(e) => e.stopPropagation()}
                onTouchEnd={(e) => e.stopPropagation()}
              >
                {/* Slim Pinned Sheet Top Strip */}
                <div className="shrink-0 px-3.5 pt-2 pb-1.5 sm:px-3 sm:py-2 desk:px-3.5 desk:py-2.5 border-b border-theme-border bg-theme-bg2">
                  {/* Mobile Portrait Grab Handle */}
                  <div className="sm:hidden w-10 h-1 rounded-full bg-theme-border-strong mx-auto mb-1.5" />

                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider truncate">
                      <span className={hudNode.type === 'tag' ? 'text-[#a78bfa] font-bold shrink-0' : 'text-[#4ade80] font-bold shrink-0'}>
                        {hudNode.type === 'tag' ? 'TAG' : (lang === 'en' ? 'POST' : 'WPIS')}
                      </span>
                      {hudNode.dateStr && (
                        <span className="inline-flex land:hidden short:hidden desk:inline-flex items-center gap-1.5 truncate">
                          <span className="text-theme-border-strong">·</span>
                          <span className="text-[#9fb3d9] flex items-center gap-1 truncate">
                            <Calendar size={10} className="text-theme-accent shrink-0" />
                            <span className="truncate">{hudNode.dateStr}</span>
                          </span>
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
                      className="w-8 h-8 desk:w-7 desk:h-7 flex items-center justify-center text-[#9fb3d9] hover:text-white bg-theme-bg0 hover:bg-theme-bg3 transition-colors cursor-pointer border border-theme-border shrink-0"
                      title={lang === 'en' ? 'Deselect' : 'Odznacz'}
                      aria-label={lang === 'en' ? 'Close node details' : 'Zamknij szczegóły węzła'}
                    >
                      <X size={14} />
                    </button>
                  </div>
                </div>

                {/* Unified Scrollable Inspector Body (Title + Excerpt + Connected Nodes) so Connected Nodes never clips to 0px on tight screens */}
                <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-2.5 sm:p-2.5 desk:p-3.5 space-y-2.5 overscroll-contain scrollbar-thin scrollbar-thumb-theme-border">
                  <div className="space-y-1 pb-2 border-b border-theme-border">
                    <h3 className="font-bold text-white text-[13px] sm:text-xs desk:text-sm leading-snug break-words">
                      {lang === 'en' ? hudNode.labelEn : hudNode.labelPl}
                    </h3>
                    {hudNode.excerpt && (
                      <p className="text-[#9fb3d9] text-[11px] font-sans leading-relaxed line-clamp-2 land:line-clamp-1 short:hidden">
                        {hudNode.excerpt}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-[11px] uppercase tracking-wider text-[#9fb3d9] font-bold block">
                      {lang === 'en'
                        ? `Connected Nodes (${hudNode.connectedIds.length})`
                        : `Połączone węzły (${hudNode.connectedIds.length})`}
                    </span>
                    <div className="flex flex-col gap-1.5">
                      {hudNode.connectedIds.map(id => {
                        const target = nodes.find(n => n.id === id);
                        if (!target) return null;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => setSelectedNodeId(id)}
                            className="w-full text-left min-h-[38px] sm:min-h-[34px] desk:min-h-0 px-3 sm:px-2.5 py-1.5 bg-theme-bg2 border border-theme-border hover:border-theme-accent/60 hover:bg-theme-bg3 text-[#e8f0ff] hover:text-white text-xs sm:text-[11px] cursor-pointer transition-colors focus:outline-none select-none leading-snug flex items-center justify-between gap-2"
                          >
                            <span className="line-clamp-2">{lang === 'en' ? target.labelEn : target.labelPl}</span>
                            <span className="text-[11px] text-theme-accent shrink-0">→</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Pinned Bottom Action Bar */}
                <div className="shrink-0 px-3.5 py-2 sm:p-2 desk:p-3 border-t border-theme-border bg-theme-bg0 flex gap-2">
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
                        className="flex-1 h-10 land:h-9 desk:h-10 bg-[#3b82f6] hover:bg-[#60a5fa] border border-[#3b82f6] text-white font-bold uppercase tracking-wider text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors touch-manipulation"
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
                          className="h-10 land:h-9 w-11 desk:h-10 desk:w-auto desk:px-3.5 bg-[#a78bfa]/[0.14] hover:bg-[#a78bfa]/25 border border-[#a78bfa] text-[#ddd6fe] hover:text-white font-bold uppercase text-xs flex items-center justify-center gap-1 cursor-pointer transition-colors touch-manipulation"
                          title={lang === 'en' ? 'Discuss with AI' : 'Dyskutuj z AI'}
                        >
                          <Bot size={15} />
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
                      className="w-full h-10 land:h-9 desk:h-10 bg-[#a78bfa]/[0.14] hover:bg-[#a78bfa]/25 border border-[#a78bfa] text-[#ddd6fe] hover:text-white font-bold uppercase tracking-wider text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors touch-manipulation"
                    >
                      <TagIcon size={14} />
                      <span>{lang === 'en' ? 'Filter by this tag' : 'Filtruj wg tego tagu'}</span>
                    </button>
                  )}
                </div>
              </motion.div>
            )}

            {/* PORTRAIT MOBILE THUMB-ZONE ZOOM CONTROLS (< sm) */}
            {!hudNode && (
              <div
                className="sm:hidden absolute bottom-2.5 right-2.5 z-20 flex items-center gap-1 bg-theme-bg1/95 p-1 border border-theme-border shadow-xl"
                onClick={(e) => e.stopPropagation()}
                onTouchStart={(e) => e.stopPropagation()}
                onTouchEnd={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  id="galaxy_mobile_zoom_in_btn"
                  onClick={handleZoomIn}
                  className="w-10 h-10 flex items-center justify-center text-[#e8f0ff] hover:text-white hover:bg-theme-bg2 active:bg-theme-bg3 cursor-pointer touch-manipulation"
                  title="Zoom in"
                  aria-label="Zoom in"
                >
                  <ZoomIn size={16} />
                </button>
                <button
                  type="button"
                  id="galaxy_mobile_zoom_out_btn"
                  onClick={handleZoomOut}
                  className="w-10 h-10 flex items-center justify-center text-[#e8f0ff] hover:text-white hover:bg-theme-bg2 active:bg-theme-bg3 cursor-pointer touch-manipulation"
                  title="Zoom out"
                  aria-label="Zoom out"
                >
                  <ZoomOut size={16} />
                </button>
                <button
                  type="button"
                  id="galaxy_mobile_zoom_reset_btn"
                  onClick={handleResetView}
                  className="w-10 h-10 flex items-center justify-center text-[#e8f0ff] hover:text-white hover:bg-theme-bg2 active:bg-theme-bg3 cursor-pointer touch-manipulation"
                  title="Reset view"
                  aria-label="Reset view"
                >
                  <RotateCcw size={16} />
                </button>
              </div>
            )}

            {/* COMPACT, CLICKABLE & COLLAPSIBLE LEGEND (NEVER COVERS GRAPH OR CONFLICTS WITH TIMELINE) */}
            {(!hudNode || dimensions.width >= 640) && (
            <div
              className="absolute bottom-2.5 desk:bottom-3 left-2.5 desk:left-4 z-20 font-mono text-xs pointer-events-auto"
              onClick={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
            >
              {/* Mobile Legend Toggle + Clickable Filter (< sm) */}
              <div className="sm:hidden">
                {!isLegendOpenMobile ? (
                  <button
                    type="button"
                    id="toggle_mobile_galaxy_legend_btn"
                    onClick={() => setIsLegendOpenMobile(true)}
                    className="h-10 px-3 bg-theme-bg1/95 border border-theme-border text-[#e8f0ff] font-bold text-xs uppercase flex items-center gap-1.5 shadow-xl cursor-pointer hover:border-theme-accent transition-colors touch-manipulation"
                  >
                    <Compass size={14} className="text-theme-accent shrink-0" />
                    <span>{lang === 'en' ? 'LEGEND' : 'LEGENDA'}</span>
                  </button>
                ) : (
                  <div className="bg-theme-bg1/95 border border-theme-border p-2.5 font-mono text-xs space-y-2 shadow-2xl w-[210px]">
                    <div className="flex items-center justify-between pb-1 border-b border-theme-border">
                      <span className="text-[11px] font-bold uppercase text-theme-accent">
                        {lang === 'en' ? 'FILTER LEGEND' : 'LEGENDA FILTRA'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setIsLegendOpenMobile(false)}
                        className="w-8 h-8 flex items-center justify-center text-[#9fb3d9] hover:text-white cursor-pointer"
                        aria-label="Close legend"
                      >
                        <X size={14} />
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setFilterType(prev => prev === 'posts' ? 'all' : 'posts')}
                        className={`flex-1 h-9 px-2 flex items-center justify-center gap-1.5 border text-xs font-bold uppercase cursor-pointer ${
                          filterType === 'posts' ? 'bg-[#4ade80]/15 border-[#4ade80] text-[#4ade80]' : 'bg-theme-bg2 border-theme-border text-[#4ade80]'
                        }`}
                      >
                        <span className="w-2.5 h-2.5 rounded-full bg-[#4ade80] shrink-0" />
                        <span>{lang === 'en' ? 'POST' : 'WPIS'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setFilterType(prev => prev === 'tags' ? 'all' : 'tags')}
                        className={`flex-1 h-9 px-2 flex items-center justify-center gap-1.5 border text-xs font-bold uppercase cursor-pointer ${
                          filterType === 'tags' ? 'bg-[#a78bfa]/15 border-[#a78bfa] text-[#ddd6fe]' : 'bg-theme-bg2 border-theme-border text-[#a78bfa]'
                        }`}
                      >
                        <span className="w-2.5 h-2.5 rotate-45 bg-[#a78bfa] shrink-0" />
                        <span>TAG</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Desktop / Tablet Compact Clickable & Collapsible Legend Pill Strip (sm+) */}
              <div className="hidden sm:flex items-center gap-1 bg-theme-bg1/95 backdrop-blur-sm border border-theme-border p-1 shadow-xl">
                {!isLegendCollapsedDesktop ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setFilterType(prev => prev === 'posts' ? 'all' : 'posts')}
                      className={`h-8 px-2.5 flex items-center gap-1.5 text-[11px] font-bold uppercase transition-colors cursor-pointer ${
                        filterType === 'posts'
                          ? 'bg-[#4ade80]/15 text-[#4ade80] border border-[#4ade80]/70'
                          : 'text-[#4ade80] hover:bg-theme-bg2 border border-transparent'
                      }`}
                      title={lang === 'en' ? 'Filter Posts' : 'Filtruj Wpisy'}
                    >
                      <span className="w-2.5 h-2.5 rounded-full bg-[#4ade80] shrink-0" />
                      <span>{lang === 'en' ? 'POST' : 'WPIS'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setFilterType(prev => prev === 'tags' ? 'all' : 'tags')}
                      className={`h-8 px-2.5 flex items-center gap-1.5 text-[11px] font-bold uppercase transition-colors cursor-pointer ${
                        filterType === 'tags'
                          ? 'bg-[#a78bfa]/15 text-[#ddd6fe] border border-[#a78bfa]/70'
                          : 'text-[#a78bfa] hover:bg-theme-bg2 border border-transparent'
                      }`}
                      title={lang === 'en' ? 'Filter Tags' : 'Filtruj Tagi'}
                    >
                      <span className="w-2.5 h-2.5 rotate-45 bg-[#a78bfa] shrink-0" />
                      <span>TAG</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsLegendCollapsedDesktop(true)}
                      className="w-8 h-8 flex items-center justify-center text-[#9fb3d9] hover:text-white hover:bg-theme-bg2 cursor-pointer transition-colors"
                      title={lang === 'en' ? 'Collapse legend' : 'Zwiń legendę'}
                      aria-label="Collapse legend"
                    >
                      <ChevronDown size={14} />
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsLegendCollapsedDesktop(false)}
                    className="h-8 px-2.5 flex items-center gap-1.5 text-[11px] font-bold uppercase text-[#e8f0ff] hover:text-white cursor-pointer"
                    title={lang === 'en' ? 'Expand clickable legend' : 'Rozwiń klikalną legendę'}
                  >
                    <Compass size={13} className="text-theme-accent" />
                    <span>{lang === 'en' ? 'Legend' : 'Legenda'}</span>
                    <ChevronUp size={13} />
                  </button>
                )}
              </div>
            </div>
            )}
          </div>

          {/* FULL-WIDTH BOTTOM TIMELINE PLAYBACK BAR (sm+: landscape, tablet, desktop) */}
          <div className="hidden sm:flex items-center gap-2.5 lg:gap-4 px-3.5 lg:px-6 py-3 land:py-2 border-t border-theme-border bg-theme-bg1 shadow-[0_-12px_24px_-12px_rgba(2,6,23,0.8)] z-20 shrink-0 font-mono">
            {/* Transport controls: ⏮ ▶ ⏭ + Speed (1× / 2× / 4×) */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                id="galaxy_timeline_prev_btn"
                onClick={() => stepTimeline(-1)}
                className="w-9 h-9 land:w-8 land:h-8 rounded-full border border-theme-border bg-theme-bg2 hover:bg-theme-bg3 hover:border-theme-accent/60 text-[#e8f0ff] hover:text-theme-accent flex items-center justify-center transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent"
                title={lang === 'en' ? 'Previous milestone (←)' : 'Poprzedni punkt czasu (←)'}
                aria-label="Previous milestone"
              >
                <SkipBack size={14} />
              </button>

              <button
                type="button"
                id="galaxy_timeline_play_btn"
                onClick={togglePlayTimeline}
                className="w-9 h-9 land:w-8 land:h-8 rounded-full border border-theme-accent/60 bg-theme-accent/[0.12] hover:bg-theme-accent/25 hover:scale-105 text-theme-accent hover:text-white flex items-center justify-center transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent"
                title={isPlayingTimeline ? (lang === 'en' ? 'Pause (Space)' : 'Pauza (Spacja)') : (lang === 'en' ? 'Play timeline (Space)' : 'Odtwórz oś czasu (Spacja)')}
                aria-label={isPlayingTimeline ? 'Pause timeline' : 'Play timeline'}
              >
                {isPlayingTimeline ? <Pause size={15} /> : <Play size={15} className="ml-0.5" />}
              </button>

              <button
                type="button"
                id="galaxy_timeline_next_btn"
                onClick={() => stepTimeline(1)}
                className="w-9 h-9 land:w-8 land:h-8 rounded-full border border-theme-border bg-theme-bg2 hover:bg-theme-bg3 hover:border-theme-accent/60 text-[#e8f0ff] hover:text-theme-accent flex items-center justify-center transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent"
                title={lang === 'en' ? 'Next milestone (→)' : 'Następny punkt czasu (→)'}
                aria-label="Next milestone"
              >
                <SkipForward size={14} />
              </button>

              <button
                type="button"
                id="galaxy_timeline_speed_btn"
                onClick={() => setTimelineSpeed(prev => (prev === 1 ? 2 : prev === 2 ? 4 : 1))}
                className="h-9 land:h-8 min-w-[38px] px-2 rounded-full border border-theme-border bg-theme-bg2 hover:bg-theme-bg3 hover:border-theme-accent/60 text-xs font-bold text-theme-accent tabular-nums transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent"
                title={lang === 'en' ? 'Playback speed' : 'Prędkość odtwarzania'}
              >
                {timelineSpeed}×
              </button>
            </div>

            {/* Larger, single-color current date placed to the left of the scrubber */}
            <div className="text-xs lg:text-sm font-bold tracking-wider text-theme-accent tabular-nums shrink-0 whitespace-nowrap min-w-[88px] lg:min-w-[96px]">
              {new Date(minTime + (maxTime - minTime) * timelineProgress).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
            </div>

            {/* Start boundary date */}
            <span className="text-xs font-semibold tracking-wider text-[#9fb3d9] tabular-nums shrink-0 whitespace-nowrap">
              {new Date(minTime).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}
            </span>

            {/* Full-width interactive timeline track with meaningful sky-blue fill, post markers with tooltips, & glowing thumb */}
            <div className="group/track relative flex-1 h-8 flex items-center cursor-pointer min-w-[100px]">
              {/* Base Track */}
              <div className="relative w-full h-1.5 rounded-full bg-theme-border">
                {/* Chronological Progress Fill */}
                <div
                  className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-[#2563eb] to-theme-accent"
                  style={{ width: `${timelineProgress * 100}%` }}
                />

                {/* Glowing Drag Thumb */}
                <div
                  className="pointer-events-none absolute top-1/2 w-4 h-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_0_4px_hsl(var(--ac-h)_var(--ac-s)_var(--ac-l)/0.28),0_0_14px_hsl(var(--ac-h)_var(--ac-s)_var(--ac-l)/0.65)] transition-transform duration-150 group-hover/track:scale-125 group-active/track:scale-125 group-hover/track:shadow-[0_0_0_6px_hsl(var(--ac-h)_var(--ac-s)_var(--ac-l)/0.34),0_0_18px_hsl(var(--ac-h)_var(--ac-s)_var(--ac-l)/0.85)] z-10"
                  style={{ left: `${timelineProgress * 100}%` }}
                />
              </div>

              {/* Native Range Slider for smooth dragging & keyboard scrubbing */}
              <input
                type="range"
                min="0"
                max="1"
                step="0.005"
                value={timelineProgress}
                onChange={(e) => {
                  setTimelineProgress(parseFloat(e.target.value));
                  setIsPlayingTimeline(false);
                }}
                aria-label="Timeline scrubber"
                className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize z-10"
              />

              {/* Clickable Post Milestone Dots with hover tooltip (Title · Date) */}
              {sortedPosts.map((p) => {
                const norm = Math.max(0.01, Math.min(0.99, (p.t - minTime) / (maxTime - minTime || 1)));
                const isReached = norm <= timelineProgress + 0.005;
                const pTitle = lang === 'en' ? p.titleEn : p.titlePl;
                const shortTitle = pTitle.length > 28 ? `${pTitle.slice(0, 26)}…` : pTitle;
                const pDateLabel = new Date(p.t).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      jumpToPostMarker(p);
                    }}
                    className={`group/mark absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full border-2 border-theme-bg1 transition-transform duration-150 hover:scale-125 focus-visible:scale-125 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4ade80] cursor-pointer z-20 ${
                      isReached ? 'bg-[#4ade80] shadow-[0_0_8px_rgba(74,222,128,0.65)]' : 'bg-theme-border-strong hover:bg-[#4ade80]'
                    }`}
                    style={{ left: `${norm * 100}%` }}
                    aria-label={`${pTitle} · ${pDateLabel}`}
                  >
                    <span className="pointer-events-none opacity-0 group-hover/mark:opacity-100 group-focus-visible/mark:opacity-100 transition-opacity duration-150 absolute bottom-6 left-1/2 -translate-x-1/2 whitespace-nowrap px-2.5 py-1 text-[11px] font-mono text-[#e8f0ff] bg-theme-bg2 border border-theme-border rounded shadow-xl z-30">
                      {shortTitle} <span className="text-[#4ade80]">· {pDateLabel}</span>
                    </span>
                  </button>
                );
              })}
            </div>

            {/* End boundary date with full year */}
            <span className="text-xs font-semibold tracking-wider text-[#9fb3d9] tabular-nums shrink-0 whitespace-nowrap">
              {new Date(maxTime).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
            </span>
          </div>
        </motion.div>
      </motion.div>
      )}
    </AnimatePresence>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
