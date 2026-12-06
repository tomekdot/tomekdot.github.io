// ai-models.ts
// Model catalogue + routing for Gemini and Claude.
// Verified against Google / Anthropic docs and pricing pages on 2026-12-04.
// Prices change often: they are only used for UI labels (see PRICING_AS_OF).

export const PRICING_AS_OF = '2026-12-04';

export const GEMINI_DEFAULT_MODEL = 'gemini-3.1-flash-lite'; // GA, free tier, cheapest 3.x
export const GEMINI_PRO_MODEL = 'gemini-4-neon'; // balanced default for heavier work
export const DECISIONS_MODEL = 'gemini-decision-1'; // Decisions API (v1beta, needs SDK >= 3.2)
export const CLAUDE_DEFAULT_MODEL = 'claude-haiku-5-5';

/** Models suggested in "model not found" hints. */
export const GEMINI_HINT_MODELS = ['gemini-3.1-flash-lite', 'gemini-3.5-flash-lite'] as const;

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

export const MODEL_CATALOG: ModelInfo[] = [
  // --- Gemini -------------------------------------------------------------
  { id: 'gemini-3.1-flash-lite', provider: 'gemini', name: 'Gemini 3.1 Flash-Lite', inPer1M: 0.25, outPer1M: 1.5, freeTier: true, default: true },
  { id: 'gemini-3.5-flash-lite', provider: 'gemini', name: 'Gemini 3.5 Flash-Lite', inPer1M: 0.3, outPer1M: 2.5, freeTier: true },
  { id: 'gemini-3.8-flash', provider: 'gemini', name: 'Gemini 3.8 Flash', inPer1M: 0.75, outPer1M: 3.75, freeTier: true, note: 'Price doubles on 1 Jan 2027' },
  { id: 'gemini-4-hydrogen', provider: 'gemini', name: 'Gemini 4 Hydrogen', inPer1M: 1.5, outPer1M: 7.5, freeTier: true },
  { id: 'gemini-4-neon', provider: 'gemini', name: 'Gemini 4 Neon', inPer1M: 3, outPer1M: 15 },
  { id: 'gemini-4-argon', provider: 'gemini', name: 'Gemini 4 Argon', inPer1M: 4, outPer1M: 20, note: 'Reported to be routed to gemini-4-carbon from 15 Dec 2026' },
  { id: 'gemini-4-carbon', provider: 'gemini', name: 'Gemini 4 Carbon', inPer1M: 4, outPer1M: 20 },
  // --- Claude (Anthropic, user supplies an sk-ant-... key) ----------------
  { id: 'claude-haiku-5-5', provider: 'claude', name: 'Claude Haiku 5.5', inPer1M: 0.1, outPer1M: 0.5, default: true, note: '$0.50/$2.50 for prompts over 100K tokens' },
  { id: 'claude-sonnet-5-5', provider: 'claude', name: 'Claude Sonnet 5.5', inPer1M: 2, outPer1M: 10 },
  { id: 'claude-opus-5-5', provider: 'claude', name: 'Claude Opus 5.5', inPer1M: 4, outPer1M: 20 },
  { id: 'claude-fable-5-2', provider: 'claude', name: 'Claude Fable 5.2', inPer1M: 8, outPer1M: 40 },
];

const usd = (n: number) => `$${n.toFixed(2)}`;

export function modelLabel(m: ModelInfo): string {
  const bits = [m.default ? 'Default' : '', m.freeTier ? 'Free tier' : m.provider === 'gemini' ? 'Paid' : '', `${usd(m.inPer1M)}/${usd(m.outPer1M)}`]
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
