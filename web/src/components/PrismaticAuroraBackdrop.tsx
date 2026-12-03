'use client';

import React, { useEffect, useRef } from 'react';

interface PrismaticAuroraBackdropProps {
  className?: string;
  variant?: 'hero' | 'section';
}

interface AuroraOrb {
  x: number;
  y: number;
  r: number;
  rgb: string;
  alpha: number;
  sx: number;
  sy: number;
}

interface SilkCurtain {
  yRatio: number;
  ampRatio: number;
  heightRatio: number;
  freq: number;
  speed: number;
  rgb: string;
  alpha: number;
  phaseOffset: number;
}

interface PrismShaft {
  base: number;
  speed: number;
  width: number;
  rgb: string;
  alpha: number;
}

interface OpticalConduit {
  sx: number;
  sy: number;
  cx: number;
  cy: number;
  ex: number;
  ey: number;
  rgb: string;
}

function quadPoint(
  x0: number,
  y0: number,
  cx: number,
  cy: number,
  x1: number,
  y1: number,
  t: number
): [number, number] {
  const mt = 1 - t;
  return [mt * mt * x0 + 2 * mt * t * cx + t * t * x1, mt * mt * y0 + 2 * mt * t * cy + t * t * y1];
}

/**
 * Full-bleed kinetic aurora, 26.5deg Logo A light shafts, flowing optical traffic
 * conduits, and rising photon motes rendered behind dark PrismUV chambers.
 */
