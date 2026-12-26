// Storage helper for Google Gemini, Anthropic Claude, and Local PC AI Engines (Ollama, LM Studio, Custom Localhost)
import {
  CLAUDE_DEFAULT_MODEL,
  GEMINI_DEFAULT_MODEL,
  MODEL_CATALOG,
  normalizeGeminiModel,
  type ModelInfo,
} from './ai-models';
import { isClaudeKey } from './claude';

export type AIProviderId = 
  | 'gemini' 
  | 'claude'
  | 'ollama'
  | 'lmstudio'
  | 'custom'
  | 'unknown';

export interface AIModelOption {
  id: string;
  labelPl: string;
  labelEn: string;
  nameEn?: string;
  namePl?: string;
  noteEn?: string;
  notePl?: string;
  priceIn?: string;
  priceOut?: string;
  badge?: string;
  badges?: string[];
}

export interface AIProviderInfo {
  id: AIProviderId;
  namePl: string;
  nameEn: string;
  name: string; // legacy fallback
  shortNamePl: string;
  shortNameEn: string;
  shortName: string;
  vendor: string;
  prefix?: string;
  defaultBaseUrl?: string;
  defaultModel: string;
  availableModels: AIModelOption[];
  badgeClass: string;
  borderClass: string;
  textClass: string;
  bgClass: string;
  placeholderPl: string;
  placeholderEn: string;
  placeholder: string;
  docUrl: string;
  docLabelPl: string;
  docLabelEn: string;
  docLabel: string;
  descriptionPl: string;
  descriptionEn: string;
  isLocal?: boolean;
  requiresKey?: boolean;
}

const MODEL_LOCALIZED_META: Record<
  string,
  { noteEn: string; notePl: string; badge?: string; badges?: string[] }
> = {
  'gemini-3.1-flash-lite': {
    noteEn: 'Fast & low latency',
    notePl: 'Szybki, niskie opóźnienie',
    badge: 'Default',
    badges: ['Default', 'Free'],
  },
  'gemini-3.5-flash-lite': {
    noteEn: 'Balanced light tier',
    notePl: 'Zrównoważony lekki',
    badge: '3.5 Lite',
    badges: ['Free'],
  },
  'gemini-3.8-flash': {
    noteEn: 'Agentic • Price doubles 1 Jan 2027',
    notePl: 'Agentowy • Cena x2 od 1 sty 2027',
    badge: '3.8',
    badges: ['Free'],
  },
  'gemini-4-hydrogen': {
    noteEn: 'Next-gen fast synthesis',
    notePl: 'Nowa generacja Flash',
    badge: 'Free',
    badges: ['Free'],
  },
  'gemini-4-neon': {
    noteEn: 'Frontier precision',
    notePl: 'Najwyższa precyzja',
    badge: 'Paid',
    badges: ['Paid'],
  },
  'gemini-4-argon': {
    noteEn: 'Routed to 4 Carbon from 15 Dec 2026',
    notePl: 'Kierowany do 4 Carbon od 15 gru 2026',
    badge: 'Paid',
    badges: ['Paid'],
  },
  'gemini-4-carbon': {
    noteEn: 'Long-context review',
    notePl: 'Długi kontekst analiz',
    badge: 'Paid',
    badges: ['Paid'],
  },
  'claude-haiku-5-5': {
    noteEn: 'Fast tier ($0.50/$2.50 over 100K)',
    notePl: 'Szybki ($0.50/$2.50 pow. 100K tok.)',
    badge: 'Default',
    badges: ['Default'],
  },
  'claude-sonnet-5-5': {
    noteEn: 'Balanced coding & analysis',
    notePl: 'Zrównoważony kod i analiza',
    badge: 'Paid',
    badges: ['Paid'],
  },
  'claude-opus-5-5': {
    noteEn: 'Deep reasoning & audit',
    notePl: 'Głębokie rozumowanie',
    badge: 'Paid',
    badges: ['Paid'],
  },
  'claude-fable-5-2': {
    noteEn: 'Long-form & complex synthesis',
    notePl: 'Rozbudowane teksty i synteza',
    badge: 'Paid',
    badges: ['Paid'],
  },
};

function toAIModelOption(m: ModelInfo): AIModelOption {
  const meta = MODEL_LOCALIZED_META[m.id];
  const hasKnownPrice = m.inPer1M > 0 || m.outPer1M > 0;
  const priceIn = hasKnownPrice ? `$${m.inPer1M.toFixed(2)}` : undefined;
  const priceOut = hasKnownPrice ? `$${m.outPer1M.toFixed(2)}` : undefined;
  const shortName = m.name.replace(/^(Gemini|Claude)\s+/i, '');
  const tierPl = m.default ? 'Domyślny' : m.freeTier ? 'Free tier' : hasKnownPrice ? 'Paid' : 'Nowy';
  const tierEn = m.default ? 'Default' : m.freeTier ? 'Free tier' : hasKnownPrice ? 'Paid' : 'New';
  const priceSuffix = hasKnownPrice ? ` • ${priceIn}/${priceOut}` : ' • Auto-sync';
  return {
    id: m.id,
    nameEn: m.name,
    namePl: m.name,
    noteEn: meta?.noteEn ?? m.note,
    notePl: meta?.notePl ?? (hasKnownPrice ? m.note : 'Wykryty automatycznie (sprawdź cennik)'),
    priceIn,
    priceOut,
    labelPl: `${shortName} (${tierPl}${priceSuffix})`,
    labelEn: `${shortName} (${tierEn}${priceSuffix})`,
    badge: meta?.badge ?? (m.default ? 'Default' : m.freeTier ? 'Free' : hasKnownPrice ? 'Paid' : 'New'),
    badges: meta?.badges ?? (m.default ? ['Default'] : m.freeTier ? ['Free'] : hasKnownPrice ? ['Paid'] : ['New']),
  };
}

