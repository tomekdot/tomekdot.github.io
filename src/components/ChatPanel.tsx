/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  AlertTriangle,
  Bot,
  Settings,
  MoreHorizontal,
  Trash2,
  Send,
  Square,
  Sparkles,
  ChevronDown,
  ArrowDown,
  X,
  Check,
  Eye,
  EyeOff,
  ExternalLink,
  Shield,
  Lock,
  Copy,
  ClipboardPaste,
  RefreshCw,
  BookmarkPlus,
  BookmarkCheck,
  History,
  RotateCcw,
} from 'lucide-react';
import ChatMessageView, { ChatMessageItem } from './ChatMessageView';
import { InlineRichText } from './MarkdownAlertBlockquote';
import { UseAiSettingsReturn } from '../hooks/useAiSettings';
import {
  AIModelOption,
  AIProviderId,
  PROVIDERS_CONFIG,
  detectKeyProviderMismatch,
  fetchLocalModels,
  getProviderPlaceholder,
  getSessionTokenLimit,
  setSessionTokenLimit,
  setMaxOutputTokens,
} from '../lib/apiKeyStorage';
import { CLAUDE_DEFAULT_MODEL, PRICING_AS_OF } from '../lib/ai-models';
import { localizeQuotaCheckStatus } from '../lib/clientAi';
import {
  MAX_SAVED_CHATS,
  SavedChatKind,
  SavedChatSession,
  loadSavedChats,
  saveOrUpdateChatSession,
  deleteSavedChatSession,
  restoreDeletedSavedChatSession,
  subscribeSavedChats,
} from '../lib/savedChatsStorage';

export interface ChatPromptAction {
  id: string;
  icon: React.ReactNode;
  title: string;
  desc: string;
  chipLabel?: string;
  onClick: () => void;
}

export interface ChatPanelProps {
  lang: 'en' | 'pl';
  messages: ChatMessageItem[];
  inputValue: string;
  onInputChange: (val: string) => void;
  onSendMessage: (customPrompt?: string) => void;
  onStopStreaming: () => void;
  onClearMessages: () => void;
  isLoading: boolean;
  loadingLabel: string;
  placeholder: string;
  contextBar: React.ReactNode;
  emptyTitle: string;
  emptySubtitle: string;
  promptActions: ChatPromptAction[];
  aiSettings: UseAiSettingsReturn;
  isSettingsOpen: boolean;
  onSettingsOpenChange: (open: boolean) => void;
  drawerPortalRef?: React.RefObject<HTMLElement | null>;
  toolbarExtra?: React.ReactNode;
  textareaId?: string;
  submitBtnId?: string;
  viewportTick?: number;
  onPastePrompt?: () => void;
  onLogScrollTopChange?: (scrollTop: number) => void;
  chatContextKind?: SavedChatKind;
  chatContextTargetId?: string;
  chatContextTargetLabel?: string;
  restoredSavedSessionId?: string | null;
  onLoadSavedSession?: (session: SavedChatSession) => void;
  onOpenExternalSavedSession?: (session: SavedChatSession) => void;
  onSavedDrawerOpenChange?: (open: boolean) => void;
}