export function PrismaticAuroraBackdrop({
  className = '',
  variant = 'hero',
}: PrismaticAuroraBackdropProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const parent = canvas?.parentElement;
    if (!canvas || !parent) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const isHero = variant === 'hero';
    let w = 1280;
    let h = isHero ? 860 : 540;
    let inView = true;
    let rafId = 0;
    let phase = reduced ? 1.4 : 0;

    let targetPx = 0;
    let targetPy = 0;
    let curPx = 0;
    let curPy = 0;

    const resize = () => {
      const rect = parent.getBoundingClientRect();
      w = Math.max(320, rect.width);
      h = Math.max(isHero ? 560 : 380, rect.height);
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const ro = new ResizeObserver(resize);
    ro.observe(parent);

    const onMouseMove = (e: MouseEvent) => {
      if (!isHero || reduced) return;
      targetPx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 56;
      targetPy = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 40;
    };
    if (isHero) {
      window.addEventListener('mousemove', onMouseMove, { passive: true });
    }

    const orbs: AuroraOrb[] = isHero
      ? [
          { x: 0.16, y: 0.2, r: 0.36, rgb: '16, 245, 160', alpha: 0.15, sx: 0.65, sy: 0.45 },
          { x: 0.84, y: 0.16, r: 0.38, rgb: '34, 211, 238', alpha: 0.14, sx: -0.52, sy: 0.62 },
          { x: 0.52, y: 0.44, r: 0.34, rgb: '59, 130, 246', alpha: 0.12, sx: 0.44, sy: -0.55 },
          { x: 0.18, y: 0.52, r: 0.29, rgb: '251, 191, 36', alpha: 0.11, sx: 0.58, sy: 0.42 },
          { x: 0.85, y: 0.54, r: 0.31, rgb: '251, 113, 133', alpha: 0.12, sx: -0.46, sy: -0.5 },
        ]
      : [
          { x: 0.18, y: 0.24, r: 0.36, rgb: '16, 245, 160', alpha: 0.13, sx: 0.55, sy: 0.4 },
          { x: 0.82, y: 0.26, r: 0.38, rgb: '34, 211, 238', alpha: 0.13, sx: -0.48, sy: 0.52 },
          { x: 0.5, y: 0.52, r: 0.34, rgb: '59, 130, 246', alpha: 0.11, sx: 0.38, sy: -0.45 },
          { x: 0.24, y: 0.76, r: 0.32, rgb: '251, 191, 36', alpha: 0.11, sx: 0.46, sy: 0.34 },
          { x: 0.8, y: 0.78, r: 0.34, rgb: '251, 113, 133', alpha: 0.12, sx: -0.4, sy: -0.42 },
        ];

    const curtains: SilkCurtain[] = isHero
      ? [
          { yRatio: 0.15, ampRatio: 0.032, heightRatio: 0.13, freq: 2.1, speed: 1.05, rgb: '16, 245, 160', alpha: 0.105, phaseOffset: 0 },
          { yRatio: 0.26, ampRatio: 0.038, heightRatio: 0.15, freq: 1.7, speed: -0.88, rgb: '34, 211, 238', alpha: 0.095, phaseOffset: 1.6 },
          { yRatio: 0.39, ampRatio: 0.034, heightRatio: 0.14, freq: 2.4, speed: 0.76, rgb: '251, 191, 36', alpha: 0.075, phaseOffset: 3.1 },
          { yRatio: 0.52, ampRatio: 0.036, heightRatio: 0.15, freq: 1.9, speed: -0.96, rgb: '251, 113, 133', alpha: 0.085, phaseOffset: 4.5 },
        ]
      : [
          { yRatio: 0.22, ampRatio: 0.04, heightRatio: 0.16, freq: 2.0, speed: 0.9, rgb: '16, 245, 160', alpha: 0.09, phaseOffset: 0.4 },
          { yRatio: 0.42, ampRatio: 0.045, heightRatio: 0.18, freq: 1.6, speed: -0.8, rgb: '34, 211, 238', alpha: 0.09, phaseOffset: 2.0 },
          { yRatio: 0.62, ampRatio: 0.04, heightRatio: 0.16, freq: 2.2, speed: 0.72, rgb: '251, 191, 36', alpha: 0.075, phaseOffset: 3.7 },
          { yRatio: 0.78, ampRatio: 0.038, heightRatio: 0.16, freq: 1.8, speed: -0.84, rgb: '251, 113, 133', alpha: 0.08, phaseOffset: 5.1 },
        ];

    const shafts: PrismShaft[] = [
      { base: 0.1, speed: 0.032, width: 145, rgb: '16, 245, 160', alpha: 0.068 },
      { base: 0.48, speed: 0.025, width: 170, rgb: '34, 211, 238', alpha: 0.07 },
      { base: 0.84, speed: 0.028, width: 120, rgb: '251, 191, 36', alpha: 0.05 },
      { base: 1.18, speed: 0.022, width: 135, rgb: '251, 113, 133', alpha: 0.056 },
    ];

    // Thematic incoming web request conduits sweeping around Hero margins into prism observatory
    const conduits: OpticalConduit[] = isHero
      ? [
          { sx: -0.04, sy: 0.14, cx: 0.17, cy: 0.07, ex: 0.44, ey: 0.55, rgb: '16, 245, 160' },
          { sx: -0.05, sy: 0.31, cx: 0.14, cy: 0.25, ex: 0.47, ey: 0.56, rgb: '34, 211, 238' },
          { sx: -0.03, sy: 0.48, cx: 0.19, cy: 0.44, ex: 0.45, ey: 0.58, rgb: '251, 191, 36' },
          { sx: 1.04, sy: 0.13, cx: 0.83, cy: 0.08, ex: 0.56, ey: 0.55, rgb: '34, 211, 238' },
          { sx: 1.05, sy: 0.3, cx: 0.86, cy: 0.26, ex: 0.53, ey: 0.56, rgb: '251, 113, 133' },
          { sx: 1.03, sy: 0.47, cx: 0.81, cy: 0.43, ex: 0.55, ey: 0.58, rgb: '16, 245, 160' },
        ]
      : [];

    const packets = conduits.flatMap((c, ci) =>
      [0, 1, 2].map((pi) => ({
        c,
        ci,
        t: (pi / 3 + ci * 0.11) % 1,
        speed: 0.0034 + ((ci + pi) % 4) * 0.0007,
      }))
    );

    const motePalette = ['235, 248, 245', '16, 245, 160', '34, 211, 238', '251, 191, 36'];
    const motes = Array.from({ length: 38 }, (_, idx) => ({
      x: (idx * 0.0618 + Math.random() * 0.04) % 1,
      y: Math.random(),
      s: 0.00055 + Math.random() * 0.00065,
      r: 0.9 + Math.random() * 1.4,
      a: 0.16 + Math.random() * 0.24,
      twinkleOffset: idx * 0.7,
      rgb: motePalette[idx % motePalette.length],
    }));

    const createOrbSprite = (rgb: string, alpha: number) => {
      const off = document.createElement('canvas');
      off.width = 256;
      off.height = 256;
      const octx = off.getContext('2d');
      if (octx) {
        const g = octx.createRadialGradient(128, 128, 0, 128, 128, 128);
        g.addColorStop(0, `rgba(${rgb}, ${alpha})`);
        g.addColorStop(0.5, `rgba(${rgb}, ${(alpha * 0.42).toFixed(3)})`);
        g.addColorStop(1, `rgba(${rgb}, 0)`);
        octx.fillStyle = g;
        octx.fillRect(0, 0, 256, 256);
      }
      return off;
    };

    const orbSprites = orbs.map((o) => createOrbSprite(o.rgb, o.alpha));

    const drawClouds = () => {
      for (let i = 0; i < orbs.length; i++) {
        const o = orbs[i];
        const cx = (o.x + Math.sin(phase * o.sx + i * 1.1) * 0.14) * w + curPx * 0.7;
        const cy = (o.y + Math.cos(phase * o.sy + i * 0.9) * 0.11) * h + curPy * 0.6;
        const rad = o.r * Math.max(w, h);
        ctx.drawImage(orbSprites[i], cx - rad, cy - rad, rad * 2, rad * 2);
      }
    };

    const drawCurtains = () => {
      const steps = 22;
      for (let i = 0; i < curtains.length; i++) {
        const c = curtains[i];
        const baseY = c.yRatio * h + curPy * 0.45;
        const bandH = c.heightRatio * h;
        const amp = c.ampRatio * h;

        const topPts: Array<[number, number]> = [];
        let minY = h;
        let maxY = 0;

        for (let s = 0; s <= steps; s++) {
          const u = s / steps;
          const x = u * w;
          const wave =
            Math.sin(u * Math.PI * c.freq + phase * c.speed + c.phaseOffset) * amp +
            Math.cos(u * Math.PI * (c.freq * 1.45) - phase * c.speed * 0.65) * (amp * 0.42);
          const y = baseY + wave;
          topPts.push([x, y]);
          if (y < minY) minY = y;
          if (y + bandH > maxY) maxY = y + bandH;
        }

        const grad = ctx.createLinearGradient(0, minY, 0, maxY);
        grad.addColorStop(0, `rgba(${c.rgb}, 0)`);
        grad.addColorStop(0.45, `rgba(${c.rgb}, ${c.alpha})`);
        grad.addColorStop(1, `rgba(${c.rgb}, 0)`);

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(topPts[0][0], topPts[0][1]);
        for (let s = 1; s <= steps; s++) {
          ctx.lineTo(topPts[s][0], topPts[s][1]);
        }
        for (let s = steps; s >= 0; s--) {
          const ridgeVar = Math.sin(s * 0.35 + phase * c.speed) * 10;
          ctx.lineTo(topPts[s][0], topPts[s][1] + bandH + ridgeVar);
        }
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = `rgba(${c.rgb}, ${(c.alpha * 0.72).toFixed(3)})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(topPts[0][0], topPts[0][1] + bandH * 0.45);
        for (let s = 1; s <= steps; s++) {
          ctx.lineTo(topPts[s][0], topPts[s][1] + bandH * 0.45);
        }
        ctx.stroke();
      }
    };

    const drawShafts = () => {
      const dx = h * 0.5;
      for (let i = 0; i < shafts.length; i++) {
        const s = shafts[i];
        const progress = ((s.base + phase * s.speed) % 1.5 + 1.5) % 1.5;
        const x0 = (progress - 0.25) * w + curPx * 0.5;
        const grad = ctx.createLinearGradient(x0, 0, x0 + s.width, 0);
        grad.addColorStop(0, `rgba(${s.rgb}, 0)`);
        grad.addColorStop(0.5, `rgba(${s.rgb}, ${s.alpha})`);
        grad.addColorStop(1, `rgba(${s.rgb}, 0)`);

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(x0, 0);
        ctx.lineTo(x0 + s.width, 0);
        ctx.lineTo(x0 + s.width - dx, h);
        ctx.lineTo(x0 - dx, h);
        ctx.closePath();
        ctx.fill();

        const cx = x0 + s.width * 0.5;
        ctx.strokeStyle = `rgba(${s.rgb}, 0.09)`;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(cx, 0);
        ctx.lineTo(cx - dx, h);
        ctx.stroke();
      }
    };

    const drawConduitsAndGrid = () => {
      const gridStep = 44;
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.025)';
      ctx.lineWidth = 1;
      for (let gx = (curPx * 0.2) % gridStep; gx < w; gx += gridStep) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, h);
        ctx.stroke();
      }
      for (let gy = (curPy * 0.2) % gridStep; gy < h; gy += gridStep) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(w, gy);
        ctx.stroke();
      }

      const scanY = ((phase * 0.14) % 1.2) * h - h * 0.1;
      const scanGrad = ctx.createLinearGradient(0, scanY - 40, 0, scanY + 40);
      scanGrad.addColorStop(0, 'rgba(34, 211, 238, 0)');
      scanGrad.addColorStop(0.5, 'rgba(34, 211, 238, 0.04)');
      scanGrad.addColorStop(1, 'rgba(34, 211, 238, 0)');
      ctx.fillStyle = scanGrad;
      ctx.fillRect(0, Math.max(0, scanY - 40), w, 80);

      if (!isHero) return;

      for (let i = 0; i < conduits.length; i++) {
        const c = conduits[i];
        const x0 = c.sx * w;
        const y0 = c.sy * h;
        const cx = c.cx * w + curPx * 0.35;
        const cy = c.cy * h + curPy * 0.35;
        const x1 = c.ex * w;
        const y1 = c.ey * h;

        ctx.strokeStyle = `rgba(${c.rgb}, 0.06)`;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.quadraticCurveTo(cx, cy, x1, y1);
        ctx.stroke();

        const edgeX = c.sx < 0 ? 18 : w - 18;
        const edgeY = y0 + (y1 - y0) * 0.08;
        const pulseA = 0.18 + 0.18 * Math.sin(phase * 2.5 + i);
        ctx.fillStyle = `rgba(${c.rgb}, ${pulseA.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(edgeX, edgeY, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }

      for (let i = 0; i < packets.length; i++) {
        const p = packets[i];
        if (!reduced) {
          p.t = (p.t + p.speed) % 1;
        }
        const { c } = p;
        const x0 = c.sx * w;
        const y0 = c.sy * h;
        const cx = c.cx * w + curPx * 0.35;
        const cy = c.cy * h + curPy * 0.35;
        const x1 = c.ex * w;
        const y1 = c.ey * h;

        const [hx, hy] = quadPoint(x0, y0, cx, cy, x1, y1, p.t);
        const tTail = Math.max(0, p.t - 0.055);
        const [tx, ty] = quadPoint(x0, y0, cx, cy, x1, y1, tTail);

        const trailGrad = ctx.createLinearGradient(tx, ty, hx, hy);
        trailGrad.addColorStop(0, `rgba(${c.rgb}, 0)`);
        trailGrad.addColorStop(1, `rgba(${c.rgb}, 0.48)`);
        ctx.strokeStyle = trailGrad;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(hx, hy);
        ctx.stroke();

        ctx.fillStyle = `rgba(${c.rgb}, 0.16)`;
        ctx.beginPath();
        ctx.arc(hx, hy, 5.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = `rgba(${c.rgb}, 0.56)`;
        ctx.beginPath();
        ctx.arc(hx, hy, 2.1, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const drawFrame = () => {
      if (!reduced) {
        phase += 0.017;
        curPx += (targetPx - curPx) * 0.06;
        curPy += (targetPy - curPy) * 0.06;
      }

      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, w, h);

      ctx.globalCompositeOperation = 'lighter';
      drawClouds();
      drawCurtains();
      drawShafts();
      drawConduitsAndGrid();

      for (let i = 0; i < motes.length; i++) {
        const m = motes[i];
        if (!reduced) {
          m.y -= m.s;
          if (m.y < -0.02) m.y = 1.02;
        }
        const twinkle = 0.55 + 0.45 * Math.sin(phase * 2.2 + m.twinkleOffset);
        const alpha = (m.a * twinkle).toFixed(3);
        ctx.fillStyle = `rgba(${m.rgb}, ${alpha})`;
        ctx.beginPath();
        ctx.arc(m.x * w, m.y * h, m.r, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.globalCompositeOperation = 'source-over';
      if (isHero) {
        const scX = w * 0.5;
        const scY = h * 0.23;
        const scR = Math.max(260, w * 0.36);
        const scrim = ctx.createRadialGradient(scX, scY, 0, scX, scY, scR);
        scrim.addColorStop(0, 'rgba(5, 9, 20, 0.54)');
        scrim.addColorStop(0.65, 'rgba(5, 9, 20, 0.25)');
        scrim.addColorStop(1, 'rgba(5, 9, 20, 0)');
        ctx.fillStyle = scrim;
        ctx.fillRect(0, 0, w, h);
      }
    };

    const tick = () => {
      drawFrame();
      if (!reduced && inView) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = 0;
      }
    };

    const startLoop = () => {
      if (!reduced && inView && rafId === 0) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((entry) => entry.isIntersecting);
        if (visible && !inView) {
          inView = true;
          startLoop();
        } else if (!visible && inView) {
          inView = false;
          if (rafId !== 0) {
            cancelAnimationFrame(rafId);
            rafId = 0;
          }
        }
      },
      { threshold: 0.01 }
    );
    io.observe(parent);

    drawFrame();
    startLoop();

    return () => {
      if (rafId !== 0) cancelAnimationFrame(rafId);
      io.disconnect();
      ro.disconnect();
      if (isHero) {
        window.removeEventListener('mousemove', onMouseMove);
      }
    };
  }, [variant]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 z-0 h-full w-full ${className}`}
    />
  );
}
