'use client';

import React, { useId, useMemo, useState } from 'react';
import type { ReleasePin, TimeseriesBucket } from '@/lib/types';
import { formatCompact } from '@/lib/api';
import { useI18n } from '@/components/I18nProvider';

interface DualTrackPrismChartProps {
  buckets: TimeseriesBucket[];
  releases?: ReleasePin[];
  height?: number;
  showSpectrumControls?: boolean;
  forcePrismSplit?: boolean;
}

function safeNum(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function buildSmoothPath(pts: { x: number; y: number }[]): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

export function DualTrackPrismChart({
  buckets,
  releases = [],
  height = 300,
  showSpectrumControls = true,
  forcePrismSplit = true,
}: DualTrackPrismChartProps) {
  const { tr } = useI18n();
  const uid = useId().replace(/:/g, '');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [layers, setLayers] = useState({
    human: true,
    crawler: true,
    suspect: true,
    bot: true,
  });

  const width = 940;
  const padL = 48;
  const padR = 24;
  const padT = 38;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const safeBuckets = useMemo(() => {
    if (buckets.length > 0) return buckets;
    return [
      { bucket: '1', label: '00:00', total_pv: 0, clean_pv: 0, clean_uv: 0, crawler_pv: 0, suspect_pv: 0, bot_pv: 0 },
      { bucket: '2', label: '12:00', total_pv: 0, clean_pv: 0, clean_uv: 0, crawler_pv: 0, suspect_pv: 0, bot_pv: 0 },
    ];
  }, [buckets]);

  const maxVal = useMemo(() => {
    let m = 10;
    for (const b of safeBuckets) {
      const cap = Math.max(
        safeNum(b.total_pv),
        safeNum(b.clean_pv),
        safeNum(b.crawler_pv),
        safeNum(b.suspect_pv),
        safeNum(b.bot_pv)
      );
      if (cap > m) m = cap;
    }
    return Math.ceil(m * 1.15);
  }, [safeBuckets]);

  const xAt = (idx: number) => {
    if (safeBuckets.length <= 1) return padL + plotW / 2;
    return padL + (idx / (safeBuckets.length - 1)) * plotW;
  };
  const yAt = (val: number) => padT + plotH - (Math.max(0, safeNum(val)) / maxVal) * plotH;

  const { rawPts, humanPts, crawlerPts, suspectPts, botPts, rawPath, humanPath, crawlerPath, suspectPath, botPath } =
    useMemo(() => {
      const localX = (idx: number) =>
        safeBuckets.length <= 1 ? padL + plotW / 2 : padL + (idx / (safeBuckets.length - 1)) * plotW;
      const localY = (val: number) => padT + plotH - (Math.max(0, safeNum(val)) / maxVal) * plotH;
      const mapPts = (getter: (b: TimeseriesBucket) => number) =>
        safeBuckets.map((b, i) => ({ x: localX(i), y: localY(getter(b)) }));
      const rPts = mapPts((b) => safeNum(b.total_pv));
      const hPts = mapPts((b) => safeNum(b.clean_pv));
      const cPts = mapPts((b) => safeNum(b.crawler_pv));
      const sPts = mapPts((b) => safeNum(b.suspect_pv));
      const bPts = mapPts((b) => safeNum(b.bot_pv));
      return {
        rawPts: rPts,
        humanPts: hPts,
        crawlerPts: cPts,
        suspectPts: sPts,
        botPts: bPts,
        rawPath: buildSmoothPath(rPts),
        humanPath: buildSmoothPath(hPts),
        crawlerPath: buildSmoothPath(cPts),
        suspectPath: buildSmoothPath(sPts),
        botPath: buildSmoothPath(bPts),
      };
    }, [safeBuckets, maxVal, plotW, plotH]);

  const humanAreaPath = useMemo(() => {
    if (!humanPts.length) return '';
    return `${humanPath} L ${humanPts[humanPts.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${humanPts[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;
  }, [humanPath, humanPts, plotH]);

  const noiseDeltaPath = useMemo(() => {
    if (!safeBuckets.length) return '';
    const top = safeBuckets
      .map((b, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(b.total_pv).toFixed(1)}`)
      .join(' ');
    const bot = [...safeBuckets]
      .reverse()
      .map((b, revI) => {
        const origIdx = safeBuckets.length - 1 - revI;
        return `L ${xAt(origIdx).toFixed(1)} ${yAt(b.clean_pv).toFixed(1)}`;
      })
      .join(' ');
    return `${top} ${bot} Z`;
  }, [safeBuckets, maxVal, plotW, plotH]);

  const releasePins = useMemo(() => {
    if (!releases.length || !safeBuckets.length) return [];
    const times = safeBuckets.map((b) => new Date(b.bucket).getTime()).filter((t) => !Number.isNaN(t));
    if (!times.length) return [];
    const byIdx = new Map<number, ReleasePin & { idx: number }>();
    for (const r of releases) {
      const rt = new Date(r.deployed_at).getTime();
      if (Number.isNaN(rt)) continue;
      let bestIdx = 0;
      let bestDiff = Math.abs(times[0] - rt);
      for (let i = 1; i < times.length; i++) {
        const d = Math.abs(times[i] - rt);
        if (d < bestDiff) {
          bestDiff = d;
          bestIdx = i;
        }
      }
      if (!byIdx.has(bestIdx)) {
        byIdx.set(bestIdx, { ...r, idx: bestIdx });
      }
    }
    return Array.from(byIdx.values());
  }, [releases, safeBuckets]);

  const handlePointerScrub = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!safeBuckets.length) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const svgX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * width;
    const ratio = Math.max(0, Math.min(1, (svgX - padL) / Math.max(1, plotW)));
    setHoverIdx(Math.round(ratio * Math.max(0, safeBuckets.length - 1)));
  };

  const releasePinLayouts = useMemo(() => {
    const sorted = [...releasePins]
      .map((pin) => {
        const rx = safeBuckets.length <= 1 ? padL + plotW / 2 : padL + (pin.idx / (safeBuckets.length - 1)) * plotW;
        const shortTag = pin.release_tag.length > 14 ? `${pin.release_tag.slice(0, 13)}…` : pin.release_tag;
        return { ...pin, rx, shortTag };
      })
      .sort((a, b) => a.rx - b.rx);

    const rowBoxes: { row0: [number, number][]; row1: [number, number][] } = { row0: [], row1: [] };
    const overlaps = (boxes: [number, number][], minX: number, maxX: number) =>
      boxes.some(([a, b]) => !(maxX + 10 < a || minX - 10 > b));

    return sorted.map((pin) => {
      const estW = Math.max(42, pin.shortTag.length * 6.4 + 10);
      let anchor: 'start' | 'end' | 'middle' = 'start';
      let anchorX = pin.rx + 7;
      let minX = anchorX;
      let maxX = anchorX + estW;
      if (pin.rx > width - padR - 110) {
        anchor = 'end';
        anchorX = Math.min(width - padR - 2, pin.rx - 7);
        minX = anchorX - estW;
        maxX = anchorX;
      } else if (pin.rx < padL + 40) {
        anchor = 'start';
        anchorX = Math.max(padL + 4, pin.rx + 7);
        minX = anchorX;
        maxX = anchorX + estW;
      }

      let labelRow: 0 | 1 | -1 = -1;
      if (minX >= padL && maxX <= width - padR + 2) {
        if (!overlaps(rowBoxes.row0, minX, maxX)) {
          rowBoxes.row0.push([minX, maxX]);
          labelRow = 0;
        } else if (!overlaps(rowBoxes.row1, minX, maxX)) {
          rowBoxes.row1.push([minX, maxX]);
          labelRow = 1;
        }
      }
      return { ...pin, anchor, anchorX, labelRow };
    });
  }, [releasePins, safeBuckets.length, plotW, padL, padR, width]);

  const active = hoverIdx !== null ? safeBuckets[hoverIdx] || null : null;
  const activePin = hoverIdx !== null ? releasePins.find((p) => p.idx === hoverIdx) || null : null;
  const yTicks = [0, 0.25, 0.5, 0.75, 1];
  const xStep = Math.max(1, Math.floor(safeBuckets.length / 7));

  return (
    <div className="w-full">
      {showSpectrumControls && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[12px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 font-medium text-[var(--ink-secondary)]">
              {tr('Optical Spectrum', '光学光谱通道')}:
            </span>
            {(
              [
                { key: 'human', label: tr('Human Clean', '真实人类'), color: 'var(--spec-human)' },
                { key: 'crawler', label: tr('AI Crawlers', 'AI 爬虫'), color: 'var(--spec-crawler)' },
                { key: 'suspect', label: tr('Suspect', '可疑流量'), color: 'var(--spec-suspect)' },
                { key: 'bot', label: tr('Bot IVT', '确认机器'), color: 'var(--spec-bot)' },
              ] as const
            ).map((item) => {
              const on = layers[item.key];
              return (
                <button
                  key={item.key}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setLayers((prev) => ({ ...prev, [item.key]: !prev[item.key] }))}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] font-medium transition-colors ${
                    on
                      ? 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-2xs'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[var(--ink-muted)] opacity-60'
                  }`}
                >
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />
                  {item.label}
                </button>
              );
            })}
          </div>
          <div className="text-[var(--ink-muted)]">
            {tr('Dashed curve = Raw unverified hits', '虚线 = 未去噪原始请求总和')}
          </div>
        </div>
      )}

      <div className="relative w-full select-none">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full touch-pan-y overflow-visible"
          role="img"
          aria-label={tr('Dual-track optical traffic timeseries chart', '双轨光学流量时序图')}
          onPointerDown={handlePointerScrub}
          onPointerMove={handlePointerScrub}
          onPointerLeave={() => setHoverIdx(null)}
          onPointerCancel={() => setHoverIdx(null)}
        >
          <defs>
            <linearGradient id={`humanFill-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--spec-human)" stopOpacity="0.22" />
              <stop offset="100%" stopColor="var(--spec-human)" stopOpacity="0.01" />
            </linearGradient>
            <pattern id={`noiseHatch-${uid}`} width="6" height="6" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
              <line x1="0" y1="0" x2="0" y2="6" stroke="var(--spec-bot)" strokeOpacity="0.16" strokeWidth="1.5" />
            </pattern>
          </defs>

          {yTicks.map((t) => {
            const y = padT + plotH - t * plotH;
            return (
              <g key={t}>
                <line
                  x1={padL}
                  y1={y}
                  x2={padL + plotW}
                  y2={y}
                  stroke="var(--border-hairline)"
                  strokeDasharray={t === 0 ? undefined : '2 4'}
                />
                <text
                  x={padL - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="tabular fill-[var(--ink-muted)] text-[11px]"
                >
                  {formatCompact(Math.round(t * maxVal))}
                </text>
              </g>
            );
          })}

          {safeBuckets.map((b, i) => {
            if (i % xStep !== 0 && i !== safeBuckets.length - 1) return null;
            return (
              <text
                key={`${b.bucket}-${i}`}
                x={xAt(i)}
                y={padT + plotH + 20}
                textAnchor="middle"
                className="tabular fill-[var(--ink-muted)] text-[11px]"
              >
                {b.label}
              </text>
            );
          })}

          {forcePrismSplit && (
            <path d={noiseDeltaPath} fill={`url(#noiseHatch-${uid})`} stroke="none" />
          )}

          {forcePrismSplit && layers.human && (
            <path d={humanAreaPath} fill={`url(#humanFill-${uid})`} stroke="none" />
          )}

          {forcePrismSplit ? (
            <>
              <path
                data-series="raw"
                d={rawPath}
                fill="none"
                stroke="var(--ink-muted)"
                strokeWidth="1.6"
                strokeDasharray="4 4"
                opacity="0.7"
              />
              {layers.crawler && (
                <path data-series="crawler" d={crawlerPath} fill="none" stroke="var(--spec-crawler)" strokeWidth="2" strokeLinecap="round" />
              )}
              {layers.suspect && (
                <path
                  data-series="suspect"
                  d={suspectPath}
                  fill="none"
                  stroke="var(--spec-suspect)"
                  strokeWidth="2"
                  strokeDasharray="6 3"
                  strokeLinecap="round"
                  opacity="0.92"
                />
              )}
              {layers.bot && (
                <path data-series="bot" d={botPath} fill="none" stroke="var(--spec-bot)" strokeWidth="2" strokeLinecap="round" opacity="0.88" />
              )}
              {layers.human && (
                <path data-series="human" d={humanPath} fill="none" stroke="var(--spec-human)" strokeWidth="2.8" strokeLinecap="round" />
              )}
            </>
          ) : (
            <path d={rawPath} fill="none" stroke="var(--ink-primary)" strokeWidth="2.5" strokeLinecap="round" />
          )}

          {releasePinLayouts.map((pin) => {
            const labelY = pin.labelRow === 0 ? 13 : 26;
            return (
              <g key={`${pin.release_tag}-${pin.idx}`}>
                <line
                  x1={pin.rx}
                  y1={padT}
                  x2={pin.rx}
                  y2={padT + plotH}
                  stroke="var(--spec-crawler)"
                  strokeWidth="1.2"
                  strokeDasharray="3 3"
                  opacity="0.55"
                />
                <circle cx={pin.rx} cy={padT} r="4.2" fill="var(--bg-surface)" stroke="var(--spec-crawler)" strokeWidth="2">
                  <title>{`${pin.release_tag} (${pin.deployed_at.slice(0, 10)})`}</title>
                </circle>
                {pin.labelRow !== -1 && (
                  <text
                    x={pin.anchorX}
                    y={labelY}
                    textAnchor={pin.anchor}
                    className="fill-[var(--spec-crawler)] font-mono text-[10px] font-semibold"
                  >
                    <title>{pin.release_tag}</title>
                    {pin.shortTag}
                  </text>
                )}
              </g>
            );
          })}

          {hoverIdx !== null && active && (
            <g>
              <line
                x1={xAt(hoverIdx)}
                y1={padT}
                x2={xAt(hoverIdx)}
                y2={padT + plotH}
                stroke="var(--border-strong)"
                strokeWidth="1.25"
              />
              {layers.human && forcePrismSplit && (
                <circle
                  cx={xAt(hoverIdx)}
                  cy={yAt(active.clean_pv)}
                  r="5"
                  fill="var(--spec-human)"
                  stroke="var(--bg-surface)"
                  strokeWidth="2"
                />
              )}
              {layers.suspect && forcePrismSplit && active.suspect_pv > 0 && (
                <circle
                  cx={xAt(hoverIdx)}
                  cy={yAt(active.suspect_pv)}
                  r="4"
                  fill="var(--spec-suspect)"
                  stroke="var(--bg-surface)"
                  strokeWidth="1.5"
                />
              )}
              <circle
                cx={xAt(hoverIdx)}
                cy={yAt(active.total_pv)}
                r="4"
                fill="var(--ink-muted)"
                stroke="var(--bg-surface)"
                strokeWidth="1.5"
              />
            </g>
          )}

          {safeBuckets.map((b, i) => {
            const colW = safeBuckets.length > 1 ? plotW / (safeBuckets.length - 1) : plotW;
            return (
              <rect
                key={`hit-${b.bucket}-${i}`}
                x={xAt(i) - colW / 2}
                y={padT}
                width={Math.max(colW, 12)}
                height={plotH}
                fill="transparent"
                onMouseEnter={() => setHoverIdx(i)}
                onTouchStart={() => setHoverIdx(i)}
              />
            );
          })}
        </svg>

        {hoverIdx !== null && active && (
          <>
            <div
              className="pointer-events-none absolute top-2 z-10 hidden w-60 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3 text-[12px] sm:block"
              style={{
                boxShadow: 'var(--shadow-hud)',
                left: hoverIdx > safeBuckets.length / 2 ? '56px' : undefined,
                right: hoverIdx <= safeBuckets.length / 2 ? '16px' : undefined,
              }}
            >
              <div className="mb-1.5 flex items-center justify-between border-b border-[var(--border-hairline)] pb-1">
                <span className="font-semibold text-[var(--ink-primary)]">{active.label}</span>
                <span className="tabular font-medium text-[var(--spec-human)]">
                  {active.total_pv > 0 ? `${Math.round((active.clean_pv / active.total_pv) * 100)}%` : '100%'} {tr('Pure', '纯度')}
                </span>
              </div>
              {activePin && (
                <div className="mb-1.5 rounded bg-[var(--spec-crawler-soft)] px-2 py-0.5 font-mono text-[10.5px] font-semibold text-[var(--spec-crawler)]">
                  {tr('Release', '发版')}: {activePin.release_tag}
                </div>
              )}
              <div className="space-y-1">
                <div className="flex justify-between">
                  <span className="text-[var(--ink-secondary)]">{tr('Raw Requests', '原始浏览')}</span>
                  <span className="tabular font-medium">{active.total_pv.toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--spec-human)]">{tr('Verified Human', '真实人类')}</span>
                  <span className="tabular font-semibold">{active.clean_pv.toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--spec-crawler)]">{tr('AI & Search Crawlers', 'AI 爬虫')}</span>
                  <span className="tabular font-medium">{active.crawler_pv.toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--spec-suspect)]">{tr('Suspect', '可疑')}</span>
                  <span className="tabular font-medium">{active.suspect_pv.toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--spec-bot)]">{tr('Bot IVT', '机器流量')}</span>
                  <span className="tabular font-medium">{active.bot_pv.toLocaleString()}</span>
                </div>
              </div>
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-1.5 text-[12px] sm:hidden">
              <span className="font-semibold">{active.label}</span>
              <span className="tabular text-[var(--spec-human)]">{active.clean_pv} clean</span>
              <span className="tabular text-[var(--ink-muted)]">{active.total_pv} raw</span>
              <span className="tabular text-[var(--spec-bot)]">{active.bot_pv} bot</span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