function formatCompactTokens(tokens: number): string {
  if (tokens >= 10000) return `${Math.round(tokens / 1000)}k`;
  if (tokens >= 1000) return `${(tokens / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return tokens.toLocaleString();
}

export default function ChatPanel({
  lang,
  messages,
  inputValue,
  onInputChange,
  onSendMessage,
  onStopStreaming,
  onClearMessages,
  isLoading,
  loadingLabel,
  placeholder,
  contextBar,
  emptyTitle,
  emptySubtitle,
  promptActions,
  aiSettings,
  isSettingsOpen,
  onSettingsOpenChange,
  drawerPortalRef,
  toolbarExtra,
  textareaId,
  submitBtnId,
  viewportTick = 0,
  onPastePrompt,
  onLogScrollTopChange,
  chatContextKind,
  chatContextTargetId,
  chatContextTargetLabel,
  restoredSavedSessionId,
  onLoadSavedSession,
  onOpenExternalSavedSession,
  onSavedDrawerOpenChange,
}: ChatPanelProps) {
  const [openAccordion, setOpenAccordion] = useState<'engine' | 'model' | 'key' | 'advanced' | null>('engine');
  const [showLimitsNote, setShowLimitsNote] = useState<boolean>(false);
  const [showKeySecret, setShowKeySecret] = useState<boolean>(false);
  const [confirmRemoveKey, setConfirmRemoveKey] = useState<boolean>(false);
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState<boolean>(false);
  const [showSuggestions, setShowSuggestions] = useState<boolean>(false);
  const [hasChipOverflow, setHasChipOverflow] = useState<boolean>(false);
  const [localDiscoveredModels, setLocalDiscoveredModels] = useState<string[]>([]);
  const [isScrolledUp, setIsScrolledUp] = useState<boolean>(false);
  const [copiedConversation, setCopiedConversation] = useState<boolean>(false);

  // Saved Chats state (max 5 persisted locally)
  const [savedChats, setSavedChats] = useState<SavedChatSession[]>(() => loadSavedChats());
  const [isSavedDrawerOpen, setIsSavedDrawerOpen] = useState<boolean>(false);
  const [activeSavedChatId, setActiveSavedChatId] = useState<string | null>(restoredSavedSessionId || null);
  const [justSavedPulse, setJustSavedPulse] = useState<boolean>(false);
  const [pendingSaveAtLimit, setPendingSaveAtLimit] = useState<boolean>(false);
  const [undoDeletedSession, setUndoDeletedSession] = useState<SavedChatSession | null>(null);
  const savedPulseTimerRef = useRef<number | null>(null);
  const undoTimerRef = useRef<number | null>(null);
  const prevTargetIdRef = useRef<string | undefined>(chatContextTargetId);

  const logScrollRef = useRef<HTMLDivElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const chipsScrollRef = useRef<HTMLDivElement>(null);
  const isNearBottomRef = useRef<boolean>(true);
  const prevMsgCountRef = useRef<number>(messages.length);

  const {
    selectedProviderId,
    setSelectedProviderId,
    effectiveProviderInfo,
    localApiKey,
    apiKeyInput,
    setApiKeyInput,
    customBaseUrl,
    setCustomBaseUrl,
    selectedModel,
    setSelectedModel,
    customModelInput,
    setCustomModelInput,
    isCustomModelMode,
    setIsCustomModelMode,
    rememberOnDevice,
    setRememberOnDevice,
    keyStatusFeedback,
    quotaCheckStatus,
    discoveredModels,
    isCheckingKey,
    sessionTokenLimitInput,
    setSessionTokenLimitInput,
    maxOutputTokensInput,
    setMaxOutputTokensInput,
    tokensUsedSession,
    handleResetTokensUsed,
    handleCheckApiKeyQuota,
    handleSaveApiKey,
    handleClearApiKey,
    currentModelId,
    modelDisplayName,
    compactModelDisplayName,
    isConnected,
    activeProvider,
    hasStoredOrDraftConfig,
  } = aiSettings;

  const pasteActionFromProps = promptActions.find((a) => a.id === 'paste_text');
  const gridPromptActions = promptActions.filter((a) => a.id !== 'paste_text');

  const drawerKeyMismatch = detectKeyProviderMismatch(apiKeyInput, activeProvider);
  const mergedModelOptions: AIModelOption[] = React.useMemo(() => {
    const base = effectiveProviderInfo.availableModels;
    const seen = new Set(base.map((m) => m.id));
    const extras: AIModelOption[] = [...discoveredModels, ...localDiscoveredModels]
      .filter((id) => id && !seen.has(id) && seen.add(id))
      .map((id) => ({
        id,
        nameEn: id,
        namePl: id,
        labelEn: id,
        labelPl: id,
        noteEn: lang === 'en' ? 'Detected from provider' : 'Wykryty model dostawcy',
        notePl: lang === 'en' ? 'Detected from provider' : 'Wykryty model dostawcy',
        badges: [],
      }));
    return [...base, ...extras];
  }, [effectiveProviderInfo.availableModels, discoveredModels, localDiscoveredModels, lang]);

  const updateChipsOverflow = useCallback(() => {
    const el = chipsScrollRef.current;
    if (!el) {
      setHasChipOverflow(false);
      return;
    }
    setHasChipOverflow(el.scrollWidth - el.clientWidth - el.scrollLeft > 4);
  }, []);

  useLayoutEffect(() => {
    if (!showSuggestions || messages.length === 0) return;
    const el = chipsScrollRef.current;
    if (!el) return;
    el.scrollLeft = 0;
    updateChipsOverflow();
    const raf = requestAnimationFrame(() => {
      if (chipsScrollRef.current) {
        chipsScrollRef.current.scrollLeft = 0;
        updateChipsOverflow();
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [showSuggestions, messages.length, promptActions.length, chatContextTargetId, lang, updateChipsOverflow]);

  useEffect(() => {
    if (!showSuggestions || messages.length === 0) {
      setHasChipOverflow(false);
      return;
    }
    const raf = requestAnimationFrame(updateChipsOverflow);
    window.addEventListener('resize', updateChipsOverflow);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', updateChipsOverflow);
    };
  }, [showSuggestions, messages.length, promptActions.length, updateChipsOverflow]);

  // Sync saved chats across modals & tabs
  useEffect(() => {
    setSavedChats(loadSavedChats());
    return subscribeSavedChats(() => {
      setSavedChats(loadSavedChats());
    });
  }, []);

  useEffect(() => {
    onSavedDrawerOpenChange?.(isSavedDrawerOpen);
  }, [isSavedDrawerOpen, onSavedDrawerOpenChange]);

  useEffect(() => {
    if (restoredSavedSessionId !== undefined) {
      setActiveSavedChatId(restoredSavedSessionId || null);
    }
  }, [restoredSavedSessionId]);

  useEffect(() => {
    if (messages.length === 0) {
      setActiveSavedChatId(null);
      setJustSavedPulse(false);
    }
  }, [messages.length]);

  useEffect(() => {
    if (prevTargetIdRef.current !== chatContextTargetId) {
      const currentSession = activeSavedChatId ? savedChats.find((s) => s.id === activeSavedChatId) : null;
      if (!currentSession || currentSession.targetId !== chatContextTargetId) {
        setActiveSavedChatId(null);
        setJustSavedPulse(false);
      }
      prevTargetIdRef.current = chatContextTargetId;
    }
  }, [chatContextTargetId, activeSavedChatId, savedChats]);

  useEffect(() => {
    return () => {
      if (savedPulseTimerRef.current) window.clearTimeout(savedPulseTimerRef.current);
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    };
  }, []);

  const triggerSavedPulse = useCallback(() => {
    setJustSavedPulse(true);
    if (savedPulseTimerRef.current) window.clearTimeout(savedPulseTimerRef.current);
    savedPulseTimerRef.current = window.setTimeout(() => setJustSavedPulse(false), 1800);
  }, []);

  const handleSaveCurrentChat = useCallback(
    (overwriteId?: string | null) => {
      if (!chatContextKind || messages.length === 0 || isLoading) return;
      const targetOverwrite = overwriteId !== undefined ? overwriteId : activeSavedChatId;
      const result = saveOrUpdateChatSession({
        kind: chatContextKind,
        targetId: chatContextTargetId || 'default',
        targetLabel: chatContextTargetLabel || chatContextTargetId || '',
        messages,
        lang,
        overwriteId: targetOverwrite,
      });

      setSavedChats(result.sessions);
      if (result.ok && result.session) {
        setActiveSavedChatId(result.session.id);
        setPendingSaveAtLimit(false);
        triggerSavedPulse();
      } else if (result.reason === 'limit_reached') {
        setPendingSaveAtLimit(true);
        setIsSavedDrawerOpen(true);
      }
    },
    [chatContextKind, chatContextTargetId, chatContextTargetLabel, messages, isLoading, activeSavedChatId, lang, triggerSavedPulse]
  );

  const handleDeleteSavedSession = useCallback(
    (session: SavedChatSession) => {
      const next = deleteSavedChatSession(session.id);
      setSavedChats(next);
      if (activeSavedChatId === session.id) {
        setActiveSavedChatId(null);
      }
      setUndoDeletedSession(session);
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = window.setTimeout(() => setUndoDeletedSession(null), 5000);
    },
    [activeSavedChatId]
  );

  const handleUndoDeleteSaved = useCallback(() => {
    if (!undoDeletedSession) return;
    const res = restoreDeletedSavedChatSession(undoDeletedSession);
    setSavedChats(res.sessions);
    setUndoDeletedSession(null);
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
  }, [undoDeletedSession]);

  const handleRestoreSavedSession = useCallback(
    (session: SavedChatSession) => {
      setIsSavedDrawerOpen(false);
      setPendingSaveAtLimit(false);
      if (
        onLoadSavedSession &&
        session.kind === chatContextKind &&
        (session.kind === 'article' || session.targetId === chatContextTargetId)
      ) {
        setActiveSavedChatId(session.id);
        prevTargetIdRef.current = session.targetId;
        onLoadSavedSession(session);
        return;
      }
      if (onOpenExternalSavedSession) {
        onOpenExternalSavedSession(session);
      } else if (onLoadSavedSession) {
        setActiveSavedChatId(session.id);
        onLoadSavedSession(session);
      }
    },
    [chatContextKind, chatContextTargetId, onLoadSavedSession, onOpenExternalSavedSession]
  );

  // Handle Escape inside ChatPanel (cancel streaming, settings, saved chats drawer, or menus BEFORE parent modal receives Escape)
  useEffect(() => {
    if (!isSettingsOpen && !isSavedDrawerOpen && !isMoreMenuOpen && !confirmRemoveKey && !isLoading) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      if (confirmRemoveKey) {
        setConfirmRemoveKey(false);
        return;
      }
      if (isSavedDrawerOpen) {
        setIsSavedDrawerOpen(false);
        setPendingSaveAtLimit(false);
        return;
      }
      if (isSettingsOpen) {
        onSettingsOpenChange(false);
        return;
      }
      if (isMoreMenuOpen) {
        setIsMoreMenuOpen(false);
        return;
      }
      if (isLoading) {
        onStopStreaming();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isSettingsOpen, isSavedDrawerOpen, isMoreMenuOpen, confirmRemoveKey, isLoading, onSettingsOpenChange, onStopStreaming]);

  // Reset confirmation dialog if settings drawer closes
  useEffect(() => {
    if (!isSettingsOpen) {
      setConfirmRemoveKey(false);
    }
  }, [isSettingsOpen]);

  // Close "..." menu on outside pointerdown
  useEffect(() => {
    if (!isMoreMenuOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setIsMoreMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [isMoreMenuOpen]);

  // Auto-grow composer textarea (1 to 4 lines cleanly; compact in short landscape)
  useEffect(() => {
    const resize = () => {
      const el = textareaRef.current;
      if (!el) return;
      el.style.height = 'auto';
      const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
      const isShort = vh <= 520;
      const minHeight = isShort ? 34 : 40;
      const maxHeight = isShort ? 62 : 108;
      const nextHeight = Math.min(maxHeight, Math.max(minHeight, el.scrollHeight));
      el.style.height = `${nextHeight}px`;
      el.style.overflowY = el.scrollHeight > maxHeight ? 'auto' : 'hidden';
    };
    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, [inputValue]);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'auto') => {
    const el = logScrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
    isNearBottomRef.current = true;
    setIsScrolledUp(false);
    onLogScrollTopChange?.(el.scrollTop);
  }, [onLogScrollTopChange]);

  const handleLogScroll = useCallback(() => {
    const el = logScrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom < 64;
    isNearBottomRef.current = nearBottom;
    setIsScrolledUp(!nearBottom && el.scrollHeight > el.clientHeight + 40);
    onLogScrollTopChange?.(el.scrollTop);
  }, [onLogScrollTopChange]);

  // Preserve scroll position when user scrolled up; auto-scroll when near bottom or user sends message
  useEffect(() => {
    const el = logScrollRef.current;
    if (!el) return;

    const lastMsg = messages[messages.length - 1];
    const isNewUserMsg =
      messages.length > prevMsgCountRef.current &&
      (lastMsg?.role === 'user' || lastMsg?.sender === 'user');
    prevMsgCountRef.current = messages.length;

    if (messages.length === 0) {
      isNearBottomRef.current = true;
      setIsScrolledUp(false);
      setShowSuggestions(false);
      return;
    }

    if (isNewUserMsg || isNearBottomRef.current) {
      requestAnimationFrame(() => {
        if (!logScrollRef.current) return;
        logScrollRef.current.scrollTop = logScrollRef.current.scrollHeight;
        isNearBottomRef.current = true;
        setIsScrolledUp(false);
      });
    } else {
      handleLogScroll();
    }
  }, [messages, isLoading, handleLogScroll]);

  // Keep latest message visible when mobile software keyboard shrinks visualViewport
  useEffect(() => {
    if (viewportTick > 0 && isNearBottomRef.current && messages.length > 0) {
      requestAnimationFrame(() => {
        if (logScrollRef.current) {
          logScrollRef.current.scrollTop = logScrollRef.current.scrollHeight;
        }
      });
    }
  }, [viewportTick, messages.length]);

  const handleActionSelect = useCallback(
    (action: ChatPromptAction) => {
      action.onClick();
      setShowSuggestions(false);
    },
    []
  );

  const handlePasteTemplate = useCallback(() => {
    if (onPastePrompt) {
      onPastePrompt();
    } else if (pasteActionFromProps) {
      pasteActionFromProps.onClick();
    } else {
      onInputChange(
        lang === 'en'
          ? `Analyze the following snippet:\n\n> [PASTE YOUR TEXT OR CODE HERE]\n\nExplain what it does and spot any issues.`
          : `Przeanalizuj poniższy fragment:\n\n> [TUTAJ WKLEJ DOWOLNY TEKST LUB KOD]\n\nWyjaśnij działanie i wskaż ewentualne problemy.`
      );
    }
    setShowSuggestions(false);
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      const markerEn = '[PASTE YOUR TEXT OR CODE HERE]';
      const markerPl = '[TUTAJ WKLEJ DOWOLNY TEKST LUB KOD]';
      const idxEn = el.value.indexOf(markerEn);
      const idxPl = el.value.indexOf(markerPl);
      if (idxEn !== -1) {
        el.setSelectionRange(idxEn, idxEn + markerEn.length);
      } else if (idxPl !== -1) {
        el.setSelectionRange(idxPl, idxPl + markerPl.length);
      }
    });
  }, [onPastePrompt, pasteActionFromProps, onInputChange, lang]);

  const handleCopyConversation = useCallback(() => {
    if (messages.length === 0) return;
    const transcript = messages
      .map((m) => {
        const who =
          m.role === 'user' || m.sender === 'user'
            ? lang === 'en'
              ? 'You'
              : 'Ty'
            : lang === 'en'
              ? 'AI Assistant'
              : 'Asystent AI';
        const stamp = m.time || m.timestamp ? ` (${m.time || m.timestamp})` : '';
        return `${who}${stamp}:\n${m.text}`;
      })
      .join('\n\n---\n\n');
    navigator.clipboard
      ?.writeText(transcript)
      .then(() => {
        setCopiedConversation(true);
        window.setTimeout(() => setCopiedConversation(false), 1600);
      })
      .catch(() => {});
  }, [messages, lang]);

  // Compute compact status & quota tooltip for status dot + settings top line
  const limitVal = sessionTokenLimitInput.trim()
    ? Number(sessionTokenLimitInput.trim())
    : getSessionTokenLimit();
  const isQuotaExhausted =
    (limitVal !== null && limitVal > 0 && tokensUsedSession >= limitVal) ||
    quotaCheckStatus?.status === 'quota_exhausted';
  const hasKeyError = quotaCheckStatus?.status === 'invalid_key';

  const statusDotClass = hasKeyError
    ? 'bg-[#f87171]'
    : isQuotaExhausted
      ? 'bg-[#fbbf24]'
      : isConnected
        ? 'bg-[#34d399]'
        : 'bg-[var(--text-dim)]';

  const statusLabel = hasKeyError
    ? lang === 'en'
      ? 'Key error'
      : 'Błąd klucza'
    : isQuotaExhausted
      ? lang === 'en'
        ? 'Quota reached'
        : 'Limit wyczerpany'
      : isConnected
        ? lang === 'en'
          ? 'Connected'
          : 'Połączono'
        : lang === 'en'
          ? 'Offline'
          : 'Offline';

  const compactUsageText = `${formatCompactTokens(tokensUsedSession)} ${
    lang === 'en' ? 'tokens used' : 'tok.'
  }`;

  const dotTooltip = hasKeyError
    ? `${statusLabel} · ${quotaCheckStatus?.message || (lang === 'en' ? 'Check API key' : 'Sprawdź klucz API')}`
    : isQuotaExhausted
      ? `${statusLabel} · ${tokensUsedSession.toLocaleString()}${limitVal ? ` / ${limitVal.toLocaleString()}` : ''} ${lang === 'en' ? 'tokens' : 'tok.'}`
      : isConnected
        ? `${statusLabel} · ${modelDisplayName} · ${tokensUsedSession.toLocaleString()}${limitVal ? ` / ${limitVal.toLocaleString()}` : ''} ${lang === 'en' ? 'tokens' : 'tok.'}`
        : `${lang === 'en' ? 'Offline mode' : 'Tryb offline'} · ${tokensUsedSession.toLocaleString()} ${lang === 'en' ? 'tokens' : 'tok.'}`;

  // Settings Drawer (desktop >= 640px, 420px side panel) / Bottom Sheet (mobile < 640px, max-h-[85dvh])
  const displayQuota = localizeQuotaCheckStatus(quotaCheckStatus, lang);
  const parsedLimit = sessionTokenLimitInput.trim() ? Number(sessionTokenLimitInput.trim()) : null;
  const usagePercent =
    parsedLimit && parsedLimit > 0 ? Math.min(100, Math.round((tokensUsedSession / parsedLimit) * 100)) : 0;

  const drawerNode = (
    <AnimatePresence>
      {isSettingsOpen && (
        <motion.div
          key="shared_ai_settings_backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          className="absolute inset-0 z-40 flex items-end sm:items-stretch sm:justify-end bg-[var(--backdrop)] backdrop-blur-[1px]"
          onClick={() => onSettingsOpenChange(false)}
        >
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label={lang === 'en' ? 'AI Settings' : 'Ustawienia AI'}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:w-[420px] max-h-[85dvh] sm:max-h-full sm:h-full short:max-h-full short:h-full bg-theme-bg1 border-t sm:border-t-0 sm:border-l border-[var(--border-strong)] rounded-t-[14px] sm:rounded-none short:rounded-none shadow-2xl flex flex-col overflow-hidden font-sans"
          >
            {/* Mobile sheet grip handle */}
            <div className="sm:hidden short:hidden flex justify-center pt-2 pb-0.5 shrink-0" aria-hidden="true">
              <span className="w-9 h-1 rounded-full bg-[var(--border-strong)]" />
            </div>

            {/* Drawer / Sheet Header */}
            <div className="shrink-0 px-4 py-2.5 sm:py-3 short:px-3 short:py-1.5 border-b border-theme-border bg-theme-bg1 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Settings size={16} className="text-theme-accent shrink-0" />
                <h3 className="text-sm short:text-xs font-bold font-mono uppercase tracking-wider text-[var(--text)] truncate">
                  {lang === 'en' ? 'AI Settings' : 'Ustawienia AI'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onSettingsOpenChange(false)}
                className="w-11 h-11 sm:w-9 sm:h-9 short:w-8 short:h-8 rounded-[6px] border border-theme-border bg-theme-bg2 text-[var(--text-dim)] hover:text-[#f87171] hover:border-[#f87171] flex items-center justify-center cursor-pointer transition-colors shrink-0 touch-manipulation"
                aria-label={lang === 'en' ? 'Close settings (Esc)' : 'Zamknij ustawienia (Esc)'}
              >
                <X size={16} />
              </button>
            </div>

            {/* Top 1-line Status Row + Expandable Limits Disclosure */}
            <div className="shrink-0 px-4 py-2.5 short:px-3 short:py-1.5 border-b border-theme-border bg-theme-bg0 space-y-2 short:space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs font-mono min-w-0">
                <div className="flex items-center gap-2 min-w-0" title={dotTooltip}>
                  <span className={`w-2 h-2 rounded-full shrink-0 ${statusDotClass}`} />
                  <span className="truncate text-[var(--text)] tabular-nums">
                    {statusLabel}
                    {' · '}
                    {modelDisplayName}
                    {' · '}
                    {compactUsageText}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowLimitsNote((prev) => !prev)}
                  aria-expanded={showLimitsNote}
                  className="text-xs font-mono text-theme-accent hover:text-[var(--text)] cursor-pointer shrink-0 inline-flex items-center gap-1 min-h-[32px] px-1"
                >
                  <span>{lang === 'en' ? 'Limits' : 'Limity'}</span>
                  <ChevronDown size={12} className={`transition-transform ${showLimitsNote ? 'rotate-180' : ''}`} />
                </button>
              </div>

              {showLimitsNote && (
                <div className="p-2.5 rounded-[6px] bg-theme-bg2 border border-theme-border text-xs text-[var(--text-dim)] space-y-1">
                  <div className="font-mono text-[var(--text)]">
                    {displayQuota?.quotaInfo
                      ? `RPM: ${displayQuota.quotaInfo.rpm} · TPM: ${displayQuota.quotaInfo.tpm}`
                      : effectiveProviderInfo.id === 'claude'
                        ? lang === 'en'
                          ? 'Tier-based RPM / ITPM / OTPM (Anthropic Console)'
                          : 'Limity wg planu konta (Anthropic Console)'
                        : lang === 'en'
                          ? '~15 RPM / ~1M TPM (Free tier)'
                          : '~15 RPM / ~1M TPM (plan darmowy)'}
                  </div>
                  <p className="text-[11px] leading-snug">
                    {lang === 'en'
                      ? 'Approximate provider limits; actual quotas vary by account tier and model.'
                      : 'Limity orientacyjne dostawcy; rzeczywiste wartości zależą od planu i modelu.'}
                  </p>
                  {displayQuota?.message && (
                    <div className="text-[11px] text-[var(--text)] pt-1 space-y-1">
                      <div className="break-words">{displayQuota.message}</div>
                      {displayQuota.hint && <InlineRichText text={displayQuota.hint} />}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Accordion Body (own scroll) */}
            <div className="flex-1 min-h-0 overflow-y-auto modal-scroll-safe p-3 sm:p-4 short:p-2.5 space-y-2.5 short:space-y-2 scrollbar-thin scrollbar-thumb-theme-border pb-[max(16px,env(safe-area-inset-bottom,0px))]">
              {/* Section 1: Engine */}
              <div className="rounded-[8px] border border-theme-border bg-theme-bg2 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenAccordion((prev) => (prev === 'engine' ? null : 'engine'))}
                  aria-expanded={openAccordion === 'engine'}
                  className="w-full min-h-[44px] px-3.5 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-theme-bg3 transition-colors"
                >
                  <span className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--text)]">
                    {lang === 'en' ? 'Engine' : 'Silnik'}
                  </span>
                  <span className="flex items-center gap-2 text-xs font-mono text-[var(--text-dim)]">
                    <span>{lang === 'en' ? effectiveProviderInfo.shortNameEn : effectiveProviderInfo.shortNamePl}</span>
                    <ChevronDown size={14} className={`transition-transform ${openAccordion === 'engine' ? 'rotate-180' : ''}`} />
                  </span>
                </button>

                {openAccordion === 'engine' && (
                  <div
                    role="radiogroup"
                    aria-label={lang === 'en' ? 'AI Engine' : 'Silnik AI'}
                    className="px-3.5 pb-3.5 pt-1 grid grid-cols-2 gap-2"
                  >
                    {(['gemini', 'claude', 'ollama', 'lmstudio', 'custom'] as AIProviderId[]).map((provId) => {
                      const conf = PROVIDERS_CONFIG[provId];
                      const isSelected =
                        (effectiveProviderInfo.id === provId && selectedProviderId === 'unknown') ||
                        selectedProviderId === provId;
                      return (
                        <button
                          key={provId}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          onClick={() => {
                            setSelectedProviderId(provId);
                            setIsCustomModelMode(false);
                            setCustomModelInput('');
                            if (provId === 'ollama') {
                              setCustomBaseUrl('http://localhost:11434/v1');
                              setSelectedModel('llama3.2');
                            } else if (provId === 'lmstudio') {
                              setCustomBaseUrl('http://localhost:1234/v1');
                              setSelectedModel('local-model');
                            } else if (provId === 'custom') {
                              if (!customBaseUrl) setCustomBaseUrl('http://localhost:8080/v1');
                              if (!selectedModel || selectedModel.startsWith('gemini-') || selectedModel.startsWith('claude-')) {
                                setSelectedModel('local-model');
                              }
                            } else if (provId === 'claude') {
                              setCustomBaseUrl('');
                              setSelectedModel(CLAUDE_DEFAULT_MODEL);
                            } else {
                              setCustomBaseUrl('');
                              setSelectedModel('gemini-3.1-flash-lite');
                            }
                          }}
                          className={`min-h-[48px] px-3 py-2 rounded-[6px] border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                            provId === 'custom' ? 'col-span-2' : ''
                          } ${
                            isSelected
                              ? 'border-theme-accent bg-theme-accent/[0.12] text-[var(--text)]'
                              : 'border-theme-border bg-theme-bg1 text-[var(--text-dim)] hover:text-[var(--text)] hover:border-theme-border-strong'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-mono font-bold truncate">
                              {lang === 'en' ? conf.shortNameEn : conf.shortNamePl}
                            </div>
                            <div className="text-[11px] text-[var(--text-dim)] truncate">
                              {conf.isLocal
                                ? lang === 'en'
                                  ? 'Local ($0)'
                                  : 'Lokalnie ($0)'
                                : lang === 'en'
                                  ? 'Cloud API'
                                  : 'Chmura API'}
                            </div>
                          </div>
                          {isSelected && <Check size={14} className="text-theme-accent shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Section 2: Model */}
              <div className="rounded-[8px] border border-theme-border bg-theme-bg2 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenAccordion((prev) => (prev === 'model' ? null : 'model'))}
                  aria-expanded={openAccordion === 'model'}
                  className="w-full min-h-[44px] px-3.5 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-theme-bg3 transition-colors"
                >
                  <span className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--text)]">
                    Model
                  </span>
                  <span className="flex items-center gap-2 text-xs font-mono text-[var(--text-dim)] min-w-0">
                    <span className="truncate max-w-[180px]">{modelDisplayName}</span>
                    <ChevronDown size={14} className={`shrink-0 transition-transform ${openAccordion === 'model' ? 'rotate-180' : ''}`} />
                  </span>
                </button>

                {openAccordion === 'model' && (
                  <div role="radiogroup" aria-label="Model" className="px-3 pb-3 pt-1 space-y-1.5">
                    {mergedModelOptions.map((m) => {
                      const isCurrent = !isCustomModelMode && currentModelId === m.id;
                      const rowName = lang === 'en' ? m.nameEn || m.labelEn : m.namePl || m.labelPl;
                      const rowNote = lang === 'en' ? m.noteEn : m.notePl;
                      const rowBadges = m.badges || (m.badge ? [m.badge] : []);

                      return (
                        <button
                          key={m.id}
                          type="button"
                          role="radio"
                          aria-checked={isCurrent}
                          onClick={() => {
                            setIsCustomModelMode(false);
                            setCustomModelInput('');
                            setSelectedModel(m.id);
                          }}
                          className={`w-full min-h-[44px] px-2.5 py-2 rounded-[6px] border text-left transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                            isCurrent
                              ? 'border-theme-accent bg-theme-accent/[0.12] text-[var(--text)]'
                              : 'border-theme-border bg-theme-bg1 text-[var(--text-dim)] hover:text-[var(--text)] hover:border-theme-border-strong'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <span
                              className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 ${
                                isCurrent ? 'border-theme-accent' : 'border-theme-border-strong'
                              }`}
                            >
                              {isCurrent && <span className="w-1.5 h-1.5 rounded-full bg-theme-accent" />}
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-mono font-semibold text-[var(--text)] truncate">
                                {rowName}
                              </div>
                              {rowNote && (
                                <div className="text-[11px] font-sans text-[var(--text-dim)] truncate">
                                  {rowNote}
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0 font-mono text-[11px] tabular-nums">
                            {(m.priceIn || m.priceOut) && (
                              <div className="grid grid-cols-2 gap-1.5 text-right text-[var(--text-dim)] min-w-[78px]">
                                <span>{m.priceIn || '—'}</span>
                                <span>{m.priceOut || '—'}</span>
                              </div>
                            )}
                            {rowBadges.length > 0 && (
                              <div className="flex items-center gap-1">
                                {rowBadges.slice(0, 2).map((b) => (
                                  <span
                                    key={b}
                                    className="px-1.5 py-0.5 rounded-[4px] border border-[var(--border-strong)] bg-theme-bg0 text-[var(--text-dim)] text-[11px] font-mono uppercase leading-none"
                                  >
                                    {b === 'Default' && lang === 'pl' ? 'Domyślny' : b}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </button>
                      );
                    })}
                    {(effectiveProviderInfo.id === 'gemini' || effectiveProviderInfo.id === 'claude') && (
                      <div className="px-1 pt-1 text-[11px] font-mono text-[var(--text-dim)]">
                        {lang === 'en'
                          ? `USD per 1M tokens (in/out) • Pricing as of ${PRICING_AS_OF}`
                          : `USD za 1M tokenów (wej./wyj.) • Cennik na ${PRICING_AS_OF}`}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Section 3: API Key */}
              <div className="rounded-[8px] border border-theme-border bg-theme-bg2 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenAccordion((prev) => (prev === 'key' ? null : 'key'))}
                  aria-expanded={openAccordion === 'key'}
                  className="w-full min-h-[44px] px-3.5 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-theme-bg3 transition-colors"
                >
                  <span className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--text)]">
                    {lang === 'en' ? 'API key' : 'Klucz API'}
                  </span>
                  <span className="flex items-center gap-2 text-xs font-mono text-[var(--text-dim)]">
                    <span>
                      {localApiKey
                        ? lang === 'en'
                          ? 'Configured'
                          : 'Ustawiony'
                        : lang === 'en'
                          ? 'None'
                          : 'Brak'}
                    </span>
                    <ChevronDown size={14} className={`transition-transform ${openAccordion === 'key' ? 'rotate-180' : ''}`} />
                  </span>
                </button>

                {openAccordion === 'key' && (
                  <div className="px-3.5 pb-3.5 pt-1 space-y-3 text-xs">
                    {effectiveProviderInfo.isLocal && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <label htmlFor="ai_drawer_local_url_input" className="text-xs font-sans font-semibold text-[var(--text)]">
                            {lang === 'en' ? 'Local server URL' : 'Adres lokalnego serwera'}
                          </label>
                          <button
                            type="button"
                            onClick={async () => {
                              const found = await fetchLocalModels(
                                customBaseUrl || effectiveProviderInfo.defaultBaseUrl || 'http://localhost:11434/v1'
                              );
                              if (found.length > 0) setLocalDiscoveredModels(found);
                            }}
                            className="text-xs font-sans text-theme-accent hover:underline inline-flex items-center gap-1 cursor-pointer"
                          >
                            <RefreshCw size={11} />
                            <span>{lang === 'en' ? 'Scan models' : 'Wykryj modele'}</span>
                          </button>
                        </div>
                        <input
                          id="ai_drawer_local_url_input"
                          type="url"
                          value={customBaseUrl}
                          onChange={(e) => {
                            const urlVal = e.target.value;
                            setCustomBaseUrl(urlVal);
                            if (urlVal.includes('11434')) setSelectedProviderId('ollama');
                            else if (urlVal.includes('1234')) setSelectedProviderId('lmstudio');
                          }}
                          autoComplete="off"
                          spellCheck={false}
                          placeholder={effectiveProviderInfo.defaultBaseUrl || 'http://localhost:11434/v1'}
                          className="w-full h-10 sm:h-9 bg-theme-bg0 border border-theme-border focus:border-theme-accent rounded-[6px] px-2.5 text-xs font-mono text-[var(--text)] placeholder:text-[var(--text-dim)] focus:outline-none"
                        />
                        <div className="flex flex-wrap gap-1.5">
                          {[
                            { label: 'Ollama · 11434', url: 'http://localhost:11434/v1', prov: 'ollama' as AIProviderId },
                            { label: 'LM Studio · 1234', url: 'http://localhost:1234/v1', prov: 'lmstudio' as AIProviderId },
                            { label: 'Custom · 8080', url: 'http://localhost:8080/v1', prov: 'custom' as AIProviderId },
                          ].map((preset) => (
                            <button
                              key={preset.label}
                              type="button"
                              onClick={() => {
                                setSelectedProviderId(preset.prov);
                                setCustomBaseUrl(preset.url);
                              }}
                              className={`min-h-[30px] px-2 rounded-[4px] border text-[11px] font-mono cursor-pointer transition-colors ${
                                customBaseUrl.trim() === preset.url
                                  ? 'border-theme-accent bg-theme-accent/[0.1] text-theme-accent'
                                  : 'border-theme-border bg-theme-bg0 text-[var(--text-dim)] hover:text-[var(--text)]'
                              }`}
                            >
                              {preset.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Single API key field with label, Get a key link, Eye toggle, and Paste button */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label htmlFor="ai_drawer_api_key_input" className="text-xs font-sans font-semibold text-[var(--text)]">
                          {effectiveProviderInfo.requiresKey === false
                            ? (lang === 'en' ? 'Optional API key' : 'Opcjonalny klucz API')
                            : (lang === 'en' ? 'API key' : 'Klucz API')}
                        </label>
                        <a
                          href={effectiveProviderInfo.docUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-sans text-theme-accent hover:underline"
                        >
                          <span>{lang === 'en' ? 'Get a key' : 'Pobierz klucz'}</span>
                          <ExternalLink size={11} />
                        </a>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <div className="relative flex-1 min-w-0">
                          <input
                            id="ai_drawer_api_key_input"
                            type={showKeySecret ? 'text' : 'password'}
                            value={apiKeyInput}
                            onChange={(e) => setApiKeyInput(e.target.value)}
                            autoComplete="off"
                            spellCheck={false}
                            placeholder={
                              effectiveProviderInfo.requiresKey === false
                                ? lang === 'en'
                                  ? 'Optional for local servers'
                                  : 'Opcjonalny dla serwera lokalnego'
                                : getProviderPlaceholder(effectiveProviderInfo, lang)
                            }
                            className="w-full h-10 sm:h-9 bg-theme-bg0 border border-theme-border focus:border-theme-accent rounded-[6px] pl-2.5 pr-9 text-xs font-mono text-[var(--text)] placeholder:text-[var(--text-dim)] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setShowKeySecret((prev) => !prev)}
                            aria-label={
                              showKeySecret
                                ? lang === 'en'
                                  ? 'Hide API key'
                                  : 'Ukryj klucz'
                                : lang === 'en'
                                  ? 'Show API key'
                                  : 'Pokaż klucz'
                            }
                            className="absolute right-1 top-1/2 -translate-y-1/2 w-8 h-8 sm:w-7 sm:h-7 flex items-center justify-center rounded-[4px] text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer"
                          >
                            {showKeySecret ? <EyeOff size={14} /> : <Eye size={14} />}
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const clip = (await navigator.clipboard?.readText?.())?.trim();
                              if (clip) setApiKeyInput(clip);
                            } catch {}
                          }}
                          aria-label={lang === 'en' ? 'Paste from clipboard' : 'Wklej ze schowka'}
                          className="h-10 sm:h-9 px-2.5 rounded-[6px] border border-theme-border hover:border-theme-accent bg-theme-bg0 text-[var(--text)] text-xs font-sans inline-flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <ClipboardPaste size={13} />
                          <span>{lang === 'en' ? 'Paste' : 'Wklej'}</span>
                        </button>
                      </div>

                      {drawerKeyMismatch !== 'ok' && (
                        <p className="text-[11px] font-sans text-amber-300 flex items-start gap-1.5">
                          <AlertTriangle size={13} className="shrink-0 mt-0.5" />
                          <span>
                            {drawerKeyMismatch === 'mismatch_claude'
                              ? (lang === 'en' ? 'Key starts with sk-ant-; switch Engine to Claude if needed.' : 'Klucz zaczyna się od sk-ant-; przełącz silnik na Claude.')
                              : drawerKeyMismatch === 'mismatch_gemini'
                                ? (lang === 'en' ? 'Key looks like Google Gemini; switch Engine to Gemini if needed.' : 'Klucz pasuje do Google Gemini; przełącz silnik na Gemini.')
                                : drawerKeyMismatch === 'mismatch_openai'
                                  ? (lang === 'en' ? 'Key prefix matches OpenAI-compatible / Custom endpoints.' : 'Prefiks pasuje do lokalnego lub własnego endpointu.')
                                  : (lang === 'en' ? 'Key seems shorter than expected.' : 'Klucz wydaje się zbyt krótki.')}
                          </span>
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isCheckingKey}
                        onClick={() => handleCheckApiKeyQuota()}
                        className="min-h-[40px] sm:min-h-[34px] px-3 rounded-[6px] border border-theme-border hover:border-theme-border-strong bg-theme-bg1 hover:bg-theme-bg3 text-[var(--text)] text-xs font-sans font-semibold transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {isCheckingKey
                          ? lang === 'en'
                            ? 'Checking...'
                            : 'Sprawdzam...'
                          : lang === 'en'
                            ? 'Check connection'
                            : 'Sprawdź połączenie'}
                      </button>

                      <button
                        type="button"
                        onClick={handleSaveApiKey}
                        className="min-h-[40px] sm:min-h-[34px] px-3.5 rounded-[6px] bg-theme-accent text-[#041428] hover:brightness-110 text-xs font-sans font-bold transition-all cursor-pointer"
                      >
                        {lang === 'en' ? 'Save and verify' : 'Zapisz i zweryfikuj'}
                      </button>

                      {hasStoredOrDraftConfig && !confirmRemoveKey && (
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveKey(true)}
                          className="min-h-[40px] sm:min-h-[34px] px-2 text-xs font-sans text-[var(--text-dim)] hover:text-[#f87171] focus-visible:text-[#f87171] transition-colors cursor-pointer ml-auto"
                        >
                          {lang === 'en' ? 'Forget key' : 'Zapomnij klucz'}
                        </button>
                      )}
                    </div>

                    {confirmRemoveKey && (
                      <div className="p-2.5 rounded-[6px] bg-theme-bg0 border border-[#f87171]/60 flex items-center justify-between gap-2 text-xs font-sans">
                        <span className="text-[var(--text)]">
                          {lang === 'en' ? 'Remove saved key?' : 'Usunąć zapisany klucz?'}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveKey(false)}
                            className="min-h-[34px] px-2.5 py-1 rounded-[4px] border border-theme-border bg-theme-bg2 text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer"
                          >
                            {lang === 'en' ? 'Cancel' : 'Anuluj'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              handleClearApiKey();
                              setConfirmRemoveKey(false);
                            }}
                            className="min-h-[34px] px-2.5 py-1 rounded-[4px] border border-[#f87171] bg-[#f87171]/15 text-[#f87171] hover:bg-[#f87171]/25 font-bold cursor-pointer"
                          >
                            {lang === 'en' ? 'Remove' : 'Usuń'}
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="space-y-1">
                      <label className="flex items-center gap-2 text-xs font-sans text-[var(--text)] cursor-pointer select-none min-h-[36px]">
                        <input
                          type="checkbox"
                          checked={rememberOnDevice}
                          onChange={(e) => setRememberOnDevice(e.target.checked)}
                          className="accent-theme-accent w-4 h-4"
                        />
                        <span>{lang === 'en' ? 'Remember on this device' : 'Zapamiętaj na tym urządzeniu'}</span>
                      </label>

                      <div className="flex items-start gap-1.5 text-[11px] font-sans text-[var(--text-dim)]">
                        <Lock size={11} className="text-[var(--text-dim)] shrink-0 mt-0.5" />
                        <span>
                          {rememberOnDevice
                            ? lang === 'en'
                              ? 'Saved in browser storage on this device; browser extensions can read it.'
                              : 'Zapisano w pamięci przeglądarki; rozszerzenia mogą mieć do niego dostęp.'
                            : lang === 'en'
                              ? 'Session memory only — cleared when this tab closes.'
                              : 'Wyłącznie w pamięci tej sesji — znika po zamknięciu karty.'}
                        </span>
                      </div>
                    </div>

                    {/* How your key is handled */}
                    <details className="rounded-[6px] border border-theme-border bg-theme-bg0/60">
                      <summary className="px-2.5 py-2 text-[11px] font-sans font-semibold text-[var(--text)] cursor-pointer select-none flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5">
                          <Shield size={13} className="text-[var(--text-dim)] shrink-0" />
                          <span>
                            {lang === 'en' ? 'How your key is handled' : 'Jak przetwarzany jest Twój klucz'}
                          </span>
                        </span>
                        <span className="opacity-70">▾</span>
                      </summary>
                      <ul className="px-2.5 pb-2.5 pt-1 border-t border-theme-border space-y-1 text-[11px] font-sans text-[var(--text-dim)] leading-relaxed list-disc pl-6">
                        <li>
                          {lang === 'en'
                            ? 'Keys stay in tab memory by default until you reload or close the page.'
                            : 'Klucze pozostają w pamięci karty do momentu jej zamknięcia lub odświeżenia.'}
                        </li>
                        <li>
                          {lang === 'en'
                            ? 'Enabling "Remember on this device" stores the key in browser localStorage.'
                            : 'Włączenie „Zapamiętaj na tym urządzeniu” zapisuje klucz w localStorage.'}
                        </li>
                        <li>
                          {lang === 'en'
                            ? 'Active requests send your key in the request header; it is not stored in a database or logs.'
                            : 'Zapytania przekazują klucz w nagłówku wywołania; nie jest zapisywany w bazie ani logach.'}
                        </li>
                      </ul>
                    </details>

                    {keyStatusFeedback && (
                      <div className="p-2.5 rounded-[6px] bg-theme-bg0 border border-theme-accent/60 text-[var(--text)] font-sans text-xs space-y-1">
                        <div className="font-medium break-words">{keyStatusFeedback}</div>
                        {!displayQuota?.valid && displayQuota?.hint && (
                          <div className="text-[11px] text-[var(--text-dim)] border-t border-theme-border/60 pt-1">
                            <InlineRichText text={displayQuota.hint} />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Section 4: Advanced */}
              <div className="rounded-[8px] border border-theme-border bg-theme-bg2 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenAccordion((prev) => (prev === 'advanced' ? null : 'advanced'))}
                  aria-expanded={openAccordion === 'advanced'}
                  className="w-full min-h-[44px] px-3.5 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-theme-bg3 transition-colors"
                >
                  <span className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--text)]">
                    {lang === 'en' ? 'Advanced' : 'Zaawansowane'}
                  </span>
                  <ChevronDown size={14} className={`text-[var(--text-dim)] transition-transform ${openAccordion === 'advanced' ? 'rotate-180' : ''}`} />
                </button>

                {openAccordion === 'advanced' && (
                  <div className="px-3.5 pb-3.5 pt-1 space-y-3 text-xs font-mono">
                    <div className="space-y-1">
                      <label htmlFor="ai_drawer_custom_model" className="text-[11px] text-[var(--text-dim)] block">
                        {lang === 'en' ? 'Custom model ID' : 'Własne ID modelu'}
                      </label>
                      <input
                        id="ai_drawer_custom_model"
                        type="text"
                        value={customModelInput}
                        onChange={(e) => {
                          const val = e.target.value;
                          setCustomModelInput(val);
                          setIsCustomModelMode(Boolean(val.trim()));
                        }}
                        placeholder={effectiveProviderInfo.defaultModel}
                        className="w-full h-9 sm:h-8 bg-theme-bg0 border border-theme-border focus:border-theme-accent rounded-[6px] px-2.5 text-xs text-[var(--text)] placeholder:text-[var(--text-dim)] focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="ai_drawer_base_url" className="text-[11px] text-[var(--text-dim)] block">
                        {lang === 'en' ? 'Custom base URL' : 'Własny adres endpointu'}
                      </label>
                      <input
                        id="ai_drawer_base_url"
                        type="text"
                        value={customBaseUrl}
                        onChange={(e) => setCustomBaseUrl(e.target.value)}
                        placeholder={effectiveProviderInfo.defaultBaseUrl || 'http://localhost:11434/v1'}
                        className="w-full h-9 sm:h-8 bg-theme-bg0 border border-theme-border focus:border-theme-accent rounded-[6px] px-2.5 text-xs text-[var(--text)] placeholder:text-[var(--text-dim)] focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <label htmlFor="ai_drawer_token_limit" className="text-[11px] text-[var(--text-dim)] block">
                          {lang === 'en' ? 'Session token limit' : 'Limit tokenów sesji'}
                        </label>
                        <input
                          id="ai_drawer_token_limit"
                          type="number"
                          min={100}
                          step={1000}
                          value={sessionTokenLimitInput}
                          onChange={(e) => {
                            setSessionTokenLimitInput(e.target.value);
                            const v = e.target.value.trim() ? Number(e.target.value.trim()) : null;
                            setSessionTokenLimit(v && v > 0 ? v : null);
                          }}
                          placeholder={lang === 'en' ? 'e.g. 50000' : 'np. 50000'}
                          className="no-spinners w-full h-9 sm:h-8 bg-theme-bg0 border border-theme-border focus:border-theme-accent rounded-[6px] px-2.5 text-xs text-[var(--text)] placeholder:text-[var(--text-dim)] focus:outline-none tabular-nums"
                        />
                      </div>

                      <div className="space-y-1">
                        <label htmlFor="ai_drawer_max_output" className="text-[11px] text-[var(--text-dim)] block">
                          {lang === 'en' ? 'Max output tokens' : 'Maks. tokenów wyjścia'}
                        </label>
                        <input
                          id="ai_drawer_max_output"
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
                          placeholder={lang === 'en' ? 'e.g. 2048' : 'np. 2048'}
                          className="no-spinners w-full h-9 sm:h-8 bg-theme-bg0 border border-theme-border focus:border-theme-accent rounded-[6px] px-2.5 text-xs text-[var(--text)] placeholder:text-[var(--text-dim)] focus:outline-none tabular-nums"
                        />
                      </div>
                    </div>

                    {/* Usage bar + Reset usage */}
                    <div className="p-2.5 rounded-[6px] bg-theme-bg0 border border-theme-border space-y-2">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="text-[var(--text)] tabular-nums">
                          {tokensUsedSession.toLocaleString()}
                          {parsedLimit && parsedLimit > 0 ? ` / ${parsedLimit.toLocaleString()}` : ''}{' '}
                          {lang === 'en' ? 'tokens used' : 'użytych tokenów'}
                        </span>
                        <button
                          type="button"
                          onClick={handleResetTokensUsed}
                          className="min-h-[32px] px-2.5 py-0.5 rounded-[4px] border border-theme-border bg-theme-bg2 hover:bg-theme-bg3 text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer"
                        >
                          {lang === 'en' ? 'Reset usage' : 'Resetuj zużycie'}
                        </button>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-theme-bg2 overflow-hidden">
                        <div
                          className="h-full bg-theme-accent transition-all duration-200"
                          style={{ width: `${parsedLimit ? usagePercent : tokensUsedSession > 0 ? 18 : 0}%` }}
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Drawer / Sheet Footer */}
            <div className="shrink-0 px-4 py-2.5 sm:py-3 short:px-3 short:py-1.5 border-t border-theme-border bg-theme-bg1 flex justify-end pb-[max(10px,env(safe-area-inset-bottom,0px))] sm:pb-3 short:pb-1.5">
              <button
                type="button"
                onClick={() => onSettingsOpenChange(false)}
                className="min-h-[44px] sm:min-h-[36px] sm:h-9 short:min-h-[32px] short:h-8 px-5 short:px-4 rounded-[6px] bg-theme-accent text-[#041428] hover:brightness-110 font-mono font-bold text-xs uppercase tracking-wider cursor-pointer transition-all"
              >
                {lang === 'en' ? 'Done' : 'Gotowe'}
              </button>
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return (
    <div className="relative flex-1 min-h-0 flex flex-col font-mono min-w-0 overflow-hidden bg-theme-bg1">
      {/* Toolbar + Context/Save container: 2 stacked rows normally, 1 single compact row in mobile landscape (short:) */}
      <div className="shrink-0 flex flex-col short:flex-row short:items-center short:justify-between short:gap-1.5 short:px-3 short:py-1 short:border-b short:border-theme-border short:bg-theme-bg0 min-w-0">
        {/* Row 1 (becomes inline group via short:contents on mobile landscape) */}
        <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-1.5 sm:py-2 border-b border-theme-border bg-theme-bg0 text-xs min-w-0 short:contents">
          {/* Left: Status dot (quota tooltip) + AI assistant */}
          <div className="flex items-center gap-2 min-w-0 shrink-0 short:order-1">
            <span
              tabIndex={0}
              role="status"
              data-tip={dotTooltip}
              title={dotTooltip}
              aria-label={dotTooltip}
              className={`w-2.5 h-2.5 rounded-full shrink-0 cursor-default ${statusDotClass}`}
            />
            <span className="font-bold text-[var(--text)] text-xs whitespace-nowrap short:hidden lg:short:inline">
              {lang === 'en' ? 'AI assistant' : 'Asystent AI'}
            </span>
          </div>

          {/* Right: Real Model chip, optional desktop extra, Gear button, More "..." menu */}
          <div className="flex items-center gap-1.5 short:gap-1 min-w-0 justify-end shrink-0 short:order-4">
            <button
              type="button"
              onClick={() => {
                setOpenAccordion('model');
                onSettingsOpenChange(true);
              }}
              title={modelDisplayName}
              aria-label={modelDisplayName}
              className="min-h-[44px] sm:min-h-0 sm:h-8 short:min-h-0 short:h-8 px-2.5 short:px-2 bg-theme-bg2 hover:bg-theme-bg3 border border-theme-border hover:border-theme-border-strong text-[var(--text)] rounded-[6px] inline-flex items-center gap-1.5 text-xs font-mono transition-colors cursor-pointer whitespace-nowrap min-w-0 max-w-[164px] min-[390px]:max-w-[192px] sm:max-w-[230px] short:max-w-[140px] touch-manipulation"
            >
              <Bot size={13} className="text-[#c084fc] shrink-0" />
              <span className="sm:hidden truncate font-medium">{compactModelDisplayName}</span>
              <span className="hidden sm:inline short:hidden min-[820px]:short:inline truncate font-medium">{modelDisplayName}</span>
              <span className="hidden short:inline min-[820px]:short:hidden truncate font-medium">{compactModelDisplayName}</span>
            </button>

            {toolbarExtra}

            <button
              type="button"
              id="ai_chat_settings_btn"
              onClick={() => onSettingsOpenChange(!isSettingsOpen)}
              aria-expanded={isSettingsOpen}
              aria-label={lang === 'en' ? 'AI settings' : 'Ustawienia AI'}
              className={`w-11 h-11 sm:w-8 sm:h-8 short:w-8 short:h-8 rounded-[6px] border flex items-center justify-center transition-colors cursor-pointer shrink-0 touch-manipulation ${
                isSettingsOpen
                  ? 'bg-theme-bg3 border-theme-accent text-[var(--text)]'
                  : 'bg-theme-bg2 hover:bg-theme-bg3 border-theme-border hover:border-theme-border-strong text-[var(--text-dim)] hover:text-[var(--text)]'
              }`}
            >
              <Settings size={15} />
            </button>

            <div ref={moreMenuRef} className="relative shrink-0">
              <button
                type="button"
                id="ai_chat_more_btn"
                onClick={() => setIsMoreMenuOpen((prev) => !prev)}
                aria-expanded={isMoreMenuOpen}
                aria-haspopup="menu"
                aria-label={lang === 'en' ? 'More chat actions' : 'Więcej opcji czatu'}
                className="w-11 h-11 sm:w-8 sm:h-8 short:w-8 short:h-8 rounded-[6px] border border-theme-border hover:border-theme-border-strong bg-theme-bg2 hover:bg-theme-bg3 text-[var(--text-dim)] hover:text-[var(--text)] flex items-center justify-center transition-colors cursor-pointer shrink-0 touch-manipulation"
              >
                <MoreHorizontal size={16} />
              </button>

              {isMoreMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-full mt-1.5 w-52 rounded-[8px] border border-[var(--border-strong)] bg-theme-bg2 shadow-xl py-1 z-30"
                >
                  {chatContextKind && (
                    <>
                      <button
                        type="button"
                        role="menuitem"
                        disabled={messages.length === 0 || isLoading}
                        onClick={() => {
                          setIsMoreMenuOpen(false);
                          handleSaveCurrentChat();
                        }}
                        className="w-full min-h-[44px] sm:min-h-[36px] short:min-h-[34px] px-3 py-1.5 text-left text-xs font-mono text-[var(--text)] hover:bg-theme-bg3 flex items-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <BookmarkPlus size={13} className="text-theme-accent shrink-0" />
                        <span>
                          {activeSavedChatId
                            ? (lang === 'en' ? 'Update saved chat' : 'Zaktualizuj zapisany')
                            : (lang === 'en' ? 'Save chat' : 'Zapisz czat')}
                        </span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setIsMoreMenuOpen(false);
                          setPendingSaveAtLimit(false);
                          setIsSavedDrawerOpen(true);
                        }}
                        className="w-full min-h-[44px] sm:min-h-[36px] short:min-h-[34px] px-3 py-1.5 text-left text-xs font-mono text-[var(--text)] hover:bg-theme-bg3 flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2">
                          <History size={13} className="text-[var(--text-dim)] shrink-0" />
                          <span>{lang === 'en' ? 'Saved chats' : 'Zapisane czaty'}</span>
                        </span>
                        <span className="text-[11px] font-bold tabular-nums text-theme-accent">
                          {savedChats.length}/{MAX_SAVED_CHATS}
                        </span>
                      </button>
                      <div className="my-1 border-t border-theme-border" />
                    </>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    disabled={messages.length === 0}
                    onClick={() => {
                      handleCopyConversation();
                      setIsMoreMenuOpen(false);
                    }}
                    className="w-full min-h-[44px] sm:min-h-[36px] short:min-h-[34px] px-3 py-1.5 text-left text-xs font-mono text-[var(--text)] hover:bg-theme-bg3 flex items-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {copiedConversation ? (
                      <Check size={13} className="text-[#34d399] shrink-0" />
                    ) : (
                      <Copy size={13} className="text-[var(--text-dim)] shrink-0" />
                    )}
                    <span>
                      {copiedConversation
                        ? (lang === 'en' ? 'Copied' : 'Skopiowano')
                        : (lang === 'en' ? 'Copy conversation' : 'Kopiuj rozmowę')}
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    disabled={messages.length === 0 && !isLoading}
                    onClick={() => {
                      setIsMoreMenuOpen(false);
                      onClearMessages();
                    }}
                    className="w-full min-h-[44px] sm:min-h-[36px] short:min-h-[34px] px-3 py-1.5 text-left text-xs font-mono text-[var(--text)] hover:bg-theme-bg3 flex items-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Trash2 size={13} className="text-[var(--text-dim)] shrink-0" />
                    <span>{lang === 'en' ? 'Clear chat' : 'Wyczyść czat'}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Row 2: Context line + Quick Save / Saved Chats (becomes inline group via short:contents on mobile landscape) */}
        <div className="px-3 sm:px-4 py-1.5 border-b border-theme-border bg-theme-bg0/60 text-[11px] sm:text-xs font-mono text-[var(--text-dim)] flex items-center justify-between gap-2 min-w-0 short:contents">
          <div className="min-w-0 flex-1 flex items-center gap-2 short:order-2 short:text-[11px]">
            {contextBar}
          </div>
          {chatContextKind && (
            <div className="flex items-center gap-1.5 short:gap-1 shrink-0 short:order-3">
              <button
                type="button"
                id="ai_chat_save_btn"
                disabled={messages.length === 0 || isLoading}
                onClick={() => handleSaveCurrentChat()}
                title={
                  justSavedPulse
                    ? (lang === 'en' ? 'Saved' : 'Zapisano')
                    : activeSavedChatId
                      ? (lang === 'en' ? 'Update saved chat' : 'Zaktualizuj zapisany czat')
                      : (lang === 'en' ? 'Save conversation (max 5)' : 'Zapisz rozmowę (maks. 5)')
                }
                aria-label={
                  justSavedPulse
                    ? (lang === 'en' ? 'Saved' : 'Zapisano')
                    : activeSavedChatId
                      ? (lang === 'en' ? 'Update saved chat' : 'Zaktualizuj zapisany czat')
                      : (lang === 'en' ? 'Save conversation (max 5)' : 'Zapisz rozmowę (maks. 5)')
                }
                className={`min-h-[36px] sm:h-8 short:min-h-0 short:h-8 px-2 sm:px-2.5 short:px-2 rounded-[6px] border text-[11px] font-mono font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed touch-manipulation ${
                  justSavedPulse
                    ? 'border-[#34d399]/70 bg-[#34d399]/15 text-[#34d399]'
                    : activeSavedChatId
                      ? 'border-theme-accent/60 bg-theme-accent/[0.1] text-theme-accent hover:bg-theme-accent/20'
                      : 'border-theme-border bg-theme-bg2 hover:bg-theme-bg3 hover:border-theme-accent text-[var(--text)]'
                }`}
              >
                {justSavedPulse || activeSavedChatId ? (
                  <BookmarkCheck size={13} className="shrink-0" />
                ) : (
                  <BookmarkPlus size={13} className="shrink-0" />
                )}
                <span className="hidden sm:inline short:hidden min-[800px]:short:inline whitespace-nowrap">
                  {justSavedPulse
                    ? (lang === 'en' ? 'Saved' : 'Zapisano')
                    : activeSavedChatId
                      ? (lang === 'en' ? 'Saved' : 'Zapisano')
                      : (lang === 'en' ? 'Save' : 'Zapisz')}
                </span>
              </button>

              <button
                type="button"
                id="ai_chat_saved_list_btn"
                onClick={() => {
                  setPendingSaveAtLimit(false);
                  setIsSavedDrawerOpen((prev) => !prev);
                }}
                aria-expanded={isSavedDrawerOpen}
                aria-label={
                  lang === 'en'
                    ? `Saved chats (${savedChats.length} of ${MAX_SAVED_CHATS})`
                    : `Zapisane czaty (${savedChats.length} z ${MAX_SAVED_CHATS})`
                }
                title={
                  lang === 'en'
                    ? `Saved chats (${savedChats.length}/${MAX_SAVED_CHATS})`
                    : `Zapisane czaty (${savedChats.length}/${MAX_SAVED_CHATS})`
                }
                className={`min-h-[36px] sm:h-8 short:min-h-0 short:h-8 px-2 sm:px-2.5 short:px-2 rounded-[6px] border text-[11px] font-mono font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer touch-manipulation tabular-nums ${
                  isSavedDrawerOpen
                    ? 'border-theme-accent bg-theme-accent/[0.14] text-[var(--text)]'
                    : 'border-theme-border bg-theme-bg2 hover:bg-theme-bg3 hover:border-theme-border-strong text-[var(--text-dim)] hover:text-[var(--text)]'
                }`}
              >
                <History size={13} className={savedChats.length > 0 ? 'text-theme-accent shrink-0' : 'shrink-0'} />
                <span className="hidden md:inline short:hidden whitespace-nowrap">
                  {lang === 'en' ? 'Saved' : 'Zapisane'}
                </span>
                <span
                  className={`px-1 py-0.5 rounded-[4px] text-[10px] leading-none font-bold ${
                    savedChats.length >= MAX_SAVED_CHATS
                      ? 'bg-amber-400/15 text-amber-300'
                      : 'bg-theme-bg0 text-[var(--text)]'
                  }`}
                >
                  {savedChats.length}/{MAX_SAVED_CHATS}
                </span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Message Log (flex: 1, min-height: 0, scrolls independently) */}
      <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
        <div
          ref={logScrollRef}
          onScroll={handleLogScroll}
          aria-live="polite"
          className="flex-1 min-h-0 overflow-y-auto modal-scroll-safe p-3 sm:p-4 short:px-3 short:py-2 space-y-3 short:space-y-2 min-w-0 bg-theme-bg1 scrollbar-thin scrollbar-thumb-theme-border flex flex-col"
        >
          {messages.length === 0 ? (
            <div className="my-auto mx-auto w-full max-w-3xl py-1.5 short:py-0.5 space-y-3 short:space-y-2">
              <div className="flex items-start short:items-center gap-2.5 px-0.5">
                <div className="w-9 h-9 short:w-7 short:h-7 rounded-[8px] bg-[#c084fc]/[0.14] border border-[#c084fc]/50 flex items-center justify-center shrink-0">
                  <Bot size={18} className="text-[#c084fc] short:w-4 short:h-4" />
                </div>
                <div className="min-w-0 space-y-0.5 font-sans">
                  <h3 className="text-sm sm:text-base short:text-xs font-bold text-[var(--text)] truncate">{emptyTitle}</h3>
                  <p className="text-xs short:text-[11px] text-[var(--text-dim)] leading-snug line-clamp-1">{emptySubtitle}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 short:grid-cols-2 gap-2 sm:gap-2.5 short:gap-1.5">
                {gridPromptActions.map((action) => (
                  <button
                    key={action.id}
                    type="button"
                    onClick={() => handleActionSelect(action)}
                    disabled={isLoading}
                    className="theme-card text-left min-h-[64px] short:min-h-[46px] p-2.5 sm:p-3 short:p-2 rounded-[8px] bg-theme-bg2 hover:bg-theme-bg3 border border-theme-border hover:border-theme-accent transition-all cursor-pointer flex items-start gap-2.5 short:gap-2 group disabled:opacity-50 touch-manipulation"
                  >
                    <div className="mt-0.5 shrink-0 text-[#c084fc]">{action.icon}</div>
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-xs font-sans font-semibold text-[var(--text)] group-hover:text-theme-accent transition-colors leading-snug">
                        {action.title}
                      </div>
                      <div className="text-[11px] sm:text-xs short:text-[11px] font-sans text-[var(--text-dim)] leading-snug line-clamp-2 short:line-clamp-1">
                        {action.desc}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-3 short:space-y-2 w-full max-w-4xl mx-auto">
              {messages.map((msg, idx) => (
                <ChatMessageView key={msg.id || idx} message={msg} lang={lang} />
              ))}

              {isLoading && (
                <div
                  role="status"
                  aria-live="polite"
                  className="flex items-center justify-between gap-2 p-2.5 short:p-2 bg-theme-bg2 border border-theme-border-strong rounded-[8px] text-[var(--text)] text-xs font-mono"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Bot size={14} className="text-[#c084fc] shrink-0" />
                    <span className="truncate">{loadingLabel}</span>
                    <span className="inline-flex items-center gap-0.5 shrink-0" aria-hidden="true">
                      <span className="w-1 h-1 rounded-full bg-[#c084fc] motion-safe:animate-pulse" />
                      <span className="w-1 h-1 rounded-full bg-[#c084fc] motion-safe:animate-pulse [animation-delay:150ms]" />
                      <span className="w-1 h-1 rounded-full bg-[#c084fc] motion-safe:animate-pulse [animation-delay:300ms]" />
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={onStopStreaming}
                    className="min-h-[36px] short:min-h-[30px] px-2.5 py-1 bg-theme-bg0 hover:bg-theme-bg3 border border-theme-border-strong hover:border-theme-accent text-[var(--text)] rounded-[6px] text-xs font-mono font-semibold flex items-center gap-1.5 cursor-pointer transition-colors shrink-0"
                  >
                    <Square size={10} className="fill-current" />
                    <span>{lang === 'en' ? 'Stop' : 'Zatrzymaj'}</span>
                  </button>
                </div>
              )}

              <div ref={chatEndRef} />
            </div>
          )}
        </div>

        {/* Floating "Jump to latest" button when scrolled up */}
        {isScrolledUp && messages.length > 0 && (
          <button
            type="button"
            onClick={() => scrollToBottom('smooth')}
            className="absolute bottom-3 right-3 short:bottom-2 short:right-2 z-20 min-h-[36px] short:min-h-[30px] px-3 short:px-2.5 py-1.5 short:py-1 rounded-[6px] bg-theme-bg2/95 hover:bg-theme-bg3 border border-[var(--border-strong)] hover:border-theme-accent text-xs short:text-[11px] font-mono font-semibold text-[var(--text)] shadow-lg inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <ArrowDown size={13} className="text-theme-accent shrink-0" />
            <span>{lang === 'en' ? 'Jump to latest' : 'Najnowsza'}</span>
          </button>
        )}
      </div>

      {/* Expandable Suggestions Strip (shown ONLY after first message when "Suggestions" toggle is open) */}
      {messages.length > 0 && showSuggestions && (
        <div
          className={`shrink-0 border-t border-theme-border bg-theme-bg1 chips-fade-wrap ${
            hasChipOverflow ? 'has-overflow' : ''
          }`}
        >
          <div
            ref={chipsScrollRef}
            dir="ltr"
            onScroll={updateChipsOverflow}
            className="chips-scroll"
          >
            {promptActions.map((action) => (
              <button
                key={action.id}
                type="button"
                disabled={isLoading}
                onClick={() => handleActionSelect(action)}
                className="min-h-[36px] short:min-h-[30px] px-2.5 short:px-2 py-1.5 short:py-1 rounded-[6px] bg-theme-bg2 hover:bg-theme-bg3 border border-theme-border hover:border-theme-accent text-xs short:text-[11px] font-sans font-medium text-[var(--text)] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50 touch-manipulation transition-colors"
              >
                <span className="shrink-0 text-[#c084fc]">{action.icon}</span>
                <span>{action.chipLabel || action.title}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Composer pinned to bottom */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (isLoading) {
            onStopStreaming();
          } else if (inputValue.trim()) {
            onSendMessage();
          }
        }}
        className="composer shrink-0 relative z-10 min-w-0 px-3 sm:px-4 pt-2 pb-[max(10px,env(safe-area-inset-bottom,0px))] border-t border-theme-border bg-theme-bg1"
      >
        <div className="bg-theme-bg0 border border-theme-border focus-within:border-theme-accent rounded-[8px] overflow-hidden transition-colors flex flex-col min-w-0 shadow-sm">
          <div className="flex items-end short:items-center gap-1.5 short:gap-1 px-2 sm:px-3 short:px-1.5 pt-1.5 pb-1.5 short:py-1">
            <button
              type="button"
              onClick={handlePasteTemplate}
              disabled={isLoading}
              aria-label={lang === 'en' ? 'Paste code or log snippet' : 'Wklej kod lub fragment logów'}
              title={lang === 'en' ? 'Paste snippet' : 'Wklej fragment'}
              className="w-10 h-10 sm:w-9 sm:h-9 short:w-8 short:h-8 rounded-[6px] border border-transparent hover:border-theme-border bg-transparent hover:bg-theme-bg2 text-[var(--text-dim)] hover:text-theme-accent flex items-center justify-center transition-colors cursor-pointer shrink-0 disabled:opacity-40 touch-manipulation self-end short:self-center mb-0.5 short:mb-0"
            >
              <ClipboardPaste size={16} />
            </button>

            <textarea
              ref={textareaRef}
              id={textareaId}
              value={inputValue}
              onChange={(e) => onInputChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  if (!isLoading && inputValue.trim()) {
                    onSendMessage();
                  }
                }
              }}
              rows={1}
              placeholder={placeholder}
              disabled={isLoading}
              className="flex-1 bg-transparent border-0 text-[var(--text)] text-[16px] font-sans placeholder:text-[var(--text-dim)] outline-none min-w-0 disabled:opacity-60 resize-none scrollbar-thin scrollbar-thumb-theme-border py-1.5 short:py-1 short:leading-[1.35]"
            />

            {inputValue.length > 0 && !isLoading && (
              <button
                type="button"
                onClick={() => onInputChange('')}
                aria-label={lang === 'en' ? 'Clear input' : 'Wyczyść pole'}
                title={lang === 'en' ? 'Clear' : 'Wyczyść'}
                className="hidden short:inline-flex w-8 h-8 rounded-[6px] border border-transparent hover:border-theme-border bg-transparent hover:bg-theme-bg2 text-[var(--text-dim)] hover:text-[var(--text)] items-center justify-center cursor-pointer shrink-0 transition-colors touch-manipulation"
              >
                <X size={14} />
              </button>
            )}

            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => setShowSuggestions((prev) => !prev)}
                aria-expanded={showSuggestions}
                aria-label={lang === 'en' ? 'Suggestions' : 'Podpowiedzi'}
                title={lang === 'en' ? 'Suggestions' : 'Podpowiedzi'}
                className={`hidden short:inline-flex h-8 px-2 rounded-[6px] border text-[11px] font-mono items-center gap-1 cursor-pointer shrink-0 transition-colors touch-manipulation ${
                  showSuggestions
                    ? 'bg-[#c084fc]/[0.14] border-[#c084fc]/60 text-[var(--text)]'
                    : 'bg-theme-bg2 hover:bg-theme-bg3 border-theme-border text-[var(--text-dim)] hover:text-[var(--text)]'
                }`}
              >
                <Sparkles size={12} className="text-[#c084fc] shrink-0" />
                <span className="hidden min-[700px]:inline">
                  {lang === 'en' ? 'Suggestions' : 'Podpowiedzi'}
                </span>
                <ChevronDown size={11} className={`shrink-0 transition-transform ${showSuggestions ? 'rotate-180' : ''}`} />
              </button>
            )}

            {isLoading ? (
              <button
                type="button"
                onClick={onStopStreaming}
                aria-label={lang === 'en' ? 'Stop generating' : 'Zatrzymaj'}
                className="min-w-[44px] h-[44px] short:min-w-[36px] short:h-8 px-3 short:px-2.5 bg-theme-bg2 hover:bg-theme-bg3 border border-theme-border-strong hover:border-theme-accent text-[var(--text)] rounded-[6px] font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 font-mono touch-manipulation"
              >
                <Square size={12} className="fill-current shrink-0" />
                <span className="hidden sm:inline">{lang === 'en' ? 'Stop' : 'Stop'}</span>
              </button>
            ) : (
              <button
                type="submit"
                id={submitBtnId}
                disabled={!inputValue.trim()}
                aria-label={lang === 'en' ? 'Send message' : 'Wyślij wiadomość'}
                className={`min-w-[44px] h-[44px] short:min-w-[36px] short:h-8 px-3 short:px-2.5 rounded-[6px] font-bold text-xs flex items-center justify-center gap-1.5 transition-all shrink-0 font-mono touch-manipulation ${
                  inputValue.trim()
                    ? 'bg-theme-accent text-[#041428] hover:brightness-110 cursor-pointer shadow-sm'
                    : 'bg-theme-bg2 text-[var(--text-dim)] border border-theme-border opacity-55 cursor-not-allowed'
                }`}
              >
                <Send size={15} className="shrink-0" />
                <span className="hidden sm:inline">{lang === 'en' ? 'Send' : 'Wyślij'}</span>
              </button>
            )}
          </div>

          {/* Slim utility bar ONLY shown when Suggestions button applies (messages > 0) or draft has chars; hidden in short landscape where Suggestions + Clear move inline */}
          {(messages.length > 0 || inputValue.length > 0) && (
            <div className="short:hidden flex items-center justify-between gap-2 px-3 py-1 border-t border-theme-border bg-theme-bg2/80 text-[11px] font-mono text-[var(--text-dim)]">
              <div className="flex items-center gap-2 min-w-0">
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowSuggestions((prev) => !prev)}
                    aria-expanded={showSuggestions}
                    className="inline-flex items-center gap-1 min-h-[28px] px-2 py-0.5 rounded-[4px] bg-theme-bg0 hover:bg-theme-bg3 border border-theme-border text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer transition-colors shrink-0"
                  >
                    <Sparkles size={11} className="text-[#c084fc]" />
                    <span>{lang === 'en' ? 'Suggestions' : 'Podpowiedzi'}</span>
                    <ChevronDown size={11} className={`transition-transform ${showSuggestions ? 'rotate-180' : ''}`} />
                  </button>
                )}
                <span className="hidden desk:inline truncate">
                  {lang === 'en' ? 'Enter = send · Shift+Enter = newline' : 'Enter = wyślij · Shift+Enter = nowa linia'}
                </span>
              </div>

              {inputValue.length > 0 && !isLoading && (
                <div className="flex items-center gap-2 shrink-0 ml-auto">
                  <span className="text-theme-accent font-semibold tabular-nums">
                    {inputValue.length.toLocaleString()} {lang === 'en' ? 'chars' : 'zn.'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onInputChange('')}
                    className="text-[var(--text-dim)] hover:text-[var(--text)] underline cursor-pointer text-[11px]"
                  >
                    {lang === 'en' ? 'Clear' : 'Wyczyść'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </form>

      {/* Settings Drawer / Bottom Sheet rendered inside the modal window if portal ref is available */}
      {drawerPortalRef?.current ? createPortal(drawerNode, drawerPortalRef.current) : drawerNode}

      {/* Saved Chats Drawer / Mobile Bottom Sheet (strict limit 5) */}
      {(() => {
        const savedDrawer = (
          <AnimatePresence>
            {isSavedDrawerOpen && (
              <motion.div
                key="shared_saved_chats_backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.14 }}
                className="absolute inset-0 z-40 flex items-end sm:items-stretch sm:justify-end bg-[var(--backdrop)] backdrop-blur-[1px]"
                onClick={() => {
                  setIsSavedDrawerOpen(false);
                  setPendingSaveAtLimit(false);
                }}
              >
                <motion.aside
                  role="dialog"
                  aria-modal="true"
                  aria-label={lang === 'en' ? 'Saved chats' : 'Zapisane czaty'}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 20 }}
                  transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full sm:w-[420px] max-h-[85dvh] sm:max-h-full sm:h-full short:max-h-full short:h-full bg-theme-bg1 border-t sm:border-t-0 sm:border-l border-[var(--border-strong)] rounded-t-[14px] sm:rounded-none short:rounded-none shadow-2xl flex flex-col overflow-hidden font-sans"
                >
                  <div className="sm:hidden short:hidden flex justify-center pt-2 pb-0.5 shrink-0" aria-hidden="true">
                    <span className="w-9 h-1 rounded-full bg-[var(--border-strong)]" />
                  </div>

                  {/* Drawer Header */}
                  <div className="shrink-0 px-4 py-2.5 sm:py-3 short:px-3 short:py-1.5 border-b border-theme-border bg-theme-bg1 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <History size={16} className="text-theme-accent shrink-0" />
                      <h3 className="text-sm short:text-xs font-bold font-mono uppercase tracking-wider text-[var(--text)] truncate">
                        {lang === 'en'
                          ? `Saved chats (${savedChats.length}/${MAX_SAVED_CHATS})`
                          : `Zapisane czaty (${savedChats.length}/${MAX_SAVED_CHATS})`}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setIsSavedDrawerOpen(false);
                        setPendingSaveAtLimit(false);
                      }}
                      className="w-11 h-11 sm:w-9 sm:h-9 short:w-8 short:h-8 rounded-[6px] border border-theme-border bg-theme-bg2 text-[var(--text-dim)] hover:text-[#f87171] hover:border-[#f87171] flex items-center justify-center cursor-pointer transition-colors shrink-0 touch-manipulation"
                      aria-label={lang === 'en' ? 'Close saved chats (Esc)' : 'Zamknij zapisane czaty (Esc)'}
                    >
                      <X size={16} />
                    </button>
                  </div>

                  {/* Optional Limit Reached / Save As New Banner */}
                  {pendingSaveAtLimit && (
                    <div className="shrink-0 px-4 py-2.5 border-b border-amber-400/40 bg-amber-500/[0.08] flex items-start justify-between gap-2 text-xs">
                      <div className="flex items-start gap-2 min-w-0">
                        <AlertTriangle size={15} className="text-amber-300 shrink-0 mt-0.5" />
                        <p className="text-amber-100 leading-snug">
                          {lang === 'en'
                            ? `Limit of ${MAX_SAVED_CHATS}/${MAX_SAVED_CHATS} saved chats reached. Replace an existing slot below or delete one.`
                            : `Osiągnięto limit ${MAX_SAVED_CHATS}/${MAX_SAVED_CHATS} zapisanych czatów. Zastąp wybrany wpis poniżej lub usuń starszy.`}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPendingSaveAtLimit(false)}
                        className="text-[11px] font-mono text-amber-200 hover:text-white underline shrink-0 cursor-pointer"
                      >
                        {lang === 'en' ? 'Cancel' : 'Anuluj'}
                      </button>
                    </div>
                  )}

                  {/* Undo Deleted Bar (5s) */}
                  {undoDeletedSession && (
                    <div className="shrink-0 px-4 py-2 border-b border-theme-border bg-theme-bg2 flex items-center justify-between gap-2 text-xs font-mono">
                      <span className="truncate text-[var(--text-dim)]">
                        {lang === 'en' ? 'Removed saved chat' : 'Usunięto zapisany czat'}
                      </span>
                      <button
                        type="button"
                        onClick={handleUndoDeleteSaved}
                        className="inline-flex items-center gap-1 text-theme-accent hover:underline font-semibold shrink-0 cursor-pointer"
                      >
                        <RotateCcw size={12} />
                        <span>{lang === 'en' ? 'Undo' : 'Cofnij'}</span>
                      </button>
                    </div>
                  )}

                  {/* Saved Conversations List */}
                  <div className="flex-1 min-h-0 overflow-y-auto modal-scroll-safe p-3 sm:p-4 short:p-2.5 space-y-2.5 short:space-y-2 scrollbar-thin scrollbar-thumb-theme-border">
                    {savedChats.length === 0 ? (
                      <div className="my-8 px-4 py-6 text-center rounded-[10px] border border-dashed border-theme-border bg-theme-bg0/60 space-y-2">
                        <History size={22} className="mx-auto text-[var(--text-dim)]" />
                        <div className="text-xs font-mono font-bold text-[var(--text)]">
                          {lang === 'en' ? 'No saved conversations yet' : 'Brak zapisanych czatów'}
                        </div>
                        <p className="text-xs text-[var(--text-dim)] leading-relaxed">
                          {lang === 'en'
                            ? `Save up to ${MAX_SAVED_CHATS} AI conversations from any repository or journal article to restore them anytime.`
                            : `Zapisz do ${MAX_SAVED_CHATS} rozmów AI z repozytorium lub wpisu w dzienniku, aby odtworzyć je w dowolnej chwili.`}
                        </p>
                      </div>
                    ) : (
                      savedChats.map((session) => {
                        const isCurrentActive = session.id === activeSavedChatId;
                        const lastMsg = session.messages[session.messages.length - 1];
                        const dateStr = new Date(session.updatedAt).toLocaleString(
                          lang === 'en' ? 'en-GB' : 'pl-PL',
                          { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }
                        );
                        const msgCountLabel =
                          lang === 'en'
                            ? `${session.messages.length} ${session.messages.length === 1 ? 'msg' : 'msgs'}`
                            : `${session.messages.length} wiad.`;

                        return (
                          <div
                            key={session.id}
                            className={`rounded-[8px] border p-3 space-y-2 transition-colors ${
                              isCurrentActive
                                ? 'bg-theme-accent/[0.08] border-theme-accent/60'
                                : 'bg-theme-bg2 border-theme-border hover:border-theme-border-strong'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 text-[11px] font-mono min-w-0">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span
                                  className={`px-1.5 py-0.5 rounded-[4px] border uppercase font-bold leading-none shrink-0 ${
                                    session.kind === 'article'
                                      ? 'border-[#c084fc]/50 bg-[#c084fc]/15 text-[#e9d5ff]'
                                      : 'border-theme-accent/50 bg-theme-accent/15 text-theme-accent'
                                  }`}
                                >
                                  {session.kind === 'article'
                                    ? lang === 'en'
                                      ? 'Article'
                                      : 'Artykuł'
                                    : 'Repo'}
                                </span>
                                <span className="truncate text-[var(--text)] font-semibold">
                                  {session.targetLabel}
                                </span>
                              </div>
                              <span className="shrink-0 text-[var(--text-dim)] tabular-nums">
                                {msgCountLabel}
                              </span>
                            </div>

                            <div className="space-y-0.5">
                              <div className="text-xs font-sans font-semibold text-[var(--text)] line-clamp-2 leading-snug">
                                {session.title}
                              </div>
                              {lastMsg?.text && (
                                <p className="text-[11px] text-[var(--text-dim)] line-clamp-1 font-sans">
                                  {lastMsg.text.replace(/\s+/g, ' ').trim()}
                                </p>
                              )}
                            </div>

                            <div className="flex items-center justify-between gap-2 pt-1 border-t border-theme-border/60">
                              <span className="text-[11px] font-mono text-[var(--text-dim)] tabular-nums truncate">
                                {dateStr}
                                {isCurrentActive && (
                                  <span className="ml-1.5 text-theme-accent font-bold">
                                    · {lang === 'en' ? 'Active' : 'Aktywny'}
                                  </span>
                                )}
                              </span>

                              <div className="flex items-center gap-1.5 shrink-0">
                                {pendingSaveAtLimit && messages.length > 0 && !isLoading && (
                                  <button
                                    type="button"
                                    onClick={() => handleSaveCurrentChat(session.id)}
                                    className="min-h-[34px] px-2.5 rounded-[6px] bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/60 text-amber-200 font-mono font-bold text-[11px] cursor-pointer transition-colors touch-manipulation"
                                  >
                                    {lang === 'en' ? 'Replace' : 'Zastąp'}
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() => handleRestoreSavedSession(session)}
                                  className="min-h-[34px] px-2.5 rounded-[6px] bg-theme-accent/[0.14] hover:bg-theme-accent/25 border border-theme-accent/60 text-theme-accent hover:text-white font-mono font-bold text-[11px] cursor-pointer transition-colors touch-manipulation"
                                >
                                  {lang === 'en' ? 'Open' : 'Otwórz'}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleDeleteSavedSession(session)}
                                  aria-label={lang === 'en' ? 'Delete saved chat' : 'Usuń zapisany czat'}
                                  title={lang === 'en' ? 'Delete' : 'Usuń'}
                                  className="w-9 h-[34px] rounded-[6px] border border-theme-border bg-theme-bg1 hover:border-[#f87171] hover:text-[#f87171] text-[var(--text-dim)] flex items-center justify-center cursor-pointer transition-colors touch-manipulation"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Drawer Footer */}
                  <div className="shrink-0 px-4 py-2.5 short:px-3 short:py-1.5 border-t border-theme-border bg-theme-bg0 flex items-center justify-between gap-2 pb-[max(10px,env(safe-area-inset-bottom,0px))] sm:pb-2.5 short:pb-1.5">
                    <span className="text-[11px] font-mono text-[var(--text-dim)]">
                      {lang === 'en'
                        ? `Stored locally · max ${MAX_SAVED_CHATS} chats`
                        : `Zapis lokalny · limit ${MAX_SAVED_CHATS} czatów`}
                    </span>
                    {messages.length > 0 && !isLoading && (
                      <button
                        type="button"
                        onClick={() => handleSaveCurrentChat(null)}
                        className="min-h-[34px] short:min-h-[30px] short:h-8 px-3 rounded-[6px] bg-theme-bg2 hover:bg-theme-bg3 border border-theme-border hover:border-theme-accent text-xs font-mono font-semibold text-[var(--text)] cursor-pointer transition-colors shrink-0"
                      >
                        {lang === 'en' ? 'Save as new' : 'Zapisz jako nowy'}
                      </button>
                    )}
                  </div>
                </motion.aside>
              </motion.div>
            )}
          </AnimatePresence>
        );
        return drawerPortalRef?.current ? createPortal(savedDrawer, drawerPortalRef.current) : savedDrawer;
      })()}
    </div>
  );
}
