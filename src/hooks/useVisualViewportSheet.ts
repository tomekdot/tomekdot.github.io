/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, RefObject } from 'react';

/**
 * Keeps full-screen mobile `.modal--sheet` dialogs fitted to `window.visualViewport`
 * when an on-screen software keyboard appears on iOS/Android, ensuring pinned
 * composers stay visible and the message log retains usable vertical space.
 */
export function useVisualViewportSheet(
  isActive: boolean,
  sheetRef: RefObject<HTMLElement | null>,
  onViewportResize?: () => void
) {
  useEffect(() => {
    const el = sheetRef.current;
    if (!isActive || !el || typeof window === 'undefined') {
      if (el) {
        if (el.style.height) el.style.height = '';
        if (el.style.maxHeight) el.style.maxHeight = '';
        if (el.style.transform) el.style.transform = '';
      }
      return;
    }

    const vv = window.visualViewport;
    const isSheetViewport = () =>
      window.matchMedia('(max-width: 639px), (max-height: 520px)').matches;

    let lastHeight = '';
    let lastTransform = '';
    let wasSheet = false;

    const syncViewport = () => {
      const target = sheetRef.current;
      if (!target) return;

      if (!isSheetViewport() || !vv) {
        if (wasSheet || lastHeight !== '' || lastTransform !== '') {
          target.style.height = '';
          target.style.maxHeight = '';
          target.style.transform = '';
          lastHeight = '';
          lastTransform = '';
          wasSheet = false;
        }
        return;
      }

      wasSheet = true;
      const nextHeight = `${Math.max(240, Math.round(vv.height))}px`;
      const nextOffsetTop = Math.max(0, Math.round(vv.offsetTop));
      const nextTransform = nextOffsetTop > 0 ? `translateY(${nextOffsetTop}px)` : '';

      if (nextHeight === lastHeight && nextTransform === lastTransform) {
        return;
      }

      lastHeight = nextHeight;
      lastTransform = nextTransform;
      target.style.height = nextHeight;
      target.style.maxHeight = nextHeight;
      target.style.transform = nextTransform;
      onViewportResize?.();
    };

    syncViewport();

    vv?.addEventListener('resize', syncViewport);
    vv?.addEventListener('scroll', syncViewport);
    window.addEventListener('resize', syncViewport);

    return () => {
      vv?.removeEventListener('resize', syncViewport);
      vv?.removeEventListener('scroll', syncViewport);
      window.removeEventListener('resize', syncViewport);
      const target = sheetRef.current;
      if (target) {
        target.style.height = '';
        target.style.maxHeight = '';
        target.style.transform = '';
      }
    };
  }, [isActive, sheetRef, onViewportResize]);
}
