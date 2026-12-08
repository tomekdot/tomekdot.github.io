/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  Search,
  FolderGit2,
  Newspaper,
  Tag,
  Terminal,
  Sparkles,
  BarChart3,
  Globe,
  CornerDownLeft,
  KeyRound,
  X,
} from 'lucide-react';
import { Repository, BlogPost } from '../types';
import { getLanguageColor } from '../data';
import { useFocusTrap } from '../hooks/useFocusTrap';

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  repos: Repository[];
  posts: BlogPost[];
  lang: 'en' | 'pl';
  onSelectRepo: (repo: Repository) => void;
  onSelectPost: (post: BlogPost) => void;
  onSelectBlogTag: (tag: string) => void;
  onJumpSection: (id: string) => void;
  onOpenGalaxy: () => void;
  onOpenDevStats: () => void;
  onOpenBlogStats: () => void;
  onOpenTerminal: () => void;
  onToggleLang: () => void;
  onOpenTokenAdmin?: () => void;
  onOpenLocalEnv?: () => void;
}

interface PaletteItem {
  id: string;
  group: 'action' | 'repo' | 'post' | 'tag';
  title: string;
  subtitle?: string;
  meta?: string;
  langColor?: string;
  keywords: string;
  onSelect: () => void;
}

export default function CommandPalette({
  isOpen,
  onClose,
  repos,
  posts,
  lang,
  onSelectRepo,
  onSelectPost,
  onSelectBlogTag,
  onJumpSection,
  onOpenGalaxy,
  onOpenDevStats,
  onOpenBlogStats,
  onOpenTerminal,
  onToggleLang,
  onOpenTokenAdmin,
  onOpenLocalEnv,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useFocusTrap(isOpen, dialogRef, onClose);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setActiveIndex(0);
    }
  }, [isOpen]);

  const allItems = useMemo<PaletteItem[]>(() => {
    const actions: PaletteItem[] = [
      {
        id: 'act:featured',
        group: 'action',
        title: lang === 'en' ? 'Jump to Featured Projects' : 'Skocz do Wyróżnionych Projektów',
        subtitle: '#featured',
        keywords: 'featured pinned top projects wyróznione',
        onSelect: () => {
          onClose();
          onJumpSection('featured');
        },
      },
      {
        id: 'act:projects',
        group: 'action',
        title: lang === 'en' ? 'Jump to All Repositories' : 'Skocz do Wszystkich Repozytoriów',
        subtitle: '#projects',
        keywords: 'projects repositories repos code katalog projekty',
        onSelect: () => {
          onClose();
          onJumpSection('projects');
        },
      },
      {
        id: 'act:journal',
        group: 'action',
        title: lang === 'en' ? 'Jump to Developer Journal' : 'Skocz do Dziennika Dewelopera',
        subtitle: '#journal',
        keywords: 'journal blog posts articles dziennik wpisy',
        onSelect: () => {
          onClose();
          onJumpSection('journal');
        },
      },
      {
        id: 'act:galaxy',
        group: 'action',
        title: lang === 'en' ? 'Open Constellation Graph' : 'Otwórz Graf Constellation',
        subtitle: 'Interactive Graph',
        keywords: 'constellation galaxy graph map nodes',
        onSelect: () => {
          onClose();
          onOpenGalaxy();
        },
      },
      {
        id: 'act:devstats',
        group: 'action',
        title: lang === 'en' ? 'Open Developer Stats & Telemetry' : 'Otwórz Statystyki Dewelopera',
        subtitle: 'Languages & Activity',
        keywords: 'stats developer telemetry languages',
        onSelect: () => {
          onClose();
          onOpenDevStats();
        },
      },
      {
        id: 'act:blogstats',
        group: 'action',
        title: lang === 'en' ? 'Open Blog Stats & AI Synthesis' : 'Otwórz Statystyki Bloga i AI',
        subtitle: 'AI Inspector',
        keywords: 'blog stats ai synthesis inspector',
        onSelect: () => {
          onClose();
          onOpenBlogStats();
        },
      },
      {
        id: 'act:terminal',
        group: 'action',
        title: lang === 'en' ? 'Open Developer Terminal' : 'Otwórz Terminal Dewelopera',
        subtitle: '>_ CLI',
        keywords: 'terminal console shell cli command',
        onSelect: () => {
          onClose();
          onOpenTerminal();
        },
      },
      {
        id: 'act:lang',
        group: 'action',
        title: lang === 'en' ? 'Switch Language to Polski (PL)' : 'Zmień Język na English (EN)',
        subtitle: lang === 'en' ? 'EN → PL' : 'PL → EN',
        keywords: 'language polski english translate en pl',
        onSelect: () => {
          onToggleLang();
          onClose();
        },
      },
      ...(onOpenLocalEnv
        ? [
            {
              id: 'act:local-env',
              group: 'action' as const,
              title:
                lang === 'en'
                  ? 'Connect your AI key & model'
                  : 'Połącz swój klucz AI i model',
              subtitle:
                lang === 'en'
                  ? 'Google Gemini, Anthropic Claude or Local · Local only'
                  : 'Google Gemini, Anthropic Claude lub lokalny · Tylko lokalnie',
              keywords: 'api key gemini claude ollama local model connect config',
              onSelect: () => {
                onClose();
                onOpenLocalEnv();
              },
            },
          ]
        : []),
      ...(onOpenTokenAdmin
        ? [
            {
              id: 'act:github-sync-token',
              group: 'action' as const,
              title: lang === 'en' ? 'GitHub Sync & Unlock Private Repos' : 'Synchronizacja GitHub i Prywatne Projekty',
              subtitle: lang === 'en' ? 'Owner PAT · Unlock private repos' : 'Token właściciela · Odblokuj prywatne',
              keywords: 'github token admin sync api pat key private prywatne unlock odblokuj',
              onSelect: () => {
                onClose();
                onOpenTokenAdmin();
              },
            },
          ]
        : []),
    ];

    const repoItems: PaletteItem[] = repos.map((repo) => ({
      id: `repo:${repo.name}`,
      group: 'repo',
      title: repo.name,
      subtitle: lang === 'en' ? repo.desc : repo.descPl || repo.desc,
      meta: `${repo.lang || 'Shell'} · ★${repo.stars}`,
      langColor: getLanguageColor(repo.lang),
      keywords: `${repo.name} ${repo.desc} ${repo.descPl || ''} ${repo.lang} ${repo.cat.join(' ')}`,
      onSelect: () => {
        onClose();
        onSelectRepo(repo);
      },
    }));

    const postItems: PaletteItem[] = posts.map((post) => ({
      id: `post:${post.id}`,
      group: 'post',
      title: lang === 'en' ? post.titleEn : post.titlePl,
      subtitle: post.date,
      meta: post.tags.slice(0, 2).map((t) => `#${t}`).join(' '),
      keywords: `${post.titleEn} ${post.titlePl} ${post.tags.join(' ')} ${post.date}`,
      onSelect: () => {
        onClose();
        onSelectPost(post);
      },
    }));

    const uniqueTags = Array.from(new Set(posts.flatMap((p) => p.tags)));
    const tagItems: PaletteItem[] = uniqueTags.map((tag) => ({
      id: `tag:${tag}`,
      group: 'tag',
      title: `#${tag}`,
      subtitle: lang === 'en' ? 'Filter journal by tag' : 'Filtruj wpisy po tagu',
      keywords: `tag ${tag}`,
      onSelect: () => {
        onClose();
        onSelectBlogTag(tag);
        onJumpSection('journal');
      },
    }));

    return [...actions, ...repoItems, ...postItems, ...tagItems];
  }, [
    repos,
    posts,
    lang,
    onClose,
    onJumpSection,
    onOpenGalaxy,
    onOpenDevStats,
    onOpenBlogStats,
    onOpenTerminal,
    onToggleLang,
    onSelectRepo,
    onSelectPost,
    onSelectBlogTag,
    onOpenTokenAdmin,
    onOpenLocalEnv,
  ]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return allItems.slice(0, 14);
    }
    const tokens = q.split(/\s+/).filter(Boolean);
    return allItems
      .filter((item) => {
        const hay = `${item.title} ${item.subtitle || ''} ${item.keywords}`.toLowerCase();
        return tokens.every((tok) => hay.includes(tok));
      })
      .slice(0, 20);
  }, [allItems, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (filteredItems.length === 0 ? 0 : (prev + 1) % filteredItems.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        filteredItems.length === 0 ? 0 : (prev - 1 + filteredItems.length) % filteredItems.length
      );
    } else if (e.key === 'Enter' && filteredItems[activeIndex]) {
      e.preventDefault();
      filteredItems[activeIndex].onSelect();
    }
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-[1000] bg-[rgba(5,10,25,0.75)] backdrop-blur-sm flex items-start justify-center pt-[clamp(12px,10dvh,88px)] pb-[max(12px,env(safe-area-inset-bottom,0px))] px-[max(12px,env(safe-area-inset-left,0px))] overscroll-contain"
        >
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label={lang === 'en' ? 'Command Palette' : 'Paleta Poleceń'}
            tabIndex={-1}
            initial={{ opacity: 0, scale: 0.97, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -6 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={handleKeyDown}
            className="w-full max-w-xl bg-theme-bg1 border border-theme-border-strong rounded-[12px] shadow-2xl overflow-hidden flex flex-col max-h-[min(75dvh,calc(100dvh-2*var(--modal-gap)))] min-h-0"
          >
            {/* Search Input Header */}
            <div className="flex items-center gap-3 px-4 py-3 border-b border-theme-border bg-theme-bg2">
              <Search size={16} className="text-theme-accent shrink-0" />
              <input
                ref={inputRef}
                data-autofocus
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  lang === 'en'
                    ? 'Search repositories, journal posts, tags, or commands...'
                    : 'Szukaj repozytoriów, wpisów, tagów lub poleceń...'
                }
                aria-label={lang === 'en' ? 'Search command palette' : 'Przeszukaj paletę poleceń'}
                className="w-full bg-transparent text-sm font-sans text-[var(--text)] placeholder:text-[var(--text-dim)] focus:outline-none"
              />
              <button
                type="button"
                onClick={onClose}
                aria-label={lang === 'en' ? 'Close (Esc)' : 'Zamknij (Esc)'}
                className="w-10 h-10 flex items-center justify-center rounded-[6px] border border-[var(--border)] bg-[var(--bg-2)] text-[var(--text-dim)] hover:text-[#f87171] hover:border-[#f87171] hover:bg-[#f87171]/[0.08] focus-visible:text-[#f87171] focus-visible:border-[#f87171] transition-colors cursor-pointer shrink-0"
              >
                <X size={16} />
              </button>
            </div>

            {/* Results */}
            <div className="overflow-y-auto modal-scroll-safe p-2 space-y-1">
              {filteredItems.length === 0 ? (
                <div className="py-10 text-center text-sm font-sans text-[var(--text-dim)]">
                  {lang === 'en' ? 'No matching results found.' : 'Brak pasujących wyników.'}
                </div>
              ) : (
                filteredItems.map((item, idx) => {
                  const isActive = idx === activeIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={item.onSelect}
                      onMouseEnter={() => setActiveIndex(idx)}
                      className={`w-full text-left px-3 py-2.5 flex items-center justify-between gap-3 border transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-theme-accent/[0.08] border-theme-accent text-[var(--text)]'
                          : 'bg-transparent border-transparent hover:bg-theme-bg2 text-[var(--text)]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <span className="shrink-0">
                          {item.group === 'repo' ? (
                            <FolderGit2 size={15} className="text-theme-accent" />
                          ) : item.group === 'post' ? (
                            <Newspaper size={15} className="text-[#34d399]" />
                          ) : item.group === 'tag' ? (
                            <Tag size={15} className="text-[#c084fc]" />
                          ) : item.id === 'act:terminal' ? (
                            <Terminal size={15} className="text-theme-accent" />
                          ) : item.id === 'act:galaxy' ? (
                            <Sparkles size={15} className="text-[#c084fc]" />
                          ) : item.id === 'act:lang' ? (
                            <Globe size={15} className="text-[var(--text-dim)]" />
                          ) : item.id === 'act:local-env' ? (
                            <KeyRound size={15} className="text-[#34d399]" />
                          ) : (
                            <BarChart3 size={15} className="text-[var(--text-dim)]" />
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`text-sm truncate ${
                                item.group === 'repo' || item.group === 'tag'
                                  ? 'font-mono font-semibold'
                                  : 'font-sans font-medium'
                              } ${isActive ? 'text-theme-accent' : 'text-[var(--text)]'}`}
                            >
                              {item.title}
                            </span>
                          </div>
                          {item.subtitle && (
                            <p className="text-xs font-sans text-[var(--text-dim)] truncate mt-0.5">
                              {item.subtitle}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 text-[11px] font-mono text-[var(--text-dim)]">
                        {item.langColor && (
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: item.langColor }}
                          />
                        )}
                        {item.meta && <span className="hidden sm:inline tabular-nums">{item.meta}</span>}
                        {isActive && <CornerDownLeft size={13} className="text-theme-accent" />}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Footer Hints */}
            <div className="px-4 py-2 border-t border-theme-border bg-theme-bg2 flex items-center justify-between text-[11px] font-mono text-[var(--text-dim)]">
              <div className="flex items-center gap-3">
                <span>↑↓ {lang === 'en' ? 'navigate' : 'nawiguj'}</span>
                <span>↵ {lang === 'en' ? 'select' : 'wybierz'}</span>
                <span>ESC {lang === 'en' ? 'close' : 'zamknij'}</span>
              </div>
              <span className="tabular-nums">
                {filteredItems.length} {lang === 'en' ? 'items' : 'pozycji'}
              </span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
