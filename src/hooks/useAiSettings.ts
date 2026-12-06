/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useMemo, useEffect, useCallback } from 'react';
import {
  getLocalAIKey,
  getLocalAIModel,
  getLocalAIBaseUrl,
  getLocalAIProvider,
  setLocalAIKey,
  clearLocalAIKey,
  detectAIProvider,
  isAiKeyRemembered,
  getSessionTokenLimit,
  setSessionTokenLimit,
  getMaxOutputTokens,
  setMaxOutputTokens,
  getSessionTokensUsed,
  resetSessionTokensUsed,
  getSavedQuotaStatus,
  setSavedQuotaStatus,
  QuotaCheckStatus,
  PROVIDERS_CONFIG,
  AIProviderId,
  AIProviderInfo,
} from '../lib/apiKeyStorage';
import { validateAiKeyLive, localizeQuotaCheckStatus, HAS_BACKEND } from '../lib/clientAi';

export interface UseAiSettingsReturn {
  selectedProviderId: AIProviderId;
  setSelectedProviderId: (id: AIProviderId) => void;
  effectiveProviderInfo: AIProviderInfo;
  localApiKey: string;
  apiKeyInput: string;
  setApiKeyInput: (val: string) => void;
  customBaseUrl: string;
  setCustomBaseUrl: (val: string) => void;
  selectedModel: string;
  setSelectedModel: (val: string) => void;
  customModelInput: string;
  setCustomModelInput: (val: string) => void;
  isCustomModelMode: boolean;
  setIsCustomModelMode: (val: boolean) => void;
  rememberOnDevice: boolean;
  setRememberOnDevice: (val: boolean) => void;
  keyStatusFeedback: string | null;
  serverHasKey: boolean;
  serverHasAnthropicKey: boolean;
  quotaCheckStatus: QuotaCheckStatus | null;
  setQuotaCheckStatus: React.Dispatch<React.SetStateAction<QuotaCheckStatus | null>>;
  discoveredModels: string[];
  isCheckingKey: boolean;
  sessionTokenLimitInput: string;
  setSessionTokenLimitInput: (val: string) => void;
  maxOutputTokensInput: string;
  setMaxOutputTokensInput: (val: string) => void;
  tokensUsedSession: number;
  refreshTokensUsed: () => void;
  handleResetTokensUsed: () => void;
  handleCheckApiKeyQuota: (
    overrideKey?: string,
    overrideProv?: AIProviderId,
    overrideModel?: string,
    overrideUrl?: string
  ) => Promise<QuotaCheckStatus | null>;
  handleSaveApiKey: () => Promise<void>;
  handleClearApiKey: () => void;
  currentModelId: string;
  modelDisplayName: string;
  compactModelDisplayName: string;
  isConnected: boolean;
  isLocalEngine: boolean;
  activeKey: string;
  activeProvider: AIProviderId;
  activeModelToUse: string;
  activeBaseUrl: string;
  hasStoredOrDraftConfig: boolean;
}

