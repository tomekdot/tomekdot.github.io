import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { THEMES, isValidThemeMode, resolveTheme } from '../themeManager';

describe('themeManager', () => {
  it('validates allowed theme mode strings', () => {
    assert.equal(isValidThemeMode('auto'), true);
    assert.equal(isValidThemeMode('night'), true);
    assert.equal(isValidThemeMode('morning'), true);
    assert.equal(isValidThemeMode('day'), true);
    assert.equal(isValidThemeMode('evening'), true);
    assert.equal(isValidThemeMode('midnight'), false);
    assert.equal(isValidThemeMode(null), false);
  });

  it('resolves explicit themes with clamped background lightness and valid metadata', () => {
    for (const name of ['night', 'morning', 'day', 'evening'] as const) {
      const resolved = resolveTheme(name);
      assert.equal(resolved.name, name);
      assert.equal(resolved.mode, name);
      assert.ok(resolved.bg[2] <= 34);
      assert.deepEqual(resolved.ac, THEMES[name].ac);
    }
  });

  it('resolves auto mode to a valid named theme', () => {
    const auto = resolveTheme('auto');
    assert.equal(auto.mode, 'auto');
    assert.ok(['night', 'morning', 'day', 'evening'].includes(auto.name));
  });
});
