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
        el.style.height = '';
        el.style.maxHeight = '';
        el.style.transform = '';
      }
      return;
    }

    const vv = window.visualViewport;
    const isSheetViewport = () =>
      window.matchMedia('(max-width: 639px), (max-height: 520px)').matches;

    const syncViewport = () => {
      const target = sheetRef.current;
      if (!target) return;

      if (!isSheetViewport() || !vv) {
        target.style.height = '';
        target.style.maxHeight = '';
        target.style.transform = '';
        return;
      }

      const nextHeight = Math.max(240, Math.round(vv.height));
      const nextOffsetTop = Math.max(0, Math.round(vv.offsetTop));

      target.style.height = `${nextHeight}px`;
      target.style.maxHeight = `${nextHeight}px`;
      target.style.transform = nextOffsetTop > 0 ? `translateY(${nextOffsetTop}px)` : '';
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
