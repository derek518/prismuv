import React from 'react';

interface PrismMarkProps {
  size?: number;
  showWordmark?: boolean;
  variant?: 'auto' | 'dark' | 'light';
}

export function PrismMark({ size = 26, showWordmark = true, variant = 'auto' }: PrismMarkProps) {
  const textColor =
    variant === 'dark'
      ? 'text-[#EBF4F3]'
      : variant === 'light'
      ? 'text-[#071A21]'
      : 'text-[var(--ink-primary)]';

  const beamHuman = variant === 'dark' ? '#10B981' : 'var(--spec-human)';
  const beamCrawler = variant === 'dark' ? '#38BDF8' : 'var(--spec-crawler)';
  const beamBot = variant === 'dark' ? '#FB7185' : 'var(--spec-bot)';

  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${textColor}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <path d="M 30 8 L 7 54 L 21 54 L 37 22 Z" fill="currentColor" />
        <path d="M 39 25 L 57 25 L 54.5 32.5 L 35.25 32.5 Z" fill={beamHuman} />
        <path d="M 33.5 36 L 52 36 L 49.5 43.5 L 29.75 43.5 Z" fill={beamCrawler} />
        <path d="M 28.25 46.5 L 44.5 46.5 L 42 54 L 24.5 54 Z" fill={beamBot} />
      </svg>
      {showWordmark && (
        <span className="font-display text-[1.15rem] font-bold tracking-[-0.03em]">
          PrismUV
        </span>
      )}
    </span>
  );
}
