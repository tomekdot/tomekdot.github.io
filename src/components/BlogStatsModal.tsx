/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  FileText,
  Clock,
  Calendar,
  Tag,
  Sparkles,
  BookOpen,
  GitCompare,
  Copy,
  Check,
  Send,
  Bot,
  Terminal,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Search,
  Layers,
  CheckCircle2,
  ListFilter,
  Newspaper,
  Key,
  Cpu,
  ShieldCheck,
  Eye,
  EyeOff,
  Save,
  Trash2,
  ExternalLink,
  HelpCircle,
  CheckCircle,
  Info,
  Database,
  Square,
  Star
} from 'lucide-react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import ChatMessageView from './ChatMessageView';
import { BlogPost } from '../types';
import { BLOG_POSTS as FALLBACK_BLOG_POSTS, calculateReadingTime } from '../data';
import { useFocusTrap } from '../hooks/useFocusTrap';
import {
  getLocalAIKey,
  getLocalAIModel,
  getLocalAIBaseUrl,
  getLocalAIProvider,
  setLocalAIKey,
  clearLocalAIKey,
  detectAIProvider,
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
import { handleClientSideBlogAiFallback, validateAiKeyLive, localizeQuotaCheckStatus, streamAiChat, StreamAiError, TokenUsage, HAS_BACKEND } from '../lib/clientAi';

interface BlogStatsModalProps {
  isOpen: boolean;
  onClose: () => void;
  blogPosts?: BlogPost[];
  lang: 'en' | 'pl';
  onSelectBlogPost?: (post: BlogPost) => void;
  onOpenGalaxyGraph?: (tag: string) => void;
  initialPostId?: string | null;
  initialTab?: 'synthesis' | 'analytics' | 'interactive_chat';
  initialVersionMode?: 'v2_ai' | 'v1_draft' | 'diff';
  initialPrompt?: string | null;
  openRequestKey?: number;
}

interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  timestamp: string;
  provider?: string;
  usage?: TokenUsage;
}

