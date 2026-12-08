import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  CLAUDE_DEFAULT_MODEL,
  GEMINI_DEFAULT_MODEL,
  GEMINI_PRO_MODEL,
  formatAiErrorChatMarkdown,
  formatCleanAiError,
  geminiErrorRank,
  normalizeGeminiModel,
  parseServerSseBlock,
  pickBestError,
  resolveModelForMode,
  safeErrorSummary,
  scrubErrorSecrets,
  splitCompleteSseLines,
} from '../ai-models';
import { isClaudeRequest, parseClaudeSseLine, resolveClaudeModels } from '../claude';
import { isVertexExpressKey, parseGeminiSseLine } from '../geminiBrowser';

describe('AI model normalisation & fallback chains', () => {
  it('normalises blank, prefixed, legacy, and preview Gemini model names', () => {
    assert.equal(normalizeGeminiModel(''), GEMINI_DEFAULT_MODEL);
    assert.equal(normalizeGeminiModel(undefined), GEMINI_DEFAULT_MODEL);
    assert.equal(normalizeGeminiModel('models/gemini-3.5-flash-lite'), 'gemini-3.5-flash-lite');
    assert.equal(normalizeGeminiModel('gemini-2.5-flash'), 'gemini-3.5-flash-lite');
    assert.equal(normalizeGeminiModel('gemini-1.5-pro'), GEMINI_PRO_MODEL);
    assert.equal(normalizeGeminiModel('gemini-3.8-flash-preview'), 'gemini-3.8-flash');
    assert.equal(normalizeGeminiModel('gemini-4-neon'), 'gemini-4-neon');
  });

  it('returns deduplicated fallback chains with requested model first', () => {
    const chain = resolveModelForMode('gemini-4-neon');
    assert.equal(chain[0], 'gemini-4-neon');
    assert.ok(chain.includes('gemini-3.1-flash-lite'));
    assert.equal(new Set(chain).size, chain.length);

    const customChain = resolveModelForMode('gemini-custom-experimental');
    assert.equal(customChain[0], 'gemini-custom-experimental');
    assert.ok(customChain.includes('gemini-3.1-flash-lite'));
  });

  it('detects Claude requests and constructs deduplicated Claude fallback chains', () => {
    assert.equal(isClaudeRequest('claude', '', ''), true);
    assert.equal(isClaudeRequest(undefined, 'sk-ant-api03-secret', ''), true);
    assert.equal(isClaudeRequest(undefined, '', 'claude-sonnet-5-5'), true);
    assert.equal(isClaudeRequest('gemini', 'AIzaSyFakeKey', 'gemini-3.1-flash-lite'), false);

    const chain = resolveClaudeModels('claude-opus-5-5');
    assert.equal(chain[0], 'claude-opus-5-5');
    assert.ok(chain.includes(CLAUDE_DEFAULT_MODEL));
    assert.equal(new Set(chain).size, chain.length);
  });

  it('recognizes Vertex AI Express keys cleanly', () => {
    assert.equal(isVertexExpressKey('AQ.Ab8RN6Jexample123'), true);
    assert.equal(isVertexExpressKey('AIzaSyFakeKey123456'), false);
  });
});

describe('AI error formatting, secret scrubbing & ranking', () => {
  it('redacts Gemini, Vertex, Anthropic, Groq, and GitHub tokens from error text', () => {
    const dirty =
      'Failed key AIzaSyD_FakeToken12345678 and AQ.Ab8RN6J_SecretToken_99 and sk-ant-api03-abcdef123 and ghp_SuperSecretGitHubToken12';
    const clean = scrubErrorSecrets(dirty);
    assert.ok(!clean.includes('AIzaSy'));
    assert.ok(!clean.includes('AQ.Ab8RN6J'));
    assert.ok(!clean.includes('sk-ant-'));
    assert.ok(!clean.includes('ghp_'));
    assert.match(clean, /\[REDACTED_KEY\]/);
  });

  it('truncates long error text without splitting an https URL in half', () => {
    const longErr =
      'API error happened because service was disabled. Enable it at https://console.developers.google.com/apis/api/aiplatform.googleapis.com/overview?project=123456789012 after checking billing and permissions for the service account.';
    const summary = safeErrorSummary(longErr, 95);
    assert.ok(
      summary.includes('https://console.developers.google.com/apis/api/aiplatform.googleapis.com/overview?project=123456789012') ||
        !summary.includes('https://')
    );
  });

  it('formats 403 disabled Google Cloud API errors with clickable activation guidance', () => {
    const err = {
      status: 403,
      message: JSON.stringify({
        error: {
          code: 403,
          message:
            'Agent Platform API has not been used in project 822416646537 before or it is disabled. Enable it by visiting https://console.developers.google.com/apis/api/aiplatform.googleapis.com/overview?project=822416646537',
        },
      }),
    };
    const formatted = formatCleanAiError(err, 'en', 'gemini');
    assert.equal(formatted.code, 403);
    assert.equal(formatted.apiDisabled, true);
    assert.equal(formatted.invalidKey, true);
    assert.ok(formatted.hint?.includes('aiplatform.googleapis.com'));

    const md = formatAiErrorChatMarkdown(formatted, 'en');
    assert.ok(md.includes('Google Cloud API Disabled (403)'));
  });

  it('formats 429 quota exhaustion cleanly in PL and EN', () => {
    const errPl = formatCleanAiError({ status: 429, message: 'RESOURCE_EXHAUSTED' }, 'pl', 'gemini');
    const errEn = formatCleanAiError({ status: 429, message: 'RESOURCE_EXHAUSTED' }, 'en', 'gemini');
    assert.equal(errPl.code, 429);
    assert.equal(errPl.quotaExhausted, true);
    assert.match(errPl.message, /Wyczerpano limit/i);
    assert.match(errEn.message, /exhausted/i);
  });

  it('ranks root-cause auth/API-disabled errors above generic 404 fallback errors', () => {
    const best = pickBestError(
      [
        { status: 404, message: 'Model not found' },
        { status: 403, message: 'Generative Language API has not been used in project 123 before or it is disabled.' },
        { status: 504, message: 'Request timed out' },
      ],
      geminiErrorRank
    );
    assert.equal(best?.status, 403);
  });
});

