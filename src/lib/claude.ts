// claude.ts
// Zero-SDK Anthropic Messages API client for backend proxy and direct browser fallback.

import {
  CLAUDE_DEFAULT_MODEL,
  MODEL_CATALOG,
  attemptTimeoutMs,
  makeDeadline,
  pickBestError,
  splitCompleteSseLines,
} from './ai-models';

export const ANTHROPIC_MESSAGES_URL = 'https://api.anthropic.com/v1/messages';
export const ANTHROPIC_MODELS_URL = 'https://api.anthropic.com/v1/models?limit=100';
export const ANTHROPIC_VERSION = '2023-06-01';

export interface ClaudeMessageInput {
  role: string;
  content?: string;
  text?: string;
}

export interface ClaudeUsage {
  promptTokens: number;
  candidatesTokens: number;
  totalTokens: number;
}

export interface ClaudeCallResult {
  text: string;
  model: string;
  usage: ClaudeUsage;
}

export function isClaudeKey(apiKey?: string | null): boolean {
  return /^sk-ant-/i.test((apiKey || '').trim());
}

export function isClaudeRequest(
  provider?: string | null,
  apiKey?: string | null,
  model?: string | null
): boolean {
  const cleanProvider = (provider || '').trim().toLowerCase();
  if (cleanProvider === 'claude' || cleanProvider === 'anthropic') return true;
  if (isClaudeKey(apiKey)) return true;
  if (/^claude-/i.test((model || '').trim())) return true;
  return false;
}

export function claudeHeaders(apiKey: string, opts?: { browser?: boolean }): Record<string, string> {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    'x-api-key': (apiKey || '').trim(),
    'anthropic-version': ANTHROPIC_VERSION,
  };
  if (opts?.browser) {
    headers['anthropic-dangerous-direct-browser-access'] = 'true';
  }
  return headers;
}

export function toClaudeMessages(
  messages: ClaudeMessageInput[]
): Array<{ role: 'user' | 'assistant'; content: string }> {
  const converted: Array<{ role: 'user' | 'assistant'; content: string }> = [];

  for (const raw of messages || []) {
    const text = String(raw?.content ?? raw?.text ?? '').trim();
    if (!text) continue;
    const role: 'user' | 'assistant' =
      raw?.role === 'assistant' || raw?.role === 'model' ? 'assistant' : 'user';

    const prev = converted[converted.length - 1];
    if (prev && prev.role === role) {
      prev.content = `${prev.content}\n\n${text}`;
    } else {
      converted.push({ role, content: text });
    }
  }

  // Anthropic Messages API requires conversation history to start with a 'user' message
  if (converted.length > 0 && converted[0].role === 'assistant') {
    converted.unshift({ role: 'user', content: 'Continue.' });
  }

  return converted;
}

export function resolveClaudeModels(requestedModel?: string | null): string[] {
  const clean = (requestedModel || '').trim();
  const knownClaudeIds = MODEL_CATALOG
    .filter((m) => m.provider === 'claude')
    .map((m) => m.id);

  const primary = /^claude-/i.test(clean) ? clean : CLAUDE_DEFAULT_MODEL;
  return Array.from(new Set([primary, CLAUDE_DEFAULT_MODEL, ...knownClaudeIds]));
}

export function clampMaxTokens(maxOutputTokens?: number | null): number {
  if (!maxOutputTokens || !Number.isFinite(maxOutputTokens) || maxOutputTokens <= 0) {
    return 4096;
  }
  return Math.min(Math.max(Math.floor(maxOutputTokens), 16), 32768);
}

export interface ClaudeSseLineResult {
  done?: boolean;
  resolvedModel?: string;
  promptTokens?: number;
  candidatesTokens?: number;
  textDelta?: string;
  error?: {
    status: number;
    message: string;
  };
}

