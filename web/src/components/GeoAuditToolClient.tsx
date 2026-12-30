'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  FileCode2,
  Loader2,
  Lock,
  Search,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { useI18n } from '@/components/I18nProvider';
import { PublicDarkShell, PublicFaqSection, trackPublicEvent, type PublicFaqItem } from '@/components/PublicDarkShell';

interface PublicAuditCheck {
  id: string;
  category: string;
  status: 'pass' | 'warn' | 'fail';
  label: string;
  detail: string;
}

interface PublicAuditRec {
  priority: string;
  title: string;
  impact: string;
  action: string;
}

export interface PublicGeoAuditResult {
  url: string;
  path: string;
  http_status: number;
  cached: boolean;
  telemetry_locked: boolean;
  readiness_score: number;
  overall_score: number;
  access_score: number;
  schema_score: number;
  citability_score: number;
  signal_score: number;
  title: string;
  meta_description: string;
  word_count: number;
  schema_types: string[];
  bot_access: Record<string, string>;
  checks: PublicAuditCheck[];
  recommendations: PublicAuditRec[];
  metrics: {
    robots_status: number;
    llms_status: number;
    llms_chars: number;
    llms_bytes?: number;
    llms_full_status?: number;
    press_status?: number;
    sitemap_status: number;
    h1_count: number;
    h2_count: number;
    tables: number;
    lists: number;
    jsonld_array_blocks?: number;
    has_image_object?: boolean;
    has_faq_schema?: boolean;
    cache_control?: string;
    assets_checked?: number;
    assets_broken?: number;
  };
  llms_txt_draft: string;
  report_id?: string;
  share_url?: string;
  created_at?: string;
  expires_at?: string;
  read_only?: boolean;
}

const REPORT_TOKEN_RE = /^[A-Za-z0-9_-]{16,43}$/;

function safeHttpHref(raw?: string): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

