/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { X, Check, ChevronDown } from 'lucide-react';
import { Repository, LanguageStat } from '../types';
import { getLanguageColor } from '../data';

interface LanguageChartProps {
  repos: Repository[];
  lang: 'en' | 'pl';
  selectedLang?: string;
  onSelectLang?: (language: string) => void;
}

export default function LanguageChart({ repos, lang, selectedLang, onSelectLang }: LanguageChartProps) {
  const [showMobileBreakdown, setShowMobileBreakdown] = useState(false);

  const languageStats: LanguageStat[] = useMemo(() => {
    const counts: Record<string, number> = {};
    let totalWithLanguage = 0;

    repos.forEach((r) => {
      let language = r.lang && r.lang.trim() !== '' ? r.lang : 'Shell/Other';
      if (language === 'Shell' || language === 'Other') {
        language = 'Shell/Other';
      }
      counts[language] = (counts[language] || 0) + 1;
      totalWithLanguage++;
    });

    if (totalWithLanguage === 0) return [];

    return Object.entries(counts)
      .map(([name, count]) => {
        const color = getLanguageColor(name);
        const percentage = Math.round((count / totalWithLanguage) * 100);
        return { name, color, count, percentage };
      })
      .sort((a, b) => b.count - a.count);
  }, [repos]);

  if (languageStats.length === 0) return null;

  const isFiltering = Boolean(selectedLang && selectedLang !== 'all' && selectedLang !== '');

  return (
    <div id="language_spectrum_panel" className="bg-theme-bg1 border border-theme-border p-3 sm:p-3.5 shadow-sm relative clear-both">
      {/* Header with Title and Language Filter Reset */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5 md:pr-[72px]">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-[var(--text)] font-mono text-xs font-bold tracking-widest uppercase">
            {lang === 'en' ? 'Languages Breakdown' : 'Podział Języków Programowania'}
          </h2>
        </div>

        {/* Active Language Filter Indicator & Reset */}
        {isFiltering ? (
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono text-theme-accent font-bold flex items-center gap-1 bg-theme-bg2 border border-theme-accent/50 px-2 py-0.5">
              <Check size={12} className="text-theme-accent" />
              <span>
                {lang === 'en' ? 'Filtered: ' : 'Filtr: '}
                {selectedLang === 'Shell/Other' || selectedLang === 'Shell' || selectedLang === 'Other'
                  ? (lang === 'en' ? 'Shell/Other' : 'Shell/Inne')
                  : selectedLang}
              </span>
            </span>
            <button
              type="button"
              id="clear_language_chart_filter_btn"
              onClick={() => onSelectLang && onSelectLang('all')}
              className="text-[11px] font-mono font-bold text-[var(--text)] hover:text-[#f87171] bg-theme-bg2 hover:bg-theme-bg3 border border-theme-border hover:border-[#f87171]/60 px-2 py-0.5 flex items-center gap-1 cursor-pointer transition-colors"
              title={lang === 'en' ? 'Clear language filter' : 'Wyczyść filtr języka'}
              aria-label={lang === 'en' ? 'Clear language filter' : 'Wyczyść filtr języka'}
            >
              <X size={12} />
              <span>{lang === 'en' ? 'Show All' : 'Wszystkie'}</span>
            </button>
          </div>
        ) : (
          <span className="text-[11px] text-[var(--text-dim)] font-mono hidden sm:inline shrink-0 tabular-nums">
            {lang === 'en'
              ? `${languageStats.length} languages in visible repos`
              : `${languageStats.length} języków w widocznych projektach`}
          </span>
        )}
      </div>

      {/* Interactive Spectrum Bar */}
      <div
        className="w-full h-3.5 overflow-hidden flex bg-theme-bg2 mb-3 rounded-none border border-theme-border shadow-inner"
        role="group"
        aria-label={lang === 'en' ? 'Language breakdown filter bar' : 'Interaktywny pasek języków'}
      >
        {languageStats.map((stat) => {
          const isSelected =
            selectedLang === stat.name ||
            (stat.name === 'Shell/Other' &&
              (selectedLang === 'Shell' || selectedLang === 'Other' || selectedLang === 'Shell/Other'));
          const isDimmed = isFiltering && !isSelected;
          const displayName = stat.name === 'Shell/Other' ? (lang === 'en' ? 'Shell/Other' : 'Shell/Inne') : stat.name;
          const tip = `${displayName} · ${stat.percentage}% · ${stat.count} ${stat.count === 1 ? 'repo' : 'repos'}`;

          return (
            <button
              key={stat.name}
              type="button"
              onClick={() => onSelectLang && onSelectLang(isSelected ? 'all' : stat.name)}
              aria-pressed={isSelected}
              aria-label={tip}
              data-tip={tip}
              title={tip}
              style={{
                flexGrow: Math.max(stat.percentage, 1.5),
                flexShrink: 1,
                flexBasis: 0,
                backgroundColor: stat.color,
              }}
              className={`lang-bar__seg h-full cursor-pointer transition-opacity focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-white ${
                isSelected ? 'ring-1 ring-inset ring-white opacity-100' : isDimmed ? 'opacity-30 hover:opacity-75' : 'opacity-100 hover:brightness-110'
              }`}
            />
          );
        })}
      </div>

      {/* Mobile / Narrow (< 900px) Breakdown Toggle */}
      <div className="min-[900px]:hidden">
        <button
          type="button"
          onClick={() => setShowMobileBreakdown((prev) => !prev)}
          aria-expanded={showMobileBreakdown}
          className="w-full min-h-[38px] px-2.5 py-1.5 border border-theme-border bg-theme-bg2 hover:bg-theme-bg3 text-xs font-mono text-[var(--text)] flex items-center justify-between gap-2 cursor-pointer transition-colors"
        >
          <span>
            {showMobileBreakdown
              ? (lang === 'en' ? `Hide breakdown (${languageStats.length})` : `Ukryj podział (${languageStats.length})`)
              : (lang === 'en' ? `Show breakdown (${languageStats.length})` : `Pokaż podział (${languageStats.length})`)}
          </span>
          <ChevronDown size={14} className={`transition-transform ${showMobileBreakdown ? 'rotate-180' : ''}`} />
        </button>
      </div>

      {/* Grid of Interactive Language Filter Tiles (always visible >= 900px, collapsible < 900px) */}
      <div
        translate="no"
        className={`${
          showMobileBreakdown ? 'grid mt-2.5' : 'hidden min-[900px]:grid'
        } grid-cols-[repeat(auto-fill,minmax(140px,1fr))] sm:grid-cols-[repeat(auto-fill,minmax(155px,1fr))] gap-2 sm:gap-2.5 pt-0.5 notranslate`}
      >
        {languageStats.map((stat) => {
          const isSelected =
            selectedLang === stat.name ||
            (stat.name === 'Shell/Other' &&
              (selectedLang === 'Shell' || selectedLang === 'Other' || selectedLang === 'Shell/Other'));
          const isDimmed = isFiltering && !isSelected;
          const displayName = stat.name === 'Shell/Other' ? (lang === 'en' ? 'Shell/Other' : 'Shell/Inne') : stat.name;

          return (
            <button
              type="button"
              key={stat.name}
              onClick={() => onSelectLang && onSelectLang(isSelected ? 'all' : stat.name)}
              aria-pressed={isSelected}
              className={`group flex flex-col justify-between p-2.5 sm:p-3 min-h-[54px] text-left transition-colors duration-150 cursor-pointer rounded-none border focus-visible:outline focus-visible:outline-2 focus-visible:outline-theme-accent ${
                isSelected
                  ? 'border-theme-accent bg-theme-accent/[0.12] ring-1 ring-theme-accent/50'
                  : isDimmed
                    ? 'border-theme-border bg-theme-bg2/50 opacity-55 hover:opacity-100 hover:border-theme-accent/60 hover:bg-theme-bg3'
                    : 'border-theme-border bg-theme-bg2 hover:border-theme-accent/60 hover:bg-theme-bg3'
              }`}
              aria-label={`${displayName}: ${stat.percentage}%, ${stat.count} ${stat.count === 1 ? 'repo' : 'repos'}`}
              title={
                isSelected
                  ? (lang === 'en' ? `Active filter: ${displayName}. Click to clear.` : `Aktywny filtr: ${displayName}. Kliknij, aby wyczyścić.`)
                  : (lang === 'en' ? `Filter by ${displayName} (${stat.count} repositories)` : `Filtruj po: ${displayName} (${stat.count} repozytoriów)`)
              }
            >
              <div className="flex items-center justify-between gap-1.5 mb-1.5 min-w-0 w-full">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 transition-transform ${
                      isSelected ? 'scale-110 ring-1 ring-white/70' : 'group-hover:scale-110'
                    }`}
                    style={{ backgroundColor: stat.color }}
                  />
                  <span
                    className={`text-xs font-bold font-mono whitespace-nowrap truncate ${
                      isSelected ? 'text-theme-accent' : 'text-[var(--text)] group-hover:text-white'
                    }`}
                  >
                    {displayName}
                  </span>
                </div>
                {isSelected && (
                  <span
                    className="text-[11px] font-mono font-bold text-theme-accent px-1 bg-theme-bg1 border border-theme-accent/40 shrink-0 leading-none py-0.5"
                    aria-hidden="true"
                  >
                    ✕
                  </span>
                )}
              </div>
              <div className="flex items-baseline justify-between gap-2 pl-4 font-mono whitespace-nowrap w-full">
                <span
                  className={`text-sm sm:text-[15px] font-bold tabular-nums leading-none ${
                    isSelected ? 'text-theme-accent' : 'text-[var(--text)]'
                  }`}
                >
                  {stat.percentage}%
                </span>
                <span
                  className={`text-[11px] tabular-nums ${
                    isSelected ? 'text-theme-accent/90 font-semibold' : 'text-[var(--text-dim)] group-hover:text-[var(--text)]'
                  }`}
                >
                  {stat.count} {stat.count === 1 ? 'repo' : 'repos'}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
