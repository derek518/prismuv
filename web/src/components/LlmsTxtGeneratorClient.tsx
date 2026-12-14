'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Check,
  Copy,
  Download,
  FileCode2,
  Loader2,
  Search,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { useI18n } from '@/components/I18nProvider';
import { PublicDarkShell, PublicFaqSection, trackPublicEvent, type PublicFaqItem } from '@/components/PublicDarkShell';

interface InspectedPage {
  url: string;
  path: string;
  status: number;
  title: string;
  description: string;
  h1: string;
}

interface LlmsGenerateResult {
  origin: string;
  site_title: string;
  site_description: string;
  existing_llms_status: number;
  pages_discovered: number;
  pages_inspected: number;
  pages: InspectedPage[];
  llms_txt: string;
  llms_full_txt: string;
}

export function LlmsTxtGeneratorClient({
  faqs,
  deepGuideSlot,
}: {
  faqs: PublicFaqItem[];
  deepGuideSlot?: React.ReactNode;
}) {
  const { tr } = useI18n();
  const [urlInput, setUrlInput] = useState('https://prismuv.com');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<LlmsGenerateResult | null>(null);
  const [tab, setTab] = useState<'llms' | 'full' | 'pages'>('llms');
  const [copiedKey, setCopiedKey] = useState('');

  const runGenerate = async (overrideUrl?: string, isSample = false) => {
    const target = (overrideUrl ?? urlInput).trim();
    if (!target) {
      setError(tr('Enter a public domain or https:// URL first.', '请先输入公开网站域名或 https:// 网址。'));
      return;
    }
    if (overrideUrl) setUrlInput(overrideUrl);
    setLoading(true);
    setError('');
    try {
      const resp = await fetch('/v1/public/llms-txt-generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: target, max_pages: 15 }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(data.detail || `Generation failed (HTTP ${resp.status})`);
      }
      setResult(data as LlmsGenerateResult);
      trackPublicEvent('public_llms_txt_generated', { pages: data.pages_inspected, is_sample: isSample });
      trackPublicEvent('tool_run_success', { tool: 'llms-txt-generator', pages: data.pages_inspected, is_sample: isSample });
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('Unable to inspect sitemap right now.', '暂时无法解析目标网站。'));
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runGenerate();
  };

  const copyContent = (key: string, text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 1800);
  };

  const downloadFile = (filename: string, content: string) => {
    trackPublicEvent('tool_download_clicked', { tool: 'llms-txt-generator', file: filename, is_sample: false });
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const href = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = href;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(href);
  };

  const specRows = [
    {
      dim: tr('Primary Audience', '主要用途'),
      shortTxt: tr('Lightweight directory index for OAI-SearchBot, ClaudeBot & PerplexityBot', '面向大模型快速浏览的核心目录索引'),
      fullTxt: tr('Complete single-file Markdown context dump for coding tools & RAG ingestion', '单文件完整网站知识库，供 AI 助手整站读取'),
    },
    {
      dim: tr('Canonical Path', '规范路径'),
      shortTxt: '/llms.txt',
      fullTxt: '/llms-full.txt',
    },
    {
      dim: tr('Recommended Size', '建议长度'),
      shortTxt: tr('150 – 800 tokens linking to core HTML & Markdown specs', '约 150–800 tokens，列出最重要的产品、文档与对比页链接'),
      fullTxt: tr('Dense verified specs, pricing tiers, limits, and API schemas', '包含产品规格、价格额度、接入说明与核验边界的完整文档'),
    },
    {
      dim: tr('Content-Type Header', 'HTTP 响应头'),
      shortTxt: 'text/plain; charset=utf-8 (HTTP 200)',
      fullTxt: 'text/plain; charset=utf-8 (HTTP 200)',
    },
  ];

  return (
    <PublicDarkShell activePath="/llms-txt-generator" ctaSource="llms_txt_generator">
      {/* ABOVE-THE-FOLD WORKSPACE */}
      <section className="space-y-6">
        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-[12px] font-semibold text-[#10F5A0]">
          <Sparkles className="h-3.5 w-3.5" />
          <span>{tr('Full-Site Sitemap Parser · Generates Both llms.txt & llms-full.txt', '基于实时 /sitemap.xml 抓取 · 一键生成 llms.txt 与 llms-full.txt')}</span>
        </div>

        <div className="space-y-3">
          <h1 className="font-display max-w-4xl text-[clamp(2rem,4vw,3rem)] font-bold leading-[1.12] tracking-[-0.025em] text-white">
            {tr('Free llms.txt Generator & Full-Site Sitemap Checker', '免费全站 llms.txt 生成器与 Sitemap 检测工具')}
          </h1>
          <p className="max-w-[74ch] text-[15.5px] leading-relaxed text-[#CFE0E5]">
            {tr(
              'Enter any public domain to scan its /sitemap.xml (up to 15–20 live HTML pages), extract clean page titles, H1 headlines, and meta summaries, and build standards-compliant /llms.txt and /llms-full.txt files ready to copy or download.',
              '输入任意公开域名，自动读取 /sitemap.xml 并并发抽取最多 15–20 个核心页面的标题、H1 与摘要，生成可直接部署的标准化 /llms.txt 与 /llms-full.txt 文件。'
            )}
          </p>
        </div>

        <div className="panel border border-[#1B3552] bg-[#081323] p-5 sm:p-6">
          <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7FA0AC]" />
              <label htmlFor="llms-gen-url" className="sr-only">
                {tr('Domain URL to generate llms.txt', '要生成 llms.txt 的目标域名')}
              </label>
              <input
                id="llms-gen-url"
                type="text"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://your-site.com"
                className="min-h-[46px] w-full rounded-lg border border-[#1E3A58] bg-[#050C17] pl-10 pr-4 font-mono text-[13.5px] text-white outline-none focus:border-[#10F5A0]"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="btn-emerald min-h-[46px] shrink-0 px-5 text-[13.5px] font-bold"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileCode2 className="h-4 w-4" />}
              {loading ? tr('Scanning Sitemap...', '正在解析全站...') : tr('Generate llms.txt', '生成 llms.txt')}
            </button>
          </form>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-[12.5px] text-[#9CB7C0]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[#7E9BA6]">{tr('Try live sitemap:', '一键体验真实站点：')}</span>
              <button
                type="button"
                onClick={() => void runGenerate('https://prismuv.com', true)}
                className="min-h-[28px] rounded-md border border-[#1B334D] bg-[#0B182A] px-2.5 py-1 font-mono text-[12px] text-[#10F5A0] hover:border-[#10F5A0]/50"
              >
                prismuv.com
              </button>
              <button
                type="button"
                onClick={() => void runGenerate('https://cloudflare.com', true)}
                className="min-h-[28px] rounded-md border border-[#1B334D] bg-[#0B182A] px-2.5 py-1 font-mono text-[12px] text-[#22D3EE] hover:border-[#22D3EE]/50"
              >
                cloudflare.com
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-[12px] text-[#B4CAD1]">
              <span className="inline-flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-[#10F5A0]" />{tr('Checks live /llms.txt', '顺带探测现有 /llms.txt 状态')}</span>
              <span className="inline-flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-[#10F5A0]" />{tr('Exports both llms.txt & llms-full.txt', '同时生成索引与完整版本')}</span>
            </div>
          </div>

          {error && (
            <div role="alert" className="mt-4 flex items-start gap-2.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-[13px] text-rose-200">
              <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          {result && (
            <div className="mt-6 space-y-4 border-t border-[#182C45] pt-6">
              <div className="grid gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-[#172A42] bg-[#06101E] p-3.5">
                  <div className="text-[11px] font-semibold uppercase text-[#8FB0BA]">{tr('Target Origin', '检测域名')}</div>
                  <div className="mt-1 truncate font-mono text-[13px] font-bold text-white">{result.origin}</div>
                </div>
                <div className="rounded-lg border border-[#172A42] bg-[#06101E] p-3.5">
                  <div className="text-[11px] font-semibold uppercase text-[#8FB0BA]">{tr('Sitemap URLs Found', '发现站点链接')}</div>
                  <div className="tabular mt-1 font-mono text-[1.25rem] font-bold text-[#22D3EE]">{result.pages_discovered}</div>
                </div>
                <div className="rounded-lg border border-[#172A42] bg-[#06101E] p-3.5">
                  <div className="text-[11px] font-semibold uppercase text-[#8FB0BA]">{tr('Pages Parsed', '成功解析 HTML 页')}</div>
                  <div className="tabular mt-1 font-mono text-[1.25rem] font-bold text-[#10F5A0]">{result.pages_inspected}</div>
                </div>
                <div className="rounded-lg border border-[#172A42] bg-[#06101E] p-3.5">
                  <div className="text-[11px] font-semibold uppercase text-[#8FB0BA]">{tr('Live /llms.txt Status', '线上 /llms.txt 状态')}</div>
                  <div className="tabular mt-1 font-mono text-[1.25rem] font-bold text-white">
                    {result.existing_llms_status === 200 ? 'HTTP 200 ✓' : `HTTP ${result.existing_llms_status || 'N/A'}`}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#182C45] pb-3">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setTab('llms')}
                    className={`rounded-md px-3.5 py-1.5 font-mono text-[12.5px] font-semibold ${
                      tab === 'llms' ? 'bg-[#10F5A0] text-[#031510]' : 'border border-[#1A2D45] bg-[#0B1728] text-[#B4CAD1]'
                    }`}
                  >
                    llms.txt
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('full')}
                    className={`rounded-md px-3.5 py-1.5 font-mono text-[12.5px] font-semibold ${
                      tab === 'full' ? 'bg-[#22D3EE] text-[#031510]' : 'border border-[#1A2D45] bg-[#0B1728] text-[#B4CAD1]'
                    }`}
                  >
                    llms-full.txt
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('pages')}
                    className={`rounded-md px-3.5 py-1.5 text-[12.5px] font-semibold ${
                      tab === 'pages' ? 'bg-white text-[#031510]' : 'border border-[#1A2D45] bg-[#0B1728] text-[#B4CAD1]'
                    }`}
                  >
                    {tr(`Inspected Pages (${result.pages.length})`, `已提取页面 (${result.pages.length})`)}
                  </button>
                </div>

                {tab !== 'pages' && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => copyContent(tab, tab === 'llms' ? result.llms_txt : result.llms_full_txt)}
                      className="btn-secondary px-3 py-1 text-[12px]"
                    >
                      {copiedKey === tab ? <Check className="h-3.5 w-3.5 text-[#10F5A0]" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedKey === tab ? tr('Copied ✓', '已复制 ✓') : tr('Copy', '复制')}
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadFile(tab === 'llms' ? 'llms.txt' : 'llms-full.txt', tab === 'llms' ? result.llms_txt : result.llms_full_txt)}
                      className="btn-secondary px-3 py-1 text-[12px]"
                    >
                      <Download className="h-3.5 w-3.5" />
                      {tr('Download .txt', '下载文件')}
                    </button>
                  </div>
                )}
              </div>

              {tab === 'pages' ? (
                <div className="overflow-x-auto rounded-lg border border-[#172A42] bg-[#050C17]">
                  <table className="w-full min-w-[640px] text-left text-[12.5px]">
                    <thead className="border-b border-[#182C45] bg-[#091526] text-[11px] uppercase text-[#8FB0BA]">
                      <tr>
                        <th className="px-3.5 py-2.5">Path</th>
                        <th className="px-3.5 py-2.5">Title</th>
                        <th className="px-3.5 py-2.5">Summary</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#14253B]">
                      {result.pages.map((pg) => (
                        <tr key={pg.url} className="align-top">
                          <td className="px-3.5 py-2.5 font-mono text-[#10F5A0]">{pg.path}</td>
                          <td className="px-3.5 py-2.5 font-medium text-white">{pg.title || pg.h1 || '—'}</td>
                          <td className="px-3.5 py-2.5 text-[#9CB7C0]">{pg.description || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <pre className="max-h-[440px] overflow-auto rounded-lg border border-white/10 bg-[#030710] p-4 font-mono text-[12.5px] leading-relaxed text-[#D8EAE7]">
                  {tab === 'llms' ? result.llms_txt : result.llms_full_txt}
                </pre>
              )}
            </div>
          )}
        </div>
      </section>

      {/* SPECIFICATION COMPARISON */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-[1.65rem] font-bold text-white">
              {tr('llms.txt vs. llms-full.txt Specification & Deployment Checklist', 'llms.txt 与 llms-full.txt 标准格式规范与上线清单')}
            </h2>
            <p className="mt-1 max-w-[72ch] text-[14.5px] text-[#9CB7C0]">
              {tr(
                'Pair a concise /llms.txt map at your domain root with a complete /llms-full.txt reference so search bots and coding assistants never hallucinate stale pricing or paths.',
                '推荐同时发布简洁版 `/llms.txt` 索引与完整版 `/llms-full.txt` 规格库，确保大模型检索与开发工具都能精准读取最新功能与定价。'
              )}
            </p>
          </div>
          <Link href="/robots-txt-ai-checker" className="inline-flex min-h-[28px] items-center text-[13px] font-semibold text-[#22D3EE] hover:underline">
            {tr('Next: Verify AI crawler robots.txt access ->', '下一步：检测 robots.txt AI 爬虫权限 ->')}
          </Link>
        </div>

        <div className="panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[660px] text-left text-[13.5px]">
              <thead className="border-b border-[#1A2D45] bg-[#0B1728] text-[12px] uppercase tracking-wider text-[#8FB0BA]">
                <tr>
                  <th className="px-4 py-3">{tr('Specification', '规范维度')}</th>
                  <th className="px-4 py-3 font-bold text-[#10F5A0]">/llms.txt</th>
                  <th className="px-4 py-3 font-bold text-[#22D3EE]">/llms-full.txt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#14253B]">
                {specRows.map((row) => (
                  <tr key={row.dim} className="align-top">
                    <td className="px-4 py-3.5 font-semibold text-white">{row.dim}</td>
                    <td className="px-4 py-3.5 text-[#CFE0E5]">{row.shortTxt}</td>
                    <td className="px-4 py-3.5 text-[#CFE0E5]">{row.fullTxt}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {deepGuideSlot}

      <PublicFaqSection heading={tr('llms.txt Generator FAQ', 'llms.txt 生成与部署常见问题')} faqs={faqs} />

      <section className="panel border-t-2 border-t-[#10F5A0] flex flex-wrap items-center justify-between gap-4 p-6">
        <div className="space-y-1">
          <h2 className="font-display text-[1.3rem] font-bold text-white">
            {tr('See When GPTBot, ClaudeBot & OAI-SearchBot Actually Fetch Your /llms.txt', '发布完还想知道 GPTBot 和 ClaudeBot 什么时候来抓？')}
          </h2>
          <p className="max-w-[62ch] text-[14px] text-[#9CB7C0]">
            {tr(
              'Track live edge hits on /llms.txt, run 50-page Sitemap GEO audits, and push updates automatically with IndexNow inside PrismUV.',
              '免费创建 PrismUV 站点即可监控边缘 AI 爬虫对 /llms.txt 的每次抓取，并配合 Sitemap 巡检与 IndexNow 自动通知收录。'
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link href="/app/sites/new" className="btn-emerald">
            {tr('Start Free Workspace', '免费创建站点')}
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link href="/geo-audit" className="btn-secondary">
            {tr('Run Full 100-Pt GEO Audit', '运行完整 GEO 体检')}
          </Link>
        </div>
      </section>
    </PublicDarkShell>
  );
}
