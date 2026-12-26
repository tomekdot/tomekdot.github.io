// ai-models.ts
// Model catalogue + routing for Gemini and Claude.
// Verified against Google / Anthropic docs and pricing pages on 2026-12-04.
// Prices change often: they are only used for UI labels (see PRICING_AS_OF).

import modelsSnapshot from './models.snapshot.json';

export const PRICING_AS_OF = modelsSnapshot.updatedAt || '2026-12-04';

export const GEMINI_DEFAULT_MODEL = modelsSnapshot.gemini.default || 'gemini-3.1-flash-lite'; // GA, free tier, cheapest 3.x
export const GEMINI_PRO_MODEL = modelsSnapshot.gemini.models.includes('gemini-4-neon')
  ? 'gemini-4-neon'
  : modelsSnapshot.gemini.models[modelsSnapshot.gemini.models.length - 1] || GEMINI_DEFAULT_MODEL;
export const DECISIONS_MODEL = 'gemini-decision-1'; // Decisions API (v1beta, needs SDK >= 3.2)
export const CLAUDE_DEFAULT_MODEL = modelsSnapshot.claude.default || 'claude-haiku-5-5';

/** Models suggested in "model not found" hints. */
export const GEMINI_HINT_MODELS = [
  GEMINI_DEFAULT_MODEL,
  modelsSnapshot.gemini.models.find((id) => id !== GEMINI_DEFAULT_MODEL) || GEMINI_DEFAULT_MODEL,
] as const;

// ---------------------------------------------------------------------------
// Catalogue (used by /api/models/list and by the UI model picker)
// ---------------------------------------------------------------------------

export interface ModelInfo {
  id: string;
  provider: 'gemini' | 'claude';
  name: string;
  /** USD per 1M tokens (standard tier) */
  inPer1M: number;
  outPer1M: number;
  freeTier?: boolean;
  default?: boolean;
  note?: string;
}

const CURATED_MODEL_META: Record<string, Omit<ModelInfo, 'id' | 'provider' | 'default'>> = {
  // --- Gemini -------------------------------------------------------------
  'gemini-3.1-flash-lite': { name: 'Gemini 3.1 Flash-Lite', inPer1M: 0.25, outPer1M: 1.5, freeTier: true },
  'gemini-3.5-flash-lite': { name: 'Gemini 3.5 Flash-Lite', inPer1M: 0.3, outPer1M: 2.5, freeTier: true },
  'gemini-3.8-flash': { name: 'Gemini 3.8 Flash', inPer1M: 0.75, outPer1M: 3.75, freeTier: true, note: 'Price doubles on 1 Jan 2027' },
  'gemini-4-hydrogen': { name: 'Gemini 4 Hydrogen', inPer1M: 1.5, outPer1M: 7.5, freeTier: true },
  'gemini-4-neon': { name: 'Gemini 4 Neon', inPer1M: 3, outPer1M: 15 },
  'gemini-4-argon': { name: 'Gemini 4 Argon', inPer1M: 4, outPer1M: 20, note: 'Reported to be routed to gemini-4-carbon from 15 Dec 2026' },
  'gemini-4-carbon': { name: 'Gemini 4 Carbon', inPer1M: 4, outPer1M: 20 },
  // --- Claude (Anthropic, user supplies an sk-ant-... key) ----------------
  'claude-haiku-5-5': { name: 'Claude Haiku 5.5', inPer1M: 0.1, outPer1M: 0.5, note: '$0.50/$2.50 for prompts over 100K tokens' },
  'claude-sonnet-5-5': { name: 'Claude Sonnet 5.5', inPer1M: 2, outPer1M: 10 },
  'claude-sonnet-5-6': { name: 'Claude Sonnet 5.6', inPer1M: 2, outPer1M: 10, note: 'Latest balanced Sonnet (1M context)' },
  'claude-opus-5-5': { name: 'Claude Opus 5.5', inPer1M: 4, outPer1M: 20 },
  'claude-opus-5-6': { name: 'Claude Opus 5.6', inPer1M: 4, outPer1M: 20, note: 'Latest flagship Opus (1M context)' },
  'claude-fable-5-2': { name: 'Claude Fable 5.2', inPer1M: 8, outPer1M: 40 },
};

