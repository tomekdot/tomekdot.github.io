/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Repository } from '../types';
import {
  getLocalAIBaseUrl,
  getLocalAIKey,
  getLocalAIModel,
  getLocalAIProvider,
} from './apiKeyStorage';

const REPO_PL_CACHE_STORAGE_KEY = 'tomekdot_repo_pl_cache_v1';

export interface CachedRepoTranslation {
  source: string;
  descPl: string;
  sourceTag: 'ai' | 'rules';
  updatedAt: number;
}

type TranslationCacheMap = Record<string, CachedRepoTranslation>;

let inMemoryCache: TranslationCacheMap | null = null;

function readCacheMap(): TranslationCacheMap {
  if (inMemoryCache) return inMemoryCache;
  if (typeof window === 'undefined') {
    inMemoryCache = {};
    return inMemoryCache;
  }
  try {
    const raw = window.localStorage.getItem(REPO_PL_CACHE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        inMemoryCache = parsed as TranslationCacheMap;
        return inMemoryCache;
      }
    }
  } catch {
    // Ignore storage access errors
  }
  inMemoryCache = {};
  return inMemoryCache;
}

function writeCacheMap(map: TranslationCacheMap): void {
  inMemoryCache = map;
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(REPO_PL_CACHE_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota issues safely
  }
}

export function getCachedRepoTranslation(repoName: string, sourceDesc: string): CachedRepoTranslation | null {
  const key = repoName.trim().toLowerCase();
  const cleanSource = sourceDesc.trim();
  if (!key || !cleanSource) return null;
  const map = readCacheMap();
  const hit = map[key];
  if (!hit || hit.source !== cleanSource || !hit.descPl?.trim()) return null;
  if (isLikelyEnglishText(hit.descPl)) return null;
  return hit;
}

export function saveCachedRepoTranslations(
  entries: Array<{ name: string; source: string; descPl: string; sourceTag: 'ai' | 'rules' }>
): void {
  if (entries.length === 0) return;
  const map = { ...readCacheMap() };
  const now = Date.now();
  let changed = false;

  for (const entry of entries) {
    const key = entry.name.trim().toLowerCase();
    const source = entry.source.trim();
    const descPl = entry.descPl.trim();
    if (!key || !source || !descPl) continue;
    const prev = map[key];
    // Do not overwrite an AI translation with a rule-based one for the exact same source text
    if (prev && prev.source === source && prev.sourceTag === 'ai' && entry.sourceTag === 'rules') {
      continue;
    }
    map[key] = {
      source,
      descPl,
      sourceTag: entry.sourceTag,
      updatedAt: now,
    };
    changed = true;
  }

  if (changed) {
    writeCacheMap(map);
  }
}

