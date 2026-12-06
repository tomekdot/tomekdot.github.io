/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const TRIGGER_SELECTOR = '[data-tip], button[aria-label], a[aria-label], [role="button"][aria-label]';

export default function GlobalTooltip() {
  const [tooltipState, setTooltipState] = useState<{
    text: string;
    trigger: HTMLElement;
    visible: boolean;
  } | null>(null);
  const [coords, setCoords] = useState<{ x: number; y: number } | null>(null);

  const timerRef = useRef<number | null>(null);
  const activeTriggerRef = useRef<HTMLElement | null>(null);
  const tooltipElRef = useRef<HTMLDivElement | null>(null);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const hideTooltip = () => {
    clearTimer();
    activeTriggerRef.current = null;
    setTooltipState(null);
    setCoords(null);
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const isIconOnlyControl = (el: HTMLElement): boolean => {
      if (el.tagName === 'SELECT' || el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') return false;
      // Visible text node or non-sr-only text means the control already has a visible label
      const clone = el.cloneNode(true) as HTMLElement;
      clone.querySelectorAll('.sr-only, svg, [aria-hidden="true"]').forEach((node) => node.remove());
      const visibleText = (clone.textContent || '').trim();
      return visibleText.length === 0;
    };

    const readTriggerText = (el: HTMLElement): string => {
      if (el.hasAttribute('data-no-tip')) return '';
      if (el.tagName === 'SELECT' || el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') return '';
      const tip = el.getAttribute('data-tip');
      if (tip && tip.trim()) return tip.trim();
      const aria = el.getAttribute('aria-label');
      if (aria && aria.trim() && isIconOnlyControl(el)) return aria.trim();
      return '';
    };

    const isOccludedByModal = (el: HTMLElement): boolean => {
      const modals = document.querySelectorAll('[aria-modal="true"]');
      if (modals.length === 0) return false;
      const topModal = modals[modals.length - 1];
      return !topModal.contains(el);
    };

    const scheduleShow = (trigger: HTMLElement, immediate = false) => {
      if (isOccludedByModal(trigger)) {
        hideTooltip();
        return;
      }
      const text = readTriggerText(trigger);
      if (!text) return;
      clearTimer();
      activeTriggerRef.current = trigger;

      const showNow = () => {
        if (!trigger.isConnected || isOccludedByModal(trigger)) {
          hideTooltip();
          return;
        }
        setTooltipState({ text, trigger, visible: true });
      };

      if (immediate) {
        showNow();
      } else {
        timerRef.current = window.setTimeout(showNow, 400);
      }
    };

    const onPointerOver = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      if (!(e.target instanceof Element)) return;
      const trigger = e.target.closest(TRIGGER_SELECTOR) as HTMLElement | null;
      if (!trigger || isOccludedByModal(trigger)) {
        if (activeTriggerRef.current) hideTooltip();
        return;
      }
      if (trigger === activeTriggerRef.current) return;
      scheduleShow(trigger, false);
    };

    const onPointerOut = (e: PointerEvent) => {
      const trigger = activeTriggerRef.current;
      if (!trigger) return;
      const related = e.relatedTarget as Node | null;
      if (related && trigger.contains(related)) return;
      hideTooltip();
    };

    const onFocusIn = (e: FocusEvent) => {
      if (!(e.target instanceof Element)) return;
      const trigger = e.target.closest(TRIGGER_SELECTOR) as HTMLElement | null;
      if (!trigger || isOccludedByModal(trigger)) return;
      let isFocusVisible = false;
      try {
        isFocusVisible = trigger.matches(':focus-visible');
      } catch {
        isFocusVisible = false;
      }
      if (!isFocusVisible) return;
      scheduleShow(trigger, false);
    };

    const onFocusOut = () => {
      hideTooltip();
    };

    const onPointerDown = () => {
      hideTooltip();
    };

    const onClick = () => {
      hideTooltip();
    };

    const onScroll = () => {
      hideTooltip();
    };

    const onWheel = () => {
      hideTooltip();
    };

    const onResize = () => {
      hideTooltip();
    };

    const onNavChange = () => {
      hideTooltip();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        hideTooltip();
      }
    };

    const onWindowBlur = () => {
      hideTooltip();
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        hideTooltip();
      }
    };

    let lastModalCount = document.querySelectorAll('[aria-modal="true"]').length;

    // Hide immediately if hovered element is removed or occluded by a newly opened modal
    const mo = new MutationObserver(() => {
      const currentModalCount = document.querySelectorAll('[aria-modal="true"]').length;
      if (currentModalCount !== lastModalCount) {
        lastModalCount = currentModalCount;
        hideTooltip();
        return;
      }
      const active = activeTriggerRef.current;
      if (active && (!active.isConnected || isOccludedByModal(active))) {
        hideTooltip();
      }
    });
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-modal', 'aria-hidden'] });

    const onTouchStart = () => {
      hideTooltip();
    };

    document.addEventListener('pointerover', onPointerOver, true);
    document.addEventListener('pointerout', onPointerOut, true);
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('touchstart', onTouchStart, { capture: true, passive: true });
    document.addEventListener('click', onClick, true);
    document.addEventListener('focusin', onFocusIn, true);
    document.addEventListener('focusout', onFocusOut, true);
    document.addEventListener('scroll', onScroll, true);
    document.addEventListener('wheel', onWheel, { capture: true, passive: true });
    window.addEventListener('resize', onResize);
    window.addEventListener('hashchange', onNavChange);
    window.addEventListener('popstate', onNavChange);
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('blur', onWindowBlur);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      clearTimer();
      mo.disconnect();
      document.removeEventListener('pointerover', onPointerOver, true);
      document.removeEventListener('pointerout', onPointerOut, true);
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('touchstart', onTouchStart, true);
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('focusin', onFocusIn, true);
      document.removeEventListener('focusout', onFocusOut, true);
      document.removeEventListener('scroll', onScroll, true);
      document.removeEventListener('wheel', onWheel, true);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('hashchange', onNavChange);
      window.removeEventListener('popstate', onNavChange);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('blur', onWindowBlur);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  useLayoutEffect(() => {
    if (!tooltipState || !tooltipElRef.current) {
      setCoords(null);
      return;
    }

    const { trigger } = tooltipState;
    if (!trigger.isConnected) {
      hideTooltip();
      return;
    }

    const modals = document.querySelectorAll('[aria-modal="true"]');
    if (modals.length > 0 && !modals[modals.length - 1].contains(trigger)) {
      hideTooltip();
      return;
    }

    const r = trigger.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) {
      hideTooltip();
      return;
    }

    const hitEl = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (
      hitEl &&
      !trigger.contains(hitEl) &&
      !hitEl.contains(trigger) &&
      hitEl !== tooltipElRef.current
    ) {
      hideTooltip();
      return;
    }

    const t = tooltipElRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const gap = 8;

    const overlapsBox = (
      px: number,
      py: number,
      box: { left: number; right: number; top: number; bottom: number },
      pad = 2
    ) =>
      px < box.right + pad &&
      px + t.width > box.left - pad &&
      py < box.bottom + pad &&
      py + t.height > box.top - pad;

    const headingRects = Array.from(document.querySelectorAll('h1, h2, h3'))
      .map((el) => el.getBoundingClientRect())
      .filter((hr) => hr.width > 0 && hr.height > 0 && hr.bottom >= 0 && hr.top <= vh);

    const overlapsHeading = (px: number, py: number) =>
      headingRects.some((hr) => overlapsBox(px, py, hr, 4));

    const clampX = (rawX: number) => Math.max(8, Math.min(vw - t.width - 8, rawX));
    const clampY = (rawY: number) => Math.max(8, Math.min(vh - t.height - 8, rawY));

    const preferredX = clampX(r.right > vw - 120 ? r.right - t.width : r.left);
    const belowY = r.bottom + gap;
    const aboveY = r.top - t.height - gap;
    const midY = clampY(r.top + (r.height - t.height) / 2);
    const leftX = r.left - t.width - gap;
    const rightX = r.right + gap;

    const candidates: Array<{ x: number; y: number }> = [
      ...(belowY + t.height <= vh - 8 ? [{ x: preferredX, y: belowY }] : []),
      ...(aboveY >= 8 ? [{ x: preferredX, y: aboveY }] : []),
      ...(leftX >= 8 ? [{ x: leftX, y: midY }] : []),
      ...(rightX + t.width <= vw - 8 ? [{ x: rightX, y: midY }] : []),
    ].filter((pos) => !overlapsBox(pos.x, pos.y, r, 2));

    const finalPos =
      candidates.find((pos) => !overlapsHeading(pos.x, pos.y)) ||
      candidates[0] ||
      null;

    if (!finalPos) {
      hideTooltip();
      return;
    }

    setCoords(finalPos);
  }, [tooltipState]);

  if (!tooltipState || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      ref={tooltipElRef}
      role="tooltip"
      aria-hidden={!coords}
      className="global-tooltip"
      style={{
        transform: coords ? `translate3d(${Math.round(coords.x)}px, ${Math.round(coords.y)}px, 0)` : 'translate3d(-9999px, -9999px, 0)',
        opacity: coords ? 1 : 0,
      }}
    >
      {tooltipState.text}
    </div>,
    document.body
  );
}
