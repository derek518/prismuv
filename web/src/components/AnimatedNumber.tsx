'use client';

import React, { useEffect, useRef, useState } from 'react';
import { formatCompact } from '@/lib/api';

interface AnimatedNumberProps {
  value: number;
  format?: 'compact' | 'percent' | 'decimal1' | 'raw';
  suffix?: string;
  prefix?: string;
  durationMs?: number;
  className?: string;
}

export function AnimatedNumber({
  value,
  format = 'compact',
  suffix = '',
  prefix = '',
  durationMs = 520,
  className = '',
}: AnimatedNumberProps) {
  const safeTarget = Number.isFinite(value) ? value : 0;
  const [display, setDisplay] = useState<number>(safeTarget);
  const prevRef = useRef<number>(safeTarget);

  useEffect(() => {
    const startVal = prevRef.current;
    prevRef.current = safeTarget;
    if (startVal === safeTarget) {
      setDisplay(safeTarget);
      return;
    }

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setDisplay(safeTarget);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    const tick = (now: number) => {
      const t = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(startVal + (safeTarget - startVal) * eased);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setDisplay(safeTarget);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [safeTarget, durationMs]);

  let formatted = '';
  if (format === 'compact') {
    formatted = formatCompact(Math.round(display));
  } else if (format === 'percent') {
    formatted = `${display.toFixed(1)}%`;
  } else if (format === 'decimal1') {
    formatted = display.toFixed(1);
  } else {
    formatted = Math.round(display).toLocaleString('en-US');
  }

  return (
    <span className={`tabular ${className}`}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}
