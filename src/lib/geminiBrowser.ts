/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Zero-SDK Google Gemini REST/SSE client for static browser hosting (e.g. GitHub Pages).
// Supports both Google AI Studio ("AIza...") and Vertex AI Express ("AQ....") API keys.

import {
  GEMINI_DEFAULT_MODEL,
  attemptTimeoutMs,
  formatCleanAiError,
  geminiErrorRank,
  makeDeadline,
  normalizeGeminiModel,
  pickBestError,
  resolveModelForMode,
  splitCompleteSseLines,
} from './ai-models';
export { formatCleanAiError };

export interface GeminiMessageInput {
  role: string;
  content?: string;
  text?: string;
}

export interface GeminiUsage {
  promptTokens: number;
  candidatesTokens: number;
  totalTokens: number;
}

export interface GeminiGroundingSource {
  title: string;
  uri: string;
}

export interface GeminiCallResult {
  text: string;
  model: string;
  endpointMode: 'studio' | 'vertex';
  usage: GeminiUsage;
  groundingSources?: GeminiGroundingSource[];
}

export function isVertexExpressKey(apiKey?: string | null): boolean {
  return /^AQ\./i.test((apiKey || '').trim());
}

function clampMaxTokens(maxOutputTokens?: number | null): number | undefined {
  if (!maxOutputTokens || !Number.isFinite(maxOutputTokens) || maxOutputTokens <= 0) {
    return undefined;
  }
  return Math.min(Math.max(Math.floor(maxOutputTokens), 16), 32768);
}

function toGeminiContents(
  messages: GeminiMessageInput[]
): Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> {
  const converted: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];

  for (const raw of messages || []) {
    const text = String(raw?.content ?? raw?.text ?? '').trim();
    if (!text) continue;
    const role: 'user' | 'model' =
      raw?.role === 'assistant' || raw?.role === 'model' ? 'model' : 'user';

    const prev = converted[converted.length - 1];
    if (prev && prev.role === role) {
      prev.parts.push({ text });
    } else {
      converted.push({ role, parts: [{ text }] });
    }
  }

  if (converted.length > 0 && converted[0].role === 'model') {
    converted.unshift({ role: 'user', parts: [{ text: 'Continue.' }] });
  }

  return converted;
}

function geminiEndpointUrl(
  model: string,
  action: 'generateContent' | 'streamGenerateContent',
  useVertex: boolean
): string {
  const encodedModel = encodeURIComponent(model);
  const base = useVertex
    ? `https://aiplatform.googleapis.com/v1/publishers/google/models/${encodedModel}`
    : `https://generativelanguage.googleapis.com/v1beta/models/${encodedModel}`;
  return action === 'streamGenerateContent' ? `${base}:${action}?alt=sse` : `${base}:${action}`;
}

function makeGeminiHttpError(status: number, bodyText: string): Error & {
  status: number;
  provider: 'gemini';
  rawBody?: string;
  isTimeout?: boolean;
} {
  let message = bodyText || `Gemini HTTP ${status}`;
  try {
    const parsed = JSON.parse(bodyText);
    if (parsed?.error) {
      message = JSON.stringify({ error: { code: parsed.error.code || status, message: parsed.error.message, details: parsed.error.details } });
    } else if (parsed?.message) {
      message = String(parsed.message);
    }
  } catch {
    // keep raw message
  }
  const err: any = new Error(message);
  err.status = status;
  err.provider = 'gemini';
  err.rawBody = bodyText;
  if (status === 504) err.isTimeout = true;
  return err;
}

function shouldTryNextGeminiModel(err: any): boolean {
  const status = Number(err?.status || err?.code || 0);
  const msg = String(err?.message || '').toLowerCase();
  if (
    status === 401 ||
    status === 403 ||
    msg.includes('api_key_invalid') ||
    msg.includes('api key not valid') ||
    msg.includes('permission_denied') ||
    msg.includes('unauthenticated')
  ) {
    return false;
  }
  if (status === 429 || msg.includes('resource_exhausted') || msg.includes('quota')) {
    return false;
  }
  if (
    status === 404 ||
    status === 500 ||
    status === 503 ||
    status === 504 ||
    err?.isTimeout ||
    msg.includes('not found') ||
    msg.includes('not supported') ||
    msg.includes('overloaded')
  ) {
    return true;
  }
  if (status === 400 && msg.includes('model')) {
    return true;
  }
  return false;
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
    const timeoutErr: any = new Error(`Gemini request timed out after ${timeoutMs}ms`);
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

function buildPayload(
  contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }>,
  systemInstruction?: string,
  maxOutputTokens?: number | null,
  enableSearch = false
): Record<string, any> {
  const payload: Record<string, any> = { contents };
  if (systemInstruction && systemInstruction.trim()) {
    payload.systemInstruction = { parts: [{ text: systemInstruction.trim() }] };
  }
  const maxTokens = clampMaxTokens(maxOutputTokens);
  if (maxTokens) {
    payload.generationConfig = { maxOutputTokens: maxTokens };
  }
  if (enableSearch) {
    payload.tools = [{ google_search: {} }];
  }
  return payload;
}