function humanizeModelId(id: string): string {
  const parts = id.split('-');
  if (parts[0] === 'claude' && parts.length >= 4 && /^\d+$/.test(parts[2]) && /^\d+$/.test(parts[3])) {
    const family = parts[1].charAt(0).toUpperCase() + parts[1].slice(1);
    return `Claude ${family} ${parts[2]}.${parts[3]}`;
  }
  return parts
    .map((p) => (p.toLowerCase() === 'flash' || p.toLowerCase() === 'lite' ? p.charAt(0).toUpperCase() + p.slice(1) : p.charAt(0).toUpperCase() + p.slice(1)))
    .join(' ')
    .replace('Flash Lite', 'Flash-Lite');
}

function buildProviderCatalog(provider: 'gemini' | 'claude', ids: string[], defaultId: string): ModelInfo[] {
  return ids.map((id) => {
    const curated = CURATED_MODEL_META[id];
    if (curated) {
      return { id, provider, ...curated, ...(id === defaultId ? { default: true } : {}) };
    }
    return {
      id,
      provider,
      name: humanizeModelId(id),
      inPer1M: 0,
      outPer1M: 0,
      ...(id === defaultId ? { default: true } : {}),
      note: 'Auto-synced model (check provider pricing)',
    };
  });
}

export const MODEL_CATALOG: ModelInfo[] = [
  ...buildProviderCatalog('gemini', modelsSnapshot.gemini.models, GEMINI_DEFAULT_MODEL),
  ...buildProviderCatalog('claude', modelsSnapshot.claude.models, CLAUDE_DEFAULT_MODEL),
];

const usd = (n: number) => `$${n.toFixed(2)}`;

export function modelLabel(m: ModelInfo): string {
  const hasKnownPrice = m.inPer1M > 0 || m.outPer1M > 0;
  const bits = [
    m.default ? 'Default' : '',
    m.freeTier ? 'Free tier' : hasKnownPrice ? (m.provider === 'gemini' ? 'Paid' : '') : 'New • Auto-sync',
    hasKnownPrice ? `${usd(m.inPer1M)}/${usd(m.outPer1M)}` : '',
  ]
    .filter(Boolean)
    .join(' • ');
  return `${m.name} (${bits})`;
}

export function catalogForApi() {
  const map = (m: ModelInfo) => ({
    id: m.id,
    name: modelLabel(m),
    default: Boolean(m.default),
    category: m.provider,
    freeTier: Boolean(m.freeTier),
    inPer1M: m.inPer1M,
    outPer1M: m.outPer1M,
    note: m.note,
  });
  return {
    pricingAsOf: PRICING_AS_OF,
    geminiModels: MODEL_CATALOG.filter((m) => m.provider === 'gemini').map(map),
    claudeModels: MODEL_CATALOG.filter((m) => m.provider === 'claude').map(map),
  };
}

// ---------------------------------------------------------------------------
// Gemini model normalisation, fallback chains, timeouts & error ranking
// ---------------------------------------------------------------------------

/** Legacy / preview / retired model aliases mapped to active GA Gemini targets. */
export const GEMINI_ALIASES: Record<string, string> = {
  'gemini-2.5-flash': 'gemini-3.5-flash-lite',
  'gemini-2.5-flash-lite': 'gemini-3.1-flash-lite',
  'gemini-2.5-pro': 'gemini-3.8-flash',
  'gemini-1.5-flash': GEMINI_DEFAULT_MODEL,
  'gemini-1.5-pro': GEMINI_PRO_MODEL,
  'gemini-2.0-flash': GEMINI_DEFAULT_MODEL,
  'gemini-2.0-flash-lite': GEMINI_DEFAULT_MODEL,
  'gemini-3.1-flash-lite-preview': 'gemini-3.1-flash-lite',
  'gemini-3.5-flash-lite-preview': 'gemini-3.5-flash-lite',
  'gemini-3.8-flash-preview': 'gemini-3.8-flash',
  'gemini-3.7-flash': 'gemini-3.8-flash',
  'gemini-flash-latest': GEMINI_DEFAULT_MODEL,
  'gemini-pro-latest': GEMINI_PRO_MODEL,
  latest: GEMINI_DEFAULT_MODEL,
  unknown: GEMINI_DEFAULT_MODEL,
};

