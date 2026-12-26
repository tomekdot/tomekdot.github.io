/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { FolderGit2, Star, GitFork, Calendar, Lock } from 'lucide-react';
import { CategoryKey, Repository } from '../types';
import { CATEGORIES, getLanguageColor } from '../data';
import { formatStarsCount } from '../lib/pluralize';

interface RepoCardProps {
  repo: Repository;
  onSelect: (repo: Repository) => void;
  lang: 'en' | 'pl';
  compact?: boolean;
  contextCategoryKey?: CategoryKey;
  key?: string;
}

const RepoCard = React.memo(function RepoCard({ repo, onSelect, lang, compact, contextCategoryKey }: RepoCardProps) {
  const primaryCatKey = (Array.isArray(repo.cat) && repo.cat[0]) || 'other';
  const catSpec = CATEGORIES[primaryCatKey] || CATEGORIES.other;
  const catLabel = lang === 'en' ? (catSpec.shortLabelEn || catSpec.labelEn) : (catSpec.shortLabelPl || catSpec.labelPl);
  const extraCatKeys = Array.isArray(repo.cat) && repo.cat.length > 1
    ? repo.cat.filter((k) => k && (contextCategoryKey ? k !== contextCategoryKey : k !== primaryCatKey))
    : [];
  const extraCatLabels = extraCatKeys
    .map((k) => {
      const spec = CATEGORIES[k];
      return spec ? (lang === 'en' ? (spec.shortLabelEn || spec.labelEn) : (spec.shortLabelPl || spec.labelPl)) : '';
    })
    .filter(Boolean);
  const alsoInNote = extraCatLabels.length > 0
    ? (lang === 'en' ? `also in ${extraCatLabels.join(', ')}` : `też w ${extraCatLabels.join(', ')}`)
    : '';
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
    const resolvedDesc = (lang === 'en' ? repo.desc : (repo.descPl || repo.desc))?.trim();
    return (
      <div
        id={`repo_card_${repo.name}`}
        role="button"
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onClick={() => onSelect(repo)}
        className={`repo-card group relative border border-theme-border ${forkBorderClass} p-3.5 cursor-pointer bg-theme-bg1 hover:bg-theme-bg2/80 hover:border-[#3b82f6]/60 hover:shadow-[0_12px_28px_-10px_rgba(59,130,246,0.22)] rounded-none`}
      >
        <div className="repo-card__inner gap-2.5">
          {/* Title row: name + badges */}
          <div className="flex items-start gap-2.5 min-w-0 w-full">
            <FolderGit2 size={16} className="text-[var(--text-dim)] group-hover:text-theme-accent transition-colors shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <span className="text-[15px] font-bold font-mono text-[var(--text)] group-hover:text-theme-accent transition-colors break-words min-w-0" translate="no">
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
              <p className={`text-sm leading-relaxed font-sans line-clamp-1 mt-1 ${resolvedDesc ? 'text-[var(--text-dim)]' : 'text-[var(--text-dim)]/85 not-italic'}`}>
                {resolvedDesc || (lang === 'en' ? 'No description yet' : 'Brak opisu')}
              </p>
            </div>
          </div>

          {/* Metadata row: language + year + stars (>0) + non-truncated category + CTA */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 min-w-0 w-full font-mono text-xs text-[var(--text-dim)] pt-2.5 border-t border-theme-border mt-auto">
            <span className="repo-card__category inline-flex items-center px-2 py-0.5 text-xs font-mono bg-theme-bg2 border border-theme-border text-[var(--text-dim)] group-hover:border-theme-accent/60 group-hover:text-theme-accent transition-colors font-medium rounded-[6px]">
              {catLabel}
            </span>
            {alsoInNote && (
              <span className="text-[11px] font-sans text-[var(--text-dim)] whitespace-nowrap">
                {alsoInNote}
              </span>
            )}
            {repo.createdYear && (
              <span className="shrink-0 whitespace-nowrap inline-flex items-center gap-1 text-xs font-mono uppercase tracking-wider text-[var(--text-dim)] font-medium tabular-nums" title={lang === 'en' ? 'Created year' : 'Rok utworzenia'}>
                <Calendar size={11} className="text-[var(--text-dim)] shrink-0" />
                <span>{repo.createdYear}</span>
              </span>
            )}
            <span className="shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider font-medium">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: langColor }} />
              <span className="text-[var(--text)]" translate="no">
                {displayLang === 'Shell/Other' ? (lang === 'en' ? 'SHELL / OTHER' : 'SHELL / INNE') : displayLang.toUpperCase()}
              </span>
            </span>
            {!repo.isPrivate && repo.stars > 0 && (
              <span className="shrink-0 whitespace-nowrap inline-flex items-center gap-1 text-xs font-mono font-semibold text-[var(--text)] tabular-nums" title={formatStarsCount(repo.stars, lang)}>
                <Star size={12} className="text-[#fbbf24] fill-[#fbbf24]/25" />
                <span>{repo.stars}</span>
              </span>
            )}
            <span className="repo-card__cta text-theme-accent group-hover:text-[#7dd3fc] flex items-center gap-1 text-xs uppercase font-bold tracking-wider font-mono">
              {lang === 'en' ? 'Details →' : 'Szczegóły →'}
            </span>
          </div>
        </div>
      </div>
    );
  }

  const resolvedDesc = (lang === 'en' ? repo.desc : (repo.descPl || repo.desc))?.trim();

  return (
    <div
      id={`repo_card_${repo.name}`}
      role="button"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onClick={() => onSelect(repo)}
      className={`repo-card group relative border border-theme-border ${forkBorderClass} bg-theme-bg1 hover:bg-theme-bg2/80 hover:border-[#3b82f6]/60 hover:shadow-[0_12px_28px_-10px_rgba(59,130,246,0.22)] p-4 sm:p-5 md:p-6 cursor-pointer rounded-[8px] overflow-hidden`}
    >
      <div className="repo-card__inner justify-between">
        <div>
          <div className="flex items-start gap-2.5 min-w-0 mb-2">
            <FolderGit2 size={16} className="text-[var(--text-dim)] group-hover:text-theme-accent transition-colors shrink-0 mt-[3px] sm:mt-[4px]" />
            <div className="min-w-0 flex-1">
              <h3
                translate="no"
                className="text-base sm:text-[17px] lg:text-[18px] font-bold font-mono text-[var(--text)] group-hover:text-theme-accent transition-colors leading-snug break-words notranslate"
              >
                {repo.name}
              </h3>
              {(repo.isPrivate || repo.isFork) && (
                <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                  {repo.isPrivate && (
                    <span className="inline-flex items-center gap-1 h-[22px] bg-theme-bg2 text-[var(--text-dim)] border border-theme-border-strong px-1.5 text-[11px] font-mono uppercase tracking-wider font-semibold shrink-0 whitespace-nowrap rounded-[6px]">
                      <Lock size={10} />
                      {lang === 'en' ? 'Private' : 'Prywatne'}
                    </span>
                  )}
                  {repo.isFork && (
                    <span className="inline-flex items-center gap-1 h-[22px] bg-[#93c5fd]/[0.1] text-[#bfdbfe] border border-[#93c5fd]/45 px-1.5 text-[11px] font-mono uppercase tracking-wider font-semibold shrink-0 whitespace-nowrap rounded-[6px]">
                      <GitFork size={10} className="text-[#93c5fd] shrink-0" />
                      <span>
                        {repo.isContributed
                          ? (lang === 'en' ? 'Contributed fork' : 'Wkład własny (Fork)')
                          : (repo.forkParent ? `forked from ${repo.forkParent}` : 'Fork')}
                      </span>
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          <p className={`text-[15px] sm:text-[15.5px] leading-[1.6] min-h-[3rem] mb-4 max-w-[70ch] font-sans line-clamp-3 ${resolvedDesc ? 'text-[var(--text-dim)]' : 'text-[var(--text-dim)]/85 not-italic'}`}>
            {resolvedDesc || (lang === 'en' ? 'No description yet' : 'Brak opisu')}
          </p>
        </div>

        {/* Two-row Metadata Footer pushed cleanly to card bottom */}
        <div className="mt-auto pt-3 border-t border-theme-border flex flex-col gap-2 font-mono w-full min-w-0">
          {/* Row 1: Language dot + language, created year, stars (>0) */}
          <div className="repo-card__meta">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: langColor }} />
              <span translate="no" className="text-[var(--text)] notranslate font-mono">
                {displayLang === 'Shell/Other' ? (lang === 'en' ? 'Shell / Other' : 'Shell / Inne') : displayLang}
              </span>
            </span>
            {repo.createdYear && (
              <span className="inline-flex items-center gap-1 tabular-nums" title={lang === 'en' ? 'Created year' : 'Rok utworzenia'}>
                <Calendar size={12} className="text-[var(--text-dim)] shrink-0" />
                <span>{repo.createdYear}</span>
              </span>
            )}
            {!repo.isPrivate && repo.stars > 0 && (
              <span className="inline-flex items-center gap-1 font-semibold text-[var(--text)] tabular-nums" title={formatStarsCount(repo.stars, lang)}>
                <Star size={12} className="text-[#fbbf24] fill-[#fbbf24]/25" />
                <span>{repo.stars}</span>
              </span>
            )}
          </div>

          {/* Row 2: Non-truncated category badge + Details CTA */}
          <div className="repo-card__bottom">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
              <span className="repo-card__category inline-flex items-center px-2 py-0.5 text-xs font-mono bg-theme-bg2 border border-theme-border text-[var(--text-dim)] group-hover:border-theme-accent/60 group-hover:text-theme-accent transition-colors font-medium rounded-[6px]">
                {catLabel}
              </span>
              {alsoInNote && (
                <span className="text-[11.5px] font-sans text-[var(--text-dim)] whitespace-nowrap">
                  {alsoInNote}
                </span>
              )}
            </div>
            <span
              id={`view_details_${repo.name}`}
              className="repo-card__cta text-theme-accent group-hover:text-[#7dd3fc] transition-colors flex items-center gap-1 text-xs font-mono font-bold uppercase tracking-widest"
            >
              {lang === 'en' ? 'Details →' : 'Szczegóły →'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
});

export default RepoCard;
