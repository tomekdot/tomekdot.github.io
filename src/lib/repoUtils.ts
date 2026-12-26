/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { CategoryKey, Repository } from '../types';

/**
 * Safely converts an unknown date string into a valid ISO string, or '' if invalid.
 */
export function safeIsoDate(input?: string | null): string {
  if (!input) return '';
  const d = new Date(input);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString();
}

/**
 * Safely extracts YYYY-MM-DD from an unknown date string, or '' if invalid.
 */
export function safeDateYmd(input?: string | null): string {
  const iso = safeIsoDate(input);
  return iso ? iso.split('T')[0] : '';
}

/**
 * Safely parses timestamp in ms from a date string, returning 0 if invalid.
 */
export function safeTimeMs(input?: string | null): number {
  if (!input) return 0;
  const ms = new Date(input).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

/**
 * Safely returns a 4-digit year from a repository's createdYear or pushedAt date.
 */
export function safeRepoYear(repo: Pick<Repository, 'createdYear' | 'pushedAt'>, fallback = 2024): number {
  if (typeof repo.createdYear === 'number' && Number.isFinite(repo.createdYear) && repo.createdYear > 1990) {
    return repo.createdYear;
  }
  if (repo.pushedAt) {
    const d = new Date(repo.pushedAt);
    if (!Number.isNaN(d.getTime())) {
      return d.getFullYear();
    }
  }
  return fallback;
}

/**
 * Formats an ISO date string into a human-friendly relative string (e.g. "4 hr. ago" / "2 dni temu").
 */
export function formatRelativeDate(input?: string | null, lang: 'en' | 'pl' = 'en'): string {
  const iso = safeIsoDate(input);
  if (!iso) return '';
  const date = new Date(iso);
  const diffSec = Math.round((date.getTime() - Date.now()) / 1000);
  const absSec = Math.abs(diffSec);

  const locale =
    lang === 'pl'
      ? 'pl-PL'
      : typeof navigator !== 'undefined' && navigator.language
        ? navigator.language
        : 'en-US';

  try {
    const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'short' });
    if (absSec < 60) return rtf.format(diffSec, 'second');
    const diffMin = Math.round(diffSec / 60);
    if (Math.abs(diffMin) < 60) return rtf.format(diffMin, 'minute');
    const diffHour = Math.round(diffSec / 3600);
    if (Math.abs(diffHour) < 24) return rtf.format(diffHour, 'hour');
    const diffDay = Math.round(diffSec / 86400);
    if (Math.abs(diffDay) < 30) return rtf.format(diffDay, 'day');
    const diffMonth = Math.round(diffDay / 30.4375);
    if (Math.abs(diffMonth) < 12) return rtf.format(diffMonth, 'month');
    const diffYear = Math.round(diffDay / 365.25);
    return rtf.format(diffYear, 'year');
  } catch {
    return iso.split('T')[0];
  }
}

/**
 * Compact relative timestamp for tight mobile header meta rows (e.g. "6d ago" / "6 dni temu").
 */
export function formatCompactRelativeDate(input?: string | null, lang: 'en' | 'pl' = 'en'): string {
  const iso = safeIsoDate(input);
  if (!iso) return '';
  const date = new Date(iso);
  const absSec = Math.max(0, Math.round((Date.now() - date.getTime()) / 1000));
  if (absSec < 60) return lang === 'en' ? 'now' : 'teraz';
  const mins = Math.round(absSec / 60);
  if (mins < 60) return lang === 'en' ? `${mins}m ago` : `${mins} min`;
  const hours = Math.round(absSec / 3600);
  if (hours < 24) return lang === 'en' ? `${hours}h ago` : `${hours} godz.`;
  const days = Math.round(absSec / 86400);
  if (days < 30) return lang === 'en' ? `${days}d ago` : `${days} dni`;
  const months = Math.max(1, Math.round(days / 30.4375));
  if (months < 12) return lang === 'en' ? `${months}mo ago` : `${months} mies.`;
  const years = Math.max(1, Math.round(days / 365.25));
  return lang === 'en' ? `${years}y ago` : `${years} l.`;
}

/**
 * Formats an ISO date string into the user's local date and time (never raw UTC).
 */
export function formatExactLocalDate(input?: string | null, lang: 'en' | 'pl' = 'en'): string {
  const iso = safeIsoDate(input);
  if (!iso) return '';
  const date = new Date(iso);
  const locale =
    lang === 'pl'
      ? 'pl-PL'
      : typeof navigator !== 'undefined' && navigator.language
        ? navigator.language
        : 'en-US';

  try {
    return new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date);
  } catch {
    return date.toLocaleString();
  }
}

