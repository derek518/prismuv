'use client';

import React, { useMemo, useState } from 'react';
import type { GeoCountryRow } from '@/lib/types';
import { formatCompact } from '@/lib/api';
import { useI18n } from '@/components/I18nProvider';
import {
  COUNTRY_POINTS,
  WORLD_COUNTRIES,
  WORLD_GRATICULE_PATH,
  WORLD_MAP_VIEWBOX,
  WORLD_SPHERE_PATH,
} from '@/lib/worldMapData';

interface LiveWorldPulseMapProps {
  countries: GeoCountryRow[];
  title?: string;
  compact?: boolean;
  headingAs?: 'h2' | 'h3';
}

function resolveCountryColors(c: GeoCountryRow) {
  const botDominant = c.bot_pv > c.clean_uv && c.bot_pv > 5;
  const aiHeavy = c.edge_crawls > 0 && c.edge_crawls >= c.clean_uv * 0.4;
  if (botDominant) {
    return {
      stroke: '#FB7185',
      fill: 'rgba(251, 113, 133, 0.24)',
      activeFill: 'rgba(251, 113, 133, 0.36)',
      dot: '#FB7185',
    };
  }
  if (aiHeavy) {
    return {
      stroke: '#38BDF8',
      fill: 'rgba(56, 189, 248, 0.24)',
      activeFill: 'rgba(56, 189, 248, 0.36)',
      dot: '#38BDF8',
    };
  }
  return {
    stroke: '#10F5A0',
    fill: 'rgba(16, 245, 160, 0.20)',
    activeFill: 'rgba(16, 245, 160, 0.36)',
    dot: '#10F5A0',
  };
}

/**
 * Interactive Natural Earth global optical pulse radar displaying verified human UV,
 * AI crawler traffic, bot pressure choropleths, and curved telemetry arcs.
 */
