/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { X, Calendar, Clock, Tag, BookOpen, ChevronUp, Minimize2, Bot, GitCompare } from 'lucide-react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { BlogPost } from '../types';
import { calculateReadingTime } from '../data';
import { formatDisplayDate } from '../lib/repoUtils';
import MarqueeText from './MarqueeText';
import { MarkdownAlertBlockquote } from './MarkdownAlertBlockquote';
import FlareHuntFlowGraph from './FlareHuntFlowGraph';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { useDocumentScrollModal, resetModalScrollTop } from '../hooks/useDocumentScrollModal';

interface BlogModalProps {
  post: BlogPost | null;
  onClose: () => void;
  lang: 'en' | 'pl';
  isMinimized?: boolean;
  hideMinimizedDock?: boolean;
  onMinimize?: () => void;
  onRestore?: () => void;
  onOpenAiTools?: (post: BlogPost, mode: 'chat' | 'critique' | 'diff') => void;
  onSelectTag?: (tag: string) => void;
}

export default function BlogModal({ 
  post: inputPost, 
  onClose, 
  lang,
  isMinimized = false,
  hideMinimizedDock = false,
  onMinimize,
  onRestore,
  onOpenAiTools,
  onSelectTag
}: BlogModalProps) {
  const lastPostRef = useRef<BlogPost | null>(null);
  if (inputPost) lastPostRef.current = inputPost;
  const post = inputPost ?? lastPostRef.current;
  const isOpen = Boolean(inputPost);

  const [isShortTitleExpanded, setIsShortTitleExpanded] = useState(false);
  const [showBottomFade, setShowBottomFade] = useState(false);
  const modalWindowRef = useRef<HTMLDivElement>(null);
  const modalBodyRef = useRef<HTMLDivElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);

  const isDocScroll = useDocumentScrollModal(isOpen && !isMinimized);

  useFocusTrap(isOpen && !isMinimized, modalWindowRef, onClose);

  const updateScrollIndicators = React.useCallback(() => {
    const bar = progressBarRef.current;
    if (isDocScroll) {
      const docEl = document.documentElement;
      const scrollTop = window.scrollY || docEl.scrollTop || 0;
      const scrollable = Math.max(0, docEl.scrollHeight - window.innerHeight);
      if (bar) {
        const ratio = scrollable > 0 ? Math.min(1, Math.max(0, scrollTop / scrollable)) : 0;
        bar.style.transform = `scaleX(${ratio})`;
      }
      setShowBottomFade(scrollable - scrollTop > 10);
      return;
    }
    const el = modalBodyRef.current;
    if (!el) return;
    const scrollable = el.scrollHeight - el.clientHeight;
    if (bar) {
      const ratio = scrollable > 0 ? Math.min(1, Math.max(0, el.scrollTop / scrollable)) : 0;
      bar.style.transform = `scaleX(${ratio})`;
    }
    setShowBottomFade(scrollable - el.scrollTop > 10);
  }, [isDocScroll]);

  // Scroll to top, reset progress bar, and evaluate bottom fade when opening or resizing
  useEffect(() => {
    const el = modalBodyRef.current;
    if (isOpen && !isMinimized) {
      resetModalScrollTop(el, isDocScroll);
    } else if (el) {
      el.scrollTop = 0;
    }
    if (progressBarRef.current) {
      progressBarRef.current.style.transform = 'scaleX(0)';
    }
    setIsShortTitleExpanded(false);

    if (!el || !isOpen || isMinimized) {
      setShowBottomFade(false);
      return;
    }

    const syncFade = () => {
      updateScrollIndicators();
    };
    const rafId = window.requestAnimationFrame(syncFade);

    let ro: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(syncFade);
      ro.observe(el);
    }
    window.addEventListener('resize', syncFade);
    if (isDocScroll) {
      window.addEventListener('scroll', syncFade, { passive: true });
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('resize', syncFade);
      if (isDocScroll) {
        window.removeEventListener('scroll', syncFade);
      }
    };
  }, [post?.id, isOpen, isMinimized, lang, isDocScroll, updateScrollIndicators]);

  if (!post) return null;

  const title = lang === 'en' ? post.titleEn : post.titlePl;
  const rawContent = lang === 'en' ? post.contentEn : post.contentPl;
  // Sanitize any accidental local file:/// protocol schemes to prevent browser Security Error on https://
  const content = rawContent.replace(/file:\/\/\/[^\s\)"']*/gi, '#').replace(/file:\/\/\/[^\s\)"']*/gi, '#');
  const explicitReadingTime = lang === 'en' ? post.readingTimeEn : post.readingTimePl;
  const readingTime = explicitReadingTime || calculateReadingTime(content, lang);

  const minimizedDock = (
    <AnimatePresence>
      {isOpen && isMinimized && (
        <motion.div
          key="blog_minimized_dock"
          id="blog_minimized_dock"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 6 }}
          transition={{ duration: 0.13, ease: [0.22, 1, 0.36, 1] }}
          className="relative w-full min-w-0 max-w-full px-2.5 py-1.5 sm:p-2 [@media(max-height:520px)]:py-0.5 [@media(max-height:520px)]:px-1.5 flex items-center gap-1.5 sm:gap-2 bg-theme-bg1 border border-theme-accent/70 sm:border-2 rounded-[8px] font-mono text-[var(--text)] cursor-pointer shadow-xl select-none touch-manipulation landscape:max-w-[210px] sm:landscape:max-w-[240px]"
          onClick={onRestore}
          title={lang === 'en' ? 'Click to restore journal article' : 'Kliknij, aby przywrócić artykuł'}
        >
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
            <span className="p-0.5 sm:p-1 [@media(max-height:520px)]:p-0.5 bg-theme-bg2 border border-theme-border rounded-[6px] text-theme-accent shrink-0 flex items-center justify-center">
              <BookOpen size={11} className="sm:w-[13px] sm:h-[13px]" />
            </span>
            <div className="min-w-0 flex-1 flex flex-col justify-center">
              <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
                <MarqueeText 
                  text={title} 
                  className="text-[11px] sm:text-xs font-bold text-[var(--text)] flex-1 min-w-0 tracking-tight" 
                />
                <span className="inline-block text-[11px] uppercase px-1.5 py-0.5 rounded-[6px] bg-theme-bg2 border border-theme-accent/40 text-theme-accent font-bold shrink-0 font-mono tracking-wider max-w-[65px] sm:max-w-[85px] truncate">
                  {readingTime}
                </span>
              </div>
              <p className="hidden sm:block text-[11px] text-[var(--text-dim)] truncate font-sans">
                {lang === 'en' ? 'Click to restore ↗' : 'Kliknij, by otworzyć ↗'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <button
              type="button"
              id="restore_blog_modal_btn"
              onClick={(e) => {
                e.stopPropagation();
                onRestore?.();
              }}
              className="w-7 h-7 flex items-center justify-center bg-theme-bg2 hover:bg-theme-bg3 border border-theme-border hover:border-theme-accent rounded-[6px] text-theme-accent hover:text-white transition-colors cursor-pointer shrink-0 touch-manipulation"
              title={lang === 'en' ? 'Expand article' : 'Przywróć artykuł'}
            >
              <ChevronUp size={14} />
            </button>
            <button
              type="button"
              id="dismiss_blog_modal_btn"
              onClick={(e) => {
                e.stopPropagation();
                onClose();
              }}
              className="w-7 h-7 flex items-center justify-center bg-theme-bg2 hover:bg-theme-bg3 border border-theme-border hover:border-[#f87171] rounded-[6px] text-[var(--text-dim)] hover:text-[#f87171] transition-colors cursor-pointer shrink-0 touch-manipulation"
              title={lang === 'en' ? 'Close' : 'Zamknij'}
            >
              <X size={14} />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  const fullModalPortal = (
    <AnimatePresence>
      {isOpen && !isMinimized && (
        <motion.div
          key="blog_modal_portal"
          id="blog_modal_portal"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="modal-overlay z-50 pointer-events-auto"
          data-doc-scroll={isDocScroll ? 'true' : undefined}
        >
          {/* Backdrop overlay */}
          <div
            id="blog_modal_backdrop"
            onClick={onClose}
            className="fixed inset-0 bg-[var(--backdrop)] backdrop-blur-[4px] touch-none overscroll-none"
          />

          {/* Modal Window Container */}
          <motion.div
            ref={modalWindowRef}
            id="blog_modal_window"
            role="dialog"
            aria-modal="true"
            aria-label={title}
            tabIndex={-1}
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="modal-window modal-window--md bg-theme-bg1 border border-theme-border shadow-[0_0_0_1px_rgba(2,6,23,0.6),0_24px_60px_-12px_rgba(2,6,23,0.9),0_0_120px_rgba(2,6,23,0.6)]"
          >
            {/* Unified 2-row Header Block */}
            <div className="modal__header border-b border-theme-border bg-theme-bg1 modal-header-glow shadow-[0_12px_24px_-12px_rgba(2,6,23,0.8)] relative z-20 px-4 sm:px-6 pt-3.5 sm:pt-4 pb-3 sm:pb-3.5 flex flex-col gap-2">
              {/* Row 1: Single-line title + compact header actions + minimize + close */}
              <div className="flex items-center justify-between gap-2.5 min-w-0">
                <div className="min-w-0 flex-1">
                  <h1
                    onClick={(e) => {
                      if (window.matchMedia('(max-height: 520px), (max-width: 640px)').matches) {
                        e.stopPropagation();
                        setIsShortTitleExpanded(prev => !prev);
                      }
                    }}
                    title={title}
                    className={`font-bold font-sans text-[var(--text)] tracking-normal text-base sm:text-xl desk:text-[24px] leading-snug normal-case select-text ${
                      isShortTitleExpanded
                        ? 'whitespace-normal break-words max-[640px]:cursor-pointer short:cursor-pointer'
                        : 'truncate max-[640px]:cursor-pointer short:cursor-pointer'
                    }`}
                  >
                    {title}
                  </h1>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {onOpenAiTools && (
                    <>
                      <button
                        type="button"
                        onClick={() => onOpenAiTools(post, 'diff')}
                        aria-label="v1.0 vs v2.0"
                        title="v1.0 vs v2.0"
                        className="hidden max-[640px]:inline-flex short:inline-flex w-8 h-8 short:w-7 short:h-7 text-[var(--text-dim)] hover:text-theme-accent hover:border-theme-accent hover:bg-theme-bg3 rounded-[6px] transition-all border border-theme-border bg-theme-bg2 items-center justify-center shrink-0 cursor-pointer"
                      >
                        <GitCompare size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenAiTools(post, 'chat')}
                        aria-label={lang === 'en' ? 'AI Assistant' : 'Asystent AI'}
                        title={lang === 'en' ? 'AI Assistant' : 'Asystent AI'}
                        className="hidden max-[640px]:inline-flex short:inline-flex w-8 h-8 short:w-7 short:h-7 text-[#c084fc] hover:text-white hover:border-[#c084fc] hover:bg-[#c084fc]/[0.18] rounded-[6px] transition-all border border-[#c084fc]/60 bg-[#c084fc]/[0.12] items-center justify-center shrink-0 cursor-pointer"
                      >
                        <Bot size={14} />
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    id="minimize_blog_modal_btn"
                    onClick={onMinimize}
                    className="w-10 h-10 short:w-8 short:h-8 text-[var(--text-dim)] hover:text-[var(--text)] hover:border-theme-accent hover:bg-[var(--bg-3)] rounded-[6px] transition-all border border-[var(--border)] bg-[var(--bg-2)] cursor-pointer flex items-center justify-center shrink-0"
                    aria-label={lang === 'en' ? 'Minimize' : 'Zminimalizuj'}
                  >
                    <Minimize2 size={16} />
                  </button>

                  <button
                    type="button"
                    id="close_blog_modal_btn"
                    onClick={onClose}
                    className="w-10 h-10 short:w-8 short:h-8 text-[var(--text-dim)] hover:text-[#f87171] hover:border-[#f87171] hover:bg-[#f87171]/[0.08] focus-visible:text-[#f87171] focus-visible:border-[#f87171] rounded-[6px] transition-all border border-[var(--border)] bg-[var(--bg-2)] cursor-pointer flex items-center justify-center shrink-0"
                    aria-label={lang === 'en' ? 'Close (Esc)' : 'Zamknij (Esc)'}
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>

              {/* Row 2: Date, reading time, and clickable tags (hidden in compact mode) */}
              <div className="modal__meta flex flex-wrap items-center gap-1.5 sm:gap-2 font-mono text-[11px] text-[var(--text-dim)]">
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[6px] bg-theme-bg2 border border-theme-border text-[var(--text)] font-medium whitespace-nowrap shrink-0 tabular-nums">
                  <Calendar size={11} className="text-[var(--text-dim)] shrink-0" />
                  {formatDisplayDate(post.date, lang) || post.date}
                </span>
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[6px] bg-theme-bg2 border border-theme-border text-[var(--text-dim)] font-medium whitespace-nowrap shrink-0">
                  <Clock size={11} className="text-theme-accent shrink-0" />
                  {readingTime}
                </span>
                {post.tags.map(tag => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => onSelectTag?.(tag)}
                    className="inline-flex items-center gap-1 h-[22px] px-2 rounded-[6px] border border-theme-border bg-theme-bg2 hover:border-theme-accent font-mono text-[11px] font-medium text-[var(--text-dim)] hover:text-[var(--text)] transition-colors cursor-pointer"
                    title={lang === 'en' ? `Filter blog posts by #${tag}` : `Filtruj wpisy po #${tag}`}
                  >
                    <Tag size={10} className="text-theme-accent shrink-0" />
                    <span>#{tag.toLowerCase()}</span>
                  </button>
                ))}
              </div>
              {/* Reading Progress Bar (2px, sky-400) anchored to bottom edge of sticky header */}
              <div className="h-[2px] w-full bg-theme-bg2 shrink-0 overflow-hidden absolute inset-x-0 bottom-0" aria-hidden="true">
                <div
                  ref={progressBarRef}
                  className="h-full w-full bg-theme-accent origin-left transition-transform duration-75"
                  style={{ transform: 'scaleX(0)' }}
                />
              </div>
            </div>

            {/* Scrollable Blog Content Block with Non-Scrolling Bottom Fade Overlay */}
            <div className="modal-scroll-wrap relative flex-1 min-h-0 flex flex-col overflow-hidden bg-theme-bg1">
              <div 
                ref={modalBodyRef}
                onScroll={updateScrollIndicators}
                className="modal__body modal-scroll-safe px-4 py-4 sm:px-7 sm:py-6 pb-12 sm:pb-16 bg-theme-bg1 select-text scrollbar-thin scrollbar-thumb-theme-border min-w-0 w-full"
              >
              {/* Main Article Body */}
              <div className="markdown-body text-[var(--text)]/90 font-sans text-[15px] sm:text-[16px] land:text-[14px] leading-[1.7] max-w-[70ch] space-y-3 sm:space-y-4 land:space-y-2.5 min-w-0 [&>*:first-child]:!mt-0">
                <Markdown
                  remarkPlugins={[remarkGfm]}
                  components={{
                    h1: ({ node, ...props }) => (
                      <h1 className="text-xl sm:text-2xl font-bold font-sans text-[var(--text)] leading-[1.25] mt-6 mb-3 normal-case [text-wrap:balance] break-words" {...props} />
                    ),
                    h2: ({ node, ...props }) => (
                      <h2 className="text-lg sm:text-[20px] font-bold font-sans text-[var(--text)] leading-[1.3] border-b border-theme-border pb-2 mt-7 sm:mt-8 mb-3 normal-case break-words" {...props} />
                    ),
                    h3: ({ node, ...props }) => (
                      <h3 className="text-base sm:text-lg font-semibold font-sans text-[var(--text)] leading-[1.35] border-b border-theme-border pb-1.5 mt-6 land:mt-4 mb-2.5 normal-case break-words" {...props} />
                    ),
                    h4: ({ node, ...props }) => (
                      <h4 className="text-sm sm:text-base font-semibold font-sans text-[var(--text)] mt-5 land:mt-3 mb-2 normal-case break-words" {...props} />
                    ),
                    p: ({ node, ...props }) => (
                      <p className="font-sans text-[var(--text)]/90 leading-[1.7] text-[15px] sm:text-[16px] land:text-[14px] max-w-[70ch] mb-4 land:mb-2.5 break-words" {...props} />
                    ),
                    ul: ({ node, ...props }) => (
                      <ul className="my-3 space-y-1.5 list-disc list-outside pl-6 marker:text-theme-accent text-[15px] sm:text-[16px] land:text-[14px] text-[var(--text)]/90 font-sans leading-[1.7] max-w-[70ch]" {...props} />
                    ),
                    ol: ({ node, ...props }) => (
                      <ol className="my-3 space-y-1.5 list-decimal list-outside pl-7 sm:pl-8 marker:font-mono marker:font-semibold marker:text-theme-accent text-[15px] sm:text-[16px] land:text-[14px] text-[var(--text)]/90 font-sans leading-[1.7] max-w-[70ch]" {...props} />
                    ),
                    li: ({ node, ...props }) => (
                      <li className="pl-1 font-sans text-[15px] sm:text-[16px] land:text-[14px] leading-[1.7] break-words text-[var(--text)]/90" {...props} />
                    ),
                    strong: ({ node, ...props }) => (
                      <strong className="text-[var(--text)] font-semibold" {...props} />
                    ),
                    em: ({ node, ...props }) => (
                      <em className="text-[var(--text-dim)] italic" {...props} />
                    ),
                    blockquote: ({ children }) => (
                      <MarkdownAlertBlockquote
                        lang={lang}
                        blockquoteClassName="border-l-[3px] border-theme-accent/70 bg-theme-bg2 pl-3.5 pr-3 py-2 my-4 italic text-[var(--text)] text-[14px] sm:text-[15px] font-sans rounded-[8px] max-w-[70ch]"
                      >
                        {children}
                      </MarkdownAlertBlockquote>
                    ),
                    a: ({ node, href, children, ...props }) => {
                      const safeHref = (href && !href.startsWith('file:') && !href.startsWith('file:///')) ? href : '#';
                      return (
                        <a 
                          href={safeHref} 
                          className="text-theme-accent underline underline-offset-[3px] hover:text-white font-sans text-[15px] sm:text-[16px] font-medium break-words" 
                          target="_blank" 
                          rel="noopener noreferrer" 
                          {...props}
                        >
                          {children}
                        </a>
                      );
                    },
                    img: ({ node, src, alt, ...props }) => {
                      const safeSrc = (src && !src.startsWith('file:') && !src.startsWith('file:///')) ? src : '';
                      if (!safeSrc) return null;
                      return <img src={safeSrc} alt={alt || ''} className="max-w-full my-3 border border-theme-border rounded-[8px] shadow-md" {...props} />;
                    },
                    pre: ({ node, children, ...props }) => {
                      const childEl = React.Children.toArray(children).find((c) => React.isValidElement(c)) as React.ReactElement<{ className?: string }> | undefined;
                      if (childEl?.props?.className?.includes('language-flare-hunt-graph')) {
                        return <FlareHuntFlowGraph lang={lang} />;
                      }
                      return (
                        <pre className="p-3 sm:p-4 bg-theme-bg0 border border-theme-border font-mono text-[13px] overflow-x-auto text-[var(--text)] my-3 rounded-[8px] max-w-full min-w-0 scrollbar-thin scrollbar-thumb-theme-border leading-relaxed" {...props}>
                          {children}
                        </pre>
                      );
                    },
                    code: ({ node, ...props }) => (
                      <code className="px-1.5 py-0.5 bg-theme-bg2 font-mono text-[13px] text-[#7dd3fc] border border-theme-border rounded-[4px] break-words notranslate" translate="no" {...props} />
                    ),
                    table: ({ node, ...props }) => <div className="overflow-x-auto my-3 max-w-full min-w-0 border border-theme-border rounded-[8px]"><table className="w-full text-left border-collapse text-xs sm:text-sm font-sans" {...props} /></div>,
                    thead: ({ node, ...props }) => <thead className="bg-theme-bg2 border-b border-theme-border text-[#93c5fd] font-mono" {...props} />,
                    tbody: ({ node, ...props }) => <tbody className="divide-y divide-theme-border" {...props} />,
                    tr: ({ node, ...props }) => <tr className="hover:bg-theme-bg3/40 transition-colors" {...props} />,
                    th: ({ node, ...props }) => <th className="px-2.5 sm:px-3 py-1.5 sm:py-2 font-semibold border-r border-theme-border last:border-0" {...props} />,
                    td: ({ node, ...props }) => <td className="px-2.5 sm:px-3 py-1.5 sm:py-2 border-r border-theme-border last:border-0 text-[var(--text)]" {...props} />,
                  }}
                >
                  {content}
                </Markdown>
              </div>
              </div>
              <div
                aria-hidden="true"
                className={`modal__bottom-fade pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-theme-bg1 via-theme-bg1/80 to-transparent z-10 transition-opacity duration-200 ${
                  showBottomFade ? 'opacity-100' : 'opacity-0'
                }`}
              />
            </div>

            {/* Footer */}
            <div className="modal__footer modal__footer--hide-compact bg-theme-bg1 border-t border-theme-border shadow-[0_-12px_24px_-12px_rgba(2,6,23,0.8)] px-4 sm:px-6 py-2.5 flex items-center justify-between gap-2 text-xs font-mono text-[var(--text-dim)]">
              <span className="flex items-center gap-1.5 text-[var(--text-dim)] font-semibold shrink-0 truncate">
                <BookOpen size={13} className="text-theme-accent shrink-0" />
                <span>{lang === 'en' ? 'tomekdot Journal' : 'Dziennik Tomekdot'}</span>
              </span>

              {onOpenAiTools ? (
                <div className="flex items-center gap-2 ml-auto shrink-0">
                  <button
                    type="button"
                    id="blog_modal_open_ai_diff_btn"
                    onClick={() => onOpenAiTools(post, 'diff')}
                    className="h-8 px-3 bg-transparent hover:border-theme-accent border border-theme-border rounded-[6px] text-[var(--text)] hover:text-theme-accent flex items-center gap-1.5 text-xs font-mono font-semibold transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    <GitCompare size={13} className="text-[var(--text-dim)] shrink-0" />
                    <span>v1.0 vs v2.0</span>
                  </button>
                  <button
                    type="button"
                    id="blog_modal_open_ai_chat_btn"
                    onClick={() => onOpenAiTools(post, 'chat')}
                    className="h-8 px-3 bg-[#c084fc]/[0.14] hover:bg-[#c084fc]/[0.24] border border-[#c084fc]/75 rounded-[6px] text-[#f3e8ff] hover:text-white flex items-center gap-1.5 text-xs font-mono font-semibold transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    <Bot size={13} className="text-[#c084fc] shrink-0" />
                    <span>{lang === 'en' ? 'AI Assistant' : 'Asystent AI'}</span>
                  </button>
                </div>
              ) : (
                <span className="flex items-center gap-1.5 text-[var(--text-dim)] ml-auto">
                  <Clock size={12} className="text-theme-accent" />
                  <span>{readingTime}</span>
                </span>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return (
    <>
      {!hideMinimizedDock && minimizedDock}
      {typeof document !== 'undefined' ? createPortal(fullModalPortal, document.body) : fullModalPortal}
    </>
  );
}
