'use client';

import React, { useRef } from 'react';
import { Download, X } from 'lucide-react';
import { formatCompact } from '@/lib/api';

interface SocialProofCardModalProps {
  open: boolean;
  onClose: () => void;
  siteName: string;
  domain: string;
  period: string;
  cleanUv: number;
  purityPct: number;
  aiCrawls: number;
  conversionRate: number;
}

export function SocialProofCardModal({
  open,
  onClose,
  siteName,
  domain,
  period,
  cleanUv,
  purityPct,
  aiCrawls,
  conversionRate,
}: SocialProofCardModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  if (!open) return null;

  const drawAndDownload = () => {
    const canvas = canvasRef.current || document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 630;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Background
    ctx.fillStyle = '#080B10';
    ctx.fillRect(0, 0, 1200, 630);

    // Optical dot grid
    ctx.fillStyle = 'rgba(243,246,250,0.08)';
    for (let x = 40; x < 1200; x += 28) {
      for (let y = 40; y < 630; y += 28) {
        ctx.fillRect(x, y, 1.5, 1.5);
      }
    }

    // Outer optical hairline frame
    ctx.strokeStyle = '#1E2636';
    ctx.lineWidth = 2;
    ctx.strokeRect(48, 48, 1104, 534);

    // Top 4-band prism spectrum bar
    const grad = ctx.createLinearGradient(48, 48, 1152, 48);
    grad.addColorStop(0, '#10B981');
    grad.addColorStop(0.55, '#3B82F6');
    grad.addColorStop(0.82, '#F59E0B');
    grad.addColorStop(1, '#EF4444');
    ctx.fillStyle = grad;
    ctx.fillRect(48, 48, 1104, 4);

    // Brand header
    ctx.fillStyle = '#F3F6FA';
    ctx.font = '700 28px system-ui, -apple-system, sans-serif';
    ctx.fillText(`PrismUV Verified Observatory · ${domain}`, 88, 122);

    ctx.fillStyle = '#8B9BB0';
    ctx.font = '500 22px system-ui, -apple-system, sans-serif';
    ctx.fillText(`${siteName} · Rolling ${period} Optical Traffic Audit`, 88, 162);

    // Hero Metric
    ctx.fillStyle = '#10B981';
    ctx.font = '700 104px system-ui, -apple-system, sans-serif';
    ctx.fillText(formatCompact(cleanUv), 88, 315);

    ctx.fillStyle = '#A4B1C5';
    ctx.font = '500 24px system-ui, -apple-system, sans-serif';
    ctx.fillText('Verified Human Visitors (Bot & Crawler Filtered)', 88, 358);

    // 3 Secondary metrics
    const stats = [
      { label: 'Traffic Purity', val: `${purityPct}%`, color: '#10B981', x: 88 },
      { label: 'AI & Search Crawls', val: formatCompact(aiCrawls), color: '#3B82F6', x: 440 },
      { label: 'Core Conversion', val: `${conversionRate}%`, color: '#F3F6FA', x: 800 },
    ];
    for (const st of stats) {
      ctx.fillStyle = '#8B9BB0';
      ctx.font = '500 20px system-ui, -apple-system, sans-serif';
      ctx.fillText(st.label, st.x, 455);
      ctx.fillStyle = st.color;
      ctx.font = '700 44px system-ui, -apple-system, sans-serif';
      ctx.fillText(st.val, st.x, 512);
    }

    // Footer signature
    ctx.fillStyle = '#667085';
    ctx.font = '500 18px system-ui, -apple-system, sans-serif';
    ctx.fillText('3-Layer IVT Verification · Zero-Cookie Fingerprint Hashing · prismuv.com', 88, 558);

    const a = document.createElement('a');
    a.download = `prismuv-${domain}-verified.png`;
    a.href = canvas.toDataURL('image/png');
    a.click();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4" onClick={onClose}>
      <div className="panel w-full max-w-2xl overflow-hidden shadow-[var(--shadow-hud)]" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-4">
          <h3 className="text-[16px] font-semibold">Build-in-Public Verified Proof Card</h3>
          <button type="button" onClick={onClose} className="text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5">
          <div className="overflow-hidden rounded-lg border border-[#1E2636] bg-[#080B10] p-6 text-[#F3F6FA]">
            <div className="prism-hairline -mx-6 -mt-6 mb-5" />
            <div className="text-[14px] font-semibold text-[#A4B1C5]">{domain} · {period} Audited Report</div>
            <div className="mt-3 font-display text-[3rem] font-bold tabular text-[#10B981]">
              {formatCompact(cleanUv)}
            </div>
            <div className="text-[14px] text-[#A4B1C5]">Verified Human Visitors (Bots Excluded)</div>
            <div className="mt-6 grid grid-cols-3 gap-4 border-t border-[#1E2636] pt-4 tabular">
              <div>
                <div className="text-[12px] text-[#8B9BB0]">Optical Purity</div>
                <div className="text-[1.25rem] font-bold text-[#10B981]">{purityPct}%</div>
              </div>
              <div>
                <div className="text-[12px] text-[#8B9BB0]">AI & Search Crawls</div>
                <div className="text-[1.25rem] font-bold text-[#3B82F6]">{formatCompact(aiCrawls)}</div>
              </div>
              <div>
                <div className="text-[12px] text-[#8B9BB0]">Goal Conversion</div>
                <div className="text-[1.25rem] font-bold">{conversionRate}%</div>
              </div>
            </div>
          </div>

          <canvas ref={canvasRef} className="hidden" />

          <div className="mt-4 flex justify-end gap-3">
            <button type="button" onClick={onClose} className="btn-secondary">Close</button>
            <button type="button" onClick={drawAndDownload} className="btn-primary">
              <Download className="h-4 w-4" />
              Export 1200×630 PNG
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
