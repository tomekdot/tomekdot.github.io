/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check, X } from 'lucide-react';
import { BlogPost } from '../types';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { formatDisplayDate } from '../lib/repoUtils';

interface ArticlePickerProps {
  posts: BlogPost[];
  selectedPostId: string;
  onSelect: (postId: string) => void;
  lang: 'en' | 'pl';
}

export default function ArticlePicker({
  posts,
  selectedPostId,
  onSelect,
  lang,
}: ArticlePickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [focusedIdx, setFocusedIdx] = useState(0);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [popoverPos, setPopoverPos] = useState<{ top: number; left: number; width: number; maxHeight: number }>({
    top: 0,
    left: 12,
    width: 440,
    maxHeight: 420,
  });

  const triggerRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const dragStartYRef = useRef<number | null>(null);
  const typeAheadRef = useRef<{ buffer: string; timer: number | null }>({ buffer: '', timer: null });

  const currentPost = posts.find((p) => p.id === selectedPostId) || posts[0];
  const currentTitle = currentPost ? (lang === 'en' ? currentPost.titleEn : currentPost.titlePl) : '';

  const closePicker = useCallback((restoreTriggerFocus = true) => {
    setIsOpen(false);
    setDragOffsetY(0);
    if (restoreTriggerFocus) {
      requestAnimationFrame(() => triggerRef.current?.focus());
    }
  }, []);

  useFocusTrap(isOpen, sheetRef, () => closePicker(true), { escapeDisabled: true });

  const updatePopoverPosition = useCallback(() => {
    const btn = triggerRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const maxW = Math.min(480, window.innerWidth - 24);
    const width = Math.max(300, Math.min(maxW, Math.max(rect.width + 120, 440)));
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
    const availableBelow = Math.max(160, window.innerHeight - rect.bottom - 18);
    const maxHeight = Math.min(420, availableBelow);
    const top = Math.max(12, Math.min(window.innerHeight - maxHeight - 12, rect.bottom + 6));
    setPopoverPos({ top, left, width, maxHeight });
  }, []);

  const openPicker = useCallback(() => {
    const activeIndex = Math.max(0, posts.findIndex((p) => p.id === selectedPostId));
    setFocusedIdx(activeIndex);
    setDragOffsetY(0);
    updatePopoverPosition();
    setIsOpen(true);
  }, [posts, selectedPostId, updatePopoverPosition]);

  useEffect(() => {
    if (!isOpen) return;
    updatePopoverPosition();
    window.addEventListener('resize', updatePopoverPosition);
    return () => window.removeEventListener('resize', updatePopoverPosition);
  }, [isOpen, updatePopoverPosition]);

  // Focus active item button when opened & sync scroll inside list
  useEffect(() => {
    if (!isOpen) return;
    const id = requestAnimationFrame(() => {
      const buttons = listRef.current?.querySelectorAll<HTMLButtonElement>('[role="option"]');
      const targetBtn = buttons?.[focusedIdx];
      targetBtn?.focus();
      targetBtn?.scrollIntoView({ block: 'nearest' });
    });
    return () => cancelAnimationFrame(id);
  }, [isOpen, focusedIdx]);

  // Capture-phase Escape & keyboard navigation + type-ahead search while open
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        closePicker(true);
        return;
      }

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setFocusedIdx((prev) => (prev + 1) % posts.length);
        return;
      }

      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setFocusedIdx((prev) => (prev - 1 + posts.length) % posts.length);
        return;
      }

      if (e.key === 'Home') {
        e.preventDefault();
        setFocusedIdx(0);
        return;
      }

      if (e.key === 'End') {
        e.preventDefault();
        setFocusedIdx(Math.max(0, posts.length - 1));
        return;
      }

      if (e.key === 'Enter' || e.key === ' ') {
        const activeEl = document.activeElement;
        if (activeEl && activeEl.getAttribute('role') === 'option') {
          e.preventDefault();
          const chosen = posts[focusedIdx];
          if (chosen) {
            setIsOpen(false);
            setDragOffsetY(0);
            onSelect(chosen.id);
            requestAnimationFrame(() => triggerRef.current?.focus());
          }
          return;
        }
      }

      // Type-ahead printable character match
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (typeAheadRef.current.timer) {
          window.clearTimeout(typeAheadRef.current.timer);
        }
        const nextQuery = (typeAheadRef.current.buffer + e.key).toLowerCase();
        typeAheadRef.current.buffer = nextQuery;
        typeAheadRef.current.timer = window.setTimeout(() => {
          typeAheadRef.current.buffer = '';
        }, 650);

        const foundIdx = posts.findIndex((p) => {
          const t = (lang === 'en' ? p.titleEn : p.titlePl).toLowerCase();
          return t.startsWith(nextQuery) || `#${p.id}`.startsWith(nextQuery);
        });
        const fallbackIdx =
          foundIdx !== -1
            ? foundIdx
            : posts.findIndex((p) => {
                const t = (lang === 'en' ? p.titleEn : p.titlePl).toLowerCase();
                return t.includes(nextQuery) || p.id.includes(nextQuery);
              });
        if (fallbackIdx !== -1) {
          setFocusedIdx(fallbackIdx);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      if (typeAheadRef.current.timer) {
        window.clearTimeout(typeAheadRef.current.timer);
      }
    };
  }, [isOpen, posts, focusedIdx, closePicker, onSelect, lang]);

  const handleTouchStart = (e: React.TouchEvent) => {
    const scrollTop = listRef.current?.scrollTop ?? 0;
    const isHeader = Boolean((e.target as HTMLElement).closest('[data-article-picker-handle]'));
    if (isHeader || scrollTop <= 2) {
      dragStartYRef.current = e.touches[0].clientY;
    } else {
      dragStartYRef.current = null;
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (dragStartYRef.current === null) return;
    const dy = e.touches[0].clientY - dragStartYRef.current;
    if (dy > 0) {
      setDragOffsetY(dy);
    }
  };

  const handleTouchEnd = () => {
    if (dragOffsetY >= 48) {
      closePicker(true);
    } else {
      setDragOffsetY(0);
    }
    dragStartYRef.current = null;
  };

  const handleChoose = (id: string) => {
    setIsOpen(false);
    setDragOffsetY(0);
    onSelect(id);
    requestAnimationFrame(() => triggerRef.current?.focus());
  };

  const pickerOverlay =
    isOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            id="article_picker_portal"
            onClick={() => closePicker(true)}
            className="fixed inset-0 z-[120] bg-[var(--backdrop)] backdrop-blur-[2px] flex items-end sm:block"
          >
            <div
              ref={sheetRef}
              role="dialog"
              aria-modal="true"
              aria-label={lang === 'en' ? 'Select target article' : 'Wybierz artykuł'}
              onClick={(e) => e.stopPropagation()}
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              onTouchEnd={handleTouchEnd}
              style={{
                ...(typeof window !== 'undefined' && window.innerWidth >= 640
                  ? {
                      position: 'fixed',
                      top: popoverPos.top,
                      left: popoverPos.left,
                      width: popoverPos.width,
                      maxHeight: popoverPos.maxHeight,
                    }
                  : dragOffsetY > 0
                    ? { transform: `translateY(${dragOffsetY}px)` }
                    : undefined),
              }}
              className="w-full max-h-[65dvh] sm:max-h-[420px] short:max-h-[92dvh] rounded-t-[14px] sm:rounded-[10px] short:rounded-t-[10px] bg-theme-bg1 border-t-2 border-t-theme-accent sm:border sm:border-[var(--border-strong)] shadow-[0_-16px_44px_rgba(2,6,23,0.9)] sm:shadow-[0_18px_48px_rgba(2,6,23,0.92)] flex flex-col overflow-hidden"
            >
              {/* Drag handle + header */}
              <div
                data-article-picker-handle
                className="shrink-0 px-4 pt-2 pb-2.5 sm:py-2.5 short:py-1.5 border-b border-theme-border bg-theme-bg2 flex flex-col gap-1.5"
              >
                <div className="sm:hidden short:hidden w-9 h-1 rounded-full bg-[var(--border-strong)] mx-auto" aria-hidden="true" />
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-bold uppercase tracking-[0.1em] text-[var(--text-dim)]">
                    {lang === 'en' ? `Articles (${posts.length})` : `Artykuły (${posts.length})`}
                  </span>
                  <button
                    type="button"
                    onClick={() => closePicker(true)}
                    aria-label={lang === 'en' ? 'Close article list' : 'Zamknij listę artykułów'}
                    className="w-9 h-9 sm:w-7 sm:h-7 rounded-[6px] flex items-center justify-center text-[var(--text-dim)] hover:text-[var(--text)] hover:bg-theme-bg3 cursor-pointer touch-manipulation"
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>

              {/* Scrollable styled article list */}
              <div
                ref={listRef}
                role="listbox"
                aria-label={lang === 'en' ? 'Journal articles' : 'Wpisy dziennika'}
                className="flex-1 min-h-0 overflow-y-auto modal-scroll-safe py-1 pb-[max(10px,env(safe-area-inset-bottom,0px))] sm:pb-1"
              >
                {posts.map((p, idx) => {
                  const isCurrent = p.id === selectedPostId;
                  const pTitle = lang === 'en' ? p.titleEn : p.titlePl;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      role="option"
                      aria-selected={isCurrent}
                      tabIndex={focusedIdx === idx ? 0 : -1}
                      onClick={() => handleChoose(p.id)}
                      onMouseEnter={() => setFocusedIdx(idx)}
                      className={`w-full min-h-[52px] short:min-h-[42px] py-2.5 short:py-1.5 px-4 text-left flex items-center justify-between gap-3 border-b border-theme-border/40 last:border-b-0 transition-colors cursor-pointer touch-manipulation focus:outline-none focus-visible:bg-theme-bg3 active:bg-theme-bg3 ${
                        isCurrent
                          ? 'bg-theme-accent/[0.1] text-theme-accent'
                          : 'text-[var(--text)] hover:bg-theme-bg2'
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
                          <span className={isCurrent ? 'text-theme-accent font-bold' : 'text-[var(--text-dim)] font-semibold'}>
                            #{p.id}
                          </span>
                          <span className="text-[var(--text-dim)]">·</span>
                          <span className="text-[var(--text-dim)]">{formatDisplayDate(p.date, lang)}</span>
                        </div>
                        <div
                          className={`font-sans text-[13px] sm:text-[14px] leading-snug line-clamp-2 ${
                            isCurrent ? 'font-semibold text-theme-accent' : 'font-medium text-[var(--text)]'
                          }`}
                        >
                          {pTitle}
                        </div>
                      </div>
                      {isCurrent && (
                        <Check size={16} className="text-theme-accent shrink-0" aria-hidden="true" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        id="blog_chat_article_picker_btn"
        onClick={() => (isOpen ? closePicker(true) : openPicker())}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={lang === 'en' ? 'Select target article' : 'Wybierz artykuł'}
        className={`min-w-0 flex-1 max-w-[380px] min-h-[36px] sm:h-8 short:min-h-0 short:h-8 px-2.5 short:px-2 rounded-[6px] border text-xs short:text-[11px] font-mono flex items-center justify-between gap-2 text-left transition-colors cursor-pointer touch-manipulation focus:outline-none focus-visible:border-theme-accent ${
          isOpen
            ? 'bg-theme-bg3 border-theme-accent text-[var(--text)]'
            : 'bg-theme-bg2 hover:bg-theme-bg3 border-theme-border hover:border-theme-accent text-[var(--text)]'
        }`}
      >
        <span className="truncate">
          {currentPost ? `#${currentPost.id} · ${currentTitle}` : ''}
        </span>
        <ChevronDown
          size={14}
          aria-hidden="true"
          className={`shrink-0 text-[var(--text-dim)] transition-transform duration-150 ${isOpen ? 'rotate-180 text-theme-accent' : ''}`}
        />
      </button>
      {pickerOverlay}
    </>
  );
}
