/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { 
  X, 
  Star, 
  ExternalLink, 
  Code, 
  FileText, 
  Copy, 
  Check, 
  Lock, 
  Sparkles, 
  Terminal, 
  RefreshCw, 
  ChevronDown,
  ChevronUp,
  Layers,
  AlertTriangle,
  Camera,
  FolderGit2,
  Minimize2,
  Link2,
  ArrowUp,
  ArrowUpRight,
  FileCode2,
  MoreHorizontal,
  Info,
  ListTree,
} from 'lucide-react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeRaw from 'rehype-raw';
import rehypeSanitize from 'rehype-sanitize';
import { readmeSanitizeSchema } from '../lib/readmeSanitizeSchema';
import { Repository } from '../types';
import { CATEGORIES, getLanguageColor } from '../data';
import RepoArchitectureUml, { renderInlineMarkdown, extractReadmeFeatures, extractReadmeSpecs } from './RepoArchitectureUml';
import { extractReadmeOverview, isBoilerplateText, stripMarkdownArtefacts } from '../lib/repoOverviewExtractors';
import MarqueeText from './MarqueeText';
import ChatPanel, { ChatPromptAction } from './ChatPanel';
import ReadmeContentsPicker from './ReadmeContentsPicker';
import { ChatMessageItem } from './ChatMessageView';
import { MarkdownAlertBlockquote } from './MarkdownAlertBlockquote';
import { safeIsoDate, formatDisplayDate, formatRelativeDate, formatCompactRelativeDate, formatExactLocalDate, slugifyHeading } from '../lib/repoUtils';
import { SavedChatSession } from '../lib/savedChatsStorage';
import { buildGithubHeaders, clearStoredGithubToken, getStoredGithubToken } from '../lib/githubAuth';
import { 
  getMaxOutputTokens,
  getSessionTokensUsed,
  addSessionTokensUsed,
  isSessionQuotaExhausted,
  setSavedQuotaStatus,
  QuotaCheckStatus,
} from '../lib/apiKeyStorage';
import { 
  handleClientSideAiFallback, 
  generateClientSideSummary, 
  localizeQuotaCheckStatus,
  formatAiErrorChatMarkdown,
  streamAiChat,
  StreamAiError,
  classifyWithDecisionModel,
  DecisionRouteResult,
  TokenUsage,
  isGeminiApiKey,
  HAS_BACKEND 
} from '../lib/clientAi';
import { isClaudeRequest } from '../lib/claude';
import { fetchLiveRepoChatContext, LiveRepoChatContext } from '../lib/repoLiveContext';

import { formatGitHubStars } from '../lib/pluralize';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { useAiSettings } from '../hooks/useAiSettings';
import { useVisualViewportSheet } from '../hooks/useVisualViewportSheet';
import { useDocumentScrollModal, resetModalScrollTop } from '../hooks/useDocumentScrollModal';

const LANG_ACRONYMS: Record<string, string> = {
  'JavaScript': 'JS',
  'TypeScript': 'TS',
  'Python': 'PY',
  'AngelScript': 'AS',
  'C++': 'C++',
  'C#': 'C#',
  'Shell': 'SH',
  'Bash': 'SH',
  'HTML': 'HTML',
  'CSS': 'CSS',
  'PHP': 'PHP',
  'Rust': 'RS',
  'Go': 'GO',
  'Ruby': 'RB',
  'Java': 'JAVA',
  'Kotlin': 'KT',
  'Swift': 'SWIFT',
  'Dart': 'DART',
  'Dockerfile': 'DOCKER',
};

function getShortLang(lang?: string): string {
  if (!lang) return '';
  return LANG_ACRONYMS[lang] || lang;
}

/**
 * Splits a repository title cleanly after hyphens, slashes, or underscores using <wbr />
 * so wrapping never splits inside a word and clipboard copy remains unmodified.
 */
function middleTruncateTitle(name: string, maxLen = 38): { text: string; isTruncated: boolean } {
  const longestToken = name
    .split(/[-/_.\s]+/)
    .reduce((max, part) => Math.max(max, part.length), 0);
  if (name.length <= maxLen && longestToken <= 24) {
    return { text: name, isTruncated: false };
  }
  const head = name.slice(0, 18);
  const tail = name.slice(-14);
  return { text: `${head}…${tail}`, isTruncated: true };
}

function getMobileTitleFontSizePx(name: string): number {
  const longestToken = name
    .split(/[-/_.\s]+/)
    .reduce((max, part) => Math.max(max, part.length), 0);
  if (name.length <= 18 && longestToken <= 15) return 18;
  if (name.length <= 26 && longestToken <= 19) return 17;
  if (name.length <= 34 && longestToken <= 23) return 15.5;
  return 14.5;
}

