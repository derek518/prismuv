'use client';

import React, { useMemo } from 'react';
import { useI18n } from '@/components/I18nProvider';
import type { GeoTrendPoint, KeywordHistoryPoint, ReleasePin } from '@/lib/types';

interface SearchGeoTrendChartProps {
  mode: 'keyword' | 'geo';
  title: string;
  subtitle?: string;
  keywordPoints?: KeywordHistoryPoint[];
  geoPoints?: GeoTrendPoint[];
  releases?: ReleasePin[];
}

export function SearchGeoTrendChart({
  mode,
  title,
  subtitle,
  keywordPoints = [],
  geoPoints = [],
  releases = [],
}: SearchGeoTrendChartProps) {
  const { tr } = useI18n();

  const W = 680;
  const H = 200;
  const padL = 42;
  const padR = 46;
  const padT = 36;
  const padB = 28;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;

  const { items, hasRank, maxRank } = useMemo(() => {
    if (mode === 'keyword') {
      const ranks = keywordPoints
        .map((p) => p.google_rank)
        .filter((v): v is number => typeof v === 'number' && v > 0);
      const maxR = Math.max(20, ...ranks, 10);
      return {
        items: keywordPoints.map((p) => ({
          day: p.day,
          primary: p.match_score,
          rank: p.google_rank,
          extra: `Fit ${p.match_score}/100${p.google_rank ? ` · Rank #${p.google_rank}` : ''}`,
        })),
        hasRank: ranks.length > 0,
        maxRank: maxR,
      };
    }
    // Aggregate same-day GEO audits into one daily point (keeping latest score for that day)
    const byDay = new Map<string, { point: GeoTrendPoint; count: number }>();
    for (const p of geoPoints) {
      const prev = byDay.get(p.day);
      byDay.set(p.day, { point: p, count: (prev?.count || 0) + 1 });
    }
    const daily = Array.from(byDay.values()).sort((a, b) => a.point.day.localeCompare(b.point.day));
    return {
      items: daily.map(({ point: p, count }) => ({
        day: p.day,
        primary: p.overall_score,
        rank: null as number | null,
        extra: `${p.path} · ${p.overall_score}/100${count > 1 ? ` (${count} audits)` : ''} (Access ${p.access_score} · Schema ${p.schema_score} · Cite ${p.citability_score})`,
      })),
      hasRank: false,
      maxRank: 20,
    };
  }, [mode, keywordPoints, geoPoints]);

  const n = items.length;
  const xFor = (idx: number) => (n <= 1 ? padL + innerW / 2 : padL + (idx / (n - 1)) * innerW);
  const yScoreFor = (score: number) => padT + innerH - (Math.max(0, Math.min(100, score)) / 100) * innerH;
  const yRankFor = (rank: number) => {
    const clamped = Math.max(1, Math.min(maxRank, rank));
    return padT + ((clamped - 1) / Math.max(1, maxRank - 1)) * innerH;
  };

  const scorePoly = items.map((it, i) => `${xFor(i).toFixed(1)},${yScoreFor(it.primary).toFixed(1)}`).join(' ');
  const rankCoords = items
    .map((it, i) => (it.rank != null ? { x: xFor(i), y: yRankFor(it.rank), rank: it.rank } : null))
    .filter((v): v is { x: number; y: number; rank: number } => v !== null);
  const rankPoly = rankCoords.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  const releaseMarkers = useMemo(() => {
    if (n === 0 || releases.length === 0) return [];
    const dayIndex = new Map<string, number>();
    items.forEach((it, idx) => dayIndex.set(it.day, idx));

    // Group releases landing on the same plotted X coordinate
    const grouped = new Map<number, string[]>();
    for (const rel of releases) {
      const rDay = rel.deployed_at.slice(0, 10);
      const idx = dayIndex.get(rDay);
      if (idx !== undefined) {
        const arr = grouped.get(idx) || [];
        arr.push(rel.release_tag);
        grouped.set(idx, arr);
      }
    }

    const sortedIdx = Array.from(grouped.keys()).sort((a, b) => a - b);
    const rowBoxes: { row0: [number, number][]; row1: [number, number][] } = { row0: [], row1: [] };
    const overlaps = (boxes: [number, number][], minX: number, maxX: number) =>
      boxes.some(([a, b]) => !(maxX + 12 < a || minX - 12 > b));

    return sortedIdx.map((idx) => {
      const tags = grouped.get(idx) || [];
      const latestTag = tags[tags.length - 1] || '';
      const rawShort = latestTag.length > 12 ? `${latestTag.slice(0, 11)}…` : latestTag;
      const displayTag = tags.length > 1 ? `${rawShort} +${tags.length - 1}` : rawShort;
      const x = xFor(idx);
      const estW = Math.max(40, displayTag.length * 6.0 + 8);
      let anchor: 'start' | 'middle' | 'end' = 'middle';
      let minX = x - estW / 2;
      let maxX = x + estW / 2;
      if (x > W - padR - 68) {
        anchor = 'end';
        minX = x - estW;
        maxX = x;
      } else if (x < padL + 68) {
        anchor = 'start';
        minX = x;
        maxX = x + estW;
      }

      let labelRow: 0 | 1 | -1 = -1;
      if (!overlaps(rowBoxes.row0, minX, maxX)) {
        rowBoxes.row0.push([minX, maxX]);
        labelRow = 0;
      } else if (!overlaps(rowBoxes.row1, minX, maxX)) {
        rowBoxes.row1.push([minX, maxX]);
        labelRow = 1;
      }
      return { x, displayTag, allTags: tags, labelRow, anchor };
    });
  }, [items, releases, n, padL, padR, W, innerW]);

  const xTickIndices = useMemo(() => {
    if (n === 0) return new Set<number>();
    const candidates = n <= 3 ? items.map((_, i) => i) : [0, Math.floor(n / 2), n - 1];
    const picked = new Set<number>();
    const seenLabels = new Set<string>();
    const pickedXs: number[] = [];
    for (const idx of candidates) {
      const lbl = items[idx].day.slice(5);
      const x = xFor(idx);
      if (seenLabels.has(lbl)) continue;
      if (pickedXs.some((px) => Math.abs(px - x) < 56)) continue;
      seenLabels.add(lbl);
      pickedXs.push(x);
      picked.add(idx);
    }
    return picked;
  }, [items, n, padL, innerW]);

  return (
    <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-[13px] font-semibold text-[var(--ink-primary)]">{title}</div>
          {subtitle && <div className="font-mono text-[11px] text-[var(--ink-muted)]">{subtitle}</div>}
        </div>
        <div className="flex flex-wrap items-center gap-3 font-mono text-[11px]">
          <span className="inline-flex items-center gap-1.5 text-[var(--spec-human)]">
            <span className="h-2 w-2 rounded-full bg-[var(--spec-human)]" />
            {mode === 'keyword' ? tr('Fit Score (0-100)', '匹配分') : tr('GEO Score (0-100)', 'GEO 总分')}
          </span>
          {mode === 'keyword' && hasRank && (
            <span className="inline-flex items-center gap-1.5 text-[var(--spec-crawler)]">
              <span className="h-2 w-2 rounded-full bg-[var(--spec-crawler)]" />
              {tr('Google Rank (#1 top)', 'Google 排名')}
            </span>
          )}
        </div>
      </div>

      {n === 0 ? (
        <div className="py-8 text-center text-[12.5px] text-[var(--ink-muted)]">
          {mode === 'keyword'
            ? tr('Run "Check On-Page" or "Check Vol / CPC / Rank" to record daily snapshots.', '点击「页面标题体检」或「查搜索量 / 排名」后将按日沉淀趋势曲线。')
            : tr('Run at least one GEO audit to begin tracking historical scores.', '运行 GEO 体检后即可记录每次优化与发版的分数曲线。')}
        </div>
      ) : (
        <div className="w-full overflow-x-auto">
          <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full min-w-[360px]">
            {[0, 25, 50, 75, 100].map((tick) => {
              const y = yScoreFor(tick);
              return (
                <g key={tick}>
                  <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="currentColor" strokeOpacity={0.09} strokeDasharray="3 4" />
                  <text x={padL - 6} y={y + 3} textAnchor="end" fontSize="10" fill="currentColor" opacity={0.5}>
                    {tick}
                  </text>
                </g>
              );
            })}

            {mode === 'keyword' && hasRank && (
              <>
                <text x={W - padR + 6} y={yRankFor(1) + 3} textAnchor="start" fontSize="10" fill="#22D3EE">
                  #1
                </text>
                <text x={W - padR + 6} y={yRankFor(maxRank) + 3} textAnchor="start" fontSize="10" fill="#22D3EE" opacity={0.7}>
                  #{maxRank}
                </text>
              </>
            )}

            {releaseMarkers.map((pin) => {
              const labelY = pin.labelRow === 0 ? 12 : 24;
              return (
                <g key={`${pin.displayTag}-${pin.x}`}>
                  <line x1={pin.x} y1={padT} x2={pin.x} y2={H - padB} stroke="#FBBF24" strokeOpacity={0.55} strokeDasharray="3 3" />
                  <circle cx={pin.x} cy={padT} r="3" fill="#FBBF24">
                    <title>{pin.allTags.join(', ')}</title>
                  </circle>
                  {pin.labelRow !== -1 && (
                    <text x={pin.x} y={labelY} textAnchor={pin.anchor} fontSize="9.5" fill="#FBBF24">
                      <title>{pin.allTags.join(', ')}</title>
                      {pin.displayTag}
                    </text>
                  )}
                </g>
              );
            })}

            {n >= 2 && (
              <polyline
                fill="none"
                stroke="#10F5A0"
                strokeWidth="2.2"
                strokeLinejoin="round"
                points={scorePoly}
              />
            )}
            {rankCoords.length >= 2 && (
              <polyline
                fill="none"
                stroke="#22D3EE"
                strokeWidth="2.2"
                strokeDasharray="5 3"
                strokeLinejoin="round"
                points={rankPoly}
              />
            )}

            {items.map((it, i) => {
              const x = xFor(i);
              const y = yScoreFor(it.primary);
              return (
                <g key={`${it.day}-${i}`}>
                  <circle cx={x} cy={y} r={n === 1 ? 5 : 3.5} fill="#10F5A0">
                    <title>{`${it.day} · ${it.extra}`}</title>
                  </circle>
                  {it.rank != null && (
                    <circle cx={x} cy={yRankFor(it.rank)} r={n === 1 ? 5 : 3.5} fill="#22D3EE">
                      <title>{`${it.day} · Google #${it.rank}`}</title>
                    </circle>
                  )}
                  {xTickIndices.has(i) && (
                    <text
                      x={x}
                      y={H - 8}
                      textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}
                      fontSize="10"
                      fill="currentColor"
                      opacity={0.55}
                    >
                      {it.day.slice(5)}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
          {n === 1 && (
            <div className="mt-1 text-center font-mono text-[11px] text-[var(--ink-muted)]">
              {tr('Baseline snapshot recorded today — subsequent days will extend the slope.', '今日已记录基线快照，后续每日监测将自动绘出多日走势斜率。')}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
