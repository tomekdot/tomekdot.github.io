/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type DetectedOS = 'macos' | 'ios' | 'windows' | 'linux' | 'chromeos' | 'android' | 'other';

export interface NavigatorLike {
  userAgentData?: { platform?: string; mobile?: boolean };
  platform?: string;
  userAgent?: string;
  maxTouchPoints?: number;
}

export interface PlatformShortcutInfo {
  os: DetectedOS;
  isApple: boolean;
  /** Short modifier symbol/label shown in compact UI badges ("⌘" or "Ctrl"). */
  modifier: '⌘' | 'Ctrl';
  /** Formats a primary shortcut like format('K') -> "⌘K" or "Ctrl+K". */
  format: (key: string) => string;
  /** Value for HTML aria-keyshortcuts attribute matching the actual key listener. */
  ariaKeyShortcuts: (key: string) => string;
}

/**
 * Detects the visitor's OS using Chromium Client Hints first, falling back to
 * navigator.platform (including iPadOS 13+ desktop mode) and userAgent.
 */
export function detectOS(nav?: NavigatorLike): DetectedOS {
  const target = nav ?? (typeof navigator !== 'undefined' ? (navigator as NavigatorLike) : undefined);
  if (!target) return 'other';

  const chPlatform = (target.userAgentData?.platform || '').toLowerCase();
  const legacyPlatform = (target.platform || '').toLowerCase();
  const ua = (target.userAgent || '').toLowerCase();
  const touchPoints = target.maxTouchPoints ?? 0;

  if (chPlatform) {
    if (chPlatform.includes('macos') || chPlatform.includes('mac os')) {
      return touchPoints > 1 ? 'ios' : 'macos';
    }
    if (chPlatform.includes('ios')) return 'ios';
    if (chPlatform.includes('win')) return 'windows';
    if (chPlatform.includes('chrome os') || chPlatform.includes('chromeos') || chPlatform.includes('cros')) {
      return 'chromeos';
    }
    if (chPlatform.includes('android')) return 'android';
    if (chPlatform.includes('linux')) return 'linux';
  }

  if (legacyPlatform) {
    if (/^(?:iphone|ipad|ipod)/.test(legacyPlatform)) return 'ios';
    if (legacyPlatform.includes('mac')) {
      return touchPoints > 1 ? 'ios' : 'macos';
    }
    if (legacyPlatform.includes('win')) return 'windows';
    if (legacyPlatform.includes('cros')) return 'chromeos';
    if (legacyPlatform.includes('android')) return 'android';
    if (legacyPlatform.includes('linux')) {
      return ua.includes('android') ? 'android' : ua.includes('cros') ? 'chromeos' : 'linux';
    }
  }

  if (ua) {
    if (/iphone|ipad|ipod/.test(ua)) return 'ios';
    if (/macintosh|mac os x/.test(ua)) return touchPoints > 1 ? 'ios' : 'macos';
    if (/windows nt|win64|win32/.test(ua)) return 'windows';
    if (/cros/.test(ua)) return 'chromeos';
    if (/android/.test(ua)) return 'android';
    if (/linux/.test(ua)) return 'linux';
  }

  return 'other';
}

export function getPlatformShortcutInfo(nav?: NavigatorLike): PlatformShortcutInfo {
  const os = detectOS(nav);
  const isApple = os === 'macos' || os === 'ios';
  const modifier: '⌘' | 'Ctrl' = isApple ? '⌘' : 'Ctrl';

  return {
    os,
    isApple,
    modifier,
    format: (key: string) => {
      const normalized = key.toUpperCase();
      return isApple ? `⌘${normalized}` : `Ctrl+${normalized}`;
    },
    ariaKeyShortcuts: (key: string) => {
      const normalized = key.toUpperCase();
      return isApple ? `Meta+${normalized} Control+${normalized}` : `Control+${normalized} Meta+${normalized}`;
    },
  };
}