const POLISH_DIACRITICS_RE = /[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/;
const STRONG_POLISH_WORDS_RE =
  /\b(wtyczka|projekt|aplikacja|narzędzie|narzedzie|system|ćwiczenia|cwiczenia|generator|przegląd|przeglad|gry|zarządzania|zarzadzania|śledzenia|sledzenia|zadań|zadan|pracy|oparty|stworzony|stworzona|automatyczny|kalendarz|odznaki|nagrody|dla|oraz|przez|strona|profilowa|wykresy|analiza|danych|laboratoria|przedmiot)\b/i;

const ENGLISH_SIGNAL_WORDS_RE =
  /\b(the|a|an|for|with|and|from|project|plugin|extension|exercises|course|advent|badges|bounties|checkpoint|checkpoints|generates|playable|tracker|recommendation|weighted|dataset|dashboard|sidebar|automated|custom|multi-agent|pipeline|files|personal|analysis|visualization|comparison|processing|scripts|page|tool|tools|app|application|system|assistant|moderator|moderation|management|live|filtering|stars|forks|last|push|repos|repositories)\b/gi;

/**
 * Returns true if the text is clearly written in English rather than Polish.
 */
export function isLikelyEnglishText(text?: string | null): boolean {
  const clean = (text || '').trim();
  if (!clean) return false;
  if (POLISH_DIACRITICS_RE.test(clean)) return false;

  const polishHits = clean.match(STRONG_POLISH_WORDS_RE);
  if (polishHits && polishHits.length > 0) {
    // Exception: mixed strings like "system" appear in both languages; verify English density
    const enMatches = clean.match(ENGLISH_SIGNAL_WORDS_RE) || [];
    if (enMatches.length >= 3 && !/\b(dla|oraz|przez|wtyczka|aplikacja|narzedzie)\b/i.test(clean)) {
      return true;
    }
    return false;
  }

  const enMatches = clean.match(ENGLISH_SIGNAL_WORDS_RE) || [];
  if (enMatches.length >= 2) return true;
  if (enMatches.length === 1 && /\b(page|plugin|exercises|advent|bounties|badges|tracker|project)\b/i.test(clean)) {
    return true;
  }
  return false;
}

/**
 * Returns true when a repository needs automatic Polish translation.
 */
export function needsPolishTranslation(desc?: string | null, descPl?: string | null): boolean {
  const cleanEn = (desc || '').trim();
  if (!cleanEn) return false;
  const cleanPl = (descPl || '').trim();
  if (!cleanPl) return true;
  if (cleanPl.toLowerCase() === cleanEn.toLowerCase()) return true;
  return isLikelyEnglishText(cleanPl);
}

const PHRASE_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\b(\d+)-day\b/gi, '$1-dniowy'],
  [/\b(\d+)-step\b/gi, '$1-etapowy'],
  [/\b(\d+)-bit\b/gi, '$1-bitowy'],
  [/\bGoal Hunt checkpoint advent\b/gi, 'kalendarz adwentowy Goal Hunt (checkpointy)'],
  [/\bcheckpoint advent\b/gi, 'kalendarz adwentowy z checkpointami'],
  [/\bwith bounties,\s*badges and a\.\.\.$/gi, 'z nagrodami, odznakami i więcej...'],
  [/\bwith bounties,\s*badges and\b/gi, 'z nagrodami, odznakami i'],
  [/\bbounties,\s*badges\b/gi, 'nagrodami, odznakami'],
  [/\bweb application\b/gi, 'aplikacja webowa'],
  [/\bweb app\b/gi, 'aplikacja webowa'],
  [/\bdesktop application\b/gi, 'aplikacja desktopowa'],
  [/\bcommand[- ]line (?:interface|tool|app)\b/gi, 'aplikacja CLI'],
  [/\bCLI app\b/gi, 'aplikacja CLI'],
  [/\bdeveloper tools?\b/gi, 'narzędzia deweloperskie'],
  [/\bdev tools?\b/gi, 'narzędzia deweloperskie'],
  [/\bautonomous agents?\b/gi, 'autonomiczni agenci'],
  [/\bautonomous agent\b/gi, 'autonomiczny agent'],
  [/\bmulti-agent orchestration\b/gi, 'wieloagentowa orkiestracja'],
  [/\bdata visualization app\b/gi, 'aplikacja do wizualizacji danych'],
  [/\bdata visualization\b/gi, 'wizualizacja danych'],
  [/\btelemetry visualization\b/gi, 'wizualizacja telemetrii'],
  [/\bdata processing\b/gi, 'przetwarzanie danych'],
  [/\bdata analysis in\b/gi, 'analiza danych w'],
  [/\bdata analysis\b/gi, 'analiza danych'],
  [/\bmusic recommendation system\b/gi, 'system rekomendacji muzycznych'],
  [/\bcontext-aware\b/gi, 'uwzględniający kontekst'],
  [/\bmusic tracker\b/gi, 'aplikacja do śledzenia muzyki'],
  [/\bmap generator\b/gi, 'generator map'],
  [/\bgenerates playable\b/gi, 'generuje grywalne'],
  [/\breal-?time\b/gi, 'w czasie rzeczywistym'],
  [/\bin-game overlay\b/gi, 'nakładka w grze'],
  [/\bin-game\b/gi, 'w grze'],
  [/\bsidebar tab\b/gi, 'zakładka w panelu bocznym'],
  [/\blive filtering\b/gi, 'filtrowanie na żywo'],
  [/\blast push\b/gi, 'ostatni push'],
  [/\bcourse labs and projects\b/gi, 'laboratoria i projekty z przedmiotu'],
  [/\bcourse exercises\b/gi, 'ćwiczenia z kursu'],
  [/\blab exercises\b/gi, 'ćwiczenia laboratoryjne'],
  [/\bprogramming course\b/gi, 'kurs programowania'],
  [/\bprogramming project\b/gi, 'projekt programistyczny'],
  [/\bfullstack\b/gi, 'fullstack'],
  [/\bopen[- ]source\b/gi, 'open-source'],
  [/\bbuilt with\b/gi, 'zbudowany w'],
  [/\bpowered by\b/gi, 'oparty na'],
  [/\bdesigned for\b/gi, 'zaprojektowany dla'],
  [/\bcreated for\b/gi, 'stworzony dla'],
  [/\bintegrated with\b/gi, 'zintegrowany z'],
  [/\bREADME\.md page\b/gi, 'Strona profilowa README.md'],
  [/\bfor ManiaPlanet 4\b/gi, 'dla ManiaPlanet 4'],
  [/\bfor ManiaPlanet\b/gi, 'dla ManiaPlanet'],
  [/\bfor TrackMania\b/gi, 'dla gry TrackMania'],
  [/\bfor Trackmania\b/gi, 'dla gry Trackmania'],
  [/\bfor Openplanet\b/gi, 'dla Openplanet'],
  [/\bfor PyPlanet\b/gi, 'dla PyPlanet'],
  [/\band a\.\.\.$/gi, 'i więcej...'],
];