function collectGroundingSources(
  candidate: any,
  map: Map<string, GeminiGroundingSource>
) {
  const gChunks = candidate?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(gChunks)) return;
  for (const gc of gChunks) {
    const uri = gc?.web?.uri;
    if (typeof uri === 'string' && /^https?:\/\//i.test(uri) && !map.has(uri)) {
      map.set(uri, { uri, title: String(gc?.web?.title || uri) });
    }
  }
}

function extractTextFromCandidate(candidate: any): string {
  const parts = Array.isArray(candidate?.content?.parts) ? candidate.content.parts : [];
  return parts
    .filter((p: any) => typeof p?.text === 'string' && !p?.thought)
    .map((p: any) => p.text)
    .join('');
}

export interface GeminiSseLineResult {
  done?: boolean;
  textDelta?: string;
  groundingSources?: GeminiGroundingSource[];
  usage?: {
    promptTokens?: number;
    candidatesTokens?: number;
    totalTokens?: number;
  };
  error?: {
    code: number;
    message: string;
  };
}

export function parseGeminiSseLine(rawLine: string): GeminiSseLineResult | null {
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

  if (evt?.error) {
    return {
      error: {
        code: Number(evt.error.code || 500),
        message: String(evt.error.message || 'Gemini stream error'),
      },
    };
  }

  const gMap = new Map<string, GeminiGroundingSource>();
  collectGroundingSources(evt?.candidates?.[0], gMap);
  const groundingSources = Array.from(gMap.values());
  const textDelta = extractTextFromCandidate(evt?.candidates?.[0]);

  const usage = evt?.usageMetadata
    ? {
        promptTokens:
          typeof evt.usageMetadata.promptTokenCount === 'number'
            ? evt.usageMetadata.promptTokenCount
            : undefined,
        candidatesTokens:
          typeof evt.usageMetadata.candidatesTokenCount === 'number'
            ? evt.usageMetadata.candidatesTokenCount
            : undefined,
        totalTokens:
          typeof evt.usageMetadata.totalTokenCount === 'number'
            ? evt.usageMetadata.totalTokenCount
            : undefined,
      }
    : undefined;

  return {
    ...(textDelta ? { textDelta } : {}),
    ...(groundingSources.length > 0 ? { groundingSources } : {}),
    ...(usage ? { usage } : {}),
  };
}