const GEMINI_MODELS: AIModelOption[] = MODEL_CATALOG
  .filter((m) => m.provider === 'gemini')
  .map(toAIModelOption);

const CLAUDE_MODELS: AIModelOption[] = MODEL_CATALOG
  .filter((m) => m.provider === 'claude')
  .map(toAIModelOption);

export const PROVIDERS_CONFIG: Record<AIProviderId, AIProviderInfo> = {
  gemini: {
    id: 'gemini',
    namePl: 'Google Gemini (Chmura / Cloud API)',
    nameEn: 'Google Gemini (Cloud API)',
    name: 'Google Gemini (Cloud API)',
    shortNamePl: 'Google Gemini',
    shortNameEn: 'Google Gemini',
    shortName: 'Gemini',
    vendor: 'Google',
    prefix: 'AIzaSy / AQ.',
    defaultModel: GEMINI_DEFAULT_MODEL,
    availableModels: GEMINI_MODELS,
    badgeClass: 'bg-sky-950/70 border-sky-500/70 text-sky-300',
    borderClass: 'border-sky-500/60',
    textClass: 'text-sky-400',
    bgClass: 'bg-sky-950/30',
    placeholderPl: 'AIzaSy... lub AQ.... (Google AI Studio / Vertex Express)',
    placeholderEn: 'AIzaSy... or AQ.... (Google AI Studio / Vertex Express)',
    placeholder: 'AIzaSy... lub AQ.... (Google AI Studio / Vertex Express)',
    docUrl: 'https://aistudio.google.com/app/apikey',
    docLabelPl: 'Google AI Studio (Pobierz darmowy klucz)',
    docLabelEn: 'Google AI Studio (Get free API key)',
    docLabel: 'Google AI Studio (aistudio.google.com)',
    descriptionPl: 'Oficjalne API Google Gemini (klucze AIza... oraz Vertex AI Express AQ....) z obsługą licznika tokenów i automatycznym trybem offline po wyczerpaniu quota.',
    descriptionEn: 'Official Google Gemini API (AIza... and Vertex AI Express AQ.... keys) with token tracking and automatic offline fallback only when quota is exhausted.',
    requiresKey: true,
  },
  claude: {
    id: 'claude',
    namePl: 'Anthropic Claude (Chmura / Cloud API)',
    nameEn: 'Anthropic Claude (Cloud API)',
    name: 'Anthropic Claude (Cloud API)',
    shortNamePl: 'Anthropic Claude',
    shortNameEn: 'Anthropic Claude',
    shortName: 'Claude',
    vendor: 'Anthropic',
    prefix: 'sk-ant-',
    defaultModel: CLAUDE_DEFAULT_MODEL,
    availableModels: CLAUDE_MODELS,
    badgeClass: 'bg-amber-950/70 border-amber-500/70 text-amber-300',
    borderClass: 'border-amber-500/60',
    textClass: 'text-amber-400',
    bgClass: 'bg-amber-950/30',
    placeholderPl: 'sk-ant-... (Klucz API Anthropic Claude)',
    placeholderEn: 'sk-ant-... (Anthropic Claude API key)',
    placeholder: 'sk-ant-... (Anthropic Claude API key)',
    docUrl: 'https://console.anthropic.com/settings/keys',
    docLabelPl: 'Anthropic Console (Pobierz klucz API)',
    docLabelEn: 'Anthropic Console (Get API key)',
    docLabel: 'Anthropic Console (console.anthropic.com)',
    descriptionPl: 'Oficjalne API Anthropic Claude (klucze sk-ant-...) obsługujące modele Haiku 5.5, Sonnet 5.5, Opus 5.5 oraz Fable 5.2.',
    descriptionEn: 'Official Anthropic Claude API (sk-ant-... keys) supporting Haiku 5.5, Sonnet 5.5, Opus 5.5, and Fable 5.2.',
    requiresKey: true,
  },
  ollama: {
    id: 'ollama',
    namePl: 'Ollama (Lokalny PC / Serwer)',
    nameEn: 'Ollama (Local PC / Server)',
    name: 'Ollama (Local PC / Server)',
    shortNamePl: 'Ollama (Lokalny)',
    shortNameEn: 'Ollama (Local)',
    shortName: 'Ollama (Local)',
    vendor: 'Local',
    defaultBaseUrl: 'http://localhost:11434/v1',
    defaultModel: 'llama3.2',
    availableModels: [
      { id: 'llama3.2', nameEn: 'Llama 3.2', namePl: 'Llama 3.2', noteEn: 'Lightweight general', notePl: 'Lekki ogólny', priceIn: '$0', priceOut: '$0', labelPl: 'Llama 3.2', labelEn: 'Llama 3.2', badges: ['Default', 'Free'] },
      { id: 'llama3.3', nameEn: 'Llama 3.3 (70B)', namePl: 'Llama 3.3 (70B)', noteEn: 'Large reasoning', notePl: 'Duży model', priceIn: '$0', priceOut: '$0', labelPl: 'Llama 3.3 (70B)', labelEn: 'Llama 3.3 (70B)', badges: ['Free'] },
      { id: 'deepseek-r1:8b', nameEn: 'DeepSeek R1 (8B)', namePl: 'DeepSeek R1 (8B)', noteEn: 'Chain-of-thought', notePl: 'Rozumowanie CoT', priceIn: '$0', priceOut: '$0', labelPl: 'DeepSeek R1 (8B)', labelEn: 'DeepSeek R1 (8B)', badges: ['Free'] },
      { id: 'deepseek-r1:14b', nameEn: 'DeepSeek R1 (14B)', namePl: 'DeepSeek R1 (14B)', noteEn: 'Deeper reasoning', notePl: 'Głębsze CoT', priceIn: '$0', priceOut: '$0', labelPl: 'DeepSeek R1 (14B)', labelEn: 'DeepSeek R1 (14B)', badges: ['Free'] },
      { id: 'qwen2.5-coder:7b', nameEn: 'Qwen 2.5 Coder 7B', namePl: 'Qwen 2.5 Coder 7B', noteEn: 'Code specialist', notePl: 'Specjalista kodu', priceIn: '$0', priceOut: '$0', labelPl: 'Qwen 2.5 Coder 7B (kod)', labelEn: 'Qwen 2.5 Coder 7B (code)', badges: ['Free'] },
      { id: 'mistral', nameEn: 'Mistral 7B', namePl: 'Mistral 7B', noteEn: 'Fast local', notePl: 'Szybki lokalny', priceIn: '$0', priceOut: '$0', labelPl: 'Mistral 7B', labelEn: 'Mistral 7B', badges: ['Free'] },
      { id: 'gemma2:9b', nameEn: 'Gemma 2 (9B)', namePl: 'Gemma 2 (9B)', noteEn: 'Compact & crisp', notePl: 'Zwięzły lokalny', priceIn: '$0', priceOut: '$0', labelPl: 'Gemma 2 (9B)', labelEn: 'Gemma 2 (9B)', badges: ['Free'] },
    ],
    badgeClass: 'bg-teal-950/80 border-teal-400/80 text-teal-300',
    borderClass: 'border-teal-400/60',
    textClass: 'text-teal-400',
    bgClass: 'bg-teal-950/30',
    placeholderPl: 'Brak wymaganego klucza (100% lokalnie)',
    placeholderEn: 'No API key needed (100% local)',
    placeholder: 'Brak wymaganego klucza (100% lokalnie)',
    docUrl: 'https://ollama.com/',
    docLabelPl: 'Pobierz Ollama (ollama.com)',
    docLabelEn: 'Download Ollama (ollama.com)',
    docLabel: 'Ollama Setup (ollama.com)',
    descriptionPl: 'Uruchamiaj modele AI lokalnie na swoim komputerze przez Ollama (domyślnie: http://localhost:11434/v1). Zapytania trafiają bezpośrednio pod lokalny adres bez klucza chmurowego.',
    descriptionEn: 'Run AI models locally on your machine via Ollama (http://localhost:11434/v1). Requests stay between this browser/server and your local endpoint without a cloud API key.',
    isLocal: true,
    requiresKey: false,
  },
  lmstudio: {
    id: 'lmstudio',
    namePl: 'LM Studio (Lokalny PC)',
    nameEn: 'LM Studio (Local PC)',
    name: 'LM Studio (Local PC)',
    shortNamePl: 'LM Studio (Lokalny)',
    shortNameEn: 'LM Studio (Local)',
    shortName: 'LM Studio',
    vendor: 'Local',
    defaultBaseUrl: 'http://localhost:1234/v1',
    defaultModel: 'local-model',
    availableModels: [
      { id: 'local-model', nameEn: 'Loaded LM Studio model', namePl: 'Załadowany model', noteEn: 'Active slot', notePl: 'Aktywny w LM Studio', priceIn: '$0', priceOut: '$0', labelPl: 'Załadowany model w LM Studio', labelEn: 'Currently loaded LM Studio model', badge: 'Active', badges: ['Default', 'Free'] },
      { id: 'deepseek-r1', nameEn: 'DeepSeek R1', namePl: 'DeepSeek R1', noteEn: 'Reasoning model', notePl: 'Model rozumujący', priceIn: '$0', priceOut: '$0', labelPl: 'DeepSeek R1', labelEn: 'DeepSeek R1', badges: ['Free'] },
      { id: 'qwen2.5-coder', nameEn: 'Qwen 2.5 Coder', namePl: 'Qwen 2.5 Coder', noteEn: 'Code specialist', notePl: 'Specjalista kodu', priceIn: '$0', priceOut: '$0', labelPl: 'Qwen 2.5 Coder', labelEn: 'Qwen 2.5 Coder', badges: ['Free'] },
      { id: 'hermes-3-llama-3.1-8b', nameEn: 'Hermes 3 (8B)', namePl: 'Hermes 3 (8B)', noteEn: 'Instruction tuned', notePl: 'Dostrojony do instrukcji', priceIn: '$0', priceOut: '$0', labelPl: 'Hermes 3 (Llama 3.1 8B)', labelEn: 'Hermes 3 (Llama 3.1 8B)', badges: ['Free'] },
    ],
    badgeClass: 'bg-cyan-950/80 border-cyan-400/80 text-cyan-300',
    borderClass: 'border-cyan-400/60',
    textClass: 'text-cyan-400',
    bgClass: 'bg-cyan-950/30',
    placeholderPl: 'Brak wymaganego klucza (Serwer lokalny LM Studio)',
    placeholderEn: 'No API key needed (LM Studio local server)',
    placeholder: 'Brak wymaganego klucza (Lokalny serwer LM Studio)',
    docUrl: 'https://lmstudio.ai/',
    docLabelPl: 'Pobierz LM Studio (lmstudio.ai)',
    docLabelEn: 'Download LM Studio (lmstudio.ai)',
    docLabel: 'LM Studio (lmstudio.ai)',
    descriptionPl: 'Połączenie z lokalnym serwerem LM Studio (domyślnie: http://localhost:1234/v1). Wystarczy kliknąć "Start Server" w programie LM Studio na swoim PC.',
    descriptionEn: 'Connect to your local LM Studio server (http://localhost:1234/v1). Simply click "Start Server" in LM Studio on your PC.',
    isLocal: true,
    requiresKey: false,
  },
  custom: {
    id: 'custom',
    namePl: 'Własny Lokalny Host / Custom Endpoint',
    nameEn: 'Custom Local Host / Endpoint',
    name: 'Własny Lokalny Host / Custom Endpoint',
    shortNamePl: 'Własny Host',
    shortNameEn: 'Custom Host',
    shortName: 'Custom Localhost',
    vendor: 'Custom',
    defaultBaseUrl: 'http://localhost:8080/v1',
    defaultModel: 'local-model',
    availableModels: [
      { id: 'local-model', nameEn: 'Default server model', namePl: 'Model serwera', noteEn: 'OpenAI-compatible', notePl: 'Zgodny z OpenAI', priceIn: '$0', priceOut: '$0', labelPl: 'Domyślny model serwera (local-model)', labelEn: 'Default server model (local-model)', badge: 'Default', badges: ['Default'] },
      { id: 'llama3.2', nameEn: 'Llama 3.2', namePl: 'Llama 3.2', noteEn: 'Meta weights', notePl: 'Wagi Meta', priceIn: '$0', priceOut: '$0', labelPl: 'Llama 3.2 (Meta)', labelEn: 'Llama 3.2 (Meta)' },
      { id: 'deepseek-r1', nameEn: 'DeepSeek R1', namePl: 'DeepSeek R1', noteEn: 'Reasoning', notePl: 'Rozumowanie', priceIn: '$0', priceOut: '$0', labelPl: 'DeepSeek R1 (Reasoning)', labelEn: 'DeepSeek R1 (Reasoning)' },
      { id: 'qwen2.5-coder', nameEn: 'Qwen 2.5 Coder', namePl: 'Qwen 2.5 Coder', noteEn: 'Code specialist', notePl: 'Specjalista kodu', priceIn: '$0', priceOut: '$0', labelPl: 'Qwen 2.5 Coder (Alibaba)', labelEn: 'Qwen 2.5 Coder (Alibaba)' },
      { id: 'mistral', nameEn: 'Mistral', namePl: 'Mistral', noteEn: 'General instruct', notePl: 'Ogólny instruct', priceIn: '$0', priceOut: '$0', labelPl: 'Mistral (Mistral AI)', labelEn: 'Mistral (Mistral AI)' },
    ],
    badgeClass: 'bg-pink-950/70 border-pink-500/70 text-pink-300',
    borderClass: 'border-pink-500/60',
    textClass: 'text-pink-400',
    bgClass: 'bg-pink-950/30',
    placeholderPl: 'Opcjonalny klucz API (jeśli serwer wymaga)...',
    placeholderEn: 'Optional API key (if server requires authentication)...',
    placeholder: 'Opcjonalny klucz API (jeśli wymagany)...',
    docUrl: 'https://github.com/tomekdot',
    docLabelPl: 'Własny Serwer / Proxy',
    docLabelEn: 'Custom Server / Proxy',
    docLabel: 'Własny Endpoint / Serwer Lokalny',
    descriptionPl: 'Dowolny własny lokalny serwer vLLM, Text Generation WebUI, proxy lub platforma OpenAI-compatible uruchomiona na Twoim komputerze.',
    descriptionEn: 'Any custom local server, vLLM, or OpenAI-compatible endpoint running on your machine.',
    isLocal: true,
    requiresKey: false,
  },
  unknown: {
    id: 'unknown',
    namePl: 'Google Gemini / Anthropic Claude / Lokalny Silnik',
    nameEn: 'Google Gemini / Anthropic Claude / Local Engine',
    name: 'Google Gemini / Anthropic Claude / Local Engine',
    shortNamePl: 'Auto AI',
    shortNameEn: 'Auto AI',
    shortName: 'Auto AI',
    vendor: 'Universal',
    defaultModel: GEMINI_DEFAULT_MODEL,
    availableModels: GEMINI_MODELS,
    badgeClass: 'bg-neutral-900 border-neutral-700 text-neutral-300',
    borderClass: 'border-neutral-700',
    textClass: 'text-neutral-300',
    bgClass: 'bg-neutral-900',
    placeholderPl: 'Wklej klucz Gemini / Claude (sk-ant-...) lub wybierz silnik lokalny...',
    placeholderEn: 'Paste Gemini / Claude (sk-ant-...) key or select a local engine...',
    placeholder: 'Wklej klucz Gemini / Claude (sk-ant-...) lub wybierz silnik lokalny...',
    docUrl: 'https://aistudio.google.com/app/apikey',
    docLabelPl: 'Google AI Studio',
    docLabelEn: 'Google AI Studio',
    docLabel: 'Google AI Studio',
    descriptionPl: 'Wybierz Google Gemini, Anthropic Claude lub podłącz silnik lokalny (Ollama / LM Studio) działający na Twoim komputerze.',
    descriptionEn: 'Select Google Gemini, Anthropic Claude, or connect local engines (Ollama / LM Studio) running on your machine.',
    requiresKey: true,
  },
};