const WORD_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\bplugin\b/gi, 'wtyczka'],
  [/\bplugins\b/gi, 'wtyczki'],
  [/\bextension\b/gi, 'rozszerzenie'],
  [/\bextensions\b/gi, 'rozszerzenia'],
  [/\badvent\b/gi, 'kalendarz adwentowy'],
  [/\bbounties\b/gi, 'nagrody'],
  [/\bbadges\b/gi, 'odznaki'],
  [/\bcheckpoint\b/gi, 'checkpoint'],
  [/\bcheckpoints\b/gi, 'checkpointy'],
  [/\bleaderboard\b/gi, 'tabela wyników'],
  [/\bachievements\b/gi, 'osiągnięcia'],
  [/\brewards\b/gi, 'nagrody'],
  [/\bchallenges\b/gi, 'wyzwania'],
  [/\bmissions\b/gi, 'misje'],
  [/\bquests\b/gi, 'zadania'],
  [/\bnotifications\b/gi, 'powiadomienia'],
  [/\bsettings\b/gi, 'ustawienia'],
  [/\bpersonal\b/gi, 'osobisty'],
  [/\bproject\b/gi, 'projekt'],
  [/\bprojects\b/gi, 'projekty'],
  [/\bexercises\b/gi, 'ćwiczenia'],
  [/\bcourse\b/gi, 'kurs'],
  [/\bscripts\b/gi, 'skrypty'],
  [/\btelemetry\b/gi, 'telemetria'],
  [/\bmanagement\b/gi, 'zarządzanie'],
  [/\bcustom\b/gi, 'własny'],
  [/\bvisualization\b/gi, 'wizualizacja'],
  [/\bcomparison\b/gi, 'porównanie'],
  [/\bdataset\b/gi, 'zbiór danych'],
  [/\balgorithm\b/gi, 'algorytm'],
  [/\bweighted engine\b/gi, 'silnik ważony'],
  [/\bengine\b/gi, 'silnik'],
  [/\bdashboard\b/gi, 'panel'],
  [/\bsidebar\b/gi, 'pasek boczny'],
  [/\btimer\b/gi, 'licznik czasu'],
  [/\btracker\b/gi, 'system śledzenia'],
  [/\bautomation\b/gi, 'automatyzacja'],
  [/\bautomated\b/gi, 'automatyczny'],
  [/\bmoderation\b/gi, 'moderacja'],
  [/\bassistant\b/gi, 'asystent'],
  [/\bfiles\b/gi, 'pliki'],
  [/\bcharts from\b/gi, 'wykresy z'],
  [/\bcharts\b/gi, 'wykresy'],
  [/\bfor\b/gi, 'dla'],
  [/\bwith\b/gi, 'z'],
  [/\band\b/gi, 'i'],
  [/\bfrom\b/gi, 'z'],
  [/\bat KUL\b/g, 'na KUL'],
  [/\bat\b/gi, 'w'],
  [/\busing\b/gi, 'wykorzystujący'],
  [/\bfeaturing\b/gi, 'oferujący'],
  [/\bincluding\b/gi, 'w tym'],
];

