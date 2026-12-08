/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo } from 'react';
import { 
  ArrowRight, 
  Workflow, 
  CheckCircle2,
  FileText,
  ShieldCheck,
  Code2,
  GitBranch,
  Terminal,
  Layers,
  Sparkles,
  Info
} from 'lucide-react';
import { Repository } from '../types';
import { CATEGORIES } from '../data';

interface RepoArchitectureUmlProps {
  repo: Repository;
  lang: 'en' | 'pl';
  readmeContent?: string | null;
  isLoadingReadme?: boolean;
}

export interface ReadmeStep {
  title?: string;
  content: string;
}

export interface ReadmePipeline {
  title: string;
  steps: ReadmeStep[];
}

/**
 * Parses inline markdown tokens (**bold**, __bold__, `code`, *italic*, [link](url))
 * and renders formatted React elements. Strips any stray or unmatched double asterisks.
 */
export function renderInlineMarkdown(rawText: string): React.ReactNode {
  if (!rawText) return null;

  // Clean leading bullet markers that might have been preserved
  const text = rawText.replace(/^[-*+]\s+/, '').replace(/^\d+\.\s+/, '').trim();

  // Pattern matching:
  // 1. `inline code`
  // 2. **bold** or __bold__
  // 3. [link text](url)
  // 4. *italic*
  const pattern = /(`[^`]+`|\*\*[^*]+?\*\*|__[^_]+?__|\[[^\]]+\]\(https?:\/\/[^\s)]+\)|\*[^*]+?\*)/g;

  const parts = text.split(pattern);

  return (
    <>
      {parts.map((part, index) => {
        if (!part) return null;

        // Inline code
        if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
          return (
            <code 
              key={index} 
              className="px-1.5 py-0.5 bg-theme-bg1 border border-theme-border font-mono text-[11px] text-[#7dd3fc] rounded-[6px] mx-0.5"
            >
              {part.slice(1, -1)}
            </code>
          );
        }

        // Bold (** or __)
        if (
          (part.startsWith('**') && part.endsWith('**') && part.length >= 4) ||
          (part.startsWith('__') && part.endsWith('__') && part.length >= 4)
        ) {
          const inner = part.slice(2, -2).trim();
          if (!inner) return null;
          return (
            <strong key={index} className="font-bold text-[var(--text)] tracking-wide">
              {inner}
            </strong>
          );
        }

        // Markdown Link: [label](url)
        if (part.startsWith('[') && part.includes('](') && part.endsWith(')')) {
          const match = part.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
          if (match) {
            return (
              <a
                key={index}
                href={match[2]}
                target="_blank"
                rel="noopener noreferrer"
                className="text-theme-accent underline hover:text-white transition-colors font-medium"
              >
                {match[1]}
              </a>
            );
          }
        }

        // Italic: *text*
        if (part.startsWith('*') && part.endsWith('*') && part.length >= 3 && !part.startsWith('**')) {
          const inner = part.slice(1, -1).trim();
          if (!inner) return null;
          return (
            <em key={index} className="italic text-[var(--text-dim)]">
              {inner}
            </em>
          );
        }

        // Clean any stray asterisks e.g. "** " or " **" that didn't match a pair
        const cleanedText = part.replace(/\*\*/g, '');

        return <React.Fragment key={index}>{cleanedText}</React.Fragment>;
      })}
    </>
  );
}

/**
 * Strips leading emojis, symbols, and variation selectors from a markdown heading
 * while keeping alphanumeric text intact (e.g. "## ✨ Features" -> "Features").
 */
function normalizeHeadingText(rawLine: string): string {
  return rawLine
    .replace(/^#{1,6}\s+/, '')
    .replace(/^[\p{Extended_Pictographic}\p{Emoji_Presentation}\uFE0F\u200D\s•·⚙️🛠️🧪🗄️🔄🏁🐛📁❓📝✨🎁📋📦🎨🎮🏆🎖️🖥️💬🌗🚀🗂️⚖️👤📸]+/gu, '')
    .trim();
}

/**
 * Strips leading bullet markers, checkboxes, and decorative emojis for clean step titles.
 */
function cleanBulletBody(raw: string): string {
  return raw
    .replace(/^[-*+]\s+/, '')
    .replace(/^\d+\.\s+/, '')
    .replace(/^\[([ xX])\]\s*/, '')
    .trim();
}

/**
 * Extracts a step title and content from a README bullet or table row.
 * Supports patterns like:
 * - **Full repo list** — paginates up to 500 repos
 * - 🗺️ **Name first**: `#7 Goal Hunt` ...
 * - Title: description
 */
function parseReadmeStep(rawBullet: string): ReadmeStep {
  const bullet = cleanBulletBody(rawBullet);

  // Strip optional leading emoji before bold title, e.g. "🗺️ **Name first**: ..."
  const emojiBoldMatch = bullet.match(/^(?:[\p{Extended_Pictographic}\p{Emoji_Presentation}\uFE0F\u200D]+\s*)?\*\*([^*]+)\*\*[\s:—–-]+(.*)$/u);
  if (emojiBoldMatch && emojiBoldMatch[1] && emojiBoldMatch[2]) {
    return {
      title: emojiBoldMatch[1].replace(/[:—–-]+$/, '').trim(),
      content: emojiBoldMatch[2].trim()
    };
  }

  // Check for inline-code-led colon format: `src/Main.as`: description
  const codeColonMatch = bullet.match(/^`([^`]+)`[\s:—–-]+(.+)$/);
  if (codeColonMatch && codeColonMatch[1] && codeColonMatch[2]) {
    return {
      title: codeColonMatch[1].trim(),
      content: codeColonMatch[2].trim()
    };
  }

  // Check for colon-separated title: Title: Description
  const colonMatch = bullet.match(/^([A-Za-z0-9\s_./-]{3,40}):\s+(.+)$/);
  if (colonMatch && colonMatch[1] && colonMatch[2] && !colonMatch[1].toLowerCase().startsWith('http')) {
    return {
      title: colonMatch[1].trim(),
      content: colonMatch[2].trim()
    };
  }

  return {
    content: bullet
  };
}

interface ParsedSection {
  title: string;
  items: string[];
}

/**
 * Splits README markdown into named sections with multi-line wrapped bullets and 2-column tables preserved.
 * Ignores fenced code blocks cleanly.
 */
function parseReadmeSections(readme: string): ParsedSection[] {
  if (!readme || readme.length < 30) return [];

  const lines = readme.split(/\r?\n/);
  const sections: ParsedSection[] = [];
  let current: ParsedSection | null = null;
  let inCodeBlock = false;
  let activeBullet: string | null = null;

  const flushBullet = () => {
    if (current && activeBullet) {
      const normalized = activeBullet.replace(/\s+/g, ' ').trim();
      if (normalized.length > 4 && normalized.length < 500) {
        current.items.push(normalized);
      }
    }
    activeBullet = null;
  };

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (/^```/.test(trimmed)) {
      flushBullet();
      inCodeBlock = !inCodeBlock;
      continue;
    }
    if (inCodeBlock) continue;

    // Heading (# .. ####)
    if (/^#{1,4}\s+/.test(trimmed)) {
      flushBullet();
      const title = normalizeHeadingText(trimmed);
      current = { title, items: [] };
      sections.push(current);
      continue;
    }

    if (!current) continue;

    // Horizontal rule or blank line ends a wrapped bullet
    if (!trimmed || /^---+$/.test(trimmed)) {
      flushBullet();
      continue;
    }

    // New unordered or ordered bullet item
    if (/^[-*+]\s+/.test(trimmed) || /^\d+\.\s+/.test(trimmed) || /^\*\*(Step\s*\d+|Krok\s*\d+|\d+\.?)\*\*/i.test(trimmed)) {
      flushBullet();
      activeBullet = cleanBulletBody(trimmed);
      continue;
    }

    // Continuation line of an active wrapped bullet (indented or plain wrapped prose)
    if (activeBullet !== null && !trimmed.startsWith('|') && !trimmed.startsWith('>')) {
      activeBullet += ' ' + trimmed;
      continue;
    }

    // Markdown table row (excluding separator rows and header-like column labels)
    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      flushBullet();
      if (/^\|[\s:-]+\|/.test(trimmed)) continue; // separator row |---|---|
      const cells = trimmed
        .slice(1, -1)
        .split('|')
        .map(c => c.trim())
        .filter(Boolean);
      if (cells.length >= 2) {
        const col1 = cells[0].replace(/^\*\*|\*\*$/g, '').trim();
        const col2 = cells.slice(1).join(' — ').trim();
        // Skip header row (e.g. File | Responsibility, What | Points, Mode | Transport)
        if (/^(file|module|component|setting|what|mode|symptom|nazwa|plik|opis|funkcja)$/i.test(col1)) continue;
        if (col1 && col2 && col2.length > 3) {
          current.items.push(`**${col1.replace(/^`|`$/g, '')}** — ${col2}`);
        }
      }
    }
  }

  flushBullet();
  return sections;
}

