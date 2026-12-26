import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  clearLocalAIKey,
  detectAIProvider,
  detectKeyProviderMismatch,
  getLocalAIKey,
  maskLast4,
  setLocalAIKey,
} from '../apiKeyStorage';

describe('apiKeyStorage', () => {
  it('masks API keys down to their trailing 4 characters', () => {
    assert.equal(maskLast4('AIzaSyFakeExampleKey1234'), '•••1234');
    assert.equal(maskLast4('short'), '•••hort');
    assert.equal(maskLast4('abcd'), '••••');
    assert.equal(maskLast4(''), '••••');
  });

  it('detects provider prefixes and mismatches accurately', () => {
    assert.equal(detectAIProvider('AIzaSyExampleKey').id, 'gemini');
    assert.equal(detectAIProvider('sk-ant-api03-example').id, 'claude');
    assert.equal(detectAIProvider('gsk_exampleKey').id, 'custom');
    assert.equal(detectKeyProviderMismatch('sk-ant-api03-example', 'gemini'), 'mismatch_claude');
    assert.equal(detectKeyProviderMismatch('AIzaSyExampleKey', 'gemini'), 'ok');
  });

  it('keeps keys in memory by default and clears cleanly', () => {
    clearLocalAIKey();
    setLocalAIKey('AIzaSyMemoryOnly9999', true);
    assert.equal(getLocalAIKey(), 'AIzaSyMemoryOnly9999');
    clearLocalAIKey();
    assert.equal(getLocalAIKey(), '');
  });
});