/**
 * Synchronous, zero-latency rule-based English -> Polish translator for GitHub repository descriptions.
 * Ensures any newly synced or dynamically loaded repository renders in Polish immediately.
 */
export function translateRepoDescInstantPl(rawDesc: string, repoName?: string): string {
  const clean = (rawDesc || '').trim();
  if (!clean) return '';
  if (!isLikelyEnglishText(clean)) return clean;

  // 1. Specific exact / structured templates for crisp natural Polish
  if (/^README\.md page$/i.test(clean)) {
    return 'Strona profilowa README.md na GitHub.';
  }

  const kulGradleMatch = clean.match(
    /^(Gradle\/Java|Gradle Kotlin DSL|Java\/Maven|Gradle|Java)\s+project\s+for\s+(.+?)\s+course\s+at\s+KUL,\s*(\d{4})\.?\s*(.*)$/i
  );
  if (kulGradleMatch) {
    const [, stack, course, year, rest] = kulGradleMatch;
    const extra = rest ? ` ${translateRepoDescInstantPl(rest, repoName)}` : '';
    const localizedCourse = /programming project ii/i.test(course)
      ? 'Projekt Programistyczny II'
      : course;
    return `Projekt ${stack} na przedmiot ${localizedCourse} na KUL (${year}).${extra}`.trim();
  }

  const kulSimpleMatch = clean.match(
    /^(Gradle\/Java)\s+project\s+for\s+Programming Project II\s+at\s+KUL,\s*(\d{4})\.?$/i
  );
  if (kulSimpleMatch) {
    return `Projekt ${kulSimpleMatch[1]} na przedmiot Projekt Programistyczny II na KUL (${kulSimpleMatch[2]}).`;
  }

  const kulPythonMatch = clean.match(/^Python programming course exercises at KUL,\s*(\d{4})\.?$/i);
  if (kulPythonMatch) {
    return `Ćwiczenia z kursu programowania w Pythonie na KUL (${kulPythonMatch[1]}).`;
  }

  const kulRMatch = clean.match(
    /^Data Analysis in R\s*[—–-]\s*KUL\s*(\d{4})\s*course labs and projects\.?\s*(.*)$/i
  );
  if (kulRMatch) {
    const [, year, rest] = kulRMatch;
    const translatedRest = rest
      ? rest
          .replace(/R scripts, data processing, visualization, and Python vs R ML comparison\.?/i,
            'Skrypty R, przetwarzanie danych, wizualizacja oraz porównanie ML w Pythonie i R.')
      : '';
    return `Analiza danych w języku R — laboratoria i projekty na KUL (${year}).${translatedRest ? ` ${translatedRest}` : ''}`;
  }

  if (/^Personal TrackMania map generator\.\s*Generates playable \.Map\.gbx files\.?$/i.test(clean)) {
    return 'Osobisty generator map do TrackManii. Generuje grywalne pliki .Map.gbx.';
  }

  if (/^Context-Aware Music Recommendation System\s*[—–-]\s*RYM dataset,\s*Apriori algorithm,\s*weighted engine\.?$/i.test(clean)) {
    return 'Kontekstowy system rekomendacji muzycznych — zbiór danych RYM, algorytm Apriori, silnik ważony.';
  }

  const djangoMatch = clean.match(/^Django-based music tracker web application\s*[—–-]\s*(.+)$/i);
  if (djangoMatch) {
    return `Aplikacja webowa do śledzenia muzyki stworzona w Django — ${djangoMatch[1].trim()}`;
  }

  const goalAdventMatch = clean.match(
    /^GoalAdvent\s*(\d{4})?\s*[-–—]\s*(\d+)-day Goal Hunt checkpoint advent for ManiaPlanet 4 \(Openplanet\)(?:,\s*with\s+(.+))?$/i
  );
  if (goalAdventMatch) {
    const [, yr = '', days, tail = ''] = goalAdventMatch;
    let translatedTail = '';
    if (tail) {
      let t = tail.trim();
      for (const [pattern, rep] of PHRASE_REPLACEMENTS) {
        t = t.replace(pattern, rep);
      }
      for (const [pattern, rep] of WORD_REPLACEMENTS) {
        t = t.replace(pattern, rep);
      }
      translatedTail = `, z ${t.replace(/^z\s+/i, '')}`;
    }
    return `GoalAdvent${yr ? ` ${yr}` : ''} — ${days}-dniowy kalendarz adwentowy Goal Hunt (checkpointy) dla ManiaPlanet 4 (Openplanet)${translatedTail}`.trim();
  }

  // 2. General phrase + word translation fallback for any future/arbitrary repository
  let out = clean.replace(/^(A|An|The)\s+/i, '');

  for (const [pattern, replacement] of PHRASE_REPLACEMENTS) {
    out = out.replace(pattern, replacement);
  }
  for (const [pattern, replacement] of WORD_REPLACEMENTS) {
    out = out.replace(pattern, replacement);
  }

  // Tidy whitespace and truncated tails
  out = out
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/\bz\s+z\b/gi, 'z')
    .trim();

  if (out.length > 0 && /^[a-ząćęłńóśźż]/.test(out)) {
    out = out.charAt(0).toUpperCase() + out.slice(1);
  }

  return out || clean;
}

