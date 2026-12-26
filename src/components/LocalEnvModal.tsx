/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ClipboardPaste,
  Eye,
  EyeOff,
  HardDrive,
  Info,
  KeyRound,
  Lock,
  RefreshCw,
  RotateCcw,
  Shield,
  Trash2,
  X,
} from 'lucide-react';
import { InlineRichText } from './MarkdownAlertBlockquote';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { getPlatformShortcutInfo } from '../lib/platformShortcut';
import {
  AIProviderId,
  PROVIDERS_CONFIG,
  clearLocalAIKey,
  detectKeyProviderMismatch,
  fetchLocalModels,
  getLocalAIBaseUrl,
  getLocalAIKey,
  getLocalAIModel,
  getLocalAIProvider,
  isAiKeyRemembered,
  maskLast4,
  setLocalAIKey,
} from '../lib/apiKeyStorage';
import { HAS_BACKEND, localizeQuotaCheckStatus, validateAiKeyLive } from '../lib/clientAi';
import {
  clearStoredGithubToken,
  getStoredGithubToken,
  saveStoredGithubToken,
  verifyGithubIdentity,
} from '../lib/githubAuth';

export type LocalEnvVarName =
  | 'GEMINI_API_KEY'
  | 'ANTHROPIC_API_KEY'
  | 'OPENAI_COMPAT_API_KEY'
  | 'LOCAL_AI_BASE_URL'
  | 'AI_MODEL'
  | 'GITHUB_TOKEN';

type SegmentedMode = 'gemini' | 'claude' | 'local' | 'github';

interface SavedCredentialItem {
  id: 'ai' | 'github';
  providerLabelEn: string;
  providerLabelPl: string;
  mode: SegmentedMode;
  secretValue: string;
  maskedValue: string;
  modelOrDetail?: string;
  storageMode: 'session' | 'device';
}

interface DeletedSnapshot {
  kind: 'ai' | 'github';
  key: string;
  provider: AIProviderId;
  model: string;
  baseUrl: string;
  remember: boolean;
}

export interface LocalEnvModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: 'en' | 'pl';
  onConfigChanged?: (opts?: { githubTokenChanged?: boolean }) => void;
}

const CUSTOM_MODEL_SENTINEL = '__custom_model__';

function inferLocalProvider(url: string): 'ollama' | 'lmstudio' | 'custom' {
  const lower = url.toLowerCase();
  if (lower.includes('11434')) return 'ollama';
  if (lower.includes('1234')) return 'lmstudio';
  return 'custom';
}

