/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect, useCallback, useRef, Suspense } from 'react';
import { 
  Search, 
  Github, 
  Star, 
  GitFork, 
  Languages, 
  ListFilter, 
  SlidersHorizontal, 
  Sparkles,
  Gamepad2,
  Globe,
  Car,
  Bot,
  MessageSquare,
  GraduationCap,
  LayoutGrid,
  Wrench,
  Archive,
  ArrowUp,
  ArrowUpDown,
  Eye,
  EyeOff,
  RefreshCw,
  BookOpen,
  Clock,
  Tag,
  Newspaper,
  Calendar,
  Youtube,
  Heart,
  Lock,
  ShieldCheck,
  Trash2,
  ChevronDown,
  GitCommit,
  Layers,
  Compass,
  Code,
  Folder,
  FileText,
  X,
  Sun,
  Sunrise,
  Sunset,
  Moon,
  Check,
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Command,
  MoreHorizontal,
  KeyRound
} from 'lucide-react';
import { CategoryKey, Repository, BlogPost } from './types';
import { CATEGORIES, REPOS, BLOG_POSTS, SHOW_PRIVATE_REPOS_TO_PUBLIC, REPO_BLACKLIST, CONTRIBUTED_FORKS, calculateReadingTime, detectCategories, autoEnrichRepo, getLanguageColor } from './data';
import { applyTheme, getSavedThemeMode, resolveTheme, ResolvedThemeName, saveThemeMode, ThemeMode } from './lib/themeManager';
import LanguageChart from './components/LanguageChart';
import RepoCard from './components/RepoCard';
import BlogCard from './components/BlogCard';
import YearRangeFilter from './components/YearRangeFilter';
import ErrorBoundary from './components/ErrorBoundary';
import HeroBackdrop from './components/HeroBackdrop';
import ConstellationPreview from './components/ConstellationPreview';
import AnimatedNumber from './components/AnimatedNumber';
import MinimizedDock, { MinimizedWindowItem } from './components/MinimizedDock';
import GlobalTooltip from './components/GlobalTooltip';
import { useFocusTrap } from './hooks/useFocusTrap';
import { formatDisplayDate, lazyWithRetry, safeRepoYear, safeTimeMs, sanitizeRepo } from './lib/repoUtils';
import { getPlatformShortcutInfo } from './lib/platformShortcut';
import { HAS_BACKEND } from './lib/env';
import { SavedChatSession } from './lib/savedChatsStorage';
import { needsPolishTranslation, resolveRepoPolishDesc } from './lib/repoTranslate';
import {
  buildGithubHeaders,
  clearStoredGithubToken,
  getStoredGithubToken,
  GITHUB_USER_STORAGE_KEY,
  saveStoredGithubToken,
  verifyGithubIdentity,
} from './lib/githubAuth';

// Single brand mark used in the navbar, hero and footer: the orb logo served locally.
const BRAND_LOGO_SRC = './logo.png';

// Lazy-load heavy modals, motion config, and console with automatic retry on transient chunk failure
const ModalMotionConfig = lazyWithRetry(() => import('./components/ModalMotionConfig'));
const RepoModal = lazyWithRetry(() => import('./components/RepoModal'));
const BlogModal = lazyWithRetry(() => import('./components/BlogModal'));
const DeveloperStatsModal = lazyWithRetry(() => import('./components/DeveloperStatsModal'));
const BlogStatsModal = lazyWithRetry(() => import('./components/BlogStatsModal'));
const GalaxyGraphModal = lazyWithRetry(() => import('./components/GalaxyGraphModal'));
const TerminalConsole = lazyWithRetry(() => import('./components/TerminalConsole'));
const CommandPalette = lazyWithRetry(() => import('./components/CommandPalette'));
const LocalEnvModal = lazyWithRetry(() => import('./components/LocalEnvModal'));

function ModalLoadingFallback({ lang }: { lang: 'en' | 'pl' }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--backdrop)] backdrop-blur-[4px] pointer-events-auto">
      <div className="bg-theme-bg1 border border-theme-border px-4 py-3 flex items-center gap-2.5 font-mono text-xs text-theme-accent shadow-[0_0_0_1px_rgba(2,6,23,0.6),0_24px_60px_-12px_rgba(2,6,23,0.9)]">
        <RefreshCw size={14} className="animate-spin shrink-0" />
        <span>{lang === 'en' ? 'Loading module...' : 'Ładowanie widoku...'}</span>
      </div>
    </div>
  );
}