/**
 * Resolves the Polish description for any repository synchronously using cache -> existing PL -> instant translation.
 */
export function resolveRepoPolishDesc(repo: Pick<Repository, 'name' | 'desc' | 'descPl'>): string {
  const cleanEn = (repo.desc || '').trim();
  const cleanPl = (repo.descPl || '').trim();

  if (cleanEn) {
    const cached = getCachedRepoTranslation(repo.name, cleanEn);
    if (cached?.descPl) {
      return cached.descPl;
    }
  }

  if (cleanPl && !needsPolishTranslation(cleanEn, cleanPl)) {
    return cleanPl;
  }

  if (!cleanEn) return cleanPl;

  const translated = translateRepoDescInstantPl(cleanEn, repo.name);
  if (translated && translated !== cleanEn) {
    saveCachedRepoTranslations([
      {
        name: repo.name,
        source: cleanEn,
        descPl: translated,
        sourceTag: 'rules',
      },
    ]);
  }
  return translated || cleanPl || cleanEn;
}

/**
 * Calls the backend AI translation route to upgrade rule-based translations for newly discovered repos.
 * Fails softly (returns empty object) when offline or no AI key is configured so instant translations remain active.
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
    // Upgrade via AI if Polish description is missing/still English OR came from synchronous rule translator
    return (
      isLikelyEnglishText(cleanEn) &&
      (needsPolishTranslation(cleanEn, repo.descPl) || cached?.sourceTag === 'rules')
    );
  });

  if (candidates.length === 0) return {};

  const localKey = getLocalAIKey();
  const localProvider = getLocalAIProvider();
  const localModel = getLocalAIModel();
  const localBaseUrl = getLocalAIBaseUrl();

  // Require either a backend proxy (which may hold server key) or a local browser key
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
