'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ShieldCheck, ShieldOff, Zap } from 'lucide-react';
import { useI18n } from '@/components/I18nProvider';

type StreamMode = 'prism' | 'raw';
type AdGuardPolicy = 'enforced' | 'shadow';
type Lane = 'human' | 'crawler' | 'suspect' | 'bot';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  lane: Lane;
  size: number;
  alpha: number;
  deflected: boolean;
  sparked: boolean;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

const LANE_COLORS: Record<Lane, string> = {
  human: '#10B981',
  crawler: '#38BDF8',
  suspect: '#F59E0B',
  bot: '#FB7185',
};

const TICKER_ITEMS = {
  en: [
    { lane: 'human' as Lane, text: 'US · /tools/image-compressor · Human Score 0 · Ads Allowed (19ms)' },
    { lane: 'crawler' as Lane, text: 'OAI-SearchBot · /llms.txt · AI Search Indexer Logged' },
    { lane: 'bot' as Lane, text: 'AS14061 DigitalOcean · WebDriver + Zero Interaction (100) · Deflected' },
    { lane: 'human' as Lane, text: 'JP · /tools/passport-photo-maker · ChatGPT Citation · tool_run_success' },
    { lane: 'suspect' as Lane, text: 'DE · Hetzner Proxy ASN · Score 48 · Monitored in Shadow Tier' },
    { lane: 'crawler' as Lane, text: 'ClaudeBot/1.0 · /tools/pdf-redactor · Edge AI Fetch 200 OK' },
  ],
  zh: [
    { lane: 'human' as Lane, text: '美国 · /tools/image-compressor · 真实人类 (评分 0) · 允许广告展示 (19ms)' },
    { lane: 'crawler' as Lane, text: 'OAI-SearchBot · /llms.txt · 已记录 AI 搜索边缘抓取' },
    { lane: 'bot' as Lane, text: 'AS14061 DigitalOcean · WebDriver + 零交互 (100) · 已被 AdGuard 拦截' },
    { lane: 'human' as Lane, text: '日本 · /tools/passport-photo-maker · 来自 ChatGPT 引流 · 工具运行转化' },
    { lane: 'suspect' as Lane, text: '德国 · 机房代理网段 · 风险分 48 · 进入可疑光谱隔离观察' },
    { lane: 'crawler' as Lane, text: 'ClaudeBot/1.0 · /tools/pdf-redactor · Edge Worker 实时采集 200 OK' },
  ],
};

