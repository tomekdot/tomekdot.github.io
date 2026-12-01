/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect, useCallback, useRef, Suspense } from 'react';
import { motion, AnimatePresence } from 'motion/react';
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
  Key,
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
  MoreHorizontal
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
import { useFocusTrap } from './hooks/useFocusTrap';
import { lazyWithRetry, safeDateYmd, safeRepoYear, safeTimeMs, sanitizeRepo } from './lib/repoUtils';

// Lazy-load heavy modals and console with automatic retry on transient chunk failure
const RepoModal = lazyWithRetry(() => import('./components/RepoModal'));
const BlogModal = lazyWithRetry(() => import('./components/BlogModal'));
const DeveloperStatsModal = lazyWithRetry(() => import('./components/DeveloperStatsModal'));
const BlogStatsModal = lazyWithRetry(() => import('./components/BlogStatsModal'));
const GalaxyGraphModal = lazyWithRetry(() => import('./components/GalaxyGraphModal'));
const TerminalConsole = lazyWithRetry(() => import('./components/TerminalConsole'));
const CommandPalette = lazyWithRetry(() => import('./components/CommandPalette'));

function ModalLoadingFallback({ lang }: { lang: 'en' | 'pl' }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#050a19]/75 backdrop-blur-[4px] pointer-events-auto">
      <div className="bg-theme-bg1 border border-theme-border px-4 py-3 flex items-center gap-2.5 font-mono text-xs text-theme-accent shadow-[0_0_0_1px_rgba(2,6,23,0.6),0_24px_60px_-12px_rgba(2,6,23,0.9)]">
        <RefreshCw size={14} className="animate-spin shrink-0" />
        <span>{lang === 'en' ? 'Loading module...' : 'Ładowanie widoku...'}</span>
      </div>
    </div>
  );
}