export default function BlogStatsModal({
  isOpen,
  onClose,
  blogPosts,
  lang,
  onSelectBlogPost,
  onOpenGalaxyGraph,
  initialPostId,
  initialTab,
  initialVersionMode,
  initialPrompt,
  openRequestKey = 0
}: BlogStatsModalProps) {
  const [activeTab, setActiveTab] = useState<'synthesis' | 'analytics' | 'interactive_chat'>(initialTab || 'synthesis');
  const [selectedTag, setSelectedTag] = useState<string>('all');
  const [selectedPostId, setSelectedPostId] = useState<string>(initialPostId || '1');
  const [versionMode, setVersionMode] = useState<'v2_ai' | 'v1_draft' | 'diff'>(initialVersionMode || 'v2_ai');
  const [copiedContent, setCopiedContent] = useState<boolean>(false);
  const [articleSearchQuery, setArticleSearchQuery] = useState<string>('');
  const [showMobileArticleMenu, setShowMobileArticleMenu] = useState<boolean>(false);
  const chatSliderRef = useRef<HTMLDivElement>(null);

  const handleScrollSlider = (direction: 'left' | 'right') => {
    if (chatSliderRef.current) {
      const scrollAmount = direction === 'left' ? -280 : 280;
      chatSliderRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  // Chat State
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [inputQuery, setInputQuery] = useState('');
  const [isAiThinking, setIsAiThinking] = useState(false);
  const [selectedArticleText, setSelectedArticleText] = useState<string>('');
  const chatEndRef = useRef<HTMLDivElement>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const chatTextareaRef = useRef<HTMLTextAreaElement>(null);
  const modalWindowRef = useRef<HTMLDivElement>(null);
  const modalBodyRef = useRef<HTMLDivElement>(null);
  const articleScrollRef = useRef<HTMLDivElement>(null);
  const readerProgressBarRef = useRef<HTMLDivElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const pendingInitialPromptRef = useRef<string | null>(null);
  const handleSendMessageRef = useRef<((customPrompt?: string) => void) | null>(null);

  useFocusTrap(isOpen, modalWindowRef, onClose);

  const updateReaderProgress = (el: HTMLElement | null) => {
    const bar = readerProgressBarRef.current;
    if (!el || !bar) return;
    const scrollable = el.scrollHeight - el.clientHeight;
    const ratio = scrollable > 0 ? Math.min(1, Math.max(0, el.scrollTop / scrollable)) : 0;
    bar.style.transform = `scaleX(${ratio})`;
  };

  // Auto-grow chat textarea proportionally so long pastes never crush the chat stream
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
  }, [inputQuery, activeTab, isOpen]);

  const handleArticleSelectionCheck = () => {
    if (typeof window === 'undefined') return;
    const sel = window.getSelection()?.toString().trim() || '';
    if (sel && sel.length >= 8) {
      setSelectedArticleText(sel.slice(0, 800));
    }
  };

  // Sync targeted open props (article, tab, diff/version mode, initial prompt) when opened
  useEffect(() => {
    if (!isOpen) return;
    if (initialPostId) setSelectedPostId(initialPostId);
    if (initialTab) setActiveTab(initialTab);
    if (initialVersionMode) setVersionMode(initialVersionMode);
    if (initialPrompt && initialPrompt.trim()) {
      pendingInitialPromptRef.current = initialPrompt.trim();
    }
  }, [isOpen, openRequestKey, initialPostId, initialTab, initialVersionMode, initialPrompt]);

  // Reset scroll on tab change or modal open
  useEffect(() => {
    if (modalBodyRef.current) {
      modalBodyRef.current.scrollTop = 0;
    }
  }, [activeTab, isOpen]);

  // Stop AI Generation / Analysis
  const handleStopAi = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsAiThinking(false);
    setChatMessages(prev => [
      ...prev,
      {
        id: (Date.now() + 1).toString(),
        sender: 'assistant',
        text: lang === 'en' 
          ? '⏹️ _[AI analysis stopped by user]_' 
          : '⏹️ _[Analiza AI zatrzymana przez użytkownika]_',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      }
    ]);
  };

  // AI Configuration State (Google Gemini & Local PC Engines)
  const [showApiKeyConfig, setShowApiKeyConfig] = useState<boolean>(false);
  const [selectedProviderId, setSelectedProviderId] = useState<AIProviderId>('unknown');
  const [apiKeyInput, setApiKeyInput] = useState<string>('');
  const [showKeySecret, setShowKeySecret] = useState<boolean>(false);
  const [customBaseUrl, setCustomBaseUrl] = useState<string>('');
  const [selectedModel, setSelectedModel] = useState<string>('');
  const [customModelInput, setCustomModelInput] = useState<string>('');
  const [isCustomModelMode, setIsCustomModelMode] = useState<boolean>(false);
  const [sessionOnlyKey, setSessionOnlyKey] = useState<boolean>(false);
  const [keyStatusFeedback, setKeyStatusFeedback] = useState<string | null>(null);
  const [serverHasKey, setServerHasKey] = useState<boolean>(false);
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

  // Read stored keys & preferences
  const localApiKey = getLocalAIKey();
  const activeModel = getLocalAIModel();
  const savedProvider: AIProviderInfo = useMemo(() => {
    const pId = getLocalAIProvider();
    if (pId && PROVIDERS_CONFIG[pId]) return PROVIDERS_CONFIG[pId];
    return detectAIProvider(localApiKey);
  }, [localApiKey]);

  // Compute effective provider
  const effectiveProviderInfo: AIProviderInfo = useMemo(() => {
    if (selectedProviderId !== 'unknown' && PROVIDERS_CONFIG[selectedProviderId]) {
      return PROVIDERS_CONFIG[selectedProviderId];
    }
    return savedProvider;
  }, [selectedProviderId, savedProvider]);

  // Initialize & sync stored AI config on open (so clearing/exiting paid mode in another modal syncs cleanly)
  useEffect(() => {
    if (isOpen) {
      const storedKey = getLocalAIKey();
      const storedModel = getLocalAIModel();
      const storedBaseUrl = getLocalAIBaseUrl();
      const storedProvider = getLocalAIProvider();

      setApiKeyInput(storedKey || '');
      setCustomBaseUrl(storedBaseUrl || '');
      setSelectedProviderId(storedProvider && PROVIDERS_CONFIG[storedProvider] ? storedProvider : 'unknown');
      setSelectedModel(storedModel || '');
      setIsCustomModelMode(false);
      setCustomModelInput('');
      setTokensUsedSession(getSessionTokensUsed());
      setSessionTokenLimitInput(() => {
        const val = getSessionTokenLimit();
        return val ? String(val) : '';
      });
      setMaxOutputTokensInput(() => {
        const val = getMaxOutputTokens();
        return val ? String(val) : '';
      });
      if (HAS_BACKEND) {
        fetch('/api/ai/config-status')
          .then(r => r.json())
          .then(d => setServerHasKey(Boolean(d.hasServerKey)))
          .catch(() => {});
      }
    }
  }, [isOpen]);

  // Auto scroll chat
  useEffect(() => {
    if (activeTab === 'interactive_chat' && chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
  }, [chatMessages, isAiThinking, activeTab]);

  // Reset reader progress bar when switching post or version mode
  useEffect(() => {
    if (readerProgressBarRef.current) {
      readerProgressBarRef.current.style.transform = 'scaleX(0)';
    }
    if (articleScrollRef.current) {
      articleScrollRef.current.scrollTop = 0;
    }
  }, [selectedPostId, versionMode, activeTab, isOpen]);

  const postsList = useMemo(() => {
    return blogPosts && blogPosts.length > 0 ? blogPosts : FALLBACK_BLOG_POSTS;
  }, [blogPosts]);

  const selectedPost = useMemo(() => {
    return postsList.find(p => p.id === selectedPostId) || postsList[0];
  }, [postsList, selectedPostId]);

  // Compute Blog Metrics (used by index tab and footer)
  const metrics = useMemo(() => {
    const totalPosts = postsList.length;
    const allTags = Array.from(new Set(postsList.flatMap(p => p.tags)));
    return {
      totalPosts,
      allTags,
    };
  }, [postsList]);

  // Filtered posts based on tag and search query
  const filteredPosts = useMemo(() => {
    let posts = postsList;
    if (selectedTag !== 'all') {
      posts = posts.filter(p => p.tags.includes(selectedTag));
    }
    if (articleSearchQuery.trim()) {
      const q = articleSearchQuery.toLowerCase().trim();
      posts = posts.filter(p => {
        const title = (lang === 'en' ? p.titleEn : p.titlePl).toLowerCase();
        const excerpt = (lang === 'en' ? p.excerptEn : p.excerptPl).toLowerCase();
        return title.includes(q) || excerpt.includes(q) || p.tags.some(t => t.toLowerCase().includes(q)) || p.id.includes(q);
      });
    }
    return posts;
  }, [postsList, selectedTag, articleSearchQuery, lang]);

  // Keep active post visible in sidebar & chat slider
  useEffect(() => {
    if (modalWindowRef.current && activeTab === 'synthesis') {
      const activeSidebarEl = modalWindowRef.current.querySelector(`.inspector__list [data-article-id="${selectedPostId}"]`);
      if (activeSidebarEl) {
        activeSidebarEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }
    if (chatSliderRef.current) {
      const activeEl = chatSliderRef.current.querySelector(`[data-chat-article-id="${selectedPostId}"]`);
      if (activeEl) {
        activeEl.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      }
    }
  }, [selectedPostId, activeTab]);

  // Keyboard Up/Down navigation across articles in Journal Inspector
  useEffect(() => {
    if (!isOpen || activeTab !== 'synthesis') return;
    const stepList = filteredPosts.length > 0 ? filteredPosts : postsList;
    if (stepList.length === 0) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      const idx = Math.max(0, stepList.findIndex(p => p.id === selectedPostId));
      const delta = e.key === 'ArrowDown' ? 1 : -1;
      const nextIdx = (idx + delta + stepList.length) % stepList.length;
      setSelectedPostId(stepList[nextIdx].id);
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, activeTab, filteredPosts, postsList, selectedPostId]);

  // Initialize chat when post changes or lang switches, and trigger queued initial prompt if present
  useEffect(() => {
    if (!selectedPost) return;
    const initialText = lang === 'en'
      ? `⚡ **DEV LOG AI ASSISTANT & PEER REVIEWER** // Article: **${selectedPost.titleEn}**\n\nDebate any claim if you disagree, inspect what was added in **v2.0** vs the **v1.0 Raw Draft**, check code snippets, or paste a hard-to-read section for a clear breakdown!`
      : `⚡ **ASYSTENT AI DZIENNIKA & RECENZENT** // Wpis: **${selectedPost.titlePl}**\n\nMożesz tu polemizować z artykułem (gdy się nie zgadzasz), sprawdzić co dopisano w **v2.0** względem surowego szkicu **v1.0 Raw**, ocenić kod lub uprościć trudny fragment!`;

    setChatMessages([
      {
        id: 'init',
        sender: 'assistant',
        text: initialText,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      }
    ]);

    if (isOpen && pendingInitialPromptRef.current) {
      const queued = pendingInitialPromptRef.current;
      pendingInitialPromptRef.current = null;
      const timer = setTimeout(() => {
        handleSendMessageRef.current?.(queued);
      }, 90);
      return () => clearTimeout(timer);
    }
  }, [selectedPostId, lang, selectedPost, isOpen]);

  // Check API Key & Quota live
  const handleCheckApiKeyQuota = async (overrideKey?: string, overrideProv?: AIProviderId, overrideModel?: string, overrideUrl?: string) => {
    setIsCheckingKey(true);
    try {
      const keyToCheck = overrideKey !== undefined ? overrideKey.trim() : (apiKeyInput.trim() || getLocalAIKey());
      const provToCheck = overrideProv || (selectedProviderId !== 'unknown' ? selectedProviderId : detectAIProvider(keyToCheck).id);
      const modelToCheck = overrideModel || ((isCustomModelMode && customModelInput.trim()) ? customModelInput.trim() : (selectedModel || 'gemini-3.1-flash-lite'));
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

  // Save AI API Key & Engine settings
  const handleSaveApiKey = async () => {
    const trimmedKey = apiKeyInput.trim();
    let targetProviderId: AIProviderId = selectedProviderId;

    if (targetProviderId === 'unknown' || !targetProviderId) {
      if (trimmedKey) {
        const detected = detectAIProvider(trimmedKey);
        targetProviderId = detected.id;
      } else {
        targetProviderId = 'gemini';
      }
    }

    const parsedLimit = sessionTokenLimitInput.trim() ? Number(sessionTokenLimitInput.trim()) : null;
    setSessionTokenLimit(parsedLimit && parsedLimit > 0 ? parsedLimit : null);
    const parsedMaxOut = maxOutputTokensInput.trim() ? Number(maxOutputTokensInput.trim()) : null;
    setMaxOutputTokens(parsedMaxOut && parsedMaxOut > 0 ? parsedMaxOut : null);

    const provInfo = PROVIDERS_CONFIG[targetProviderId] || PROVIDERS_CONFIG.gemini;
    const finalModel = (isCustomModelMode && customModelInput.trim())
      ? customModelInput.trim()
      : (selectedModel || provInfo.defaultModel);

    const finalBaseUrl = customBaseUrl.trim() || provInfo.defaultBaseUrl || '';

    setLocalAIKey(trimmedKey, sessionOnlyKey, finalModel, targetProviderId, finalBaseUrl);

    setKeyStatusFeedback(
      lang === 'en'
        ? `✓ Saved ${provInfo.nameEn} (${finalModel}). Checking key & quota...`
        : `✓ Zapisano ${provInfo.namePl} (${finalModel}). Sprawdzam klucz i limity...`
    );

    const check = await handleCheckApiKeyQuota(trimmedKey, targetProviderId, finalModel, finalBaseUrl);
    if (check?.valid) {
      setKeyStatusFeedback(`✓ ${check.message}`);
    } else if (check) {
      setKeyStatusFeedback(`⚠️ ${check.message}`);
    }

    setTimeout(() => {
      setKeyStatusFeedback(null);
    }, 5500);
  };

  // Clear AI API Key & reset settings
  const handleClearApiKey = () => {
    clearLocalAIKey();
    setApiKeyInput('');
    setCustomBaseUrl('');
    setSelectedModel('');
    setCustomModelInput('');
    setSelectedProviderId('unknown');
    setIsCustomModelMode(false);
    setQuotaCheckStatus(null);
    setSavedQuotaStatus(null);
    setKeyStatusFeedback(
      lang === 'en' ? '✓ AI configuration cleared.' : '✓ Zresetowano konfigurację AI.'
    );
    setTimeout(() => setKeyStatusFeedback(null), 1800);
  };

  // Active post content & notes dynamically computed with respect to language
  const activeAiNote = selectedPost
    ? (lang === 'en' ? (selectedPost.aiVersionNoteEn || selectedPost.aiVersionNote) : (selectedPost.aiVersionNotePl || selectedPost.aiVersionNote))
    : undefined;

  const rawDraftContent = selectedPost
    ? (lang === 'en'
        ? (selectedPost.draftVersionContentEn || selectedPost.draftVersionContent || selectedPost.excerptEn)
        : (selectedPost.draftVersionContentPl || selectedPost.draftVersionContent || selectedPost.excerptPl))
    : '';
  const activeDraftContent = rawDraftContent.replace(/file:\/\/\/[^\s\)"']*/gi, '#').replace(/file:\/\/[^\s\)"']*/gi, '#');

  const rawV2Content = selectedPost
    ? (lang === 'en' ? selectedPost.contentEn : selectedPost.contentPl)
    : '';
  const activeV2Content = rawV2Content.replace(/file:\/\/\/[^\s\)"']*/gi, '#').replace(/file:\/\/[^\s\)"']*/gi, '#');

  // Copy synthesis / content
  const handleCopy = () => {
    if (!selectedPost) return;
    const textToCopy = versionMode === 'v1_draft' 
      ? activeDraftContent 
      : activeV2Content;

    navigator.clipboard.writeText(textToCopy);
    setCopiedContent(true);
    setTimeout(() => setCopiedContent(false), 2000);
  };

  // Launch AI Chat directly from Synthesis / Diff tab with targeted prompt
  const handleDiscussInChat = (overridePrompt?: string) => {
    if (!selectedPost) return;
    const pTitle = lang === 'en' ? selectedPost.titleEn : selectedPost.titlePl;
    const prompt = overridePrompt || (
      versionMode === 'diff'
        ? (lang === 'en'
            ? `Compare v1.0 Raw Draft vs v2.0 AI for "${pTitle}". Show exactly what existed in Raw v1.0, what was added/extrapolated only in v2.0 (including code or metrics), and where you see technical gaps to improve.`
            : `Porównaj surowy szkic v1.0 Raw z wersją v2.0 dla "${pTitle}". Wskaż dokładnie, co było w oryginalnym Raw v1.0, co zostało dopisane lub rozszerzone dopiero w v2.0 (w tym kod i liczby) oraz co warto poprawić.`)
        : versionMode === 'v1_draft'
          ? (lang === 'en'
              ? `Discuss the v1.0 raw draft of article #${selectedPost.id}: "${pTitle}". What ideas should be expanded, challenged, or refined?`
              : `Przedyskutujmy surowy szkic v1.0 artykułu #${selectedPost.id}: "${pTitle}". Jakie pomysły warto rozwinąć, zakwestionować lub doprecyzować?`)
          : (lang === 'en'
              ? `Critically analyze article #${selectedPost.id}: "${pTitle}". State what you agree with, what you disagree with or consider oversimplified/risky (including code snippets & timing claims), and what should be improved.`
              : `Przeanalizuj krytycznie artykuł #${selectedPost.id}: "${pTitle}". Napisz z czym się zgadzasz, z czym polemizujesz lub co jest zbyt uproszczone/ryzykowne (w tym fragmenty kodu i liczby) oraz co warto poprawić.`)
    );

    setActiveTab('interactive_chat');
    setTimeout(() => {
      handleSendMessage(prompt);
    }, 100);
  };

  // Instant Offline API Key Guide
  const handleShowApiKeyGuideInBlog = () => {
    setShowApiKeyConfig(true);
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const guideMsg = lang === 'en'
      ? `### 🔑 **Quick Guide: How to Get a Free Google Gemini API Key**\n\nGoogle provides free API keys for developers to access Gemini Flash (Latest) and Gemini Pro models:\n\n1. **Open Google AI Studio**: Go to [aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey).\n2. **Sign In**: Log in using your Google / Gmail account.\n3. **Create Key**: Click the blue **"Create API key"** button and select a project.\n4. **Copy Key**: Copy your generated key (starts with \`AIzaSy...\`).\n5. **Paste & Save**: Paste your key into the **"API Key"** field in the setup box above, then click **"Save Locally"**.\n\n---\n💡 **Local PC Models (100% Offline / No Key Needed)**\nIf you prefer running models locally without cloud accounts, switch the engine above to **"Local PC / Server"** and point to your local Ollama or LM Studio endpoint (\`http://localhost:11434/v1\`).`
      : `### 🔑 **Szybki Przewodnik: Jak bezpłatnie uzyskać klucz API Google Gemini**\n\nGoogle udostępnia bezpłatne klucze API dla deweloperów z dostępem do modeli Gemini Flash (Latest) i Gemini Pro:\n\n1. **Otwórz Google AI Studio**: Wejdź na [aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey).\n2. **Zaloguj się**: Użyj swojego konta Google / Gmail.\n3. **Utwórz klucz**: Kliknij niebieski przycisk **"Create API key"** i wybierz projekt.\n4. **Skopiuj klucz**: Skopiuj wygenerowany klucz (zaczyna się od \`AIzaSy...\`).\n5. **Wklej i zapisz**: Wklej klucz w pole **"Klucz API"** w panelu powyżej i kliknij **"Zapisz lokalnie"**.\n\n---\n💡 **Lokalne Modele PC (100% Offline / Bez Klucza)**\nMożesz też przełączyć silnik powyżej na **"Lokalny PC (Ollama / LM Studio)"** i połączyć się z lokalną instancją (\`http://localhost:11434/v1\`) bez potrzeby posiadania żadnego klucza chmurowego.`;

    setChatMessages(prev => [
      ...prev,
      {
        id: Date.now().toString(),
        sender: 'user',
        text: lang === 'en' ? '🔑 API Key Guide' : '🔑 Instrukcja klucza API',
        timestamp: timeStr,
      },
      {
        id: (Date.now() + 1).toString(),
        sender: 'assistant',
        text: guideMsg,
        timestamp: timeStr,
      }
    ]);
  };

  // Handle Chat Input Submission
  const handleSendMessage = async (customPrompt?: string) => {
    const query = (customPrompt || inputQuery).trim();
    if (!query || isAiThinking || !selectedPost) return;

    const qLower = query.toLowerCase().trim();
    const isExplicitGuidePreset = query === '🔑 API Key Guide' || query === '🔑 Instrukcja klucza API';
    const isExplicitGuideQuestion = /^(jak\s*(uzyskać|zdobyć|wygenerować|pobrać|znaleźć)\s*klucz|skąd\s*(wziąć|pobrać)\s*klucz|how\s*to\s*(get|obtain|find|generate)\s*(an?\s*)?api\s*key)/i.test(qLower);

    if (isExplicitGuidePreset || isExplicitGuideQuestion) {
      handleShowApiKeyGuideInBlog();
      if (!customPrompt) setInputQuery('');
      return;
    }

    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      sender: 'user',
      text: query,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setChatMessages(prev => [...prev, userMsg]);
    if (!customPrompt) setInputQuery('');
    setIsAiThinking(true);

    const activeKey = getLocalAIKey() || apiKeyInput.trim();
    const activeModelChoice = (isCustomModelMode && customModelInput.trim())
      ? customModelInput.trim()
      : (selectedModel || getLocalAIModel() || effectiveProviderInfo.defaultModel);
    const activeProviderChoice = (selectedProviderId !== 'unknown' ? selectedProviderId : getLocalAIProvider()) || effectiveProviderInfo.id;
    const activeBaseUrlChoice = customBaseUrl.trim() || getLocalAIBaseUrl();
    const maxOutputTokens = getMaxOutputTokens();

    const isLocalEngine = activeProviderChoice === 'ollama' || activeProviderChoice === 'lmstudio' || effectiveProviderInfo.requiresKey === false;

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const runBlogFallback = async () => {
      try {
        const fallback = await handleClientSideBlogAiFallback({
          query,
          postId: selectedPost.id,
          postTitle: lang === 'en' ? selectedPost.titleEn : selectedPost.titlePl,
          postExcerpt: lang === 'en' ? selectedPost.excerptEn : selectedPost.excerptPl,
          postContent: lang === 'en' ? selectedPost.contentEn : selectedPost.contentPl,
          versionMode,
          draftContent: activeDraftContent,
          aiRevisionNote: activeAiNote,
          tags: selectedPost.tags,
          lang,
          signal: controller.signal
        });
        setTokensUsedSession(getSessionTokensUsed());
        const replyTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        setChatMessages(prev => [
          ...prev,
          {
            id: (Date.now() + 1).toString(),
            sender: 'assistant',
            text: fallback.reply,
            timestamp: replyTime,
            provider: fallback.provider,
            usage: fallback.usage,
          }
        ]);
      } catch (err: any) {
        if (err.name === 'AbortError') return;
        const replyTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        setChatMessages(prev => [
          ...prev,
          {
            id: (Date.now() + 1).toString(),
            sender: 'assistant',
            text: lang === 'en'
              ? `⚠️ **Error:** ${err.message || 'Could not retrieve response from AI model.'}`
              : `⚠️ **Błąd:** ${err.message || 'Nie udało się pobrać odpowiedzi od modelu AI.'}`,
            timestamp: replyTime
          }
        ]);
      } finally {
        setIsAiThinking(false);
        abortControllerRef.current = null;
      }
    };

    if (!HAS_BACKEND || isSessionQuotaExhausted() || (!isLocalEngine && !activeKey && !serverHasKey)) {
      await runBlogFallback();
      return;
    }

    const streamMsgId = `stream_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    const v2Text = String(activeV2Content || '').slice(0, 6500);
    const v1DraftText = String(activeDraftContent || '').slice(0, 3000);

    const systemInstruction = `You are tomekdot Dev Journal AI Assistant & Critical Engineering Peer Reviewer.
Article #${selectedPost.id}: "${lang === 'en' ? selectedPost.titleEn : selectedPost.titlePl}" (Tags: ${selectedPost.tags.join(', ')})
Excerpt: ${lang === 'en' ? selectedPost.excerptEn : selectedPost.excerptPl}
${activeAiNote ? `AI Revision Note (v1.0 -> v2.0): ${activeAiNote}` : ''}

=== v1.0 RAW DEVELOPER DRAFT (ORIGINAL AUTHOR NOTES) ===
${v1DraftText || '(No separate v1.0 raw draft)'}

=== v2.0 FULL ARTICLE (SYNTHESIZED / EXPANDED VERSION) ===
${v2Text || '(No v2.0 content)'}

Instructions:
- Reply naturally, honestly, concisely, and critically in ${lang === 'en' ? 'English' : 'Polish'} using clear Markdown.
- FORMATTING & READABILITY (ANTI-BLOAT):
  * BE CONCISE, SCANNABLE, AND DIRECT. Do NOT generate overwhelming walls of text.
  * Use 2-3 short paragraphs or bullet points per topic (max 2-3 sentences each).
  * Structure code snippets concisely (max 8-15 lines) with explicit language tags.
  * If the user sends a greeting (e.g. "czesc", "hello"), reply with a brief 1-2 sentence greeting and 3 quick bulleted questions or topics they can explore about this article.
- PASTED TEXT & SELECTED PASSAGE ANALYSIS:
  * When the user submits or pastes custom text, an external article fragment, or a specific passage to analyze (whether from this article, another plugin like Event Calendar, or pasted directly):
    Accept it directly and make that submitted text the central subject of critical engineering debate!
- When debating or critiquing an article or pasted text, organize directly into 3 clear sections:
  1. ⚖️ **Co się broni (Solid aspects)**: 1-2 points.
  2. ⚠️ **Z czym polemizować / Wątpliwości techniczne**: 2-3 konkretne uwagi (np. race condition, brak transakcji, blokujące IO, brak obsługi limitów API lub błędów sieci, uproszczenia w kodzie).
  3. 🛠️ **Konkretne ulepszenia / Co poprawić**: 2-3 zwięzłe punkty lub krótki snippet.
- When asked what was added/changed in v2.0 vs v1.0 Raw, compare both texts transparently: explicitly list what appears verbatim in v1.0 Raw vs what paragraphs, code snippets, or metrics were synthesized/added only in v2.0.`;

    const priorHistory = chatMessages
      .filter(m => m.id !== 'init' && !m.provider?.includes('ERROR'))
      .slice(-10)
      .map(m => ({
        role: m.sender === 'assistant' ? ('model' as const) : ('user' as const),
        content: m.text,
      }));

    try {
      const streamResult = await streamAiChat({
        messages: [...priorHistory, { role: 'user' as const, content: query }],
        systemInstruction,
        provider: activeProviderChoice,
        model: activeModelChoice,
        apiKey: activeKey,
        baseUrl: activeBaseUrlChoice,
        maxOutputTokens,
        siteLang: lang,
        signal: controller.signal,
        timeoutMs: 22000,
        onChunk: (fullText, _delta, meta) => {
          const ts = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
          const provTag = meta?.endpointMode === 'vertex'
            ? `GOOGLE VERTEX AQ. (${(meta?.model || activeModelChoice || 'GEMINI-3.1-FLASH-LITE').toUpperCase()})`
            : `GOOGLE GEMINI (${(meta?.model || activeModelChoice || 'GEMINI-3.1-FLASH-LITE').toUpperCase()})`;

          setChatMessages(prev => {
            const exists = prev.some(m => m.id === streamMsgId);
            if (!exists) {
              return [
                ...prev,
                {
                  id: streamMsgId,
                  sender: 'assistant',
                  text: fullText,
                  timestamp: ts,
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

      const finalText = streamResult.text?.trim();
      if (!finalText) {
        await runBlogFallback();
        return;
      }

      setTokensUsedSession(getSessionTokensUsed());
      setQuotaCheckStatus(prev => {
        const isVertex = streamResult.endpointMode === 'vertex' || /^AQ\./i.test(activeKey);
        const resolved = streamResult.model || activeModelChoice;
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
          lang: undefined,
          keyType: normalizedEndpoint === 'vertex' ? 'vertex_express' : 'ai_studio',
          endpointMode: normalizedEndpoint,
          providerLabel: streamResult.provider || prev?.providerLabel,
          resolvedModel: resolved,
          testTokensUsed: streamResult.usage?.totalTokens ?? prev?.testTokensUsed,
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

      const ts = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      setChatMessages(prev => {
        const exists = prev.some(m => m.id === streamMsgId);
        if (exists) {
          return prev.map(m =>
            m.id === streamMsgId
              ? {
                  ...m,
                  text: finalText,
                  timestamp: ts,
                  provider: streamResult.provider || m.provider || 'GOOGLE GEMINI',
                  usage: streamResult.usage,
                }
              : m
          );
        }
        return [
          ...prev,
          {
            id: streamMsgId,
            sender: 'assistant',
            text: finalText,
            timestamp: ts,
            provider: streamResult.provider || 'GOOGLE GEMINI',
            usage: streamResult.usage,
          },
        ];
      });
    } catch (err: any) {
      if (err?.name === 'AbortError' && controller.signal.aborted) {
        return;
      }

      if (err instanceof StreamAiError) {
        if (err.quotaExhausted || err.code === 429) {
          setSavedQuotaStatus({
            valid: false,
            status: 'quota_exhausted',
            message: err.message,
            hint: err.hint,
            checkedAt: new Date().toISOString(),
          });
          await runBlogFallback();
          return;
        }
        if ((err.invalidKey || err.code === 401 || err.code === 403 || err.code === 400) && !err.missingKey) {
          setChatMessages(prev => [
            ...prev,
            {
              id: (Date.now() + 1).toString(),
              sender: 'assistant',
              text: `⚠️ **${lang === 'en' ? 'API Key Error' : 'Błąd Klucza API'} (${err.code}):** ${err.message || 'Invalid API key.'}\n\n${err.hint ? `💡 *${err.hint}*` : ''}`,
              timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              provider: `GEMINI ERROR (${err.code})`,
            },
          ]);
          return;
        }
      }

      await runBlogFallback();
    } finally {
      abortControllerRef.current = null;
      setIsAiThinking(false);
    }
  };

  handleSendMessageRef.current = handleSendMessage;

  const modalContent = (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="blog_stats_modal_wrapper"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          className="modal-portal-viewport z-50 flex items-center justify-center p-2 short:p-1 overflow-hidden overscroll-contain"
        >
          {/* Backdrop */}
          <div
            onClick={onClose}
            className="fixed inset-0 bg-[#050a19]/75 backdrop-blur-[4px] touch-none overscroll-none"
          />

          {/* Modal Window Container */}
          <motion.div
            ref={modalWindowRef}
            key="blog_stats_modal"
            id="blog_stats_modal"
            role="dialog"
            aria-modal="true"
            aria-label={lang === 'en' ? 'Blog Stats & AI Synthesis' : 'Statystyki Bloga i Synteza AI'}
            tabIndex={-1}
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 bg-theme-bg1 border border-theme-border w-[95vw] sm:w-[92vw] md:w-[90vw] max-w-3xl lg:max-w-5xl land:w-[94vw] land:max-w-5xl short:w-[94vw] short:max-w-5xl h-[min(90dvh,900px)] max-h-[calc(100dvh-1rem)] land:h-[calc(100dvh-1rem)] land:max-h-[calc(100dvh-1rem)] short:h-[calc(100dvh-1rem)] short:max-h-[calc(100dvh-1rem)] rounded-[12px] shadow-[0_0_0_1px_rgba(2,6,23,0.6),0_24px_60px_-12px_rgba(2,6,23,0.9),0_0_120px_rgba(2,6,23,0.6)] flex flex-col overflow-hidden my-auto min-w-0 font-mono text-xs select-text"
          >
          {/* Header */}
          <div className="shrink-0 px-3.5 sm:px-5 desk:px-6 pt-3.5 sm:pt-4 pb-3 land:py-1.5 desk:pt-4 desk:pb-3 border-b border-theme-border bg-theme-bg1 modal-header-glow shadow-[0_12px_24px_-12px_rgba(2,6,23,0.8)] relative z-20 flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div className="w-7 h-7 rounded-[6px] bg-theme-bg2 border border-theme-border text-theme-accent flex items-center justify-center shrink-0">
                <FileText size={15} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="hidden desk:flex items-center gap-1.5 text-[11px] uppercase text-[var(--text-dim)] tracking-wider truncate">
                  <span className="text-theme-accent font-bold shrink-0">@tomekdot Dev Log</span>
                  <span>·</span>
                  <span className="truncate">{lang === 'en' ? 'Journal & AI Inspector' : 'Dziennik & Inspektor AI'}</span>
                </div>
                <h2 className="text-xs sm:text-sm desk:text-base font-bold font-mono text-[var(--text)] tracking-wider uppercase truncate leading-tight">
                  <span className="sm:hidden">{lang === 'en' ? 'JOURNAL INSPECTOR' : 'INSPEKTOR DZIENNIKA'}</span>
                  <span className="hidden sm:inline">{lang === 'en' ? 'JOURNAL INSPECTOR & AI SYNTHESIS' : 'INSPEKTOR DZIENNIKA I SYNTEZA AI'}</span>
                </h2>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {onOpenGalaxyGraph && (
                <button
                  type="button"
                  onClick={() => onOpenGalaxyGraph('all')}
                  className="desk:hidden h-9 land:h-8 px-2.5 sm:px-3 w-9 sm:w-auto bg-[#c084fc]/[0.12] hover:bg-[#c084fc]/[0.22] border border-[#c084fc]/70 text-[#f3e8ff] rounded-[6px] transition-all cursor-pointer flex items-center justify-center gap-1.5 text-[11px] font-mono font-semibold uppercase tracking-[0.06em] touch-manipulation"
                  aria-label={lang === 'en' ? 'Open Galaxy Graph' : 'Otwórz Graf Galaktyki'}
                >
                  <Sparkles size={14} className="text-[#c084fc] shrink-0" />
                  <span className="hidden sm:inline">{lang === 'en' ? 'GALAXY GRAPH' : 'GRAF GALAKTYKI'}</span>
                </button>
              )}
              <div className="tooltip-trigger">
                <button
                  type="button"
                  id="blog_stats_close_btn"
                  onClick={onClose}
                  className="w-9 h-9 land:w-8 land:h-8 text-[var(--text-dim)] hover:text-[#f87171] hover:bg-[#f87171]/[0.08] hover:border-[#f87171] rounded-[6px] transition-all border border-theme-border bg-theme-bg2 shrink-0 cursor-pointer flex items-center justify-center touch-manipulation"
                  aria-label={lang === 'en' ? 'Close modal (Esc)' : 'Zamknij okno (Esc)'}
                >
                  <X size={16} />
                </button>
                <span className="tooltip" role="tooltip">
                  {lang === 'en' ? 'Close (Esc)' : 'Zamknij (Esc)'}
                </span>
              </div>
            </div>
          </div>

          {/* Tabs: Fixed 3-column grid */}
          <div className="shrink-0 relative z-10 grid grid-cols-3 border-b border-theme-border font-mono bg-theme-bg1">
            <button
              type="button"
              id="blog_modal_tab_synthesis"
              onClick={() => setActiveTab('synthesis')}
              className={`min-w-0 h-11 land:h-8 short:h-8 desk:h-9 xl:h-10 px-1.5 xl:px-4 flex items-center justify-center gap-1.5 border-b-2 text-[11px] xl:text-xs font-bold uppercase transition-all cursor-pointer touch-manipulation ${
                activeTab === 'synthesis'
                  ? 'border-theme-accent text-theme-accent bg-theme-accent/[0.08]'
                  : 'border-transparent text-[var(--text-dim)] hover:text-[var(--text)]'
              }`}
            >
              <GitCompare size={13} className={activeTab === 'synthesis' ? 'text-theme-accent shrink-0' : 'text-[var(--text-dim)] shrink-0'} />
              <span className="truncate 2xl:hidden">{lang === 'en' ? 'SYNTHESIS' : 'SYNTEZA'}</span>
              <span className="hidden 2xl:inline truncate">{lang === 'en' ? 'ARTICLE SYNTHESIS' : 'SYNTEZA ARTYKUŁÓW'}</span>
            </button>

            <button
              type="button"
              id="blog_modal_tab_chat"
              onClick={() => setActiveTab('interactive_chat')}
              className={`min-w-0 h-11 land:h-8 short:h-8 desk:h-9 xl:h-10 px-1.5 xl:px-4 flex items-center justify-center gap-1.5 border-b-2 text-[11px] xl:text-xs font-bold uppercase transition-all cursor-pointer touch-manipulation ${
                activeTab === 'interactive_chat'
                  ? 'border-[#c084fc] text-[#f3e8ff] bg-[#c084fc]/[0.12]'
                  : 'border-transparent text-[var(--text-dim)] hover:text-[var(--text)]'
              }`}
            >
              <Bot size={13} className={activeTab === 'interactive_chat' ? 'text-[#c084fc] shrink-0' : 'text-[var(--text-dim)] shrink-0'} />
              <span className="truncate 2xl:hidden">{lang === 'en' ? 'AI CHAT' : 'CZAT AI'}</span>
              <span className="hidden 2xl:inline truncate">{lang === 'en' ? 'ARTICLE AI CHAT' : 'CZAT AI Z ARTYKUŁEM'}</span>
            </button>

            <button
              type="button"
              id="blog_modal_tab_index"
              onClick={() => setActiveTab('analytics')}
              className={`min-w-0 h-11 land:h-8 short:h-8 desk:h-9 xl:h-10 px-1.5 xl:px-4 flex items-center justify-center gap-1.5 border-b-2 text-[11px] xl:text-xs font-bold uppercase transition-all cursor-pointer touch-manipulation ${
                activeTab === 'analytics'
                  ? 'border-theme-accent text-theme-accent bg-theme-accent/[0.08]'
                  : 'border-transparent text-[var(--text-dim)] hover:text-[var(--text)]'
              }`}
            >
              <BookOpen size={13} className={activeTab === 'analytics' ? 'text-theme-accent shrink-0' : 'text-[var(--text-dim)] shrink-0'} />
              <span className="truncate 2xl:hidden">{lang === 'en' ? 'INDEX' : 'INDEKS'}</span>
              <span className="hidden 2xl:inline truncate">{lang === 'en' ? 'JOURNAL INDEX' : 'INDEKS DZIENNIKA'}</span>
            </button>
          </div>

          {/* Body */}
          <div 
            ref={modalBodyRef}
            className={`relative flex-1 min-h-0 min-w-0 w-full bg-theme-bg1 ${
              activeTab === 'synthesis'
                ? 'flex flex-col overflow-hidden'
                : activeTab === 'interactive_chat'
                  ? 'modal-scroll-safe overflow-y-auto overflow-x-hidden flex flex-col p-2.5 desk:p-3 short:p-1.5 scrollbar-thin scrollbar-thumb-theme-border'
                  : 'modal-scroll-safe overflow-y-auto overflow-x-hidden p-3 desk:p-5 short:p-2 space-y-3 short:space-y-1.5 scrollbar-thin scrollbar-thumb-theme-border'
            }`}
          >
            {/* TAB 1: SYNTHESIS & VERSION COMPARISON (Two-column Journal Inspector) */}
            {activeTab === 'synthesis' && (() => {
              const stepList = filteredPosts.length > 0 ? filteredPosts : postsList;
              const currentStepIdx = Math.max(0, stepList.findIndex(p => p.id === selectedPostId));
              const stepPost = (direction: -1 | 1) => {
                if (stepList.length === 0) return;
                const nextIdx = (currentStepIdx + direction + stepList.length) % stepList.length;
                setSelectedPostId(stepList[nextIdx].id);
              };
              const selectedReadTime = selectedPost
                ? calculateReadingTime(lang === 'en' ? selectedPost.contentEn : selectedPost.contentPl, lang)
                : '';

              return (
              <div className="inspector min-w-0">
                {/* Left Sidebar (>= 1024px): Article List */}
                <aside
                  aria-label={lang === 'en' ? 'Journal articles' : 'Lista artykułów'}
                  className="inspector__list scrollbar-thin scrollbar-thumb-theme-border"
                >
                  <div className="px-1 pt-0.5 pb-1.5 shrink-0">
                    <div className="relative flex items-center">
                      <Search size={12} className="absolute left-2.5 text-[var(--text-dim)] pointer-events-none" />
                      <input
                        type="text"
                        value={articleSearchQuery}
                        onChange={e => setArticleSearchQuery(e.target.value)}
                        placeholder={lang === 'en' ? 'Filter articles...' : 'Filtruj wpisy...'}
                        className="w-full h-8 bg-theme-bg1 border border-theme-border rounded-[6px] pl-7 pr-7 text-[11px] font-mono text-[var(--text)] placeholder-[var(--text-dim)]/75 focus:outline-none focus:border-theme-accent"
                      />
                      {articleSearchQuery && (
                        <button
                          type="button"
                          onClick={() => setArticleSearchQuery('')}
                          className="absolute right-1.5 w-5 h-5 flex items-center justify-center text-[var(--text-dim)] hover:text-[var(--text)] rounded-[4px] cursor-pointer"
                          aria-label={lang === 'en' ? 'Clear search' : 'Wyczyść filtr'}
                        >
                          <X size={11} />
                        </button>
                      )}
                    </div>
                  </div>

                  {filteredPosts.length === 0 ? (
                    <div className="p-4 text-[11px] font-mono text-[var(--text-dim)] text-center">
                      {lang === 'en' ? 'No articles match your filter.' : 'Brak pasujących artykułów.'}
                    </div>
                  ) : (
                    filteredPosts.map(p => {
                      const isSelected = p.id === selectedPostId;
                      const pTitle = lang === 'en' ? p.titleEn : p.titlePl;
                      return (
                        <button
                          type="button"
                          key={p.id}
                          data-article-id={p.id}
                          aria-current={isSelected ? 'true' : undefined}
                          onClick={() => setSelectedPostId(p.id)}
                          className="inspector__item shrink-0"
                        >
                          <div className="inspector__meta flex items-center justify-between gap-2 tabular-nums">
                            <span className={isSelected ? 'text-theme-accent font-semibold' : 'text-[var(--text-dim)]'}>
                              #{p.id}
                            </span>
                            <span>{p.date}</span>
                          </div>
                          <div className="inspector__title mt-1">
                            {pTitle}
                          </div>
                          <div className="inspector__meta mt-1.5 truncate">
                            {p.tags.slice(0, 3).map(t => `#${t.toLowerCase()}`).join(' ')}
                          </div>
                        </button>
                      );
                    })
                  )}
                </aside>

                {/* Right Column: Sticky Article Header + Scrollable Article Body */}
                <div
                  ref={articleScrollRef}
                  onScroll={(e) => updateReaderProgress(e.currentTarget)}
                  onMouseUp={handleArticleSelectionCheck}
                  onTouchEnd={handleArticleSelectionCheck}
                  className="inspector__article modal-scroll-safe scrollbar-thin scrollbar-thumb-theme-border"
                >
                  {/* Mobile / Tablet (< 1024px) Articles Dropdown Bar */}
                  <div className="lg:hidden px-4 py-2 border-b border-theme-border bg-theme-bg0">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setShowMobileArticleMenu(prev => !prev)}
                        aria-expanded={showMobileArticleMenu}
                        className="h-8 px-2.5 bg-theme-bg2 hover:bg-theme-bg3 border border-theme-border hover:border-theme-accent rounded-[6px] text-[11px] font-mono font-semibold text-[var(--text)] inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
                      >
                        <ListFilter size={12} className="text-theme-accent shrink-0" />
                        <span>
                          {lang === 'en' ? `Articles (${filteredPosts.length})` : `Artykuły (${filteredPosts.length})`}
                        </span>
                        <ChevronDown size={12} className={`text-[var(--text-dim)] transition-transform ${showMobileArticleMenu ? 'rotate-180' : ''}`} />
                      </button>

                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-mono text-[var(--text-dim)] tabular-nums">
                          #{selectedPost?.id} · {currentStepIdx + 1}/{stepList.length}
                        </span>
                        <button
                          type="button"
                          onClick={() => stepPost(-1)}
                          className="w-8 h-8 bg-theme-bg2 hover:bg-theme-bg3 border border-theme-border hover:border-theme-accent text-[var(--text-dim)] hover:text-[var(--text)] rounded-[6px] flex items-center justify-center cursor-pointer touch-manipulation"
                          aria-label={lang === 'en' ? 'Previous article' : 'Poprzedni artykuł'}
                        >
                          <ChevronLeft size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => stepPost(1)}
                          className="w-8 h-8 bg-theme-bg2 hover:bg-theme-bg3 border border-theme-border hover:border-theme-accent text-[var(--text-dim)] hover:text-[var(--text)] rounded-[6px] flex items-center justify-center cursor-pointer touch-manipulation"
                          aria-label={lang === 'en' ? 'Next article' : 'Następny artykuł'}
                        >
                          <ChevronRight size={14} />
                        </button>
                      </div>
                    </div>

                    {showMobileArticleMenu && (
                      <div className="mt-2 p-2 bg-theme-bg1 border border-theme-border rounded-[8px] space-y-2 animate-fadeIn">
                        <div className="relative flex items-center">
                          <Search size={12} className="absolute left-2.5 text-[var(--text-dim)] pointer-events-none" />
                          <input
                            type="text"
                            value={articleSearchQuery}
                            onChange={e => setArticleSearchQuery(e.target.value)}
                            placeholder={lang === 'en' ? 'Filter articles...' : 'Filtruj wpisy...'}
                            className="w-full h-8 bg-theme-bg0 border border-theme-border rounded-[6px] pl-7 pr-7 text-[11px] font-mono text-[var(--text)] placeholder-[var(--text-dim)]/75 focus:outline-none focus:border-theme-accent"
                          />
                          {articleSearchQuery && (
                            <button
                              type="button"
                              onClick={() => setArticleSearchQuery('')}
                              className="absolute right-1.5 w-5 h-5 flex items-center justify-center text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer"
                              aria-label={lang === 'en' ? 'Clear search' : 'Wyczyść filtr'}
                            >
                              <X size={11} />
                            </button>
                          )}
                        </div>
                        <div className="max-h-56 overflow-y-auto space-y-1 scrollbar-thin scrollbar-thumb-theme-border">
                          {filteredPosts.map(p => {
                            const isSelected = p.id === selectedPostId;
                            return (
                              <button
                                key={p.id}
                                type="button"
                                aria-current={isSelected ? 'true' : undefined}
                                onClick={() => {
                                  setSelectedPostId(p.id);
                                  setShowMobileArticleMenu(false);
                                }}
                                className="inspector__item"
                              >
                                <div className="inspector__meta flex items-center justify-between gap-2 tabular-nums">
                                  <span className={isSelected ? 'text-theme-accent font-semibold' : 'text-[var(--text-dim)]'}>#{p.id}</span>
                                  <span>{p.date}</span>
                                </div>
                                <div className="inspector__title mt-0.5">{lang === 'en' ? p.titleEn : p.titlePl}</div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {selectedPost && (
                    <>
                      {/* Sticky Article Header */}
                      <div className="inspector__article-head px-4 sm:px-6 pt-3.5 pb-0 space-y-2.5">
                        {/* Meta + Segmented Version Switcher */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-xs font-mono text-[var(--text-dim)] tabular-nums">
                            <span>{selectedPost.date}</span>
                            <span>·</span>
                            <span>{selectedReadTime}</span>
                          </div>

                          <div className="inline-flex items-center gap-1 p-0.5 bg-theme-bg0 border border-theme-border rounded-[6px] shrink-0">
                            <button
                              type="button"
                              onClick={() => setVersionMode('v2_ai')}
                              className={`px-2.5 py-1 text-[11px] font-mono font-semibold uppercase rounded-[6px] transition-all cursor-pointer touch-manipulation ${
                                versionMode === 'v2_ai'
                                  ? 'bg-[#c084fc]/[0.16] text-[#f3e8ff] border border-[#c084fc]/70'
                                  : 'text-[var(--text-dim)] hover:text-[var(--text)] border border-transparent'
                              }`}
                            >
                              v2.0 AI
                            </button>
                            <button
                              type="button"
                              onClick={() => setVersionMode('v1_draft')}
                              className={`px-2.5 py-1 text-[11px] font-mono font-semibold uppercase rounded-[6px] transition-all cursor-pointer touch-manipulation ${
                                versionMode === 'v1_draft'
                                  ? 'bg-theme-bg3 text-[var(--text)] border border-theme-accent/50'
                                  : 'text-[var(--text-dim)] hover:text-[var(--text)] border border-transparent'
                              }`}
                            >
                              v1.0 Draft
                            </button>
                            <button
                              type="button"
                              onClick={() => setVersionMode('diff')}
                              className={`px-2.5 py-1 text-[11px] font-mono font-semibold uppercase rounded-[6px] transition-all cursor-pointer touch-manipulation ${
                                versionMode === 'diff'
                                  ? 'bg-theme-accent/[0.15] text-theme-accent border border-theme-accent/70'
                                  : 'text-[var(--text-dim)] hover:text-[var(--text)] border border-transparent'
                              }`}
                            >
                              <span className="sm:hidden">Diff</span>
                              <span className="hidden sm:inline">Diff View</span>
                            </button>
                          </div>
                        </div>

                        {/* Article Title & Actions */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                          <h3 className="text-xl sm:text-2xl font-sans font-bold leading-[1.3] [text-wrap:balance] text-[var(--text)] break-words min-w-0">
                            {lang === 'en' ? selectedPost.titleEn : selectedPost.titlePl}
                          </h3>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleDiscussInChat()}
                              className="h-[34px] px-3.5 bg-[#c084fc]/[0.14] hover:bg-[#c084fc]/[0.24] border border-[#c084fc]/75 text-[#f3e8ff] rounded-[6px] inline-flex items-center justify-center gap-1.5 text-[11px] font-mono font-semibold uppercase tracking-[0.06em] transition-all cursor-pointer touch-manipulation whitespace-nowrap"
                            >
                              <Bot size={14} className="text-[#c084fc] shrink-0" />
                              <span>
                                {versionMode === 'diff'
                                  ? (lang === 'en' ? 'Audit Diff' : 'Audyt Diff')
                                  : versionMode === 'v1_draft'
                                    ? (lang === 'en' ? 'Discuss v1.0' : 'Omów v1.0')
                                    : (lang === 'en' ? 'Debate AI' : 'Polemika AI')}
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={handleCopy}
                              className="h-[34px] px-3.5 bg-theme-bg2 hover:bg-theme-bg3 border border-theme-border hover:border-theme-accent text-[var(--text)] rounded-[6px] inline-flex items-center justify-center gap-1.5 text-[11px] font-mono font-semibold uppercase tracking-[0.06em] transition-all cursor-pointer touch-manipulation whitespace-nowrap"
                            >
                              {copiedContent ? <Check size={14} className="text-[#34d399] shrink-0" /> : <Copy size={14} className="shrink-0" />}
                              <span>{copiedContent ? (lang === 'en' ? 'Copied!' : 'Skopiowano!') : (lang === 'en' ? 'Copy MD' : 'Kopiuj')}</span>
                            </button>
                          </div>
                        </div>

                        {/* 2px Article Reading Progress Bar */}
                        <div className="-mx-4 sm:-mx-6 h-[2px] bg-theme-bg0 overflow-hidden" aria-hidden="true">
                          <div
                            ref={readerProgressBarRef}
                            className="h-full w-full bg-theme-accent origin-left transition-transform duration-75"
                            style={{ transform: 'scaleX(0)' }}
                          />
                        </div>
                      </div>

                      {/* Scrollable Article Content Body */}
                      <div className="px-4 sm:px-6 py-4 sm:py-5 pb-16 space-y-4">
                        {/* v2.0 AI Synthesis Log: compact one-paragraph note without duplicate CTA */}
                        {activeAiNote && (
                          <div className="p-3 rounded-[8px] bg-theme-bg2 border border-theme-border border-l-[3px] border-l-[#c084fc] space-y-1">
                            <div className="flex items-center gap-1.5 text-[11px] font-mono font-semibold uppercase tracking-[0.08em] text-[#e9d5ff]">
                              <Sparkles size={13} className="text-[#c084fc] shrink-0" />
                              <span>{lang === 'en' ? 'v2.0 AI Synthesis Log' : 'Dziennik Syntezy v2.0 AI'}</span>
                            </div>
                            <p className="text-[13px] font-sans text-[var(--text)]/90 leading-relaxed">
                              {activeAiNote}
                            </p>
                          </div>
                        )}

                        {/* Selected Text Instant AI Discussion Bar */}
                        {selectedArticleText && (
                          <div className="p-2.5 bg-theme-bg2 border border-theme-accent/70 rounded-[8px] flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                            <div className="flex items-center gap-1.5 min-w-0 max-w-full sm:max-w-md">
                              <Sparkles size={13} className="text-theme-accent shrink-0" />
                              <span className="text-theme-accent font-bold uppercase text-[11px] shrink-0">
                                {lang === 'en' ? 'Selected excerpt:' : 'Zaznaczony fragment:'}
                              </span>
                              <span className="text-[var(--text)] truncate text-[11px] italic bg-theme-bg0 px-1.5 py-0.5 rounded-[4px] border border-theme-border">
                                "{selectedArticleText}"
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  const sel = selectedArticleText;
                                  const currentArticleTitle = lang === 'en' ? selectedPost.titleEn : selectedPost.titlePl;
                                  setSelectedArticleText('');
                                  handleDiscussInChat(
                                    lang === 'en'
                                      ? `Critically debate this specific excerpt from article #${selectedPost.id} ("${currentArticleTitle}"):\n\n> "${sel}"\n\nState what you agree with (strengths), what technical risks/limitations you disagree with or challenge, and how to improve this fragment.`
                                      : `Przeprowadź krytyczną polemikę do tego zaznaczonego fragmentu artykułu #${selectedPost.id} ("${currentArticleTitle}"):\n\n> "${sel}"\n\nWypunktuj z czym się zgadzasz, z czym polemizujesz (jakie są ryzyka/luki techniczne) i jak ten fragment poprawić.`
                                  );
                                }}
                                className="min-h-[34px] sm:min-h-0 px-2.5 py-1 bg-rose-950/80 hover:bg-rose-900 border border-rose-500 text-rose-200 rounded-[6px] text-[11px] font-mono font-bold uppercase transition-all cursor-pointer flex items-center gap-1 touch-manipulation"
                              >
                                <span>{lang === 'en' ? 'Debate Selection' : 'Polemizuj'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const sel = selectedArticleText;
                                  setSelectedArticleText('');
                                  handleDiscussInChat(
                                    lang === 'en'
                                      ? `Analyze and rewrite this selected passage simply and clearly:\n\n> "${sel}"\n\nExplain it in 3 clear bullet points and list concrete improvements.`
                                      : `Wyjaśnij i uprość ten zaznaczony fragment:\n\n> "${sel}"\n\nRozpisz go w 3 prostych punktach i zasugeruj ulepszenia.`
                                  );
                                }}
                                className="min-h-[34px] sm:min-h-0 px-2.5 py-1 bg-theme-bg0 hover:bg-theme-bg3 border border-theme-accent text-theme-accent hover:text-[var(--text)] rounded-[6px] text-[11px] font-mono font-bold uppercase transition-all cursor-pointer flex items-center gap-1 touch-manipulation"
                              >
                                <span>{lang === 'en' ? 'Clarify' : 'Uprość'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setSelectedArticleText('')}
                                className="w-8 h-8 flex items-center justify-center text-[var(--text-dim)] hover:text-[var(--text)] rounded-[6px] text-xs cursor-pointer"
                                title={lang === 'en' ? 'Dismiss' : 'Zamknij'}
                              >
                                ✕
                              </button>
                            </div>
                          </div>
                        )}

                        {versionMode === 'diff' ? (() => {
                          const rawLines = activeDraftContent
                            .split('\n')
                            .map(l => l.trim())
                            .filter(l => Boolean(l));
                          const draftWords = activeDraftContent.trim().split(/\s+/).filter(Boolean).length;
                          const v2Words = activeV2Content.trim().split(/\s+/).filter(Boolean).length;
                          const v2Headings = activeV2Content
                            .split('\n')
                            .filter(l => l.trim().startsWith('#'))
                            .map(h => h.replace(/^#+\s*/, '').trim());

                          return (
                            <div className="space-y-4 text-sm font-sans max-w-[70ch]">
                              {/* Quick Readability & Audit Bar */}
                              <div className="p-3 bg-theme-bg2 border border-theme-border rounded-[8px] space-y-2.5">
                                <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="px-2 py-0.5 rounded-[6px] bg-amber-950/70 border border-amber-500/50 text-amber-300 font-bold">
                                      v1.0 Raw: {draftWords} {lang === 'en' ? 'words' : 'słów'}
                                    </span>
                                    <span className="text-[var(--text-dim)]">→</span>
                                    <span className="px-2 py-0.5 rounded-[6px] bg-[#c084fc]/[0.15] border border-[#c084fc]/60 text-[#f3e8ff] font-bold">
                                      v2.0 AI: {v2Words} {lang === 'en' ? 'words' : 'słów'} ({v2Headings.length} {lang === 'en' ? 'sections' : 'sekcji'})
                                    </span>
                                  </div>
                                  <span className="text-[11px] text-theme-accent">
                                    {lang === 'en'
                                      ? 'Ask AI to audit or debate'
                                      : 'Sprawdź lub polemizuj z AI'}
                                  </span>
                                </div>

                                <div className="flex flex-wrap gap-1.5 font-mono">
                                  <button
                                    type="button"
                                    onClick={() => handleDiscussInChat(
                                      lang === 'en'
                                        ? `Compare v1.0 Raw Draft vs v2.0 AI in detail. Clearly separate: (1) facts originally in Raw v1.0, and (2) code snippets, metrics, or explanations synthesized ONLY in v2.0.`
                                        : `Sprawdź dokładnie co było w surowym szkicu v1.0 Raw, a co zostało dopisane dopiero w wersji v2.0 (w tym przykłady kodu, liczby jak 50ms/100Hz i rozszerzenia).`
                                    )}
                                    className="px-2.5 py-1 bg-theme-bg0 hover:bg-theme-bg3 border border-theme-border hover:border-theme-accent text-[var(--text)] rounded-[6px] text-[11px] font-semibold uppercase cursor-pointer transition-colors"
                                  >
                                    {lang === 'en' ? 'Added in v2.0?' : 'Co dopisano w v2.0?'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDiscussInChat(
                                      lang === 'en'
                                        ? `Let's debate this article critically. List what is solid (Agree), what claims or code patterns I can disagree with or challenge (Disagree / Risks), and what can be improved.`
                                        : `Podyskutujmy krytycznie o tym artykule. Wypunktuj z czym można się zgodzić, z czym warto polemizować (luki, ryzyka w kodzie, niezweryfikowane tezy) i co poprawić.`
                                    )}
                                    className="px-2.5 py-1 bg-theme-bg0 hover:bg-theme-bg3 border border-theme-border hover:border-theme-accent text-[var(--text)] rounded-[6px] text-[11px] font-semibold uppercase cursor-pointer transition-colors"
                                  >
                                    {lang === 'en' ? 'Agree vs Disagree' : 'Zgadzam się vs Polemizuję'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDiscussInChat(
                                      lang === 'en'
                                        ? `The article or diff is dense/hard to read. Rewrite the core argument into 5 crystal-clear points and suggest concrete technical & clarity improvements.`
                                        : `Treść artykułu lub różnice między wersjami są nieczytelne. Rozpisz główną myśl w 5 prostych punktach oraz zaproponuj konkretne poprawki tekstu i kodu.`
                                    )}
                                    className="px-2.5 py-1 bg-theme-bg0 hover:bg-theme-bg3 border border-theme-border hover:border-theme-accent text-[var(--text)] rounded-[6px] text-[11px] font-semibold uppercase cursor-pointer transition-colors"
                                  >
                                    {lang === 'en' ? 'Clarify & Improve' : 'Uprość i popraw'}
                                  </button>
                                </div>
                              </div>

                              {/* Block 1: Original v1.0 Raw Draft Notes */}
                              <div className="p-3.5 bg-amber-950/15 border border-amber-500/40 rounded-[8px] space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-amber-300 font-mono font-bold uppercase text-[11px]">
                                    {lang === 'en' ? '1. Original v1.0 Raw Draft Notes' : '1. Oryginalne surowe notatki (v1.0 Raw)'}
                                  </span>
                                  <span className="text-[11px] font-mono text-amber-300/80 uppercase">
                                    {lang === 'en' ? 'Author Source' : 'Źródło autora'}
                                  </span>
                                </div>
                                <ul className="space-y-1.5 font-sans text-[15px] text-amber-100/90 leading-[1.65] pl-1">
                                  {rawLines.map((line, idx) => (
                                    <li key={idx} className="flex items-start gap-2">
                                      <span className="text-amber-400 select-none shrink-0">•</span>
                                      <span className="break-words">{line.replace(/^[-*]\s*/, '')}</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>

                              {/* Block 2: Formatted v2.0 Expanded Content */}
                              <div className="p-3.5 bg-theme-bg2 border border-[#c084fc]/45 rounded-[8px] space-y-2.5">
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                  <span className="text-[#e9d5ff] font-mono font-bold uppercase text-[11px]">
                                    {lang === 'en' ? '2. Expanded v2.0 Article (Formatted Sections & Added Code)' : '2. Rozwinięty artykuł v2.0 (Sekcje, opisy i dopisany kod)'}
                                  </span>
                                  <span className="text-[11px] font-mono text-[#e9d5ff]/80 uppercase">
                                    +{Math.max(0, v2Words - draftWords)} {lang === 'en' ? 'added words' : 'dopisanych słów'}
                                  </span>
                                </div>
                                <div className="text-[16px] leading-[1.7] text-[var(--text)] font-sans space-y-3 [&>*:first-child]:!mt-0">
                                  <Markdown
                                    remarkPlugins={[remarkGfm]}
                                    components={{
                                      h1: ({ node, ...props }) => <h2 className="text-xl font-sans font-bold text-[var(--text)] mt-5 mb-2" {...props} />,
                                      h2: ({ node, ...props }) => <h3 className="text-lg font-sans font-bold text-[var(--text)] mt-4 mb-2 border-b border-theme-border pb-1" {...props} />,
                                      h3: ({ node, ...props }) => <h4 className="text-base font-sans font-semibold text-[var(--text)] mt-3.5 mb-1.5" {...props} />,
                                      p: ({ node, ...props }) => <p className="mb-3 text-[var(--text)]/90 font-sans text-[16px] leading-[1.7]" {...props} />,
                                      ul: ({ node, ...props }) => <ul className="my-2.5 space-y-1.5 list-disc pl-5 text-[16px] text-[var(--text)] font-sans marker:text-[#c084fc] leading-[1.7]" {...props} />,
                                      ol: ({ node, ...props }) => <ol className="my-2.5 space-y-1.5 list-decimal pl-5 text-[16px] text-[var(--text)] font-sans marker:text-[#c084fc] leading-[1.7]" {...props} />,
                                      li: ({ node, ...props }) => <li className="leading-[1.7] pl-0.5" {...props} />,
                                      strong: ({ node, ...props }) => <strong className="text-[var(--text)] font-semibold" {...props} />,
                                      pre: ({ node, ...props }) => <pre className="p-3.5 my-3 bg-theme-bg0 border border-theme-border rounded-[8px] font-mono text-[13px] overflow-x-auto text-[var(--text)]" {...props} />,
                                      code: ({ node, ...props }) => <code className="px-1.5 py-0.5 bg-theme-bg0 text-[var(--text)] font-mono text-[13px] rounded-[4px] border border-theme-border" {...props} />,
                                    }}
                                  >
                                    {activeV2Content}
                                  </Markdown>
                                </div>
                              </div>
                            </div>
                          );
                        })() : (
                          <div className="max-w-[70ch] text-[16px] leading-[1.7] text-[var(--text)] font-sans space-y-4 [&>*:first-child]:!mt-0">
                            <Markdown 
                              remarkPlugins={[remarkGfm]}
                              components={{
                                h1: ({ node, ...props }) => (
                                  <h1 className="text-xl sm:text-2xl font-bold font-sans text-[var(--text)] leading-[1.3] mt-6 mb-3 normal-case [text-wrap:balance] break-words" {...props} />
                                ),
                                h2: ({ node, ...props }) => (
                                  <h2 className="text-lg sm:text-[20px] font-bold font-sans text-[var(--text)] leading-[1.35] border-b border-theme-border pb-1.5 mt-6 mb-2.5 break-words" {...props} />
                                ),
                                h3: ({ node, ...props }) => (
                                  <h3 className="text-base sm:text-lg font-semibold font-sans text-[var(--text)] leading-[1.4] mt-5 mb-2 break-words" {...props} />
                                ),
                                h4: ({ node, ...props }) => (
                                  <h4 className="text-sm sm:text-base font-semibold font-sans text-[var(--text)] mt-4 mb-1.5 break-words" {...props} />
                                ),
                                p: ({ node, ...props }) => (
                                  <p className="mb-3.5 text-[16px] leading-[1.7] text-[var(--text)]/90 font-sans break-words" {...props} />
                                ),
                                ul: ({ node, ...props }) => (
                                  <ul className="my-3 space-y-2 list-disc list-outside pl-6 marker:text-theme-accent text-[16px] text-[var(--text)]/90 font-sans leading-[1.7]" {...props} />
                                ),
                                ol: ({ node, ...props }) => (
                                  <ol className="my-3 space-y-2 list-decimal list-outside pl-6 marker:text-theme-accent marker:font-mono text-[16px] text-[var(--text)]/90 font-sans leading-[1.7]" {...props} />
                                ),
                                li: ({ node, ...props }) => (
                                  <li className="pl-1 font-sans text-[16px] text-[var(--text)]/90 leading-[1.7] break-words" {...props} />
                                ),
                                strong: ({ node, ...props }) => (
                                  <strong className="text-[var(--text)] font-semibold" {...props} />
                                ),
                                em: ({ node, ...props }) => (
                                  <em className="text-[var(--text-dim)] italic" {...props} />
                                ),
                                blockquote: ({ node, ...props }) => (
                                  <blockquote className="border-l-[3px] border-theme-accent/70 bg-theme-bg2 pl-4 pr-3 py-2.5 my-4 italic text-[var(--text)] text-[15px] font-sans rounded-[8px]" {...props} />
                                ),
                                code: ({ node, inline, className, children, ...props }: any) => {
                                  const isInline = inline || (!className && typeof children === 'string' && !children.includes('\n'));
                                  if (isInline) {
                                    return (
                                      <code
                                        translate="no"
                                        className="px-1.5 py-0.5 bg-theme-bg2 text-[#7dd3fc] border border-theme-border font-mono text-[13px] rounded-[4px] break-words notranslate"
                                        {...props}
                                      >
                                        {children}
                                      </code>
                                    );
                                  }
                                  return (
                                    <pre className="p-3.5 my-3.5 bg-theme-bg0 border border-theme-border rounded-[8px] text-[13px] font-mono text-[var(--text)] overflow-x-auto scrollbar-thin scrollbar-thumb-theme-border leading-relaxed">
                                      <code translate="no" className="block notranslate" {...props}>{children}</code>
                                    </pre>
                                  );
                                },
                                a: ({ node, href, children, ...props }) => {
                                  const safeHref = (href && !href.startsWith('file:') && !href.startsWith('file:///')) ? href : '#';
                                  return (
                                    <a
                                      href={safeHref}
                                      className="text-theme-accent hover:text-white underline underline-offset-[3px] font-sans text-[16px] break-words font-medium"
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      {...props}
                                    >
                                      {children}
                                    </a>
                                  );
                                },
                                img: ({ node, src, alt, ...props }) => {
                                  const safeSrc = (src && !src.startsWith('file:') && !src.startsWith('file:///')) ? src : '';
                                  if (!safeSrc) return null;
                                  return <img src={safeSrc} alt={alt || ''} className="max-w-full my-3 border border-theme-border rounded-[8px] shadow-md" {...props} />;
                                },
                                hr: () => <hr className="my-5 border-theme-border" />
                              }}
                            >
                              {versionMode === 'v1_draft' ? activeDraftContent : activeV2Content}
                            </Markdown>
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </div>
              );
            })()}

            {/* TAB 2: INTERACTIVE ARTICLE AI CHAT & INSPECTOR */}
            {activeTab === 'interactive_chat' && (() => {
              const chatIdx = Math.max(0, postsList.findIndex(p => p.id === selectedPostId));
              const stepChatPost = (dir: -1 | 1) => {
                if (postsList.length === 0) return;
                const next = (chatIdx + dir + postsList.length) % postsList.length;
                setSelectedPostId(postsList[next].id);
              };

              return (
              <div className="flex-1 min-h-0 flex flex-col gap-1.5 land:gap-1 desk:gap-2 font-mono min-w-0">
                {/* Unified Header Bar: Portrait < sm shows compact stepper; sm+ shows DEV LOG AI CHAT badge + inline switcher on land: */}
                <div className="shrink-0 flex items-center justify-between gap-2 p-2 land:p-1.5 desk:px-2.5 desk:py-1.5 bg-theme-bg0 border border-theme-border rounded-[8px] text-xs min-w-0">
                  {/* Portrait (< sm) target article stepper */}
                  <div className="flex sm:hidden items-center gap-1 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => stepChatPost(-1)}
                      className="w-8 h-8 short:w-7 short:h-7 bg-theme-bg2 border border-theme-border rounded-[6px] text-[var(--text-dim)] hover:text-white flex items-center justify-center shrink-0 cursor-pointer touch-manipulation"
                      aria-label={lang === 'en' ? 'Previous article' : 'Poprzedni artykuł'}
                    >
                      <ChevronLeft size={14} />
                    </button>
                    <div className="min-w-0 flex-1 px-1 flex items-center gap-1">
                      <span className="text-[11px] text-theme-accent font-bold shrink-0">#{selectedPost?.id}</span>
                      <span className="text-[11px] text-white font-bold truncate">
                        {selectedPost ? (lang === 'en' ? selectedPost.titleEn : selectedPost.titlePl) : ''}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => stepChatPost(1)}
                      className="w-8 h-8 short:w-7 short:h-7 bg-theme-bg2 border border-theme-border rounded-[6px] text-[var(--text-dim)] hover:text-white flex items-center justify-center shrink-0 cursor-pointer touch-manipulation"
                      aria-label={lang === 'en' ? 'Next article' : 'Następny artykuł'}
                    >
                      <ChevronRight size={14} />
                    </button>
                  </div>

                  {/* Unified sm+ AI Chat Status Badge (compact on land:, full on desk+) */}
                  <div className="hidden sm:flex items-center gap-2 text-[#e9d5ff] font-bold text-[11px] shrink-0">
                    <Terminal size={13} className="text-[#c084fc] shrink-0" />
                    <span className="desk:hidden">DEV LOG AI CHAT</span>
                    <span className="hidden desk:inline">DEV LOG AI CHAT ASSISTANT</span>
                    <span className="w-1.5 h-1.5 rounded-full bg-[#34d399] shrink-0" />
                  </div>

                  {/* Compact inline article switcher on mobile landscape (land:) since tall slider is hidden below desk: */}
                  <div className="hidden land:flex desk:hidden items-center gap-1 min-w-0 flex-1 max-w-xs mx-1 px-1.5 py-0.5 bg-theme-bg2 border border-theme-border rounded-[6px]">
                    <button
                      type="button"
                      onClick={() => stepChatPost(-1)}
                      className="w-6 h-6 bg-theme-bg0 border border-theme-border rounded-[6px] text-[var(--text-dim)] hover:text-white flex items-center justify-center shrink-0 cursor-pointer touch-manipulation"
                      aria-label={lang === 'en' ? 'Previous article' : 'Poprzedni artykuł'}
                    >
                      <ChevronLeft size={12} />
                    </button>
                    <div className="min-w-0 flex-1 px-1 flex items-center gap-1">
                      <span className="text-[11px] text-theme-accent font-bold shrink-0">#{selectedPost?.id}</span>
                      <span className="text-[11px] text-white font-bold truncate">
                        {selectedPost ? (lang === 'en' ? selectedPost.titleEn : selectedPost.titlePl) : ''}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => stepChatPost(1)}
                      className="w-6 h-6 bg-theme-bg0 border border-theme-border rounded-[6px] text-[var(--text-dim)] hover:text-white flex items-center justify-center shrink-0 cursor-pointer touch-manipulation"
                      aria-label={lang === 'en' ? 'Next article' : 'Następny artykuł'}
                    >
                      <ChevronRight size={12} />
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {/* Engine Status / Drawer Toggle */}
                    <button
                      type="button"
                      onClick={() => setShowApiKeyConfig(prev => !prev)}
                      className={`min-h-[36px] land:min-h-[28px] desk:min-h-0 inline-flex items-center gap-1.5 px-2.5 py-1 land:py-0.5 text-[11px] font-mono font-bold uppercase tracking-wider border rounded-[6px] transition-all cursor-pointer touch-manipulation ${
                        localApiKey
                          ? `${savedProvider.badgeClass} hover:brightness-110`
                          : 'bg-theme-bg2 border-theme-border text-[var(--text-dim)] hover:text-white hover:border-theme-accent'
                      }`}
                      title={lang === 'en' ? 'Configure Google Gemini or Local PC Engine (Ollama / LM Studio)' : 'Skonfiguruj Google Gemini lub Silnik Lokalny PC (Ollama / LM Studio)'}
                    >
                      <Key size={11} className={localApiKey ? savedProvider.textClass : 'text-theme-accent'} />
                      <span className="hidden sm:inline">
                        {localApiKey
                          ? `${savedProvider.shortName}: ${activeModel ? activeModel.split('-')[0].toUpperCase() : 'ACTIVE'}`
                          : (lang === 'en' ? 'AI Engine: Setup' : 'Silnik AI: Ustaw')}
                      </span>
                      <span className="sm:hidden">
                        {localApiKey ? savedProvider.shortName : 'AI'}
                      </span>
                      {showApiKeyConfig ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
                    </button>

                    {/* Clear Chat */}
                    <button
                      type="button"
                      onClick={() => {
                        const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                        setChatMessages([
                          {
                            id: 'reset',
                            sender: 'assistant',
                            text: lang === 'en'
                              ? `⚡ **CHAT BUFFER RESET** // Article: \`${selectedPost?.titleEn}\``
                              : `⚡ **RESET PAMIĘCI CZATU** // Artykuł: \`${selectedPost?.titlePl}\``,
                            timestamp: timeStr,
                          }
                        ]);
                      }}
                      className="min-h-[36px] land:min-h-[28px] desk:min-h-0 px-2 desk:px-2.5 py-1 land:py-0.5 text-[11px] text-[var(--text-dim)] hover:text-white bg-theme-bg2 border border-theme-border rounded-[6px] hover:border-theme-accent/60 transition-all cursor-pointer touch-manipulation"
                      title={lang === 'en' ? 'Clear chat history' : 'Wyczyść historię czatu'}
                    >
                      {lang === 'en' ? 'Clear' : 'Wyczyść'}
                    </button>
                  </div>
                </div>

                {/* Collapsible Local & Google AI Configuration Box (scrollable so it fits mobile screens) */}
                {showApiKeyConfig && (
                  <div className="shrink-0 max-h-[48dvh] short:max-h-[55dvh] overflow-y-auto modal-scroll-safe p-3 desk:p-3.5 short:p-2 bg-theme-bg0 border border-theme-accent/50 rounded-[8px] space-y-3 animate-fadeIn text-xs font-sans scrollbar-thin scrollbar-thumb-theme-border">
                    <div className="flex items-start justify-between gap-2 border-b border-theme-border pb-2">
                      <div className="flex items-center gap-2 text-theme-accent font-mono font-bold uppercase text-[11px]">
                        <ShieldCheck size={14} className="text-emerald-400 shrink-0" />
                        <span>{lang === 'en' ? 'AI Engine Selection (Google AI Studio & Local PC)' : 'Wybór Silnika AI (Google AI Studio i Lokalny PC)'}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowApiKeyConfig(false)}
                        className="text-[var(--text-dim)] hover:text-white text-[12px] font-mono px-1 py-0.5"
                      >
                        ✕
                      </button>
                    </div>

                    {/* Engine Selection Pills */}
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-mono uppercase font-bold text-[var(--text-dim)]">
                        {lang === 'en' ? '1. Select Engine:' : '1. Wybierz Silnik AI:'}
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
                                }
                              }}
                              className={`p-2.5 text-left border transition-all cursor-pointer flex items-center justify-between gap-2 ${
                                isSelected
                                  ? `${conf.borderClass} ${conf.bgClass} text-white font-bold ring-1 ring-theme-accent`
                                  : 'bg-theme-bg2/80 border-theme-border text-[var(--text-dim)] hover:text-white hover:border-theme-accent/60'
                              }`}
                            >
                              <div className="flex flex-col min-w-0">
                                <span className="truncate font-bold text-xs">{lang === 'en' ? conf.shortNameEn : conf.shortNamePl}</span>
                                <span className="text-[11px] text-[var(--text-dim)] truncate">
                                  {conf.isLocal 
                                    ? (lang === 'en' ? 'Local PC / Server ($0)' : 'Lokalny PC / Serwer (0 zł)') 
                                    : (lang === 'en' ? 'Google AI Studio (Cloud)' : 'Google AI Studio (Chmura)')}
                                </span>
                              </div>
                              {isSelected && <Check size={14} className="text-emerald-400 shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Provider Details & Model Selector */}
                    <div className={`p-2.5 border text-xs font-mono space-y-2.5 ${effectiveProviderInfo.bgClass} ${effectiveProviderInfo.borderClass}`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-white font-bold uppercase text-[11px]">
                          {lang === 'en' ? effectiveProviderInfo.nameEn : effectiveProviderInfo.namePl}
                        </span>
                        <span className="text-[11px] text-[var(--text-dim)]">
                          {effectiveProviderInfo.requiresKey === false 
                            ? (lang === 'en' ? '• Local Engine (No Key Required)' : '• Silnik Lokalny (Bez Klucza)') 
                            : (lang === 'en' ? '• Requires Google AI Key' : '• Wymaga Klucza Google AI')}
                        </span>
                      </div>

                      {/* HTTPS Mixed Content Notice for Local Engines */}
                      {effectiveProviderInfo.isLocal && typeof window !== 'undefined' && window.location.protocol === 'https:' && (
                        <div className="p-2 bg-amber-950/40 border border-amber-600/60 text-amber-300 text-[11px] font-sans leading-relaxed">
                          <span>{lang === 'en' ? '⚠️ On GitHub Pages (HTTPS), browsers block direct requests to http://localhost. Run locally via "npm run dev" or use Gemini.' : '⚠️ Na GitHub Pages (HTTPS) przeglądarka blokuje połączenia do http://localhost. Uruchom "npm run dev" lokalnie lub użyj Gemini.'}</span>
                        </div>
                      )}

                      {/* Model Input - Quick-select pills + editable model name */}
                      <div className="pt-1.5 border-t border-theme-border space-y-1.5">
                        <label className="text-[11px] text-[var(--text-dim)] uppercase font-bold flex items-center justify-between gap-2 flex-wrap">
                          <span>{lang === 'en' ? 'Model Selection:' : 'Wybór Modelu:'}</span>
                          <span className="text-[11px] text-[var(--text-dim)] font-mono lowercase">
                            {effectiveProviderInfo.id === 'custom' || effectiveProviderInfo.isLocal
                              ? 'np. llama3.2, deepseek-r1:8b, local-model'
                              : 'gemini-3.1-flash-lite (default), gemini-3.5-flash-lite, gemini-3.8-flash, gemini-4-hydrogen, gemini-4-neon, gemini-4-argon, gemini-4-carbon'}
                          </span>
                        </label>
                        {effectiveProviderInfo.availableModels?.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pb-1">
                            {effectiveProviderInfo.availableModels.map((m) => {
                              const currentVal = (selectedModel || effectiveProviderInfo.defaultModel).trim();
                              const isCurrent = currentVal === m.id;
                              const badgeLabel = m.badge === 'Default' ? (lang === 'en' ? 'Default' : 'Domyślny') : m.badge;
                              return (
                                <button
                                  key={m.id}
                                  type="button"
                                  onClick={() => setSelectedModel(m.id)}
                                  className={`px-2 py-1 text-[11px] font-mono border transition-all cursor-pointer flex items-center gap-1.5 ${
                                    isCurrent
                                      ? 'bg-theme-bg3 border-theme-accent text-[var(--text)] font-bold'
                                      : 'bg-theme-bg2 border-theme-border text-[var(--text-dim)] hover:text-white hover:border-theme-accent/60'
                                  }`}
                                >
                                  <span>{lang === 'en' ? m.labelEn : m.labelPl}</span>
                                  {badgeLabel && (
                                    <span className={`px-1 py-0.2 text-[11px] uppercase border ${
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
                          value={selectedModel || (effectiveProviderInfo.isLocal ? 'llama3.2' : 'gemini-3.1-flash-lite')}
                          onChange={(e) => setSelectedModel(e.target.value)}
                          placeholder={effectiveProviderInfo.isLocal ? 'llama3.2' : 'gemini-3.1-flash-lite'}
                          className="w-full bg-theme-bg2 border border-theme-border text-white text-xs px-2.5 py-1.5 font-mono focus:outline-none focus:border-theme-accent placeholder:text-[var(--text-dim)]/70"
                        />
                      </div>

                      {/* Base URL for Custom Engine */}
                      {effectiveProviderInfo.isLocal && (
                        <div className="pt-1.5 border-t border-theme-border space-y-1">
                          <label className="text-[11px] text-[var(--text-dim)] uppercase font-bold flex items-center justify-between">
                            <span>{lang === 'en' ? 'Endpoint Base URL:' : 'Adres Endpointu:'}</span>
                            <span className="text-[11px] text-[var(--text-dim)] font-mono">
                              (np. http://localhost:11434/v1 lub http://localhost:1234/v1)
                            </span>
                          </label>
                          <input
                            type="text"
                            value={customBaseUrl}
                            onChange={(e) => setCustomBaseUrl(e.target.value)}
                            placeholder="http://localhost:11434/v1"
                            className="w-full bg-theme-bg2 border border-theme-border px-2.5 py-1.5 text-xs font-mono text-white placeholder-[var(--text-dim)]/70 focus:outline-none focus:border-theme-accent"
                          />
                        </div>
                      )}
                    </div>

                    {/* Key Input */}
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-mono uppercase font-bold text-[var(--text-dim)] block">
                        {lang === 'en' ? 'API Key (Optional for Custom Host / Required for Gemini):' : 'Klucz API (Opcjonalny dla Własnego Hosta / Wymagany dla Gemini):'}
                      </label>
                      <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                        <div className="relative flex-1 min-w-[180px]">
                          <input
                            type={showKeySecret ? 'text' : 'password'}
                            value={apiKeyInput}
                            onChange={(e) => setApiKeyInput(e.target.value)}
                            placeholder={
                              effectiveProviderInfo.requiresKey === false
                                ? (lang === 'en' ? 'Optional (Local Engine)' : 'Opcjonalny (Silnik Lokalny)')
                                : (lang === 'en' ? effectiveProviderInfo.placeholderEn : effectiveProviderInfo.placeholderPl)
                            }
                            className="w-full bg-theme-bg2 border border-theme-border p-1.5 pr-8 text-xs font-mono text-white placeholder-[var(--text-dim)]/70 focus:outline-none focus:border-theme-accent"
                          />
                          <button
                            type="button"
                            onClick={() => setShowKeySecret(prev => !prev)}
                            className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[var(--text-dim)] hover:text-white p-1"
                          >
                            {showKeySecret ? <EyeOff size={12} /> : <Eye size={12} />}
                          </button>
                        </div>

                        <button
                          type="button"
                          disabled={isCheckingKey}
                          onClick={() => handleCheckApiKeyQuota()}
                          className="px-2.5 py-1.5 bg-theme-bg2 border border-theme-accent/60 text-theme-accent font-mono font-bold text-xs uppercase hover:bg-theme-bg3 flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap disabled:opacity-50"
                        >
                          <Sparkles size={12} className={isCheckingKey ? 'animate-spin' : ''} />
                          <span>{isCheckingKey ? (lang === 'en' ? 'Checking...' : 'Sprawdzam...') : (lang === 'en' ? 'Check Quota' : 'Limity')}</span>
                        </button>

                        <button
                          type="button"
                          onClick={handleSaveApiKey}
                          className="px-3 py-1.5 bg-theme-accent text-[#041428] font-mono font-bold text-xs uppercase tracking-wider hover:brightness-110 flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap"
                        >
                          <Save size={12} />
                          <span>{lang === 'en' ? 'Save' : 'Zapisz'}</span>
                        </button>

                        {(localApiKey || apiKeyInput || customBaseUrl || selectedModel || customModelInput || selectedProviderId !== 'unknown') && (
                          <button
                            type="button"
                            onClick={handleClearApiKey}
                            className="px-2.5 py-1.5 bg-rose-950/70 border border-rose-800 text-rose-300 font-mono font-bold text-xs uppercase hover:bg-rose-900 flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap"
                            title={lang === 'en' ? 'Exit paid/cloud key mode and return to free offline mode' : 'Wyjdź z trybu klucza API i wróć do darmowego trybu offline'}
                          >
                            <Trash2 size={12} />
                            <span>{lang === 'en' ? 'Reset / Offline' : 'Wyłącz / Offline'}</span>
                          </button>
                        )}
                      </div>

                      {/* Token Quota & Output Tokens Controls */}
                      <div className="p-2.5 bg-theme-bg2/80 border border-theme-border space-y-2 text-[11px] font-mono">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-theme-accent font-bold uppercase">
                            {lang === 'en' ? 'Quota & Tokens:' : 'Quota i Limity Tokenów:'}
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="text-[var(--text)]/90">
                              {lang === 'en' ? 'Used:' : 'Zużyto:'} <strong className="text-white">{tokensUsedSession.toLocaleString()}</strong>
                              {sessionTokenLimitInput.trim() ? ` / ${Number(sessionTokenLimitInput).toLocaleString()} tok` : ' tok'}
                            </span>
                            <button
                              type="button"
                              onClick={() => { resetSessionTokensUsed(); setTokensUsedSession(0); }}
                              className="px-1.5 py-0.5 bg-theme-bg0 hover:bg-theme-bg3 border border-theme-border text-[var(--text)]/90 text-[11px] uppercase cursor-pointer"
                            >
                              {lang === 'en' ? 'Reset' : 'Resetuj'}
                            </button>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div>
                            <label className="text-[11px] text-[var(--text-dim)] uppercase block mb-0.5">
                              {lang === 'en' ? 'Session Token Limit:' : 'Limit tokenów sesji:'}
                            </label>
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
                              className="w-full bg-theme-bg0 border border-theme-border px-2 py-1 text-xs text-white placeholder-[var(--text-dim)]/70 focus:outline-none focus:border-theme-accent"
                            />
                          </div>
                          <div>
                            <label className="text-[11px] text-[var(--text-dim)] uppercase block mb-0.5">
                              {lang === 'en' ? 'Max Output Tokens:' : 'Maks. tokenów odpowiedzi:'}
                            </label>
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
                              className="w-full bg-theme-bg0 border border-theme-border px-2 py-1 text-xs text-white placeholder-[var(--text-dim)]/70 focus:outline-none focus:border-theme-accent"
                            />
                          </div>
                        </div>

                        {(() => {
                          const displayQuota = localizeQuotaCheckStatus(quotaCheckStatus, lang);
                          if (!displayQuota) return null;
                          return (
                            <div className={`p-2 border text-[11px] font-sans space-y-0.5 ${
                              displayQuota.valid
                                ? 'bg-emerald-950/30 border-emerald-500/60 text-emerald-200'
                                : displayQuota.status === 'quota_exhausted'
                                ? 'bg-amber-950/35 border-amber-500/70 text-amber-200'
                                : 'bg-rose-950/35 border-rose-500/70 text-rose-200'
                            }`}>
                              <div className="font-mono font-bold">
                                {displayQuota.valid ? '✅ ' : '⚠️ '}
                                {displayQuota.providerLabel || displayQuota.status}
                              </div>
                              {displayQuota.message && <div>{displayQuota.message}</div>}
                              {displayQuota.quotaInfo && (
                                <div className="font-mono text-[11px] text-[var(--text)]/90">
                                  RPM: {displayQuota.quotaInfo.rpm} • TPM: {displayQuota.quotaInfo.tpm}
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </div>

                      {keyStatusFeedback && (
                        <div className="p-1.5 bg-theme-accent/15 border border-theme-accent text-theme-accent font-mono text-[11px]">
                          {keyStatusFeedback}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Compact 1-row Article Selector Bar in Chat Tab (Desktop desk+ only; saves vertical space for chat stream) */}
                <div className="hidden desk:flex items-center gap-2 shrink-0 bg-theme-bg2 border border-theme-border rounded-[8px] px-2.5 py-1.5 text-xs min-w-0">
                  <span className="text-[var(--text-dim)] text-[11px] uppercase font-bold tracking-wider shrink-0">
                    {lang === 'en' ? 'Target:' : 'Artykuł:'}
                  </span>

                  <div
                    ref={chatSliderRef}
                    className="flex-1 flex items-center gap-1.5 overflow-x-auto scrollbar-none scroll-smooth min-w-0"
                  >
                    {postsList.map(p => {
                      const isSelected = p.id === selectedPostId;
                      const pTitle = lang === 'en' ? p.titleEn : p.titlePl;
                      return (
                        <button
                          type="button"
                          key={p.id}
                          data-chat-article-id={p.id}
                          onClick={() => setSelectedPostId(p.id)}
                          title={pTitle}
                          className={`shrink-0 max-w-[230px] px-2 py-1 border rounded-[6px] text-[11px] font-mono transition-all cursor-pointer flex items-center gap-1.5 ${
                            isSelected
                              ? 'bg-[#c084fc]/[0.15] border-[#c084fc]/75 text-[#f3e8ff] font-bold'
                              : 'bg-theme-bg0 border-theme-border text-[var(--text-dim)] hover:text-white hover:border-theme-accent/60'
                          }`}
                        >
                          <span className={`font-bold shrink-0 ${isSelected ? 'text-[#c084fc]' : 'text-[var(--text-dim)]/85'}`}>
                            #{p.id}
                          </span>
                          <span className="truncate">{pTitle}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleScrollSlider('left')}
                      className="p-1 bg-theme-bg0 hover:bg-theme-bg3 border border-theme-border rounded-[6px] hover:border-theme-accent text-[var(--text-dim)] hover:text-white transition-all cursor-pointer"
                      title={lang === 'en' ? 'Scroll left' : 'Przewiń w lewo'}
                    >
                      <ChevronLeft size={12} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleScrollSlider('right')}
                      className="p-1 bg-theme-bg0 hover:bg-theme-bg3 border border-theme-border rounded-[6px] hover:border-theme-accent text-[var(--text-dim)] hover:text-white transition-all cursor-pointer"
                      title={lang === 'en' ? 'Scroll right' : 'Przewiń w prawo'}
                    >
                      <ChevronRight size={12} />
                    </button>
                  </div>
                </div>

                {/* Single-row horizontal quick-action strip (neutral outline chips) */}
                <div className="shrink-0 flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none font-mono text-xs min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      setInputQuery(lang === 'en'
                        ? `Critically analyze and debate the following text:\n\n> [PASTE YOUR TEXT OR CODE HERE]\n\nWhat are the solid arguments, what claims or technical details should be challenged (risks/oversimplifications), and what should be improved?`
                        : `Przeprowadź krytyczną analizę i polemikę do poniższego tekstu lub kodu:\n\n> [TUTAJ WKLEJ DOWOLNY TEKST LUB KOD]\n\nZ czym się zgadzasz, z czym polemizujesz (jakie są braki techniczne/ryzyka) i co należy poprawić?`
                      );
                    }}
                    className="min-h-[36px] land:min-h-[28px] desk:min-h-0 px-2.5 py-1 land:py-0.5 bg-theme-bg2 hover:bg-theme-bg3 border border-theme-border hover:border-theme-accent text-[var(--text)] text-[11px] font-mono font-semibold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap shrink-0 rounded-[6px] flex items-center gap-1.5 touch-manipulation"
                  >
                    <FileText size={11} className="text-[var(--text-dim)] shrink-0" />
                    <span>{lang === 'en' ? 'Paste Text' : 'Wklej tekst'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSendMessage(lang === 'en'
                      ? 'Let us debate this article critically. State what is technically solid (Agree), what claims or code snippets you disagree with or see as risky/oversimplified (Disagree), and what should be improved.'
                      : 'Podyskutujmy krytycznie o tym artykule. Napisz z czym się zgadzasz, z czym się nie zgadzasz lub co jest zbyt uproszczone/ryzykowne (w tym w kodzie i liczbach) oraz co warto poprawić.'
                    )}
                    className="min-h-[36px] land:min-h-[28px] desk:min-h-0 px-2.5 py-1 land:py-0.5 bg-theme-bg2 hover:bg-theme-bg3 border border-theme-border hover:border-theme-accent text-[var(--text)] text-[11px] font-mono font-semibold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap shrink-0 rounded-[6px] flex items-center gap-1.5 touch-manipulation"
                  >
                    <GitCompare size={11} className="text-[var(--text-dim)] shrink-0" />
                    <span>{lang === 'en' ? 'Agree vs Disagree' : 'Za i Przeciw'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSendMessage(lang === 'en'
                      ? 'Compare v1.0 Raw Draft vs v2.0 AI in detail. Show what was in the original raw notes vs what paragraphs, code snippets, or metrics were added only in v2.0.'
                      : 'Porównaj szczegółowo surowy szkic v1.0 Raw z wersją v2.0. Wskaż dokładnie co pochodzi z surowego Raw v1.0, a co zostało dopisane lub rozszerzone dopiero w v2.0.'
                    )}
                    className="min-h-[36px] land:min-h-[28px] desk:min-h-0 px-2.5 py-1 land:py-0.5 bg-theme-bg2 hover:bg-theme-bg3 border border-theme-border hover:border-theme-accent text-[var(--text)] text-[11px] font-mono font-semibold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap shrink-0 rounded-[6px] flex items-center gap-1.5 touch-manipulation"
                  >
                    <Search size={11} className="text-[var(--text-dim)] shrink-0" />
                    <span>Raw vs v2.0</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSendMessage(lang === 'en'
                      ? 'Audit readability and code quality: rewrite unclear parts simply and list concrete code/architecture improvements.'
                      : 'Sprawdź czytelność i jakość kodu: uprość trudne do rozczytania fragmenty i podaj konkretne poprawki do wdrożenia.'
                    )}
                    className="min-h-[36px] land:min-h-[28px] desk:min-h-0 px-2.5 py-1 land:py-0.5 bg-theme-bg2 hover:bg-theme-bg3 border border-theme-border hover:border-theme-accent text-[var(--text)] text-[11px] font-mono font-semibold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap shrink-0 rounded-[6px] flex items-center gap-1.5 touch-manipulation"
                  >
                    <Sparkles size={11} className="text-[#c084fc] shrink-0" />
                    <span>{lang === 'en' ? 'Clarify' : 'Uprość'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSendMessage(lang === 'en' ? 'Extract code snippets and technical commands.' : 'Wyciągnij fragmenty kodu i komendy techniczne.')}
                    className="min-h-[36px] land:min-h-[28px] desk:min-h-0 px-2.5 py-1 land:py-0.5 bg-theme-bg2 hover:bg-theme-bg3 border border-theme-border hover:border-theme-accent text-[var(--text)] text-[11px] font-mono font-semibold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap shrink-0 rounded-[6px] flex items-center gap-1.5 touch-manipulation"
                  >
                    <Terminal size={11} className="text-[var(--text-dim)] shrink-0" />
                    <span>{lang === 'en' ? 'Code Snippets' : 'Kod'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSendMessage(lang === 'en' ? 'Summarize key takeaways of this article.' : 'Podsumuj kluczowe wnioski z tego artykułu.')}
                    className="min-h-[36px] land:min-h-[28px] desk:min-h-0 px-2.5 py-1 land:py-0.5 bg-theme-bg2 hover:bg-theme-bg3 border border-theme-border hover:border-theme-accent text-[var(--text)] text-[11px] font-mono font-semibold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap shrink-0 rounded-[6px] flex items-center gap-1.5 touch-manipulation"
                  >
                    <BookOpen size={11} className="text-[var(--text-dim)] shrink-0" />
                    <span>{lang === 'en' ? 'Takeaways' : 'Wnioski'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleShowApiKeyGuideInBlog()}
                    className="min-h-[36px] land:min-h-[28px] desk:min-h-0 px-2.5 py-1 land:py-0.5 bg-theme-bg2 hover:bg-theme-bg3 border border-theme-border hover:border-theme-accent text-[var(--text)] text-[11px] font-mono font-semibold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap shrink-0 rounded-[6px] flex items-center gap-1.5 touch-manipulation"
                  >
                    <Key size={11} className="text-[var(--text-dim)] shrink-0" />
                    <span>{lang === 'en' ? 'API Key' : 'Klucz API'}</span>
                  </button>
                </div>

                {/* Chat Stream Window */}
                <div 
                  ref={chatContainerRef}
                  className="relative z-0 flex-1 min-h-[150px] land:min-h-[84px] desk:min-h-[200px] bg-theme-bg0 border border-theme-border rounded-[8px] p-3 land:p-2 desk:p-3.5 overflow-y-auto modal-scroll-safe space-y-3 land:space-y-2 min-w-0 scrollbar-thin scrollbar-thumb-theme-border"
                >
                  {chatMessages.map(msg => (
                    <ChatMessageView
                      key={msg.id}
                      message={{
                        id: msg.id,
                        sender: msg.sender,
                        role: msg.sender === 'user' ? 'user' : 'assistant',
                        text: msg.text,
                        time: msg.timestamp,
                        timestamp: msg.timestamp,
                        provider: msg.provider,
                        usage: msg.usage,
                      }}
                      lang={lang}
                    />
                  ))}

                  {isAiThinking && (
                    <div
                      role="status"
                      aria-live="polite"
                      className="flex items-center justify-between gap-2 p-2 bg-theme-bg2 border border-theme-border-strong rounded-[8px] text-[#e9d5ff] text-[11px] font-mono"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Bot size={13} className="text-[#c084fc] shrink-0" />
                        <span className="truncate">{lang === 'en' ? 'AI is analyzing article...' : 'AI analizuje treść wpisu...'}</span>
                      </div>
                      <button
                        type="button"
                        onClick={handleStopAi}
                        className="px-2.5 py-1 bg-theme-bg0 hover:bg-theme-bg3 border border-theme-border-strong hover:border-theme-accent text-[var(--text)] rounded-[6px] text-[11px] font-mono font-semibold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition-colors shrink-0"
                        title={lang === 'en' ? 'Stop AI analysis' : 'Zatrzymaj analizę AI'}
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
                  onSubmit={e => {
                    e.preventDefault();
                    if (isAiThinking) {
                      handleStopAi();
                    } else {
                      handleSendMessage();
                    }
                  }}
                  className="shrink-0 relative z-10 min-w-0 pt-0.5"
                >
                  <div className="bg-theme-bg0 border border-theme-border focus-within:border-theme-accent rounded-[8px] overflow-hidden transition-colors flex flex-col min-w-0 shadow-sm">
                    <textarea
                      ref={chatTextareaRef}
                      value={inputQuery}
                      onChange={e => setInputQuery(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          if (!isAiThinking && inputQuery.trim()) {
                            handleSendMessage();
                          }
                        }
                      }}
                      rows={1}
                      placeholder={
                        isAiThinking
                          ? (lang === 'en' ? 'AI analyzing...' : 'AI analizuje...')
                          : (lang === 'en'
                              ? 'Type or paste text to debate...'
                              : 'Napisz lub wklej tekst do analizy...')
                      }
                      disabled={isAiThinking}
                      className="w-full bg-transparent border-0 px-3 pt-2.5 pb-1.5 land:px-2.5 land:pt-1.5 land:pb-1 text-white text-xs font-mono placeholder-[var(--text-dim)]/70 outline-none min-w-0 disabled:opacity-60 resize-none leading-relaxed scrollbar-thin scrollbar-thumb-theme-border"
                    />

                    {/* Aligned Bottom Toolbar Inside Unified Frame */}
                    <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 land:px-2 land:py-1 border-t border-theme-border bg-theme-bg2">
                      <div className="flex items-center gap-2 min-w-0 text-[11px] font-mono text-[var(--text-dim)]">
                        <span className="hidden desk:inline truncate">
                          {lang === 'en' ? 'Enter = send · Shift+Enter = newline' : 'Enter = wyślij · Shift+Enter = nowa linia'}
                        </span>
                        <span className="desk:hidden truncate text-[11px]">
                          {inputQuery.length === 0
                            ? (lang === 'en' ? 'Shift+Enter = newline' : 'Wpisz lub wklej tekst')
                            : `${inputQuery.length.toLocaleString()} ${lang === 'en' ? 'chars' : 'zn.'}`}
                        </span>
                        {inputQuery.length > 0 && (
                          <>
                            <span className="hidden desk:inline text-theme-accent/80 font-semibold tabular-nums shrink-0">
                              · {inputQuery.length.toLocaleString()} {lang === 'en' ? 'chars' : 'znaków'}
                            </span>
                            {!isAiThinking && (
                              <button
                                type="button"
                                onClick={() => setInputQuery('')}
                                className="text-[var(--text-dim)] hover:text-white underline cursor-pointer shrink-0 uppercase text-[11px]"
                                title={lang === 'en' ? 'Clear text' : 'Wyczyść tekst'}
                              >
                                {lang === 'en' ? 'Clear' : 'Wyczyść'}
                              </button>
                            )}
                          </>
                        )}
                      </div>

                      {isAiThinking ? (
                        <button
                          type="button"
                          onClick={handleStopAi}
                          className="h-8 land:h-7 px-3 desk:px-3.5 bg-theme-bg2 hover:bg-theme-bg3 border border-theme-border-strong hover:border-theme-accent text-[var(--text)] rounded-[6px] font-bold uppercase tracking-wider text-[11px] flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 font-mono touch-manipulation"
                          title={lang === 'en' ? 'Stop AI analysis' : 'Zatrzymaj analizę AI'}
                        >
                          <Square size={11} className="fill-current shrink-0" />
                          <span>{lang === 'en' ? 'Stop' : 'Zatrzymaj'}</span>
                        </button>
                      ) : (
                        <button
                          type="submit"
                          disabled={!inputQuery.trim()}
                          className="h-8 land:h-7 px-3 desk:px-3.5 bg-theme-accent text-[#041428] hover:brightness-110 rounded-[6px] font-bold uppercase tracking-wider text-[11px] flex items-center gap-1.5 transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0 font-mono touch-manipulation"
                        >
                          <Send size={11} className="shrink-0" />
                          <span>{lang === 'en' ? 'Ask AI' : 'Zapytaj'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                </form>
              </div>
              );
            })()}

            {/* TAB 3: JOURNAL INDEX & TAG ANALYTICS */}
            {activeTab === 'analytics' && (
              <div className="space-y-3 land:space-y-2 desk:space-y-4 font-mono min-w-0">
                {/* Single-row horizontal Galaxy Graph tag strip on mobile portrait; unified wrapped tag strip with label on sm+ */}
                <div className="flex items-center gap-1.5 overflow-x-auto sm:flex-wrap pb-2.5 land:pb-1.5 border-b border-theme-border min-w-0 scrollbar-none">
                  <span className="hidden sm:inline text-[var(--text-dim)] text-xs uppercase font-bold tracking-wider mr-1 shrink-0 font-mono">
                    {lang === 'en' ? 'Open Galaxy Graph for tag:' : 'Otwórz Galaxy Graph dla tagu:'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (onOpenGalaxyGraph) onOpenGalaxyGraph('all');
                    }}
                    className="min-h-[36px] sm:min-h-0 shrink-0 text-[11px] desk:text-xs font-mono uppercase px-2.5 py-1 land:py-0.5 rounded-[6px] border transition-all cursor-pointer font-semibold bg-theme-bg2 text-[var(--text-dim)] border-theme-border hover:border-theme-accent hover:text-white whitespace-nowrap touch-manipulation"
                  >
                    # all ({postsList.length})
                  </button>
                  {metrics.allTags.map(tag => {
                    const count = postsList.filter(p => p.tags.includes(tag)).length;
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => {
                          if (onOpenGalaxyGraph) onOpenGalaxyGraph(tag);
                        }}
                        className="min-h-[36px] sm:min-h-0 shrink-0 text-[11px] desk:text-xs font-mono px-2.5 py-1 land:py-0.5 rounded-[6px] border transition-all cursor-pointer font-semibold bg-theme-bg2 text-[var(--text-dim)] border-theme-border hover:border-[#c084fc] hover:text-[#f3e8ff] whitespace-nowrap touch-manipulation"
                      >
                        #{tag.toLowerCase()} ({count})
                      </button>
                    );
                  })}
                </div>

                {/* Article List */}
                <div className="space-y-2.5 land:space-y-1.5 min-w-0">
                  {filteredPosts.map(post => {
                    const title = lang === 'en' ? post.titleEn : post.titlePl;
                    const excerpt = lang === 'en' ? post.excerptEn : post.excerptPl;
                    const content = lang === 'en' ? post.contentEn : post.contentPl;
                    const readTime = calculateReadingTime(content, lang);

                    return (
                      <div
                        key={post.id}
                        onClick={() => {
                          setSelectedPostId(post.id);
                          if (onSelectBlogPost) onSelectBlogPost(post);
                        }}
                        className="p-3 land:p-2 desk:p-3.5 bg-theme-bg2 border border-theme-border hover:border-theme-accent/60 rounded-[8px] transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-2 cursor-pointer group hover:bg-theme-bg3 min-w-0 touch-manipulation"
                      >
                        <div className="space-y-1 flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2 min-w-0">
                            <span className="text-sm font-bold font-sans text-[var(--text)] group-hover:text-theme-accent transition-colors truncate">
                              <span className="font-mono text-xs text-theme-accent mr-1.5">#{post.id}</span>
                              {title}
                            </span>
                            <span className="text-theme-accent group-hover:translate-x-0.5 transition-transform font-bold sm:hidden shrink-0">
                              →
                            </span>
                          </div>
                          <p className="text-xs text-[var(--text-dim)] font-sans line-clamp-2 sm:line-clamp-1 leading-relaxed">
                            {excerpt}
                          </p>
                          <div className="flex items-center gap-x-2.5 gap-y-1 flex-wrap text-[11px] font-mono text-[var(--text-dim)] pt-0.5 tabular-nums">
                            <span className="text-[var(--text)]/90 font-semibold land:hidden short:hidden desk:inline">{post.date}</span>
                            <span className="inline-flex land:hidden short:hidden desk:inline-flex items-center gap-1">
                              · <Clock size={10} className="text-theme-accent shrink-0" />
                              <span>{readTime}</span>
                            </span>
                            <span className="text-[var(--text-dim)] truncate">
                              <span className="land:hidden short:hidden desk:inline">· </span>
                              {post.tags.slice(0, 3).map(t => `#${t.toLowerCase()}`).join(' ')}
                            </span>
                          </div>
                        </div>

                        <span className="hidden sm:inline text-theme-accent group-hover:translate-x-0.5 transition-transform font-bold shrink-0">
                          →
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Desktop Footer */}
          <div className="hidden desk:flex shrink-0 border-t border-theme-border px-6 py-2.5 items-center justify-between gap-2 bg-theme-bg1 min-w-0 font-mono text-xs">
            <div className="flex text-[11px] desk:text-xs text-[var(--text-dim)] items-center gap-2 min-w-0 flex-1 truncate tabular-nums">
              {selectedPost ? (
                <span>
                  #{selectedPost.id} · {calculateReadingTime(lang === 'en' ? selectedPost.contentEn : selectedPost.contentPl, lang)}
                </span>
              ) : (
                <span>
                  {metrics.totalPosts} {lang === 'en' ? 'articles' : 'artykułów'}
                </span>
              )}
            </div>

            {onOpenGalaxyGraph && (
              <div className="flex items-center gap-2 shrink-0 ml-auto">
                <button
                  type="button"
                  onClick={() => onOpenGalaxyGraph('all')}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] border border-[#c084fc]/75 bg-[#c084fc]/[0.14] hover:bg-[#c084fc]/[0.24] text-[#f3e8ff] text-xs font-mono font-bold uppercase tracking-wider transition-colors cursor-pointer shrink-0"
                >
                  <Sparkles size={12} className="text-[#c084fc] shrink-0" />
                  <span>{lang === 'en' ? 'Galaxy Graph' : 'Graf Galaktyki'}</span>
                </button>
              </div>
            )}
          </div>
        </motion.div>
      </motion.div>
      )}
    </AnimatePresence>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
