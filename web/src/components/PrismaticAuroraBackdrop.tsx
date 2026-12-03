'use client';

import React, { useEffect, useRef } from 'react';

interface PrismaticAuroraBackdropProps {
  className?: string;
}

export function PrismaticAuroraBackdrop({ className = '' }: PrismaticAuroraBackdropProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !canvas.parentElement) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let w = 1280;
    let h = 760;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      w = Math.max(320, rect.width);
      h = Math.max(460, rect.height);
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const ro = new ResizeObserver(resize);
    ro.observe(canvas.parentElement);

    const orbs = [
      { x: 0.2, y: 0.24, r: 0.36, c: 'rgba(16, 245, 160, 0.14)', sx: 0.38, sy: 0.27 },
      { x: 0.78, y: 0.2, r: 0.38, c: 'rgba(34, 211, 238, 0.14)', sx: -0.31, sy: 0.42 },
      { x: 0.5, y: 0.56, r: 0.32, c: 'rgba(59, 130, 246, 0.12)', sx: 0.24, sy: -0.35 },
      { x: 0.16, y: 0.78, r: 0.26, c: 'rgba(251, 191, 36, 0.085)', sx: 0.32, sy: 0.22 },
      { x: 0.85, y: 0.75, r: 0.27, c: 'rgba(251, 113, 133, 0.095)', sx: -0.22, sy: -0.29 },
    ];

    const motes = Array.from({ length: 40 }, () => ({
      x: Math.random(),
      y: Math.random(),
      s: 0.00035 + Math.random() * 0.0007,
      r: 0.9 + Math.random() * 1.5,
      a: 0.25 + Math.random() * 0.4,
    }));

    let phase = 0;
    let rafId = 0;

    const draw = () => {
      phase += 0.012;
      ctx.clearRect(0, 0, w, h);

      // 1. Multi-spectral prismatic aurora clouds
      for (let i = 0; i < orbs.length; i++) {
        const o = orbs[i];
        const cx = (o.x + Math.sin(phase * o.sx + i) * 0.085) * w;
        const cy = (o.y + Math.cos(phase * o.sy + i) * 0.085) * h;
        const rad = o.r * Math.max(w, h);
        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
        grad.addColorStop(0, o.c);
        grad.addColorStop(1, 'rgba(5, 9, 20, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      }

      // 2. Collimated 26.5deg optical refraction sheen bands echoing Logo A
      ctx.save();
      const beamShifts = [0.22, 0.56, 0.84];
      const beamColors = ['rgba(16, 245, 160, 0.04)', 'rgba(34, 211, 238, 0.04)', 'rgba(251, 191, 36, 0.025)'];
      beamShifts.forEach((bx, idx) => {
        const drift = Math.sin(phase * 0.4 + idx * 1.8) * 35;
        const x0 = bx * w + drift;
        const dx = h * 0.5;
        const grad = ctx.createLinearGradient(x0, 0, x0 - dx + 140, h);
        grad.addColorStop(0, 'transparent');
        grad.addColorStop(0.5, beamColors[idx]);
        grad.addColorStop(1, 'transparent');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(x0, 0);
        ctx.lineTo(x0 + 130, 0);
        ctx.lineTo(x0 + 130 - dx, h);
        ctx.lineTo(x0 - dx, h);
        ctx.closePath();
        ctx.fill();
      });
      ctx.restore();

      // 3. Ascending optical photon motes
      for (const m of motes) {
        if (!reduced) {
          m.y -= m.s;
          if (m.y < -0.02) m.y = 1.02;
        }
        ctx.fillStyle = `rgba(235, 248, 245, ${m.a})`;
        ctx.beginPath();
        ctx.arc(m.x * w, m.y * h, m.r, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!reduced) {
        rafId = requestAnimationFrame(draw);
      }
    };

    draw();
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 h-full w-full ${className}`}
    />
  );
}
