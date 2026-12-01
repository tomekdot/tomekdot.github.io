/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, 
  Star, 
  ExternalLink, 
  Code, 
  FileText, 
  Copy, 
  Check, 
  Lock, 
  GitFork,
  Sparkles, 
  Bot, 
  Send, 
  Terminal, 
  RefreshCw, 
  Edit3, 
  Save, 
  CornerDownRight,
  AlertCircle,
  Key,
  Eye,
  EyeOff,
  Trash2,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  CheckCircle,
  CheckCircle2,
  Info,
  BookOpen,
  Database,
  Cpu,
  Layers,
  AlertTriangle,
  Camera,
  Square,
  Calendar,
  Boxes,
  Minus,
  FolderGit2,
  Minimize2,
  Maximize2
} from 'lucide-react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeRaw from 'rehype-raw';
import { Repository } from '../types';
import { CATEGORIES, getLanguageColor } from '../data';
import RepoArchitectureUml, { renderInlineMarkdown, extractReadmeFeatures } from './RepoArchitectureUml';
import MarqueeText from './MarqueeText';
import ChatMessageView from './ChatMessageView';
import { safeIsoDate } from '../lib/repoUtils';
import { 
  detectAIProvider, 
  getLocalAIKey, 
  setLocalAIKey, 
  clearLocalAIKey, 
  getLocalAIModel, 
  getLocalAIProvider,
  getLocalAIBaseUrl,
  getSessionTokenLimit,
  setSessionTokenLimit,
  getMaxOutputTokens,
  setMaxOutputTokens,
  getSessionTokensUsed,
  addSessionTokensUsed,
  resetSessionTokensUsed,
  isSessionQuotaExhausted,
  getSavedQuotaStatus,
  setSavedQuotaStatus,
  QuotaCheckStatus,
  PROVIDERS_CONFIG, 
  AIProviderId,
  AIProviderInfo 
} from '../lib/apiKeyStorage';
import { 
  handleClientSideAiFallback, 
  generateClientSideSummary, 
  validateAiKeyLive,
  localizeQuotaCheckStatus,
  streamAiChat,
  StreamAiError,
  classifyWithDecisionModel,
  DecisionRouteResult,
  TokenUsage,
  HAS_BACKEND 
} from '../lib/clientAi';

import AnimatedNumber from './AnimatedNumber';
import { formatGitHubStars, pluralizePolish } from '../lib/pluralize';
import { useFocusTrap } from '../hooks/useFocusTrap';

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

