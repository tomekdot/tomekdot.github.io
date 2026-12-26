import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { detectOS, getPlatformShortcutInfo } from '../platformShortcut';

describe('platformShortcut', () => {
  it('detects Windows and formats Ctrl+K', () => {
    const info = getPlatformShortcutInfo({
      userAgentData: { platform: 'Windows' },
      platform: 'Win32',
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
    });
    assert.equal(info.os, 'windows');
    assert.equal(info.isApple, false);
    assert.equal(info.modifier, 'Ctrl');
    assert.equal(info.format('k'), 'Ctrl+K');
    assert.equal(info.format('v'), 'Ctrl+V');
  });

  it('detects macOS and formats ⌘K', () => {
    const info = getPlatformShortcutInfo({
      userAgentData: { platform: 'macOS' },
      platform: 'MacIntel',
      maxTouchPoints: 0,
    });
    assert.equal(info.os, 'macos');
    assert.equal(info.isApple, true);
    assert.equal(info.modifier, '⌘');
    assert.equal(info.format('k'), '⌘K');
    assert.equal(info.format('v'), '⌘V');
  });

  it('detects iPadOS 13+ reporting MacIntel with touch points as iOS/Apple', () => {
    const os = detectOS({ platform: 'MacIntel', maxTouchPoints: 5 });
    assert.equal(os, 'ios');
    assert.equal(getPlatformShortcutInfo({ platform: 'MacIntel', maxTouchPoints: 5 }).isApple, true);
  });

  it('detects Linux, ChromeOS, and Android accurately and uses Ctrl', () => {
    assert.equal(
      getPlatformShortcutInfo({ userAgentData: { platform: 'Linux' }, platform: 'Linux x86_64' }).os,
      'linux'
    );
    assert.equal(
      getPlatformShortcutInfo({ platform: 'Linux x86_64', userAgent: 'Mozilla/5.0 (X11; CrOS x86_64)' }).os,
      'chromeos'
    );
    assert.equal(
      getPlatformShortcutInfo({ platform: 'Linux armv8l', userAgent: 'Mozilla/5.0 (Linux; Android 14)' }).os,
      'android'
    );
    assert.equal(
      getPlatformShortcutInfo({ userAgentData: { platform: 'Linux' } }).format('k'),
      'Ctrl+K'
    );
  });

  it('falls back to Ctrl+K safely when navigator info is missing', () => {
    const info = getPlatformShortcutInfo({});
    assert.equal(info.os, 'other');
    assert.equal(info.isApple, false);
    assert.equal(info.format('k'), 'Ctrl+K');
  });
});