/**
 * Formats an ISO or YYYY-MM-DD date string into a clean medium date (e.g. "3 Dec 2026").
 */
export function formatDisplayDate(input?: string | null, lang: 'en' | 'pl' = 'en'): string {
  const iso = safeIsoDate(input);
  if (!iso) return '';
  const date = new Date(iso);
  const locale = lang === 'pl' ? 'pl-PL' : 'en-GB';
  try {
    return new Intl.DateTimeFormat(locale, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(date);
  } catch {
    return iso.split('T')[0];
  }
}

/**
 * Converts heading text into a clean URL-safe anchor slug.
 */
export function slugifyHeading(text: string): string {
  const normalized = text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u0141\u0142]/g, 'l')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
  return normalized || 'section';
}

/**
 * Normalizes a potentially malformed cached Repository object from localStorage or GitHub API.
 */
export function sanitizeRepo(raw: Partial<Repository> & { name?: string }): Repository {
  const safeCat: CategoryKey[] =
    Array.isArray(raw.cat) && raw.cat.length > 0
      ? (raw.cat.filter(Boolean) as CategoryKey[])
      : ['other'];

  const safePushedAt = raw.pushedAt && !Number.isNaN(new Date(raw.pushedAt).getTime())
    ? raw.pushedAt
    : undefined;

  return {
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name : 'unknown-repo',
    desc: typeof raw.desc === 'string' ? raw.desc : '',
    descPl: typeof raw.descPl === 'string' ? raw.descPl : undefined,
    longDescEn: typeof raw.longDescEn === 'string' ? raw.longDescEn : undefined,
    longDescPl: typeof raw.longDescPl === 'string' ? raw.longDescPl : undefined,
    featuresEn: Array.isArray(raw.featuresEn) ? raw.featuresEn : undefined,
    featuresPl: Array.isArray(raw.featuresPl) ? raw.featuresPl : undefined,
    codeSnippet: raw.codeSnippet,
    capabilities: Array.isArray(raw.capabilities) ? raw.capabilities : undefined,
    lang: typeof raw.lang === 'string' ? raw.lang : '',
    cat: safeCat,
    url: typeof raw.url === 'string' && raw.url ? raw.url : `https://github.com/tomekdot/${raw.name || ''}`,
    stars: typeof raw.stars === 'number' && Number.isFinite(raw.stars) ? raw.stars : 0,
    forks: typeof raw.forks === 'number' && Number.isFinite(raw.forks) ? raw.forks : 0,
    commitsCount: typeof raw.commitsCount === 'number' && Number.isFinite(raw.commitsCount) ? raw.commitsCount : 0,
    createdYear: typeof raw.createdYear === 'number' && Number.isFinite(raw.createdYear) ? raw.createdYear : undefined,
    pushedAt: safePushedAt,
    isPrivate: Boolean(raw.isPrivate),
    isFork: Boolean(raw.isFork),
    isContributed: Boolean(raw.isContributed),
    forkParent: typeof raw.forkParent === 'string' ? raw.forkParent : undefined,
    defaultBranch: typeof raw.defaultBranch === 'string' ? raw.defaultBranch : undefined,
    readme: typeof raw.readme === 'string' ? raw.readme : undefined,
  };
}

/**
 * Checks whether an error came from a failed dynamic ES module or chunk load.
 */
function isDynamicImportError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return /dynamically imported module|loading chunk|failed to fetch|importing a module script failed/i.test(msg);
}

/**
 * Wraps React.lazy with automatic retry and loop-guarded page refresh when a dev/deploy chunk hash expires.
 */
export function lazyWithRetry<T extends React.ComponentType<any>>(
  factory: () => Promise<{ default: T }>
): React.LazyExoticComponent<T> {
  return React.lazy(async () => {
    try {
      const mod = await factory();
      if (typeof window !== 'undefined') {
        try {
          window.sessionStorage.removeItem('app_chunk_reload_ts');
        } catch {
          // ignore storage errors
        }
      }
      return mod;
    } catch (firstErr) {
      await new Promise((r) => setTimeout(r, 250));
      try {
        return await factory();
      } catch (secondErr) {
        if (typeof window !== 'undefined' && isDynamicImportError(secondErr)) {
          try {
            const lastReload = Number(window.sessionStorage.getItem('app_chunk_reload_ts') || '0');
            if (!lastReload || Date.now() - lastReload > 10000) {
              window.sessionStorage.setItem('app_chunk_reload_ts', String(Date.now()));
              window.location.reload();
              return new Promise<{ default: T }>(() => {});
            }
          } catch {
            // fall through and surface error to ErrorBoundary
          }
        }
        throw firstErr;
      }
    }
  });
}
