import React from 'react';

interface OpticalPurityBarProps {
  clean: number;
  crawler: number;
  suspect: number;
  bot: number;
  height?: number;
}

export function OpticalPurityBar({ clean, crawler, suspect, bot, height = 6 }: OpticalPurityBarProps) {
  const total = Math.max(clean + crawler + suspect + bot, 1);
  const wClean = (clean / total) * 100;
  const wCrawler = (crawler / total) * 100;
  const wSuspect = (suspect / total) * 100;
  const wBot = (bot / total) * 100;

  return (
    <div
      className="flex w-full overflow-hidden rounded-sm bg-[var(--bg-inset)]"
      style={{ height }}
      title={`Human ${wClean.toFixed(1)}% · AI Crawler ${wCrawler.toFixed(1)}% · Suspect ${wSuspect.toFixed(1)}% · Bot ${wBot.toFixed(1)}%`}
    >
      {wClean > 0 && <div style={{ width: `${wClean}%`, backgroundColor: 'var(--spec-human)' }} />}
      {wCrawler > 0 && <div style={{ width: `${wCrawler}%`, backgroundColor: 'var(--spec-crawler)' }} />}
      {wSuspect > 0 && <div style={{ width: `${wSuspect}%`, backgroundColor: 'var(--spec-suspect)' }} />}
      {wBot > 0 && <div style={{ width: `${wBot}%`, backgroundColor: 'var(--spec-bot)' }} />}
    </div>
  );
}