describe('SSE stream parsers', () => {
  it('splits chunked SSE buffers preserving incomplete trailing lines', () => {
    const part1 = splitCompleteSseLines('data: {"a":1}\n\ndata: {"b":');
    assert.deepEqual(part1.lines, ['data: {"a":1}', '']);
    assert.equal(part1.rest, 'data: {"b":');

    const part2 = splitCompleteSseLines(`${part1.rest}2}\r\n`);
    assert.deepEqual(part2.lines, ['data: {"b":2}']);
    assert.equal(part2.rest, '');
  });

  it('parses server /api/ai/chat/stream event blocks', () => {
    const chunkEvt = parseServerSseBlock('event: chunk\ndata: {"text":"Hello ","model":"gemini-3.1-flash-lite"}');
    assert.equal(chunkEvt?.eventType, 'chunk');
    assert.equal(chunkEvt?.data.text, 'Hello ');

    const doneEvt = parseServerSseBlock(
      'event: done\ndata: {"usedModel":"gemini-3.1-flash-lite","usage":{"totalTokens":42}}'
    );
    assert.equal(doneEvt?.eventType, 'done');
    assert.equal(doneEvt?.data.usage.totalTokens, 42);

    assert.equal(parseServerSseBlock('event: ping\ndata: [DONE]'), null);
    assert.equal(parseServerSseBlock('event: chunk\ndata: {broken-json'), null);
  });

  it('parses Gemini SSE lines including deltas, grounding sources, usage, thought filtering, and errors', () => {
    const parsed = parseGeminiSseLine(
      'data: {"candidates":[{"content":{"parts":[{"thought":true,"text":"internal reasoning"},{"text":"Public answer"}]},"groundingMetadata":{"groundingChunks":[{"web":{"uri":"https://example.com","title":"Example"}}]}}],"usageMetadata":{"promptTokenCount":10,"candidatesTokenCount":5,"totalTokenCount":15}}'
    );
    assert.equal(parsed?.textDelta, 'Public answer');
    assert.equal(parsed?.groundingSources?.[0]?.uri, 'https://example.com');
    assert.equal(parsed?.usage?.totalTokens, 15);

    const streamErr = parseGeminiSseLine('data: {"error":{"code":503,"message":"Overloaded"}}');
    assert.equal(streamErr?.error?.code, 503);
    assert.equal(streamErr?.error?.message, 'Overloaded');

    assert.deepEqual(parseGeminiSseLine('data: [DONE]'), { done: true });
    assert.equal(parseGeminiSseLine(': keepalive'), null);
  });

  it('parses Claude SSE lines including message_start, text_delta, usage, and overloaded_error', () => {
    const start = parseClaudeSseLine(
      'data: {"type":"message_start","message":{"model":"claude-haiku-5-5","usage":{"input_tokens":18}}}'
    );
    assert.equal(start?.resolvedModel, 'claude-haiku-5-5');
    assert.equal(start?.promptTokens, 18);

    const delta = parseClaudeSseLine(
      'data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"World"}}'
    );
    assert.equal(delta?.textDelta, 'World');

    const msgDelta = parseClaudeSseLine(
      'data: {"type":"message_delta","usage":{"output_tokens":24}}'
    );
    assert.equal(msgDelta?.candidatesTokens, 24);

    const err = parseClaudeSseLine(
      'data: {"type":"error","error":{"type":"overloaded_error","message":"Try again shortly"}}'
    );
    assert.equal(err?.error?.status, 529);
  });
});
