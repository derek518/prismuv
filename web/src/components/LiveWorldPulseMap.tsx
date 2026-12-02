'use client';

import React, { useMemo, useState } from 'react';
import type { GeoCountryRow } from '@/lib/types';
import { formatCompact } from '@/lib/api';
import { useI18n } from '@/components/I18nProvider';

interface LiveWorldPulseMapProps {
  countries: GeoCountryRow[];
  title?: string;
  compact?: boolean;
}

const COUNTRY_COORDS: Record<string, { lat: number; lon: number; nameEn: string; nameZh: string }> = {
  US: { lat: 38, lon: -97, nameEn: 'United States', nameZh: '美国' },
  CA: { lat: 56, lon: -106, nameEn: 'Canada', nameZh: '加拿大' },
  MX: { lat: 23, lon: -102, nameEn: 'Mexico', nameZh: '墨西哥' },
  BR: { lat: -14, lon: -52, nameEn: 'Brazil', nameZh: '巴西' },
  AR: { lat: -34, lon: -64, nameEn: 'Argentina', nameZh: '阿根廷' },
  GB: { lat: 54, lon: -2, nameEn: 'United Kingdom', nameZh: '英国' },
  IE: { lat: 53, lon: -8, nameEn: 'Ireland', nameZh: '爱尔兰' },
  FR: { lat: 46, lon: 2, nameEn: 'France', nameZh: '法国' },
  DE: { lat: 51, lon: 10, nameEn: 'Germany', nameZh: '德国' },
  NL: { lat: 52, lon: 5, nameEn: 'Netherlands', nameZh: '荷兰' },
  ES: { lat: 40, lon: -4, nameEn: 'Spain', nameZh: '西班牙' },
  IT: { lat: 42, lon: 12, nameEn: 'Italy', nameZh: '意大利' },
  SE: { lat: 62, lon: 15, nameEn: 'Sweden', nameZh: '瑞典' },
  PL: { lat: 52, lon: 19, nameEn: 'Poland', nameZh: '波兰' },
  TR: { lat: 39, lon: 35, nameEn: 'Turkey', nameZh: '土耳其' },
  AE: { lat: 24, lon: 54, nameEn: 'UAE', nameZh: '阿联酋' },
  ZA: { lat: -29, lon: 24, nameEn: 'South Africa', nameZh: '南非' },
  IN: { lat: 21, lon: 78, nameEn: 'India', nameZh: '印度' },
  SG: { lat: 1.3, lon: 103.8, nameEn: 'Singapore', nameZh: '新加坡' },
  TH: { lat: 15, lon: 101, nameEn: 'Thailand', nameZh: '泰国' },
  VN: { lat: 16, lon: 108, nameEn: 'Vietnam', nameZh: '越南' },
  ID: { lat: -2, lon: 118, nameEn: 'Indonesia', nameZh: '印度尼西亚' },
  PH: { lat: 13, lon: 122, nameEn: 'Philippines', nameZh: '菲律宾' },
  CN: { lat: 35, lon: 104, nameEn: 'China', nameZh: '中国' },
  HK: { lat: 22.3, lon: 114.2, nameEn: 'Hong Kong', nameZh: '中国香港' },
  TW: { lat: 23.7, lon: 121, nameEn: 'Taiwan', nameZh: '中国台湾' },
  JP: { lat: 36, lon: 138, nameEn: 'Japan', nameZh: '日本' },
  KR: { lat: 36.5, lon: 128, nameEn: 'South Korea', nameZh: '韩国' },
  AU: { lat: -25, lon: 134, nameEn: 'Australia', nameZh: '澳大利亚' },
  NZ: { lat: -41, lon: 174, nameEn: 'New Zealand', nameZh: '新西兰' },
};

function project(lat: number, lon: number): { x: number; y: number } {
  const x = ((lon + 180) / 360) * 960;
  const y = ((82 - lat) / 145) * 420;
  return {
    x: Math.max(20, Math.min(940, x)),
    y: Math.max(20, Math.min(400, y)),
  };
}