export function LiveWorldPulseMap({
  countries,
  title,
  compact = false,
  headingAs = 'h2',
}: LiveWorldPulseMapProps) {
  const { lang, tr } = useI18n();
  const [selectedCode, setSelectedCode] = useState<string | null>(null);

  const mapped = useMemo(() => {
    const num = (v: unknown) => {
      const n = Number(v);
      return Number.isFinite(n) ? n : 0;
    };
    const valid = countries.filter((c) => COUNTRY_POINTS[c.country]);
    const topMax = Math.max(
      ...valid.map((c) => num(c.clean_uv) + num(c.edge_crawls) + num(c.bot_pv)),
      1
    );
    return valid.map((c, idx) => {
      const meta = COUNTRY_POINTS[c.country];
      const cleanUv = num(c.clean_uv);
      const edgeCrawls = num(c.edge_crawls);
      const botPv = num(c.bot_pv);
      const total = cleanUv + edgeCrawls + botPv;
      const radius = 4.2 + (total / topMax) * 8.5;
      return {
        ...c,
        clean_uv: cleanUv,
        edge_crawls: edgeCrawls,
        bot_pv: botPv,
        x: meta.x,
        y: meta.y,
        radius,
        label: lang === 'zh' ? meta.nameZh : meta.nameEn,
        isHub: idx === 0,
        palette: resolveCountryColors({ ...c, clean_uv: cleanUv, edge_crawls: edgeCrawls, bot_pv: botPv }),
      };
    });
  }, [countries, lang]);

  const byIso2 = useMemo(() => {
    const m = new Map<string, (typeof mapped)[number]>();
    for (const row of mapped) {
      m.set(row.country, row);
    }
    return m;
  }, [mapped]);

  const hub = mapped[0];
  const activeCountry =
    mapped.find((c) => c.country === selectedCode) || mapped[0] || null;

  const Heading = headingAs;

  return (
    <div className="marine-card overflow-hidden">
      {/* Unified header strip (flattened — no nested cards inside) */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 p-4 sm:p-5">
        <div>
          <Heading className="text-[15.5px] font-semibold text-[#EEF6F5]">
            {title || tr('Global Optical Pulse Radar', '全球光学脉冲分布雷达')}
          </Heading>
          <p className="mt-0.5 text-[12.5px] text-[#A4C1CA]">
            {tr(
              'Real-time geo origin distribution: Emerald = Clean Humans, Azure = AI Crawlers, Rose = Blocked Bots.',
              '实时地域流量光谱：翡翠绿 = 真实人类，天青 = AI 爬虫，玫瑰红 = 恶意机器拦截。'
            )}
          </p>
        </div>
        {activeCountry && (
          <div className="flex flex-wrap items-center gap-3 px-1 py-1 text-[12.5px]">
            <span className="font-semibold text-white">
              {activeCountry.country} · {activeCountry.label}
            </span>
            <span className="tabular font-medium text-[#34D399]">
              {formatCompact(activeCountry.clean_uv)} UV
            </span>
            <span className="tabular font-medium text-[#38BDF8]">
              {formatCompact(activeCountry.edge_crawls)} AI
            </span>
            <span className="tabular font-medium text-[#FB7185]">
              {formatCompact(activeCountry.bot_pv)} Bot
            </span>
          </div>
        )}
      </div>

      {/* Flattened map + region index separated solely by hairline divider */}
      <div className="grid divide-y divide-white/10 lg:grid-cols-12 lg:divide-x lg:divide-y-0">
        <div className="relative overflow-hidden bg-[#040B14] lg:col-span-7">
          <svg
            viewBox={WORLD_MAP_VIEWBOX}
            className={`block w-full ${compact ? 'h-[245px] sm:h-[265px]' : 'h-[270px] sm:h-[340px]'}`}
            role="img"
            aria-label={tr('Natural Earth global traffic distribution map', '全球高精度自然地球流量分布图')}
          >
            <defs>
              <radialGradient id="oceanSphereGrad" cx="50%" cy="42%" r="62%">
                <stop offset="0%" stopColor="#071624" />
                <stop offset="100%" stopColor="#040B14" />
              </radialGradient>
            </defs>

            {/* Ocean Sphere & Curved Graticule */}
            <path
              d={WORLD_SPHERE_PATH}
              fill="url(#oceanSphereGrad)"
              stroke="rgba(56, 189, 248, 0.18)"
              strokeWidth="1"
            />
            <path
              d={WORLD_GRATICULE_PATH}
              fill="none"
              stroke="rgba(148, 198, 210, 0.07)"
              strokeWidth="0.65"
            />

            {/* Natural Earth 176 Country Polygons + Interactive Choropleth Shading */}
            {WORLD_COUNTRIES.map((shape) => {
              const row = shape.iso2 ? byIso2.get(shape.iso2) : undefined;
              const isSelected = Boolean(row && activeCountry?.country === row.country);
              const fill = row
                ? isSelected
                  ? row.palette.activeFill
                  : row.palette.fill
                : '#0D2532';
              const stroke = row && isSelected ? row.palette.stroke : row ? row.palette.stroke : '#1E4656';
              const strokeW = isSelected ? 1.2 : row ? 0.85 : 0.65;
              const strokeOpacity = isSelected ? 0.95 : row ? 0.58 : 1;

              return (
                <path
                  key={shape.id}
                  d={shape.d}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={strokeW}
                  strokeOpacity={strokeOpacity}
                  className={row ? 'cursor-pointer transition-colors duration-150' : undefined}
                  onMouseEnter={row ? () => setSelectedCode(row.country) : undefined}
                  onClick={row ? () => setSelectedCode(row.country) : undefined}
                />
              );
            })}

            {/* Animated telemetry arcs from origins to primary hub */}
            {hub &&
              mapped.slice(1, 9).map((c) => {
                const mx = (c.x + hub.x) / 2;
                const my = Math.min(c.y, hub.y) - 44;
                const d = `M ${c.x.toFixed(1)},${c.y.toFixed(1)} Q ${mx.toFixed(1)},${my.toFixed(1)} ${hub.x.toFixed(1)},${hub.y.toFixed(1)}`;
                const isBotHeavy = c.bot_pv > c.clean_uv && c.bot_pv > 5;
                return (
                  <path
                    key={`arc-${c.country}`}
                    d={d}
                    fill="none"
                    stroke={isBotHeavy ? '#FB7185' : c.edge_crawls > 0 ? '#38BDF8' : '#10F5A0'}
                    strokeOpacity="0.52"
                    strokeWidth="1.45"
                    strokeDasharray="4 6"
                    className="animate-dash-flow"
                  />
                );
              })}

            {/* Keyboard-focusable pulsing beacons aligned to Natural Earth projection */}
            {mapped.map((c) => {
              const selected = activeCountry?.country === c.country;
              const beaconColor = c.palette.dot;
              return (
                <g
                  key={c.country}
                  role="button"
                  tabIndex={0}
                  aria-label={`${c.label} (${c.country}): ${formatCompact(c.clean_uv)} UV, ${formatCompact(c.edge_crawls)} AI, ${formatCompact(c.bot_pv)} Bot`}
                  aria-pressed={selected}
                  className="cursor-pointer outline-none focus-visible:opacity-100"
                  onMouseEnter={() => setSelectedCode(c.country)}
                  onFocus={() => setSelectedCode(c.country)}
                  onClick={() => setSelectedCode(c.country)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedCode(c.country);
                    }
                  }}
                >
                  <circle
                    cx={c.x}
                    cy={c.y}
                    r={c.radius * 1.45}
                    fill="none"
                    stroke={beaconColor}
                    strokeOpacity="0.45"
                    strokeWidth="1.2"
                    className="animate-sonar"
                    style={{ transformOrigin: `${c.x}px ${c.y}px` }}
                  />
                  {c.edge_crawls > 0 && (
                    <circle
                      cx={c.x}
                      cy={c.y}
                      r={c.radius + 3}
                      fill="none"
                      stroke="#38BDF8"
                      strokeOpacity="0.68"
                      strokeWidth="1.2"
                    />
                  )}
                  <circle
                    cx={c.x}
                    cy={c.y}
                    r={selected ? c.radius * 0.72 + 2 : c.radius * 0.62}
                    fill={beaconColor}
                    stroke="#040B14"
                    strokeWidth="1.5"
                  />
                </g>
              );
            })}
          </svg>
        </div>

        {/* Ranked Country List */}
        <div className="flex flex-col justify-between bg-[#040B14]/60 p-3 lg:col-span-5">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2 text-[12px] font-semibold uppercase tracking-wider text-[#A4C1CA]">
              <span className="whitespace-nowrap">{tr('Region', '地区')}</span>
              <span className="whitespace-nowrap">{tr('Clean UV / AI / Bot', '真访客 / AI / 机器')}</span>
            </div>
            {mapped.length === 0 ? (
              <div className="py-8 text-center text-[13px] text-[#A4C1CA]">
                {tr('Waiting for geographic telemetry...', '正在等待地域流量数据...')}
              </div>
            ) : (
              mapped.slice(0, 8).map((c) => {
                const isSelected = activeCountry?.country === c.country;
                return (
                  <button
                    key={c.country}
                    type="button"
                    aria-pressed={isSelected}
                    onMouseEnter={() => setSelectedCode(c.country)}
                    onClick={() => setSelectedCode(c.country)}
                    className={`flex min-h-[38px] w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-left text-[12px] transition-colors ${
                      isSelected ? 'bg-emerald-500/20 text-white' : 'text-[#C8DDE0] hover:bg-white/5'
                    }`}
                  >
                    <span className="flex min-w-0 flex-1 items-center gap-1.5">
                      <span className="shrink-0 font-mono text-[11.5px] font-semibold text-[#34D399]">
                        {c.country}
                      </span>
                      <span className="truncate">{c.label}</span>
                    </span>
                    <span className="tabular shrink-0 font-mono text-[11.5px]">
                      <span className="text-[#34D399]">{formatCompact(c.clean_uv)}</span>
                      <span className="mx-0.5 text-white/35">/</span>
                      <span className="text-[#38BDF8]">{formatCompact(c.edge_crawls)}</span>
                      <span className="mx-0.5 text-white/35">/</span>
                      <span className="text-[#FB7185]">{formatCompact(c.bot_pv)}</span>
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