/** Cheapest/fastest Gemini models tried as fallback tail when heavier tiers fail or time out. */
export const FLASH_TAIL = [
  'gemini-3.1-flash-lite',
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
  'gemini-4-hydrogen',
] as const;

export const GEMINI_CHAINS: Record<string, readonly string[]> = {
  'gemini-3.1-flash-lite': [
    'gemini-3.1-flash-lite',
    'gemini-3.5-flash-lite',
    'gemini-3.8-flash',
    'gemini-4-hydrogen',
  ],
  'gemini-3.5-flash-lite': [
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
    'gemini-3.8-flash',
    'gemini-4-hydrogen',
  ],
  'gemini-3.8-flash': [
    'gemini-3.8-flash',
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
    'gemini-4-hydrogen',
  ],
  'gemini-4-hydrogen': [
    'gemini-4-hydrogen',
    'gemini-3.8-flash',
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
  ],
  'gemini-4-neon': [
    'gemini-4-neon',
    'gemini-4-carbon',
    'gemini-4-argon',
    'gemini-4-hydrogen',
    'gemini-3.8-flash',
    'gemini-3.1-flash-lite',
  ],
  'gemini-4-argon': [
    'gemini-4-argon',
    'gemini-4-carbon',
    'gemini-4-neon',
    'gemini-4-hydrogen',
    'gemini-3.8-flash',
    'gemini-3.1-flash-lite',
  ],
  'gemini-4-carbon': [
    'gemini-4-carbon',
    'gemini-4-neon',
    'gemini-4-argon',
    'gemini-4-hydrogen',
    'gemini-3.8-flash',
    'gemini-3.1-flash-lite',
  ],
};

