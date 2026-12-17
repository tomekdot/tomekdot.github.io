/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Copy, Check, FileCode2 } from 'lucide-react';
import { Repository } from '../types';
import {
  extractReadmeFeatures,
  extractReadmeSpecs,
  extractRepoFiles,
  RepoFileItem,
  stripMarkdownArtefacts,
} from '../lib/repoOverviewExtractors';

export type { RepoFileItem };
export { extractReadmeFeatures, extractReadmeSpecs, extractRepoFiles };

interface RepoArchitectureUmlProps {
  repo: Repository;
  lang: 'en' | 'pl';
  readmeContent?: string | null;
  isLoadingReadme?: boolean;
}

/**
 * Parses inline markdown tokens (**bold**, *italic*, `code`, [label](url)) and renders clean formatted React elements.
 */
export function renderInlineMarkdown(rawText: string): React.ReactNode {
  if (!rawText) return null;
  const cleaned = stripMarkdownArtefacts(rawText, true);
  if (!cleaned) return null;

  const pattern = /(`[^`]+`|\*\*[^*]+?\*\*|__[^_]+?__|\[[^\]]+\]\(https?:\/\/[^\s)]+\)|\*[^*\s][^*]*?\*)/g;
  const parts = cleaned.split(pattern);

  return (
    <>
      {parts.map((part, index) => {
        if (!part) return null;
        if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
          return (
            <code
              key={index}
              className="px-1.5 py-0.5 bg-theme-bg2 font-mono text-[13px] text-[var(--text)] rounded-[4px] mx-0.5"
            >
              {part.slice(1, -1)}
            </code>
          );
        }
        if (
          (part.startsWith('**') && part.endsWith('**') && part.length >= 4) ||
          (part.startsWith('__') && part.endsWith('__') && part.length >= 4)
        ) {
          const inner = part.slice(2, -2).trim();
          if (!inner) return null;
          return (
            <strong key={index} className="font-semibold text-[var(--text)]">
              {inner}
            </strong>
          );
        }
        if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
          const inner = part.slice(1, -1).trim();
          if (!inner) return null;
          return (
            <em key={index} className="italic text-[var(--text)]">
              {inner}
            </em>
          );
        }
        const linkMatch = part.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
        if (linkMatch) {
          return (
            <a
              key={index}
              href={linkMatch[2]}
              target="_blank"
              rel="noopener noreferrer"
              className="text-theme-accent underline underline-offset-2 hover:text-[var(--text)] transition-colors"
            >
              {linkMatch[1]}
            </a>
          );
        }
        return <React.Fragment key={index}>{part.replace(/\*\*/g, '')}</React.Fragment>;
      })}
    </>
  );
}

function renderBreakableFilePath(path: string): React.ReactNode {
  const parts = path.split(/([/._])/);
  return parts.map((part, idx) => {
    if (part === '/' || part === '.' || part === '_') {
      return (
        <React.Fragment key={idx}>
          {part}
          <wbr />
        </React.Fragment>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function formatFilesCountLabel(count: number, lang: 'en' | 'pl'): string {
  if (lang === 'en') {
    return `Architecture — ${count} ${count === 1 ? 'file' : 'files'}`;
  }
  const mod10 = count % 10;
  const mod100 = count % 100;
  const noun =
    count === 1
      ? 'plik'
      : mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)
        ? 'pliki'
        : 'plików';
  return `Architektura — ${count} ${noun}`;
}

export default function RepoArchitectureUml({
  repo,
  lang,
  readmeContent,
  isLoadingReadme = false,
}: RepoArchitectureUmlProps) {
  const panelId = useId();

  // All hooks MUST run unconditionally before any early returns to prevent hooks order crashes
  const files = useMemo(() => {
    if (repo.isPrivate) return [];
    return extractRepoFiles(readmeContent || repo.readme || '');
  }, [repo.isPrivate, readmeContent, repo.readme]);

  const [isExpanded, setIsExpanded] = useState<boolean>(() => {
    const isDesktop = typeof window !== 'undefined' && window.matchMedia?.('(min-width: 900px)').matches;
    return Boolean(isDesktop && files.length > 0 && files.length <= 5);
  });
  const [copiedPath, setCopiedPath] = useState<string | null>(null);
  const userToggledRef = useRef(false);
  const prevRepoKeyRef = useRef<string>(repo.name);

  useEffect(() => {
    if (prevRepoKeyRef.current !== repo.name) {
      prevRepoKeyRef.current = repo.name;
      userToggledRef.current = false;
      setCopiedPath(null);
    }
  }, [repo.name]);

  useEffect(() => {
    if (userToggledRef.current) return;
    const isDesktop = typeof window !== 'undefined' && window.matchMedia?.('(min-width: 900px)').matches;
    setIsExpanded(Boolean(isDesktop && files.length > 0 && files.length <= 5));
  }, [repo.name, files.length]);

  const handleToggle = () => {
    userToggledRef.current = true;
    setIsExpanded((prev) => !prev);
  };

  const handleCopy = (path: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(path).catch(() => {});
    }
    setCopiedPath(path);
    window.setTimeout(() => {
      setCopiedPath((prev) => (prev === path ? null : prev));
    }, 1800);
  };

  if (repo.isPrivate) {
    return null;
  }

  if (isLoadingReadme && !readmeContent && !repo.readme) {
    return (
      <div
        className="border-t border-theme-border pt-4 mt-4 space-y-2.5"
        aria-busy="true"
        aria-label={lang === 'en' ? 'Loading architecture overview' : 'Ładowanie architektury'}
      >
        <div className="skeleton h-6 w-44" />
        <div className="skeleton h-10 w-full" />
      </div>
    );
  }

  if (files.length === 0) {
    return null;
  }

  return (
    <section className="border-t border-theme-border pt-4 mt-4 space-y-2 font-sans">
      <button
        type="button"
        onClick={handleToggle}
        aria-expanded={isExpanded}
        aria-controls={panelId}
        className="w-full min-h-[44px] flex items-center justify-between gap-2 py-1.5 px-1 -mx-1 rounded-[6px] text-left cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent"
      >
        <span className="flex items-center gap-2 min-w-0">
          <FileCode2 size={16} className="text-theme-accent shrink-0" aria-hidden="true" />
          <span className="text-[16px] sm:text-[17px] font-bold text-[var(--text)] group-hover:text-theme-accent transition-colors">
            {formatFilesCountLabel(files.length, lang)}
          </span>
        </span>
        <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--text-dim)] shrink-0">
          <span>{isExpanded ? (lang === 'en' ? 'Collapse' : 'Zwiń') : (lang === 'en' ? 'Expand' : 'Rozwiń')}</span>
          {isExpanded ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
        </span>
      </button>

      {isExpanded && (
        <ul id={panelId} className="divide-y divide-theme-border/60">
          {files.map((file, idx) => {
            const isCopied = copiedPath === file.path;
            return (
              <li key={idx}>
                <button
                  type="button"
                  onClick={() => handleCopy(file.path)}
                  title={lang === 'en' ? 'Copy file path' : 'Kopiuj ścieżkę pliku'}
                  aria-label={
                    isCopied
                      ? (lang === 'en' ? `Copied ${file.path}` : `Skopiowano ${file.path}`)
                      : (lang === 'en' ? `Copy path ${file.path}` : `Kopiuj ścieżkę ${file.path}`)
                  }
                  className="w-full min-h-[44px] py-2.5 px-1.5 -mx-1.5 rounded-[6px] hover:bg-theme-bg2/60 transition-colors flex items-start justify-between gap-3 text-left cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent"
                >
                  <span className="min-w-0 flex-1 space-y-0.5 block">
                    <span className="block font-mono text-[14px] font-medium text-theme-accent break-words leading-snug">
                      {renderBreakableFilePath(file.path)}
                    </span>
                    <span className="block text-[15px] text-[var(--text-dim)] font-sans leading-relaxed break-words">
                      {file.desc}
                    </span>
                  </span>
                  <span className="shrink-0 pt-0.5 text-[12px] font-medium text-[var(--text-dim)] flex items-center gap-1 opacity-75 group-hover:opacity-100 transition-opacity">
                    {isCopied ? (
                      <span className="inline-flex items-center gap-1 text-[#34d399]">
                        <Check size={13} aria-hidden="true" />
                        <span>{lang === 'en' ? 'Copied' : 'Skopiowano'}</span>
                      </span>
                    ) : (
                      <Copy size={13} aria-hidden="true" />
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <span className="sr-only" aria-live="polite">
        {copiedPath ? (lang === 'en' ? `Copied ${copiedPath}` : `Skopiowano ${copiedPath}`) : ''}
      </span>
    </section>
  );
}