export interface OpenAICompatPreset {
  id: string;
  label: string;
  url: string;
  defModel: string;
  docUrl: string;
  keyHint?: string;
}

export const CUSTOM_OPENAI_PRESETS: OpenAICompatPreset[] = [
  { id: 'ollama', label: 'Ollama', url: 'http://localhost:11434/v1', defModel: 'llama3.2', docUrl: 'https://ollama.com/' },
  { id: 'lmstudio', label: 'LM Studio', url: 'http://localhost:1234/v1', defModel: 'local-model', docUrl: 'https://lmstudio.ai/' },
  { id: 'deepseek', label: 'DeepSeek', url: 'https://api.deepseek.com/v1', defModel: 'deepseek-chat', docUrl: 'https://platform.deepseek.com/api_keys', keyHint: 'sk-...' },
  { id: 'openrouter', label: 'OpenRouter', url: 'https://openrouter.ai/api/v1', defModel: 'deepseek/deepseek-chat', docUrl: 'https://openrouter.ai/keys', keyHint: 'sk-or-...' },
  { id: 'groq', label: 'Groq', url: 'https://api.groq.com/openai/v1', defModel: 'llama-3.3-70b-versatile', docUrl: 'https://console.groq.com/keys', keyHint: 'gsk_...' },
  { id: 'openai', label: 'OpenAI', url: 'https://api.openai.com/v1', defModel: 'gpt-4o-mini', docUrl: 'https://platform.openai.com/api-keys', keyHint: 'sk-...' },
  { id: 'xai', label: 'xAI (Grok)', url: 'https://api.x.ai/v1', defModel: 'grok-3-mini', docUrl: 'https://console.x.ai/', keyHint: 'xai-...' },
  { id: 'mistral', label: 'Mistral', url: 'https://api.mistral.ai/v1', defModel: 'mistral-small-latest', docUrl: 'https://console.mistral.ai/api-keys/' },
  { id: 'custom', label: 'Custom', url: 'http://localhost:8080/v1', defModel: 'local-model', docUrl: 'https://github.com/tomekdot' },
];