interface RepoModalProps {
  repo: Repository | null;
  onClose: () => void;
  lang: 'en' | 'pl';
  onUpdateRepo?: (updatedRepo: Repository) => void;
  isMinimized?: boolean;
  hideMinimizedDock?: boolean;
  onMinimize?: () => void;
  onRestore?: () => void;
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

const InAnchorContext = React.createContext<boolean>(false);

function ReadmeImageRenderer({ src, alt, width, height, repo, lang, ...props }: ReadmeImageProps) {
  const isInAnchor = React.useContext(InAnchorContext);
  const [hasError, setHasError] = useState(false);
  const [candidateIndex, setCandidateIndex] = useState(0);

  const match = repo?.url?.match(/github\.com\/([^/]+)\/([^/]+)/);
  const owner = match ? match[1] : (repo?.forkParent ? repo.forkParent.split('/')[0] : 'tomekdot');
  const actualName = match ? match[2] : (repo?.forkParent ? repo.forkParent.split('/')[1] : repo?.name || '');

  // Calculate candidate source URLs across branches and forks
  const candidateUrls = React.useMemo(() => {
    if (!src) return [];
    
    // Prevent any local file:// attempts which trigger browser security errors on https://
    if (src.startsWith('file:') || src.startsWith('file:///')) {
      return [];
    }

    if (src.startsWith('data:') || src.startsWith('blob:')) {
      return [src];
    }

    const cleanPath = src.replace(/^\.?\/+/, '');

    if (src.startsWith('http://') || src.startsWith('https://')) {
      if (src.includes('github.com') && src.includes('/blob/')) {
        const rawGithub = src.replace('github.com', 'raw.githubusercontent.com').replace('/blob/', '/');
        return [rawGithub, src];
      }
      return [src];
    }

    const preferredBranch = repo?.defaultBranch || (
      ['tm-green-timer', 'pomodoro-plugin-dev', 'pursuit-maps'].includes(actualName.toLowerCase()) ? 'master' :
      actualName.toLowerCase() === 'tomekdot' ? 'dev' : 'main'
    );
    const branches = preferredBranch === 'master' 
      ? ['master', 'main', 'dev', 'develop', 'HEAD']
      : preferredBranch === 'dev'
        ? ['dev', 'main', 'master', 'develop', 'HEAD']
        : ['main', 'master', 'dev', 'develop', 'HEAD'];

    const list: string[] = [];
    for (const b of branches) {
      list.push(`https://raw.githubusercontent.com/${owner}/${actualName}/${b}/${cleanPath}`);
    }

    if (owner !== 'tomekdot') {
      for (const b of branches) {
        list.push(`https://raw.githubusercontent.com/tomekdot/${actualName}/${b}/${cleanPath}`);
      }
    }

    if (repo?.forkParent) {
      const parts = repo.forkParent.split('/');
      if (parts.length === 2) {
        for (const b of branches) {
          list.push(`https://raw.githubusercontent.com/${parts[0]}/${parts[1]}/${b}/${cleanPath}`);
        }
      }
    }

    return list;
  }, [src, owner, actualName, repo?.forkParent, repo?.defaultBranch]);

  // Compute direct GitHub web link to view the image
  const githubFileUrl = React.useMemo(() => {
    if (!src || src.startsWith('file:') || src.startsWith('file:///')) return repo?.url || '#';
    if (src.startsWith('data:') || src.startsWith('blob:')) return repo?.url || '#';
    if (src.startsWith('http://') || src.startsWith('https://')) return src;
    const cleanPath = src.replace(/^\.?\/+/, '');
    const preferredBranch = repo?.defaultBranch || (
      ['tm-green-timer', 'pomodoro-plugin-dev', 'pursuit-maps'].includes(actualName.toLowerCase()) ? 'master' :
      actualName.toLowerCase() === 'tomekdot' ? 'dev' : 'main'
    );
    return `https://github.com/${owner}/${actualName}/blob/${preferredBranch}/${cleanPath}`;
  }, [src, owner, actualName, repo?.url, repo?.defaultBranch]);

  const currentSrc = candidateUrls[candidateIndex] || src || '';

  const handleImgError = () => {
    if (candidateIndex + 1 < candidateUrls.length) {
      setCandidateIndex(prev => prev + 1);
    } else {
      setHasError(true);
    }
  };

  if (!src) return null;

  // Render a clean fallback banner if the image cannot be loaded from remote
  if (hasError) {
    const cleanPath = src.replace(/^\.?\/+/, '');
    const isBadge = src.includes('img.shields.io') || src.includes('badge') || (width && Number(width) < 100);
    
    if (isBadge) {
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 mx-0.5 bg-theme-bg2 border border-theme-border text-[11px] font-mono text-[var(--text-dim)]">
          <span>🏷️ {alt || cleanPath}</span>
        </span>
      );
    }

    if (isInAnchor) {
      return (
        <span className="my-2 p-2 border border-dashed border-theme-border bg-theme-bg0/80 inline-flex items-center gap-2 text-xs font-mono text-[var(--text-dim)]">
          <span>📸 {alt || cleanPath}</span>
        </span>
      );
    }

    return (
      <span className="my-3 p-3.5 border border-dashed border-theme-border bg-theme-bg0/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-mono w-full">
        <span className="flex items-center gap-2.5 min-w-0">
          <span className="p-2 bg-theme-bg2 border border-theme-border text-theme-accent shrink-0 flex items-center justify-center">
            <Camera size={16} />
          </span>
          <span className="truncate block">
            <span className="text-[var(--text)] font-bold flex items-center gap-1.5">
              <span>📸 {alt || (lang === 'pl' ? 'Zrzut ekranu / Grafika z repozytorium' : 'Repository Screenshot / Image')}</span>
            </span>
            <span className="text-[11px] text-[var(--text-dim)] truncate font-mono block">
              {cleanPath}
            </span>
          </span>
        </span>
        <a
          href={githubFileUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-theme-bg2 hover:bg-theme-bg3 border border-theme-border hover:border-theme-accent text-theme-accent text-[11px] font-mono transition-colors shrink-0 whitespace-nowrap"
        >
          <span>{lang === 'pl' ? 'Otwórz grafikę w GitHub' : 'View on GitHub'}</span>
          <ExternalLink size={12} />
        </a>
      </span>
    );
  }

  const imgElement = (
    <img
      src={currentSrc}
      alt={alt || ''}
      width={width}
      height={height}
      loading="lazy"
      referrerPolicy="no-referrer"
      className="max-w-full h-auto inline-block border border-editorial-border/40 group-hover:border-editorial-accent transition-colors align-middle"
      onError={handleImgError}
      {...props}
    />
  );

  return (
    <span className="my-1.5 inline-block max-w-full align-middle">
      {isInAnchor ? (
        imgElement
      ) : (
        <a 
          href={githubFileUrl} 
          target="_blank" 
          rel="noopener noreferrer"
          title={lang === 'pl' ? 'Kliknij, aby otworzyć w GitHub' : 'Click to open in GitHub'}
          className="group inline-block relative cursor-pointer"
        >
          {imgElement}
        </a>
      )}
      {alt && !['', 'Documentation', 'License', 'License: MIT', 'Discord', 'Hermes Agent'].includes(alt.trim()) && !alt.startsWith('http') && (
        <span className="block text-[11px] font-mono text-editorial-muted mt-1 text-center">
          {alt}
        </span>
      )}
    </span>
  );
}

interface ReadmeCodeBlockProps {
  children: any;
  lang: 'en' | 'pl';
}

function ReadmeCodeBlock({ children, lang }: ReadmeCodeBlockProps) {
  const [copied, setCopied] = useState(false);
  // Na telefonie domyślnie włączone zawijanie, żeby nic nie wychodziło poza ramkę
  const [isWrapped, setIsWrapped] = useState(false);

  const extractText = (node: any): string => {
    if (!node) return '';
    if (typeof node === 'string') return node;
    if (typeof node === 'number') return String(node);
    if (Array.isArray(node)) return node.map(extractText).join('');
    if (node?.props?.children) return extractText(node.props.children);
    return '';
  };

  const rawCode = extractText(children);

  const handleCopy = () => {
    if (!rawCode) return;
    navigator.clipboard.writeText(rawCode).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }).catch(() => {});
  };

  return (
    <div className="my-3 w-full max-w-full min-w-0 border border-theme-border bg-theme-bg0 overflow-hidden">
      <div className="flex items-center justify-between px-3 py-1.5 bg-theme-bg2 border-b border-theme-border text-[11px] font-mono text-[var(--text-dim)] select-none">
        <span className="uppercase tracking-wider font-semibold text-emerald-400 flex items-center gap-1.5 shrink-0">
          <Code size={11} className="text-emerald-400 shrink-0" />
          <span>CODE / STRUCTURE</span>
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setIsWrapped(prev => !prev)}
            className={`px-1.5 py-0.5 border text-[11px] uppercase tracking-wider transition-colors cursor-pointer shrink-0 ${
              isWrapped
                ? 'bg-theme-accent/20 border-theme-accent text-theme-accent font-bold'
                : 'border-theme-border hover:border-theme-accent/60 text-[var(--text-dim)] hover:text-white'
            }`}
          >
            {isWrapped ? (lang === 'en' ? 'Wrap: On' : 'Zawijanie: Wł') : (lang === 'en' ? 'Wrap' : 'Zawijaj')}
          </button>
          {rawCode && (
            <button
              type="button"
              onClick={handleCopy}
              className="px-1.5 py-0.5 border border-theme-border hover:border-theme-accent text-[var(--text-dim)] hover:text-white text-[11px] uppercase tracking-wider flex items-center gap-1 transition-colors cursor-pointer shrink-0"
            >
              {copied ? (
                <>
                  <Check size={10} className="text-emerald-400" />
                  <span className="text-emerald-400 font-bold">{lang === 'en' ? 'Copied' : 'Skopiowano'}</span>
                </>
              ) : (
                <>
                  <Copy size={10} />
                  <span>{lang === 'en' ? 'Copy' : 'Kopiuj'}</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Padding na zewnętrznym wrapperze, nie na pre: wtedy tekst ma margines z obu stron */}
      <div className="px-4 py-3.5 min-w-0 w-full">
        <pre
          className={`m-0 font-mono text-xs text-emerald-400 leading-relaxed select-text min-w-0 max-w-full ${
            isWrapped ? 'whitespace-pre-wrap break-all' : 'whitespace-pre overflow-x-auto'
          }`}
        >
          <code translate="no" className="notranslate">
            {children}
          </code>
        </pre>
      </div>
    </div>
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

export default function RepoModal({ 
  repo: inputRepo, 
  onClose, 
  lang, 
  onUpdateRepo,
  isMinimized = false,
  hideMinimizedDock = false,
  onMinimize,
  onRestore
}: RepoModalProps) {
  const lastRepoRef = useRef<Repository | null>(null);
  if (inputRepo) lastRepoRef.current = inputRepo;
  const repo = inputRepo ?? lastRepoRef.current;
  const isOpen = Boolean(inputRepo);

  const [activeTab, setActiveTab] = useState<'info' | 'code' | 'ai'>('info');
  const modalWindowRef = useRef<HTMLDivElement>(null);

  // Mobile stat tiles collapse toggle
  const [showStats, setShowStats] = useState(true);

  useFocusTrap(isOpen && !isMinimized, modalWindowRef, onClose);

  // Dynamic README
  const [readmeContent, setReadmeContent] = useState<string | null>(null);
  const [isLoadingReadme, setIsLoadingReadme] = useState(false);
  const [readmeError, setReadmeError] = useState<boolean>(false);
  const [readmeRetryTick, setReadmeRetryTick] = useState(0);
  const [isShortTitleExpanded, setIsShortTitleExpanded] = useState(false);
  
  // Local API Key & Universal Model Configuration State
  const [localApiKey, setLocalApiKey] = useState<string>('');
  const [apiKeyInput, setApiKeyInput] = useState<string>('');
  const [selectedProviderId, setSelectedProviderId] = useState<AIProviderId>('unknown');
  const [selectedModel, setSelectedModel] = useState<string>('');
  const [customModelInput, setCustomModelInput] = useState<string>('');
  const [isCustomModelMode, setIsCustomModelMode] = useState<boolean>(false);
  const [customBaseUrl, setCustomBaseUrl] = useState<string>('');
  const [showApiKeyConfig, setShowApiKeyConfig] = useState<boolean>(false);
  const [showKeySecret, setShowKeySecret] = useState<boolean>(false);
  const [sessionOnlyKey, setSessionOnlyKey] = useState<boolean>(false);
  const [keyStatusFeedback, setKeyStatusFeedback] = useState<string | null>(null);
  const [serverConfigStatus, setServerConfigStatus] = useState<{ hasServerKey: boolean; supportedProviders?: string[]; serverDefault?: string } | null>(null);
  const [quotaCheckStatus, setQuotaCheckStatus] = useState<QuotaCheckStatus | null>(() => getSavedQuotaStatus());
  const [isCheckingKey, setIsCheckingKey] = useState<boolean>(false);
  const [sessionTokenLimitInput, setSessionTokenLimitInput] = useState<string>(() => {
    const val = getSessionTokenLimit();
    return val ? String(val) : '';
  });
  const [maxOutputTokensInput, setMaxOutputTokensInput] = useState<string>(() => {
    const val = getMaxOutputTokens();
    return val ? String(val) : '';
  });
  const [tokensUsedSession, setTokensUsedSession] = useState<number>(() => getSessionTokensUsed());

  // Derived active and detected provider metadata
  const detectedFromInput = React.useMemo(() => detectAIProvider(apiKeyInput), [apiKeyInput]);
  const detectedFromSaved = React.useMemo(() => detectAIProvider(localApiKey), [localApiKey]);

  const effectiveProviderInfo: AIProviderInfo = React.useMemo(() => {
    if (selectedProviderId && selectedProviderId !== 'unknown' && PROVIDERS_CONFIG[selectedProviderId]) {
      return PROVIDERS_CONFIG[selectedProviderId];
    }
    if (apiKeyInput.trim()) {
      return detectedFromInput;
    }
    if (localApiKey.trim()) {
      return detectedFromSaved;
    }
    return PROVIDERS_CONFIG.unknown;
  }, [selectedProviderId, apiKeyInput, localApiKey, detectedFromInput, detectedFromSaved]);

  const savedProvider = React.useMemo(() => {
    const savedId = getLocalAIProvider();
    if (savedId && savedId !== 'unknown' && PROVIDERS_CONFIG[savedId]) {
      return PROVIDERS_CONFIG[savedId];
    }
    return detectAIProvider(localApiKey);
  }, [localApiKey]);

  const activeModel = (isCustomModelMode && customModelInput.trim()) 
    ? customModelInput.trim() 
    : (selectedModel || effectiveProviderInfo.defaultModel);

  // AI Summary State
  const [isGeneratingSummary, setIsGeneratingSummary] = useState(false);
  const [summaryStatusMessage, setSummaryStatusMessage] = useState<string | null>(null);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [customDescPl, setCustomDescPl] = useState('');
  const [customDescEn, setCustomDescEn] = useState('');
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [keyFeatures, setKeyFeatures] = useState<string[]>([]);
  const [techHighlights, setTechHighlights] = useState<string>('');

  // AI Chat Terminal State
  const [chatMessages, setChatMessages] = useState<Array<{
    id?: string;
    role: 'user' | 'assistant' | 'system';
    text: string;
    time: string;
    provider?: string;
    sourcesUsed?: string[];
    usage?: TokenUsage;
  }>>([]);
  const [chatInput, setChatInput] = useState('');
  const [isChatLoading, setIsChatLoading] = useState(false);
  const [showSourcesPanel, setShowSourcesPanel] = useState(false);
  const [showContextInspector, setShowContextInspector] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const chatMessagesContainerRef = useRef<HTMLDivElement>(null);
  const chatTextareaRef = useRef<HTMLTextAreaElement>(null);
  const modalBodyRef = useRef<HTMLDivElement>(null);
  const [showBottomFade, setShowBottomFade] = useState(false);
  const chatAbortControllerRef = useRef<AbortController | null>(null);

  const syncBottomFade = React.useCallback(() => {
    const el = modalBodyRef.current;
    if (!el || activeTab === 'ai') {
      setShowBottomFade(false);
      return;
    }
    const remaining = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowBottomFade(remaining > 10);
  }, [activeTab]);

  useEffect(() => {
    const el = modalBodyRef.current;
    if (!el || !isOpen || isMinimized || activeTab === 'ai') {
      setShowBottomFade(false);
      return;
    }
    const rafId = window.requestAnimationFrame(syncBottomFade);
    let ro: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(syncBottomFade);
      ro.observe(el);
    }
    window.addEventListener('resize', syncBottomFade);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('resize', syncBottomFade);
    };
  }, [isOpen, isMinimized, activeTab, repo?.name, showStats, isLoadingReadme, readmeContent, syncBottomFade]);

  // Auto-grow repo chat textarea proportionally to viewport height
  useEffect(() => {
    const resize = () => {
      const el = chatTextareaRef.current;
      if (!el) return;
      el.style.height = 'auto';
      const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
      const isShortViewport = vh <= 539;
      const minHeight = isShortViewport ? 34 : 40;
      const maxHeight = isShortViewport
        ? Math.max(64, Math.min(88, Math.floor(vh * 0.19)))
        : Math.max(88, Math.min(128, Math.floor(vh * 0.17)));
      const nextHeight = Math.min(maxHeight, Math.max(minHeight, el.scrollHeight));
      el.style.height = `${nextHeight}px`;
      el.style.overflowY = el.scrollHeight > maxHeight ? 'auto' : 'hidden';
    };
    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, [chatInput, activeTab, repo?.name, isMinimized]);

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
        role: 'assistant',
        text: lang === 'en' ? '⏹️ _[AI response stopped by user]_' : '⏹️ _[Odpowiedź AI zatrzymana przez użytkownika]_',
        time: timeStr
      }
    ]);
  };
  
  const currentRepoName = repo ? getRepoName(repo) : '';
  const prevRepoNameRef = useRef<string>('');

  const sanitizedReadme = React.useMemo(() => {
    return sanitizeReadmeMarkdown(readmeContent);
  }, [readmeContent]);

  // Load and sync local API key and server status whenever modal opens / repo changes
  useEffect(() => {
    const key = getLocalAIKey();
    const model = getLocalAIModel();
    const prov = getLocalAIProvider();
    const baseUrl = getLocalAIBaseUrl();

    setLocalApiKey(key);
    setApiKeyInput(key);
    setSelectedProviderId(prov && prov !== 'unknown' ? prov : 'unknown');
    setCustomBaseUrl(baseUrl || '');
    setSelectedModel(model || '');
    if (model) {
      const isKnown = prov && PROVIDERS_CONFIG[prov]?.availableModels.some(m => m.id === model);
      setIsCustomModelMode(!isKnown);
      setCustomModelInput(isKnown ? '' : model);
    } else {
      setIsCustomModelMode(false);
      setCustomModelInput('');
    }
    setTokensUsedSession(getSessionTokensUsed());

    if (HAS_BACKEND) {
      fetch('/api/ai/config-status')
        .then(res => res.json())
        .then(data => setServerConfigStatus(data))
        .catch(() => {});
    }
  }, [repo?.name]);

  // Update selected model when detected provider changes if input is modified and no explicit selection was made
  useEffect(() => {
    if (apiKeyInput && selectedProviderId === 'unknown') {
      const detected = detectAIProvider(apiKeyInput);
      if (detected.id !== 'unknown') {
        setSelectedProviderId(detected.id);
        if (!selectedModel) {
          setSelectedModel(detected.defaultModel);
        }
      }
    }
  }, [apiKeyInput, selectedProviderId, selectedModel]);

  // Ensure active tab is valid for private repositories
  useEffect(() => {
    if (repo?.isPrivate && activeTab === 'code') {
      setActiveTab('info');
    }
  }, [repo?.isPrivate, activeTab]);

  // Sync descriptions and AI chat welcome when repo changes
  useEffect(() => {
    if (chatAbortControllerRef.current) {
      chatAbortControllerRef.current.abort();
      chatAbortControllerRef.current = null;
      setIsChatLoading(false);
    }
    if (repo) {
      setIsShortTitleExpanded(false);
      setCustomDescPl(repo.longDescPl || repo.descPl || repo.desc || '');
      setCustomDescEn(repo.longDescEn || repo.desc || '');
      setSummaryError(null);
      setSummaryStatusMessage(null);
      setKeyFeatures([]);
      setTechHighlights('');

      const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      setChatMessages([
        {
          role: 'system',
          text: lang === 'en'
            ? `⚡ **TOMEKDOT REPO TERMINAL AI** // Context: \`${repo.name}\` (${repo.lang || 'Code'})\n\nGoogle Gemini & Local PC Assistant ready (Google AI Studio / Ollama / LM Studio). Click any quick prompt below or ask about how this project works, installation, usage, or architecture!`
            : `⚡ **TERMINAL ASYSTENTA AI TOMEKDOT** // Kontekst: \`${repo.name}\` (${repo.lang || 'Kod'})\n\nAsystent Google Gemini i Silników Lokalnych gotowy (Google AI Studio / Ollama / LM Studio). Wybierz szybkie pytanie poniżej lub zapytaj o działanie projektu, instalację, użycie i architekturę!`,
          time: timeStr,
        }
      ]);
    }
  }, [repo?.name, lang]);

  // Scroll chat to bottom (only inside chat messages container, avoiding parent modal shifts)
  useEffect(() => {
    if (activeTab === 'ai' && chatMessagesContainerRef.current) {
      chatMessagesContainerRef.current.scrollTop = chatMessagesContainerRef.current.scrollHeight;
    }
  }, [chatMessages, activeTab, isChatLoading]);

  // Ensure modal body stays properly at top on tab changes
  useEffect(() => {
    if (modalBodyRef.current) {
      modalBodyRef.current.scrollTop = 0;
    }
  }, [activeTab]);

  // Verify API Key & Quota live
  const handleCheckApiKeyQuota = async (overrideKey?: string, overrideProv?: AIProviderId, overrideModel?: string, overrideUrl?: string) => {
    setIsCheckingKey(true);
    try {
      const keyToCheck = overrideKey !== undefined ? overrideKey.trim() : (apiKeyInput.trim() || getLocalAIKey());
      const provToCheck = overrideProv || (selectedProviderId !== 'unknown' ? selectedProviderId : detectAIProvider(keyToCheck).id);
      const modelToCheck = overrideModel || ((isCustomModelMode && customModelInput.trim()) ? customModelInput.trim() : activeModel);
      const urlToCheck = overrideUrl !== undefined ? overrideUrl : customBaseUrl.trim();

      const result = await validateAiKeyLive({
        apiKey: keyToCheck,
        provider: provToCheck,
        model: modelToCheck,
        baseUrl: urlToCheck,
        siteLang: lang,
      });
      setQuotaCheckStatus(result);
      return result;
    } finally {
      setIsCheckingKey(false);
    }
  };

  // Save / Clear local API Key and model configuration
  const handleSaveApiKey = async () => {
    const trimmedKey = apiKeyInput.trim();
    const provider = selectedProviderId !== 'unknown' ? selectedProviderId : detectAIProvider(trimmedKey).id;
    const providerConfig = PROVIDERS_CONFIG[provider] || PROVIDERS_CONFIG.unknown;
    const isLocalOrCustom = provider === 'ollama' || provider === 'lmstudio' || provider === 'custom' || providerConfig.requiresKey === false;

    const parsedLimit = sessionTokenLimitInput.trim() ? Number(sessionTokenLimitInput.trim()) : null;
    setSessionTokenLimit(parsedLimit && parsedLimit > 0 ? parsedLimit : null);
    const parsedMaxOut = maxOutputTokensInput.trim() ? Number(maxOutputTokensInput.trim()) : null;
    setMaxOutputTokens(parsedMaxOut && parsedMaxOut > 0 ? parsedMaxOut : null);

    if (!trimmedKey && !isLocalOrCustom) {
      clearLocalAIKey();
      setLocalApiKey('');
      setSelectedModel('');
      setCustomBaseUrl('');
      setSelectedProviderId('unknown');
      setQuotaCheckStatus(null);
      setKeyStatusFeedback(lang === 'en' ? 'Custom API key removed. Token limits saved.' : 'Usunięto klucz API. Limity tokenów zapisane.');
    } else {
      const modelToSave = (isCustomModelMode && customModelInput.trim()) 
        ? customModelInput.trim() 
        : (selectedModel || providerConfig.defaultModel);
      const effectiveBaseUrl = customBaseUrl.trim() || providerConfig.defaultBaseUrl || '';

      setLocalAIKey(trimmedKey, sessionOnlyKey, modelToSave, provider, effectiveBaseUrl);
      setLocalApiKey(trimmedKey);
      setSelectedModel(modelToSave);
      setSelectedProviderId(provider);

      setKeyStatusFeedback(
        lang === 'en'
          ? `✅ Saved ${providerConfig.name} (${modelToSave}). Verifying key & quota...`
          : `✅ Zapisano ${providerConfig.name} (${modelToSave}). Sprawdzam klucz i limit quota...`
      );

      const check = await handleCheckApiKeyQuota(trimmedKey, provider, modelToSave, effectiveBaseUrl);
      if (check?.valid) {
        setKeyStatusFeedback(
          lang === 'en'
            ? `✅ Verified: ${check.providerLabel || providerConfig.name} (${check.resolvedModel || modelToSave})`
            : `✅ Klucz działa! ${check.providerLabel || providerConfig.name} (model: ${check.resolvedModel || modelToSave})`
        );
      } else if (check) {
        setKeyStatusFeedback(`⚠️ ${check.message}`);
      }
    }
    setTimeout(() => setKeyStatusFeedback(null), 6500);
  };

  const handleClearApiKey = () => {
    clearLocalAIKey();
    setLocalApiKey('');
    setApiKeyInput('');
    setSelectedModel('');
    setCustomModelInput('');
    setCustomBaseUrl('');
    setIsCustomModelMode(false);
    setSelectedProviderId('unknown');
    setQuotaCheckStatus(null);
    setSavedQuotaStatus(null);
    setKeyStatusFeedback(lang === 'en' ? '🗑️ AI configuration cleared from browser storage.' : '🗑️ Konfiguracja AI została usunięta z pamięci przeglądarki.');
    setTimeout(() => setKeyStatusFeedback(null), 4000);
  };

  // Generate Archival Summary directly inside AI Terminal
  const handleGenerateArchivalSummaryInChat = async () => {
    if (!repo || isChatLoading) return;

    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setChatMessages(prev => [
      ...prev,
      { 
        role: 'user', 
        text: lang === 'en' ? '✨ Generate comprehensive archival summary and technical breakdown' : '✨ Wygeneruj pełny opis archiwalny i zestawienie funkcji', 
        time: timeStr 
      }
    ]);
    setIsChatLoading(true);

    const activeKey = getLocalAIKey() || apiKeyInput.trim();
    const activeBaseUrl = getLocalAIBaseUrl() || customBaseUrl;
    const activeProvider = (getLocalAIProvider() && getLocalAIProvider() !== 'unknown') ? getLocalAIProvider() : (effectiveProviderInfo.id || detectAIProvider(activeKey).id);
    const activeModelToUse = (isCustomModelMode && customModelInput.trim()) ? customModelInput.trim() : (getLocalAIModel() || activeModel);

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
        let fullMarkdown = `### 📋 **${lang === 'en' ? 'Archival Summary' : 'Szczegółowy Opis Archiwalny'}**\n\n${clientSummary.summary}\n\n`;
        
        if (clientSummary.keyFeatures && clientSummary.keyFeatures.length > 0) {
          fullMarkdown += `#### ⚡ **${lang === 'en' ? 'Key Features & Capabilities:' : 'Kluczowe Funkcje i Możliwości:'}**\n` + 
            clientSummary.keyFeatures.map((f: string) => `- ${f}`).join('\n') + '\n\n';
        }

        if (clientSummary.technicalHighlights) {
          fullMarkdown += `#### ⚙️ **${lang === 'en' ? 'Technical Highlights:' : 'Aspekty Techniczne:'}**\n${clientSummary.technicalHighlights}\n`;
        }

        setChatMessages(prev => [
          ...prev,
          { role: 'assistant', text: fullMarkdown, time: replyTime },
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
            role: 'assistant', 
            text: `> ⚠️ **BŁĄD GENEROWANIA OPISU:** ${err.message || 'Nie udało się połączyć z modelem AI.'}\n\n*Wskazówka: Możesz dodać własny klucz Google Gemini w zakładce u góry (🔑 Konfiguracja AI).*`, 
            time: replyTime 
          },
        ]);
      }
    };

    const isSummaryLocalEngine = activeProvider === 'ollama' || activeProvider === 'lmstudio' || effectiveProviderInfo.requiresKey === false;
    if (!HAS_BACKEND || isSessionQuotaExhausted() || (!isSummaryLocalEngine && !activeKey && !serverConfigStatus?.hasServerKey)) {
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
          setTokensUsedSession(addSessionTokensUsed(data.usage.totalTokens));
        }
        const summaryText = lang === 'en' ? (data.summaryEn || data.summaryPl) : (data.summaryPl || data.summaryEn);
        let fullMarkdown = `### 📋 **${lang === 'en' ? 'Archival Summary' : 'Szczegółowy Opis Archiwalny'}**\n\n${summaryText}\n\n`;
        
        if (data.keyFeatures && data.keyFeatures.length > 0) {
          fullMarkdown += `#### ⚡ **${lang === 'en' ? 'Key Features & Capabilities:' : 'Kluczowe Funkcje i Możliwości:'}**\n` + 
            data.keyFeatures.map((f: string) => `- ${f}`).join('\n') + '\n\n';
        }

        if (data.technicalHighlights) {
          fullMarkdown += `#### ⚙️ **${lang === 'en' ? 'Technical Highlights:' : 'Aspekty Techniczne:'}**\n${data.technicalHighlights}\n`;
        }

        setChatMessages(prev => [
          ...prev,
          { role: 'assistant', text: fullMarkdown, time: replyTime, provider: data.provider, usage: data.usage },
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
            role: 'assistant',
            text: `⚠️ **${lang === 'en' ? 'API Key Error' : 'Błąd Klucza API'} (${response.status}):** ${data.error || 'Invalid key'}\n\n${data.hint ? `💡 *${data.hint}*` : ''}`,
            time: replyTime,
            provider: `GEMINI ERROR (${response.status})`,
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
    setShowApiKeyConfig(true);
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const guideMsg = lang === 'en'
      ? `### 🔑 **Quick Guide: Google Gemini (` + '`AIza...`' + ` & Vertex Express ` + '`AQ....`' + `) Keys & Quota**\n\nGoogle provides free API keys for Gemini Flash and Vertex AI Express Mode:\n\n1. **Google AI Studio**: Go to [aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey) (` + '`AIzaSy...`' + ` or ` + '`AQ....`' + `).\n2. **Paste & Verify**: Paste your key into **"API Key"** above and click **"Save Locally"** or **"Check Key & Quota"**.\n3. **Token Budget**: You can set a **Session Token Quota Limit** and **Max Output Tokens** right in the setup panel. Offline Mode (` + '`AUTONOMOUS KNOWLEDGE`' + `) will **only** trigger automatically when tokens/quota run out (` + '`429`' + ` or your session limit is reached).`
      : `### 🔑 **Przewodnik: Klucze Google Gemini (` + '`AIza...`' + ` i Vertex Express ` + '`AQ....`' + `) oraz Limity Tokenów**\n\nObsługiwane są zarówno klasyczne klucze Google AI Studio (` + '`AIzaSy...`' + `), jak i nowe klucze Google Cloud / Vertex Express (` + '`AQ....`' + `):\n\n1. **Pobierz klucz**: Wejdź na [aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey) lub Google Cloud Vertex Express.\n2. **Wklej i Sprawdź**: Wklej klucz w pole **"Klucz API"** powyżej i kliknij **"Zapisz Lokalnie"** lub **"Sprawdź Klucz & Limity"**, aby zobaczyć status quota.\n3. **Limity tokenów**: Możesz wpisać własny **Limit Tokenów Sesji** oraz **Maks. Tokenów Odpowiedzi**. Tryb Offline (` + '`AUTONOMOUS KNOWLEDGE`' + `) włączy się **dopiero wtedy, gdy zabraknie tokenów** (błąd ` + '`429`' + ` lub osiągnięcie limitu).`;

    setChatMessages(prev => [
      ...prev,
      { role: 'user' as const, text: lang === 'en' ? '🔑 API Key Guide' : '🔑 Instrukcja klucza API', time: timeStr },
      { role: 'assistant' as const, text: guideMsg, time: timeStr },
    ]);
  };

  // Chat message submission
  const handleSendChatMessage = async (presetText?: string) => {
    const textToSend = presetText || chatInput.trim();
    if (!textToSend || !repo || isChatLoading) return;

    if (textToSend.includes('✨ Wygeneruj pełny opis') || textToSend.includes('✨ Generate comprehensive archival')) {
      handleGenerateArchivalSummaryInChat();
      return;
    }

    const lower = textToSend.toLowerCase().trim();
    const isExplicitGuidePreset = textToSend === '🔑 API Key Guide' || textToSend === '🔑 Instrukcja klucza API';
    const isExplicitGuideQuestion = /^(jak\s*(uzyskać|zdobyć|wygenerować|pobrać|znaleźć)\s*klucz|skąd\s*(wziąć|pobrać)\s*klucz|how\s*to\s*(get|obtain|find|generate)\s*(an?\s*)?api\s*key)/i.test(lower);

    if (isExplicitGuidePreset || isExplicitGuideQuestion) {
      handleShowApiKeyGuideInChat();
      if (!presetText) setChatInput('');
      return;
    }

    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const userMsg = { role: 'user' as const, text: textToSend, time: timeStr };
    setChatMessages(prev => [...prev, userMsg]);
    if (!presetText) setChatInput('');
    setIsChatLoading(true);

    const activeKey = getLocalAIKey() || apiKeyInput.trim();
    const activeBaseUrl = getLocalAIBaseUrl() || customBaseUrl;
    const activeProvider = (getLocalAIProvider() && getLocalAIProvider() !== 'unknown') ? getLocalAIProvider() : (effectiveProviderInfo.id || detectAIProvider(activeKey).id);
    const activeModelToUse = (isCustomModelMode && customModelInput.trim()) ? customModelInput.trim() : (getLocalAIModel() || activeModel);
    const maxOutputTokens = getMaxOutputTokens();

    if (chatAbortControllerRef.current) {
      chatAbortControllerRef.current.abort();
    }
    const controller = new AbortController();
    chatAbortControllerRef.current = controller;

    const runChatFallback = async () => {
      try {
        const fallback = await handleClientSideAiFallback({
          query: textToSend,
          repo,
          repoName: repo.name,
          repoDesc: repo.desc || repo.descPl,
          repoLang: repo.lang,
          readme: sanitizedReadme || repo.readme || '',
          category: repo.cat?.join(', '),
          lang,
          signal: controller.signal
        });
        setTokensUsedSession(getSessionTokensUsed());
        const replyTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        setChatMessages(prev => [
          ...prev,
          { 
            role: 'assistant', 
            text: fallback.reply, 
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
            role: 'assistant',
            text: lang === 'en'
              ? `> ⚠️ **ERROR:** ${clientErr.message || 'Could not retrieve response from AI assistant.'}`
              : `> ⚠️ **BŁĄD:** ${clientErr.message || 'Nie udało się uzyskać odpowiedzi od modelu AI.'}`,
            time: replyTime,
            provider: 'CLIENT ERROR',
          }
        ]);
      }
    };

    const isChatLocalEngine = activeProvider === 'ollama' || activeProvider === 'lmstudio' || effectiveProviderInfo.requiresKey === false;
    // Enforce token quota limit and clean keyless offline fallback before sending online request
    if (!HAS_BACKEND || isSessionQuotaExhausted() || (!isChatLocalEngine && !activeKey && !serverConfigStatus?.hasServerKey)) {
      await runChatFallback();
      chatAbortControllerRef.current = null;
      setIsChatLoading(false);
      return;
    }

    const streamMsgId = `stream_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    let decisionRoute: DecisionRouteResult | null = null;
    const canTryDecisionPreRoute =
      activeProvider === 'gemini' &&
      !isChatLocalEngine &&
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

    const systemInstruction = `You are tomekdot AI Assistant on Tomasz Kaczak's (@tomekdot) GitHub Portfolio.
Repository: "${repo.name}" (${repo.lang || 'Code'}, category: ${repo.cat?.join(', ') || 'Software'}).
Description: ${repo.desc || repo.descPl || 'Software engineering repository.'}
${sanitizedReadme ? `\nREADME.md context:\n${sanitizedReadme.slice(0, 6000)}` : ''}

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
        siteLang: lang,
        signal: controller.signal,
        timeoutMs: 22000,
        onChunk: (fullText, _delta, meta) => {
          const chunkTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
          const provTag = meta?.endpointMode === 'vertex'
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

      setTokensUsedSession(getSessionTokensUsed());
      setQuotaCheckStatus(prev => {
        const isVertex = streamResult.endpointMode === 'vertex' || /^AQ\./i.test(activeKey);
        const resolved = streamResult.model || activeModelToUse;
        const normalizedEndpoint: 'vertex' | 'studio' | undefined =
          streamResult.endpointMode === 'vertex'
            ? 'vertex'
            : streamResult.endpointMode === 'studio'
              ? 'studio'
              : prev?.endpointMode;
        const nextStatus: QuotaCheckStatus = {
          ...(prev || { valid: true, status: 'ok' }),
          valid: true,
          status: 'ok',
          lang: undefined, // force re-localization below with fresh model & active language
          keyType: normalizedEndpoint === 'vertex' ? 'vertex_express' : 'ai_studio',
          endpointMode: normalizedEndpoint,
          providerLabel: streamResult.provider || prev?.providerLabel,
          resolvedModel: resolved,
          testTokensUsed: streamResult.usage?.totalTokens ?? prev?.testTokensUsed,
          message: lang === 'en'
            ? `Key active! Connected via ${streamResult.endpointMode === 'vertex' ? 'Vertex AI Express' : 'Google AI Studio'} (model: ${resolved}${streamResult.usage?.totalTokens ? `, last reply: ${streamResult.usage.totalTokens} tokens` : ''}).`
            : `Klucz aktywny! Połączono przez ${streamResult.endpointMode === 'vertex' ? 'Vertex AI Express' : 'Google AI Studio'} (model: ${resolved}${streamResult.usage?.totalTokens ? `, ostatnia odp.: ${streamResult.usage.totalTokens} tok` : ''}).`,
          quotaInfo: prev?.quotaInfo || (isVertex ? {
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
          ? `🎯 Decision-1: ${res.intent.choice.toUpperCase()} (${Math.round(res.intent.confidence * 100)}% • 0 out tok)`
          : null;

      const decisionBadge = formatDecisionBadge(decisionRoute);

      const finalSources = [
        repo.name,
        sanitizedReadme ? 'README.md' : 'Repository Metadata',
        `Google ${streamResult.endpointMode === 'vertex' ? 'Vertex AI Express' : 'Gemini API'} (${streamResult.model || activeModelToUse})`,
        ...(decisionBadge ? [decisionBadge] : []),
      ];

      setChatMessages(prev => {
        const exists = prev.some(m => m.id === streamMsgId);
        if (exists) {
          return prev.map(m =>
            m.id === streamMsgId
              ? {
                  ...m,
                  text: finalText,
                  time: replyTime,
                  provider: streamResult.provider || m.provider || 'GOOGLE GEMINI',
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
            text: finalText,
            time: replyTime,
            provider: streamResult.provider || 'GOOGLE GEMINI',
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
              m.id === streamMsgId && m.sourcesUsed && !m.sourcesUsed.some(s => s.startsWith('🎯 Decision-1:'))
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
          setQuotaCheckStatus({
            valid: false,
            status: 'invalid_key',
            message: err.message,
            hint: err.hint,
            checkedAt: new Date().toISOString(),
          });
          setChatMessages(prev => [
            ...prev,
            {
              role: 'assistant',
              text: `⚠️ **${lang === 'en' ? 'API Key Error' : 'Błąd Klucza API'} (${err.code}):** ${err.message || 'Invalid API key.'}\n\n${err.hint ? `💡 *${err.hint}*` : ''}`,
              time: replyTime,
              provider: `GEMINI ERROR (${err.code})`,
              sourcesUsed: ['🔑 API Key Diagnostics'],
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
        const match = repo.url.match(/github\.com\/([^/]+)\/([^/]+)/);
        const owner = match ? match[1] : 'tomekdot';
        const actualName = match ? match[2] : repoName;

        const candidateRepos: Array<{ owner: string; name: string }> = [
          { owner, name: actualName }
        ];

        if (owner !== 'tomekdot') {
          candidateRepos.push({ owner: 'tomekdot', name: repoName });
        }

        if (repo.forkParent) {
          const forkParts = repo.forkParent.split('/');
          if (forkParts.length === 2) {
            candidateRepos.push({ owner: forkParts[0], name: forkParts[1] });
          }
        }

        const preferredBranch = repo.defaultBranch || (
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
        for (const candidate of candidateRepos) {
          try {
            const response = await fetchWithTimeout(`https://api.github.com/repos/${candidate.owner}/${candidate.name}/readme`, {
              headers: {
                'Accept': 'application/vnd.github.v3.raw'
              }
            }, 4000);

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
      const repoName = getRepoName(repo);
      const match = repo.url.match(/github\.com\/([^/]+)\/([^/]+)/);
      const owner = match ? match[1] : 'tomekdot';
      const actualName = match ? match[2] : repoName;

      const cacheKey = `github_commits_cache_${repoName}`;
      const cached = localStorage.getItem(cacheKey);
      if (cached) {
        const cachedCount = parseInt(cached, 10);
        if (!isNaN(cachedCount) && onUpdateRepo && cachedCount !== repo.commitsCount) {
          setTimeout(() => {
            if (active && onUpdateRepo) {
              onUpdateRepo({
                ...repo,
                commitsCount: cachedCount
              });
            }
          }, 300);
        }
        return;
      }

      try {
        const res = await fetchWithTimeout(`https://api.github.com/repos/${owner}/${actualName}/commits?per_page=1`, {
          headers: { 'Accept': 'application/vnd.github.v3+json' }
        }, 3500);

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
          if (onUpdateRepo && active && realCommits !== repo.commitsCount) {
            setTimeout(() => {
              if (active && onUpdateRepo) {
                onUpdateRepo({
                  ...repo,
                  commitsCount: realCommits
                });
              }
            }, 300);
          }
        }
      } catch (err) {
        console.warn('Could not load real commits count for', repo.name, err);
      }
    }

    if (!repo.isPrivate) {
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
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 6 }}
          transition={{ duration: 0.13, ease: [0.22, 1, 0.36, 1] }}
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
                {lang === 'en' ? 'Click to restore ↗' : 'Kliknij, by otworzyć ↗'}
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

  const fullModalPortal = (
    <AnimatePresence>
      {isOpen && !isMinimized && (
        <motion.div
          key="repo_modal_portal"
          id="repo_modal_portal"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="modal-portal-viewport z-50 flex items-center justify-center p-2 short:p-1 overflow-hidden pointer-events-auto"
        >
          {/* Backdrop overlay */}
          <div
            id="modal_backdrop"
            onClick={onClose}
            className="fixed inset-0 bg-[#050a19]/75 backdrop-blur-[4px] touch-none overscroll-none"
          />

          {/* Modal Window Container */}
          <motion.div
            ref={modalWindowRef}
            id="modal_window"
            role="dialog"
            aria-modal="true"
            aria-label={repo.name}
            tabIndex={-1}
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 bg-theme-bg1 border border-theme-border shadow-[0_0_0_1px_rgba(2,6,23,0.6),0_24px_60px_-12px_rgba(2,6,23,0.9),0_0_120px_rgba(2,6,23,0.6)] flex flex-col overflow-hidden min-w-0 w-[95vw] sm:w-[90vw] md:w-[85vw] max-w-3xl lg:max-w-4xl h-[86dvh] max-h-[min(760px,calc(100dvh-1rem))] land:h-[calc(100dvh-1rem)] short:h-[calc(100dvh-1rem)] rounded-[12px] my-auto"
          >
            {/* Header Block */}
            <div 
              className={`shrink-0 border-b border-theme-border bg-theme-bg1 modal-header-glow shadow-[0_12px_24px_-12px_rgba(2,6,23,0.8)] relative z-20 px-3.5 sm:px-6 flex items-start justify-between ${
                isShortTitleExpanded ? 'pt-3.5 sm:pt-5 pb-3 sm:pb-4 short:py-2.5' : 'pt-3.5 sm:pt-5 pb-3 sm:pb-4 short:py-2'
              }`}
            >
            <div className={`min-w-0 flex-1 pr-2 flex flex-col items-start gap-1 sm:gap-1.5 ${
              isShortTitleExpanded
                ? 'short:flex-col short:items-start short:gap-1.5'
                : 'short:flex-row short:items-center short:gap-2.5 sm:short:gap-3 short:overflow-hidden'
            }`}>
              <div className={`flex flex-wrap items-center gap-1.5 sm:gap-2 mb-0.5 sm:mb-1 ${
                isShortTitleExpanded
                  ? 'short:order-2 short:mb-0 short:flex-wrap short:gap-1.5'
                  : 'short:order-2 short:mb-0 short:flex-nowrap short:overflow-hidden short:shrink-0 short:gap-1.5'
              }`}>
                {repo.cat.map(catKey => {
                  const spec = CATEGORIES[catKey] || CATEGORIES.other;
                  const catLabelText = lang === 'en' ? (spec.shortLabelEn || spec.labelEn) : (spec.shortLabelPl || spec.labelPl);
                  return (
                    <span 
                      key={catKey} 
                      className="inline-flex items-center h-[22px] px-2 rounded-[6px] text-[11px] uppercase tracking-wider font-semibold text-[var(--text-dim)] bg-transparent border border-theme-border font-mono whitespace-nowrap shrink-0"
                    >
                      <span className="hidden short:inline font-mono uppercase">
                        {spec.abbr || spec.key.toUpperCase()}
                      </span>
                      <span className="short:hidden font-mono uppercase">
                        {catLabelText.toUpperCase()}
                      </span>
                    </span>
                  );
                })}
                {repo.lang && (
                  <span 
                    translate="no" 
                    className="inline-flex items-center gap-1.5 h-[22px] px-2 rounded-[6px] border border-theme-border bg-transparent text-[var(--text)]/90 text-[11px] font-mono notranslate uppercase font-semibold tracking-wider whitespace-nowrap shrink-0"
                  >
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: langColor }} />
                    <span className="hidden short:inline font-mono uppercase">{getShortLang(repo.lang)}</span>
                    <span className="short:hidden font-mono uppercase">{repo.lang.toUpperCase()}</span>
                  </span>
                )}
                {/* Collapse button: only displayed on short screens when title is expanded */}
                {isShortTitleExpanded && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsShortTitleExpanded(false);
                    }}
                    className="hidden short:inline-flex items-center gap-1 h-[22px] px-2 rounded-[6px] bg-theme-bg2 border border-theme-accent/60 text-theme-accent text-[11px] font-mono uppercase hover:border-theme-accent transition-colors cursor-pointer shrink-0 shadow-sm"
                  >
                    <span>▲ {lang === 'en' ? 'COLLAPSE' : 'ZWIŃ'}</span>
                  </button>
                )}
              </div>

              {/* Repo Title - selectable, clickable only on short screens to expand */}
              <div 
                className={`w-full min-w-0 ${
                  isShortTitleExpanded
                    ? 'short:order-1 short:w-full'
                    : 'short:order-1 short:shrink short:max-w-[65%]'
                }`}
                onPointerDown={(e) => e.stopPropagation()}
              >
                <div
                  onClick={(e) => {
                    if (window.matchMedia('(max-height: 520px)').matches) {
                      e.stopPropagation();
                      setIsShortTitleExpanded(prev => !prev);
                    }
                  }}
                  className={`text-left w-full ${
                    isShortTitleExpanded
                      ? 'short:cursor-pointer'
                      : 'short:cursor-pointer short:flex short:items-center short:gap-1.5 short:min-w-0'
                  } cursor-text select-text`}
                >
                  <h2 className={`font-bold font-mono text-white flex flex-wrap items-center gap-1.5 sm:gap-2 uppercase tracking-wider leading-snug text-base sm:text-2xl break-words ${
                    isShortTitleExpanded
                      ? 'short:text-xs sm:short:text-sm short:break-words short:whitespace-normal'
                      : 'short:text-base sm:short:text-lg short:flex-nowrap short:truncate'
                  }`}>
                    <span translate="no" className={`notranslate ${!isShortTitleExpanded ? 'short:truncate' : 'break-words'}`}>{repo.name}</span>
                    {repo.isPrivate && (
                      <span className="inline-flex items-center gap-1 rounded-[6px] bg-[#1F1111] text-rose-400 border border-rose-500/30 h-[22px] px-2 text-[11px] font-mono uppercase tracking-wider font-semibold shrink-0 whitespace-nowrap">
                        <Lock size={11} />
                        <span className="hidden short:inline">PRIV</span>
                        <span className="short:hidden">{lang === 'en' ? 'Private' : 'Prywatne'}</span>
                      </span>
                    )}
                    {repo.isFork && (
                      <span className="inline-flex items-center gap-1 rounded-[6px] bg-[#93c5fd]/[0.1] text-[#bfdbfe] border border-[#93c5fd]/45 h-[22px] px-2 text-[11px] font-mono uppercase tracking-wider font-semibold shrink-0 whitespace-nowrap">
                        <GitFork size={11} className="text-[#93c5fd] shrink-0" />
                        <span className="hidden short:inline">FORK</span>
                        <span className="short:hidden">
                          {repo.isContributed
                            ? (lang === 'en' ? 'Contributed Fork' : 'Wkład własny (Fork)')
                            : (lang === 'en' ? 'Fork' : 'Fork')}
                        </span>
                      </span>
                    )}
                  </h2>
                  {!isShortTitleExpanded && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setIsShortTitleExpanded(true);
                      }}
                      className="hidden short:inline-flex items-center gap-0.5 ml-1 text-[11px] text-theme-accent font-mono font-normal border border-theme-accent/30 rounded-[6px] px-1.5 py-0.5 bg-theme-bg2 hover:border-theme-accent align-middle shrink-0 cursor-pointer"
                    >
                      ▼ {lang === 'en' ? 'FULL' : 'CAŁOŚĆ'}
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <div className="tooltip-trigger">
                <button
                  type="button"
                  id="fullscreen_modal_btn"
                  onClick={onMinimize}
                  aria-label={lang === 'en' ? 'Minimize window' : 'Zminimalizuj okno'}
                  className="w-8 h-8 sm:w-9 sm:h-9 short:w-7 short:h-7 text-[var(--text-dim)] hover:text-white hover:border-theme-accent hover:bg-theme-bg3 rounded-[6px] transition-all border border-theme-border bg-transparent shrink-0 cursor-pointer flex items-center justify-center"
                >
                  <Minimize2 size={15} />
                </button>
                <span role="tooltip" className="hidden sm:block tooltip">
                  {lang === 'en' ? 'Minimize window' : 'Zminimalizuj okno'}
                </span>
              </div>

              <div className="tooltip-trigger">
                <button
                  type="button"
                  id="close_modal_btn"
                  onClick={onClose}
                  aria-label={lang === 'en' ? 'Close (Esc)' : 'Zamknij (Esc)'}
                  className="w-8 h-8 sm:w-9 sm:h-9 short:w-7 short:h-7 text-[var(--text-dim)] hover:text-[#f87171] hover:border-[#f87171] hover:bg-[#f87171]/[0.08] rounded-[6px] transition-all border border-theme-border bg-transparent shrink-0 cursor-pointer flex items-center justify-center"
                >
                  <X size={16} />
                </button>
                <span role="tooltip" className="hidden sm:block tooltip">
                  {lang === 'en' ? 'Close (Esc)' : 'Zamknij (Esc)'}
                </span>
              </div>
            </div>
          </div>

          {/* Navigation Tabs - Tall ergonomic tab strip without altering modal width */}
          <div className={`shrink-0 grid ${repo.isPrivate ? 'grid-cols-2' : 'grid-cols-3'} border-b border-theme-border font-mono bg-theme-bg1`}>
            <button
              type="button"
              id="tab_info_btn"
              onClick={() => setActiveTab('info')}
              className={`min-w-0 h-12 land:h-10 short:h-10 desk:h-13 xl:h-14 px-1.5 xl:px-4 flex items-center justify-center gap-2 border-b-2 text-[11px] sm:text-xs xl:text-[13px] font-bold uppercase transition-all cursor-pointer touch-manipulation ${
                activeTab === 'info'
                  ? 'text-theme-accent border-theme-accent bg-theme-accent/[0.08]'
                  : 'text-[var(--text-dim)] border-transparent hover:text-white'
              }`}
            >
              <FileText size={15} className="shrink-0" />
              <span className="truncate">{lang === 'en' ? 'Overview' : 'Przegląd'}</span>
            </button>
            
            {!repo.isPrivate && (
              <button
                type="button"
                id="tab_code_btn"
                onClick={() => setActiveTab('code')}
                className={`min-w-0 h-12 land:h-10 short:h-10 desk:h-13 xl:h-14 px-1.5 xl:px-4 flex items-center justify-center gap-2 border-b-2 text-[11px] sm:text-xs xl:text-[13px] font-bold uppercase transition-all cursor-pointer touch-manipulation ${
                  activeTab === 'code'
                    ? 'text-theme-accent border-theme-accent bg-theme-accent/[0.08]'
                    : 'text-[var(--text-dim)] border-transparent hover:text-white'
                }`}
              >
                <Code size={15} className="shrink-0" />
                <span className="truncate sm:hidden">README</span>
                <span className="hidden sm:inline truncate">README.md</span>
              </button>
            )}

            <button
              type="button"
              id="tab_ai_btn"
              onClick={() => setActiveTab('ai')}
              className={`min-w-0 h-12 land:h-10 short:h-10 desk:h-13 xl:h-14 px-1.5 xl:px-4 flex items-center justify-center gap-2 border-b-2 text-[11px] sm:text-xs xl:text-[13px] font-bold uppercase transition-all cursor-pointer touch-manipulation ${
                activeTab === 'ai'
                  ? 'text-[#e9d5ff] border-[#c084fc] bg-[#c084fc]/[0.12]'
                  : 'text-[var(--text-dim)] border-transparent hover:text-white'
              }`}
            >
              <Bot size={15} className={`shrink-0 ${activeTab === 'ai' ? 'text-[#c084fc]' : ''}`} />
              <span className="truncate 2xl:hidden">{lang === 'en' ? 'AI Chat' : 'Czat AI'}</span>
              <span className="hidden 2xl:inline truncate">{lang === 'en' ? 'AI Terminal / Chat' : 'Asystent AI / Terminal'}</span>
            </button>
          </div>

          {/* Body Content */}
          <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden bg-theme-bg1">
            <div 
              ref={modalBodyRef}
              onScroll={syncBottomFade}
              className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden modal-scroll-safe p-3 sm:p-5 short:p-2 space-y-3 sm:space-y-4 short:space-y-2 scrollbar-thin scrollbar-thumb-theme-border min-w-0 w-full"
            >
            {activeTab === 'info' ? (
              <div className="space-y-3 sm:space-y-6 animate-fadeIn font-sans">
                {/* Mobile stats collapse bar (visible only on small screens) */}
                <div className="flex sm:hidden items-center justify-between px-3 py-1.5 rounded-[8px] border border-theme-border bg-theme-bg2 shrink-0">
                  <span className="text-[11px] font-mono uppercase text-[var(--text-dim)] tracking-wider">
                    {lang === 'en' ? 'Repository Stats' : 'Statystyki Repozytorium'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowStats(v => !v)}
                    className="text-[11px] font-mono uppercase text-theme-accent hover:text-white cursor-pointer px-2 py-0.5 rounded-[6px] border border-theme-accent/40 bg-theme-accent/10 transition-colors"
                  >
                    {showStats ? (lang === 'en' ? 'Hide ▲' : 'Zwiń ▲') : (lang === 'en' ? 'Show ▼' : 'Pokaż ▼')}
                  </button>
                </div>

                {/* Statistics panel - collapsible on mobile via showStats, always visible on desktop */}
                <div className={`grid transition-[grid-template-rows,opacity] duration-200 sm:!grid-rows-[1fr] sm:!opacity-100 ${
                  showStats ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                }`}>
                  <div className="overflow-hidden">
                    {!repo.isPrivate ? (
                      <div className="grid grid-cols-2 gap-2.5 sm:gap-4 pb-0.5">
                        <div className="bg-theme-bg2 border border-theme-border border-l-[3px] border-l-[#fbbf24] min-h-[84px] px-4 py-3 short:py-2 rounded-[8px] flex flex-col items-start justify-center text-left">
                          <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-dim)] font-mono uppercase tracking-wider font-semibold mb-1">
                            <Star size={14} className="text-[#fbbf24] shrink-0" />
                            <span>
                              {lang === 'en' 
                                ? (repo.stars === 1 ? 'Star' : 'Stars') 
                                : pluralizePolish(repo.stars, 'Gwiazdka', 'Gwiazdki', 'Gwiazdek')}
                            </span>
                          </div>
                          <div className="text-[24px] sm:text-[26px] leading-tight font-mono font-bold text-[#fbbf24] tabular-nums">
                            <AnimatedNumber value={repo.stars} />
                          </div>
                        </div>

                        <div className="bg-theme-bg2 border border-theme-border border-l-[3px] border-l-theme-accent min-h-[84px] px-4 py-3 short:py-2 rounded-[8px] flex flex-col items-start justify-center text-left">
                          <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-dim)] font-mono uppercase tracking-wider font-semibold mb-1">
                            <Code size={14} className="text-theme-accent shrink-0" />
                            <span>{lang === 'en' ? 'Commits' : 'Commity'}</span>
                          </div>
                          <div className="text-[24px] sm:text-[26px] leading-tight font-mono font-bold text-theme-accent tabular-nums">
                            <AnimatedNumber value={repo.commitsCount || 0} />
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="bg-theme-bg2 border border-rose-500/30 p-4 sm:p-5 rounded-[8px] text-center flex flex-col items-center justify-center space-y-1.5 pb-0.5">
                        <Lock size={18} className="text-rose-400 mb-0.5" />
                        <div className="text-xs font-mono font-bold uppercase tracking-wider text-rose-400">
                          {lang === 'en' ? 'Private Repository' : 'Prywatne Repozytorium'}
                        </div>
                        <div className="text-[11px] text-[var(--text-dim)] font-mono max-w-md leading-relaxed">
                          {lang === 'en' 
                            ? 'Source code, repository commits, and README.md documentation are kept private and restricted.' 
                            : 'Kod źródłowy, commity oraz dokumentacja README.md są prywatne i niedostępne publicznie.'}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Narrative Detail / Archival Summary */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 border-b border-theme-border pb-2">
                    <div className="flex items-center gap-2.5">
                      <span className="w-7 h-7 flex items-center justify-center rounded-[6px] bg-theme-bg2 border border-theme-border text-[var(--text-dim)] shrink-0">
                        <BookOpen size={14} />
                      </span>
                      <h4 className="text-xs font-mono font-semibold uppercase tracking-[0.08em] text-[var(--text)]">
                        {repo.isPrivate 
                          ? (lang === 'en' ? 'Project Overview' : 'Przegląd projektu')
                          : (lang === 'en' ? 'Overview & Project Architecture' : 'Przegląd projektu i architektura')}
                      </h4>
                    </div>
                  </div>
                  <div className="p-3.5 sm:p-4 rounded-[8px] bg-theme-bg2 border border-theme-border space-y-3">
                    <p className="text-[13.5px] sm:text-sm leading-relaxed text-[var(--text)] font-sans">
                      {(() => {
                        const isVehicleDetector = repo.name.toLowerCase() === 'vehicle-detector-dev';
                        const raw = lang === 'en' 
                          ? (repo.longDescEn || repo.desc || '') 
                          : (repo.longDescPl || repo.descPl || repo.desc || '');
                        let clean = raw
                          .replace(/Engineered with modular architecture, strict error handling, and optimized performance for seamless in-game and developer integration\.?/gi, '')
                          .replace(/Comprehensive TrackMania extension providing live in-game UI overlays, real-time event signal processing, and low-latency state synchronization\.?/gi, '')
                          .replace(/Zaawansowane rozszerzenie dla ekosystemu TrackMania oferujące interaktywne nakładki w grze, bezpośrednią obsługę zdarzeń i niskie narzuty na wydajność silnika\.?/gi, '')
                          .replace(/Stworzony w architekturze modułowej z nastawieniem na wysoką wydajność, niezawodność i łatwą rozbudowę\.?/gi, '')
                          .trim();

                        if (!isVehicleDetector && (
                          clean.includes('bounding boxes') || 
                          clean.includes('3D wireframe') || 
                          clean.includes('YOLO') || 
                          clean.includes('convolutional neural networks') ||
                          clean.includes('wyciągający współrzędne 3D aut')
                        )) {
                          clean = (lang === 'en' ? repo.desc : (repo.descPl || repo.desc)) || '';
                        }
                        return clean || repo.desc || '';
                      })()}
                    </p>

                    {/* Sourced directly from README indicator & jump button */}
                    {!repo.isPrivate && (
                      <div className="pt-2.5 border-t border-theme-border flex flex-wrap items-center justify-between gap-2 font-mono">
                        <span className="text-[11px] text-[var(--text-dim)] flex items-center gap-1.5">
                          <CheckCircle2 size={13} className="text-[#34d399] shrink-0" />
                          <span>
                            {lang === 'en' 
                              ? 'Verified scope sourced from repository metadata & README.md' 
                              : 'Zweryfikowany zakres z metadanych repozytorium i pliku README.md'}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setActiveTab('code')}
                          className="text-xs font-mono font-bold uppercase text-theme-accent hover:text-white flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <span>{lang === 'en' ? 'View README.md tab →' : 'Zobacz zakładkę README.md →'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Plugin Technical Specification Banner for PyPlanet / Openplanet plugins (Public repos only) */}
                {!repo.isPrivate && (repo.cat.includes('pyplanet') || repo.cat.includes('openplanet')) && !repo.cat.includes('kul') && (
                  <div className="p-3.5 sm:p-4 rounded-[8px] bg-theme-bg2 border border-theme-border space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-theme-border pb-2">
                      <div className="flex items-center gap-2.5">
                        <span className="w-7 h-7 flex items-center justify-center rounded-[6px] bg-theme-bg0 border border-theme-border text-[var(--text-dim)] shrink-0">
                          <Boxes size={14} />
                        </span>
                        <h4 className="text-xs font-mono font-semibold uppercase tracking-[0.08em] text-[var(--text)]">
                          {lang === 'en' ? 'Plugin Specification & Runtime Target' : 'Specyfikacja Techniczna Wtyczki'}
                        </h4>
                      </div>
                      <span className="inline-flex items-center h-[22px] px-2 rounded-[6px] font-mono text-[11px] uppercase bg-transparent text-[var(--text-dim)] border border-theme-border font-semibold shrink-0">
                        {repo.cat.includes('pyplanet') ? 'PyPlanet Dedicated' : 'Openplanet In-Game'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs font-mono">
                      <div className="p-2.5 rounded-[8px] bg-theme-bg0 border border-theme-border space-y-1">
                        <div className="text-[var(--text-dim)] text-[11px] uppercase">{lang === 'en' ? 'Runtime' : 'Środowisko'}</div>
                        <div className="text-white font-bold truncate">
                          {repo.cat.includes('pyplanet') ? 'Python 3.8+ / Asyncio' : 'AngelScript / Native'}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-[8px] bg-theme-bg0 border border-theme-border space-y-1">
                        <div className="text-[var(--text-dim)] text-[11px] uppercase">{lang === 'en' ? 'Target Game' : 'Docelowa Gra'}</div>
                        <div className="text-white font-bold truncate">
                          {(() => {
                            const combinedMeta = `${repo.desc || ''} ${repo.longDescEn || ''} ${readmeContent || ''}`;
                            if (/maniaplanet\s*4|\bmp4\b/i.test(combinedMeta)) return 'ManiaPlanet 4';
                            if (/maniaplanet/i.test(combinedMeta) && !/trackmania\s*2020|tm2020/i.test(combinedMeta)) return 'ManiaPlanet';
                            return 'TrackMania 2020';
                          })()}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-[8px] bg-theme-bg0 border border-theme-border space-y-1">
                        <div className="text-[var(--text-dim)] text-[11px] uppercase">{lang === 'en' ? 'UI Rendering' : 'Interfejs UI'}</div>
                        <div className="text-white font-bold truncate">
                          {repo.cat.includes('pyplanet') ? 'ManiaLink / ManiaScript' : 'Dear ImGui (60+ FPS)'}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-[8px] bg-theme-bg0 border border-theme-border space-y-1">
                        <div className="text-[var(--text-dim)] text-[11px] uppercase">{lang === 'en' ? 'Status' : 'Status Wdrożenia'}</div>
                        <div className="text-[var(--text)] font-bold flex items-center gap-1.5">
                          <CheckCircle2 size={13} className="text-[#34d399] shrink-0" />
                          <span className="truncate">{lang === 'en' ? 'Active / Verified' : 'Aktywna / Gotowa'}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Co zostało zrobione // Implemented Deliverables (Public repos only & filtered for genuine, non-generic items only) */}
                {!repo.isPrivate && (() => {
                  const GENERIC_FEATURE_PATTERNS = [
                    /Implementation of core computational algorithms/i,
                    /Modular architecture with input validation/i,
                    /Practical engineering satisfying academic/i,
                    /Comprehensive project documentation and technical design/i,
                    /Modular software architecture with clean separation/i,
                    /Optimized asynchronous I\/O/i,
                    /Comprehensive edge-case error handling/i,
                    /Standardized deployment tooling/i,
                    /Implementacja kluczowych algorytmów/i,
                    /Architektura modułowa z walidacją wejścia/i,
                    /Praktyczna realizacja wymagań akademickich/i,
                    /Kompletna dokumentacja projektowa/i,
                    /Modularna architektura z wyraźnym podziałem/i,
                    /Zoptymalizowana obsługa wejścia\/wyjścia/i,
                    /Obsługa błędów brzegowych/i,
                    /Kompletny zestaw skryptów/i,
                    /Native in-game HUD interface rendered inside TrackMania/i,
                    /Direct event handling and low-latency tick rendering loop/i,
                    /Seamless integration into Openplanet menu tray/i,
                    /Optimized memory allocation ensuring smooth 60\+ FPS/i,
                    /Natywny interfejs użytkownika \(HUD\) renderowany w grze TrackMania/i,
                    /Bezpośrednia obsługa zdarzeń silnika gry/i,
                    /Integracja z menu i panelem ustawień Openplanet/i,
                    /Zoptymalizowana obsługa pamięci zapewniająca brak spadków/i,
                  ];
                  const rawList = ((lang === 'en' ? repo.featuresEn : repo.featuresPl) || repo.featuresPl || repo.featuresEn || []);
                  const filteredStaticList = rawList.filter(f => !GENERIC_FEATURE_PATTERNS.some(p => p.test(f)));
                  const readmeFeatures = extractReadmeFeatures(readmeContent || repo.readme || '');
                  const list = readmeFeatures.length > 0 && filteredStaticList.length === 0
                    ? readmeFeatures
                    : (filteredStaticList.length > 0 ? filteredStaticList : rawList);
                  
                  if (list.length === 0) return null;

                  return (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between border-b border-theme-border pb-2 gap-2">
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 flex items-center justify-center rounded-[6px] bg-theme-bg2 border border-theme-border text-[var(--text-dim)] shrink-0">
                            <CheckCircle2 size={14} />
                          </div>
                          <div>
                            <h4 className="text-xs font-mono font-semibold uppercase tracking-[0.08em] text-[var(--text)]">
                              {lang === 'en' ? 'What Was Implemented // Core Features' : 'Co zostało zrobione // Zaimplementowane funkcjonalności'}
                            </h4>
                          </div>
                        </div>
                        <span className="text-xs font-sans text-[var(--text-dim)] shrink-0">
                          {list.length} {lang === 'en' ? 'features' : 'funkcjonalności'}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {list.map((feature, idx) => (
                          <div 
                            key={idx}
                            className="p-3 rounded-[8px] bg-theme-bg2 border border-theme-border hover:border-theme-accent/40 transition-colors flex items-start gap-2.5"
                          >
                            <Check size={14} className="text-[#34d399] shrink-0 mt-0.5" />
                            <p className="text-xs sm:text-[13px] text-[var(--text)] leading-relaxed font-sans break-words">
                              {renderInlineMarkdown(feature)}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                {/* Architecture Model & Component Flow (Public repos only) */}
                {!repo.isPrivate && (
                  <div className="space-y-2">
                    <RepoArchitectureUml repo={repo} lang={lang} readmeContent={readmeContent} />
                  </div>
                )}

                {/* Capabilities and Tech Stack (Public repos only) */}
                {!repo.isPrivate && repo.capabilities && repo.capabilities.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-2.5 border-b border-theme-border pb-2">
                      <span className="w-7 h-7 flex items-center justify-center rounded-[6px] bg-theme-bg2 border border-theme-border text-[var(--text-dim)] shrink-0">
                        <Layers size={14} />
                      </span>
                      <h4 className="text-xs font-mono font-semibold uppercase tracking-[0.08em] text-[var(--text)]">
                        {lang === 'en' ? 'Ecosystem Capabilities & Stack' : 'Możliwości i Integracje'}
                      </h4>
                    </div>
                    <div className="flex flex-wrap gap-1.5 text-[11px] font-mono uppercase tracking-wider font-semibold">
                      {repo.capabilities.map((cap, i) => (
                        <span key={i} className="inline-flex items-center h-[24px] px-2.5 rounded-[6px] bg-theme-bg2 border border-theme-border text-[var(--text)]/90 uppercase">
                          {cap.toUpperCase()}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Additional capability tags */}
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2.5 border-b border-theme-border pb-2">
                    <span className="w-7 h-7 flex items-center justify-center rounded-[6px] bg-theme-bg2 border border-theme-border text-[var(--text-dim)] shrink-0">
                      <Database size={14} />
                    </span>
                    <h4 className="text-xs font-mono font-semibold uppercase tracking-[0.08em] text-[var(--text)]">
                      {lang === 'en' ? 'System Metadata' : 'Metadane Systemowe'}
                    </h4>
                  </div>
                  <div className="flex flex-wrap gap-2 text-[11px] font-mono uppercase tracking-wider font-semibold">
                    <span translate="no" className="inline-flex items-center h-[24px] bg-theme-bg2 border border-theme-border px-2.5 rounded-[6px] text-[var(--text)]/90 notranslate uppercase">
                      {(repo.lang || 'Git Shell').toUpperCase()}
                    </span>
                    {repo.isFork && (
                      repo.forkParent ? (
                        <a
                          href={`https://github.com/${repo.forkParent}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 h-[24px] bg-theme-bg2 hover:bg-theme-accent/15 border border-[#93c5fd]/45 hover:border-theme-accent px-2.5 rounded-[6px] text-[#93c5fd] hover:text-white transition-colors cursor-pointer group/fork"
                        >
                          <GitFork size={12} className="text-[#93c5fd] group-hover/fork:scale-110 transition-transform shrink-0" />
                          <span className="underline decoration-dotted underline-offset-2">
                            {repo.isContributed
                              ? (lang === 'en' ? `Contributed Fork (Upstream: ${repo.forkParent})` : `Wkład własny w fork (Baza: ${repo.forkParent})`)
                              : (lang === 'en' ? `Forked from ${repo.forkParent}` : `Sforkowane z ${repo.forkParent}`)}
                          </span>
                          <ExternalLink size={11} className="opacity-70 group-hover/fork:opacity-100" />
                        </a>
                      ) : (
                        <a
                          href={`https://github.com/tomekdot/${repo.name}/network/members`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 h-[24px] bg-theme-bg2 hover:bg-theme-accent/15 border border-[#93c5fd]/45 hover:border-theme-accent px-2.5 rounded-[6px] text-[#93c5fd] hover:text-white transition-colors cursor-pointer group/fork"
                        >
                          <GitFork size={12} className="text-[#93c5fd] group-hover/fork:scale-110 transition-transform shrink-0" />
                          <span className="underline decoration-dotted underline-offset-2">
                            {lang === 'en' ? 'Forked Repository (Upstream)' : 'Sforkowane Repozytorium'}
                          </span>
                          <ExternalLink size={11} className="opacity-70 group-hover/fork:opacity-100" />
                        </a>
                      )
                    )}
                    {repo.createdYear && (
                      <span className="inline-flex items-center gap-1.5 h-[24px] bg-theme-bg2 border border-theme-border px-2.5 rounded-[6px] text-[var(--text)]/90">
                        <Calendar size={12} className="text-[var(--text-dim)] shrink-0" />
                        <span>{lang === 'en' ? 'Created: ' : 'Utworzono: '}{repo.createdYear}</span>
                      </span>
                    )}
                    {safeIsoDate(repo.pushedAt) && (
                      <span className="inline-flex items-center h-[24px] bg-theme-bg2 border border-theme-border px-2.5 rounded-[6px] text-[var(--text)]/90">
                        {lang === 'en' ? 'Updated: ' : 'Aktualizacja: '}{safeIsoDate(repo.pushedAt).replace('T', ' ').substring(0, 16)} UTC
                      </span>
                    )}
                  </div>
                </div>

                {/* Quick Navigation Footer */}
                <div className="pt-2.5 border-t border-theme-border flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    {!repo.isPrivate && (
                      <button
                        type="button"
                        onClick={() => setActiveTab('code')}
                        className="h-[34px] px-3.5 rounded-[6px] bg-transparent hover:bg-theme-bg3 border border-theme-border hover:border-theme-accent text-[var(--text)] hover:text-theme-accent text-xs font-mono font-semibold uppercase tracking-[0.06em] flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Code size={13} className="text-theme-accent" />
                        <span>{lang === 'en' ? 'Read full README.md →' : 'Czytaj pełny README.md →'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setActiveTab('ai')}
                      className="h-[34px] px-3.5 rounded-[6px] bg-[#c084fc]/[0.14] hover:bg-[#c084fc]/[0.24] border border-[#c084fc] text-[#f3e8ff] hover:text-white text-xs font-mono font-semibold uppercase tracking-[0.06em] flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Bot size={13} className="text-[#c084fc]" />
                      <span>{lang === 'en' ? 'Ask AI Assistant →' : 'Zadaj pytanie Asystentowi AI →'}</span>
                    </button>
                  </div>

                  <a
                    href={repo.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-[34px] px-3.5 rounded-[6px] bg-transparent hover:bg-theme-bg3 border border-theme-border hover:border-theme-accent text-[var(--text)] hover:text-white text-xs font-mono font-semibold uppercase tracking-[0.06em] flex items-center gap-1.5 cursor-pointer transition-colors ml-auto"
                  >
                    <span>GitHub</span>
                    <ExternalLink size={12} />
                  </a>
                </div>
              </div>
            ) : activeTab === 'code' && !repo.isPrivate ? (
              <div className="space-y-4 animate-fadeIn font-sans leading-relaxed min-w-0 max-w-full overflow-hidden">
                {isLoadingReadme ? (
                  <div className="p-4 sm:p-6 rounded-[8px] bg-theme-bg0/60 border border-theme-border space-y-3" aria-busy="true" aria-live="polite">
                    <div className="h-5 w-48 bg-theme-bg2 animate-pulse rounded-[6px]" />
                    <div className="h-3.5 w-full bg-theme-bg2 animate-pulse rounded-[6px]" />
                    <div className="h-3.5 w-5/6 bg-theme-bg2 animate-pulse rounded-[6px]" />
                    <div className="h-24 w-full bg-theme-bg2/80 border border-theme-border animate-pulse rounded-[8px]" />
                    <div className="h-3.5 w-2/3 bg-theme-bg2 animate-pulse rounded-[6px]" />
                  </div>
                ) : sanitizedReadme ? (
                  <div className="markdown-body rounded-[8px] text-[var(--text)] space-y-4 [&>*:first-child]:!mt-0 p-3 sm:p-5 bg-theme-bg0/60 border border-theme-border min-w-0 max-w-full overflow-hidden">
                    <Markdown
                      remarkPlugins={[remarkGfm]}
                      rehypePlugins={[rehypeRaw]}
                      components={{
                        h1: ({ children }) => <h1 className="text-base sm:text-lg font-bold font-mono text-white border-b border-theme-border pb-2 mt-4 mb-3 w-full break-words">{children}</h1>,
                        h2: ({ children }) => <h2 className="text-sm sm:text-base font-bold font-mono text-white border-b border-theme-border/70 pb-1.5 mt-4 mb-2 w-full break-words">{children}</h2>,
                        h3: ({ children }) => <h3 className="text-xs sm:text-sm font-bold font-mono text-white mt-3 mb-1.5 break-words">{children}</h3>,
                        h4: ({ children }) => <h4 className="text-xs font-bold font-mono text-[var(--text)] mt-2 mb-1 break-words">{children}</h4>,
                        h5: ({ children }) => <h5 className="text-xs font-semibold font-mono text-[var(--text-dim)] mt-2 mb-1 break-words">{children}</h5>,
                        h6: ({ children }) => <h6 className="text-xs font-semibold font-mono text-[var(--text-dim)] mt-2 mb-1 break-words">{children}</h6>,
                        hr: () => <hr className="border-t border-theme-border my-4 w-full" />,
                        p: ({ children, className, align }: any) => {
                          const isCenter = align === 'center';
                          return (
                            <div className={`text-xs font-sans text-[var(--text)] leading-relaxed mb-3 break-words [overflow-wrap:anywhere] ${isCenter ? 'text-center flex flex-wrap justify-center items-center gap-2' : ''} ${className || ''}`}>
                              {children}
                            </div>
                          );
                        },
                        div: ({ children, className, align }: any) => {
                          const isCenter = align === 'center';
                          return (
                            <div className={`break-words ${isCenter ? 'text-center flex flex-wrap justify-center items-center gap-2 my-2' : ''} ${className || ''}`}>
                              {children}
                            </div>
                          );
                        },
                        b: ({ children }) => <strong className="font-bold text-white font-mono">{children}</strong>,
                        strong: ({ children }) => <strong className="font-bold text-white font-mono">{children}</strong>,
                        em: ({ children }) => <em className="italic text-[var(--text)]">{children}</em>,
                        i: ({ children }) => <i className="italic text-[var(--text)]">{children}</i>,
                        pre: ({ children }: any) => <ReadmeCodeBlock lang={lang}>{children}</ReadmeCodeBlock>,
                        code: ({ children, className, inline }: any) => {
                          const isInline = inline || (!className && typeof children === 'string' && !children.includes('\n'));
                          return isInline ? (
                            <code translate="no" className="bg-theme-bg2 text-theme-accent font-mono text-[11px] sm:text-xs px-1 py-0.5 rounded-[4px] border border-theme-border notranslate break-words [overflow-wrap:anywhere] whitespace-normal">
                              {children}
                            </code>
                          ) : (
                            <code translate="no" className="notranslate font-mono block">
                              {children}
                            </code>
                          );
                        },
                        li: ({ children }) => <li className="text-xs font-sans text-[var(--text)] leading-relaxed break-words">{children}</li>,
                        ul: ({ children }) => <ul className="my-2.5 space-y-1.5 list-disc pl-5 text-xs text-[var(--text)]">{children}</ul>,
                        ol: ({ children }) => <ol className="my-2.5 space-y-1.5 list-decimal pl-5 text-xs text-[var(--text)]">{children}</ol>,
                        a: ({ href, children }) => {
                          let resolvedHref = href;
                          if (resolvedHref && (resolvedHref.startsWith('file:') || resolvedHref.startsWith('file:///'))) {
                            resolvedHref = repo?.url || '#';
                          } else if (resolvedHref && !resolvedHref.startsWith('http') && !resolvedHref.startsWith('mailto:') && !resolvedHref.startsWith('#')) {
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
                          return (
                            <InAnchorContext.Provider value={true}>
                              <a 
                                href={resolvedHref || '#'} 
                                target="_blank" 
                                rel="noopener noreferrer" 
                                className="text-theme-accent hover:text-white hover:underline decoration-dotted font-mono text-xs inline items-center gap-1 mx-0.5 break-words"
                              >
                                {children}
                              </a>
                            </InAnchorContext.Provider>
                          );
                        },
                        img: ({ src, alt, width, height, ...props }: any) => {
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
                        },
                        blockquote: ({ children }) => <blockquote className="border-l-2 border-theme-accent pl-3.5 pr-2 py-1.5 italic font-serif text-[var(--text-dim)] my-3 bg-theme-bg2/60 rounded-[6px] break-words">{children}</blockquote>,
                        table: ({ children }) => (
                          <div className="overflow-x-auto my-4 w-full max-w-full min-w-0 rounded-[8px] border border-theme-border bg-theme-bg0/60">
                            <table className="w-full text-left border-collapse text-xs font-sans">
                              {children}
                            </table>
                          </div>
                        ),
                        thead: ({ children }) => <thead className="bg-theme-bg2 border-b border-theme-border text-theme-accent font-mono uppercase text-[11px]">{children}</thead>,
                        tbody: ({ children }) => <tbody className="divide-y divide-theme-border/60">{children}</tbody>,
                        tr: ({ children }) => <tr className="hover:bg-theme-bg2/60 transition-colors">{children}</tr>,
                        th: ({ children }) => <th className="px-3.5 py-2.5 font-semibold font-mono border-r border-theme-border/60 last:border-0">{children}</th>,
                        td: ({ children }) => <td className="px-3.5 py-2.5 border-r border-theme-border/60 last:border-0 text-[var(--text)] leading-relaxed break-words">{children}</td>,
                        details: ({ children }) => <details className="my-3 border border-theme-border bg-theme-bg2/40 p-3 rounded-[8px] open:bg-theme-bg2/70 min-w-0 max-w-full overflow-hidden">{children}</details>,
                        summary: ({ children }) => <summary className="cursor-pointer font-mono font-bold text-theme-accent hover:text-white mb-2 select-none break-words">{children}</summary>,
                      }}
                    >
                      {sanitizedReadme}
                    </Markdown>
                  </div>
                ) : (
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
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-theme-bg2 hover:bg-theme-bg3 border border-theme-border-strong hover:border-theme-accent text-[var(--text)] text-[11px] font-mono uppercase tracking-wider cursor-pointer transition-colors"
                    >
                      <RefreshCw size={12} />
                      <span>{lang === 'en' ? 'Retry Fetch' : 'Spróbuj ponownie'}</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              /* AI Terminal Assistant / Chatbot Tab */
              <div className="space-y-2.5 sm:space-y-3.5 animate-fadeIn font-mono">
                {/* Terminal Header Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-[8px] bg-theme-bg0 border border-theme-border text-[11px] text-[var(--text-dim)]">
                  <div className="flex items-center gap-2 text-[#e9d5ff] font-bold">
                    <Terminal size={13} className="text-[#c084fc]" />
                    <span>TOMEKDOT REPO TERMINAL AI</span>
                    <span className="w-1.5 h-1.5 rounded-full bg-[#34d399] animate-pulse" />
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    {/* Live Quota & Token Counter Badge */}
                    {(() => {
                      const limitVal = sessionTokenLimitInput.trim() ? Number(sessionTokenLimitInput.trim()) : getSessionTokenLimit();
                      const exhausted = (limitVal !== null && limitVal > 0 && tokensUsedSession >= limitVal) || quotaCheckStatus?.status === 'quota_exhausted';
                      const hasError = quotaCheckStatus?.status === 'invalid_key';
                      return (
                        <button
                          type="button"
                          onClick={() => setShowApiKeyConfig(true)}
                          className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-[6px] text-[11px] font-mono border transition-all cursor-pointer ${
                            exhausted
                              ? 'bg-amber-950/60 border-amber-500/70 text-amber-300'
                              : hasError
                              ? 'bg-rose-950/60 border-rose-500/70 text-rose-300'
                              : 'bg-emerald-950/40 border-emerald-500/50 text-emerald-300 hover:bg-emerald-900/50'
                          }`}
                          title={lang === 'en' ? 'Token usage & quota limit status' : 'Zużycie tokenów i status limitu quota'}
                        >
                          <span>{exhausted ? '⚠️' : hasError ? '✖' : '⚡'}</span>
                          <span>
                            {exhausted
                              ? (lang === 'en' ? 'Offline (Quota Exhausted)' : 'Offline (Brak tokenów)')
                              : hasError
                              ? (lang === 'en' ? 'Key Error' : 'Błąd Klucza')
                              : limitVal
                              ? `Quota: ${tokensUsedSession.toLocaleString()} / ${limitVal.toLocaleString()} tok`
                              : `Quota: OK • ${tokensUsedSession.toLocaleString()} tok`}
                          </span>
                        </button>
                      );
                    })()}

                    {/* API Key Status Pill / Toggle Button */}
                    <button
                      type="button"
                      id="btn_toggle_api_config"
                      onClick={() => setShowApiKeyConfig(prev => !prev)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] text-[11px] font-mono font-bold uppercase tracking-wider border transition-all cursor-pointer ${
                        localApiKey
                          ? `${savedProvider.badgeClass} hover:brightness-110`
                          : serverConfigStatus?.hasServerKey
                          ? 'bg-sky-950/60 border-sky-600/70 text-sky-300 hover:bg-sky-900/80'
                          : 'bg-theme-bg2 border-theme-border text-[var(--text-dim)] hover:text-white hover:border-theme-accent'
                      }`}
                      title={lang === 'en' ? 'Configure Google Gemini or Local PC Engine (Ollama / LM Studio)' : 'Skonfiguruj Google Gemini lub Silnik Lokalny (Ollama / LM Studio)'}
                    >
                      <Key size={11} className={localApiKey ? savedProvider.textClass : 'text-theme-accent'} />
                      <span>
                        {localApiKey
                          ? `${savedProvider.shortName}: ${activeModel ? activeModel.split('-')[0].toUpperCase() : 'ACTIVE'}`
                          : serverConfigStatus?.hasServerKey
                          ? (lang === 'en' ? 'Google Gemini: Server Key' : 'Google Gemini: Klucz Serwera')
                          : (lang === 'en' ? 'AI Engine: Set Up' : 'Silnik AI: Konfiguracja')}
                      </span>
                      {showApiKeyConfig ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
                    </button>

                    {/* Clear Chat Button */}
                    <button
                      type="button"
                      id="btn_clear_chat"
                      onClick={() => {
                        const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                        setChatMessages([
                          {
                            role: 'system',
                            text: lang === 'en'
                              ? `⚡ **TERMINAL RESET** // Context: \`${repo.name}\`\n\nNeural memory buffer refreshed.`
                              : `⚡ **RESET TERMINALA** // Kontekst: \`${repo.name}\`\n\nBufor pamięci asystenta został wyczyszczony.`,
                            time: timeStr,
                          }
                        ]);
                      }}
                      className="px-2 py-1 rounded-[6px] text-[11px] text-[var(--text-dim)] hover:text-white bg-theme-bg2 border border-theme-border hover:border-theme-accent/60 transition-all cursor-pointer"
                      title={lang === 'en' ? 'Clear terminal history' : 'Wyczyść historię terminala'}
                    >
                      {lang === 'en' ? 'Clear' : 'Wyczyść'}
                    </button>
                  </div>
                </div>

                {/* Collapsible Universal Local AI Key & Model Setup Box */}
                {showApiKeyConfig && (
                  <div className="p-4 rounded-[8px] bg-theme-bg0 border border-theme-accent/50 space-y-4 animate-fadeIn text-xs font-sans">
                    <div className="flex items-start justify-between gap-2 border-b border-theme-border pb-2.5">
                      <div className="flex items-center gap-2 text-theme-accent font-mono font-bold uppercase text-[11px]">
                        <ShieldCheck size={15} className="text-emerald-400" />
                        <span>{lang === 'en' ? 'AI Engine & Model Configuration (Google AI Studio & Local PC)' : 'Konfiguracja Silników AI i Modeli (Google AI Studio i Lokalny PC)'}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowApiKeyConfig(false)}
                        className="text-[var(--text-dim)] hover:text-white text-[12px] font-mono px-1 py-0.5"
                      >
                        ✕
                      </button>
                    </div>

                    {/* Active Provider & Key Status Overview */}
                    <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-[8px] bg-theme-bg2 border border-theme-border font-mono text-[11px]">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[var(--text-dim)] uppercase">{lang === 'en' ? 'Active Engine:' : 'Aktywny Silnik:'}</span>
                        <span className={`px-2 py-0.5 rounded-[6px] text-[11px] font-bold uppercase border ${effectiveProviderInfo.badgeClass}`}>
                          {lang === 'en' ? effectiveProviderInfo.nameEn : effectiveProviderInfo.namePl}
                        </span>
                        <span className="text-white font-bold">
                          [{activeModel || effectiveProviderInfo.defaultModel}]
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-[var(--text-dim)]">
                        <span>{lang === 'en' ? 'Endpoint:' : 'Adres:'}</span>
                        <code className="text-theme-accent">{customBaseUrl || effectiveProviderInfo.defaultBaseUrl || (lang === 'en' ? 'Default Gateway' : 'Brama Domyślna')}</code>
                      </div>
                    </div>

                    {/* Quick Provider Selection Grid / Pills */}
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-mono uppercase font-bold text-[var(--text-dim)]">
                        {lang === 'en' ? '1. Select AI Engine (Google Gemini or Local PC / Server):' : '1. Wybierz Silnik AI (Google Gemini lub Lokalny PC / Serwer):'}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono text-[11px]">
                        {(['gemini', 'ollama', 'lmstudio', 'custom'] as AIProviderId[]).map((provId) => {
                          const conf = PROVIDERS_CONFIG[provId];
                          const isSelected = (effectiveProviderInfo.id === provId && selectedProviderId === 'unknown') || selectedProviderId === provId;
                          return (
                            <button
                              key={provId}
                              type="button"
                              onClick={() => {
                                setSelectedProviderId(provId);
                                if (provId === 'ollama') {
                                  setCustomBaseUrl('http://localhost:11434/v1');
                                  setSelectedModel('llama3.2');
                                } else if (provId === 'lmstudio') {
                                  setCustomBaseUrl('http://localhost:1234/v1');
                                  setSelectedModel('local-model');
                                } else if (provId === 'custom') {
                                  if (!customBaseUrl) setCustomBaseUrl('http://localhost:8080/v1');
                                  if (!selectedModel || selectedModel.startsWith('gemini-')) setSelectedModel('local-model');
                                } else {
                                  setCustomBaseUrl('');
                                  setSelectedModel('gemini-3.1-flash-lite');
                                  setCustomModelInput('gemini-3.1-flash-lite');
                                }
                              }}
                              className={`p-2.5 rounded-[8px] text-left border transition-all cursor-pointer flex items-center justify-between gap-2 ${
                                isSelected
                                  ? `${conf.borderClass} ${conf.bgClass} text-white font-bold ring-1 ring-theme-accent`
                                  : 'bg-theme-bg2/80 border-theme-border text-[var(--text-dim)] hover:text-white hover:border-theme-accent/60'
                              }`}
                            >
                              <div className="flex flex-col min-w-0">
                                <span className="truncate font-bold text-xs">{lang === 'en' ? conf.shortNameEn : conf.shortNamePl}</span>
                                <span className="text-[11px] text-[var(--text-dim)] truncate">
                                  {conf.isLocal 
                                    ? (lang === 'en' ? 'Local PC / Server ($0 / offline)' : 'Lokalny PC / Serwer (0 zł / offline)') 
                                    : (lang === 'en' ? 'Google AI Studio (Cloud API)' : 'Google AI Studio (Chmura API)')}
                                </span>
                              </div>
                              {isSelected && <Check size={14} className="text-emerald-400 shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Provider Details & Explanation */}
                    <div className={`p-3 rounded-[8px] border text-xs font-mono space-y-2.5 transition-all ${effectiveProviderInfo.bgClass} ${effectiveProviderInfo.borderClass}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Sparkles size={13} className={effectiveProviderInfo.textClass} />
                          <span className="text-white font-bold uppercase text-[11px]">
                            {lang === 'en' ? effectiveProviderInfo.nameEn : effectiveProviderInfo.namePl}
                          </span>
                          <span className="text-[11px] text-editorial-muted">
                            {effectiveProviderInfo.requiresKey === false 
                              ? (lang === 'en' ? '• Local Engine (No Key Required)' : '• Silnik Lokalny (Bez Klucza)') 
                              : (lang === 'en' ? '• Requires API Key (Google AI Studio)' : '• Wymaga Klucza API (Google AI Studio)')}
                          </span>
                        </div>

                        {effectiveProviderInfo.prefix && (
                          <span className="text-[11px] text-editorial-muted">
                            Prefix: <code className="text-editorial-accent">{effectiveProviderInfo.prefix}</code>
                          </span>
                        )}
                      </div>

                      <p className="text-[11px] font-sans text-editorial-text leading-relaxed">
                        {lang === 'en' ? effectiveProviderInfo.descriptionEn : effectiveProviderInfo.descriptionPl}
                      </p>

                      {/* HTTPS Mixed Content Guidance for Local PC Engines */}
                      {effectiveProviderInfo.isLocal && typeof window !== 'undefined' && window.location.protocol === 'https:' && (
                        <div className="p-2.5 rounded-[8px] bg-amber-950/40 border border-amber-600/60 text-amber-300 text-[11px] font-sans leading-relaxed space-y-1">
                          <div className="font-bold flex items-center gap-1.5 font-mono text-[11px] text-amber-200">
                            <AlertTriangle size={13} className="shrink-0" />
                            <span>{lang === 'en' ? 'Running on GitHub Pages (HTTPS)' : 'Uruchomiono na GitHub Pages (HTTPS)'}</span>
                          </div>
                          <p>
                            {lang === 'en'
                              ? 'Browsers block direct connections from HTTPS sites to insecure local endpoints (http://localhost). Local engines work seamlessly when you clone the repo and run "npm run dev" locally (http://localhost:3000), or by using Google Gemini on GitHub Pages.'
                              : 'Przeglądarki blokują bezpośrednie zapytania ze stron HTTPS do lokalnego http://localhost (Mixed Content). Silniki lokalne działają w pełni po sklonowaniu repozytorium i uruchomieniu "npm run dev" (http://localhost:3000), lub przez darmowy klucz Google Gemini online.'}
                          </p>
                        </div>
                      )}

                      {/* Endpoint Base URL (for Local Custom Gateways / Ollama / LM Studio) */}
                      {effectiveProviderInfo.isLocal && (
                        <div className="pt-2 border-t border-theme-border space-y-1.5">
                          <label className="text-[11px] text-[var(--text-dim)] uppercase font-bold flex items-center justify-between">
                            <span>{lang === 'en' ? 'API Base URL / Endpoint:' : 'Adres Base URL / Endpoint:'}</span>
                            <span className="text-[11px] text-[var(--text-dim)] font-mono">
                              (np. http://localhost:11434/v1 lub http://localhost:1234/v1)
                            </span>
                          </label>
                          <input
                            type="text"
                            value={customBaseUrl}
                            onChange={(e) => setCustomBaseUrl(e.target.value)}
                            placeholder="http://localhost:11434/v1"
                            className="w-full rounded-[6px] bg-theme-bg2 border border-theme-border px-2.5 py-1.5 text-xs font-mono text-white placeholder-[var(--text-dim)]/70 focus:outline-none focus:border-theme-accent"
                          />
                        </div>
                      )}

                      {/* Model Input - Quick-select pills + editable model name */}
                      <div className="pt-2 border-t border-theme-border space-y-1.5">
                        <label className="text-[11px] text-[var(--text-dim)] uppercase font-bold flex items-center justify-between gap-2 flex-wrap">
                          <span>{lang === 'en' ? '2. Model Selection:' : '2. Wybór Modelu:'}</span>
                          <span className="text-[11px] text-[var(--text-dim)] font-mono lowercase">
                            {effectiveProviderInfo.id === 'custom' || effectiveProviderInfo.isLocal
                              ? 'np. llama3.2, deepseek-r1:8b, local-model'
                              : 'gemini-3.1-flash-lite (default), gemini-3.5-flash-lite, gemini-3.8-flash, gemini-4-hydrogen, gemini-4-neon, gemini-4-argon, gemini-4-carbon'}
                          </span>
                        </label>
                        {effectiveProviderInfo.availableModels?.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pb-1">
                            {effectiveProviderInfo.availableModels.map((m) => {
                              const currentVal = (customModelInput || selectedModel || effectiveProviderInfo.defaultModel).trim();
                              const isCurrent = currentVal === m.id;
                              const badgeLabel = m.badge === 'Default' ? (lang === 'en' ? 'Default' : 'Domyślny') : m.badge;
                              return (
                                <button
                                  key={m.id}
                                  type="button"
                                  onClick={() => {
                                    setSelectedModel(m.id);
                                    setCustomModelInput(m.id);
                                    setIsCustomModelMode(false);
                                  }}
                                  className={`px-2 py-1 rounded-[6px] text-[11px] font-mono border transition-all cursor-pointer flex items-center gap-1.5 ${
                                    isCurrent
                                      ? 'bg-theme-bg3 border-theme-accent text-[var(--text)] font-bold'
                                      : 'bg-theme-bg2 border-theme-border text-[var(--text-dim)] hover:text-white hover:border-theme-accent/60'
                                  }`}
                                >
                                  <span>{lang === 'en' ? m.labelEn : m.labelPl}</span>
                                  {badgeLabel && (
                                    <span className={`px-1 py-0.2 rounded-[4px] text-[11px] uppercase border ${
                                      m.badge === 'Default'
                                        ? 'border-cyan-400/70 text-cyan-300 bg-cyan-950/60'
                                        : m.badge?.includes('Paid')
                                        ? 'border-amber-500/60 text-amber-300 bg-amber-950/40'
                                        : m.badge?.includes('New')
                                        ? 'border-emerald-500/60 text-emerald-300 bg-emerald-950/40'
                                        : 'border-theme-border text-[var(--text)]/90 bg-theme-bg0'
                                    }`}>
                                      {badgeLabel}
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}
                        <input
                          type="text"
                          value={customModelInput || selectedModel || (effectiveProviderInfo.isLocal ? 'llama3.2' : 'gemini-3.1-flash-lite')}
                          onChange={(e) => {
                            setSelectedModel(e.target.value);
                            setCustomModelInput(e.target.value);
                            setIsCustomModelMode(true);
                          }}
                          placeholder={effectiveProviderInfo.isLocal ? 'llama3.2' : 'gemini-3.1-flash-lite'}
                          className="w-full rounded-[6px] bg-theme-bg2 border border-theme-border focus:border-theme-accent px-2.5 py-1.5 text-xs font-mono text-white placeholder-[var(--text-dim)]/70 focus:outline-none"
                        />
                      </div>
                    </div>

                    {/* Key Input Field & Actions */}
                    <div className="space-y-2">
                      <label className="text-[11px] font-mono uppercase font-bold text-[var(--text-dim)] block">
                        {lang === 'en' ? '3. API Key (Not required for Local Ollama / LM Studio):' : '3. Klucz API (Opcjonalny dla modeli lokalnych Ollama / LM Studio):'}
                      </label>
                      <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                        <div className="relative flex-1 min-w-[200px]">
                          <input
                            type={showKeySecret ? 'text' : 'password'}
                            id="custom_universal_api_key_input"
                            value={apiKeyInput}
                            onChange={(e) => setApiKeyInput(e.target.value)}
                            placeholder={
                              effectiveProviderInfo.requiresKey === false
                                ? (lang === 'en' ? 'Optional (Not needed for local engines)' : 'Opcjonalny (Brak wymogu dla silnika lokalnego)')
                                : (lang === 'en' ? effectiveProviderInfo.placeholderEn : effectiveProviderInfo.placeholderPl)
                            }
                            className="w-full rounded-[6px] bg-theme-bg2 border border-theme-border p-2 pr-9 text-xs font-mono text-white placeholder-[var(--text-dim)]/70 focus:outline-none focus:border-theme-accent"
                          />
                          <button
                            type="button"
                            onClick={() => setShowKeySecret(prev => !prev)}
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-dim)] hover:text-white p-1"
                            title={showKeySecret ? (lang === 'en' ? 'Hide key' : 'Ukryj klucz') : (lang === 'en' ? 'Show key' : 'Pokaż klucz')}
                          >
                            {showKeySecret ? <EyeOff size={13} /> : <Eye size={13} />}
                          </button>
                        </div>

                        <button
                          type="button"
                          id="btn_check_api_key_quota"
                          disabled={isCheckingKey}
                          onClick={() => handleCheckApiKeyQuota()}
                          className="px-3 py-2 rounded-[6px] bg-theme-bg2 border border-theme-accent/60 text-theme-accent font-mono font-bold text-xs uppercase tracking-wider hover:bg-theme-bg3 flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap disabled:opacity-50"
                          title={lang === 'en' ? 'Test API key & check Quota / Tokens' : 'Sprawdź klucz API i limity Quota / Tokenów'}
                        >
                          <Sparkles size={12} className={isCheckingKey ? 'animate-spin' : ''} />
                          <span>{isCheckingKey ? (lang === 'en' ? 'Checking...' : 'Sprawdzam...') : (lang === 'en' ? 'Check Quota' : 'Sprawdź Limity')}</span>
                        </button>

                        <button
                          type="button"
                          id="btn_save_custom_api_key"
                          onClick={handleSaveApiKey}
                          className="px-3.5 py-2 rounded-[6px] bg-theme-accent text-[#041428] font-mono font-bold text-xs uppercase tracking-wider hover:brightness-110 flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap"
                        >
                          <Save size={12} />
                          <span>{lang === 'en' ? 'Save Locally' : 'Zapisz Lokalnie'}</span>
                        </button>

                        {(localApiKey || apiKeyInput || customBaseUrl || selectedModel || customModelInput || selectedProviderId !== 'unknown') && (
                          <button
                            type="button"
                            id="btn_clear_custom_api_key"
                            onClick={handleClearApiKey}
                            className="px-3 py-2 rounded-[6px] bg-rose-950/70 border border-rose-800 text-rose-300 font-mono font-bold text-xs uppercase tracking-wider hover:bg-rose-900 flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap"
                            title={lang === 'en' ? 'Exit paid/cloud API mode and clear browser config' : 'Wyjdź z trybu płatnego / API i wróć do darmowego trybu offline'}
                          >
                            <Trash2 size={12} />
                            <span>{lang === 'en' ? 'Reset / Offline' : 'Wyłącz / Offline'}</span>
                          </button>
                        )}
                      </div>

                      {/* Quota & Token Budget Configuration Panel */}
                      <div className="p-3 rounded-[8px] bg-theme-bg2/80 border border-theme-border space-y-2.5 text-[11px] font-mono">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-theme-border pb-1.5">
                          <span className="text-theme-accent font-bold uppercase text-[11px]">
                            {lang === 'en' ? '4. Quota Limit & Token Budget Settings:' : '4. Limity Quota i Zarządzanie Tokenami w Czacie:'}
                          </span>
                          <div className="flex items-center gap-2 text-[11px]">
                            <span className="text-[var(--text)]/90">
                              {lang === 'en' ? 'Used:' : 'Zużyto:'}{' '}
                              <strong className="text-white">{tokensUsedSession.toLocaleString()}</strong>
                              {sessionTokenLimitInput.trim() ? ` / ${Number(sessionTokenLimitInput).toLocaleString()} tok` : ' tok'}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                resetSessionTokensUsed();
                                setTokensUsedSession(0);
                              }}
                              className="px-1.5 py-0.5 rounded-[6px] bg-theme-bg0 hover:bg-theme-bg3 border border-theme-border text-[var(--text)]/90 text-[11px] uppercase cursor-pointer"
                            >
                              {lang === 'en' ? 'Reset counter' : 'Resetuj licznik'}
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div className="space-y-1">
                            <label className="text-[11px] text-[var(--text-dim)] uppercase block">
                              {lang === 'en' ? 'Chat Session Token Limit (empty = API limit):' : 'Limit tokenów sesji czatu (puste = limit API):'}
                            </label>
                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                min={100}
                                step={1000}
                                value={sessionTokenLimitInput}
                                onChange={(e) => {
                                  setSessionTokenLimitInput(e.target.value);
                                  const v = e.target.value.trim() ? Number(e.target.value.trim()) : null;
                                  setSessionTokenLimit(v && v > 0 ? v : null);
                                }}
                                placeholder={lang === 'en' ? 'Unlimited (e.g. 50000)' : 'Bez limitu (np. 50000)'}
                                className="w-full rounded-[6px] bg-theme-bg0 border border-theme-border px-2 py-1 text-xs text-white placeholder-[var(--text-dim)]/70 focus:outline-none focus:border-theme-accent"
                              />
                              {[10000, 50000].map(preset => (
                                <button
                                  key={preset}
                                  type="button"
                                  onClick={() => {
                                    setSessionTokenLimitInput(String(preset));
                                    setSessionTokenLimit(preset);
                                  }}
                                  className="px-1.5 py-1 rounded-[6px] bg-theme-bg0 hover:bg-theme-bg3 border border-theme-border text-[11px] text-[var(--text)]/90 shrink-0 cursor-pointer"
                                >
                                  {preset / 1000}k
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="space-y-1">
                            <label className="text-[11px] text-[var(--text-dim)] uppercase block">
                              {lang === 'en' ? 'Max Output Tokens per Reply:' : 'Maks. tokenów na odpowiedź (maxOutputTokens):'}
                            </label>
                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                min={64}
                                max={65536}
                                step={256}
                                value={maxOutputTokensInput}
                                onChange={(e) => {
                                  setMaxOutputTokensInput(e.target.value);
                                  const v = e.target.value.trim() ? Number(e.target.value.trim()) : null;
                                  setMaxOutputTokens(v && v > 0 ? v : null);
                                }}
                                placeholder={lang === 'en' ? 'Default (e.g. 2048)' : 'Domyślny (np. 2048)'}
                                className="w-full rounded-[6px] bg-theme-bg0 border border-theme-border px-2 py-1 text-xs text-white placeholder-[var(--text-dim)]/70 focus:outline-none focus:border-theme-accent"
                              />
                              {[1024, 4096].map(preset => (
                                <button
                                  key={preset}
                                  type="button"
                                  onClick={() => {
                                    setMaxOutputTokensInput(String(preset));
                                    setMaxOutputTokens(preset);
                                  }}
                                  className="px-1.5 py-1 rounded-[6px] bg-theme-bg0 hover:bg-theme-bg3 border border-theme-border text-[11px] text-[var(--text)]/90 shrink-0 cursor-pointer"
                                >
                                  {preset}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>

                        {/* Live Key & Quota Inspection Result */}
                        {(() => {
                          const displayQuota = localizeQuotaCheckStatus(quotaCheckStatus, lang);
                          if (!displayQuota) return null;
                          return (
                            <div className={`p-2.5 rounded-[8px] border text-[11px] font-sans space-y-1 ${
                              displayQuota.valid
                                ? 'bg-emerald-950/30 border-emerald-500/60 text-emerald-200'
                                : displayQuota.status === 'quota_exhausted'
                                ? 'bg-amber-950/35 border-amber-500/70 text-amber-200'
                                : 'bg-rose-950/35 border-rose-500/70 text-rose-200'
                            }`}>
                              <div className="font-mono font-bold flex items-center justify-between gap-2">
                                <span>
                                  {displayQuota.valid ? '✅ ' : displayQuota.status === 'quota_exhausted' ? '⚠️ ' : '✖ '}
                                  {displayQuota.providerLabel || (displayQuota.valid ? 'API Active' : 'API Check')}
                                </span>
                                {displayQuota.resolvedModel && (
                                  <span className="text-[11px] px-1.5 py-0.5 rounded-[6px] bg-theme-bg0/80 border border-theme-border">
                                    {displayQuota.resolvedModel}
                                  </span>
                                )}
                              </div>
                              {displayQuota.message && <p>{displayQuota.message}</p>}
                              {displayQuota.quotaInfo && (
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 pt-1 text-[11px] font-mono text-[var(--text)]/90 border-t border-theme-border">
                                  <div><strong>RPM:</strong> {displayQuota.quotaInfo.rpm}</div>
                                  <div><strong>TPM:</strong> {displayQuota.quotaInfo.tpm}</div>
                                  <div><strong>RPD:</strong> {displayQuota.quotaInfo.rpd}</div>
                                </div>
                              )}
                              {displayQuota.hint && <p className="text-[11px] opacity-85 italic">{displayQuota.hint}</p>}
                            </div>
                          );
                        })()}

                        <p className="text-[11px] text-[var(--text-dim)] font-sans">
                          {lang === 'en'
                            ? 'ℹ️ Offline Mode (Autonomous Knowledge) stays disabled while your API key/tokens are active and only activates automatically when quota/tokens run out (429 or session limit reached).'
                            : 'ℹ️ Tryb Offline (Autonomous Knowledge) włączy się automatycznie dopiero wtedy, gdy zabraknie tokenów (limit 429 lub osiągnięcie powyższego limitu sesji).'}
                        </p>
                      </div>

                      {/* Session-only checkbox option */}
                      <label className="flex items-center gap-2 text-[11px] font-mono text-[var(--text-dim)] cursor-pointer select-none pt-0.5">
                        <input
                          type="checkbox"
                          checked={sessionOnlyKey}
                          onChange={(e) => setSessionOnlyKey(e.target.checked)}
                          className="accent-theme-accent"
                        />
                        <span>
                          {lang === 'en' 
                            ? 'Keep only for this active browser tab (sessionStorage, deleted upon close)' 
                            : 'Zapisz tylko na czas otwartej karty (sessionStorage, zniknie po zamknięciu przeglądarki)'}
                        </span>
                      </label>

                      {/* Feedback status badge */}
                      {keyStatusFeedback && (
                        <div className="p-2 rounded-[6px] bg-theme-accent/15 border border-theme-accent/60 text-theme-accent font-mono text-[11px] flex items-center gap-2 animate-fadeIn">
                          <span>{keyStatusFeedback}</span>
                        </div>
                      )}
                    </div>

                    {/* Quick Provider Documentation & Resources */}
                    <div className="p-3 rounded-[8px] bg-theme-bg2/80 border border-theme-border text-[11px] space-y-2 font-sans text-[var(--text)]">
                      <div className="font-bold text-white font-mono uppercase text-[11px] flex items-center gap-1.5">
                        <HelpCircle size={12} className="text-theme-accent" />
                        <span>{lang === 'en' ? 'Official Documentation & Getting Started:' : 'Oficjalna Dokumentacja i Narzędzia:'}</span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 text-[11px] font-mono">
                        <a
                          href="https://aistudio.google.com/app/apikey"
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 rounded-[6px] bg-theme-bg0 hover:bg-theme-bg3 border border-sky-500/40 text-sky-300 flex items-center justify-between gap-1 transition-all"
                        >
                          <span>🔵 {lang === 'en' ? 'Google AI Studio (Gemini)' : 'Google AI Studio (Gemini)'}</span>
                          <ExternalLink size={10} />
                        </a>
                        <a
                          href="https://ollama.com"
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 rounded-[6px] bg-theme-bg0 hover:bg-theme-bg3 border border-teal-500/40 text-teal-300 flex items-center justify-between gap-1 transition-all"
                        >
                          <span>💻 {lang === 'en' ? 'Ollama (Local PC / 0$)' : 'Ollama (Lokalny PC / 0 zł)'}</span>
                          <ExternalLink size={10} />
                        </a>
                        <a
                          href="https://lmstudio.ai"
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 rounded-[6px] bg-theme-bg0 hover:bg-theme-bg3 border border-cyan-500/40 text-cyan-300 flex items-center justify-between gap-1 transition-all"
                        >
                          <span>💻 {lang === 'en' ? 'LM Studio (Local GUI / 0$)' : 'LM Studio (Lokalny PC GUI)'}</span>
                          <ExternalLink size={10} />
                        </a>
                      </div>

                      <p className="text-[11px] text-emerald-400/90 pt-1 font-mono flex items-center gap-1">
                        <CheckCircle size={11} className="shrink-0" />
                        <span>
                          {lang === 'en' 
                            ? '🔒 Zero-Server Storage: Your keys and local endpoints are stored purely in your browser memory and never transmitted to external analytics.'
                            : '🔒 100% Prywatności: Twoje klucze i adresy lokalne są zapisywane wyłącznie w pamięci przeglądarki.'}
                        </span>
                      </p>
                    </div>
                  </div>
                )}

                {/* Knowledge Sources & Context Bar (Collapsed by default) */}
                <div className="bg-theme-bg0/80 border border-theme-border rounded-[8px] text-xs overflow-hidden">
                  <button
                    type="button"
                    id="btn_toggle_sources_panel"
                    aria-expanded={showSourcesPanel}
                    onClick={() => setShowSourcesPanel(prev => !prev)}
                    className="w-full px-3 py-2 flex items-center justify-between gap-2 text-[11px] font-mono font-semibold text-[var(--text-dim)] hover:text-[var(--text)] hover:bg-theme-bg2/60 transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5 uppercase tracking-wider">
                      <BookOpen size={12} className="text-theme-accent shrink-0" />
                      <span>{lang === 'en' ? 'Sources & context' : 'Źródła i kontekst'}</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-dim)]">
                      <span className="hidden sm:inline">{sanitizedReadme ? 'README.md' : 'Metadata'}</span>
                      {showSourcesPanel ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                    </span>
                  </button>

                  {showSourcesPanel && (
                    <div className="p-2.5 pt-2 border-t border-theme-border space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
                          <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] bg-theme-bg2 border border-theme-border text-[var(--text)]/90">
                            <FileText size={10} className={sanitizedReadme ? "text-[#4ade80]" : "text-[var(--text-dim)]"} />
                            <span>README: {sanitizedReadme ? (lang === 'en' ? 'GitHub (Live)' : 'GitHub (Na żywo)') : (lang === 'en' ? 'None' : 'Brak')}</span>
                          </div>
                          <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] bg-theme-bg2 border border-theme-border text-[var(--text)]/90">
                            <Code size={10} className="text-theme-accent" />
                            <span>{lang === 'en' ? 'Access:' : 'Dostęp:'} {repo.isPrivate ? (lang === 'en' ? 'Private' : 'Prywatny') : (lang === 'en' ? 'Public' : 'Publiczny')}</span>
                          </div>
                          <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] bg-theme-bg2 border border-theme-border text-[var(--text)]/90">
                            <Layers size={10} className="text-[#c084fc]" />
                            <span>{repo.cat?.join(', ') || 'Software'}</span>
                          </div>
                        </div>

                        <button
                          type="button"
                          id="btn_toggle_context_inspector"
                          onClick={() => setShowContextInspector(prev => !prev)}
                          className="inline-flex items-center gap-1 rounded-[6px] text-[11px] font-mono text-[var(--text-dim)] hover:text-white bg-theme-bg2 px-2 py-0.5 border border-theme-border hover:border-theme-accent transition-all cursor-pointer"
                        >
                          <Info size={10} />
                          <span>{showContextInspector ? (lang === 'en' ? 'Hide Details' : 'Ukryj szczegóły') : (lang === 'en' ? 'Inspect Context' : 'Podgląd kontekstu')}</span>
                        </button>
                      </div>

                      {showContextInspector && (
                        <div className="p-3 rounded-[8px] bg-theme-bg2 border border-theme-border space-y-2 text-xs font-sans">
                          <div className="text-[11px] text-white font-mono font-bold uppercase flex items-center justify-between border-b border-theme-border pb-1.5">
                            <span className="flex items-center gap-1.5 text-theme-accent">
                              <Database size={12} />
                              {lang === 'en' ? 'Injected Context & Knowledge Sources' : 'Szczegóły wstrzykniętej wiedzy'}
                            </span>
                            <span className="text-[11px] text-[var(--text-dim)]">Context: {(sanitizedReadme || '').length} chars</span>
                          </div>
                          <ul className="text-[11px] space-y-1 text-[var(--text)]/90 list-disc pl-4 font-mono">
                            <li><strong>{lang === 'en' ? 'Repository:' : 'Repozytorium:'}</strong> {repo.name} ({repo.lang || 'Code'})</li>
                            <li><strong>{lang === 'en' ? 'README Content:' : 'README.md:'}</strong> {sanitizedReadme ? `${sanitizedReadme.slice(0, 140)}...` : (lang === 'en' ? 'Unavailable' : 'Brak')}</li>
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Quick Action Prompt Chips (neutral calm styling) */}
                <div className="space-y-1.5">
                  <div className="text-[11px] text-[var(--text-dim)] uppercase tracking-wider font-semibold">
                    {lang === 'en' ? 'Quick Prompts' : 'Szybkie pytania'}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(() => {
                      const isGamePlugin = Boolean(
                        repo.cat?.some(c => c === 'pyplanet' || c === 'openplanet' || c === 'trackmania') ||
                        /^(pyplanet|openplanet)-/i.test(repo.name)
                      );
                      return [
                        {
                          label: lang === 'en' ? 'Archival Summary' : 'Pełny opis archiwalny',
                          handler: () => handleGenerateArchivalSummaryInChat(),
                        },
                        {
                          label: lang === 'en'
                            ? (isGamePlugin ? 'What does this plugin do?' : 'What does this project do?')
                            : (isGamePlugin ? 'Co robi ten plugin?' : 'Co robi ten projekt?'),
                          handler: () => handleSendChatMessage(
                            lang === 'en'
                              ? (isGamePlugin ? `What exactly does the ${repo.name} plugin do?` : `What exactly does ${repo.name} do?`)
                              : (isGamePlugin ? `Co dokładnie robi plugin ${repo.name}?` : `Co dokładnie robi projekt ${repo.name}?`)
                          ),
                        },
                        {
                          label: lang === 'en' ? 'Installation & Setup' : 'Instalacja i konfiguracja',
                          handler: () => handleSendChatMessage(
                            lang === 'en'
                              ? (isGamePlugin ? `How do I install and configure ${repo.name} on the server?` : `How do I install and set up ${repo.name}?`)
                              : (isGamePlugin ? `Jak zainstalować i skonfigurować ${repo.name} na serwerze gry?` : `Jak zainstalować i skonfigurować ${repo.name}?`)
                          ),
                        },
                        {
                          label: lang === 'en' ? 'Architecture & Logic' : 'Architektura kodu',
                          handler: () => handleSendChatMessage(
                            lang === 'en'
                              ? `Explain the repository structure, tech stack, and architecture of ${repo.name}.`
                              : `Wyjaśnij strukturę, technologie i architekturę repozytorium ${repo.name}.`
                          ),
                        },
                        {
                          label: lang === 'en'
                            ? (isGamePlugin ? 'Commands & Hooks' : 'Usage Examples')
                            : (isGamePlugin ? 'Komendy i hooki' : 'Przykłady użycia'),
                          handler: () => handleSendChatMessage(
                            lang === 'en'
                              ? (isGamePlugin ? `What in-game commands and event hooks are registered by ${repo.name}?` : `What CLI commands, scripts, or usage examples are included in ${repo.name}?`)
                              : (isGamePlugin ? `Jakie komendy w grze i hooki eventowe rejestruje ${repo.name}?` : `Jakie komendy, wywołania lub przykłady użycia zawiera ${repo.name}?`)
                          ),
                        },
                        {
                          label: lang === 'en' ? 'API Key Guide' : 'Klucz API',
                          handler: () => handleShowApiKeyGuideInChat(),
                        },
                      ];
                    })().map((item, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={item.handler}
                        disabled={isChatLoading}
                        className="px-2.5 py-1 bg-theme-bg2 hover:bg-theme-bg3 border border-theme-border hover:border-theme-accent text-[11px] font-mono text-[var(--text)] hover:text-white rounded-[6px] transition-colors cursor-pointer disabled:opacity-50 text-left"
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Chat conversation history window */}
                <div 
                  ref={chatMessagesContainerRef}
                  className="bg-theme-bg0 border border-theme-border rounded-[8px] p-3 sm:p-4 short:p-2 min-h-[160px] sm:min-h-[220px] short:min-h-[120px] max-h-[360px] short:max-h-[45dvh] overflow-y-auto modal-scroll-safe space-y-3 sm:space-y-3.5 short:space-y-2 scrollbar-thin scrollbar-thumb-theme-border"
                >
                  {chatMessages.map((msg, index) => (
                    <ChatMessageView
                      key={msg.id || index}
                      message={msg}
                      lang={lang}
                    />
                  ))}

                  {/* Blinking loader indicator */}
                  {isChatLoading && (
                    <div
                      role="status"
                      aria-live="polite"
                      className="flex items-center justify-between gap-2 text-[#e9d5ff] text-xs p-2 rounded-[6px] bg-theme-bg2 border border-theme-border font-mono"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Sparkles size={13} className="animate-spin text-[#c084fc] shrink-0" />
                        <span className="truncate">{lang === 'en' ? 'AI is analyzing repository...' : 'AI analizuje repozytorium...'}</span>
                      </div>
                      <button
                        type="button"
                        onClick={handleStopChatAi}
                        className="px-2.5 py-1 rounded-[6px] bg-theme-bg0 hover:bg-theme-bg3 border border-theme-border-strong hover:border-theme-accent text-[var(--text)] text-[11px] font-mono font-semibold uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-colors shrink-0"
                        title={lang === 'en' ? 'Stop AI analysis' : 'Zatrzymaj odpowiedź AI'}
                      >
                        <Square size={10} className="fill-current" />
                        <span>{lang === 'en' ? 'Stop' : 'Zatrzymaj'}</span>
                      </button>
                    </div>
                  )}

                  <div ref={chatEndRef} />
                </div>

                {/* Unified Auto-Growing Composer Box */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (isChatLoading) {
                      handleStopChatAi();
                    } else {
                      handleSendChatMessage();
                    }
                  }}
                  className="bg-theme-bg0 border border-theme-border rounded-[8px] overflow-hidden focus-within:border-theme-accent transition-colors flex flex-col shrink-0 mb-1 sm:mb-1.5 shadow-sm min-w-0"
                >
                  <textarea
                    ref={chatTextareaRef}
                    id="chat_repo_input"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        if (!isChatLoading && chatInput.trim()) {
                          handleSendChatMessage();
                        }
                      }
                    }}
                    rows={1}
                    placeholder={
                      isChatLoading
                        ? (lang === 'en' ? 'AI is generating... Click Stop to cancel.' : 'AI generuje odpowiedź... Kliknij Zatrzymaj, aby anulować.')
                        : (lang === 'en'
                            ? 'Ask what this plugin does, paste code/logs, or ask how to configure it...'
                            : 'Zadaj pytanie co robi ten plugin, wklej kod/logi lub zapytaj o konfigurację...')
                    }
                    disabled={isChatLoading}
                    className="w-full bg-transparent border-0 px-3 pt-2 pb-1.5 land:px-2.5 land:pt-1.5 land:pb-1 text-xs text-white placeholder-[var(--text-dim)]/70 font-mono outline-none disabled:opacity-60 resize-none leading-relaxed scrollbar-thin scrollbar-thumb-theme-border min-w-0"
                  />
                  <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 land:px-2 land:py-1 border-t border-theme-border bg-theme-bg2">
                    <div className="flex items-center gap-2 min-w-0 text-[11px] font-mono text-[var(--text-dim)]">
                      <span className="hidden desk:inline truncate">
                        {lang === 'en' ? 'Enter = send · Shift+Enter = newline' : 'Enter = wyślij · Shift+Enter = nowa linia'}
                      </span>
                      <span className="desk:hidden truncate text-[11px]">
                        {chatInput.length === 0
                          ? (lang === 'en' ? 'Ask or paste text' : 'Wpisz lub wklej')
                          : `${chatInput.length.toLocaleString()} ${lang === 'en' ? 'chars' : 'zn.'}`}
                      </span>
                      {chatInput.length > 0 && !isChatLoading && (
                        <button
                          type="button"
                          onClick={() => setChatInput('')}
                          className="text-[var(--text-dim)] hover:text-white underline cursor-pointer shrink-0 uppercase text-[11px]"
                        >
                          {lang === 'en' ? 'Clear' : 'Wyczyść'}
                        </button>
                      )}
                    </div>

                    {isChatLoading ? (
                      <button
                        type="button"
                        onClick={handleStopChatAi}
                        className="h-8 land:h-7 px-3 rounded-[6px] bg-theme-bg2 hover:bg-theme-bg3 border border-theme-border-strong hover:border-theme-accent text-[var(--text)] text-xs font-mono font-bold uppercase tracking-wider flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                        title={lang === 'en' ? 'Stop AI analysis' : 'Zatrzymaj odpowiedź AI'}
                      >
                        <Square size={11} className="fill-current" />
                        <span>{lang === 'en' ? 'Stop' : 'Zatrzymaj'}</span>
                      </button>
                    ) : (
                      <button
                        type="submit"
                        id="chat_repo_submit_btn"
                        disabled={!chatInput.trim()}
                        className="h-8 land:h-7 px-3 rounded-[6px] bg-theme-accent text-[#041428] hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-mono font-bold uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer shrink-0"
                      >
                        <span>{lang === 'en' ? 'Send' : 'Wyślij'}</span>
                        <Send size={12} />
                      </button>
                    )}
                  </div>
                </form>
              </div>
            )}
            </div>
            {activeTab !== 'ai' && (
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-theme-bg1 via-theme-bg1/80 to-transparent z-10 transition-opacity duration-200 ${
                  showBottomFade ? 'opacity-100' : 'opacity-0'
                }`}
              />
            )}
          </div>

          {/* Actions / Buttons Footer */}
          <div className="shrink-0 bg-theme-bg1 border-t border-theme-border px-3.5 sm:px-6 py-2.5 sm:py-3.5 flex land:hidden short:hidden desk:flex flex-wrap items-center justify-between gap-2.5 font-medium min-w-0">
            <div className="text-xs font-mono uppercase tracking-wider">
              {repo.isPrivate ? (
                <span className="text-[var(--text-dim)]">
                  {lang === 'en' ? '🔒 Private Archive' : '🔒 Prywatne Archiwum'}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-[#fbbf24] font-semibold tabular-nums">
                  <Star size={13} className="fill-[#fbbf24]/20 text-[#fbbf24] shrink-0" />
                  <span>{formatGitHubStars(repo.stars, lang)}</span>
                </span>
              )}
            </div>

            <a
              href={repo.url}
              target="_blank"
              rel="noreferrer"
              className="h-10 px-[18px] inline-flex items-center gap-2 rounded-[6px] bg-theme-accent hover:brightness-110 text-[#041428] text-xs font-mono font-bold uppercase tracking-[0.08em] transition-all cursor-pointer border-0"
            >
              <span>{lang === 'en' ? 'Open on GitHub' : 'Otwórz na GitHub'}</span>
              <ExternalLink size={13} />
            </a>
          </div>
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