/**
 * Extracts genuine feature bullets from README.md (for "What Was Implemented // Core Features").
 */
export function extractReadmeFeatures(readme: string): string[] {
  const sections = parseReadmeSections(readme);
  const featureRegex = /^(Features|Key Features|Core Features|Highlights|Summary|What it does|Funkcje|Możliwości|Główne funkcje)/i;
  const matched = sections.find(s => featureRegex.test(s.title) && s.items.length >= 2);
  if (!matched) return [];
  return matched.items
    .slice(0, 8)
    .map(item => item.replace(/^[\p{Extended_Pictographic}\p{Emoji_Presentation}\uFE0F\u200D]+\s*/u, '').trim());
}

/**
 * Parses markdown README content to extract genuine architectural sections, workflows, and execution steps.
 * Supports emoji headings, multi-line bullets, and architecture/source-layout tables.
 */
function extractReadmePipeline(readme: string): ReadmePipeline | null {
  const sections = parseReadmeSections(readme);
  if (sections.length === 0) return null;

  const tierPatterns: RegExp[] = [
    // Tier 1: Architecture, workflows, execution pipelines, source module maps
    /^(Architecture|How it works|Execution|Pipeline|Workflow|System Architecture|Components|Source layout|Project structure|Files of interest|Map detection|Sync modes|Architektura|Jak to działa|Przepływ|Działanie|Moduły|Kroki)/i,
    // Tier 2: Overview / Features / Summary
    /^(Overview|Summary|Features|Key Features|Core Features|Highlights|Funkcje|Przegląd)/i,
    // Tier 3: Setup / Installation / Quick start / Usage
    /^(Quick\s*start|Getting\s*Started|Install|Installation|Setup|Usage|Użycie|Instalacja|Konfiguracja)/i,
  ];

  for (const pattern of tierPatterns) {
    const matched = sections.find(s => pattern.test(s.title) && s.items.length >= 2);
    if (matched) {
      const steps = matched.items.slice(0, 8).map(parseReadmeStep);
      return { title: matched.title || 'README Flow', steps };
    }
  }

  return null;
}