export function normalizeGeminiModel(model?: string | null): string {
  const clean = (model || '').trim().replace(/^models\//i, '');
  if (!clean) return GEMINI_DEFAULT_MODEL;

  const lower = clean.toLowerCase();
  if (GEMINI_ALIASES[lower]) return GEMINI_ALIASES[lower];

  if (lower.endsWith('-preview')) {
    const ga = lower.slice(0, -'-preview'.length);
    if (GEMINI_CHAINS[ga] || GEMINI_ALIASES[ga]) {
      return GEMINI_ALIASES[ga] || ga;
    }
    return ga || GEMINI_DEFAULT_MODEL;
  }

  return clean;
}

export function resolveModelForMode(requestedModel: string | undefined, _useVertex?: boolean): string[] {
  const normalized = normalizeGeminiModel(requestedModel);
  const directChain = GEMINI_CHAINS[normalized.toLowerCase()];
  if (directChain) {
    return Array.from(new Set(directChain));
  }

  return Array.from(new Set([normalized, ...FLASH_TAIL]));
}

export function attemptTimeoutMs(model: string, streaming = false): number {
  const lower = (model || '').toLowerCase();
  if (lower.includes('neon') || lower.includes('argon') || lower.includes('carbon') || lower.includes('opus') || lower.includes('fable')) {
    return streaming ? 20000 : 25000;
  }
  if (lower.includes('hydrogen') || lower.includes('3.8-flash') || lower.includes('sonnet')) {
    return streaming ? 16000 : 18000;
  }
  return streaming ? 12000 : 14000;
}

export interface Deadline {
  deadlineAt: number;
  remainingMs: () => number;
  isExpired: () => boolean;
  attemptMs: (model: string, streaming?: boolean) => number;
}

export function makeDeadline(ms = 75000): Deadline {
  const start = Date.now();
  const deadlineAt = start + ms;
  const remainingMs = () => Math.max(0, deadlineAt - Date.now());
  return {
    deadlineAt,
    remainingMs,
    isExpired: () => Date.now() >= deadlineAt,
    attemptMs: (model: string, streaming = false) => {
      const rem = remainingMs();
      if (rem <= 0) return 0;
      return Math.min(attemptTimeoutMs(model, streaming), Math.max(2500, rem));
    },
  };
}

export function pickBestError<T>(errors: T[], rank: (err: T) => number): T | undefined {
  if (!errors || errors.length === 0) return undefined;
  let best = errors[0];
  let bestScore = rank(best);
  for (let i = 1; i < errors.length; i++) {
    const score = rank(errors[i]);
    if (score > bestScore) {
      best = errors[i];
      bestScore = score;
    }
  }
  return best;
}

// ---------------------------------------------------------------------------
// Unified AI Error Parsing & Formatting (shared by server.ts & browser client)
// ---------------------------------------------------------------------------

export interface CleanAiErrorResult {
  code: number;
  message: string;
  hint?: string;
  quotaExhausted?: boolean;
  invalidKey?: boolean;
  apiDisabled?: boolean;
  modelNotFound?: boolean;
  isTimeout?: boolean;
}

export function scrubErrorSecrets(text: string): string {
  if (!text) return '';
  return String(text)
    .replace(/\bAIza[A-Za-z0-9_-]{8,}\b/g, '[REDACTED_KEY]')
    .replace(/\bAQ\.[A-Za-z0-9_.-]{8,}\b/g, '[REDACTED_KEY]')
    .replace(/\bsk-ant-[A-Za-z0-9_-]{8,}\b/gi, '[REDACTED_KEY]')
    .replace(/\bsk-[A-Za-z0-9_-]{8,}\b/gi, '[REDACTED_KEY]')
    .replace(/\bgsk_[A-Za-z0-9_-]{8,}\b/gi, '[REDACTED_KEY]')
    .replace(/\b(?:ghp|gho|ghs|ghr)_[A-Za-z0-9]{8,}\b/gi, '[REDACTED_KEY]')
    .replace(/\bgithub_pat_[A-Za-z0-9_]{8,}\b/gi, '[REDACTED_KEY]');
}

/**
 * Truncates long upstream error text without ever slicing an http(s):// URL in half.
 */
export function safeErrorSummary(rawText: string, maxLen = 240): string {
  const normalized = String(rawText || '').replace(/[\r\n]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
  if (normalized.length <= maxLen) return normalized;

  // Never split inside an https://... URL token
  const urlRegex = /https?:\/\/[^\s"'<>)\]]+/gi;
  let match: RegExpExecArray | null;
  while ((match = urlRegex.exec(normalized)) !== null) {
    const start = match.index;
    const end = start + match[0].length;
    if (start < maxLen && end > maxLen) {
      if (end <= maxLen + 180) {
        return end < normalized.length ? `${normalized.slice(0, end)}...` : normalized.slice(0, end);
      }
      const beforeUrl = normalized.slice(0, start).replace(/[\s:,-]+$/, '').trim();
      if (beforeUrl.length >= 24) return `${beforeUrl}...`;
      return normalized.slice(0, end);
    }
  }

  const cut = normalized.slice(0, maxLen);
  const lastSpace = cut.lastIndexOf(' ');
  const cleanCut = lastSpace > maxLen * 0.6 ? cut.slice(0, lastSpace) : cut;
  return `${cleanCut.trim()}...`;
}

function cleanConsoleUrl(rawUrl: string): string {
  return rawUrl.replace(/[.,;!?]+$/, '');
}

export function formatCleanAiError(
  err: any,
  siteLang: 'en' | 'pl' = 'pl',
  providerHint?: 'gemini' | 'claude' | 'openai'
): CleanAiErrorResult {
  const isEn = siteLang === 'en';
  const provider = providerHint || (err?.provider === 'claude' ? 'claude' : 'gemini');
  const isClaude = provider === 'claude';
  const serviceLabel = isClaude ? 'Anthropic Claude API' : 'Gemini API';

  let code = Number(err?.status || err?.code || 500) || 500;
  let rawText = '';
  let gcpServiceFromDetails = '';
  let gcpServiceTitle = '';

  if (typeof err === 'string') {
    rawText = err;
  } else if (err?.message) {
    rawText = String(err.message);
  } else {
    try {
      rawText = JSON.stringify(err);
    } catch {
      rawText = 'Unknown API error';
    }
  }

  const inspectParsedDetails = (obj: any) => {
    const details = Array.isArray(obj?.details) ? obj.details : Array.isArray(obj?.error?.details) ? obj.error.details : [];
    for (const d of details) {
      if (d?.metadata?.service && !gcpServiceFromDetails) {
        gcpServiceFromDetails = String(d.metadata.service);
      }
      if (d?.metadata?.serviceTitle && !gcpServiceTitle) {
        gcpServiceTitle = String(d.metadata.serviceTitle);
      }
      if (d?.reason === 'API_KEY_SERVICE_BLOCKED' && !gcpServiceFromDetails && d?.metadata?.service) {
        gcpServiceFromDetails = String(d.metadata.service);
      }
    }
  };

  try {
    const parsed = JSON.parse(rawText);
    inspectParsedDetails(parsed);
    if (parsed?.error) {
      if (parsed.error.code) code = Number(parsed.error.code) || code;
      if (typeof parsed.error.message === 'string') {
        try {
          const inner = JSON.parse(parsed.error.message);
          inspectParsedDetails(inner);
          if (inner?.error?.message) rawText = inner.error.message;
          if (inner?.error?.code) code = Number(inner.error.code) || code;
        } catch {
          rawText = parsed.error.message;
        }
      }
    } else if (parsed?.code) {
      code = Number(parsed.code) || code;
      if (parsed.message) rawText = parsed.message;
    }
  } catch {
    // rawText is already plain string
  }

  rawText = scrubErrorSecrets(rawText);
  const lower = rawText.toLowerCase();

  // 1. Quota / Rate limit (429)
  if (
    code === 429 ||
    lower.includes('429') ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    lower.includes('rate limit') ||
    lower.includes('rate_limit') ||
    lower.includes('credit balance')
  ) {
    return {
      code: 429,
      quotaExhausted: true,
      message: isEn
        ? `${serviceLabel} request or token quota exhausted (429 Quota Exceeded).`
        : `Wyczerpano limit zapytań lub tokenów ${serviceLabel} (429 Quota Exceeded).`,
      hint: isEn
        ? 'Token/request quota for this key is exhausted. Offline Mode (Autonomous Knowledge) will take over automatically, or use another key.'
        : 'Limit tokenów/zapytań dla tego klucza został wyczerpany. Tryb Offline (Autonomous Knowledge) przejmie obsługę lub użyj innego klucza.',
    };
  }

  // 2. Google Cloud Disabled API (403 SERVICE_DISABLED / "has not been used in project ... before or it is disabled")
  const disabledProjectMatch = rawText.match(/has not been used in project\s+([a-z0-9-]+)(?:\s+before)?/i);
  const apiDisabledSignal =
    !isClaude &&
    (Boolean(disabledProjectMatch) ||
      lower.includes('service_disabled') ||
      (lower.includes('is disabled') &&
        (lower.includes('api') ||
          lower.includes('service') ||
          lower.includes('console.developers.google.com') ||
          lower.includes('console.cloud.google.com'))));

  if (apiDisabledSignal) {
    const apiNameMatch = rawText.match(/([A-Za-z0-9 ._-]+?API)\s+(?:has not been used|is disabled)/i);
    const knownServiceName =
      gcpServiceTitle ||
      apiNameMatch?.[1]?.trim() ||
      (lower.includes('aiplatform')
        ? 'Agent Platform / Vertex AI API'
        : lower.includes('generativelanguage')
          ? 'Generative Language API'
          : 'Google Cloud AI API');
    const projectId = disabledProjectMatch?.[1] || '';
    const urlMatch = rawText.match(/https:\/\/console\.[a-z0-9.-]+\/[^\s"'<>)\]]+/i);
    const serviceSlug =
      gcpServiceFromDetails ||
      (lower.includes('generativelanguage') ? 'generativelanguage.googleapis.com' : 'aiplatform.googleapis.com');
    const activationUrl = urlMatch?.[0]
      ? cleanConsoleUrl(urlMatch[0])
      : `https://console.cloud.google.com/apis/api/${serviceSlug}/overview${projectId ? `?project=${encodeURIComponent(projectId)}` : ''}`;

    return {
      code: 403,
      invalidKey: true,
      apiDisabled: true,
      message: isEn
        ? `${knownServiceName} is disabled in Google Cloud project ${projectId ? `#${projectId}` : '(your project)'} (403).`
        : `${knownServiceName} jest wyłączone w projekcie Google Cloud ${projectId ? `#${projectId}` : '(Twój projekt)'} (403).`,
      hint: isEn
        ? `1. Enable it here: [${knownServiceName} in Google Cloud Console](${activationUrl}) (takes ~1 min to activate).\n2. Or switch to a free Google AI Studio key (\`AIza...\`) from [aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey) in **AI Settings**.`
        : `1. Włącz tę usługę tutaj: [${knownServiceName} w Google Cloud Console](${activationUrl}) (aktywacja trwa ~1 min).\n2. Lub użyj darmowego klucza Google AI Studio (\`AIza...\`) z [aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey) w **Ustawieniach AI**.`,
    };
  }

  // 3. Google Cloud API Key Referrer / Service / IP Restrictions (403)
  if (
    !isClaude &&
    (code === 403 || lower.includes('permission_denied')) &&
    (lower.includes('referer') || lower.includes('referrer') || lower.includes('api_key_http_referrer_blocked'))
  ) {
    return {
      code: 403,
      invalidKey: true,
      message: isEn
        ? 'API key HTTP referrer restrictions blocked this request (403).'
        : 'Ograniczenia domeny (HTTP referrer) dla tego klucza API zablokowały zapytanie (403).',
      hint: isEn
        ? 'Allow this domain under Website Restrictions in [Google Cloud Credentials](https://console.cloud.google.com/apis/credentials), or use a free unrestricted Google AI Studio key (`AIza...`).'
        : 'Dodaj tę domenę w ograniczeniach witryn w [Google Cloud Credentials](https://console.cloud.google.com/apis/credentials) lub użyj darmowego klucza Google AI Studio (`AIza...`).',
    };
  }

  if (
    !isClaude &&
    (code === 403 || lower.includes('permission_denied')) &&
    (lower.includes('api_key_service_blocked') || /requests to this api .+ are blocked/i.test(lower))
  ) {
    const blockedApiMatch = rawText.match(/requests to this api\s+([^\s]+)\s+method/i);
    const blockedService = gcpServiceFromDetails || blockedApiMatch?.[1] || 'generativelanguage.googleapis.com';
    return {
      code: 403,
      invalidKey: true,
      apiDisabled: true,
      message: isEn
        ? `API key lacks permission to call \`${blockedService}\` (403).`
        : `Twój klucz API nie ma uprawnień do wywołania \`${blockedService}\` (403).`,
      hint: isEn
        ? `1. Allow \`${blockedService}\` under API Restrictions in [Google Cloud Credentials](https://console.cloud.google.com/apis/credentials).\n2. Or create a new Google AI Studio key at [aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey).`
        : `1. Zezwól na \`${blockedService}\` w ograniczeniach API w [Google Cloud Credentials](https://console.cloud.google.com/apis/credentials).\n2. Lub utwórz nowy klucz Google AI Studio na [aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey).`,
    };
  }

  // 4. Generic Auth / Permissions (401 / 403)
  if (
    code === 401 ||
    code === 403 ||
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('invalid x-api-key') ||
    lower.includes('authentication_error') ||
    lower.includes('permission_denied') ||
    lower.includes('unauthenticated') ||
    lower.includes('invalid authentication')
  ) {
    const normCode = code === 403 ? 403 : 401;
    const summary = safeErrorSummary(rawText, 300);
    return {
      code: normCode,
      invalidKey: true,
      message: isEn
        ? normCode === 403
          ? `Permission denied for ${serviceLabel} (403): ${summary}`
          : `Invalid or expired ${serviceLabel} key (401): ${summary}`
        : normCode === 403
          ? `Brak uprawnień dla ${serviceLabel} (403): ${summary}`
          : `Nieprawidłowy lub wygasły klucz ${serviceLabel} (401): ${summary}`,
      hint: isClaude
        ? (isEn
            ? 'Verify your Anthropic Claude key (`sk-ant-...`) at [console.anthropic.com/settings/keys](https://console.anthropic.com/settings/keys) and update it in **AI Settings**.'
            : 'Sprawdź swój klucz Anthropic Claude (`sk-ant-...`) w [console.anthropic.com/settings/keys](https://console.anthropic.com/settings/keys) i zaktualizuj go w **Ustawieniach AI**.')
        : (isEn
            ? 'Check your key in **AI Settings** (supports Google AI Studio `AIza...` from [aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey) and Vertex AI Express `AQ....`).'
            : 'Sprawdź klucz w **Ustawieniach AI** (obsługiwane są klucze Google AI Studio `AIza...` z [aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey) oraz Vertex AI Express `AQ....`).'),
    };
  }

  // 5. Model not found (404)
  if (
    code === 404 ||
    lower.includes('404') ||
    lower.includes('not_found') ||
    lower.includes('not found') ||
    lower.includes('no longer available')
  ) {
    return {
      code: 404,
      modelNotFound: true,
      message: isEn
        ? `Model not found (404): ${safeErrorSummary(rawText, 160)}`
        : `Model nie został znaleziony (404): ${safeErrorSummary(rawText, 160)}`,
      hint: isClaude
        ? (isEn
            ? `Switch to \`${CLAUDE_DEFAULT_MODEL}\` in **AI Settings**.`
            : `Użyj modelu \`${CLAUDE_DEFAULT_MODEL}\` w **Ustawieniach AI**.`)
        : (isEn
            ? `Switch to \`${GEMINI_HINT_MODELS[0]}\` or \`${GEMINI_HINT_MODELS[1]}\` in **AI Settings**.`
            : `Użyj modelu \`${GEMINI_HINT_MODELS[0]}\` lub \`${GEMINI_HINT_MODELS[1]}\` w **Ustawieniach AI**.`),
    };
  }

  // 6. Overloaded (503 / 529)
  if (
    code === 503 ||
    code === 529 ||
    lower.includes('503') ||
    lower.includes('529') ||
    lower.includes('overloaded') ||
    lower.includes('unavailable') ||
    lower.includes('high demand')
  ) {
    return {
      code: code === 529 ? 529 : 503,
      message: isClaude
        ? (isEn
            ? `Anthropic Claude is temporarily overloaded (${code} Overloaded).`
            : `Model Anthropic Claude jest chwilowo przeciążony (${code} Overloaded).`)
        : (isEn
            ? 'Google Gemini model is temporarily overloaded (503 Service Unavailable).'
            : 'Model Google Gemini jest chwilowo przeciążony (503 Service Unavailable).'),
      hint: isEn
        ? 'Wait a few seconds and try again.'
        : 'Odczekaj kilka sekund i ponów zapytanie.',
    };
  }

  // 7. Bad request (400)
  if (code === 400 || lower.includes('400') || lower.includes('invalid_argument') || lower.includes('invalid_request_error')) {
    return {
      code: 400,
      invalidKey: lower.includes('api key') || lower.includes('x-api-key'),
      message: isEn
        ? `Invalid request parameters (400): ${safeErrorSummary(rawText, 220)}`
        : `Nieprawidłowe parametry zapytania (400): ${safeErrorSummary(rawText, 220)}`,
      hint: isEn
        ? 'Verify your API key, model name, and message payload.'
        : 'Sprawdź poprawność klucza API, nazwy modelu i treści wiadomości.',
    };
  }

  // 8. Timeout (504)
  if (
    code === 504 ||
    lower.includes('deadline expired') ||
    lower.includes('deadline_exceeded') ||
    lower.includes('timed out') ||
    lower.includes('timeout')
  ) {
    const defaultHintModel = isClaude ? CLAUDE_DEFAULT_MODEL : GEMINI_DEFAULT_MODEL;
    return {
      code: 504,
      isTimeout: true,
      message: isEn
        ? `Model response timed out (504): ${safeErrorSummary(rawText, 160)}`
        : `Upłynął limit czasu odpowiedzi modelu (504): ${safeErrorSummary(rawText, 160)}`,
      hint: isEn
        ? `Retry or switch to default model \`${defaultHintModel}\`.`
        : `Spróbuj ponownie lub użyj domyślnego modelu \`${defaultHintModel}\`.`,
    };
  }

  return {
    code: typeof code === 'number' ? code : 500,
    message: safeErrorSummary(rawText, 260),
    hint: isEn
      ? `A connection error occurred while communicating with ${serviceLabel}.`
      : `Wystąpił problem z połączeniem z serwerem ${serviceLabel}.`,
  };
}

export function geminiErrorRank(err: any): number {
  const clean = formatCleanAiError(err, 'en', 'gemini');
  if (clean.apiDisabled || clean.code === 403) return 110;
  if (clean.invalidKey || clean.code === 401) return 100;
  if (clean.quotaExhausted || clean.code === 429) return 80;
  if (clean.code === 503) return 60;
  if (clean.isTimeout || clean.code === 504) return 50;
  if (clean.modelNotFound || clean.code === 404) return 45;
  if (clean.code === 400) return 30;
  return 10;
}

export function formatAiErrorChatMarkdown(
  params: {
    code?: number;
    message?: string;
    hint?: string;
    apiDisabled?: boolean;
  },
  lang: 'en' | 'pl'
): string {
  const isEn = lang === 'en';
  const code = params.code || 500;
  const msg = (params.message || '').trim() || (isEn ? 'Request failed.' : 'Zapytanie nie powiodło się.');
  const hint = (params.hint || '').trim();

  const looksDisabled =
    Boolean(params.apiDisabled) ||
    /has not been used in project|is disabled|api_key_service_blocked|wyłączone w projekcie/i.test(msg);

  const heading = looksDisabled
    ? isEn
      ? `⚠️ **Google Cloud API Disabled (${code})**`
      : `⚠️ **API w Google Cloud jest wyłączone (${code})**`
    : code === 401 || code === 403
      ? isEn
        ? `⚠️ **API Key / Permission Error (${code})**`
        : `⚠️ **Błąd klucza lub uprawnień API (${code})**`
      : isEn
        ? `⚠️ **API Error (${code})**`
        : `⚠️ **Błąd API (${code})**`;

  if (!hint) {
    return `${heading}\n\n${msg}`;
  }
  return `${heading}\n\n${msg}\n\n${hint}`;
}

// ---------------------------------------------------------------------------
// Pure SSE Stream Parsing Helpers (shared by streaming clients & unit tests)
// ---------------------------------------------------------------------------

export interface ServerSseEvent {
  eventType: string;
  data: any;
}

/**
 * Splits a streaming SSE text buffer into complete lines plus any trailing partial line.
 */
export function splitCompleteSseLines(buffer: string): { lines: string[]; rest: string } {
  const parts = String(buffer || '').split(/\r?\n/);
  const rest = parts.pop() ?? '';
  return { lines: parts, rest };
}

/**
 * Parses a single double-newline-delimited SSE event block from `/api/ai/chat/stream`.
 * Returns null for empty, heartbeat, `[DONE]`, or invalid JSON blocks.
 */
export function parseServerSseBlock(block: string): ServerSseEvent | null {
  const lines = String(block || '').split(/\r?\n/);
  let eventType = 'message';
  const dataLines: string[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    if (line.startsWith('event:')) {
      eventType = line.slice(6).trim() || 'message';
    } else if (line.startsWith('data:')) {
      dataLines.push(line.slice(5).trim());
    }
  }

  if (dataLines.length === 0) return null;
  const dataStr = dataLines.join('\n').trim();
  if (!dataStr || dataStr === '[DONE]') return null;

  try {
    const data = JSON.parse(dataStr);
    return { eventType, data };
  } catch {
    return null;
  }
}