export function parseClaudeSseLine(rawLine: string): ClaudeSseLineResult | null {
  const trimmed = String(rawLine || '').trim();
  if (!trimmed.startsWith('data:')) return null;
  const jsonStr = trimmed.slice(5).trim();
  if (!jsonStr) return null;
  if (jsonStr === '[DONE]') return { done: true };

  let evt: any;
  try {
    evt = JSON.parse(jsonStr);
  } catch {
    return null;
  }

  if (evt?.type === 'message_start') {
    return {
      ...(evt.message?.model ? { resolvedModel: String(evt.message.model) } : {}),
      ...(typeof evt.message?.usage?.input_tokens === 'number'
        ? { promptTokens: evt.message.usage.input_tokens }
        : {}),
    };
  }

  if (evt?.type === 'content_block_delta' && evt?.delta?.type === 'text_delta' && evt?.delta?.text) {
    return { textDelta: String(evt.delta.text) };
  }

  if (evt?.type === 'message_delta' && typeof evt?.usage?.output_tokens === 'number') {
    return { candidatesTokens: evt.usage.output_tokens };
  }

  if (evt?.type === 'error' && evt?.error) {
    const status =
      evt.error.type === 'overloaded_error' ? 529 : evt.error.type === 'rate_limit_error' ? 429 : 500;
    return {
      error: {
        status,
        message: String(evt.error.message || 'Claude stream error'),
      },
    };
  }

  return null;
}

function makeClaudeHttpError(status: number, bodyText: string): Error & {
  status: number;
  provider: 'claude';
  isTimeout?: boolean;
} {
  let message = bodyText || `Anthropic HTTP ${status}`;
  try {
    const parsed = JSON.parse(bodyText);
    if (parsed?.error?.message) {
      message = String(parsed.error.message);
    } else if (parsed?.message) {
      message = String(parsed.message);
    }
  } catch {
    // plain text
  }
  const err: any = new Error(message);
  err.status = status;
  err.provider = 'claude';
  if (status === 504) err.isTimeout = true;
  return err;
}

export function shouldTryNextClaudeModel(err: any): boolean {
  const status = Number(err?.status || err?.code || 0);
  const msg = String(err?.message || '').toLowerCase();
  if (status === 401 || status === 403 || msg.includes('authentication') || msg.includes('invalid x-api-key')) {
    return false;
  }
  if (status === 429 && (msg.includes('credit balance') || msg.includes('billing'))) {
    return false;
  }
  if (status === 404 || status === 503 || status === 529 || status === 504 || err?.isTimeout || msg.includes('not_found') || msg.includes('overloaded')) {
    return true;
  }
  if (status === 400 && msg.includes('model')) {
    return true;
  }
  return false;
}

export function claudeErrorRank(err: any): number {
  const status = Number(err?.status || err?.code || 0);
  const msg = String(err?.message || '').toLowerCase();
  if (status === 401 || status === 403 || msg.includes('x-api-key') || msg.includes('authentication')) return 100;
  if (status === 429 || msg.includes('rate_limit') || msg.includes('credit balance')) return 80;
  if (status === 529 || status === 503 || msg.includes('overloaded')) return 60;
  if (status === 504 || err?.isTimeout || msg.includes('timed out') || msg.includes('timeout')) return 50;
  if (status === 400) return 30;
  if (status === 404) return 20;
  return 10;
}

function combineAbortSignal(outer: AbortSignal | undefined, timeoutMs: number): {
  signal: AbortSignal;
  cleanup: () => void;
  wasTimeout: () => boolean;
} {
  const controller = new AbortController();
  let timedOut = false;

  const onOuterAbort = () => controller.abort(outer?.reason);
  if (outer) {
    if (outer.aborted) {
      controller.abort(outer.reason);
    } else {
      outer.addEventListener('abort', onOuterAbort, { once: true });
    }
  }

  const timer = setTimeout(() => {
    timedOut = true;
    const timeoutErr: any = new Error(`Claude request timed out after ${timeoutMs}ms`);
    timeoutErr.status = 504;
    timeoutErr.isTimeout = true;
    controller.abort(timeoutErr);
  }, timeoutMs);

  return {
    signal: controller.signal,
    wasTimeout: () => timedOut,
    cleanup: () => {
      clearTimeout(timer);
      if (outer) outer.removeEventListener('abort', onOuterAbort);
    },
  };
}