export default function RepoArchitectureUml({ repo, lang, readmeContent, isLoadingReadme = false }: RepoArchitectureUmlProps) {
  // CRITICAL: Private repositories must NEVER display any architecture, flow, or speculative contracts.
  if (repo.isPrivate) {
    return null;
  }

  const readmeData = useMemo(() => {
    return extractReadmePipeline(readmeContent || repo.readme || '');
  }, [readmeContent, repo.readme]);

  const waitingForReadme = isLoadingReadme && !readmeContent && !repo.readme;

  const primaryCategory = repo.cat && repo.cat.length > 0 ? repo.cat[0] : 'other';
  const categorySpec = CATEGORIES[primaryCategory];
  const categoryLabel = categorySpec 
    ? (lang === 'en' ? categorySpec.labelEn : categorySpec.labelPl) 
    : primaryCategory;

  return (
    <div id="repo_architecture_flow_panel" className="space-y-3 font-mono">
      {/* Header bar */}
      <div className="flex flex-wrap items-center justify-between border-b border-theme-border pb-2 gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 flex items-center justify-center rounded-[6px] bg-theme-bg2 border border-theme-border text-[var(--text-dim)] shrink-0">
            <Workflow size={14} />
          </div>
          <div>
            <h4 className="text-xs font-mono font-semibold uppercase tracking-[0.08em] text-[var(--text)] flex items-center gap-1.5">
              <span>
                {readmeData 
                  ? (lang === 'en' ? 'System Execution Flow & Architecture' : 'Przebieg Wykonania & Architektura') 
                  : (lang === 'en' ? 'Technical Specifications & Runtime Scope' : 'Specyfikacja Techniczna & Zakres Wykonawczy')}
              </span>
            </h4>
            <div className="text-xs font-sans text-[var(--text-dim)]">
              {readmeData
                ? (lang === 'en' 
                    ? `Verified operational flow extracted directly from ${readmeData.title}` 
                    : `Zweryfikowany przebieg operacyjny wyodrębniony bezpośrednio z ${readmeData.title}`)
                : waitingForReadme
                  ? (lang === 'en'
                      ? 'Syncing repository documentation...'
                      : 'Synchronizacja dokumentacji repozytorium...')
                  : (lang === 'en' 
                      ? 'Concrete runtime environment and verified repository metadata' 
                      : 'Rzeczywiste środowisko uruchomieniowe i zweryfikowane metadane')}
            </div>
          </div>
        </div>

        {readmeData ? (
          <span className="inline-flex items-center gap-1.5 h-[22px] px-2 rounded-[6px] font-mono text-[11px] font-semibold uppercase text-[var(--text-dim)] bg-transparent border border-theme-border shrink-0">
            <FileText size={11} className="shrink-0" />
            <span>{lang === 'en' ? 'Sourced from README.md' : 'Źródło: README.md'}</span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 h-[22px] px-2 rounded-[6px] font-mono text-[11px] font-semibold uppercase text-[var(--text-dim)] bg-transparent border border-theme-border shrink-0">
            <ShieldCheck size={11} className="shrink-0" />
            <span>{lang === 'en' ? 'Verified Codebase Only' : 'Tylko zweryfikowany kod'}</span>
          </span>
        )}
      </div>

      {/* Case 1: Genuine flow sourced from README.md */}
      {waitingForReadme ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs" aria-busy="true">
          <div className="h-[62px] rounded-[8px] bg-theme-bg2 border border-theme-border" />
          <div className="h-[62px] rounded-[8px] bg-theme-bg2 border border-theme-border" />
          <div className="h-[62px] rounded-[8px] bg-theme-bg2 border border-theme-border" />
          <div className="h-[62px] rounded-[8px] bg-theme-bg2 border border-theme-border" />
        </div>
      ) : readmeData && readmeData.steps.length > 0 ? (
        <div className="space-y-3">
          {/* Top pipeline breadcrumb bar */}
          <div className="p-3 rounded-[8px] bg-theme-bg2 border border-theme-border text-xs text-[var(--text-dim)]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-theme-accent font-bold uppercase text-[11px] tracking-wider shrink-0">
                {lang === 'en' ? 'EXECUTION PIPELINE:' : 'POTOK PRZETWARZANIA:'}
              </span>
              {readmeData.steps.map((step, idx) => (
                <React.Fragment key={idx}>
                  <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text)]">
                    <span className="w-5 h-5 rounded-[6px] bg-theme-bg1 border border-theme-accent/40 text-theme-accent flex items-center justify-center font-bold text-[11px] shrink-0">
                      {idx + 1}
                    </span>
                    <span className="font-semibold text-[var(--text)] truncate max-w-[160px]">
                      {step.title || (lang === 'en' ? `Phase ${idx + 1}` : `Krok ${idx + 1}`)}
                    </span>
                  </span>
                  {idx < readmeData.steps.length - 1 && (
                    <ArrowRight size={12} className="text-[var(--text-dim)] shrink-0" />
                  )}
                </React.Fragment>
              ))}
            </div>
          </div>

          {/* Sequential Steps from README (Full text with rendered markdown) */}
          <div className="space-y-2">
            {readmeData.steps.map((step, idx) => (
              <div 
                key={idx}
                className="p-3 rounded-[8px] bg-theme-bg2 border border-theme-border hover:border-theme-border-strong transition-colors flex items-start gap-3"
              >
                <div className="w-6 h-6 rounded-[6px] bg-theme-bg1 border border-theme-accent/40 text-theme-accent font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                  {idx + 1}
                </div>
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[11px] uppercase font-bold text-theme-accent font-mono shrink-0">
                        {lang === 'en' ? `Step ${idx + 1}` : `Krok ${idx + 1}`}
                      </span>
                      {step.title && (
                        <>
                          <span className="text-[var(--text-dim)]/85 text-xs">/</span>
                          <span className="text-xs font-bold text-[var(--text)] font-mono truncate">
                            {step.title}
                          </span>
                        </>
                      )}
                    </div>
                    <span className="text-[11px] text-[var(--text-dim)] font-mono flex items-center gap-1 shrink-0">
                      <FileText size={11} className="text-[var(--text-dim)] shrink-0" />
                      <span>README // {readmeData.title}</span>
                    </span>
                  </div>
                  <p className="text-xs sm:text-[13px] text-[var(--text)] font-sans leading-relaxed break-words">
                    {renderInlineMarkdown(step.content)}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* Architecture Guarantee Note */}
          <div className="p-3 rounded-[8px] bg-theme-bg2 border border-theme-border text-xs text-[var(--text-dim)] font-sans flex items-start gap-2">
            <CheckCircle2 size={14} className="text-[#4ade80] shrink-0 mt-0.5" />
            <div className="leading-relaxed">
              {lang === 'en' ? (
                <span>
                  Operational pipeline directly reflects the documented technical specifications from the repository's <code className="text-[#7dd3fc] font-mono">README.md</code>.
                </span>
              ) : (
                <span>
                  Przepływ przetwarzania odzwierciedla udokumentowane kroki ze specyfikacji technicznej w pliku <code className="text-[#7dd3fc] font-mono">README.md</code>.
                </span>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Case 2: When no pipeline is documented in README — Minimal, honest, factual specifications only (No hallucinations!) */
        <div className="space-y-3">
          {/* Quiet inline note (no bordered box) */}
          <p className="flex items-start gap-2 py-0.5 text-xs font-sans text-[var(--text-dim)] leading-relaxed">
            <Info size={13} className="text-[var(--text-dim)] shrink-0 mt-0.5" />
            <span>
              {lang === 'en' ? (
                <>
                  Execution pipeline flow is not documented in <code className="font-mono text-[var(--text)]">README.md</code> — showing verified codebase specifications and runtime metadata.
                </>
              ) : (
                <>
                  Przebieg potoku wykonania nie został opisany w <code className="font-mono text-[var(--text)]">README.md</code> — wyświetlane są zweryfikowane parametry środowiska i metadane repozytorium.
                </>
              )}
            </span>
          </p>

          {/* Factual Technical Profile Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            {/* Runtime Language */}
            <div className="p-3 rounded-[8px] bg-theme-bg2 border border-theme-border space-y-1">
              <div className="text-[11px] uppercase font-semibold text-[var(--text-dim)] flex items-center gap-1.5">
                <Code2 size={13} className="text-[var(--text-dim)]" />
                <span>{lang === 'en' ? 'Runtime Language' : 'Język / Środowisko'}</span>
              </div>
              <div className="text-[var(--text)] font-bold font-mono text-xs">
                {repo.lang || (lang === 'en' ? 'Shell / Documentation' : 'Skrypty / Dokumentacja')}
              </div>
            </div>

            {/* Ecosystem & Domain */}
            <div className="p-3 rounded-[8px] bg-theme-bg2 border border-theme-border space-y-1">
              <div className="text-[11px] uppercase font-semibold text-[var(--text-dim)] flex items-center gap-1.5">
                <Layers size={13} className="text-[var(--text-dim)]" />
                <span>{lang === 'en' ? 'Ecosystem / Domain' : 'Ekosystem / Dziedzina'}</span>
              </div>
              <div className="text-[var(--text)] font-bold font-mono text-xs truncate">
                {categoryLabel}
              </div>
            </div>

            {/* Repository Visibility */}
            <div className="p-3 rounded-[8px] bg-theme-bg2 border border-theme-border space-y-1">
              <div className="text-[11px] uppercase font-semibold text-[var(--text-dim)] flex items-center gap-1.5">
                <ShieldCheck size={13} className="text-[var(--text-dim)]" />
                <span>{lang === 'en' ? 'Visibility & Access' : 'Widoczność & Dostęp'}</span>
              </div>
              <div className="text-[var(--text)] font-bold font-mono text-xs">
                {lang === 'en' ? 'Public Open Source' : 'Publiczny Open Source'}
              </div>
            </div>

            {/* Source Origin & Commits */}
            <div className="p-3 rounded-[8px] bg-theme-bg2 border border-theme-border space-y-1">
              <div className="text-[11px] uppercase font-semibold text-[var(--text-dim)] flex items-center gap-1.5">
                <GitBranch size={13} className={repo.isFork ? 'text-[#93c5fd]' : 'text-[var(--text-dim)]'} />
                <span>{lang === 'en' ? 'Source Integrity' : 'Status Źródła'}</span>
              </div>
              <div className={`font-bold font-mono text-xs ${repo.isFork ? 'text-[#93c5fd]' : 'text-[var(--text)]'}`}>
                {repo.isFork 
                  ? (repo.isContributed 
                      ? (lang === 'en' ? 'Contributed Fork' : 'Współtworzony Fork') 
                      : (lang === 'en' ? 'Upstream Fork' : 'Oryginalny Fork'))
                  : (lang === 'en' ? 'Original Source Code' : 'Oryginalny Kod Źródłowy')}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
