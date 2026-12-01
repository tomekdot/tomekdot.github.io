/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo } from 'react';
import { Calendar, RotateCcw, Sparkles, History, Layers } from 'lucide-react';

interface YearRangeFilterProps {
  minYear: number;
  maxYear: number;
  selectedRange: [number, number];
  onChange: (range: [number, number]) => void;
  yearDistribution: Record<number, number>;
  totalFilteredCount: number;
  lang: 'en' | 'pl';
}

export default function YearRangeFilter({
  minYear,
  maxYear,
  selectedRange,
  onChange,
  yearDistribution,
  totalFilteredCount,
  lang
}: YearRangeFilterProps) {
  const [fromYear, toYear] = selectedRange;
  const isFullRange = fromYear === minYear && toYear === maxYear;
  const rangeSpan = Math.max(1, maxYear - minYear);
  const selectedSpanCount = toYear - fromYear + 1;

  // Generate list of all individual years between minYear and maxYear
  const yearsList = useMemo(() => {
    const list: number[] = [];
    for (let y = minYear; y <= maxYear; y++) {
      list.push(y);
    }
    return list;
  }, [minYear, maxYear]);

  // Find the maximum count in any year for proportional histogram scaling
  const maxYearCount = useMemo(() => {
    let max = 1;
    yearsList.forEach(y => {
      const c = yearDistribution[y] || 0;
      if (c > max) max = c;
    });
    return max;
  }, [yearsList, yearDistribution]);

  const handleMinSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseInt(e.target.value, 10);
    const clamped = Math.min(val, toYear);
    onChange([clamped, toYear]);
  };

  const handleMaxSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseInt(e.target.value, 10);
    const clamped = Math.max(val, fromYear);
    onChange([fromYear, clamped]);
  };

  const handleReset = () => {
    onChange([minYear, maxYear]);
  };

  // Quick preset shortcuts with linear Lucide icons (no emojis)
  const presets = useMemo(() => {
    return [
      {
        id: 'all',
        labelEn: `All (${minYear}–${maxYear})`,
        labelPl: `Wszystkie (${minYear}–${maxYear})`,
        range: [minYear, maxYear] as [number, number],
        icon: Layers
      },
      {
        id: 'newest',
        labelEn: `Newest (2025–${maxYear})`,
        labelPl: `Najnowsze (2025–${maxYear})`,
        range: [Math.max(minYear, 2025), maxYear] as [number, number],
        icon: Sparkles
      },
      {
        id: 'y2024',
        labelEn: '2024 Projects',
        labelPl: 'Projekty 2024',
        range: [2024, 2024] as [number, number],
        icon: Calendar
      },
      {
        id: 'older',
        labelEn: `Older (≤ 2023)`,
        labelPl: `Starsze (≤ 2023)`,
        range: [minYear, Math.min(maxYear, 2023)] as [number, number],
        icon: History
      }
    ].filter(p => p.range[0] <= p.range[1] && p.range[0] >= minYear && p.range[1] <= maxYear);
  }, [minYear, maxYear]);

  // Calculate track highlight coordinates aligned to column centers
  const leftPercent = ((fromYear - minYear) / rangeSpan) * 100;
  const widthPercent = ((toYear - fromYear) / rangeSpan) * 100;
  const halfColPercent = 50 / Math.max(1, yearsList.length);
  const putMinOnTop = fromYear === toYear && toYear > minYear + rangeSpan / 2;

  const spanText = fromYear === toYear
    ? (lang === 'en' ? '1 yr' : '1 rok')
    : (lang === 'en' ? `${selectedSpanCount} yrs` : `${selectedSpanCount} lat`);

  return (
    <div className="bg-theme-bg1 border border-theme-border p-3 sm:p-4 font-mono select-none">
      {/* 1. Header Toolbar with Title, Unified Span + Range Readout and Reset */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-theme-border">
        <div className="flex items-center gap-2">
          <div className="p-1.5 bg-theme-bg2 border border-theme-border text-theme-accent">
            <Calendar size={13} />
          </div>
          <div className="flex flex-wrap items-baseline gap-2">
            <span className="text-xs font-bold uppercase text-[var(--text)] tracking-wide">
              {lang === 'en' ? 'Created Year Filter' : 'Filtr Rocznika Projektu'}
            </span>
            <span className="text-[11px] text-[var(--text-dim)] font-normal hidden sm:inline">
              {lang === 'en' ? 'Click year or drag range' : 'Kliknij rok lub przeciągnij zakres'}
            </span>
          </div>
        </div>

        {/* Combined Span + Range + Repo Count Readout & Reset */}
        <div className="flex items-center gap-2">
          <div className={`h-7 px-2.5 text-[11px] sm:text-xs font-semibold border transition-colors flex items-center gap-1.5 tabular-nums ${
            !isFullRange
              ? 'bg-theme-accent/[0.08] border-theme-accent text-theme-accent'
              : 'bg-theme-bg2 border-theme-border text-[var(--text)]'
          }`}>
            <span>{fromYear === toYear ? fromYear : `${fromYear} – ${toYear}`}</span>
            <span className="opacity-50" aria-hidden="true">·</span>
            <span className={!isFullRange ? 'text-theme-accent' : 'text-[var(--text-dim)]'}>{spanText}</span>
            <span className="opacity-50" aria-hidden="true">·</span>
            <span className={!isFullRange ? 'text-theme-accent' : 'text-[var(--text-dim)]'}>
              {totalFilteredCount} {lang === 'en' ? 'repos' : 'repo'}
            </span>
          </div>

          {!isFullRange && (
            <button
              type="button"
              id="reset_year_filter_btn"
              onClick={handleReset}
              className="h-7 px-2.5 text-[11px] uppercase font-bold text-theme-accent hover:text-white bg-theme-bg2 hover:bg-theme-bg3 border border-theme-accent/60 flex items-center gap-1 cursor-pointer transition-colors"
              title={lang === 'en' ? 'Reset year range' : 'Zresetuj zakres lat'}
            >
              <RotateCcw size={11} />
              <span>{lang === 'en' ? 'Reset' : 'Wyczyść'}</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. Integrated Histogram + Range Slider + Year Labels */}
      <div className="mt-3 bg-theme-bg0/70 border border-theme-border p-2.5 sm:p-3">
        {/* Bars Row */}
        <div className="grid grid-flow-col auto-cols-fr gap-1.5 sm:gap-2 items-end h-[88px] pt-2">
          {yearsList.map(year => {
            const count = yearDistribution[year] || 0;
            const inRange = year >= fromYear && year <= toYear;
            const isZero = count === 0;
            const heightPercent = !isZero && maxYearCount > 0
              ? Math.max(18, Math.round((count / maxYearCount) * 100))
              : 0;

            return (
              <button
                key={year}
                type="button"
                id={`year_histogram_bar_${year}`}
                onClick={() => {
                  if (fromYear === year && toYear === year) {
                    onChange([minYear, maxYear]);
                  } else {
                    onChange([year, year]);
                  }
                }}
                className={`group flex flex-col items-center justify-end h-full cursor-pointer relative transition-opacity duration-150 ${
                  inRange ? 'opacity-100' : 'opacity-30 hover:opacity-75'
                }`}
                title={`${year}: ${count} ${lang === 'en' ? 'repositories' : 'repozytoriów'}`}
              >
                {/* Count above bar (>= 11px, bright on notable counts) */}
                <span className={`text-[11px] sm:text-xs font-semibold mb-1 tabular-nums leading-none transition-colors ${
                  isZero
                    ? 'text-[var(--text-dim)]/80'
                    : inRange
                      ? (count === maxYearCount ? 'text-[var(--text)] font-bold' : 'text-[var(--text)]')
                      : 'text-[var(--text-dim)] group-hover:text-white'
                }`}>
                  {count}
                </span>

                {/* Vertical Bar (2px navy baseline for 0, sky-400 for > 0) */}
                {isZero ? (
                  <div className="w-full max-w-[34px] h-[2px] bg-theme-border group-hover:bg-theme-border-strong transition-colors" />
                ) : (
                  <div
                    style={{ height: `${heightPercent}%` }}
                    className="w-full max-w-[34px] bg-theme-accent/90 group-hover:bg-[#60a5fa] transition-all duration-150"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Integrated Slider Directly Beneath Bars (thumbs aligned to bar column centers) */}
        <div
          className="relative flex items-center h-6 mt-1.5"
          style={{
            marginLeft: `calc(${halfColPercent}% - 8px)`,
            marginRight: `calc(${halfColPercent}% - 8px)`
          }}
        >
          {/* Base 4px Track */}
          <div className="absolute left-[8px] right-[8px] h-1 bg-theme-border rounded-full pointer-events-none">
            {/* Active Highlighted Range Fill */}
            <div
              className="absolute top-0 bottom-0 bg-gradient-to-r from-[#2563eb] to-theme-accent rounded-full transition-all duration-150"
              style={{
                left: `${leftPercent}%`,
                width: `${widthPercent}%`
              }}
            />
          </div>

          {/* Min Input Slider */}
          <input
            type="range"
            id="created_year_min_slider"
            min={minYear}
            max={maxYear}
            step={1}
            value={fromYear}
            onChange={handleMinSliderChange}
            aria-label={lang === 'en' ? 'Minimum creation year' : 'Minimalny rok utworzenia'}
            style={{ zIndex: putMinOnTop ? 35 : 20 }}
            className="range-slider-thumb absolute inset-0 w-full h-6 appearance-none bg-transparent cursor-pointer"
          />

          {/* Max Input Slider */}
          <input
            type="range"
            id="created_year_max_slider"
            min={minYear}
            max={maxYear}
            step={1}
            value={toYear}
            onChange={handleMaxSliderChange}
            aria-label={lang === 'en' ? 'Maximum creation year' : 'Maksymalny rok utworzenia'}
            style={{ zIndex: 30 }}
            className="range-slider-thumb absolute inset-0 w-full h-6 appearance-none bg-transparent cursor-pointer"
          />
        </div>

        {/* Year Labels Row Aligned Directly Under Slider & Bars */}
        <div className="grid grid-flow-col auto-cols-fr gap-1.5 sm:gap-2 pt-0.5">
          {yearsList.map(year => {
            const inRange = year >= fromYear && year <= toYear;
            return (
              <button
                key={year}
                type="button"
                onClick={() => {
                  if (fromYear === year && toYear === year) {
                    onChange([minYear, maxYear]);
                  } else {
                    onChange([year, year]);
                  }
                }}
                className={`text-[11px] sm:text-xs font-medium tracking-tight tabular-nums text-center py-0.5 cursor-pointer transition-all ${
                  inRange ? 'text-[var(--text)] font-semibold' : 'text-[var(--text-dim)] opacity-35 hover:opacity-85'
                }`}
              >
                {year}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Precision From / To Selectors (min 32px height) */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5">
        <div className="flex items-center gap-2">
          <label htmlFor="year_from_select" className="text-[11px] text-[var(--text-dim)] uppercase font-semibold">
            {lang === 'en' ? 'From' : 'Od'}
          </label>
          <select
            id="year_from_select"
            value={fromYear}
            onChange={(e) => {
              const val = parseInt(e.target.value, 10);
              onChange([Math.min(val, toYear), toYear]);
            }}
            className="h-8 min-w-[76px] px-2.5 bg-theme-bg2 border border-theme-border focus:border-theme-accent focus:outline-none text-xs font-mono font-semibold text-[var(--text)] cursor-pointer tabular-nums"
          >
            {yearsList.filter(y => y <= toYear).map(y => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="year_to_select" className="text-[11px] text-[var(--text-dim)] uppercase font-semibold">
            {lang === 'en' ? 'To' : 'Do'}
          </label>
          <select
            id="year_to_select"
            value={toYear}
            onChange={(e) => {
              const val = parseInt(e.target.value, 10);
              onChange([fromYear, Math.max(val, fromYear)]);
            }}
            className="h-8 min-w-[76px] px-2.5 bg-theme-bg2 border border-theme-border focus:border-theme-accent focus:outline-none text-xs font-mono font-semibold text-[var(--text)] cursor-pointer tabular-nums"
          >
            {yearsList.filter(y => y >= fromYear).map(y => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        </div>
      </div>

      {/* 4. Quick Preset Filter Buttons (Unified Sky-400 Active + Linear Icons) */}
      <div className="pt-2.5 mt-2.5 border-t border-theme-border flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] text-[var(--text-dim)] uppercase font-mono mr-1">
          {lang === 'en' ? 'Presets:' : 'Skróty:'}
        </span>
        {presets.map(p => {
          const isPresetActive = fromYear === p.range[0] && toYear === p.range[1];
          const IconComponent = p.icon;
          return (
            <button
              key={p.id}
              type="button"
              id={`year_preset_${p.id}`}
              onClick={() => onChange(p.range)}
              className={`h-[30px] sm:h-8 px-3 inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold uppercase tracking-[0.06em] transition-colors cursor-pointer border whitespace-nowrap ${
                isPresetActive
                  ? 'text-theme-accent border-theme-accent bg-theme-accent/[0.08]'
                  : 'text-[var(--text-dim)] border-theme-border bg-transparent hover:text-[var(--text)] hover:border-theme-border-strong hover:bg-theme-bg2/60'
              }`}
            >
              <IconComponent size={12} className="shrink-0" />
              <span>{lang === 'en' ? p.labelEn : p.labelPl}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