function renderBreakableRepoTitle(displayText: string): React.ReactNode {
  const parts = displayText.split(/([-/_])/);
  return parts.map((part, idx) => {
    if (part === '-' || part === '/' || part === '_') {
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

function renderFeatureWithLeadIn(text: string): React.ReactNode {
  const cleanedText = stripMarkdownArtefacts(text, true);
  const colonIdx = cleanedText.indexOf(': ');
  const dashIdx = cleanedText.indexOf(' — ');
  const hyphenDashIdx = cleanedText.indexOf(' - ');
  const splitIdx =
    colonIdx > 3 && colonIdx <= 44
      ? colonIdx
      : dashIdx > 3 && dashIdx <= 44
        ? dashIdx
        : hyphenDashIdx > 3 && hyphenDashIdx <= 44
          ? hyphenDashIdx
          : -1;

  if (splitIdx === -1) {
    return renderInlineMarkdown(cleanedText);
  }
  const sepLen = splitIdx === colonIdx ? 2 : 3;
  const lead = stripMarkdownArtefacts(
    cleanedText.slice(0, splitIdx + (splitIdx === colonIdx ? 1 : 0)),
    false
  );
  const rest = cleanedText.slice(splitIdx + sepLen).trim();
  if (!lead || !rest) {
    return renderInlineMarkdown(cleanedText);
  }
  return (
    <>
      <strong className="font-semibold text-[var(--text)]">{lead}</strong>{' '}
      <span className="text-[var(--text)]/90">{renderInlineMarkdown(rest)}</span>
    </>
  );
}

/**
 * Renders plain text safely while wrapping URLs or tokens containing angle-bracket
 * placeholders (e.g. https://<worker>.<account>.workers.dev or <token>) in inline <code>.
 * Uses pure React text nodes — never injects raw HTML.
 */
function renderTextWithPlaceholders(text: string): React.ReactNode {
  if (!text || !text.includes('<')) return text;
  const pattern = /(https?:\/\/[^\s,;)"]*(?:<[a-zA-Z0-9_.\-/]+>)+[^\s,;)"]*|(?<![a-zA-Z0-9])<[a-zA-Z][a-zA-Z0-9_.\-/]{0,40}>(?![a-zA-Z0-9]))/g;
  const parts = text.split(pattern);
  if (parts.length === 1) return text;

  return parts.map((part, idx) => {
    if (!part) return null;
    if (part.includes('<') && part.includes('>')) {
      return (
        <code
          key={idx}
          translate="no"
          className="px-1 py-0.5 bg-theme-bg2 border border-theme-border/70 font-mono text-[0.88em] text-[var(--text)] rounded-[4px] break-all notranslate"
        >
          {part}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

interface RepoModalProps {
  repo: Repository | null;
  onClose: () => void;
  lang: 'en' | 'pl';
  onUpdateRepo?: (updatedRepo: Repository) => void;
  isMinimized?: boolean;
  hideMinimizedDock?: boolean;
  onMinimize?: () => void;
  onRestore?: () => void;
  initialTab?: 'info' | 'code' | 'ai';
  initialChatMessages?: ChatMessageItem[] | null;
  initialChatSessionId?: string | null;
  openChatRequestKey?: number;
  onOpenSavedChatSession?: (session: SavedChatSession) => void;
}

interface ReadmeImageProps {
  src?: string;
  alt?: string;
  width?: string | number;
  height?: string | number;
  repo: Repository | null;
  lang: 'en' | 'pl';
  [key: string]: any;
}

interface ReadmeRenderContextValue {
  repo: Repository | null;
  lang: 'en' | 'pl';
  scrollToHeading: (id: string) => void;
}

const InAnchorContext = React.createContext<boolean>(false);
const ReadmeRenderContext = React.createContext<ReadmeRenderContextValue>({
  repo: null,
  lang: 'en',
  scrollToHeading: () => {},
});

function inferSafeImageBlob(
  bytes: Uint8Array,
  headerContentType: string,
  pathHint: string
): Blob | null {
  if (!bytes || bytes.length === 0 || bytes.length > 20 * 1024 * 1024) return null;
  const ct = (headerContentType || '').toLowerCase().split(';')[0].trim();
  if (ct.includes('text/html') || ct.includes('application/json') || ct.includes('javascript')) {
    return null;
  }

  // Sniff magic bytes to ensure this is a genuine, safe image payload
  const isPng = bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  const isJpeg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isGif = bytes.length >= 6 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38;
  const isBmp = bytes.length >= 2 && bytes[0] === 0x42 && bytes[1] === 0x4d;
  const isIco = bytes.length >= 4 && bytes[0] === 0x00 && bytes[1] === 0x00 && (bytes[2] === 0x01 || bytes[2] === 0x02) && bytes[3] === 0x00;
  const isWebp =
    bytes.length >= 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;

  let resolvedMime = '';
  if (isPng) resolvedMime = 'image/png';
  else if (isJpeg) resolvedMime = 'image/jpeg';
  else if (isGif) resolvedMime = 'image/gif';
  else if (isWebp) resolvedMime = 'image/webp';
  else if (isBmp) resolvedMime = 'image/bmp';
  else if (isIco) resolvedMime = 'image/x-icon';

  const cleanExt = (pathHint.split('?')[0].split('#')[0].split('.').pop() || '').toLowerCase();

  if (!resolvedMime) {
    const headStr = new TextDecoder('utf-8', { fatal: false }).decode(bytes.slice(0, 4096)).trim();
    const headLower = headStr.toLowerCase();
    if (headLower.startsWith('<!doctype') || headLower.startsWith('<html')) {
      return null;
    }
    const looksSvg = ct === 'image/svg+xml' || cleanExt === 'svg' || /^<\?xml[^>]*>[\s\S]*<svg[\s>]|^<svg[\s>]/i.test(headStr);
    if (looksSvg) {
      const fullSvg = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
      // Defense-in-depth: block SVG with active script tags or inline event handlers
      if (/<script[\s>]|javascript:|vbscript:|\son[a-z]+\s*=/i.test(fullSvg)) {
        return null;
      }
      resolvedMime = 'image/svg+xml';
    } else if (ct.startsWith('image/') && !ct.includes('svg')) {
      resolvedMime = ct;
    } else if (bytes.length >= 12 && cleanExt === 'avif' && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
      resolvedMime = 'image/avif';
    }
  }

  if (!resolvedMime) return null;
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy], { type: resolvedMime });
}

const ReadmeImageRenderer = React.memo(function ReadmeImageRenderer({ src, alt, width, height, repo, lang, ...props }: ReadmeImageProps) {
  const isInAnchor = React.useContext(InAnchorContext);
  const [hasError, setHasError] = useState(false);
  const [candidateIndex, setCandidateIndex] = useState(0);
  const [safeBlobUrl, setSafeBlobUrl] = useState<string | null>(null);
  const [isLoadingInline, setIsLoadingInline] = useState(false);
  const [inlineLoadNote, setInlineLoadNote] = useState<string | null>(null);
  const activeBlobUrlRef = useRef<string | null>(null);
  const apiAttemptedRef = useRef<boolean>(false);
  const attemptSafeInlineLoadRef = useRef<(userTriggered?: boolean) => Promise<boolean>>(async () => false);

  const match = repo?.url?.match(/github\.com\/([^/]+)\/([^/]+)/);
  const owner = match ? match[1] : (repo?.forkParent ? repo.forkParent.split('/')[0] : 'tomekdot');
  const actualName = match ? match[2] : (repo?.forkParent ? repo.forkParent.split('/')[1] : repo?.name || '');

  const preferredBranch = repo?.defaultBranch || (
    ['tm-green-timer', 'pomodoro-plugin-dev', 'pursuit-maps'].includes(actualName.toLowerCase()) ? 'master' :
    actualName.toLowerCase() === 'tomekdot' ? 'dev' : 'main'
  );

  // Extract structured GitHub target info if this image points to a repo file
  const githubFileTarget = React.useMemo(() => {
    if (!src) return null;
    const trimmed = src.trim();
    if (/^\s*(file|javascript|vbscript|data|blob):/i.test(trimmed)) return null;

    const noHash = trimmed.split('#')[0];
    const noQuery = noHash.split('?')[0];

    const webMatch = noQuery.match(/^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/(?:blob|raw)\/([^/]+)\/(.+)$/i);
    if (webMatch) {
      return {
        owner: webMatch[1],
        repoName: webMatch[2],
        branch: decodeURIComponent(webMatch[3]),
        path: decodeURIComponent(webMatch[4]).replace(/^\/+/, ''),
      };
    }

    const rawMatch = noQuery.match(/^https?:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\/([^/]+)\/(.+)$/i);
    if (rawMatch) {
      return {
        owner: rawMatch[1],
        repoName: rawMatch[2],
        branch: decodeURIComponent(rawMatch[3]),
        path: decodeURIComponent(rawMatch[4]).replace(/^\/+/, ''),
      };
    }

    if (!/^https?:\/\//i.test(noQuery) && actualName) {
      const cleanRel = noQuery.replace(/^\.?\/+/, '');
      if (!cleanRel) return null;
      return {
        owner,
        repoName: actualName,
        branch: preferredBranch,
        path: cleanRel,
      };
    }

    return null;
  }, [src, owner, actualName, preferredBranch]);

  // Calculate candidate source URLs across branches and forks
  const candidateUrls = React.useMemo(() => {
    if (!src) return [];
    const trimmed = src.trim();

    // Prevent unsafe schemes (file://, javascript:, vbscript:)
    if (/^\s*(file|javascript|vbscript):/i.test(trimmed)) {
      return [];
    }

    if (trimmed.startsWith('data:image/') || trimmed.startsWith('blob:')) {
      return [trimmed];
    }
    if (trimmed.startsWith('data:')) {
      return [];
    }

    const hashPart = trimmed.includes('#') ? `#${trimmed.split('#')[1]}` : '';
    const cleanPathNoHash = trimmed.split('#')[0].split('?')[0].replace(/^\.?\/+/, '');

    if (/^https?:\/\//i.test(trimmed)) {
      const webMatch = trimmed.split('#')[0].split('?')[0].match(
        /^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/(?:blob|raw)\/([^/]+)\/(.+)$/i
      );
      if (webMatch) {
        const rawGithub = `https://raw.githubusercontent.com/${webMatch[1]}/${webMatch[2]}/${webMatch[3]}/${webMatch[4]}${hashPart}`;
        return [rawGithub];
      }
      return [trimmed];
    }

    const branches = preferredBranch === 'master'
      ? ['master', 'main', 'dev', 'develop', 'HEAD']
      : preferredBranch === 'dev'
        ? ['dev', 'main', 'master', 'develop', 'HEAD']
        : ['main', 'master', 'dev', 'develop', 'HEAD'];

    const list: string[] = [];
    for (const b of branches) {
      list.push(`https://raw.githubusercontent.com/${owner}/${actualName}/${b}/${cleanPathNoHash}`);
    }

    if (owner !== 'tomekdot') {
      for (const b of branches) {
        list.push(`https://raw.githubusercontent.com/tomekdot/${actualName}/${b}/${cleanPathNoHash}`);
      }
    }

    if (repo?.forkParent) {
      const parts = repo.forkParent.split('/');
      if (parts.length === 2) {
        for (const b of branches) {
          list.push(`https://raw.githubusercontent.com/${parts[0]}/${parts[1]}/${b}/${cleanPathNoHash}`);
        }
      }
    }

    return list;
  }, [src, owner, actualName, repo?.forkParent, preferredBranch]);

  // Direct GitHub web link to view the image
  const githubFileUrl = React.useMemo(() => {
    if (!src || /^\s*(file|javascript|vbscript|data):/i.test(src)) return repo?.url || '#';
    if (src.startsWith('blob:')) return repo?.url || '#';
    if (/^https?:\/\//i.test(src)) return src;
    const cleanPath = src.split('#')[0].split('?')[0].replace(/^\.?\/+/, '');
    return `https://github.com/${owner}/${actualName}/blob/${preferredBranch}/${cleanPath}`;
  }, [src, owner, actualName, repo?.url, preferredBranch]);

  const setManagedBlobUrl = React.useCallback((nextUrl: string | null) => {
    if (activeBlobUrlRef.current && activeBlobUrlRef.current !== nextUrl) {
      URL.revokeObjectURL(activeBlobUrlRef.current);
    }
    activeBlobUrlRef.current = nextUrl;
    setSafeBlobUrl(nextUrl);
  }, []);

  // Safely fetch GitHub/CORS image as validated Blob URL (prevents unsafe HTML/JS SVG execution)
  const attemptSafeInlineLoad = React.useCallback(async (userTriggered = false): Promise<boolean> => {
    if (!src || /^\s*(file|javascript|vbscript):/i.test(src)) return false;
    setIsLoadingInline(true);
    if (userTriggered) setInlineLoadNote(null);

    const token = getStoredGithubToken();

    try {
      // 1. Try GitHub Contents API if target resolves to a GitHub repo file
      if (githubFileTarget && (token || userTriggered || !repo?.isPrivate)) {
        const encodedPath = githubFileTarget.path
          .split('/')
          .map(seg => encodeURIComponent(seg))
          .join('/');
        const branchCandidates = Array.from(
          new Set([githubFileTarget.branch, 'main', 'master', 'dev', ''])
        );

        for (const ref of branchCandidates) {
          const apiUrl = `https://api.github.com/repos/${githubFileTarget.owner}/${githubFileTarget.repoName}/contents/${encodedPath}${ref ? `?ref=${encodeURIComponent(ref)}` : ''}`;
          try {
            const res = await fetchWithTimeout(
              apiUrl,
              { headers: buildGithubHeaders(token || undefined, 'application/vnd.github.raw') },
              8000
            );
            if (!res.ok) continue;
            const buf = await res.arrayBuffer();
            const blob = inferSafeImageBlob(
              new Uint8Array(buf),
              res.headers.get('content-type') || '',
              githubFileTarget.path
            );
            if (blob) {
              const objUrl = URL.createObjectURL(blob);
              setManagedBlobUrl(objUrl);
              setHasError(false);
              setInlineLoadNote(null);
              return true;
            }
          } catch {
            // Try next branch
          }
        }
      }

      // 2. If user clicked "Load on page", also test direct CORS-safe fetch on candidateUrls with validation
      if (userTriggered && candidateUrls.length > 0) {
        for (const cand of candidateUrls.slice(0, 4)) {
          if (!/^https:\/\//i.test(cand)) continue;
          try {
            const res = await fetchWithTimeout(cand, { mode: 'cors', referrerPolicy: 'no-referrer' }, 6000);
            if (!res.ok) continue;
            const buf = await res.arrayBuffer();
            const blob = inferSafeImageBlob(
              new Uint8Array(buf),
              res.headers.get('content-type') || '',
              cand
            );
            if (blob) {
              const objUrl = URL.createObjectURL(blob);
              setManagedBlobUrl(objUrl);
              setHasError(false);
              setInlineLoadNote(null);
              return true;
            }
          } catch {
            // CORS or network error — fall through cleanly
          }
        }
      }

      if (userTriggered) {
        const isPrivateMissingToken = Boolean(repo?.isPrivate && !token);
        setInlineLoadNote(
          isPrivateMissingToken
            ? (lang === 'pl'
                ? 'Prywatne repo: dodaj token GitHub w Kluczach AI lub otwórz na GitHub.'
                : 'Private repo: add a GitHub token in AI Keys or open on GitHub.')
            : (lang === 'pl'
                ? 'Przeglądarka nie może pobrać tego zasobu bezpiecznie (CORS/sesja GitHub). Otwórz w GitHub.'
                : 'Cannot load inline safely (blocked by host CORS or GitHub session). View on GitHub instead.')
        );
      }
      return false;
    } finally {
      setIsLoadingInline(false);
    }
  }, [src, githubFileTarget, candidateUrls, repo?.isPrivate, lang, setManagedBlobUrl]);

  attemptSafeInlineLoadRef.current = attemptSafeInlineLoad;

  // Reset per-image state ONLY when image source or repo identity actually changes
  useEffect(() => {
    let cancelled = false;
    setHasError(false);
    setCandidateIndex(0);
    setInlineLoadNote(null);
    apiAttemptedRef.current = false;
    setManagedBlobUrl(null);

    if (repo?.isPrivate && githubFileTarget && getStoredGithubToken()) {
      apiAttemptedRef.current = true;
      attemptSafeInlineLoadRef.current(false).then((loaded) => {
        if (!cancelled && !loaded) {
          setHasError(true);
        }
      });
    }

    return () => {
      cancelled = true;
    };
  }, [src, actualName, repo?.isPrivate, setManagedBlobUrl]);

  useEffect(() => {
    return () => {
      if (activeBlobUrlRef.current) {
        URL.revokeObjectURL(activeBlobUrlRef.current);
        activeBlobUrlRef.current = null;
      }
    };
  }, []);

  const currentSrc = safeBlobUrl || candidateUrls[candidateIndex] || '';

  const handleImgError = async () => {
    if (safeBlobUrl) {
      setManagedBlobUrl(null);
      setHasError(true);
      return;
    }
    if (candidateIndex + 1 < candidateUrls.length) {
      setCandidateIndex(prev => prev + 1);
      return;
    }
    if (!apiAttemptedRef.current && githubFileTarget && (!repo?.isPrivate || getStoredGithubToken())) {
      apiAttemptedRef.current = true;
      const loaded = await attemptSafeInlineLoadRef.current(false);
      if (loaded) return;
    }
    setHasError(true);
  };

  if (!src) return null;

  const isBlockedUnsafeUrl = candidateUrls.length === 0 && !safeBlobUrl;

  // Render a clean fallback banner if the image cannot be loaded from remote
  if (hasError || isBlockedUnsafeUrl) {
    const cleanPath = src.split('#')[0].split('?')[0].replace(/^\.?\/+/, '');
    const isBadge = src.includes('img.shields.io') || src.includes('badge') || (width && Number(width) < 100);

    if (isBadge && !isBlockedUnsafeUrl) {
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 mx-0.5 bg-theme-bg2 border border-theme-border text-[11px] font-mono text-[var(--text-dim)]">
          <span>{alt || cleanPath}</span>
        </span>
      );
    }

    const canTryInlineLoad = !isBlockedUnsafeUrl && (/^https:\/\//i.test(currentSrc || githubFileUrl) || Boolean(githubFileTarget));

    const handleTryLoadClick = (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      apiAttemptedRef.current = true;
      attemptSafeInlineLoad(true);
    };

    if (isInAnchor) {
      return (
        <span className="my-2 p-2.5 border border-dashed border-theme-border bg-theme-bg0/80 rounded-[6px] inline-flex flex-wrap items-center gap-2 text-xs font-mono text-[var(--text-dim)] max-w-full">
          <Camera size={14} className="text-theme-accent shrink-0" />
          <span className="truncate max-w-[260px] text-[var(--text)]">{alt || cleanPath}</span>
          {canTryInlineLoad && (
            <button
              type="button"
              disabled={isLoadingInline}
              onClick={handleTryLoadClick}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-[4px] border border-theme-border bg-theme-bg2 hover:border-theme-accent text-[var(--text)] text-[11px] cursor-pointer disabled:opacity-50"
            >
              <RefreshCw size={11} className={isLoadingInline ? 'animate-spin' : ''} />
              <span>{lang === 'pl' ? 'Załaduj' : 'Load'}</span>
            </button>
          )}
          <span className="inline-flex items-center gap-1 text-theme-accent text-[11px]">
            <span>{lang === 'pl' ? 'Zobacz na GitHub' : 'View on GitHub'}</span>
            <ExternalLink size={11} />
          </span>
        </span>
      );
    }

    return (
      <span className="my-3 p-3.5 border border-dashed border-theme-border bg-theme-bg0/80 rounded-[8px] flex flex-col gap-2.5 text-xs font-mono w-full">
        <span className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <span className="flex items-center gap-2.5 min-w-0">
            <span className="p-2 bg-theme-bg2 border border-theme-border rounded-[6px] text-theme-accent shrink-0 flex items-center justify-center">
              <Camera size={16} />
            </span>
            <span className="min-w-0 flex flex-col gap-0.5">
              <span className="text-[var(--text)] font-bold flex items-center gap-1.5 truncate">
                <span>{alt || (lang === 'pl' ? 'Grafika z repozytorium' : 'Repository Image')}</span>
              </span>
              <span className="sr-only"> — </span>
              <span className="text-[11px] text-[var(--text-dim)] truncate font-mono block">
                {cleanPath}
              </span>
            </span>
          </span>
          <span className="flex flex-wrap items-center gap-2 shrink-0">
            {canTryInlineLoad && (
              <button
                type="button"
                disabled={isLoadingInline}
                onClick={handleTryLoadClick}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-[5px] bg-theme-bg2 hover:bg-theme-bg3 border border-theme-border hover:border-theme-accent text-[var(--text)] text-[11px] font-mono transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <RefreshCw size={12} className={isLoadingInline ? 'animate-spin' : ''} />
                <span>
                  {isLoadingInline
                    ? (lang === 'pl' ? 'Ładowanie...' : 'Loading...')
                    : (lang === 'pl' ? 'Załaduj na stronie' : 'Load on page')}
                </span>
              </button>
            )}
            <a
              href={githubFileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-[5px] bg-theme-bg2 hover:bg-theme-bg3 border border-theme-border hover:border-theme-accent text-theme-accent text-[11px] font-mono transition-colors shrink-0 whitespace-nowrap"
            >
              <span>{lang === 'pl' ? 'Otwórz w GitHub' : 'View on GitHub'}</span>
              <ExternalLink size={12} />
            </a>
          </span>
        </span>
        {inlineLoadNote && (
          <span className="text-[11px] font-sans text-[var(--text-dim)] border-t border-theme-border/60 pt-2">
            {inlineLoadNote}
          </span>
        )}
      </span>
    );
  }

  const numW = width !== undefined ? Number(width) : NaN;
  const numH = height !== undefined ? Number(height) : NaN;
  const isBadgeOrIcon =
    /img\.shields\.io|badgen\.net|badge\.svg|shields\.io\/badge|komarev\.com|github-readme-stats|skillicons\.dev|devicons/i.test(src) ||
    (!Number.isNaN(numW) && numW > 0 && numW <= 64) ||
    (!Number.isNaN(numH) && numH > 0 && numH <= 64);

  const imgElement = (
    <img
      src={currentSrc}
      alt={alt || ''}
      width={width}
      height={height}
      decoding="async"
      referrerPolicy="no-referrer"
      className={
        isBadgeOrIcon
          ? 'max-w-full h-auto inline-block align-middle'
          : 'max-w-full h-auto inline-block rounded-[6px] border border-theme-border/60 group-hover:border-theme-accent transition-colors align-middle'
      }
      onError={handleImgError}
      {...props}
    />
  );

  return (
    <span className={isBadgeOrIcon ? 'inline-block max-w-full align-middle mx-0.5' : 'my-1.5 inline-block max-w-full align-middle'}>
      {isInAnchor || isBadgeOrIcon ? (
        imgElement
      ) : (
        <a 
          href={githubFileUrl} 
          target="_blank" 
          rel="noopener noreferrer"
          title={lang === 'pl' ? 'Kliknij, aby otworzyć w GitHub' : 'View on GitHub'}
          className="group inline-block max-w-full relative cursor-pointer"
        >
          {imgElement}
        </a>
      )}
    </span>
  );
});

interface ReadmeCodeBlockProps {
  children: any;
  lang: 'en' | 'pl';
}

const InPreContext = React.createContext<boolean>(false);

function extractNodeText(node: any): string {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractNodeText).join('');
  if (node?.props?.children) return extractNodeText(node.props.children);
  return '';
}

function detectCodeLabel(children: any, rawCode: string): string {
  const findLangClass = (node: any): string | null => {
    if (!node) return null;
    if (Array.isArray(node)) {
      for (const item of node) {
        const found = findLangClass(item);
        if (found) return found;
      }
      return null;
    }
    if (React.isValidElement(node)) {
      const cls = (node.props as { className?: string })?.className;
      if (typeof cls === 'string') {
        const match = cls.match(/language-([a-z0-9_+-]+)/i);
        if (match?.[1]) return match[1].toUpperCase();
      }
      const nested = (node.props as { children?: any })?.children;
      if (nested) return findLangClass(nested);
    }
    return null;
  };

  const langTag = findLangClass(children);
  if (langTag) return langTag;
  if (/[├└│]──/.test(rawCode)) return 'STRUCTURE';
  return 'TEXT';
}

function renderTwoToneCode(rawCode: string): React.ReactNode {
  const trimmed = rawCode.replace(/\n$/, '');
  const lines = trimmed.split('\n');
  const fullLineCommentRe = /^\s*(?:#(?!include|define|pragma|if|else|endif|region|endregion)|\/\/|\/\*|\*\/|\*\s|--(?:\s|$))/;
  const trailingCommentRe = /^(.*?\s)(\/\/.*|#(?:\s.*|$))$/;

  return lines.map((line, idx) => {
    const suffix = idx < lines.length - 1 ? '\n' : '';
    if (fullLineCommentRe.test(line)) {
      return (
        <React.Fragment key={idx}>
          <span className="text-[var(--text-dim)]">{line}</span>
          {suffix}
        </React.Fragment>
      );
    }
    const trailingMatch = line.match(trailingCommentRe);
    if (trailingMatch) {
      return (
        <React.Fragment key={idx}>
          <span>{trailingMatch[1]}</span>
          <span className="text-[var(--text-dim)]">{trailingMatch[2]}</span>
          {suffix}
        </React.Fragment>
      );
    }
    return (
      <React.Fragment key={idx}>
        {line}
        {suffix}
      </React.Fragment>
    );
  });
}

function ReadmeCodeBlock({ children, lang }: ReadmeCodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const [isWrapped, setIsWrapped] = useState(false);

  const rawCode = extractNodeText(children);
  const codeLabel = detectCodeLabel(children, rawCode);

  const handleCopy = () => {
    if (!rawCode) return;
    navigator.clipboard.writeText(rawCode).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    }).catch(() => {});
  };

  return (
    <div className="codeblock">
      <div className="codeblock__bar select-none">
        <span className="codeblock__label">
          <Code size={12} className="shrink-0" aria-hidden="true" />
          <span className="truncate">CODE / {codeLabel}</span>
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setIsWrapped(prev => !prev)}
            aria-pressed={isWrapped}
            className="codeblock__btn"
          >
            {lang === 'en' ? 'WRAP' : 'ZAWIJAJ'}
          </button>
          {rawCode && (
            <button
              type="button"
              onClick={handleCopy}
              className="codeblock__btn"
            >
              {copied ? (
                <>
                  <Check size={12} aria-hidden="true" />
                  <span>{lang === 'en' ? 'Copied' : 'Skopiowano'}</span>
                </>
              ) : (
                <>
                  <Copy size={12} aria-hidden="true" />
                  <span>{lang === 'en' ? 'COPY' : 'KOPIUJ'}</span>
                </>
              )}
            </button>
          )}
          <span className="sr-only" aria-live="polite">
            {copied ? (lang === 'en' ? 'Code copied to clipboard' : 'Kod skopiowany do schowka') : ''}
          </span>
        </div>
      </div>

      <InPreContext.Provider value={true}>
        <pre className={isWrapped ? 'is-wrapped whitespace-pre-wrap break-words' : 'whitespace-pre'}>
          <code translate="no" className="notranslate [white-space:inherit]">
            {renderTwoToneCode(rawCode)}
          </code>
        </pre>
      </InPreContext.Provider>
    </div>
  );
}

interface ReadmeHeadingItem {
  id: string;
  text: string;
  level: 2 | 3;
}

function hasImageDescendant(node: React.ReactNode): boolean {
  let found = false;
  React.Children.forEach(node, (child) => {
    if (found || !React.isValidElement(child)) return;
    const typeName = typeof child.type === 'string' ? child.type.toLowerCase() : '';
    if (typeName === 'img' || child.type === ReadmeImageRenderer) {
      found = true;
      return;
    }
    const childProps = child.props as { children?: React.ReactNode; src?: string };
    if (typeof childProps?.src === 'string') {
      found = true;
      return;
    }
    if (childProps?.children && hasImageDescendant(childProps.children)) {
      found = true;
    }
  });
  return found;
}

function extractHastText(node: any): string {
  if (!node) return '';
  if (node.type === 'text' && typeof node.value === 'string') return node.value;
  if (Array.isArray(node.children)) return node.children.map(extractHastText).join('');
  return '';
}

function createReadmeRehypePlugin(candidateTitles: string[]) {
  const normalizeAlnum = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const extractWords = (s: string) =>
    s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(/\s+/).filter(Boolean);
  const trimmedTargets = candidateTitles.map(t => t.trim().toLowerCase()).filter(Boolean);
  const alnumTargets = candidateTitles.map(normalizeAlnum).filter(Boolean);
  const wordTargets = candidateTitles.map(extractWords).filter(w => w.length > 0);
  const DESCRIPTOR_WORDS = new Set([
    'pipeline', 'plugin', 'app', 'cli', 'docs', 'documentation', 'readme',
    'guide', 'overview', 'tool', 'tools', 'server', 'api', 'tracker',
    'bot', 'service', 'client', 'dashboard', 'project', 'dev', 'module'
  ]);

  return () => (tree: any) => {
    const slugCounts = new Map<string, number>();
    let sawFirstHeading = false;

    const visit = (node: any) => {
      if (!node || !Array.isArray(node.children)) return;
      const nextChildren: any[] = [];

      for (const child of node.children) {
        if (child?.type === 'element' && /^h[1-6]$/.test(child.tagName)) {
          const text = extractHastText(child).trim();
          if (!sawFirstHeading) {
            sawFirstHeading = true;
            if (child.tagName === 'h1' && text) {
              const lower = text.toLowerCase();
              const alnum = normalizeAlnum(text);
              const h1Words = extractWords(text);
              const startsWithRepoWords = wordTargets.some((tw) => {
                if (tw.length >= 2 && h1Words.length >= tw.length && h1Words.length <= tw.length + 2) {
                  const prefixMatch = tw.every((word, idx) => h1Words[idx] === word);
                  if (prefixMatch) {
                    const extra = h1Words.slice(tw.length);
                    return extra.length === 0 || extra.every(w => DESCRIPTOR_WORDS.has(w)) || extra.length === 1;
                  }
                }
                if (tw.length === 1 && tw[0].length >= 5 && h1Words.length <= 2 && h1Words[0] === tw[0]) {
                  return h1Words.length === 1 || DESCRIPTOR_WORDS.has(h1Words[1]);
                }
                return false;
              });
              const matchesRepo =
                trimmedTargets.includes(lower) ||
                (alnum.length > 0 && alnumTargets.includes(alnum)) ||
                startsWithRepoWords;
              if (matchesRepo) {
                continue;
              }
            }
          }

          if (text) {
            const base = slugifyHeading(text);
            const count = slugCounts.get(base) || 0;
            slugCounts.set(base, count + 1);
            const uniqueId = count === 0 ? base : `${base}-${count + 1}`;
            child.properties = child.properties || {};
            child.properties.id = uniqueId;
          }
        }

        visit(child);
        nextChildren.push(child);
      }

      node.children = nextChildren;
    };

    visit(tree);
  };
}

interface ReadmeHeadingProps {
  as: 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
  id?: string;
  align?: string;
  children?: React.ReactNode;
  lang: 'en' | 'pl';
  showAnchor?: boolean;
  onJumpToHeading?: (id: string) => void;
}

function ReadmeHeading({ as: Tag, id, align, children, lang, showAnchor = false, onJumpToHeading }: ReadmeHeadingProps) {
  const [copied, setCopied] = useState(false);

  const handleCopyAnchor = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!id) return;
    onJumpToHeading?.(id);
    if (typeof window !== 'undefined') {
      try {
        const url = new URL(window.location.href);
        url.hash = id;
        navigator.clipboard?.writeText(url.toString()).then(() => {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1500);
        }).catch(() => {});
      } catch {}
    }
  };

  const handleHeadingTapCopy = () => {
    if (typeof window === 'undefined' || !showAnchor || !id) return;
    if (!window.matchMedia?.('(hover: none)').matches) return;
    onJumpToHeading?.(id);
    try {
      const url = new URL(window.location.href);
      url.hash = id;
      navigator.clipboard?.writeText(url.toString()).then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1500);
      }).catch(() => {});
    } catch {}
  };

  const alignClass = align === 'center' ? 'text-center' : align === 'right' ? 'text-right' : '';

  return (
    <Tag
      id={id}
      className={`readme__heading break-words ${alignClass}`}
      onClick={showAnchor && id ? handleHeadingTapCopy : undefined}
    >
      <span className={`inline-flex items-center gap-2 flex-wrap align-middle ${align === 'center' ? 'justify-center' : ''}`}>
        {children}
      </span>
      {showAnchor && id && (
        <button
          type="button"
          onClick={handleCopyAnchor}
          data-copied={copied ? 'true' : undefined}
          className="readme__heading-anchor"
          aria-label={
            copied
              ? (lang === 'en' ? 'Section link copied' : 'Skopiowano link do sekcji')
              : (lang === 'en' ? 'Copy section link' : 'Kopiuj link do sekcji')
          }
          data-tip={
            copied
              ? (lang === 'en' ? 'Copied' : 'Skopiowano')
              : (lang === 'en' ? 'Copy link' : 'Kopiuj link')
          }
        >
          {copied ? <Check size={13} aria-hidden="true" /> : <Link2 size={13} aria-hidden="true" />}
        </button>
      )}
    </Tag>
  );
}

const getRepoName = (repo: Repository) => {
  if (repo.url) {
    const parts = repo.url.split('/');
    const last = parts[parts.length - 1];
    if (last) return last;
  }
  return repo.name;
};

// Extremely responsive fetch with abort controllers
async function fetchWithTimeout(url: string, options: RequestInit = {}, timeoutMs = 4000): Promise<Response> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal
    });
    clearTimeout(id);
    return response;
  } catch (error) {
    clearTimeout(id);
    throw error;
  }
}

function sanitizeReadmeMarkdown(raw: string | null): string {
  if (!raw) return '';
  // Strip local file:// protocol schemes to prevent browser Security Error (mixed origin / local file access)
  let cleaned = raw.replace(/file:\/\/\/[^\s\)"']*/gi, '#').replace(/file:\/\/[^\s\)"']*/gi, '#');
  // Strip HTML comments (including multi-dash variants like <!---, <!--, <!---- etc.)
  cleaned = cleaned.replace(/<!--+[\s\S]*?--+>/g, '');
  // Strip unclosed comment markers if any
  cleaned = cleaned.replace(/<!--+[\s\S]*$/g, '');
  // Normalize excessive intra-line whitespace before comments (e.g. in file trees with 15+ spaces)
  cleaned = cleaned.replace(/([^\n#]+)[ \t]{4,}(#.*)/g, '$1  $2');
  // Normalize triple+ newlines to double newlines
  cleaned = cleaned.replace(/\n{3,}/g, '\n\n');
  return cleaned.trim();
}

function extractHeadingsFromMarkdown(markdown: string, candidateTitles: string[]): ReadmeHeadingItem[] {
  if (!markdown) return [];
  const normalizeAlnum = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const extractWords = (s: string) =>
    s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(/\s+/).filter(Boolean);
  const trimmedTargets = candidateTitles.map(t => t.trim().toLowerCase()).filter(Boolean);
  const alnumTargets = candidateTitles.map(normalizeAlnum).filter(Boolean);
  const wordTargets = candidateTitles.map(extractWords).filter(w => w.length > 0);
  const DESCRIPTOR_WORDS = new Set([
    'pipeline', 'plugin', 'app', 'cli', 'docs', 'documentation', 'readme',
    'guide', 'overview', 'tool', 'tools', 'server', 'api', 'tracker',
    'bot', 'service', 'client', 'dashboard', 'project', 'dev', 'module'
  ]);

  const slugCounts = new Map<string, number>();
  const items: ReadmeHeadingItem[] = [];
  let inCodeFence = false;
  let sawFirstHeading = false;

  const stripInlineMd = (raw: string) =>
    raw
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/`([^`]*)`/g, '$1')
      .replace(/<[^>]+>/g, '')
      .replace(/[*_~]+/g, '')
      .replace(/\s+#+\s*$/, '')
      .trim();

  for (const line of markdown.split('\n')) {
    const trimmed = line.trim();
    if (/^(?:```|~~~)/.test(trimmed)) {
      inCodeFence = !inCodeFence;
      continue;
    }
    if (inCodeFence) continue;

    let level: number | null = null;
    let text = '';

    const mdMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (mdMatch) {
      level = mdMatch[1].length;
      text = stripInlineMd(mdMatch[2]);
    } else {
      const htmlMatch = trimmed.match(/^<h([1-6])(?:\s+[^>]*)?>([\s\S]*?)<\/h\1>/i);
      if (htmlMatch) {
        level = parseInt(htmlMatch[1], 10);
        text = stripInlineMd(htmlMatch[2]);
      }
    }

    if (!level || !text) continue;

    if (!sawFirstHeading) {
      sawFirstHeading = true;
      if (level === 1) {
        const lower = text.toLowerCase();
        const alnum = normalizeAlnum(text);
        const h1Words = extractWords(text);
        const startsWithRepoWords = wordTargets.some((tw) => {
          if (tw.length >= 2 && h1Words.length >= tw.length && h1Words.length <= tw.length + 2) {
            const prefixMatch = tw.every((word, idx) => h1Words[idx] === word);
            if (prefixMatch) {
              const extra = h1Words.slice(tw.length);
              return extra.length === 0 || extra.every(w => DESCRIPTOR_WORDS.has(w)) || extra.length === 1;
            }
          }
          if (tw.length === 1 && tw[0].length >= 5 && h1Words.length <= 2 && h1Words[0] === tw[0]) {
            return h1Words.length === 1 || DESCRIPTOR_WORDS.has(h1Words[1]);
          }
          return false;
        });
        if (
          trimmedTargets.includes(lower) ||
          (alnum.length > 0 && alnumTargets.includes(alnum)) ||
          startsWithRepoWords
        ) {
          continue;
        }
      }
    }

    const base = slugifyHeading(text);
    const count = slugCounts.get(base) || 0;
    slugCounts.set(base, count + 1);
    const uniqueId = count === 0 ? base : `${base}-${count + 1}`;

    if (level === 2 || level === 3) {
      items.push({ id: uniqueId, text, level });
    }
  }

  return items;
}