/**
 * Helper to dynamically fetch active model IDs from any OpenAI-compatible endpoint
 * (GET /v1/models or GET /models), optionally passing a Bearer API key header.
 */
export async function fetchLocalModels(baseUrl: string, apiKey?: string): Promise<string[]> {
  try {
    const cleanUrl = baseUrl.trim().replace(/\/+$/, '');
    if (!cleanUrl) return [];
    const endpoint = cleanUrl.endsWith('/models')
      ? cleanUrl
      : cleanUrl.endsWith('/v1')
        ? `${cleanUrl}/models`
        : `${cleanUrl}/v1/models`;

    const headers: Record<string, string> = {};
    const cleanKey = (apiKey || '').trim();
    if (cleanKey && cleanKey !== 'local') {
      headers['Authorization'] = `Bearer ${cleanKey}`;
    }

    const res = await fetch(endpoint, { method: 'GET', headers });
    if (!res.ok) return [];
    const json = await res.json();
    if (Array.isArray(json.data)) {
      return json.data.map((m: { id: string }) => m.id).filter(Boolean);
    }
    return [];
  } catch {
    return [];
  }
}

/**
 * Returns localized name for provider.
 */
export function getProviderName(provider: AIProviderInfo, lang: 'en' | 'pl'): string {
  return lang === 'en' ? provider.nameEn : provider.namePl;
}

