'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Check,
  Copy,
  Download,
  Eraser,
  Link2,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useI18n } from '@/components/I18nProvider';
import { PublicDarkShell, PublicFaqSection, trackPublicEvent, type PublicFaqItem } from '@/components/PublicDarkShell';

interface SavedUtmRow {
  id: string;
  label: string;
  source: string;
  medium: string;
  campaign: string;
  url: string;
}

const UTM_PRESETS = [
  {
    label: 'Newsletter',
    source: 'newsletter',
    medium: 'email',
    campaign: 'weekly-digest',
    content: 'hero-cta',
    term: '',
  },
  {
    label: 'Product Hunt',
    source: 'producthunt',
    medium: 'referral',
    campaign: 'launch-day',
    content: 'maker-comment',
    term: '',
  },
  {
    label: 'X / Twitter',
    source: 'x',
    medium: 'social',
    campaign: 'founder-thread',
    content: 'post-link',
    term: '',
  },
  {
    label: 'LinkedIn',
    source: 'linkedin',
    medium: 'social',
    campaign: 'b2b-case-study',
    content: 'feed-post',
    term: '',
  },
  {
    label: 'Google Search Ads',
    source: 'google',
    medium: 'cpc',
    campaign: 'geo-audit-exact',
    content: 'ad-v1',
    term: 'geo audit tool',
  },
  {
    label: 'Reddit Launch',
    source: 'reddit',
    medium: 'community',
    campaign: 'r-techseo-ama',
    content: 'free-tool',
    term: '',
  },
] as const;

const JUNK_TRACKING_PARAMS = new Set([
  'fbclid',
  'gclid',
  'dclid',
  'msclkid',
  'mc_cid',
  'mc_eid',
  '_hsenc',
  '_hsmi',
  'igshid',
]);

function normalizeToken(value: string, autoClean: boolean): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (!autoClean) return trimmed;
  return trimmed
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9._-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