export default function App() {
  const platformShortcut = useMemo(() => getPlatformShortcutInfo(), []);
  const [activeWorkspaceTab, setActiveWorkspaceTab] = useState<'projects' | 'blog'>('projects');
  const [selectedBlogPost, setSelectedBlogPost] = useState<BlogPost | null>(null);
  const [blogSearchQuery, setBlogSearchQuery] = useState('');
  const [selectedBlogTag, setSelectedBlogTag] = useState<string>('all');
  const [showAllBlogTags, setShowAllBlogTags] = useState(false);
  const [isBlogTagsCollapsed, setIsBlogTagsCollapsed] = useState<boolean>(false);
  const [blogSortBy, setBlogSortBy] = useState<'latest' | 'readingTime' | 'title'>('latest');
  const [blogViewLayout, setBlogViewLayout] = useState<'grid' | 'compact' | 'grouped'>('grid');
  const [isStatsModalOpen, setIsStatsModalOpen] = useState(false);
  const [isBlogStatsModalOpen, setIsBlogStatsModalOpen] = useState(false);
  const [blogStatsTargetPostId, setBlogStatsTargetPostId] = useState<string | null>(null);
  const [blogStatsInitialTab, setBlogStatsInitialTab] = useState<'synthesis' | 'analytics' | 'interactive_chat'>('synthesis');
  const [blogStatsInitialVersionMode, setBlogStatsInitialVersionMode] = useState<'v2_ai' | 'v1_draft' | 'diff'>('v2_ai');
  const [blogStatsInitialPrompt, setBlogStatsInitialPrompt] = useState<string | null>(null);
  const [blogStatsInitialChatMessages, setBlogStatsInitialChatMessages] = useState<SavedChatSession['messages'] | null>(null);
  const [blogStatsInitialChatSessionId, setBlogStatsInitialChatSessionId] = useState<string | null>(null);
  const [blogStatsOpenKey, setBlogStatsOpenKey] = useState<number>(0);
  const [repoChatRestore, setRepoChatRestore] = useState<{
    messages: SavedChatSession['messages'];
    sessionId: string;
    requestKey: number;
  } | null>(null);
  const [isGalaxyModalOpen, setIsGalaxyModalOpen] = useState(false);
  const [galaxyFilterMode, setGalaxyFilterMode] = useState<'all' | 'posts' | 'tags'>('all');

  // Lazy loading mount flags so JS modal chunks are only fetched when needed
  const [statsMounted, setStatsMounted] = useState(false);
  const [blogStatsMounted, setBlogStatsMounted] = useState(false);
  const [galaxyMounted, setGalaxyMounted] = useState(false);
  const [repoMounted, setRepoMounted] = useState(false);
  const [blogMounted, setBlogMounted] = useState(false);

  useEffect(() => { if (isStatsModalOpen) setStatsMounted(true); }, [isStatsModalOpen]);
  useEffect(() => { if (isBlogStatsModalOpen) setBlogStatsMounted(true); }, [isBlogStatsModalOpen]);
  useEffect(() => { if (isGalaxyModalOpen) setGalaxyMounted(true); }, [isGalaxyModalOpen]);

  const [selectedCategory, setSelectedCategory] = useState<CategoryKey | 'all' | 'plugins' | 'forked'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'name' | 'stars' | 'updated' | 'year' | 'year-asc' | 'commits'>('stars');
  const [filterLang, setFilterLang] = useState<string>('all');
  const [appLang, setAppLang] = useState<'en' | 'pl'>('en');
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => getSavedThemeMode());
  const [resolvedThemeName, setResolvedThemeName] = useState<ResolvedThemeName>(() => resolveTheme(getSavedThemeMode()).name);
  const [isThemeMenuOpen, setIsThemeMenuOpen] = useState(false);
  const themeMenuRef = useRef<HTMLDivElement | null>(null);
  const themeTriggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const th = applyTheme(themeMode);
    setResolvedThemeName(th.name);

    const interval = setInterval(() => {
      if (themeMode === 'auto') {
        const updated = applyTheme('auto');
        setResolvedThemeName(updated.name);
      }
    }, 60_000);

    const handleVisibility = () => {
      if (!document.hidden) {
        const updated = applyTheme(themeMode);
        setResolvedThemeName(updated.name);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [themeMode]);

  useEffect(() => {
    if (!isThemeMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (themeMenuRef.current && !themeMenuRef.current.contains(e.target as Node)) {
        setIsThemeMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setIsThemeMenuOpen(false);
        themeTriggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [isThemeMenuOpen]);

  const themeAnimationTimerRef = useRef<number | null>(null);
  const selectThemeMode = useCallback((nextMode: ThemeMode) => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.add('theme-animating');
      if (themeAnimationTimerRef.current !== null) {
        window.clearTimeout(themeAnimationTimerRef.current);
      }
      themeAnimationTimerRef.current = window.setTimeout(() => {
        document.documentElement.classList.remove('theme-animating');
        themeAnimationTimerRef.current = null;
      }, 1100);
    }
    setThemeMode(nextMode);
    saveThemeMode(nextMode);
    setIsThemeMenuOpen(false);
    themeTriggerRef.current?.focus();
  }, []);
  const [viewLayout, setViewLayout] = useState<'grouped' | 'grid' | 'compact'>('grouped');
  const [selectedRepo, setSelectedRepo] = useState<Repository | null>(null);
  const [isRepoMinimized, setIsRepoMinimized] = useState(false);
  const [minimizedExtraRepos, setMinimizedExtraRepos] = useState<Repository[]>([]);
  const [isBlogMinimized, setIsBlogMinimized] = useState(false);
  const [minimizedExtraPosts, setMinimizedExtraPosts] = useState<BlogPost[]>([]);
  const [minimizedOrder, setMinimizedOrder] = useState<string[]>([]);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isMobileMoreOpen, setIsMobileMoreOpen] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [commandPaletteMounted, setCommandPaletteMounted] = useState(false);
  const [isLocalEnvModalOpen, setIsLocalEnvModalOpen] = useState(false);
  const [localEnvMounted, setLocalEnvMounted] = useState(false);
  const [aiConfigVersion, setAiConfigVersion] = useState(0);
  const [isTerminalOpen, setIsTerminalOpen] = useState(false);
  const [terminalMounted, setTerminalMounted] = useState(false);
  const [isBottomBarHidden, setIsBottomBarHidden] = useState(false);
  const [isDockSheetOpen, setIsDockSheetOpen] = useState(false);
  const lastBottomScrollYRef = useRef(0);
  const [avatarError, setAvatarError] = useState(false);
  const [activeSection, setActiveSection] = useState<'none' | 'featured' | 'projects' | 'journal'>('none');
  const [activeFeaturedIndex, setActiveFeaturedIndex] = useState(0);
  const [isFeaturedAtEnd, setIsFeaturedAtEnd] = useState(false);
  const tokenModalRef = useRef<HTMLDivElement | null>(null);
  const mobileFilterSheetRef = useRef<HTMLDivElement | null>(null);
  const mobileMoreRef = useRef<HTMLDivElement | null>(null);
  const featuredCarouselRef = useRef<HTMLDivElement | null>(null);
  const mainListRef = useRef<HTMLElement | null>(null);
  const sidebarScrollRef = useRef<HTMLDivElement | null>(null);
  const headerHeightRef = useRef<number>(56);
  const tabScrollMemoryRef = useRef<Map<'projects' | 'blog', number>>(new Map());
  const hasMountedFilterScrollRef = useRef<boolean>(false);
  const [isSidebarStatsCollapsed, setIsSidebarStatsCollapsed] = useState(false);
  const [sidebarCanScrollDown, setSidebarCanScrollDown] = useState(false);
  const [showEmptyCategories, setShowEmptyCategories] = useState(false);
  const [isBlogStreamPulsing, setIsBlogStreamPulsing] = useState(false);
  const blogPulseTimerRef = useRef<number | null>(null);

  const handleFocusAllBlogPosts = useCallback(() => {
    setSelectedBlogTag('all');
    setBlogSearchQuery('');
    if (blogPulseTimerRef.current !== null) {
      window.clearTimeout(blogPulseTimerRef.current);
    }
    setIsBlogStreamPulsing(false);

    if (typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        setIsBlogStreamPulsing(true);
        blogPulseTimerRef.current = window.setTimeout(() => {
          setIsBlogStreamPulsing(false);
          blogPulseTimerRef.current = null;
        }, 640);

        const targetEl = document.getElementById('blog_posts_stream') || mainListRef.current;
        if (!targetEl) return;
        const rect = targetEl.getBoundingClientRect();
        const headerOffset = (headerHeightRef.current || 56) + 16;
        const desiredTop = Math.max(0, window.scrollY + rect.top - headerOffset);
        if (Math.abs(window.scrollY - desiredTop) > 24) {
          window.scrollTo({ top: desiredTop, behavior: 'smooth' });
        }
      });
    }
  }, []);

  useEffect(() => { if (selectedRepo) setRepoMounted(true); }, [selectedRepo]);
  useEffect(() => { if (selectedBlogPost) setBlogMounted(true); }, [selectedBlogPost]);
  useEffect(() => { if (isLocalEnvModalOpen) setLocalEnvMounted(true); }, [isLocalEnvModalOpen]);
  useEffect(() => { if (isTerminalOpen) setTerminalMounted(true); }, [isTerminalOpen]);

  useEffect(() => {
    if (!isMobileMoreOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (mobileMoreRef.current && !mobileMoreRef.current.contains(e.target as Node)) {
        setIsMobileMoreOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsMobileMoreOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [isMobileMoreOpen]);

  const prefetchTerminalConsole = useCallback(() => {
    void import('./components/TerminalConsole').catch(() => {});
  }, []);

  const handleSelectRepo = useCallback((repo: Repository) => {
    const targetKey = `repo:${repo.name.toLowerCase()}`;
    setMinimizedExtraRepos((prev) => {
      const targetName = repo.name.toLowerCase();
      const filtered = prev.filter((r) => r.name.toLowerCase() !== targetName);
      if (selectedRepo && isRepoMinimized && selectedRepo.name.toLowerCase() !== targetName) {
        return [selectedRepo, ...filtered.filter((r) => r.name.toLowerCase() !== selectedRepo.name.toLowerCase())];
      }
      return filtered;
    });
    setMinimizedOrder((prev) => prev.filter((k) => k !== targetKey));
    setRepoMounted(true);
    setSelectedRepo(repo);
    setIsRepoMinimized(false);
  }, [selectedRepo, isRepoMinimized]);

  const handleSelectBlogPost = useCallback((post: BlogPost) => {
    const targetKey = `blog:${post.id}`;
    setMinimizedExtraPosts((prev) => {
      const filtered = prev.filter((p) => p.id !== post.id);
      if (selectedBlogPost && isBlogMinimized && selectedBlogPost.id !== post.id) {
        return [selectedBlogPost, ...filtered.filter((p) => p.id !== selectedBlogPost.id)];
      }
      return filtered;
    });
    setMinimizedOrder((prev) => prev.filter((k) => k !== targetKey));
    setBlogMounted(true);
    setSelectedBlogPost(post);
    setIsBlogMinimized(false);
  }, [selectedBlogPost, isBlogMinimized]);

  const handleOpenBlogAiTools = useCallback((post: BlogPost, mode: 'chat' | 'critique' | 'diff' = 'chat') => {
    const pTitle = appLang === 'en' ? post.titleEn : post.titlePl;
    setSelectedBlogPost(null);
    setIsBlogMinimized(false);
    setBlogStatsTargetPostId(post.id);
    setBlogStatsInitialChatMessages(null);
    setBlogStatsInitialChatSessionId(null);
    if (mode === 'diff') {
      setBlogStatsInitialTab('synthesis');
      setBlogStatsInitialVersionMode('diff');
      setBlogStatsInitialPrompt(null);
    } else if (mode === 'critique') {
      setBlogStatsInitialTab('interactive_chat');
      setBlogStatsInitialVersionMode('v2_ai');
      setBlogStatsInitialPrompt(
        appLang === 'en'
          ? `Let's debate article #${post.id} ("${pTitle}") critically. State: (1) what is technically sound (Agree), (2) what claims, code snippets, or metrics are questionable/oversimplified or added only in v2.0 vs v1.0 Raw (Disagree / Gaps), and (3) what should be improved.`
          : `Podyskutujmy krytycznie o artykule #${post.id} („${pTitle}”). Wypunktuj: (1) z czym się zgadzasz, (2) z czym można polemizować, co jest zbyt uproszczone lub dopisane dopiero w v2.0 względem v1.0 Raw (w tym kod i liczby), oraz (3) co warto poprawić.`
      );
    } else {
      setBlogStatsInitialTab('interactive_chat');
      setBlogStatsInitialVersionMode('v2_ai');
      setBlogStatsInitialPrompt(null);
    }
    setBlogStatsOpenKey(k => k + 1);
    setBlogStatsMounted(true);
    setIsBlogStatsModalOpen(true);
  }, [appLang]);

  const handleUpdateRepo = useCallback((updated: Repository) => {
    React.startTransition(() => {
      setReposList(prev => 
        prev.map(r => 
          r.name.toLowerCase() === updated.name.toLowerCase() 
            ? { ...r, ...updated } 
            : r
        )
      );
    });
  }, []);
  const [selectedYearRange, setSelectedYearRange] = useState<[number, number]>([2021, 2026]);
  const [isYearFilterOpen, setIsYearFilterOpen] = useState(false);
  const [hasCachedData, setHasCachedData] = useState<boolean>(() => {
    return !!localStorage.getItem('github_repos_cache');
  });
  const [reposList, setReposList] = useState<Repository[]>(() => {
    const hasInitialToken = Boolean(getStoredGithubToken());
    const cached = localStorage.getItem('github_repos_cache');
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed
            .filter((r: any) => {
              if (!r || typeof r.name !== 'string') return false;
              const isBlacklisted = REPO_BLACKLIST.some(b => b.toLowerCase() === r.name.toLowerCase());
              if (isBlacklisted) return false;
              if (!hasInitialToken && (r.isPrivate || (Array.isArray(r.cat) && r.cat.includes('kul')))) {
                return false;
              }
              return true;
            })
            .map((r: Repository) => {
              const safeR = sanitizeRepo(r);
              const base = REPOS.find(orig => 
                orig.name.toLowerCase() === safeR.name.toLowerCase() || 
                orig.url.toLowerCase() === safeR.url.toLowerCase()
              );
              const isContributed = (base && base.isContributed) || safeR.isContributed || CONTRIBUTED_FORKS.some(cf => cf.toLowerCase() === safeR.name.toLowerCase());
              const cachedNameLower = safeR.name.toLowerCase();
              const isMisclassifiedSkillOrAgent =
                !base &&
                safeR.cat?.includes('openplanet') &&
                (
                  cachedNameLower === 'ai-agent-skills' ||
                  cachedNameLower === 'hermes-skills' ||
                  cachedNameLower === 'hermes-agent' ||
                  cachedNameLower.includes('skill') ||
                  cachedNameLower.includes('agent')
                );
              const isMisclassifiedPyplanetAsOpenplanet =
                !base &&
                (
                  cachedNameLower === 'map-search-dev' ||
                  (safeR.cat?.includes('pyplanet') &&
                    (safeR.lang?.toLowerCase() === 'angelscript' ||
                      (safeR.desc || '').toLowerCase().includes('openplanet')) &&
                    !cachedNameLower.includes('pyplanet') &&
                    !(safeR.desc || '').toLowerCase().includes('pyplanet'))
                );
              const resolvedCat = base
                ? base.cat
                : (isMisclassifiedSkillOrAgent || isMisclassifiedPyplanetAsOpenplanet)
                  ? detectCategories(safeR)
                  : (safeR.cat && safeR.cat.length > 0 ? safeR.cat : ['other']);
              const merged = sanitizeRepo({
                ...safeR,
                ...(base ? {
                  desc: base.desc,
                  descPl: base.descPl,
                  longDescEn: base.longDescEn,
                  longDescPl: base.longDescPl,
                  featuresEn: base.featuresEn,
                  featuresPl: base.featuresPl,
                  codeSnippet: base.codeSnippet,
                  capabilities: base.capabilities,
                } : isMisclassifiedPyplanetAsOpenplanet ? {
                  featuresEn: undefined,
                  featuresPl: undefined,
                  codeSnippet: undefined,
                  capabilities: undefined,
                } : {}),
                isPrivate: base ? (base.isPrivate || base.cat.includes('kul')) : safeR.isPrivate,
                isContributed: isContributed,
                cat: resolvedCat as CategoryKey[]
              });
              return autoEnrichRepo(merged);
            });
        }
      } catch (e) {
        console.warn('Could not parse cached repo list', e);
      }
    }
    return REPOS
      .filter(r => {
        const isBlacklisted = REPO_BLACKLIST.some(b => b.toLowerCase() === r.name.toLowerCase());
        return !isBlacklisted && !r.isPrivate && !r.cat.includes('kul');
      })
      .map(r => {
        const formatted = sanitizeRepo({
          ...r,
          cat: r.cat,
          isPrivate: false,
          isContributed: r.isContributed || CONTRIBUTED_FORKS.some(cf => cf.toLowerCase() === r.name.toLowerCase()),
        });
        return autoEnrichRepo(formatted);
      });
  });

  const handleOpenSavedChatSession = useCallback((session: SavedChatSession) => {
    if (session.kind === 'repo') {
      const targetRepo =
        reposList.find((r) => r.name.toLowerCase() === session.targetId.toLowerCase()) ||
        REPOS.find((r) => r.name.toLowerCase() === session.targetId.toLowerCase());
      if (!targetRepo) return;
      if (targetRepo.isPrivate && !getStoredGithubToken()) return;
      if (targetRepo.isPrivate) {
        setHidePrivate(false);
      }
      setIsBlogStatsModalOpen(false);
      setSelectedBlogPost(null);
      setIsBlogMinimized(false);
      setRepoChatRestore((prev) => ({
        messages: session.messages,
        sessionId: session.id,
        requestKey: (prev?.requestKey ?? 0) + 1,
      }));
      handleSelectRepo(targetRepo);
      return;
    }

    setSelectedRepo(null);
    setIsRepoMinimized(false);
    setSelectedBlogPost(null);
    setIsBlogMinimized(false);
    setBlogStatsTargetPostId(session.targetId || '1');
    setBlogStatsInitialTab('interactive_chat');
    setBlogStatsInitialVersionMode('v2_ai');
    setBlogStatsInitialPrompt(null);
    setBlogStatsInitialChatMessages(session.messages);
    setBlogStatsInitialChatSessionId(session.id);
    setBlogStatsOpenKey((k) => k + 1);
    setBlogStatsMounted(true);
    setIsBlogStatsModalOpen(true);
  }, [reposList, handleSelectRepo]);

  const [isSyncing, setIsSyncing] = useState(false);
  const [syncFailed, setSyncFailed] = useState(false);
  const [exportSuccess, setExportSuccess] = useState<string | null>(null);
  const [apiUser, setApiUser] = useState<string | null>(() => {
    return localStorage.getItem('github_api_user') || null;
  });
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [hidePrivate, setHidePrivate] = useState<boolean>(() => {
    const hasToken = Boolean(getStoredGithubToken());
    if (!hasToken) {
      return true;
    }
    const params = new URLSearchParams(window.location.search);
    const queryParam = params.get('show_private');
    if (queryParam === 'true' || queryParam === '1') {
      return false;
    }
    if (queryParam === 'false' || queryParam === '0') {
      return true;
    }
    if (SHOW_PRIVATE_REPOS_TO_PUBLIC) {
      return false;
    }
    return true;
  });
  const [isTokenModalOpen, setIsTokenModalOpen] = useState(false);
  const [tempTokenValue, setTempTokenValue] = useState(() => {
    return getStoredGithubToken();
  });
  const [hasGithubToken, setHasGithubToken] = useState(() => {
    return !!getStoredGithubToken();
  });

  useEffect(() => {
    if (!hasGithubToken) {
      setHidePrivate(true);
    }
  }, [hasGithubToken]);
  const [syncStats, setSyncStats] = useState<{
    lastSync: string | null;
    publicCount: number;
    privateCount: number;
  }>(() => {
    const hasToken = Boolean(getStoredGithubToken());
    const cached = localStorage.getItem('github_sync_stats');
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        return {
          lastSync: parsed?.lastSync || null,
          publicCount: Number(parsed?.publicCount) || 0,
          privateCount: hasToken ? (Number(parsed?.privateCount) || 0) : 0,
        };
      } catch {}
    }
    return { lastSync: null, publicCount: 0, privateCount: 0 };
  });

  const purgePrivateReposFromClient = useCallback(() => {
    clearStoredGithubToken();
    localStorage.removeItem('github_sync_stats');
    setSyncStats({ lastSync: null, publicCount: 0, privateCount: 0 });
    setHasGithubToken(false);
    setHidePrivate(true);
    setApiUser(null);
    setSelectedRepo((prev) => (prev?.isPrivate ? null : prev));
    setReposList((prev) => {
      const publicOnly = prev.filter((r) => !r.isPrivate && !r.cat.includes('kul'));
      try {
        if (localStorage.getItem('github_repos_cache')) {
          localStorage.setItem('github_repos_cache', JSON.stringify(publicOnly));
        }
      } catch {
        // Ignore storage errors safely
      }
      return publicOnly;
    });
  }, []);

  // Helper to copy updated repository collection to clipboard
  const handleExportRepos = useCallback(() => {
    try {
      const dataStr = JSON.stringify(reposList, null, 2);
      navigator.clipboard.writeText(dataStr);
      setExportSuccess('copied');
      setTimeout(() => setExportSuccess(null), 3000);
    } catch (err) {
      console.error('Failed to copy repos:', err);
      setExportSuccess('error');
      setTimeout(() => setExportSuccess(null), 3000);
    }
  }, [reposList]);

  // Helper to download repos as JSON file safely without data: URL security blocks
  const handleDownloadJSON = useCallback(() => {
    try {
      const blob = new Blob([JSON.stringify(reposList, null, 2)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute("href", url);
      downloadAnchor.setAttribute("download", "repos.json");
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
      URL.revokeObjectURL(url);
      setExportSuccess('downloaded');
      setTimeout(() => setExportSuccess(null), 3000);
    } catch (err) {
      console.error('Failed to download repos.json:', err);
      setExportSuccess('error');
      setTimeout(() => setExportSuccess(null), 3000);
    }
  }, [reposList]);

  const appLangRef = useRef(appLang);
  useEffect(() => {
    appLangRef.current = appLang;
  }, [appLang]);

  const syncInFlightRef = useRef(false);

  // Live GitHub API synchronizer (independent of UI language changes)
  const fetchGitHubData = useCallback(async (forced = false) => {
    if (syncInFlightRef.current && !forced) return;
    syncInFlightRef.current = true;
    const langNow = appLangRef.current;
    try {
      setIsSyncing(true);
      setSyncFailed(false);
      setTokenError(null);

      if (forced) {
        localStorage.removeItem('github_repos_cache');
        setHasCachedData(false);
        // Evict specific README and Commits cache keys as well to ensure a complete refresh
        Object.keys(localStorage).forEach(key => {
          if (key.startsWith('github_readme_cache_') || key.startsWith('github_commits_cache_')) {
            localStorage.removeItem(key);
          }
        });
      }

      let token = getStoredGithubToken();
      let authWarning: string | null = null;
      let preloadedViaBackendAuth = false;
      let data: any[] = [];

      const downgradeInvalidToken = (warningMsg: string) => {
        purgePrivateReposFromClient();
        setTempTokenValue('');
        token = '';
        authWarning = warningMsg;
      };

      // If token is present, verify identity cleanly without blocking public sync if expired/revoked (401)
      if (token) {
        const verifyRes = await verifyGithubIdentity(token, HAS_BACKEND);
        if (verifyRes.ok) {
          if (verifyRes.login) {
            if (verifyRes.login.toLowerCase() !== 'tomekdot') {
              downgradeInvalidToken(
                langNow === 'en'
                  ? "Access denied. Only the portfolio owner ('tomekdot') can synchronize private repositories."
                  : "Brak dostępu. Tylko właściciel portfolio ('tomekdot') może synchronizować prywatne projekty."
              );
            } else {
              setApiUser(verifyRes.login);
              localStorage.setItem(GITHUB_USER_STORAGE_KEY, verifyRes.login);
              preloadedViaBackendAuth = Boolean(verifyRes.viaBackend);
            }
          }
        } else if (verifyRes.status === 401) {
          console.warn('Stored GitHub token returned 401 (expired or invalid); falling back to public sync.');
          downgradeInvalidToken(
            langNow === 'en'
              ? 'Stored GitHub token expired or is invalid (401) and was cleared — synced public repositories instead.'
              : 'Zapisany token GitHub wygasł lub jest nieprawidłowy (401) i został wyczyszczony — zsynchronizowano publiczne repozytoria.'
          );
        } else if (verifyRes.status === 403) {
          // Fine-grained PATs scoped only to repositories may return 403 on /user; try user/repos anyway
          console.warn('GitHub /user check returned 403; attempting repository sync directly.');
        } else if (verifyRes.networkError) {
          console.warn('GitHub auth check unreachable from browser; attempting fallback sync.');
        } else {
          authWarning =
            langNow === 'en'
              ? `GitHub API Auth warning (${verifyRes.status}) — synced public repositories.`
              : `Ostrzeżenie autoryzacji GitHub API (${verifyRes.status}) — zsynchronizowano publiczne repozytoria.`;
          token = '';
        }
      } else {
        setApiUser(null);
        localStorage.removeItem(GITHUB_USER_STORAGE_KEY);
      }

      const fetchPages = async (baseUrl: string, authToken?: string) => {
        const results: any[] = [];
        const reqHeaders = buildGithubHeaders(authToken);
        for (let page = 1; page <= 5; page++) {
          try {
            const separator = baseUrl.includes('?') ? '&' : '?';
            const res = await fetch(`${baseUrl}${separator}per_page=100&page=${page}&sort=updated`, {
              headers: reqHeaders,
            });
            if (!res.ok) {
              if (page === 1) {
                const err = new Error(`HTTP ${res.status}`) as Error & { status?: number };
                err.status = res.status;
                throw err;
              }
              break;
            }
            const pageData = await res.json();
            if (!Array.isArray(pageData) || pageData.length === 0) break;
            results.push(...pageData);
            if (pageData.length < 100) break;
          } catch (err) {
            if (page === 1) throw err;
            break;
          }
        }
        return results;
      };

      const fetchPublicReposWithFallback = async (): Promise<any[]> => {
        try {
          return await fetchPages('https://api.github.com/users/tomekdot/repos');
        } catch (publicErr) {
          if (HAS_BACKEND) {
            const proxyRes = await fetch(`/api/github/repos${forced ? '?refresh=1' : ''}`);
            if (proxyRes.ok) {
              const proxyData = await proxyRes.json();
              if (Array.isArray(proxyData)) {
                return proxyData;
              }
            }
          }
          throw publicErr;
        }
      };

      let usedAuthToken = Boolean(token);
      try {
        if (token) {
          if (preloadedViaBackendAuth && HAS_BACKEND) {
            const proxyRes = await fetch(`/api/github/repos${forced ? '?refresh=1' : ''}`, {
              headers: { 'x-github-token': token },
            });
            if (proxyRes.ok) {
              const proxyData = await proxyRes.json();
              if (Array.isArray(proxyData)) {
                data = proxyData;
              } else {
                throw new Error('Invalid backend GitHub response');
              }
            } else {
              const err = new Error(`HTTP ${proxyRes.status}`) as Error & { status?: number };
              err.status = proxyRes.status;
              throw err;
            }
          } else {
            data = await fetchPages(
              'https://api.github.com/user/repos?visibility=all&affiliation=owner,collaborator,organization_member',
              token
            );
          }
        } else {
          data = await fetchPublicReposWithFallback();
        }
      } catch (err: any) {
        let recovered = false;

        // If authenticated browser fetch failed with network/VPN issue, try backend authenticated proxy first
        if (token && HAS_BACKEND && err?.status !== 401) {
          try {
            const authProxyRes = await fetch(`/api/github/repos${forced ? '?refresh=1' : ''}`, {
              headers: { 'x-github-token': token },
            });
            if (authProxyRes.ok) {
              const authProxyData = await authProxyRes.json();
              if (Array.isArray(authProxyData)) {
                data = authProxyData;
                recovered = true;
              }
            } else if (authProxyRes.status === 401) {
              downgradeInvalidToken(
                langNow === 'en'
                  ? 'Stored GitHub token expired or is invalid (401) and was cleared — synced public repositories instead.'
                  : 'Zapisany token GitHub wygasł lub jest nieprawidłowy (401) i został wyczyszczony — zsynchronizowano publiczne repozytoria.'
              );
              usedAuthToken = false;
            }
          } catch {
            // Fall through to public fallback
          }
        }

        if (!recovered && err?.status === 401 && token) {
          downgradeInvalidToken(
            langNow === 'en'
              ? 'Stored GitHub token expired or is invalid (401) and was cleared — synced public repositories instead.'
              : 'Zapisany token GitHub wygasł lub jest nieprawidłowy (401) i został wyczyszczony — zsynchronizowano publiczne repozytoria.'
          );
          usedAuthToken = false;
        }

        if (!recovered) {
          try {
            data = await fetchPublicReposWithFallback();
            usedAuthToken = false;
            recovered = true;
          } catch {
            recovered = false;
          }
        }

        if (!recovered) {
          console.warn('GitHub API fetch failed, utilizing local fallback snapshot.', err);
          if (authWarning) setTokenError(authWarning);
          setSyncFailed(true);
          setIsSyncing(false);
          return;
        }
      }

      if (authWarning) {
        setTokenError(authWarning);
      }

      if (Array.isArray(data)) {
        data = data.filter(item => {
          const isBlacklisted = REPO_BLACKLIST.some(b => b.toLowerCase() === item.name.toLowerCase());
          if (isBlacklisted) return false;
          return true;
        });
      }

      if (Array.isArray(data)) {
        // Read previous cached lists to prevent losing dynamic counters like commitsCount
        const cachedReposRaw = localStorage.getItem('github_repos_cache');
        let parsedCachedRepos: Repository[] = [];
        if (cachedReposRaw) {
          try {
            parsedCachedRepos = JSON.parse(cachedReposRaw) || [];
          } catch (e) {}
        }

        // Process live GitHub API repositories as primary source of truth
        const processedMap = new Map<string, Repository>();

        data.forEach(item => {
          const isBlacklisted = REPO_BLACKLIST.some(b => b.toLowerCase() === item.name.toLowerCase());
          if (isBlacklisted) return;

          const itemSlug = item.html_url ? (item.html_url.split('/').pop() || item.name) : item.name;
          const matchInStatic = REPOS.find(r => 
            r.name.toLowerCase() === item.name.toLowerCase() ||
            (r.url && r.url.toLowerCase().split('/').pop() === itemSlug.toLowerCase()) ||
            (r.url && r.url.toLowerCase() === item.html_url?.toLowerCase())
          );

          // Category determination
          const cat = matchInStatic ? matchInStatic.cat : detectCategories({
            name: item.name,
            description: item.description,
            language: item.language,
            topics: item.topics,
            html_url: item.html_url
          });

          // Commits count from individual or previous cache
          const individualCacheKey = `github_commits_cache_${itemSlug}`;
          const cachedCommits = localStorage.getItem(individualCacheKey);
          let commitsCount = 0;
          if (cachedCommits) {
            commitsCount = parseInt(cachedCommits, 10);
          } else if (matchInStatic && matchInStatic.commitsCount) {
            commitsCount = matchInStatic.commitsCount;
          } else {
            const cacheMatch = parsedCachedRepos.find(c => c.name.toLowerCase() === item.name.toLowerCase());
            if (cacheMatch && typeof cacheMatch.commitsCount === 'number' && cacheMatch.commitsCount > 0) {
              commitsCount = cacheMatch.commitsCount;
            }
          }

          let createdYear = 2024;
          if (item.created_at) {
            const parsedY = new Date(item.created_at).getFullYear();
            if (Number.isFinite(parsedY) && parsedY > 1990) {
              createdYear = parsedY;
            }
          } else if (matchInStatic?.createdYear) {
            createdYear = matchInStatic.createdYear;
          }

          const isPrivateOrAcademic = !!item.private || (matchInStatic ? matchInStatic.isPrivate || matchInStatic.cat.includes('kul') : false);
          const isFork = !!item.fork;
          const isContributed = (item.fork ? CONTRIBUTED_FORKS.some(cf => cf.toLowerCase() === item.name.toLowerCase()) : false) || (matchInStatic ? matchInStatic.isContributed : false);

          const enrichedRepo = autoEnrichRepo(sanitizeRepo({
            name: item.name, // Always use live name from GitHub
            desc: item.description || matchInStatic?.desc || '',
            descPl: matchInStatic?.descPl || '',
            longDescPl: matchInStatic?.longDescPl,
            longDescEn: matchInStatic?.longDescEn,
            lang: item.language || matchInStatic?.lang || '',
            cat: cat,
            url: item.html_url || matchInStatic?.url || `https://github.com/tomekdot/${item.name}`,
            stars: isPrivateOrAcademic ? 0 : (item.stargazers_count || 0),
            forks: item.forks_count || 0,
            commitsCount: commitsCount,
            createdYear: createdYear,
            pushedAt: item.pushed_at,
            isPrivate: isPrivateOrAcademic,
            isFork: isFork,
            isContributed: isContributed,
            forkParent: item.parent?.full_name || item.source?.full_name || matchInStatic?.forkParent,
            defaultBranch: item.default_branch || matchInStatic?.defaultBranch,
          }));

          processedMap.set(enrichedRepo.name.toLowerCase(), enrichedRepo);
        });

        const rawRepos = Array.from(processedMap.values());
        const finalRepos = usedAuthToken
          ? rawRepos
          : rawRepos.filter(r => !r.isPrivate && !r.cat.includes('kul'));

        if (!usedAuthToken) {
          setHidePrivate(true);
        }

        try {
          localStorage.setItem('github_repos_cache', JSON.stringify(finalRepos));
          localStorage.setItem('github_repos_cache_ts', String(Date.now()));
        } catch {
          // Ignore storage quota issues safely
        }

        // Calculate dynamic sync stats
        const publicCount = finalRepos.filter(r => !r.isPrivate).length;
        const privateCount = finalRepos.filter(r => r.isPrivate).length;
        const statsObj = {
          lastSync: new Date().toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
          publicCount,
          privateCount
        };
        try {
          localStorage.setItem('github_sync_stats', JSON.stringify(statsObj));
        } catch {
          // Ignore storage quota issues safely
        }
        setSyncStats(statsObj);

        setHasCachedData(true);
        React.startTransition(() => {
          setReposList(finalRepos);
        });
      }
    } catch (err) {
      console.warn('Network issue while accessing GitHub repository indexes. Utilizing local data snapshot gracefully.', err);
      setSyncFailed(true);
    } finally {
      syncInFlightRef.current = false;
      setIsSyncing(false);
    }
  }, [purgePrivateReposFromClient]);

  useEffect(() => {
    let timerId: any;
    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      timerId = (window as any).requestIdleCallback(() => {
        fetchGitHubData(false);
      });
    } else {
      timerId = setTimeout(() => {
        fetchGitHubData(false);
      }, 1500);
    }
    return () => {
      if (typeof window !== 'undefined' && 'cancelIdleCallback' in window) {
        (window as any).cancelIdleCallback(timerId);
      } else {
        clearTimeout(timerId);
      }
    };
  }, [fetchGitHubData]);

  // Asynchronously upgrade newly synced / rule-translated Polish repo descriptions via AI when Polish UI is active
  const attemptedAiTranslateRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (appLang !== 'pl' || reposList.length === 0) return;

    const pending = reposList.filter((r) => {
      const cleanEn = (r.desc || '').trim();
      if (!cleanEn) return false;
      const attemptKey = `${aiConfigVersion}::${r.name.toLowerCase()}::${cleanEn}`;
      if (attemptedAiTranslateRef.current.has(attemptKey)) return false;
      return true;
    });
    if (pending.length === 0) return;

    const controller = new AbortController();
    const timerId = window.setTimeout(async () => {
      for (const r of pending) {
        attemptedAiTranslateRef.current.add(
          `${aiConfigVersion}::${r.name.toLowerCase()}::${(r.desc || '').trim()}`
        );
      }

      const { translateReposBatchViaAi } = await import('./lib/repoTranslateAi');
      const upgraded = await translateReposBatchViaAi(pending, HAS_BACKEND, controller.signal);
      if (controller.signal.aborted || Object.keys(upgraded).length === 0) return;

      React.startTransition(() => {
        setReposList((prev) => {
          let changed = false;
          const next = prev.map((repo) => {
            const aiDescPl = upgraded[repo.name.toLowerCase()];
            if (!aiDescPl) return repo;
            const resolvedPl = resolveRepoPolishDesc({
              name: repo.name,
              desc: repo.desc,
              descPl: aiDescPl,
            });
            const shouldReplaceLongPl =
              !repo.longDescPl ||
              repo.longDescPl.trim() === repo.desc.trim() ||
              needsPolishTranslation(repo.desc, repo.longDescPl);
            changed = true;
            return {
              ...repo,
              descPl: resolvedPl || aiDescPl,
              longDescPl: shouldReplaceLongPl ? (resolvedPl || aiDescPl) : repo.longDescPl,
            };
          });

          if (changed) {
            try {
              if (localStorage.getItem('github_repos_cache')) {
                localStorage.setItem('github_repos_cache', JSON.stringify(next));
              }
            } catch {
              // Ignore storage quota errors
            }
          }
          return changed ? next : prev;
        });
      });
    }, 450);

    return () => {
      window.clearTimeout(timerId);
      controller.abort();
    };
  }, [reposList, aiConfigVersion, appLang]);

  // Prevent browser default navigation when dropping local files onto the page
  // (Prevents "Security Error: Content at https://... may not load or link to file:///")
  useEffect(() => {
    const preventFileDrop = (e: DragEvent) => {
      e.preventDefault();
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = 'none';
      }
    };
    window.addEventListener('dragover', preventFileDrop);
    window.addEventListener('drop', preventFileDrop);
    return () => {
      window.removeEventListener('dragover', preventFileDrop);
      window.removeEventListener('drop', preventFileDrop);
    };
  }, []);

  const visibleStatsRepos = useMemo(
    () => reposList.filter(repo => !hidePrivate || !repo.isPrivate),
    [reposList, hidePrivate]
  );

  // Statistics counters (fully synchronized with private visibility filter)
  const stats = useMemo(() => {
    const visibleList = visibleStatsRepos;
    const total = visibleList.length;
    const pyplanet = visibleList.filter(r => r.cat.includes('pyplanet')).length;
    const openplanet = visibleList.filter(r => r.cat.includes('openplanet')).length;
    const totalPlugins = pyplanet + openplanet;
    const trackmania = visibleList.filter(r => r.cat.includes('trackmania') || r.cat.includes('pyplanet') || r.cat.includes('openplanet')).length;
    const ai = visibleList.filter(r => r.cat.includes('ai')).length;
    const kul = visibleList.filter(r => r.cat.includes('kul')).length;
    const web = visibleList.filter(r => r.cat.includes('web')).length;
    const tools = visibleList.filter(r => r.cat.includes('tools')).length;
    const totalCommits = visibleList.reduce((acc, r) => acc + (r.commitsCount || 12), 0);
    const totalStars = visibleList.reduce((acc, r) => acc + (r.stars || 0), 0);
    const forked = visibleList.filter(r => !!r.isFork).length;

    // Latest modified / updated repository
    const sortedByActivity = [...visibleList]
      .filter(r => safeTimeMs(r.pushedAt) > 0)
      .sort((a, b) => safeTimeMs(b.pushedAt) - safeTimeMs(a.pushedAt));
    const latestUpdated = sortedByActivity[0] || null;

    return {
      total,
      pyplanet,
      openplanet,
      totalPlugins,
      trackmania,
      ai,
      kul,
      web,
      tools,
      totalCommits,
      totalStars,
      forked,
      latestUpdated
    };
  }, [visibleStatsRepos]);

  // Category item counts synchronized with hidePrivate visibility toggle
  const { categoryCounts, multiCategoryRepoCount } = useMemo(() => {
    const visibleList = reposList.filter(repo => {
      return !hidePrivate || !repo.isPrivate;
    });
    const counts: Record<string, number> = {
      all: visibleList.length
    };
    (Object.keys(CATEGORIES) as CategoryKey[]).forEach(catKey => {
      counts[catKey] = visibleList.filter(r => r.cat.includes(catKey)).length;
    });
    const multiCount = visibleList.filter(r => Array.isArray(r.cat) && new Set(r.cat.filter(Boolean)).size > 1).length;
    return { categoryCounts: counts, multiCategoryRepoCount: multiCount };
  }, [reposList, hidePrivate]);

  // Sorted categories alphabetically by localized label for clean alphabetical navigation
  const sortedCategories = useMemo(() => {
    const specs = Object.values(CATEGORIES);
    return [...specs].sort((a, b) => {
      const labelA = appLang === 'en' ? a.labelEn : a.labelPl;
      const labelB = appLang === 'en' ? b.labelEn : b.labelPl;
      return labelA.localeCompare(labelB, appLang === 'pl' ? 'pl' : 'en', { sensitivity: 'base' });
    });
  }, [appLang]);

  // Retrieve unique programming languages list for drop-down filter, synchronized with the hidePrivate setting
  const allLanguages = useMemo(() => {
    const langs = new Set<string>();
    let hasShellOther = false;
    reposList.forEach(r => {
      const matchesPrivate = !hidePrivate || !r.isPrivate;
      if (matchesPrivate) {
        const rawLang = (r.lang || '').trim();
        if (rawLang === '' || rawLang === 'Shell' || rawLang === 'Other' || rawLang === 'Shell/Other') {
          hasShellOther = true;
        } else {
          langs.add(rawLang);
        }
      }
    });
    const sorted = Array.from(langs).sort();
    if (hasShellOther) {
      sorted.push('Shell/Other');
    }
    return sorted;
  }, [reposList, hidePrivate]);

  // Available min and max creation years across the currently accessible repository portfolio
  const { minAvailableYear, maxAvailableYear, yearDistribution } = useMemo(() => {
    const sourceRepos = visibleStatsRepos.length > 0 ? visibleStatsRepos : reposList.filter(r => !r.isPrivate);
    let min = sourceRepos.length > 0 ? safeRepoYear(sourceRepos[0]) : 2021;
    let max = sourceRepos.length > 0 ? safeRepoYear(sourceRepos[0]) : 2026;

    const dist: Record<number, number> = {};
    sourceRepos.forEach(r => {
      const yr = safeRepoYear(r);
      if (yr < min) min = yr;
      if (yr > max) max = yr;
      dist[yr] = (dist[yr] || 0) + 1;
    });

    return { minAvailableYear: min, maxAvailableYear: max, yearDistribution: dist };
  }, [visibleStatsRepos, reposList]);

  // Synchronize year range bounds when dataset bounds update
  useEffect(() => {
    setSelectedYearRange(prev => {
      const nextMin = Math.max(minAvailableYear, Math.min(prev[0], maxAvailableYear));
      const nextMax = Math.min(maxAvailableYear, Math.max(prev[1], minAvailableYear));
      if (nextMin !== prev[0] || nextMax !== prev[1]) {
        return [nextMin, nextMax];
      }
      return prev;
    });
  }, [minAvailableYear, maxAvailableYear]);

  const isFullYearRange = selectedYearRange[0] === minAvailableYear && selectedYearRange[1] === maxAvailableYear;

  // Synchronize language dropdown selection when the available language list changes
  useEffect(() => {
    if (filterLang !== 'all' && filterLang !== '' && !allLanguages.includes(filterLang)) {
      setFilterLang('all');
    }
  }, [allLanguages, filterLang]);

  // Main filter and Sort logic
  const filteredAndSortedRepos = useMemo(() => {
    let result = reposList.filter(repo => {
      // 1. Search Query
      const normQuery = searchQuery.toLowerCase();
      const repoIsShellOther = 
        !repo.lang || 
        repo.lang.trim() === '' || 
        repo.lang === 'Shell' || 
        repo.lang === 'Other' || 
        repo.lang === 'Shell/Other';

      const matchesSearch = 
        repo.name.toLowerCase().includes(normQuery) ||
        repo.desc.toLowerCase().includes(normQuery) ||
        (repo.descPl && repo.descPl.toLowerCase().includes(normQuery)) ||
        (repo.lang && repo.lang.toLowerCase().includes(normQuery)) ||
        (repoIsShellOther && (normQuery.includes('shell') || normQuery.includes('inne') || normQuery.includes('other')));

      // 2. Category selection (strictly pyplanet and openplanet for plugins, or forked)
      const matchesCategory =
        selectedCategory === 'all'
          ? true
          : selectedCategory === 'plugins'
            ? (repo.cat.includes('pyplanet') || repo.cat.includes('openplanet'))
            : selectedCategory === 'forked'
              ? !!repo.isFork
              : repo.cat.includes(selectedCategory);

      // 3. Language filter select (with robust Shell/Other handling)
      const isShellOtherFilter = 
        filterLang === 'Shell/Other' || 
        filterLang === 'Shell' || 
        filterLang === 'Other';

      const matchesLanguage = 
        filterLang === 'all' || filterLang === ''
          ? true
          : isShellOtherFilter
            ? repoIsShellOther
            : repo.lang === filterLang;

      // 4. Hide Private filter option (hide explicitly private or academic)
      const matchesPrivate = !hidePrivate || !repo.isPrivate;

      // 5. Created Year filter select
      const repoYear = safeRepoYear(repo);
      const matchesYear = repoYear >= selectedYearRange[0] && repoYear <= selectedYearRange[1];

      return matchesSearch && matchesCategory && matchesLanguage && matchesPrivate && matchesYear;
    });

    // 4. Sort logic
    result.sort((a, b) => {
      if (sortBy === 'name') {
        return a.name.localeCompare(b.name);
      } else if (sortBy === 'stars') {
        return b.stars - a.stars;
      } else if (sortBy === 'updated') {
        return safeTimeMs(b.pushedAt) - safeTimeMs(a.pushedAt);
      } else if (sortBy === 'year') {
        return (b.createdYear || 0) - (a.createdYear || 0);
      } else if (sortBy === 'year-asc') {
        return (a.createdYear || 0) - (b.createdYear || 0);
      } else if (sortBy === 'commits') {
        return (b.commitsCount || 0) - (a.commitsCount || 0);
      }
      return 0;
    });

    return result;
  }, [reposList, searchQuery, selectedCategory, filterLang, selectedYearRange, sortBy, hidePrivate]);

  // Spectrum list filtered by search, category, year and private, but NOT by language
  // so that clicking any language retains the full spectrum of options to switch
  const languageSpectrumRepos = useMemo(() => {
    return reposList.filter(repo => {
      // 1. Search Query
      const normQuery = searchQuery.toLowerCase();
      const repoIsShellOther = 
        !repo.lang || 
        repo.lang.trim() === '' || 
        repo.lang === 'Shell' || 
        repo.lang === 'Other' || 
        repo.lang === 'Shell/Other';

      const matchesSearch = 
        repo.name.toLowerCase().includes(normQuery) ||
        repo.desc.toLowerCase().includes(normQuery) ||
        (repo.descPl && repo.descPl.toLowerCase().includes(normQuery)) ||
        (repo.lang && repo.lang.toLowerCase().includes(normQuery)) ||
        (repoIsShellOther && (normQuery.includes('shell') || normQuery.includes('inne') || normQuery.includes('other')));

      // 2. Category selection
      const matchesCategory =
        selectedCategory === 'all'
          ? true
          : selectedCategory === 'plugins'
            ? (repo.cat.includes('pyplanet') || repo.cat.includes('openplanet'))
            : selectedCategory === 'forked'
              ? !!repo.isFork
              : repo.cat.includes(selectedCategory);

      // 3. Hide Private
      const matchesPrivate = !hidePrivate || !repo.isPrivate;

      // 4. Created Year
      const repoYear = safeRepoYear(repo);
      const matchesYear = repoYear >= selectedYearRange[0] && repoYear <= selectedYearRange[1];

      return matchesSearch && matchesCategory && matchesPrivate && matchesYear;
    });
  }, [reposList, searchQuery, selectedCategory, selectedYearRange, hidePrivate]);

  // Extract unique blog tags with counts, sorted by frequency descending then alphabetically
  const blogTagCounts = useMemo(() => {
    const counts = new Map<string, number>();
    BLOG_POSTS.forEach(post => {
      post.tags.forEach(t => counts.set(t, (counts.get(t) || 0) + 1));
    });
    return Array.from(counts.entries())
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => (b.count - a.count) || a.tag.localeCompare(b.tag));
  }, []);

  const allBlogTags = useMemo(() => {
    return blogTagCounts.map(item => item.tag);
  }, [blogTagCounts]);



  // Filter blog posts by search query and active tab tag selection
  const filteredBlogPosts = useMemo(() => {
    const list = BLOG_POSTS.filter(post => {
      const normQuery = blogSearchQuery.toLowerCase();
      const matchesSearch = 
        blogSearchQuery.trim() === '' ||
        post.titleEn.toLowerCase().includes(normQuery) ||
        post.titlePl.toLowerCase().includes(normQuery) ||
        post.excerptEn.toLowerCase().includes(normQuery) ||
        post.excerptPl.toLowerCase().includes(normQuery) ||
        post.tags.some(t => t.toLowerCase().includes(normQuery));
      
      const matchesTag = selectedBlogTag === 'all' || post.tags.includes(selectedBlogTag);
      return matchesSearch && matchesTag;
    });

    return [...list].sort((a, b) => {
      if (blogSortBy === 'latest') {
        return new Date(b.date).getTime() - new Date(a.date).getTime();
      }
      if (blogSortBy === 'title') {
        const titleA = appLang === 'en' ? a.titleEn : a.titlePl;
        const titleB = appLang === 'en' ? b.titleEn : b.titlePl;
        return titleA.localeCompare(titleB);
      }
      if (blogSortBy === 'readingTime') {
        const timeA = parseInt(a.readingTimeEn || '2', 10);
        const timeB = parseInt(b.readingTimeEn || '2', 10);
        return timeA - timeB;
      }
      return 0;
    });
  }, [blogSearchQuery, selectedBlogTag, blogSortBy, appLang]);

  // Clean filters helper
  const handleClearFilters = () => {
    setSearchQuery('');
    setSelectedCategory('all');
    setFilterLang('all');
    setSortBy('stars');
    setSelectedYearRange([minAvailableYear, maxAvailableYear]);
    setHidePrivate(true);
  };

  // 3 pinned Featured Projects (falls back to top starred visible repos)
  const featuredRepos = useMemo(() => {
    const preferredOrder = ['goaladvent-dev', 'ai-agent-skills', 'hermes-skills', 'pyplanet-plugins'];
    const picked: Repository[] = [];
    const seen = new Set<string>();

    preferredOrder.forEach((target) => {
      if (picked.length >= 3) return;
      const match = visibleStatsRepos.find((r) => r.name.toLowerCase() === target);
      if (match && !seen.has(match.name.toLowerCase())) {
        picked.push(match);
        seen.add(match.name.toLowerCase());
      }
    });

    if (picked.length < 3) {
      const fallbacks = [...visibleStatsRepos].sort((a, b) => (b.stars || 0) - (a.stars || 0));
      for (const r of fallbacks) {
        if (picked.length >= 3) break;
        if (!seen.has(r.name.toLowerCase())) {
          picked.push(r);
          seen.add(r.name.toLowerCase());
        }
      }
    }

    return picked;
  }, [visibleStatsRepos]);

  const switchWorkspaceTab = useCallback(
    (nextTab: 'projects' | 'blog') => {
      if (nextTab === activeWorkspaceTab) return;
      if (typeof window !== 'undefined') {
        tabScrollMemoryRef.current.set(activeWorkspaceTab, window.scrollY);
      }
      setActiveWorkspaceTab(nextTab);
      if (typeof window !== 'undefined') {
        requestAnimationFrame(() => {
          const savedY = tabScrollMemoryRef.current.get(nextTab);
          if (typeof savedY === 'number') {
            window.scrollTo({ top: savedY, behavior: 'instant' as ScrollBehavior });
          }
        });
      }
    },
    [activeWorkspaceTab]
  );

  // Measure sticky header height dynamically -> updates --header-h for sticky sidebar & scroll-margin-top
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const navEl = document.getElementById('top_app_navbar');
    if (!navEl) return;
    const syncHeaderHeight = () => {
      const h = Math.round(navEl.getBoundingClientRect().height);
      if (h > 0 && h !== headerHeightRef.current) {
        headerHeightRef.current = h;
        document.documentElement.style.setProperty('--header-h', `${h}px`);
      }
    };
    syncHeaderHeight();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(syncHeaderHeight);
    ro.observe(navEl);
    return () => ro.disconnect();
  }, []);

  // Update sidebar bottom fade visibility based on overflow & scroll position
  const updateSidebarScrollFade = useCallback(() => {
    const el = sidebarScrollRef.current;
    if (!el) return;
    const hasMoreBelow = el.scrollHeight - el.clientHeight - el.scrollTop > 12;
    setSidebarCanScrollDown(hasMoreBelow);
  }, []);

  useEffect(() => {
    updateSidebarScrollFade();
    const el = sidebarScrollRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(updateSidebarScrollFade);
    ro.observe(el);
    window.addEventListener('resize', updateSidebarScrollFade);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateSidebarScrollFade);
    };
  }, [updateSidebarScrollFade, activeWorkspaceTab, isSidebarStatsCollapsed, showAllBlogTags, isBlogTagsCollapsed]);

  // If filter change occurs while list top is scrolled above header, scroll ONCE instantly back to list top
  useEffect(() => {
    if (!hasMountedFilterScrollRef.current) {
      hasMountedFilterScrollRef.current = true;
      return;
    }
    const el = mainListRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    if (rect.top < headerHeightRef.current - 4) {
      const targetTop = Math.max(0, window.scrollY + rect.top - headerHeightRef.current - 16);
      window.scrollTo({ top: targetTop, behavior: 'instant' as ScrollBehavior });
    }
  }, [selectedCategory, filterLang, selectedYearRange, sortBy, searchQuery, hidePrivate, selectedBlogTag, blogSortBy, blogSearchQuery]);

  const jumpToSection = useCallback((sectionId: string) => {
    if (sectionId === 'projects') {
      if (activeWorkspaceTab !== 'projects') {
        tabScrollMemoryRef.current.set(activeWorkspaceTab, window.scrollY);
      }
      setActiveWorkspaceTab('projects');
      setActiveSection('projects');
      window.setTimeout(() => {
        document.getElementById('workspace_section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 40);
    } else if (sectionId === 'journal' || sectionId === 'blog') {
      if (activeWorkspaceTab !== 'blog') {
        tabScrollMemoryRef.current.set(activeWorkspaceTab, window.scrollY);
      }
      setActiveWorkspaceTab('blog');
      setActiveSection('journal');
      window.setTimeout(() => {
        document.getElementById('workspace_section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 40);
    } else if (sectionId === 'featured') {
      setActiveSection('featured');
      document.getElementById('featured')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [activeWorkspaceTab]);

  // Find the synchronized repo from the active reposList to make sure stars counts are correct
  const activeSelectedRepo = useMemo(() => {
    if (!selectedRepo) return null;
    return reposList.find(r => r.name.toLowerCase() === selectedRepo.name.toLowerCase()) || selectedRepo;
  }, [selectedRepo, reposList]);

  // Unified list of minimized windows rendered in the fixed dock tray
  const minimizedDockItems = useMemo<MinimizedWindowItem[]>(() => {
    const items: MinimizedWindowItem[] = [];

    const pushRepoItem = (repoItem: Repository, isPrimary: boolean) => {
      const resolved = reposList.find((r) => r.name.toLowerCase() === repoItem.name.toLowerCase()) || repoItem;
      const primaryCatKey = resolved.cat.includes('pyplanet')
        ? 'pyplanet'
        : resolved.cat.includes('openplanet')
          ? 'openplanet'
          : resolved.cat[0] || 'other';
      const catSpec = CATEGORIES[primaryCatKey] || CATEGORIES.other;
      const badge = catSpec.abbr || (appLang === 'en' ? (catSpec.shortLabelEn || catSpec.labelEn) : (catSpec.shortLabelPl || catSpec.labelPl));

      const itemKey = `repo:${resolved.name.toLowerCase()}`;

      items.push({
        key: `repo:${resolved.name}`,
        id: isPrimary ? 'repo_minimized_dock' : undefined,
        type: 'repo',
        title: resolved.name,
        badge,
        restoreBtnId: isPrimary ? 'restore_repo_modal_btn' : undefined,
        closeBtnId: isPrimary ? 'dismiss_repo_modal_btn' : undefined,
        onRestore: () => {
          setMinimizedOrder((prev) => prev.filter((k) => k !== itemKey));
          if (isPrimary) {
            setIsRepoMinimized(false);
          } else {
            handleSelectRepo(resolved);
          }
        },
        onClose: () => {
          setMinimizedOrder((prev) => prev.filter((k) => k !== itemKey));
          if (isPrimary) {
            setSelectedRepo(null);
            setIsRepoMinimized(false);
          } else {
            setMinimizedExtraRepos((prev) => prev.filter((r) => r.name.toLowerCase() !== resolved.name.toLowerCase()));
          }
        },
      });
    };

    const pushBlogItem = (postItem: BlogPost, isPrimary: boolean) => {
      const title = appLang === 'en' ? postItem.titleEn : postItem.titlePl;
      const content = appLang === 'en' ? postItem.contentEn : postItem.contentPl;
      const explicitReadingTime = appLang === 'en' ? postItem.readingTimeEn : postItem.readingTimePl;
      const readingTime = explicitReadingTime || calculateReadingTime(content, appLang);
      const itemKey = `blog:${postItem.id}`;

      items.push({
        key: itemKey,
        id: isPrimary ? 'blog_minimized_dock' : undefined,
        type: 'blog',
        title,
        badge: readingTime,
        restoreBtnId: isPrimary ? 'restore_blog_modal_btn' : undefined,
        closeBtnId: isPrimary ? 'dismiss_blog_modal_btn' : undefined,
        onRestore: () => {
          setMinimizedOrder((prev) => prev.filter((k) => k !== itemKey));
          if (isPrimary) {
            setIsBlogMinimized(false);
          } else {
            handleSelectBlogPost(postItem);
          }
        },
        onClose: () => {
          setMinimizedOrder((prev) => prev.filter((k) => k !== itemKey));
          if (isPrimary) {
            setSelectedBlogPost(null);
            setIsBlogMinimized(false);
          } else {
            setMinimizedExtraPosts((prev) => prev.filter((p) => p.id !== postItem.id));
          }
        },
      });
    };

    if (activeSelectedRepo && isRepoMinimized) {
      pushRepoItem(activeSelectedRepo, true);
    }
    minimizedExtraRepos.forEach((r) => {
      if (!activeSelectedRepo || r.name.toLowerCase() !== activeSelectedRepo.name.toLowerCase()) {
        pushRepoItem(r, false);
      }
    });

    if (selectedBlogPost && isBlogMinimized) {
      pushBlogItem(selectedBlogPost, true);
    }
    minimizedExtraPosts.forEach((p) => {
      if (!selectedBlogPost || p.id !== selectedBlogPost.id) {
        pushBlogItem(p, false);
      }
    });

    items.sort((a, b) => {
      const ia = minimizedOrder.indexOf(a.key.toLowerCase());
      const ib = minimizedOrder.indexOf(b.key.toLowerCase());
      if (ia === -1 && ib === -1) return 0;
      if (ia === -1) return 1;
      if (ib === -1) return -1;
      return ia - ib;
    });

    return items;
  }, [
    activeSelectedRepo,
    isRepoMinimized,
    minimizedExtraRepos,
    selectedBlogPost,
    isBlogMinimized,
    minimizedExtraPosts,
    minimizedOrder,
    reposList,
    appLang,
    handleSelectRepo,
    handleSelectBlogPost,
  ]);

  // Check if any modal dialog is currently active in full-screen (not minimized)
  const isAnyModalOpen = Boolean(
    (activeSelectedRepo && !isRepoMinimized) ||
    (selectedBlogPost && !isBlogMinimized) ||
    isStatsModalOpen ||
    isBlogStatsModalOpen ||
    isGalaxyModalOpen ||
    isTokenModalOpen ||
    isLocalEnvModalOpen ||
    isCommandPaletteOpen ||
    isMobileSidebarOpen
  );

  // Add bottom page clearance only while minimized windows dock tray is shown
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const hasVisibleDock = minimizedDockItems.length > 0 && !isAnyModalOpen;
    document.body.classList.toggle('has-dock', hasVisibleDock);
    return () => {
      document.body.classList.remove('has-dock');
    };
  }, [minimizedDockItems.length, isAnyModalOpen]);

  // Single synchronized mobile (< 768px) auto-hide controller for both MinimizedDock and Terminal FAB
  useEffect(() => {
    if (typeof window === 'undefined') return;
    lastBottomScrollYRef.current = window.scrollY;

    if (isTerminalOpen || isDockSheetOpen || isAnyModalOpen) {
      setIsBottomBarHidden(false);
      return;
    }

    const handleScroll = () => {
      if (window.innerWidth >= 768) {
        setIsBottomBarHidden(false);
        lastBottomScrollYRef.current = window.scrollY;
        return;
      }

      const y = window.scrollY;
      const delta = y - lastBottomScrollYRef.current;
      const docHeight = Math.max(
        document.body.scrollHeight,
        document.documentElement.scrollHeight
      );
      const nearTop = y <= 24;
      const nearBottom = y + window.innerHeight >= docHeight - 100;

      if (nearTop || nearBottom || delta < -4) {
        setIsBottomBarHidden(false);
      } else if (delta > 4 && y > 40) {
        setIsBottomBarHidden(true);
      }

      lastBottomScrollYRef.current = y;
    };

    const handleResize = () => {
      if (window.innerWidth >= 768) {
        setIsBottomBarHidden(false);
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleResize, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleResize);
    };
  }, [isTerminalOpen, isDockSheetOpen, isAnyModalOpen]);

  const handleFeaturedScroll = useCallback(() => {
    const el = featuredCarouselRef.current;
    if (!el || featuredRepos.length === 0) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    setIsFeaturedAtEnd(maxScroll <= 4 || el.scrollLeft >= maxScroll - 8);
    const padLeft = parseFloat(window.getComputedStyle(el).paddingLeft || '0') || 0;
    let closestIdx = 0;
    let minDist = Infinity;
    for (let i = 0; i < el.children.length; i++) {
      const child = el.children[i] as HTMLElement;
      const dist = Math.abs((child.offsetLeft - el.offsetLeft - padLeft) - el.scrollLeft);
      if (dist < minDist) {
        minDist = dist;
        closestIdx = i;
      }
    }
    setActiveFeaturedIndex(Math.max(0, Math.min(featuredRepos.length - 1, closestIdx)));
  }, [featuredRepos.length]);

  useEffect(() => {
    const raf = window.requestAnimationFrame(handleFeaturedScroll);
    window.addEventListener('resize', handleFeaturedScroll);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', handleFeaturedScroll);
    };
  }, [handleFeaturedScroll]);

  const scrollToFeaturedCard = useCallback((idx: number) => {
    const el = featuredCarouselRef.current;
    if (!el) return;
    const target = el.children[idx] as HTMLElement | undefined;
    if (target) {
      const padLeft = parseFloat(window.getComputedStyle(el).paddingLeft || '0') || 0;
      const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      el.scrollTo({
        left: Math.max(0, target.offsetLeft - el.offsetLeft - padLeft),
        behavior: reducedMotion ? 'auto' : 'smooth',
      });
      setActiveFeaturedIndex(idx);
    }
  }, []);

  // Prevent background body scrolling when any full modal dialog is active (do NOT set html overflow so sticky sidebar never jumps)
  useEffect(() => {
    if (isAnyModalOpen) {
      const originalBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = originalBodyOverflow || '';
      };
    } else {
      document.body.style.overflow = '';
    }
  }, [isAnyModalOpen]);

  // Focus traps for Token Admin modal and Mobile Filter bottom sheet
  useFocusTrap(isTokenModalOpen, tokenModalRef, () => setIsTokenModalOpen(false));
  useFocusTrap(isMobileSidebarOpen, mobileFilterSheetRef, () => setIsMobileSidebarOpen(false));

  // Global Ctrl/Cmd+K shortcut for Command Palette and "/" shortcut to focus search
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteMounted(true);
        setIsCommandPaletteOpen((prev) => !prev);
        return;
      }
      if (
        e.key === '/' &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !isAnyModalOpen
      ) {
        const target = e.target as HTMLElement | null;
        const tag = target?.tagName;
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          target?.isContentEditable
        ) {
          return;
        }
        e.preventDefault();
        const inputId = activeWorkspaceTab === 'blog' ? 'blog_search_input' : 'repos_search_input';
        const inputEl = document.getElementById(inputId) as HTMLInputElement | null;
        if (inputEl) {
          inputEl.focus({ preventScroll: false });
          inputEl.select();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [activeWorkspaceTab, isAnyModalOpen]);

  // Deterministic scroll-spy for sticky #top_app_navbar active state
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncActiveSection = () => {
      if (window.scrollY <= 16) {
        setActiveSection('none');
        return;
      }
      const navEl = document.getElementById('top_app_navbar');
      const navHeight = navEl ? navEl.getBoundingClientRect().height : 56;
      const threshold = navHeight + 36;

      const workspaceEl = document.getElementById('workspace_section');
      const featuredEl = document.getElementById('featured');

      if (workspaceEl && workspaceEl.getBoundingClientRect().top <= threshold) {
        setActiveSection(activeWorkspaceTab === 'blog' ? 'journal' : 'projects');
      } else if (featuredEl && featuredEl.getBoundingClientRect().top <= threshold) {
        setActiveSection('featured');
      } else {
        setActiveSection('none');
      }
    };

    syncActiveSection();
    window.addEventListener('scroll', syncActiveSection, { passive: true });
    window.addEventListener('resize', syncActiveSection, { passive: true });
    return () => {
      window.removeEventListener('scroll', syncActiveSection);
      window.removeEventListener('resize', syncActiveSection);
    };
  }, [
    activeWorkspaceTab,
    filteredAndSortedRepos.length,
    filteredBlogPosts.length,
    selectedCategory,
    filterLang,
    searchQuery,
  ]);

  // Deep-link #hash router + Back button modal close support
  const applyHashRoute = useCallback((rawHash: string) => {
    const h = rawHash.replace(/^#/, '');
    if (!h) {
      setSelectedRepo(null);
      setSelectedBlogPost(null);
      setIsGalaxyModalOpen(false);
      setIsStatsModalOpen(false);
      setIsBlogStatsModalOpen(false);
      return;
    }

    if (h.startsWith('repo/')) {
      const targetName = decodeURIComponent(h.slice(5)).toLowerCase();
      const found = reposList.find((r) => r.name.toLowerCase() === targetName);
      if (found && (!found.isPrivate || Boolean(getStoredGithubToken()))) {
        if (found.isPrivate) {
          setHidePrivate(false);
        }
        setRepoMounted(true);
        setSelectedRepo(found);
        setIsRepoMinimized(false);
      }
    } else if (h.startsWith('post/')) {
      const targetId = decodeURIComponent(h.slice(5));
      const found = BLOG_POSTS.find((p) => p.id === targetId);
      if (found) {
        setBlogMounted(true);
        setSelectedBlogPost(found);
        setIsBlogMinimized(false);
      }
    } else if (h === 'galaxy') {
      setGalaxyMounted(true);
      setIsGalaxyModalOpen(true);
    } else if (h === 'stats') {
      setStatsMounted(true);
      setIsStatsModalOpen(true);
    } else if (h === 'blog-stats') {
      setBlogStatsMounted(true);
      setIsBlogStatsModalOpen(true);
    } else if (h === 'featured' || h === 'projects' || h === 'journal') {
      jumpToSection(h);
    }
  }, [reposList, jumpToSection]);

  const initialHashAppliedRef = useRef(false);
  useEffect(() => {
    if (!initialHashAppliedRef.current && window.location.hash) {
      initialHashAppliedRef.current = true;
      applyHashRoute(window.location.hash);
    }
    const onPopOrHash = () => applyHashRoute(window.location.hash);
    window.addEventListener('popstate', onPopOrHash);
    window.addEventListener('hashchange', onPopOrHash);
    return () => {
      window.removeEventListener('popstate', onPopOrHash);
      window.removeEventListener('hashchange', onPopOrHash);
    };
  }, [applyHashRoute]);

  // Keep URL hash synchronized with active open modal so Back closes modals cleanly
  const syncModalHash = useCallback((hash: string | null) => {
    if (typeof window === 'undefined') return;
    if (hash) {
      const target = `#${hash}`;
      if (window.location.hash !== target) {
        window.history.pushState({ modal: hash }, '', target);
      }
    } else {
      const cur = window.location.hash;
      if (
        cur.startsWith('#repo/') ||
        cur.startsWith('#post/') ||
        cur === '#galaxy' ||
        cur === '#stats' ||
        cur === '#blog-stats'
      ) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
    }
  }, []);

  useEffect(() => {
    if (selectedRepo && !isRepoMinimized) {
      syncModalHash(`repo/${encodeURIComponent(selectedRepo.name)}`);
    } else if (selectedBlogPost && !isBlogMinimized) {
      syncModalHash(`post/${encodeURIComponent(selectedBlogPost.id)}`);
    } else if (isGalaxyModalOpen) {
      syncModalHash('galaxy');
    } else if (isStatsModalOpen) {
      syncModalHash('stats');
    } else if (isBlogStatsModalOpen) {
      syncModalHash('blog-stats');
    } else {
      syncModalHash(null);
    }
  }, [
    selectedRepo,
    isRepoMinimized,
    selectedBlogPost,
    isBlogMinimized,
    isGalaxyModalOpen,
    isStatsModalOpen,
    isBlogStatsModalOpen,
    syncModalHash,
  ]);

  return (
    <div className="min-h-screen min-h-[100svh] bg-transparent text-editorial-text font-sans flex flex-col justify-between overflow-x-clip selection:bg-editorial-accent selection:text-editorial-bg border-2 sm:border-4 md:border-8 border-theme-border">
      
      {/* 1. Compact Sticky Header Toolbar */}
      <nav id="top_app_navbar" className="sticky top-0 z-40 pt-[env(safe-area-inset-top,0px)] pl-[env(safe-area-inset-left,0px)] pr-[env(safe-area-inset-right,0px)] bg-theme-bg0/80 border-b border-theme-border shadow-[0_8px_24px_-8px_rgba(2,6,23,0.75)] backdrop-blur-[8px]">
        <div className="h-14 px-2.5 min-[360px]:px-3 sm:px-6 flex items-center justify-between gap-1.5 min-[360px]:gap-2 sm:gap-4">
        <div className="flex items-center gap-2 min-[360px]:gap-3 sm:gap-5 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="flex items-center gap-1.5 min-[360px]:gap-2 sm:gap-2.5 cursor-pointer group shrink-0"
            aria-label={appLang === 'en' ? 'Scroll to top' : 'Przewiń na górę'}
          >
            {!avatarError ? (
              <img 
                src={BRAND_LOGO_SRC} 
                alt="tomekdot orb logo" 
                width="28"
                height="28"
                loading="eager"
                decoding="async"
                onError={() => setAvatarError(true)}
                className="w-6 h-6 min-[360px]:w-7 min-[360px]:h-7 rounded-full border border-[var(--border-strong)] shrink-0"
              />
            ) : (
              <span className="w-6 h-6 min-[360px]:w-7 min-[360px]:h-7 rounded-full border border-[var(--border-strong)] bg-[var(--bg-2)] flex items-center justify-center font-mono text-[11px] font-bold text-theme-accent shrink-0">
                TD
              </span>
            )}
            <span translate="no" className="font-mono font-bold tracking-normal text-[13px] min-[360px]:text-sm text-white group-hover:text-theme-accent transition-colors whitespace-nowrap shrink-0 notranslate">
              tomekdot
            </span>
          </button>

          {/* Tablet & Desktop Single-Row Underline Navigation (>= 600px) */}
          <div className="hidden min-[600px]:flex items-center gap-0.5 sm:gap-1 font-mono text-xs h-14 overflow-x-auto scrollbar-none min-w-0">
            <button
              type="button"
              onClick={() => jumpToSection('featured')}
              className={`h-full px-2.5 sm:px-3 flex items-center border-b-2 transition-colors cursor-pointer uppercase tracking-wider font-semibold whitespace-nowrap shrink-0 ${
                activeSection === 'featured'
                  ? 'border-theme-accent text-theme-accent'
                  : 'border-transparent text-[var(--text-dim)] hover:text-white'
              }`}
            >
              {appLang === 'en' ? 'Featured' : 'Wyróżnione'}
            </button>
            <button
              type="button"
              onClick={() => jumpToSection('projects')}
              className={`h-full px-2.5 sm:px-3 flex items-center border-b-2 transition-colors cursor-pointer uppercase tracking-wider font-semibold whitespace-nowrap shrink-0 ${
                activeSection === 'projects'
                  ? 'border-theme-accent text-theme-accent'
                  : 'border-transparent text-[var(--text-dim)] hover:text-white'
              }`}
            >
              {appLang === 'en' ? 'Projects' : 'Projekty'}
            </button>
            <button
              type="button"
              onClick={() => jumpToSection('journal')}
              className={`h-full px-2.5 sm:px-3 flex items-center border-b-2 transition-colors cursor-pointer uppercase tracking-wider font-semibold whitespace-nowrap shrink-0 ${
                activeSection === 'journal'
                  ? 'border-theme-accent text-theme-accent'
                  : 'border-transparent text-[var(--text-dim)] hover:text-white'
              }`}
            >
              {appLang === 'en' ? 'Journal' : 'Dziennik'}
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1 min-[360px]:gap-1.5 sm:gap-2 shrink-0">
          {/* Command Palette Trigger (Ctrl/Cmd + K) — moved into overflow menu on ultra-narrow <360px phones */}
          <button
            type="button"
            id="open_command_palette_btn"
            onClick={() => {
              setCommandPaletteMounted(true);
              setIsCommandPaletteOpen(true);
            }}
            aria-label={appLang === 'en' ? 'Command palette' : 'Paleta poleceń'}
            aria-keyshortcuts={platformShortcut.ariaKeyShortcuts('K')}
            title={
              appLang === 'en'
                ? `Command palette (${platformShortcut.format('K')})`
                : `Paleta poleceń (${platformShortcut.format('K')})`
            }
            className="hidden min-[360px]:flex w-11 h-11 sm:w-auto sm:min-w-[44px] sm:px-3 items-center justify-center gap-1.5 text-[var(--text-dim)] hover:text-white border border-theme-border bg-theme-bg1 hover:bg-theme-bg2 hover:border-theme-accent/60 transition-colors font-mono cursor-pointer shrink-0 text-xs"
          >
            {platformShortcut.isApple ? (
              <Command size={15} className="text-theme-accent shrink-0" aria-hidden="true" />
            ) : (
              <Search size={15} className="text-theme-accent shrink-0" aria-hidden="true" />
            )}
            <span className="hidden lg:inline font-semibold">{platformShortcut.format('K')}</span>
          </button>

          {/* Theme Mode Menu (Auto · Active / Morning / Day / Evening / Night) */}
          {(() => {
            const themeLabels: Record<ResolvedThemeName, { en: string; pl: string }> = {
              morning: { en: 'Morning', pl: 'Poranek' },
              day: { en: 'Day', pl: 'Dzień' },
              evening: { en: 'Evening', pl: 'Wieczór' },
              night: { en: 'Night', pl: 'Noc' },
            };
            const activeNameLabel = themeLabels[resolvedThemeName][appLang];
            const triggerLabel = themeMode === 'auto'
              ? `Auto · ${activeNameLabel}`
              : themeLabels[themeMode][appLang];

            const renderThemeIcon = (target: ResolvedThemeName, size = 15) => {
              if (target === 'morning') return <Sunrise size={size} className="text-amber-300 shrink-0" />;
              if (target === 'day') return <Sun size={size} className="text-amber-300 shrink-0" />;
              if (target === 'evening') return <Sunset size={size} className="text-[#f472b6] shrink-0" />;
              return <Moon size={size} className="text-theme-accent shrink-0" />;
            };

            const menuOptions: Array<{ id: ThemeMode; labelEn: string; labelPl: string; subEn: string; subPl: string }> = [
              { id: 'auto', labelEn: 'Auto', labelPl: 'Auto', subEn: `Local time (${themeLabels[resolvedThemeName].en})`, subPl: `Czas lokalny (${themeLabels[resolvedThemeName].pl})` },
              { id: 'morning', labelEn: 'Morning', labelPl: 'Poranek', subEn: '06:30–10:30', subPl: '06:30–10:30' },
              { id: 'day', labelEn: 'Day', labelPl: 'Dzień', subEn: '12:00–16:00', subPl: '12:00–16:00' },
              { id: 'evening', labelEn: 'Evening', labelPl: 'Wieczór', subEn: '18:30–20:30', subPl: '18:30–20:30' },
              { id: 'night', labelEn: 'Night', labelPl: 'Noc', subEn: '21:30–05:00', subPl: '21:30–05:00' },
            ];

            const handleMenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
              const items = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]'));
              if (items.length === 0) return;
              const currentIdx = items.indexOf(document.activeElement as HTMLButtonElement);
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                items[(currentIdx + 1) % items.length]?.focus();
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                items[(currentIdx - 1 + items.length) % items.length]?.focus();
              } else if (e.key === 'Home') {
                e.preventDefault();
                items[0]?.focus();
              } else if (e.key === 'End') {
                e.preventDefault();
                items[items.length - 1]?.focus();
              }
            };

            return (
              <div ref={themeMenuRef} className="relative shrink-0">
                <button
                  ref={themeTriggerRef}
                  type="button"
                  id="theme_mode_toggle_btn"
                  onClick={() => setIsThemeMenuOpen((prev) => !prev)}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      setIsThemeMenuOpen(true);
                      requestAnimationFrame(() => {
                        themeMenuRef.current?.querySelector<HTMLButtonElement>('[role="menuitemradio"]')?.focus();
                      });
                    }
                  }}
                  aria-haspopup="menu"
                  aria-expanded={isThemeMenuOpen}
                  aria-controls="theme_mode_menu"
                  aria-label={appLang === 'en' ? `Theme: ${triggerLabel}` : `Motyw: ${triggerLabel}`}
                  title={appLang === 'en' ? `Theme: ${triggerLabel} — Choose theme` : `Motyw: ${triggerLabel} — Wybierz motyw`}
                  className={`h-11 w-11 lg:w-auto lg:min-w-[44px] lg:px-3 flex items-center justify-center gap-1.5 text-[var(--text-dim)] hover:text-white border bg-theme-bg1 hover:bg-theme-bg2 transition-colors font-mono cursor-pointer shrink-0 text-xs font-bold ${
                    isThemeMenuOpen ? 'border-theme-accent text-white' : 'border-theme-border hover:border-theme-accent/60'
                  }`}
                >
                  {renderThemeIcon(themeMode === 'auto' ? resolvedThemeName : themeMode, 15)}
                  <span className="tracking-wider hidden lg:inline whitespace-nowrap">
                    {triggerLabel}
                  </span>
                  <ChevronDown size={12} className={`hidden lg:inline transition-transform duration-150 ${isThemeMenuOpen ? 'rotate-180 text-theme-accent' : 'opacity-70'}`} />
                </button>

                {isThemeMenuOpen && (
                  <div
                    id="theme_mode_menu"
                    role="menu"
                    aria-label={appLang === 'en' ? 'Select color theme' : 'Wybierz motyw kolorystyczny'}
                    onKeyDown={handleMenuKeyDown}
                    className="absolute right-0 top-full mt-2 w-60 bg-theme-bg1 border border-theme-border-strong shadow-[0_16px_40px_-8px_rgba(2,6,23,0.9)] p-1.5 space-y-1 z-50 font-mono text-xs"
                  >
                    {menuOptions.map((opt) => {
                      const isActive = themeMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="menuitemradio"
                          aria-checked={isActive}
                          id={`theme_option_${opt.id}`}
                          onClick={() => selectThemeMode(opt.id)}
                          className={`w-full min-h-[44px] px-3 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-theme-accent/[0.12] text-theme-accent border border-theme-accent/40'
                              : 'text-[var(--text)] hover:text-white hover:bg-theme-bg2 border border-transparent'
                          }`}
                        >
                          <span className="inline-flex items-center gap-2.5 min-w-0">
                            {opt.id === 'auto' ? (
                              <Clock size={15} className="text-theme-accent shrink-0" />
                            ) : (
                              renderThemeIcon(opt.id, 15)
                            )}
                            <span className="min-w-0">
                              <span className="block font-bold uppercase tracking-wider text-[11px] leading-tight">
                                {appLang === 'en' ? opt.labelEn : opt.labelPl}
                              </span>
                              <span className="block text-[10px] font-sans text-[var(--text-dim)] truncate mt-0.5">
                                {appLang === 'en' ? opt.subEn : opt.subPl}
                              </span>
                            </span>
                          </span>
                          {isActive && <Check size={14} className="text-theme-accent shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Language Selector */}
          <button
            type="button"
            id="lang_toggle_btn"
            onClick={() => setAppLang(appLang === 'en' ? 'pl' : 'en')}
            aria-label={appLang === 'en' ? 'Language: English (Switch to Polish)' : 'Język: Polski (Zmień na angielski)'}
            className="w-11 h-11 sm:w-auto sm:min-w-[44px] sm:px-3 flex items-center justify-center gap-1.5 text-[var(--text-dim)] hover:text-white border border-theme-border bg-theme-bg1 hover:bg-theme-bg2 hover:border-theme-accent/60 transition-colors font-mono cursor-pointer shrink-0 text-xs font-bold"
            title="Language / Język"
          >
            <Languages size={15} className="text-theme-accent shrink-0" />
            <span className="uppercase tracking-wider hidden sm:inline">{appLang}</span>
          </button>

          {/* Mobile Overflow "..." Menu for GitHub / YouTube / PayPal */}
          <div ref={mobileMoreRef} className="relative sm:hidden shrink-0">
            <button
              type="button"
              id="mobile_more_menu_btn"
              onClick={() => setIsMobileMoreOpen((prev) => !prev)}
              aria-label={appLang === 'en' ? 'More links' : 'Więcej linków'}
              aria-expanded={isMobileMoreOpen}
              aria-controls="mobile_header_more_menu"
              className="w-11 h-11 flex items-center justify-center text-[var(--text-dim)] hover:text-white border border-theme-border bg-theme-bg1 hover:bg-theme-bg2 hover:border-theme-accent/60 transition-colors cursor-pointer"
            >
              <MoreHorizontal size={16} />
            </button>

            {isMobileMoreOpen && (
              <div
                id="mobile_header_more_menu"
                role="menu"
                aria-label={appLang === 'en' ? 'External profiles and support' : 'Profile zewnętrzne i wsparcie'}
                className="absolute right-0 top-full mt-2 w-52 bg-theme-bg1 border border-theme-border-strong shadow-[0_16px_40px_-8px_rgba(2,6,23,0.9)] p-1.5 space-y-1 z-50 font-mono text-xs"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsMobileMoreOpen(false);
                    setCommandPaletteMounted(true);
                    setIsCommandPaletteOpen(true);
                  }}
                  className="min-[360px]:hidden w-full min-h-[44px] px-3 flex items-center justify-between text-[var(--text)] hover:text-white hover:bg-theme-bg2 transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2.5">
                    {platformShortcut.isApple ? (
                      <Command size={15} className="text-theme-accent" aria-hidden="true" />
                    ) : (
                      <Search size={15} className="text-theme-accent" aria-hidden="true" />
                    )}
                    <span>{appLang === 'en' ? 'Command Palette' : 'Paleta poleceń'}</span>
                  </span>
                </button>
                <a
                  href="https://github.com/tomekdot"
                  target="_blank"
                  rel="noreferrer"
                  role="menuitem"
                  onClick={() => setIsMobileMoreOpen(false)}
                  className="min-h-[44px] px-3 flex items-center justify-between text-[var(--text)] hover:text-white hover:bg-theme-bg2 transition-colors"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Github size={15} className="text-[var(--text-dim)]" />
                    <span>GitHub</span>
                  </span>
                  <ArrowUpRight size={13} className="text-[var(--text-dim)]" />
                </a>
                <a
                  href="https://youtube.com/@tomekdot"
                  target="_blank"
                  rel="noreferrer"
                  role="menuitem"
                  onClick={() => setIsMobileMoreOpen(false)}
                  className="min-h-[44px] px-3 flex items-center justify-between text-[var(--text)] hover:text-white hover:bg-theme-bg2 transition-colors"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Youtube size={15} className="text-[var(--text-dim)]" />
                    <span>YouTube</span>
                  </span>
                  <ArrowUpRight size={13} className="text-[var(--text-dim)]" />
                </a>
                <a
                  href="https://paypal.me/tomekdot"
                  target="_blank"
                  rel="noreferrer"
                  role="menuitem"
                  onClick={() => setIsMobileMoreOpen(false)}
                  className="min-h-[44px] px-3 flex items-center justify-between text-[var(--text)] hover:text-white hover:bg-theme-bg2 transition-colors"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Heart size={15} className="text-[var(--text-dim)]" />
                    <span>{appLang === 'en' ? 'Support (PayPal)' : 'Wesprzyj (PayPal)'}</span>
                  </span>
                  <ArrowUpRight size={13} className="text-[var(--text-dim)]" />
                </a>
              </div>
            )}
          </div>
        </div>
        </div>

        {/* Mobile Horizontally Scrollable Underline Row (< 600px) */}
        <div className="min-[600px]:hidden border-t border-theme-border/60 px-3 h-10 flex items-center gap-1 overflow-x-auto scrollbar-none font-mono text-xs">
          {(
            [
              { id: 'featured', en: 'Featured', pl: 'Wyróżnione' },
              { id: 'projects', en: 'Projects', pl: 'Projekty' },
              { id: 'journal', en: 'Journal', pl: 'Dziennik' },
            ] as const
          ).map((sec) => {
            const isActive = activeSection === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => jumpToSection(sec.id)}
                className={`h-full px-3 flex items-center border-b-2 transition-colors cursor-pointer uppercase tracking-wider font-semibold whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'border-theme-accent text-theme-accent'
                    : 'border-transparent text-[var(--text-dim)] hover:text-white'
                }`}
              >
                {appLang === 'en' ? sec.en : sec.pl}
              </button>
            );
          })}
        </div>
      </nav>

      {/* 2. Compact Interactive Hero Profile Block (<= 55vh target) */}
      <header id="app_profile_hero" className="relative overflow-hidden border-b border-theme-border px-4 sm:px-6 md:px-8 py-5 sm:py-7 md:py-9 bg-transparent">
        <HeroBackdrop />
        <div className="relative z-10 flex flex-col sm:flex-row items-center sm:items-start gap-4 sm:gap-6 md:gap-8">
          {/* Avatar (64px mobile, 80px-96px desktop) with error monogram fallback */}
          <div className="w-16 h-16 sm:w-20 sm:h-20 md:w-24 md:h-24 rounded-full border-2 border-dashed border-theme-accent flex items-center justify-center p-1 shrink-0 bg-[var(--bg-1)]">
            {!avatarError ? (
              <img 
                className="w-full h-full rounded-full object-cover" 
                src={BRAND_LOGO_SRC} 
                alt="tomekdot orb logo"
                width="96"
                height="96"
                loading="eager"
                decoding="async"
                fetchPriority="high"
                onError={() => setAvatarError(true)}
              />
            ) : (
              <span className="w-full h-full rounded-full bg-[var(--bg-2)] flex items-center justify-center font-mono text-lg sm:text-2xl font-bold text-theme-accent">
                TD
              </span>
            )}
          </div>

          <div className="flex-grow w-full text-center sm:text-left min-w-0">
            <div data-hero-clear className="min-w-0 max-w-xl mx-auto sm:mx-0">
              <h1
                translate="no"
                className="text-[40px] sm:text-[52px] md:text-[60px] lg:text-[64px] font-bold tracking-[-0.02em] font-sans text-white leading-[1.02] [text-wrap:balance] notranslate"
              >
                tomekdot
              </h1>
              <p className="text-[var(--text)]/90 not-italic mt-2 sm:mt-2.5 text-sm sm:text-base font-sans tracking-normal leading-relaxed max-w-xl [text-wrap:balance]">
                {appLang === 'en' 
                  ? 'Trackmania plugins, autonomous AI agents and developer tooling.' 
                  : 'Wtyczki do Trackmanii, autonomiczni agenci AI i narzędzia deweloperskie.'}
              </p>
            </div>

            {/* Primary CTAs + Hero Social Links + Grounded Status Chip */}
            <div data-hero-clear className="inline-flex flex-wrap items-center justify-center sm:justify-start gap-2.5 mt-4 sm:mt-5">
              <button
                type="button"
                id="hero_cta_projects"
                onClick={() => jumpToSection('projects')}
                className="h-11 sm:h-10 px-4 inline-flex items-center justify-center gap-2 bg-[#1d4ed8] hover:bg-[#1e40af] text-white font-sans font-semibold tracking-normal text-sm transition-colors cursor-pointer shrink-0 shadow-sm"
              >
                <span>{appLang === 'en' ? 'View projects' : 'Zobacz projekty'}</span>
                <ArrowRight size={15} />
              </button>

              <button
                type="button"
                id="hero_cta_journal"
                onClick={() => jumpToSection('journal')}
                className="h-11 sm:h-10 px-4 inline-flex items-center justify-center gap-2 border border-[var(--border-strong)] hover:border-theme-accent bg-[var(--bg-1)] hover:bg-[var(--bg-2)] text-[var(--text)] hover:text-white font-sans font-semibold tracking-normal text-sm transition-colors cursor-pointer shrink-0"
              >
                <BookOpen size={14} className="text-theme-accent" />
                <span>{appLang === 'en' ? 'Read the journal' : 'Czytaj dziennik'}</span>
              </button>

              <div className="hidden sm:flex items-center gap-1.5">
                <a
                  href="https://github.com/tomekdot"
                  target="_blank"
                  rel="noreferrer"
                  aria-label="GitHub profile"
                  title="GitHub — @tomekdot"
                  className="h-10 w-10 inline-flex items-center justify-center border border-[var(--border)] hover:border-theme-accent bg-[var(--bg-1)] hover:bg-[var(--bg-2)] text-[var(--text-dim)] hover:text-white transition-colors shrink-0"
                >
                  <Github size={16} />
                </a>
                <a
                  href="https://youtube.com/@tomekdot"
                  target="_blank"
                  rel="noreferrer"
                  aria-label="YouTube channel"
                  title="YouTube — @tomekdot"
                  className="h-10 w-10 inline-flex items-center justify-center border border-[var(--border)] hover:border-theme-accent bg-[var(--bg-1)] hover:bg-[var(--bg-2)] text-[var(--text-dim)] hover:text-white transition-colors shrink-0"
                >
                  <Youtube size={16} />
                </a>
                <a
                  href="https://paypal.me/tomekdot"
                  target="_blank"
                  rel="noreferrer"
                  aria-label={appLang === 'en' ? 'Support via PayPal' : 'Wesprzyj przez PayPal'}
                  title={appLang === 'en' ? 'Support via PayPal' : 'Wesprzyj przez PayPal'}
                  className="h-10 w-10 inline-flex items-center justify-center border border-[var(--border)] hover:border-theme-accent bg-[var(--bg-1)] hover:bg-[var(--bg-2)] text-[var(--text-dim)] hover:text-white transition-colors shrink-0"
                >
                  <Heart size={16} />
                </a>
              </div>

              {/* Clean Status Chip matching sibling Hero chips */}
              <button
                type="button"
                id="force_sync_btn"
                onClick={() => !isSyncing && fetchGitHubData(true)}
                disabled={isSyncing}
                title={appLang === 'en' ? 'Data verified from GitHub API' : 'Dane zweryfikowane z GitHub API'}
                aria-label={appLang === 'en' ? 'Data verified from GitHub API' : 'Dane zweryfikowane z GitHub API'}
                className="h-11 sm:h-10 min-w-[188px] px-3 inline-flex items-center justify-center gap-2 border border-[var(--border)] hover:border-theme-accent bg-[var(--bg-1)] hover:bg-[var(--bg-2)] text-[var(--text)] hover:text-white font-mono text-xs shrink-0 whitespace-nowrap transition-colors cursor-pointer tabular-nums tracking-normal"
              >
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    isSyncing
                      ? 'bg-theme-accent animate-pulse'
                      : syncFailed
                        ? (hasCachedData ? 'bg-[#34d399]' : 'bg-amber-400')
                        : 'bg-[#34d399]'
                  }`}
                />
                <span>
                  {isSyncing
                    ? (appLang === 'en' ? 'Syncing…' : 'Synch…')
                    : syncFailed
                      ? (hasCachedData
                          ? (appLang === 'en' ? 'Active · cached' : 'Aktywny · cache')
                          : (appLang === 'en' ? 'Active · snapshot' : 'Aktywny · snapshot'))
                      : syncStats?.lastSync
                        ? (appLang === 'en' ? `Active · synced ${syncStats.lastSync.slice(0, 5)}` : `Aktywny · ${syncStats.lastSync.slice(0, 5)}`)
                        : (appLang === 'en' ? 'Active · GitHub API' : 'Aktywny · GitHub API')}
                </span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* 2.5 Featured Projects & Live Constellation Preview (4 equal columns on desktop) */}
      <section
        id="featured"
        aria-label={appLang === 'en' ? 'Featured Projects and Knowledge Graph' : 'Wyróżnione projekty i graf wiedzy'}
        className="border-b border-theme-border bg-theme-bg0/75 px-4 sm:px-6 md:px-8 py-5 sm:py-6"
      >
        <div className="flex items-center justify-between gap-2 sm:gap-3 mb-3.5">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <Sparkles size={14} className="text-theme-accent shrink-0" />
            <h2 className="text-[11px] sm:text-xs font-mono font-bold uppercase tracking-[0.1em] sm:tracking-[0.2em] text-[var(--text)] truncate">
              {appLang === 'en' ? 'Featured Work' : 'Wyróżnione Projekty'}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => jumpToSection('projects')}
            className="text-[11px] sm:text-xs font-mono text-theme-accent hover:text-[#7dd3fc] inline-flex items-center gap-1 cursor-pointer shrink-0 tracking-normal whitespace-nowrap"
          >
            <span>{appLang === 'en' ? 'All repositories' : 'Wszystkie repozytoria'}</span>
            <ArrowRight size={12} />
          </button>
        </div>

        <div className="flex flex-col gap-3.5 sm:gap-4 lg:grid lg:grid-cols-4 lg:items-stretch">
          {/* 3 Pinned Featured Project Cards (full-bleed mobile snap ~80vw with ~15% peek + soft right fade, 3-col equal height on md+) */}
          <div className="relative md:contents">
            <div
              ref={featuredCarouselRef}
              onScroll={handleFeaturedScroll}
              className="flex items-stretch overflow-x-auto snap-x snap-mandatory [touch-action:pan-x_pan-y] gap-3 pt-2 pb-3.5 -mt-2 -mb-2.5 -mx-4 px-4 scroll-px-4 sm:-mx-6 sm:px-6 sm:scroll-px-6 md:pt-0 md:pb-0 md:mt-0 md:mb-0 md:mx-0 md:px-0 md:scroll-px-0 md:grid md:grid-cols-3 md:items-stretch md:gap-4 md:overflow-visible scrollbar-none lg:contents"
            >
              {featuredRepos.map((repo) => {
                const langColor = getLanguageColor(repo.lang);
                const summary = (appLang === 'en' ? repo.desc : repo.descPl || repo.desc)?.trim();
                const primaryCatKey = (Array.isArray(repo.cat) && repo.cat[0]) || 'other';
                const catSpec = CATEGORIES[primaryCatKey] || CATEGORIES.other;
                const catLabel = appLang === 'en' ? (catSpec.shortLabelEn || catSpec.labelEn) : (catSpec.shortLabelPl || catSpec.labelPl);
                return (
                  <button
                    key={repo.name}
                    type="button"
                    onClick={() => handleSelectRepo(repo)}
                    className="w-[82vw] max-w-[320px] shrink-0 self-stretch md:w-auto md:max-w-none md:min-w-0 snap-start snap-always border border-[var(--border)] hover:border-[#3b82f6]/60 bg-[var(--bg-1)] hover:bg-[var(--bg-2)] p-4 sm:p-5 flex flex-col justify-between text-left transition-[border-color,background-color,box-shadow] duration-150 hover:shadow-[0_12px_28px_-10px_rgba(59,130,246,0.22)] cursor-pointer group min-h-[200px] lg:min-h-0"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-mono font-bold tracking-normal text-[15.5px] sm:text-base text-[var(--text)] group-hover:text-theme-accent transition-colors truncate" translate="no">
                          {repo.name}
                        </span>
                        {!repo.isPrivate && repo.stars > 0 && (
                          <span className="inline-flex items-center gap-1 font-mono text-xs text-amber-400 shrink-0 tabular-nums">
                            <Star size={12} className="fill-amber-400/20" />
                            <span>{repo.stars}</span>
                          </span>
                        )}
                      </div>
                      <p className={`mt-2.5 font-sans tracking-normal text-[14.5px] sm:text-[15px] leading-relaxed line-clamp-3 ${summary ? 'text-[var(--text)]/90' : 'text-[var(--text-dim)]/85'}`}>
                        {summary || (appLang === 'en' ? 'No description yet' : 'Brak opisu')}
                      </p>
                    </div>

                    <div className="mt-4 pt-2.5 border-t border-[var(--border)] flex flex-col gap-2 w-full">
                      <div className="flex items-center justify-between gap-2 w-full font-mono text-xs text-[var(--text-dim)]">
                        <span className="inline-flex items-center gap-1.5 min-w-0">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: langColor }}
                          />
                          <span className="whitespace-nowrap">{repo.lang || 'Shell'}</span>
                        </span>
                        {repo.createdYear && (
                          <span className="shrink-0 tabular-nums text-[var(--text-dim)]/90">
                            {repo.createdYear}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-2 w-full">
                        <span className="inline-flex items-center px-2 py-0.5 text-xs font-mono uppercase tracking-wider bg-theme-bg2 border border-theme-border text-[var(--text-dim)] group-hover:border-theme-accent/60 group-hover:text-theme-accent transition-colors leading-tight whitespace-nowrap">
                          {catLabel}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono text-xs font-bold uppercase tracking-wider text-theme-accent group-hover:text-[#7dd3fc] shrink-0 whitespace-nowrap">
                          <span>{appLang === 'en' ? 'Open' : 'Otwórz'}</span>
                          <ArrowRight size={13} className="transition-transform group-hover:translate-x-0.5" />
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {featuredRepos.length > 1 && !isFeaturedAtEnd && (
              <div
                aria-hidden="true"
                className="md:hidden pointer-events-none absolute inset-y-0 -right-4 sm:-right-6 w-12 bg-gradient-to-l from-[var(--bg-0)] via-[var(--bg-0)]/75 to-transparent z-10"
              />
            )}
          </div>

          {/* Mobile Carousel Page Dots (44x44 tap targets) + 1/3 Counter */}
          {featuredRepos.length > 1 && (
            <div className="md:hidden flex items-center justify-between min-h-[44px] -my-2">
              <div className="flex items-center" role="tablist" aria-label={appLang === 'en' ? 'Featured project slides' : 'Slajdy wyróżnionych projektów'}>
                {featuredRepos.map((repo, idx) => (
                  <button
                    key={repo.name}
                    type="button"
                    role="tab"
                    aria-selected={activeFeaturedIndex === idx}
                    aria-label={`${idx + 1} / ${featuredRepos.length}: ${repo.name}`}
                    onClick={() => scrollToFeaturedCard(idx)}
                    className="w-11 h-11 -mx-2 flex items-center justify-center cursor-pointer touch-manipulation"
                  >
                    <span
                      className={`block h-1.5 rounded-full transition-all duration-150 ${
                        activeFeaturedIndex === idx
                          ? 'w-5 bg-theme-accent'
                          : 'w-1.5 bg-theme-border-strong'
                      }`}
                    />
                  </button>
                ))}
              </div>
              <span className="font-mono text-[11px] text-[var(--text-dim)] tabular-nums">
                {activeFeaturedIndex + 1}/{featuredRepos.length}
              </span>
            </div>
          )}

          {/* 4th Equal Column on Desktop: Signature Live Constellation Preview */}
          <div className="lg:h-full">
            <ConstellationPreview
              posts={BLOG_POSTS}
              lang={appLang}
              onOpenGalaxy={() => {
                setGalaxyFilterMode('all');
                setIsGalaxyModalOpen(true);
              }}
            />
          </div>
        </div>
      </section>

      {/* 3. Core Workspace Section */}
      <main id="workspace_section" className="workspace-grid flex-grow divide-y md:divide-y-0 md:divide-x divide-[var(--border)] border-b border-[var(--border)] bg-[var(--bg-1)] min-h-0">
        {/* Left Sidebar block - fixed 320px width, sticky scrolling, layout containment */}
        <aside className="sidebar bg-[var(--bg-0)] md:self-stretch">
          <div className="sidebar__sticky">
          <div
            ref={sidebarScrollRef}
            onScroll={updateSidebarScrollFade}
            className="sidebar__inner p-3.5 sm:p-4 md:p-5 flex flex-col gap-3 md:gap-4 sidebar-scroll-safe"
          >
            {/* Main Tabs Navigation */}
            <div className="flex h-11 sm:h-10 border-b border-theme-border font-mono text-xs mb-1 sm:mb-2 box-border shrink-0">
              <button
                type="button"
                id="tab_trigger_projects"
                onClick={() => switchWorkspaceTab('projects')}
                className={`flex-1 h-full flex items-center justify-center gap-2 transition-colors cursor-pointer font-bold uppercase tracking-wider border-b-2 -mb-px ${
                  activeWorkspaceTab === 'projects'
                    ? 'border-theme-accent text-theme-accent'
                    : 'border-transparent text-[var(--text-dim)] hover:text-white'
                }`}
                title={appLang === 'en' ? 'Project Archive' : 'Archiwum projektów'}
              >
                <Folder size={13} className="shrink-0" />
                <span>{appLang === 'en' ? `Repos (${stats.total})` : `Projekty (${stats.total})`}</span>
              </button>
              <button
                type="button"
                id="tab_trigger_blog"
                onClick={() => switchWorkspaceTab('blog')}
                className={`flex-1 h-full flex items-center justify-center gap-2 transition-colors cursor-pointer font-bold uppercase tracking-wider border-b-2 -mb-px ${
                  activeWorkspaceTab === 'blog'
                    ? 'border-theme-accent text-theme-accent'
                    : 'border-transparent text-[var(--text-dim)] hover:text-white'
                }`}
                title={appLang === 'en' ? 'Blog Posts Journal' : 'Wpisy na blogu'}
              >
                <FileText size={13} className="shrink-0" />
                <span>{appLang === 'en' ? `Blog (${BLOG_POSTS.length})` : `Blog (${BLOG_POSTS.length})`}</span>
              </button>
            </div>

            {/* Mobile-only Single Clean Filter Bar -> opens Bottom Sheet */}
            <button
              type="button"
              id="toggle_mobile_sidebar_btn"
              onClick={() => setIsMobileSidebarOpen(true)}
              className="md:hidden w-full h-11 px-3.5 bg-[var(--bg-1)] border border-[var(--border)] hover:border-theme-accent/60 text-[var(--text)] font-mono text-xs font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer rounded-none"
            >
              <div className="flex items-center gap-2 min-w-0 truncate">
                <SlidersHorizontal size={14} className="text-theme-accent shrink-0" />
                <span className="truncate uppercase tracking-wider">
                  {activeWorkspaceTab === 'projects'
                    ? (appLang === 'en' ? 'Filter Categories' : 'Filtruj Kategorie')
                    : (appLang === 'en' ? 'Blog Tags' : 'Tagi Wpisów')}
                </span>
                {activeWorkspaceTab === 'projects' && selectedCategory !== 'all' && (
                  <span className="text-theme-accent font-bold shrink-0">
                    (1 {appLang === 'en' ? 'active' : 'aktywny'})
                  </span>
                )}
                {activeWorkspaceTab === 'blog' && selectedBlogTag !== 'all' && (
                  <span className="text-theme-accent font-bold shrink-0">
                    (1 {appLang === 'en' ? 'active' : 'aktywny'})
                  </span>
                )}
              </div>
              <ChevronDown size={15} className="shrink-0 text-[var(--text-dim)]" />
            </button>

            {/* Sidebar Content Body - Always visible on tablet/desktop without stretching empty voids */}
            <div className="sidebar__nav-stage hidden md:flex md:flex-col md:shrink-0 md:gap-4">

            {activeWorkspaceTab === 'projects' ? (() => {
              const activeCategories = sortedCategories.filter(
                (catSpec) => (categoryCounts[catSpec.key] || 0) > 0 || selectedCategory === catSpec.key
              );
              const emptyCategories = sortedCategories.filter(
                (catSpec) => (categoryCounts[catSpec.key] || 0) === 0 && selectedCategory !== catSpec.key
              );

              const handleCategoryNavKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
                if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
                const buttons = Array.from(
                  e.currentTarget.querySelectorAll<HTMLButtonElement>('button[data-cat-item="1"]')
                );
                if (buttons.length === 0) return;
                const currIdx = buttons.indexOf(document.activeElement as HTMLButtonElement);
                let nextIdx = currIdx;
                if (e.key === 'ArrowDown') {
                  nextIdx = currIdx < 0 ? 0 : (currIdx + 1) % buttons.length;
                } else if (e.key === 'ArrowUp') {
                  nextIdx = currIdx <= 0 ? buttons.length - 1 : currIdx - 1;
                } else if (e.key === 'Home') {
                  nextIdx = 0;
                } else if (e.key === 'End') {
                  nextIdx = buttons.length - 1;
                }
                e.preventDefault();
                buttons[nextIdx]?.focus();
              };

              return (
                <div key="sidebar-nav-projects" className="sidebar__nav-panel space-y-2 shrink-0">
                  <h2 className="text-[11px] uppercase tracking-[0.22em] text-[var(--text-dim)] font-mono font-bold px-2">
                    {appLang === 'en' ? 'Categories' : 'Kategorie'}
                  </h2>
                  <nav
                    translate="no"
                    aria-label={appLang === 'en' ? 'Project categories' : 'Kategorie projektów'}
                    onKeyDown={handleCategoryNavKeyDown}
                    className="flex flex-col gap-0.5 text-[14px] font-sans font-medium notranslate"
                  >
                    <button
                      type="button"
                      id="category_nav_all"
                      data-cat-item="1"
                      onClick={() => setSelectedCategory('all')}
                      className={`w-full flex items-center justify-between gap-2 pl-3 pr-2.5 py-2 text-left transition-colors cursor-pointer rounded-none border-l-2 ${
                        selectedCategory === 'all'
                          ? 'bg-theme-accent/[0.08] border-theme-accent text-theme-accent font-semibold'
                          : 'border-transparent text-[var(--text)] hover:bg-theme-bg2 hover:text-white'
                      }`}
                    >
                      <span className="truncate leading-snug">{appLang === 'en' ? 'All projects' : 'Wszystkie'}</span>
                      <span className={`ml-auto text-xs font-mono font-semibold tabular-nums shrink-0 ${selectedCategory === 'all' ? 'text-theme-accent' : 'text-[var(--text-dim)]'}`}>
                        {categoryCounts.all || 0}
                      </span>
                    </button>

                    {activeCategories.map((catSpec) => {
                      const label = appLang === 'en' ? catSpec.labelEn : catSpec.labelPl;
                      const count = categoryCounts[catSpec.key] || 0;
                      const isSelected = selectedCategory === catSpec.key;
                      return (
                        <button
                          key={catSpec.key}
                          type="button"
                          id={`category_nav_${catSpec.key}`}
                          data-cat-item="1"
                          onClick={() => setSelectedCategory(catSpec.key)}
                          className={`w-full flex items-center justify-between gap-2 pl-3 pr-2.5 py-2 text-left transition-colors cursor-pointer rounded-none border-l-2 ${
                            isSelected
                              ? 'bg-theme-accent/[0.08] border-theme-accent text-theme-accent font-semibold'
                              : 'border-transparent text-[var(--text)] hover:bg-theme-bg2 hover:text-white'
                          }`}
                        >
                          <span className="line-clamp-2 leading-snug break-words">{label}</span>
                          <span className={`ml-auto text-xs font-mono font-semibold tabular-nums shrink-0 ${isSelected ? 'text-theme-accent' : 'text-[var(--text-dim)]'}`}>
                            {count}
                          </span>
                        </button>
                      );
                    })}

                    {emptyCategories.length > 0 && (
                      <div className="pt-1.5 mt-1 border-t border-theme-border/60">
                        <button
                          type="button"
                          onClick={() => setShowEmptyCategories((prev) => !prev)}
                          aria-expanded={showEmptyCategories}
                          className="w-full flex items-center justify-between gap-2 pl-3 pr-2.5 py-1.5 text-left text-xs font-sans font-medium text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer transition-colors"
                        >
                          <span>
                            {showEmptyCategories
                              ? (appLang === 'en' ? `Hide empty (${emptyCategories.length})` : `Ukryj puste (${emptyCategories.length})`)
                              : (appLang === 'en' ? `Show empty categories (${emptyCategories.length})` : `Pokaż puste kategorie (${emptyCategories.length})`)}
                          </span>
                          <ChevronDown size={13} className={`shrink-0 transition-transform ${showEmptyCategories ? 'rotate-180' : ''}`} />
                        </button>

                        {showEmptyCategories && (
                          <div className="mt-0.5 space-y-0.5">
                            {emptyCategories.map((catSpec) => {
                              const label = appLang === 'en' ? catSpec.labelEn : catSpec.labelPl;
                              return (
                                <button
                                  key={catSpec.key}
                                  type="button"
                                  id={`category_nav_${catSpec.key}`}
                                  data-cat-item="1"
                                  aria-disabled="true"
                                  onClick={() => setSelectedCategory(catSpec.key)}
                                  className="w-full flex items-center justify-between gap-2 pl-3 pr-2.5 py-1.5 text-left text-[var(--text-dim)] opacity-45 hover:opacity-75 hover:bg-theme-bg2/60 cursor-pointer rounded-none border-l-2 border-transparent transition-all"
                                >
                                  <span className="line-clamp-2 leading-snug break-words">{label}</span>
                                  <span className="ml-auto text-xs font-mono font-semibold tabular-nums shrink-0 text-[var(--text-dim)]">
                                    0
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </nav>
                  {multiCategoryRepoCount > 0 && (
                    <p className="px-2 pt-1 text-[11.5px] leading-snug text-[var(--text-dim)] font-sans">
                      {appLang === 'en'
                        ? `${multiCategoryRepoCount} ${multiCategoryRepoCount === 1 ? 'repo appears' : 'repos appear'} in 2 categories (${categoryCounts.all || 0} unique total).`
                        : `${multiCategoryRepoCount} ${multiCategoryRepoCount === 1 ? 'projekt jest' : 'projekty są'} w 2 kategoriach (${categoryCounts.all || 0} unikalnych).`}
                    </p>
                  )}
                </div>
              );
            })() : (
              <div key="sidebar-nav-blog" className="sidebar__nav-panel space-y-2.5 shrink-0">
                {/* Desktop (>=1100px) static heading + clear pill */}
                <div className="hidden min-[1100px]:flex items-center justify-between gap-2 px-1">
                  <h2 className="text-[11px] uppercase tracking-[0.22em] text-[var(--text-dim)] font-mono font-bold">
                    {appLang === 'en' ? 'Blog Tags' : 'Tagi wpisów'}
                  </h2>
                  <span className="text-[11px] font-mono text-[var(--text-dim)] tabular-nums">
                    {blogTagCounts.length}
                  </span>
                </div>

                {/* Tablet (600..1099px) collapsible Tags toggle */}
                <button
                  type="button"
                  id="blog_tags_collapse_btn"
                  aria-expanded={!isBlogTagsCollapsed}
                  aria-controls="blog_sidebar_tag_cloud"
                  onClick={() => setIsBlogTagsCollapsed(v => !v)}
                  className="flex min-[1100px]:hidden w-full min-h-[40px] items-center justify-between gap-2 px-2.5 py-2 rounded-[6px] bg-theme-bg2 border border-theme-border hover:border-theme-border-strong text-[var(--text)] font-mono text-xs cursor-pointer transition-colors"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Tag size={13} className="text-theme-accent shrink-0" aria-hidden="true" />
                    <span className="uppercase tracking-[0.14em] font-bold text-[11px]">
                      {appLang === 'en' ? 'Tags' : 'Tagi'}
                    </span>
                    <span className="text-[11px] text-[var(--text-dim)] tabular-nums">
                      ({blogTagCounts.length})
                    </span>
                    {selectedBlogTag !== 'all' && (
                      <span className="text-[11px] text-theme-accent font-semibold truncate">
                        · #{selectedBlogTag}
                      </span>
                    )}
                  </span>
                  <ChevronDown
                    size={14}
                    aria-hidden="true"
                    className={`shrink-0 text-[var(--text-dim)] transition-transform duration-150 ${isBlogTagsCollapsed ? '' : 'rotate-180'}`}
                  />
                </button>

                <div
                  id="blog_sidebar_tag_cloud"
                  className={`${isBlogTagsCollapsed ? 'hidden min-[1100px]:block' : 'block'} space-y-2.5`}
                >
                  <div translate="no" className="tag-cloud notranslate">
                    {(showAllBlogTags
                      ? blogTagCounts
                      : (() => {
                          const top = blogTagCounts.slice(0, 8);
                          if (selectedBlogTag !== 'all' && !top.some(t => t.tag === selectedBlogTag)) {
                            const activeItem = blogTagCounts.find(t => t.tag === selectedBlogTag);
                            return activeItem ? [...top, activeItem] : top;
                          }
                          return top;
                        })()
                    ).map(({ tag, count }) => {
                      const isSelected = selectedBlogTag === tag;
                      return (
                        <button
                          key={tag}
                          type="button"
                          id={`blog_tag_nav_${tag}`}
                          aria-pressed={isSelected}
                          onClick={() => setSelectedBlogTag(isSelected ? 'all' : tag)}
                          className="tag-chip"
                        >
                          <span>#{tag}</span>
                          <span className="tag-chip__count">{count}</span>
                        </button>
                      );
                    })}

                    {selectedBlogTag !== 'all' && (
                      <button
                        type="button"
                        id="blog_tag_clear_chip"
                        onClick={() => setSelectedBlogTag('all')}
                        className="tag-chip text-[var(--text-dim)] hover:text-[var(--text)]"
                      >
                        <X size={12} aria-hidden="true" />
                        <span>{appLang === 'en' ? 'Clear' : 'Wyczyść'}</span>
                      </button>
                    )}
                  </div>

                  {blogTagCounts.length > 8 && (
                    <button
                      type="button"
                      id="blog_tags_show_all_btn"
                      aria-expanded={showAllBlogTags}
                      onClick={() => setShowAllBlogTags(v => !v)}
                      className="text-[11px] font-mono font-semibold text-theme-accent hover:text-[var(--text)] transition-colors cursor-pointer px-1 py-0.5"
                    >
                      {showAllBlogTags
                        ? (appLang === 'en' ? 'Show fewer tags' : 'Pokaż mniej tagów')
                        : (appLang === 'en' ? `Show all (${blogTagCounts.length})` : `Pokaż wszystkie (${blogTagCounts.length})`)}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="hidden md:block pt-1 shrink-0">
          {activeWorkspaceTab === 'projects' ? (
            <div key="sidebar-stats-projects" className="sidebar__nav-panel bg-theme-bg1 p-3.5 md:p-4 border border-theme-border rounded-[8px] space-y-3 overflow-hidden box-border">
              {/* Header with Title and Collapsible Toggle */}
              <button
                type="button"
                id="sidebar_dev_stats_toggle_btn"
                aria-expanded={!isSidebarStatsCollapsed}
                aria-controls="sidebar_dev_stats_body"
                onClick={() => setIsSidebarStatsCollapsed((prev) => !prev)}
                className={`w-full flex items-center justify-between gap-2 min-w-0 text-left cursor-pointer rounded-[6px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent ${!isSidebarStatsCollapsed ? 'border-b border-theme-border pb-2.5' : ''}`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <h2 className="text-[13px] font-bold font-sans text-[var(--text)] truncate">
                    {appLang === 'en' ? 'Developer stats' : 'Statystyki twórcy'}
                  </h2>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[11px] font-mono text-[var(--text-dim)]">
                    @tomekdot
                  </span>
                  <ChevronDown
                    size={14}
                    aria-hidden="true"
                    className={`text-[var(--text-dim)] transition-transform duration-150 ${isSidebarStatsCollapsed ? '' : 'rotate-180'}`}
                  />
                </div>
              </button>

              {!isSidebarStatsCollapsed && (
              <div id="sidebar_dev_stats_body" className="space-y-3">

              <div translate="no" className="grid grid-cols-2 gap-2 notranslate">
                {/* Total Repos */}
                <button
                  type="button"
                  id="filter_all_sidebar_tile"
                  onClick={() => setSelectedCategory('all')}
                  aria-pressed={selectedCategory === 'all'}
                  className={`p-3 rounded-[8px] border transition-colors text-left flex flex-col justify-between group cursor-pointer overflow-hidden min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent ${
                    selectedCategory === 'all'
                      ? 'bg-theme-accent/[0.08] border-theme-accent/60'
                      : 'bg-theme-bg2 hover:bg-theme-bg3 border-theme-border hover:border-theme-border-strong'
                  }`}
                  title={appLang === 'en' ? 'Show all repositories' : 'Pokaż wszystkie repozytoria'}
                >
                  <div className="flex items-center justify-between w-full gap-1">
                    <span className="text-[11px] font-medium text-[var(--text-dim)] group-hover:text-[var(--text)] truncate">
                      {appLang === 'en' ? 'Repos' : 'Repozytoria'}
                    </span>
                    <Layers size={12} className="text-[var(--text-dim)] group-hover:text-[var(--text)] shrink-0" aria-hidden="true" />
                  </div>
                  <div className="mt-1.5">
                    <span className="text-2xl font-bold font-mono text-[var(--text)] leading-tight block whitespace-nowrap tabular-nums">
                      <AnimatedNumber value={stats.total} />
                    </span>
                    <span className="text-[11px] text-[var(--text-dim)] block mt-0.5 leading-snug">
                      {appLang === 'en' ? 'Indexed' : 'Wszystkie'}
                    </span>
                  </div>
                </button>

                {/* Plugins */}
                <button
                  type="button"
                  id="filter_plugins_sidebar_tile"
                  onClick={() => setSelectedCategory(selectedCategory === 'plugins' ? 'all' : 'plugins')}
                  aria-pressed={selectedCategory === 'plugins'}
                  className={`p-3 rounded-[8px] border transition-colors text-left flex flex-col justify-between group cursor-pointer overflow-hidden min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent ${
                    selectedCategory === 'plugins'
                      ? 'bg-theme-accent/[0.1] border-theme-accent'
                      : 'bg-theme-bg2 hover:bg-theme-bg3 border-theme-border hover:border-theme-border-strong'
                  }`}
                  title={appLang === 'en' ? `Show all ${stats.totalPlugins} Trackmania Plugins (PyPlanet & Openplanet)` : `Pokaż wszystkie ${stats.totalPlugins} wtyczki (PyPlanet & Openplanet)`}
                >
                  <div className="flex items-center justify-between w-full gap-1">
                    <span className="text-[11px] font-medium text-[var(--text-dim)] group-hover:text-[var(--text)] truncate">
                      {appLang === 'en' ? 'Plugins' : 'Wtyczki'}
                    </span>
                    <Gamepad2 size={12} className="text-theme-accent shrink-0" aria-hidden="true" />
                  </div>
                  <div className="mt-1.5">
                    <span className="text-2xl font-bold font-mono text-theme-accent leading-tight block whitespace-nowrap tabular-nums">
                      <AnimatedNumber value={stats.totalPlugins} />
                    </span>
                    <span className="text-[11px] text-[var(--text-dim)] font-mono block mt-0.5 leading-snug">
                      {stats.pyplanet} PyP · {stats.openplanet} OP
                    </span>
                  </div>
                </button>

                {/* AI Agents */}
                <button
                  type="button"
                  id="filter_ai_sidebar_tile"
                  onClick={() => setSelectedCategory(selectedCategory === 'ai' ? 'all' : 'ai')}
                  aria-pressed={selectedCategory === 'ai'}
                  className={`p-3 rounded-[8px] border transition-colors text-left flex flex-col justify-between group cursor-pointer overflow-hidden min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent ${
                    selectedCategory === 'ai'
                      ? 'bg-[#c084fc]/[0.12] border-[#c084fc]'
                      : 'bg-theme-bg2 hover:bg-theme-bg3 border-theme-border hover:border-theme-border-strong'
                  }`}
                  title={appLang === 'en' ? 'Filter AI & Autonomous Agents' : 'Pokaż Agentów AI'}
                >
                  <div className="flex items-center justify-between w-full gap-1">
                    <span className="text-[11px] font-medium text-[var(--text-dim)] group-hover:text-[var(--text)] truncate">
                      {appLang === 'en' ? 'AI Agents' : 'Agenci AI'}
                    </span>
                    <Bot size={12} className="text-[#c084fc] shrink-0" aria-hidden="true" />
                  </div>
                  <div className="mt-1.5">
                    <span className="text-2xl font-bold font-mono text-[#c084fc] leading-tight block whitespace-nowrap tabular-nums">
                      <AnimatedNumber value={stats.ai} />
                    </span>
                    <span className="text-[11px] text-[var(--text-dim)] block mt-0.5 leading-snug">
                      {appLang === 'en' ? 'Autonomous' : 'Autonomiczne'}
                    </span>
                  </div>
                </button>

                {/* Forked Repositories */}
                <button
                  type="button"
                  id="filter_forks_sidebar_tile"
                  onClick={() => setSelectedCategory(selectedCategory === 'forked' ? 'all' : 'forked')}
                  aria-pressed={selectedCategory === 'forked'}
                  className={`p-3 rounded-[8px] border transition-colors text-left flex flex-col justify-between group cursor-pointer overflow-hidden min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent ${
                    selectedCategory === 'forked'
                      ? 'bg-[#93c5fd]/[0.12] border-[#93c5fd]'
                      : 'bg-theme-bg2 hover:bg-theme-bg3 border-theme-border hover:border-theme-border-strong'
                  }`}
                  title={appLang === 'en' ? `Show all ${stats.forked} Forked Repositories` : `Pokaż wszystkie ${stats.forked} sforkowane repozytoria`}
                >
                  <div className="flex items-center justify-between w-full gap-1">
                    <span className="text-[11px] font-medium text-[var(--text-dim)] group-hover:text-[var(--text)] truncate">
                      {appLang === 'en' ? 'Forked' : 'Forki'}
                    </span>
                    <GitFork size={12} className="text-[#93c5fd] shrink-0" aria-hidden="true" />
                  </div>
                  <div className="mt-1.5">
                    <span className="text-2xl font-bold font-mono text-[#93c5fd] leading-tight block whitespace-nowrap tabular-nums">
                      <AnimatedNumber value={stats.forked} />
                    </span>
                    <span className="text-[11px] text-[var(--text-dim)] block mt-0.5 leading-snug">
                      {appLang === 'en' ? 'Forks' : 'Sforkowane'}
                    </span>
                  </div>
                </button>
              </div>

              {/* Latest Update Card */}
              {stats.latestUpdated && (
                <button
                  type="button"
                  onClick={() => stats.latestUpdated && handleSelectRepo(stats.latestUpdated)}
                  className="w-full p-3 rounded-[8px] bg-theme-bg2 hover:bg-theme-bg3 border border-theme-border hover:border-theme-accent/60 transition-colors cursor-pointer space-y-1 text-left group overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent"
                >
                  <div className="flex items-center justify-between text-[11px] font-medium gap-2">
                    <span className="flex items-center gap-1.5 text-[var(--text-dim)] truncate">
                      <GitCommit size={12} className="text-theme-accent shrink-0" aria-hidden="true" />
                      <span className="truncate">{appLang === 'en' ? 'Latest update' : 'Ostatnia zmiana'}</span>
                    </span>
                    {formatDisplayDate(stats.latestUpdated.pushedAt, appLang) && (
                      <span className="text-[var(--text-dim)] font-mono text-[11px] shrink-0 tabular-nums">
                        {formatDisplayDate(stats.latestUpdated.pushedAt, appLang)}
                      </span>
                    )}
                  </div>
                  <p className="text-[13px] font-semibold font-mono text-[var(--text)] group-hover:text-theme-accent transition-colors truncate">
                    {stats.latestUpdated.name}
                  </p>
                  <p className="text-[12px] text-[var(--text-dim)] font-sans line-clamp-1">
                    {appLang === 'en' ? stats.latestUpdated.desc : (stats.latestUpdated.descPl || stats.latestUpdated.desc)}
                  </p>
                </button>
              )}

              {/* Secondary Action Button */}
              <button
                type="button"
                id="open_dev_stats_modal_sidebar_btn"
                onClick={() => setIsStatsModalOpen(true)}
                className="w-full min-h-[44px] px-3 rounded-[8px] bg-theme-bg2 hover:bg-theme-bg3 border border-theme-border hover:border-theme-accent text-[var(--text)] hover:text-theme-accent font-sans font-semibold text-[13px] transition-colors cursor-pointer flex items-center justify-center gap-2 group overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent"
              >
                <span>{appLang === 'en' ? 'Full stats & logs' : 'Pełne statystyki'}</span>
                <ArrowRight size={14} className="text-[var(--text-dim)] group-hover:text-theme-accent group-hover:translate-x-0.5 transition-all shrink-0" aria-hidden="true" />
              </button>
              </div>
              )}
            </div>
          ) : (
            <div key="sidebar-stats-blog" className="sidebar__nav-panel bg-theme-bg1 p-3.5 md:p-4 border border-theme-border rounded-[8px] space-y-3 overflow-hidden box-border flex flex-col">
              <button
                type="button"
                id="sidebar_journal_stats_toggle_btn"
                aria-expanded={!isSidebarStatsCollapsed}
                aria-controls="sidebar_journal_stats_body"
                onClick={() => setIsSidebarStatsCollapsed((prev) => !prev)}
                className={`w-full flex items-center justify-between gap-2 min-w-0 text-left cursor-pointer rounded-[6px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent ${!isSidebarStatsCollapsed ? 'border-b border-theme-border pb-2.5' : ''}`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <h2 className="text-[13px] font-bold font-sans text-[var(--text)] truncate">
                    {appLang === 'en' ? 'Journal stats' : 'Statystyki bloga'}
                  </h2>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[11px] font-mono text-[var(--text-dim)]">
                    dev log
                  </span>
                  <ChevronDown
                    size={14}
                    aria-hidden="true"
                    className={`text-[var(--text-dim)] transition-transform duration-150 ${isSidebarStatsCollapsed ? '' : 'rotate-180'}`}
                  />
                </div>
              </button>

              {!isSidebarStatsCollapsed && (
              <div id="sidebar_journal_stats_body" className="space-y-3">

              {/* Primary CTA to Constellation Map */}
              <button
                type="button"
                id="open_galaxy_map_primary_btn"
                onClick={() => {
                  setGalaxyFilterMode('all');
                  setIsGalaxyModalOpen(true);
                }}
                className="btn-primary w-full min-h-[44px] px-3.5 rounded-[8px] border-0 font-sans font-semibold text-[13px] cursor-pointer flex items-center justify-between gap-2 group"
                title={appLang === 'en' ? 'Open constellation map' : 'Otwórz mapę konstelacji'}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Compass size={15} className="shrink-0" aria-hidden="true" />
                  <span className="truncate">{appLang === 'en' ? 'Open constellation map' : 'Otwórz mapę konstelacji'}</span>
                </span>
                <ArrowRight size={14} className="shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </button>

              {/* Posts & Tags Filter Toggle Tiles */}
              <div className="grid grid-cols-2 gap-2">
                <button 
                  type="button"
                  id="journal_posts_filter_tile"
                  aria-pressed={selectedBlogTag === 'all' && blogSearchQuery.trim() === ''}
                  onClick={handleFocusAllBlogPosts}
                  className={`stat-tile journal-stat-tile p-3 rounded-[8px] bg-theme-bg2 hover:bg-theme-bg3 border transition-all duration-150 active:scale-[0.98] flex flex-col justify-between text-left cursor-pointer group overflow-hidden min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent ${
                    selectedBlogTag === 'all' && blogSearchQuery.trim() === ''
                      ? 'border-[#4ade80]/70 bg-[#4ade80]/[0.08]'
                      : 'border-theme-border hover:border-theme-border-strong'
                  } ${
                    isBlogStreamPulsing ? 'journal-stat-tile--confirm' : ''
                  }`}
                  title={appLang === 'en' ? 'Show & highlight all journal posts' : 'Pokaż i podświetl wszystkie wpisy'}
                >
                  <div className="flex items-center justify-between w-full gap-1">
                    <span className="text-[11px] font-medium text-[var(--text-dim)] group-hover:text-[var(--text)] transition-colors truncate">
                      {appLang === 'en' ? 'Posts' : 'Wpisy'}
                    </span>
                    <BookOpen size={12} className="text-[#4ade80] shrink-0" aria-hidden="true" />
                  </div>
                  <span className="text-2xl font-bold font-mono text-[#4ade80] leading-tight tabular-nums mt-1.5 block">
                    <AnimatedNumber value={BLOG_POSTS.length} />
                  </span>
                </button>

                <button 
                  type="button"
                  id="journal_tags_filter_tile"
                  aria-pressed={showAllBlogTags || selectedBlogTag !== 'all'}
                  onClick={() => {
                    setIsBlogTagsCollapsed(false);
                    setShowAllBlogTags((v) => !v);
                  }}
                  className={`stat-tile journal-stat-tile p-3 rounded-[8px] bg-theme-bg2 hover:bg-theme-bg3 border transition-all duration-150 active:scale-[0.98] flex flex-col justify-between text-left cursor-pointer group overflow-hidden min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent ${
                    showAllBlogTags || selectedBlogTag !== 'all'
                      ? 'border-[#a78bfa]/70 bg-[#a78bfa]/[0.1]'
                      : 'border-theme-border hover:border-theme-border-strong'
                  }`}
                  title={appLang === 'en' ? 'Toggle all blog tags' : 'Rozwiń wszystkie tagi bloga'}
                >
                  <div className="flex items-center justify-between w-full gap-1">
                    <span className="text-[11px] font-medium text-[var(--text-dim)] group-hover:text-[var(--text)] transition-colors truncate">
                      {appLang === 'en' ? 'Tags' : 'Tagi'}
                    </span>
                    <Tag size={12} className="text-[#a78bfa] shrink-0" aria-hidden="true" />
                  </div>
                  <span className="text-2xl font-bold font-mono text-[#a78bfa] leading-tight tabular-nums mt-1.5 block">
                    <AnimatedNumber value={allBlogTags.length} />
                  </span>
                </button>
              </div>

              {/* Secondary Outlined Action Button */}
              <button
                type="button"
                id="open_blog_stats_modal_sidebar_btn"
                onClick={() => {
                  setBlogStatsInitialPrompt(null);
                  setBlogStatsOpenKey(k => k + 1);
                  setIsBlogStatsModalOpen(true);
                }}
                className="w-full min-h-[44px] px-3 rounded-[8px] bg-theme-bg2 hover:bg-theme-bg3 border border-theme-border hover:border-theme-accent text-[var(--text)] hover:text-theme-accent font-sans font-semibold text-[13px] transition-colors cursor-pointer flex items-center justify-center gap-2 group overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent"
              >
                <span>{appLang === 'en' ? 'Blog stats & AI' : 'Statystyki bloga i AI'}</span>
                <ArrowRight size={14} className="text-[var(--text-dim)] group-hover:text-theme-accent group-hover:translate-x-0.5 transition-all shrink-0" aria-hidden="true" />
              </button>
              </div>
              )}
            </div>
          )}
          </div>
          </div>

          <div
            className="hidden md:block sidebar-scroll-fade"
            style={{ opacity: sidebarCanScrollDown ? 1 : 0 }}
            aria-hidden="true"
          />
          </div>
        </aside>

        {/* Right workspace section block */}
        <section ref={mainListRef} className="main-list p-3.5 sm:p-4 md:p-5 lg:p-6 pb-20 sm:pb-24 bg-editorial-bg min-w-0 w-full">
          {activeWorkspaceTab === 'projects' ? (
            <div className="main-content flex flex-col gap-4">
              {/* Header controls, year filter, language spectrum, and active filters container */}
              <div className="space-y-4">
                {/* Main workspace control toolbar */}
                <div className="space-y-2.5">
                  <div className="flex flex-col lg:flex-row gap-2.5 justify-between items-stretch lg:items-center">
                  {/* Search Input */}
                  <div className="relative flex-1 min-w-0">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-editorial-muted shrink-0 pointer-events-none" size={14} />
                    <input
                      type="text"
                      id="repos_search_input"
                      placeholder={appLang === 'en' ? 'Search projects by name, language or topic' : 'Szukaj projektów po nazwie, języku lub temacie'}
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full h-10 bg-editorial-sidebar-bg border border-editorial-border focus:border-editorial-accent focus:ring-0 rounded-none pl-10 pr-10 py-2 text-sm outline-none text-white placeholder:text-[var(--text-dim)]/75 transition-all font-sans box-border"
                    />
                    {searchQuery ? (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label={appLang === 'en' ? 'Clear search' : 'Wyczyść wyszukiwanie'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 flex items-center justify-center text-editorial-muted hover:text-white cursor-pointer"
                        title={appLang === 'en' ? 'Clear search' : 'Wyczyść wyszukiwanie'}
                      >
                        <X size={14} />
                      </button>
                    ) : (
                      <kbd
                        aria-hidden="true"
                        className="hidden sm:inline-flex items-center justify-center absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 text-[11px] font-mono text-[var(--text-dim)] bg-theme-bg2 border border-theme-border rounded-[4px] pointer-events-none"
                      >
                        /
                      </kbd>
                    )}
                  </div>

                  {/* Layout Buttons (Grouped / Grid / Compact) */}
                  <div className="bg-theme-bg2/60 p-1 rounded-none border border-theme-border flex items-center gap-1 text-xs font-mono shrink-0 w-full lg:w-[280px] h-10 box-border">
                    <button
                      type="button"
                      id="layout_btn_grouped"
                      onClick={() => setViewLayout('grouped')}
                      className={`flex-1 h-full flex items-center justify-center px-2 sm:px-3 transition-all cursor-pointer uppercase text-[11px] sm:text-xs tracking-wider
                        ${viewLayout === 'grouped' 
                          ? 'bg-theme-bg1 text-theme-accent font-bold border border-theme-accent/50' 
                          : 'border border-transparent text-[var(--text-dim)] hover:text-white'}`}
                    >
                      {appLang === 'en' ? 'Grouped' : 'Grupuj'}
                    </button>
                    <button
                      type="button"
                      id="layout_btn_grid"
                      onClick={() => setViewLayout('grid')}
                      className={`flex-1 h-full flex items-center justify-center px-2 sm:px-3 transition-all cursor-pointer uppercase text-[11px] sm:text-xs tracking-wider
                        ${viewLayout === 'grid' 
                          ? 'bg-theme-bg1 text-theme-accent font-bold border border-theme-accent/50' 
                          : 'border border-transparent text-[var(--text-dim)] hover:text-white'}`}
                    >
                      {appLang === 'en' ? 'Grid' : 'Siatka'}
                    </button>
                    <button
                      type="button"
                      id="layout_btn_compact"
                      onClick={() => setViewLayout('compact')}
                      className={`flex-1 h-full flex items-center justify-center px-2 sm:px-3 transition-all cursor-pointer uppercase text-[11px] sm:text-xs tracking-wider
                        ${viewLayout === 'compact' 
                          ? 'bg-theme-bg1 text-theme-accent font-bold border border-theme-accent/50' 
                          : 'border border-transparent text-[var(--text-dim)] hover:text-white'}`}
                    >
                      {appLang === 'en' ? 'Compact' : 'Kompakt'}
                    </button>
                  </div>
                </div>

                {/* Filters sub-row: uniform 40px height, consistent border & radius, gap 8px */}
                <div className="@container">
                  <div className="flex flex-col @2xl:flex-row @2xl:items-center @2xl:justify-between gap-2 text-xs font-mono">
                    <div className="grid grid-cols-2 @lg:flex @lg:flex-nowrap @lg:items-center gap-2 w-full @2xl:w-auto min-w-0">
                      {/* Private Visibility Toggle Button (ONLY visible when authenticated with GitHub PAT) */}
                      {hasGithubToken && (
                        <button
                          type="button"
                          id="toggle_hide_private_btn"
                          onClick={() => setHidePrivate(!hidePrivate)}
                          className={`h-10 flex items-center justify-center gap-1.5 px-2.5 @xl:px-3 border transition-all cursor-pointer text-[11px] desk:text-xs uppercase tracking-wider rounded-none shrink-0 min-w-0 group ${
                            !hidePrivate 
                              ? 'border-theme-accent/70 bg-theme-accent/10 text-theme-accent font-bold' 
                              : 'border-theme-border hover:border-theme-accent/50 bg-theme-bg2 text-[var(--text-dim)] hover:text-white'
                          }`}
                          title={appLang === 'en' ? 'Toggle visibility of private repositories' : 'Przełącz widoczność prywatnych repozytoriów'}
                        >
                          {!hidePrivate ? (
                            <Eye size={12} className="text-theme-accent shrink-0" />
                          ) : (
                            <EyeOff size={12} className="text-[var(--text-dim)] group-hover:text-white shrink-0" />
                          )}
                          <span className="truncate">
                            {!hidePrivate 
                              ? (appLang === 'en' ? 'PRIVATE: SHOWN' : 'PRYWATNE: JAWNE') 
                              : (appLang === 'en' ? 'PRIVATE: HIDDEN' : 'PRYWATNE: UKRYTE')}
                          </span>
                        </button>
                      )}

                      {/* Year Range Filter Toggle Button */}
                      <button
                        type="button"
                        id="toggle_year_filter_drawer_btn"
                        onClick={() => setIsYearFilterOpen(!isYearFilterOpen)}
                        className={`h-10 flex items-center justify-center gap-1.5 px-2.5 @xl:px-3 border transition-colors cursor-pointer text-[11px] desk:text-xs uppercase tracking-wider rounded-none shrink-0 min-w-0 group ${
                          !isFullYearRange
                            ? 'border-theme-accent bg-theme-accent/[0.08] text-theme-accent font-bold'
                            : isYearFilterOpen
                              ? 'border-theme-accent/60 bg-theme-bg1 text-theme-accent'
                              : 'border-theme-border bg-theme-bg2 hover:border-theme-accent/50 text-[var(--text-dim)] hover:text-white'
                        }`}
                        title={appLang === 'en' ? (isYearFilterOpen ? 'Collapse creation year slider' : 'Open creation year range slider filter') : (isYearFilterOpen ? 'Zwiń suwak rocznika' : 'Otwórz filtr suwaka rocznika projektu')}
                      >
                        <Calendar size={12} className={!isFullYearRange ? 'text-theme-accent shrink-0' : 'text-[var(--text-dim)] group-hover:text-white shrink-0'} />
                        <span className="truncate">
                          {appLang === 'en' ? 'Year' : 'Rok'}: {selectedYearRange[0] === selectedYearRange[1] ? selectedYearRange[0] : `${selectedYearRange[0]}–${selectedYearRange[1]}`}
                        </span>
                        {!isFullYearRange && (
                          <span className="w-1.5 h-1.5 rounded-full bg-theme-accent ml-0.5 shrink-0" />
                        )}
                        <ChevronDown size={11} className={`transition-transform duration-200 shrink-0 ${isYearFilterOpen ? 'rotate-180 text-theme-accent' : 'text-[var(--text-dim)] group-hover:text-white'}`} />
                      </button>

                      {/* Language Droplist */}
                      <div className="relative flex items-center min-w-0 h-10">
                        <label htmlFor="language_filter_select" className="sr-only">
                          {appLang === 'en' ? 'Filter repositories by language' : 'Filtruj repozytoria według języka'}
                        </label>
                        <select
                          id="language_filter_select"
                          value={filterLang}
                          onChange={(e) => setFilterLang(e.target.value)}
                          aria-label={appLang === 'en' ? 'Filter repositories by programming language' : 'Filtruj repozytoria według języka programowania'}
                          translate="no"
                          className="w-full @lg:w-auto h-10 bg-theme-bg2 border border-theme-border text-xs text-[var(--text)] font-sans px-2.5 @xl:px-3 pr-7 @xl:pr-8 rounded-none focus:border-theme-accent focus:outline-none transition-colors notranslate appearance-none cursor-pointer truncate"
                        >
                          <option value="all">{appLang === 'en' ? 'Language: All' : 'Język: Wszystkie'}</option>
                          {allLanguages.map(l => (
                            <option key={l} value={l}>
                              {l === 'Shell/Other' 
                                ? (appLang === 'en' ? 'Language: Shell / Other' : 'Język: Shell / Inne') 
                                : l}
                            </option>
                          ))}
                        </select>
                        <div className="absolute inset-y-0 right-0 flex items-center pr-2 pointer-events-none text-[var(--text-dim)]">
                          <ChevronDown size={11} />
                        </div>
                      </div>

                      {/* Sorting selection dropdown */}
                      <div className="relative flex items-center min-w-0 h-10">
                        <label htmlFor="sort_filter_select" className="sr-only">
                          {appLang === 'en' ? 'Sort repositories' : 'Sortuj repozytoria'}
                        </label>
                        <select
                          id="sort_filter_select"
                          value={sortBy}
                          onChange={(e) => setSortBy(e.target.value as any)}
                          aria-label={appLang === 'en' ? 'Sort repositories' : 'Sortuj repozytoria'}
                          className="w-full @lg:w-auto h-10 bg-theme-bg2 border border-theme-border text-xs text-[var(--text)] font-sans px-2.5 @xl:px-3 pr-7 @xl:pr-8 rounded-none focus:border-theme-accent focus:outline-none transition-colors appearance-none cursor-pointer truncate"
                        >
                          <option value="stars">{appLang === 'en' ? 'Sort: Stars' : 'Sortuj: Gwiazdki'}</option>
                          <option value="updated">{appLang === 'en' ? 'Sort: Recently updated' : 'Sortuj: Ostatnio zaktualizowane'}</option>
                          <option value="year">{appLang === 'en' ? 'Sort: Newest' : 'Sortuj: Najnowsze'}</option>
                          <option value="year-asc">{appLang === 'en' ? 'Sort: Oldest' : 'Sortuj: Najstarsze'}</option>
                          <option value="name">{appLang === 'en' ? 'Sort: Name (A–Z)' : 'Sortuj: Nazwa (A–Z)'}</option>
                          <option value="commits">{appLang === 'en' ? 'Sort: Commits' : 'Sortuj: Commity'}</option>
                        </select>
                        <div className="absolute inset-y-0 right-0 flex items-center pr-2 pointer-events-none text-[var(--text-dim)]">
                          <ChevronDown size={11} />
                        </div>
                      </div>
                    </div>

                    <span className="text-xs text-[var(--text-dim)] font-mono shrink-0 whitespace-nowrap tabular-nums">
                      {filteredAndSortedRepos.length}{' '}
                      {appLang === 'en'
                        ? filteredAndSortedRepos.length === 1 ? 'repo' : 'repos'
                        : filteredAndSortedRepos.length === 1 ? 'repo' : 'repo'}
                    </span>
                  </div>
                </div>

                {/* Year Range Slider Filter Component */}
                {isYearFilterOpen && (
                  <YearRangeFilter
                    minYear={minAvailableYear}
                    maxYear={maxAvailableYear}
                    selectedRange={selectedYearRange}
                    onChange={setSelectedYearRange}
                    yearDistribution={yearDistribution}
                    totalFilteredCount={filteredAndSortedRepos.length}
                    lang={appLang}
                  />
                )}

                {/* Visible GitHub API Fallback Banner when live fetch failed */}
                {syncFailed && (
                  <div
                    role="status"
                    className="p-2.5 bg-amber-950/25 border border-amber-500/40 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-amber-200"
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <AlertTriangle size={13} className="text-amber-400 shrink-0" />
                      <span className="leading-snug">
                        {appLang === 'en'
                          ? 'Live GitHub API sync is currently unavailable — displaying cached portfolio snapshot.'
                          : 'Synchronizacja z API GitHub jest chwilowo niedostępna — wyświetlany jest zapisany snapshot.'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => !isSyncing && fetchGitHubData(true)}
                      disabled={isSyncing}
                      className="px-2.5 py-1 bg-theme-bg1 hover:bg-theme-bg2 border border-amber-500/60 text-amber-300 font-bold uppercase tracking-wider text-[11px] transition-colors cursor-pointer shrink-0 flex items-center gap-1.5"
                    >
                      <RefreshCw size={11} className={isSyncing ? 'animate-spin' : ''} />
                      <span>{appLang === 'en' ? 'Retry Sync' : 'Ponów'}</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Active stats spectrum panel with interactive language buttons */}
              <LanguageChart 
                repos={languageSpectrumRepos} 
                lang={appLang} 
                selectedLang={filterLang}
                onSelectLang={(langName) => {
                  setFilterLang(prev => prev === langName ? 'all' : langName);
                }}
              />

              {/* Active Filter Notification Bar */}
              {(searchQuery.trim() !== '' || selectedCategory !== 'all' || !isFullYearRange || (filterLang !== 'all' && filterLang !== '')) && (
                <div className="p-2.5 bg-theme-bg2 border border-theme-accent/50 flex flex-wrap items-center justify-between gap-2 font-sans text-xs text-white">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-theme-accent shrink-0" />
                    <span className="text-theme-accent font-mono font-bold uppercase shrink-0 text-[11px]">
                      {appLang === 'en' ? 'Active filters:' : 'Aktywne filtry:'}
                    </span>

                    {searchQuery.trim() !== '' && (
                      <div className="inline-flex items-center gap-1.5 bg-theme-bg1 border border-theme-accent/40 px-2 py-0.5 text-xs">
                        <span className="text-[var(--text)] font-medium">
                          {appLang === 'en' ? 'Search:' : 'Szukaj:'} "{searchQuery.trim()}"
                        </span>
                        <button
                          type="button"
                          onClick={() => setSearchQuery('')}
                          aria-label={appLang === 'en' ? 'Remove search filter' : 'Usuń wyszukiwanie'}
                          className="text-[var(--text-dim)] hover:text-white cursor-pointer ml-1 text-xs"
                        >
                          ✕
                        </button>
                      </div>
                    )}
                    
                    {selectedCategory !== 'all' && (
                      <div className="inline-flex items-center gap-1.5 bg-theme-bg1 border border-theme-accent/40 px-2 py-0.5">
                        <span className="text-[var(--text)] font-medium text-xs">
                          {selectedCategory === 'plugins'
                            ? (appLang === 'en' ? `Trackmania Plugins (${categoryCounts.plugins || 0})` : `Pluginy Trackmania (${categoryCounts.plugins || 0})`)
                            : selectedCategory === 'forked'
                              ? (appLang === 'en' ? `Forks (${categoryCounts.forked || 0})` : `Forki (${categoryCounts.forked || 0})`)
                              : (CATEGORIES[selectedCategory as CategoryKey]
                                  ? (appLang === 'en' ? CATEGORIES[selectedCategory as CategoryKey].labelEn : CATEGORIES[selectedCategory as CategoryKey].labelPl)
                                  : selectedCategory)}
                        </span>
                        <button
                          type="button"
                          onClick={() => setSelectedCategory('all')}
                          className="text-[var(--text-dim)] hover:text-white cursor-pointer ml-1 text-xs"
                          title={appLang === 'en' ? 'Remove category filter' : 'Usuń filtr kategorii'}
                        >
                          ✕
                        </button>
                      </div>
                    )}

                    {filterLang !== 'all' && filterLang !== '' && (
                      <div className="inline-flex items-center gap-1.5 bg-theme-bg1 border border-theme-accent/60 px-2 py-0.5 text-theme-accent">
                        <Code size={11} className="text-theme-accent shrink-0" />
                        <span className="font-medium text-xs">
                          {appLang === 'en' ? 'Language: ' : 'Język: '}
                          {filterLang === 'Shell/Other' || filterLang === 'Shell' || filterLang === 'Other'
                            ? (appLang === 'en' ? 'Shell / Other' : 'Shell / Inne')
                            : filterLang}
                        </span>
                        <button
                          type="button"
                          onClick={() => setFilterLang('all')}
                          className="text-theme-accent hover:text-white cursor-pointer ml-1 text-xs"
                          title={appLang === 'en' ? 'Remove language filter' : 'Usuń filtr języka'}
                        >
                          ✕
                        </button>
                      </div>
                    )}

                    {!isFullYearRange && (
                      <div className="inline-flex items-center gap-1.5 bg-theme-bg1 border border-theme-accent/60 px-2 py-0.5 text-theme-accent">
                        <Calendar size={11} className="text-theme-accent" />
                        <span className="font-medium text-xs">
                          {appLang === 'en' ? 'Year: ' : 'Rok: '}{selectedYearRange[0] === selectedYearRange[1] ? selectedYearRange[0] : `${selectedYearRange[0]}–${selectedYearRange[1]}`}
                        </span>
                        <button
                          type="button"
                          onClick={() => setSelectedYearRange([minAvailableYear, maxAvailableYear])}
                          className="text-theme-accent hover:text-white cursor-pointer ml-1 text-xs"
                          title={appLang === 'en' ? 'Reset year range' : 'Zresetuj zakres lat'}
                        >
                          ✕
                        </button>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="text-xs text-editorial-accent hover:text-white font-semibold underline cursor-pointer shrink-0"
                  >
                    {appLang === 'en' ? 'Clear all' : 'Wyczyść wszystko'}
                  </button>
                </div>
              )}
              </div>

              {/* Repositories stream view with custom Layout configurations */}
              <div className="min-h-[520px]">
                {filteredAndSortedRepos.length === 0 ? (
                  <div className="text-center py-20 border-2 border-dashed border-editorial-border bg-editorial-sidebar-bg">
                    <Sparkles size={28} className="mx-auto text-editorial-muted mb-3" />
                    <p className="text-editorial-muted font-mono text-xs uppercase tracking-wide">
                      {appLang === 'en' ? 'No repositories found for given constraints.' : 'Brak projektów spełniających dane filtry.'}
                    </p>
                    <button
                      type="button"
                      id="empty_clear_btn"
                      onClick={handleClearFilters}
                      className="mt-4 text-xs font-bold text-editorial-accent hover:brightness-110 font-mono uppercase tracking-wider underline decoration-dotted"
                    >
                      {appLang === 'en' ? 'Reset selection criteria' : 'Zresetuj filtry'}
                    </button>
                  </div>
                ) : viewLayout === 'compact' ? (
                  /* Compact 1-column list layout */
                  <div className="space-y-2">
                    {filteredAndSortedRepos.map(repo => (
                      <RepoCard
                        key={repo.name}
                        repo={repo}
                        onSelect={handleSelectRepo}
                        lang={appLang}
                        compact={true}
                      />
                    ))}
                  </div>
                ) : viewLayout === 'grouped' && (selectedCategory === 'all' || selectedCategory === 'plugins') ? (
                  /* Category Grouped View layout */
                  <div className="space-y-10 sm:space-y-12">
                    {sortedCategories
                      .filter(catSpec =>
                        selectedCategory === 'all'
                          ? true
                          : selectedCategory === 'plugins'
                            ? (catSpec.key === 'pyplanet' || catSpec.key === 'openplanet')
                            : catSpec.key === selectedCategory
                      )
                      .map(catSpec => {
                        const groupItems = filteredAndSortedRepos.filter(r => r.cat.includes(catSpec.key));
                      if (groupItems.length === 0) return null;

                      return (
                        <div key={catSpec.key} className="relative clear-both mb-8 sm:mb-10">
                          <div className="section-header flex items-center justify-between gap-3 pb-3 sm:pb-3.5 mb-5 sm:mb-6 border-b-2 border-editorial-border w-full min-w-0 relative clear-both">
                            <div className="flex items-center gap-2.5 min-w-0 flex-1 overflow-hidden">
                              <span className="text-editorial-accent shrink-0 flex items-center justify-center">
                                {catSpec.key === 'pyplanet' && <Gamepad2 size={16} />}
                                {catSpec.key === 'openplanet' && <Globe size={16} />}
                                {catSpec.key === 'trackmania' && <Car size={16} />}
                                {catSpec.key === 'ai' && <Bot size={16} />}
                                {catSpec.key === 'discord' && <MessageSquare size={16} />}
                                {catSpec.key === 'kul' && <GraduationCap size={16} />}
                                {catSpec.key === 'web' && <LayoutGrid size={16} />}
                                {catSpec.key === 'tools' && <Wrench size={16} />}
                                {catSpec.key === 'other' && <Archive size={16} />}
                              </span>
                              <h2 className="font-mono font-bold uppercase tracking-wider text-base md:text-lg text-white truncate min-w-0 whitespace-nowrap overflow-hidden">
                                {appLang === 'en' ? catSpec.labelEn : catSpec.labelPl}
                              </h2>
                            </div>
                            <span className="text-[11px] font-mono border border-theme-border bg-theme-bg2 px-2 py-0.5 text-[var(--text-dim)] font-semibold shrink-0 whitespace-nowrap ml-2">
                              {groupItems.length} REPOS
                            </span>
                          </div>

                          <div className="repo-grid">
                            {groupItems.map(repo => (
                              <RepoCard
                                key={repo.name}
                                repo={repo}
                                onSelect={handleSelectRepo}
                                lang={appLang}
                                contextCategoryKey={catSpec.key}
                              />
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  /* Flat Grid view layout */
                  <div className="repo-grid">
                    {filteredAndSortedRepos.map(repo => (
                      <RepoCard
                        key={repo.name}
                        repo={repo}
                        onSelect={handleSelectRepo}
                        lang={appLang}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* Blog posts search view & layout controls */}
              <div className="space-y-2.5 mb-4 sm:mb-6">
                <div className="flex flex-col lg:flex-row gap-2.5 justify-between items-stretch lg:items-center">
                  {/* Left: Search input */}
                  <div className="relative flex-1 min-w-0">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-editorial-muted shrink-0 pointer-events-none" size={14} />
                    <input
                      type="text"
                      id="blog_search_input"
                      placeholder={appLang === 'en' ? 'Search articles by title, keywords or content' : 'Szukaj artykułów po tytule, słowach kluczowych lub treści'}
                      value={blogSearchQuery}
                      onChange={(e) => setBlogSearchQuery(e.target.value)}
                      className="w-full h-10 bg-editorial-sidebar-bg border border-editorial-border focus:border-editorial-accent focus:ring-0 rounded-none pl-10 pr-10 py-2 text-sm outline-none text-white placeholder:text-[var(--text-dim)]/75 transition-all font-sans box-border"
                    />
                    {blogSearchQuery ? (
                      <button
                        type="button"
                        onClick={() => setBlogSearchQuery('')}
                        aria-label={appLang === 'en' ? 'Clear search' : 'Wyczyść wyszukiwanie'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 flex items-center justify-center text-editorial-muted hover:text-white cursor-pointer"
                        title={appLang === 'en' ? 'Clear search' : 'Wyczyść wyszukiwanie'}
                      >
                        <X size={14} />
                      </button>
                    ) : (
                      <kbd
                        aria-hidden="true"
                        className="hidden sm:inline-flex items-center justify-center absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 text-[11px] font-mono text-[var(--text-dim)] bg-theme-bg2 border border-theme-border rounded-[4px] pointer-events-none"
                      >
                        /
                      </kbd>
                    )}
                  </div>

                  {/* Right: Layout Switcher (Grouped / Grid / Compact) */}
                  <div className="bg-theme-bg2/60 p-1 rounded-none border border-theme-border flex items-center gap-1 text-xs font-mono shrink-0 w-full lg:w-[280px] h-10 box-border">
                    <button
                      type="button"
                      id="blog_layout_btn_grouped"
                      onClick={() => setBlogViewLayout('grouped')}
                      className={`flex-1 h-full flex items-center justify-center px-2 sm:px-3 transition-all cursor-pointer uppercase text-[11px] sm:text-xs tracking-wider ${
                        blogViewLayout === 'grouped' 
                          ? 'bg-theme-bg1 text-theme-accent font-bold border border-theme-accent/50' 
                          : 'border border-transparent text-[var(--text-dim)] hover:text-white'
                      }`}
                    >
                      {appLang === 'en' ? 'Grouped' : 'Grupuj'}
                    </button>
                    <button
                      type="button"
                      id="blog_layout_btn_grid"
                      onClick={() => setBlogViewLayout('grid')}
                      className={`flex-1 h-full flex items-center justify-center px-2 sm:px-3 transition-all cursor-pointer uppercase text-[11px] sm:text-xs tracking-wider ${
                        blogViewLayout === 'grid' 
                          ? 'bg-theme-bg1 text-theme-accent font-bold border border-theme-accent/50' 
                          : 'border border-transparent text-[var(--text-dim)] hover:text-white'
                      }`}
                    >
                      {appLang === 'en' ? 'Grid' : 'Siatka'}
                    </button>
                    <button
                      type="button"
                      id="blog_layout_btn_compact"
                      onClick={() => setBlogViewLayout('compact')}
                      className={`flex-1 h-full flex items-center justify-center px-2 sm:px-3 transition-all cursor-pointer uppercase text-[11px] sm:text-xs tracking-wider ${
                        blogViewLayout === 'compact' 
                          ? 'bg-theme-bg1 text-theme-accent font-bold border border-theme-accent/50' 
                          : 'border border-transparent text-[var(--text-dim)] hover:text-white'
                      }`}
                    >
                      {appLang === 'en' ? 'Compact' : 'Kompakt'}
                    </button>
                  </div>
                </div>

                {/* Filters sub-row: aligned identically to Projects toolbar */}
                <div className="@container">
                  <div className="flex flex-col @2xl:flex-row @2xl:items-center @2xl:justify-between gap-2 text-xs font-mono">
                    <div className="grid grid-cols-2 @lg:flex @lg:flex-nowrap @lg:items-center gap-2 w-full @2xl:w-auto min-w-0">
                      {/* Tag filter dropdown */}
                      <div className="relative flex items-center min-w-0 h-10">
                        <label htmlFor="blog_tag_filter_select" className="sr-only">
                          {appLang === 'en' ? 'Filter blog posts by tag' : 'Filtruj wpisy bloga według tagu'}
                        </label>
                        <select
                          id="blog_tag_filter_select"
                          value={selectedBlogTag}
                          onChange={(e) => setSelectedBlogTag(e.target.value)}
                          aria-label={appLang === 'en' ? 'Filter blog posts by tag' : 'Filtruj wpisy bloga według tagu'}
                          className="w-full @lg:w-auto h-10 bg-theme-bg2 border border-theme-border text-xs text-[var(--text)] font-sans px-2.5 @xl:px-3 pr-7 @xl:pr-8 rounded-none focus:border-theme-accent focus:outline-none transition-colors appearance-none cursor-pointer truncate"
                        >
                          <option value="all">{appLang === 'en' ? 'Tag: All' : 'Tag: Wszystkie'}</option>
                          {allBlogTags.map(tag => (
                            <option key={tag} value={tag}>#{tag}</option>
                          ))}
                        </select>
                        <div className="absolute inset-y-0 right-0 flex items-center pr-2 pointer-events-none text-[var(--text-dim)]">
                          <ChevronDown size={11} />
                        </div>
                      </div>

                      {/* Sort dropdown */}
                      <div className="relative flex items-center min-w-0 h-10">
                        <label htmlFor="blog_sort_filter_select" className="sr-only">
                          {appLang === 'en' ? 'Sort blog posts' : 'Sortuj wpisy bloga'}
                        </label>
                        <select
                          id="blog_sort_filter_select"
                          value={blogSortBy}
                          onChange={(e) => setBlogSortBy(e.target.value as any)}
                          aria-label={appLang === 'en' ? 'Sort blog posts' : 'Sortuj wpisy bloga'}
                          className="w-full @lg:w-auto h-10 bg-theme-bg2 border border-theme-border text-xs text-[var(--text)] font-sans px-2.5 @xl:px-3 pr-7 @xl:pr-8 rounded-none focus:border-theme-accent focus:outline-none transition-colors appearance-none cursor-pointer truncate"
                        >
                          <option value="latest">{appLang === 'en' ? 'Sort: Newest' : 'Sortuj: Najnowsze'}</option>
                          <option value="readingTime">{appLang === 'en' ? 'Sort: Read time' : 'Sortuj: Czas czytania'}</option>
                          <option value="title">{appLang === 'en' ? 'Sort: Title (A–Z)' : 'Sortuj: Tytuł (A–Z)'}</option>
                        </select>
                        <div className="absolute inset-y-0 right-0 flex items-center pr-2 pointer-events-none text-[var(--text-dim)]">
                          <ChevronDown size={11} />
                        </div>
                      </div>

                      {(blogSearchQuery !== '' || selectedBlogTag !== 'all') && (
                        <button
                          type="button"
                          id="blog_clear_filters_btn"
                          onClick={() => {
                            setBlogSearchQuery('');
                            setSelectedBlogTag('all');
                          }}
                          className="h-10 flex items-center justify-center gap-1.5 px-3 bg-theme-bg1 border border-theme-accent/60 text-xs text-theme-accent hover:text-white transition-all font-sans rounded-none cursor-pointer shrink-0"
                          title={appLang === 'en' ? 'Reset active filters' : 'Wyczyść filtry'}
                        >
                          <X size={11} />
                          <span>{appLang === 'en' ? 'Reset' : 'Wyczyść'}</span>
                        </button>
                      )}
                    </div>

                    <span
                      className={`text-xs font-mono shrink-0 whitespace-nowrap tabular-nums transition-colors duration-200 ${
                        isBlogStreamPulsing ? 'text-[#4ade80] font-bold' : 'text-[var(--text-dim)]'
                      }`}
                    >
                      {filteredBlogPosts.length}{' '}
                      {appLang === 'en'
                        ? filteredBlogPosts.length === 1 ? 'article' : 'articles'
                        : filteredBlogPosts.length === 1
                          ? 'artykuł'
                          : filteredBlogPosts.length >= 2 && filteredBlogPosts.length <= 4
                            ? 'artykuły'
                            : 'artykułów'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Active Tag Filter Notification Bar */}
              {selectedBlogTag !== 'all' && (
                <div className="p-3 bg-theme-bg2 border border-theme-accent/50 flex items-center justify-between font-mono text-xs text-white">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-theme-accent" />
                    <span className="text-theme-accent font-bold uppercase">
                      {appLang === 'en' ? 'TAG FILTER APPLIED:' : 'AKTYWNY FILTR TAGA:'}
                    </span>
                    <span className="font-semibold text-[#c084fc] uppercase">#{selectedBlogTag}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedBlogTag('all')}
                    className="text-[11px] text-[var(--text-dim)] hover:text-white uppercase tracking-wider underline cursor-pointer"
                  >
                    {appLang === 'en' ? 'Clear filter [x]' : 'Wyczyść filtr [x]'}
                  </button>
                </div>
              )}

              {/* Blog Posts Stream layout */}
              <div
                id="blog_posts_stream"
                className={`pt-2 sm:pt-3 space-y-6 min-h-[520px] ${
                  isBlogStreamPulsing ? 'blog-stream--confirm' : ''
                }`}
              >
                {filteredBlogPosts.length === 0 ? (
                  <div className="text-center py-16 px-4 rounded-[8px] border border-dashed border-editorial-border bg-editorial-sidebar-bg space-y-4">
                    <Newspaper size={28} className="mx-auto text-editorial-muted" />
                    <p className="text-editorial-muted font-mono text-xs uppercase tracking-wide">
                      {selectedBlogTag !== 'all'
                        ? (appLang === 'en' ? `No articles for #${selectedBlogTag}` : `Brak artykułów dla #${selectedBlogTag}`)
                        : (appLang === 'en' ? 'No articles found matching active constraints.' : 'Brak artykułów spełniających podane kryteria.')}
                    </p>
                    <button
                      type="button"
                      id="blog_empty_clear_btn"
                      onClick={() => {
                        setBlogSearchQuery('');
                        setSelectedBlogTag('all');
                      }}
                      className="btn--neutral inline-flex items-center gap-1.5 h-10 px-4 rounded-[8px] font-mono text-xs uppercase tracking-wider cursor-pointer"
                    >
                      <X size={12} aria-hidden="true" />
                      <span>{appLang === 'en' ? 'Clear filter' : 'Wyczyść filtr'}</span>
                    </button>
                  </div>
                ) : blogViewLayout === 'compact' ? (
                  /* Compact 1-column list layout matching RepoCard compact */
                  <div className="space-y-2">
                    {filteredBlogPosts.map(post => (
                      <BlogCard
                        key={post.id}
                        post={post}
                        onSelect={handleSelectBlogPost}
                        lang={appLang}
                        compact={true}
                        activeTag={selectedBlogTag}
                        onSelectTag={(tag) => setSelectedBlogTag(selectedBlogTag === tag ? 'all' : tag)}
                      />
                    ))}
                  </div>
                ) : blogViewLayout === 'grouped' && selectedBlogTag === 'all' ? (
                  /* Grouped by main tag layout matching repos grouped sections */
                  <div className="space-y-8 sm:space-y-10">
                    {allBlogTags.map(tag => {
                      const groupPosts = filteredBlogPosts.filter(p => p.tags.includes(tag));
                      if (groupPosts.length === 0) return null;

                      return (
                        <div key={tag} className="relative clear-both mb-8 sm:mb-10">
                          <div className="section-header flex items-center justify-between gap-3 pb-3 sm:pb-3.5 mb-5 sm:mb-6 border-b border-theme-border w-full min-w-0 relative clear-both">
                            <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
                              <span className="text-[#c084fc] font-bold text-sm md:text-base shrink-0">#</span>
                              <h2 className="font-mono font-bold uppercase tracking-wider text-sm md:text-base text-[var(--text)] truncate min-w-0 whitespace-nowrap overflow-hidden">
                                {tag.toUpperCase()}
                              </h2>
                            </div>
                            <span className="text-[11px] font-mono border border-theme-border bg-theme-bg2 rounded-[6px] px-2 py-0.5 text-[var(--text-dim)] font-semibold shrink-0 whitespace-nowrap ml-2">
                              {groupPosts.length} {appLang === 'en' ? (groupPosts.length === 1 ? 'ARTICLE' : 'ARTICLES') : 'WPISY'}
                            </span>
                          </div>

                          <div className="blog-grid">
                            {groupPosts.map(post => (
                              <BlogCard
                                key={post.id}
                                post={post}
                                onSelect={handleSelectBlogPost}
                                lang={appLang}
                                activeTag={selectedBlogTag}
                                onSelectTag={(t) => setSelectedBlogTag(selectedBlogTag === t ? 'all' : t)}
                              />
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  /* Responsive .blog-grid layout with full-width single-article reading cap */
                  <div className="blog-grid">
                    {filteredBlogPosts.map(post => (
                      <BlogCard
                        key={post.id}
                        post={post}
                        onSelect={handleSelectBlogPost}
                        lang={appLang}
                        activeTag={selectedBlogTag}
                        onSelectTag={(t) => setSelectedBlogTag(selectedBlogTag === t ? 'all' : t)}
                      />
                    ))}
                  </div>
                )}

              </div>
            </>
          )}

          {/* Mobile-only Developer / Journal Stats placed AFTER the projects/blog stream so content is first */}
          <div className="md:hidden mt-6">
            {activeWorkspaceTab === 'projects' ? (
              <div className="bg-theme-bg1 p-4 border border-theme-border rounded-[8px] space-y-3 overflow-hidden">
                <div className="flex items-center justify-between border-b border-theme-border pb-2.5 gap-2">
                  <h2 className="text-[14px] font-bold font-sans text-[var(--text)]">
                    {appLang === 'en' ? 'Developer stats' : 'Statystyki twórcy'}
                  </h2>
                  <span className="text-[11px] font-mono text-[var(--text-dim)]">
                    @tomekdot
                  </span>
                </div>

                <div translate="no" className="grid grid-cols-2 gap-2 notranslate">
                  <button
                    type="button"
                    aria-pressed={selectedCategory === 'all'}
                    onClick={() => { setSelectedCategory('all'); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                    className={`p-3 rounded-[8px] border text-left cursor-pointer transition-colors ${
                      selectedCategory === 'all'
                        ? 'bg-theme-accent/[0.08] border-theme-accent/60'
                        : 'bg-theme-bg2 border-theme-border'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-medium text-[var(--text-dim)] truncate">
                        {appLang === 'en' ? 'Repos' : 'Repozytoria'}
                      </span>
                      <Layers size={12} className="text-[var(--text-dim)] shrink-0" aria-hidden="true" />
                    </div>
                    <span className="text-2xl font-bold font-mono text-[var(--text)] leading-tight block mt-1 tabular-nums">
                      <AnimatedNumber value={stats.total} />
                    </span>
                    <span className="text-[11px] text-[var(--text-dim)] block mt-0.5 truncate">
                      {appLang === 'en' ? 'Indexed' : 'Wszystkie'}
                    </span>
                  </button>

                  <button
                    type="button"
                    aria-pressed={selectedCategory === 'plugins'}
                    onClick={() => { setSelectedCategory(selectedCategory === 'plugins' ? 'all' : 'plugins'); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                    className={`p-3 rounded-[8px] border text-left cursor-pointer transition-colors ${
                      selectedCategory === 'plugins'
                        ? 'bg-theme-accent/[0.1] border-theme-accent'
                        : 'bg-theme-bg2 border-theme-border'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-medium text-[var(--text-dim)] truncate">
                        {appLang === 'en' ? 'Plugins' : 'Wtyczki'}
                      </span>
                      <Gamepad2 size={12} className="text-theme-accent shrink-0" aria-hidden="true" />
                    </div>
                    <span className="text-2xl font-bold font-mono text-theme-accent leading-tight block mt-1 tabular-nums">
                      <AnimatedNumber value={stats.totalPlugins} />
                    </span>
                    <span className="text-[11px] text-[var(--text-dim)] font-mono block mt-0.5 truncate">
                      {stats.pyplanet} PyP · {stats.openplanet} OP
                    </span>
                  </button>

                  <button
                    type="button"
                    aria-pressed={selectedCategory === 'ai'}
                    onClick={() => { setSelectedCategory(selectedCategory === 'ai' ? 'all' : 'ai'); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                    className={`p-3 rounded-[8px] border text-left cursor-pointer transition-colors ${
                      selectedCategory === 'ai'
                        ? 'bg-[#c084fc]/[0.12] border-[#c084fc]'
                        : 'bg-theme-bg2 border-theme-border'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-medium text-[var(--text-dim)] truncate">
                        {appLang === 'en' ? 'AI Agents' : 'Agenci AI'}
                      </span>
                      <Bot size={12} className="text-[#c084fc] shrink-0" aria-hidden="true" />
                    </div>
                    <span className="text-2xl font-bold font-mono text-[#c084fc] leading-tight block mt-1 tabular-nums">
                      <AnimatedNumber value={stats.ai} />
                    </span>
                    <span className="text-[11px] text-[var(--text-dim)] block mt-0.5 truncate">
                      {appLang === 'en' ? 'Autonomous' : 'Autonomiczne'}
                    </span>
                  </button>

                  <button
                    type="button"
                    aria-pressed={selectedCategory === 'forked'}
                    onClick={() => { setSelectedCategory(selectedCategory === 'forked' ? 'all' : 'forked'); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                    className={`p-3 rounded-[8px] border text-left cursor-pointer transition-colors ${
                      selectedCategory === 'forked'
                        ? 'bg-[#93c5fd]/[0.12] border-[#93c5fd]'
                        : 'bg-theme-bg2 border-theme-border'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-medium text-[var(--text-dim)] truncate">
                        {appLang === 'en' ? 'Forked' : 'Forki'}
                      </span>
                      <GitFork size={12} className="text-[#93c5fd] shrink-0" aria-hidden="true" />
                    </div>
                    <span className="text-2xl font-bold font-mono text-[#93c5fd] leading-tight block mt-1 tabular-nums">
                      <AnimatedNumber value={stats.forked} />
                    </span>
                    <span className="text-[11px] text-[var(--text-dim)] block mt-0.5 truncate">
                      {appLang === 'en' ? 'Forks' : 'Sforkowane'}
                    </span>
                  </button>
                </div>

                {stats.latestUpdated && (
                  <button
                    type="button"
                    onClick={() => stats.latestUpdated && handleSelectRepo(stats.latestUpdated)}
                    className="w-full p-3 rounded-[8px] bg-theme-bg2 hover:bg-theme-bg3 border border-theme-border hover:border-theme-accent/60 cursor-pointer space-y-1 text-left transition-colors"
                  >
                    <div className="flex items-center justify-between text-[11px] font-medium gap-2">
                      <span className="flex items-center gap-1.5 text-[var(--text-dim)] truncate">
                        <GitCommit size={12} className="text-theme-accent shrink-0" aria-hidden="true" />
                        <span>{appLang === 'en' ? 'Latest update' : 'Ostatnia zmiana'}</span>
                      </span>
                      {formatDisplayDate(stats.latestUpdated.pushedAt, appLang) && (
                        <span className="text-[var(--text-dim)] font-mono tabular-nums shrink-0">{formatDisplayDate(stats.latestUpdated.pushedAt, appLang)}</span>
                      )}
                    </div>
                    <p className="text-[13px] font-semibold font-mono text-[var(--text)] truncate">{stats.latestUpdated.name}</p>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setIsStatsModalOpen(true)}
                  className="w-full min-h-[44px] px-3 rounded-[8px] bg-theme-bg2 hover:bg-theme-bg3 border border-theme-border hover:border-theme-accent text-[var(--text)] hover:text-theme-accent font-sans font-semibold text-[13px] transition-colors cursor-pointer flex items-center justify-center gap-2"
                >
                  <span>{appLang === 'en' ? 'Full stats & logs' : 'Pełne statystyki'}</span>
                  <ArrowRight size={14} className="text-[var(--text-dim)] shrink-0" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <div className="bg-theme-bg1 p-4 border border-theme-border rounded-[8px] space-y-3 overflow-hidden">
                <div className="flex items-center justify-between border-b border-theme-border pb-2.5 gap-2">
                  <h2 className="text-[14px] font-bold font-sans text-[var(--text)]">
                    {appLang === 'en' ? 'Journal stats' : 'Statystyki bloga'}
                  </h2>
                  <span className="text-[11px] font-mono text-[var(--text-dim)]">
                    dev log
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => { setGalaxyFilterMode('all'); setIsGalaxyModalOpen(true); }}
                  className="btn-primary w-full min-h-[44px] px-3.5 rounded-[8px] border-0 font-sans font-semibold text-[13px] flex items-center justify-between cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Compass size={15} aria-hidden="true" />
                    <span>{appLang === 'en' ? 'Open constellation map' : 'Otwórz mapę konstelacji'}</span>
                  </span>
                  <ArrowRight size={14} aria-hidden="true" />
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    aria-pressed={selectedBlogTag === 'all' && blogSearchQuery.trim() === ''}
                    onClick={handleFocusAllBlogPosts}
                    className={`stat-tile journal-stat-tile p-3 rounded-[8px] bg-theme-bg2 border text-left cursor-pointer transition-all duration-150 active:scale-[0.98] ${
                      selectedBlogTag === 'all' && blogSearchQuery.trim() === ''
                        ? 'border-[#4ade80]/70 bg-[#4ade80]/[0.08]'
                        : 'border-theme-border'
                    } ${
                      isBlogStreamPulsing ? 'journal-stat-tile--confirm' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-medium text-[var(--text-dim)] block">{appLang === 'en' ? 'Posts' : 'Wpisy'}</span>
                      <BookOpen size={12} className="text-[#4ade80] shrink-0" aria-hidden="true" />
                    </div>
                    <span className="text-2xl font-bold font-mono text-[#4ade80] tabular-nums block mt-1">
                      <AnimatedNumber value={BLOG_POSTS.length} />
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={selectedBlogTag !== 'all'}
                    onClick={() => {
                      setIsMobileSidebarOpen(true);
                    }}
                    className={`stat-tile journal-stat-tile p-3 rounded-[8px] bg-theme-bg2 border text-left cursor-pointer transition-colors ${
                      selectedBlogTag !== 'all' ? 'border-[#a78bfa]/70 bg-[#a78bfa]/[0.1]' : 'border-theme-border'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-medium text-[var(--text-dim)] block">{appLang === 'en' ? 'Tags' : 'Tagi'}</span>
                      <Tag size={12} className="text-[#a78bfa] shrink-0" aria-hidden="true" />
                    </div>
                    <span className="text-2xl font-bold font-mono text-[#a78bfa] tabular-nums block mt-1">
                      <AnimatedNumber value={allBlogTags.length} />
                    </span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setBlogStatsInitialPrompt(null);
                    setBlogStatsOpenKey(k => k + 1);
                    setIsBlogStatsModalOpen(true);
                  }}
                  className="w-full min-h-[44px] px-3 rounded-[8px] bg-theme-bg2 hover:bg-theme-bg3 border border-theme-border hover:border-theme-accent text-[var(--text)] hover:text-theme-accent font-sans font-semibold text-[13px] transition-colors cursor-pointer flex items-center justify-center gap-2"
                >
                  <span>{appLang === 'en' ? 'Blog stats & AI' : 'Statystyki bloga i AI'}</span>
                  <ArrowRight size={14} className="text-[var(--text-dim)] shrink-0" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        </section>
      </main>

      {/* 5. Responsive Editorial Footer with Fixed FAB Safe Clearance */}
      <footer
        id="app_main_footer"
        className="bg-[var(--bg-0)] app-footer-safe"
      >
        <div className="footer__inner relative">
          <div className="footer__brand pr-12 min-[1280px]:pr-0">
            <div translate="no" className="footer__title notranslate flex items-center gap-2">
              <img
                src={BRAND_LOGO_SRC}
                alt=""
                aria-hidden="true"
                width="24"
                height="24"
                loading="lazy"
                decoding="async"
                className="w-6 h-6 rounded-full border border-[var(--border-strong)] object-cover shrink-0"
              />
              <span>© 2026 tomekdot</span>
            </div>
            <p className="footer__desc">
              {appLang === 'en'
                ? 'Open-source Trackmania plugins, AI agents & developer archival index.'
                : 'Otwarte wtyczki Trackmania, agenci AI oraz archiwum projektów.'}
            </p>
            <div className="footer__meta">
              {stats.latestUpdated?.pushedAt && formatDisplayDate(stats.latestUpdated.pushedAt, appLang) && (
                <span>
                  {appLang === 'en' ? 'Updated' : 'Aktualizacja'} {formatDisplayDate(stats.latestUpdated.pushedAt, appLang)}
                </span>
              )}
              {(() => {
                const themeLabel = appLang === 'en'
                  ? resolvedThemeName.charAt(0).toUpperCase() + resolvedThemeName.slice(1)
                  : (resolvedThemeName === 'morning' ? 'Poranek' : resolvedThemeName === 'day' ? 'Dzień' : resolvedThemeName === 'evening' ? 'Wieczór' : 'Noc');
                const modeSuffix = themeMode === 'auto' ? ' (auto)' : '';
                return (
                  <span>
                    {appLang === 'en' ? `Theme: ${themeLabel}${modeSuffix}` : `Motyw: ${themeLabel}${modeSuffix}`}
                  </span>
                );
              })()}
            </div>
          </div>

          <div className="footer__actions">
            <a
              href="https://github.com/tomekdot"
              target="_blank"
              rel="noreferrer"
              className="footer__action-btn btn-primary font-sans font-semibold border-0"
            >
              <span>{appLang === 'en' ? 'Open to collaboration' : 'Otwarty na współpracę'}</span>
              <ArrowUpRight size={13} aria-hidden="true" />
            </a>
            <a
              href="https://github.com/tomekdot"
              target="_blank"
              rel="noreferrer"
              aria-label="GitHub"
              className="footer__action-btn bg-[var(--bg-1)] border border-[var(--border)] hover:border-theme-accent text-[var(--text-dim)] hover:text-white transition-colors font-mono uppercase font-bold tracking-wider"
            >
              <Github size={13} aria-hidden="true" />
              <span>GitHub</span>
            </a>
            <a
              href="https://youtube.com/@tomekdot"
              target="_blank"
              rel="noreferrer"
              aria-label="YouTube"
              className="footer__action-btn bg-[var(--bg-1)] border border-[var(--border)] hover:border-theme-accent text-[var(--text-dim)] hover:text-white transition-colors font-mono uppercase font-bold tracking-wider"
            >
              <Youtube size={13} aria-hidden="true" />
              <span>YouTube</span>
            </a>
            <a
              href="https://paypal.me/tomekdot"
              target="_blank"
              rel="noreferrer"
              aria-label="PayPal"
              className="footer__action-btn bg-[var(--bg-1)] border border-[var(--border)] hover:border-theme-accent text-[var(--text-dim)] hover:text-white transition-colors font-mono uppercase font-bold tracking-wider"
            >
              <Heart size={13} aria-hidden="true" />
              <span>{appLang === 'en' ? 'PayPal' : 'Wesprzyj'}</span>
            </a>
            <button
              type="button"
              id="footer_local_env_btn"
              onClick={() => setIsLocalEnvModalOpen(true)}
              aria-label={appLang === 'en' ? 'Connect AI key' : 'Połącz klucz AI'}
              title={appLang === 'en' ? 'Connect your AI key' : 'Połącz swój klucz AI'}
              className="footer__action-btn bg-[var(--bg-1)] border border-[var(--border)] hover:border-theme-accent text-[var(--text-dim)] hover:text-white transition-colors font-mono uppercase font-bold tracking-wider cursor-pointer"
            >
              <KeyRound size={13} className="text-[#34d399]" aria-hidden="true" />
              <span>{appLang === 'en' ? 'AI Keys' : 'Klucze AI'}</span>
            </button>
            <button
              type="button"
              id="footer_back_to_top_btn"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              aria-label={appLang === 'en' ? 'Back to top' : 'Wróć na górę'}
              data-tip={appLang === 'en' ? 'Back to top' : 'Wróć na górę'}
              title={appLang === 'en' ? 'Back to top' : 'Wróć na górę'}
              className="w-10 h-10 rounded-[6px] inline-flex items-center justify-center bg-[var(--bg-1)] border border-[var(--border)] hover:border-theme-accent text-theme-accent hover:text-white transition-colors cursor-pointer shrink-0 absolute top-6 right-4 sm:right-6 min-[1280px]:static"
            >
              <ArrowUp size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
      </footer>

      {/* 6 & 7. Modals (Portals) + Unified Minimized Window Dock Tray */}
      {!isAnyModalOpen && (
        <MinimizedDock
          items={minimizedDockItems}
          lang={appLang}
          isScrollHidden={isBottomBarHidden}
          isTerminalOpen={isTerminalOpen}
          onSheetOpenChange={setIsDockSheetOpen}
        />
      )}

      {(repoMounted || blogMounted || statsMounted || blogStatsMounted || galaxyMounted || commandPaletteMounted || localEnvMounted) && (
        <Suspense fallback={null}>
          <ModalMotionConfig>
            {repoMounted && (
              <ErrorBoundary compact lang={appLang} onReset={() => { setSelectedRepo(null); setIsRepoMinimized(false); setRepoMounted(false); }}>
                <Suspense fallback={activeSelectedRepo && !isRepoMinimized ? <ModalLoadingFallback lang={appLang} /> : null}>
                  <RepoModal
                    repo={activeSelectedRepo}
                    onClose={() => {
                      if (activeSelectedRepo) {
                        const key = `repo:${activeSelectedRepo.name.toLowerCase()}`;
                        setMinimizedOrder((prev) => prev.filter((k) => k !== key));
                      }
                      setSelectedRepo(null);
                      setIsRepoMinimized(false);
                      setRepoChatRestore(null);
                    }}
                    lang={appLang}
                    isMinimized={isRepoMinimized}
                    hideMinimizedDock={true}
                    onMinimize={() => {
                      if (activeSelectedRepo) {
                        const key = `repo:${activeSelectedRepo.name.toLowerCase()}`;
                        setMinimizedOrder((prev) => [key, ...prev.filter((k) => k !== key)]);
                      }
                      setIsRepoMinimized(true);
                    }}
                    onRestore={() => {
                      if (activeSelectedRepo) {
                        const key = `repo:${activeSelectedRepo.name.toLowerCase()}`;
                        setMinimizedOrder((prev) => prev.filter((k) => k !== key));
                      }
                      setIsRepoMinimized(false);
                    }}
                    onUpdateRepo={handleUpdateRepo}
                    initialTab={repoChatRestore ? 'ai' : undefined}
                    initialChatMessages={repoChatRestore?.messages || null}
                    initialChatSessionId={repoChatRestore?.sessionId || null}
                    openChatRequestKey={repoChatRestore?.requestKey || 0}
                    onOpenSavedChatSession={handleOpenSavedChatSession}
                  />
                </Suspense>
              </ErrorBoundary>
            )}

            {blogMounted && (
              <ErrorBoundary compact lang={appLang} onReset={() => { setSelectedBlogPost(null); setIsBlogMinimized(false); setBlogMounted(false); }}>
                <Suspense fallback={selectedBlogPost && !isBlogMinimized ? <ModalLoadingFallback lang={appLang} /> : null}>
                  <BlogModal
                    post={selectedBlogPost}
                    onClose={() => {
                      if (selectedBlogPost) {
                        const key = `blog:${selectedBlogPost.id}`;
                        setMinimizedOrder((prev) => prev.filter((k) => k !== key));
                      }
                      setSelectedBlogPost(null);
                      setIsBlogMinimized(false);
                    }}
                    lang={appLang}
                    isMinimized={isBlogMinimized}
                    hideMinimizedDock={true}
                    onMinimize={() => {
                      if (selectedBlogPost) {
                        const key = `blog:${selectedBlogPost.id}`;
                        setMinimizedOrder((prev) => [key, ...prev.filter((k) => k !== key)]);
                      }
                      setIsBlogMinimized(true);
                    }}
                    onRestore={() => {
                      if (selectedBlogPost) {
                        const key = `blog:${selectedBlogPost.id}`;
                        setMinimizedOrder((prev) => prev.filter((k) => k !== key));
                      }
                      setIsBlogMinimized(false);
                    }}
                    onOpenAiTools={handleOpenBlogAiTools}
                    onSelectTag={(tag) => {
                      setSelectedBlogPost(null);
                      setIsBlogMinimized(false);
                      setActiveWorkspaceTab('blog');
                      setSelectedBlogTag(tag);
                    }}
                  />
                </Suspense>
              </ErrorBoundary>
            )}
            {statsMounted && (
              <ErrorBoundary compact lang={appLang} onReset={() => { setIsStatsModalOpen(false); setStatsMounted(false); }}>
                <Suspense fallback={isStatsModalOpen ? <ModalLoadingFallback lang={appLang} /> : null}>
                  <DeveloperStatsModal
                    isOpen={isStatsModalOpen}
                    onClose={() => setIsStatsModalOpen(false)}
                    repos={visibleStatsRepos}
                    lang={appLang}
                    initialTab="new_plugins"
                    onSelectRepo={(r) => {
                      setIsStatsModalOpen(false);
                      handleSelectRepo(r);
                    }}
                  />
                </Suspense>
              </ErrorBoundary>
            )}

            {blogStatsMounted && (
              <ErrorBoundary compact lang={appLang} onReset={() => { setIsBlogStatsModalOpen(false); setBlogStatsMounted(false); }}>
                <Suspense fallback={isBlogStatsModalOpen ? <ModalLoadingFallback lang={appLang} /> : null}>
                  <BlogStatsModal
                    isOpen={isBlogStatsModalOpen}
                    onClose={() => {
                      setIsBlogStatsModalOpen(false);
                      setBlogStatsInitialPrompt(null);
                      setBlogStatsInitialChatMessages(null);
                      setBlogStatsInitialChatSessionId(null);
                    }}
                    blogPosts={BLOG_POSTS}
                    lang={appLang}
                    initialPostId={blogStatsTargetPostId}
                    initialTab={blogStatsInitialTab}
                    initialVersionMode={blogStatsInitialVersionMode}
                    initialPrompt={blogStatsInitialPrompt}
                    initialChatMessages={blogStatsInitialChatMessages}
                    initialChatSessionId={blogStatsInitialChatSessionId}
                    openRequestKey={blogStatsOpenKey}
                    onOpenSavedChatSession={handleOpenSavedChatSession}
                    onSelectBlogPost={(post) => {
                      setIsBlogStatsModalOpen(false);
                      handleSelectBlogPost(post);
                    }}
                    onOpenGalaxyGraph={(tag) => {
                      if (tag && tag !== 'all') {
                        setSelectedBlogTag(tag);
                      }
                      setGalaxyFilterMode('tags');
                      setIsGalaxyModalOpen(true);
                    }}
                  />
                </Suspense>
              </ErrorBoundary>
            )}

            {galaxyMounted && (
              <ErrorBoundary compact lang={appLang} onReset={() => { setIsGalaxyModalOpen(false); setGalaxyMounted(false); }}>
                <Suspense fallback={isGalaxyModalOpen ? <ModalLoadingFallback lang={appLang} /> : null}>
                  <GalaxyGraphModal
                    isOpen={isGalaxyModalOpen}
                    onClose={() => setIsGalaxyModalOpen(false)}
                    blogPosts={BLOG_POSTS}
                    repositories={visibleStatsRepos}
                    lang={appLang}
                    initialFilterMode={galaxyFilterMode}
                    onSelectBlogPost={(post) => {
                      setIsGalaxyModalOpen(false);
                      handleSelectBlogPost(post);
                    }}
                    onSelectTag={(tag) => {
                      setSelectedBlogTag(tag);
                      setActiveWorkspaceTab('blog');
                    }}
                    onOpenAiDiscussion={(post) => {
                      setIsGalaxyModalOpen(false);
                      handleOpenBlogAiTools(post, 'chat');
                    }}
                  />
                </Suspense>
              </ErrorBoundary>
            )}

            {commandPaletteMounted && (
              <ErrorBoundary compact lang={appLang} onReset={() => { setIsCommandPaletteOpen(false); setCommandPaletteMounted(false); }}>
                <Suspense fallback={null}>
                  <CommandPalette
                    isOpen={isCommandPaletteOpen}
                    onClose={() => setIsCommandPaletteOpen(false)}
                    repos={visibleStatsRepos}
                    posts={BLOG_POSTS}
                    lang={appLang}
                    onSelectRepo={handleSelectRepo}
                    onSelectPost={handleSelectBlogPost}
                    onSelectBlogTag={(tag) => {
                      setActiveWorkspaceTab('blog');
                      setSelectedBlogTag(tag);
                    }}
                    onJumpSection={jumpToSection}
                    onOpenGalaxy={() => {
                      setGalaxyFilterMode('all');
                      setIsGalaxyModalOpen(true);
                    }}
                    onOpenDevStats={() => setIsStatsModalOpen(true)}
                    onOpenBlogStats={() => {
                      setBlogStatsInitialPrompt(null);
                      setBlogStatsOpenKey((k) => k + 1);
                      setIsBlogStatsModalOpen(true);
                    }}
                    onOpenTerminal={() => {
                      setTerminalMounted(true);
                      setIsTerminalOpen(true);
                    }}
                    onToggleLang={() => setAppLang((l) => (l === 'en' ? 'pl' : 'en'))}
                    onOpenTokenAdmin={() => setIsTokenModalOpen(true)}
                    onOpenLocalEnv={() => setIsLocalEnvModalOpen(true)}
                  />
                </Suspense>
              </ErrorBoundary>
            )}

            {localEnvMounted && (
              <ErrorBoundary compact lang={appLang} onReset={() => { setIsLocalEnvModalOpen(false); setLocalEnvMounted(false); }}>
                <Suspense fallback={isLocalEnvModalOpen ? <ModalLoadingFallback lang={appLang} /> : null}>
                  <LocalEnvModal
                    isOpen={isLocalEnvModalOpen}
                    onClose={() => setIsLocalEnvModalOpen(false)}
                    lang={appLang}
                    onConfigChanged={({ githubTokenChanged } = {}) => {
                      setAiConfigVersion((v) => v + 1);
                      if (githubTokenChanged) {
                        const tok = getStoredGithubToken();
                        setTempTokenValue(tok);
                        if (tok) {
                          setHasGithubToken(true);
                          setHidePrivate(false);
                        } else {
                          purgePrivateReposFromClient();
                        }
                        fetchGitHubData(true);
                      }
                    }}
                  />
                </Suspense>
              </ErrorBoundary>
            )}
          </ModalMotionConfig>
        </Suspense>
      )}

      {/* 8. Floating Developer Terminal Toggle & Console (lazy-mounted on first interaction) */}
      {terminalMounted ? (
        <ErrorBoundary compact lang={appLang}>
          <Suspense fallback={null}>
            <TerminalConsole 
              onSelectCategory={(cat) => setSelectedCategory(cat as any)} 
              lang={appLang} 
              repos={visibleStatsRepos} 
              isModalOpen={isAnyModalOpen} 
              onOpenRepo={handleSelectRepo}
              onOpenLocalEnv={() => setIsLocalEnvModalOpen(true)}
              isOpen={isTerminalOpen}
              isScrollHidden={isBottomBarHidden}
              onToggle={(next) => setIsTerminalOpen((prev) => (next !== undefined ? next : !prev))}
            />
          </Suspense>
        </ErrorBoundary>
      ) : (
        <div className={isAnyModalOpen ? 'hidden' : ''}>
          <div
            id="terminal_toggle_wrapper"
            className={`terminal-fab floating-terminal-corner group/term flex flex-col items-end gap-1.5 shrink-0 ${
              isBottomBarHidden
                ? 'translate-y-[calc(100%+4rem)] opacity-0 pointer-events-none md:translate-y-0 md:opacity-100 md:pointer-events-auto'
                : 'translate-y-0 opacity-100 pointer-events-auto'
            }`}
          >
            <button
              type="button"
              id="toggle_terminal_btn"
              onMouseEnter={prefetchTerminalConsole}
              onFocus={prefetchTerminalConsole}
              onClick={() => {
                setTerminalMounted(true);
                setIsTerminalOpen(true);
              }}
              title={appLang === 'en' ? 'Developer Terminal (>_)' : 'Terminal Dewelopera (>_)'}
              aria-label={appLang === 'en' ? 'Open developer terminal' : 'Otwórz terminal dewelopera'}
              aria-expanded={false}
              className="flex items-center justify-center w-11 h-11 rounded-[8px] border transition-colors duration-150 font-mono text-xs font-bold cursor-pointer select-none shadow-2xl shrink-0 touch-manipulation bg-theme-bg1 text-theme-accent border-theme-border-strong hover:border-theme-accent hover:bg-theme-bg2 hover:text-white"
            >
              <span className="text-sm font-mono font-bold tracking-normal">&gt;_</span>
            </button>
          </div>
        </div>
      )}

      {/* 9.8 Mobile Filter Bottom Sheet Modal (<768px) */}
      {isMobileSidebarOpen && (
        <div
          onClick={() => setIsMobileSidebarOpen(false)}
          className="md:hidden modal-portal-viewport bg-[var(--backdrop)] backdrop-blur-sm z-50 flex items-end justify-center animate-ui-fade"
        >
          <div
            ref={mobileFilterSheetRef}
            role="dialog"
            aria-modal="true"
            aria-label={
              activeWorkspaceTab === 'projects'
                ? (appLang === 'en' ? 'Filter Categories' : 'Filtruj Kategorie')
                : (appLang === 'en' ? 'Filter Blog Tags' : 'Filtruj Tagi Wpisów')
            }
            tabIndex={-1}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-h-[82dvh] bg-[var(--bg-1)] border-t border-[var(--border-strong)] flex flex-col shadow-2xl animate-ui-sheet"
          >
              <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border)] bg-[var(--bg-0)]">
                <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider text-white">
                  <SlidersHorizontal size={14} className="text-theme-accent" />
                  <span>
                    {activeWorkspaceTab === 'projects'
                      ? (appLang === 'en' ? 'Filter Categories' : 'Filtruj Kategorie')
                      : (appLang === 'en' ? 'Filter Blog Tags' : 'Filtruj Tagi Wpisów')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsMobileSidebarOpen(false)}
                  aria-label={appLang === 'en' ? 'Close filter drawer' : 'Zamknij panel filtrów'}
                  className="h-11 w-11 flex items-center justify-center text-[var(--text-dim)] hover:text-white cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="overflow-y-auto modal-scroll-safe p-3 space-y-1 font-sans text-sm">
                {activeWorkspaceTab === 'projects' ? (() => {
                  const activeMobileCats = sortedCategories.filter(
                    (catSpec) => (categoryCounts[catSpec.key] || 0) > 0 || selectedCategory === catSpec.key
                  );
                  const emptyMobileCats = sortedCategories.filter(
                    (catSpec) => (categoryCounts[catSpec.key] || 0) === 0 && selectedCategory !== catSpec.key
                  );
                  return (
                    <>
                      <button
                        type="button"
                        onClick={() => { setSelectedCategory('all'); setIsMobileSidebarOpen(false); }}
                        className={`w-full min-h-[44px] flex items-center justify-between pl-3 pr-3 border-l-2 font-medium ${
                          selectedCategory === 'all'
                            ? 'bg-theme-accent/[0.08] border-theme-accent text-theme-accent font-semibold'
                            : 'border-transparent text-[var(--text)]/90 hover:bg-[var(--bg-2)]'
                        }`}
                      >
                        <span>{appLang === 'en' ? 'All projects' : 'Wszystkie'}</span>
                        <span className="font-mono tabular-nums text-xs">{categoryCounts.all || 0}</span>
                      </button>

                      {activeMobileCats.map((catSpec) => {
                        const count = categoryCounts[catSpec.key] || 0;
                        const isSelected = selectedCategory === catSpec.key;
                        const label = appLang === 'en' ? catSpec.labelEn : catSpec.labelPl;
                        return (
                          <button
                            key={catSpec.key}
                            type="button"
                            onClick={() => { setSelectedCategory(catSpec.key); setIsMobileSidebarOpen(false); }}
                            className={`w-full min-h-[44px] flex items-center justify-between pl-3 pr-3 border-l-2 font-medium ${
                              isSelected
                                ? 'bg-theme-accent/[0.08] border-theme-accent text-theme-accent font-semibold'
                                : 'border-transparent text-[var(--text)] hover:bg-[var(--bg-2)]'
                            }`}
                          >
                            <span>{label}</span>
                            <span className="font-mono tabular-nums text-xs">{count}</span>
                          </button>
                        );
                      })}

                      {emptyMobileCats.length > 0 && (
                        <div className="pt-1.5 mt-1 border-t border-[var(--border)]">
                          <button
                            type="button"
                            onClick={() => setShowEmptyCategories((prev) => !prev)}
                            aria-expanded={showEmptyCategories}
                            className="w-full min-h-[40px] flex items-center justify-between px-3 text-xs font-sans font-medium text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer"
                          >
                            <span>
                              {showEmptyCategories
                                ? (appLang === 'en' ? `Hide empty (${emptyMobileCats.length})` : `Ukryj puste (${emptyMobileCats.length})`)
                                : (appLang === 'en' ? `Show empty categories (${emptyMobileCats.length})` : `Pokaż puste kategorie (${emptyMobileCats.length})`)}
                            </span>
                            <ChevronDown size={14} className={`transition-transform ${showEmptyCategories ? 'rotate-180' : ''}`} />
                          </button>

                          {showEmptyCategories &&
                            emptyMobileCats.map((catSpec) => {
                              const label = appLang === 'en' ? catSpec.labelEn : catSpec.labelPl;
                              return (
                                <button
                                  key={catSpec.key}
                                  type="button"
                                  aria-disabled="true"
                                  onClick={() => { setSelectedCategory(catSpec.key); setIsMobileSidebarOpen(false); }}
                                  className="w-full min-h-[44px] flex items-center justify-between pl-3 pr-3 border-l-2 border-transparent text-[var(--text-dim)] opacity-45"
                                >
                                  <span>{label}</span>
                                  <span className="font-mono tabular-nums text-xs">0</span>
                                </button>
                              );
                            })}
                        </div>
                      )}
                    </>
                  );
                })() : (
                  <div className="tag-cloud p-1">
                    {blogTagCounts.map(({ tag, count }) => {
                      const isSelected = selectedBlogTag === tag;
                      return (
                        <button
                          key={tag}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => {
                            setSelectedBlogTag(isSelected ? 'all' : tag);
                            setIsMobileSidebarOpen(false);
                          }}
                          className="tag-chip min-h-[38px]"
                        >
                          <span>#{tag}</span>
                          <span className="tag-chip__count">{count}</span>
                        </button>
                      );
                    })}
                    {selectedBlogTag !== 'all' && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedBlogTag('all');
                          setIsMobileSidebarOpen(false);
                        }}
                        className="tag-chip min-h-[38px] text-[var(--text-dim)] hover:text-[var(--text)]"
                      >
                        <X size={12} aria-hidden="true" />
                        <span>{appLang === 'en' ? 'Clear' : 'Wyczyść'}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="p-3 border-t border-[var(--border)] bg-[var(--bg-0)] pb-[max(0.75rem,env(safe-area-inset-bottom,0px))]">
                <button
                  type="button"
                  onClick={() => setIsMobileSidebarOpen(false)}
                  className="w-full h-11 bg-[#1d4ed8] hover:bg-[#1e40af] text-white font-sans font-semibold text-sm cursor-pointer"
                >
                  {appLang === 'en' ? 'Done' : 'Gotowe'}
                </button>
              </div>
          </div>
        </div>
      )}

      {/* 10. GitHub Token Config Modal */}
      {isTokenModalOpen && (
        <div
          id="token_modal_backdrop"
          className="modal-overlay z-50 animate-ui-fade"
        >
          <div
            onClick={() => setIsTokenModalOpen(false)}
            className="fixed inset-0 bg-[var(--backdrop)] backdrop-blur-[4px] touch-none overscroll-none"
          />
          <div
            ref={tokenModalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="token_modal_title"
            tabIndex={-1}
            id="token_modal_window"
            className="modal-window modal-window--sm bg-theme-bg1 border border-theme-border relative shadow-[0_0_0_1px_rgba(2,6,23,0.6),0_24px_60px_-12px_rgba(2,6,23,0.9),0_0_120px_rgba(2,6,23,0.6)] animate-ui-pop"
            onClick={(e) => e.stopPropagation()}
          >
              {/* Header */}
              <div className="modal__header flex items-center justify-between gap-2.5 border-b border-theme-border px-4 sm:px-5 pt-3.5 sm:pt-4 pb-3 bg-theme-bg1">
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <div className="p-1.5 bg-amber-950/60 border border-amber-700/60 text-amber-400 shrink-0 mt-0.5 rounded-[6px]">
                    <Lock size={13} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 id="token_modal_title" className="text-xs sm:text-[13px] font-bold font-mono text-white tracking-wider uppercase leading-snug truncate">
                        {appLang === 'en' ? 'ADMIN ACCESS CONSOLE' : 'KONSOLA ADMINISTRATORA'}
                      </h3>
                      <span className="text-[11px] uppercase px-1.5 py-0.5 rounded-[6px] bg-amber-500/20 border border-amber-500/50 text-amber-300 font-bold font-mono whitespace-nowrap shrink-0 leading-none">
                        {appLang === 'en' ? 'ADMIN ONLY' : 'DLA ADMINA'}
                      </span>
                    </div>
                    <p className="modal__subtitle text-[11px] font-mono text-amber-400/90 uppercase tracking-tight mt-0.5 leading-snug truncate">
                      {appLang === 'en' ? 'Private Repositories Synchronization' : 'Synchronizacja Prywatnych Repozytoriów'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  id="close_token_modal_btn"
                  onClick={() => setIsTokenModalOpen(false)}
                  aria-label={appLang === 'en' ? 'Close (Esc)' : 'Zamknij (Esc)'}
                  className="w-10 h-10 flex items-center justify-center rounded-[6px] border border-[var(--border)] bg-[var(--bg-2)] text-[var(--text-dim)] hover:text-[#f87171] hover:border-[#f87171] hover:bg-[#f87171]/[0.08] focus-visible:text-[#f87171] focus-visible:border-[#f87171] transition-colors cursor-pointer shrink-0"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="modal__body modal-scroll-safe p-3.5 sm:p-5 scrollbar-thin scrollbar-thumb-neutral-800">
              {/* Admin Notice */}
              <div className="mb-3 p-2.5 bg-amber-950/20 border border-amber-800/40 text-[11px] font-sans leading-relaxed text-amber-200/90 flex items-start gap-2">
                <ShieldCheck size={14} className="text-amber-400 shrink-0 mt-0.5" />
                <p>
                  {appLang === 'en'
                    ? "This administrative tool is reserved for the repository author (tomekdot) to authorize GitHub API queries with private repo scope."
                    : "To narzędzie administracyjne jest przeznaczone dla autora repozytoriów (tomekdot), aby autoryzować zapytania GitHub API do prywatnych projektów."}
                </p>
              </div>

              {/* Description */}
              <p className="text-xs text-[var(--text)]/90 leading-relaxed mb-3 font-sans">
                {appLang === 'en' 
                  ? "Public visitors only ever see public repositories. Authenticating with your GitHub Personal Access Token (PAT) unlocks and fetches your private repositories live on this device."
                  : "Odwiedzający widzą wyłącznie publiczne repozytoria. Podanie Twojego tokenu GitHub PAT odblokowuje i pobiera na żywo prywatne projekty tylko w Twojej przeglądarce."}
              </p>

              {/* Scope Warning Info Card */}
              <details className="mb-3 border border-theme-border bg-theme-bg2/60 transition-all">
                <summary className="p-2 text-amber-400 font-mono text-[11px] leading-relaxed cursor-pointer select-none flex items-center justify-between hover:bg-theme-bg3 transition-colors">
                  <span className="font-bold uppercase tracking-wider">{appLang === 'en' ? '🔒 TOKEN SCOPE PERMISSIONS' : '🔒 WYMAGANE UPRAWNIENIA TOKENU'}</span>
                  <span className="text-[11px] opacity-75 font-mono">▸</span>
                </summary>
                <div className="p-2 border-t border-theme-border text-amber-200/85 font-sans text-[11px] leading-normal bg-theme-bg0">
                  {appLang === 'en'
                    ? "Classic Tokens require the full 'repo' scope. Fine-Grained Tokens require read access for 'Repository contents' and 'Metadata'. The token is stored exclusively in your browser's localStorage."
                    : "Klasyczne tokeny wymagają uprawnienia 'repo'. Fine-Grained Tokens wymagają uprawnień do odczytu 'Repository contents' oraz 'Metadata'. Token jest zapisywany wyłącznie lokalnie w Twojej przeglądarce."}
                </div>
              </details>

              {/* Dynamic Authentication Feedback Cards */}
              {tokenError && (
                <div role="alert" className="mb-3 p-2.5 bg-red-950/40 border border-red-800/80 text-red-300 font-mono text-[11px] leading-relaxed">
                  <strong className="text-red-400 uppercase tracking-wider text-[11px]">{appLang === 'en' ? 'AUTH ERROR:' : 'BŁĄD AUTORYZACJI:'}</strong>
                  <p className="mt-0.5 selection:bg-red-900 leading-normal">{tokenError}</p>
                </div>
              )}

              {apiUser && !tokenError && (
                <div className="mb-3 p-2.5 bg-emerald-950/30 border border-emerald-800/85 text-emerald-300 font-mono text-[11px] leading-relaxed flex flex-wrap items-center justify-between gap-1.5">
                  <div className="min-w-0">
                    <strong className="text-emerald-400 uppercase tracking-wider text-[11px]">{appLang === 'en' ? 'ADMIN CONNECTED:' : 'ADMIN ZALOGOWANY:'}</strong>
                    <span className="ml-1.5 text-white font-bold break-all">{apiUser}</span>
                  </div>
                  <span className="text-[11px] bg-emerald-950 text-emerald-300 px-1.5 py-0.5 border border-emerald-800/50 rounded-none uppercase font-bold tracking-widest whitespace-nowrap shrink-0">AUTHORIZED</span>
                </div>
              )}

              {/* Sync Statistics Summary */}
              {syncStats.lastSync && (
                <div className="mb-3 p-2.5 bg-theme-bg2 border border-theme-border font-mono text-[11px] leading-normal select-none">
                  <div className="text-theme-accent font-bold uppercase tracking-wider mb-1.5 text-[11px] flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-theme-accent inline-block" />
                    <span>{appLang === 'en' ? 'ADMIN SYNC SUMMARY' : 'PODSUMOWANIE SYNCHRONIZACJI'}</span>
                  </div>
                  <div className="flex justify-between border-b border-theme-border py-0.5">
                    <span className="text-[var(--text-dim)]">{appLang === 'en' ? 'Last sync:' : 'Ostatnia synch.:'}</span>
                    <span className="text-white font-semibold tabular-nums">{syncStats.lastSync}</span>
                  </div>
                  <div className="flex justify-between border-b border-theme-border py-0.5">
                    <span className="text-[var(--text-dim)]">{appLang === 'en' ? 'Public:' : 'Publiczne:'}</span>
                    <span className="text-white font-semibold tabular-nums">{syncStats.publicCount}</span>
                  </div>
                  <div className="flex justify-between py-0.5">
                    <span className="text-[var(--text-dim)]">{appLang === 'en' ? 'Private / Hidden:' : 'Prywatne / Ukryte:'}</span>
                    <span className="text-theme-accent font-bold tabular-nums">{syncStats.privateCount}</span>
                  </div>
                </div>
              )}

              {/* Creator Toolbox */}
              {apiUser && apiUser.toLowerCase() === 'tomekdot' && syncStats.lastSync && (
                <div className="mb-3 p-2.5 bg-amber-950/10 border border-amber-800/30 font-mono text-[11px] leading-relaxed">
                  <div className="text-amber-400 font-bold uppercase tracking-wider mb-1.5 text-[11px] flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400 inline-block" />
                    <span>{appLang === 'en' ? 'OWNER TOOLBOX (TOMEKDOT)' : 'NARZĘDZIA WŁAŚCICIELA'}</span>
                  </div>
                  
                  <div className="mb-2 p-2 bg-theme-bg2 border border-theme-border flex justify-between items-center text-[11px]">
                    <span className="text-[var(--text-dim)] uppercase tracking-wide">
                      {appLang === 'en' ? 'Public Visibility:' : 'Publiczna Widoczność:'}
                    </span>
                    <span className="px-1.5 py-0.5 rounded-none font-bold uppercase tracking-widest bg-emerald-950/60 text-emerald-400 border border-emerald-800/60">
                      {appLang === 'en' ? 'LOCKED (PAT ONLY)' : 'TYLKO Z TOKENEM'}
                    </span>
                  </div>

                  <p className="text-[11px] font-sans text-[var(--text)]/90 leading-normal mb-2.5">
                    {appLang === 'en'
                      ? "Private repositories are never stored in static builds and only load live while your GitHub PAT is connected in this browser."
                      : "Prywatne repozytoria nie są zapisywane w kodzie strony — ładują się na żywo wyłącznie po podaniu Twojego tokenu GitHub PAT."}
                  </p>
                  
                  <div className="space-y-1.5">
                    <button
                      type="button"
                      onClick={handleExportRepos}
                      className="w-full text-center py-1.5 bg-amber-950/60 hover:bg-amber-900 border border-amber-600 hover:border-amber-400 text-amber-200 transition-all cursor-pointer font-bold uppercase tracking-wider text-[11px]"
                    >
                      {exportSuccess === 'copied' 
                        ? (appLang === 'en' ? 'COPIED TO CLIPBOARD' : 'SKOPIOWANO DO SCHOWKA') 
                        : (appLang === 'en' ? 'COPY REPOS FOR DATA.TS' : 'SKOPIUJ REPOS DO DATA.TS')}
                    </button>

                    <button
                      type="button"
                      onClick={handleDownloadJSON}
                      className="w-full text-center py-1.5 bg-theme-bg2 hover:bg-theme-bg3 border border-theme-border text-[var(--text)] transition-all cursor-pointer font-semibold uppercase tracking-wider text-[11px]"
                    >
                      {exportSuccess === 'downloaded' 
                        ? (appLang === 'en' ? 'DOWNLOADED' : 'POBRANO') 
                        : (appLang === 'en' ? 'DOWNLOAD REPOS.JSON' : 'POBIERZ REPOS.JSON')}
                    </button>
                  </div>
                </div>
              )}

              {/* Input */}
              <div className="space-y-3 font-mono">
                <div>
                  <div className="flex flex-wrap justify-between items-center gap-1 mb-1">
                    <label htmlFor="token_input" className="block text-[11px] uppercase tracking-wider text-amber-400 font-bold">
                      {appLang === 'en' ? 'Admin Personal Access Token' : 'Osobisty Token Dostępu Admina (PAT)'}
                    </label>
                    <span className="text-[11px] text-[var(--text-dim)] font-mono whitespace-nowrap">
                      {appLang === 'en' ? 'Local storage only' : 'Tylko pamięć lokalna'}
                    </span>
                  </div>
                  <input
                    type="password"
                    id="token_input"
                    value={tempTokenValue}
                    onChange={(e) => setTempTokenValue(e.target.value)}
                    placeholder="ghp_************************************"
                    className="w-full bg-theme-bg0 border border-theme-border focus:border-amber-500 focus:ring-0 px-2.5 py-2 text-xs outline-none text-white font-mono placeholder:text-[var(--text-dim)]/65"
                  />
                </div>

                {/* Actions */}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const normalized = saveStoredGithubToken(tempTokenValue);
                      setTempTokenValue(normalized);
                      if (normalized) {
                        setHasGithubToken(true);
                        setHidePrivate(false);
                      } else {
                        purgePrivateReposFromClient();
                      }
                      setIsTokenModalOpen(false);
                      fetchGitHubData(true);
                    }}
                    className="flex-1 py-2 bg-amber-950/40 border border-amber-600/80 text-amber-400 hover:bg-amber-500 hover:text-black font-bold uppercase tracking-wider text-xs transition-all cursor-pointer inline-flex items-center justify-center gap-1.5"
                  >
                    <Lock size={12} />
                    <span>{appLang === 'en' ? 'AUTHORIZE & SYNC' : 'AUTORYZUJ I SYNCHRONIZUJ'}</span>
                  </button>

                  {hasGithubToken && (
                    <button
                      type="button"
                      onClick={() => {
                        purgePrivateReposFromClient();
                        setTempTokenValue('');
                        setIsTokenModalOpen(false);
                        fetchGitHubData(true);
                      }}
                      aria-label={appLang === 'en' ? 'Disconnect Admin Token' : 'Odłącz Token Admina'}
                      className="px-3 py-2 border border-red-900 text-red-400 hover:bg-theme-bg3 transition-all font-semibold uppercase tracking-wider text-xs cursor-pointer inline-flex items-center justify-center"
                      title={appLang === 'en' ? 'Disconnect Admin Token' : 'Odłącz Token Admina'}
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>

                <div className="pt-2 border-t border-theme-border flex items-center justify-between gap-2 text-[11px] font-sans">
                  <span className="text-[var(--text-dim)]">
                    {appLang === 'en' ? 'Looking to connect your own AI key?' : 'Chcesz podłączyć własny klucz AI?'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setIsTokenModalOpen(false);
                      setIsLocalEnvModalOpen(true);
                    }}
                    className="font-mono font-bold text-theme-accent hover:underline cursor-pointer shrink-0"
                  >
                    {appLang === 'en' ? 'Connect AI key →' : 'Połącz klucz AI →'}
                  </button>
                </div>
              </div>
              </div>
          </div>
        </div>
      )}

      <GlobalTooltip />
    </div>
  );
}