/**
 * Returns localized short name for provider.
 */
export function getProviderShortName(provider: AIProviderInfo, lang: 'en' | 'pl'): string {
  return lang === 'en' ? provider.shortNameEn : provider.shortNamePl;
}

/**
 * Returns localized placeholder for provider.
 */
export function getProviderPlaceholder(provider: AIProviderInfo, lang: 'en' | 'pl'): string {
  return lang === 'en' ? provider.placeholderEn : provider.placeholderPl;
}

/**
 * Returns localized doc label for provider.
 */
export function getProviderDocLabel(provider: AIProviderInfo, lang: 'en' | 'pl'): string {
  return lang === 'en' ? provider.docLabelEn : provider.docLabelPl;
}

/**
 * Returns localized model label.
 */
export function getModelLabel(model: AIModelOption, lang: 'en' | 'pl'): string {
  return lang === 'en' ? model.labelEn : model.labelPl;
}

const STORAGE_KEY_UNIFIED = 'tomekdot_custom_ai_api_key';
const STORAGE_KEY_LEGACY = 'tomekdot_custom_gemini_api_key';
const STORAGE_MODEL_KEY = 'tomekdot_custom_ai_model';
const STORAGE_PROVIDER_KEY = 'tomekdot_custom_ai_provider';
const STORAGE_BASE_URL_KEY = 'tomekdot_custom_ai_base_url';
const STORAGE_TOKEN_LIMIT_KEY = 'tomekdot_ai_session_token_limit';
const STORAGE_MAX_OUTPUT_TOKENS_KEY = 'tomekdot_ai_max_output_tokens';
const STORAGE_TOKENS_USED_KEY = 'tomekdot_ai_session_tokens_used';
const STORAGE_QUOTA_STATUS_KEY = 'tomekdot_ai_quota_status';