const README_REMARK_PLUGINS = [remarkGfm];

const ReadmeHeadingH1 = ({ id, align, children }: any) => {
  const { lang } = React.useContext(ReadmeRenderContext);
  return <ReadmeHeading as="h1" id={id} align={align} lang={lang}>{children}</ReadmeHeading>;
};
const ReadmeHeadingH2 = ({ id, align, children }: any) => {
  const { lang, scrollToHeading } = React.useContext(ReadmeRenderContext);
  return <ReadmeHeading as="h2" id={id} align={align} lang={lang} showAnchor onJumpToHeading={scrollToHeading}>{children}</ReadmeHeading>;
};
const ReadmeHeadingH3 = ({ id, align, children }: any) => {
  const { lang, scrollToHeading } = React.useContext(ReadmeRenderContext);
  return <ReadmeHeading as="h3" id={id} align={align} lang={lang} showAnchor onJumpToHeading={scrollToHeading}>{children}</ReadmeHeading>;
};
const ReadmeHeadingH4 = ({ id, align, children }: any) => {
  const { lang } = React.useContext(ReadmeRenderContext);
  return <ReadmeHeading as="h4" id={id} align={align} lang={lang}>{children}</ReadmeHeading>;
};
const ReadmeHeadingH5 = ({ id, align, children }: any) => {
  const { lang } = React.useContext(ReadmeRenderContext);
  return <ReadmeHeading as="h5" id={id} align={align} lang={lang}>{children}</ReadmeHeading>;
};
const ReadmeHeadingH6 = ({ id, align, children }: any) => {
  const { lang } = React.useContext(ReadmeRenderContext);
  return <ReadmeHeading as="h6" id={id} align={align} lang={lang}>{children}</ReadmeHeading>;
};
const ReadmeParagraph = ({ children, className, align }: any) => {
  const normalizedAlign = typeof align === 'string' ? align.toLowerCase() : undefined;
  const alignClass =
    normalizedAlign === 'center'
      ? 'text-center'
      : normalizedAlign === 'right'
        ? 'text-right'
        : '';
  return (
    <div data-align={normalizedAlign} className={`mb-3.5 ${alignClass} ${className || ''}`}>
      {children}
    </div>
  );
};
const ReadmeDiv = ({ children, className, align }: any) => {
  const normalizedAlign = typeof align === 'string' ? align.toLowerCase() : undefined;
  const alignClass =
    normalizedAlign === 'center'
      ? 'text-center my-2'
      : normalizedAlign === 'right'
        ? 'text-right my-2'
        : '';
  return (
    <div data-align={normalizedAlign} className={`break-words ${alignClass} ${className || ''}`}>
      {children}
    </div>
  );
};
const ReadmePre = ({ children }: any) => {
  const { lang } = React.useContext(ReadmeRenderContext);
  return <ReadmeCodeBlock lang={lang}>{children}</ReadmeCodeBlock>;
};
const ReadmeCode = ({ children, className }: any) => {
  const isInPre = React.useContext(InPreContext);
  if (isInPre || (className && className.includes('language-'))) {
    return (
      <code translate="no" className="notranslate font-mono block">
        {children}
      </code>
    );
  }
  return (
    <code translate="no" className="notranslate">
      {children}
    </code>
  );
};
const ReadmeAnchor = ({ href, children }: any) => {
  const { repo, scrollToHeading } = React.useContext(ReadmeRenderContext);
  let resolvedHref = href;
  const isHashLink = Boolean(resolvedHref && resolvedHref.startsWith('#'));

  if (!isHashLink) {
    if (resolvedHref && (resolvedHref.startsWith('file:') || resolvedHref.startsWith('file:///'))) {
      resolvedHref = repo?.url || '#';
    } else if (resolvedHref && !resolvedHref.startsWith('http') && !resolvedHref.startsWith('mailto:')) {
      const cleanHref = resolvedHref.replace(/^\.?\/+/, '');
      const match = repo?.url?.match(/github\.com\/([^/]+)\/([^/]+)/);
      const owner = match ? match[1] : (repo?.forkParent ? repo.forkParent.split('/')[0] : 'tomekdot');
      const actualName = match ? match[2] : (repo?.forkParent ? repo.forkParent.split('/')[1] : repo?.name);
      const preferredBranch = repo?.defaultBranch || (
        ['tm-green-timer', 'pomodoro-plugin-dev', 'pursuit-maps'].includes((actualName || '').toLowerCase()) ? 'master' :
        (actualName || '').toLowerCase() === 'tomekdot' ? 'dev' : 'main'
      );
      resolvedHref = `https://github.com/${owner}/${actualName}/blob/${preferredBranch}/${cleanHref}`;
    }
  }

  if (isHashLink && resolvedHref) {
    const targetId = resolvedHref.slice(1);
    return (
      <a
        href={resolvedHref}
        onClick={(e) => {
          e.preventDefault();
          scrollToHeading(targetId);
        }}
      >
        {children}
      </a>
    );
  }

  const containsImage = hasImageDescendant(children);
  return (
    <InAnchorContext.Provider value={true}>
      <a
        href={resolvedHref || '#'}
        target="_blank"
        rel="noopener noreferrer"
      >
        {children}
        {!containsImage && (
          <ArrowUpRight
            size={13}
            aria-hidden="true"
            className="inline-block ml-0.5 align-text-bottom shrink-0"
          />
        )}
      </a>
    </InAnchorContext.Provider>
  );
};
const ReadmeImg = ({ src, alt, width, height, ...props }: any) => {
  const { repo, lang } = React.useContext(ReadmeRenderContext);
  return (
    <ReadmeImageRenderer
      src={src}
      alt={alt}
      width={width}
      height={height}
      repo={repo}
      lang={lang}
      {...props}
    />
  );
};
const ReadmeBlockquote = ({ children }: any) => {
  const { lang } = React.useContext(ReadmeRenderContext);
  return <MarkdownAlertBlockquote lang={lang}>{children}</MarkdownAlertBlockquote>;
};

const README_MARKDOWN_COMPONENTS: any = {
  h1: ReadmeHeadingH1,
  h2: ReadmeHeadingH2,
  h3: ReadmeHeadingH3,
  h4: ReadmeHeadingH4,
  h5: ReadmeHeadingH5,
  h6: ReadmeHeadingH6,
  hr: () => <hr />,
  p: ReadmeParagraph,
  div: ReadmeDiv,
  b: ({ children }: any) => <strong className="font-semibold text-[var(--text)]">{children}</strong>,
  strong: ({ children }: any) => <strong className="font-semibold text-[var(--text)]">{children}</strong>,
  em: ({ children }: any) => <em className="italic text-[var(--text)]">{children}</em>,
  i: ({ children }: any) => <i className="italic text-[var(--text)]">{children}</i>,
  kbd: ({ children }: any) => <kbd>{children}</kbd>,
  pre: ReadmePre,
  code: ReadmeCode,
  li: ({ children }: any) => <li>{children}</li>,
  ul: ({ children }: any) => <ul>{children}</ul>,
  ol: ({ children }: any) => <ol>{children}</ol>,
  a: ReadmeAnchor,
  img: ReadmeImg,
  blockquote: ReadmeBlockquote,
  table: ({ children }: any) => (
    <div className="overflow-x-auto my-4 w-full max-w-full min-w-0 rounded-[8px] border border-theme-border bg-theme-bg0/60 modal-scrollbar">
      <table className="w-full text-left border-collapse text-[14.5px] sm:text-[15px] font-sans">
        {children}
      </table>
    </div>
  ),
  thead: ({ children }: any) => <thead className="bg-theme-bg2 border-b border-theme-border text-[var(--text)] font-mono uppercase text-xs">{children}</thead>,
  tbody: ({ children }: any) => <tbody className="divide-y divide-theme-border/60">{children}</tbody>,
  tr: ({ children }: any) => <tr className="hover:bg-theme-bg2/60 transition-colors">{children}</tr>,
  th: ({ children }: any) => <th className="px-3.5 py-2.5 font-semibold font-mono border-r border-theme-border/60 last:border-0">{children}</th>,
  td: ({ children }: any) => <td className="px-3.5 py-2.5 border-r border-theme-border/60 last:border-0 text-[var(--text)] leading-relaxed break-words">{children}</td>,
  details: ({ children }: any) => <details className="my-3 border border-theme-border bg-theme-bg2/40 p-3 rounded-[8px] open:bg-theme-bg2/70 min-w-0 max-w-full overflow-hidden">{children}</details>,
  summary: ({ children }: any) => <summary className="cursor-pointer font-mono font-semibold text-theme-accent hover:text-[var(--text)] mb-2 select-none break-words">{children}</summary>,
};

