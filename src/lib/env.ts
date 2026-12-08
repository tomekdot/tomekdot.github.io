/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Flag indicating whether a backend proxy server is available.
 * On static hosting like GitHub Pages (tomekdot.github.io), there is no Node/Express backend.
 */
export const HAS_BACKEND: boolean =
  typeof window !== 'undefined' &&
  window.location.hostname !== 'tomekdot.github.io' &&
  !window.location.hostname.endsWith('github.io');