export function UtmBuilderClient({ faqs }: { faqs: PublicFaqItem[] }) {
  const { tr } = useI18n();
  const [mode, setMode] = useState<'build' | 'parse'>('build');

  // Builder state (realistic default scenario)
  const [baseUrl, setBaseUrl] = useState('https://prismuv.com/geo-audit');
  const [utmSource, setUtmSource] = useState('newsletter');
  const [utmMedium, setUtmMedium] = useState('email');
  const [utmCampaign, setUtmCampaign] = useState('q4-product-launch');
  const [utmContent, setUtmContent] = useState('header-button');
  const [utmTerm, setUtmTerm] = useState('');
  const [autoClean, setAutoClean] = useState(true);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedMarkdown, setCopiedMarkdown] = useState(false);
  const [batchRows, setBatchRows] = useState<SavedUtmRow[]>([]);

  // Parser state
  const [rawParseInput, setRawParseInput] = useState(
    'https://prismuv.com/mcp?utm_source=github&utm_medium=readme&utm_campaign=mcp-launch&fbclid=IwAR3x9demoJunkToken'
  );
  const [stripJunk, setStripJunk] = useState(true);
  const [copiedCleaned, setCopiedCleaned] = useState(false);

  const builtResult = useMemo(() => {
    const raw = baseUrl.trim();
    if (!raw) return { url: '', valid: false, error: 'Enter a destination URL first.' };
    const candidate = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    try {
      const parsed = new URL(candidate);
      const src = normalizeToken(utmSource, autoClean);
      const med = normalizeToken(utmMedium, autoClean);
      const cmp = normalizeToken(utmCampaign, autoClean);
      const cnt = normalizeToken(utmContent, autoClean);
      const trm = normalizeToken(utmTerm, autoClean);

      if (src) parsed.searchParams.set('utm_source', src);
      else parsed.searchParams.delete('utm_source');
      if (med) parsed.searchParams.set('utm_medium', med);
      else parsed.searchParams.delete('utm_medium');
      if (cmp) parsed.searchParams.set('utm_campaign', cmp);
      else parsed.searchParams.delete('utm_campaign');
      if (cnt) parsed.searchParams.set('utm_content', cnt);
      else parsed.searchParams.delete('utm_content');
      if (trm) parsed.searchParams.set('utm_term', trm);
      else parsed.searchParams.delete('utm_term');

      return { url: parsed.toString(), valid: true, error: '' };
    } catch {
      return { url: '', valid: false, error: 'Destination must be a valid http:// or https:// URL.' };
    }
  }, [baseUrl, utmSource, utmMedium, utmCampaign, utmContent, utmTerm, autoClean]);

  const parsedInspect = useMemo(() => {
    const raw = rawParseInput.trim();
    if (!raw) return null;
    try {
      const u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
      const allParams = Array.from(u.searchParams.entries());
      const cleaned = new URL(u.toString());
      const removed: string[] = [];
      if (stripJunk) {
        for (const [k] of allParams) {
          if (JUNK_TRACKING_PARAMS.has(k.toLowerCase())) {
            cleaned.searchParams.delete(k);
            removed.push(k);
          }
        }
      }
      return {
        valid: true,
        originPath: `${u.origin}${u.pathname}`,
        params: allParams,
        removed,
        cleanedUrl: cleaned.toString(),
      };
    } catch {
      return { valid: false, originPath: '', params: [] as [string, string][], removed: [] as string[], cleanedUrl: '' };
    }
  }, [rawParseInput, stripJunk]);

  const applyPreset = (preset: (typeof UTM_PRESETS)[number]) => {
    setUtmSource(preset.source);
    setUtmMedium(preset.medium);
    setUtmCampaign(preset.campaign);
    setUtmContent(preset.content);
    setUtmTerm(preset.term);
    trackPublicEvent('tool_run_success', { tool: 'utm-builder', preset: preset.label, is_sample: true });
  };

  const copyBuiltUrl = () => {
    if (!builtResult.valid || !builtResult.url) return;
    navigator.clipboard?.writeText(builtResult.url);
    setCopiedUrl(true);
    trackPublicEvent('copy_utm_url', {
      source: utmSource || 'unset',
      medium: utmMedium || 'unset',
      is_sample: false,
    });
    trackPublicEvent('tool_run_success', { tool: 'utm-builder', format: 'url', is_sample: false });
    setTimeout(() => setCopiedUrl(false), 1800);
  };

  const copyMarkdownLink = () => {
    if (!builtResult.valid || !builtResult.url) return;
    const md = `[${utmCampaign || 'Campaign Link'}](${builtResult.url})`;
    navigator.clipboard?.writeText(md);
    setCopiedMarkdown(true);
    trackPublicEvent('copy_utm_url', { format: 'markdown', is_sample: false });
    trackPublicEvent('tool_run_success', { tool: 'utm-builder', format: 'markdown', is_sample: false });
    setTimeout(() => setCopiedMarkdown(false), 1800);
  };

  const addToBatch = () => {
    if (!builtResult.valid || !builtResult.url) return;
    setBatchRows((prev) => [
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        label: utmContent || utmCampaign || 'link',
        source: normalizeToken(utmSource, autoClean),
        medium: normalizeToken(utmMedium, autoClean),
        campaign: normalizeToken(utmCampaign, autoClean),
        url: builtResult.url,
      },
      ...prev.slice(0, 49),
    ]);
  };

  const downloadCsv = () => {
    if (!batchRows.length) return;
    trackPublicEvent('tool_download_clicked', { tool: 'utm-builder', file: 'utm-campaign-links.csv', rows: batchRows.length, is_sample: false });
    const header = 'utm_source,utm_medium,utm_campaign,label,final_url\n';
    const body = batchRows
      .map((r) =>
        [r.source, r.medium, r.campaign, r.label, r.url]
          .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
          .join(',')
      )
      .join('\n');
    const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'utm-campaign-links.csv';
    link.click();
    URL.revokeObjectURL(link.href);
  };

  return (
    <PublicDarkShell activePath="/utm-builder" ctaSource="utm_builder">
      {/* ABOVE-THE-FOLD UTM BUILDER WORKSPACE */}
      <section className="space-y-6">
        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-[12px] font-semibold text-[#10F5A0]">
          <Sparkles className="h-3.5 w-3.5" />
          <span>100% Browser-Local UTM Builder &amp; URL Cleaner · Zero Signup</span>
        </div>

        <div className="space-y-3">
          <h1 className="font-display max-w-4xl text-[clamp(2rem,4vw,3rem)] font-bold leading-[1.12] tracking-[-0.025em] text-white">
            {tr('Free UTM Builder, Campaign URL Generator & Query Parser', '免费 UTM 参数链接生成器与脏链接清洗工具')}
          </h1>
          <p className="max-w-[76ch] text-[15.5px] leading-relaxed text-[#CFE0E5]">
            {tr(
              'Generate clean, consistently lowercased UTM tracking links with 1-click channel presets, batch CSV export, and an interactive parser that strips fbclid/gclid bloat.',
              '按规范一键生成全小写标准化 UTM 追踪链接，支持渠道预设模板、批量导出 CSV 与剥离 fbclid/gclid 冗余参数。'
            )}
          </p>
        </div>

        <div className="panel border border-[#1B3552] bg-[#081323] p-5 sm:p-6 space-y-5">
          {/* Mode Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#182C45] pb-4">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setMode('build')}
                className={`inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-[13px] font-semibold ${
                  mode === 'build'
                    ? 'bg-[#10F5A0] text-[#031510]'
                    : 'border border-[#1E3A58] bg-[#06101E] text-[#B4CAD1] hover:text-white'
                }`}
              >
                <Link2 className="h-3.5 w-3.5" />
                {tr('Build UTM URL', '构建 UTM 链接')}
              </button>
              <button
                type="button"
                onClick={() => setMode('parse')}
                className={`inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-[13px] font-semibold ${
                  mode === 'parse'
                    ? 'bg-[#22D3EE] text-[#031510]'
                    : 'border border-[#1E3A58] bg-[#06101E] text-[#B4CAD1] hover:text-white'
                }`}
              >
                <Eraser className="h-3.5 w-3.5" />
                {tr('Parse & Strip Junk Params', '拆解并清理脏参数')}
              </button>
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2 text-[12.5px] text-[#B4CAD1]">
              <input
                type="checkbox"
                checked={autoClean}
                onChange={(e) => setAutoClean(e.target.checked)}
                className="h-4 w-4 rounded border-[#1E3A58] bg-[#050C17] accent-[#10F5A0]"
              />
              {tr('Auto-lowercase & hyphenate spaces', '自动转小写并用连字符替换空格')}
            </label>
          </div>

          {mode === 'build' ? (
            <div className="space-y-5">
              {/* Presets Strip */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[12px] font-semibold text-[#8FB0BA]">
                  {tr('Quick Presets:', '一键模板：')}
                </span>
                {UTM_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => applyPreset(p)}
                    className="rounded-md border border-[#1B334D] bg-[#0B182A] px-2.5 py-1 text-[12px] font-medium text-[#CFE0E5] hover:border-[#10F5A0]/50 hover:text-[#10F5A0]"
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {/* Inputs Grid */}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div className="sm:col-span-2 lg:col-span-3">
                  <label htmlFor="utm-base-url" className="mb-1.5 block text-[12.5px] font-semibold text-white">
                    Website Destination URL *
                  </label>
                  <input
                    id="utm-base-url"
                    type="url"
                    value={baseUrl}
                    onChange={(e) => setBaseUrl(e.target.value)}
                    placeholder="https://prismuv.com/geo-audit"
                    className="min-h-[42px] w-full rounded-lg border border-[#1E3A58] bg-[#050C17] px-3.5 font-mono text-[13px] text-white outline-none focus:border-[#10F5A0]"
                  />
                </div>

                <div>
                  <label htmlFor="utm-source" className="mb-1.5 block text-[12.5px] font-semibold text-white">
                    utm_source * <span className="font-normal text-[#8FB0BA]">(referrer platform)</span>
                  </label>
                  <input
                    id="utm-source"
                    type="text"
                    value={utmSource}
                    onChange={(e) => setUtmSource(e.target.value)}
                    placeholder="newsletter, google, x"
                    className="min-h-[40px] w-full rounded-lg border border-[#1E3A58] bg-[#050C17] px-3 font-mono text-[13px] text-white outline-none focus:border-[#10F5A0]"
                  />
                </div>

                <div>
                  <label htmlFor="utm-medium" className="mb-1.5 block text-[12.5px] font-semibold text-white">
                    utm_medium * <span className="font-normal text-[#8FB0BA]">(channel type)</span>
                  </label>
                  <input
                    id="utm-medium"
                    type="text"
                    value={utmMedium}
                    onChange={(e) => setUtmMedium(e.target.value)}
                    placeholder="email, cpc, social, referral"
                    className="min-h-[40px] w-full rounded-lg border border-[#1E3A58] bg-[#050C17] px-3 font-mono text-[13px] text-white outline-none focus:border-[#10F5A0]"
                  />
                </div>

                <div>
                  <label htmlFor="utm-campaign" className="mb-1.5 block text-[12.5px] font-semibold text-white">
                    utm_campaign * <span className="font-normal text-[#8FB0BA]">(promo / sprint)</span>
                  </label>
                  <input
                    id="utm-campaign"
                    type="text"
                    value={utmCampaign}
                    onChange={(e) => setUtmCampaign(e.target.value)}
                    placeholder="q4-launch"
                    className="min-h-[40px] w-full rounded-lg border border-[#1E3A58] bg-[#050C17] px-3 font-mono text-[13px] text-white outline-none focus:border-[#10F5A0]"
                  />
                </div>

                <div>
                  <label htmlFor="utm-content" className="mb-1.5 block text-[12.5px] font-semibold text-white">
                    utm_content <span className="font-normal text-[#8FB0BA]">(optional variant)</span>
                  </label>
                  <input
                    id="utm-content"
                    type="text"
                    value={utmContent}
                    onChange={(e) => setUtmContent(e.target.value)}
                    placeholder="hero-button, bio-link"
                    className="min-h-[40px] w-full rounded-lg border border-[#1E3A58] bg-[#050C17] px-3 font-mono text-[13px] text-white outline-none focus:border-[#10F5A0]"
                  />
                </div>

                <div>
                  <label htmlFor="utm-term" className="mb-1.5 block text-[12.5px] font-semibold text-white">
                    utm_term <span className="font-normal text-[#8FB0BA]">(optional paid keyword)</span>
                  </label>
                  <input
                    id="utm-term"
                    type="text"
                    value={utmTerm}
                    onChange={(e) => setUtmTerm(e.target.value)}
                    placeholder="geo audit tool"
                    className="min-h-[40px] w-full rounded-lg border border-[#1E3A58] bg-[#050C17] px-3 font-mono text-[13px] text-white outline-none focus:border-[#10F5A0]"
                  />
                </div>
              </div>

              {/* Generated Output Card */}
              <div className="rounded-xl border border-[#10F5A0]/40 bg-[#050D1A] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[12px] font-bold uppercase tracking-wider text-[#10F5A0]">
                    Generated Campaign URL
                  </span>
                  <span className="font-mono text-[11.5px] text-[#8FB0BA]">
                    {builtResult.valid ? `${builtResult.url.length} chars` : 'Invalid URL'}
                  </span>
                </div>
                <div className="break-all rounded-lg border border-[#162C46] bg-[#030710] p-3 font-mono text-[13px] text-[#E3F2F1]">
                  {builtResult.valid ? builtResult.url : builtResult.error}
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={copyBuiltUrl}
                    disabled={!builtResult.valid}
                    className="btn-emerald px-4 py-2 text-[12.5px]"
                  >
                    {copiedUrl ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedUrl ? tr('Copied URL ✓', '已复制链接 ✓') : tr('Copy URL', '复制完整链接')}
                  </button>
                  <button
                    type="button"
                    onClick={copyMarkdownLink}
                    disabled={!builtResult.valid}
                    className="btn-secondary px-3.5 py-2 text-[12.5px]"
                  >
                    {copiedMarkdown ? tr('Copied Markdown ✓', '已复制 Markdown ✓') : tr('Copy Markdown', '复制 Markdown')}
                  </button>
                  <button
                    type="button"
                    onClick={addToBatch}
                    disabled={!builtResult.valid}
                    className="btn-secondary px-3.5 py-2 text-[12.5px]"
                  >
                    <Plus className="h-3.5 w-3.5 text-[#22D3EE]" />
                    {tr('Save to Batch', '加入批量清单')}
                  </button>
                </div>
              </div>

              {/* Batch Sheet */}
              {batchRows.length > 0 && (
                <div className="rounded-xl border border-[#172C46] bg-[#050C17] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[13px] font-bold text-white">
                      Saved Campaign Links ({batchRows.length})
                    </span>
                    <div className="flex gap-2">
                      <button type="button" onClick={downloadCsv} className="btn-secondary px-3 py-1 text-[12px]">
                        <Download className="h-3.5 w-3.5 text-[#10F5A0]" />
                        Export CSV
                      </button>
                      <button type="button" onClick={() => setBatchRows([])} className="btn-secondary px-3 py-1 text-[12px]">
                        <Trash2 className="h-3.5 w-3.5 text-rose-400" />
                        Clear
                      </button>
                    </div>
                  </div>
                  <div className="space-y-2">
                    {batchRows.map((row) => (
                      <div key={row.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#14253B] bg-[#081323] px-3 py-2 text-[12px]">
                        <div className="min-w-0 flex-1">
                          <div className="font-mono font-semibold text-[#10F5A0]">
                            {row.source} / {row.medium} / {row.campaign}
                          </div>
                          <div className="truncate font-mono text-[#9CB7C0]">{row.url}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => navigator.clipboard?.writeText(row.url)}
                          className="btn-secondary px-2.5 py-1 text-[11.5px]"
                        >
                          Copy
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <label htmlFor="utm-parse-input" className="mb-1.5 block text-[12.5px] font-semibold text-white">
                  Paste any tagged or messy URL to inspect &amp; strip click-ID bloat
                </label>
                <textarea
                  id="utm-parse-input"
                  rows={3}
                  value={rawParseInput}
                  onChange={(e) => setRawParseInput(e.target.value)}
                  className="w-full rounded-lg border border-[#1E3A58] bg-[#050C17] p-3 font-mono text-[12.5px] text-white outline-none focus:border-[#22D3EE]"
                />
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 text-[12.5px] text-[#CFE0E5]">
                <input
                  type="checkbox"
                  checked={stripJunk}
                  onChange={(e) => setStripJunk(e.target.checked)}
                  className="h-4 w-4 rounded border-[#1E3A58] accent-[#22D3EE]"
                />
                Remove noisy ad/email tokens (`fbclid`, `gclid`, `mc_cid`, `mc_eid`, `igshid`)
              </label>

              {parsedInspect && parsedInspect.valid ? (
                <div className="space-y-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-lg border border-[#172C46] bg-[#050C17] p-3.5">
                      <div className="text-[11px] font-bold uppercase text-[#8FB0BA]">Decoded Parameters</div>
                      <div className="mt-2 space-y-1.5 font-mono text-[12px]">
                        {parsedInspect.params.map(([k, v], idx) => (
                          <div key={`${k}-${idx}`} className="flex justify-between gap-2 border-b border-[#14253B] pb-1">
                            <span className={k.startsWith('utm_') ? 'text-[#10F5A0]' : 'text-[#FBBF24]'}>{k}</span>
                            <span className="truncate text-[#E3F2F1]">{v}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="rounded-lg border border-[#172C46] bg-[#050C17] p-3.5 space-y-2.5">
                      <div className="text-[11px] font-bold uppercase text-[#22D3EE]">
                        Cleaned Output ({parsedInspect.removed.length} junk param removed)
                      </div>
                      <div className="break-all rounded bg-[#030710] p-2.5 font-mono text-[12px] text-[#D8EAE7]">
                        {parsedInspect.cleanedUrl}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(parsedInspect.cleanedUrl);
                          setCopiedCleaned(true);
                          setTimeout(() => setCopiedCleaned(false), 1800);
                        }}
                        className="btn-secondary px-3 py-1.5 text-[12px]"
                      >
                        {copiedCleaned ? tr('Copied Clean URL ✓', '已复制净链接 ✓') : tr('Copy Clean URL', '复制清理后链接')}
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-[13px] text-rose-300">Enter a valid URL above to parse parameters.</div>
              )}
            </div>
          )}

          {/* Contextual PrismUV Funnel Conversion Callout */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-400/25 bg-[#061820] px-4 py-3 text-[12.5px]">
            <div className="text-[#CFE0E5]">
              <strong className="text-white">Track UTM &amp; ChatGPT referrals without bot inflation:</strong> PrismUV’s 3.9 KB cookieless SDK groups `utm_source`, `utm_medium`, `utm_campaign` alongside Stripe/Creem Net RPV.
            </div>
            <Link href="/revenue-attribution" className="inline-flex min-h-[24px] items-center gap-1 font-semibold text-[#10F5A0] hover:underline">
              Explore Net RPV Attribution <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </section>

      {/* Deep Conventions Matrix (High-Signal SSR Content) */}
      <section className="panel space-y-6 border border-[#172C46] bg-[#071222] p-6 sm:p-8">
        <div className="space-y-2">
          <h2 className="font-display text-[1.55rem] font-bold text-white">
            UTM Parameter Taxonomy &amp; Analytics Naming Conventions
          </h2>
          <p className="max-w-[78ch] text-[14.5px] leading-relaxed text-[#CFE0E5]">
            Inconsistent capitalization (`LinkedIn` vs `linkedin`) or mismatched medium names (`social-media` vs `social`) split campaign attribution across fragmented rows in analytics reports. Follow these five deterministic parameters across email, paid ads, partner directories, and product launch links.
          </p>
        </div>

        <div className="overflow-x-auto rounded-lg border border-[#172C46]">
          <table className="w-full min-w-[640px] border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-[#172C46] bg-[#08172B] text-[#8FB0BA]">
                <th className="px-4 py-2.5 font-semibold">Parameter</th>
                <th className="px-4 py-2.5 font-semibold">Required</th>
                <th className="px-4 py-2.5 font-semibold">Clean Values</th>
                <th className="px-4 py-2.5 font-semibold">Purpose &amp; Mistake to Avoid</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#14253B] text-[#DCEAEB]">
              <tr>
                <td className="px-4 py-2.5 font-mono font-bold text-[#10F5A0]">utm_source</td>
                <td className="px-4 py-2.5">Yes</td>
                <td className="px-4 py-2.5 font-mono">google, newsletter, producthunt, x</td>
                <td className="px-4 py-2.5 text-[#B4CAD1]">Identifies the exact publisher or platform. Never capitalize inconsistently.</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-mono font-bold text-[#10F5A0]">utm_medium</td>
                <td className="px-4 py-2.5">Yes</td>
                <td className="px-4 py-2.5 font-mono">cpc, email, social, referral, community</td>
                <td className="px-4 py-2.5 text-[#B4CAD1]">Identifies channel mechanics. Keep strictly inside 5–6 standard buckets.</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-mono font-bold text-[#10F5A0]">utm_campaign</td>
                <td className="px-4 py-2.5">Yes</td>
                <td className="px-4 py-2.5 font-mono">q4-launch, geo-audit-promo</td>
                <td className="px-4 py-2.5 text-[#B4CAD1]">Names the initiative or sprint. Always hyphenate spaces (`-`), never `%20`.</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-mono font-bold text-[#22D3EE]">utm_content</td>
                <td className="px-4 py-2.5">Optional</td>
                <td className="px-4 py-2.5 font-mono">hero-cta, footer-badge, variant-b</td>
                <td className="px-4 py-2.5 text-[#B4CAD1]">Distinguishes competing placements on the same page or email dispatch.</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-mono font-bold text-[#22D3EE]">utm_term</td>
                <td className="px-4 py-2.5">Optional</td>
                <td className="px-4 py-2.5 font-mono">geo+audit+tool</td>
                <td className="px-4 py-2.5 text-[#B4CAD1]">Used primarily for paid search keywords or A/B sub-audiences.</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-lg border border-[#18314D] bg-[#06101E] p-4 space-y-2">
            <h3 className="font-display text-[1.05rem] font-bold text-white">Never Add UTM Tags to Internal Links</h3>
            <p className="text-[13px] leading-relaxed text-[#B4CAD1]">
              Tagging internal navbar or footer links with <code className="rounded bg-white/10 px-1 py-0.5 font-mono text-[0.9em] text-[#E6F8F5]">utm_source=homepage</code> overwrites the true incoming Google Search, ChatGPT, or newsletter attribution mid-session—making paid acquisition look invisible. Reserve UTM query parameters strictly for off-site campaigns, newsletters, social profiles, and directory submissions.
            </p>
          </div>
          <div className="rounded-lg border border-[#18314D] bg-[#06101E] p-4 space-y-2">
            <h3 className="font-display text-[1.05rem] font-bold text-white">Keep Canonical Tags Clean on UTM URLs</h3>
            <p className="text-[13px] leading-relaxed text-[#B4CAD1]">
              When <code className="rounded bg-white/10 px-1 py-0.5 font-mono text-[0.9em] text-[#E6F8F5]">?utm_source=...</code> links earn external backlinks on Reddit or X, ensure every destination page emits a clean parameter-free <code className="rounded bg-white/10 px-1 py-0.5 font-mono text-[0.9em] text-[#E6F8F5]">{'<link rel="canonical" href="https://yourdomain.com/path" />'}</code> so link equity consolidates cleanly without duplicate-URL index bloat.
            </p>
          </div>
        </div>
      </section>

      <PublicFaqSection heading="UTM Builder & Tracking FAQ" faqs={faqs} />
    </PublicDarkShell>
  );
}