function formatUtcDate(iso?: string): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return `${dt.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

export function GeoAuditToolClient({
  faqs = [],
  deepGuideSlot,
  initialResult = null,
  readOnlySnapshot = false,
}: {
  faqs?: PublicFaqItem[];
  deepGuideSlot?: React.ReactNode;
  initialResult?: PublicGeoAuditResult | null;
  readOnlySnapshot?: boolean;
}) {
  const { tr } = useI18n();
  const [urlInput, setUrlInput] = useState(initialResult?.url || 'https://prismuv.com');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<PublicGeoAuditResult | null>(initialResult);
  const [activeTab, setActiveTab] = useState<'report' | 'llms' | 'badge'>('report');
  const [copiedLlms, setCopiedLlms] = useState(false);
  const [copiedBadge, setCopiedBadge] = useState<'html' | 'md' | ''>('');
  const [copiedSdk, setCopiedSdk] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const autoRanParamRef = useRef(false);

  const runAudit = useCallback(async (overrideUrl?: string, isSample = false) => {
    const target = (overrideUrl ?? urlInput).trim();
    if (!target) {
      setError(tr('Please enter a public https:// URL to inspect.', '请输入一个可公开访问的 https:// 网址。'));
      return;
    }
    if (overrideUrl) setUrlInput(overrideUrl);
    setLoading(true);
    setError('');
    try {
      const resp = await fetch('/v1/public/geo-audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: target }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(data.detail || `Audit failed (HTTP ${resp.status})`);
      }
      setResult(data as PublicGeoAuditResult);
      trackPublicEvent('public_geo_audit_run', {
        score: data.readiness_score,
        llms_status: data.metrics?.llms_status,
        is_sample: isSample,
      });
      trackPublicEvent('tool_run_success', {
        tool: 'geo-audit',
        score: data.readiness_score,
        is_sample: isSample,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('Unable to run GEO audit right now.', '暂时无法执行 GEO 体检。'));
    } finally {
      setLoading(false);
    }
  }, [tr, urlInput]);

  useEffect(() => {
    if (readOnlySnapshot || autoRanParamRef.current || typeof window === 'undefined') return;
    const rawParam = new URLSearchParams(window.location.search).get('url')?.trim();
    if (!rawParam) return;
    const normalized = /^https?:\/\//i.test(rawParam) ? rawParam : `https://${rawParam}`;
    autoRanParamRef.current = true;
    setUrlInput(normalized);
    void runAudit(normalized, false);
  }, [readOnlySnapshot, runAudit]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runAudit();
  };

  const copyDraft = () => {
    if (!result?.llms_txt_draft) return;
    navigator.clipboard?.writeText(result.llms_txt_draft);
    setCopiedLlms(true);
    trackPublicEvent('copy_llms_txt_draft', { url: result.url });
    setTimeout(() => setCopiedLlms(false), 1800);
  };

  const copyBadge = (kind: 'html' | 'md', text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedBadge(kind);
    trackPublicEvent('copy_geo_badge', { kind });
    setTimeout(() => setCopiedBadge(''), 1800);
  };

  const validReportId = result?.report_id && REPORT_TOKEN_RE.test(result.report_id) ? result.report_id : null;
  const permalinkPath = validReportId ? `/geo-audit/r/${validReportId}` : null;
  const permalinkUrl = permalinkPath ? `https://prismuv.com${permalinkPath}` : null;
  const safeAuditedHref = safeHttpHref(result?.url);

  const copyShareLink = () => {
    if (!permalinkUrl) return;
    navigator.clipboard?.writeText(permalinkUrl);
    setCopiedShare(true);
    trackPublicEvent('copy_geo_share_link', { report_id: validReportId });
    setTimeout(() => setCopiedShare(false), 1500);
  };

  const encodeMdUrl = (raw: string) => raw.replace(/\(/g, '%28').replace(/\)/g, '%29');
  const badgeSvgUrl = safeAuditedHref ? `/v1/public/geo-badge.svg?url=${encodeURIComponent(safeAuditedHref)}` : '';
  const absBadgeUrl = safeAuditedHref ? `https://prismuv.com/v1/public/geo-badge.svg?url=${encodeURIComponent(safeAuditedHref)}` : '';
  const verifyHref = permalinkUrl ?? (safeAuditedHref ? `https://prismuv.com/geo-audit?url=${encodeURIComponent(safeAuditedHref)}` : 'https://prismuv.com/geo-audit');
  const badgeHtmlSnippet = absBadgeUrl
    ? `<a href="${verifyHref}" target="_blank" rel="noopener"><img src="${absBadgeUrl}" alt="PrismUV GEO Readiness Score" width="216" height="24" /></a>`
    : '';
  const badgeMdSnippet = absBadgeUrl
    ? `[![PrismUV GEO Readiness](${encodeMdUrl(absBadgeUrl)})](${encodeMdUrl(verifyHref)})`
    : '';
  const sdkSnippet = '<script defer src="https://prismuv.com/s/your-site/prismuv.js"></script>';

  const copySdk = () => {
    navigator.clipboard?.writeText(sdkSnippet);
    setCopiedSdk(true);
    trackPublicEvent('copy_1line_js', { source: 'geo_audit_result' });
    setTimeout(() => setCopiedSdk(false), 1800);
  };

  const rubricRows = [
    {
      pillar: tr('1. AI Crawler Access & Discovery (25 pts)', '1. AI 爬虫放行与机读发现（25 分）'),
      checks: 'HTTP 200, indexable meta/headers, robots.txt (GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot), /llms.txt >= 80 chars, valid /sitemap.xml',
      passRule: tr('All search bots allowed + /llms.txt + valid XML sitemap', '主流 AI 爬虫未拦截 + /llms.txt 有效 + /sitemap.xml 正常'),
    },
    {
      pillar: tr('2. Structured Schema & Metadata (25 pts)', '2. 结构化 Schema 与元信息（25 分）'),
      checks: '<title> (20–70 chars), meta description (50–170 chars), rel=canonical, OpenGraph tags, rich JSON-LD (FAQPage, SoftwareApplication, WebPage)',
      passRule: tr('Concise metadata lengths + >= 1 valid rich JSON-LD entity', '标题与摘要长度合理 + 至少含 1 类富 JSON-LD 结构化数据'),
    },
    {
      pillar: tr('3. SSR Citability Density (25 pts)', '3. 服务端可读文本与可引用结构（25 分）'),
      checks: '>= 150 visible SSR words without JS execution, single clear <h1>, >= 2 <h2> headings, comparison tables, bulleted lists or Q&A headings',
      passRule: tr('Substantial SSR text + clean heading hierarchy + lists/tables', '免 JS 执行可见 >= 150 词 + 单 H1 + 列表/对比表/Q&A 结构'),
    },
    {
      pillar: tr('4. Observed AI Telemetry Signal (25 pts · Workspace)', '4. 线上 AI 真实抓取与引流信号（25 分 · 工作区解锁）'),
      checks: '30d edge crawls (/t/edge), human AI referral UV from ChatGPT/Perplexity/Claude, Core Web Vitals LCP P75 <= 2.5s',
      passRule: tr('Tracked inside PrismUV Observatory with 1-line JS + /t/edge', '接入一行 PrismUV 脚本与边缘上报后实时计入 100 分总评'),
    },
  ];

  const comparisonRows = [
    {
      cap: tr('Live Single-URL GEO Checker & llms.txt Generator', '在线单页 GEO 体检与 llms.txt 生成'),
      freeTool: tr('Included Free (no signup)', '免费直接测（免注册）'),
      workspace: tr('Unlimited re-checks + historical trend lines', '不限次复测 + 90 天历史评分走势'),
      legacySeo: tr('Classic HTML/link checks only; misses AI bot rules', '仅查传统死链与 TDK，不测 /llms.txt 与 AI 爬虫'),
    },
    {
      cap: tr('Whole-Site /sitemap.xml Batch GEO Audit', '全站 /sitemap.xml 批量 GEO 巡检'),
      freeTool: tr('Single URL per request', '每次检测 1 个页面'),
      workspace: tr('Up to 50 pages/run, flags worst SSR & schema gaps', '单次批检 50 页，自动揪出无 Schema 与薄内容内页'),
      legacySeo: tr('Technical crawl without LLM citability scoring', '缺大模型可引用度与 SSR tokens 评分'),
    },
    {
      cap: tr('AI Crawler Edge Telemetry (GPTBot / ClaudeBot)', '边缘 AI 爬虫抓取实况监测'),
      freeTool: tr('Audits robots.txt permissions only', '仅校验 robots.txt 放行规则'),
      workspace: tr('Logs OAI-SearchBot, GPTBot, ClaudeBot & PerplexityBot hits', '实时记录 OAI-SearchBot / ClaudeBot 抓取频次与路径'),
      legacySeo: tr('Requires external log parsers', '需另买昂贵日志分析工具'),
    },
    {
      cap: tr('Google AI Overview & ChatGPT Citation Tracking', 'Google AIO 与 ChatGPT 回答引用追踪'),
      freeTool: tr('Readiness inspection', '前置就绪度检查'),
      workspace: tr('Tracks mentions, citation rank & competitors (24h dedupe)', '追踪品牌提及、引用排名与竞品来源（24h 智能防重）'),
      legacySeo: tr('Blue-link rank only or steep enterprise add-ons', '仅支持传统链接排名或高价附加包'),
    },
    {
      cap: tr('36 MCP Tools & Growth Copilot Work Orders', '36 项 MCP 工具与自动优化工单'),
      freeTool: tr('Interactive web checker + copyable llms.txt', '网页结果展示 + 一键复制 llms.txt 模板'),
      workspace: tr('Synthesizes P0–P2 fixes, JSON-LD & llms-full.txt assets', '自动生成修复提示词与完整 JSON-LD / llms-full.txt'),
      legacySeo: tr('Static CSV exports', '仅静态 CSV 报表'),
    },
  ];

  const botList = result ? Object.entries(result.bot_access || {}) : [];

  return (
    <PublicDarkShell activePath="/geo-audit" ctaSource="geo_audit">
      {/* ABOVE-THE-FOLD INTERACTIVE GEO AUDIT WORKSPACE */}
      <section className="space-y-6">
        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-[12px] font-semibold text-[#10F5A0]">
          <Sparkles className="h-3.5 w-3.5" />
          <span>{tr('Live Technical GEO Checker · Instant Results Without Login', '免费实时 GEO 检测 · 免登录即时生成诊断与 llms.txt')}</span>
        </div>

        <div className="space-y-3">
          <h1 className="font-display max-w-4xl text-[clamp(2rem,4vw,3rem)] font-bold leading-[1.12] tracking-[-0.025em] text-white">
            {tr('Free GEO Audit Tool, GEO Checker & Best GEO Tools', '免费在线 GEO 体检与 llms.txt 检测生成器')}
          </h1>
          <p className="max-w-[74ch] text-[15.5px] leading-relaxed text-[#CFE0E5]">
            {tr(
              'Enter any public URL to inspect how ChatGPT (OAI-SearchBot / GPTBot), ClaudeBot, PerplexityBot, and Googlebot see your page: checking robots.txt permissions, /llms.txt, /sitemap.xml, JSON-LD schema, and SSR word citability in seconds.',
              '输入任意公开网址，几秒内检测 OAI-SearchBot、GPTBot、ClaudeBot、PerplexityBot 与 Googlebot 对你页面的真实可读性：全面排查 robots.txt、/llms.txt、/sitemap.xml、JSON-LD 结构化数据与 SSR 文本密度。'
            )}
          </p>
        </div>

        <div className="panel border border-[#1B3552] bg-[#081323] p-5 sm:p-6">
          {readOnlySnapshot && result ? (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#10F5A0]/35 bg-[#061820] px-4 py-3.5">
              <div className="min-w-0 space-y-1">
                <div className="text-[11.5px] font-semibold uppercase tracking-wider text-[#10F5A0]">
                  {tr('Shared Read-Only GEO Audit Snapshot', '公开只读 GEO 体检快照')}
                </div>
                <div className="truncate font-mono text-[13.5px] text-white">
                  {safeAuditedHref ? (
                    <a href={safeAuditedHref} target="_blank" rel="noopener noreferrer nofollow" className="hover:text-[#10F5A0] hover:underline">
                      {result.url}
                    </a>
                  ) : (
                    <span>{result.url}</span>
                  )}
                </div>
                <div className="text-[12px] text-[#9CB7C0]">
                  {result.created_at ? `${tr('Audited', '检测时间')} ${formatUtcDate(result.created_at)}` : ''}
                  {result.expires_at ? ` · ${tr('Expires', '过期时间')} ${formatUtcDate(result.expires_at)}` : ''}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {permalinkUrl && (
                  <button
                    type="button"
                    data-testid="copy-geo-share-link"
                    onClick={copyShareLink}
                    className="btn-secondary min-h-[40px] px-3.5 text-[12.5px]"
                  >
                    {copiedShare ? <Check className="h-3.5 w-3.5 text-[#10F5A0]" /> : <Copy className="h-3.5 w-3.5 text-[#22D3EE]" />}
                    {copiedShare ? tr('Copied ✓', '已复制 ✓') : tr('Copy Share Link', '复制分享链接')}
                  </button>
                )}
                <Link href="/geo-audit" className="btn-emerald min-h-[40px] px-4 text-[12.5px]">
                  {tr('Audit Another URL', '检测其他网址')}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          ) : (
          <>
          <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7FA0AC]" />
              <label htmlFor="public-geo-url" className="sr-only">
                {tr('Target URL for GEO Audit', '需要体检的目标网址')}
              </label>
              <input
                id="public-geo-url"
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
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
              {loading ? tr('Auditing Live URL...', '正在实时抓取体检...') : tr('Run Live GEO Audit', '立即执行 GEO 体检')}
            </button>
          </form>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-[12.5px] text-[#9CB7C0]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[#7E9BA6]">{tr('Try live example:', '一键测试样例：')}</span>
              <button
                type="button"
                onClick={() => void runAudit('https://prismuv.com', true)}
                className="min-h-[28px] rounded-md border border-[#1B334D] bg-[#0B182A] px-2.5 py-1 font-mono text-[12px] text-[#10F5A0] hover:border-[#10F5A0]/50"
              >
                prismuv.com
              </button>
              <button
                type="button"
                onClick={() => void runAudit('https://cloudflare.com', true)}
                className="min-h-[28px] rounded-md border border-[#1B334D] bg-[#0B182A] px-2.5 py-1 font-mono text-[12px] text-[#22D3EE] hover:border-[#22D3EE]/50"
              >
                cloudflare.com
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-[12px] text-[#B4CAD1]">
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-[#10F5A0]" />
                {tr('Zero signup needed', '免注册直接测')}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-[#10F5A0]" />
                {tr('Live robots.txt + /llms.txt', '实测 robots.txt + /llms.txt')}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-[#10F5A0]" />
                {tr('Generates starter llms.txt', '自动生成可用 llms.txt')}
              </span>
            </div>
          </div>
          </>
          )}

          <div className="mt-4 min-h-[460px]">
          {error && (
            <div role="alert" className="flex items-start gap-2.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-[13px] text-rose-200">
              <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          {!loading && !result && !error && (
            <div className="mt-2 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-[#172A42] bg-[#06101E] p-4">
                <div className="text-[11.5px] font-semibold uppercase tracking-wider text-[#10F5A0]">
                  {tr('Pillar 1 · Access & Assets', '维度 1 · 抓取放行与资源')}
                </div>
                <p className="mt-2 text-[13px] leading-relaxed text-[#B4CAD1]">
                  {tr(
                    'Audits /robots.txt bot rules, /llms.txt <= 8 KB budget, /sitemap.xml, and same-origin JS/CSS chunk integrity (no 404 HTML cache skew).',
                    '校验 /robots.txt 爬虫权限、/llms.txt <= 8 KB 预算、/sitemap.xml 及同源 JS/CSS 分片是否 200 健康。'
                  )}
                </p>
              </div>
              <div className="rounded-xl border border-[#172A42] bg-[#06101E] p-4">
                <div className="text-[11.5px] font-semibold uppercase tracking-wider text-[#22D3EE]">
                  {tr('Pillar 2 · Schema & TDK', '维度 2 · Schema 与元数据')}
                </div>
                <p className="mt-2 text-[13px] leading-relaxed text-[#B4CAD1]">
                  {tr(
                    'Verifies <title>, meta description (50–170 chars), canonical URL, OpenGraph cards, FAQPage, and standalone JSON-LD entities.',
                    '核验标题、摘要长度（50–170 字符）、Canonical 链接、OpenGraph 卡片与独立 JSON-LD 结构化实体。'
                  )}
                </p>
              </div>
              <div className="rounded-xl border border-[#172A42] bg-[#06101E] p-4">
                <div className="text-[11.5px] font-semibold uppercase tracking-wider text-[#38BDF8]">
                  {tr('Pillar 3 · SSR Citability', '维度 3 · 服务端可引用密度')}
                </div>
                <p className="mt-2 text-[13px] leading-relaxed text-[#B4CAD1]">
                  {tr(
                    'Parses clean SSR tokens rendered without client JavaScript, H1/H2 heading structure, comparison tables, and Q&A blocks.',
                    '无需执行前端 JS 直接解析 HTML 可见词数、H1/H2 结构层次、参数对照表与问答区块。'
                  )}
                </p>
              </div>
              <div className="rounded-xl border border-dashed border-[#2A4259] bg-[#060F1C] p-4">
                <div className="text-[11.5px] font-semibold uppercase tracking-wider text-[#FBBF24]">
                  {tr('Pillar 4 · Live AI Signal', '维度 4 · 实测抓取与引流')}
                </div>
                <p className="mt-2 text-[13px] leading-relaxed text-[#B4CAD1]">
                  {tr(
                    'Pairs edge crawler hits (/t/edge), ChatGPT/Perplexity referral UV, and release-tagged JS/resource error telemetry inside free workspaces.',
                    '关联边缘爬虫实测日志、AI 平台引流 UV 与按发布版本聚合的 JS 及资源加载报错监测。'
                  )}
                </p>
              </div>
            </div>
          )}

          {loading && !result && (
            <div className="mt-2 grid gap-3 rounded-lg border border-[#182C45] bg-[#050C17] p-5 sm:grid-cols-4">
              {['Fetching SSR HTML...', 'Probing /robots.txt...', 'Inspecting /llms.txt...', 'Parsing JSON-LD...'].map((step) => (
                <div key={step} className="animate-pulse rounded-md border border-[#14253B] bg-[#091526] p-3 font-mono text-[12px] text-[#8FB0BA]">
                  {step}
                </div>
              ))}
            </div>
          )}

          {result && (
            <div className="mt-6 space-y-6 border-t border-[#182C45] pt-6">
              {/* Top Score Strip */}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <div className="min-w-0 rounded-xl border border-[#10F5A0]/40 bg-[#071A1C] p-4 lg:col-span-1">
                  <div className="text-[11.5px] font-semibold uppercase tracking-wider text-[#10F5A0]">
                    {tr('GEO Readiness', '静态 GEO 就绪分')}
                  </div>
                  <div className="font-display tabular mt-1 flex items-baseline gap-1 text-[2.2rem] font-bold leading-none text-white">
                    {result.readiness_score}
                    <span className="text-[14px] font-normal text-[#94B6BA]">/100</span>
                  </div>
                  <div className="mt-2 font-mono text-[11px] text-[#9CB7C0]">
                    HTTP {result.http_status} · {result.word_count} {tr('SSR words', '可读词')}
                    {result.cached ? ' · cached' : ''}
                  </div>
                </div>

                <div className="min-w-0 rounded-xl border border-[#172A42] bg-[#06101E] p-4">
                  <div className="text-[11.5px] font-semibold uppercase tracking-wider text-[#8FB0BA]">
                    {tr('AI Crawler Access', 'AI 爬虫可达性')}
                  </div>
                  <div className="font-display tabular mt-1 text-[1.7rem] font-bold text-white">
                    {result.access_score}<span className="text-[13px] font-normal text-[#7E9BA6]">/25</span>
                  </div>
                  <div className="mt-2 font-mono text-[11px] text-[#9CB7C0]">
                    robots {result.metrics.robots_status || '—'} · llms {result.metrics.llms_status || '—'}
                  </div>
                </div>

                <div className="min-w-0 rounded-xl border border-[#172A42] bg-[#06101E] p-4">
                  <div className="text-[11.5px] font-semibold uppercase tracking-wider text-[#8FB0BA]">
                    {tr('Schema & Metadata', 'Schema 与元信息')}
                  </div>
                  <div className="font-display tabular mt-1 text-[1.7rem] font-bold text-white">
                    {result.schema_score}<span className="text-[13px] font-normal text-[#7E9BA6]">/25</span>
                  </div>
                  <div className="mt-2 truncate font-mono text-[11px] text-[#9CB7C0]">
                    {result.schema_types.length ? result.schema_types.join(', ') : tr('No JSON-LD found', '未检测到 JSON-LD')}
                  </div>
                </div>

                <div className="min-w-0 rounded-xl border border-[#172A42] bg-[#06101E] p-4">
                  <div className="text-[11.5px] font-semibold uppercase tracking-wider text-[#8FB0BA]">
                    {tr('SSR Citability', 'SSR 文本可引用度')}
                  </div>
                  <div className="font-display tabular mt-1 text-[1.7rem] font-bold text-white">
                    {result.citability_score}<span className="text-[13px] font-normal text-[#7E9BA6]">/25</span>
                  </div>
                  <div className="mt-2 font-mono text-[11px] text-[#9CB7C0]">
                    H1={result.metrics.h1_count} · H2={result.metrics.h2_count} · tbl={result.metrics.tables}
                  </div>
                </div>

                <div className="min-w-0 rounded-xl border border-dashed border-[#2A4259] bg-[#060F1C] p-4">
                  <div className="flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-[#FBBF24]">
                    <Lock className="h-3.5 w-3.5" />
                    {tr('Live AI Signal', '线上 AI 实测信号')}
                  </div>
                  <div className="mt-1.5 text-[12.5px] leading-snug text-[#B4CAD1]">
                    {tr(
                      'Connect 1-line JS & /t/edge in a free workspace to measure live OAI-SearchBot/ClaudeBot crawls.',
                      '接入 1 行 JS 即可追踪真实 ClaudeBot / OAI 抓取频次与 AI 引流收入。'
                    )}
                  </div>
                  <Link href="/app/sites/new" className="mt-2 inline-flex items-center gap-1 text-[12px] font-semibold text-[#10F5A0] hover:underline">
                    {tr('Unlock 4th pillar', '免费解锁第 4 维')} <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              </div>

              {/* Quick Conversion & Verification Actions */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#10F5A0]/25 bg-[#061820] px-4 py-3">
                <div className="min-w-0">
                  <div className="text-[12.5px] font-semibold text-white">
                    {tr('Monitor live AI crawler hits & embed your verified GEO badge', '持续监控真实 AI 爬虫抓取，并在官网/README 嵌入评分徽章')}
                  </div>
                  <div className="mt-0.5 text-[11.5px] text-[#9CB7C0]">
                    {tr('1-line cookieless script (<4KB) or verifiable footer badge', '一行无 Cookie 脚本（<4KB）或可实时验真的站外 GEO 徽章')}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {permalinkUrl && permalinkPath && !readOnlySnapshot && (
                    <>
                      <button
                        type="button"
                        data-testid="copy-geo-share-link"
                        onClick={copyShareLink}
                        className="btn-secondary px-3 py-1.5 text-[12px]"
                      >
                        {copiedShare ? <Check className="h-3.5 w-3.5 text-[#10F5A0]" /> : <Copy className="h-3.5 w-3.5 text-[#22D3EE]" />}
                        {copiedShare ? tr('Copied ✓', '已复制 ✓') : tr('Copy Share Link', '复制分享链接')}
                      </button>
                      <Link
                        href={permalinkPath}
                        data-testid="open-geo-permalink"
                        className="btn-secondary px-3 py-1.5 text-[12px]"
                      >
                        {tr('Open Permalink', '打开永久链接')}
                      </Link>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={copySdk}
                    className="btn-secondary px-3 py-1.5 text-[12px]"
                  >
                    {copiedSdk ? <Check className="h-3.5 w-3.5 text-[#10F5A0]" /> : <Copy className="h-3.5 w-3.5 text-[#10F5A0]" />}
                    {copiedSdk ? tr('Copied 1-Line JS ✓', '已复制 1 行脚本 ✓') : tr('Copy 1-Line JS', '复制 1 行监控脚本')}
                  </button>
                  <button
                    type="button"
                    onClick={() => copyBadge('html', badgeHtmlSnippet)}
                    className="btn-secondary px-3 py-1.5 text-[12px]"
                  >
                    {copiedBadge === 'html' ? <Check className="h-3.5 w-3.5 text-[#10F5A0]" /> : <ShieldCheck className="h-3.5 w-3.5 text-[#22D3EE]" />}
                    {copiedBadge === 'html' ? tr('Copied Badge HTML ✓', '已复制徽章代码 ✓') : tr('Copy GEO Badge', '复制 GEO 评分徽章')}
                  </button>
                  <Link
                    href="/app/sites/new"
                    onClick={() => trackPublicEvent('public_cta_clicked', { source: 'geo_audit_result', tier: 'free_signup' })}
                    className="btn-emerald px-3.5 py-1.5 text-[12px]"
                  >
                    {tr('Monitor Site Free ->', '免费追踪该站 ->')}
                  </Link>
                </div>
              </div>

              {/* Inline Verifiable GEO Badge Preview & 1-Click Copy (no tab jump) */}
              {badgeSvgUrl && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#172A42] bg-[#050C17] px-4 py-3">
                <div className="flex flex-wrap items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={badgeSvgUrl} alt="PrismUV GEO Readiness Score" width={216} height={24} className="shrink-0" />
                  <span className="text-[12px] text-[#9CB7C0]">
                    {tr('Live verifiable badge links back to this domain audit.', '可点击回链到本域名实时验真报告的站外徽章。')}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => copyBadge('html', badgeHtmlSnippet)}
                    className="btn-secondary px-2.5 py-1 text-[12px]"
                  >
                    {copiedBadge === 'html' ? <Check className="h-3.5 w-3.5 text-[#10F5A0]" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedBadge === 'html' ? tr('Copied HTML ✓', '已复制 HTML ✓') : tr('Copy HTML', '复制 HTML')}
                  </button>
                  <button
                    type="button"
                    onClick={() => copyBadge('md', badgeMdSnippet)}
                    className="btn-secondary px-2.5 py-1 text-[12px]"
                  >
                    {copiedBadge === 'md' ? <Check className="h-3.5 w-3.5 text-[#10F5A0]" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedBadge === 'md' ? tr('Copied MD ✓', '已复制 MD ✓') : tr('Copy Markdown', '复制 Markdown')}
                  </button>
                </div>
              </div>
              )}

              {/* Bot Permissions Strip */}
              <div className="rounded-lg border border-[#172A42] bg-[#06101E] p-4">
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-white">
                    <Bot className="h-4 w-4 text-[#22D3EE]" />
                    {tr('AI & Search Crawler robots.txt Access', 'robots.txt 对主流 AI 与搜索爬虫放行状态')}
                  </span>
                  <span className="font-mono text-[11.5px] text-[#8FB0BA]">{result.url}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {botList.map(([bot, status]) => {
                    const blocked = status === 'blocked';
                    return (
                      <span
                        key={bot}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[12px] ${
                          blocked
                            ? 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                            : 'border-emerald-400/30 bg-emerald-500/10 text-[#10F5A0]'
                        }`}
                      >
                        {blocked ? <XCircle className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                        {bot}: {status}
                      </span>
                    );
                  })}
                </div>
              </div>

              {/* GEO Authority Signals Strip */}
              <div className="rounded-lg border border-[#172A42] bg-[#06101E] p-4">
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[12.5px] font-semibold text-white">
                    {tr('GEO Authority Signals (llms.txt Budget · /press · Standalone JSON-LD · Edge Cache)', 'GEO 权威信号核验（llms.txt 体积 · /press · 独立 Schema · 边缘缓存）')}
                  </span>
                  <div className="flex flex-wrap gap-3 text-[12px]">
                    <Link href="/schema-checker" className="font-semibold text-[#10F5A0] hover:underline">
                      {tr('Inspect JSON-LD blocks ->', '深入检测 Schema ->')}
                    </Link>
                    <Link href="/guides/chatgpt-search-geo-playbook" className="font-semibold text-[#22D3EE] hover:underline">
                      {tr('Read GEO Playbook ->', '阅读 GEO 实战手册 ->')}
                    </Link>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 font-mono text-[11.5px]">
                  <span className={`rounded border px-2.5 py-1 ${(result.metrics.llms_bytes || result.metrics.llms_chars || 0) <= 8192 && result.metrics.llms_status === 200 ? 'border-emerald-400/30 bg-emerald-500/10 text-[#10F5A0]' : 'border-amber-400/30 bg-amber-500/10 text-[#FBBF24]'}`}>
                    llms.txt: {result.metrics.llms_bytes ?? result.metrics.llms_chars ?? 0} B / 8192 B
                  </span>
                  <span className={`rounded border px-2.5 py-1 ${result.metrics.llms_full_status === 200 ? 'border-emerald-400/30 bg-emerald-500/10 text-[#10F5A0]' : 'border-white/15 bg-white/5 text-[#9CB7C0]'}`}>
                    /llms-full.txt: HTTP {result.metrics.llms_full_status ?? '—'}
                  </span>
                  <span className={`rounded border px-2.5 py-1 ${result.metrics.press_status === 200 ? 'border-emerald-400/30 bg-emerald-500/10 text-[#10F5A0]' : 'border-white/15 bg-white/5 text-[#9CB7C0]'}`}>
                    /press: HTTP {result.metrics.press_status ?? '—'}
                  </span>
                  <span className={`rounded border px-2.5 py-1 ${(result.metrics.jsonld_array_blocks ?? 0) === 0 ? 'border-emerald-400/30 bg-emerald-500/10 text-[#10F5A0]' : 'border-rose-500/40 bg-rose-500/10 text-rose-300'}`}>
                    JSON-LD Array Wrap: {result.metrics.jsonld_array_blocks ?? 0}
                  </span>
                  <span className={`rounded border px-2.5 py-1 ${(result.metrics.cache_control || '').toLowerCase().includes('s-maxage') ? 'border-emerald-400/30 bg-emerald-500/10 text-[#10F5A0]' : 'border-white/15 bg-white/5 text-[#9CB7C0]'}`}>
                    Cache: {result.metrics.cache_control ? result.metrics.cache_control.slice(0, 34) : 'unset'}
                  </span>
                </div>
              </div>

              {/* Sub-tabs: Audit Checks vs llms.txt Generator */}
              <div>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#182C45] pb-3">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab('report')}
                      className={`rounded-md px-3.5 py-1.5 text-[13px] font-semibold ${
                        activeTab === 'report'
                          ? 'bg-[#10F5A0] text-[#031510]'
                          : 'border border-[#1A2D45] bg-[#0B1728] text-[#B4CAD1] hover:text-white'
                      }`}
                    >
                      {tr(`Diagnostic Checks (${result.checks.length})`, `逐项诊断明晰 (${result.checks.length})`)}
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('llms')}
                      className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-[13px] font-semibold ${
                        activeTab === 'llms'
                          ? 'bg-[#10F5A0] text-[#031510]'
                          : 'border border-[#1A2D45] bg-[#0B1728] text-[#B4CAD1] hover:text-white'
                      }`}
                    >
                      <FileCode2 className="h-3.5 w-3.5" />
                      {tr('llms.txt Generator', 'llms.txt 模板生成')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('badge')}
                      className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-[13px] font-semibold ${
                        activeTab === 'badge'
                          ? 'bg-[#22D3EE] text-[#031510]'
                          : 'border border-[#1A2D45] bg-[#0B1728] text-[#B4CAD1] hover:text-white'
                      }`}
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      {tr('Embed Badge', '嵌入评分徽章')}
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-3 text-[12.5px]">
                    <Link href="/schema-checker" className="font-semibold text-[#FBBF24] hover:underline">
                      {tr('Schema checker ->', 'Schema 检测器 ->')}
                    </Link>
                    <Link href="/llms-txt-generator" className="font-semibold text-[#10F5A0] hover:underline">
                      {tr('Full-site llms.txt generator ->', '生成整站版 llms.txt ->')}
                    </Link>
                    <Link href="/robots-txt-ai-checker" className="font-semibold text-[#22D3EE] hover:underline">
                      {tr('12-bot robots.txt checker ->', '12 大 AI 爬虫测试 ->')}
                    </Link>
                  </div>
                </div>

                {activeTab === 'report' && (
                  <div className="grid gap-5 lg:grid-cols-12">
                    <div className="space-y-2.5 lg:col-span-7">
                      {result.checks.map((c) => (
                        <div key={c.id} className="flex items-start gap-3 rounded-lg border border-[#16273E] bg-[#050C17] px-3.5 py-2.5">
                          {c.status === 'pass' ? (
                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#10F5A0]" />
                          ) : c.status === 'warn' ? (
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#FBBF24]" />
                          ) : (
                            <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                          )}
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[13px] font-semibold text-white">{c.label}</span>
                              <span className="rounded bg-white/5 px-1.5 py-0.5 font-mono text-[10.5px] uppercase text-[#8FB0BA]">
                                {c.category}
                              </span>
                            </div>
                            <p className="mt-0.5 break-words text-[12.5px] text-[#9CB7C0]">{c.detail}</p>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="space-y-3 lg:col-span-5">
                      <h3 className="text-[14px] font-bold text-white">
                        {tr('Prioritized Fixes', '优先修复清单')}
                      </h3>
                      {result.recommendations.length === 0 ? (
                        <div className="rounded-lg border border-emerald-400/30 bg-emerald-500/10 p-4 text-[13px] text-[#CFE0E5]">
                          {tr(
                            'All inspected static GEO checks passed. Add this domain to a free PrismUV workspace to audit up to 50 inner pages and track Google AI Overviews.',
                            '当前页面的静态 GEO 基础项已全部通过！建议免费创建站点继续批量体检 Sitemap 内页与 AI 引用表现。'
                          )}
                        </div>
                      ) : (
                        result.recommendations.map((rec) => (
                          <div key={rec.title} className="rounded-lg border border-[#1B334D] bg-[#071324] p-4">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-[11px] font-bold uppercase text-[#FBBF24]">{rec.priority}</span>
                              <span className="text-[11.5px] font-medium text-[#10F5A0]">{rec.impact}</span>
                            </div>
                            <div className="mt-1 text-[13.5px] font-semibold text-white">{rec.title}</div>
                            <p className="mt-1 text-[12.5px] text-[#9CB7C0]">{rec.action}</p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}

                {activeTab === 'llms' && (
                  <div className="space-y-3 rounded-lg border border-[#172A42] bg-[#050C17] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-[13px] text-[#CFE0E5]">
                        {result.metrics.llms_status === 200
                          ? tr(
                              `Live /llms.txt detected (HTTP 200, ${result.metrics.llms_chars} chars). Compare or enrich with this clean starter template:`,
                              `已检测到线上 /llms.txt（HTTP 200，${result.metrics.llms_chars} 字符），以下为你生成的标准化结构模板：`
                            )
                          : tr(
                              'No valid /llms.txt was detected at root. Save this starter file at /llms.txt so ChatGPT, Claude, and Perplexity discover your canonical docs:',
                              '目标网站根目录暂未检测到有效 /llms.txt，建议将下方自动提取的标准化文件发布至 /llms.txt：'
                            )}
                      </div>
                      <button type="button" onClick={copyDraft} className="btn-secondary shrink-0 px-3 py-1 text-[12px]">
                        {copiedLlms ? <Check className="h-3.5 w-3.5 text-[#10F5A0]" /> : <Copy className="h-3.5 w-3.5" />}
                        {copiedLlms ? tr('Copied ✓', '已复制 ✓') : tr('Copy llms.txt', '复制 llms.txt')}
                      </button>
                    </div>
                    <pre className="overflow-x-auto rounded-lg border border-white/10 bg-[#030710] p-4 font-mono text-[12.5px] leading-relaxed text-[#D8EAE7]">
                      {result.llms_txt_draft}
                    </pre>
                  </div>
                )}

                {activeTab === 'badge' && (
                  <div className="space-y-4 rounded-lg border border-[#172A42] bg-[#050C17] p-5">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <div className="text-[14px] font-bold text-white">
                          {tr('Live Verifiable GEO Readiness Badge', '可实时验真的站外 GEO 认证徽章')}
                        </div>
                        <p className="mt-1 text-[12.5px] text-[#9CB7C0]">
                          {tr(
                            'Embed this auto-cached SVG badge in your site footer or GitHub README to display your verified score.',
                            '将下方自动更新缓存的 SVG 徽章放进官网页脚或开源仓库 README，直观展示 AI 可见性评分。'
                          )}
                        </p>
                      </div>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {badgeSvgUrl && (
                        <img src={badgeSvgUrl} alt="PrismUV GEO Readiness Score" width={216} height={24} className="shrink-0" />
                      )}
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-[12px]">
                        <span className="font-mono font-semibold text-[#10F5A0]">HTML Footer Embed</span>
                        <button type="button" onClick={() => copyBadge('html', badgeHtmlSnippet)} className="btn-secondary px-2.5 py-1 text-[11.5px]">
                          {copiedBadge === 'html' ? <Check className="h-3.5 w-3.5 text-[#10F5A0]" /> : <Copy className="h-3.5 w-3.5" />}
                          {copiedBadge === 'html' ? tr('Copied ✓', '已复制 ✓') : tr('Copy HTML', '复制 HTML')}
                        </button>
                      </div>
                      <pre className="overflow-x-auto rounded-md border border-white/10 bg-[#030710] p-3 font-mono text-[12px] text-[#D8EAE7]">
                        {badgeHtmlSnippet}
                      </pre>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-[12px]">
                        <span className="font-mono font-semibold text-[#22D3EE]">GitHub Markdown Embed</span>
                        <button type="button" onClick={() => copyBadge('md', badgeMdSnippet)} className="btn-secondary px-2.5 py-1 text-[11.5px]">
                          {copiedBadge === 'md' ? <Check className="h-3.5 w-3.5 text-[#10F5A0]" /> : <Copy className="h-3.5 w-3.5" />}
                          {copiedBadge === 'md' ? tr('Copied ✓', '已复制 ✓') : tr('Copy Markdown', '复制 Markdown')}
                        </button>
                      </div>
                      <pre className="overflow-x-auto rounded-md border border-white/10 bg-[#030710] p-3 font-mono text-[12px] text-[#D8EAE7]">
                        {badgeMdSnippet}
                      </pre>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
          </div>
        </div>
      </section>

      {/* RUBRIC SPECIFICATION */}
      <section className="space-y-4">
        <h2 className="font-display text-[1.65rem] font-bold text-white">
          {tr('How the 100-Point GEO Checker Evaluates AI Search Readiness', '100 分 GEO 体检评分口径详解')}
        </h2>
        <p className="max-w-[72ch] text-[14.5px] text-[#9CB7C0]">
          {tr(
            'Large language models and Google AI Overviews retrieve pages differently from traditional client-side browsers. This GEO audit checks the exact 4 engineering layers — AI access, structured Schema, SSR citability density, and observed crawler telemetry — used across PrismUV.',
            '大模型联网检索（ChatGPT / Perplexity / Claude）与 Google AI Overviews 都严重依赖服务端直出 HTML 与清晰的实体标记。本 GEO 检测从“AI 放行、结构化元信息、SSR 可引用密度、真实抓取信号”四个维度打分。'
          )}
        </p>

        <div className="panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-[13.5px]">
              <thead className="border-b border-[#1A2D45] bg-[#0B1728] text-[12px] uppercase tracking-wider text-[#8FB0BA]">
                <tr>
                  <th className="px-4 py-3">{tr('GEO Pillar', '评估维度')}</th>
                  <th className="px-4 py-3">{tr('Exact Technical Signals Inspected', '实际探测的技术指标')}</th>
                  <th className="px-4 py-3 text-[#10F5A0]">{tr('Full-Score Criteria', '满分通过标准')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#14253B]">
                {rubricRows.map((row) => (
                  <tr key={row.pillar} className="align-top">
                    <td className="px-4 py-3.5 font-semibold text-white">{row.pillar}</td>
                    <td className="px-4 py-3.5 font-mono text-[12px] text-[#B4CAD1]">{row.checks}</td>
                    <td className="px-4 py-3.5 text-[#10F5A0]">{row.passRule}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* BEST GEO TOOLS COMPARISON */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-[1.65rem] font-bold text-white">
              {tr('Best GEO Tools & Workflow Comparison: Free Single-Page Check vs. Full PrismUV Observatory', '主流 GEO 工具方案对比：免费单页体检 vs. 全站可观测闭环')}
            </h2>
            <p className="mt-1.5 max-w-[72ch] text-[14.5px] text-[#9CB7C0]">
              {tr(
                'When evaluating the best GEO tools for SaaS or content sites, static HTML checkers only catch surface tags. Pairing this free GEO audit tool and llms.txt generator with edge crawler telemetry closes the loop from indexing to verified revenue.',
                '选型对比主流 GEO 优化工具时，单看静态网页得分只能发现表面元信息问题；只有将全站 Sitemap 体检、边缘 AI 爬虫日志与真实 AI 回答引用追踪连在一起，才能看到投入是否带来转化。'
              )}
            </p>
          </div>
          <Link href="/ai-visibility" className="inline-flex min-h-[28px] items-center text-[13px] font-semibold text-[#22D3EE] hover:underline">
            {tr('Explore Google AIO & ChatGPT Citation Tracking ->', '查看 Google AIO 与 ChatGPT 引用追踪 ->')}
          </Link>
        </div>

        <div className="panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-[13.5px]">
              <thead className="border-b border-[#1A2D45] bg-[#0B1728] text-[12px] uppercase tracking-wider text-[#8FB0BA]">
                <tr>
                  <th className="px-4 py-3">{tr('GEO Workflow Capability', 'GEO 核心工作流能力')}</th>
                  <th className="px-4 py-3 text-[#22D3EE]">{tr('Free Live GEO Checker', '本页免费实时体检')}</th>
                  <th className="px-4 py-3 font-bold text-[#10F5A0]">{tr('PrismUV Workspace ($0+)', 'PrismUV 完整工作区')}</th>
                  <th className="px-4 py-3">{tr('Traditional SEO Audits', '传统 SEO 巡检工具')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#14253B]">
                {comparisonRows.map((row) => (
                  <tr key={row.cap} className="align-top">
                    <td className="px-4 py-3.5 font-semibold text-white">{row.cap}</td>
                    <td className="px-4 py-3.5 text-[#CFE0E5]">{row.freeTool}</td>
                    <td className="px-4 py-3.5 font-medium text-[#10F5A0]">{row.workspace}</td>
                    <td className="px-4 py-3.5 text-[#9CB7C0]">{row.legacySeo}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {deepGuideSlot}

      {faqs.length > 0 && (
        <PublicFaqSection
          heading={tr('GEO Audit & llms.txt FAQ', 'GEO 体检与 llms.txt 常见问题')}
          faqs={faqs}
        />
      )}

      {/* CONVERSION BAND */}
      <section className="panel border-t-2 border-t-[#10F5A0] flex flex-wrap items-center justify-between gap-5 p-6">
        <div className="space-y-1.5">
          <h2 className="font-display text-[1.35rem] font-bold text-white">
            {tr('Audit Your Entire Sitemap & Track Live AI Citations Free', '免费开通工作区：一次批检 50 个 Sitemap 页面 + 跟踪 AI 引用')}
          </h2>
          <p className="max-w-[64ch] text-[14px] text-[#9CB7C0]">
            {tr(
              'Create a free workspace (3 sites, 100K events/mo, 5 Google AI Overview checks/mo, full Sitemap GEO batch scanner, and llms-full.txt generator) — or deploy self-hosted with Docker.',
              '免费版支持 3 个站点、每月 10 万事件、5 次 Google AIO 引用监测及全站 /sitemap.xml 批量 GEO 体检，也支持 Docker 免费私有化自部署。'
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            href="/app/sites/new"
            onClick={() => trackPublicEvent('public_cta_clicked', { source: 'geo_audit_bottom', tier: 'free' })}
            className="btn-emerald"
          >
            {tr('Start Free Workspace', '免费创建工作区')}
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link href="/docs" className="btn-secondary">
            {tr('Inspect 36 MCP Tools', '查看 36 项 MCP 工具')}
          </Link>
        </div>
      </section>
    </PublicDarkShell>
  );
}