export function OpticalBeamCanvas() {
  const { lang, tr } = useI18n();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [mode, setMode] = useState<StreamMode>('prism');
  const [adguard, setAdguard] = useState<AdGuardPolicy>('enforced');
  const [attackActive, setAttackActive] = useState(false);
  const [tickerIdx, setTickerIdx] = useState(0);
  const [stats, setStats] = useState({ clean: 6820, crawler: 842, blocked: 4180 });

  const stateRef = useRef({ mode, adguard, attackActive });
  stateRef.current = { mode, adguard, attackActive };

  useEffect(() => {
    const t = setInterval(() => {
      setTickerIdx((prev) => (prev + 1) % TICKER_ITEMS.en.length);
      setStats((prev) => ({
        clean: prev.clean + (Math.random() > 0.4 ? 1 : 0),
        crawler: prev.crawler + (Math.random() > 0.72 ? 1 : 0),
        blocked: prev.blocked + (stateRef.current.attackActive ? 9 : Math.random() > 0.55 ? 2 : 0),
      }));
    }, 1800);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!attackActive) return;
    const t = setTimeout(() => setAttackActive(false), 4500);
    return () => clearTimeout(t);
  }, [attackActive]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let width = 820;
    let height = 320;
    const particles: Particle[] = [];
    const sparks: Spark[] = [];
    const ripples: { x: number; y: number; r: number; life: number; color: string }[] = [];

    const resize = () => {
      const rect = container.getBoundingClientRect();
      width = Math.max(320, rect.width);
      height = rect.width < 520 ? 250 : 320;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const pickLane = (isAttack: boolean): Lane => {
      const r = Math.random();
      if (isAttack) {
        if (r < 0.68) return 'bot';
        if (r < 0.82) return 'suspect';
        if (r < 0.92) return 'human';
        return 'crawler';
      }
      if (r < 0.54) return 'human';
      if (r < 0.70) return 'crawler';
      if (r < 0.82) return 'suspect';
      return 'bot';
    };

    const spawnParticle = (startX = 12): Particle => {
      const { attackActive: atk } = stateRef.current;
      const lane = pickLane(atk);
      return {
        x: startX,
        y: height * 0.5 + (Math.random() - 0.5) * 14,
        vx: 2.4 + Math.random() * 1.45,
        vy: 0,
        lane,
        size: lane === 'human' ? 2.4 : lane === 'bot' ? 2.6 : 2.1,
        alpha: 0.92,
        deflected: false,
        sparked: false,
      };
    };

    for (let i = 0; i < 65; i++) {
      particles.push(spawnParticle(12 + Math.random() * (width * 0.85)));
    }

    let rafId = 0;
    let phase = 0;

    const renderFrame = () => {
      phase += 0.025;
      const { mode: curMode, adguard: curAdguard, attackActive: atk } = stateRef.current;
      const prismX = Math.round(width * 0.28);
      const shieldX = Math.round(width * 0.64);
      const midY = height * 0.5;

      const laneTargetY: Record<Lane, number> = {
        human: height * 0.21,
        crawler: height * 0.41,
        suspect: height * 0.63,
        bot: height * 0.82,
      };

      // Clear deep chamber background
      ctx.clearRect(0, 0, width, height);

      // Optical measurement reticle grid
      ctx.fillStyle = 'rgba(235, 244, 243, 0.065)';
      for (let gx = 24; gx < width; gx += 28) {
        for (let gy = 20; gy < height; gy += 28) {
          ctx.fillRect(gx, gy, 1.2, 1.2);
        }
      }

      // Guide tracks on the output side
      if (curMode === 'prism') {
        (['human', 'crawler', 'suspect', 'bot'] as Lane[]).forEach((lane) => {
          const ty = laneTargetY[lane];
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(prismX + 16, midY);
          ctx.bezierCurveTo(prismX + (width - prismX) * 0.25, ty, width * 0.72, ty, width - 16, ty);
          ctx.strokeStyle = LANE_COLORS[lane];
          ctx.globalAlpha = lane === 'human' || lane === 'bot' ? 0.22 : 0.15;
          ctx.lineWidth = lane === 'human' ? 3 : 2;
          ctx.stroke();
          ctx.restore();
        });
      } else {
        // Unfiltered cloudy beam
        const grad = ctx.createLinearGradient(prismX, midY, width - 16, midY);
        grad.addColorStop(0, 'rgba(235,244,243,0.34)');
        grad.addColorStop(1, 'rgba(235,244,243,0.06)');
        ctx.fillStyle = grad;
        ctx.fillRect(prismX + 12, midY - 36, width - prismX - 28, 72);
      }

      // Incoming white ray
      const inGrad = ctx.createLinearGradient(0, midY, prismX, midY);
      inGrad.addColorStop(0, 'rgba(235,244,243,0.08)');
      inGrad.addColorStop(1, 'rgba(235,244,243,0.72)');
      ctx.strokeStyle = inGrad;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(8, midY);
      ctx.lineTo(prismX - 18, midY);
      ctx.stroke();

      // AdGuard Shield Wall when enforced + prism mode
      if (curMode === 'prism' && curAdguard === 'enforced') {
        const wallTop = height * 0.52;
        const wallBottom = height * 0.92;
        const wallGrad = ctx.createLinearGradient(shieldX, wallTop, shieldX, wallBottom);
        wallGrad.addColorStop(0, 'rgba(16, 185, 129, 0.15)');
        wallGrad.addColorStop(0.5, 'rgba(16, 185, 129, 0.75)');
        wallGrad.addColorStop(1, 'rgba(251, 113, 133, 0.45)');

        ctx.save();
        ctx.strokeStyle = wallGrad;
        ctx.lineWidth = 2.5;
        ctx.setLineDash([6, 4]);
        ctx.lineDashOffset = -phase * 22;
        ctx.beginPath();
        ctx.moveTo(shieldX, wallTop);
        ctx.lineTo(shieldX, wallBottom);
        ctx.stroke();

        ctx.fillStyle = 'rgba(16, 185, 129, 0.9)';
        ctx.font = '600 10px ui-monospace, SFMono-Regular, monospace';
        ctx.fillText('ADGUARD SHIELD (<50ms)', shieldX + 8, wallTop + 12);
        ctx.restore();
      }

      // Central Optical Monolith Prism echoing Logo A geometry
      const scale = Math.max(1.1, Math.min(2.1, height / 155));
      ctx.save();
      ctx.translate(prismX - 24 * scale, midY - 31 * scale);
      ctx.scale(scale, scale);

      const monoGrad = ctx.createLinearGradient(7, 8, 37, 54);
      monoGrad.addColorStop(0, 'rgba(235, 248, 245, 0.92)');
      monoGrad.addColorStop(0.55, 'rgba(34, 211, 238, 0.55)');
      monoGrad.addColorStop(1, 'rgba(16, 245, 160, 0.42)');
      ctx.fillStyle = monoGrad;
      ctx.shadowColor = 'rgba(34, 211, 238, 0.35)';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.moveTo(30, 8);
      ctx.lineTo(7, 54);
      ctx.lineTo(21, 54);
      ctx.lineTo(37, 22);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.restore();

      // Update & draw particles
      const targetPop = atk ? 135 : 78;
      if (!reducedMotion && particles.length < targetPop && Math.random() < (atk ? 0.85 : 0.42)) {
        particles.push(spawnParticle());
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        if (!reducedMotion) {
          p.x += p.vx;
        }

        const passedPrism = p.x > prismX;
        if (passedPrism && curMode === 'prism') {
          if (p.deflected) {
            p.vy += 0.22;
            p.vx *= 0.96;
            p.alpha -= 0.04;
            p.y += p.vy;
          } else {
            const target = laneTargetY[p.lane];
            p.y += (target - p.y) * 0.085;
            if (
              curAdguard === 'enforced' &&
              (p.lane === 'bot' || p.lane === 'suspect') &&
              p.x >= shieldX - 4 &&
              p.x <= shieldX + 8
            ) {
              p.deflected = true;
              p.vx = -0.6;
              p.vy = -1.1 + Math.random() * 2.2;
              if (!p.sparked && sparks.length < 48) {
                p.sparked = true;
                sparks.push({
                  x: shieldX,
                  y: p.y,
                  vx: -1.4 - Math.random() * 1.4,
                  vy: (Math.random() - 0.5) * 3.2,
                  life: 1,
                  color: LANE_COLORS[p.lane],
                });
                if (ripples.length < 10 && p.lane === 'bot') {
                  ripples.push({ x: shieldX, y: p.y, r: 3, life: 1, color: '#FB7185' });
                }
              }
            }
          }
        } else if (passedPrism && curMode === 'raw') {
          p.y += (midY + (Math.random() - 0.5) * 34 - p.y) * 0.06;
        }

        const color =
          !passedPrism || curMode === 'raw' ? '#EBF4F3' : LANE_COLORS[p.lane];

        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, p.alpha));
        ctx.fillStyle = color;
        ctx.shadowColor = color;
        ctx.shadowBlur = curMode === 'prism' && passedPrism ? 8 : 3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        if (!reducedMotion && (p.x > width + 10 || p.alpha <= 0.04 || p.y > height + 10)) {
          particles[i] = spawnParticle();
        }
      }

      // Shockwave ripples on shield deflection
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        rp.r += 1.45;
        rp.life -= 0.04;
        if (rp.life <= 0) {
          ripples.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = rp.life * 0.65;
        ctx.strokeStyle = rp.color;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Sparks on AdGuard deflection
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.x += s.vx;
        s.y += s.vy;
        s.life -= 0.06;
        if (s.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = s.life;
        ctx.fillStyle = s.color;
        ctx.fillRect(s.x, s.y, 2.5, 2.5);
        ctx.restore();
      }

      // Lane Right Labels (never overlap canvas)
      ctx.save();
      ctx.font = '600 11px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'right';
      if (curMode === 'prism') {
        const labels: { lane: Lane; text: string }[] = [
          { lane: 'human', text: lang === 'zh' ? '真实人类 · 0-14 放行' : 'Verified Human · Pass' },
          { lane: 'crawler', text: lang === 'zh' ? 'AI 爬虫 · GEO 收录' : 'AI Crawlers · Logged' },
          { lane: 'suspect', text: lang === 'zh' ? '可疑代理 · 隔离观测' : 'Suspect · Audited' },
          {
            lane: 'bot',
            text:
              curAdguard === 'enforced'
                ? lang === 'zh'
                  ? '机器流量 · 已阻断'
                  : 'Bot IVT · Blocked'
                : lang === 'zh'
                ? '机器流量 · 影子审计'
                : 'Bot IVT · Shadow',
          },
        ];
        labels.forEach((l) => {
          ctx.fillStyle = LANE_COLORS[l.lane];
          ctx.fillText(l.text, width - 14, laneTargetY[l.lane] - 9);
        });
      } else {
        ctx.fillStyle = 'rgba(235, 244, 243, 0.72)';
        ctx.fillText(
          lang === 'zh' ? '传统统计视野：真假流量混杂、虚高污染' : 'Legacy View: Mixed Raw Hits + Bot Noise',
          width - 14,
          midY - 46
        );
      }
      ctx.restore();

      if (!reducedMotion) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    renderFrame();
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [lang]);

  const activeTicker = (lang === 'zh' ? TICKER_ITEMS.zh : TICKER_ITEMS.en)[tickerIdx];
  const purityPct = ((stats.clean / Math.max(1, stats.clean + stats.blocked)) * 100).toFixed(1);

  return (
    <div className="min-w-0 w-full overflow-hidden rounded-xl bg-[#040A14]">
      {/* Control Stage Header */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-white/10 px-4 py-3 text-[12px]">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex rounded-md border border-white/15 bg-[#040A14] p-0.5">
            <button
              type="button"
              onClick={() => setMode('prism')}
              className={`rounded px-2.5 py-1 font-medium transition-colors ${
                mode === 'prism'
                  ? 'bg-emerald-500 text-[#031510]'
                  : 'text-[#9DB5BC] hover:text-white'
              }`}
            >
              {tr('Prism Split', '棱镜分光')}
            </button>
            <button
              type="button"
              onClick={() => setMode('raw')}
              className={`rounded px-2.5 py-1 font-medium transition-colors ${
                mode === 'raw'
                  ? 'bg-white/20 text-white'
                  : 'text-[#9DB5BC] hover:text-white'
              }`}
            >
              {tr('Raw Mixed', '原始混杂')}
            </button>
          </div>

          <button
            type="button"
            onClick={() => setAdguard(adguard === 'enforced' ? 'shadow' : 'enforced')}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-medium transition-colors ${
              adguard === 'enforced'
                ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                : 'border-amber-400/40 bg-amber-500/15 text-amber-300'
            }`}
          >
            {adguard === 'enforced' ? (
              <ShieldCheck className="h-3.5 w-3.5" />
            ) : (
              <ShieldOff className="h-3.5 w-3.5" />
            )}
            <span>
              {adguard === 'enforced'
                ? tr('AdGuard: Enforced', 'AdGuard: 拦截保护')
                : tr('AdGuard: Shadow', 'AdGuard: 影子审计')}
            </span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => setAttackActive(true)}
          className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1 font-semibold transition-colors ${
            attackActive
              ? 'border-rose-400 bg-rose-500/25 text-rose-200'
              : 'border-rose-400/40 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'
          }`}
        >
          <Zap className="h-3.5 w-3.5" />
          <span>
            {attackActive
              ? tr('Bot Surge Incoming...', '机器攻击脉冲演示中...')
              : tr('Simulate Bot Attack', '模拟恶意机器脉冲')}
          </span>
        </button>
      </div>

      {/* Live Canvas */}
      <div ref={containerRef} className="relative min-w-0 w-full overflow-hidden bg-[#040A14]">
        <canvas ref={canvasRef} className="block w-full" />

        {/* Live Telemetry Counters Strip */}
        <div className="grid grid-cols-3 border-t border-white/10 bg-[#05101A]/90 px-4 py-2.5 text-[12px]">
          <div>
            <div className="text-[#8DB2BA]">{tr('Clean Human UV', '纯净真实访客')}</div>
            <div className="font-display tabular text-[16px] font-bold text-[#10B981]">
              {stats.clean.toLocaleString('en-US')}
            </div>
          </div>
          <div className="border-l border-white/10 pl-3">
            <div className="text-[#8DB2BA]">{tr('Traffic Purity', '流量纯净度')}</div>
            <div className="font-display tabular text-[16px] font-bold text-[#38BDF8]">
              {purityPct}%
            </div>
          </div>
          <div className="border-l border-white/10 pl-3">
            <div className="text-[#8DB2BA]">
              {adguard === 'enforced' ? tr('IVT Deflected', '已拦截机器请求') : tr('IVT Flagged', '已标记机器请求')}
            </div>
            <div className="font-display tabular text-[16px] font-bold text-[#FB7185]">
              {stats.blocked.toLocaleString('en-US')}
            </div>
          </div>
        </div>
      </div>

      {/* Live Classification Ticker */}
      <div className="flex min-w-0 items-center justify-between gap-3 overflow-hidden border-t border-white/10 bg-[#040A14] px-4 py-2 text-[12px]">
        <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
          <span
            className="h-2 w-2 shrink-0 rounded-full"
            style={{ backgroundColor: LANE_COLORS[activeTicker.lane] }}
          />
          <span className="truncate font-mono text-[#EBF4F3]">{activeTicker.text}</span>
        </div>
        <span className="shrink-0 font-mono text-[11px] text-[#8DB2BA]">SAMPLE FEED</span>
      </div>
    </div>
  );
}
