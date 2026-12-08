/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Newspaper, Calendar, Clock, Tag, ArrowRight } from 'lucide-react';
import { BlogPost } from '../types';
import { calculateReadingTime } from '../data';
import { formatDisplayDate } from '../lib/repoUtils';

interface BlogCardProps {
  post: BlogPost;
  onSelect: (post: BlogPost) => void;
  lang: 'en' | 'pl';
  compact?: boolean;
  activeTag?: string;
  onSelectTag?: (tag: string) => void;
}

const BlogCard = React.memo(function BlogCard({
  post,
  onSelect,
  lang,
  compact,
  activeTag,
  onSelectTag
}: BlogCardProps) {
  const title = lang === 'en' ? post.titleEn : post.titlePl;
  const excerpt = lang === 'en' ? post.excerptEn : post.excerptPl;
  const content = lang === 'en' ? post.contentEn : post.contentPl;
  const explicitReadingTime = lang === 'en' ? post.readingTimeEn : post.readingTimePl;
  const readingTime = explicitReadingTime || calculateReadingTime(content, lang);
  const formattedDate = formatDisplayDate(post.date, lang) || post.date;
  const primaryTag = post.tags[0] || 'JOURNAL';
  const normalizedActive = activeTag && activeTag !== 'all' ? activeTag.toLowerCase() : '';

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelect(post);
    }
  };

  if (compact) {
    return (
      <div
        id={`blog_card_${post.id}`}
        role="button"
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onClick={() => onSelect(post)}
        className="post-card group relative border border-theme-border rounded-[8px] p-3.5 cursor-pointer bg-theme-bg1 hover:bg-theme-bg2/80 hover:border-theme-accent/60 hover:shadow-[0_12px_28px_-10px_rgba(59,130,246,0.18)]"
      >
        <div className="post-card__inner gap-2">
          <div className="flex items-start gap-2.5 min-w-0 w-full">
            <Newspaper size={16} className="text-[var(--text-dim)] group-hover:text-theme-accent transition-colors shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 min-w-0">
                <span className="text-sm font-semibold font-sans text-[var(--text)] group-hover:text-theme-accent transition-colors min-w-0 flex-1 truncate">
                  {title}
                </span>
                <span className="hidden md:inline-flex items-center gap-1 text-[11px] font-mono text-[var(--text-dim)] font-medium shrink-0 whitespace-nowrap tabular-nums">
                  <Calendar size={10} className="text-[var(--text-dim)] shrink-0" aria-hidden="true" />
                  <span>{formattedDate}</span>
                </span>
              </div>
              {excerpt && (
                <p className="text-[var(--text-dim)] text-[13px] font-sans leading-relaxed line-clamp-1 mt-1">
                  {excerpt}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 min-w-0 w-full font-mono text-xs text-[var(--text-dim)] pt-2.5 border-t border-theme-border/80 mt-auto">
            {post.tags.slice(0, 3).map((tag, idx) => {
              const isActive = normalizedActive !== '' && normalizedActive === tag.toLowerCase();
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectTag?.(tag);
                  }}
                  className={`${idx > 0 ? 'hidden sm:inline-flex' : 'inline-flex'} items-center min-h-[26px] gap-1 text-[11px] font-mono px-2 rounded-[6px] border transition-colors cursor-pointer min-w-0 max-w-full truncate ${
                    isActive
                      ? 'bg-theme-accent/[0.14] border-theme-accent text-[var(--text)] font-semibold'
                      : 'border-theme-border bg-theme-bg2 text-[var(--text-dim)] hover:text-[var(--text)] hover:border-theme-border-strong'
                  }`}
                >
                  #{tag.toLowerCase()}
                </button>
              );
            })}

            <span className="shrink-0 whitespace-nowrap inline-flex items-center gap-1 h-[24px] text-[11px] text-[var(--text-dim)] px-1">
              <Clock size={10} className="text-[var(--text-dim)] shrink-0" aria-hidden="true" />
              <span>{readingTime}</span>
            </span>

            <span className="shrink-0 ml-auto text-theme-accent group-hover:text-[#7dd3fc] inline-flex items-center gap-1 text-[11px] uppercase font-bold tracking-wider">
              <span>{lang === 'en' ? 'Read' : 'Czytaj'}</span>
              <ArrowRight size={12} className="shrink-0 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      id={`blog_card_${post.id}`}
      role="button"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onClick={() => onSelect(post)}
      className="post-card group relative border border-theme-border rounded-[8px] bg-theme-bg1 hover:bg-theme-bg2/80 hover:border-theme-accent/60 hover:shadow-[0_12px_28px_-10px_rgba(59,130,246,0.18)] p-4 sm:p-5 cursor-pointer"
    >
      <div className="post-card__inner justify-between">
        <div className="min-w-0">
          {/* Top metadata row: wraps cleanly so date & reading time are never clipped */}
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 mb-3 text-[var(--text-dim)] font-mono text-[11px] tracking-wide min-w-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectTag?.(primaryTag);
              }}
              className={`inline-flex items-center min-h-[26px] px-2 rounded-[6px] border min-w-0 max-w-full truncate transition-colors cursor-pointer ${
                normalizedActive !== '' && normalizedActive === primaryTag.toLowerCase()
                  ? 'bg-theme-accent/[0.14] border-theme-accent text-[var(--text)] font-semibold'
                  : 'bg-theme-bg2 border-theme-border text-[var(--text-dim)] hover:border-theme-border-strong hover:text-[var(--text)]'
              }`}
            >
              <span className="truncate">#{primaryTag.toLowerCase()}</span>
            </button>

            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0 text-[11px]">
              <span className="inline-flex items-center gap-1 text-[var(--text-dim)] whitespace-nowrap tabular-nums">
                <Calendar size={11} className="text-[var(--text-dim)] shrink-0" aria-hidden="true" />
                <span>{formattedDate}</span>
              </span>
              <span className="inline-flex items-center gap-1 text-[var(--text-dim)] whitespace-nowrap">
                <Clock size={11} className="text-[var(--text-dim)] shrink-0" aria-hidden="true" />
                <span>{readingTime}</span>
              </span>
            </div>
          </div>

          {/* Title (flush-left editorial sans alignment) */}
          <h3 className="text-base sm:text-[17px] font-bold font-sans text-[var(--text)] mb-2 group-hover:text-theme-accent transition-colors break-words [text-wrap:balance] leading-[1.35]">
            {title}
          </h3>

          {/* Description */}
          <p className="text-[var(--text-dim)] text-[13.5px] leading-[1.6] mb-4 max-w-[70ch] font-sans line-clamp-2 sm:line-clamp-3">
            {excerpt}
          </p>
        </div>

        {/* Metadata & Tag Badges Footer */}
        <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pt-3 border-t border-theme-border/80 font-mono text-xs text-[var(--text-dim)] w-full min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap min-w-0">
            {post.tags.slice(0, 3).map(tag => {
              const isActive = normalizedActive !== '' && normalizedActive === tag.toLowerCase();
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectTag?.(tag);
                  }}
                  className={`inline-flex items-center min-h-[26px] gap-1 border px-2 rounded-[6px] text-[11px] font-medium tracking-wide transition-colors cursor-pointer min-w-0 max-w-full ${
                    isActive
                      ? 'border-theme-accent bg-theme-accent/[0.14] text-[var(--text)] font-semibold'
                      : 'border-theme-border bg-theme-bg2 text-[var(--text-dim)] hover:border-theme-border-strong hover:text-[var(--text)]'
                  }`}
                >
                  <Tag size={10} className={isActive ? 'text-theme-accent shrink-0' : 'text-[var(--text-dim)] shrink-0'} aria-hidden="true" />
                  <span className="truncate">#{tag.toLowerCase()}</span>
                </button>
              );
            })}
          </div>

          <span
            id={`view_blog_${post.id}`}
            className="shrink-0 ml-auto text-theme-accent group-hover:text-[#7dd3fc] transition-colors inline-flex items-center gap-1 text-[11px] font-mono font-bold uppercase tracking-widest whitespace-nowrap"
          >
            <span>{lang === 'en' ? 'Read Journal' : 'Czytaj wpis'}</span>
            <ArrowRight size={13} className="shrink-0 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
          </span>
        </div>
      </div>
    </div>
  );
});

export default BlogCard;
