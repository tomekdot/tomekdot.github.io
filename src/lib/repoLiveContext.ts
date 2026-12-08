/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Repository } from '../types';
import { buildGithubHeaders, getStoredGithubToken } from './githubAuth';

export interface LiveRepoFileSnippet {
  path: string;
  content: string;
}

export interface LiveRepoChatContext {
  owner: string;
  repoName: string;
  branch: string;
  treePaths: string[];
  fetchedFiles: LiveRepoFileSnippet[];
  contextBlock: string;
  sourceLabels: string[];
}

interface CachedTree {
  branch: string;
  paths: string[];
  fetchedAt: number;
}

const TREE_CACHE = new Map<string, CachedTree>();
const FILE_CACHE = new Map<string, { content: string; fetchedAt: number }>();
const CACHE_TTL_MS = 10 * 60 * 1000;

const TEXT_EXTENSIONS = new Set([
  '.md', '.txt', '.as', '.py', '.ts', '.tsx', '.js', '.jsx', '.mjs',
  '.json', '.toml', '.yaml', '.yml', '.ini', '.cfg', '.css', '.html',
  '.sh', '.sql', '.cs', '.cpp', '.h', '.java', '.kt', '.astro',
]);

function isTextFilePath(path: string): boolean {
  const lower = path.toLowerCase();
  const dot = lower.lastIndexOf('.');
  if (dot !== -1) {
    return TEXT_EXTENSIONS.has(lower.slice(dot));
  }
  const base = lower.split('/').pop() || '';
  return base === 'dockerfile' || base === 'makefile' || base === 'license';
}

function resolveOwnerAndName(repo: Repository): { owner: string; name: string; branch: string } {
  const match = repo?.url?.match(/github\.com\/([^/]+)\/([^/]+)/);
  const owner = match ? match[1] : (repo?.forkParent ? repo.forkParent.split('/')[0] : 'tomekdot');
  const rawName = match ? match[2] : (repo?.forkParent ? repo.forkParent.split('/')[1] : repo?.name || '');
  const name = rawName.replace(/\.git$/i, '');
  const branch =
    repo?.defaultBranch ||
    (['tm-green-timer', 'pomodoro-plugin-dev', 'pursuit-maps'].includes(name.toLowerCase())
      ? 'master'
      : name.toLowerCase() === 'tomekdot'
        ? 'dev'
        : 'main');
  return { owner, name, branch };
}

