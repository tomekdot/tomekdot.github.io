/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, RefObject } from 'react';

/**
 * Keeps full-screen mobile `.modal--sheet` dialogs fitted to `window.visualViewport`
 * across Chrome and Firefox (portrait & landscape, top or bottom collapsible address
 * bars, and on-screen software keyboards) without frame thrashing or layout jumps.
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

    let lastHeightPx = 0;
    let lastOffsetTopPx = 0;
    let wasSheet = false;
    let rafId = 0;

    const applyViewport = () => {
      rafId = 0;
      const target = sheetRef.current;
      if (!target) return;

      if (!isSheetViewport() || !vv) {
        if (wasSheet || lastHeightPx !== 0 || lastOffsetTopPx !== 0) {
          target.style.height = '';
          target.style.maxHeight = '';
          target.style.transform = '';
          lastHeightPx = 0;
          lastOffsetTopPx = 0;
          wasSheet = false;
        }
        return;
      }

      wasSheet = true;
      const nextHeightPx = Math.max(240, Math.round(vv.height));
      const rawOffsetTop = Math.max(0, Math.round(vv.offsetTop));
      const nextOffsetTopPx = rawOffsetTop > 1 ? rawOffsetTop : 0;

      // Ignore 1px rounding jitter during browser toolbar collapse animations
      if (
        lastHeightPx !== 0 &&
        Math.abs(nextHeightPx - lastHeightPx) <= 1 &&
        Math.abs(nextOffsetTopPx - lastOffsetTopPx) <= 1
      ) {
        return;
      }

      lastHeightPx = nextHeightPx;
      lastOffsetTopPx = nextOffsetTopPx;
      const nextHeight = `${nextHeightPx}px`;
      target.style.height = nextHeight;
      target.style.maxHeight = nextHeight;
      target.style.transform = nextOffsetTopPx > 0 ? `translateY(${nextOffsetTopPx}px)` : '';
      onViewportResize?.();
    };

    const scheduleSync = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(applyViewport);
    };

    applyViewport();

    vv?.addEventListener('resize', scheduleSync);
    vv?.addEventListener('scroll', scheduleSync);
    window.addEventListener('resize', scheduleSync);
    window.addEventListener('orientationchange', scheduleSync);

    return () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      vv?.removeEventListener('resize', scheduleSync);
      vv?.removeEventListener('scroll', scheduleSync);
      window.removeEventListener('resize', scheduleSync);
      window.removeEventListener('orientationchange', scheduleSync);
      const target = sheetRef.current;
      if (target) {
        target.style.height = '';
        target.style.maxHeight = '';
        target.style.transform = '';
      }
    };
  }, [isActive, sheetRef, onViewportResize]);
}