export default function App() {
  const [activeWorkspaceTab, setActiveWorkspaceTab] = useState<'projects' | 'blog'>('projects');
  const [selectedBlogPost, setSelectedBlogPost] = useState<BlogPost | null>(null);
  const [blogSearchQuery, setBlogSearchQuery] = useState('');
  const [selectedBlogTag, setSelectedBlogTag] = useState<string>('all');
  const [blogSortBy, setBlogSortBy] = useState<'latest' | 'readingTime' | 'title'>('latest');
  const [blogViewLayout, setBlogViewLayout] = useState<'grid' | 'compact' | 'grouped'>('grid');
  const [isStatsModalOpen, setIsStatsModalOpen] = useState(false);
  const [isBlogStatsModalOpen, setIsBlogStatsModalOpen] = useState(false);
  const [blogStatsTargetPostId, setBlogStatsTargetPostId] = useState<string | null>(null);
  const [blogStatsInitialTab, setBlogStatsInitialTab] = useState<'synthesis' | 'analytics' | 'interactive_chat'>('synthesis');
  const [blogStatsInitialVersionMode, setBlogStatsInitialVersionMode] = useState<'v2_ai' | 'v1_draft' | 'diff'>('v2_ai');
  const [blogStatsInitialPrompt, setBlogStatsInitialPrompt] = useState<string | null>(null);
  const [blogStatsOpenKey, setBlogStatsOpenKey] = useState<number>(0);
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
  const [sortBy, setSortBy] = useState<'name' | 'stars' | 'year' | 'year-asc' | 'commits'>('stars');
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

  const selectThemeMode = useCallback((nextMode: ThemeMode) => {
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
  const [isTerminalOpen, setIsTerminalOpen] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const [activeSection, setActiveSection] = useState<'none' | 'featured' | 'projects' | 'journal'>('none');
  const [activeFeaturedIndex, setActiveFeaturedIndex] = useState(0);
  const tokenModalRef = useRef<HTMLDivElement | null>(null);
  const mobileFilterSheetRef = useRef<HTMLDivElement | null>(null);
  const mobileMoreRef = useRef<HTMLDivElement | null>(null);
  const featuredCarouselRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => { if (selectedRepo) setRepoMounted(true); }, [selectedRepo]);
  useEffect(() => { if (selectedBlogPost) setBlogMounted(true); }, [selectedBlogPost]);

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

  // Defer modal chunks prefetch gently on browser idle with safe catches to avoid concurrent dev optimizeDeps races on first click
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const prefetch = () => {
      void import('./components/RepoModal').catch(() => {});
      void import('./components/BlogModal').catch(() => {});
      void import('./components/DeveloperStatsModal').catch(() => {});
      void import('./components/BlogStatsModal').catch(() => {});
      void import('./components/GalaxyGraphModal').catch(() => {});
    };

    let idleId: number | undefined;
    let timerId: number | undefined;
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };

    if (typeof win.requestIdleCallback === 'function') {
      idleId = win.requestIdleCallback(prefetch, { timeout: 2500 });
    } else {
      timerId = window.setTimeout(prefetch, 1500);
    }

    return () => {
      if (idleId !== undefined && typeof win.cancelIdleCallback === 'function') {
        win.cancelIdleCallback(idleId);
      }
      if (timerId !== undefined) {
        window.clearTimeout(timerId);
      }
    };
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
    const cached = localStorage.getItem('github_repos_cache');
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed
            .filter((r: any) => {
              if (!r || typeof r.name !== 'string') return false;
              const isBlacklisted = REPO_BLACKLIST.some(b => b.toLowerCase() === r.name.toLowerCase());
              return !isBlacklisted;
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
                  cachedNameLower === 'skills-arena' ||
                  cachedNameLower.includes('skill') ||
                  cachedNameLower.includes('agent')
                );
              const resolvedCat = base
                ? base.cat
                : isMisclassifiedSkillOrAgent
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
        return !isBlacklisted;
      })
      .map(r => {
        const isPrivateOrAcademic = r.isPrivate || r.cat.includes('kul');
        const formatted = sanitizeRepo({
          ...r,
          cat: r.cat,
          isPrivate: isPrivateOrAcademic,
          isContributed: r.isContributed || CONTRIBUTED_FORKS.some(cf => cf.toLowerCase() === r.name.toLowerCase()),
          stars: isPrivateOrAcademic ? 0 : r.stars,
          commitsCount: isPrivateOrAcademic ? 0 : r.commitsCount
        });
        return autoEnrichRepo(formatted);
      });
  });
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncFailed, setSyncFailed] = useState(false);
  const [exportSuccess, setExportSuccess] = useState<string | null>(null);
  const [apiUser, setApiUser] = useState<string | null>(() => {
    return localStorage.getItem('github_api_user') || null;
  });
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [hidePrivate, setHidePrivate] = useState<boolean>(() => {
    // 1. Check URL query parameters (e.g. ?show_private=true)
    const params = new URLSearchParams(window.location.search);
    const queryParam = params.get('show_private');
    if (queryParam === 'true' || queryParam === '1') {
      return false;
    }
    if (queryParam === 'false' || queryParam === '0') {
      return true;
    }
    // 2. Check static config from src/data.ts
    if (SHOW_PRIVATE_REPOS_TO_PUBLIC) {
      return false;
    }
    // 3. Default to true: only public repositories are visible on initial load
    return true;
  });
  const [isTokenModalOpen, setIsTokenModalOpen] = useState(false);
  const [tempTokenValue, setTempTokenValue] = useState(() => {
    return localStorage.getItem('github_personal_token') || '';
  });
  const [hasGithubToken, setHasGithubToken] = useState(() => {
    return !!localStorage.getItem('github_personal_token');
  });
  const [syncStats, setSyncStats] = useState<{
    lastSync: string | null;
    publicCount: number;
    privateCount: number;
  }>(() => {
    const cached = localStorage.getItem('github_sync_stats');
    if (cached) {
      try {
        return JSON.parse(cached);
      } catch (e) {}
    }
    return { lastSync: null, publicCount: 0, privateCount: 0 };
  });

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

  // Live GitHub API synchronizer (independent of UI language changes)
  const fetchGitHubData = useCallback(async (forced = false) => {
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

      const token = localStorage.getItem('github_personal_token') || '';
      const headers: Record<string, string> = {
        'Accept': 'application/vnd.github+json'
      };
      if (token) {
        headers['Authorization'] = `token ${token}`;
      }

      // If token is present, let's verify identity first to make sure the token is valid
      if (token) {
        try {
          const userRes = await fetch('https://api.github.com/user', { headers });
          if (!userRes.ok) {
            console.error('GitHub authentication verify failed with status:', userRes.status);
            if (userRes.status === 401) {
              setTokenError(langNow === 'en' 
                ? 'Invalid token (401). Verify if the token is correct, not expired, and has correct scopes.' 
                : 'Błędny token (401). Sprawdź, czy token jest poprawny, nie wygasł i posiada odpowiedni zakres uprawnień.');
            } else {
              setTokenError(langNow === 'en' 
                ? `GitHub API Auth Error (${userRes.status})` 
                : `Błąd autoryzacji API GitHub (${userRes.status})`);
            }
            setSyncFailed(true);
            setIsSyncing(false);
            return;
          }
          const userData = await userRes.json();
          if (userData && userData.login) {
            if (userData.login.toLowerCase() !== 'tomekdot') {
              setTokenError(langNow === 'en' 
                ? "Access denied. Only the portfolio owner ('tomekdot') can synchronize private repositories." 
                : "Brak dostępu. Tylko właściciel portfolio ('tomekdot') może synchronizować prywatne projekty.");
              localStorage.removeItem('github_personal_token');
              localStorage.removeItem('github_api_user');
              setHasGithubToken(false);
              setApiUser(null);
              setSyncFailed(true);
              setIsSyncing(false);
              return;
            }
            setApiUser(userData.login);
            localStorage.setItem('github_api_user', userData.login);
          }
        } catch (e) {
          console.error('Error during GitHub token verification:', e);
          setTokenError(langNow === 'en' ? 'Connection error.' : 'Błąd połączenia z API.');
          setSyncFailed(true);
          setIsSyncing(false);
          return;
        }
      } else {
        setApiUser(null);
        localStorage.removeItem('github_api_user');
      }

      // If token is present, we fetch from 'user/repos' with pagination of up to 2 pages (up to 200 repos) 
      // Fetch all pages (up to 500 repos = 5 pages of 100 items) sorted by 'updated'
      let data: any[] = [];
      const fetchPages = async (baseUrl: string) => {
        const results: any[] = [];
        for (let page = 1; page <= 5; page++) {
          try {
            const separator = baseUrl.includes('?') ? '&' : '?';
            const res = await fetch(`${baseUrl}${separator}per_page=100&page=${page}&sort=updated`, { headers });
            if (!res.ok) {
              if (page === 1) throw new Error(`HTTP ${res.status}`);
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

      try {
        if (token) {
          data = await fetchPages('https://api.github.com/user/repos');
        } else {
          data = await fetchPages('https://api.github.com/users/tomekdot/repos');
        }
      } catch (err) {
        console.warn('GitHub API fetch failed, utilizing local fallback snapshot.', err);
        setSyncFailed(true);
        setIsSyncing(false);
        return;
      }

      // Proactively fetch context-aware-music-recommendation-system directly if missing.
      // This serves as an absolute bulletproof fallback if standard listings filter it out.
      if (token && Array.isArray(data)) {
        const targetRepoName = 'context-aware-music-recommendation-system';
        const alreadyFetched = data.some(r => r.name.toLowerCase() === targetRepoName.toLowerCase());
        if (!alreadyFetched) {
          try {
            const specificRes = await fetch(`https://api.github.com/repos/tomekdot/${targetRepoName}`, { headers });
            if (specificRes.ok) {
              const specificData = await specificRes.json();
              data.push(specificData);
            }
          } catch {
            // Silent fallback when specific private endpoint is unavailable
          }
        }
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
            if (cacheMatch && cacheMatch.commitsCount > 0) {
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
            descPl: matchInStatic?.descPl || item.description || matchInStatic?.desc || '',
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

        // When GitHub token is active, GitHub API is the authoritative live source!
        // Static REPOS are only preserved when unauthenticated (!token) for offline viewing.
        if (!token) {
          REPOS.forEach(staticRepo => {
            const isBlacklisted = REPO_BLACKLIST.some(b => b.toLowerCase() === staticRepo.name.toLowerCase());
            if (isBlacklisted) return;

            const key = staticRepo.name.toLowerCase();
            const staticSlug = staticRepo.url ? staticRepo.url.split('/').pop()?.toLowerCase() : key;

            const existsInMap = processedMap.has(key) || (staticSlug && processedMap.has(staticSlug));
            if (!existsInMap) {
              const isPrivateOrAcademic = staticRepo.isPrivate || staticRepo.cat.includes('kul');
              if (isPrivateOrAcademic) {
                processedMap.set(key, autoEnrichRepo(sanitizeRepo(staticRepo)));
              }
            }
          });
        }

        const finalRepos = Array.from(processedMap.values());

        localStorage.setItem('github_repos_cache', JSON.stringify(finalRepos));

        // Calculate dynamic sync stats
        const publicCount = finalRepos.filter(r => !r.isPrivate).length;
        const privateCount = finalRepos.filter(r => r.isPrivate).length;
        const statsObj = {
          lastSync: new Date().toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
          publicCount,
          privateCount
        };
        localStorage.setItem('github_sync_stats', JSON.stringify(statsObj));
        setSyncStats(statsObj);

        setHasCachedData(true);
        setReposList(finalRepos);
      }
    } catch (err) {
      console.warn('Network issue while accessing GitHub repository indexes. Utilizing local data snapshot gracefully.', err);
      setSyncFailed(true);
    } finally {
      setIsSyncing(false);
    }
  }, []);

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
  const categoryCounts = useMemo(() => {
    const visibleList = reposList.filter(repo => {
      return !hidePrivate || !repo.isPrivate;
    });
    const counts: Record<string, number> = {
      all: visibleList.length
    };
    (Object.keys(CATEGORIES) as CategoryKey[]).forEach(catKey => {
      counts[catKey] = visibleList.filter(r => r.cat.includes(catKey)).length;
    });
    return counts;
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

  // Available min and max creation years across the complete repository portfolio
  const { minAvailableYear, maxAvailableYear, yearDistribution } = useMemo(() => {
    let min = 2021;
    let max = 2026;

    // Stable boundaries across the whole catalog
    reposList.forEach(r => {
      const yr = safeRepoYear(r);
      if (yr < min) min = yr;
      if (yr > max) max = yr;
    });

    // Histogram distribution for currently visible repositories
    const dist: Record<number, number> = {};
    visibleStatsRepos.forEach(r => {
      const yr = safeRepoYear(r);
      dist[yr] = (dist[yr] || 0) + 1;
    });

    return { minAvailableYear: min, maxAvailableYear: max, yearDistribution: dist };
  }, [reposList, visibleStatsRepos]);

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

  // Extract all unique blog tags dynamically
  const allBlogTags = useMemo(() => {
    const tags = new Set<string>();
    BLOG_POSTS.forEach(post => {
      post.tags.forEach(t => tags.add(t));
    });
    return Array.from(tags).sort();
  }, []);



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
    const preferredOrder = ['goaladvent-dev', 'hermes-skills', 'pyplanet-plugins'];
    const picked: Repository[] = [];
    const seen = new Set<string>();

    preferredOrder.forEach((target) => {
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

  const jumpToSection = useCallback((sectionId: string) => {
    if (sectionId === 'projects') {
      setActiveWorkspaceTab('projects');
      setActiveSection('projects');
      window.setTimeout(() => {
        document.getElementById('workspace_section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 40);
    } else if (sectionId === 'journal' || sectionId === 'blog') {
      setActiveWorkspaceTab('blog');
      setActiveSection('journal');
      window.setTimeout(() => {
        document.getElementById('workspace_section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 40);
    } else if (sectionId === 'featured') {
      setActiveSection('featured');
      document.getElementById('featured')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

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
      if (!activeSelectedRepo || !isRepoMinimized || r.name.toLowerCase() !== activeSelectedRepo.name.toLowerCase()) {
        pushRepoItem(r, false);
      }
    });

    if (selectedBlogPost && isBlogMinimized) {
      pushBlogItem(selectedBlogPost, true);
    }
    minimizedExtraPosts.forEach((p) => {
      if (!selectedBlogPost || !isBlogMinimized || p.id !== selectedBlogPost.id) {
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

  const handleFeaturedScroll = useCallback(() => {
    const el = featuredCarouselRef.current;
    if (!el || featuredRepos.length === 0) return;
    const firstCard = el.firstElementChild as HTMLElement | null;
    const step = (firstCard?.offsetWidth || 280) + 12;
    const nextIdx = Math.max(0, Math.min(featuredRepos.length - 1, Math.round(el.scrollLeft / step)));
    setActiveFeaturedIndex(nextIdx);
  }, [featuredRepos.length]);

  const scrollToFeaturedCard = useCallback((idx: number) => {
    const el = featuredCarouselRef.current;
    if (!el) return;
    const target = el.children[idx] as HTMLElement | undefined;
    if (target) {
      el.scrollTo({ left: target.offsetLeft - el.offsetLeft, behavior: 'smooth' });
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

  // Global Ctrl/Cmd+K shortcut for Command Palette
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteMounted(true);
        setIsCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  // IntersectionObserver for section active state in navbar
  useEffect(() => {
    if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') return;
    const heroEl = document.getElementById('app_profile_hero');
    const featuredEl = document.getElementById('featured');
    const workspaceEl = document.getElementById('workspace_section');
    if (!heroEl && !featuredEl && !workspaceEl) return;

    const handleTopReset = () => {
      if (window.scrollY <= 16) {
        setActiveSection('none');
      }
    };
    handleTopReset();

    const observer = new IntersectionObserver(
      (entries) => {
        if (window.scrollY <= 16) {
          setActiveSection('none');
          return;
        }
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          if (entry.target.id === 'app_profile_hero') {
            setActiveSection('none');
          } else if (entry.target.id === 'featured') {
            setActiveSection('featured');
          } else if (entry.target.id === 'workspace_section') {
            setActiveSection(activeWorkspaceTab === 'blog' ? 'journal' : 'projects');
          }
        }
      },
      { rootMargin: '-40% 0px -55% 0px', threshold: 0 }
    );

    if (heroEl) observer.observe(heroEl);
    if (featuredEl) observer.observe(featuredEl);
    if (workspaceEl) observer.observe(workspaceEl);
    window.addEventListener('scroll', handleTopReset, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', handleTopReset);
    };
  }, [activeWorkspaceTab]);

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
      if (found) {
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
    <div className="min-h-screen min-h-[100dvh] bg-transparent text-editorial-text font-sans flex flex-col justify-between overflow-x-clip selection:bg-editorial-accent selection:text-editorial-bg border-2 sm:border-4 md:border-8 border-theme-border transition-colors duration-1000">
      
      {/* 1. Compact Sticky Header Toolbar (~56px) */}
      <nav id="top_app_navbar" className="sticky top-0 z-40 h-14 bg-theme-bg0/80 border-b border-theme-border shadow-[0_8px_24px_-8px_rgba(2,6,23,0.75)] px-3 sm:px-6 flex items-center justify-between gap-2 backdrop-blur-[8px] transition-colors duration-1000">
        <div className="flex items-center gap-3 sm:gap-5 min-w-0 shrink-0">
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="flex items-center gap-2 sm:gap-2.5 cursor-pointer group shrink-0"
            aria-label={appLang === 'en' ? 'Scroll to top' : 'Przewiń na górę'}
          >
            {!avatarError ? (
              <img 
                src="https://avatars.githubusercontent.com/tomekdot?s=80" 
                alt="tomekdot avatar mini" 
                width="28"
                height="28"
                loading="eager"
                decoding="async"
                onError={() => setAvatarError(true)}
                className="w-7 h-7 rounded-full border border-[var(--border-strong)] shrink-0"
              />
            ) : (
              <span className="w-7 h-7 rounded-full border border-[var(--border-strong)] bg-[var(--bg-2)] flex items-center justify-center font-mono text-[11px] font-bold text-theme-accent shrink-0">
                TD
              </span>
            )}
            <span translate="no" className="font-mono font-bold tracking-normal text-sm text-white group-hover:text-theme-accent transition-colors whitespace-nowrap shrink-0 notranslate">
              tomekdot
            </span>
          </button>

          {/* Desktop Section Anchor Links with IntersectionObserver active highlight */}
          <div className="hidden md:flex items-center gap-1 font-mono text-xs h-14">
            <button
              type="button"
              onClick={() => jumpToSection('featured')}
              className={`h-full px-3 flex items-center border-b-2 transition-colors cursor-pointer uppercase tracking-wider font-semibold whitespace-nowrap ${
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
              className={`h-full px-3 flex items-center border-b-2 transition-colors cursor-pointer uppercase tracking-wider font-semibold whitespace-nowrap ${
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
              className={`h-full px-3 flex items-center border-b-2 transition-colors cursor-pointer uppercase tracking-wider font-semibold whitespace-nowrap ${
                activeSection === 'journal'
                  ? 'border-theme-accent text-theme-accent'
                  : 'border-transparent text-[var(--text-dim)] hover:text-white'
              }`}
            >
              {appLang === 'en' ? 'Journal' : 'Dziennik'}
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Command Palette Trigger (Ctrl/Cmd + K) */}
          <button
            type="button"
            id="open_command_palette_btn"
            onClick={() => {
              setCommandPaletteMounted(true);
              setIsCommandPaletteOpen(true);
            }}
            aria-label={appLang === 'en' ? 'Command palette' : 'Paleta poleceń'}
            title={appLang === 'en' ? 'Command palette (Ctrl/Cmd+K)' : 'Paleta poleceń (Ctrl/Cmd+K)'}
            className="w-11 h-11 sm:w-auto sm:min-w-[44px] sm:px-3 flex items-center justify-center gap-1.5 text-[var(--text-dim)] hover:text-white border border-theme-border bg-theme-bg1 hover:bg-theme-bg2 hover:border-theme-accent/60 transition-colors font-mono cursor-pointer shrink-0 text-xs"
          >
            <Command size={15} className="text-theme-accent shrink-0" />
            <span className="hidden lg:inline font-semibold">⌘K</span>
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
              if (target === 'day') return <Sun size={size} className="text-theme-accent shrink-0" />;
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
                  className={`h-11 w-11 sm:w-auto sm:min-w-[44px] sm:px-3 flex items-center justify-center gap-1.5 text-[var(--text-dim)] hover:text-white border bg-theme-bg1 hover:bg-theme-bg2 transition-colors font-mono cursor-pointer shrink-0 text-xs font-bold ${
                    isThemeMenuOpen ? 'border-theme-accent text-white' : 'border-theme-border hover:border-theme-accent/60'
                  }`}
                >
                  {renderThemeIcon(themeMode === 'auto' ? resolvedThemeName : themeMode, 15)}
                  <span className="tracking-wider hidden sm:inline whitespace-nowrap">
                    {triggerLabel}
                  </span>
                  <ChevronDown size={12} className={`hidden sm:inline transition-transform duration-150 ${isThemeMenuOpen ? 'rotate-180 text-theme-accent' : 'opacity-70'}`} />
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
                className="absolute right-0 top-full mt-2 w-48 bg-theme-bg1 border border-theme-border-strong shadow-[0_16px_40px_-8px_rgba(2,6,23,0.9)] p-1.5 space-y-1 z-50 font-mono text-xs"
              >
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
      </nav>

      {/* 2. Compact Interactive Hero Profile Block (<= 55vh target) */}
      <header id="app_profile_hero" className="relative overflow-hidden border-b border-theme-border px-4 sm:px-6 md:px-8 py-5 sm:py-7 md:py-9 bg-transparent transition-colors duration-1000">
        <HeroBackdrop />
        <div className="relative z-10 flex flex-col sm:flex-row items-center sm:items-start gap-4 sm:gap-6 md:gap-8">
          {/* Avatar (64px mobile, 80px-96px desktop) with error monogram fallback */}
          <div className="w-16 h-16 sm:w-20 sm:h-20 md:w-24 md:h-24 rounded-full border-2 border-dashed border-theme-accent flex items-center justify-center p-1 shrink-0 bg-[var(--bg-1)]">
            {!avatarError ? (
              <img 
                className="w-full h-full rounded-full object-cover" 
                src="https://avatars.githubusercontent.com/tomekdot?s=182" 
                alt="tomekdot profile picture"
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
            <div className="min-w-0">
              <h1
                translate="no"
                className="text-[40px] sm:text-[52px] md:text-[60px] lg:text-[64px] font-extrabold tracking-[-0.02em] font-sans text-white leading-[1.02] [text-wrap:balance] notranslate"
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
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5 mt-4 sm:mt-5">
              <button
                type="button"
                id="hero_cta_projects"
                onClick={() => jumpToSection('projects')}
                className="h-11 sm:h-10 px-4 inline-flex items-center justify-center gap-2 bg-[#3b82f6] hover:bg-[#2563eb] text-white font-sans font-semibold tracking-normal text-sm transition-colors cursor-pointer shrink-0 shadow-sm"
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

              {/* Clean Status Chip alongside CTAs */}
              <div className="h-10 inline-flex items-center px-3 bg-[var(--bg-1)]/90 border border-[var(--border)] font-mono text-xs shrink-0">
                <button
                  type="button"
                  id="force_sync_btn"
                  onClick={() => !isSyncing && fetchGitHubData(true)}
                  disabled={isSyncing}
                  title={appLang === 'en' ? 'Data verified from GitHub API' : 'Dane zweryfikowane z GitHub API'}
                  aria-label={appLang === 'en' ? 'Data verified from GitHub API' : 'Dane zweryfikowane z GitHub API'}
                  className="inline-flex items-center gap-2 text-[var(--text)] hover:text-white cursor-pointer tabular-nums tracking-normal"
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
        </div>
      </header>

      {/* 2.5 Featured Projects & Live Constellation Preview (4 equal columns on desktop) */}
      <section
        id="featured"
        aria-label={appLang === 'en' ? 'Featured Projects and Knowledge Graph' : 'Wyróżnione projekty i graf wiedzy'}
        className="border-b border-theme-border bg-theme-bg0/75 px-4 sm:px-6 md:px-8 py-5 sm:py-6 transition-colors duration-1000"
      >
        <div className="flex items-center justify-between gap-3 mb-3.5">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles size={14} className="text-theme-accent shrink-0" />
            <h2 className="text-xs font-mono font-bold uppercase tracking-[0.2em] text-[var(--text)] truncate">
              {appLang === 'en' ? 'Featured Work' : 'Wyróżnione Projekty'}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => jumpToSection('projects')}
            className="text-xs font-mono text-theme-accent hover:text-[#7dd3fc] inline-flex items-center gap-1 cursor-pointer shrink-0 tracking-normal"
          >
            <span>{appLang === 'en' ? 'All repositories' : 'Wszystkie repozytoria'}</span>
            <ArrowRight size={12} />
          </button>
        </div>

        <div className="flex flex-col gap-3.5 sm:gap-4 lg:grid lg:grid-cols-4 lg:items-stretch">
          {/* 3 Pinned Featured Project Cards (horizontal snap ~82vw on mobile, 3-col on md, direct columns of 4-col grid on lg+) */}
          <div
            ref={featuredCarouselRef}
            onScroll={handleFeaturedScroll}
            className="flex overflow-x-auto snap-x snap-mandatory gap-3 pb-1 md:pb-0 md:grid md:grid-cols-3 md:gap-4 md:overflow-visible scrollbar-none lg:contents"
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
                  className="w-[82vw] max-w-[320px] shrink-0 md:w-auto md:max-w-none md:min-w-0 lg:h-full snap-start snap-always border border-[var(--border)] hover:border-[#3b82f6]/60 bg-[var(--bg-1)] hover:bg-[var(--bg-2)] p-4 flex flex-col justify-between text-left transition-all duration-150 hover:-translate-y-0.5 hover:shadow-[0_12px_28px_-10px_rgba(59,130,246,0.22)] cursor-pointer group min-h-[168px] lg:min-h-0"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-mono font-bold tracking-normal text-sm text-white group-hover:text-theme-accent transition-colors truncate" translate="no">
                        {repo.name}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono text-xs text-amber-400 shrink-0 tabular-nums">
                        <Star size={12} className="fill-amber-400/20" />
                        <span>{repo.stars}</span>
                      </span>
                    </div>
                    <p className={`mt-2 font-sans tracking-normal text-[13px] leading-relaxed line-clamp-2 ${summary ? 'text-[var(--text)]/90' : 'text-[var(--text-dim)]/85'}`}>
                      {summary || (appLang === 'en' ? 'No description yet' : 'Brak opisu')}
                    </p>
                  </div>

                  <div className="mt-4 pt-2.5 border-t border-[var(--border)] flex items-center justify-between gap-2 w-full">
                    <div className="flex items-center gap-2 min-w-0 font-mono text-[11px] text-[var(--text-dim)]">
                      <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: langColor }}
                        />
                        <span className="truncate">{repo.lang || 'Shell'}</span>
                      </span>
                      {repo.createdYear && (
                        <span className="shrink-0 tabular-nums text-[var(--text-dim)]/90">
                          {repo.createdYear}
                        </span>
                      )}
                      <span className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] uppercase tracking-wider bg-theme-bg2 border border-theme-border text-[var(--text-dim)] group-hover:border-theme-accent/60 group-hover:text-theme-accent transition-colors truncate">
                        {catLabel}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold uppercase tracking-wider text-theme-accent group-hover:text-[#7dd3fc] shrink-0">
                      <span>{appLang === 'en' ? 'Open' : 'Otwórz'}</span>
                      <ArrowRight size={12} className="transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Mobile Carousel Page Dots + 1/3 Counter */}
          {featuredRepos.length > 1 && (
            <div className="md:hidden flex items-center justify-between px-0.5">
              <div className="flex items-center gap-1.5" role="tablist" aria-label={appLang === 'en' ? 'Featured project slides' : 'Slajdy wyróżnionych projektów'}>
                {featuredRepos.map((repo, idx) => (
                  <button
                    key={repo.name}
                    type="button"
                    role="tab"
                    aria-selected={activeFeaturedIndex === idx}
                    aria-label={`${idx + 1} / ${featuredRepos.length}: ${repo.name}`}
                    onClick={() => scrollToFeaturedCard(idx)}
                    className="p-1.5 flex items-center justify-center cursor-pointer"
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
      <main id="workspace_section" className="flex-grow grid grid-cols-1 md:grid-cols-[310px_1fr] lg:grid-cols-[340px_1fr] divide-y md:divide-y-0 md:divide-x divide-[var(--border)] border-b border-[var(--border)] bg-[var(--bg-1)] min-h-0 transition-colors duration-1000">
        {/* Left Sidebar block - always stretches full workspace height down to footer on all desktop sizes */}
        <aside className="bg-[var(--bg-0)] md:self-stretch transition-colors duration-1000">
          <div className="p-3.5 sm:p-4 md:p-5 lg:p-6 space-y-3 md:space-y-5 md:flex md:flex-col md:sticky md:top-[72px] md:max-h-[calc(100dvh-88px)] md:overflow-y-auto sidebar-scroll-safe scrollbar-thin scrollbar-thumb-neutral-800">
            {/* Main Tabs Navigation */}
            <div className="flex h-11 sm:h-10 border-b border-theme-border font-mono text-xs mb-1 sm:mb-3 box-border shrink-0">
              <button
                type="button"
                id="tab_trigger_projects"
                onClick={() => setActiveWorkspaceTab('projects')}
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
                onClick={() => setActiveWorkspaceTab('blog')}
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

            {/* Sidebar Content Body - Desktop always visible (mobile uses bottom sheet drawer) */}
            <div className="hidden md:flex md:flex-col md:flex-1 md:gap-5">

            {activeWorkspaceTab === 'projects' ? (
              <div className="space-y-2">
                <h2 className="text-[11px] uppercase tracking-[0.22em] text-[var(--text-dim)] font-mono font-bold px-2">
                  {appLang === 'en' ? 'Categories' : 'Kategorie'}
                </h2>
                <nav translate="no" className="flex flex-col gap-0.5 text-xs sm:text-[13px] font-bold font-mono notranslate">
                  <button
                    type="button"
                    id="category_nav_all"
                    onClick={() => setSelectedCategory('all')}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-left transition-colors cursor-pointer uppercase rounded-none border-l-2 ${
                      selectedCategory === 'all'
                        ? 'bg-theme-accent/[0.1] border-theme-accent text-theme-accent'
                        : 'border-transparent text-[var(--text)]/90 hover:bg-theme-bg2 hover:text-white'
                    }`}
                  >
                    <span className="truncate">00. {appLang === 'en' ? 'Show All' : 'Wszystko'}</span>
                    <span className={`ml-auto text-[11px] font-semibold tabular-nums shrink-0 ${selectedCategory === 'all' ? 'text-theme-accent' : 'text-[var(--text-dim)]'}`}>
                      {categoryCounts.all || 0}
                    </span>
                  </button>
                  {sortedCategories.map((catSpec, index) => {
                    const numberStr = String(index + 1).padStart(2, '0');
                    const label = appLang === 'en' ? catSpec.labelEn : catSpec.labelPl;
                    const count = categoryCounts[catSpec.key] || 0;
                    const isSelected = selectedCategory === catSpec.key;
                    const isEmpty = count === 0 && !isSelected;
                    return (
                      <button
                        key={catSpec.key}
                        type="button"
                        id={`category_nav_${catSpec.key}`}
                        onClick={() => setSelectedCategory(catSpec.key)}
                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-left transition-all cursor-pointer uppercase rounded-none border-l-2 ${
                          isSelected
                            ? 'bg-theme-accent/[0.1] border-theme-accent text-theme-accent'
                            : isEmpty
                              ? 'border-transparent text-[var(--text-dim)] opacity-40 hover:opacity-75 hover:bg-theme-bg2/60'
                              : 'border-transparent text-[var(--text)]/90 hover:bg-theme-bg2 hover:text-white'
                        }`}
                      >
                        <span className="truncate">{numberStr}. {label}</span>
                        <span className={`ml-auto text-[11px] font-semibold tabular-nums shrink-0 ${isSelected ? 'text-theme-accent' : 'text-[var(--text-dim)]'}`}>
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </nav>
              </div>
            ) : (
              <div className="space-y-2">
                <h2 className="text-[11px] uppercase tracking-[0.22em] text-[var(--text-dim)] font-mono font-bold px-2">
                  {appLang === 'en' ? 'Blog Tags' : 'Tagi wpisów'}
                </h2>
                <nav translate="no" className="flex flex-col gap-0.5 text-xs sm:text-[13px] font-bold font-mono notranslate">
                  <button
                    type="button"
                    id="blog_tag_nav_all"
                    onClick={() => setSelectedBlogTag('all')}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-left transition-colors cursor-pointer uppercase rounded-none border-l-2 ${
                      selectedBlogTag === 'all'
                        ? 'bg-theme-accent/[0.1] border-theme-accent text-theme-accent'
                        : 'border-transparent text-[var(--text)]/90 hover:bg-theme-bg2 hover:text-white'
                    }`}
                  >
                    <span className="truncate">00. {appLang === 'en' ? 'Show All' : 'Wszystko'}</span>
                    <span className={`ml-auto text-[11px] font-semibold tabular-nums shrink-0 ${selectedBlogTag === 'all' ? 'text-theme-accent' : 'text-[var(--text-dim)]'}`}>
                      {BLOG_POSTS.length}
                    </span>
                  </button>
                  {allBlogTags.map((tag, index) => {
                    const numberStr = String(index + 1).padStart(2, '0');
                    const cnt = BLOG_POSTS.filter(b => b.tags.includes(tag)).length;
                    const isSelected = selectedBlogTag === tag;
                    const isEmpty = cnt === 0 && !isSelected;
                    return (
                      <button
                        key={tag}
                        type="button"
                        id={`blog_tag_nav_${tag}`}
                        onClick={() => setSelectedBlogTag(tag)}
                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-left transition-all cursor-pointer uppercase rounded-none border-l-2 ${
                          isSelected
                            ? 'bg-theme-accent/[0.1] border-theme-accent text-theme-accent'
                            : isEmpty
                              ? 'border-transparent text-[var(--text-dim)] opacity-40 hover:opacity-75 hover:bg-theme-bg2/60'
                              : 'border-transparent text-[var(--text)]/90 hover:bg-theme-bg2 hover:text-white'
                        }`}
                      >
                        <span className="truncate">{numberStr}. {tag.toUpperCase()}</span>
                        <span className={`ml-auto text-[11px] font-semibold tabular-nums shrink-0 ${isSelected ? 'text-theme-accent' : 'text-[var(--text-dim)]'}`}>
                          {cnt}
                        </span>
                      </button>
                    );
                  })}
                </nav>
              </div>
            )}
          </div>

          <div className="hidden md:block md:mt-auto pt-2 shrink-0">
          {activeWorkspaceTab === 'projects' ? (
            <div className="bg-theme-bg1 p-3 sm:p-3.5 md:p-4 border border-theme-border rounded-none space-y-2.5 sm:space-y-3 shadow-xl overflow-hidden box-border">
              {/* Header with Title and Handle Badge */}
              <div className="flex items-center justify-between border-b border-theme-border pb-2 gap-1.5 min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="p-1 bg-theme-bg2 border border-theme-border text-theme-accent shrink-0">
                    <Sparkles size={12} />
                  </div>
                  <h2 className="text-xs font-bold uppercase font-mono text-[var(--text)] tracking-wider whitespace-nowrap">
                    {appLang === 'en' ? 'Developer Stats' : 'Statystyki Twórcy'}
                  </h2>
                </div>
                <span className="text-[11px] font-mono font-semibold px-1.5 py-0.5 bg-theme-bg2 border border-theme-border text-[var(--text-dim)] shrink-0 ml-1">
                  @tomekdot
                </span>
              </div>

              {/* Uniform border outline on all cards; type indicated strictly by 3px left bar + numeric color */}
              <div translate="no" className="grid grid-cols-2 gap-2 notranslate font-mono">
                {/* Total Repos (neutral #e8f0ff) */}
                <button
                  type="button"
                  id="filter_all_sidebar_tile"
                  onClick={() => setSelectedCategory('all')}
                  className="p-3 border border-theme-border hover:border-theme-border-strong border-l-[3px] border-l-[var(--text)] bg-theme-bg2 hover:bg-theme-bg3 transition-colors text-left flex flex-col justify-between group cursor-pointer overflow-hidden min-w-0"
                  title={appLang === 'en' ? 'Show all repositories' : 'Pokaż wszystkie repozytoria'}
                >
                  <div className="flex items-center justify-between w-full gap-1">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-dim)] group-hover:text-[var(--text)] truncate">
                      {appLang === 'en' ? 'Repos' : 'Repozytoria'}
                    </span>
                    <Layers size={11} className="text-[var(--text-dim)] group-hover:text-[var(--text)] shrink-0" />
                  </div>
                  <div className="mt-1.5">
                    <span className="text-2xl sm:text-[26px] font-bold text-[var(--text)] leading-tight block whitespace-nowrap tabular-nums">
                      <AnimatedNumber value={stats.total} />
                    </span>
                    <span className="text-[11px] text-[var(--text-dim)] font-normal block mt-1 truncate">
                      {appLang === 'en' ? 'Indexed' : 'Wszystkie'}
                    </span>
                  </div>
                </button>

                {/* Plugins (sky #38bdf8) */}
                <button
                  type="button"
                  id="filter_plugins_sidebar_tile"
                  onClick={() => setSelectedCategory(selectedCategory === 'plugins' ? 'all' : 'plugins')}
                  className={`p-3 border border-theme-border hover:border-theme-border-strong border-l-[3px] border-l-theme-accent transition-colors text-left flex flex-col justify-between group cursor-pointer overflow-hidden min-w-0 ${
                    selectedCategory === 'plugins'
                      ? 'bg-theme-accent/[0.08]'
                      : 'bg-theme-bg2 hover:bg-theme-bg3'
                  }`}
                  title={appLang === 'en' ? `Show all ${stats.totalPlugins} Trackmania Plugins (PyPlanet & Openplanet)` : `Pokaż wszystkie ${stats.totalPlugins} wtyczki (PyPlanet & Openplanet)`}
                >
                  <div className="flex items-center justify-between w-full gap-1">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-dim)] group-hover:text-[var(--text)] flex items-center gap-1 truncate">
                      <Gamepad2 size={11} className="text-theme-accent shrink-0" />
                      <span className="truncate">Plugins</span>
                    </span>
                    {selectedCategory === 'plugins' && (
                      <span className="w-1.5 h-1.5 rounded-full bg-theme-accent shrink-0" />
                    )}
                  </div>
                  <div className="mt-1.5">
                    <span className="text-2xl sm:text-[26px] font-bold text-theme-accent leading-tight block whitespace-nowrap tabular-nums">
                      <AnimatedNumber value={stats.totalPlugins} />
                    </span>
                    <span className="text-[11px] text-[var(--text-dim)] font-normal block mt-1 truncate">
                      {stats.pyplanet} PyP / {stats.openplanet} OP
                    </span>
                  </div>
                </button>

                {/* AI Agents (violet #c084fc) */}
                <button
                  type="button"
                  id="filter_ai_sidebar_tile"
                  onClick={() => setSelectedCategory(selectedCategory === 'ai' ? 'all' : 'ai')}
                  className={`p-3 border border-theme-border hover:border-theme-border-strong border-l-[3px] border-l-[#c084fc] transition-colors text-left flex flex-col justify-between group cursor-pointer overflow-hidden min-w-0 ${
                    selectedCategory === 'ai'
                      ? 'bg-theme-accent/[0.08]'
                      : 'bg-theme-bg2 hover:bg-theme-bg3'
                  }`}
                  title={appLang === 'en' ? 'Filter AI & Autonomous Agents' : 'Pokaż Agentów AI'}
                >
                  <div className="flex items-center justify-between w-full gap-1">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-dim)] group-hover:text-[var(--text)] flex items-center gap-1 truncate">
                      <Bot size={11} className="text-[#c084fc] shrink-0" />
                      <span className="truncate">AI Agents</span>
                    </span>
                    {selectedCategory === 'ai' && (
                      <span className="w-1.5 h-1.5 rounded-full bg-theme-accent shrink-0" />
                    )}
                  </div>
                  <div className="mt-1.5">
                    <span className="text-2xl sm:text-[26px] font-bold text-[#c084fc] leading-tight block whitespace-nowrap tabular-nums">
                      <AnimatedNumber value={stats.ai} />
                    </span>
                    <span className="text-[11px] text-[var(--text-dim)] font-normal block mt-1 truncate">
                      Autonomous
                    </span>
                  </div>
                </button>

                {/* Forked Repositories (light blue #93c5fd) */}
                <button
                  type="button"
                  id="filter_forks_sidebar_tile"
                  onClick={() => setSelectedCategory(selectedCategory === 'forked' ? 'all' : 'forked')}
                  className={`p-3 border border-theme-border hover:border-theme-border-strong border-l-[3px] border-l-[#93c5fd] transition-colors text-left flex flex-col justify-between group cursor-pointer overflow-hidden min-w-0 ${
                    selectedCategory === 'forked'
                      ? 'bg-theme-accent/[0.08]'
                      : 'bg-theme-bg2 hover:bg-theme-bg3'
                  }`}
                  title={appLang === 'en' ? `Show all ${stats.forked} Forked Repositories` : `Pokaż wszystkie ${stats.forked} sforkowane repozytoria`}
                >
                  <div className="flex items-center justify-between w-full gap-1">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-dim)] group-hover:text-[var(--text)] flex items-center gap-1 truncate">
                      <GitFork size={11} className="text-[#93c5fd] shrink-0" />
                      <span className="truncate">{appLang === 'en' ? 'Forked' : 'Forki'}</span>
                    </span>
                    {selectedCategory === 'forked' && (
                      <span className="w-1.5 h-1.5 rounded-full bg-theme-accent shrink-0" />
                    )}
                  </div>
                  <div className="mt-1.5">
                    <span className="text-2xl sm:text-[26px] font-bold text-[#93c5fd] leading-tight block whitespace-nowrap tabular-nums">
                      <AnimatedNumber value={stats.forked} />
                    </span>
                    <span className="text-[11px] text-[var(--text-dim)] font-normal block mt-1 truncate">
                      {appLang === 'en' ? 'Upstream Forks' : 'Sforkowane'}
                    </span>
                  </div>
                </button>
              </div>

              {/* Latest Update Card */}
              {stats.latestUpdated && (
                <div
                  onClick={() => stats.latestUpdated && handleSelectRepo(stats.latestUpdated)}
                  className="p-3 bg-theme-bg2 hover:bg-theme-bg3 border border-theme-border hover:border-theme-accent/60 transition-colors cursor-pointer space-y-1 group overflow-hidden"
                >
                  <div className="flex items-center justify-between text-[11px] font-mono font-semibold uppercase gap-2">
                    <span className="flex items-center gap-2 text-[var(--text)] truncate">
                      <span className="w-2 h-2 rounded-full bg-[#34d399] shadow-[0_0_8px_#34d399] inline-block shrink-0" />
                      <span className="truncate">{appLang === 'en' ? 'Latest Update' : 'Ostatnia Zmiana'}</span>
                    </span>
                    {safeDateYmd(stats.latestUpdated.pushedAt) && (
                      <span className="text-[var(--text-dim)] font-mono font-normal text-[11px] shrink-0 tabular-nums">
                        {safeDateYmd(stats.latestUpdated.pushedAt)}
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-bold font-mono text-white group-hover:text-theme-accent transition-colors truncate pt-0.5">
                    {stats.latestUpdated.name}
                  </p>
                  <p className="text-[11px] text-[var(--text-dim)] font-sans line-clamp-1">
                    {appLang === 'en' ? stats.latestUpdated.desc : (stats.latestUpdated.descPl || stats.latestUpdated.desc)}
                  </p>
                </div>
              )}

              {/* Secondary Outlined Action Button */}
              <button
                type="button"
                id="open_dev_stats_modal_sidebar_btn"
                onClick={() => setIsStatsModalOpen(true)}
                className="w-full py-2.5 px-3 bg-theme-bg2/60 hover:bg-theme-accent/[0.1] border border-theme-border hover:border-theme-accent text-[var(--text)] hover:text-theme-accent font-mono font-bold uppercase tracking-[0.08em] text-[11px] transition-colors cursor-pointer flex items-center justify-center gap-2 group overflow-hidden"
              >
                <Sparkles size={12} className="text-[var(--text-dim)] group-hover:text-theme-accent transition-colors shrink-0" />
                <span className="whitespace-nowrap">{appLang === 'en' ? 'FULL STATS & LOGS' : 'PEŁNE STATYSTYKI'}</span>
                <span className="text-[var(--text-dim)] group-hover:text-theme-accent shrink-0">→</span>
              </button>
            </div>
          ) : (
            <div className="bg-theme-bg1 p-3 sm:p-3.5 md:p-4 border border-theme-border rounded-none space-y-2.5 sm:space-y-3 shadow-xl overflow-hidden box-border flex flex-col">
              <div className="flex items-center justify-between border-b border-theme-border pb-2 gap-1.5 min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="p-1 bg-theme-bg2 border border-theme-border text-theme-accent shrink-0">
                    <Sparkles size={12} />
                  </div>
                  <h2 className="text-xs font-bold uppercase font-mono text-[var(--text)] tracking-wider whitespace-nowrap">
                    {appLang === 'en' ? 'Journal Stats' : 'Statystyki Bloga'}
                  </h2>
                </div>
                <span className="text-[11px] font-mono font-semibold uppercase px-1.5 py-0.5 bg-theme-bg2 border border-theme-border text-[var(--text-dim)] shrink-0 ml-1">
                  DEV LOG
                </span>
              </div>

              {/* Primary CTA */}
              <button
                type="button"
                id="open_galaxy_map_primary_btn"
                onClick={() => {
                  setGalaxyFilterMode('all');
                  setIsGalaxyModalOpen(true);
                }}
                className="w-full py-3 px-3 bg-theme-accent hover:brightness-110 border-0 text-[#041428] font-mono font-bold uppercase tracking-[0.08em] text-xs transition-all cursor-pointer flex items-center justify-between shadow-md group"
                title={appLang === 'en' ? 'Open Constellation Network Galaxy Map' : 'Otwórz mapę konstelacji sieci wiedzy'}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Compass size={15} className="text-[#041428] group-hover:rotate-45 transition-transform shrink-0" />
                  <span className="truncate">{appLang === 'en' ? 'CONSTELLATION MAP' : 'MAPA KONSTELACJI'}</span>
                </div>
                <span className="text-[11px] text-[#041428] font-extrabold group-hover:translate-x-0.5 transition-transform shrink-0">VIEW →</span>
              </button>

              {/* Posts (#34d399) & Tags (#c084fc) Neutral Stat Cards with Semantic Accent Bar */}
              <div className="grid grid-cols-2 gap-2 font-mono">
                <button 
                  type="button"
                  id="open_galaxy_graph_posts_card"
                  onClick={() => {
                    setGalaxyFilterMode('posts');
                    setIsGalaxyModalOpen(true);
                  }}
                  className="p-3 bg-theme-bg2 hover:bg-[#34d399]/[0.1] border border-theme-border border-l-[3px] border-l-[#34d399] transition-colors flex flex-col justify-between text-left cursor-pointer group relative overflow-hidden"
                  title={appLang === 'en' ? 'Open Galaxy Graph (Posts node network)' : 'Otwórz Galaxy Graph (Wpisy)'}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-dim)] group-hover:text-[var(--text)] transition-colors">{appLang === 'en' ? 'Posts' : 'Wpisy'}</span>
                    <Compass size={11} className="text-[#34d399] opacity-80 group-hover:opacity-100 group-hover:rotate-45 transition-all shrink-0" />
                  </div>
                  <div className="flex items-baseline justify-between mt-1.5 gap-1">
                    <span className="text-2xl sm:text-[28px] font-bold text-[#34d399] leading-tight tabular-nums">
                      <AnimatedNumber value={BLOG_POSTS.length} />
                    </span>
                    <span className="text-[11px] font-mono font-semibold text-[#34d399]/85 group-hover:text-[#34d399] shrink-0">GRAPH →</span>
                  </div>
                </button>

                <button 
                  type="button"
                  id="open_galaxy_graph_tags_card"
                  onClick={() => {
                    setGalaxyFilterMode('tags');
                    setIsGalaxyModalOpen(true);
                  }}
                  className="p-3 bg-theme-bg2 hover:bg-[#c084fc]/[0.1] border border-theme-border border-l-[3px] border-l-[#c084fc] transition-colors flex flex-col justify-between text-left cursor-pointer group relative overflow-hidden"
                  title={appLang === 'en' ? 'Open Galaxy Graph (Tags memory hubs)' : 'Otwórz Galaxy Graph (Tagi)'}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-dim)] group-hover:text-[var(--text)] transition-colors">Tags</span>
                    <Compass size={11} className="text-[#c084fc] opacity-80 group-hover:opacity-100 group-hover:rotate-45 transition-all shrink-0" />
                  </div>
                  <div className="flex items-baseline justify-between mt-1.5 gap-1">
                    <span className="text-2xl sm:text-[28px] font-bold text-[#c084fc] leading-tight tabular-nums">
                      <AnimatedNumber value={allBlogTags.length} />
                    </span>
                    <span className="text-[11px] font-mono font-semibold text-[#c084fc]/85 group-hover:text-[#c084fc] shrink-0">GRAPH →</span>
                  </div>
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
                className="w-full py-2.5 px-3 bg-theme-bg2/60 hover:bg-theme-accent/[0.1] border border-theme-border hover:border-theme-accent text-[var(--text)] hover:text-theme-accent font-mono font-bold uppercase tracking-[0.08em] text-[11px] transition-colors cursor-pointer flex items-center justify-center gap-2 group overflow-hidden"
              >
                <Sparkles size={12} className="text-[var(--text-dim)] group-hover:text-theme-accent transition-colors shrink-0" />
                <span className="whitespace-nowrap">{appLang === 'en' ? 'BLOG STATS & AI' : 'STATYSTYKI BLOGA & AI'}</span>
                <span className="text-[var(--text-dim)] group-hover:text-theme-accent shrink-0">→</span>
              </button>
            </div>
          )}
          </div>

          </div>
        </aside>

        {/* Right workspace section block */}
        <section className="p-3.5 sm:p-4 md:p-5 lg:p-6 pb-20 sm:pb-24 bg-editorial-bg min-w-0 w-full">
          {activeWorkspaceTab === 'projects' ? (
            <div className="main-content flex flex-col gap-4 sm:gap-5">
              {/* Header controls, year filter, language spectrum, and active filters container */}
              <div className="space-y-2 sm:space-y-2.5">
                {/* Main workspace control toolbar */}
                <div className="space-y-2 sm:space-y-2.5">
                  <div className="flex flex-col lg:flex-row gap-2 sm:gap-3 justify-between items-stretch lg:items-center">
                  {/* Search Input */}
                  <div className="relative flex-1 min-w-0">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-editorial-muted shrink-0 pointer-events-none" size={14} />
                    <input
                      type="text"
                      id="repos_search_input"
                      placeholder={appLang === 'en' ? "Search repos by key, lang, metadata..." : "Szukaj po nazwie, tagach, językach..."}
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full h-10 bg-editorial-sidebar-bg border border-editorial-border focus:border-editorial-accent focus:ring-0 rounded-none pl-10 pr-9 py-2 text-xs sm:text-sm outline-none text-white placeholder:text-zinc-600 transition-all font-mono uppercase tracking-wide box-border"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-editorial-muted hover:text-white p-0.5 cursor-pointer"
                        title="Clear search"
                      >
                        <X size={14} />
                      </button>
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
                      {/* Private Visibility Toggle Button */}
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

                      {/* Year Range Filter Toggle Button */}
                      <button
                        type="button"
                        id="toggle_year_filter_drawer_btn"
                        onClick={() => setIsYearFilterOpen(!isYearFilterOpen)}
                        className={`h-10 flex items-center justify-center gap-1.5 px-2.5 @xl:px-3 border transition-colors cursor-pointer text-[11px] desk:text-xs uppercase tracking-wider rounded-none shrink-0 min-w-0 group ${
                          !isFullYearRange
                            ? 'border-theme-accent bg-theme-accent/10 text-theme-accent font-bold'
                            : isYearFilterOpen
                              ? 'border-theme-accent/60 bg-theme-bg1 text-theme-accent'
                              : 'border-theme-border bg-theme-bg2 hover:border-theme-accent/50 text-[var(--text-dim)] hover:text-white'
                        }`}
                        title={appLang === 'en' ? (isYearFilterOpen ? 'Collapse creation year slider' : 'Open creation year range slider filter') : (isYearFilterOpen ? 'Zwiń suwak rocznika' : 'Otwórz filtr suwaka rocznika projektu')}
                      >
                        <Calendar size={12} className={!isFullYearRange ? 'text-theme-accent shrink-0' : 'text-[var(--text-dim)] group-hover:text-white shrink-0'} />
                        <span className="truncate">
                          {appLang === 'en' ? 'YEAR' : 'ROK'}: {selectedYearRange[0] === selectedYearRange[1] ? selectedYearRange[0] : `${selectedYearRange[0]}–${selectedYearRange[1]}`}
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
                          className="w-full @lg:w-auto h-10 bg-theme-bg2 border border-theme-border text-[11px] desk:text-xs text-[var(--text)] font-mono px-2.5 @xl:px-3 pr-7 @xl:pr-8 rounded-none focus:border-theme-accent focus:outline-none transition-colors notranslate appearance-none cursor-pointer truncate"
                        >
                          <option value="all">{appLang === 'en' ? 'ALL LANGS' : 'WSZYSTKIE'}</option>
                          {allLanguages.map(l => (
                            <option key={l} value={l}>
                              {l === 'Shell/Other' 
                                ? (appLang === 'en' ? 'SHELL / OTHER' : 'SHELL / INNE') 
                                : l.toUpperCase()}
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
                          className="w-full @lg:w-auto h-10 bg-theme-bg2 border border-theme-border text-[11px] desk:text-xs text-[var(--text)] font-mono px-2.5 @xl:px-3 pr-7 @xl:pr-8 rounded-none focus:border-theme-accent focus:outline-none transition-colors appearance-none cursor-pointer truncate"
                        >
                          <option value="stars">{appLang === 'en' ? '★ STARS' : '★ GWIAZDKI'}</option>
                          <option value="year">{appLang === 'en' ? '📅 NEWEST' : '📅 NOWSZE'}</option>
                          <option value="year-asc">{appLang === 'en' ? '📅 OLDEST' : '📅 STARSZE'}</option>
                          <option value="name">{appLang === 'en' ? 'A-Z NAME' : 'A-Z NAZWA'}</option>
                          <option value="commits">{appLang === 'en' ? 'COMMITS' : 'COMMITY'}</option>
                        </select>
                        <div className="absolute inset-y-0 right-0 flex items-center pr-2 pointer-events-none text-[var(--text-dim)]">
                          <ChevronDown size={11} />
                        </div>
                      </div>
                    </div>

                    <span className="text-xs text-editorial-muted font-mono hidden sm:inline shrink-0 whitespace-nowrap">
                      {filteredAndSortedRepos.length} {appLang === 'en' ? 'repos found' : 'znalezionych'}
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

                {/* Contextual GitHub API Token notice when Private repositories are revealed without an active PAT */}
                {!hidePrivate && !hasGithubToken && (
                  <div className="p-2 sm:p-2.5 bg-theme-bg2 border border-theme-border flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-editorial-muted">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <Key size={12} className="text-amber-400 shrink-0" />
                      <span className="leading-snug">
                        {appLang === 'en'
                          ? 'Viewing cached private repository snapshots. Add a GitHub API token (PAT) for live private sync.'
                          : 'Wyświetlasz zapisane migawki prywatnych repozytoriów. Dodaj klucz API GitHub (PAT), aby zsynchronizować na żywo.'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsTokenModalOpen(true)}
                      className="px-2.5 py-1 bg-theme-bg1 hover:bg-amber-950/40 border border-amber-700/60 hover:border-amber-500 text-amber-300 font-bold uppercase tracking-wider text-[11px] transition-colors cursor-pointer shrink-0 flex items-center gap-1"
                    >
                      <Key size={11} />
                      <span>{appLang === 'en' ? 'Add GitHub Key' : 'Dodaj klucz GitHub'}</span>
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
              {(selectedCategory !== 'all' || !isFullYearRange || (filterLang !== 'all' && filterLang !== '')) && (
                <div className="p-2.5 bg-theme-bg2 border border-theme-accent/50 flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-white">
                  <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                    <span className="w-2 h-2 rounded-full bg-theme-accent shrink-0" />
                    <span className="text-theme-accent font-bold uppercase shrink-0">
                      {appLang === 'en' ? 'FILTERS APPLIED:' : 'AKTYWNE FILTRY:'}
                    </span>
                    
                    {selectedCategory !== 'all' && (
                      <div className="inline-flex items-center gap-1.5 bg-theme-bg1 border border-theme-accent/40 px-2 py-0.5">
                        <span className="text-[var(--text)] uppercase font-semibold text-[11px]">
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
                        <span className="uppercase font-semibold text-[11px]">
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
                        <span className="uppercase font-semibold text-[11px]">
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
                    className="text-[11px] text-editorial-accent hover:text-white uppercase font-bold underline cursor-pointer"
                  >
                    {appLang === 'en' ? 'Clear All Filters ✕' : 'Wyczyść Wszystkie Filtry ✕'}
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

                          <div className="grid grid-cols-1 md:grid-cols-2 min-[1600px]:grid-cols-3 gap-4 sm:gap-5 items-stretch">
                            {groupItems.map(repo => (
                              <RepoCard
                                key={repo.name}
                                repo={repo}
                                onSelect={handleSelectRepo}
                                lang={appLang}
                              />
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  /* Flat Grid view layout */
                  <div className="grid grid-cols-1 md:grid-cols-2 min-[1600px]:grid-cols-3 gap-4 sm:gap-5 items-stretch">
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
              <div className="space-y-2 sm:space-y-2.5 mb-4 sm:mb-6">
                <div className="flex flex-col lg:flex-row gap-2 sm:gap-3 items-stretch lg:items-center justify-between">
                  {/* Left: Search input */}
                  <div className="relative flex-1 min-w-0">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-editorial-muted shrink-0 pointer-events-none" size={14} />
                    <input
                      type="text"
                      id="blog_search_input"
                      placeholder={appLang === 'en' ? "Search journal articles by title, keywords or content..." : "Szukaj artykułów po tytule, słowach kluczowych lub treści..."}
                      value={blogSearchQuery}
                      onChange={(e) => setBlogSearchQuery(e.target.value)}
                      className="w-full h-10 bg-editorial-sidebar-bg border border-editorial-border focus:border-editorial-accent focus:ring-0 rounded-none pl-10 pr-9 py-2 text-xs sm:text-sm outline-none text-white placeholder:text-zinc-600 transition-all font-mono uppercase tracking-wide box-border"
                    />
                    {blogSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setBlogSearchQuery('')}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-editorial-muted hover:text-white p-0.5 cursor-pointer"
                        title="Clear search"
                      >
                        <X size={14} />
                      </button>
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

                {/* Filters sub-row */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                  <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center w-full sm:w-auto">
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
                        className="w-full h-10 bg-theme-bg2 border border-theme-border text-[11px] sm:text-xs text-[var(--text)] font-mono px-2.5 sm:px-3 pr-7 sm:pr-8 rounded-none focus:border-theme-accent focus:outline-none transition-colors appearance-none cursor-pointer uppercase truncate"
                      >
                        <option value="all">{appLang === 'en' ? 'ALL TAGS' : 'WSZYSTKIE'}</option>
                        {allBlogTags.map(tag => (
                          <option key={tag} value={tag}>#{tag.toUpperCase()}</option>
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
                        className="w-full h-10 bg-theme-bg2 border border-theme-border text-[11px] sm:text-xs text-[var(--text)] font-mono px-2.5 sm:px-3 pr-7 sm:pr-8 rounded-none focus:border-theme-accent focus:outline-none transition-colors appearance-none cursor-pointer uppercase truncate"
                      >
                        <option value="latest">{appLang === 'en' ? '🕒 NEWEST' : '🕒 NAJNOWSZE'}</option>
                        <option value="readingTime">{appLang === 'en' ? '⏱ READ TIME' : '⏱ CZAS CZYTANIA'}</option>
                        <option value="title">{appLang === 'en' ? 'A-Z TITLE' : 'A-Z TYTUŁ'}</option>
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
                        className="h-10 flex items-center gap-1.5 px-3 bg-theme-bg1 border border-theme-accent/60 text-[11px] sm:text-xs text-theme-accent hover:text-white transition-all uppercase tracking-wider rounded-none cursor-pointer shrink-0"
                        title={appLang === 'en' ? 'Reset active filters' : 'Wyczyść filtry'}
                      >
                        <X size={11} />
                        <span>{appLang === 'en' ? 'Reset' : 'Wyczyść'}</span>
                      </button>
                    )}
                  </div>

                  <span className="text-xs text-[var(--text-dim)] font-mono hidden sm:inline">
                    {filteredBlogPosts.length} {appLang === 'en' ? 'articles found' : 'artykułów'}
                  </span>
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
              <div className="pt-2 sm:pt-3 space-y-6">
                {filteredBlogPosts.length === 0 ? (
                  <div className="text-center py-20 border-2 border-dashed border-editorial-border bg-editorial-sidebar-bg">
                    <Newspaper size={28} className="mx-auto text-editorial-muted mb-3" />
                    <p className="text-editorial-muted font-mono text-xs uppercase tracking-wide">
                      {appLang === 'en' ? 'No articles found matching active constraints.' : 'Brak artykułów spełniających podane kryteria.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setBlogSearchQuery('');
                        setSelectedBlogTag('all');
                      }}
                      className="mt-4 text-xs font-bold text-editorial-accent hover:brightness-110 font-mono uppercase tracking-wider underline decoration-dotted cursor-pointer"
                    >
                      {appLang === 'en' ? 'Reset blog selection' : 'Zresetuj filtry bloga'}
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
                        onSelectTag={(tag) => setSelectedBlogTag(tag)}
                      />
                    ))}
                  </div>
                ) : blogViewLayout === 'grouped' ? (
                  /* Grouped by main tag layout matching repos grouped sections */
                  <div className="space-y-8 sm:space-y-10">
                    {allBlogTags.filter(tag => selectedBlogTag === 'all' || tag === selectedBlogTag).map(tag => {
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
                            <span className="text-[11px] font-mono border border-theme-border bg-theme-bg2 px-2 py-0.5 text-[var(--text-dim)] font-semibold shrink-0 whitespace-nowrap ml-2">
                              {groupPosts.length} ARTICLES
                            </span>
                          </div>

                          <div className="grid grid-cols-1 lg:grid-cols-2 min-[1600px]:grid-cols-3 gap-4 sm:gap-5 items-stretch">
                            {groupPosts.map(post => (
                              <BlogCard
                                key={post.id}
                                post={post}
                                onSelect={handleSelectBlogPost}
                                lang={appLang}
                                activeTag={selectedBlogTag}
                                onSelectTag={(t) => setSelectedBlogTag(t)}
                              />
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  /* Flat Grid view layout matching repos grid */
                  <div className="grid grid-cols-1 lg:grid-cols-2 min-[1600px]:grid-cols-3 gap-4 sm:gap-5 items-stretch">
                    {filteredBlogPosts.map(post => (
                      <BlogCard
                        key={post.id}
                        post={post}
                        onSelect={handleSelectBlogPost}
                        lang={appLang}
                        activeTag={selectedBlogTag}
                        onSelectTag={(t) => setSelectedBlogTag(t)}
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
              <div className="bg-theme-bg1 p-3.5 border border-theme-border space-y-3 shadow-xl overflow-hidden">
                <div className="flex items-center justify-between border-b border-theme-border pb-2 gap-2">
                  <div className="flex items-center gap-2">
                    <div className="p-1 bg-theme-bg2 border border-theme-border text-theme-accent shrink-0">
                      <Sparkles size={12} />
                    </div>
                    <h2 className="text-xs font-bold uppercase font-mono text-[var(--text)] tracking-wider">
                      {appLang === 'en' ? 'Developer Stats' : 'Statystyki Twórcy'}
                    </h2>
                  </div>
                  <span className="text-[11px] font-mono font-semibold px-1.5 py-0.5 bg-theme-bg2 border border-theme-border text-[var(--text-dim)]">
                    @tomekdot
                  </span>
                </div>

                {/* Horizontal Snap Stat Strip */}
                <div translate="no" className="flex gap-2 overflow-x-auto snap-x snap-mandatory pb-1.5 notranslate font-mono">
                  <button
                    type="button"
                    onClick={() => { setSelectedCategory('all'); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                    className={`flex-[0_0_118px] snap-start p-3 border border-l-[3px] border-l-[var(--text)] text-left cursor-pointer ${
                      selectedCategory === 'all' ? 'bg-theme-accent/[0.08] border-theme-accent' : 'bg-theme-bg2 border-theme-border'
                    }`}
                  >
                    <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-dim)] block truncate">
                      {appLang === 'en' ? 'Repos' : 'Repo'}
                    </span>
                    <span className="text-2xl font-bold text-[var(--text)] leading-tight block mt-1 tabular-nums">
                      <AnimatedNumber value={stats.total} />
                    </span>
                    <span className="text-[11px] text-[var(--text-dim)] block mt-0.5 truncate">{appLang === 'en' ? 'Indexed' : 'Wszystkie'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => { setSelectedCategory(selectedCategory === 'plugins' ? 'all' : 'plugins'); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                    className={`flex-[0_0_126px] snap-start p-3 border border-l-[3px] border-l-theme-accent text-left cursor-pointer ${
                      selectedCategory === 'plugins' ? 'bg-theme-accent/[0.08] border-theme-accent' : 'bg-theme-bg2 border-theme-border'
                    }`}
                  >
                    <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-dim)] block truncate">Plugins</span>
                    <span className="text-2xl font-bold text-theme-accent leading-tight block mt-1 tabular-nums">
                      <AnimatedNumber value={stats.totalPlugins} />
                    </span>
                    <span className="text-[11px] text-[var(--text-dim)] block mt-0.5 truncate">{stats.pyplanet} PyP / {stats.openplanet} OP</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => { setSelectedCategory(selectedCategory === 'ai' ? 'all' : 'ai'); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                    className={`flex-[0_0_122px] snap-start p-3 border border-l-[3px] border-l-[#c084fc] text-left cursor-pointer ${
                      selectedCategory === 'ai' ? 'bg-theme-accent/[0.08] border-theme-accent' : 'bg-theme-bg2 border-theme-border'
                    }`}
                  >
                    <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-dim)] block truncate">AI Agents</span>
                    <span className="text-2xl font-bold text-[#c084fc] leading-tight block mt-1 tabular-nums">
                      <AnimatedNumber value={stats.ai} />
                    </span>
                    <span className="text-[11px] text-[var(--text-dim)] block mt-0.5 truncate">Autonomous</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => { setSelectedCategory(selectedCategory === 'forked' ? 'all' : 'forked'); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                    className={`flex-[0_0_122px] snap-start p-3 border border-l-[3px] border-l-[#93c5fd] text-left cursor-pointer ${
                      selectedCategory === 'forked' ? 'bg-theme-accent/[0.08] border-theme-accent' : 'bg-theme-bg2 border-theme-border'
                    }`}
                  >
                    <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-dim)] block truncate">{appLang === 'en' ? 'Forked' : 'Forki'}</span>
                    <span className="text-2xl font-bold text-[#93c5fd] leading-tight block mt-1 tabular-nums">
                      <AnimatedNumber value={stats.forked} />
                    </span>
                    <span className="text-[11px] text-[var(--text-dim)] block mt-0.5 truncate">{appLang === 'en' ? 'Upstream' : 'Sforkowane'}</span>
                  </button>
                </div>

                {stats.latestUpdated && (
                  <div
                    onClick={() => stats.latestUpdated && handleSelectRepo(stats.latestUpdated)}
                    className="p-3 bg-theme-bg2 border border-theme-border hover:border-theme-accent/60 cursor-pointer space-y-1"
                  >
                    <div className="flex items-center justify-between text-[11px] font-mono font-semibold uppercase gap-2">
                      <span className="flex items-center gap-2 text-[var(--text)] truncate">
                        <span className="w-2 h-2 rounded-full bg-[#34d399] inline-block shrink-0" />
                        <span>{appLang === 'en' ? 'Latest Update' : 'Ostatnia Zmiana'}</span>
                      </span>
                      {safeDateYmd(stats.latestUpdated.pushedAt) && (
                        <span className="text-[var(--text-dim)] font-normal tabular-nums">{safeDateYmd(stats.latestUpdated.pushedAt)}</span>
                      )}
                    </div>
                    <p className="text-xs font-bold font-mono text-white truncate">{stats.latestUpdated.name}</p>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setIsStatsModalOpen(true)}
                  className="w-full h-11 px-3 bg-theme-bg2/60 border border-theme-border hover:border-theme-accent text-[var(--text)] hover:text-theme-accent font-mono font-bold uppercase tracking-[0.08em] text-xs transition-colors cursor-pointer flex items-center justify-center gap-2"
                >
                  <Sparkles size={13} className="text-[var(--text-dim)] shrink-0" />
                  <span>{appLang === 'en' ? 'FULL STATS & LOGS →' : 'PEŁNE STATYSTYKI →'}</span>
                </button>
              </div>
            ) : (
              <div className="bg-theme-bg1 p-3.5 border border-theme-border space-y-3 shadow-xl overflow-hidden">
                <div className="flex items-center justify-between border-b border-theme-border pb-2 gap-2">
                  <div className="flex items-center gap-2">
                    <div className="p-1 bg-theme-bg2 border border-theme-border text-theme-accent shrink-0">
                      <Sparkles size={12} />
                    </div>
                    <h2 className="text-xs font-bold uppercase font-mono text-[var(--text)] tracking-wider">
                      {appLang === 'en' ? 'Journal Stats' : 'Statystyki Bloga'}
                    </h2>
                  </div>
                  <span className="text-[11px] font-mono font-semibold uppercase px-1.5 py-0.5 bg-theme-bg2 border border-theme-border text-[var(--text-dim)]">
                    DEV LOG
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => { setGalaxyFilterMode('all'); setIsGalaxyModalOpen(true); }}
                  className="w-full h-11 px-3 bg-theme-accent text-[#041428] font-mono font-bold uppercase tracking-[0.08em] text-xs flex items-center justify-between cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Compass size={15} className="text-[#041428]" />
                    <span>{appLang === 'en' ? 'CONSTELLATION MAP' : 'MAPA KONSTELACJI'}</span>
                  </span>
                  <span className="font-extrabold">VIEW →</span>
                </button>

                <div className="grid grid-cols-2 gap-2 font-mono">
                  <button
                    type="button"
                    onClick={() => { setGalaxyFilterMode('posts'); setIsGalaxyModalOpen(true); }}
                    className="p-3 bg-theme-bg2 border border-theme-border border-l-[3px] border-l-[#34d399] text-left cursor-pointer"
                  >
                    <span className="text-[11px] font-semibold uppercase text-[var(--text-dim)] block">{appLang === 'en' ? 'Posts' : 'Wpisy'}</span>
                    <span className="text-2xl font-bold text-[#34d399] tabular-nums block mt-1">
                      <AnimatedNumber value={BLOG_POSTS.length} />
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setGalaxyFilterMode('tags'); setIsGalaxyModalOpen(true); }}
                    className="p-3 bg-theme-bg2 border border-theme-border border-l-[3px] border-l-[#c084fc] text-left cursor-pointer"
                  >
                    <span className="text-[11px] font-semibold uppercase text-[var(--text-dim)] block">Tags</span>
                    <span className="text-2xl font-bold text-[#c084fc] tabular-nums block mt-1">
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
                  className="w-full h-11 px-3 bg-theme-bg2/60 border border-theme-border hover:border-theme-accent text-[var(--text)] hover:text-theme-accent font-mono font-bold uppercase tracking-[0.08em] text-xs transition-colors cursor-pointer flex items-center justify-center gap-2"
                >
                  <Sparkles size={13} className="text-[var(--text-dim)] shrink-0" />
                  <span>{appLang === 'en' ? 'BLOG STATS & AI →' : 'STATYSTYKI BLOGA & AI →'}</span>
                </button>
              </div>
            )}
          </div>
        </section>
      </main>

      {/* 5. Editorial Footer with Firefox Android / Dock Safe Clearance */}
      <footer
        id="app_main_footer"
        className="bg-[var(--bg-0)] px-4 sm:px-6 md:px-8 md:pr-[88px] pt-6 sm:pt-7 app-footer-safe font-mono text-xs text-editorial-muted transition-colors duration-1000"
      >
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-white font-bold tracking-wider uppercase text-xs">
              <span translate="no" className="notranslate">© 2026 tomekdot</span>
              {stats.latestUpdated?.pushedAt && safeDateYmd(stats.latestUpdated.pushedAt) && (
                <>
                  <span className="text-[var(--border-strong)]">·</span>
                  <span className="text-[11px] font-normal text-[var(--text-dim)] tabular-nums">
                    {appLang === 'en' ? 'Updated' : 'Aktualizacja'}: {safeDateYmd(stats.latestUpdated.pushedAt)}
                  </span>
                </>
              )}
            </div>
            <p className="text-xs text-[var(--text-dim)] font-sans leading-relaxed">
              {appLang === 'en'
                ? 'Open-source Trackmania plugins, AI agents & developer archival index. '
                : 'Otwarte wtyczki Trackmania, agenci AI oraz archiwum. '}
              <span
                title={
                  appLang === 'en'
                    ? `Active theme: ${resolvedThemeName.charAt(0).toUpperCase() + resolvedThemeName.slice(1)}${themeMode === 'auto' ? ' (Auto)' : ''}`
                    : `Aktywny motyw: ${resolvedThemeName === 'morning' ? 'Poranek' : resolvedThemeName === 'day' ? 'Dzień' : resolvedThemeName === 'evening' ? 'Wieczór' : 'Noc'}${themeMode === 'auto' ? ' (Auto)' : ''}`
                }
                className="underline decoration-dotted underline-offset-4 decoration-theme-border-strong cursor-help"
              >
                {appLang === 'en' ? 'Theme follows local time' : 'Motyw podąża za lokalnym czasem'}
              </span>
              .
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href="https://github.com/tomekdot"
              target="_blank"
              rel="noreferrer"
              className="h-11 sm:h-10 px-3.5 inline-flex items-center gap-1.5 bg-[#3b82f6] hover:bg-[#2563eb] text-white transition-colors font-sans tracking-normal text-xs font-semibold"
            >
              <span>{appLang === 'en' ? 'Open to collaboration' : 'Otwarty na współpracę'}</span>
              <ArrowUpRight size={13} />
            </a>
            <a
              href="https://github.com/tomekdot"
              target="_blank"
              rel="noreferrer"
              aria-label="GitHub"
              className="h-11 sm:h-10 px-3.5 inline-flex items-center gap-1.5 bg-[var(--bg-1)] border border-[var(--border)] hover:border-theme-accent text-[var(--text-dim)] hover:text-white transition-colors uppercase text-[11px] font-bold tracking-wider"
            >
              <Github size={13} />
              <span>GitHub</span>
            </a>
            <a
              href="https://youtube.com/@tomekdot"
              target="_blank"
              rel="noreferrer"
              aria-label="YouTube"
              className="h-11 sm:h-10 px-3.5 inline-flex items-center gap-1.5 bg-[var(--bg-1)] border border-[var(--border)] hover:border-theme-accent text-[var(--text-dim)] hover:text-white transition-colors uppercase text-[11px] font-bold tracking-wider"
            >
              <Youtube size={13} />
              <span>YouTube</span>
            </a>
            <a
              href="https://paypal.me/tomekdot"
              target="_blank"
              rel="noreferrer"
              aria-label="PayPal"
              className="h-11 sm:h-10 px-3.5 inline-flex items-center gap-1.5 bg-[var(--bg-1)] border border-[var(--border)] hover:border-theme-accent text-[var(--text-dim)] hover:text-white transition-colors uppercase text-[11px] font-bold tracking-wider"
            >
              <Heart size={13} />
              <span>{appLang === 'en' ? 'PayPal' : 'Wesprzyj'}</span>
            </a>
            <button
              type="button"
              id="footer_back_to_top_btn"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="h-11 sm:h-10 px-3.5 inline-flex items-center gap-1.5 bg-[var(--bg-1)] border border-[var(--border)] hover:border-theme-accent text-theme-accent hover:text-white transition-colors uppercase text-[11px] font-bold tracking-wider cursor-pointer"
              title={appLang === 'en' ? 'Scroll back to top' : 'Wróć na górę strony'}
            >
              <ArrowUp size={13} />
              <span>{appLang === 'en' ? 'Top' : 'Góra'}</span>
            </button>
          </div>
        </div>
      </footer>

      {/* 6 & 7. Modals (Portals) + Unified Minimized Window Dock Tray */}
      {!isAnyModalOpen && (
        <MinimizedDock items={minimizedDockItems} lang={appLang} />
      )}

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

      {/* 8. Floating Developer Terminal Toggle & Console */}
      <ErrorBoundary compact lang={appLang}>
        <Suspense fallback={null}>
          <TerminalConsole 
            onSelectCategory={(cat) => setSelectedCategory(cat as any)} 
            lang={appLang} 
            repos={reposList} 
            isModalOpen={isAnyModalOpen} 
            onOpenRepo={handleSelectRepo}
            isOpen={isTerminalOpen}
            onToggle={(next) => setIsTerminalOpen((prev) => (next !== undefined ? next : !prev))}
          />
        </Suspense>
      </ErrorBoundary>

      {/* 9. Full Developer Statistics & Changelog Modal for Repos */}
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

      {/* 9.5 Full Blog Stats & Interactive AI Synthesis Modal */}
      {blogStatsMounted && (
        <ErrorBoundary compact lang={appLang} onReset={() => { setIsBlogStatsModalOpen(false); setBlogStatsMounted(false); }}>
          <Suspense fallback={isBlogStatsModalOpen ? <ModalLoadingFallback lang={appLang} /> : null}>
            <BlogStatsModal
              isOpen={isBlogStatsModalOpen}
              onClose={() => {
                setIsBlogStatsModalOpen(false);
                setBlogStatsInitialPrompt(null);
              }}
              blogPosts={BLOG_POSTS}
              lang={appLang}
              initialPostId={blogStatsTargetPostId}
              initialTab={blogStatsInitialTab}
              initialVersionMode={blogStatsInitialVersionMode}
              initialPrompt={blogStatsInitialPrompt}
              openRequestKey={blogStatsOpenKey}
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

      {/* 9.6 Obsidian Galaxy Constellation Network Graph Modal */}
      {galaxyMounted && (
        <ErrorBoundary compact lang={appLang} onReset={() => { setIsGalaxyModalOpen(false); setGalaxyMounted(false); }}>
          <Suspense fallback={isGalaxyModalOpen ? <ModalLoadingFallback lang={appLang} /> : null}>
            <GalaxyGraphModal
              isOpen={isGalaxyModalOpen}
              onClose={() => setIsGalaxyModalOpen(false)}
              blogPosts={BLOG_POSTS}
              repositories={reposList}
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

      {/* 9.8 Mobile Filter Bottom Sheet Modal (<768px) */}
      <AnimatePresence>
        {isMobileSidebarOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsMobileSidebarOpen(false)}
            className="md:hidden modal-portal-viewport bg-[#050a19]/75 backdrop-blur-sm z-50 flex items-end justify-center"
          >
            <motion.div
              ref={mobileFilterSheetRef}
              role="dialog"
              aria-modal="true"
              aria-label={
                activeWorkspaceTab === 'projects'
                  ? (appLang === 'en' ? 'Filter Categories' : 'Filtruj Kategorie')
                  : (appLang === 'en' ? 'Filter Blog Tags' : 'Filtruj Tagi Wpisów')
              }
              tabIndex={-1}
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 30, stiffness: 320 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-h-[82dvh] bg-[var(--bg-1)] border-t border-[var(--border-strong)] flex flex-col shadow-2xl"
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

              <div className="overflow-y-auto modal-scroll-safe p-3 space-y-1 font-mono text-xs">
                {activeWorkspaceTab === 'projects' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => { setSelectedCategory('all'); setIsMobileSidebarOpen(false); }}
                      className={`w-full min-h-[44px] flex items-center justify-between px-3 border-l-2 uppercase font-bold ${
                        selectedCategory === 'all'
                          ? 'bg-theme-accent/[0.1] border-theme-accent text-theme-accent'
                          : 'border-transparent text-[var(--text)]/90 hover:bg-[var(--bg-2)]'
                      }`}
                    >
                      <span>00. {appLang === 'en' ? 'Show All' : 'Wszystko'}</span>
                      <span className="tabular-nums text-[11px]">{categoryCounts.all || 0}</span>
                    </button>
                    {sortedCategories.map((catSpec, idx) => {
                      const count = categoryCounts[catSpec.key] || 0;
                      const isSelected = selectedCategory === catSpec.key;
                      const label = appLang === 'en' ? catSpec.labelEn : catSpec.labelPl;
                      return (
                        <button
                          key={catSpec.key}
                          type="button"
                          onClick={() => { setSelectedCategory(catSpec.key); setIsMobileSidebarOpen(false); }}
                          className={`w-full min-h-[44px] flex items-center justify-between px-3 border-l-2 uppercase font-bold ${
                            isSelected
                              ? 'bg-theme-accent/[0.1] border-theme-accent text-theme-accent'
                              : count === 0
                                ? 'border-transparent text-[var(--text-dim)] opacity-40'
                                : 'border-transparent text-[var(--text)]/90 hover:bg-[var(--bg-2)]'
                          }`}
                        >
                          <span>{String(idx + 1).padStart(2, '0')}. {label}</span>
                          <span className="tabular-nums text-[11px]">{count}</span>
                        </button>
                      );
                    })}
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => { setSelectedBlogTag('all'); setIsMobileSidebarOpen(false); }}
                      className={`w-full min-h-[44px] flex items-center justify-between px-3 border-l-2 uppercase font-bold ${
                        selectedBlogTag === 'all'
                          ? 'bg-theme-accent/[0.1] border-theme-accent text-theme-accent'
                          : 'border-transparent text-[var(--text)]/90 hover:bg-[var(--bg-2)]'
                      }`}
                    >
                      <span>00. {appLang === 'en' ? 'Show All' : 'Wszystko'}</span>
                      <span className="tabular-nums text-[11px]">{BLOG_POSTS.length}</span>
                    </button>
                    {allBlogTags.map((tag, idx) => {
                      const cnt = BLOG_POSTS.filter(b => b.tags.includes(tag)).length;
                      const isSelected = selectedBlogTag === tag;
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => { setSelectedBlogTag(tag); setIsMobileSidebarOpen(false); }}
                          className={`w-full min-h-[44px] flex items-center justify-between px-3 border-l-2 uppercase font-bold ${
                            isSelected
                              ? 'bg-theme-accent/[0.1] border-theme-accent text-theme-accent'
                              : 'border-transparent text-[var(--text)]/90 hover:bg-[var(--bg-2)]'
                          }`}
                        >
                          <span>{String(idx + 1).padStart(2, '0')}. {tag.toUpperCase()}</span>
                          <span className="tabular-nums text-[11px]">{cnt}</span>
                        </button>
                      );
                    })}
                  </>
                )}
              </div>

              <div className="p-3 border-t border-[var(--border)] bg-[var(--bg-0)] pb-[max(0.75rem,env(safe-area-inset-bottom,0px))]">
                <button
                  type="button"
                  onClick={() => setIsMobileSidebarOpen(false)}
                  className="w-full h-11 bg-[#3b82f6] hover:bg-[#2563eb] text-white font-sans font-semibold text-sm cursor-pointer"
                >
                  {appLang === 'en' ? 'Done' : 'Gotowe'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 9.9 Command Palette Modal (Ctrl/Cmd + K) */}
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
              onOpenTerminal={() => setIsTerminalOpen(true)}
              onToggleLang={() => setAppLang((l) => (l === 'en' ? 'pl' : 'en'))}
              onOpenTokenAdmin={() => setIsTokenModalOpen(true)}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {/* 10. GitHub Token Config Modal */}
      <AnimatePresence>
        {isTokenModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            id="token_modal_backdrop"
            className="modal-portal-viewport bg-[#050a19]/75 backdrop-blur-[4px] z-50 flex items-center justify-center p-3 sm:p-4 overscroll-contain"
            onClick={() => setIsTokenModalOpen(false)}
          >
            <motion.div
              ref={tokenModalRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="token_modal_title"
              tabIndex={-1}
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              id="token_modal_window"
              className="bg-theme-bg1 border border-theme-border max-w-md w-[92%] sm:w-full max-h-[82dvh] sm:max-h-[85dvh] overflow-y-auto modal-scroll-safe p-3.5 sm:p-5 relative shadow-[0_0_0_1px_rgba(2,6,23,0.6),0_24px_60px_-12px_rgba(2,6,23,0.9),0_0_120px_rgba(2,6,23,0.6)] flex flex-col scrollbar-thin scrollbar-thumb-neutral-800 my-auto"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex items-start justify-between gap-2.5 mb-3 border-b border-theme-border pb-2.5">
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <div className="p-1.5 bg-amber-950/60 border border-amber-700/60 text-amber-400 shrink-0 mt-0.5">
                    <Lock size={13} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 id="token_modal_title" className="text-xs sm:text-[13px] font-bold font-mono text-white tracking-wider uppercase leading-snug">
                        {appLang === 'en' ? 'ADMIN ACCESS CONSOLE' : 'KONSOLA ADMINISTRATORA'}
                      </h3>
                      <span className="text-[11px] uppercase px-1.5 py-0.5 bg-amber-500/20 border border-amber-500/50 text-amber-300 font-bold font-mono whitespace-nowrap shrink-0 leading-none">
                        {appLang === 'en' ? 'ADMIN ONLY' : 'DLA ADMINA'}
                      </span>
                    </div>
                    <p className="text-[11px] font-mono text-amber-400/90 uppercase tracking-tight mt-0.5 leading-snug">
                      {appLang === 'en' ? 'Private Repositories Synchronization' : 'Synchronizacja Prywatnych Repozytoriów'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  id="close_token_modal_btn"
                  onClick={() => setIsTokenModalOpen(false)}
                  className="text-[var(--text-dim)] hover:text-white transition-colors cursor-pointer font-mono text-[11px] uppercase shrink-0 whitespace-nowrap pt-0.5"
                >
                  [{appLang === 'en' ? 'Close' : 'Zamknij'}]
                </button>
              </div>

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
                  ? "Public visitors view cached & static snapshots. Authenticating with an authorized GitHub Personal Access Token (PAT) unlocks live synchronization with restricted/private repositories."
                  : "Domyślnie goście widzą zoptymalizowany zapis publiczny. Wprowadzenie autoryzowanego tokenu GitHub PAT odblokowuje pełną synchronizację z prywatnymi projektami."}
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
                    <span className={`px-1.5 py-0.5 rounded-none font-bold uppercase tracking-widest ${
                      SHOW_PRIVATE_REPOS_TO_PUBLIC 
                        ? 'bg-emerald-950/60 text-emerald-400 border border-emerald-800/60' 
                        : 'bg-rose-950/60 text-rose-400 border border-rose-800/60'
                    }`}>
                      {SHOW_PRIVATE_REPOS_TO_PUBLIC 
                        ? (appLang === 'en' ? 'ENABLED' : 'WŁĄCZONA') 
                        : (appLang === 'en' ? 'HIDDEN' : 'UKRYTE')}
                    </span>
                  </div>

                  <p className="text-[11px] font-sans text-[var(--text)]/90 leading-normal mb-2.5">
                    {appLang === 'en' 
                      ? "1. Export compiled list of repositories below and save in 'src/data.ts'." 
                      : "1. Wyeksportuj listę repozytoriów poniżej i zapisz ją w pliku 'src/data.ts'."}
                    <br />
                    {appLang === 'en'
                      ? "2. To let everyone see your private projects without a token, set SHOW_PRIVATE_REPOS_TO_PUBLIC to true in 'src/data.ts'."
                      : "2. Aby każdy widział Twoje prywatne projekty bez tokenu, zmień SHOW_PRIVATE_REPOS_TO_PUBLIC na true w 'src/data.ts'."}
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
                      const trimmed = tempTokenValue.trim();
                      if (trimmed) {
                        localStorage.setItem('github_personal_token', trimmed);
                        setHasGithubToken(true);
                        setHidePrivate(false);
                      } else {
                        localStorage.removeItem('github_personal_token');
                        localStorage.removeItem('github_sync_stats');
                        setSyncStats({ lastSync: null, publicCount: 0, privateCount: 0 });
                        setHasGithubToken(false);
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
                        localStorage.removeItem('github_personal_token');
                        localStorage.removeItem('github_sync_stats');
                        setSyncStats({ lastSync: null, publicCount: 0, privateCount: 0 });
                        setTempTokenValue('');
                        setHasGithubToken(false);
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
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

    </div>
  );
}