const STORAGE_REMEMBER_FLAG = 'tomekdot_ai_remember_flag';

export interface QuotaCheckStatus {
  valid: boolean;
  status: 'ok' | 'quota_exhausted' | 'invalid_key' | 'missing_key' | 'error';
  lang?: 'en' | 'pl';
  keyType?: string;
  endpointMode?: 'vertex' | 'studio';
  providerLabel?: string;
  resolvedModel?: string;
  availableModels?: string[];
  usingServerKey?: boolean;
  testTokensUsed?: number;
  quotaExhausted?: boolean;
  quotaInfo?: {
    tier: string;
    rpm: string;
    tpm: string;
    rpd: string;
  };
  apiDisabled?: boolean;
  message?: string;
  hint?: string;
  checkedAt?: string;
}

/**
 * Automatically inspects key string and determines which provider it belongs to.
 */
export function detectAIProvider(rawKey: string, explicitProvider?: AIProviderId): AIProviderInfo {
  if (explicitProvider && explicitProvider !== 'unknown' && PROVIDERS_CONFIG[explicitProvider]) {
    return PROVIDERS_CONFIG[explicitProvider];
  }

  const trimmed = (rawKey || '').trim();
  if (!trimmed) {
    return PROVIDERS_CONFIG.unknown;
  }

  // 1. Anthropic Claude keys (must be checked BEFORE generic sk- prefix!)
  if (isClaudeKey(trimmed)) {
    return PROVIDERS_CONFIG.claude;
  }

  // 2. Custom OpenAI / Groq keys
  if (trimmed.startsWith('sk-') || trimmed.startsWith('gsk_')) {
    return PROVIDERS_CONFIG.custom;
  }

  // 3. Google Gemini keys (starts with AIza... or AQ.... or any non-empty Google Cloud key format)
  if (/^AIza/i.test(trimmed) || /^AQ\./i.test(trimmed) || trimmed.length >= 15) {
    return PROVIDERS_CONFIG.gemini;
  }

  return PROVIDERS_CONFIG.gemini;
}

// Session-only in-memory storage (default when "Remember on this device" is unchecked)
let inMemoryAiKey = '';
let inMemoryAiModel = '';
let inMemoryAiProvider: AIProviderId = 'unknown';
let inMemoryAiBaseUrl = '';

/**
 * Masks an API key showing only the last 4 characters (e.g. "•••4tGw").
 */
export function maskLast4(rawKey: string): string {
  const clean = (rawKey || '').trim();
  if (!clean) return '••••';
  if (clean.length <= 4) return '••••';
  return `•••${clean.slice(-4)}`;
}

/**
 * Checks whether an entered key prefix conflicts with the currently selected provider.
 */
