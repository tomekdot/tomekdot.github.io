/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FolderGit2, BookOpen, Maximize2, X } from 'lucide-react';

export interface MinimizedWindowItem {
  key: string;
  id?: string;
  type: 'repo' | 'blog';
  title: string;
  badge: string;
  onRestore: () => void;
  onClose: () => void;
  restoreBtnId?: string;
  closeBtnId?: string;
}

interface MinimizedDockProps {
  items: MinimizedWindowItem[];
  lang: 'en' | 'pl';
  isScrollHidden?: boolean;
  isTerminalOpen?: boolean;
  onSheetOpenChange?: (open: boolean) => void;
}

export default function MinimizedDock({
  items,
  lang,
  isScrollHidden: controlledHidden,
  isTerminalOpen = false,
  onSheetOpenChange,
}: MinimizedDockProps) {
  const [isOverflowOpen, setIsOverflowOpen] = useState(false);
  const [isMobileSheetOpen, setIsMobileSheetOpen] = useState(false);
  const [internalScrollHidden, setInternalScrollHidden] = useState(false);
  const overflowRef = useRef<HTMLDivElement | null>(null);
  const lastScrollYRef = useRef(0);

  const isControlled = controlledHidden !== undefined;
  const isScrollHidden = isTerminalOpen || isMobileSheetOpen
    ? false
    : (isControlled ? controlledHidden : internalScrollHidden);

  useEffect(() => {
    onSheetOpenChange?.(isMobileSheetOpen);
  }, [isMobileSheetOpen, onSheetOpenChange]);

  // Desktop (>= 768px): up to 3 wide cards + overflow popover
  const visibleItems = items.slice(0, 3);
  const overflowItems = items.slice(3);

  // Mobile (< 768px): only the most recently minimized window + "+N" chip for remaining
  const mobilePrimary = items[0];
  const mobileOthers = items.slice(1);

  useEffect(() => {
    if (overflowItems.length === 0) {
      setIsOverflowOpen(false);
    }
  }, [overflowItems.length]);

  useEffect(() => {
    if (mobileOthers.length === 0) {
      setIsMobileSheetOpen(false);
    }
  }, [mobileOthers.length]);

  // Desktop overflow popover dismiss
  useEffect(() => {
    if (!isOverflowOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (overflowRef.current && !overflowRef.current.contains(e.target as Node)) {
        setIsOverflowOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setIsOverflowOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [isOverflowOpen]);

  // Mobile bottom sheet Escape key dismiss
  useEffect(() => {
    if (!isMobileSheetOpen) return;
    if (!isControlled) setInternalScrollHidden(false);
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setIsMobileSheetOpen(false);
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isMobileSheetOpen, isControlled]);

  // Fallback self-managed scroll hide only when not controlled by App
  useEffect(() => {
    if (isControlled || typeof window === 'undefined' || items.length === 0) {
      if (!isControlled) setInternalScrollHidden(false);
      return;
    }

    lastScrollYRef.current = window.scrollY;

    const handleScroll = () => {
      if (window.innerWidth >= 768 || isMobileSheetOpen || isTerminalOpen) {
        setInternalScrollHidden(false);
        lastScrollYRef.current = window.scrollY;
        return;
      }

      const y = window.scrollY;
      const down = y > lastScrollYRef.current + 4;
      const up = y < lastScrollYRef.current - 4;
      const nearTop = y <= 24;
      const nearBottom = window.innerHeight + y >= document.documentElement.scrollHeight - 100;

      if (nearTop || nearBottom || up) {
        setInternalScrollHidden(false);
      } else if (down && y > 40) {
        setInternalScrollHidden(true);
      }

      lastScrollYRef.current = y;
    };

    const handleResize = () => {
      if (window.innerWidth >= 768) {
        setInternalScrollHidden(false);
        setIsMobileSheetOpen(false);
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleResize, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleResize);
    };
  }, [isControlled, items.length, isMobileSheetOpen, isTerminalOpen]);

  if (items.length === 0 || !mobilePrimary) return null;

  const restoreActionText = lang === 'en' ? 'Restore window' : 'Przywróć okno';
  const restoreHintText = lang === 'en' ? 'Click to restore' : 'Kliknij, aby przywrócić';

  return (
    <>
      <div
        id="minimized_windows_tray"
        className={`dock pointer-events-auto${isScrollHidden ? ' dock--hidden' : ''}`}
        role="region"
        aria-label={lang === 'en' ? 'Minimized windows' : 'Zminimalizowane okna'}
      >
        {/* Mobile (< 768px): Single 44px mini-player bar for most recently minimized window */}
        <div
          id="mobile_dock_bar"
          role="button"
          tabIndex={0}
          onClick={mobilePrimary.onRestore}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              mobilePrimary.onRestore();
            }
          }}
          title={`${mobilePrimary.title} — ${restoreActionText}`}
          aria-label={`${mobilePrimary.title} — ${restoreActionText}`}
          className="dock__mobile-bar md:hidden select-none touch-manipulation cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent"
        >
          <span className="dock__icon flex items-center justify-center" aria-hidden="true">
            {mobilePrimary.type === 'repo' ? (
              <FolderGit2 size={18} />
            ) : (
              <BookOpen size={18} />
            )}
          </span>

          <div className="dock__text min-w-0 flex-1">
            <div
              translate={mobilePrimary.type === 'repo' ? 'no' : undefined}
              className="dock__title--mobile"
            >
              {mobilePrimary.title}
            </div>
          </div>

          {mobileOthers.length > 0 && (
            <button
              type="button"
              id="mobile_dock_more_btn"
              onClick={(e) => {
                e.stopPropagation();
                setIsMobileSheetOpen((prev) => !prev);
              }}
              aria-expanded={isMobileSheetOpen}
              aria-controls="mobile_dock_sheet"
              aria-label={
                lang === 'en'
                  ? `Show ${mobileOthers.length} more minimized windows`
                  : `Pokaż ${mobileOthers.length} więcej zminimalizowanych okien`
              }
              className="dock__more--mobile inline-flex items-center justify-center tabular-nums cursor-pointer touch-manipulation hover:text-[var(--text)] hover:bg-[var(--bg-2)] transition-colors"
            >
              +{mobileOthers.length}
            </button>
          )}

          <button
            type="button"
            id="mobile_dock_close_btn"
            onClick={(e) => {
              e.stopPropagation();
              mobilePrimary.onClose();
            }}
            aria-label={lang === 'en' ? `Close ${mobilePrimary.title}` : `Zamknij ${mobilePrimary.title}`}
            title={lang === 'en' ? 'Close window' : 'Zamknij okno'}
            className="dock__btn dock__btn--close dock__btn--mobile-close touch-manipulation"
          >
            <X size={16} />
          </button>
        </div>

        {/* Desktop (>= 768px): Wide card tray + overflow popover */}
        <div className="dock__desktop-row hidden md:flex items-center gap-3 min-w-0">
          <div className="dock__scroll flex items-center gap-3 min-w-0">
            {visibleItems.map((item) => (
              <div
                key={item.key}
                id={item.id}
                role="button"
                tabIndex={0}
                onClick={item.onRestore}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    item.onRestore();
                  }
                }}
                title={`${item.title} — ${restoreHintText}`}
                aria-label={`${item.title} (${item.badge}). ${restoreActionText}`}
                className="dock__item select-none touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent"
              >
                <span className="shrink-0 flex items-center justify-center w-6 h-6 text-theme-accent">
                  {item.type === 'repo' ? (
                    <FolderGit2 size={17} className="text-theme-accent" />
                  ) : (
                    <BookOpen size={17} className="text-[#34d399]" />
                  )}
                </span>

                <div className="dock__text">
                  <div
                    translate={item.type === 'repo' ? 'no' : undefined}
                    className="dock__title"
                  >
                    {item.title}
                  </div>
                  <div className="dock__hint tracking-normal">
                    {restoreHintText}
                  </div>
                </div>

                <span className="dock__badge">
                  {item.badge}
                </span>

                <button
                  type="button"
                  id={item.restoreBtnId}
                  onClick={(e) => {
                    e.stopPropagation();
                    item.onRestore();
                  }}
                  aria-label={lang === 'en' ? `Restore ${item.title}` : `Przywróć ${item.title}`}
                  title={lang === 'en' ? 'Restore window' : 'Przywróć okno'}
                  className="dock__btn dock__btn--expand touch-manipulation"
                >
                  <Maximize2 size={14} />
                </button>

                <button
                  type="button"
                  id={item.closeBtnId}
                  onClick={(e) => {
                    e.stopPropagation();
                    item.onClose();
                  }}
                  aria-label={lang === 'en' ? `Close ${item.title}` : `Zamknij ${item.title}`}
                  title={lang === 'en' ? 'Close window' : 'Zamknij okno'}
                  className="dock__btn dock__btn--close touch-manipulation"
                >
                  <X size={15} />
                </button>
              </div>
            ))}
          </div>

          {overflowItems.length > 0 && (
            <div ref={overflowRef} className="relative shrink-0">
              <button
                type="button"
                id="dock_overflow_btn"
                onClick={() => setIsOverflowOpen((prev) => !prev)}
                aria-expanded={isOverflowOpen}
                aria-label={
                  lang === 'en'
                    ? `Show ${overflowItems.length} more minimized windows`
                    : `Pokaż ${overflowItems.length} więcej zminimalizowanych okien`
                }
                className="dock__more tabular-nums"
              >
                +{overflowItems.length}
              </button>

              {isOverflowOpen && (
                <div
                  role="menu"
                  aria-label={lang === 'en' ? 'More minimized windows' : 'Pozostałe zminimalizowane okna'}
                  className="absolute bottom-full right-0 mb-2 w-[300px] sm:w-[340px] max-w-[calc(100vw-24px)] bg-theme-bg1 border border-theme-border-strong shadow-[0_16px_40px_-8px_rgba(2,6,23,0.9)] p-1.5 space-y-1 z-50"
                >
                  {overflowItems.map((item) => (
                    <div
                      key={item.key}
                      role="menuitem"
                      tabIndex={0}
                      onClick={() => {
                        setIsOverflowOpen(false);
                        item.onRestore();
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setIsOverflowOpen(false);
                          item.onRestore();
                        }
                      }}
                      title={item.title}
                      className="flex items-center gap-2.5 px-2.5 py-2 bg-transparent hover:bg-theme-bg2 border border-transparent hover:border-[#60a5fa] cursor-pointer transition-colors"
                    >
                      <span className="shrink-0">
                        {item.type === 'repo' ? (
                          <FolderGit2 size={15} className="text-theme-accent" />
                        ) : (
                          <BookOpen size={15} className="text-[#34d399]" />
                        )}
                      </span>
                      <span className="flex-1 min-w-0 font-mono text-xs font-semibold text-[var(--text)] truncate">
                        {item.title}
                      </span>
                      <span className="dock__badge">
                        {item.badge}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          item.onClose();
                        }}
                        aria-label={lang === 'en' ? `Close ${item.title}` : `Zamknij ${item.title}`}
                        className="dock__btn dock__btn--close"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Mobile (+N) Bottom Sheet listing remaining minimized windows (48px rows) */}
      {typeof document !== 'undefined' && isMobileSheetOpen && mobileOthers.length > 0 && createPortal(
        <div
          onClick={() => setIsMobileSheetOpen(false)}
          className="fixed inset-0 z-50 bg-[var(--backdrop)] backdrop-blur-xs flex items-end md:hidden"
        >
          <div
            id="mobile_dock_sheet"
            role="dialog"
            aria-modal="true"
            aria-label={lang === 'en' ? 'Other minimized windows' : 'Pozostałe zminimalizowane okna'}
            onClick={(e) => e.stopPropagation()}
            style={{ paddingBottom: 'max(10px, env(safe-area-inset-bottom, 0px))' }}
            className="w-full bg-[var(--bg-1)] border-t-2 border-t-[var(--accent)] border-x border-[var(--border-strong)] rounded-t-[12px] shadow-[0_-12px_36px_-8px_rgba(2,6,23,0.9)] overflow-hidden"
          >
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-[var(--border)] bg-[var(--bg-2)]">
              <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--text-dim)]">
                {lang === 'en' ? 'Minimized windows' : 'Zminimalizowane okna'} ({mobileOthers.length})
              </span>
              <button
                type="button"
                onClick={() => setIsMobileSheetOpen(false)}
                aria-label={lang === 'en' ? 'Close list' : 'Zamknij listę'}
                className="w-9 h-9 inline-flex items-center justify-center text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer touch-manipulation"
              >
                <X size={16} />
              </button>
            </div>

            <div className="max-h-[55dvh] overflow-y-auto modal-scroll-safe">
              {mobileOthers.map((item) => (
                <div
                  key={item.key}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    setIsMobileSheetOpen(false);
                    item.onRestore();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setIsMobileSheetOpen(false);
                      item.onRestore();
                    }
                  }}
                  aria-label={`${item.title} — ${restoreActionText}`}
                  className="h-12 min-h-[48px] px-3 flex items-center gap-2.5 border-b border-[var(--border)] last:border-b-0 hover:bg-[var(--bg-2)] active:bg-[var(--bg-2)] cursor-pointer transition-colors touch-manipulation"
                >
                  <span className="dock__icon flex items-center justify-center" aria-hidden="true">
                    {item.type === 'repo' ? (
                      <FolderGit2 size={18} />
                    ) : (
                      <BookOpen size={18} />
                    )}
                  </span>
                  <span
                    translate={item.type === 'repo' ? 'no' : undefined}
                    className="flex-1 min-w-0 font-sans text-[13px] font-medium text-[var(--text)] truncate"
                  >
                    {item.title}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      item.onClose();
                    }}
                    aria-label={lang === 'en' ? `Close ${item.title}` : `Zamknij ${item.title}`}
                    title={lang === 'en' ? 'Close window' : 'Zamknij okno'}
                    className="dock__btn dock__btn--close dock__btn--mobile-close shrink-0 touch-manipulation"
                  >
                    <X size={16} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
