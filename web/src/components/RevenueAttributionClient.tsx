'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Check, Copy, DollarSign, ShieldCheck, TrendingUp } from 'lucide-react';
import { useI18n } from '@/components/I18nProvider';
import { PublicDarkShell, PublicFaqSection, trackPublicEvent, type PublicFaqItem } from '@/components/PublicDarkShell';

interface ChannelConfig {
  id: 'ai_search' | 'google_seo' | 'direct';
  labelEn: string;
  labelZh: string;
  color: string;
  uv: number;
  convPct: number;
  refundPct: number;
}

const PRESET_INDIE_SAAS: {
  aov: number;
  feePct: number;
  channels: Record<ChannelConfig['id'], Omit<ChannelConfig, 'id' | 'labelEn' | 'labelZh' | 'color'>>;
} = {
  aov: 49,
  feePct: 2.9,
  channels: {
    ai_search: { uv: 400, convPct: 3.4, refundPct: 3.0 },
    google_seo: { uv: 2000, convPct: 1.2, refundPct: 8.0 },
    direct: { uv: 800, convPct: 1.6, refundPct: 5.5 },
  },
};

const PRESET_HIGH_REFUND: typeof PRESET_INDIE_SAAS = {
  aov: 79,
  feePct: 3.5,
  channels: {
    ai_search: { uv: 550, convPct: 3.8, refundPct: 4.0 },
    google_seo: { uv: 3500, convPct: 0.9, refundPct: 19.0 },
    direct: { uv: 1200, convPct: 1.1, refundPct: 15.0 },
  },
};

