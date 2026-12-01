/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { motion } from 'motion/react';
import { FolderGit2, Star, GitFork, Calendar, Lock } from 'lucide-react';
import { Repository } from '../types';
import { CATEGORIES, getLanguageColor } from '../data';
import { formatStarsCount } from '../lib/pluralize';

interface RepoCardProps {
  repo: Repository;
  onSelect: (repo: Repository) => void;
  lang: 'en' | 'pl';
  compact?: boolean;
  key?: string;
}

const RepoCard = React.memo(function RepoCard({ repo, onSelect, lang, compact }: RepoCardProps) {
  const primaryCatKey = (Array.isArray(repo.cat) && repo.cat[0]) || 'other';
  const catSpec = CATEGORIES[primaryCatKey] || CATEGORIES.other;
  const catLabel = lang === 'en' ? (catSpec.shortLabelEn || catSpec.labelEn) : (catSpec.shortLabelPl || catSpec.labelPl);
  const displayLang = repo.lang && repo.lang.trim() !== '' ? repo.lang : 'Shell/Other';
  const langColor = getLanguageColor(repo.lang || displayLang);
  const forkBorderClass = repo.isFork ? 'border-l-[3px] border-l-[#93c5fd]' : '';

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelect(repo);
    }
  };

  if (compact) {
    return (
      <motion.div
        id={`repo_card_${repo.name}`}
        role="button"
        tabIndex={0}
        onKeyDown={handleKeyDown}
        layout
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.98 }}
        transition={{ duration: 0.15 }}
        onClick={() => onSelect(repo)}
        className={`group relative border border-theme-border ${forkBorderClass} p-3.5 cursor-pointer flex flex-col gap-2.5 bg-theme-bg1 hover:bg-theme-bg2/80 hover:border-[#3b82f6]/60 hover:-translate-y-0.5 hover:shadow-[0_12px_28px_-10px_rgba(59,130,246,0.22)] transition-all duration-150 rounded-none`}
      >
        {/* Title row: name + badges */}
        <div className="flex items-start gap-2.5 min-w-0 w-full">
          <FolderGit2 size={16} className="text-[var(--text-dim)] group-hover:text-theme-accent transition-colors shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold font-mono text-[var(--text)] group-hover:text-theme-accent transition-colors truncate" translate="no">
                {repo.name}
              </span>
              {repo.isPrivate && (
                <span className="inline-flex items-center gap-1 h-[22px] bg-theme-bg2 text-[var(--text-dim)] border border-theme-border-strong px-1.5 text-[11px] font-mono uppercase font-semibold shrink-0 whitespace-nowrap">
                  <Lock size={10} />
                  {lang === 'en' ? 'Private' : 'Prywatne'}
                </span>
              )}
              {repo.isFork && (
                <span className="inline-flex items-center gap-1 h-[22px] bg-[#93c5fd]/[0.1] text-[#bfdbfe] border border-[#93c5fd]/45 px-1.5 text-[11px] font-mono uppercase font-semibold shrink-0 whitespace-nowrap">
                  <GitFork size={10} className="text-[#93c5fd] shrink-0" />
                  <span>
                    {repo.isContributed
                      ? (lang === 'en' ? 'Contributed Fork' : 'Wkład własny (Fork)')
                      : (repo.forkParent ? `forked from ${repo.forkParent}` : 'Fork')}
                  </span>
                </span>
              )}
            </div>
            {(() => {
              const resolvedDesc = (lang === 'en' ? repo.desc : (repo.descPl || repo.desc))?.trim();
              return (
                <p className={`text-[13px] leading-relaxed font-sans line-clamp-1 mt-1 ${resolvedDesc ? 'text-[var(--text-dim)]' : 'text-[var(--text-dim)]/85 not-italic'}`}>
                  {resolvedDesc || (lang === 'en' ? 'No description yet' : 'Brak opisu')}
                </p>
              );
            })()}
          </div>
        </div>

        {/* Metadata row: neutral outline tags + language dot + sky-400 CTA */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 min-w-0 w-full font-mono text-xs text-[var(--text-dim)] pt-2.5 border-t border-theme-border">
          <span className="inline-flex items-center h-[22px] max-w-full truncate shrink min-w-0 text-[11px] font-mono uppercase px-1.5 bg-theme-bg2 border border-theme-border text-[var(--text-dim)] group-hover:border-theme-accent/60 group-hover:text-theme-accent transition-colors font-medium tracking-wider">
            {catLabel.toUpperCase()}
          </span>
          {repo.createdYear && (
            <span className="shrink-0 inline-flex items-center gap-1 text-[11px] font-mono uppercase tracking-wider text-[var(--text-dim)] font-medium tabular-nums" title={lang === 'en' ? 'Created year' : 'Rok utworzenia'}>
              <Calendar size={10} className="text-[var(--text-dim)] shrink-0" />
              <span>{repo.createdYear}</span>
            </span>
          )}
          <span className="shrink-0 inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider font-medium">
            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: langColor }} />
            <span className="text-[var(--text)]" translate="no">
              {displayLang === 'Shell/Other' ? (lang === 'en' ? 'SHELL / OTHER' : 'SHELL / INNE') : displayLang.toUpperCase()}
            </span>
          </span>
          {!repo.isPrivate && (
            <span className="shrink-0 inline-flex items-center gap-1 text-[11px] font-mono font-semibold text-[var(--text)] tabular-nums" title={formatStarsCount(repo.stars, lang)}>
              <Star size={11} className="text-[#fbbf24] fill-[#fbbf24]/25" />
              <span>{repo.stars}</span>
            </span>
          )}
          <span className="shrink-0 ml-auto text-theme-accent group-hover:text-[#7dd3fc] flex items-center gap-1 text-[11px] uppercase font-bold tracking-wider font-mono">
            {lang === 'en' ? 'Details →' : 'Szczegóły →'}
          </span>
        </div>
      </motion.div>
    );
  }

  const resolvedDesc = (lang === 'en' ? repo.desc : (repo.descPl || repo.desc))?.trim();

  return (
    <motion.div
      id={`repo_card_${repo.name}`}
      role="button"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ duration: 0.18 }}
      onClick={() => onSelect(repo)}
      className={`group relative border border-theme-border ${forkBorderClass} bg-theme-bg1 hover:bg-theme-bg2/80 hover:border-[#3b82f6]/60 hover:-translate-y-0.5 hover:shadow-[0_12px_28px_-10px_rgba(59,130,246,0.22)] p-4 sm:p-5 md:p-6 cursor-pointer flex flex-col justify-between h-full transition-all duration-150 rounded-none overflow-hidden`}
    >
      <div>
        <h3 className="text-base sm:text-lg font-bold font-mono text-[var(--text)] mb-2 group-hover:text-theme-accent transition-colors flex flex-wrap items-center gap-2 break-all">
          <FolderGit2 size={16} className="text-[var(--text-dim)] group-hover:text-theme-accent transition-colors shrink-0" />
          <span translate="no" className="notranslate">{repo.name}</span>
          {repo.isPrivate && (
            <span className="inline-flex items-center gap-1 h-[22px] bg-theme-bg2 text-[var(--text-dim)] border border-theme-border-strong px-1.5 text-[11px] font-mono uppercase tracking-wider font-semibold shrink-0 whitespace-nowrap">
              <Lock size={10} />
              {lang === 'en' ? 'Private' : 'Prywatne'}
            </span>
          )}
          {repo.isFork && (
            <span className="inline-flex items-center gap-1 h-[22px] bg-[#93c5fd]/[0.1] text-[#bfdbfe] border border-[#93c5fd]/45 px-1.5 text-[11px] font-mono uppercase tracking-wider font-semibold shrink-0 whitespace-nowrap">
              <GitFork size={10} className="text-[#93c5fd] shrink-0" />
              <span>
                {repo.isContributed
                  ? (lang === 'en' ? 'Contributed Fork' : 'Wkład własny (Fork)')
                  : (repo.forkParent ? `forked from ${repo.forkParent}` : 'Fork')}
              </span>
            </span>
          )}
        </h3>

        <p className={`text-sm leading-[1.6] min-h-[2.8rem] mb-4 max-w-[70ch] font-sans line-clamp-2 ${resolvedDesc ? 'text-[var(--text-dim)]' : 'text-[var(--text-dim)]/85 not-italic'}`}>
          {resolvedDesc || (lang === 'en' ? 'No description yet' : 'Brak opisu')}
        </p>
      </div>

      {/* Metadata footer */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-3 border-t border-theme-border font-mono text-xs text-[var(--text-dim)] w-full min-w-0">
        <span className="inline-flex items-center h-[22px] max-w-full truncate shrink min-w-0 text-[11px] font-mono uppercase tracking-wider px-1.5 bg-theme-bg2 border border-theme-border text-[var(--text-dim)] group-hover:border-theme-accent/60 group-hover:text-theme-accent transition-colors font-medium">
          {catLabel.toUpperCase()}
        </span>
        {repo.createdYear && (
          <span className="shrink-0 inline-flex items-center gap-1 text-[11px] font-mono uppercase tracking-wider text-[var(--text-dim)] font-medium tabular-nums" title={lang === 'en' ? 'Created year' : 'Rok utworzenia'}>
            <Calendar size={10} className="text-[var(--text-dim)] shrink-0" />
            <span>{repo.createdYear}</span>
          </span>
        )}
        <span className="shrink-0 inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider font-medium">
          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: langColor }} />
          <span translate="no" className="text-[var(--text)] notranslate font-mono uppercase">
            {displayLang === 'Shell/Other' ? (lang === 'en' ? 'SHELL / OTHER' : 'SHELL / INNE') : displayLang.toUpperCase()}
          </span>
        </span>
        {!repo.isPrivate && (
          <span className="shrink-0 inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--text)] tabular-nums" title={formatStarsCount(repo.stars, lang)}>
            <Star size={11} className="text-[#fbbf24] fill-[#fbbf24]/25" />
            <span>{repo.stars}</span>
          </span>
        )}
        <span
          id={`view_details_${repo.name}`}
          className="shrink-0 ml-auto text-theme-accent group-hover:text-[#7dd3fc] transition-colors flex items-center gap-1 text-[11px] font-mono font-bold uppercase tracking-widest"
        >
          {lang === 'en' ? 'Details →' : 'Szczegóły →'}
        </span>
      </div>
    </motion.div>
  );
});

export default RepoCard;