export function detectKeyProviderMismatch(
  rawKey: string,
  selectedProvider: AIProviderId
): 'ok' | 'mismatch_gemini' | 'mismatch_claude' | 'mismatch_openai' | 'too_short' {
  const k = (rawKey || '').trim();
  if (!k) return 'ok';
  if (selectedProvider === 'gemini') {
    if (/^sk-ant-/i.test(k)) return 'mismatch_claude';
    if (/^(sk-|gsk_)/i.test(k)) return 'mismatch_openai';
    if (k.length < 15) return 'too_short';
    return 'ok';
  }
  if (selectedProvider === 'claude') {
    if (/^(AIza|AQ\.)/i.test(k)) return 'mismatch_gemini';
    if (/^(sk-(?!ant-)|gsk_)/i.test(k)) return 'mismatch_openai';
    if (!/^sk-ant-/i.test(k) && k.length < 15) return 'too_short';
    return 'ok';
  }
  return 'ok';
}

/**
 * Returns true ONLY if the user explicitly opted in to persist their AI key in localStorage.
 */
export function isAiKeyRemembered(): boolean {
  try {
    return (
      localStorage.getItem(STORAGE_REMEMBER_FLAG) === '1' &&
      Boolean(localStorage.getItem(STORAGE_KEY_UNIFIED) || localStorage.getItem(STORAGE_KEY_LEGACY))
    );
  } catch {
    return false;
  }
}

/**
 * Retrieves the currently saved universal AI API key (in-memory session first, then localStorage).
 */
export function getLocalAIKey(): string {
  if (inMemoryAiKey) return inMemoryAiKey.trim();
  try {
    const key = localStorage.getItem(STORAGE_KEY_UNIFIED) ||
      localStorage.getItem(STORAGE_KEY_LEGACY) ||
      '';
    return key.trim();
  } catch {
    return '';
  }
}

/**
 * Retrieves the selected model ID for the active key.
 */