export function useAiSettings(
  isOpen: boolean,
  lang: 'en' | 'pl',
  syncKey?: string
): UseAiSettingsReturn {
  const [localApiKey, setLocalApiKeyState] = useState<string>(() => getLocalAIKey());
  const [selectedProviderId, setSelectedProviderId] = useState<AIProviderId>('unknown');
  const [apiKeyInput, setApiKeyInput] = useState<string>('');
  const [customBaseUrl, setCustomBaseUrl] = useState<string>('');
  const [selectedModel, setSelectedModel] = useState<string>('');
  const [customModelInput, setCustomModelInput] = useState<string>('');
  const [isCustomModelMode, setIsCustomModelMode] = useState<boolean>(false);
  const [rememberOnDevice, setRememberOnDevice] = useState<boolean>(() => isAiKeyRemembered());
  const [keyStatusFeedback, setKeyStatusFeedback] = useState<string | null>(null);
  const [serverHasKey, setServerHasKey] = useState<boolean>(false);
  const [serverHasAnthropicKey, setServerHasAnthropicKey] = useState<boolean>(false);
  const [quotaCheckStatus, setQuotaCheckStatus] = useState<QuotaCheckStatus | null>(() => getSavedQuotaStatus());
  const [discoveredModels, setDiscoveredModels] = useState<string[]>(() => getSavedQuotaStatus()?.availableModels || []);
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

  const savedProvider: AIProviderInfo = useMemo(() => {
    const pId = getLocalAIProvider();
    if (pId && pId !== 'unknown' && PROVIDERS_CONFIG[pId]) return PROVIDERS_CONFIG[pId];
    const detected = detectAIProvider(localApiKey);
    return detected.id === 'unknown' ? PROVIDERS_CONFIG.gemini : detected;
  }, [localApiKey]);

  const effectiveProviderInfo: AIProviderInfo = useMemo(() => {
    if (selectedProviderId !== 'unknown' && PROVIDERS_CONFIG[selectedProviderId]) {
      return PROVIDERS_CONFIG[selectedProviderId];
    }
    if (apiKeyInput.trim()) {
      const detected = detectAIProvider(apiKeyInput);
      if (detected.id !== 'unknown') return detected;
    }
    return savedProvider;
  }, [selectedProviderId, apiKeyInput, savedProvider]);

  useEffect(() => {
    if (!isOpen) return;
    const storedKey = getLocalAIKey();
    const storedModel = getLocalAIModel();
    const storedBaseUrl = getLocalAIBaseUrl();
    const storedProvider = getLocalAIProvider();
    const resolvedProvId =
      storedProvider && PROVIDERS_CONFIG[storedProvider] && storedProvider !== 'unknown'
        ? storedProvider
        : storedKey
          ? detectAIProvider(storedKey).id
          : 'unknown';
    const provConf = PROVIDERS_CONFIG[resolvedProvId] || PROVIDERS_CONFIG.gemini;
    const isKnownModel = storedModel ? provConf.availableModels.some((m) => m.id === storedModel) : false;

    setLocalApiKeyState(storedKey || '');
    setApiKeyInput(storedKey || '');
    setCustomBaseUrl(storedBaseUrl || '');
    setSelectedProviderId(resolvedProvId);
    setSelectedModel(storedModel || '');
    setIsCustomModelMode(Boolean(storedModel && !isKnownModel));
    setCustomModelInput(storedModel && !isKnownModel ? storedModel : '');
    setRememberOnDevice(isAiKeyRemembered());
    setTokensUsedSession(getSessionTokensUsed());
    setQuotaCheckStatus(getSavedQuotaStatus());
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
        .then((r) => r.json())
        .then((d) => {
          setServerHasKey(Boolean(d.hasServerKey));
          setServerHasAnthropicKey(Boolean(d.hasAnthropicServerKey));
        })
        .catch(() => {});
    }
  }, [isOpen, syncKey]);

  const refreshTokensUsed = useCallback(() => {
    setTokensUsedSession(getSessionTokensUsed());
  }, []);

  const handleResetTokensUsed = useCallback(() => {
    resetSessionTokensUsed();
    setTokensUsedSession(0);
  }, []);

  const currentModelId = useMemo(() => {
    if (isCustomModelMode && customModelInput.trim()) {
      return customModelInput.trim();
    }
    return selectedModel || getLocalAIModel() || effectiveProviderInfo.defaultModel;
  }, [isCustomModelMode, customModelInput, selectedModel, effectiveProviderInfo.defaultModel]);

  const modelDisplayName = useMemo(() => {
    const activeModelMeta = effectiveProviderInfo.availableModels.find((m) => m.id === currentModelId);
    if (activeModelMeta) {
      return lang === 'en'
        ? activeModelMeta.nameEn || activeModelMeta.labelEn
        : activeModelMeta.namePl || activeModelMeta.labelPl;
    }
    return currentModelId;
  }, [effectiveProviderInfo.availableModels, currentModelId, lang]);

  const compactModelDisplayName = useMemo(() => {
    const stripped = modelDisplayName
      .replace(/^Gemini\s+/i, '')
      .replace(/^Claude\s+/i, '')
      .trim();
    return stripped || modelDisplayName;
  }, [modelDisplayName]);

  const isLocalEngine = effectiveProviderInfo.requiresKey === false;
  const activeKey = localApiKey || apiKeyInput.trim();
  const activeProvider: AIProviderId =
    selectedProviderId !== 'unknown'
      ? selectedProviderId
      : getLocalAIProvider() !== 'unknown'
        ? getLocalAIProvider()
        : effectiveProviderInfo.id;
  const activeModelToUse = currentModelId;
  const activeBaseUrl = customBaseUrl.trim() || getLocalAIBaseUrl() || effectiveProviderInfo.defaultBaseUrl || '';
  const hasProviderServerKey =
    activeProvider === 'claude' ? serverHasAnthropicKey : isLocalEngine ? false : serverHasKey;
  const isConnected = isLocalEngine || Boolean(activeKey || hasProviderServerKey);

  const hasStoredOrDraftConfig = Boolean(
    localApiKey ||
      apiKeyInput.trim() ||
      customBaseUrl ||
      selectedModel ||
      customModelInput ||
      selectedProviderId !== 'unknown'
  );

  const handleCheckApiKeyQuota = useCallback(
    async (
      overrideKey?: string,
      overrideProv?: AIProviderId,
      overrideModel?: string,
      overrideUrl?: string
    ): Promise<QuotaCheckStatus | null> => {
      setIsCheckingKey(true);
      try {
        const keyToCheck = overrideKey !== undefined ? overrideKey.trim() : apiKeyInput.trim() || getLocalAIKey();
        const provToCheck =
          overrideProv || (selectedProviderId !== 'unknown' ? selectedProviderId : detectAIProvider(keyToCheck).id);
        const modelToCheck =
          overrideModel ||
          (isCustomModelMode && customModelInput.trim()
            ? customModelInput.trim()
            : selectedModel || effectiveProviderInfo.defaultModel);
        const urlToCheck = overrideUrl !== undefined ? overrideUrl : customBaseUrl.trim();

        const result = await validateAiKeyLive({
          apiKey: keyToCheck,
          provider: provToCheck,
          model: modelToCheck,
          baseUrl: urlToCheck,
          siteLang: lang,
        });
        const localized = localizeQuotaCheckStatus(result, lang) || result;
        setQuotaCheckStatus(localized);
        if (Array.isArray(localized?.availableModels) && localized.availableModels.length > 0) {
          setDiscoveredModels(localized.availableModels);
        }
        return localized;
      } finally {
        setIsCheckingKey(false);
      }
    },
    [apiKeyInput, selectedProviderId, isCustomModelMode, customModelInput, selectedModel, effectiveProviderInfo.defaultModel, customBaseUrl, lang]
  );

  const handleSaveApiKey = useCallback(async () => {
    const trimmedKey = apiKeyInput.trim();
    let targetProviderId: AIProviderId = selectedProviderId;

    if (targetProviderId === 'unknown' || !targetProviderId) {
      if (trimmedKey) {
        targetProviderId = detectAIProvider(trimmedKey).id;
        if (targetProviderId === 'unknown') targetProviderId = 'gemini';
      } else {
        targetProviderId = 'gemini';
      }
    } else if (trimmedKey) {
      const keyDetected = detectAIProvider(trimmedKey).id;
      if (keyDetected === 'claude' && targetProviderId === 'gemini') {
        targetProviderId = 'claude';
      } else if (keyDetected === 'gemini' && targetProviderId === 'claude') {
        targetProviderId = 'gemini';
      }
    }

    const parsedLimit = sessionTokenLimitInput.trim() ? Number(sessionTokenLimitInput.trim()) : null;
    setSessionTokenLimit(parsedLimit && parsedLimit > 0 ? parsedLimit : null);
    const parsedMaxOut = maxOutputTokensInput.trim() ? Number(maxOutputTokensInput.trim()) : null;
    setMaxOutputTokens(parsedMaxOut && parsedMaxOut > 0 ? parsedMaxOut : null);

    const provInfo = PROVIDERS_CONFIG[targetProviderId] || PROVIDERS_CONFIG.gemini;
    const isSelectedValidForProv =
      selectedModel &&
      (provInfo.id === 'custom' ||
        provInfo.availableModels.some((m) => m.id === selectedModel));
    const finalModel =
      isCustomModelMode && customModelInput.trim()
        ? customModelInput.trim()
        : (isSelectedValidForProv ? selectedModel : '') || provInfo.defaultModel;

    const finalBaseUrl = customBaseUrl.trim() || provInfo.defaultBaseUrl || '';

    setLocalAIKey(trimmedKey, !rememberOnDevice, finalModel, targetProviderId, finalBaseUrl);
    setLocalApiKeyState(trimmedKey);
    setSelectedProviderId(targetProviderId);
    setSelectedModel(finalModel);

    setKeyStatusFeedback(
      lang === 'en'
        ? `Saved ${provInfo.shortNameEn} (${finalModel}). Checking connection...`
        : `Zapisano ${provInfo.shortNamePl} (${finalModel}). Sprawdzam połączenie...`
    );

    const check = await handleCheckApiKeyQuota(trimmedKey, targetProviderId, finalModel, finalBaseUrl);
    if (check?.valid) {
      setKeyStatusFeedback(check.message || (lang === 'en' ? 'Connection verified.' : 'Połączenie aktywne.'));
    } else if (check) {
      setKeyStatusFeedback(check.message || (lang === 'en' ? 'Could not verify key.' : 'Nie udało się zweryfikować klucza.'));
    }

    setTimeout(() => {
      setKeyStatusFeedback(null);
    }, 4500);
  }, [
    apiKeyInput,
    selectedProviderId,
    sessionTokenLimitInput,
    maxOutputTokensInput,
    isCustomModelMode,
    customModelInput,
    selectedModel,
    customBaseUrl,
    rememberOnDevice,
    lang,
    handleCheckApiKeyQuota,
  ]);

  const handleClearApiKey = useCallback(() => {
    clearLocalAIKey();
    setLocalApiKeyState('');
    setApiKeyInput('');
    setCustomBaseUrl('');
    setSelectedModel('');
    setCustomModelInput('');
    setSelectedProviderId('unknown');
    setIsCustomModelMode(false);
    setRememberOnDevice(false);
    setQuotaCheckStatus(null);
    setDiscoveredModels([]);
    setSavedQuotaStatus(null);
    setKeyStatusFeedback(
      lang === 'en' ? 'Key forgotten. Using offline mode.' : 'Klucz wymazany. Aktywny tryb offline.'
    );
    setTimeout(() => setKeyStatusFeedback(null), 2400);
  }, [lang]);

  return {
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
    serverHasKey,
    serverHasAnthropicKey,
    quotaCheckStatus,
    setQuotaCheckStatus,
    discoveredModels,
    isCheckingKey,
    sessionTokenLimitInput,
    setSessionTokenLimitInput,
    maxOutputTokensInput,
    setMaxOutputTokensInput,
    tokensUsedSession,
    refreshTokensUsed,
    handleResetTokensUsed,
    handleCheckApiKeyQuota,
    handleSaveApiKey,
    handleClearApiKey,
    currentModelId,
    modelDisplayName,
    compactModelDisplayName,
    isConnected,
    isLocalEngine,
    activeKey,
    activeProvider,
    activeModelToUse,
    activeBaseUrl,
    hasStoredOrDraftConfig,
  };
}