// Simplified low-vertex continental landmass polygons for crisp optical radar aesthetics
const CONTINENTS = [
  // North America
  'M 95,62 L 245,54 L 292,98 L 266,142 L 236,158 L 214,205 L 188,204 L 154,162 L 106,120 Z',
  // Greenland
  'M 318,32 L 386,28 L 372,72 L 326,74 Z',
  // South America
  'M 238,214 L 308,236 L 348,280 L 322,356 L 284,398 L 258,365 L 252,292 Z',
  // Europe
  'M 442,84 L 520,66 L 566,86 L 562,138 L 496,148 L 456,144 L 444,116 Z',
  // UK
  'M 446,90 L 458,86 L 462,108 L 444,110 Z',
  // Africa
  'M 452,162 L 542,162 L 598,214 L 584,302 L 538,364 L 498,326 L 478,242 L 438,212 Z',
  // Asia
  'M 562,74 L 784,64 L 876,94 L 856,162 L 802,216 L 732,232 L 664,218 L 622,184 L 570,152 Z',
  // Maritime SE Asia & Japan
  'M 848,128 L 866,118 L 872,146 L 850,156 Z',
  'M 762,240 L 826,246 L 838,266 L 774,264 Z',
  // Australia & NZ
  'M 786,286 L 882,282 L 902,344 L 842,366 L 782,342 Z',
  'M 918,354 L 934,344 L 930,378 L 912,374 Z',
];

