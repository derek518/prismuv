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

  const bodyFill =
    variant === 'dark' ? 'rgba(16, 185, 129, 0.14)' : 'var(--bg-inset)';

  const beamHuman = variant === 'dark' ? '#10B981' : 'var(--spec-human)';
  const beamCrawler = variant === 'dark' ? '#38BDF8' : 'var(--spec-crawler)';
  const beamSuspect = variant === 'dark' ? '#F59E0B' : 'var(--spec-suspect)';
  const beamBot = variant === 'dark' ? '#FB7185' : 'var(--spec-bot)';

  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${textColor}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 28 28"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <line
          x1="2"
          y1="14"
          x2="8.8"
          y2="14"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <polygon
          points="14,3.5 22.8,21.8 5.2,21.8"
          fill={bodyFill}
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
        <line x1="18" y1="12.2" x2="26.5" y2="9.2" stroke={beamHuman} strokeWidth="1.75" strokeLinecap="round" />
        <line x1="18.8" y1="14" x2="26.5" y2="14" stroke={beamCrawler} strokeWidth="1.75" strokeLinecap="round" />
        <line x1="19.4" y1="15.9" x2="26.5" y2="17.6" stroke={beamSuspect} strokeWidth="1.55" strokeLinecap="round" />
        <line x1="20" y1="17.8" x2="26.5" y2="21.2" stroke={beamBot} strokeWidth="1.75" strokeLinecap="round" />
      </svg>
      {showWordmark && (
        <span className="font-display text-[1.15rem] font-bold tracking-[-0.03em]">
          PrismUV
        </span>
      )}
    </span>
  );
}
