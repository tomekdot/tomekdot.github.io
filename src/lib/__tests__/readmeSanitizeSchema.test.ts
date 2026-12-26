import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { readmeSanitizeSchema } from '../readmeSanitizeSchema';

describe('readmeSanitizeSchema', () => {
  it('strips dangerous executable and embedding tags', () => {
    for (const tag of ['script', 'style', 'iframe', 'object', 'embed', 'form', 'input']) {
      assert.ok(readmeSanitizeSchema.strip?.includes(tag), `expected ${tag} in strip list`);
      assert.ok(!readmeSanitizeSchema.tagNames?.includes(tag), `expected ${tag} absent from tagNames`);
    }
  });

  it('allows safe documentation elements and strict URL protocols only', () => {
    for (const tag of ['details', 'summary', 'kbd', 'table', 'pre', 'code', 'picture', 'source', 'img', 'a']) {
      assert.ok(readmeSanitizeSchema.tagNames?.includes(tag), `expected ${tag} in tagNames`);
    }
    assert.deepEqual(readmeSanitizeSchema.protocols?.href, ['http', 'https', 'mailto']);
    assert.deepEqual(readmeSanitizeSchema.protocols?.src, ['http', 'https']);
    assert.equal(readmeSanitizeSchema.clobberPrefix, 'readme-');
  });
});
