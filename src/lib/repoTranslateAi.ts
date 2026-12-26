/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Repository } from '../types';
import {
  getCachedRepoTranslation,
  isLikelyEnglishText,
  needsPolishTranslation,
  saveCachedRepoTranslations,
} from './repoTranslate';

/**
 * Calls the backend AI translation route to upgrade rule-based translations for newly discovered repos.
 * Split into its own module so App.tsx can dynamically import it without causing an ineffective
 * dynamic import warning against statically imported synchronous helpers in repoTranslate.ts.
 */
export async function translateReposBatchViaAi(
  repos: Repository[],
  hasBackend: boolean,
  signal?: AbortSignal
): Promise<Record<string, string>> {
  if (!repos || repos.length === 0) return {};

  const candidates = repos.filter((repo) => {
    const cleanEn = (repo.desc || '').trim();
    if (!cleanEn) return false;
    const cached = getCachedRepoTranslation(repo.name, cleanEn);
    if (cached && cached.sourceTag === 'ai') return false;
    return (
      isLikelyEnglishText(cleanEn) &&
      (needsPolishTranslation(cleanEn, repo.descPl) || cached?.sourceTag === 'rules')
    );
  });

  if (candidates.length === 0) return {};

  const {
    getLocalAIBaseUrl,
    getLocalAIKey,
    getLocalAIModel,
    getLocalAIProvider,
  } = await import('./apiKeyStorage');
  const localKey = getLocalAIKey();
  const localProvider = getLocalAIProvider();
  const localModel = getLocalAIModel();
  const localBaseUrl = getLocalAIBaseUrl();

  if (!hasBackend && !localKey) {
    return {};
  }

  const batch = candidates.slice(0, 20).map((r) => ({
    name: r.name,
    desc: r.desc.trim(),
    lang: r.lang || '',
    cat: Array.isArray(r.cat) ? r.cat.join(', ') : '',
  }));

  try {
    const res = await fetch('/api/ai/translate-repos', {
      method: 'POST',
      signal,
      headers: {
        'Content-Type': 'application/json',
        ...(localKey ? { 'x-ai-api-key': localKey, 'x-gemini-api-key': localKey } : {}),
        ...(localProvider && localProvider !== 'unknown' ? { 'x-ai-provider': localProvider } : {}),
        ...(localModel ? { 'x-ai-model': localModel } : {}),
        ...(localBaseUrl ? { 'x-ai-base-url': localBaseUrl } : {}),
      },
      body: JSON.stringify({ items: batch }),
    });

    if (!res.ok) return {};
    const data = await res.json();
    const list = Array.isArray(data?.translations) ? data.translations : [];
    const resultMap: Record<string, string> = {};
    const toCache: Array<{ name: string; source: string; descPl: string; sourceTag: 'ai' }> = [];

    for (const item of list) {
      const name = String(item?.name || '').trim();
      const descPl = String(item?.descPl || '').trim();
      if (!name || !descPl || isLikelyEnglishText(descPl)) continue;
      const matched = batch.find((b) => b.name.toLowerCase() === name.toLowerCase());
      if (!matched) continue;
      resultMap[matched.name.toLowerCase()] = descPl;
      toCache.push({
        name: matched.name,
        source: matched.desc,
        descPl,
        sourceTag: 'ai',
      });
    }

    if (toCache.length > 0) {
      saveCachedRepoTranslations(toCache);
    }

    return resultMap;
  } catch {
    return {};
  }
}