export function LiveWorldPulseMap({
  countries,
  title,
  compact = false,
}: LiveWorldPulseMapProps) {
  const { lang, tr } = useI18n();
  const [selectedCode, setSelectedCode] = useState<string | null>(null);

  const mapped = useMemo(() => {
    const valid = countries.filter((c) => COUNTRY_COORDS[c.country]);
    const topMax = Math.max(...valid.map((c) => c.clean_uv + c.edge_crawls + c.bot_pv), 1);
    return valid.map((c, idx) => {
      const meta = COUNTRY_COORDS[c.country];
      const pt = project(meta.lat, meta.lon);
      const total = c.clean_uv + c.edge_crawls + c.bot_pv;
      const radius = 4.5 + (total / topMax) * 9.5;
      return {
        ...c,
        ...pt,
        radius,
        label: lang === 'zh' ? meta.nameZh : meta.nameEn,
        isHub: idx === 0,
      };
    });
  }, [countries, lang]);

  const hub = mapped[0];
  const activeCountry =
    mapped.find((c) => c.country === selectedCode) || mapped[0] || null;

  return (
    <div className="marine-card overflow-hidden p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[15px] font-semibold text-[#EBF4F3]">
            {title || tr('Global Optical Pulse Radar', '全球光学脉冲分布雷达')}
          </h3>
          <p className="text-[12px] text-[#8DB2BA]">
            {tr(
              'Real-time geo origin distribution: Emerald = Clean Humans, Azure = AI Crawlers, Rose = Blocked Bots.',
              '实时地域流量光谱：翡翠绿 = 真实人类，天青 = AI 爬虫，玫瑰红 = 恶意机器拦截。'
            )}
          </p>
        </div>
        {activeCountry && (
          <div className="flex flex-wrap items-center gap-3 rounded-md border border-white/15 bg-[#040A14]/80 px-3 py-1.5 text-[12px]">
            <span className="font-semibold text-white">
              {activeCountry.country} · {activeCountry.label}
            </span>
            <span className="tabular text-[#10B981]">
              {formatCompact(activeCountry.clean_uv)} UV
            </span>
            <span className="tabular text-[#38BDF8]">
              {formatCompact(activeCountry.edge_crawls)} AI
            </span>
            <span className="tabular text-[#FB7185]">
              {formatCompact(activeCountry.bot_pv)} Bot
            </span>
          </div>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        {/* SVG Map */}
        <div className="relative overflow-hidden rounded-lg border border-white/10 bg-[#040A14] lg:col-span-8">
          <svg
            viewBox="0 0 960 420"
            className={`block w-full ${compact ? 'h-[240px]' : 'h-[280px] sm:h-[315px]'}`}
            role="img"
            aria-label={tr('Global traffic distribution map', '全球流量分布图')}
          >
            <defs>
              <radialGradient id="hubGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#10B981" stopOpacity="0.4" />
                <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Subtle lat/lon lines */}
            {[85, 165, 245, 325].map((y) => (
              <line
                key={y}
                x1="0"
                y1={y}
                x2="960"
                y2={y}
                stroke="rgba(141,178,186,0.08)"
                strokeDasharray="3 5"
              />
            ))}
            {[160, 320, 480, 640, 800].map((x) => (
              <line
                key={x}
                x1={x}
                y1="0"
                x2={x}
                y2="420"
                stroke="rgba(141,178,186,0.08)"
                strokeDasharray="3 5"
              />
            ))}

            {/* Continents */}
            {CONTINENTS.map((d, i) => (
              <path
                key={i}
                d={d}
                fill="#0D242E"
                stroke="#1C4656"
                strokeWidth="1.2"
              />
            ))}

            {/* Animated telemetry arcs from top origins to primary hub */}
            {hub &&
              mapped.slice(1, 9).map((c) => {
                const mx = (c.x + hub.x) / 2;
                const my = Math.min(c.y, hub.y) - 42;
                const d = `M ${c.x.toFixed(1)},${c.y.toFixed(1)} Q ${mx.toFixed(1)},${my.toFixed(1)} ${hub.x.toFixed(1)},${hub.y.toFixed(1)}`;
                const isBotHeavy = c.bot_pv > c.clean_uv && c.bot_pv > 5;
                return (
                  <path
                    key={`arc-${c.country}`}
                    d={d}
                    fill="none"
                    stroke={isBotHeavy ? '#FB7185' : c.edge_crawls > 0 ? '#38BDF8' : '#10B981'}
                    strokeOpacity="0.48"
                    strokeWidth="1.4"
                    strokeDasharray="4 6"
                    className="animate-dash-flow"
                  />
                );
              })}

            {/* Pulsing beacons */}
            {mapped.map((c) => {
              const selected = activeCountry?.country === c.country;
              const botDominant = c.bot_pv > c.clean_uv && c.clean_uv === 0;
              const color = botDominant ? '#FB7185' : '#10B981';
              return (
                <g
                  key={c.country}
                  className="cursor-pointer"
                  onMouseEnter={() => setSelectedCode(c.country)}
                  onClick={() => setSelectedCode(c.country)}
                >
                  <circle
                    cx={c.x}
                    cy={c.y}
                    r={c.radius * 1.4}
                    fill="none"
                    stroke={color}
                    strokeOpacity="0.45"
                    strokeWidth="1.2"
                    className="animate-sonar"
                    style={{ transformOrigin: `${c.x}px ${c.y}px` }}
                  />
                  {c.edge_crawls > 0 && (
                    <circle
                      cx={c.x}
                      cy={c.y}
                      r={c.radius + 3.2}
                      fill="none"
                      stroke="#38BDF8"
                      strokeOpacity="0.65"
                      strokeWidth="1.2"
                    />
                  )}
                  <circle
                    cx={c.x}
                    cy={c.y}
                    r={selected ? c.radius * 0.72 + 2 : c.radius * 0.65}
                    fill={color}
                    stroke="#040A14"
                    strokeWidth="1.5"
                  />
                </g>
              );
            })}
          </svg>
        </div>

        {/* Ranked Country List */}
        <div className="flex flex-col justify-between rounded-lg border border-white/10 bg-[#040A14]/70 p-3 lg:col-span-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between border-b border-white/10 pb-2 text-[11px] font-semibold uppercase tracking-wider text-[#8DB2BA]">
              <span>{tr('Region', '地区')}</span>
              <span>{tr('Clean UV / AI / Bot', '真访客 / AI / 机器')}</span>
            </div>
            {mapped.length === 0 ? (
              <div className="py-8 text-center text-[13px] text-[#8DB2BA]">
                {tr('Waiting for geographic telemetry...', '正在等待地域流量数据...')}
              </div>
            ) : (
              mapped.slice(0, 8).map((c) => {
                const isSelected = activeCountry?.country === c.country;
                return (
                  <button
                    key={c.country}
                    type="button"
                    onMouseEnter={() => setSelectedCode(c.country)}
                    onClick={() => setSelectedCode(c.country)}
                    className={`flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-[12px] transition-colors ${
                      isSelected ? 'bg-emerald-500/15 text-white' : 'text-[#C8DDE0] hover:bg-white/5'
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <span className="font-mono text-[11px] font-semibold text-emerald-300">
                        {c.country}
                      </span>
                      <span className="truncate">{c.label}</span>
                    </span>
                    <span className="tabular shrink-0 font-mono text-[11px]">
                      <span className="text-[#10B981]">{formatCompact(c.clean_uv)}</span>
                      <span className="mx-1 text-white/30">/</span>
                      <span className="text-[#38BDF8]">{c.edge_crawls}</span>
                      <span className="mx-1 text-white/30">/</span>
                      <span className="text-[#FB7185]">{c.bot_pv}</span>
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
