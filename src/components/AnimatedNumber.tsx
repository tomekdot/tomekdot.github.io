import React, { useEffect, useRef, useState } from 'react';

export default function AnimatedNumber({ value }: { value: number }) {
  const spanRef = useRef<HTMLSpanElement | null>(null);
  const hasPlayedRef = useRef(false);
  const lastValueRef = useRef(value);
  // Real value is ALWAYS rendered in the DOM from the first render (SSR, off-screen, reduced motion, hidden tab).
  const [displayValue, setDisplayValue] = useState<number>(value);
  const [isAnimating, setIsAnimating] = useState(false);

  // Keep displayed value synced if the underlying stat changes.
  useEffect(() => {
    if (value !== lastValueRef.current) {
      lastValueRef.current = value;
      setIsAnimating(false);
      setDisplayValue(value);
    }
  }, [value]);

  // Progressive visual-only count-up when genuinely visible in an active, non-reduced-motion tab.
  useEffect(() => {
    if (typeof window === 'undefined' || hasPlayedRef.current || value <= 0) return;

    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced || document.hidden) {
      hasPlayedRef.current = true;
      setIsAnimating(false);
      setDisplayValue(value);
      return;
    }

    const el = spanRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      hasPlayedRef.current = true;
      return;
    }

    let animationFrameId = 0;
    let isCancelled = false;

    const snapToFinal = () => {
      if (animationFrameId) {
        window.cancelAnimationFrame(animationFrameId);
        animationFrameId = 0;
      }
      if (!isCancelled) {
        setIsAnimating(false);
        setDisplayValue(value);
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        hasPlayedRef.current = true;
        snapToFinal();
      }
    };

    const startCountUp = () => {
      if (hasPlayedRef.current || isCancelled || document.hidden) return;
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        hasPlayedRef.current = true;
        snapToFinal();
        return;
      }

      hasPlayedRef.current = true;
      setIsAnimating(true);
      setDisplayValue(0);

      let startTimestamp: number | null = null;
      const duration = 650;

      const step = (timestamp: number) => {
        if (isCancelled || document.hidden) {
          snapToFinal();
          return;
        }
        if (startTimestamp === null) startTimestamp = timestamp;
        const progress = Math.min((timestamp - startTimestamp) / duration, 1);
        const easeProgress = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
        const current = Math.round(easeProgress * value);
        setDisplayValue(current);

        if (progress < 1) {
          animationFrameId = window.requestAnimationFrame(step);
        } else {
          animationFrameId = 0;
          setIsAnimating(false);
          setDisplayValue(value);
        }
      };

      animationFrameId = window.requestAnimationFrame(step);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect();
          startCountUp();
        }
      },
      { threshold: 0.15 }
    );

    observer.observe(el);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      isCancelled = true;
      observer.disconnect();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (animationFrameId) window.cancelAnimationFrame(animationFrameId);
    };
  }, [value]);

  if (isAnimating) {
    return (
      <span ref={spanRef} className="tabular-nums">
        <span className="sr-only">{value}</span>
        <span aria-hidden="true" className="select-none">
          {displayValue}
        </span>
      </span>
    );
  }

  return (
    <span ref={spanRef} className="tabular-nums">
      {value}
    </span>
  );
}