export async function callClaude(params: {
  apiKey: string;
  model?: string | null;
  messages: ClaudeMessageInput[];
  systemInstruction?: string;
  maxOutputTokens?: number | null;
  browser?: boolean;
  signal?: AbortSignal;
}): Promise<ClaudeCallResult> {
  const { apiKey, model, messages, systemInstruction, maxOutputTokens, browser, signal } = params;
  const convertedMessages = toClaudeMessages(messages);
  if (convertedMessages.length === 0) {
    throw makeClaudeHttpError(400, 'Messages payload cannot be empty.');
  }

  const candidates = resolveClaudeModels(model);
  const deadline = makeDeadline(75000);
  const errors: any[] = [];

  for (const candidateModel of candidates) {
    if (signal?.aborted || deadline.isExpired()) break;

    const timeout = deadline.attemptMs(candidateModel, false) || attemptTimeoutMs(candidateModel, false);
    const abortHandle = combineAbortSignal(signal, timeout);

    try {
      const payload: Record<string, any> = {
        model: candidateModel,
        max_tokens: clampMaxTokens(maxOutputTokens),
        messages: convertedMessages,
      };
      if (systemInstruction && systemInstruction.trim()) {
        payload.system = systemInstruction;
      }

      const res = await fetch(ANTHROPIC_MESSAGES_URL, {
        method: 'POST',
        headers: claudeHeaders(apiKey, { browser }),
        body: JSON.stringify(payload),
        signal: abortHandle.signal,
      });

      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        const httpErr = makeClaudeHttpError(res.status, errBody);
        errors.push(httpErr);
        if (!shouldTryNextClaudeModel(httpErr)) {
          throw httpErr;
        }
        continue;
      }

      const data: any = await res.json();
      const blocks = Array.isArray(data?.content) ? data.content : [];
      const text = blocks
        .filter((b: any) => b?.type === 'text' && typeof b?.text === 'string')
        .map((b: any) => b.text)
        .join('');

      const promptTokens = Number(data?.usage?.input_tokens ?? 0);
      const candidatesTokens = Number(data?.usage?.output_tokens ?? 0);

      return {
        text,
        model: String(data?.model || candidateModel),
        usage: {
          promptTokens,
          candidatesTokens,
          totalTokens: promptTokens + candidatesTokens,
        },
      };
    } catch (err: any) {
      if (signal?.aborted && !abortHandle.wasTimeout()) {
        throw err;
      }
      if (abortHandle.wasTimeout()) {
        const timeoutErr: any = new Error(`Claude ${candidateModel} timed out after ${timeout}ms`);
        timeoutErr.status = 504;
        timeoutErr.isTimeout = true;
        timeoutErr.provider = 'claude';
        errors.push(timeoutErr);
        continue;
      }
      errors.push(err);
      if (!shouldTryNextClaudeModel(err)) {
        throw err;
      }
    } finally {
      abortHandle.cleanup();
    }
  }

  throw pickBestError(errors, claudeErrorRank) || makeClaudeHttpError(500, 'Anthropic Claude request failed.');
}

