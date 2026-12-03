'use client';

import React, { useRef } from 'react';
import { Download, X } from 'lucide-react';
import { formatCompact } from '@/lib/api';
import { useI18n } from '@/components/I18nProvider';
import { useDialogFocus } from '@/lib/useDialogFocus';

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
  const { tr } = useI18n();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const modalRef = useRef<HTMLDivElement | null>(null);

  useDialogFocus(open, modalRef, onClose, true);

  if (!open) return null;

  const drawAndDownload = () => {
    const canvas = canvasRef.current || document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 630;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const bgGrad = ctx.createLinearGradient(0, 0, 1200, 630);
    bgGrad.addColorStop(0, '#040A14');
    bgGrad.addColorStop(0.55, '#071524');
    bgGrad.addColorStop(1, '#071A21');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 1200, 630);

    ctx.fillStyle = 'rgba(235, 244, 243, 0.08)';
    for (let x = 40; x < 1200; x += 28) {
      for (let y = 40; y < 630; y += 28) {
        ctx.fillRect(x, y, 1.5, 1.5);
      }
    }

    ctx.strokeStyle = '#153947';
    ctx.lineWidth = 2;
    ctx.strokeRect(48, 48, 1104, 534);

    const grad = ctx.createLinearGradient(48, 48, 1152, 48);
    grad.addColorStop(0, '#10F5A0');
    grad.addColorStop(0.42, '#22D3EE');
    grad.addColorStop(0.75, '#FBBF24');
    grad.addColorStop(1, '#FB7185');
    ctx.fillStyle = grad;
    ctx.fillRect(48, 48, 1104, 5);

    // Draw Logo A (Monolith Prism) mark at top-left beside title
    ctx.save();
    ctx.translate(84, 88);
    ctx.scale(0.65, 0.65);
    ctx.fillStyle = '#EEF6F5';
    ctx.beginPath();
    ctx.moveTo(30, 8); ctx.lineTo(7, 54); ctx.lineTo(21, 54); ctx.lineTo(37, 22); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#10F5A0';
    ctx.beginPath();
    ctx.moveTo(39, 25); ctx.lineTo(57, 25); ctx.lineTo(54.5, 32.5); ctx.lineTo(35.25, 32.5); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#22D3EE';
    ctx.beginPath();
    ctx.moveTo(33.5, 36); ctx.lineTo(52, 36); ctx.lineTo(49.5, 43.5); ctx.lineTo(29.75, 43.5); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#FB7185';
    ctx.beginPath();
    ctx.moveTo(28.25, 46.5); ctx.lineTo(44.5, 46.5); ctx.lineTo(42, 54); ctx.lineTo(24.5, 54); ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#EBF4F3';
    ctx.font = '700 28px system-ui, -apple-system, sans-serif';
    ctx.fillText(`PrismUV Verified Observatory · ${domain}`, 138, 122);

    ctx.fillStyle = '#8DB2BA';
    ctx.font = '500 22px system-ui, -apple-system, sans-serif';
    ctx.fillText(`${siteName} · Rolling ${period} Optical Traffic Audit`, 88, 162);

    ctx.fillStyle = '#10B981';
    ctx.font = '700 104px system-ui, -apple-system, sans-serif';
    ctx.fillText(formatCompact(cleanUv), 88, 315);

    ctx.fillStyle = '#9DB5BC';
    ctx.font = '500 24px system-ui, -apple-system, sans-serif';
    ctx.fillText('Verified Human Visitors (Bot & Crawler Filtered)', 88, 358);

    const stats = [
      { label: 'Optical Purity', val: `${purityPct}%`, color: '#10B981', x: 88 },
      { label: 'AI & Search Crawls', val: formatCompact(aiCrawls), color: '#38BDF8', x: 440 },
      { label: 'Core Conversion', val: `${conversionRate}%`, color: '#EBF4F3', x: 800 },
    ];
    for (const st of stats) {
      ctx.fillStyle = '#8DB2BA';
      ctx.font = '500 20px system-ui, -apple-system, sans-serif';
      ctx.fillText(st.label, st.x, 455);
      ctx.fillStyle = st.color;
      ctx.font = '700 44px system-ui, -apple-system, sans-serif';
      ctx.fillText(st.val, st.x, 512);
    }

    ctx.fillStyle = '#6C8E96';
    ctx.font = '500 18px system-ui, -apple-system, sans-serif';
    ctx.fillText('3-Layer IVT Verification · Zero-Cookie Fingerprint Hashing · prismuv', 88, 558);

    const a = document.createElement('a');
    a.download = `prismuv-${domain}-verified.png`;
    a.href = canvas.toDataURL('image/png');
    a.click();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]" onClick={onClose}>
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="proof-modal-title"
        className="panel w-full max-w-2xl overflow-hidden shadow-[var(--shadow-hud)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-4">
          <h3 id="proof-modal-title" className="text-[16px] font-semibold">
            {tr('Build-in-Public Verified Proof Card', '导出可公开分享的可信流量证明卡')}
          </h3>
          <button
            type="button"
            aria-label={tr('Close modal', '关闭弹窗')}
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-md text-[var(--ink-secondary)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink-primary)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5">
          <div className="abyssal-chamber overflow-hidden rounded-lg border border-[#153947] p-6">
            <div className="prism-hairline -mx-6 -mt-6 mb-5" />
            <div className="text-[14px] font-semibold text-[#8DB2BA]">
              {domain} · {period} {tr('Audited Report', '审计报告')}
            </div>
            <div className="font-display tabular mt-3 text-[3rem] font-bold text-[#10B981]">
              {formatCompact(cleanUv)}
            </div>
            <div className="text-[14px] text-[#9DB5BC]">
              {tr('Verified Human Visitors (Bots Excluded)', '已过滤机器爬虫后的真实人类访客')}
            </div>
            <div className="tabular mt-6 grid grid-cols-3 gap-4 border-t border-white/10 pt-4">
              <div>
                <div className="text-[12px] text-[#8DB2BA]">{tr('Optical Purity', '光学纯度')}</div>
                <div className="text-[1.25rem] font-bold text-[#10B981]">{purityPct}%</div>
              </div>
              <div>
                <div className="text-[12px] text-[#8DB2BA]">{tr('AI & Search Crawls', 'AI 爬虫抓取')}</div>
                <div className="text-[1.25rem] font-bold text-[#38BDF8]">{formatCompact(aiCrawls)}</div>
              </div>
              <div>
                <div className="text-[12px] text-[#8DB2BA]">{tr('Goal Conversion', '核心转化率')}</div>
                <div className="text-[1.25rem] font-bold text-white">{conversionRate}%</div>
              </div>
            </div>
          </div>

          <canvas ref={canvasRef} className="hidden" />

          <div className="mt-4 flex justify-end gap-3">
            <button type="button" onClick={onClose} className="btn-secondary">
              {tr('Close', '关闭')}
            </button>
            <button type="button" onClick={drawAndDownload} className="btn-primary">
              <Download className="h-4 w-4" />
              {tr('Export 1200x630 PNG', '导出 1200×630 高清 PNG')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