export default function LocalEnvModal({
  isOpen,
  onClose,
  lang,
  onConfigChanged,
}: LocalEnvModalProps) {
  const modalRef = useRef<HTMLDivElement | null>(null);
  const bodyScrollRef = useRef<HTMLDivElement | null>(null);
  const revealTimersRef = useRef<Record<string, number>>({});
  const undoTimerRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);

  const [mode, setMode] = useState<SegmentedMode>('gemini');
  const [keyInput, setKeyInput] = useState('');
  const [baseUrlInput, setBaseUrlInput] = useState('http://localhost:11434/v1');
  const [selectedModel, setSelectedModel] = useState(PROVIDERS_CONFIG.gemini.defaultModel);
  const [customModelInput, setCustomModelInput] = useState('');
  const [isCustomModel, setIsCustomModel] = useState(false);
  const [discoveredModels, setDiscoveredModels] = useState<string[]>([]);
  const [showKeySecret, setShowKeySecret] = useState(false);
  const [rememberOnDevice, setRememberOnDevice] = useState<boolean>(() => isAiKeyRemembered());

  const [initialDraftSig, setInitialDraftSig] = useState('');
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);

  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err' | 'info'; text: string; hint?: string } | null>(null);
  const [undoState, setUndoState] = useState<{ snapshot: DeletedSnapshot; label: string } | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [serverKeyInfo, setServerKeyInfo] = useState<{ gemini: boolean; claude: boolean } | null>(null);
  const [snapshotTick, setSnapshotTick] = useState(0);
  const [hasBottomOverflow, setHasBottomOverflow] = useState(false);
  const [viewportStyle, setViewportStyle] = useState<React.CSSProperties>({});

  const activeAiProvider: AIProviderId = useMemo(() => {
    if (mode === 'gemini') return 'gemini';
    if (mode === 'claude') return 'claude';
    if (mode === 'local') return inferLocalProvider(baseUrlInput);
    return 'gemini';
  }, [mode, baseUrlInput]);

  const currentDraftSig = useMemo(
    () =>
      JSON.stringify({
        mode,
        keyInput: keyInput.trim(),
        baseUrlInput: mode === 'local' ? baseUrlInput.trim() : '',
        selectedModel: mode === 'github' ? '' : selectedModel,
        customModelInput: mode === 'github' ? '' : customModelInput.trim(),
        isCustomModel: mode === 'github' ? false : isCustomModel,
        rememberOnDevice: mode === 'github' ? true : rememberOnDevice,
      }),
    [mode, keyInput, baseUrlInput, selectedModel, customModelInput, isCustomModel, rememberOnDevice]
  );

  const hasUnsavedDraft = Boolean(isOpen && initialDraftSig && currentDraftSig !== initialDraftSig);

  const requestSafeClose = useCallback(() => {
    if (hasUnsavedDraft) {
      setShowDiscardConfirm(true);
      return;
    }
    onClose();
  }, [hasUnsavedDraft, onClose]);

  useFocusTrap(isOpen, modalRef, requestSafeClose);

  // Clear reveal timers & undo timers cleanly
  const clearAllRevealTimers = useCallback(() => {
    Object.values(revealTimersRef.current).forEach((timerId) => window.clearTimeout(timerId));
    revealTimersRef.current = {};
  }, []);

  useEffect(() => {
    return () => {
      clearAllRevealTimers();
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    };
  }, [clearAllRevealTimers]);

  // Body scroll lock while open
  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  // VisualViewport positioning for mobile soft keyboard
  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;
    const updateViewport = () => {
      const vv = window.visualViewport;
      const vw = vv ? vv.width : window.innerWidth;
      const vh = vv ? vv.height : window.innerHeight;
      if (vw < 400) {
        setViewportStyle({
          height: `${Math.round(vh)}px`,
          maxHeight: `${Math.round(vh)}px`,
        });
      } else if (vw < 640) {
        const keyboardOffset = vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
        const maxH = Math.min(Math.round(vh * 0.92), Math.round(vh - 8));
        setViewportStyle({
          maxHeight: `${maxH}px`,
          marginBottom: keyboardOffset > 4 ? `${Math.round(keyboardOffset)}px` : undefined,
        });
      } else {
        setViewportStyle({});
      }
    };
    updateViewport();
    const vv = window.visualViewport;
    vv?.addEventListener('resize', updateViewport);
    vv?.addEventListener('scroll', updateViewport);
    window.addEventListener('resize', updateViewport);
    return () => {
      vv?.removeEventListener('resize', updateViewport);
      vv?.removeEventListener('scroll', updateViewport);
      window.removeEventListener('resize', updateViewport);
    };
  }, [isOpen]);

  // Measure body scroll overflow for bottom gradient indicator
  const updateOverflowCue = useCallback(() => {
    const el = bodyScrollRef.current;
    if (!el) {
      setHasBottomOverflow(false);
      return;
    }
    setHasBottomOverflow(el.scrollHeight - el.scrollTop - el.clientHeight > 8);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const raf = requestAnimationFrame(updateOverflowCue);
    window.addEventListener('resize', updateOverflowCue);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', updateOverflowCue);
    };
  }, [isOpen, mode, statusMsg, undoState, snapshotTick, rememberOnDevice, updateOverflowCue]);

  const loadModeStateFromStorage = useCallback((targetMode: SegmentedMode, captureBaseline = false) => {
    const storedKey = getLocalAIKey();
    const storedProv = getLocalAIProvider();
    const storedModel = getLocalAIModel();
    const storedUrl = getLocalAIBaseUrl();
    const storedGh = getStoredGithubToken();
    const remembered = isAiKeyRemembered();

    let nextKey = '';
    let nextUrl = 'http://localhost:11434/v1';
    let nextModel = PROVIDERS_CONFIG.gemini.defaultModel;
    let nextIsCustom = false;
    let nextCustomModel = '';

    if (targetMode === 'gemini') {
      nextKey = storedProv === 'gemini' || storedProv === 'unknown' ? storedKey : '';
      const validKnown = PROVIDERS_CONFIG.gemini.availableModels.some((m) => m.id === storedModel);
      if (storedModel && (storedProv === 'gemini' || /^gemini-/i.test(storedModel))) {
        nextModel = validKnown ? storedModel : CUSTOM_MODEL_SENTINEL;
        nextIsCustom = !validKnown;
        nextCustomModel = validKnown ? '' : storedModel;
      } else {
        nextModel = PROVIDERS_CONFIG.gemini.defaultModel;
      }
    } else if (targetMode === 'claude') {
      nextKey = storedProv === 'claude' ? storedKey : '';
      const validKnown = PROVIDERS_CONFIG.claude.availableModels.some((m) => m.id === storedModel);
      if (storedModel && (storedProv === 'claude' || /^claude-/i.test(storedModel))) {
        nextModel = validKnown ? storedModel : CUSTOM_MODEL_SENTINEL;
        nextIsCustom = !validKnown;
        nextCustomModel = validKnown ? '' : storedModel;
      } else {
        nextModel = PROVIDERS_CONFIG.claude.defaultModel;
      }
    } else if (targetMode === 'local') {
      nextUrl = storedUrl || 'http://localhost:11434/v1';
      nextKey = storedProv === 'ollama' || storedProv === 'lmstudio' || storedProv === 'custom' ? storedKey : '';
      const lp = inferLocalProvider(nextUrl);
      const fallback = PROVIDERS_CONFIG[lp].defaultModel;
      const validKnown = PROVIDERS_CONFIG[lp].availableModels.some((m) => m.id === storedModel);
      if (storedModel && (storedProv === 'ollama' || storedProv === 'lmstudio' || storedProv === 'custom')) {
        nextModel = validKnown ? storedModel : CUSTOM_MODEL_SENTINEL;
        nextIsCustom = !validKnown;
        nextCustomModel = validKnown ? '' : storedModel;
      } else {
        nextModel = fallback;
      }
    } else {
      nextKey = storedGh;
    }

    setMode(targetMode);
    setKeyInput(nextKey);
    setBaseUrlInput(nextUrl);
    setSelectedModel(nextModel);
    setIsCustomModel(nextIsCustom);
    setCustomModelInput(nextCustomModel);
    setRememberOnDevice(remembered);

    if (captureBaseline) {
      setInitialDraftSig(
        JSON.stringify({
          mode: targetMode,
          keyInput: nextKey.trim(),
          baseUrlInput: targetMode === 'local' ? nextUrl.trim() : '',
          selectedModel: targetMode === 'github' ? '' : nextModel,
          customModelInput: targetMode === 'github' ? '' : nextCustomModel.trim(),
          isCustomModel: targetMode === 'github' ? false : nextIsCustom,
          rememberOnDevice: targetMode === 'github' ? true : remembered,
        })
      );
    }
  }, []);

  // Initialize when modal opens
  useEffect(() => {
    if (!isOpen) return;
    setStatusMsg(null);
    setShowDiscardConfirm(false);
    setShowKeySecret(false);
    setRevealedIds({});
    clearAllRevealTimers();
    setDiscoveredModels([]);
    setSnapshotTick((t) => t + 1);

    const storedProv = getLocalAIProvider();
    const initialMode: SegmentedMode =
      storedProv === 'claude'
        ? 'claude'
        : storedProv === 'ollama' || storedProv === 'lmstudio' || storedProv === 'custom'
          ? 'local'
          : 'gemini';

    loadModeStateFromStorage(initialMode, true);

    if (HAS_BACKEND) {
      fetch('/api/ai/config-status')
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d) {
            setServerKeyInfo({
              gemini: Boolean(d.hasServerKey),
              claude: Boolean(d.hasAnthropicServerKey),
            });
          }
        })
        .catch(() => {});
    }
  }, [isOpen, clearAllRevealTimers, loadModeStateFromStorage]);

  const handleSelectMode = (nextMode: SegmentedMode) => {
    setStatusMsg(null);
    setShowDiscardConfirm(false);
    setShowKeySecret(false);
    setDiscoveredModels([]);
    loadModeStateFromStorage(nextMode, false);
  };

  // Discover local models when in Local mode
  const handleRefreshLocalModels = useCallback(async (urlOverride?: string) => {
    const targetUrl = (urlOverride ?? baseUrlInput).trim();
    if (!targetUrl) return;
    const found = await fetchLocalModels(targetUrl);
    if (found.length > 0) {
      setDiscoveredModels(found);
      setSelectedModel((prev) => (found.includes(prev) ? prev : found[0]));
      setIsCustomModel(false);
      setCustomModelInput('');
    }
  }, [baseUrlInput]);

  // Combined model list for current AI provider
  const modelOptions = useMemo(() => {
    if (mode === 'github') return [];
    const baseList = PROVIDERS_CONFIG[activeAiProvider].availableModels;
    const seen = new Set(baseList.map((m) => m.id));
    const extras = discoveredModels
      .filter((id) => id && !seen.has(id))
      .map((id) => ({
        id,
        labelEn: id,
        labelPl: id,
        nameEn: id,
        namePl: id,
      }));
    return [...baseList, ...extras];
  }, [mode, activeAiProvider, discoveredModels]);

  // Live prefix mismatch notice (inline helper, never blocks save)
  const keyMismatch = useMemo(() => {
    if (mode === 'gemini' || mode === 'claude') {
      return detectKeyProviderMismatch(keyInput, mode);
    }
    return 'ok';
  }, [mode, keyInput]);

  const mismatchMessage = useMemo(() => {
    if (keyMismatch === 'mismatch_claude') {
      return lang === 'en'
        ? 'This looks like an Anthropic Claude key (sk-ant-…). Switch to Anthropic Claude or check the key.'
        : 'Ten klucz wygląda na Anthropic Claude (sk-ant-…). Przełącz dostawcę na Claude lub sprawdź klucz.';
    }
    if (keyMismatch === 'mismatch_gemini') {
      return lang === 'en'
        ? 'This looks like a Google Gemini key (AIza… / AQ.…). Switch to Google Gemini or check the key.'
        : 'Ten klucz wygląda na Google Gemini (AIza… / AQ.…). Przełącz dostawcę na Gemini lub sprawdź klucz.';
    }
    if (keyMismatch === 'mismatch_openai') {
      return lang === 'en'
        ? 'This key prefix (sk-… / gsk_…) fits Local / OpenAI-compatible endpoints rather than this cloud tab.'
        : 'Prefiks (sk-… / gsk_…) pasuje raczej do zakładki Model lokalny / endpoint zgodny z OpenAI.';
    }
    if (keyMismatch === 'too_short') {
      return lang === 'en'
        ? 'Key seems unusually short — verify you copied the full secret.'
        : 'Klucz wydaje się za krótki — sprawdź, czy skopiowano całość.';
    }
    return null;
  }, [keyMismatch, lang]);

  // Saved credentials list (masked to last 4 chars)
  const savedItems = useMemo<SavedCredentialItem[]>(() => {
    void snapshotTick;
    const list: SavedCredentialItem[] = [];
    const aiKey = getLocalAIKey();
    const aiProv = getLocalAIProvider();
    const aiModel = getLocalAIModel();
    const aiUrl = getLocalAIBaseUrl();
    const remembered = isAiKeyRemembered();

    if (aiKey || (aiProv !== 'unknown' && (aiProv === 'ollama' || aiProv === 'lmstudio' || aiProv === 'custom') && aiUrl)) {
      const provMode: SegmentedMode =
        aiProv === 'claude' ? 'claude' : aiProv === 'ollama' || aiProv === 'lmstudio' || aiProv === 'custom' ? 'local' : 'gemini';
      const provConf = PROVIDERS_CONFIG[aiProv] || PROVIDERS_CONFIG.gemini;
      list.push({
        id: 'ai',
        providerLabelEn: provMode === 'local' ? `Local model (${provConf.shortNameEn})` : provConf.shortNameEn,
        providerLabelPl: provMode === 'local' ? `Model lokalny (${provConf.shortNamePl})` : provConf.shortNamePl,
        mode: provMode,
        secretValue: aiKey || aiUrl,
        maskedValue: aiKey ? maskLast4(aiKey) : aiUrl,
        modelOrDetail: aiModel || (provMode === 'local' ? aiUrl : undefined),
        storageMode: remembered ? 'device' : 'session',
      });
    }

    const ghToken = getStoredGithubToken();
    if (ghToken) {
      list.push({
        id: 'github',
        providerLabelEn: 'GitHub PAT',
        providerLabelPl: 'GitHub PAT',
        mode: 'github',
        secretValue: ghToken,
        maskedValue: maskLast4(ghToken),
        storageMode: 'device',
      });
    }

    return list;
  }, [snapshotTick]);

  const hasSavedAiKey = Boolean(getLocalAIKey());
  const showSharedKeyNotice =
    !hasSavedAiKey && Boolean(serverKeyInfo && (serverKeyInfo.gemini || serverKeyInfo.claude));

  const handlePasteClipboard = useCallback(async () => {
    const pasteKey = getPlatformShortcutInfo().format('V');
    try {
      if (!navigator.clipboard?.readText) {
        setStatusMsg({
          kind: 'info',
          text:
            lang === 'en'
              ? `Clipboard paste unavailable in this browser — paste with ${pasteKey}.`
              : `Wklejanie ze schowka niedostępne — użyj ${pasteKey}.`,
        });
        return;
      }
      const clip = (await navigator.clipboard.readText()).trim();
      if (clip) {
        setKeyInput(clip);
        setStatusMsg(null);
      }
    } catch {
      setStatusMsg({
        kind: 'info',
        text:
          lang === 'en'
            ? `Clipboard access blocked — paste directly with ${pasteKey}.`
            : `Brak dostępu do schowka — wklej skrótem ${pasteKey}.`,
      });
    }
  }, [lang]);

  const handleSaveAndVerify = useCallback(async () => {
    const trimmedKey = keyInput.trim();
    const trimmedUrl = baseUrlInput.trim();

    if (mode === 'github') {
      if (!trimmedKey) {
        setStatusMsg({
          kind: 'err',
          text: lang === 'en' ? 'Enter a GitHub token before saving.' : 'Wpisz token GitHub przed zapisaniem.',
        });
        return;
      }
      const normalized = saveStoredGithubToken(trimmedKey);
      setKeyInput(normalized);
      setSnapshotTick((t) => t + 1);
      setIsVerifying(true);
      setStatusMsg({
        kind: 'info',
        text: lang === 'en' ? 'Verifying GitHub token...' : 'Sprawdzanie tokenu GitHub...',
      });
      try {
        const res = await verifyGithubIdentity(normalized, HAS_BACKEND);
        if (res.ok && res.login && res.login.toLowerCase() !== 'tomekdot') {
          clearStoredGithubToken();
          setSnapshotTick((t) => t + 1);
          setStatusMsg({
            kind: 'err',
            text: lang === 'en'
              ? "Access denied. Only the portfolio owner ('tomekdot') can unlock private repositories."
              : "Brak dostępu. Tylko właściciel portfolio ('tomekdot') może odblokować prywatne repozytoria.",
          });
          onConfigChanged?.({ githubTokenChanged: true });
        } else if (res.ok) {
          setStatusMsg({
            kind: 'ok',
            text: lang === 'en'
              ? `GitHub connected${res.login ? ` (@${res.login})` : ''}. Syncing repositories.`
              : `Połączono z GitHub${res.login ? ` (@${res.login})` : ''}. Synchronizuję repozytoria.`,
          });
          setInitialDraftSig(currentDraftSig);
          onConfigChanged?.({ githubTokenChanged: true });
        } else {
          if (res.status === 401) {
            clearStoredGithubToken();
            setSnapshotTick((t) => t + 1);
          }
          setStatusMsg({
            kind: 'err',
            text: res.status === 401
              ? (lang === 'en' ? 'GitHub rejected this token (401).' : 'GitHub odrzucił ten token (401).')
              : (lang === 'en' ? `GitHub check returned status ${res.status || 'network error'}.` : `Błąd weryfikacji GitHub (${res.status || 'sieć'}).`),
          });
          onConfigChanged?.({ githubTokenChanged: true });
        }
      } finally {
        setIsVerifying(false);
      }
      return;
    }

    if (mode !== 'local' && !trimmedKey) {
      setStatusMsg({
        kind: 'err',
        text: lang === 'en' ? 'Enter your API key before saving.' : 'Wklej klucz API przed zapisaniem.',
      });
      return;
    }

    if (mode === 'local' && !trimmedUrl) {
      setStatusMsg({
        kind: 'err',
        text: lang === 'en' ? 'Enter a local server address.' : 'Podaj adres lokalnego serwera.',
      });
      return;
    }

    const provId: AIProviderId = activeAiProvider;
    const resolvedModel = isCustomModel
      ? customModelInput.trim() || PROVIDERS_CONFIG[provId].defaultModel
      : selectedModel === CUSTOM_MODEL_SENTINEL
        ? customModelInput.trim() || PROVIDERS_CONFIG[provId].defaultModel
        : selectedModel || PROVIDERS_CONFIG[provId].defaultModel;
    const resolvedBaseUrl = mode === 'local' ? trimmedUrl : '';

    setLocalAIKey(trimmedKey, !rememberOnDevice, resolvedModel, provId, resolvedBaseUrl);
    setSnapshotTick((t) => t + 1);
    setInitialDraftSig(currentDraftSig);
    onConfigChanged?.({ githubTokenChanged: false });

    setIsVerifying(true);
    setStatusMsg({
      kind: 'info',
      text: lang === 'en' ? 'Checking connection with provider...' : 'Sprawdzanie połączenia z dostawcą...',
    });
    try {
      const res = await validateAiKeyLive({
        apiKey: trimmedKey,
        provider: provId,
        model: resolvedModel,
        baseUrl: resolvedBaseUrl,
        siteLang: lang,
      });
      const localized = localizeQuotaCheckStatus(res, lang) || res;
      if (Array.isArray(localized?.availableModels) && localized.availableModels.length > 0) {
        setDiscoveredModels(localized.availableModels);
      }
      setStatusMsg({
        kind: localized.valid ? 'ok' : 'err',
        text:
          localized.message ||
          (localized.valid
            ? (lang === 'en' ? 'Key verified and ready.' : 'Klucz zweryfikowany i gotowy.')
            : (lang === 'en' ? 'Could not verify key.' : 'Nie udało się zweryfikować klucza.')),
        hint: !localized.valid ? localized.hint : undefined,
      });
    } finally {
      setIsVerifying(false);
    }
  }, [
    mode,
    keyInput,
    baseUrlInput,
    activeAiProvider,
    isCustomModel,
    customModelInput,
    selectedModel,
    rememberOnDevice,
    currentDraftSig,
    lang,
    onConfigChanged,
  ]);

  const handleForgetKey = useCallback(() => {
    clearLocalAIKey();
    setDiscoveredModels([]);
    if (mode !== 'github') {
      setKeyInput('');
      setRememberOnDevice(false);
    }
    setSnapshotTick((t) => t + 1);
    setStatusMsg({
      kind: 'info',
      text: lang === 'en' ? 'Key forgotten from browser memory.' : 'Klucz usunięty z pamięci przeglądarki.',
    });
    onConfigChanged?.({ githubTokenChanged: false });
  }, [mode, lang, onConfigChanged]);

  const handleDeleteSavedItem = useCallback(
    (item: SavedCredentialItem) => {
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);

      if (item.id === 'github') {
        const prevToken = getStoredGithubToken();
        clearStoredGithubToken();
        if (mode === 'github') setKeyInput('');
        setSnapshotTick((t) => t + 1);
        onConfigChanged?.({ githubTokenChanged: true });
        setUndoState({
          snapshot: {
            kind: 'github',
            key: prevToken,
            provider: 'unknown',
            model: '',
            baseUrl: '',
            remember: true,
          },
          label: lang === 'en' ? 'GitHub token removed.' : 'Usunięto token GitHub.',
        });
      } else {
        const snapshot: DeletedSnapshot = {
          kind: 'ai',
          key: getLocalAIKey(),
          provider: getLocalAIProvider(),
          model: getLocalAIModel(),
          baseUrl: getLocalAIBaseUrl(),
          remember: isAiKeyRemembered(),
        };
        clearLocalAIKey();
        setDiscoveredModels([]);
        if (mode !== 'github') {
          setKeyInput('');
          setRememberOnDevice(false);
        }
        setSnapshotTick((t) => t + 1);
        onConfigChanged?.({ githubTokenChanged: false });
        setUndoState({
          snapshot,
          label: lang === 'en' ? 'Saved AI key removed.' : 'Usunięto zapisany klucz AI.',
        });
      }

      undoTimerRef.current = window.setTimeout(() => {
        setUndoState(null);
      }, 5000);
    },
    [mode, lang, onConfigChanged]
  );

  const handleUndoDelete = useCallback(() => {
    if (!undoState) return;
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    const { snapshot } = undoState;
    if (snapshot.kind === 'github') {
      saveStoredGithubToken(snapshot.key);
      if (mode === 'github') setKeyInput(snapshot.key);
      onConfigChanged?.({ githubTokenChanged: true });
    } else {
      setLocalAIKey(
        snapshot.key,
        !snapshot.remember,
        snapshot.model,
        snapshot.provider,
        snapshot.baseUrl
      );
      if (mode !== 'github') {
        setKeyInput(snapshot.key);
        setRememberOnDevice(snapshot.remember);
      }
      onConfigChanged?.({ githubTokenChanged: false });
    }
    setUndoState(null);
    setSnapshotTick((t) => t + 1);
  }, [undoState, mode, onConfigChanged]);

  const toggleRevealItem = useCallback(
    (id: string) => {
      setRevealedIds((prev) => {
        const nextOpen = !prev[id];
        if (revealTimersRef.current[id]) {
          window.clearTimeout(revealTimersRef.current[id]);
          delete revealTimersRef.current[id];
        }
        if (nextOpen) {
          revealTimersRef.current[id] = window.setTimeout(() => {
            setRevealedIds((curr) => ({ ...curr, [id]: false }));
            delete revealTimersRef.current[id];
          }, 10_000);
        }
        return { ...prev, [id]: nextOpen };
      });
    },
    []
  );

  if (typeof document === 'undefined') return null;

  const docUrl =
    mode === 'github'
      ? 'https://github.com/settings/tokens'
      : PROVIDERS_CONFIG[activeAiProvider].docUrl;

  const keyLabel =
    mode === 'gemini'
      ? lang === 'en'
        ? 'Google Gemini API key'
        : 'Klucz API Google Gemini'
      : mode === 'claude'
        ? lang === 'en'
          ? 'Anthropic Claude API key'
          : 'Klucz API Anthropic Claude'
        : mode === 'local'
          ? lang === 'en'
            ? 'Optional API key (if server requires auth)'
            : 'Opcjonalny klucz API (jeśli serwer wymaga)'
          : lang === 'en'
            ? 'GitHub personal access token'
            : 'Osobisty token dostępu GitHub';

  const keyPlaceholder =
    mode === 'gemini'
      ? 'AIzaSy... or AQ....'
      : mode === 'claude'
        ? 'sk-ant-...'
        : mode === 'local'
          ? lang === 'en'
            ? 'Leave empty for standard Ollama / LM Studio'
            : 'Zostaw puste dla Ollama / LM Studio'
          : 'ghp_... or github_pat_...';

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={requestSafeClose}
          className="ai-key-backdrop fixed inset-0 z-[1050] bg-[var(--backdrop)] backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overscroll-contain"
        >
          <motion.div
            ref={modalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="local_env_modal_title"
            tabIndex={-1}
            style={viewportStyle}
            initial={{ opacity: 0, scale: 0.97, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 12 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => e.stopPropagation()}
            onTouchStart={(e) => {
              touchStartYRef.current = e.touches[0]?.clientY ?? null;
            }}
            onTouchEnd={(e) => {
              if (touchStartYRef.current === null) return;
              const deltaY = (e.changedTouches[0]?.clientY ?? 0) - touchStartYRef.current;
              touchStartYRef.current = null;
              const scrollTop = bodyScrollRef.current?.scrollTop ?? 0;
              if (deltaY > 72 && scrollTop <= 2) {
                requestSafeClose();
              }
            }}
            className="ai-key-sheet relative bg-theme-bg1 border border-theme-border-strong rounded-[12px] shadow-[0_24px_64px_-12px_rgba(2,6,23,0.92)] flex flex-col overflow-hidden"
          >
            {/* Mobile Sheet Drag Handle */}
            <div className="sm:hidden flex justify-center pt-2 pb-1 shrink-0" aria-hidden="true">
              <span className="w-9 h-1 rounded-full bg-[var(--border-strong)]" />
            </div>

            {/* Compact Header <= 96px */}
            <div className="px-4 sm:px-5 py-3 border-b border-theme-border bg-theme-bg2 flex items-center justify-between gap-3 shrink-0 max-h-[96px]">
              <div className="flex items-start gap-2.5 sm:gap-3 min-w-0">
                <div className="w-9 h-9 rounded-[8px] bg-theme-bg0 border border-theme-border-strong text-theme-accent flex items-center justify-center shrink-0 mt-0.5">
                  <KeyRound size={17} />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2
                      id="local_env_modal_title"
                      className="text-sm sm:text-base font-sans font-bold text-[var(--text)] leading-tight"
                    >
                      {lang === 'en' ? 'Connect your AI key' : 'Połącz swój klucz AI'}
                    </h2>
                    <span className="px-1.5 py-0.5 text-[10px] font-mono font-medium bg-theme-bg0 border border-theme-border text-[var(--text-dim)] rounded-[4px] whitespace-nowrap">
                      {lang === 'en' ? 'Local only' : 'Tylko lokalnie'}
                    </span>
                  </div>
                  <p className="text-xs font-sans text-[var(--text-dim)] mt-0.5 line-clamp-2">
                    {lang === 'en'
                      ? 'Used only in this browser to power AI summaries, chat and translation.'
                      : 'Używany wyłącznie w tej przeglądarce do podsumowań AI, czatu i tłumaczeń.'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={requestSafeClose}
                aria-label={lang === 'en' ? 'Close (Esc)' : 'Zamknij (Esc)'}
                className="w-11 h-11 sm:w-10 sm:h-10 flex items-center justify-center rounded-[6px] border border-[var(--border)] bg-[var(--bg-0)] text-[var(--text-dim)] hover:text-[#f87171] hover:border-[#f87171] transition-colors cursor-pointer shrink-0 touch-manipulation"
              >
                <X size={18} />
              </button>
            </div>

            {/* Unsaved draft prompt if dismissed via backdrop / swipe */}
            {showDiscardConfirm && (
              <div
                role="alertdialog"
                aria-label={lang === 'en' ? 'Unsaved changes' : 'Niezapisane zmiany'}
                className="px-4 sm:px-5 py-2.5 border-b border-theme-accent/40 bg-theme-bg2 flex flex-wrap items-center justify-between gap-2 text-xs font-sans shrink-0"
              >
                <span className="text-[var(--text)] font-medium">
                  {lang === 'en' ? 'Discard unsaved changes?' : 'Odrzucić niezapisane zmiany?'}
                </span>
                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={() => setShowDiscardConfirm(false)}
                    className="min-h-[36px] px-3 rounded-[6px] border border-theme-border bg-theme-bg1 text-[var(--text)] hover:border-theme-border-strong cursor-pointer"
                  >
                    {lang === 'en' ? 'Keep editing' : 'Wróć do edycji'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowDiscardConfirm(false);
                      onClose();
                    }}
                    className="min-h-[36px] px-3 rounded-[6px] border border-[#f87171]/60 bg-[#f87171]/15 text-[#f87171] hover:bg-[#f87171]/25 font-semibold cursor-pointer"
                  >
                    {lang === 'en' ? 'Discard' : 'Odrzuć'}
                  </button>
                </div>
              </div>
            )}

            {/* Scrollable Body + Bottom Overflow Fade */}
            <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
              <div
                ref={bodyScrollRef}
                onScroll={updateOverflowCue}
                className="flex-1 min-h-0 overflow-y-auto modal-scroll-safe p-4 sm:p-5 space-y-4"
              >
                {/* (a) Segmented Provider Control */}
                <div className="space-y-1.5">
                  <div className="text-xs font-sans font-semibold text-[var(--text)]">
                    {lang === 'en' ? 'Provider' : 'Dostawca'}
                  </div>
                  <div
                    role="radiogroup"
                    aria-label={lang === 'en' ? 'AI provider' : 'Dostawca AI'}
                    className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 rounded-[8px] border border-theme-border bg-theme-bg0"
                  >
                    {(
                      [
                        { id: 'gemini', en: 'Google Gemini', pl: 'Google Gemini' },
                        { id: 'claude', en: 'Anthropic Claude', pl: 'Anthropic Claude' },
                        { id: 'local', en: 'Local model', pl: 'Model lokalny' },
                        { id: 'github', en: 'GitHub', pl: 'GitHub' },
                      ] as const
                    ).map((opt) => {
                      const active = mode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => handleSelectMode(opt.id)}
                          className={`min-h-[44px] sm:min-h-[38px] px-2.5 py-1.5 rounded-[6px] text-xs font-sans font-semibold transition-colors cursor-pointer touch-manipulation truncate ${
                            active
                              ? 'bg-theme-bg2 border border-theme-accent text-theme-accent shadow-sm'
                              : 'border border-transparent text-[var(--text-dim)] hover:text-[var(--text)] hover:bg-theme-bg1'
                          }`}
                        >
                          {lang === 'en' ? opt.en : opt.pl}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Local endpoint configuration (Local model tab only) */}
                {mode === 'local' && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="local_env_base_url_input" className="text-xs font-sans font-semibold text-[var(--text)]">
                        {lang === 'en' ? 'Local server URL' : 'Adres lokalnego serwera'}
                      </label>
                      <button
                        type="button"
                        onClick={() => handleRefreshLocalModels()}
                        className="text-xs font-sans font-medium text-theme-accent hover:underline cursor-pointer inline-flex items-center gap-1"
                      >
                        <RefreshCw size={12} />
                        <span>{lang === 'en' ? 'Scan models' : 'Wykryj modele'}</span>
                      </button>
                    </div>
                    <input
                      id="local_env_base_url_input"
                      type="url"
                      value={baseUrlInput}
                      onChange={(e) => setBaseUrlInput(e.target.value)}
                      autoComplete="off"
                      spellCheck={false}
                      placeholder="http://localhost:11434/v1"
                      className="w-full h-12 sm:h-10 bg-theme-bg0 border border-theme-border focus:border-theme-accent rounded-[6px] px-3 text-[16px] sm:text-xs font-mono text-[var(--text)] placeholder:text-[var(--text-dim)]/70 focus:outline-none"
                    />
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {[
                        { label: 'Ollama · 11434', url: 'http://localhost:11434/v1', defModel: 'llama3.2' },
                        { label: 'LM Studio · 1234', url: 'http://localhost:1234/v1', defModel: 'local-model' },
                        { label: 'Custom · 8080', url: 'http://localhost:8080/v1', defModel: 'local-model' },
                      ].map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => {
                            setBaseUrlInput(preset.url);
                            setSelectedModel(preset.defModel);
                            setIsCustomModel(false);
                            setCustomModelInput('');
                          }}
                          className={`min-h-[34px] px-2.5 rounded-[5px] border text-xs font-mono cursor-pointer transition-colors ${
                            baseUrlInput.trim() === preset.url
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

                {/* (b) Single Key Input + Label + Get a key + Show/Hide + Paste */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="local_env_value_input" className="text-xs font-sans font-semibold text-[var(--text)]">
                      {keyLabel}
                    </label>
                    <a
                      href={docUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-sans font-medium text-theme-accent hover:underline shrink-0"
                    >
                      {lang === 'en' ? 'Get a key ↗' : 'Pobierz klucz ↗'}
                    </a>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <div className="relative flex-1 min-w-0">
                      <input
                        id="local_env_value_input"
                        type={showKeySecret ? 'text' : 'password'}
                        value={keyInput}
                        onChange={(e) => {
                          setKeyInput(e.target.value);
                          setStatusMsg(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleSaveAndVerify();
                          }
                        }}
                        autoComplete="off"
                        spellCheck={false}
                        placeholder={keyPlaceholder}
                        className="w-full h-12 sm:h-10 bg-theme-bg0 border border-theme-border focus:border-theme-accent rounded-[6px] pl-3 pr-11 text-[16px] sm:text-xs font-mono text-[var(--text)] placeholder:text-[var(--text-dim)]/70 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowKeySecret((s) => !s)}
                        aria-label={
                          showKeySecret
                            ? (lang === 'en' ? 'Hide key' : 'Ukryj klucz')
                            : (lang === 'en' ? 'Show key' : 'Pokaż klucz')
                        }
                        className="absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center rounded-[5px] text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer touch-manipulation"
                      >
                        {showKeySecret ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={handlePasteClipboard}
                      aria-label={lang === 'en' ? 'Paste from clipboard' : 'Wklej ze schowka'}
                      className="h-12 sm:h-10 px-3 rounded-[6px] border border-theme-border hover:border-theme-accent bg-theme-bg0 text-xs font-sans font-medium text-[var(--text)] inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors touch-manipulation"
                    >
                      <ClipboardPaste size={15} />
                      <span className="hidden min-[380px]:inline">{lang === 'en' ? 'Paste' : 'Wklej'}</span>
                    </button>
                  </div>

                  {mismatchMessage && (
                    <p className="text-xs font-sans text-amber-300 flex items-start gap-1.5 pt-0.5">
                      <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                      <span>{mismatchMessage}</span>
                    </p>
                  )}
                </div>

                {/* (c) Model Selector */}
                {mode !== 'github' && (
                  <div className="space-y-1.5">
                    <label htmlFor="local_env_model_select" className="text-xs font-sans font-semibold text-[var(--text)] block">
                      {lang === 'en' ? 'Model' : 'Model'}
                    </label>
                    <div className="relative">
                      <select
                        id="local_env_model_select"
                        value={isCustomModel ? CUSTOM_MODEL_SENTINEL : selectedModel}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val === CUSTOM_MODEL_SENTINEL) {
                            setIsCustomModel(true);
                          } else {
                            setIsCustomModel(false);
                            setSelectedModel(val);
                            setCustomModelInput('');
                          }
                        }}
                        className="w-full h-11 sm:h-10 bg-theme-bg0 border border-theme-border focus:border-theme-accent rounded-[6px] pl-3 pr-9 text-sm sm:text-xs font-mono text-[var(--text)] appearance-none focus:outline-none cursor-pointer"
                      >
                        {modelOptions.map((m) => (
                          <option key={m.id} value={m.id} className="bg-theme-bg1 text-[var(--text)]">
                            {lang === 'en' ? m.labelEn : m.labelPl}
                          </option>
                        ))}
                        <option value={CUSTOM_MODEL_SENTINEL} className="bg-theme-bg1 text-[var(--text)]">
                          {lang === 'en' ? 'Custom model ID...' : 'Własne ID modelu...'}
                        </option>
                      </select>
                      <ChevronDown
                        size={15}
                        className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-[var(--text-dim)]"
                      />
                    </div>

                    {isCustomModel && (
                      <input
                        type="text"
                        value={customModelInput}
                        onChange={(e) => setCustomModelInput(e.target.value)}
                        autoComplete="off"
                        spellCheck={false}
                        placeholder={PROVIDERS_CONFIG[activeAiProvider].defaultModel}
                        aria-label={lang === 'en' ? 'Custom model ID' : 'Własne ID modelu'}
                        className="w-full h-11 sm:h-10 bg-theme-bg0 border border-theme-border focus:border-theme-accent rounded-[6px] px-3 text-[16px] sm:text-xs font-mono text-[var(--text)] placeholder:text-[var(--text-dim)]/70 focus:outline-none"
                      />
                    )}
                  </div>
                )}

                {/* Remember on this device (OFF by default) + Forget key */}
                {mode !== 'github' && (
                  <div className="rounded-[8px] border border-theme-border bg-theme-bg0/70 px-3 py-2 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 min-h-[40px]">
                      <label className="inline-flex items-center gap-2.5 text-xs sm:text-[13px] font-sans text-[var(--text)] cursor-pointer select-none min-h-[40px]">
                        <input
                          type="checkbox"
                          checked={rememberOnDevice}
                          onChange={(e) => setRememberOnDevice(e.target.checked)}
                          className="accent-theme-accent w-4 h-4 cursor-pointer"
                        />
                        <span>{lang === 'en' ? 'Remember on this device' : 'Zapamiętaj na tym urządzeniu'}</span>
                      </label>

                      {hasSavedAiKey && (
                        <button
                          type="button"
                          onClick={handleForgetKey}
                          className="text-xs font-sans font-medium text-[var(--text-dim)] hover:text-[#f87171] cursor-pointer underline"
                        >
                          {lang === 'en' ? 'Forget key' : 'Zapomnij klucz'}
                        </button>
                      )}
                    </div>

                    {rememberOnDevice ? (
                      <p className="text-xs font-sans text-[var(--text-dim)] leading-snug">
                        {lang === 'en'
                          ? 'Saved in browser storage on this device; installed browser extensions can read it.'
                          : 'Zapisane w pamięci przeglądarki na tym urządzeniu; zainstalowane rozszerzenia mogą mieć do niego dostęp.'}
                      </p>
                    ) : (
                      <p className="text-xs font-sans text-[var(--text-dim)] leading-snug">
                        {lang === 'en'
                          ? 'Kept in session memory only and cleared when you close or reload this tab.'
                          : 'Trzymane wyłącznie w pamięci tej sesji i czyszczone po zamknięciu lub odświeżeniu karty.'}
                      </p>
                    )}
                  </div>
                )}

                {/* Live status message */}
                {statusMsg && (
                  <div
                    role="status"
                    className={`p-3 rounded-[8px] border font-sans text-xs flex items-start gap-2.5 ${
                      statusMsg.kind === 'ok'
                        ? 'bg-emerald-950/30 border-emerald-700/60 text-emerald-300'
                        : statusMsg.kind === 'err'
                          ? 'bg-red-950/35 border-red-800/70 text-red-200'
                          : 'bg-theme-bg2 border-theme-border-strong text-[var(--text)]'
                    }`}
                  >
                    {statusMsg.kind === 'ok' ? (
                      <CheckCircle2 size={15} className="shrink-0 mt-0.5 text-emerald-400" />
                    ) : statusMsg.kind === 'err' ? (
                      <AlertTriangle size={15} className="shrink-0 mt-0.5 text-red-400" />
                    ) : (
                      <Info size={15} className="shrink-0 mt-0.5 text-theme-accent" />
                    )}
                    <div className="min-w-0 space-y-1.5">
                      <div className="font-medium break-words leading-relaxed">{statusMsg.text}</div>
                      {statusMsg.hint && (
                        <div className="text-[11px] text-[var(--text)]/90 border-t border-white/10 pt-1.5">
                          <InlineRichText text={statusMsg.hint} />
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Conditional Shared-Key Notice */}
                {showSharedKeyNotice && (
                  <div className="px-3 py-2 rounded-[8px] border border-theme-border bg-theme-bg2/60 text-xs font-sans text-[var(--text-dim)]">
                    {lang === 'en'
                      ? 'No key saved: a shared key with strict limits is used.'
                      : 'Nie zapisano klucza: używany jest klucz współdzielony ze ścisłymi limitami.'}
                  </div>
                )}

                {/* 5-second Undo Banner */}
                {undoState && (
                  <div
                    role="status"
                    className="px-3 py-2 rounded-[8px] border border-theme-accent/50 bg-theme-bg2 flex items-center justify-between gap-2 text-xs font-sans text-[var(--text)]"
                  >
                    <span>{undoState.label}</span>
                    <button
                      type="button"
                      onClick={handleUndoDelete}
                      className="min-h-[32px] px-2.5 rounded-[5px] border border-theme-accent/60 bg-theme-bg0 text-theme-accent hover:bg-theme-bg3 font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <RotateCcw size={12} />
                      <span>{lang === 'en' ? 'Undo' : 'Cofnij'}</span>
                    </button>
                  </div>
                )}

                {/* Saved on this device (compact <= 2 lines, last 4 chars masked, 10s reveal auto-hide) */}
                {savedItems.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-sans font-semibold text-[var(--text)]">
                      {lang === 'en' ? 'Saved on this device' : 'Zapisane w tej przeglądarce'}
                    </h3>
                    <div className="rounded-[8px] border border-theme-border divide-y divide-theme-border bg-theme-bg0/70 overflow-hidden">
                      {savedItems.map((item) => {
                        const revealed = Boolean(revealedIds[item.id]);
                        return (
                          <div
                            key={item.id}
                            className="px-3 py-2.5 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex items-center gap-2 min-w-0">
                                <button
                                  type="button"
                                  onClick={() => handleSelectMode(item.mode)}
                                  className="font-sans font-semibold text-[var(--text)] hover:text-theme-accent cursor-pointer truncate"
                                >
                                  {lang === 'en' ? item.providerLabelEn : item.providerLabelPl}
                                </button>
                                <span className="px-1.5 py-0.5 rounded-[4px] border border-theme-border bg-theme-bg2 text-[11px] font-sans text-[var(--text-dim)] inline-flex items-center gap-1 shrink-0">
                                  {item.storageMode === 'session' ? (
                                    <>
                                      <Lock size={10} />
                                      <span>{lang === 'en' ? 'This session only' : 'Ta sesja'}</span>
                                    </>
                                  ) : (
                                    <>
                                      <HardDrive size={10} />
                                      <span>{lang === 'en' ? 'This device' : 'To urządzenie'}</span>
                                    </>
                                  )}
                                </span>
                              </div>
                              <div className="font-mono text-xs text-[var(--text-dim)] truncate">
                                <span className="text-[var(--text)] select-all">
                                  {revealed ? item.secretValue : item.maskedValue}
                                </span>
                                {item.modelOrDetail && (
                                  <span className="ml-2 text-[var(--text-dim)]">· {item.modelOrDetail}</span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => toggleRevealItem(item.id)}
                                aria-label={
                                  revealed
                                    ? (lang === 'en' ? 'Hide key' : 'Ukryj klucz')
                                    : (lang === 'en' ? 'Reveal key for 10 seconds' : 'Pokaż klucz na 10 sekund')
                                }
                                className="w-9 h-9 sm:w-8 sm:h-8 flex items-center justify-center rounded-[5px] border border-theme-border bg-theme-bg2 text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer"
                              >
                                {revealed ? <EyeOff size={14} /> : <Eye size={14} />}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteSavedItem(item)}
                                aria-label={lang === 'en' ? 'Delete saved key' : 'Usuń zapisany klucz'}
                                className="w-9 h-9 sm:w-8 sm:h-8 flex items-center justify-center rounded-[5px] border border-theme-border bg-theme-bg2 text-[var(--text-dim)] hover:text-[#f87171] hover:border-[#f87171]/60 cursor-pointer"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Collapsed Privacy Disclosure (3 concise factual bullets) */}
                <details className="rounded-[8px] border border-theme-border bg-theme-bg0/50">
                  <summary className="px-3 py-2.5 text-xs font-sans font-medium text-[var(--text)] cursor-pointer select-none flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5">
                      <Shield size={14} className="text-[var(--text-dim)] shrink-0" />
                      <span>{lang === 'en' ? 'How your key is handled' : 'Jak przetwarzany jest Twój klucz'}</span>
                    </span>
                    <ChevronDown size={14} className="text-[var(--text-dim)] shrink-0" />
                  </summary>
                  <ul className="px-3 pb-3 pt-1.5 border-t border-theme-border space-y-1.5 text-xs font-sans text-[var(--text-dim)] leading-relaxed list-disc pl-7">
                    <li>
                      {lang === 'en'
                        ? 'Keys stay in volatile tab memory by default and disappear when you close or reload the page.'
                        : 'Domyślnie klucz pozostaje w pamięci karty i znika po jej zamknięciu lub odświeżeniu.'}
                    </li>
                    <li>
                      {lang === 'en'
                        ? 'Checking "Remember on this device" stores the key in browser localStorage on this machine.'
                        : 'Zaznaczenie „Zapamiętaj na tym urządzeniu” zapisuje klucz w localStorage na tym komputerze.'}
                    </li>
                    <li>
                      {lang === 'en'
                        ? 'Requests pass your key only in the active request header; it is never saved in the database or logs.'
                        : 'Zapytania przesyłają klucz wyłącznie w nagłówku bieżącego wywołania; nie trafia do bazy ani logów.'}
                    </li>
                  </ul>
                </details>
              </div>

              {hasBottomOverflow && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-6 bg-gradient-to-t from-[var(--bg-1)] to-transparent"
                />
              )}
            </div>

            {/* Sticky Bottom Footer (1 primary Save and verify + Cancel) */}
            <div className="shrink-0 px-4 sm:px-5 py-3 border-t border-theme-border bg-theme-bg2 flex items-center justify-end gap-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))]">
              <button
                type="button"
                onClick={requestSafeClose}
                className="min-h-[44px] sm:min-h-[38px] px-4 rounded-[6px] border border-theme-border bg-theme-bg1 hover:bg-theme-bg3 text-xs font-sans font-semibold text-[var(--text)] transition-colors cursor-pointer touch-manipulation"
              >
                {lang === 'en' ? 'Cancel' : 'Anuluj'}
              </button>
              <button
                type="button"
                disabled={isVerifying}
                onClick={handleSaveAndVerify}
                className="min-h-[44px] sm:min-h-[38px] px-4 rounded-[6px] bg-theme-accent text-[#041428] hover:brightness-110 text-xs font-sans font-bold transition-all cursor-pointer disabled:opacity-55 inline-flex items-center justify-center gap-1.5 touch-manipulation"
              >
                {isVerifying && <RefreshCw size={13} className="animate-spin" />}
                <span>
                  {isVerifying
                    ? (lang === 'en' ? 'Verifying...' : 'Sprawdzam...')
                    : (lang === 'en' ? 'Save and verify' : 'Zapisz i zweryfikuj')}
                </span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
