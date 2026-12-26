import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import modelsSnapshot from '../models.snapshot.json';
import {
  CLAUDE_DEFAULT_MODEL,
  GEMINI_DEFAULT_MODEL,
  MODEL_CATALOG,
} from '../ai-models';

describe('aiModelsSnapshot', () => {
  it('contains valid defaults present in each provider model list', () => {
    assert.ok(modelsSnapshot.gemini.models.length > 0);
    assert.ok(modelsSnapshot.claude.models.length > 0);
    assert.ok(modelsSnapshot.gemini.models.includes(GEMINI_DEFAULT_MODEL));
    assert.ok(modelsSnapshot.claude.models.includes(CLAUDE_DEFAULT_MODEL));
  });

  it('keeps MODEL_CATALOG synced with models.snapshot.json', () => {
    const geminiIds = MODEL_CATALOG.filter((m) => m.provider === 'gemini').map((m) => m.id);
    const claudeIds = MODEL_CATALOG.filter((m) => m.provider === 'claude').map((m) => m.id);
    assert.deepEqual(geminiIds, modelsSnapshot.gemini.models);
    assert.deepEqual(claudeIds, modelsSnapshot.claude.models);
    assert.equal(MODEL_CATALOG.find((m) => m.provider === 'gemini' && m.default)?.id, GEMINI_DEFAULT_MODEL);
    assert.equal(MODEL_CATALOG.find((m) => m.provider === 'claude' && m.default)?.id, CLAUDE_DEFAULT_MODEL);
  });

  it('keeps README.md sync markers and weekly workflow intact', () => {
    const readme = fs.readFileSync(path.resolve(process.cwd(), 'README.md'), 'utf-8');
    assert.ok(readme.includes('<!-- AI-MODELS-TABLE:START -->'));
    assert.ok(readme.includes('<!-- AI-MODELS-TABLE:END -->'));

    const workflow = fs.readFileSync(
      path.resolve(process.cwd(), '.github/workflows/sync-ai-models.yml'),
      'utf-8'
    );
    assert.match(workflow, /cron:\s*"0 6 \* \* 1"/);
    assert.match(workflow, /npm run models:sync/);
  });
});