export function RevenueAttributionClient({
  faqs,
  deepGuideSlot,
}: {
  faqs: PublicFaqItem[];
  deepGuideSlot?: React.ReactNode;
}) {
  const { tr } = useI18n();
  const [aov, setAov] = useState(PRESET_INDIE_SAAS.aov);
  const [feePct, setFeePct] = useState(PRESET_INDIE_SAAS.feePct);
  const [aiUv, setAiUv] = useState(PRESET_INDIE_SAAS.channels.ai_search.uv);
  const [aiConv, setAiConv] = useState(PRESET_INDIE_SAAS.channels.ai_search.convPct);
  const [aiRefund, setAiRefund] = useState(PRESET_INDIE_SAAS.channels.ai_search.refundPct);

  const [seoUv, setSeoUv] = useState(PRESET_INDIE_SAAS.channels.google_seo.uv);
  const [seoConv, setSeoConv] = useState(PRESET_INDIE_SAAS.channels.google_seo.convPct);
  const [seoRefund, setSeoRefund] = useState(PRESET_INDIE_SAAS.channels.google_seo.refundPct);

  const [dirUv, setDirUv] = useState(PRESET_INDIE_SAAS.channels.direct.uv);
  const [dirConv, setDirConv] = useState(PRESET_INDIE_SAAS.channels.direct.convPct);
  const [dirRefund, setDirRefund] = useState(PRESET_INDIE_SAAS.channels.direct.refundPct);

  const [provider, setProvider] = useState<'creem' | 'stripe'>('creem');
  const [copiedCode, setCopiedCode] = useState(false);

  const applyPreset = (preset: typeof PRESET_INDIE_SAAS) => {
    setAov(preset.aov);
    setFeePct(preset.feePct);
    setAiUv(preset.channels.ai_search.uv);
    setAiConv(preset.channels.ai_search.convPct);
    setAiRefund(preset.channels.ai_search.refundPct);
    setSeoUv(preset.channels.google_seo.uv);
    setSeoConv(preset.channels.google_seo.convPct);
    setSeoRefund(preset.channels.google_seo.refundPct);
    setDirUv(preset.channels.direct.uv);
    setDirConv(preset.channels.direct.convPct);
    setDirRefund(preset.channels.direct.refundPct);
  };

  const metrics = useMemo(() => {
    const rawChannels: ChannelConfig[] = [
      { id: 'ai_search', labelEn: 'ChatGPT / AI Search', labelZh: 'ChatGPT / AI 推荐', color: '#10F5A0', uv: aiUv, convPct: aiConv, refundPct: aiRefund },
      { id: 'google_seo', labelEn: 'Google Organic SEO', labelZh: 'Google 自然搜索', color: '#22D3EE', uv: seoUv, convPct: seoConv, refundPct: seoRefund },
      { id: 'direct', labelEn: 'Direct & Directories', labelZh: '直接访问 / 产品目录', color: '#FBBF24', uv: dirUv, convPct: dirConv, refundPct: dirRefund },
    ];

    const rows = rawChannels.map((c) => {
      const orders = c.uv * (c.convPct / 100);
      const grossRev = orders * aov;
      const afterRefund = grossRev * (1 - c.refundPct / 100);
      const netRev = afterRefund * (1 - feePct / 100);
      const grossRpv = c.uv > 0 ? grossRev / c.uv : 0;
      const netRpv = c.uv > 0 ? netRev / c.uv : 0;
      return { ...c, orders, grossRev, netRev, grossRpv, netRpv };
    });

    const totalCleanUv = rows.reduce((acc, r) => acc + r.uv, 0);
    const totalGross = rows.reduce((acc, r) => acc + r.grossRev, 0);
    const totalNet = rows.reduce((acc, r) => acc + r.netRev, 0);
    const blendedNetRpv = totalCleanUv > 0 ? totalNet / totalCleanUv : 0;
    const maxRpv = Math.max(0.25, ...rows.map((r) => Math.max(r.grossRpv, r.netRpv)));
    const winner = [...rows].sort((a, b) => b.netRpv - a.netRpv)[0];
    const seoRow = rows.find((r) => r.id === 'google_seo');
    const aiRow = rows.find((r) => r.id === 'ai_search');
    const aiMultiple = seoRow && seoRow.netRpv > 0 && aiRow ? aiRow.netRpv / seoRow.netRpv : 0;

    return { rows, totalCleanUv, totalGross, totalNet, blendedNetRpv, maxRpv, winner, aiMultiple };
  }, [aiConv, aiRefund, aiUv, aov, dirConv, dirRefund, dirUv, feePct, seoConv, seoRefund, seoUv]);

  const webhookSnippets = {
    creem: `// 1) Attach cookieless visitor ID during Creem checkout creation\nconst prismVid = window.prismuv?.vid?.() || '';\nconst checkout = await creem.checkouts.create({\n  product_id: 'prod_pro_monthly',\n  metadata: { prism_vid: prismVid },\n});\n\n// 2) Point Creem signed webhook -> POST https://prismuv.com/t/pay/YOUR_SITE_ID/creem\n// Automatic refund reconciliation updates clean Net USD RPV per source.`,
    stripe: `// 1) Attach cookieless visitor ID during Stripe Checkout Session creation\nconst prismVid = window.prismuv?.vid?.() || '';\nconst session = await stripe.checkout.sessions.create({\n  mode: 'subscription',\n  line_items: [{ price: 'price_pro_monthly', quantity: 1 }],\n  metadata: { prism_vid: prismVid },\n});\n\n// 2) Point Stripe webhook (checkout.session.completed + charge.refunded)\n// -> POST https://prismuv.com/t/pay/YOUR_SITE_ID/stripe`,
  };

  const copyWebhookSnippet = () => {
    navigator.clipboard?.writeText(webhookSnippets[provider]);
    setCopiedCode(true);
    trackPublicEvent('copy_rpv_snippet', { provider, is_sample: false });
    trackPublicEvent('tool_run_success', { tool: 'revenue-attribution', action: 'copy_webhook', provider, is_sample: false });
    setTimeout(() => setCopiedCode(false), 1800);
  };

  return (
    <PublicDarkShell activePath="/revenue-attribution" ctaSource="revenue_attribution">
      <section className="space-y-6">
        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-[12px] font-semibold text-[#10F5A0]">
          <DollarSign className="h-3.5 w-3.5" />
          <span>{tr('Creem & Stripe Verified Net RPV Attribution · Refund-Adjusted', 'Creem & Stripe 签名回调净营收归因 · 自动扣除退款')}</span>
        </div>

        <div className="space-y-3">
          <h1 className="font-display max-w-4xl text-[clamp(2rem,4vw,3rem)] font-bold leading-[1.12] tracking-[-0.025em] text-white">
            {tr('Stripe & Creem Net Revenue Per Visitor (RPV) Attribution Calculator', 'Stripe 与 Creem 单访客净营收（Net RPV）归因测算器')}
          </h1>
          <p className="max-w-[76ch] text-[15.5px] leading-relaxed text-[#CFE0E5]">
            {tr(
              'Stop relying on ad-blocker-broken frontend purchase pixels or gross bookings that hide refunds. Simulate refund-adjusted Net RPV comparing ChatGPT AI Search vs. Google Organic SEO below, then wire signed /t/pay webhooks with window.prismuv?.vid?.() in five lines of code.',
              '告别被屏蔽的前端付费像素与忽略退款的虚高流水。下方实时对比 ChatGPT AI 搜索与 Google 自然搜索的扣退款净 RPV，并直接复制 Creem / Stripe 签名回调接入代码。'
            )}
          </p>
        </div>

        {/* Interactive Calculator Workbench */}
        <div className="panel border border-[#1B3552] bg-[#081323] p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#14253B] pb-4">
            <div className="flex items-center gap-2 text-[14px] font-bold text-white">
              <TrendingUp className="h-4 w-4 text-[#10F5A0]" />
              <span>{tr('Interactive Multi-Channel Net RPV Sandbox', '多渠道扣退款 Net RPV 对比沙盒')}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  applyPreset(PRESET_INDIE_SAAS);
                  trackPublicEvent('tool_run_success', { tool: 'revenue-attribution', preset: 'indie_saas', is_sample: true });
                }}
                className="rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-3 py-1.5 text-[12px] font-semibold text-[#10F5A0] hover:bg-emerald-500/20"
              >
                {tr('Preset: Indie SaaS ($49 AOV)', '示例：独立站 SaaS ($49)')}
              </button>
              <button
                type="button"
                onClick={() => {
                  applyPreset(PRESET_HIGH_REFUND);
                  trackPublicEvent('tool_run_success', { tool: 'revenue-attribution', preset: 'high_refund', is_sample: true });
                }}
                className="rounded-lg border border-amber-400/30 bg-amber-500/10 px-3 py-1.5 text-[12px] font-semibold text-[#FBBF24] hover:bg-amber-500/20"
              >
                {tr('Preset: High-Refund Edge Case ($79)', '边界场景：高退款测试 ($79)')}
              </button>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            {/* Result Column first on mobile */}
            <div className="order-first min-w-0 space-y-4 lg:order-2 lg:col-span-7">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-emerald-400/30 bg-[#061822] p-4">
                  <div className="text-[11.5px] font-medium text-[#9CB7C0]">{tr('Blended Net RPV', '全站综合 Net RPV')}</div>
                  <div className="tabular mt-1 font-mono text-2xl font-bold text-[#10F5A0]">${metrics.blendedNetRpv.toFixed(2)}</div>
                  <div className="mt-1 text-[11px] text-[#8FB0BA]">{metrics.totalCleanUv.toLocaleString()} clean UV</div>
                </div>
                <div className="rounded-xl border border-[#18314D] bg-[#060E1C] p-4">
                  <div className="text-[11.5px] font-medium text-[#9CB7C0]">{tr('Verified Net Collected', '扣退款净实收')}</div>
                  <div className="tabular mt-1 font-mono text-2xl font-bold text-white">${Math.round(metrics.totalNet).toLocaleString()}</div>
                  <div className="tabular mt-1 text-[11px] text-[#FBBF24]">vs ${Math.round(metrics.totalGross).toLocaleString()} gross</div>
                </div>
                <div className="rounded-xl border border-cyan-400/30 bg-[#061423] p-4">
                  <div className="text-[11.5px] font-medium text-[#9CB7C0]">{tr('Top Channel Yield', '最高产出渠道')}</div>
                  <div className="tabular mt-1 font-mono text-2xl font-bold text-[#22D3EE]">${metrics.winner.netRpv.toFixed(2)}/uv</div>
                  <div className="mt-1 text-[11px] text-[#DCEAEB]">{tr(metrics.winner.labelEn, metrics.winner.labelZh)}</div>
                </div>
              </div>

              {/* Pure SVG Comparison Bars (<4KB) */}
              <div className="rounded-xl border border-[#18314D] bg-[#050C17] p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[12px]">
                  <span className="font-semibold text-white">Gross vs. Refund-Adjusted Net RPV ($/Visitor)</span>
                  <span className="font-mono text-[#10F5A0]">
                    {metrics.aiMultiple > 1 ? `AI Search yields ${metrics.aiMultiple.toFixed(2)}x Google SEO Net RPV` : 'Instant pure-SVG update'}
                  </span>
                </div>
                <svg
                  viewBox="0 0 600 198"
                  className="h-auto w-full"
                  role="img"
                  aria-label="Gross versus refund-adjusted Net RPV comparison chart"
                >
                  {metrics.rows.map((r, idx) => {
                    const yBase = 16 + idx * 60;
                    const barStartX = 158;
                    const maxBarW = 320;
                    const grossW = Math.max(4, Math.round((r.grossRpv / metrics.maxRpv) * maxBarW));
                    const netW = Math.max(4, Math.round((r.netRpv / metrics.maxRpv) * maxBarW));
                    return (
                      <g key={r.id}>
                        <text x="4" y={yBase + 16} fill="#E2F1F0" fontSize="12.5" fontWeight="600">
                          {r.labelEn}
                        </text>
                        <text x="4" y={yBase + 34} fill="#8FB0BA" fontSize="11">
                          {r.uv.toLocaleString()} UV · {r.refundPct.toFixed(1)}% ref
                        </text>
                        {/* Gross track */}
                        <rect x={barStartX} y={yBase + 3} width={maxBarW} height="12" rx="4" fill="#0E1D31" />
                        <rect x={barStartX} y={yBase + 3} width={grossW} height="12" rx="4" fill="#335375" />
                        <text x={barStartX + maxBarW + 12} y={yBase + 13} fill="#9CB7C0" fontSize="11" fontFamily="monospace">
                          Gross ${r.grossRpv.toFixed(2)}
                        </text>
                        {/* Net bar */}
                        <rect x={barStartX} y={yBase + 21} width={maxBarW} height="16" rx="4" fill="#0E1D31" />
                        <rect x={barStartX} y={yBase + 21} width={netW} height="16" rx="4" fill={r.color} />
                        <text x={barStartX + maxBarW + 12} y={yBase + 33} fill={r.color} fontSize="12" fontWeight="700" fontFamily="monospace">
                          Net ${r.netRpv.toFixed(2)}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>

              {/* Creem / Stripe Webhook Builder */}
              <div className="rounded-xl border border-[#18314D] bg-[#060E1C] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex gap-2">
                    {(['creem', 'stripe'] as const).map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setProvider(p)}
                        className={`min-h-[32px] rounded-md px-3 py-1 font-mono text-[12px] font-semibold uppercase ${
                          provider === p ? 'bg-[#10F5A0] text-[#031510]' : 'border border-white/15 bg-white/5 text-[#CFE0E5]'
                        }`}
                      >
                        {p === 'creem' ? 'Creem.io Webhook' : 'Stripe Webhook'}
                      </button>
                    ))}
                  </div>
                  <button type="button" onClick={copyWebhookSnippet} className="btn-secondary px-3 py-1 text-[12px]">
                    {copiedCode ? <Check className="h-3.5 w-3.5 text-[#10F5A0]" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedCode ? tr('Copied ✓', '已复制 ✓') : tr('Copy Snippet', '复制接入代码')}
                  </button>
                </div>
                <pre className="overflow-x-auto rounded-lg border border-white/10 bg-[#030710] p-3.5 font-mono text-[11.5px] leading-relaxed text-[#D8EAE7]">
                  {webhookSnippets[provider]}
                </pre>
              </div>
            </div>

            {/* Input Controls Column */}
            <div className="min-w-0 space-y-4 lg:order-1 lg:col-span-5">
              <div className="grid gap-3 rounded-lg border border-[#18314D] bg-[#060E1C] p-4 sm:grid-cols-2">
                <div>
                  <div className="mb-1 flex justify-between text-[12px]">
                    <label htmlFor="rpv-aov" className="text-[#CFE0E5]">Order Value (AOV $)</label>
                    <span className="tabular font-mono font-bold text-white">${aov}</span>
                  </div>
                  <input id="rpv-aov" type="range" min={9} max={299} step={5} value={aov} onChange={(e) => setAov(Number(e.target.value))} className="w-full accent-[#10F5A0]" />
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-[12px]">
                    <label htmlFor="rpv-fee" className="text-[#CFE0E5]">Gateway Fee (%)</label>
                    <span className="tabular font-mono font-bold text-white">{feePct.toFixed(1)}%</span>
                  </div>
                  <input id="rpv-fee" type="range" min={1.5} max={7.5} step={0.1} value={feePct} onChange={(e) => setFeePct(Number(e.target.value))} className="w-full accent-[#10F5A0]" />
                </div>
              </div>

              <div className="rounded-lg border border-emerald-400/25 bg-[#061522] p-4 space-y-2.5">
                <div className="text-[12.5px] font-bold text-[#10F5A0]">ChatGPT / Perplexity AI Search</div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label htmlFor="ai-uv" className="block text-[11px] text-[#9CB7C0]">Clean UV</label>
                    <input id="ai-uv" type="number" min={10} max={100000} value={aiUv} onChange={(e) => setAiUv(Math.max(10, Number(e.target.value) || 10))} className="tabular mt-1 w-full rounded border border-[#1E3A58] bg-[#040914] px-2 py-1.5 font-mono text-[12.5px] text-white" />
                  </div>
                  <div>
                    <label htmlFor="ai-conv" className="block text-[11px] text-[#9CB7C0]">Paid %</label>
                    <input id="ai-conv" type="number" min={0} max={25} step={0.1} value={aiConv} onChange={(e) => setAiConv(Math.max(0, Number(e.target.value) || 0))} className="tabular mt-1 w-full rounded border border-[#1E3A58] bg-[#040914] px-2 py-1.5 font-mono text-[12.5px] text-white" />
                  </div>
                  <div>
                    <label htmlFor="ai-ref" className="block text-[11px] text-[#9CB7C0]">Refund %</label>
                    <input id="ai-ref" type="number" min={0} max={60} step={0.5} value={aiRefund} onChange={(e) => setAiRefund(Math.max(0, Number(e.target.value) || 0))} className="tabular mt-1 w-full rounded border border-[#1E3A58] bg-[#040914] px-2 py-1.5 font-mono text-[12.5px] text-white" />
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-cyan-400/25 bg-[#061224] p-4 space-y-2.5">
                <div className="text-[12.5px] font-bold text-[#22D3EE]">Google Organic Search</div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label htmlFor="seo-uv" className="block text-[11px] text-[#9CB7C0]">Clean UV</label>
                    <input id="seo-uv" type="number" min={10} max={500000} value={seoUv} onChange={(e) => setSeoUv(Math.max(10, Number(e.target.value) || 10))} className="tabular mt-1 w-full rounded border border-[#1E3A58] bg-[#040914] px-2 py-1.5 font-mono text-[12.5px] text-white" />
                  </div>
                  <div>
                    <label htmlFor="seo-conv" className="block text-[11px] text-[#9CB7C0]">Paid %</label>
                    <input id="seo-conv" type="number" min={0} max={25} step={0.1} value={seoConv} onChange={(e) => setSeoConv(Math.max(0, Number(e.target.value) || 0))} className="tabular mt-1 w-full rounded border border-[#1E3A58] bg-[#040914] px-2 py-1.5 font-mono text-[12.5px] text-white" />
                  </div>
                  <div>
                    <label htmlFor="seo-ref" className="block text-[11px] text-[#9CB7C0]">Refund %</label>
                    <input id="seo-ref" type="number" min={0} max={60} step={0.5} value={seoRefund} onChange={(e) => setSeoRefund(Math.max(0, Number(e.target.value) || 0))} className="tabular mt-1 w-full rounded border border-[#1E3A58] bg-[#040914] px-2 py-1.5 font-mono text-[12.5px] text-white" />
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-amber-400/25 bg-[#12131F] p-4 space-y-2.5">
                <div className="text-[12.5px] font-bold text-[#FBBF24]">Direct &amp; Launch Directories</div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label htmlFor="dir-uv" className="block text-[11px] text-[#9CB7C0]">Clean UV</label>
                    <input id="dir-uv" type="number" min={10} max={200000} value={dirUv} onChange={(e) => setDirUv(Math.max(10, Number(e.target.value) || 10))} className="tabular mt-1 w-full rounded border border-[#1E3A58] bg-[#040914] px-2 py-1.5 font-mono text-[12.5px] text-white" />
                  </div>
                  <div>
                    <label htmlFor="dir-conv" className="block text-[11px] text-[#9CB7C0]">Paid %</label>
                    <input id="dir-conv" type="number" min={0} max={25} step={0.1} value={dirConv} onChange={(e) => setDirConv(Math.max(0, Number(e.target.value) || 0))} className="tabular mt-1 w-full rounded border border-[#1E3A58] bg-[#040914] px-2 py-1.5 font-mono text-[12.5px] text-white" />
                  </div>
                  <div>
                    <label htmlFor="dir-ref" className="block text-[11px] text-[#9CB7C0]">Refund %</label>
                    <input id="dir-ref" type="number" min={0} max={60} step={0.5} value={dirRefund} onChange={(e) => setDirRefund(Math.max(0, Number(e.target.value) || 0))} className="tabular mt-1 w-full rounded border border-[#1E3A58] bg-[#040914] px-2 py-1.5 font-mono text-[12.5px] text-white" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {deepGuideSlot}

      <PublicFaqSection
        heading={tr('Stripe, Creem & Net RPV Revenue Attribution FAQ', 'Stripe / Creem 真实净 RPV 归因常见问题')}
        faqs={faqs}
      />

      <section className="panel border-t-2 border-t-[#10F5A0] flex flex-wrap items-center justify-between gap-4 p-6">
        <div>
          <h2 className="font-display flex items-center gap-2 text-[1.3rem] font-bold text-white">
            <ShieldCheck className="h-4 w-4 text-[#10F5A0]" />
            <span>{tr('Connect Signed Stripe or Creem Webhooks in 2 Minutes', '两分钟接通 Creem / Stripe 真实营收归因')}</span>
          </h2>
          <p className="mt-1 max-w-[64ch] text-[14px] text-[#9CB7C0]">
            {tr(
              'Start free with zero tracking cookies, 100k monthly events, and HMAC-signed revenue webhook matching.',
              '云端免费版即可接通零 Cookie 营收归因与退款扣除，立即看清 AI 搜索和自然排名的真实 RPV。'
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link href="/app/sites/new" className="btn-emerald">
            {tr('Start Tracking Net RPV Free', '免费开通 RPV 营收追踪')}
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link href="/mcp" className="btn-secondary">
            {tr('Query Revenue via MCP', '通过 MCP 查询营收数据')}
          </Link>
        </div>
      </section>
    </PublicDarkShell>
  );
}
