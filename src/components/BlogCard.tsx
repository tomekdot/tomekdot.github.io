/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { motion } from 'motion/react';
import { Newspaper, Calendar, Clock, Tag } from 'lucide-react';
import { BlogPost } from '../types';
import { calculateReadingTime } from '../data';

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
  const primaryTag = post.tags[0] || 'JOURNAL';
  const isPrimaryActive = activeTag === primaryTag;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelect(post);
    }
  };

  if (compact) {
    return (
      <motion.div
        id={`blog_card_${post.id}`}
        role="button"
        tabIndex={0}
        onKeyDown={handleKeyDown}
        layout
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.98 }}
        transition={{ duration: 0.15 }}
        onClick={() => onSelect(post)}
        className="group relative border border-theme-border p-3.5 cursor-pointer flex flex-col gap-2 bg-theme-bg1 hover:bg-theme-bg2/80 hover:border-[#3b82f6]/60 hover:-translate-y-0.5 hover:shadow-[0_12px_28px_-10px_rgba(59,130,246,0.22)] transition-all duration-150 rounded-none"
      >
        <div className="flex items-start gap-2.5 min-w-0 w-full">
          <Newspaper size={16} className="text-[var(--text-dim)] group-hover:text-theme-accent transition-colors shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2 min-w-0">
              <span className="text-sm font-semibold font-sans text-[var(--text)] group-hover:text-theme-accent transition-colors min-w-0 flex-1 truncate">
                {title}
              </span>
              <span className="hidden md:inline-flex items-center gap-1 h-[22px] text-[11px] font-mono text-[var(--text-dim)] border border-theme-border px-1.5 bg-theme-bg2 font-medium shrink-0 whitespace-nowrap tabular-nums">
                <Calendar size={10} className="text-[var(--text-dim)] shrink-0" />
                {post.date}
              </span>
            </div>
            {excerpt && (
              <p className="text-[var(--text-dim)] text-[13px] font-sans leading-relaxed line-clamp-1 mt-1">
                {excerpt}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 min-w-0 w-full font-mono text-xs text-[var(--text-dim)] pt-2.5 border-t border-theme-border">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectTag?.(primaryTag);
            }}
            className={`inline-flex items-center h-[22px] max-w-full truncate shrink min-w-0 text-[11px] font-mono uppercase px-1.5 border font-semibold transition-colors cursor-pointer ${
              isPrimaryActive
                ? 'bg-theme-accent/[0.08] border-theme-accent text-theme-accent'
                : 'bg-theme-bg2 border-theme-border text-[var(--text-dim)] hover:border-[#3b82f6]/60 hover:text-[var(--text)]'
            }`}
          >
            #{primaryTag.toUpperCase()}
          </button>

          <span className="shrink-0 whitespace-nowrap inline-flex items-center gap-1 h-[22px] text-[11px] text-[var(--text-dim)] border border-theme-border bg-theme-bg2 px-1.5">
            <Clock size={10} className="text-[var(--text-dim)] shrink-0" />
            <span>{readingTime}</span>
          </span>

          {post.tags.slice(1, 3).map(tag => {
            const isActive = activeTag === tag;
            return (
              <button
                key={tag}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectTag?.(tag);
                }}
                className={`hidden sm:inline-flex items-center h-[22px] gap-1 text-[11px] font-mono uppercase px-1.5 border transition-colors cursor-pointer shrink-0 ${
                  isActive
                    ? 'bg-theme-accent/[0.08] border-theme-accent text-theme-accent'
                    : 'border-theme-border bg-theme-bg2 text-[var(--text-dim)] hover:text-[var(--text)] hover:border-[#3b82f6]/60'
                }`}
              >
                #{tag.toUpperCase()}
              </button>
            );
          })}

          <span className="shrink-0 ml-auto text-theme-accent group-hover:text-[#7dd3fc] flex items-center gap-1 text-[11px] uppercase font-bold tracking-wider">
            {lang === 'en' ? 'Read →' : 'Czytaj →'}
          </span>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      id={`blog_card_${post.id}`}
      role="button"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ duration: 0.18 }}
      onClick={() => onSelect(post)}
      className="group relative border border-theme-border bg-theme-bg1 hover:bg-theme-bg2/80 hover:border-[#3b82f6]/60 hover:-translate-y-0.5 hover:shadow-[0_12px_28px_-10px_rgba(59,130,246,0.22)] p-4 sm:p-5 cursor-pointer flex flex-col justify-between h-full transition-all duration-150 rounded-none overflow-hidden"
    >
      <div>
        {/* Top metadata row */}
        <div className="flex items-center justify-between gap-2 mb-2.5 text-[var(--text-dim)] font-mono text-[11px] uppercase tracking-wider min-w-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectTag?.(primaryTag);
            }}
            className={`inline-flex items-center h-[22px] font-semibold border px-1.5 shrink-0 whitespace-nowrap transition-colors cursor-pointer ${
              isPrimaryActive
                ? 'bg-theme-accent/[0.08] border-theme-accent text-theme-accent'
                : 'bg-theme-bg2 border-theme-border text-[var(--text-dim)] hover:border-[#3b82f6]/60 hover:text-[var(--text)]'
            }`}
          >
            #{primaryTag.toUpperCase()}
          </button>
          <div className="flex items-center gap-2.5 shrink-0 ml-auto whitespace-nowrap text-[11px]">
            <span className="hidden md:inline-flex items-center gap-1 text-[var(--text-dim)] tabular-nums">
              <Calendar size={11} className="text-[var(--text-dim)] shrink-0" />
              <span>{post.date}</span>
            </span>
            <span className="shrink-0 whitespace-nowrap inline-flex items-center gap-1 text-[var(--text-dim)]">
              <Clock size={11} className="text-[var(--text-dim)] shrink-0" />
              <span>{readingTime}</span>
            </span>
          </div>
        </div>

        {/* Title (sentence case, refined sans) */}
        <h3 className="text-base sm:text-lg font-bold font-sans text-[var(--text)] mb-2 group-hover:text-theme-accent transition-colors flex items-start gap-2 break-words [text-wrap:balance] leading-[1.35]">
          <Newspaper size={16} className="text-[var(--text-dim)] group-hover:text-theme-accent transition-colors shrink-0 mt-1" />
          <span>{title}</span>
        </h3>

        {/* Description */}
        <p className="text-[var(--text-dim)] text-sm leading-[1.6] mb-4 max-w-[70ch] font-sans line-clamp-2 sm:line-clamp-3">
          {excerpt}
        </p>
      </div>

      {/* Metadata & Tag Badges Footer */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 pt-3 border-t border-theme-border font-mono text-xs text-[var(--text-dim)] w-full min-w-0">
        <div className="flex items-center gap-1.5 flex-wrap">
          {post.tags.slice(0, 3).map(tag => {
            const isActive = activeTag === tag;
            return (
              <button
                key={tag}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectTag?.(tag);
                }}
                className={`inline-flex items-center h-[22px] gap-1 border px-1.5 text-[11px] font-medium tracking-wide transition-colors cursor-pointer uppercase shrink-0 ${
                  isActive
                    ? 'border-theme-accent bg-theme-accent/[0.08] text-theme-accent'
                    : 'border-theme-border bg-theme-bg2 text-[var(--text-dim)] hover:border-[#3b82f6]/60 hover:text-[var(--text)]'
                }`}
              >
                <Tag size={10} className={isActive ? 'text-theme-accent shrink-0' : 'text-[var(--text-dim)] shrink-0'} />
                <span>#{tag.toUpperCase()}</span>
              </button>
            );
          })}
        </div>

        <span
          id={`view_blog_${post.id}`}
          className="shrink-0 ml-auto text-theme-accent group-hover:text-[#7dd3fc] transition-colors flex items-center gap-1 text-[11px] font-mono font-bold uppercase tracking-widest"
        >
          {lang === 'en' ? 'Read Journal →' : 'Czytaj wpis →'}
        </span>
      </div>
    </motion.div>
  );
});

export default BlogCard;