export function getLocalAIModel(): string {
  try {
    const raw = (
      inMemoryAiModel ||
      localStorage.getItem(STORAGE_MODEL_KEY) ||
      ''
    ).trim();
    if (!raw) return '';
    const clean = raw.replace(/^models\//i, '');
    if (/^gemini-/i.test(clean) || clean === 'latest' || clean === 'unknown') {
      return normalizeGeminiModel(clean);
    }
    return clean;
  } catch {
    return inMemoryAiModel || '';
  }
}

/**
 * Retrieves the custom provider ID if explicitly chosen.
 */
export function getLocalAIProvider(): AIProviderId {
  if (inMemoryAiProvider && inMemoryAiProvider !== 'unknown' && PROVIDERS_CONFIG[inMemoryAiProvider]) {
    return inMemoryAiProvider;
  }
  try {
    const val = (localStorage.getItem(STORAGE_PROVIDER_KEY) || '') as AIProviderId;
    if (val && PROVIDERS_CONFIG[val]) return val;
  } catch {}
  return 'unknown';
}

/**
 * Retrieves custom base URL if configured (e.g. for Ollama, LM Studio, xAI, custom proxy).
 */
export function getLocalAIBaseUrl(): string {
  if (inMemoryAiBaseUrl) return inMemoryAiBaseUrl;
  try {
    return localStorage.getItem(STORAGE_BASE_URL_KEY) || '';
  } catch {
    return '';
  }
}

/**
 * Saves universal AI key, selected model, provider override, and custom Base URL.
 * Defaults to memory-only for the current session unless sessionOnly is explicitly false.
 */
export function setLocalAIKey(
  key: string, 
  sessionOnly = true, 
  customModel?: string, 
  customProvider?: AIProviderId,
  customBaseUrl?: string
): void {
  const trimmedKey = (key || '').trim();
  const provider = customProvider || detectAIProvider(trimmedKey).id;
  const providerConfig = PROVIDERS_CONFIG[provider] || PROVIDERS_CONFIG.unknown;
  const rawModel = (customModel || '').trim();
  const normalizedModel =
    rawModel && (provider === 'gemini' || /^gemini-/i.test(rawModel))
      ? normalizeGeminiModel(rawModel)
      : rawModel;
  const model = normalizedModel || providerConfig.defaultModel || GEMINI_DEFAULT_MODEL;
  const baseUrl = (customBaseUrl || '').trim();

  inMemoryAiKey = trimmedKey;
  inMemoryAiProvider = provider;
  inMemoryAiModel = model;
  inMemoryAiBaseUrl = baseUrl;

  try {
    // Always clear legacy sessionStorage copies so secrets stay strictly in JS memory unless Remember is opted-in
    sessionStorage.removeItem(STORAGE_KEY_UNIFIED);
    sessionStorage.removeItem(STORAGE_KEY_LEGACY);
    sessionStorage.removeItem(STORAGE_PROVIDER_KEY);
    sessionStorage.removeItem(STORAGE_MODEL_KEY);
    sessionStorage.removeItem(STORAGE_BASE_URL_KEY);

    if (sessionOnly) {
      localStorage.removeItem(STORAGE_REMEMBER_FLAG);
      localStorage.removeItem(STORAGE_KEY_UNIFIED);
      localStorage.removeItem(STORAGE_KEY_LEGACY);
      localStorage.removeItem(STORAGE_PROVIDER_KEY);
      localStorage.removeItem(STORAGE_MODEL_KEY);
      localStorage.removeItem(STORAGE_BASE_URL_KEY);
    } else {
      localStorage.setItem(STORAGE_REMEMBER_FLAG, '1');
      localStorage.setItem(STORAGE_KEY_UNIFIED, trimmedKey);
      localStorage.setItem(STORAGE_KEY_LEGACY, trimmedKey);
      localStorage.setItem(STORAGE_PROVIDER_KEY, provider);
      if (model) localStorage.setItem(STORAGE_MODEL_KEY, model);
      if (baseUrl) {
        localStorage.setItem(STORAGE_BASE_URL_KEY, baseUrl);
      } else {
        localStorage.removeItem(STORAGE_BASE_URL_KEY);
      }
    }
  } catch (e) {
    console.warn('Could not update AI config storage', e);
  }
}

/**
 * Clears the stored AI API key & config from memory and all storage.
 */
export function clearLocalAIKey(): void {
  inMemoryAiKey = '';
  inMemoryAiModel = '';
  inMemoryAiProvider = 'unknown';
  inMemoryAiBaseUrl = '';

  try {
    localStorage.removeItem(STORAGE_REMEMBER_FLAG);
    localStorage.removeItem(STORAGE_KEY_UNIFIED);
    localStorage.removeItem(STORAGE_KEY_LEGACY);
    localStorage.removeItem(STORAGE_PROVIDER_KEY);
    localStorage.removeItem(STORAGE_MODEL_KEY);
    localStorage.removeItem(STORAGE_BASE_URL_KEY);
    sessionStorage.removeItem(STORAGE_KEY_UNIFIED);
    sessionStorage.removeItem(STORAGE_KEY_LEGACY);
    sessionStorage.removeItem(STORAGE_PROVIDER_KEY);
    sessionStorage.removeItem(STORAGE_MODEL_KEY);
    sessionStorage.removeItem(STORAGE_BASE_URL_KEY);
    localStorage.removeItem(STORAGE_QUOTA_STATUS_KEY);
  } catch (e) {
    console.warn('Could not clear API key', e);
  }
}

export function getSessionTokenLimit(): number | null {
  try {
    const raw = localStorage.getItem(STORAGE_TOKEN_LIMIT_KEY);
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : null;
  } catch {
    return null;
  }
}

export function setSessionTokenLimit(limit: number | null): void {
  try {
    if (limit !== null && Number.isFinite(limit) && limit > 0) {
      localStorage.setItem(STORAGE_TOKEN_LIMIT_KEY, String(Math.floor(limit)));
    } else {
      localStorage.removeItem(STORAGE_TOKEN_LIMIT_KEY);
    }
  } catch {}
}

export function getMaxOutputTokens(): number | null {
  try {
    const raw = localStorage.getItem(STORAGE_MAX_OUTPUT_TOKENS_KEY);
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : null;
  } catch {
    return null;
  }
}

export function setMaxOutputTokens(maxTokens: number | null): void {
  try {
    if (maxTokens !== null && Number.isFinite(maxTokens) && maxTokens > 0) {
      localStorage.setItem(STORAGE_MAX_OUTPUT_TOKENS_KEY, String(Math.floor(maxTokens)));
    } else {
      localStorage.removeItem(STORAGE_MAX_OUTPUT_TOKENS_KEY);
    }
  } catch {}
}

export function getSessionTokensUsed(): number {
  try {
    const raw = localStorage.getItem(STORAGE_TOKENS_USED_KEY);
    const n = raw ? Number(raw) : 0;
    return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
  } catch {
    return 0;
  }
}

export function addSessionTokensUsed(tokens: number): number {
  const current = getSessionTokensUsed();
  const next = current + Math.max(0, Math.floor(tokens || 0));
  try {
    localStorage.setItem(STORAGE_TOKENS_USED_KEY, String(next));
  } catch {}
  return next;
}

export function resetSessionTokensUsed(): void {
  try {
    localStorage.setItem(STORAGE_TOKENS_USED_KEY, '0');
  } catch {}
}

export function isSessionQuotaExhausted(): boolean {
  const limit = getSessionTokenLimit();
  if (limit === null) return false;
  return getSessionTokensUsed() >= limit;
}

export function getSavedQuotaStatus(): QuotaCheckStatus | null {
  try {
    const raw = localStorage.getItem(STORAGE_QUOTA_STATUS_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setSavedQuotaStatus(status: QuotaCheckStatus | null): void {
  try {
    if (status) {
      localStorage.setItem(STORAGE_QUOTA_STATUS_KEY, JSON.stringify(status));
    } else {
      localStorage.removeItem(STORAGE_QUOTA_STATUS_KEY);
    }
  } catch {}
}

// Backward compatibility exports
export const getLocalGeminiApiKey = getLocalAIKey;
export const setLocalGeminiApiKey = (key: string, sessionOnly = true) => setLocalAIKey(key, sessionOnly);
export const clearLocalGeminiApiKey = clearLocalAIKey;