async function fetchRepoTree(
  owner: string,
  name: string,
  preferredBranch: string,
  signal?: AbortSignal
): Promise<{ branch: string; paths: string[] }> {
  const key = `${owner}/${name}`.toLowerCase();
  const cached = TREE_CACHE.get(key);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return { branch: cached.branch, paths: cached.paths };
  }

  const branches = Array.from(new Set([preferredBranch, 'main', 'master', 'dev', 'HEAD']));
  const token = getStoredGithubToken();
  const headers = buildGithubHeaders(token, 'application/vnd.github+json');

  for (const branch of branches) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2200);
      const onOuterAbort = () => controller.abort();
      if (signal) {
        if (signal.aborted) { clearTimeout(timer); return { branch: preferredBranch, paths: [] }; }
        signal.addEventListener('abort', onOuterAbort, { once: true });
      }
      try {
        const res = await fetch(
          `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
          { headers, signal: controller.signal }
        );
        if (!res.ok) continue;
        const json: any = await res.json().catch(() => null);
        if (!json || !Array.isArray(json.tree)) continue;

        const paths: string[] = json.tree
          .filter((entry: any) => entry?.type === 'blob' && typeof entry?.path === 'string')
          .map((entry: any) => String(entry.path));

        TREE_CACHE.set(key, { branch, paths, fetchedAt: Date.now() });
        return { branch, paths };
      } finally {
        clearTimeout(timer);
        if (signal) signal.removeEventListener('abort', onOuterAbort);
      }
    } catch {
      // try next branch
    }
  }

  return { branch: preferredBranch, paths: [] };
}

function selectRelevantFiles(paths: string[], query: string, maxFiles = 4): string[] {
  if (paths.length === 0) return [];
  const textPaths = paths.filter((p) => isTextFilePath(p) && !/^readme\.md$/i.test(p));
  if (textPaths.length === 0) return [];

  const qLower = query.toLowerCase();
  const explicitExtMatches = qLower.match(/\.[a-z0-9]{1,8}\b/g) || [];
  const queryTokens = Array.from(
    new Set(
      qLower
        .split(/[^a-z0-9._-]+/)
        .map((t) => t.trim())
        .filter((t) => t.length >= 2)
    )
  );

  const scored = textPaths.map((filePath) => {
    const lower = filePath.toLowerCase();
    const base = lower.split('/').pop() || lower;
    let score = 0;

    // Direct filename or path mention in query
    if (qLower.includes(base) || qLower.includes(lower)) score += 100;

    // Extension mention (e.g. ".as", ".py", ".md")
    for (const ext of explicitExtMatches) {
      if (lower.endsWith(ext)) score += 40;
    }

    // Token match against path segments
    for (const tok of queryTokens) {
      if (base.includes(tok)) score += 25;
      else if (lower.includes(tok)) score += 12;
    }

    // Always favor key docs & manifest/entry files cleanly
    if (base === 'docs.md' || base === 'info.toml' || base === 'package.json' || base === 'pyproject.toml') {
      score += 18;
    } else if (/^(main|init|__init__|index|app|server|plugin)\./i.test(base)) {
      score += 14;
    } else if (lower.endsWith('.as') || lower.endsWith('.py') || lower.endsWith('.ts')) {
      score += 6;
    } else if (lower.endsWith('.md')) {
      score += 4;
    }

    // Prefer shallower paths when tied
    const depth = filePath.split('/').length;
    score -= depth * 0.5;

    return { path: filePath, score };
  });

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, maxFiles)
    .map((item) => item.path);
}

async function fetchSingleFileContent(
  owner: string,
  name: string,
  branch: string,
  path: string,
  hasGithubToken: boolean,
  signal?: AbortSignal
): Promise<string | null> {
  const cacheKey = `${owner}/${name}@${branch}:${path}`.toLowerCase();
  const cached = FILE_CACHE.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.content;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2200);
  const onOuterAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) { clearTimeout(timer); return null; }
    signal.addEventListener('abort', onOuterAbort, { once: true });
  }

  try {
    const encodedPath = path.split('/').map(encodeURIComponent).join('/');
    const token = getStoredGithubToken();
    const url = hasGithubToken
      ? `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/contents/${encodedPath}?ref=${encodeURIComponent(branch)}`
      : `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/${encodeURIComponent(branch)}/${encodedPath}`;
    const headers = hasGithubToken
      ? buildGithubHeaders(token, 'application/vnd.github.raw')
      : undefined;

    const res = await fetch(url, { headers, signal: controller.signal });
    if (!res.ok) return null;
    const text = await res.text();
    if (!text) return null;

    const trimmed = text.slice(0, 3600);
    FILE_CACHE.set(cacheKey, { content: trimmed, fetchedAt: Date.now() });
    return trimmed;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', onOuterAbort);
  }
}

export async function fetchLiveRepoChatContext(params: {
  repo: Repository;
  query: string;
  signal?: AbortSignal;
}): Promise<LiveRepoChatContext> {
  const { repo, query, signal } = params;
  const { owner, name, branch: preferredBranch } = resolveOwnerAndName(repo);
  const hasToken = Boolean(getStoredGithubToken());

  // Avoid leaking requests for synthetic/unfetchable private repos if no token is present
  if (repo.isPrivate && !hasToken) {
    return {
      owner,
      repoName: name,
      branch: preferredBranch,
      treePaths: [],
      fetchedFiles: [],
      contextBlock: '',
      sourceLabels: [],
    };
  }

  const { branch, paths } = await fetchRepoTree(owner, name, preferredBranch, signal);
  const selectedPaths = selectRelevantFiles(paths, query, 4);

  const fetchedResults = await Promise.all(
    selectedPaths.map(async (p) => {
      const content = await fetchSingleFileContent(owner, name, branch, p, hasToken, signal);
      return content ? { path: p, content } : null;
    })
  );

  const fetchedFiles = fetchedResults.filter((f): f is LiveRepoFileSnippet => Boolean(f));
  const sections: string[] = [];

  if (paths.length > 0) {
    const shownPaths = paths.slice(0, 120);
    sections.push(
      `Live GitHub Repository File Tree (${owner}/${name}@${branch}, ${paths.length} files):\n` +
      shownPaths.map((p) => `- ${p}`).join('\n') +
      (paths.length > shownPaths.length ? `\n... (${paths.length - shownPaths.length} more files)` : '')
    );
  }

  if (fetchedFiles.length > 0) {
    sections.push(
      `Live Fetched Source/Doc Files from ${owner}/${name}@${branch}:\n` +
      fetchedFiles
        .map((f) => `--- FILE: ${f.path} ---\n${f.content}`)
        .join('\n\n')
    );
  }

  const sourceLabels: string[] = [];
  if (paths.length > 0) {
    sourceLabels.push(`GitHub Tree (${paths.length} files)`);
  }
  for (const f of fetchedFiles) {
    sourceLabels.push(f.path.split('/').pop() || f.path);
  }

  return {
    owner,
    repoName: name,
    branch,
    treePaths: paths,
    fetchedFiles,
    contextBlock: sections.join('\n\n'),
    sourceLabels,
  };
}