export async function streamClaude(params: {
  apiKey: string;
  model?: string | null;
  messages: ClaudeMessageInput[];
  systemInstruction?: string;
  maxOutputTokens?: number | null;
  browser?: boolean;
  signal?: AbortSignal;
  onChunk: (delta: string, model: string) => void;
}): Promise<ClaudeCallResult> {
  const { apiKey, model, messages, systemInstruction, maxOutputTokens, browser, signal, onChunk } = params;
  const convertedMessages = toClaudeMessages(messages);
  if (convertedMessages.length === 0) {
    throw makeClaudeHttpError(400, 'Messages payload cannot be empty.');
  }

  const candidates = resolveClaudeModels(model);
  const deadline = makeDeadline(75000);
  const errors: any[] = [];

  for (const candidateModel of candidates) {
    if (signal?.aborted || deadline.isExpired()) break;

    const timeout = deadline.attemptMs(candidateModel, true) || attemptTimeoutMs(candidateModel, true);
    const abortHandle = combineAbortSignal(signal, timeout);
    let streamedAny = false;

    try {
      const payload: Record<string, any> = {
        model: candidateModel,
        max_tokens: clampMaxTokens(maxOutputTokens),
        messages: convertedMessages,
        stream: true,
      };
      if (systemInstruction && systemInstruction.trim()) {
        payload.system = systemInstruction;
      }

      const res = await fetch(ANTHROPIC_MESSAGES_URL, {
        method: 'POST',
        headers: claudeHeaders(apiKey, { browser }),
        body: JSON.stringify(payload),
        signal: abortHandle.signal,
      });

      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        const httpErr = makeClaudeHttpError(res.status, errBody);
        errors.push(httpErr);
        if (!shouldTryNextClaudeModel(httpErr)) {
          throw httpErr;
        }
        continue;
      }

      if (!res.body) {
        const emptyErr = makeClaudeHttpError(500, 'Empty response stream from Anthropic API.');
        errors.push(emptyErr);
        continue;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let accumulated = '';
      let resolvedModel = candidateModel;
      let promptTokens = 0;
      let candidatesTokens = 0;

      const processLine = (trimmed: string) => {
        const parsed = parseClaudeSseLine(trimmed);
        if (!parsed || parsed.done) return;

        if (parsed.resolvedModel) resolvedModel = parsed.resolvedModel;
        if (parsed.promptTokens !== undefined) promptTokens = parsed.promptTokens;
        if (parsed.candidatesTokens !== undefined) candidatesTokens = parsed.candidatesTokens;

        if (parsed.textDelta) {
          streamedAny = true;
          accumulated += parsed.textDelta;
          onChunk(parsed.textDelta, resolvedModel);
        }

        if (parsed.error) {
          const streamErr: any = new Error(parsed.error.message);
          streamErr.status = parsed.error.status;
          streamErr.provider = 'claude';
          throw streamErr;
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const { lines, rest } = splitCompleteSseLines(buffer);
        buffer = rest;
        for (const line of lines) {
          processLine(line.trim());
        }
      }

      if (buffer.trim()) {
        processLine(buffer.trim());
      }

      return {
        text: accumulated,
        model: resolvedModel,
        usage: {
          promptTokens,
          candidatesTokens,
          totalTokens: promptTokens + candidatesTokens,
        },
      };
    } catch (err: any) {
      if (streamedAny) {
        throw err;
      }
      if (signal?.aborted && !abortHandle.wasTimeout()) {
        throw err;
      }
      if (abortHandle.wasTimeout()) {
        const timeoutErr: any = new Error(`Claude stream ${candidateModel} timed out after ${timeout}ms`);
        timeoutErr.status = 504;
        timeoutErr.isTimeout = true;
        timeoutErr.provider = 'claude';
        errors.push(timeoutErr);
        continue;
      }
      errors.push(err);
      if (!shouldTryNextClaudeModel(err)) {
        throw err;
      }
    } finally {
      abortHandle.cleanup();
    }
  }

  throw pickBestError(errors, claudeErrorRank) || makeClaudeHttpError(500, 'Anthropic Claude stream failed.');
}

export async function listClaudeModels(
  apiKey: string,
  opts?: { browser?: boolean; signal?: AbortSignal }
): Promise<string[]> {
  const abortHandle = combineAbortSignal(opts?.signal, 10000);
  try {
    const res = await fetch(ANTHROPIC_MODELS_URL, {
      method: 'GET',
      headers: claudeHeaders(apiKey, { browser: opts?.browser }),
      signal: abortHandle.signal,
    });

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw makeClaudeHttpError(res.status, body);
    }

    const json: any = await res.json().catch(() => ({}));
    const list = Array.isArray(json?.data) ? json.data : [];
    return list.map((m: any) => String(m?.id || '')).filter(Boolean);
  } finally {
    abortHandle.cleanup();
  }
}
