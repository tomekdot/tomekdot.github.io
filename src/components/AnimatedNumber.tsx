import React, { useEffect, useRef, useState } from 'react';

export default function AnimatedNumber({ value }: { value: number }) {
  const spanRef = useRef<HTMLSpanElement | null>(null);
  const [hasAnimated, setHasAnimated] = useState(false);
  const [displayValue, setDisplayValue] = useState<number>(() => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return value;
    }
    return 0;
  });
  const currentDisplayedRef = useRef(displayValue);
  currentDisplayedRef.current = displayValue;

  // Trigger initial count-up once scrolled into view
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setDisplayValue(value);
      setHasAnimated(true);
      return;
    }

    const el = spanRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setHasAnimated(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setHasAnimated(true);
          observer.disconnect();
        }
      },
      { threshold: 0.15 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [value]);

  useEffect(() => {
    if (!hasAnimated) return;

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setDisplayValue(value);
      return;
    }

    const startValue = currentDisplayedRef.current;
    if (value === startValue) return;

    let startTimestamp: number | null = null;
    let animationFrameId = 0;
    const duration = 700;

    const step = (timestamp: number) => {
      if (!startTimestamp) startTimestamp = timestamp;
      const progress = Math.min((timestamp - startTimestamp) / duration, 1);
      const easeProgress = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
      const current = Math.round(easeProgress * (value - startValue) + startValue);
      setDisplayValue(current);

      if (progress < 1) {
        animationFrameId = window.requestAnimationFrame(step);
      } else {
        setDisplayValue(value);
      }
    };

    animationFrameId = window.requestAnimationFrame(step);
    return () => {
      if (animationFrameId) window.cancelAnimationFrame(animationFrameId);
    };
  }, [value, hasAnimated]);

  return (
    <span ref={spanRef} className="tabular-nums">
      {displayValue}
    </span>
  );
}