export default function RepoModal({ 
  repo: inputRepo, 
  onClose, 
  lang, 
  onUpdateRepo,
  isMinimized = false,
  hideMinimizedDock = false,
  onMinimize,
  onRestore,
  initialTab,
  initialChatMessages,
  initialChatSessionId,
  openChatRequestKey = 0,
  onOpenSavedChatSession,
}: RepoModalProps) {
  const lastRepoRef = useRef<Repository | null>(null);
  if (inputRepo) lastRepoRef.current = inputRepo;
  const repo = inputRepo ?? lastRepoRef.current;
  const isOpen = Boolean(inputRepo);

  const [activeTab, setActiveTab] = useState<'info' | 'code' | 'ai'>('info');
  const prefersReducedMotion = useReducedMotion();
  const modalWindowRef = useRef<HTMLDivElement>(null);
  const tabInfoRef = useRef<HTMLButtonElement>(null);
  const tabCodeRef = useRef<HTMLButtonElement>(null);
  const tabAiRef = useRef<HTMLButtonElement>(null);
  const [isChatSettingsOpen, setIsChatSettingsOpen] = useState<boolean>(false);
  const [isSavedChatsDrawerOpen, setIsSavedChatsDrawerOpen] = useState<boolean>(false);
  const [restoredSavedSessionId, setRestoredSavedSessionId] = useState<string | null>(null);
  const lastHandledChatReqRef = useRef<number>(0);
  const prevChatRepoRef = useRef<string>('');
  const [viewportTick, setViewportTick] = useState<number>(0);
  const [isHeaderCollapsed, setIsHeaderCollapsed] = useState(false);
  const [showFullTitleTooltip, setShowFullTitleTooltip] = useState(false);
  const [showFullDescription, setShowFullDescription] = useState(false);
  const [isSummaryTruncated, setIsSummaryTruncated] = useState(false);
  const [showAllConstraints, setShowAllConstraints] = useState(false);
  const [isConstraintsTruncated, setIsConstraintsTruncated] = useState(false);
  const [showAllFeatures, setShowAllFeatures] = useState(false);
  const [showSourceInfoTooltip, setShowSourceInfoTooltip] = useState(false);
  const [isReadmeMoreOpen, setIsReadmeMoreOpen] = useState(false);
  const summaryRef = useRef<HTMLParagraphElement>(null);
  const constraintsRef = useRef<HTMLDivElement>(null);
  const readmeMoreRef = useRef<HTMLDivElement>(null);
  const titleHoldTimerRef = useRef<number | null>(null);
  const overviewSummaryId = React.useId();
  const overviewConstraintsId = React.useId();
  const overviewHighlightsId = React.useId();
  const overviewProvenanceId = React.useId();

  useFocusTrap(isOpen && !isMinimized, modalWindowRef, onClose, {
    escapeDisabled: isChatSettingsOpen || isReadmeMoreOpen || isSavedChatsDrawerOpen,
  });

  const isDocScroll = useDocumentScrollModal(isOpen && !isMinimized && activeTab !== 'ai');

  const handleViewportResize = React.useCallback(() => {
    setViewportTick(t => t + 1);
  }, []);

  useVisualViewportSheet(isOpen && !isMinimized && !isDocScroll, modalWindowRef, handleViewportResize);

  // Dynamic README
  const [readmeContent, setReadmeContent] = useState<string | null>(null);
  const [rawReadmeUrl, setRawReadmeUrl] = useState<string | null>(null);
  const [isLoadingReadme, setIsLoadingReadme] = useState(false);
  const [readmeError, setReadmeError] = useState<boolean>(false);
  const [readmeRetryTick, setReadmeRetryTick] = useState(0);
  const [readmeCopied, setReadmeCopied] = useState(false);

  // README TOC & Scroll-Spy
  const readmeBodyRef = useRef<HTMLDivElement>(null);
  const tocNavRef = useRef<HTMLElement>(null);
  const programmaticScrollLockRef = useRef<{ targetId: string; until: number } | null>(null);
  const scrollSpyRafRef = useRef<number | null>(null);
  const [readmeHeadings, setReadmeHeadings] = useState<ReadmeHeadingItem[]>([]);
  const [activeHeadingId, setActiveHeadingId] = useState<string>('__intro__');

  // Shared AI Settings Hook
  const aiSettings = useAiSettings(isOpen && !isMinimized, lang, repo?.name);
  const {
    activeKey,
    activeProvider,
    activeModelToUse,
    activeBaseUrl,
    isLocalEngine,
    serverHasKey,
    serverHasAnthropicKey,
    setQuotaCheckStatus,
    refreshTokensUsed,
  } = aiSettings;

  // AI Chat Terminal State
  const [chatMessages, setChatMessages] = useState<ChatMessageItem[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [isChatLoading, setIsChatLoading] = useState(false);
  const modalBodyRef = useRef<HTMLDivElement>(null);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const chatAbortControllerRef = useRef<AbortController | null>(null);
  const lastHeaderToggleAtRef = useRef<number>(0);
  const scrollBackTopRafRef = useRef<number | null>(null);

  const updateHeaderCollapseFromScroll = React.useCallback((_top: number) => {
    setIsHeaderCollapsed((prev) => (prev ? false : prev));
  }, []);

  const syncScrollControls = React.useCallback(() => {
    if (activeTab !== 'code') {
      setShowBackToTop((prev) => (prev ? false : prev));
      return;
    }
    const scrollTop = isDocScroll
      ? (window.scrollY || document.documentElement.scrollTop || 0)
      : (modalBodyRef.current?.scrollTop || 0);
    const nextBackToTop = scrollTop >= 400;
    setShowBackToTop((prev) => (prev === nextBackToTop ? prev : nextBackToTop));
  }, [activeTab, isDocScroll]);

  const scheduleSyncScrollControls = React.useCallback(() => {
    if (scrollBackTopRafRef.current !== null) return;
    scrollBackTopRafRef.current = window.requestAnimationFrame(() => {
      scrollBackTopRafRef.current = null;
      syncScrollControls();
    });
  }, [syncScrollControls]);

  useEffect(() => {
    const el = modalBodyRef.current;
    if (!el || !isOpen || isMinimized || activeTab !== 'code') {
      setShowBackToTop(false);
      return;
    }
    const rafId = window.requestAnimationFrame(syncScrollControls);
    window.addEventListener('resize', scheduleSyncScrollControls);
    if (isDocScroll) {
      window.addEventListener('scroll', scheduleSyncScrollControls, { passive: true });
    }
    return () => {
      window.cancelAnimationFrame(rafId);
      if (scrollBackTopRafRef.current !== null) {
        window.cancelAnimationFrame(scrollBackTopRafRef.current);
        scrollBackTopRafRef.current = null;
      }
      window.removeEventListener('resize', scheduleSyncScrollControls);
      if (isDocScroll) {
        window.removeEventListener('scroll', scheduleSyncScrollControls);
      }
    };
  }, [isOpen, isMinimized, activeTab, isDocScroll, repo?.name, isLoadingReadme, readmeContent, syncScrollControls, scheduleSyncScrollControls]);

  // Stop Chat AI Generation
  const handleStopChatAi = () => {
    if (chatAbortControllerRef.current) {
      chatAbortControllerRef.current.abort();
      chatAbortControllerRef.current = null;
    }
    setIsChatLoading(false);
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setChatMessages(prev => [
      ...prev,
      {
        id: `stop_${Date.now()}`,
        role: 'assistant',
        text: lang === 'en' ? '_[AI response stopped by user]_' : '_[Odpowiedź AI zatrzymana przez użytkownika]_',
        time: timeStr
      }
    ]);
  };
  
  const currentRepoName = repo ? getRepoName(repo) : '';
  const prevRepoNameRef = useRef<string>('');

  const sanitizedReadme = React.useMemo(() => {
    return sanitizeReadmeMarkdown(readmeContent);
  }, [readmeContent]);

  const rehypeReadmePlugin = React.useMemo(() => {
    return createReadmeRehypePlugin([repo?.name || '', currentRepoName]);
  }, [repo?.name, currentRepoName]);

  const rehypeReadmePlugins = React.useMemo(
    () => [rehypeRaw, [rehypeSanitize, readmeSanitizeSchema] as [typeof rehypeSanitize, typeof readmeSanitizeSchema], rehypeReadmePlugin],
    [rehypeReadmePlugin]
  );

  const preParsedReadmeHeadings = React.useMemo(() => {
    if (!sanitizedReadme) return [];
    return extractHeadingsFromMarkdown(sanitizedReadme, [repo?.name || '', currentRepoName]);
  }, [sanitizedReadme, repo?.name, currentRepoName]);

  const computedRawReadmeUrl = React.useMemo(() => {
    if (rawReadmeUrl) return rawReadmeUrl;
    if (!repo) return '#';
    const match = repo.url?.match(/github\.com\/([^/]+)\/([^/]+)/);
    const owner = match ? match[1] : 'tomekdot';
    const actualName = match ? match[2] : currentRepoName;
    const preferredBranch = repo.defaultBranch || (
      ['tm-green-timer', 'pomodoro-plugin-dev', 'pursuit-maps'].includes(actualName.toLowerCase()) ? 'master' :
      actualName.toLowerCase() === 'tomekdot' ? 'dev' : 'main'
    );
    return `https://raw.githubusercontent.com/${owner}/${actualName}/${preferredBranch}/README.md`;
  }, [rawReadmeUrl, repo, currentRepoName]);

  const handleCopyFullReadme = () => {
    const text = readmeContent || sanitizedReadme;
    if (!text) return;
    navigator.clipboard?.writeText(text).then(() => {
      setReadmeCopied(true);
      window.setTimeout(() => setReadmeCopied(false), 1500);
    }).catch(() => {});
  };

  const scrollToReadmeTop = React.useCallback((smooth = true) => {
    const container = modalBodyRef.current;
    if (!container) return;
    const reducedMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    programmaticScrollLockRef.current = smooth && !reducedMotion
      ? { targetId: '__intro__', until: performance.now() + 650 }
      : null;
    if (isDocScroll) {
      window.scrollTo({
        top: 0,
        behavior: smooth && !reducedMotion ? 'smooth' : 'auto',
      });
    } else {
      container.scrollTo({
        top: 0,
        behavior: smooth && !reducedMotion ? 'smooth' : 'auto',
      });
    }
    setActiveHeadingId('__intro__');
  }, [isDocScroll]);

  const scrollToHeading = React.useCallback((id: string) => {
    if (!id || id === '__intro__') {
      scrollToReadmeTop(true);
      return;
    }
    const container = modalBodyRef.current;
    const target = document.getElementById(id);
    if (!container || !target) return;
    const reducedMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (isDocScroll) {
      const headerEl = modalWindowRef.current?.querySelector('.modal__header') as HTMLElement | null;
      const stickyOffset = (headerEl?.offsetHeight || 48) + 12;
      const targetTop = Math.max(0, window.scrollY + target.getBoundingClientRect().top - stickyOffset);
      programmaticScrollLockRef.current = !reducedMotion
        ? { targetId: id, until: performance.now() + 650 }
        : null;
      window.scrollTo({
        top: targetTop,
        behavior: reducedMotion ? 'auto' : 'smooth',
      });
    } else {
      const stickyOffset = 16;
      const delta = target.getBoundingClientRect().top - container.getBoundingClientRect().top;
      const targetTop = Math.max(0, container.scrollTop + delta - stickyOffset);
      programmaticScrollLockRef.current = !reducedMotion
        ? { targetId: id, until: performance.now() + 650 }
        : null;
      container.scrollTo({
        top: targetTop,
        behavior: reducedMotion ? 'auto' : 'smooth',
      });
    }
    if (!target.hasAttribute('tabindex')) {
      target.setAttribute('tabindex', '-1');
    }
    target.focus({ preventScroll: true });
    setActiveHeadingId(id);
  }, [isDocScroll, scrollToReadmeTop]);

  const readmeRenderContextValue = React.useMemo(
    () => ({ repo, lang, scrollToHeading }),
    [repo, lang, scrollToHeading]
  );

  // Sync rendered h2/h3 headings without triggering post-paint TOC column jumps
  React.useLayoutEffect(() => {
    if (!isOpen || isMinimized || activeTab !== 'code' || !sanitizedReadme || !readmeBodyRef.current) {
      setReadmeHeadings((prev) => (prev.length === 0 ? prev : []));
      setActiveHeadingId((prev) => (prev === '__intro__' ? prev : '__intro__'));
      programmaticScrollLockRef.current = null;
      return;
    }
    const nodes = readmeBodyRef.current.querySelectorAll('h2[id], h3[id]');
    const items: ReadmeHeadingItem[] = [];
    nodes.forEach((node) => {
      const id = node.getAttribute('id') || '';
      const text = (node.textContent || '').trim();
      const level = node.tagName.toLowerCase() === 'h3' ? 3 : 2;
      if (id && text) {
        items.push({ id, text, level });
      }
    });
    setReadmeHeadings((prev) => {
      if (
        prev.length === items.length &&
        prev.every((p, idx) => p.id === items[idx].id && p.text === items[idx].text && p.level === items[idx].level)
      ) {
        return prev;
      }
      return items;
    });
    setActiveHeadingId('__intro__');
    programmaticScrollLockRef.current = null;
  }, [isOpen, isMinimized, activeTab, sanitizedReadme, repo?.name]);

  const resolvedReadmeHeadings = React.useMemo(
    () => (readmeHeadings.length > 0 ? readmeHeadings : preParsedReadmeHeadings),
    [readmeHeadings, preParsedReadmeHeadings],
  );

  // Deterministic viewport-position scroll-spy for README TOC (tracks top visible section reliably)
  const syncActiveHeading = React.useCallback(() => {
    const container = modalBodyRef.current;
    if (!container || activeTab !== 'code' || resolvedReadmeHeadings.length === 0) return;

    const currentScrollTop = isDocScroll
      ? (window.scrollY || document.documentElement.scrollTop || 0)
      : container.scrollTop;
    const headerEl = isDocScroll
      ? (modalWindowRef.current?.querySelector('.modal__header') as HTMLElement | null)
      : null;
    const baseTop = isDocScroll ? (headerEl?.offsetHeight || 48) : container.getBoundingClientRect().top;
    const viewportHeight = isDocScroll ? window.innerHeight : container.clientHeight;
    const scrollHeight = isDocScroll ? document.documentElement.scrollHeight : container.scrollHeight;

    const lock = programmaticScrollLockRef.current;
    if (lock && performance.now() < lock.until) {
      if (lock.targetId === '__intro__') {
        if (currentScrollTop > 12) return;
      } else {
        const targetEl = document.getElementById(lock.targetId);
        if (targetEl) {
          const delta = targetEl.getBoundingClientRect().top - baseTop;
          if (Math.abs(delta - 16) > 14) return;
        }
      }
      programmaticScrollLockRef.current = null;
    } else {
      programmaticScrollLockRef.current = null;
    }

    const anchorOffset = Math.min(84, Math.max(48, Math.round(viewportHeight * 0.14)));

    const firstEl = document.getElementById(resolvedReadmeHeadings[0].id);
    if (currentScrollTop <= 16 && firstEl) {
      const firstTop = firstEl.getBoundingClientRect().top - baseTop;
      if (firstTop > anchorOffset) {
        setActiveHeadingId((prev) => (prev === '__intro__' ? prev : '__intro__'));
        return;
      }
    }

    let matchedId = '__intro__';
    for (let i = 0; i < resolvedReadmeHeadings.length; i++) {
      const el = document.getElementById(resolvedReadmeHeadings[i].id);
      if (!el) continue;
      const topRel = el.getBoundingClientRect().top - baseTop;
      if (topRel <= anchorOffset) {
        matchedId = resolvedReadmeHeadings[i].id;
      } else {
        break;
      }
    }

    const remaining = scrollHeight - currentScrollTop - viewportHeight;
    if (remaining <= 4 && currentScrollTop > 0) {
      const lastId = resolvedReadmeHeadings[resolvedReadmeHeadings.length - 1].id;
      const lastEl = document.getElementById(lastId);
      if (lastEl && lastEl.getBoundingClientRect().top - baseTop < viewportHeight - 24) {
        matchedId = lastId;
      }
    }

    setActiveHeadingId((prev) => (prev === matchedId ? prev : matchedId));
  }, [activeTab, isDocScroll, resolvedReadmeHeadings]);

  const scheduleSyncActiveHeading = React.useCallback(() => {
    if (scrollSpyRafRef.current !== null) return;
    scrollSpyRafRef.current = window.requestAnimationFrame(() => {
      scrollSpyRafRef.current = null;
      syncActiveHeading();
    });
  }, [syncActiveHeading]);

  useEffect(() => {
    const container = modalBodyRef.current;
    if (!isOpen || isMinimized || activeTab !== 'code' || !container || resolvedReadmeHeadings.length === 0) return;

    const rafId = window.requestAnimationFrame(syncActiveHeading);
    let ro: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(scheduleSyncActiveHeading);
      ro.observe(container);
      if (readmeBodyRef.current) ro.observe(readmeBodyRef.current);
    }
    const cancelLockOnUserScroll = () => {
      programmaticScrollLockRef.current = null;
    };
    container.addEventListener('wheel', cancelLockOnUserScroll, { passive: true });
    container.addEventListener('touchstart', cancelLockOnUserScroll, { passive: true });
    window.addEventListener('resize', scheduleSyncActiveHeading);
    if (isDocScroll) {
      window.addEventListener('scroll', scheduleSyncActiveHeading, { passive: true });
    }
    return () => {
      window.cancelAnimationFrame(rafId);
      if (scrollSpyRafRef.current !== null) {
        window.cancelAnimationFrame(scrollSpyRafRef.current);
        scrollSpyRafRef.current = null;
      }
      ro?.disconnect();
      container.removeEventListener('wheel', cancelLockOnUserScroll);
      container.removeEventListener('touchstart', cancelLockOnUserScroll);
      window.removeEventListener('resize', scheduleSyncActiveHeading);
      if (isDocScroll) {
        window.removeEventListener('scroll', scheduleSyncActiveHeading);
      }
    };
  }, [isOpen, isMinimized, activeTab, isDocScroll, resolvedReadmeHeadings, syncActiveHeading, scheduleSyncActiveHeading]);

  // Keep active desktop TOC link visible inside TOC nav container ONLY (never scrolls modalBodyRef)
  useEffect(() => {
    const tocEl = tocNavRef.current;
    if (!tocEl || !activeHeadingId || activeHeadingId === '__intro__') return;
    const activeLink = tocEl.querySelector<HTMLElement>(`a[href="#${CSS.escape(activeHeadingId)}"]`);
    if (!activeLink) return;
    const linkTop = activeLink.offsetTop;
    const linkBottom = linkTop + activeLink.offsetHeight;
    const viewTop = tocEl.scrollTop;
    const viewBottom = viewTop + tocEl.clientHeight;
    if (linkTop < viewTop + 8) {
      tocEl.scrollTo({ top: Math.max(0, linkTop - 8), behavior: 'auto' });
    } else if (linkBottom > viewBottom - 8) {
      tocEl.scrollTo({ top: linkBottom - tocEl.clientHeight + 8, behavior: 'auto' });
    }
  }, [activeHeadingId]);

  // Ensure active tab is valid for private repositories
  useEffect(() => {
    if (repo?.isPrivate && activeTab === 'code') {
      setActiveTab('info');
    }
  }, [repo?.isPrivate, activeTab]);

  // Close popovers when modal closes or switches repo
  useEffect(() => {
    if (!isOpen || isMinimized) {
      setIsChatSettingsOpen(false);
      setIsSavedChatsDrawerOpen(false);
      setIsReadmeMoreOpen(false);
      setShowFullTitleTooltip(false);
      setShowSourceInfoTooltip(false);
    }
  }, [isOpen, isMinimized]);

  useEffect(() => {
    if (!isReadmeMoreOpen) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (readmeMoreRef.current && !readmeMoreRef.current.contains(e.target as Node)) {
        setIsReadmeMoreOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setIsReadmeMoreOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    window.addEventListener('keydown', handleEsc, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      window.removeEventListener('keydown', handleEsc, true);
    };
  }, [isReadmeMoreOpen]);

  // Reset or restore AI chat and collapsible UI states when repo or restore request changes
  useEffect(() => {
    if (chatAbortControllerRef.current) {
      chatAbortControllerRef.current.abort();
      chatAbortControllerRef.current = null;
      setIsChatLoading(false);
    }
    if (repo) {
      const hasRestoreRequest =
        openChatRequestKey > 0 && openChatRequestKey !== lastHandledChatReqRef.current;

      if (hasRestoreRequest) {
        lastHandledChatReqRef.current = openChatRequestKey;
        if (initialTab) setActiveTab(initialTab);
        if (initialChatMessages) {
          setChatMessages(initialChatMessages);
          setRestoredSavedSessionId(initialChatSessionId || null);
        } else {
          setChatMessages([]);
          setRestoredSavedSessionId(null);
        }
      } else if (prevChatRepoRef.current !== repo.name) {
        setChatMessages([]);
        setRestoredSavedSessionId(null);
      }
      prevChatRepoRef.current = repo.name;

      setIsChatSettingsOpen(false);
      setIsSavedChatsDrawerOpen(false);
      setReadmeCopied(false);
      setRawReadmeUrl(null);
      setIsHeaderCollapsed(false);
      setShowFullTitleTooltip(false);
      setShowFullDescription(false);
      setIsSummaryTruncated(false);
      setShowAllConstraints(false);
      setIsConstraintsTruncated(false);
      setShowAllFeatures(false);
      setShowSourceInfoTooltip(false);
      setIsReadmeMoreOpen(false);
    }
  }, [repo?.name, openChatRequestKey, initialTab, initialChatMessages, initialChatSessionId]);

  React.useLayoutEffect(() => {
    const el = summaryRef.current;
    if (!el || !isOpen || isMinimized || activeTab !== 'info') {
      setIsSummaryTruncated(false);
      return;
    }
    const measure = () => {
      if (!summaryRef.current) return;
      if (!showFullDescription) {
        setIsSummaryTruncated(summaryRef.current.scrollHeight > summaryRef.current.clientHeight + 2);
      }
    };
    measure();
    let ro: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(measure);
      ro.observe(el);
    }
    return () => ro?.disconnect();
  }, [repo?.name, lang, isOpen, isMinimized, activeTab, showFullDescription, readmeContent]);

  React.useLayoutEffect(() => {
    const el = constraintsRef.current;
    if (!el || !isOpen || isMinimized || activeTab !== 'info') {
      setIsConstraintsTruncated(false);
      return;
    }
    const measure = () => {
      if (!constraintsRef.current) return;
      if (!showAllConstraints) {
        setIsConstraintsTruncated(constraintsRef.current.scrollHeight > constraintsRef.current.clientHeight + 2);
      }
    };
    measure();
    let ro: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(measure);
      ro.observe(el);
    }
    return () => ro?.disconnect();
  }, [repo?.name, lang, isOpen, isMinimized, activeTab, showAllConstraints, readmeContent]);

  // Ensure modal body stays properly at top and header expands on tab changes
  useEffect(() => {
    setIsHeaderCollapsed(false);
    setIsReadmeMoreOpen(false);
    setShowSourceInfoTooltip(false);
    if (isOpen && !isMinimized) {
      resetModalScrollTop(modalBodyRef.current, isDocScroll);
    } else if (modalBodyRef.current) {
      modalBodyRef.current.scrollTop = 0;
    }
  }, [activeTab, isOpen, isMinimized, isDocScroll]);

  // Generate Archival Summary directly inside AI Terminal
  const handleGenerateArchivalSummaryInChat = async () => {
    if (!repo || isChatLoading) return;

    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setChatMessages(prev => [
      ...prev,
      { 
        id: `user_sum_${Date.now()}`,
        role: 'user', 
        text: lang === 'en' ? 'Generate comprehensive archival summary and technical breakdown' : 'Wygeneruj pełny opis archiwalny i zestawienie funkcji', 
        time: timeStr 
      }
    ]);
    setIsChatLoading(true);

    if (chatAbortControllerRef.current) {
      chatAbortControllerRef.current.abort();
    }
    const controller = new AbortController();
    chatAbortControllerRef.current = controller;

    const runClientSummaryFallback = async () => {
      try {
        const clientSummary = await generateClientSideSummary({
          repo,
          lang,
          readme: sanitizedReadme,
          signal: controller.signal
        });
        const replyTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        let fullMarkdown = `### ${lang === 'en' ? 'Archival Summary' : 'Szczegółowy Opis Archiwalny'}\n\n${clientSummary.summary}\n\n`;
        
        if (clientSummary.keyFeatures && clientSummary.keyFeatures.length > 0) {
          fullMarkdown += `#### ${lang === 'en' ? 'Key Features & Capabilities:' : 'Kluczowe Funkcje i Możliwości:'}\n` + 
            clientSummary.keyFeatures.map((f: string) => `- ${f}`).join('\n') + '\n\n';
        }

        if (clientSummary.technicalHighlights) {
          fullMarkdown += `#### ${lang === 'en' ? 'Technical Highlights:' : 'Aspekty Techniczne:'}\n${clientSummary.technicalHighlights}\n`;
        }

        setChatMessages(prev => [
          ...prev,
          { id: `asst_sum_${Date.now()}`, role: 'assistant', text: fullMarkdown, time: replyTime },
        ]);

        if (onUpdateRepo) {
          onUpdateRepo({
            ...repo,
            longDescPl: lang === 'pl' ? clientSummary.summary : repo.longDescPl,
            longDescEn: lang === 'en' ? clientSummary.summary : repo.longDescEn,
          });
        }
      } catch (err: any) {
        if (err.name === 'AbortError') return;
        const replyTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        setChatMessages(prev => [
          ...prev,
          { 
            id: `err_sum_${Date.now()}`,
            role: 'assistant', 
            text: `> **BŁĄD GENEROWANIA OPISU:** ${err.message || 'Nie udało się połączyć z modelem AI.'}\n\n*Wskazówka: Możesz dodać własny klucz Google Gemini lub Anthropic Claude w ustawieniach AI.*`, 
            time: replyTime 
          },
        ]);
      }
    };

    const isClaudeSummary = isClaudeRequest(activeProvider, activeKey, activeModelToUse);
    const hasMatchingSummaryKey = isClaudeSummary ? serverHasAnthropicKey : serverHasKey;

    if (!HAS_BACKEND || isSessionQuotaExhausted() || (!isLocalEngine && !activeKey && !hasMatchingSummaryKey)) {
      await runClientSummaryFallback();
      setIsChatLoading(false);
      return;
    }

    try {
      const response = await fetch('/api/ai/generate-summary', {
        method: 'POST',
        signal: controller.signal,
        headers: { 
          'Content-Type': 'application/json',
          'x-ai-api-key': activeKey,
          'x-gemini-api-key': activeKey,
          'x-ai-base-url': activeBaseUrl || '',
          'x-ai-provider': activeProvider || '',
          'x-ai-model': activeModelToUse || '',
        },
        body: JSON.stringify({
          repoName: repo.name,
          description: repo.desc || repo.descPl,
          lang: repo.lang,
          readme: sanitizedReadme || '',
          isPrivate: repo.isPrivate,
          category: repo.cat?.join(', '),
          customApiKey: activeKey,
          customModel: activeModelToUse,
          customBaseUrl: activeBaseUrl,
          customProvider: activeProvider,
          maxOutputTokens: getMaxOutputTokens(),
          siteLang: lang,
        }),
      });

      const contentType = response.headers.get('content-type') || '';
      const data = contentType.includes('application/json') ? await response.json().catch(() => ({})) : {};
      const replyTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

      if (response.ok && data.success) {
        if (data.usage?.totalTokens) {
          addSessionTokensUsed(data.usage.totalTokens);
          refreshTokensUsed();
        }
        const summaryText = lang === 'en' ? (data.summaryEn || data.summaryPl) : (data.summaryPl || data.summaryEn);
        let fullMarkdown = `### ${lang === 'en' ? 'Archival Summary' : 'Szczegółowy Opis Archiwalny'}\n\n${summaryText}\n\n`;
        
        if (data.keyFeatures && data.keyFeatures.length > 0) {
          fullMarkdown += `#### ${lang === 'en' ? 'Key Features & Capabilities:' : 'Kluczowe Funkcje i Możliwości:'}\n` + 
            data.keyFeatures.map((f: string) => `- ${f}`).join('\n') + '\n\n';
        }

        if (data.technicalHighlights) {
          fullMarkdown += `#### ${lang === 'en' ? 'Technical Highlights:' : 'Aspekty Techniczne:'}\n${data.technicalHighlights}\n`;
        }

        setChatMessages(prev => [
          ...prev,
          { id: `asst_sum_${Date.now()}`, role: 'assistant', text: fullMarkdown, time: replyTime, provider: data.provider, usage: data.usage },
        ]);

        if (onUpdateRepo) {
          onUpdateRepo({
            ...repo,
            longDescPl: data.summaryPl || repo.longDescPl,
            longDescEn: data.summaryEn || repo.longDescEn,
          });
        }
      } else if (response.status === 429 || data.quotaExhausted) {
        await runClientSummaryFallback();
      } else if ((data.invalidKey || response.status === 401 || response.status === 403 || response.status === 400) && !data.missingKey) {
        setChatMessages(prev => [
          ...prev,
          {
            id: `err_sum_${Date.now()}`,
            role: 'assistant',
            text: formatAiErrorChatMarkdown(
              {
                code: response.status,
                message: data.error || (lang === 'en' ? 'Invalid API key or permissions.' : 'Nieprawidłowy klucz API lub brak uprawnień.'),
                hint: data.hint,
                apiDisabled: Boolean(data.apiDisabled),
              },
              lang
            ),
            time: replyTime,
            provider: `${isClaudeSummary ? 'CLAUDE' : 'GEMINI'} ${data.apiDisabled ? 'API DISABLED' : 'ERROR'} (${response.status})`,
          },
        ]);
      } else {
        throw new Error(data.error || `HTTP ${response.status}`);
      }
    } catch (err: any) {
      if (err.name === 'AbortError') return;
      await runClientSummaryFallback();
    } finally {
      setIsChatLoading(false);
    }
  };

  const handleShowApiKeyGuideInChat = () => {
    setIsChatSettingsOpen(true);
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const guideMsg = lang === 'en'
      ? `### **Quick Guide: Google Gemini (` + '`AIza...`' + ` / ` + '`AQ....`' + `) & Anthropic Claude (` + '`sk-ant-...`' + `) Keys**\n\n1. **Google Gemini (Free / Pro):** Go to [aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey) (` + '`AIzaSy...`' + ` or Vertex Express ` + '`AQ....`' + `).\n2. **Anthropic Claude:** Get your \`sk-ant-...\` key from [console.anthropic.com/settings/keys](https://console.anthropic.com/settings/keys) and select **Anthropic Claude** in **AI Settings**.\n3. **Token Budget:** You can set a **Session Token Limit** and **Max Output Tokens** in Advanced settings.`
      : `### **Przewodnik: Klucze Google Gemini (` + '`AIza...`' + ` / ` + '`AQ....`' + `) i Anthropic Claude (` + '`sk-ant-...`' + `)**\n\n1. **Google Gemini:** Pobierz klucz [aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey) (\`AIzaSy...\` lub Vertex Express \`AQ....\`).\n2. **Anthropic Claude:** Pobierz klucz \`sk-ant-...\` w [console.anthropic.com/settings/keys](https://console.anthropic.com/settings/keys) i wybierz silnik **Anthropic Claude** w **Ustawieniach AI**.\n3. **Limity tokenów:** W sekcji Zaawansowane ustawisz **Limit tokenów sesji** oraz **Maks. tokenów wyjścia**.`;

    setChatMessages(prev => [
      ...prev,
      { id: `guide_u_${Date.now()}`, role: 'user' as const, text: lang === 'en' ? 'API Key Guide' : 'Instrukcja klucza API', time: timeStr },
      { id: `guide_a_${Date.now()}`, role: 'assistant' as const, text: guideMsg, time: timeStr },
    ]);
  };

  // Chat message submission
  const handleSendChatMessage = async (presetText?: string) => {
    const textToSend = (presetText || chatInput).trim();
    if (!textToSend || !repo || isChatLoading) return;

    const lower = textToSend.toLowerCase().trim();
    const isExplicitGuidePreset = textToSend === '🔑 API Key Guide' || textToSend === '🔑 Instrukcja klucza API';
    const isExplicitGuideQuestion = /^(jak\s*(uzyskać|zdobyć|wygenerować|pobrać|znaleźć)\s*klucz|skąd\s*(wziąć|pobrać)\s*klucz|how\s*to\s*(get|obtain|find|generate)\s*(an?\s*)?api\s*key)/i.test(lower);

    if (isExplicitGuidePreset || isExplicitGuideQuestion) {
      handleShowApiKeyGuideInChat();
      if (!presetText) setChatInput('');
      return;
    }

    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const userMsg: ChatMessageItem = { id: `user_${Date.now()}`, role: 'user', text: textToSend, time: timeStr };
    setChatMessages(prev => [...prev, userMsg]);
    if (!presetText) setChatInput('');
    setIsChatLoading(true);

    const maxOutputTokens = getMaxOutputTokens();

    if (chatAbortControllerRef.current) {
      chatAbortControllerRef.current.abort();
    }
    const controller = new AbortController();
    chatAbortControllerRef.current = controller;

    // Fetch live GitHub file tree + relevant source/doc files (DOCS.md, .as, etc.) with 10m cache
    const liveContext: LiveRepoChatContext | null = await fetchLiveRepoChatContext({
      repo,
      query: textToSend,
      signal: controller.signal,
    }).catch(() => null);

    if (controller.signal.aborted) {
      chatAbortControllerRef.current = null;
      setIsChatLoading(false);
      return;
    }

    const runChatFallback = async () => {
      try {
        const fallback = await handleClientSideAiFallback({
          query: textToSend,
          repo,
          repoName: repo.name,
          repoDesc: repo.desc || repo.descPl,
          repoLang: repo.lang,
          readme: sanitizedReadme || repo.readme || '',
          liveContextBlock: liveContext?.contextBlock,
          liveSourceLabels: liveContext?.sourceLabels,
          enableSearch: true,
          category: repo.cat?.join(', '),
          lang,
          signal: controller.signal
        });
        refreshTokensUsed();
        const replyTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const unlinkedGrounding = (fallback.groundingSources || []).filter(
          (g) => g.uri && !fallback.reply.includes(g.uri)
        );
        const renderedFallbackReply =
          unlinkedGrounding.length > 0
            ? `${fallback.reply}\n\n---\n**${lang === 'en' ? 'Web Sources:' : 'Źródła z sieci:'}** ${unlinkedGrounding
                .slice(0, 4)
                .map((g) => `[${g.title}](${g.uri})`)
                .join(' • ')}`
            : fallback.reply;
        setChatMessages(prev => [
          ...prev,
          { 
            id: `asst_${Date.now()}`,
            role: 'assistant', 
            text: renderedFallbackReply, 
            time: replyTime,
            provider: fallback.provider,
            sourcesUsed: fallback.sourcesUsed,
            usage: fallback.usage,
          },
        ]);
      } catch (clientErr: any) {
        if (clientErr.name === 'AbortError') return;
        const replyTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        setChatMessages(prev => [
          ...prev,
          {
            id: `err_${Date.now()}`,
            role: 'assistant',
            text: lang === 'en'
              ? `> **ERROR:** ${clientErr.message || 'Could not retrieve response from AI assistant.'}`
              : `> **BŁĄD:** ${clientErr.message || 'Nie udało się uzyskać odpowiedzi od modelu AI.'}`,
            time: replyTime,
            provider: 'CLIENT ERROR',
          }
        ]);
      }
    };

    const isClaudeActive = isClaudeRequest(activeProvider, activeKey, activeModelToUse);
    const hasMatchingServerKey = isClaudeActive ? serverHasAnthropicKey : serverHasKey;
    const canStreamDirectBrowser =
      !HAS_BACKEND &&
      Boolean(activeKey) &&
      activeKey !== 'local' &&
      (isClaudeActive || isGeminiApiKey(activeKey, activeProvider));

    // Enforce token quota limit and clean keyless offline fallback before sending online request
    if ((!HAS_BACKEND && !canStreamDirectBrowser) || isSessionQuotaExhausted() || (!isLocalEngine && !activeKey && !hasMatchingServerKey)) {
      await runChatFallback();
      chatAbortControllerRef.current = null;
      setIsChatLoading(false);
      return;
    }

    const streamMsgId = `stream_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    let decisionRoute: DecisionRouteResult | null = null;
    const canTryDecisionPreRoute =
      HAS_BACKEND &&
      activeProvider === 'gemini' &&
      !isClaudeActive &&
      !isLocalEngine &&
      !activeKey?.startsWith('sk-') &&
      !activeKey?.startsWith('gsk_') &&
      textToSend.length >= 3;

    // Run Decision-1 classification in parallel so chat streaming starts immediately with 0ms added latency
    const decisionPromise: Promise<DecisionRouteResult | null> = canTryDecisionPreRoute
      ? classifyWithDecisionModel({
          query: textToSend,
          repoName: repo.name,
          repoDescription: repo.desc || repo.descPl,
          repoLang: repo.lang,
          siteLang: lang,
          apiKey: activeKey,
          provider: activeProvider,
          baseUrl: activeBaseUrl,
          signal: controller.signal,
          timeoutMs: 18000,
        })
          .then((res) => {
            decisionRoute = res;
            return res;
          })
          .catch(() => null)
      : Promise.resolve(null);

    const hasLiveRepoFiles = Boolean(liveContext?.contextBlock);
    const hasLiveWebSearch = !isClaudeActive && !isLocalEngine;

    const systemInstruction = `You are tomekdot AI Assistant on Tomasz Kaczak's (@tomekdot) GitHub Portfolio.
Repository: "${repo.name}" (${repo.lang || 'Code'}, category: ${repo.cat?.join(', ') || 'Software'}).
GitHub URL: ${repo.url}
Description: ${repo.desc || repo.descPl || 'Software engineering repository.'}
${sanitizedReadme ? `\nREADME.md context:\n${sanitizedReadme.slice(0, 6000)}` : ''}
${liveContext?.contextBlock ? `\n${liveContext.contextBlock.slice(0, 12000)}` : ''}

Live API Capabilities Active in This Session:
${hasLiveRepoFiles
  ? `- Live GitHub Repository API IS CONNECTED: You have the real repository file tree and pre-fetched source/doc files from GitHub shown above. Analyze them directly and NEVER claim you cannot access GitHub files or ask the user to paste files that are already shown (only mention if a specific requested file could not be fetched).`
  : `- Repository metadata and README.md context are provided above.`}
${hasLiveWebSearch
  ? `- Live Google Search Grounding (googleSearch) IS ENABLED: Use real-time web search results whenever current online docs, GitHub issues, or Openplanet plugin details are needed.`
  : ''}

Instructions:
- Reply naturally, accurately, and concisely in ${lang === 'en' ? 'English' : 'Polish'} using clean Markdown.
- FORMATTING & READABILITY (ANTI-BLOAT):
  * BE CONCISE, SCANNABLE, AND DIRECT. Avoid overwhelming walls of text.
  * Keep explanations focused: 2-3 short sections max, with 2-3 sentences per paragraph and clean bullet lists.
  * Keep code snippets tight (5-15 lines) with explicit language tags.
  * If the user sends a short greeting like "czesc" or "hello", reply with a friendly 1-2 sentence welcome and 3 quick bulleted questions they can explore.
  * Format code snippets, commands, and file paths in clean Markdown.`;

    const priorHistory = chatMessages
      .filter(m => (m.role === 'user' || m.role === 'assistant') && !m.provider?.includes('ERROR'))
      .slice(-10)
      .map(m => ({
        role: m.role === 'assistant' ? ('model' as const) : ('user' as const),
        content: m.text,
      }));

    const apiMessages = [
      ...priorHistory,
      { role: 'user' as const, content: textToSend },
    ];

    try {
      const streamResult = await streamAiChat({
        messages: apiMessages,
        systemInstruction,
        provider: activeProvider,
        model: activeModelToUse,
        apiKey: activeKey,
        baseUrl: activeBaseUrl,
        maxOutputTokens,
        enableSearch: true,
        siteLang: lang,
        signal: controller.signal,
        timeoutMs: 22000,
        onChunk: (fullText, _delta, meta) => {
          const chunkTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
          const isClaudeChunk = meta?.providerId === 'claude' || isClaudeActive;
          const provTag = isClaudeChunk
            ? `ANTHROPIC CLAUDE (${(meta?.model || activeModelToUse || 'CLAUDE-HAIKU-5-5').toUpperCase()})`
            : meta?.endpointMode === 'vertex'
              ? `GOOGLE VERTEX AQ. (${(meta?.model || activeModelToUse || 'GEMINI-3.1-FLASH-LITE').toUpperCase()})`
              : `GOOGLE GEMINI (${(meta?.model || activeModelToUse || 'GEMINI-3.1-FLASH-LITE').toUpperCase()})`;

          setChatMessages(prev => {
            const exists = prev.some(m => m.id === streamMsgId);
            if (!exists) {
              return [
                ...prev,
                {
                  id: streamMsgId,
                  role: 'assistant',
                  text: fullText,
                  time: chunkTime,
                  provider: provTag,
                },
              ];
            }
            return prev.map(m =>
              m.id === streamMsgId
                ? { ...m, text: fullText, provider: provTag }
                : m
            );
          });
        },
      });

      const replyTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const finalText = streamResult.text?.trim();
      if (!finalText) {
        await runChatFallback();
        return;
      }

      refreshTokensUsed();
      setQuotaCheckStatus(prev => {
        const isAnthropic = streamResult.providerId === 'claude' || isClaudeActive;
        const isVertex = !isAnthropic && (streamResult.endpointMode === 'vertex' || /^AQ\./i.test(activeKey));
        const resolved = streamResult.model || activeModelToUse;
        const normalizedEndpoint: 'vertex' | 'studio' | undefined = isAnthropic
          ? undefined
          : streamResult.endpointMode === 'vertex'
            ? 'vertex'
            : streamResult.endpointMode === 'studio'
              ? 'studio'
              : prev?.endpointMode;
        const nextStatus: QuotaCheckStatus = {
          ...(prev || { valid: true, status: 'ok' }),
          valid: true,
          status: 'ok',
          lang: undefined, // force re-localization below with fresh model & active language
          keyType: isAnthropic ? 'anthropic' : normalizedEndpoint === 'vertex' ? 'vertex_express' : 'ai_studio',
          endpointMode: normalizedEndpoint,
          providerLabel: streamResult.provider || prev?.providerLabel,
          resolvedModel: resolved,
          testTokensUsed: streamResult.usage?.totalTokens ?? prev?.testTokensUsed,
          message: isAnthropic
            ? (lang === 'en'
                ? `Key active! Connected via Anthropic Claude (model: ${resolved}${streamResult.usage?.totalTokens ? `, last reply: ${streamResult.usage.totalTokens} tokens` : ''}).`
                : `Klucz aktywny! Połączono przez Anthropic Claude (model: ${resolved}${streamResult.usage?.totalTokens ? `, ostatnia odp.: ${streamResult.usage.totalTokens} tok` : ''}).`)
            : (lang === 'en'
                ? `Key active! Connected via ${streamResult.endpointMode === 'vertex' ? 'Vertex AI Express' : 'Google AI Studio'} (model: ${resolved}${streamResult.usage?.totalTokens ? `, last reply: ${streamResult.usage.totalTokens} tokens` : ''}).`
                : `Klucz aktywny! Połączono przez ${streamResult.endpointMode === 'vertex' ? 'Vertex AI Express' : 'Google AI Studio'} (model: ${resolved}${streamResult.usage?.totalTokens ? `, ostatnia odp.: ${streamResult.usage.totalTokens} tok` : ''}).`),
          quotaInfo: prev?.quotaInfo || (isAnthropic ? {
            tier: 'Anthropic Claude API',
            rpm: lang === 'en' ? 'Tier-based RPM / ITPM / OTPM' : 'Wg planu konta Anthropic (RPM / ITPM / OTPM)',
            tpm: lang === 'en' ? 'Configured per Anthropic organization tier' : 'Wg planu organizacji w Anthropic Console',
            rpd: lang === 'en' ? 'Credit balance & monthly spend limits' : 'Wg kredytów i limitu wydatków Anthropic',
          } : isVertex ? {
            tier: 'Vertex AI Express / Google Cloud',
            rpm: lang === 'en' ? 'Dynamic / Express Tier (GCP project dependent)' : 'Dynamiczny / Express Tier (zależny od projektu GCP)',
            tpm: lang === 'en' ? 'Per GCP Vertex AI project quota (e.g. 1M+ TPM)' : 'Wg kwoty Vertex AI projektu (np. 1M+ TPM)',
            rpd: lang === 'en' ? 'Per Vertex AI Express credits / quota' : 'Wg kredytów / limitu Vertex AI Express',
          } : {
            tier: 'Google AI Studio (Gemini API)',
            rpm: lang === 'en' ? '15 RPM (Free) / up to 2,000 RPM (Tier 1+)' : '15 RPM (Free) / do 2 000 RPM (Tier 1+)',
            tpm: lang === 'en' ? '250,000 – 1,000,000 tokens / min' : '250 000 – 1 000 000 tokenów / min',
            rpd: lang === 'en' ? '1,500 req/day (Free) / unlimited on Tier 1' : '1 500 zap./dzień (Free) / brak limitu w Tier 1',
          }),
        };
        const localized = localizeQuotaCheckStatus(nextStatus, lang) || nextStatus;
        setSavedQuotaStatus(localized);
        return localized;
      });

      const formatDecisionBadge = (res: DecisionRouteResult | null) =>
        res?.intent
          ? `Decision-1: ${res.intent.choice.toUpperCase()} (${Math.round(res.intent.confidence * 100)}% • 0 out tok)`
          : null;

      const decisionBadge = formatDecisionBadge(decisionRoute);
      const isAnthropicFinal = streamResult.providerId === 'claude' || isClaudeActive;
      const fallbackProvLabel = isAnthropicFinal ? 'ANTHROPIC CLAUDE' : 'GOOGLE GEMINI';

      const searchBadges = (streamResult.groundingSources || []).map((g) => {
        try {
          return new URL(g.uri).hostname.replace(/^www\./, '');
        } catch {
          return 'Web Search';
        }
      });

      const unlinkedGrounding = (streamResult.groundingSources || []).filter(
        (g) => g.uri && !finalText.includes(g.uri)
      );
      const renderedFinalText =
        unlinkedGrounding.length > 0
          ? `${finalText}\n\n---\n**${lang === 'en' ? 'Web Sources:' : 'Źródła z sieci:'}** ${unlinkedGrounding
              .slice(0, 4)
              .map((g) => `[${g.title}](${g.uri})`)
              .join(' • ')}`
          : finalText;

      const finalSources = Array.from(new Set([
        repo.name,
        sanitizedReadme ? 'README.md' : 'Repository Metadata',
        ...(liveContext?.sourceLabels || []),
        ...searchBadges,
        isAnthropicFinal
          ? `Anthropic Claude API (${streamResult.model || activeModelToUse})`
          : `Google ${streamResult.endpointMode === 'vertex' ? 'Vertex AI Express' : 'Gemini API'} (${streamResult.model || activeModelToUse})`,
        ...(decisionBadge ? [decisionBadge] : []),
      ]));

      setChatMessages(prev => {
        const exists = prev.some(m => m.id === streamMsgId);
        if (exists) {
          return prev.map(m =>
            m.id === streamMsgId
              ? {
                  ...m,
                  text: renderedFinalText,
                  time: replyTime,
                  provider: streamResult.provider || m.provider || fallbackProvLabel,
                  sourcesUsed: finalSources,
                  usage: streamResult.usage,
                }
              : m
          );
        }
        return [
          ...prev,
          {
            id: streamMsgId,
            role: 'assistant',
            text: renderedFinalText,
            time: replyTime,
            provider: streamResult.provider || fallbackProvLabel,
            sourcesUsed: finalSources,
            usage: streamResult.usage,
          },
        ];
      });

      // If Decision-1 was still running when chat finished, append the calibrated badge cleanly once it settles
      if (!decisionBadge && canTryDecisionPreRoute) {
        decisionPromise.then((lateDecision) => {
          const lateBadge = formatDecisionBadge(lateDecision);
          if (!lateBadge || controller.signal.aborted) return;
          setChatMessages(prev =>
            prev.map(m =>
              m.id === streamMsgId && m.sourcesUsed && !m.sourcesUsed.some(s => s.startsWith('Decision-1:'))
                ? { ...m, sourcesUsed: [...m.sourcesUsed, lateBadge] }
                : m
            )
          );
        });
      }
    } catch (err: any) {
      if (err?.name === 'AbortError' && controller.signal.aborted) {
        chatAbortControllerRef.current = null;
        return;
      }

      const replyTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

      if (err instanceof StreamAiError) {
        if (err.quotaExhausted || err.code === 429) {
          setQuotaCheckStatus({
            valid: false,
            status: 'quota_exhausted',
            message: err.message,
            hint: err.hint,
            checkedAt: new Date().toISOString(),
          });
          setSavedQuotaStatus({
            valid: false,
            status: 'quota_exhausted',
            message: err.message,
            hint: err.hint,
            checkedAt: new Date().toISOString(),
          });
          await runChatFallback();
          return;
        }

        if ((err.invalidKey || err.code === 401 || err.code === 403 || err.code === 400) && !err.missingKey) {
          const invalidStatus: QuotaCheckStatus = {
            valid: false,
            status: 'invalid_key',
            lang,
            apiDisabled: Boolean(err.apiDisabled),
            message: err.message,
            hint: err.hint,
            checkedAt: new Date().toISOString(),
          };
          setQuotaCheckStatus(invalidStatus);
          setSavedQuotaStatus(invalidStatus);
          setChatMessages(prev => [
            ...prev,
            {
              role: 'assistant',
              text: formatAiErrorChatMarkdown(err, lang),
              time: replyTime,
              provider: `${isClaudeActive ? 'CLAUDE' : 'GEMINI'} ${err.apiDisabled ? 'API DISABLED' : 'ERROR'} (${err.code})`,
              sourcesUsed: ['API Key Diagnostics'],
            },
          ]);
          return;
        }
      }

      await runChatFallback();
    } finally {
      chatAbortControllerRef.current = null;
      setIsChatLoading(false);
    }
  };

  useEffect(() => {
    if (!repo || !currentRepoName) {
      prevRepoNameRef.current = '';
      return;
    }

    const activeRepo = repo;
    let active = true;
    
    // Only reset tab and clear content if user opened a DIFFERENT repository!
    if (prevRepoNameRef.current !== currentRepoName) {
      prevRepoNameRef.current = currentRepoName;
      setActiveTab('info');
      
      const cacheKey = `github_readme_cache_${currentRepoName}`;
      const cached = localStorage.getItem(cacheKey);
      if (cached) {
        setReadmeContent(cached);
      } else {
        setReadmeContent(null);
      }
    }

    async function fetchReadme() {
      const repoName = currentRepoName;
      if (!active) return;
      
      const cacheKey = `github_readme_cache_${repoName}`;
      const cached = localStorage.getItem(cacheKey);

      const isValidReadme = (text: string | null): boolean => {
        if (!text) return false;
        const trimmed = text.trim();
        const lower = trimmed.toLowerCase();
        
        // Match full HTML error pages or full documents (ignore inline <div>/<p> styling inside markdown summaries)
        if (
          lower.startsWith('<!doctype html') || 
          lower.startsWith('<html') || 
          lower.includes('</head>') || 
          lower.includes('</body>') ||
          lower.includes('<body ') ||
          lower.includes('<head ') ||
          lower.includes('window._shareddata') ||
          lower.includes('<title>page not found') ||
          lower.includes('<title>rate limit') ||
          lower.includes('href="https://assets-cdn.github.com/')
        ) {
          return false;
        }
        
        // Filter out JSON error payloads
        if (trimmed.startsWith('{') && trimmed.includes('"message"')) {
          return false;
        }
        
        // Filter plain text errors
        if (trimmed === '404: Not Found' || trimmed === 'Not Found' || lower === 'not found') {
          return false;
        }
        
        return true;
      };

      if (cached && isValidReadme(cached) && active) {
        setReadmeContent(cached);
        setIsLoadingReadme(false);
        return;
      } else if (cached && !isValidReadme(cached)) {
        localStorage.removeItem(cacheKey);
      }

      setIsLoadingReadme(true);
      setReadmeError(false);
      
      try {
        const match = activeRepo.url.match(/github\.com\/([^/]+)\/([^/]+)/);
        const owner = match ? match[1] : 'tomekdot';
        const actualName = match ? match[2] : repoName;

        const candidateRepos: Array<{ owner: string; name: string }> = [
          { owner, name: actualName }
        ];

        if (owner !== 'tomekdot') {
          candidateRepos.push({ owner: 'tomekdot', name: repoName });
        }

        if (activeRepo.forkParent) {
          const forkParts = activeRepo.forkParent.split('/');
          if (forkParts.length === 2) {
            candidateRepos.push({ owner: forkParts[0], name: forkParts[1] });
          }
        }

        const preferredBranch = activeRepo.defaultBranch || (
          ['tm-green-timer', 'pomodoro-plugin-dev', 'pursuit-maps'].includes(actualName.toLowerCase()) ? 'master' :
          actualName.toLowerCase() === 'tomekdot' ? 'dev' : 'main'
        );
        const branches = preferredBranch === 'master' 
          ? ['master', 'main', 'dev']
          : preferredBranch === 'dev'
            ? ['dev', 'main', 'master']
            : ['main', 'master', 'dev'];

        const rawUrls: string[] = [];
        for (const candidate of candidateRepos) {
          for (const b of branches) {
            rawUrls.push(`https://raw.githubusercontent.com/${candidate.owner}/${candidate.name}/${b}/README.md`);
            rawUrls.push(`https://raw.githubusercontent.com/${candidate.owner}/${candidate.name}/${b}/readme.md`);
          }
        }

        let loaded = false;
        let sawNetworkFailure = false;
        for (const url of rawUrls) {
          try {
            const rawResponse = await fetchWithTimeout(url, {}, 3000);
            if (rawResponse.ok && active) {
              const rawText = await rawResponse.text();
              if (isValidReadme(rawText)) {
                setReadmeContent(rawText);
                setRawReadmeUrl(url);
                localStorage.setItem(cacheKey, rawText);
                loaded = true;
                break;
              }
            }
          } catch {
            sawNetworkFailure = true;
          }
        }

        if (loaded) return;

        // Fallback to official GitHub API if raw files failed / check candidates
        const ghToken = getStoredGithubToken();
        for (const candidate of candidateRepos) {
          try {
            let response = await fetchWithTimeout(`https://api.github.com/repos/${candidate.owner}/${candidate.name}/readme`, {
              headers: buildGithubHeaders(ghToken, 'application/vnd.github.v3.raw')
            }, 4000);

            if (response.status === 401 && ghToken) {
              clearStoredGithubToken();
              if (!activeRepo.isPrivate) {
                response = await fetchWithTimeout(`https://api.github.com/repos/${candidate.owner}/${candidate.name}/readme`, {
                  headers: { 'Accept': 'application/vnd.github.v3.raw' }
                }, 4000);
              }
            }

            if (response.ok && active) {
              const text = await response.text();
              if (isValidReadme(text)) {
                setReadmeContent(text);
                localStorage.setItem(cacheKey, text);
                loaded = true;
                break;
              }
            }
          } catch {
            sawNetworkFailure = true;
          }
        }

        if (loaded) return;

        if (!cached || !isValidReadme(cached)) {
          if (active && sawNetworkFailure) setReadmeError(true);
          throw new Error('No README file located on remote branch');
        }
      } catch {
        if (active && (!cached || !isValidReadme(cached))) {
          setReadmeContent(null);
        }
      } finally {
        if (active) {
          setIsLoadingReadme(false);
        }
      }
    }

    async function fetchRealCommits() {
      const repoName = getRepoName(activeRepo);
      const match = activeRepo.url.match(/github\.com\/([^/]+)\/([^/]+)/);
      const owner = match ? match[1] : 'tomekdot';
      const actualName = match ? match[2] : repoName;

      const cacheKey = `github_commits_cache_${repoName}`;
      const cached = localStorage.getItem(cacheKey);
      if (cached) {
        const cachedCount = parseInt(cached, 10);
        if (!isNaN(cachedCount) && onUpdateRepo && cachedCount !== activeRepo.commitsCount) {
          setTimeout(() => {
            if (active && onUpdateRepo) {
              onUpdateRepo({
                ...activeRepo,
                commitsCount: cachedCount
              });
            }
          }, 300);
        }
        return;
      }

      try {
        const ghToken = getStoredGithubToken();
        let res = await fetchWithTimeout(`https://api.github.com/repos/${owner}/${actualName}/commits?per_page=1`, {
          headers: buildGithubHeaders(ghToken, 'application/vnd.github.v3+json')
        }, 3500);

        if (res.status === 401 && ghToken) {
          clearStoredGithubToken();
          if (!activeRepo.isPrivate) {
            res = await fetchWithTimeout(`https://api.github.com/repos/${owner}/${actualName}/commits?per_page=1`, {
              headers: { 'Accept': 'application/vnd.github.v3+json' }
            }, 3500);
          }
        }

        if (res.ok) {
          const link = res.headers.get('Link');
          let realCommits = 1;
          if (link) {
            const lastPageMatch = link.match(/&page=(\d+)>; rel="last"/);
            if (lastPageMatch && lastPageMatch[1]) {
              realCommits = parseInt(lastPageMatch[1], 10);
            }
          } else {
            const data = await res.json();
            realCommits = Array.isArray(data) ? data.length : 1;
          }

          localStorage.setItem(cacheKey, realCommits.toString());
          if (onUpdateRepo && active && realCommits !== activeRepo.commitsCount) {
            setTimeout(() => {
              if (active && onUpdateRepo) {
                onUpdateRepo({
                  ...activeRepo,
                  commitsCount: realCommits
                });
              }
            }, 300);
          }
        }
      } catch (err) {
        console.warn('Could not load real commits count for', activeRepo.name, err);
      }
    }

    if (!activeRepo.isPrivate || getStoredGithubToken()) {
      fetchReadme();
      fetchRealCommits();
    } else {
      setIsLoadingReadme(false);
      setReadmeContent(null);
    }

    return () => {
      active = false;
    };
  }, [currentRepoName, repo?.isPrivate, readmeRetryTick]);

  if (!repo) return null;

  const primaryCatKey = repo.cat[0] || 'other';
  const catSpec = CATEGORIES[primaryCatKey] || CATEGORIES.other;
  const langColor = getLanguageColor(repo.lang);

  const minimizedDock = (
    <AnimatePresence>
      {isOpen && isMinimized && (
        <motion.div
          key="repo_minimized_dock"
          id="repo_minimized_dock"
          initial={prefersReducedMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={prefersReducedMotion ? { opacity: 0, y: 0 } : { opacity: 0, y: 6 }}
          transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.13, ease: [0.22, 1, 0.36, 1] }}
          className="relative w-full min-w-0 max-w-full px-2.5 py-1.5 sm:p-2 [@media(max-height:520px)]:py-0.5 [@media(max-height:520px)]:px-1.5 flex items-center gap-1.5 sm:gap-2 bg-theme-bg1 border border-theme-accent/70 sm:border-2 rounded-[8px] font-mono text-[var(--text)] cursor-pointer shadow-[0_12px_32px_rgba(2,6,23,0.85)] select-none touch-manipulation landscape:max-w-[210px] sm:landscape:max-w-[240px]"
          onClick={onRestore}
          title={lang === 'en' ? 'Click to restore repository modal' : 'Kliknij, aby przywrócić okno projektu'}
        >
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
            <span className="p-0.5 sm:p-1 [@media(max-height:520px)]:p-0.5 bg-theme-bg2 border border-theme-border rounded-[6px] text-theme-accent shrink-0 flex items-center justify-center">
              <FolderGit2 size={11} className="sm:w-[13px] sm:h-[13px]" />
            </span>
            <div className="min-w-0 flex-1 flex flex-col justify-center">
              <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
                <MarqueeText 
                  text={repo.name} 
                  translateNo 
                  className="text-[11px] sm:text-xs font-bold text-[var(--text)] flex-1 min-w-0 tracking-tight" 
                />
                <span 
                  className="inline-block text-[11px] uppercase px-1.5 py-0.5 rounded-[6px] bg-theme-bg2 border border-theme-accent/40 text-theme-accent font-bold shrink-0 font-mono tracking-wider max-w-[68px] sm:max-w-[84px] truncate"
                  title={lang === 'en' ? catSpec.labelEn : catSpec.labelPl}
                >
                  {catSpec.abbr || (lang === 'en' ? (catSpec.shortLabelEn || catSpec.labelEn) : (catSpec.shortLabelPl || catSpec.labelPl))}
                </span>
              </div>
              <p className="hidden sm:block text-[11px] text-[var(--text-dim)] truncate font-sans">
                {lang === 'en' ? 'Click to restore' : 'Kliknij, aby otworzyć'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <button
              type="button"
              id="restore_repo_modal_btn"
              onClick={(e) => {
                e.stopPropagation();
                onRestore?.();
              }}
              className="w-7 h-7 flex items-center justify-center bg-theme-bg2 hover:bg-theme-bg3 border border-theme-border hover:border-theme-accent text-theme-accent hover:text-white transition-colors cursor-pointer shrink-0 touch-manipulation"
              title={lang === 'en' ? 'Expand modal' : 'Przywróć okno'}
            >
              <ChevronUp size={14} />
            </button>
            <button
              type="button"
              id="dismiss_repo_modal_btn"
              onClick={(e) => {
                e.stopPropagation();
                onClose();
              }}
              className="w-7 h-7 flex items-center justify-center bg-theme-bg2 hover:bg-theme-bg3 border border-theme-border hover:border-[#f87171] text-[var(--text-dim)] hover:text-[#f87171] transition-colors cursor-pointer shrink-0 touch-manipulation"
              title={lang === 'en' ? 'Close' : 'Zamknij'}
            >
              <X size={14} />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  const visibleTabs: Array<'info' | 'code' | 'ai'> = repo.isPrivate ? ['info', 'ai'] : ['info', 'code', 'ai'];

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, currentTab: 'info' | 'code' | 'ai') => {
    const idx = visibleTabs.indexOf(currentTab);
    if (idx === -1) return;
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % visibleTabs.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + visibleTabs.length) % visibleTabs.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = visibleTabs.length - 1;
    if (nextIdx === null) return;
    e.preventDefault();
    const targetTab = visibleTabs[nextIdx];
    setActiveTab(targetTab);
    const refMap = { info: tabInfoRef, code: tabCodeRef, ai: tabAiRef } as const;
    window.requestAnimationFrame(() => refMap[targetTab].current?.focus());
  };

  const fullModalPortal = (
    <AnimatePresence>
      {isOpen && !isMinimized && (
        <motion.div
          key="repo_modal_portal"
          id="repo_modal_portal"
          initial={{ opacity: prefersReducedMotion ? 1 : 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: prefersReducedMotion ? 1 : 0 }}
          transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.16 }}
          className="modal-overlay z-50 pointer-events-auto"
          data-doc-scroll={isDocScroll ? 'true' : undefined}
        >
          {/* Backdrop overlay */}
          <div
            id="modal_backdrop"
            onClick={onClose}
            className="fixed inset-0 bg-[var(--backdrop)] backdrop-blur-[4px] touch-none overscroll-none"
          />

          {/* Modal Window Container */}
          <motion.div
            ref={modalWindowRef}
            id="modal_window"
            role="dialog"
            aria-modal="true"
            aria-label={repo.name}
            tabIndex={-1}
            initial={{ opacity: prefersReducedMotion ? 1 : 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: prefersReducedMotion ? 1 : 0 }}
            transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.16 }}
            className={`modal-window modal--sheet modal-window--md modal-window--repo bg-theme-bg1 border border-theme-border shadow-[0_20px_50px_-16px_rgba(2,6,23,0.85)] ${
              activeTab === 'code' ? 'readme-tab' : ''
            }`}
          >
            {/* Unified Header Block: Identical across Overview, README & AI Chat */}
            {(() => {
              const titleTruncated = middleTruncateTitle(repo.name, 38);
              const mobileTitlePx = getMobileTitleFontSizePx(repo.name);
              const pushedIso = safeIsoDate(repo.pushedAt);
              const relDate = pushedIso ? formatRelativeDate(pushedIso, lang) : '';
              const compactRelDate = pushedIso ? formatCompactRelativeDate(pushedIso, lang) : '';
              const exactLocal = pushedIso ? formatExactLocalDate(pushedIso, lang) : '';
              const showStars = !repo.isPrivate && repo.stars > 0;

              const primaryCat = repo.cat[0];
              const domainSpec = primaryCat ? (CATEGORIES[primaryCat] || CATEGORIES.other) : null;
              const domainLabel = domainSpec
                ? (lang === 'en' ? (domainSpec.shortLabelEn || domainSpec.labelEn) : (domainSpec.shortLabelPl || domainSpec.labelPl))
                : '';

              return (
                <div
                  className={`modal__header border-b border-theme-border bg-theme-bg1 relative z-20 px-4 sm:px-6 pt-3 sm:pt-4 pb-2.5 sm:pb-3.5 flex flex-col gap-1.5 sm:gap-2 ${
                    isHeaderCollapsed ? 'modal__header--collapsed' : ''
                  }`}
                >
                  {/* Row 1: Break-safe Title (max 2 lines, stepped mobile font, middle-ellipsis fallback) + 44px Minimize & Close */}
                  <div className="flex items-center justify-between gap-3 min-w-0 w-full relative">
                    <div className="min-w-0 flex-1 pr-1 relative">
                      <h2
                        title={repo.name}
                        aria-label={repo.name}
                        style={{ '--modal-title-mobile-size': `${mobileTitlePx}px` } as React.CSSProperties}
                        onTouchStart={() => {
                          if (titleHoldTimerRef.current) window.clearTimeout(titleHoldTimerRef.current);
                          titleHoldTimerRef.current = window.setTimeout(() => {
                            setShowFullTitleTooltip(true);
                          }, 420);
                        }}
                        onTouchEnd={() => {
                          if (titleHoldTimerRef.current) {
                            window.clearTimeout(titleHoldTimerRef.current);
                            titleHoldTimerRef.current = null;
                          }
                        }}
                        onTouchCancel={() => {
                          if (titleHoldTimerRef.current) {
                            window.clearTimeout(titleHoldTimerRef.current);
                            titleHoldTimerRef.current = null;
                          }
                        }}
                        onClick={() => {
                          if (titleTruncated.isTruncated) {
                            setShowFullTitleTooltip((prev) => !prev);
                          }
                        }}
                        className={`modal__title font-bold font-mono text-[var(--text)] tracking-[0.01em] text-[length:var(--modal-title-mobile-size)] sm:text-[19px] lg:text-[21px] leading-[1.22] sm:leading-snug min-w-0 select-text ${
                          titleTruncated.isTruncated ? 'cursor-pointer' : ''
                        }`}
                      >
                        <span translate="no" className="notranslate">
                          {renderBreakableRepoTitle(titleTruncated.text)}
                        </span>
                      </h2>

                      {showFullTitleTooltip && (
                        <div
                          role="status"
                          className="mt-1 px-2.5 py-1.5 rounded-[6px] bg-theme-bg2 border border-theme-border-strong shadow-lg text-[11px] font-mono text-[var(--text)] break-words z-30 flex items-center justify-between gap-2"
                        >
                          <span translate="no" className="notranslate">{repo.name}</span>
                          <button
                            type="button"
                            onClick={() => setShowFullTitleTooltip(false)}
                            aria-label={lang === 'en' ? 'Dismiss full title' : 'Ukryj pełną nazwę'}
                            className="text-[var(--text-dim)] hover:text-[var(--text)] shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent rounded-[4px]"
                          >
                            <X size={12} />
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        id="fullscreen_modal_btn"
                        onClick={onMinimize}
                        aria-label={lang === 'en' ? 'Minimize' : 'Zminimalizuj'}
                        className="w-11 h-11 sm:w-10 sm:h-10 short:w-8 short:h-8 text-[var(--text-dim)] hover:text-[var(--text)] hover:border-theme-border-strong hover:bg-[var(--bg-3)] rounded-[6px] transition-colors border border-[var(--border)] bg-[var(--bg-2)] shrink-0 cursor-pointer flex items-center justify-center touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent"
                      >
                        <Minimize2 size={18} className="short:w-4 short:h-4" />
                      </button>

                      <button
                        type="button"
                        id="close_modal_btn"
                        onClick={onClose}
                        aria-label={lang === 'en' ? 'Close (Esc)' : 'Zamknij (Esc)'}
                        className="w-11 h-11 sm:w-10 sm:h-10 short:w-8 short:h-8 text-[var(--text-dim)] hover:text-[#f87171] hover:border-[#f87171] hover:bg-[#f87171]/[0.08] focus-visible:text-[#f87171] focus-visible:border-[#f87171] rounded-[6px] transition-colors border border-[var(--border)] bg-[var(--bg-2)] shrink-0 cursor-pointer flex items-center justify-center touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent"
                      >
                        <X size={18} className="short:w-4 short:h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Row 2: Single stable horizontal metadata line (never wraps/jumps on mobile or scroll) */}
                  <div className="modal__meta-wrap flex items-center justify-between gap-3 text-[12.5px] font-sans text-[var(--text-dim)] min-w-0">
                    <div className="min-w-0 flex-1 flex items-center gap-1.5 overflow-hidden">
                      {repo.lang && (
                        <span translate="no" className="inline-flex items-center gap-1.5 text-[var(--text)] font-medium notranslate shrink-0">
                          <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: langColor }} aria-hidden="true" />
                          <span>{repo.lang}</span>
                        </span>
                      )}
                      {domainLabel && (
                        <>
                          {repo.lang && <span aria-hidden="true" className="shrink-0">·</span>}
                          <span className="min-w-0 truncate">{domainLabel}</span>
                        </>
                      )}
                      {repo.isPrivate && (
                        <>
                          {(repo.lang || domainLabel) && <span aria-hidden="true" className="shrink-0">·</span>}
                          <span className="text-rose-400 font-medium whitespace-nowrap shrink-0">
                            {lang === 'en' ? 'Private' : 'Prywatne'}
                          </span>
                        </>
                      )}
                    </div>

                    {(showStars || relDate) && (
                      <div className="inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap tabular-nums">
                        {showStars && (
                          <span
                            className="inline-flex items-center gap-1 text-[var(--text)] font-medium shrink-0"
                            title={formatGitHubStars(repo.stars, lang)}
                          >
                            <Star size={12} className="text-[#fbbf24] fill-[#fbbf24]/30 shrink-0" aria-hidden="true" />
                            <span>{repo.stars}</span>
                          </span>
                        )}
                        {showStars && relDate && <span aria-hidden="true">·</span>}
                        {relDate && (
                          <time
                            dateTime={pushedIso}
                            title={exactLocal}
                            data-tip={exactLocal}
                            className="text-[12.5px] text-[var(--text-dim)] font-normal whitespace-nowrap"
                          >
                            <span className="sm:hidden">
                              {lang === 'en' ? `Updated ${compactRelDate}` : `Akt. ${compactRelDate}`}
                            </span>
                            <span className="hidden sm:inline">
                              {lang === 'en' ? `Updated ${relDate}` : `Zaktualizowano ${relDate}`}
                            </span>
                          </time>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Compact single-line fork parent link under header meta */}
                  {repo.isFork && (() => {
                    const forkLabel = repo.forkParent
                      ? repo.isContributed
                        ? (lang === 'en' ? `Contributed fork of ${repo.forkParent}` : `Fork (wkład własny): ${repo.forkParent}`)
                        : (lang === 'en' ? `Fork of ${repo.forkParent}` : `Fork z ${repo.forkParent}`)
                      : repo.isContributed
                        ? (lang === 'en' ? 'Contributed fork' : 'Wkład własny (Fork)')
                        : (lang === 'en' ? 'Forked repository' : 'Sforkowane repozytorium');
                    const forkHref = repo.forkParent
                      ? `https://github.com/${repo.forkParent}`
                      : `https://github.com/tomekdot/${repo.name}/network/members`;
                    return (
                      <div className="modal__fork-row flex items-center gap-1.5 min-w-0 text-xs font-mono text-[var(--text-dim)]">
                        <a
                          href={forkHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={forkLabel}
                          data-tip={forkLabel}
                          className="min-w-0 truncate hover:text-[var(--text)] transition-colors inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent rounded-[4px]"
                        >
                          <span className="truncate">{forkLabel}</span>
                          <ExternalLink size={11} className="shrink-0 opacity-75" aria-hidden="true" />
                        </a>
                      </div>
                    );
                  })()}
                </div>
              );
            })()}

          {/* Navigation Tabs - Consistent active state, no decorative icons */}
          <div className="modal__tabs flex items-center border-b border-theme-border font-sans bg-theme-bg1 min-w-0">
            <div
              role="tablist"
              aria-label={lang === 'en' ? 'Repository sections' : 'Sekcje repozytorium'}
              className={`grid ${repo.isPrivate ? 'grid-cols-2' : 'grid-cols-3'} flex-1 min-w-0`}
            >
              <button
                ref={tabInfoRef}
                type="button"
                id="tab_info_btn"
                role="tab"
                aria-selected={activeTab === 'info'}
                aria-controls="repo_modal_tabpanel"
                tabIndex={activeTab === 'info' ? 0 : -1}
                onKeyDown={(e) => handleTabKeyDown(e, 'info')}
                onClick={() => {
                  if (activeTab === 'info' && modalBodyRef.current) {
                    modalBodyRef.current.scrollTo({ top: 0, behavior: 'auto' });
                  }
                  setActiveTab('info');
                }}
                className={`min-w-0 h-12 xl:h-13 short:h-9 px-3 sm:px-4 flex items-center justify-center border-b-2 text-[13px] whitespace-nowrap transition-colors cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-theme-accent ${
                  activeTab === 'info'
                    ? 'text-[var(--text)] font-semibold border-theme-accent bg-theme-bg2/45'
                    : 'text-[var(--text-dim)] font-medium border-transparent hover:text-[var(--text)]'
                }`}
              >
                <span className="whitespace-nowrap truncate">
                  {lang === 'en' ? 'Overview' : 'Przegląd'}
                </span>
              </button>

              {!repo.isPrivate && (
                <button
                  ref={tabCodeRef}
                  type="button"
                  id="tab_code_btn"
                  role="tab"
                  aria-selected={activeTab === 'code'}
                  aria-controls="repo_modal_tabpanel"
                  tabIndex={activeTab === 'code' ? 0 : -1}
                  onKeyDown={(e) => handleTabKeyDown(e, 'code')}
                  onClick={() => {
                    if (activeTab === 'code' && modalBodyRef.current) {
                      scrollToReadmeTop(false);
                    }
                    setActiveTab('code');
                  }}
                  className={`min-w-0 h-12 xl:h-13 short:h-9 px-3 sm:px-4 flex items-center justify-center border-b-2 text-[13px] whitespace-nowrap transition-colors cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-theme-accent ${
                    activeTab === 'code'
                      ? 'text-[var(--text)] font-semibold border-theme-accent bg-theme-bg2/45'
                      : 'text-[var(--text-dim)] font-medium border-transparent hover:text-[var(--text)]'
                  }`}
                >
                  <span className="whitespace-nowrap">README</span>
                </button>
              )}

              <button
                ref={tabAiRef}
                type="button"
                id="tab_ai_btn"
                role="tab"
                aria-selected={activeTab === 'ai'}
                aria-controls="repo_modal_tabpanel"
                tabIndex={activeTab === 'ai' ? 0 : -1}
                onKeyDown={(e) => handleTabKeyDown(e, 'ai')}
                onClick={() => setActiveTab('ai')}
                className={`min-w-0 h-12 xl:h-13 short:h-9 px-3 sm:px-4 flex items-center justify-center border-b-2 text-[13px] whitespace-nowrap transition-colors cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-theme-accent ${
                  activeTab === 'ai'
                    ? 'text-[var(--text)] font-semibold border-theme-accent bg-theme-bg2/45'
                    : 'text-[var(--text-dim)] font-medium border-transparent hover:text-[var(--text)]'
                }`}
              >
                <span className="whitespace-nowrap truncate">
                  {lang === 'en' ? 'AI Chat' : 'Czat AI'}
                </span>
              </button>
            </div>
          </div>

          {/* Body Content */}
          <div
            id="repo_modal_tabpanel"
            role="tabpanel"
            aria-labelledby={
              activeTab === 'info' ? 'tab_info_btn' : activeTab === 'code' ? 'tab_code_btn' : 'tab_ai_btn'
            }
            className="relative flex-1 min-h-0 flex flex-col overflow-hidden bg-theme-bg1"
          >
            {activeTab === 'ai' ? (() => {
              const isGamePlugin = Boolean(
                repo.cat?.some(c => c === 'pyplanet' || c === 'openplanet' || c === 'trackmania') ||
                /^(pyplanet|openplanet)-/i.test(repo.name)
              );

              const repoPromptActions: ChatPromptAction[] = [
                {
                  id: 'summarize',
                  icon: <Sparkles size={14} className="text-theme-accent shrink-0" />,
                  title: lang === 'en' ? 'Summarize' : 'Podsumuj',
                  desc: lang === 'en' ? 'Archival overview & key features' : 'Opis archiwalny i główne funkcje',
                  chipLabel: lang === 'en' ? 'Summarize' : 'Podsumuj',
                  onClick: () => handleGenerateArchivalSummaryInChat(),
                },
                {
                  id: 'setup',
                  icon: <Terminal size={14} className="text-theme-accent shrink-0" />,
                  title: lang === 'en' ? 'Explain setup' : 'Instalacja',
                  desc: lang === 'en' ? 'Install, configure & run' : 'Instalacja i konfiguracja projektu',
                  chipLabel: lang === 'en' ? 'Explain setup' : 'Instalacja',
                  onClick: () =>
                    handleSendChatMessage(
                      lang === 'en'
                        ? isGamePlugin
                          ? `How do I install and configure ${repo.name} on the server?`
                          : `How do I install and set up ${repo.name}?`
                        : isGamePlugin
                          ? `Jak zainstalować i skonfigurować ${repo.name} na serwerze gry?`
                          : `Jak zainstalować i skonfigurować ${repo.name}?`
                    ),
                },
                {
                  id: 'architecture',
                  icon: <Layers size={14} className="text-theme-accent shrink-0" />,
                  title: lang === 'en' ? 'Architecture' : 'Architektura',
                  desc: lang === 'en' ? 'Structure, stack & modules' : 'Struktura, stack i moduły',
                  chipLabel: lang === 'en' ? 'Architecture' : 'Architektura',
                  onClick: () =>
                    handleSendChatMessage(
                      lang === 'en'
                        ? `Explain the repository structure, tech stack, and architecture of ${repo.name}.`
                        : `Wyjaśnij strukturę, technologie i architekturę repozytorium ${repo.name}.`
                    ),
                },
                {
                  id: 'commands',
                  icon: <Code size={14} className="text-theme-accent shrink-0" />,
                  title: lang === 'en' ? 'Key commands' : 'Komendy',
                  desc: lang === 'en'
                    ? (isGamePlugin ? 'In-game commands & hooks' : 'CLI scripts & usage')
                    : (isGamePlugin ? 'Komendy i hooki w grze' : 'Skrypty CLI i użycie'),
                  chipLabel: lang === 'en' ? 'Key commands' : 'Komendy',
                  onClick: () =>
                    handleSendChatMessage(
                      lang === 'en'
                        ? isGamePlugin
                          ? `What in-game commands and event hooks are registered by ${repo.name}?`
                          : `What CLI commands, scripts, or usage examples are included in ${repo.name}?`
                        : isGamePlugin
                          ? `Jakie komendy w grze i hooki eventowe rejestruje ${repo.name}?`
                          : `Jakie komendy, wywołania lub przykłady użycia zawiera ${repo.name}?`
                    ),
                },
              ];

              const handlePasteRepoSnippet = () => {
                setChatInput(
                  lang === 'en'
                    ? `Analyze this snippet in the context of ${repo.name}:\n\n> [PASTE CODE OR LOGS HERE]\n\nExplain what it does and spot any issues.`
                    : `Przeanalizuj ten fragment w kontekście ${repo.name}:\n\n> [WKLEJ KOD LUB LOGI TUTAJ]\n\nWyjaśnij działanie i wskaż ewentualne problemy.`
                );
              };

              return (
                <ChatPanel
                  lang={lang}
                  messages={chatMessages}
                  inputValue={chatInput}
                  onInputChange={setChatInput}
                  onSendMessage={handleSendChatMessage}
                  onStopStreaming={handleStopChatAi}
                  onClearMessages={() => {
                    setChatMessages([]);
                    setRestoredSavedSessionId(null);
                  }}
                  onPastePrompt={handlePasteRepoSnippet}
                  onLogScrollTopChange={updateHeaderCollapseFromScroll}
                  isLoading={isChatLoading}
                  loadingLabel={lang === 'en' ? 'AI is analyzing repository...' : 'AI analizuje repozytorium...'}
                  placeholder={
                    isChatLoading
                      ? lang === 'en'
                        ? 'AI is generating...'
                        : 'AI generuje odpowiedź...'
                      : lang === 'en'
                        ? 'Ask about this repo...'
                        : 'Zapytaj o to repozytorium...'
                  }
                  contextBar={
                    <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                      <FileText size={12} className="text-theme-accent shrink-0" aria-hidden="true" />
                      <span className="truncate">
                        {sanitizedReadme
                          ? lang === 'en'
                            ? 'README + GitHub files + Web'
                            : 'README + pliki GitHub + Web'
                          : lang === 'en'
                            ? 'GitHub files + Web'
                            : 'Pliki GitHub + Web'}
                      </span>
                    </span>
                  }
                  emptyTitle={lang === 'en' ? `Ask about ${repo.name}` : `Zapytaj o ${repo.name}`}
                  emptySubtitle={
                    lang === 'en'
                      ? 'Explore setup, architecture, or key commands.'
                      : 'Sprawdź instalację, architekturę lub główne komendy.'
                  }
                  promptActions={repoPromptActions}
                  aiSettings={aiSettings}
                  isSettingsOpen={isChatSettingsOpen}
                  onSettingsOpenChange={setIsChatSettingsOpen}
                  drawerPortalRef={modalWindowRef}
                  textareaId="chat_repo_input"
                  submitBtnId="chat_repo_submit_btn"
                  viewportTick={viewportTick}
                  chatContextKind="repo"
                  chatContextTargetId={repo.name}
                  chatContextTargetLabel={repo.name}
                  restoredSavedSessionId={restoredSavedSessionId}
                  onLoadSavedSession={(session) => {
                    setChatMessages(session.messages);
                    setRestoredSavedSessionId(session.id);
                    setActiveTab('ai');
                  }}
                  onOpenExternalSavedSession={onOpenSavedChatSession}
                  onSavedDrawerOpenChange={setIsSavedChatsDrawerOpen}
                />
              );
            })() : (
            <>
            {activeTab === 'code' && !repo.isPrivate && !isLoadingReadme && sanitizedReadme && (
              <div className="readme__toc-bar">
                {resolvedReadmeHeadings.length > 0 ? (
                  <ReadmeContentsPicker
                    headings={resolvedReadmeHeadings}
                    activeId={activeHeadingId || '__intro__'}
                    onSelect={scrollToHeading}
                    lang={lang}
                  />
                ) : (
                  <div className="flex items-center gap-2 px-2.5 min-w-0 flex-1">
                    <ListTree size={14} className="text-[var(--text-dim)] shrink-0" aria-hidden="true" />
                    <span className="font-mono text-xs font-semibold text-[var(--text-dim)] truncate">
                      README.md
                    </span>
                  </div>
                )}

                <div ref={readmeMoreRef} className="relative shrink-0">
                  <button
                    type="button"
                    id="readme_more_actions_btn"
                    onClick={() => setIsReadmeMoreOpen((prev) => !prev)}
                    aria-haspopup="menu"
                    aria-expanded={isReadmeMoreOpen}
                    aria-label={lang === 'en' ? 'README actions' : 'Akcje README'}
                    className="w-11 h-11 rounded-[6px] flex items-center justify-center text-[var(--text-dim)] hover:text-[var(--text)] hover:bg-theme-bg2 border border-transparent hover:border-theme-border transition-colors cursor-pointer touch-manipulation"
                  >
                    <MoreHorizontal size={18} aria-hidden="true" />
                  </button>

                  {isReadmeMoreOpen && (
                    <div
                      role="menu"
                      aria-label={lang === 'en' ? 'README actions' : 'Akcje README'}
                      className="absolute right-0 top-[calc(100%+4px)] w-52 rounded-[8px] bg-theme-bg1 border border-[var(--border-strong)] shadow-[0_14px_34px_rgba(2,6,23,0.88)] py-1 z-30"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          handleCopyFullReadme();
                          setIsReadmeMoreOpen(false);
                        }}
                        className="w-full min-h-[44px] px-3.5 text-left flex items-center gap-2.5 text-xs font-mono text-[var(--text)] hover:bg-theme-bg2 transition-colors cursor-pointer"
                      >
                        {readmeCopied ? (
                          <Check size={15} className="text-[#34d399] shrink-0" aria-hidden="true" />
                        ) : (
                          <Copy size={15} className="text-[var(--text-dim)] shrink-0" aria-hidden="true" />
                        )}
                        <span>
                          {readmeCopied
                            ? (lang === 'en' ? 'Copied README' : 'Skopiowano README')
                            : (lang === 'en' ? 'Copy README' : 'Kopiuj README')}
                        </span>
                      </button>

                      <a
                        role="menuitem"
                        href={computedRawReadmeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setIsReadmeMoreOpen(false)}
                        className="w-full min-h-[44px] px-3.5 text-left flex items-center gap-2.5 text-xs font-mono text-[var(--text)] hover:bg-theme-bg2 transition-colors"
                      >
                        <FileCode2 size={15} className="text-[var(--text-dim)] shrink-0" aria-hidden="true" />
                        <span>{lang === 'en' ? 'View Raw' : 'Surowy plik'}</span>
                      </a>

                      <a
                        role="menuitem"
                        href={repo.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setIsReadmeMoreOpen(false)}
                        className="w-full min-h-[44px] px-3.5 text-left flex items-center gap-2.5 text-xs font-mono text-theme-accent hover:bg-theme-bg2 transition-colors border-t border-theme-border/60"
                      >
                        <ExternalLink size={15} className="shrink-0" aria-hidden="true" />
                        <span>{lang === 'en' ? 'Open on GitHub' : 'Otwórz na GitHub'}</span>
                      </a>
                    </div>
                  )}
                </div>
                <span className="sr-only" aria-live="polite">
                  {readmeCopied ? (lang === 'en' ? 'README copied to clipboard' : 'README skopiowany do schowka') : ''}
                </span>
              </div>
            )}
            <div className="modal-scroll-wrap relative flex-1 min-h-0 flex flex-col overflow-hidden">
            <div 
              ref={modalBodyRef}
              tabIndex={0}
              onScroll={(e) => {
                syncScrollControls();
                updateHeaderCollapseFromScroll(e.currentTarget.scrollTop);
                if (activeTab === 'code') scheduleSyncActiveHeading();
              }}
              onLoadCapture={() => {
                if (activeTab === 'code') scheduleSyncActiveHeading();
              }}
              className={`modal__body modal-scroll-safe modal-scrollbar min-w-0 w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-theme-accent ${
                activeTab === 'code'
                  ? 'modal__body--readme'
                  : 'modal__body--overview px-4 sm:px-6 pt-4 pb-6 sm:py-5 short:p-3 space-y-5 short:space-y-2.5'
              }`}
            >
            {activeTab === 'info' ? (
              <div className="font-sans space-y-5">
                {repo.isPrivate ? (
                  <div className="border-t border-theme-border pt-4 space-y-3">
                    <div className="flex items-center gap-2 text-[15px] font-semibold text-[var(--text)]">
                      <Lock size={16} className="text-rose-400 shrink-0" aria-hidden="true" />
                      <span>{lang === 'en' ? 'Private repository' : 'Prywatne repozytorium'}</span>
                    </div>
                    <p className="text-[15px] text-[var(--text-dim)] max-w-md leading-relaxed">
                      {lang === 'en'
                        ? 'Source code, commit history, and README documentation are private and not publicly indexed.'
                        : 'Kod źródłowy, historia commitów oraz dokumentacja README są prywatne i niedostępne publicznie.'}
                    </p>
                  </div>
                ) : (() => {
                  const isVehicleDetector = repo.name.toLowerCase() === 'vehicle-detector-dev';
                  const activeReadmeSource = readmeContent || repo.readme || '';
                  const readmeOverview = extractReadmeOverview(activeReadmeSource);
                  const readmeSpecs = extractReadmeSpecs(activeReadmeSource);

                  const cleanCandidate = (raw: string) =>
                    stripMarkdownArtefacts(raw, false)
                      .replace(/Engineered with modular architecture, strict error handling, and optimized performance for seamless in-game and developer integration\.?/gi, '')
                      .replace(/Comprehensive TrackMania extension providing live in-game UI overlays, real-time event signal processing, and low-latency state synchronization\.?/gi, '')
                      .replace(/Zaawansowane rozszerzenie dla ekosystemu TrackMania oferujące interaktywne nakładki w grze, bezpośrednią obsługę zdarzeń i niskie narzuty na wydajność silnika\.?/gi, '')
                      .replace(/Stworzony w architekturze modułowej z nastawieniem na wysoką wydajność, niezawodność i łatwą rozbudowę\.?/gi, '')
                      .trim();

                  let rawSummary = '';
                  if (lang === 'en') {
                    rawSummary =
                      readmeOverview.summary && readmeOverview.summary.length >= 45
                        ? readmeOverview.summary
                        : (repo.longDescEn || repo.desc || '');
                  } else {
                    const curatedPl = repo.longDescPl && repo.longDescPl !== repo.desc ? cleanCandidate(repo.longDescPl) : '';
                    const shortPl = repo.descPl && repo.descPl !== repo.desc ? cleanCandidate(repo.descPl) : '';
                    rawSummary =
                      curatedPl && !isBoilerplateText(curatedPl)
                        ? curatedPl
                        : shortPl && !isBoilerplateText(shortPl)
                          ? shortPl
                          : (readmeOverview.summary || repo.desc || '');
                  }

                  let cleanSummary = cleanCandidate(rawSummary);

                  if (
                    !isVehicleDetector &&
                    (cleanSummary.includes('bounding boxes') ||
                      cleanSummary.includes('3D wireframe') ||
                      cleanSummary.includes('YOLO') ||
                      cleanSummary.includes('convolutional neural networks') ||
                      cleanSummary.includes('wyciągający współrzędne 3D aut'))
                  ) {
                    cleanSummary = cleanCandidate((lang === 'en' ? repo.desc : (repo.descPl || repo.desc)) || '');
                  }
                  const finalSummary = cleanSummary || cleanCandidate(repo.desc || '');

                  const secondaryCatLabels = (Array.isArray(repo.cat) ? repo.cat.slice(1) : [])
                    .map((key) => {
                      const spec = CATEGORIES[key];
                      return spec ? (lang === 'en' ? (spec.shortLabelEn || spec.labelEn) : (spec.shortLabelPl || spec.labelPl)) : '';
                    })
                    .filter(Boolean);

                  // Details list shows ONLY fields not already present in the shared header
                  // (header already displays language, category, stars, and relative updated date).
                  const metadataRows: Array<{ label: string; value: React.ReactNode }> = [];
                  if (secondaryCatLabels.length > 0) {
                    metadataRows.push({
                      label: lang === 'en' ? 'Also in' : 'Również w',
                      value: secondaryCatLabels.join(', '),
                    });
                  }
                  if (repo.createdYear) {
                    metadataRows.push({
                      label: lang === 'en' ? 'Year' : 'Rok',
                      value: <span className="tabular-nums">{repo.createdYear}</span>,
                    });
                  }
                  if (typeof repo.commitsCount === 'number' && repo.commitsCount > 0) {
                    metadataRows.push({
                      label: lang === 'en' ? 'Commits' : 'Commity',
                      value: <span className="tabular-nums">{repo.commitsCount}</span>,
                    });
                  }
                  if (readmeSpecs.type) {
                    metadataRows.push({ label: lang === 'en' ? 'Type' : 'Typ', value: readmeSpecs.type });
                  }
                  if (readmeSpecs.runtime) {
                    metadataRows.push({ label: lang === 'en' ? 'Runtime' : 'Środowisko', value: readmeSpecs.runtime });
                  }
                  if (readmeSpecs.target) {
                    metadataRows.push({ label: lang === 'en' ? 'Target' : 'Cel', value: readmeSpecs.target });
                  }
                  if (readmeSpecs.ui) {
                    metadataRows.push({ label: lang === 'en' ? 'UI' : 'Interfejs', value: readmeSpecs.ui });
                  }
                  if (readmeSpecs.storage) {
                    metadataRows.push({ label: lang === 'en' ? 'Storage' : 'Dane', value: readmeSpecs.storage });
                  }
                  if (repo.forkParent) {
                    metadataRows.push({
                      label: lang === 'en' ? 'Fork of' : 'Fork z',
                      value: (
                        <a
                          href={`https://github.com/${repo.forkParent}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-theme-accent hover:underline inline-flex items-center gap-1 break-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent rounded-[4px]"
                        >
                          <span className="font-mono text-[13px]">{repo.forkParent}</span>
                          <ExternalLink size={12} aria-hidden="true" className="shrink-0" />
                        </a>
                      ),
                    });
                  }

                  const rawStaticFeatures =
                    (lang === 'en' ? repo.featuresEn : repo.featuresPl) || repo.featuresPl || repo.featuresEn || [];
                  const filteredStaticList = rawStaticFeatures
                    .map((f) => stripMarkdownArtefacts(f, true))
                    .filter((f) => f && !isBoilerplateText(f));
                  const readmeFeatures = extractReadmeFeatures(activeReadmeSource);
                  const highlightsList =
                    readmeFeatures.length > 0 ? readmeFeatures : filteredStaticList;
                  const visibleHighlights = showAllFeatures ? highlightsList : highlightsList.slice(0, 3);
                  const hasMoreHighlights = highlightsList.length > 3;

                  const stackItems = Array.from(
                    new Set(
                      (repo.capabilities || [])
                        .map((c) => stripMarkdownArtefacts(c, false).trim())
                        .filter(Boolean)
                    )
                  );

                  return (
                    <div className="min-[900px]:grid min-[900px]:grid-cols-2 min-[900px]:gap-8 min-[900px]:items-start space-y-5 min-[900px]:space-y-0">
                      {/* Left Column: Intro Summary + Requirements & limits + Non-duplicated Details + Stack */}
                      <div className="space-y-5 min-w-0">
                        {finalSummary && (
                          <section>
                            <p
                              id={overviewSummaryId}
                              ref={summaryRef}
                              className={`text-[15.5px] sm:text-[16.5px] leading-relaxed text-[var(--text)] break-words ${
                                !showFullDescription ? 'line-clamp-4' : ''
                              }`}
                            >
                              {renderTextWithPlaceholders(finalSummary)}
                            </p>
                            {(isSummaryTruncated || showFullDescription) && (
                              <button
                                type="button"
                                onClick={() => setShowFullDescription((prev) => !prev)}
                                aria-expanded={showFullDescription}
                                aria-controls={overviewSummaryId}
                                className="mt-0.5 min-h-[44px] px-1 -ml-1 text-[14px] font-medium text-theme-accent hover:text-[var(--text)] inline-flex items-center gap-1 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent rounded-[6px]"
                              >
                                <span>
                                  {showFullDescription
                                    ? lang === 'en'
                                      ? 'Show less'
                                      : 'Pokaż mniej'
                                    : lang === 'en'
                                      ? 'Show more'
                                      : 'Pokaż więcej'}
                                </span>
                              </button>
                            )}
                          </section>
                        )}

                        {readmeOverview.constraints.length > 0 && (
                          <section
                            aria-label={lang === 'en' ? 'Requirements & limits' : 'Wymagania i ograniczenia'}
                            className="pt-3.5 border-t border-theme-border/70 space-y-1.5"
                          >
                            <h3 className="text-[13.5px] font-semibold text-[var(--text)]">
                              {lang === 'en' ? 'Requirements & limits' : 'Wymagania i ograniczenia'}
                            </h3>
                            <div
                              id={overviewConstraintsId}
                              ref={constraintsRef}
                              className={`text-[14px] leading-relaxed text-[var(--text-dim)] space-y-1 ${
                                !showAllConstraints ? 'line-clamp-3' : ''
                              }`}
                            >
                              {readmeOverview.constraints.length === 1 ? (
                                <p className="break-words">
                                  {renderTextWithPlaceholders(readmeOverview.constraints[0])}
                                </p>
                              ) : (
                                <ul className="space-y-1 pl-4 list-disc">
                                  {readmeOverview.constraints.map((item, idx) => (
                                    <li key={idx} className="break-words">
                                      {renderTextWithPlaceholders(item)}
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                            {(isConstraintsTruncated || showAllConstraints) && (
                              <button
                                type="button"
                                onClick={() => setShowAllConstraints((prev) => !prev)}
                                aria-expanded={showAllConstraints}
                                aria-controls={overviewConstraintsId}
                                className="min-h-[44px] px-1 -ml-1 text-[13.5px] font-medium text-theme-accent hover:text-[var(--text)] inline-flex items-center gap-1 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent rounded-[6px]"
                              >
                                <span>
                                  {showAllConstraints
                                    ? lang === 'en'
                                      ? 'Show less'
                                      : 'Pokaż mniej'
                                    : lang === 'en'
                                      ? 'Show more'
                                      : 'Pokaż więcej'}
                                </span>
                              </button>
                            )}
                          </section>
                        )}

                        {/* Plain Unboxed Metadata List (only fields NOT already in the header) */}
                        {metadataRows.length > 0 && (
                          <section
                            aria-label={lang === 'en' ? 'Repository details' : 'Szczegóły repozytorium'}
                            className="pt-4 border-t border-theme-border"
                          >
                            <dl className="grid grid-cols-[minmax(88px,auto)_minmax(0,1fr)] gap-x-4 gap-y-2 items-baseline">
                              {metadataRows.map((row) => (
                                <React.Fragment key={row.label}>
                                  <dt className="text-[13px] font-normal text-[var(--text-dim)] leading-snug">
                                    {row.label}
                                  </dt>
                                  <dd className="m-0 text-[14.5px] sm:text-[15px] font-medium text-[var(--text)] leading-snug break-words min-w-0">
                                    {row.value}
                                  </dd>
                                </React.Fragment>
                              ))}
                            </dl>
                          </section>
                        )}

                        {/* Stack */}
                        {stackItems.length > 0 && (
                          <section className="space-y-2.5 pt-4 border-t border-theme-border">
                            <h3 className="text-[15px] font-semibold text-[var(--text)]">
                              {lang === 'en' ? 'Stack' : 'Technologie'}
                            </h3>
                            <div className="tag-plain-list">
                              {stackItems.map((cap, i) => (
                                <span key={i} className="tag-plain">
                                  {cap}
                                </span>
                              ))}
                            </div>
                          </section>
                        )}
                      </div>

                      {/* Right Column: Highlights + Architecture */}
                      <div className="space-y-5 min-w-0">
                        {isLoadingReadme && !readmeContent && highlightsList.length === 0 ? (
                          <section
                            className="space-y-3 pt-4 min-[900px]:pt-0 border-t min-[900px]:border-t-0 border-theme-border min-h-[168px]"
                            aria-busy="true"
                            aria-label={lang === 'en' ? 'Loading highlights' : 'Ładowanie funkcji'}
                          >
                            <div className="skeleton h-5 w-32" />
                            <div className="skeleton h-10 w-full" />
                            <div className="skeleton h-10 w-full" />
                            <div className="skeleton h-10 w-5/6" />
                          </section>
                        ) : highlightsList.length > 0 ? (
                          <section className="space-y-2.5 pt-4 min-[900px]:pt-0 border-t min-[900px]:border-t-0 border-theme-border">
                            <h3 className="text-[15px] font-semibold text-[var(--text)]">
                              {lang === 'en' ? 'Highlights' : 'Najważniejsze funkcje'}
                            </h3>

                            <ul id={overviewHighlightsId} className="divide-y divide-theme-border/60">
                              {visibleHighlights.map((feature, idx) => (
                                <li key={idx} className="py-2.5 first:pt-1 flex items-start gap-2.5 min-w-0">
                                  <Check
                                    size={15}
                                    className="text-[var(--text-dim)] shrink-0 mt-1"
                                    aria-hidden="true"
                                  />
                                  <p
                                    className={`text-[15px] sm:text-[15.5px] text-[var(--text)] leading-relaxed break-words min-w-0 ${
                                      !showAllFeatures ? 'line-clamp-2 min-[900px]:line-clamp-none' : ''
                                    }`}
                                  >
                                    {renderFeatureWithLeadIn(feature)}
                                  </p>
                                </li>
                              ))}
                            </ul>

                            {hasMoreHighlights && (
                              <button
                                type="button"
                                onClick={() => setShowAllFeatures((prev) => !prev)}
                                aria-expanded={showAllFeatures}
                                aria-controls={overviewHighlightsId}
                                className="min-h-[44px] px-3.5 rounded-[8px] border border-theme-border bg-theme-bg2/60 hover:bg-theme-bg2 hover:border-theme-border-strong text-[13.5px] font-medium text-[var(--text)] inline-flex items-center gap-1.5 transition-colors cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent"
                              >
                                <span>
                                  {showAllFeatures
                                    ? lang === 'en'
                                      ? 'Show fewer'
                                      : 'Pokaż mniej'
                                    : lang === 'en'
                                      ? `Show all ${highlightsList.length}`
                                      : `Pokaż wszystkie (${highlightsList.length})`}
                                </span>
                                {showAllFeatures ? (
                                  <ChevronUp size={15} aria-hidden="true" />
                                ) : (
                                  <ChevronDown size={15} aria-hidden="true" />
                                )}
                              </button>
                            )}
                          </section>
                        ) : null}

                        <RepoArchitectureUml
                          repo={repo}
                          lang={lang}
                          readmeContent={readmeContent}
                          isLoadingReadme={isLoadingReadme}
                        />
                      </div>
                    </div>
                  );
                })()}

                {/* Single Provenance Line at very bottom of Overview tab */}
                {!repo.isPrivate && (
                  <div className="pt-4 mt-2 border-t border-theme-border space-y-2">
                    <div className="flex items-center gap-1.5 text-[13px] text-[var(--text-dim)]">
                      <span>
                        {lang === 'en'
                          ? 'Source: repository metadata and README'
                          : 'Źródło: metadane repozytorium i README'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowSourceInfoTooltip((prev) => !prev)}
                        aria-expanded={showSourceInfoTooltip}
                        aria-controls={overviewProvenanceId}
                        aria-label={lang === 'en' ? 'Source details' : 'Szczegóły źródła'}
                        className="min-w-[44px] min-h-[44px] -my-2 inline-flex items-center justify-center rounded-[6px] text-[var(--text-dim)] hover:text-[var(--text)] hover:bg-theme-bg2 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent"
                      >
                        <Info size={14} aria-hidden="true" />
                      </button>
                    </div>
                    {showSourceInfoTooltip && (
                      <p
                        id={overviewProvenanceId}
                        className="text-[13px] text-[var(--text-dim)] leading-relaxed max-w-2xl"
                      >
                        {lang === 'en'
                          ? `Overview details are derived deterministically from GitHub metadata and README documentation.${
                              repo.pushedAt ? ` Last repository push: ${formatDisplayDate(repo.pushedAt, lang)}.` : ''
                            }`
                          : `Szczegóły przeglądu są generowane deterministycznie z metadanych GitHub i dokumentacji README.${
                              repo.pushedAt ? ` Ostatnia zmiana w repozytorium: ${formatDisplayDate(repo.pushedAt, lang)}.` : ''
                            }`}
                      </p>
                    )}
                  </div>
                )}
              </div>
            ) : activeTab === 'code' && !repo.isPrivate ? (
              <div className="min-w-0 max-w-full">
                {isLoadingReadme ? (
                  <div className="readme readme--no-toc" aria-busy="true" aria-live="polite">
                    <div className="readme__body space-y-3">
                      <div className="h-6 w-48 bg-theme-bg2 animate-pulse rounded-[6px]" />
                      <div className="h-4 w-full bg-theme-bg2 animate-pulse rounded-[6px]" />
                      <div className="h-4 w-5/6 bg-theme-bg2 animate-pulse rounded-[6px]" />
                      <div className="h-28 w-full bg-theme-bg0 border border-theme-border animate-pulse rounded-[8px]" />
                      <div className="h-4 w-2/3 bg-theme-bg2 animate-pulse rounded-[6px]" />
                    </div>
                  </div>
                ) : sanitizedReadme ? (
                  <div className="min-w-0 relative">
                    <div className={`readme ${resolvedReadmeHeadings.length > 0 ? '' : 'readme--no-toc'}`}>
                      {resolvedReadmeHeadings.length > 0 && (
                        <nav
                          ref={tocNavRef}
                          aria-label={lang === 'en' ? 'Table of contents' : 'Spis treści'}
                          className="readme__toc"
                        >
                          <div className="readme__toc-heading">
                            {lang === 'en' ? 'Contents' : 'Spis treści'}
                          </div>
                          <a
                            href="#readme_top"
                            aria-current={activeHeadingId === '__intro__' ? 'true' : undefined}
                            onClick={(e) => {
                              e.preventDefault();
                              scrollToReadmeTop(true);
                            }}
                          >
                            {lang === 'en' ? 'Introduction' : 'Wstęp'}
                          </a>
                          {resolvedReadmeHeadings.map((h) => (
                            <a
                              key={h.id}
                              href={`#${h.id}`}
                              data-level={h.level}
                              aria-current={activeHeadingId === h.id ? 'true' : undefined}
                              onClick={(e) => {
                                e.preventDefault();
                                scrollToHeading(h.id);
                              }}
                            >
                              {h.text}
                            </a>
                          ))}
                        </nav>
                      )}

                      <div className="min-w-0">
                        <div className="hidden min-[900px]:flex items-center justify-end gap-2 pb-3 mb-4 border-b border-theme-border/60">
                          <button
                            type="button"
                            onClick={handleCopyFullReadme}
                            disabled={!sanitizedReadme}
                            className="h-8 px-2.5 rounded-[6px] border border-theme-border bg-theme-bg2 hover:border-[var(--border-strong)] hover:bg-theme-bg3 text-[var(--text-dim)] hover:text-[var(--text)] text-[11px] font-mono inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent"
                          >
                            {readmeCopied ? <Check size={13} className="text-[#34d399]" /> : <Copy size={13} />}
                            <span>{readmeCopied ? (lang === 'en' ? 'Copied' : 'Skopiowano') : (lang === 'en' ? 'Copy README' : 'Kopiuj README')}</span>
                          </button>
                          <a
                            href={computedRawReadmeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="h-8 px-2.5 rounded-[6px] border border-theme-border bg-theme-bg2 hover:border-[var(--border-strong)] hover:bg-theme-bg3 text-[var(--text-dim)] hover:text-[var(--text)] text-[11px] font-mono inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent"
                          >
                            <FileCode2 size={13} />
                            <span>{lang === 'en' ? 'View Raw' : 'Surowy plik'}</span>
                          </a>
                        </div>
                        <div ref={readmeBodyRef} className="readme__body markdown-body">
                        <ReadmeRenderContext.Provider value={readmeRenderContextValue}>
                          <Markdown
                            remarkPlugins={README_REMARK_PLUGINS}
                            rehypePlugins={rehypeReadmePlugins}
                            components={README_MARKDOWN_COMPONENTS}
                          >
                            {sanitizedReadme}
                          </Markdown>
                        </ReadmeRenderContext.Provider>
                      </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      id="readme_back_to_top_btn"
                      onClick={() => scrollToReadmeTop(true)}
                      aria-hidden={!showBackToTop}
                      tabIndex={showBackToTop ? 0 : -1}
                      aria-label={lang === 'en' ? 'Back to top' : 'Wróć na górę'}
                      data-tip={lang === 'en' ? 'Back to top' : 'Wróć na górę'}
                      className={`to-top ${showBackToTop ? 'is-visible' : ''} flex items-center justify-center rounded-[8px] border border-theme-border-strong bg-theme-bg2/95 hover:bg-theme-bg3 hover:border-theme-accent text-[var(--text)] shadow-lg backdrop-blur-sm cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent`}
                    >
                      <ArrowUp size={16} aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <div className="readme readme--no-toc">
                    <div className="py-12 px-6 text-center rounded-[8px] border border-dashed border-theme-border bg-theme-bg0/60 font-mono text-xs text-[var(--text-dim)] space-y-3">
                      <div className="flex items-center justify-center gap-2 text-[var(--text-dim)] font-bold uppercase tracking-wider">
                        <AlertTriangle size={16} className={readmeError ? 'text-amber-400' : 'text-[var(--text-dim)]'} />
                        <span>
                          {readmeError
                            ? (lang === 'en' ? 'Could not reach GitHub README' : 'Nie udało się pobrać README z GitHub')
                            : (lang === 'en' ? 'README.md file is missing' : 'Brak pliku README.md')}
                        </span>
                      </div>
                      <p className="text-[var(--text-dim)] text-xs font-sans leading-relaxed max-w-md mx-auto">
                        {readmeError
                          ? (lang === 'en'
                              ? 'Network or GitHub rate limit prevented loading README.md. You can retry below.'
                              : 'Błąd sieci lub limit GitHub uniemożliwił pobranie README.md. Spróbuj ponownie.')
                          : (lang === 'en'
                              ? 'This repository does not contain a README.md file on the main or master branch.'
                              : 'To repozytorium nie zawiera pliku dokumentacji README.md w gałęzi głównej.')}
                      </p>
                      <button
                        type="button"
                        onClick={() => setReadmeRetryTick((c) => c + 1)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-theme-bg2 hover:bg-theme-bg3 border border-theme-border-strong hover:border-theme-accent text-[var(--text)] text-[11px] font-mono uppercase tracking-wider cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent"
                      >
                        <RefreshCw size={12} />
                        <span>{lang === 'en' ? 'Retry Fetch' : 'Spróbuj ponownie'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : null}
            </div>
            </div>
            </>
            )}
          </div>

          {/* Footer (shown on Overview & README tabs; hidden completely on AI Chat tab) */}
          {activeTab !== 'ai' && (
          <div className="modal__footer modal__footer--repo bg-theme-bg1 border-t border-theme-border px-4 sm:px-6 py-2.5 sm:py-3.5 flex flex-wrap items-center justify-between gap-2.5 font-medium min-w-0">
            <div className="modal__footer-meta text-xs font-mono text-[var(--text-dim)] truncate">
              {repo.isPrivate ? (
                <span>
                  {lang === 'en' ? 'Private archive' : 'Prywatne archiwum'}
                </span>
              ) : repo.isFork ? (
                <span>
                  {repo.forkParent
                    ? `Fork · ${repo.forkParent}`
                    : (lang === 'en' ? 'Forked repository' : 'Sforkowane repozytorium')}
                </span>
              ) : (
                <span>
                  {activeTab === 'code' && sanitizedReadme
                    ? 'README.md'
                    : (lang === 'en' ? 'Public repository' : 'Repozytorium publiczne')}
                </span>
              )}
            </div>

            <a
              href={repo.url}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-primary min-h-[44px] sm:min-h-[40px] sm:h-10 short:min-h-[34px] short:h-8 px-[18px] inline-flex items-center justify-center gap-2 rounded-[8px] text-[13px] font-sans font-semibold cursor-pointer border-0 sm:ml-auto shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-theme-bg1 focus-visible:ring-theme-accent"
            >
              <span>{lang === 'en' ? 'Open on GitHub' : 'Otwórz na GitHub'}</span>
              <ExternalLink size={14} aria-hidden="true" />
            </a>
          </div>
          )}
        </motion.div>
      </motion.div>
      )}
    </AnimatePresence>
  );

  return (
    <>
      {!hideMinimizedDock && minimizedDock}
      {typeof document !== 'undefined' ? createPortal(fullModalPortal, document.body) : fullModalPortal}
    </>
  );
}