export async function callGeminiBrowser(params: {
  apiKey: string;
  model?: string | null;
  messages: GeminiMessageInput[];
  systemInstruction?: string;
  maxOutputTokens?: number | null;
  enableSearch?: boolean;
  signal?: AbortSignal;
}): Promise<GeminiCallResult> {
  const { apiKey, model, messages, systemInstruction, maxOutputTokens, enableSearch = false, signal } = params;
  const contents = toGeminiContents(messages);
  if (contents.length === 0) {
    throw makeGeminiHttpError(400, 'Messages payload cannot be empty.');
  }

  const useVertex = isVertexExpressKey(apiKey);
  const endpointMode: 'studio' | 'vertex' = useVertex ? 'vertex' : 'studio';
  const candidates = resolveModelForMode(model || GEMINI_DEFAULT_MODEL, useVertex);
  const deadline = makeDeadline(75000);
  const errors: any[] = [];

  for (const candidateModel of candidates) {
    if (signal?.aborted || deadline.isExpired()) break;

    const timeout = deadline.attemptMs(candidateModel, false) || attemptTimeoutMs(candidateModel, false);
    const abortHandle = combineAbortSignal(signal, timeout);

    try {
      const url = geminiEndpointUrl(candidateModel, 'generateContent', useVertex);
      const wantSearch = Boolean(enableSearch && !useVertex);
      const requestHeaders = {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey.trim(),
      };
      let res = await fetch(url, {
        method: 'POST',
        headers: requestHeaders,
        body: JSON.stringify(buildPayload(contents, systemInstruction, maxOutputTokens, wantSearch)),
        signal: abortHandle.signal,
      });

      if (!res.ok && wantSearch && res.status === 400) {
        const errCheck = await res.text().catch(() => '');
        if (/tool|search|grounding/i.test(errCheck)) {
          res = await fetch(url, {
            method: 'POST',
            headers: requestHeaders,
            body: JSON.stringify(buildPayload(contents, systemInstruction, maxOutputTokens, false)),
            signal: abortHandle.signal,
          });
        } else {
          const httpErr = makeGeminiHttpError(res.status, errCheck);
          errors.push(httpErr);
          if (!shouldTryNextGeminiModel(httpErr)) throw httpErr;
          continue;
        }
      }

      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        const httpErr = makeGeminiHttpError(res.status, errBody);
        errors.push(httpErr);
        if (!shouldTryNextGeminiModel(httpErr)) {
          throw httpErr;
        }
        continue;
      }

      const data: any = await res.json();
      const text = extractTextFromCandidate(data?.candidates?.[0]);
      const gMap = new Map<string, GeminiGroundingSource>();
      collectGroundingSources(data?.candidates?.[0], gMap);
      const groundingSources = Array.from(gMap.values()).slice(0, 6);
      const promptTokens = Number(data?.usageMetadata?.promptTokenCount ?? 0);
      const candidatesTokens = Number(data?.usageMetadata?.candidatesTokenCount ?? 0);
      const totalTokens = Number(data?.usageMetadata?.totalTokenCount ?? promptTokens + candidatesTokens);

      return {
        text,
        model: candidateModel,
        endpointMode,
        usage: { promptTokens, candidatesTokens, totalTokens },
        ...(groundingSources.length > 0 ? { groundingSources } : {}),
      };
    } catch (err: any) {
      if (signal?.aborted && !abortHandle.wasTimeout()) throw err;
      if (abortHandle.wasTimeout()) {
        const timeoutErr: any = new Error(`Gemini ${candidateModel} timed out after ${timeout}ms`);
        timeoutErr.status = 504;
        timeoutErr.isTimeout = true;
        timeoutErr.provider = 'gemini';
        errors.push(timeoutErr);
        continue;
      }
      errors.push(err);
      if (!shouldTryNextGeminiModel(err)) throw err;
    } finally {
      abortHandle.cleanup();
    }
  }

  throw pickBestError(errors, geminiErrorRank) || makeGeminiHttpError(500, 'Gemini API request failed.');
}

