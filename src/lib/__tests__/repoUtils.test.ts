import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  formatCompactRelativeDate,
  formatDisplayDate,
  safeDateYmd,
  safeIsoDate,
  safeRepoYear,
  safeTimeMs,
  sanitizeRepo,
  slugifyHeading,
} from '../repoUtils';

describe('repoUtils', () => {
  it('safely validates and formats ISO, YMD, and display dates', () => {
    assert.equal(safeIsoDate(''), '');
    assert.equal(safeIsoDate('not-a-date'), '');
    assert.equal(safeIsoDate('2026-12-17T10:00:00Z'), '2026-12-17T10:00:00.000Z');
    assert.equal(safeDateYmd('2026-12-17T10:00:00Z'), '2026-12-17');
    assert.equal(safeTimeMs('invalid'), 0);
    assert.ok(safeTimeMs('2026-12-17T00:00:00Z') > 0);
    assert.equal(formatDisplayDate('2026-12-17T10:00:00Z', 'en'), '17 Dec 2026');
    assert.equal(formatDisplayDate('bad-date', 'en'), '');
  });

  it('resolves repository year with safe fallback', () => {
    assert.equal(safeRepoYear({ createdYear: 2025, pushedAt: '2026-01-01T00:00:00Z' }), 2025);
    assert.equal(safeRepoYear({ createdYear: undefined, pushedAt: '2026-06-10T00:00:00Z' }), 2026);
    assert.equal(safeRepoYear({ createdYear: undefined, pushedAt: undefined }, 2024), 2024);
  });

  it('formats compact relative dates accurately', () => {
    const tenMinAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const fiveDaysAgo = new Date(Date.now() - 5 * 86400 * 1000).toISOString();
    assert.equal(formatCompactRelativeDate(tenMinAgo, 'en'), '10m ago');
    assert.equal(formatCompactRelativeDate(fiveDaysAgo, 'en'), '5d ago');
    assert.equal(formatCompactRelativeDate(fiveDaysAgo, 'pl'), '5 dni');
  });

  it('slugifies headings with diacritics and punctuation', () => {
    assert.equal(slugifyHeading('Requirements & Limits!'), 'requirements-limits');
    assert.equal(slugifyHeading('Główne funkcje — API'), 'glowne-funkcje-api');
    assert.equal(slugifyHeading('   '), 'section');
  });

  it('sanitizes malformed repository objects without throwing', () => {
    const repo = sanitizeRepo({
      name: 'demo-repo',
      cat: [],
      stars: Number.NaN,
      pushedAt: 'invalid-date',
    });
    assert.equal(repo.name, 'demo-repo');
    assert.deepEqual(repo.cat, ['other']);
    assert.equal(repo.stars, 0);
    assert.equal(repo.pushedAt, undefined);
    assert.equal(repo.url, 'https://github.com/tomekdot/demo-repo');
  });
});
