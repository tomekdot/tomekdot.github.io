/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Terminal, X, CornerDownRight, Square, CheckCircle2 } from 'lucide-react';
import { REPOS } from '../data';
import { Repository } from '../types';
import { 
  CommandOutput, 
  PomodoroState, 
  TerminalContext, 
  TERMINAL_I18N, 
  executeTerminalCommand, 
  getTabCompletion 
} from '../lib/terminalCommands';

interface TerminalConsoleProps {
  onSelectCategory: (cat: string) => void;
  lang: 'en' | 'pl';
  repos?: Repository[];
  isModalOpen?: boolean;
  onOpenRepo?: (repo: Repository) => void;
  onOpenLocalEnv?: () => void;
  isOpen?: boolean;
  onToggle?: (open?: boolean) => void;
}

export default function TerminalConsole({ 
  onSelectCategory, 
  lang, 
  repos = REPOS, 
  isModalOpen,
  onOpenRepo,
  onOpenLocalEnv,
  isOpen: propIsOpen,
  onToggle
}: TerminalConsoleProps) {
  const [internalIsOpen, setInternalIsOpen] = useState(false);
  const isOpen = propIsOpen !== undefined ? propIsOpen : internalIsOpen;
  const setIsOpen = useCallback((next: boolean | ((prev: boolean) => boolean)) => {
    if (typeof next === 'function') {
      const resolved = next(isOpen);
      if (onToggle) onToggle(resolved);
      else setInternalIsOpen(resolved);
    } else {
      if (onToggle) onToggle(next);
      else setInternalIsOpen(next);
    }
  }, [isOpen, onToggle]);
  const [history, setHistory] = useState<CommandOutput[]>([
    { 
      text: TERMINAL_I18N[lang].welcome, 
      type: 'comment' 
    }
  ]);
  const [inputVal, setInputVal] = useState('');
  const [isAiLoading, setIsAiLoading] = useState(false);

  // Command History Navigation (↑ / ↓, max 50 entries)
  const [commandHistory, setCommandHistory] = useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = useState<number>(-1);
  const [draftInput, setDraftInput] = useState<string>('');

  // Refs for auto-scroll & focus restoration
  const logsRef = useRef<HTMLDivElement>(null);
  const stickToBottomRef = useRef(true);
  const toggleBtnRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const wasOpenRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Virtual keyboard offset detection for mobile landscape
  const [keyboardOffset, setKeyboardOffset] = useState(0);
  const [isMobileScrollHidden, setIsMobileScrollHidden] = useState(false);
  const [footerLift, setFooterLift] = useState(0);
  const lastScrollYRef = useRef(0);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    lastScrollYRef.current = window.scrollY;

    const handleScroll = () => {
      if (isOpen || window.innerWidth >= 600) {
        setIsMobileScrollHidden(false);
        lastScrollYRef.current = window.scrollY;
        return;
      }

      const y = window.scrollY;
      const delta = y - lastScrollYRef.current;
      const docHeight = Math.max(
        document.body.scrollHeight,
        document.documentElement.scrollHeight
      );
      const nearTop = y <= 24;
      const nearBottom = y + window.innerHeight >= docHeight - 120;

      if (nearTop || nearBottom || delta < -4) {
        setIsMobileScrollHidden(false);
      } else if (delta > 4 && y > 40) {
        setIsMobileScrollHidden(true);
      }

      lastScrollYRef.current = y;
    };

    const handleResize = () => {
      if (window.innerWidth >= 600) {
        setIsMobileScrollHidden(false);
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleResize, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleResize);
    };
  }, [isOpen]);

  // Lift terminal FAB smoothly when #app_main_footer enters the viewport
  useEffect(() => {
    if (typeof window === 'undefined' || isOpen || isModalOpen) {
      setFooterLift(0);
      return;
    }

    const footerEl = document.getElementById('app_main_footer');
    if (!footerEl) return;

    let isIntersectingFooter = false;
    let rafId: number | null = null;

    const computeLift = () => {
      rafId = null;
      if (!isIntersectingFooter) {
        setFooterLift(0);
        return;
      }
      const rect = footerEl.getBoundingClientRect();
      const visibleHeight = Math.max(0, Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0));
      if (visibleHeight <= 0 || rect.top >= window.innerHeight) {
        setFooterLift(0);
        return;
      }
      const dockExtra = document.body.classList.contains('has-dock') && window.innerWidth < 768 ? 44 : 0;
      const nextLift = Math.max(0, Math.round(visibleHeight + 16 - dockExtra));
      setFooterLift(nextLift);
    };

    const scheduleCompute = () => {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(computeLift);
      }
    };

    let io: IntersectionObserver | undefined;
    if (typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          isIntersectingFooter = entry.isIntersecting;
          if (!entry.isIntersecting) {
            setFooterLift(0);
          } else {
            scheduleCompute();
          }
        },
        { threshold: Array.from({ length: 21 }, (_, i) => i / 20) }
      );
      io.observe(footerEl);
    }

    const onViewportChange = () => {
      const rect = footerEl.getBoundingClientRect();
      isIntersectingFooter = rect.top < window.innerHeight && rect.bottom > 0;
      if (!isIntersectingFooter) {
        setFooterLift(0);
      } else {
        scheduleCompute();
      }
    };

    window.addEventListener('scroll', onViewportChange, { passive: true });
    window.addEventListener('resize', onViewportChange, { passive: true });
    onViewportChange();

    return () => {
      io?.disconnect();
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onViewportChange);
      window.removeEventListener('resize', onViewportChange);
    };
  }, [isOpen, isModalOpen]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.visualViewport) return;
    const vv = window.visualViewport;
    const handleViewport = () => {
      const diff = window.innerHeight - vv.height - vv.offsetTop;
      setKeyboardOffset(diff > 40 ? diff : 0);
    };
    vv.addEventListener('resize', handleViewport);
    vv.addEventListener('scroll', handleViewport);
    return () => {
      vv.removeEventListener('resize', handleViewport);
      vv.removeEventListener('scroll', handleViewport);
    };
  }, []);

  // Sync welcome greeting when language changes if history is untouched
  useEffect(() => {
    setHistory(prev => {
      if (prev.length === 1 && prev[0].type === 'comment') {
        const otherLang = lang === 'en' ? 'pl' : 'en';
        if (prev[0].text === TERMINAL_I18N[otherLang].welcome) {
          return [{ text: TERMINAL_I18N[lang].welcome, type: 'comment' }];
        }
      }
      return prev;
    });
  }, [lang]);

  // Restore focus to toggle button when terminal console closes
  useEffect(() => {
    if (wasOpenRef.current && !isOpen) {
      toggleBtnRef.current?.focus();
    }
    wasOpenRef.current = isOpen;
  }, [isOpen]);

  // Close terminal on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, setIsOpen]);

  // Focus input on console open if pointer is fine
  useEffect(() => {
    if (isOpen) {
      stickToBottomRef.current = true;
      requestAnimationFrame(() => {
        if (logsRef.current) {
          logsRef.current.scrollTop = logsRef.current.scrollHeight;
        }
        inputRef.current?.focus();
      });
    }
  }, [isOpen]);

  // Track if user is near bottom to auto-scroll
  const handleLogsScroll = () => {
    const el = logsRef.current;
    if (!el) return;
    stickToBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
  };

  // Auto-scroll logs container on new history entry
  useEffect(() => {
    const el = logsRef.current;
    if (!el || !stickToBottomRef.current) return;
    requestAnimationFrame(() => {
      el.scrollTop = el.scrollHeight;
    });
  }, [history]);

  // Pomodoro tracking
  const [pomodoroState, setPomodoroState] = useState<PomodoroState | null>(null);

  // Pomodoro countdown timer
  useEffect(() => {
    if (!pomodoroState?.isRunning) return;
    const intervalId = setInterval(() => {
      setPomodoroState(prev => {
        if (!prev || !prev.isRunning) return prev;
        if (prev.timeLeft <= 1) {
          // Completed! Append notice to terminal history
          const finishNotice: CommandOutput = {
            text: TERMINAL_I18N[lang].pomodoroCompleteLog,
            type: 'success'
          };
          setHistory(h => [...h, finishNotice].slice(-500));
          return { ...prev, timeLeft: 0, isRunning: false, isFinished: true };
        }
        return { ...prev, timeLeft: prev.timeLeft - 1 };
      });
    }, 1000);
    return () => clearInterval(intervalId);
  }, [pomodoroState?.isRunning, lang]);

  const addOutput = useCallback((text: string, type: CommandOutput['type'] = 'output') => {
    setHistory(prev => [...prev, { text, type }].slice(-500));
  }, []);

  const handleCommandSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    stickToBottomRef.current = true;
    const rawCmd = inputVal.trim();
    if (!rawCmd) return;

    // Add command to navigation history (max 50, distinct consecutive)
    setCommandHistory(prev => {
      const filtered = prev[prev.length - 1] === rawCmd ? prev : [...prev, rawCmd];
      return filtered.slice(-50);
    });
    setHistoryIdx(-1);
    setDraftInput('');

    // Mask sensitive API keys in visible terminal history
    const shownText = /^(ai\s+key\s+set|env\s+set)\b/i.test(rawCmd)
      ? '> [redacted secret entry]'
      : `> ${rawCmd}`;
    const inputEntry: CommandOutput = { text: shownText, type: 'input' };
    setHistory(prev => [...prev, inputEntry].slice(-500));
    setInputVal('');

    const context: TerminalContext = {
      repos,
      lang,
      onSelectCategory,
      onOpenRepo,
      onOpenLocalEnv,
      setHistory: (updater) => {
        setHistory(prev => {
          const next = typeof updater === 'function' ? updater(prev) : updater;
          return next.slice(-500);
        });
      },
      addOutput,
      pomodoroState,
      setPomodoroState,
      abortControllerRef,
      setIsAiLoading,
      isAiLoading
    };

    await executeTerminalCommand(rawCmd, context);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // 1. History navigation: ArrowUp
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (commandHistory.length === 0) return;

      if (historyIdx === -1) {
        setDraftInput(inputVal);
        const lastIdx = commandHistory.length - 1;
        setHistoryIdx(lastIdx);
        setInputVal(commandHistory[lastIdx]);
      } else if (historyIdx > 0) {
        const nextIdx = historyIdx - 1;
        setHistoryIdx(nextIdx);
        setInputVal(commandHistory[nextIdx]);
      }
      return;
    }

    // 2. History navigation: ArrowDown
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (historyIdx === -1) return;

      if (historyIdx < commandHistory.length - 1) {
        const nextIdx = historyIdx + 1;
        setHistoryIdx(nextIdx);
        setInputVal(commandHistory[nextIdx]);
      } else {
        setHistoryIdx(-1);
        setInputVal(draftInput);
      }
      return;
    }

    // 3. Tab Autocompletion
    if (e.key === 'Tab') {
      e.preventDefault();
      const completion = getTabCompletion(inputVal, repos);
      if (completion) {
        setInputVal(completion);
      }
      return;
    }

    // 4. Escape: cancel active AI query or close terminal
    if (e.key === 'Escape') {
      e.preventDefault();
      if (isAiLoading && abortControllerRef.current) {
        abortControllerRef.current.abort();
        setIsAiLoading(false);
      } else {
        setIsOpen(false);
      }
      return;
    }

    // 5. Ctrl+C: cancel active AI query
    if ((e.ctrlKey || e.metaKey) && (e.key === 'c' || e.key === 'C')) {
      if (isAiLoading && abortControllerRef.current) {
        e.preventDefault();
        abortControllerRef.current.abort();
        setIsAiLoading(false);
      }
    }
  };

  const formatTime = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const secs = sec % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <>
      {/* 1. Floating Pomodoro Display — ALWAYS rendered independently of modal state */}
      {pomodoroState && (
        <div 
          id="pomodoro_widget" 
          role="status"
          aria-live="polite"
          className={`fixed top-3 right-3 z-50 bg-theme-bg1 border border-theme-accent/70 text-theme-accent rounded-none px-3 sm:px-4 py-2 sm:py-2.5 shadow-[0_20px_50px_-12px_rgba(2,6,23,0.9)] flex items-center gap-2.5 sm:gap-3 font-mono text-xs sm:text-sm transition-all ${
            pomodoroState.isRunning ? 'animate-pulse' : ''
          }`}
        >
          {pomodoroState.isFinished ? (
            <div className="flex items-center gap-2">
              <CheckCircle2 size={16} className="text-[#4ade80] shrink-0" />
              <div>
                <div className="text-[11px] text-[#4ade80] font-sans tracking-wide uppercase font-bold">
                  {lang === 'en' ? 'COMPLETED' : 'UKOŃCZONO'}
                </div>
                <div className="text-xs sm:text-sm font-bold text-[var(--text)]">
                  {lang === 'en' ? 'Session Finished' : 'Koniec Skupienia'}
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="w-2 h-2 rounded-none bg-theme-accent animate-ping shrink-0" />
              <div>
                <div className="text-[11px] text-[var(--text-dim)] font-sans tracking-wide uppercase">
                  {pomodoroState.label}
                </div>
                <div className="text-sm sm:text-base font-bold text-[var(--text)]">
                  {formatTime(pomodoroState.timeLeft)}
                </div>
              </div>
            </>
          )}

          <button 
            type="button"
            id="stop_pomodoro_btn"
            onClick={() => setPomodoroState(null)} 
            aria-label={lang === 'en' ? 'Dismiss Pomodoro timer' : 'Zamknij licznik Pomodoro'}
            className="p-1 bg-theme-bg2 hover:bg-theme-bg3 text-[var(--text-dim)] hover:text-[#f87171] border border-theme-border-strong hover:border-[#f87171]/60 cursor-pointer ml-1 transition-colors"
            title={lang === 'en' ? 'Close / Reset Pomodoro' : 'Zamknij / Zresetuj Pomodoro'}
          >
            <Square size={13} className="fill-current" />
          </button>
        </div>
      )}

      {/* 2. Terminal Toggle & Console — Hidden when modal is actively open */}
      <div className={isModalOpen ? 'hidden' : ''}>
        {/* Toggle button: compact 44px x 44px >_ FAB pinned in viewport bottom-right corner */}
        <div 
          id="terminal_toggle_wrapper"
          style={footerLift > 0 && !isOpen ? ({ '--lift': `${footerLift}px` } as React.CSSProperties) : undefined}
          className={`terminal-fab floating-terminal-corner group/term flex flex-col items-end gap-1.5 shrink-0 transition-[transform,opacity] duration-200 ${
            footerLift > 0 && !isOpen ? 'is-lifted' : ''
          } ${
            isMobileScrollHidden && !isOpen
              ? 'translate-y-[calc(100%+2rem)] opacity-0 pointer-events-none min-[600px]:translate-y-0 min-[600px]:opacity-100 min-[600px]:pointer-events-auto'
              : 'translate-y-0 opacity-100 pointer-events-auto'
          }`}
        >
          <button
            ref={toggleBtnRef}
            type="button"
            id="toggle_terminal_btn"
            onClick={() => setIsOpen(!isOpen)}
            title={isOpen
              ? (lang === 'en' ? 'Close Developer Terminal (Esc)' : 'Zamknij Terminal Dewelopera (Esc)')
              : (lang === 'en' ? 'Developer Terminal (>_)' : 'Terminal Dewelopera (>_)')}
            aria-label={isOpen 
              ? (lang === 'en' ? 'Close developer terminal' : 'Zamknij terminal dewelopera') 
              : (lang === 'en' ? 'Open developer terminal' : 'Otwórz terminal dewelopera')}
            aria-expanded={isOpen}
            aria-controls="terminal_console"
            className={`flex items-center justify-center w-11 h-11 rounded-[8px] border transition-all duration-150 font-mono text-xs font-bold cursor-pointer select-none shadow-2xl shrink-0 touch-manipulation
              ${isOpen 
                ? 'bg-theme-bg2 text-[var(--text)] border-theme-accent shadow-[0_10px_24px_-8px_hsl(var(--ac-h)_var(--ac-s)_var(--ac-l)/0.35)]' 
                : 'bg-theme-bg1 text-theme-accent border-theme-border-strong hover:border-theme-accent hover:bg-theme-bg2 hover:text-white'}`}
          >
            {isOpen ? <X size={17} className="shrink-0" /> : <span className="text-sm font-mono font-bold tracking-normal">&gt;_</span>}
          </button>
          <span className="pointer-events-none opacity-0 group-hover/term:opacity-100 group-focus-within/term:opacity-100 transition-opacity duration-150 hidden sm:block absolute right-full mr-2.5 top-1/2 -translate-y-1/2 whitespace-nowrap px-2.5 py-1 text-[11px] font-mono text-[var(--text)] bg-theme-bg1 border border-theme-border-strong shadow-xl z-50">
            {isOpen
              ? (lang === 'en' ? 'Close Terminal (Esc)' : 'Zamknij Terminal (Esc)')
              : (lang === 'en' ? 'Developer Terminal' : 'Terminal Dewelopera')}
          </span>
        </div>

        {/* Console Window */}
        {isOpen && (
          <div 
            id="terminal_console" 
            role="region"
            aria-label={lang === 'en' ? 'Developer Terminal Console' : 'Konsola Terminala Deweloperskiego'}
            translate="no" 
            style={
              keyboardOffset > 0
                ? { bottom: `calc(${keyboardOffset + 54}px + env(safe-area-inset-bottom, 0px))` }
                : undefined
            }
            className="fixed left-2 right-2 sm:left-auto sm:right-4 sm:w-[500px] bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))] h-[min(22rem,calc(100dvh-7rem))] z-50 max-w-[calc(100vw-1rem)] max-h-[calc(100dvh-4.75rem-env(safe-area-inset-bottom,0px))] sm:max-h-96 short:top-auto short:bottom-[calc(3.75rem+env(safe-area-inset-bottom,0px))] sm:short:bottom-[calc(4rem+env(safe-area-inset-bottom,0px))] short:right-2 sm:short:right-4 short:h-[min(55dvh,calc(100dvh-4.75rem))] short:max-h-[calc(100dvh-4.5rem)] bg-theme-bg1 border border-theme-border-strong rounded-[8px] shadow-[0_0_0_1px_rgba(2,6,23,0.6),0_24px_60px_-12px_rgba(2,6,23,0.9),0_0_120px_rgba(2,6,23,0.6)] overflow-hidden flex flex-col font-mono text-xs select-text notranslate overscroll-contain box-border"
          >
            {/* Header */}
            <div className="bg-theme-bg2 px-3 sm:px-4 py-2 short:py-1.5 border-b border-theme-border flex items-center justify-between text-[var(--text-dim)] shrink-0">
              <div className="flex items-center gap-1.5 uppercase tracking-wider text-[11px]">
                <span className="w-2 h-2 bg-theme-border-strong inline-block pointer-events-none" />
                <span className="w-2 h-2 bg-[#3b82f6]/60 inline-block pointer-events-none" />
                <span className="w-2 h-2 bg-theme-accent/80 inline-block pointer-events-none" />
                <span className="ml-1.5 font-bold text-[var(--text)] truncate">sh — tomekdot@archive</span>
                {isAiLoading && (
                  <span className="ml-2 text-[#a78bfa] font-bold animate-pulse text-[11px] uppercase">
                    [AI BUSY]
                  </span>
                )}
              </div>
              <button 
                type="button"
                id="close_terminal_top_btn"
                onClick={() => setIsOpen(false)} 
                aria-label={lang === 'en' ? 'Close terminal window' : 'Zamknij okno terminala'}
                className="text-[var(--text-dim)] hover:text-[#f87171] transition-colors cursor-pointer p-0.5 ml-2 shrink-0"
              >
                <X size={14} />
              </button>
            </div>

            {/* Logs Area */}
            <div 
              ref={logsRef} 
              role="log"
              aria-live="polite"
              aria-atomic="false"
              onScroll={handleLogsScroll}
              className="flex-1 min-h-0 overflow-y-auto p-2.5 sm:p-4 short:p-2 pb-1.5 space-y-1.5 short:space-y-1 bg-theme-bg0/70 scrollbar-thin scrollbar-thumb-theme-border scrollbar-track-transparent overscroll-contain"
            >
              {(() => {
                const renderLogText = (text: string) => {
                  const urlRegex = /(https?:\/\/[^\s]+)/g;
                  const partsText = text.split(urlRegex);
                  return partsText.map((part, i) => {
                    if (part.match(urlRegex)) {
                      return (
                        <a
                          key={i}
                          href={part}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-theme-accent hover:text-[#7dd3fc] underline decoration-dotted break-all font-bold font-mono"
                        >
                          {part}
                        </a>
                      );
                    }
                    return <span key={i}>{part}</span>;
                  });
                };

                return history.map((log, index) => {
                  let textClass = 'text-[var(--text)]';
                  if (log.type === 'input') textClass = 'text-theme-accent font-bold';
                  if (log.type === 'error') textClass = 'text-[#f87171]';
                  if (log.type === 'success') textClass = 'text-[#4ade80]';
                  if (log.type === 'comment') textClass = 'text-[var(--text-dim)]';

                  return (
                    <div 
                      key={index} 
                      className={`${textClass} whitespace-pre-wrap leading-relaxed break-words text-[11px] sm:text-xs`}
                    >
                      {renderLogText(log.text)}
                    </div>
                  );
                });
              })()}
            </div>

            {/* Input Form */}
            <form 
              onSubmit={handleCommandSubmit} 
              className="bg-theme-bg2 p-2 short:p-1.5 border-t border-theme-border flex items-center gap-1.5 sm:gap-2 shrink-0"
            >
              <span className="text-theme-accent pl-1.5 shrink-0">
                <CornerDownRight size={13} />
              </span>
              <input
                ref={inputRef}
                type="text"
                id="terminal_input"
                value={inputVal}
                onChange={(e) => setInputVal(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={lang === 'en' ? "Type command ('help', 'open <repo>', 'ai <query>')..." : "Wpisz komendę ('help', 'open <repo>', 'ai <pytanie>')..."}
                className="flex-1 min-w-0 bg-transparent border-0 outline-none text-[var(--text)] text-xs placeholder:text-[var(--text-dim)]/75 font-mono py-1 short:py-0.5"
                maxLength={2000}
                autoComplete="off"
                spellCheck={false}
              />
            </form>
          </div>
        )}
      </div>
    </>
  );
}
