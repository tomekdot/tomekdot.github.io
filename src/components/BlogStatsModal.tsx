/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  FileText,
  Sparkles,
  BookOpen,
  GitCompare,
  Copy,
  Check,
  Bot,
  Terminal,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Search,
  ListFilter,
  ArrowRight
} from 'lucide-react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ChatMessageItem } from './ChatMessageView';
import ChatPanel, { ChatPromptAction } from './ChatPanel';
import ArticlePicker from './ArticlePicker';
import { BlogPost } from '../types';
import { BLOG_POSTS as FALLBACK_BLOG_POSTS, calculateReadingTime } from '../data';
import { formatDisplayDate } from '../lib/repoUtils';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { useAiSettings } from '../hooks/useAiSettings';
import { useVisualViewportSheet } from '../hooks/useVisualViewportSheet';
import { useDocumentScrollModal, resetModalScrollTop } from '../hooks/useDocumentScrollModal';
import {
  getMaxOutputTokens,
  isSessionQuotaExhausted,
  setSavedQuotaStatus,
  QuotaCheckStatus
} from '../lib/apiKeyStorage';
import { MarkdownAlertBlockquote } from './MarkdownAlertBlockquote';
import FlareHuntFlowGraph from './FlareHuntFlowGraph';
import { handleClientSideBlogAiFallback, localizeQuotaCheckStatus, formatAiErrorChatMarkdown, streamAiChat, StreamAiError, isGeminiApiKey, HAS_BACKEND } from '../lib/clientAi';
import { isClaudeRequest } from '../lib/claude';
import { SavedChatSession } from '../lib/savedChatsStorage';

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
  initialChatMessages?: ChatMessageItem[] | null;
  initialChatSessionId?: string | null;
  openRequestKey?: number;
  onOpenSavedChatSession?: (session: SavedChatSession) => void;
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
  initialChatMessages,
  initialChatSessionId,
  openRequestKey = 0,
  onOpenSavedChatSession,
}: BlogStatsModalProps) {
  const [activeTab, setActiveTab] = useState<'synthesis' | 'analytics' | 'interactive_chat'>(initialTab || 'synthesis');
  const [selectedTag, setSelectedTag] = useState<string>('all');
  const [selectedPostId, setSelectedPostId] = useState<string>(initialPostId || '1');
  const [versionMode, setVersionMode] = useState<'v2_ai' | 'v1_draft' | 'diff'>(initialVersionMode || 'v2_ai');
  const [copiedContent, setCopiedContent] = useState<boolean>(false);
  const [articleSearchQuery, setArticleSearchQuery] = useState<string>('');
  const [showMobileArticleMenu, setShowMobileArticleMenu] = useState<boolean>(false);
  const [indexSortOrder, setIndexSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [showAllIndexTags, setShowAllIndexTags] = useState<boolean>(false);
  const [showIndexScrollFade, setShowIndexScrollFade] = useState<boolean>(false);
  const indexListRef = useRef<HTMLDivElement>(null);

  const formatArticleDate = (dateStr: string): string => {
    return formatDisplayDate(dateStr, lang) || dateStr;
  };

  // Chat State
  const [chatMessages, setChatMessages] = useState<ChatMessageItem[]>([]);
  const [inputQuery, setInputQuery] = useState('');
  const [isAiThinking, setIsAiThinking] = useState(false);
  const [isChatSettingsOpen, setIsChatSettingsOpen] = useState(false);
  const [isSavedChatsDrawerOpen, setIsSavedChatsDrawerOpen] = useState(false);
  const [restoredSavedSessionId, setRestoredSavedSessionId] = useState<string | null>(null);
  const lastHandledChatReqRef = useRef<number>(0);
  const [viewportTick, setViewportTick] = useState(0);
  const [selectedArticleText, setSelectedArticleText] = useState<string>('');
  const modalWindowRef = useRef<HTMLDivElement>(null);
  const modalBodyRef = useRef<HTMLDivElement>(null);
  const articleScrollRef = useRef<HTMLDivElement>(null);
  const readerProgressBarRef = useRef<HTMLDivElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const pendingInitialPromptRef = useRef<string | null>(null);
  const handleSendMessageRef = useRef<((customPrompt?: string) => void) | null>(null);

  const aiSettings = useAiSettings(isOpen, lang);

  useFocusTrap(isOpen, modalWindowRef, onClose, { escapeDisabled: isChatSettingsOpen || isSavedChatsDrawerOpen });

  const isDocScroll = useDocumentScrollModal(isOpen && activeTab !== 'interactive_chat');

  const handleViewportResize = useCallback(() => {
    setViewportTick((t) => t + 1);
  }, []);
  useVisualViewportSheet(isOpen && !isDocScroll, modalWindowRef, handleViewportResize);

  const updateReaderProgress = useCallback((el: HTMLElement | null) => {
    const bar = readerProgressBarRef.current;
    if (!bar) return;
    if (isDocScroll) {
      const docEl = document.documentElement;
      const scrollTop = window.scrollY || docEl.scrollTop || 0;
      const scrollable = Math.max(0, docEl.scrollHeight - window.innerHeight);
      const ratio = scrollable > 0 ? Math.min(1, Math.max(0, scrollTop / scrollable)) : 0;
      bar.style.transform = `scaleX(${ratio})`;
      return;
    }
    if (!el) return;
    const scrollable = el.scrollHeight - el.clientHeight;
    const ratio = scrollable > 0 ? Math.min(1, Math.max(0, el.scrollTop / scrollable)) : 0;
    bar.style.transform = `scaleX(${ratio})`;
  }, [isDocScroll]);

  const handleArticleSelectionCheck = () => {
    if (typeof window === 'undefined') return;
    const sel = window.getSelection()?.toString().trim() || '';
    if (sel && sel.length >= 8) {
      setSelectedArticleText(sel.slice(0, 800));
    }
  };

  // Sync targeted open props (article, tab, diff/version mode, initial prompt, saved chat restore) when opened
  useEffect(() => {
    if (!isOpen) return;
    if (initialPostId) setSelectedPostId(initialPostId);
    if (initialTab) setActiveTab(initialTab);
    if (initialVersionMode) setVersionMode(initialVersionMode);
    if (initialPrompt && initialPrompt.trim()) {
      pendingInitialPromptRef.current = initialPrompt.trim();
    }
    if (openRequestKey > 0 && openRequestKey !== lastHandledChatReqRef.current) {
      lastHandledChatReqRef.current = openRequestKey;
      if (initialChatMessages) {
        setChatMessages(initialChatMessages);
        setRestoredSavedSessionId(initialChatSessionId || null);
      } else {
        setRestoredSavedSessionId(null);
      }
    }
  }, [isOpen, openRequestKey, initialPostId, initialTab, initialVersionMode, initialPrompt, initialChatMessages, initialChatSessionId]);

  // Reset scroll on tab change or modal open
  useEffect(() => {
    if (isOpen) {
      resetModalScrollTop(modalBodyRef.current, isDocScroll);
    } else if (modalBodyRef.current) {
      modalBodyRef.current.scrollTop = 0;
    }
  }, [activeTab, isOpen, isDocScroll]);

  // Stop AI Generation / Analysis
  const handleStopAi = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsAiThinking(false);
    const ts = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setChatMessages(prev => [
      ...prev,
      {
        id: (Date.now() + 1).toString(),
        sender: 'assistant',
        role: 'assistant',
        text: lang === 'en'
          ? '⏹️ _[AI analysis stopped by user]_'
          : '⏹️ _[Analiza AI zatrzymana przez użytkownika]_',
        time: ts,
        timestamp: ts
      }
    ]);
  };

  // Close settings and saved chats drawers cleanly when parent modal closes
  useEffect(() => {
    if (!isOpen) {
      setIsChatSettingsOpen(false);
      setIsSavedChatsDrawerOpen(false);
    }
  }, [isOpen]);

  // Reset reader progress bar when switching post or version mode and keep progress synced in doc-scroll mode
  useEffect(() => {
    if (readerProgressBarRef.current) {
      readerProgressBarRef.current.style.transform = 'scaleX(0)';
    }
    if (isOpen) {
      resetModalScrollTop(articleScrollRef.current, isDocScroll);
    } else if (articleScrollRef.current) {
      articleScrollRef.current.scrollTop = 0;
    }
    if (!isOpen || !isDocScroll || activeTab !== 'synthesis') return;
    const onScroll = () => updateReaderProgress(articleScrollRef.current);
    const rafId = window.requestAnimationFrame(onScroll);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [selectedPostId, versionMode, activeTab, isOpen, isDocScroll, updateReaderProgress]);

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

  // Filtered & sorted posts for Inspector and Index tabs
  const filteredPosts = useMemo(() => {
    let posts = [...postsList];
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
    if (activeTab === 'analytics') {
      posts.sort((a, b) => {
        const ta = new Date(a.date).getTime() || Number(a.id) || 0;
        const tb = new Date(b.date).getTime() || Number(b.id) || 0;
        return indexSortOrder === 'newest' ? tb - ta : ta - tb;
      });
    }
    return posts;
  }, [postsList, selectedTag, articleSearchQuery, lang, activeTab, indexSortOrder]);

  const sortedTagsWithCount = useMemo(() => {
    const counts = new Map<string, number>();
    postsList.forEach(p => {
      p.tags.forEach(t => {
        counts.set(t, (counts.get(t) || 0) + 1);
      });
    });
    return Array.from(counts.entries())
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
  }, [postsList]);

  // Update Index scroll fade gradient
  useEffect(() => {
    if (!isOpen || activeTab !== 'analytics') return;
    const el = indexListRef.current;
    if (!el) return;

    const updateFade = () => {
      const hasOverflow = el.scrollHeight - el.clientHeight > 6;
      const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 6;
      setShowIndexScrollFade(hasOverflow && !atBottom);
    };

    updateFade();
    el.addEventListener('scroll', updateFade, { passive: true });
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(updateFade);
      ro.observe(el);
    }
    return () => {
      el.removeEventListener('scroll', updateFade);
      ro?.disconnect();
    };
  }, [isOpen, activeTab, filteredPosts.length, showAllIndexTags]);

  // Keep active post visible in sidebar
  useEffect(() => {
    if (modalWindowRef.current && activeTab === 'synthesis') {
      const activeSidebarEl = modalWindowRef.current.querySelector(`.inspector__list [data-article-id="${selectedPostId}"]`);
      if (activeSidebarEl) {
        activeSidebarEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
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

  // Reset chat to clean empty state when switching post, and trigger queued initial prompt if present
  useEffect(() => {
    if (!selectedPost) return;
    setChatMessages([]);

    if (isOpen && pendingInitialPromptRef.current) {
      const queued = pendingInitialPromptRef.current;
      pendingInitialPromptRef.current = null;
      const timer = setTimeout(() => {
        handleSendMessageRef.current?.(queued);
      }, 90);
      return () => clearTimeout(timer);
    }
  }, [selectedPostId, selectedPost, isOpen]);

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
    setIsChatSettingsOpen(true);
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const guideMsg = lang === 'en'
      ? `### 🔑 **Quick Guide: Google Gemini & Anthropic Claude API Keys**\n\n- **Google Gemini (Free / Pro):** Go to [aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey), sign in with Google, and create a key starting with \`AIzaSy...\` (or Vertex Express \`AQ....\`).\n- **Anthropic Claude:** Go to [console.anthropic.com/settings/keys](https://console.anthropic.com/settings/keys), switch **Engine** in **AI Settings** to **Anthropic Claude**, and paste your \`sk-ant-...\` key.\n\n---\n💡 **Local PC Models (100% Offline / No Key Needed)**\nSwitch the engine to **"Ollama"** or **"LM Studio"** and point to your local endpoint (\`http://localhost:11434/v1\`).`
      : `### 🔑 **Szybki Przewodnik: Klucze API Google Gemini oraz Anthropic Claude**\n\n- **Google Gemini (Darmowy / Pro):** Wejdź na [aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey), zaloguj się kontem Google i wygeneruj klucz zaczynający się od \`AIzaSy...\` (lub Vertex Express \`AQ....\`).\n- **Anthropic Claude:** Pobierz klucz \`sk-ant-...\` z [console.anthropic.com/settings/keys](https://console.anthropic.com/settings/keys), przełącz **Silnik** w **Ustawieniach AI** na **Anthropic Claude** i zapisz klucz.\n\n---\n💡 **Lokalne Modele PC (100% Offline / Bez Klucza)**\nMożesz też przełączyć silnik na **"Ollama"** lub **"LM Studio"** i połączyć się lokalnie (\`http://localhost:11434/v1\`).`;

    setChatMessages(prev => [
      ...prev,
      {
        id: Date.now().toString(),
        sender: 'user',
        role: 'user',
        text: lang === 'en' ? '🔑 API Key Guide' : '🔑 Instrukcja klucza API',
        time: timeStr,
        timestamp: timeStr,
      },
      {
        id: (Date.now() + 1).toString(),
        sender: 'assistant',
        role: 'assistant',
        text: guideMsg,
        time: timeStr,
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

    const userTs = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const userMsg: ChatMessageItem = {
      id: Date.now().toString(),
      sender: 'user',
      role: 'user',
      text: query,
      time: userTs,
      timestamp: userTs,
    };

    setChatMessages(prev => [...prev, userMsg]);
    if (!customPrompt) setInputQuery('');
    setIsAiThinking(true);

    const {
      activeKey,
      activeModelToUse: activeModelChoice,
      activeProvider: activeProviderChoice,
      activeBaseUrl: activeBaseUrlChoice,
      isLocalEngine,
      serverHasKey,
      serverHasAnthropicKey,
      setQuotaCheckStatus,
      refreshTokensUsed,
    } = aiSettings;
    const maxOutputTokens = getMaxOutputTokens();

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
        refreshTokensUsed();
        const replyTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        setChatMessages(prev => [
          ...prev,
          {
            id: (Date.now() + 1).toString(),
            sender: 'assistant',
            role: 'assistant',
            text: fallback.reply,
            time: replyTime,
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
            role: 'assistant',
            text: lang === 'en'
              ? `⚠️ **Error:** ${err.message || 'Could not retrieve response from AI model.'}`
              : `⚠️ **Błąd:** ${err.message || 'Nie udało się pobrać odpowiedzi od modelu AI.'}`,
            time: replyTime,
            timestamp: replyTime
          }
        ]);
      } finally {
        setIsAiThinking(false);
        abortControllerRef.current = null;
      }
    };

    const isClaudeActive = isClaudeRequest(activeProviderChoice, activeKey, activeModelChoice);
    const hasMatchingServerKey = isClaudeActive ? serverHasAnthropicKey : serverHasKey;
    const canStreamDirectBrowser =
      !HAS_BACKEND &&
      Boolean(activeKey) &&
      activeKey !== 'local' &&
      (isClaudeActive || isGeminiApiKey(activeKey, activeProviderChoice));

    if ((!HAS_BACKEND && !canStreamDirectBrowser) || isSessionQuotaExhausted() || (!isLocalEngine && !activeKey && !hasMatchingServerKey)) {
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
          const isClaudeChunk = meta?.providerId === 'claude' || isClaudeActive;
          const provTag = isClaudeChunk
            ? `ANTHROPIC CLAUDE (${(meta?.model || activeModelChoice || 'CLAUDE-HAIKU-5-5').toUpperCase()})`
            : meta?.endpointMode === 'vertex'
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
                  role: 'assistant',
                  text: fullText,
                  time: ts,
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

      refreshTokensUsed();
      setQuotaCheckStatus(prev => {
        const isAnthropic = streamResult.providerId === 'claude' || isClaudeActive;
        const isVertex = !isAnthropic && (streamResult.endpointMode === 'vertex' || /^AQ\./i.test(activeKey));
        const resolved = streamResult.model || activeModelChoice;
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
          lang: undefined,
          keyType: isAnthropic ? 'anthropic' : normalizedEndpoint === 'vertex' ? 'vertex_express' : 'ai_studio',
          endpointMode: normalizedEndpoint,
          providerLabel: streamResult.provider || prev?.providerLabel,
          resolvedModel: resolved,
          testTokensUsed: streamResult.usage?.totalTokens ?? prev?.testTokensUsed,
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

      const ts = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const fallbackProvLabel = isClaudeActive ? 'ANTHROPIC CLAUDE' : 'GOOGLE GEMINI';
      setChatMessages(prev => {
        const exists = prev.some(m => m.id === streamMsgId);
        if (exists) {
          return prev.map(m =>
            m.id === streamMsgId
              ? {
                  ...m,
                  text: finalText,
                  time: ts,
                  timestamp: ts,
                  provider: streamResult.provider || m.provider || fallbackProvLabel,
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
            role: 'assistant',
            text: finalText,
            time: ts,
            timestamp: ts,
            provider: streamResult.provider || fallbackProvLabel,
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
          const exhaustedStatus: QuotaCheckStatus = {
            valid: false,
            status: 'quota_exhausted',
            message: err.message,
            hint: err.hint,
            checkedAt: new Date().toISOString(),
          };
          setQuotaCheckStatus(exhaustedStatus);
          setSavedQuotaStatus(exhaustedStatus);
          await runBlogFallback();
          return;
        }
        if ((err.invalidKey || err.code === 401 || err.code === 403 || err.code === 400) && !err.missingKey) {
          const errTs = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
          if (err.invalidKey || err.code === 401 || err.code === 403) {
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
          }
          setChatMessages(prev => [
            ...prev,
            {
              id: (Date.now() + 1).toString(),
              sender: 'assistant',
              role: 'assistant',
              text: formatAiErrorChatMarkdown(err, lang),
              time: errTs,
              timestamp: errTs,
              provider: `${isClaudeActive ? 'CLAUDE' : 'GEMINI'} ${err.apiDisabled ? 'API DISABLED' : 'ERROR'} (${err.code})`,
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
          className="modal-overlay z-50"
          data-doc-scroll={isDocScroll ? 'true' : undefined}
        >
          {/* Backdrop */}
          <div
            onClick={onClose}
            className="fixed inset-0 bg-[var(--backdrop)] backdrop-blur-[4px] touch-none overscroll-none"
          />

          {/* Modal Window Container */}
          <motion.div
            ref={modalWindowRef}
            key="blog_stats_modal"
            id="blog_stats_modal"
            role="dialog"
            aria-modal="true"
            aria-label={lang === 'en' ? 'Journal Inspector & AI Synthesis' : 'Inspektor Dziennika i Synteza AI'}
            tabIndex={-1}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="modal-window modal--sheet bg-theme-bg1 border border-theme-border shadow-[0_0_0_1px_rgba(2,6,23,0.6),0_24px_60px_-12px_rgba(2,6,23,0.9),0_0_120px_rgba(2,6,23,0.6)] font-mono text-xs select-text"
          >
          {/* Header */}
          <div className="modal__header px-3.5 sm:px-5 desk:px-6 pt-3.5 sm:pt-4 pb-3 short:py-1.5 border-b border-theme-border bg-theme-bg1 modal-header-glow shadow-[0_12px_24px_-12px_rgba(2,6,23,0.8)] relative z-20 flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div className="w-7 h-7 rounded-[6px] bg-theme-bg2 border border-theme-border text-theme-accent flex items-center justify-center shrink-0">
                <FileText size={15} />
              </div>
              <h2
                className="text-xs sm:text-sm desk:text-base font-bold font-mono text-[var(--text)] tracking-wider uppercase truncate leading-tight"
              >
                <span className="sm:hidden">{lang === 'en' ? 'JOURNAL INSPECTOR' : 'INSPEKTOR DZIENNIKA'}</span>
                <span className="hidden sm:inline">{lang === 'en' ? 'JOURNAL INSPECTOR & AI SYNTHESIS' : 'INSPEKTOR DZIENNIKA I SYNTEZA AI'}</span>
              </h2>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {onOpenGalaxyGraph && activeTab === 'synthesis' && (
                <button
                  type="button"
                  onClick={() => onOpenGalaxyGraph('all')}
                  className="hidden max-[640px]:inline-flex short:inline-flex h-11 sm:h-10 short:h-8 px-2.5 sm:px-3 w-11 sm:w-auto bg-theme-bg2 hover:bg-theme-bg3 border border-theme-border hover:border-theme-border-strong text-[var(--text)] rounded-[6px] transition-all cursor-pointer items-center justify-center gap-1.5 text-[11px] font-mono font-semibold uppercase tracking-[0.06em] touch-manipulation"
                  aria-label={lang === 'en' ? 'Galaxy graph' : 'Graf galaktyki'}
                >
                  <Sparkles size={14} className="text-[#c084fc] shrink-0" />
                  <span className="hidden sm:inline">{lang === 'en' ? 'Galaxy graph' : 'Graf galaktyki'}</span>
                </button>
              )}
              <button
                type="button"
                id="blog_stats_close_btn"
                onClick={onClose}
                className="w-11 h-11 sm:w-10 sm:h-10 short:w-8 short:h-8 text-[var(--text-dim)] hover:text-[#f87171] hover:bg-[#f87171]/[0.08] hover:border-[#f87171] focus-visible:text-[#f87171] focus-visible:border-[#f87171] rounded-[6px] transition-all border border-theme-border bg-theme-bg2 shrink-0 cursor-pointer flex items-center justify-center touch-manipulation"
                aria-label={lang === 'en' ? 'Close (Esc)' : 'Zamknij (Esc)'}
              >
                <X size={16} />
              </button>
            </div>
          </div>

          {/* Tabs: Fixed 3-column grid */}
          <div className="modal__tabs relative z-10 grid grid-cols-3 border-b border-theme-border font-mono bg-theme-bg1">
            <button
              type="button"
              id="blog_modal_tab_synthesis"
              onClick={() => setActiveTab('synthesis')}
              className={`min-w-0 h-11 desk:h-10 xl:h-11 short:h-9 px-1.5 xl:px-4 flex items-center justify-center gap-1.5 border-b-2 text-[11px] xl:text-xs font-bold uppercase transition-all cursor-pointer touch-manipulation ${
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
              className={`min-w-0 h-11 desk:h-10 xl:h-11 short:h-9 px-1.5 xl:px-4 flex items-center justify-center gap-1.5 border-b-2 text-[11px] xl:text-xs font-bold uppercase transition-all cursor-pointer touch-manipulation ${
                activeTab === 'interactive_chat'
                  ? 'border-[#c084fc] text-[var(--text)] bg-[#c084fc]/[0.12]'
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
              className={`min-w-0 h-11 desk:h-10 xl:h-11 short:h-9 px-1.5 xl:px-4 flex items-center justify-center gap-1.5 border-b-2 text-[11px] xl:text-xs font-bold uppercase transition-all cursor-pointer touch-manipulation ${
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
            className="modal-scroll-wrap relative flex-1 min-h-0 min-w-0 w-full bg-theme-bg1 flex flex-col overflow-hidden"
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
                        className="w-full h-8 bg-theme-bg1 border border-theme-border rounded-[6px] pl-7 pr-7 text-[11px] font-mono text-[var(--text)] placeholder:text-[var(--text-dim)] focus:outline-none focus:border-theme-accent"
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
                            <span>{formatArticleDate(p.date)}</span>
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
                            className="w-full h-8 bg-theme-bg0 border border-theme-border rounded-[6px] pl-7 pr-7 text-[11px] font-mono text-[var(--text)] placeholder:text-[var(--text-dim)] focus:outline-none focus:border-theme-accent"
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
                                  <span>{formatArticleDate(p.date)}</span>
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
                      {/* Sticky Article Header (scrolls away on short landscape screens) */}
                      <div className="inspector__article-head px-4 sm:px-6 pt-3.5 short:pt-2 pb-0 space-y-2.5 short:space-y-1.5">
                        {/* Meta + Segmented Version Switcher */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-xs font-mono text-[var(--text-dim)] tabular-nums">
                            <span>{formatArticleDate(selectedPost.date)}</span>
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
                          <h3 className="text-xl sm:text-2xl short:text-lg font-sans font-bold leading-[1.3] short:leading-snug [text-wrap:balance] text-[var(--text)] break-words min-w-0">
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
                                aria-label={lang === 'en' ? 'Dismiss' : 'Zamknij'}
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
                                      ul: ({ node, ...props }) => <ul className="my-2.5 space-y-1.5 list-disc list-outside pl-6 text-[16px] text-[var(--text)] font-sans marker:text-[#c084fc] leading-[1.7]" {...props} />,
                                      ol: ({ node, ...props }) => <ol className="my-2.5 space-y-1.5 list-decimal list-outside pl-7 sm:pl-8 text-[16px] text-[var(--text)] font-sans marker:text-[#c084fc] marker:font-mono leading-[1.7]" {...props} />,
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
                                  <ol className="my-3 space-y-2 list-decimal list-outside pl-7 sm:pl-8 marker:text-theme-accent marker:font-mono text-[16px] text-[var(--text)]/90 font-sans leading-[1.7]" {...props} />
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
                                blockquote: ({ children }) => (
                                  <MarkdownAlertBlockquote
                                    lang={lang}
                                    blockquoteClassName="border-l-[3px] border-theme-accent/70 bg-theme-bg2 pl-4 pr-3 py-2.5 my-4 italic text-[var(--text)] text-[15px] font-sans rounded-[8px]"
                                  >
                                    {children}
                                  </MarkdownAlertBlockquote>
                                ),
                                pre: ({ children }: any) => <>{children}</>,
                                code: ({ node, inline, className, children, ...props }: any) => {
                                  if (typeof className === 'string' && className.includes('language-flare-hunt-graph')) {
                                    return <FlareHuntFlowGraph lang={lang} />;
                                  }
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
              const promptActions: ChatPromptAction[] = [
                {
                  id: 'agree_disagree',
                  icon: <GitCompare size={15} className="text-[#c084fc] shrink-0" />,
                  title: lang === 'en' ? 'Agree vs disagree' : 'Za i przeciw',
                  chipLabel: lang === 'en' ? 'Agree vs disagree' : 'Za i przeciw',
                  desc: lang === 'en' ? 'Critique technical claims, risks & trade-offs' : 'Krytyczna ocena tez, ryzyk i kompromisów',
                  onClick: () => handleSendMessage(lang === 'en'
                    ? 'Let us debate this article critically. State what is technically solid (Agree), what claims or code snippets you disagree with or see as risky/oversimplified (Disagree), and what should be improved.'
                    : 'Podyskutujmy krytycznie o tym artykule. Napisz z czym się zgadzasz, z czym się nie zgadzasz lub co jest zbyt uproszczone/ryzykowne (w tym w kodzie i liczbach) oraz co warto poprawić.'),
                },
                {
                  id: 'raw_vs_v2',
                  icon: <Search size={15} className="text-[#c084fc] shrink-0" />,
                  title: 'Raw vs v2.0',
                  chipLabel: 'Raw vs v2.0',
                  desc: lang === 'en' ? 'Compare v1.0 raw notes against v2.0 synthesis' : 'Porównaj surowe notatki v1.0 z wersją v2.0',
                  onClick: () => handleSendMessage(lang === 'en'
                    ? 'Compare v1.0 Raw Draft vs v2.0 AI in detail. Show what was in the original raw notes vs what paragraphs, code snippets, or metrics were added only in v2.0.'
                    : 'Porównaj szczegółowo surowy szkic v1.0 Raw z wersją v2.0. Wskaż dokładnie co pochodzi z surowego Raw v1.0, a co zostało dopisane lub rozszerzone dopiero w v2.0.'),
                },
                {
                  id: 'clarify',
                  icon: <Sparkles size={15} className="text-[#c084fc] shrink-0" />,
                  title: lang === 'en' ? 'Clarify' : 'Uprość',
                  chipLabel: lang === 'en' ? 'Clarify' : 'Uprość',
                  desc: lang === 'en' ? 'Simplify dense parts & suggest cleanups' : 'Uprość trudne fragmenty i zasugeruj poprawki',
                  onClick: () => handleSendMessage(lang === 'en'
                    ? 'Audit readability and code quality: rewrite unclear parts simply and list concrete code/architecture improvements.'
                    : 'Sprawdź czytelność i jakość kodu: uprość trudne do rozczytania fragmenty i podaj konkretne poprawki do wdrożenia.'),
                },
                {
                  id: 'code_snippets',
                  icon: <Terminal size={15} className="text-[#c084fc] shrink-0" />,
                  title: lang === 'en' ? 'Code snippets' : 'Fragmenty kodu',
                  chipLabel: lang === 'en' ? 'Code snippets' : 'Fragmenty kodu',
                  desc: lang === 'en' ? 'Extract and review commands & examples' : 'Wyciągnij i oceń komendy oraz przykłady kodu',
                  onClick: () => handleSendMessage(lang === 'en' ? 'Extract code snippets and technical commands.' : 'Wyciągnij fragmenty kodu i komendy techniczne.'),
                },
                {
                  id: 'takeaways',
                  icon: <BookOpen size={15} className="text-[#c084fc] shrink-0" />,
                  title: lang === 'en' ? 'Takeaways' : 'Wnioski',
                  chipLabel: lang === 'en' ? 'Takeaways' : 'Wnioski',
                  desc: lang === 'en' ? 'Summarize the core engineering takeaways' : 'Podsumuj najważniejsze wnioski inżynierskie',
                  onClick: () => handleSendMessage(lang === 'en' ? 'Summarize key takeaways of this article.' : 'Podsumuj kluczowe wnioski z tego artykułu.'),
                },
                {
                  id: 'paste_text',
                  icon: <FileText size={15} className="text-[#c084fc] shrink-0" />,
                  title: lang === 'en' ? 'Paste text' : 'Wklej tekst',
                  chipLabel: lang === 'en' ? 'Paste text' : 'Wklej tekst',
                  desc: lang === 'en' ? 'Insert custom excerpt or snippet to analyze' : 'Wstaw własny fragment tekstu lub kodu do analizy',
                  onClick: () => {
                    setInputQuery(lang === 'en'
                      ? `Critically analyze and debate the following text:\n\n> [PASTE YOUR TEXT OR CODE HERE]\n\nWhat are the solid arguments, what claims or technical details should be challenged (risks/oversimplifications), and what should be improved?`
                      : `Przeprowadź krytyczną analizę i polemikę do poniższego tekstu lub kodu:\n\n> [TUTAJ WKLEJ DOWOLNY TEKST LUB KOD]\n\nZ czym się zgadzasz, z czym polemizujesz (jakie są braki techniczne/ryzyka) i co należy poprawić?`);
                  },
                },
              ];

              return (
                <ChatPanel
                  lang={lang}
                  messages={chatMessages}
                  inputValue={inputQuery}
                  onInputChange={setInputQuery}
                  onSendMessage={handleSendMessage}
                  onStopStreaming={handleStopAi}
                  onClearMessages={() => {
                    setChatMessages([]);
                    setRestoredSavedSessionId(null);
                  }}
                  isLoading={isAiThinking}
                  loadingLabel={lang === 'en' ? 'AI is analyzing article...' : 'AI analizuje treść wpisu...'}
                  placeholder={
                    isAiThinking
                      ? lang === 'en'
                        ? 'AI analyzing...'
                        : 'AI analizuje...'
                      : lang === 'en'
                        ? 'Ask about this article...'
                        : 'Zapytaj o ten artykuł...'
                  }
                  contextBar={
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <span className="shrink-0 text-[var(--text-dim)] short:hidden min-[760px]:short:inline">
                        {lang === 'en' ? 'Article:' : 'Artykuł:'}
                      </span>
                      <ArticlePicker
                        posts={postsList}
                        selectedPostId={selectedPostId}
                        onSelect={setSelectedPostId}
                        lang={lang}
                      />
                    </div>
                  }
                  emptyTitle={lang === 'en' ? 'Ask or debate this article' : 'Zapytaj lub podyskutuj o artykule'}
                  emptySubtitle={
                    lang === 'en'
                      ? 'Select a starter prompt or ask your own question.'
                      : 'Wybierz podpowiedź lub zadaj własne pytanie.'
                  }
                  promptActions={promptActions}
                  aiSettings={aiSettings}
                  isSettingsOpen={isChatSettingsOpen}
                  onSettingsOpenChange={setIsChatSettingsOpen}
                  drawerPortalRef={modalWindowRef}
                  textareaId="chat_blog_input"
                  submitBtnId="chat_blog_submit_btn"
                  viewportTick={viewportTick}
                  chatContextKind="article"
                  chatContextTargetId={selectedPost.id}
                  chatContextTargetLabel={`#${selectedPost.id} · ${lang === 'en' ? selectedPost.titleEn : selectedPost.titlePl}`}
                  restoredSavedSessionId={restoredSavedSessionId}
                  onLoadSavedSession={(session) => {
                    setSelectedPostId(session.targetId);
                    setChatMessages(session.messages);
                    setRestoredSavedSessionId(session.id);
                    setActiveTab('interactive_chat');
                  }}
                  onOpenExternalSavedSession={onOpenSavedChatSession}
                  onSavedDrawerOpenChange={setIsSavedChatsDrawerOpen}
                />
              );
            })()}

            {/* TAB 3: JOURNAL INDEX & TAG ANALYTICS */}
            {activeTab === 'analytics' && (() => {
              const visibleTags = showAllIndexTags ? sortedTagsWithCount : sortedTagsWithCount.slice(0, 8);
              const hiddenTagCount = Math.max(0, sortedTagsWithCount.length - 8);

              return (
              <div className="modal-doc-expand flex-1 min-h-0 flex flex-col font-mono min-w-0 overflow-hidden">
                {/* Filter & Search Bar */}
                <div className="shrink-0 p-3 sm:px-5 sm:py-3.5 border-b border-theme-border bg-theme-bg1 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative flex items-center flex-1 min-w-[200px]">
                      <Search size={13} className="absolute left-2.5 text-[var(--text-dim)] pointer-events-none" />
                      <input
                        type="text"
                        value={articleSearchQuery}
                        onChange={(e) => setArticleSearchQuery(e.target.value)}
                        placeholder={lang === 'en' ? 'Search articles by title, tag, or excerpt...' : 'Szukaj po tytule, tagu lub opisie...'}
                        aria-label={lang === 'en' ? 'Search articles' : 'Szukaj artykułów'}
                        className="w-full h-9 bg-theme-bg0 border border-theme-border focus:border-theme-accent rounded-[6px] pl-8 pr-8 text-xs font-mono text-[var(--text)] placeholder:text-[var(--text-dim)] focus:outline-none"
                      />
                      {articleSearchQuery && (
                        <button
                          type="button"
                          onClick={() => setArticleSearchQuery('')}
                          className="absolute right-2 w-6 h-6 flex items-center justify-center text-[var(--text-dim)] hover:text-[var(--text)] rounded-[4px] cursor-pointer"
                          aria-label={lang === 'en' ? 'Clear search' : 'Wyczyść wyszukiwanie'}
                        >
                          <X size={12} />
                        </button>
                      )}
                    </div>

                    <select
                      value={indexSortOrder}
                      onChange={(e) => setIndexSortOrder(e.target.value as 'newest' | 'oldest')}
                      aria-label={lang === 'en' ? 'Sort order' : 'Kolejność sortowania'}
                      className="h-9 px-2.5 bg-theme-bg2 border border-theme-border focus:border-theme-accent rounded-[6px] text-xs font-mono text-[var(--text)] cursor-pointer focus:outline-none"
                    >
                      <option value="newest">{lang === 'en' ? 'Newest' : 'Najnowsze'}</option>
                      <option value="oldest">{lang === 'en' ? 'Oldest' : 'Najstarsze'}</option>
                    </select>

                    {onOpenGalaxyGraph && (
                      <button
                        type="button"
                        onClick={() => onOpenGalaxyGraph(selectedTag === 'all' ? 'all' : selectedTag)}
                        className="h-9 px-3 rounded-[6px] border border-theme-border hover:border-theme-border-strong bg-theme-bg2 hover:bg-theme-bg3 text-[var(--text)] text-xs font-mono font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                      >
                        <Sparkles size={13} className="text-[#c084fc] shrink-0" />
                        <span>{lang === 'en' ? 'Open in galaxy' : 'Otwórz w grafie'}</span>
                      </button>
                    )}
                  </div>

                  {/* Tag filter strip (sorted descending, top 8 + more) */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {visibleTags.map(({ tag, count }) => {
                      const isActive = selectedTag === tag;
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => setSelectedTag(prev => prev === tag ? 'all' : tag)}
                          aria-pressed={isActive}
                          className={`h-7 px-2.5 rounded-[6px] border text-xs font-mono transition-colors cursor-pointer inline-flex items-center gap-1 ${
                            isActive
                              ? 'bg-theme-accent/[0.16] border-theme-accent text-[var(--text)] font-semibold'
                              : 'bg-theme-bg2 border-theme-border text-[var(--text-dim)] hover:text-[var(--text)] hover:border-theme-border-strong'
                          }`}
                        >
                          <span>#{tag.toLowerCase()}</span>
                          <span className="tabular-nums opacity-80">({count})</span>
                        </button>
                      );
                    })}

                    {hiddenTagCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowAllIndexTags(prev => !prev)}
                        className="h-7 px-2.5 rounded-[6px] border border-theme-border bg-theme-bg0 hover:bg-theme-bg2 text-xs font-mono text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer transition-colors"
                      >
                        {showAllIndexTags
                          ? (lang === 'en' ? 'Show fewer' : 'Pokaż mniej')
                          : `+${hiddenTagCount} ${lang === 'en' ? 'more' : 'więcej'}`}
                      </button>
                    )}

                    {selectedTag !== 'all' && (
                      <button
                        type="button"
                        onClick={() => setSelectedTag('all')}
                        className="h-7 px-2.5 rounded-[6px] text-xs font-mono text-theme-accent hover:text-[var(--text)] underline cursor-pointer"
                      >
                        {lang === 'en' ? 'Clear' : 'Wyczyść'}
                      </button>
                    )}
                  </div>
                </div>

                {/* Article List with Bottom Scroll Fade */}
                <div className="modal-doc-expand relative flex-1 min-h-0 overflow-hidden">
                  <div
                    ref={indexListRef}
                    role="list"
                    className="modal-doc-expand h-full overflow-y-auto modal-scroll-safe p-3 sm:px-5 sm:py-3.5 space-y-2.5 scrollbar-thin scrollbar-thumb-theme-border"
                  >
                    {filteredPosts.length === 0 ? (
                      <div className="py-12 text-center space-y-2 text-xs font-mono text-[var(--text-dim)]">
                        <p>{lang === 'en' ? 'No articles match your filters.' : 'Brak wpisów pasujących do filtrów.'}</p>
                        {(selectedTag !== 'all' || articleSearchQuery) && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedTag('all');
                              setArticleSearchQuery('');
                            }}
                            className="px-3 py-1.5 rounded-[6px] bg-theme-bg2 border border-theme-border text-[var(--text)] hover:border-theme-accent cursor-pointer"
                          >
                            {lang === 'en' ? 'Reset filters' : 'Resetuj filtry'}
                          </button>
                        )}
                      </div>
                    ) : (
                      filteredPosts.map(post => {
                        const title = lang === 'en' ? post.titleEn : post.titlePl;
                        const excerpt = lang === 'en' ? post.excerptEn : post.excerptPl;
                        const content = lang === 'en' ? post.contentEn : post.contentPl;
                        const readTime = calculateReadingTime(content, lang);

                        return (
                          <div
                            key={post.id}
                            role="listitem"
                            className="theme-card group p-3.5 bg-theme-bg2 hover:bg-theme-bg3 border border-theme-border hover:border-theme-accent/60 rounded-[8px] transition-all flex flex-col gap-2 min-w-0"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedPostId(post.id);
                                if (onSelectBlogPost) onSelectBlogPost(post);
                              }}
                              className="w-full text-left flex items-center justify-between gap-3 cursor-pointer min-w-0"
                            >
                              <div className="space-y-1 flex-1 min-w-0">
                                <div className="text-sm font-bold font-sans text-[var(--text)] group-hover:text-theme-accent transition-colors truncate">
                                  <span className="font-mono text-xs text-theme-accent mr-1.5">#{post.id}</span>
                                  {title}
                                </div>
                                <p className="text-xs text-[var(--text-dim)] font-sans line-clamp-2 sm:line-clamp-1 leading-relaxed">
                                  {excerpt}
                                </p>
                                <div className="flex items-center gap-2 text-[11px] font-mono text-[var(--text-dim)] pt-0.5 tabular-nums">
                                  <span className="text-[var(--text)] font-medium">{formatArticleDate(post.date)}</span>
                                  <span>·</span>
                                  <span>{readTime}</span>
                                </div>
                              </div>

                              <ArrowRight
                                size={16}
                                className="text-theme-accent shrink-0 transition-transform duration-150 group-hover:translate-x-1"
                              />
                            </button>

                            {post.tags.length > 0 && (
                              <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                                {post.tags.map(t => {
                                  const isTagSelected = selectedTag === t;
                                  return (
                                    <button
                                      key={t}
                                      type="button"
                                      onClick={() => setSelectedTag(prev => prev === t ? 'all' : t)}
                                      className={`px-2 py-0.5 rounded-[4px] border text-[11px] font-mono transition-colors cursor-pointer ${
                                        isTagSelected
                                          ? 'bg-theme-accent/[0.16] border-theme-accent text-[var(--text)] font-semibold'
                                          : 'bg-theme-bg1 border-theme-border text-[var(--text-dim)] hover:text-[var(--text)] hover:border-theme-border-strong'
                                      }`}
                                    >
                                      #{t.toLowerCase()}
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>

                  {showIndexScrollFade && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-[var(--bg-1)] to-transparent z-10"
                    />
                  )}
                </div>
              </div>
              );
            })()}
          </div>

          {/* Footer (shown in Synthesis tab only; hidden in AI Chat & Index tabs) */}
          {activeTab === 'synthesis' && (
            <div className="modal__footer modal__footer--hide-compact flex border-t border-theme-border px-6 py-2.5 items-center justify-between gap-2 bg-theme-bg1 min-w-0 font-mono text-xs">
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
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] border border-theme-border hover:border-theme-border-strong bg-theme-bg2 hover:bg-theme-bg3 text-[var(--text)] text-xs font-mono font-semibold transition-colors cursor-pointer shrink-0"
                  >
                    <Sparkles size={12} className="text-[#c084fc] shrink-0" />
                    <span>{lang === 'en' ? 'Galaxy graph' : 'Graf galaktyki'}</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </motion.div>
      </motion.div>
      )}
    </AnimatePresence>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
