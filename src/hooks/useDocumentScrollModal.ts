/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';

const DOC_SCROLL_QUERY = '(max-height: 520px), (max-width: 639px)';

let activeDocScrollLocks = 0;
let savedRootScrollY = 0;

function readMatchesDocScroll(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia(DOC_SCROLL_QUERY).matches;
}

function setRootScrollTopInstant(top: number) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const html = document.documentElement;
  const prevBehavior = html.style.scrollBehavior;
  html.style.scrollBehavior = 'auto';
  window.scrollTo(0, Math.max(0, top));
  html.style.scrollBehavior = prevBehavior;
}

function acquireDocScrollLock() {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  if (activeDocScrollLocks === 0) {
    savedRootScrollY = window.scrollY || window.pageYOffset || 0;
    document.documentElement.classList.add('modal-doc-scroll');
    document.body.classList.add('modal-doc-scroll');
    setRootScrollTopInstant(0);
  }
  activeDocScrollLocks += 1;
}

function releaseDocScrollLock() {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  if (activeDocScrollLocks <= 0) return;
  activeDocScrollLocks -= 1;
  if (activeDocScrollLocks === 0) {
    document.documentElement.classList.remove('modal-doc-scroll');
    document.body.classList.remove('modal-doc-scroll');
    const restoreY = savedRootScrollY;
    savedRootScrollY = 0;
    setRootScrollTopInstant(restoreY);
  }
}

/**
 * Enables native root-document scrolling for full-screen reader modals on compact
 * viewports (phone portrait & landscape). On Firefox for Android (GeckoView) and
 * other mobile browsers, only scrolling the document root collapses the dynamic
 * address/search toolbar — inner `position: fixed; overflow-y: auto` containers
 * keep the toolbar permanently pinned.
 */
export function useDocumentScrollModal(isActive: boolean): boolean {
  const [matchesCompact, setMatchesCompact] = useState<boolean>(() => readMatchesDocScroll());

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(DOC_SCROLL_QUERY);
    const onChange = () => setMatchesCompact(mq.matches);
    onChange();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, []);

  const enabled = isActive && matchesCompact;

  useEffect(() => {
    if (!enabled) return;
    acquireDocScrollLock();
    return () => {
      releaseDocScrollLock();
    };
  }, [enabled]);

  return enabled;
}

export function resetModalScrollTop(
  container: HTMLElement | null | undefined,
  isDocScroll: boolean
) {
  if (isDocScroll) {
    setRootScrollTopInstant(0);
    return;
  }
  if (container) {
    container.scrollTop = 0;
  }
}
