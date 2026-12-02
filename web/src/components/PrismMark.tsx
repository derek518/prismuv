import React from 'react';

interface PrismMarkProps {
  size?: number;
  showWordmark?: boolean;
}

export function PrismMark({ size = 26, showWordmark = true }: PrismMarkProps) {
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={size}
        height={size}
        viewBox="0 0 28 28"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        {/* Incoming ray */}
        <line x1="2" y1="14" x2="9.5" y2="14" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
        {/* Optical triangle body */}
        <polygon
          points="14,4 22.5,21.5 5.5,21.5"
          fill="var(--bg-inset)"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        {/* Refracted 4-spectrum rays */}
        <line x1="18.2" y1="13" x2="26.5" y2="10.2" stroke="var(--spec-human)" strokeWidth="1.65" strokeLinecap="round" />
        <line x1="19" y1="14.7" x2="26.5" y2="14.7" stroke="var(--spec-crawler)" strokeWidth="1.65" strokeLinecap="round" />
        <line x1="19.8" y1="16.4" x2="26.5" y2="19.2" stroke="var(--spec-bot)" strokeWidth="1.65" strokeLinecap="round" />
      </svg>
      {showWordmark && (
        <span className="font-display text-[1.125rem] font-bold tracking-[-0.03em] text-[var(--ink-primary)]">
          PrismUV
        </span>
      )}
    </span>
  );
}
