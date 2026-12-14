'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Image as ImageIcon,
  Loader2,
  Search,
  Share2,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { useI18n } from '@/components/I18nProvider';
import { PublicDarkShell, PublicFaqSection, trackPublicEvent, type PublicFaqItem } from '@/components/PublicDarkShell';

interface OgCheckItem {
  id: string;
  status: 'pass' | 'warn' | 'fail';
  label: string;
  detail: string;
}

interface LiveOgResponse {
  url: string;
  final_url: string;
  http_status: number;
  title: string;
  description: string;
  canonical: string;
  og: Record<string, string>;
  twitter: Record<string, string>;
  resolved: {
    title: string;
    description: string;
    image: string;
    domain: string;
    card_type: string;
  };
  score: number;
  checks: OgCheckItem[];
}

export function OgPreviewClient({ faqs }: { faqs: PublicFaqItem[] }) {
  const { tr } = useI18n();
  const [urlInput, setUrlInput] = useState('https://prismuv.com');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [liveData, setLiveData] = useState<LiveOgResponse | null>(null);

  // Interactive editable sandbox fields (pre-filled with realistic live defaults)
  const [cardTitle, setCardTitle] = useState('PrismUV: Split Noisy Traffic into Pure Human Truth');
  const [cardDesc, setCardDesc] = useState(
    '1-line single-JS telemetry (<4KB gzip), 3-layer IVT bot separation, Fail-Open AdGuard, AI citation radar, Creem/Stripe RPV attribution, and 36-tool MCP server.'
  );
  const [cardImage, setCardImage] = useState('https://prismuv.com/press/prismuv-landing.png');
  const [cardDomain, setCardDomain] = useState('prismuv.com');
  const [twitterCard, setTwitterCard] = useState<'summary_large_image' | 'summary'>('summary_large_image');
  const [imageBroken, setImageBroken] = useState(false);
  const [copiedMeta, setCopiedMeta] = useState(false);

  const inspectUrl = async (override?: string, isSample = false) => {
    const target = (override ?? urlInput).trim();
    if (!target) {
      setError(tr('Enter a public http:// or https:// URL.', '请输入可公开访问的网址。'));
      return;
    }
    if (override) setUrlInput(override);
    setLoading(true);
    setError('');
    try {
      const resp = await fetch('/v1/public/og-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: target }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(data.detail || `Inspect failed (HTTP ${resp.status})`);
      }
      const typed = data as LiveOgResponse;
      setLiveData(typed);
      setCardTitle(typed.resolved.title || typed.title || typed.url);
      setCardDesc(typed.resolved.description || typed.description || '');
      setCardImage(typed.resolved.image || '');
      setCardDomain(typed.resolved.domain || 'example.com');
      setTwitterCard(typed.resolved.card_type === 'summary' ? 'summary' : 'summary_large_image');
      setImageBroken(false);
      trackPublicEvent('public_og_check_run', { score: typed.score, is_sample: isSample });
      trackPublicEvent('tool_run_success', { tool: 'og-preview', score: typed.score, is_sample: isSample });
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('Unable to inspect URL right now.', '暂时无法抓取目标页面。'));
    } finally {
      setLoading(false);
    }
  };

  const generatedMetaHtml = useMemo(() => {
    const esc = (v: string) => v.replace(/"/g, '&quot;');
    return [
      `<meta property="og:type" content="website" />`,
      `<meta property="og:title" content="${esc(cardTitle)}" />`,
      `<meta property="og:description" content="${esc(cardDesc)}" />`,
      `<meta property="og:image" content="${esc(cardImage)}" />`,
      `<meta property="og:image:width" content="1200" />`,
      `<meta property="og:image:height" content="630" />`,
      `<meta name="twitter:card" content="${twitterCard}" />`,
      `<meta name="twitter:title" content="${esc(cardTitle)}" />`,
      `<meta name="twitter:description" content="${esc(cardDesc)}" />`,
      `<meta name="twitter:image" content="${esc(cardImage)}" />`,
    ].join('\n');
  }, [cardTitle, cardDesc, cardImage, twitterCard]);

  const copyMetaHtml = () => {
    navigator.clipboard?.writeText(generatedMetaHtml);
    setCopiedMeta(true);
    trackPublicEvent('copy_og_tags', { card: twitterCard });
    setTimeout(() => setCopiedMeta(false), 1800);
  };

  return (
    <PublicDarkShell activePath="/og-preview" ctaSource="og_preview">
      {/* ABOVE-THE-FOLD OPEN GRAPH INSPECTOR & SOCIAL PREVIEW SANDBOX */}
      <section className="space-y-6">
        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-[12px] font-semibold text-[#10F5A0]">
          <Sparkles className="h-3.5 w-3.5" />
          <span>Live Open Graph Inspector &amp; Social Card Simulator · Free Without Login</span>
        </div>

        <div className="space-y-3">
          <h1 className="font-display max-w-4xl text-[clamp(2rem,4vw,3rem)] font-bold leading-[1.12] tracking-[-0.025em] text-white">
            {tr('Free Open Graph Preview, Twitter Card & Social Meta Checker', '免费 Open Graph 社交分享卡片预览与 Meta 生成器')}
          </h1>
          <p className="max-w-[76ch] text-[15.5px] leading-relaxed text-[#CFE0E5]">
            {tr(
              'Fetch any live URL to inspect its og:title, og:description, og:image, and twitter:card tags; preview how your links unfurl across X, LinkedIn, Slack, and Discord, and copy fixed meta HTML.',
              '实时抓取任意公开网页的 Open Graph 与 Twitter Card 标签，直观预览 X / LinkedIn / Slack / Discord 卡片呈现并一键复制修复后的 HTML 代码。'
            )}
          </p>
        </div>

        <div className="panel border border-[#1B3552] bg-[#081323] p-5 sm:p-6 space-y-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void inspectUrl();
            }}
            className="flex flex-col gap-3 sm:flex-row sm:items-center"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7FA0AC]" />
              <label htmlFor="og-url-input" className="sr-only">
                Target URL for Open Graph Check
              </label>
              <input
                id="og-url-input"
                type="text"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://your-site.com"
                className="min-h-[46px] w-full rounded-lg border border-[#1E3A58] bg-[#050C17] pl-10 pr-4 font-mono text-[13.5px] text-white outline-none focus:border-[#10F5A0]"
              />
            </div>
            <button type="submit" disabled={loading} className="btn-emerald min-h-[46px] shrink-0 px-5 text-[13.5px] font-bold">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Share2 className="h-4 w-4" />}
              {loading ? tr('Fetching Tags...', '正在抓取标签...') : tr('Inspect Live URL', '检测页面 OG 标签')}
            </button>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-3 text-[12px] text-[#9CB7C0]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[#7E9BA6]">{tr('Try example:', '一键测试：')}</span>
              <button
                type="button"
                onClick={() => void inspectUrl('https://prismuv.com', true)}
                className="min-h-[28px] rounded-md border border-[#1B334D] bg-[#0B182A] px-2.5 py-1 font-mono text-[#10F5A0] hover:border-[#10F5A0]/50"
              >
                prismuv.com
              </button>
              <button
                type="button"
                onClick={() => void inspectUrl('https://prismuv.com/geo-audit', true)}
                className="min-h-[28px] rounded-md border border-[#1B334D] bg-[#0B182A] px-2.5 py-1 font-mono text-[#22D3EE] hover:border-[#22D3EE]/50"
              >
                prismuv.com/geo-audit
              </button>
            </div>
            {liveData && (
              <div className="inline-flex items-center gap-2 font-mono text-[#10F5A0]">
                <span>HTTP {liveData.http_status}</span>
                <span>·</span>
                <span className="font-bold">OG Score: {liveData.score}/100</span>
              </div>
            )}
          </div>

          {error && (
            <div role="alert" className="flex items-start gap-2.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-[13px] text-rose-200">
              <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          {/* Two-Column Workbench: Live Controls & Meta Code on Left, Multi-Platform Previews on Right */}
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="min-w-0 space-y-4 lg:col-span-5">
              <div className="min-w-0 rounded-xl border border-[#172C46] bg-[#050C17] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[12.5px] font-bold text-white">Interactive Tag Editor</span>
                  <span className="font-mono text-[11px] text-[#8FB0BA]">Title: {cardTitle.length}/70</span>
                </div>

                <div>
                  <label htmlFor="og-edit-title" className="mb-1 block text-[11.5px] font-semibold text-[#9CB7C0]">
                    og:title
                  </label>
                  <input
                    id="og-edit-title"
                    type="text"
                    value={cardTitle}
                    onChange={(e) => setCardTitle(e.target.value)}
                    className="w-full rounded-md border border-[#1E3A58] bg-[#081323] px-3 py-2 text-[12.5px] text-white outline-none focus:border-[#10F5A0]"
                  />
                </div>

                <div>
                  <label htmlFor="og-edit-desc" className="mb-1 flex justify-between text-[11.5px] font-semibold text-[#9CB7C0]">
                    <span>og:description</span>
                    <span className="font-mono">{cardDesc.length}/200</span>
                  </label>
                  <textarea
                    id="og-edit-desc"
                    rows={3}
                    value={cardDesc}
                    onChange={(e) => setCardDesc(e.target.value)}
                    className="w-full rounded-md border border-[#1E3A58] bg-[#081323] px-3 py-2 text-[12.5px] text-white outline-none focus:border-[#10F5A0]"
                  />
                </div>

                <div>
                  <label htmlFor="og-edit-image" className="mb-1 block text-[11.5px] font-semibold text-[#9CB7C0]">
                    og:image URL (1200x630 recommended)
                  </label>
                  <input
                    id="og-edit-image"
                    type="text"
                    value={cardImage}
                    onChange={(e) => {
                      setCardImage(e.target.value);
                      setImageBroken(false);
                    }}
                    className="w-full rounded-md border border-[#1E3A58] bg-[#081323] px-3 py-2 font-mono text-[12px] text-white outline-none focus:border-[#10F5A0]"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="min-w-0">
                    <label htmlFor="og-edit-domain" className="mb-1 block text-[11.5px] font-semibold text-[#9CB7C0]">
                      Domain label
                    </label>
                    <input
                      id="og-edit-domain"
                      type="text"
                      value={cardDomain}
                      onChange={(e) => setCardDomain(e.target.value)}
                      className="w-full rounded-md border border-[#1E3A58] bg-[#081323] px-3 py-2 font-mono text-[12px] text-white outline-none focus:border-[#10F5A0]"
                    />
                  </div>
                  <div className="min-w-0">
                    <label htmlFor="og-edit-cardtype" className="mb-1 block text-[11.5px] font-semibold text-[#9CB7C0]">
                      twitter:card
                    </label>
                    <select
                      id="og-edit-cardtype"
                      value={twitterCard}
                      onChange={(e) => setTwitterCard(e.target.value as 'summary_large_image' | 'summary')}
                      className="w-full rounded-md border border-[#1E3A58] bg-[#081323] px-2.5 py-2 font-mono text-[12px] text-white outline-none focus:border-[#10F5A0]"
                    >
                      <option value="summary_large_image">summary_large_image</option>
                      <option value="summary">summary</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Copyable Generated Meta Tags */}
              <div className="min-w-0 overflow-hidden rounded-xl border border-[#172C46] bg-[#050C17] p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[12px] font-bold text-[#10F5A0]">HTML Meta Snippet</span>
                  <button type="button" onClick={copyMetaHtml} className="btn-secondary px-3 py-1 text-[11.5px]">
                    {copiedMeta ? <Check className="h-3.5 w-3.5 text-[#10F5A0]" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedMeta ? tr('Copied ✓', '已复制 ✓') : tr('Copy Meta Tags', '复制 Meta 标签')}
                  </button>
                </div>
                <pre className="overflow-x-auto rounded-md border border-white/10 bg-[#030710] p-3 font-mono text-[11.5px] leading-relaxed text-[#D8EAE7]">
                  {generatedMetaHtml}
                </pre>
              </div>
            </div>

            {/* Live Card Previews */}
            <div className="min-w-0 space-y-4 lg:col-span-7">
              <div className="grid gap-4 sm:grid-cols-2">
                {/* X / Twitter Preview */}
                <div className="min-w-0 rounded-xl border border-[#1B334D] bg-[#050C17] p-4 space-y-2.5">
                  <div className="flex items-center justify-between text-[11.5px] font-semibold text-[#8FB0BA]">
                    <span>X (Twitter) Card</span>
                    <span className="font-mono text-[#22D3EE]">{twitterCard}</span>
                  </div>
                  <div className="overflow-hidden rounded-xl border border-white/15 bg-[#0A0D14]">
                    {cardImage && !imageBroken ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={cardImage}
                        alt="Social preview"
                        onError={() => setImageBroken(true)}
                        className="aspect-[1.91/1] w-full bg-[#091322] object-cover"
                      />
                    ) : (
                      <div className="flex aspect-[1.91/1] w-full flex-col items-center justify-center gap-1.5 bg-[#091322] text-[12px] text-[#7E9BA6]">
                        <ImageIcon className="h-5 w-5" />
                        <span>No valid 1200x630 preview image</span>
                      </div>
                    )}
                    <div className="border-t border-white/10 px-3 py-2.5 space-y-0.5">
                      <div className="truncate text-[11px] text-[#8FB0BA]">{cardDomain}</div>
                      <div className="line-clamp-1 text-[13px] font-bold text-white">{cardTitle || 'Missing title'}</div>
                      <div className="line-clamp-2 text-[11.5px] text-[#9CB7C0]">{cardDesc || 'No description'}</div>
                    </div>
                  </div>
                </div>

                {/* LinkedIn Preview */}
                <div className="min-w-0 rounded-xl border border-[#1B334D] bg-[#050C17] p-4 space-y-2.5">
                  <div className="flex items-center justify-between text-[11.5px] font-semibold text-[#8FB0BA]">
                    <span>LinkedIn Feed Unfurl</span>
                    <span className="font-mono text-[#10F5A0]">og:title + og:image</span>
                  </div>
                  <div className="overflow-hidden rounded-lg border border-white/15 bg-[#111927]">
                    {cardImage && !imageBroken ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={cardImage}
                        alt="LinkedIn card preview"
                        className="aspect-[1.91/1] w-full bg-[#091322] object-cover"
                      />
                    ) : (
                      <div className="flex aspect-[1.91/1] w-full items-center justify-center bg-[#091322] text-[12px] text-[#7E9BA6]">
                        Add og:image for rich LinkedIn CTR
                      </div>
                    )}
                    <div className="bg-[#182234] px-3 py-2.5 space-y-1">
                      <div className="line-clamp-2 text-[13px] font-semibold text-white">{cardTitle || 'Untitled page'}</div>
                      <div className="text-[11px] text-[#9CB7C0]">{cardDomain}</div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Slack & Discord Unfurls */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="min-w-0 rounded-xl border border-[#1B334D] bg-[#050C17] p-4 space-y-2">
                  <div className="text-[11.5px] font-semibold text-[#8FB0BA]">Slack Link Unfurl</div>
                  <div className="border-l-4 border-[#10F5A0] pl-3 space-y-1">
                    <div className="text-[11.5px] font-bold text-[#9CB7C0]">{cardDomain}</div>
                    <div className="text-[13px] font-bold text-[#22D3EE]">{cardTitle || 'Untitled link'}</div>
                    <p className="line-clamp-2 text-[12px] text-[#B4CAD1]">{cardDesc || 'No og:description found.'}</p>
                  </div>
                </div>

                <div className="min-w-0 rounded-xl border border-[#1B334D] bg-[#050C17] p-4 space-y-2">
                  <div className="text-[11.5px] font-semibold text-[#8FB0BA]">Discord Rich Embed</div>
                  <div className="rounded border-l-4 border-[#5865F2] bg-[#0B1424] p-3 space-y-1">
                    <div className="text-[11px] text-[#8FB0BA]">{cardDomain}</div>
                    <div className="text-[13px] font-bold text-[#60A5FA]">{cardTitle || 'Untitled embed'}</div>
                    <p className="line-clamp-2 text-[11.5px] text-[#CFE0E5]">{cardDesc}</p>
                  </div>
                </div>
              </div>

              {/* Diagnostic Checks if fetched */}
              {liveData && (
                <div className="min-w-0 rounded-xl border border-[#172C46] bg-[#050C17] p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[13px] font-bold text-white">Live Diagnostic Audit ({liveData.score}/100)</span>
                    <div className="flex gap-3 text-[12px]">
                      <Link href="/schema-checker" className="font-semibold text-[#FBBF24] hover:underline">
                        Check JSON-LD -&gt;
                      </Link>
                      <Link href="/geo-audit" className="font-semibold text-[#10F5A0] hover:underline">
                        Full GEO Audit -&gt;
                      </Link>
                    </div>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {liveData.checks.map((c) => (
                      <div key={c.id} className="flex min-w-0 items-start gap-2 rounded-md border border-[#14253B] bg-[#081323] p-2.5 text-[12px]">
                        {c.status === 'pass' ? (
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#10F5A0]" />
                        ) : c.status === 'warn' ? (
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#FBBF24]" />
                        ) : (
                          <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                        )}
                        <div className="min-w-0">
                          <div className="font-semibold text-white">{c.label}</div>
                          <div className="truncate text-[#9CB7C0]" title={c.detail}>{c.detail}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Deep Platform Reference Matrix */}
      <section className="panel space-y-6 border border-[#172C46] bg-[#071222] p-6 sm:p-8">
        <div className="space-y-2">
          <h2 className="font-display text-[1.55rem] font-bold text-white">
            Open Graph &amp; Twitter Card Image &amp; Character Limits by Platform
          </h2>
          <p className="max-w-[78ch] text-[14.5px] leading-relaxed text-[#CFE0E5]">
            A `1200x630` (`1.91:1`) PNG or JPEG image with `og:image:width`, `og:image:height`, and `twitter:card=summary_large_image` renders crisply without awkward horizontal cropping across X, LinkedIn, Slack, Discord, Facebook, and iMessage. Avoid SVG or blocked relative paths (`/banner.png` without origin), because most social scrapers require absolute `https://` raster URLs under 5 MB.
          </p>
        </div>

        <div className="overflow-x-auto rounded-lg border border-[#172C46]">
          <table className="w-full min-w-[640px] border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-[#172C46] bg-[#08172B] text-[#8FB0BA]">
                <th className="px-4 py-2.5 font-semibold">Platform</th>
                <th className="px-4 py-2.5 font-semibold">Optimal Image Size</th>
                <th className="px-4 py-2.5 font-semibold">Title Truncation</th>
                <th className="px-4 py-2.5 font-semibold">Crawler Behavior &amp; Gotchas</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#14253B] text-[#DCEAEB]">
              <tr>
                <td className="px-4 py-2.5 font-semibold text-white">X (Twitter)</td>
                <td className="px-4 py-2.5 font-mono text-[#10F5A0]">1200x630 (1.91:1)</td>
                <td className="px-4 py-2.5 font-mono">~55–70 chars</td>
                <td className="px-4 py-2.5 text-[#B4CAD1]">Requires `twitter:card=summary_large_image` alongside absolute `https://` image URL.</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-semibold text-white">LinkedIn</td>
                <td className="px-4 py-2.5 font-mono text-[#10F5A0]">1200x627 (min 200px wide)</td>
                <td className="px-4 py-2.5 font-mono">~60–75 chars</td>
                <td className="px-4 py-2.5 text-[#B4CAD1]">Caches cards aggressively for 7 days; inspect with LinkedIn Post Inspector after deploy.</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-semibold text-white">Slack</td>
                <td className="px-4 py-2.5 font-mono text-[#10F5A0]">1200x630</td>
                <td className="px-4 py-2.5 font-mono">~80 chars</td>
                <td className="px-4 py-2.5 text-[#B4CAD1]">Reads initial non-JS SSR HTML; Cloudflare Managed Challenges break unfurls cleanly.</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-semibold text-white">Discord / Telegram</td>
                <td className="px-4 py-2.5 font-mono text-[#10F5A0]">1200x630</td>
                <td className="px-4 py-2.5 font-mono">~65 chars</td>
                <td className="px-4 py-2.5 text-[#B4CAD1]">Ignores SVG/WebP thumbnails on some older embeds; stick to PNG or JPEG under 5 MB.</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-emerald-400/25 bg-[#061820] p-4">
          <div className="text-[13.5px] text-[#CFE0E5]">
            Want to measure which shared links on X, LinkedIn, Product Hunt, and AI engines actually drive clean human visitors and paid upgrades?
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link href="/utm-builder" className="btn-secondary text-[12.5px]">
              Tag Link with UTM Builder -&gt;
            </Link>
            <Link href="/app/sites/new" className="btn-emerald text-[12.5px]">
              Start Free Analytics <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </section>

      <PublicFaqSection heading="Open Graph & Social Card FAQ" faqs={faqs} />
    </PublicDarkShell>
  );
}
