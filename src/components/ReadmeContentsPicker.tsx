/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check, X } from 'lucide-react';
import { useFocusTrap } from '../hooks/useFocusTrap';

export interface ReadmeContentsItem {
  id: string;
  text: string;
  level: 2 | 3;
}

interface ReadmeContentsPickerProps {
  headings: ReadmeContentsItem[];
  activeId: string;
  onSelect: (id: string) => void;
  lang: 'en' | 'pl';
}

export default function ReadmeContentsPicker({
  headings,
  activeId,
  onSelect,
  lang,
}: ReadmeContentsPickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [focusedIdx, setFocusedIdx] = useState(0);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [popoverPos, setPopoverPos] = useState<{ top: number; left: number; width: number }>({
    top: 0,
    left: 12,
    width: 320,
  });

  const triggerRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const dragStartYRef = useRef<number | null>(null);
  const typeAheadRef = useRef<{ buffer: string; timer: number | null }>({ buffer: '', timer: null });

  const options = React.useMemo(
    () => [
      { id: '__intro__', text: lang === 'en' ? 'Introduction' : 'Wstęp', level: 2 as const },
      ...headings,
    ],
    [headings, lang]
  );

  const currentOption = options.find((o) => o.id === activeId) || options[0];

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
    const maxW = Math.min(360, window.innerWidth - 24);
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - maxW - 12));
    const top = Math.min(window.innerHeight - 160, rect.bottom + 6);
    setPopoverPos({ top, left, width: Math.max(260, Math.min(maxW, rect.width + 64)) });
  }, []);

  const openPicker = useCallback(() => {
    const activeIndex = Math.max(0, options.findIndex((o) => o.id === activeId));
    setFocusedIdx(activeIndex);
    setDragOffsetY(0);
    updatePopoverPosition();
    setIsOpen(true);
  }, [options, activeId, updatePopoverPosition]);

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
        setFocusedIdx((prev) => (prev + 1) % options.length);
        return;
      }

      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setFocusedIdx((prev) => (prev - 1 + options.length) % options.length);
        return;
      }

      if (e.key === 'Home') {
        e.preventDefault();
        setFocusedIdx(0);
        return;
      }

      if (e.key === 'End') {
        e.preventDefault();
        setFocusedIdx(options.length - 1);
        return;
      }

      if (e.key === 'Enter' || e.key === ' ') {
        const activeEl = document.activeElement;
        if (activeEl && activeEl.getAttribute('role') === 'option') {
          e.preventDefault();
          const chosen = options[focusedIdx];
          if (chosen) {
            setIsOpen(false);
            setDragOffsetY(0);
            onSelect(chosen.id);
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

        const foundIdx = options.findIndex((opt) =>
          opt.text.toLowerCase().startsWith(nextQuery)
        );
        const fallbackIdx =
          foundIdx !== -1
            ? foundIdx
            : options.findIndex((opt) => opt.text.toLowerCase().includes(nextQuery));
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
  }, [isOpen, options, focusedIdx, closePicker, onSelect]);

  const handleTouchStart = (e: React.TouchEvent) => {
    const scrollTop = listRef.current?.scrollTop ?? 0;
    const isHeader = Boolean((e.target as HTMLElement).closest('[data-toc-handle]'));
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
  };

  const pickerOverlay =
    isOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            id="readme_toc_portal"
            onClick={() => closePicker(true)}
            className="fixed inset-0 z-[120] bg-[var(--backdrop)] backdrop-blur-[2px] flex items-end sm:block"
          >
            <div
              ref={sheetRef}
              role="dialog"
              aria-modal="true"
              aria-label={lang === 'en' ? 'Contents' : 'Spis treści'}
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
                    }
                  : dragOffsetY > 0
                    ? { transform: `translateY(${dragOffsetY}px)` }
                    : undefined),
              }}
              className="w-full max-h-[60dvh] sm:max-h-[420px] rounded-t-[14px] sm:rounded-[10px] bg-theme-bg1 border-t-2 border-t-theme-accent sm:border sm:border-[var(--border-strong)] shadow-[0_-16px_44px_rgba(2,6,23,0.9)] sm:shadow-[0_18px_48px_rgba(2,6,23,0.92)] flex flex-col overflow-hidden"
            >
              {/* Drag handle + header */}
              <div
                data-toc-handle
                className="shrink-0 px-4 pt-2 pb-2.5 sm:py-2.5 border-b border-theme-border bg-theme-bg2 flex flex-col gap-1.5"
              >
                <div className="sm:hidden w-9 h-1 rounded-full bg-[var(--border-strong)] mx-auto" aria-hidden="true" />
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-bold uppercase tracking-[0.1em] text-[var(--text-dim)]">
                    {lang === 'en' ? 'Contents' : 'Spis treści'}
                  </span>
                  <button
                    type="button"
                    onClick={() => closePicker(true)}
                    aria-label={lang === 'en' ? 'Close contents' : 'Zamknij spis treści'}
                    className="w-9 h-9 sm:w-7 sm:h-7 rounded-[6px] flex items-center justify-center text-[var(--text-dim)] hover:text-[var(--text)] hover:bg-theme-bg3 cursor-pointer touch-manipulation"
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>

              {/* Scrollable section options (>= 48px row height, pure section names with level indent) */}
              <div
                ref={listRef}
                role="listbox"
                aria-label={lang === 'en' ? 'Document sections' : 'Sekcje dokumentu'}
                className="flex-1 min-h-0 overflow-y-auto modal-scroll-safe py-1 pb-[max(10px,env(safe-area-inset-bottom,0px))] sm:pb-1"
              >
                {options.map((item, idx) => {
                  const isCurrent = item.id === activeId || (item.id === '__intro__' && !activeId);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="option"
                      aria-selected={isCurrent}
                      tabIndex={focusedIdx === idx ? 0 : -1}
                      onClick={() => handleChoose(item.id)}
                      onMouseEnter={() => setFocusedIdx(idx)}
                      className={`w-full min-h-[48px] py-2 pr-4 ${
                        item.level === 3 ? 'pl-8' : 'pl-4'
                      } text-left flex items-center justify-between gap-3 border-b border-theme-border/40 last:border-b-0 transition-colors cursor-pointer touch-manipulation focus:outline-none focus-visible:bg-theme-bg3 active:bg-theme-bg3 ${
                        isCurrent
                          ? 'bg-theme-accent/[0.1] text-theme-accent font-semibold'
                          : 'text-[var(--text)] hover:bg-theme-bg2'
                      }`}
                    >
                      <span
                        className={`min-w-0 flex-1 font-sans text-[14px] leading-snug truncate ${
                          item.level === 3 ? 'text-[13px] opacity-90' : ''
                        }`}
                      >
                        {item.level === 3 && (
                          <span className="text-[var(--text-dim)] mr-1.5 font-mono" aria-hidden="true">
                            └
                          </span>
                        )}
                        {item.text}
                      </span>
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
        id="readme_toc_trigger_btn"
        onClick={() => (isOpen ? closePicker(true) : openPicker())}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        className="flex-1 min-w-0 min-h-[44px] px-2.5 py-1 rounded-[6px] flex items-center justify-between gap-2 text-left bg-transparent hover:bg-theme-bg2 active:bg-theme-bg3 transition-colors cursor-pointer touch-manipulation"
      >
        <div className="min-w-0 flex flex-col justify-center">
          <span className="font-mono text-[10px] leading-none uppercase tracking-[0.08em] text-[var(--text-dim)]">
            {lang === 'en' ? 'Contents' : 'Spis treści'}
          </span>
          <span className="font-sans text-[13px] font-semibold text-[var(--text)] truncate leading-tight mt-0.5">
            {currentOption?.text || (lang === 'en' ? 'Introduction' : 'Wstęp')}
          </span>
        </div>
        <ChevronDown
          size={16}
          aria-hidden="true"
          className={`shrink-0 text-[var(--text-dim)] transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`}
        />
      </button>
      {pickerOverlay}
    </>
  );
}