export async function streamGeminiBrowser(params: {
  apiKey: string;
  model?: string | null;
  messages: GeminiMessageInput[];
  systemInstruction?: string;
  maxOutputTokens?: number | null;
  enableSearch?: boolean;
  signal?: AbortSignal;
  onChunk: (delta: string, model: string, endpointMode: 'studio' | 'vertex') => void;
}): Promise<GeminiCallResult> {
  const { apiKey, model, messages, systemInstruction, maxOutputTokens, enableSearch = true, signal, onChunk } = params;
  const contents = toGeminiContents(messages);
  if (contents.length === 0) {
    throw makeGeminiHttpError(400, 'Messages payload cannot be empty.');
  }

  const useVertex = isVertexExpressKey(apiKey);
  const endpointMode: 'studio' | 'vertex' = useVertex ? 'vertex' : 'studio';
  const candidates = resolveModelForMode(model || GEMINI_DEFAULT_MODEL, useVertex);
  const deadline = makeDeadline(75000);
  const errors: any[] = [];

  for (const candidateModel of candidates) {
    if (signal?.aborted || deadline.isExpired()) break;

    const timeout = deadline.attemptMs(candidateModel, true) || attemptTimeoutMs(candidateModel, true);
    const abortHandle = combineAbortSignal(signal, timeout);
    let streamedAny = false;

    try {
      const url = geminiEndpointUrl(candidateModel, 'streamGenerateContent', useVertex);
      const wantSearch = Boolean(enableSearch && !useVertex);
      const requestHeaders = {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey.trim(),
      };
      let res = await fetch(url, {
        method: 'POST',
        headers: requestHeaders,
        body: JSON.stringify(buildPayload(contents, systemInstruction, maxOutputTokens, wantSearch)),
        signal: abortHandle.signal,
      });

      if (!res.ok && wantSearch && res.status === 400) {
        const errCheck = await res.text().catch(() => '');
        if (/tool|search|grounding/i.test(errCheck)) {
          res = await fetch(url, {
            method: 'POST',
            headers: requestHeaders,
            body: JSON.stringify(buildPayload(contents, systemInstruction, maxOutputTokens, false)),
            signal: abortHandle.signal,
          });
        } else {
          const httpErr = makeGeminiHttpError(res.status, errCheck);
          errors.push(httpErr);
          if (!shouldTryNextGeminiModel(httpErr)) throw httpErr;
          continue;
        }
      }

      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        const httpErr = makeGeminiHttpError(res.status, errBody);
        errors.push(httpErr);
        if (!shouldTryNextGeminiModel(httpErr)) {
          throw httpErr;
        }
        continue;
      }

      if (!res.body) {
        const emptyErr = makeGeminiHttpError(500, 'Empty response stream from Gemini API.');
        errors.push(emptyErr);
        continue;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let accumulated = '';
      let promptTokens = 0;
      let candidatesTokens = 0;
      let totalTokens = 0;
      const gMap = new Map<string, GeminiGroundingSource>();

      const processLine = (trimmed: string) => {
        const parsed = parseGeminiSseLine(trimmed);
        if (!parsed || parsed.done) return;

        if (parsed.error) {
          throw makeGeminiHttpError(parsed.error.code, parsed.error.message);
        }

        if (parsed.groundingSources) {
          for (const src of parsed.groundingSources) {
            if (!gMap.has(src.uri)) gMap.set(src.uri, src);
          }
        }

        if (parsed.textDelta) {
          // Some REST chunks emit only delta; handle safely
          streamedAny = true;
          accumulated += parsed.textDelta;
          onChunk(parsed.textDelta, candidateModel, endpointMode);
        }

        if (parsed.usage) {
          if (parsed.usage.promptTokens !== undefined) promptTokens = parsed.usage.promptTokens;
          if (parsed.usage.candidatesTokens !== undefined) candidatesTokens = parsed.usage.candidatesTokens;
          totalTokens = parsed.usage.totalTokens ?? promptTokens + candidatesTokens;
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

      const groundingSources = Array.from(gMap.values()).slice(0, 6);

      return {
        text: accumulated,
        model: candidateModel,
        endpointMode,
        usage: {
          promptTokens,
          candidatesTokens,
          totalTokens: totalTokens || promptTokens + candidatesTokens,
        },
        ...(groundingSources.length > 0 ? { groundingSources } : {}),
      };
    } catch (err: any) {
      if (streamedAny) throw err;
      if (signal?.aborted && !abortHandle.wasTimeout()) throw err;
      if (abortHandle.wasTimeout()) {
        const timeoutErr: any = new Error(`Gemini stream ${candidateModel} timed out after ${timeout}ms`);
        timeoutErr.status = 504;
        timeoutErr.isTimeout = true;
        timeoutErr.provider = 'gemini';
        errors.push(timeoutErr);
        continue;
      }
      errors.push(err);
      if (!shouldTryNextGeminiModel(err)) throw err;
    } finally {
      abortHandle.cleanup();
    }
  }

  throw pickBestError(errors, geminiErrorRank) || makeGeminiHttpError(500, 'Gemini stream failed.');
}

export async function validateGeminiKeyBrowser(params: {
  apiKey: string;
  model?: string | null;
  signal?: AbortSignal;
}): Promise<{
  endpointMode: 'studio' | 'vertex';
  resolvedModel: string;
  availableModels: string[];
  testTokensUsed?: number;
}> {
  const { apiKey, model, signal } = params;
  const cleanKey = apiKey.trim();
  const useVertex = isVertexExpressKey(cleanKey);
  const endpointMode: 'studio' | 'vertex' = useVertex ? 'vertex' : 'studio';
  const targetModel = normalizeGeminiModel(model || GEMINI_DEFAULT_MODEL);

  if (!useVertex) {
    const abortHandle = combineAbortSignal(signal, 10000);
    try {
      const res = await fetch(
        'https://generativelanguage.googleapis.com/v1beta/models',
        {
          method: 'GET',
          headers: { 'x-goog-api-key': cleanKey },
          signal: abortHandle.signal,
        }
      );
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw makeGeminiHttpError(res.status, body);
      }
      const data: any = await res.json().catch(() => ({}));
      const list: string[] = Array.isArray(data?.models)
        ? data.models
            .map((m: any) => String(m?.name || '').replace(/^models\//, ''))
            .filter((id: string) => id.includes('gemini'))
        : [];
      return {
        endpointMode,
        resolvedModel: targetModel,
        availableModels: list.slice(0, 30),
      };
    } finally {
      abortHandle.cleanup();
    }
  }

  // Vertex AI Express ("AQ....") keys validate via minimal generateContent ping
  const res = await callGeminiBrowser({
    apiKey: cleanKey,
    model: targetModel,
    messages: [{ role: 'user', content: 'ok' }],
    maxOutputTokens: 16,
    signal,
  });

  return {
    endpointMode: 'vertex',
    resolvedModel: res.model,
    availableModels: [res.model],
    testTokensUsed: res.usage.totalTokens,
  };
}
