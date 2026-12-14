'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  Search,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useI18n } from '@/components/I18nProvider';
import {
  PublicDarkShell,
  PublicFaqSection,
  trackPublicEvent,
  type PublicFaqItem,
} from '@/components/PublicDarkShell';

interface AdsenseCheckItem {
  id: string;
  pillar: 'ads_txt' | 'crawler_access' | 'ivt_protection' | string;
  status: 'pass' | 'warn' | 'fail' | string;
  title: string;
  detail: string;
}

interface AdsenseCrawlerItem {
  bot: string;
  purpose: string;
  robots_allowed: boolean;
  robots_state?: 'allowed' | 'blocked' | 'unverified' | string;
}

interface AdsenseAuditResponse {
  url: string;
  origin: string;
  readiness_score: number;
  cached?: boolean;
  pillar_scores: {
    ads_txt: number;
    crawler_access: number;
    ivt_protection: number;
  };
  ads_txt: {
    found: boolean;
    status_code: number;
    is_html_fallback: boolean;
    valid_lines: number;
    google_pub_ids: string[];
    has_google_cert_id: boolean;
  };
  mediapartners_probe: {
    status_code: number;
    cf_challenged: boolean;
    accessible: boolean;
  };
  html_signals: {
    status_code: number;
    behind_cloudflare: boolean;
    has_adsense_script: boolean;
    adsense_pub_ids: string[];
    pub_mismatch: boolean;
    prismuv_installed: boolean;
    adguard_configured: boolean;
  };
  crawlers: AdsenseCrawlerItem[];
  checks: AdsenseCheckItem[];
  snippets: {
    ads_txt: string;
    robots_txt: string;
    cf_waf_skip_expression: string;
    prismuv_adguard: string;
  };
}

export function AdsenseIvtCheckerClient({ faqs }: { faqs: PublicFaqItem[] }) {
  const { tr } = useI18n();
  const [urlInput, setUrlInput] = useState('https://prismuv.com');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<AdsenseAuditResponse | null>(null);
  const [copiedKey, setCopiedKey] = useState('');

  const runProbe = async (overrideUrl?: string, isSample = false) => {
    const target = (overrideUrl ?? urlInput).trim();
    if (!target) {
      setError(tr('Enter a public domain or https:// URL first.', '请先输入公开网站域名或完整 URL。'));
      return;
    }
    if (overrideUrl) setUrlInput(overrideUrl);
    setLoading(true);
    setError('');
    try {
      const resp = await fetch('/v1/public/adsense-ivt-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: target }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(data.detail || `Diagnostic failed (HTTP ${resp.status})`);
      }
      setResult(data as AdsenseAuditResponse);
      trackPublicEvent('adsense_ivt_check_run', {
        score: (data as AdsenseAuditResponse).readiness_score,
        behind_cf: (data as AdsenseAuditResponse).html_signals?.behind_cloudflare,
        is_sample: isSample,
      });
      trackPublicEvent('tool_run_success', {
        tool: 'adsense-ivt-checker',
        score: (data as AdsenseAuditResponse).readiness_score,
        is_sample: isSample,
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : tr('Diagnostic failed', '诊断失败'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    try {
      const rawParam = new URLSearchParams(window.location.search).get('url')?.trim();
      if (rawParam) {
        setUrlInput(rawParam);
        void runProbe(rawParam);
      }
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const copyText = (key: string, val: string) => {
    navigator.clipboard?.writeText(val);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 1800);
  };

  return (
    <PublicDarkShell activePath="/adsense-ivt-checker" ctaSource="adsense_checker">
      {/* Compact Tool Hero */}
      <section className="rounded-2xl border border-[#17304D] bg-[#081224] p-5 sm:p-8">
        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-[12px] font-semibold text-[#10F5A0]">
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>{tr('Free AdSense Policy, ads.txt & WAF Diagnostic · Zero Signup', '免费 AdSense 合规、ads.txt 与防无效点击诊断 · 免登录')}</span>
        </div>

        <h1 className="font-display mt-3 text-[clamp(1.75rem,3.3vw,2.65rem)] font-bold leading-tight text-white">
          {tr(
            'Free AdSense IVT, ads.txt & Mediapartners-Google Checker',
            'AdSense 广告合规、ads.txt 与无效流量（IVT）免费诊断'
          )}
        </h1>
        <p className="mt-2.5 max-w-3xl text-[14.5px] leading-relaxed text-[#A9C3CA]">
          {tr(
            'Verify whether Cloudflare or robots.txt silently blocks Mediapartners-Google, cross-check your /ads.txt pub ID against page HTML, and detect missing pre-bid IVT shields in 3 seconds.',
            '一键实测 Mediapartners-Google 是否被 Cloudflare WAF 或 robots.txt 拦截、核对首页 ca-pub 与 /ads.txt 是否一致，并诊断 AdSense 加载前是否存在机房刷量缺口。'
          )}
        </p>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runProbe();
          }}
          className="mt-6 flex flex-col gap-3 sm:flex-row"
        >
          <input
            type="text"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            aria-label={tr('Website URL to diagnose for AdSense readiness', '输入待诊断的网站 URL')}
            placeholder="https://yoursite.com"
            className="min-h-[46px] flex-1 rounded-xl border border-[#1E3B5A] bg-[#040914] px-4 py-2.5 font-mono text-[14px] text-white outline-none focus:border-[#10F5A0]"
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#10F5A0] px-6 py-2.5 text-[14px] font-bold text-[#031510] hover:opacity-90 disabled:opacity-60"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            <span>{loading ? tr('Checking...', '正在探测...') : tr('Check AdSense & IVT', '开始诊断')}</span>
          </button>
        </form>

        <div className="mt-3 flex flex-wrap items-center gap-2 text-[12px] text-[#8FB0BA]">
          <span>{tr('Try sample:', '快速试测：')}</span>
          {(['https://prismuv.com', 'https://wordpress.org', 'https://cloudflare.com'] as const).map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => void runProbe(ex, true)}
              className="min-h-[28px] rounded-md border border-white/10 bg-white/5 px-2.5 py-1 font-mono text-[11.5px] text-[#C8DDE0] hover:border-[#10F5A0]/50 hover:text-white"
            >
              {ex.replace('https://', '')}
            </button>
          ))}
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-[13px] text-rose-200">
            {error}
          </div>
        )}
      </section>

      {/* Diagnostic Results */}
      {result && (
        <section className="min-w-0 space-y-6">
          {/* Score & 3-Pillar Cards */}
          <div className="grid gap-4 lg:grid-cols-12">
            <div className="flex min-w-0 flex-col justify-between rounded-2xl border border-[#17304D] bg-[#081224] p-5 lg:col-span-4">
              <div>
                <div className="text-[12px] font-semibold uppercase tracking-wider text-[#8FB0BA]">
                  {tr('AdSense & IVT Readiness', 'AdSense 健康与防护总分')}
                </div>
                <div className="font-display tabular mt-2 flex items-baseline gap-1.5">
                  <span
                    className={`text-[3rem] font-bold leading-none ${
                      result.readiness_score >= 80
                        ? 'text-[#10F5A0]'
                        : result.readiness_score >= 55
                        ? 'text-amber-300'
                        : 'text-[#FB7185]'
                    }`}
                  >
                    {result.readiness_score}
                  </span>
                  <span className="text-[1.1rem] text-[#8FB0BA]">/ 100</span>
                </div>
                <div className="mt-2 truncate font-mono text-[12px] text-[#C8DDE0]">{result.url}</div>
              </div>
              <div className="mt-4 flex flex-wrap gap-2 text-[11.5px] font-mono">
                <span className="rounded bg-white/5 px-2 py-1 text-[#C8DDE0]">
                  Cloudflare Proxy: {result.html_signals.behind_cloudflare ? 'Yes' : 'No'}
                </span>
                <span
                  className={`rounded px-2 py-1 ${
                    result.mediapartners_probe.accessible
                      ? 'bg-emerald-500/15 text-[#10F5A0]'
                      : 'bg-rose-500/20 text-rose-300'
                  }`}
                >
                  Mediapartners: HTTP {result.mediapartners_probe.status_code || '0'}
                </span>
              </div>
            </div>

            <div className="grid min-w-0 gap-4 sm:grid-cols-3 lg:col-span-8">
              {[
                {
                  lbl: tr('ads.txt Integrity', 'ads.txt 合规完整度'),
                  val: result.pillar_scores.ads_txt,
                  max: 35,
                  sub: result.ads_txt.google_pub_ids[0] || tr('Not detected', '未检测到 pub-ID'),
                },
                {
                  lbl: tr('Mediapartners & WAF', 'AdSense 爬虫放行'),
                  val: result.pillar_scores.crawler_access,
                  max: 35,
                  sub: result.mediapartners_probe.cf_challenged
                    ? tr('CF Challenge Blocked', '命中 Cloudflare 验证')
                    : tr('Live Probe Status', `实测 HTTP ${result.mediapartners_probe.status_code}`),
                },
                {
                  lbl: tr('Pre-Bid IVT Shield', '前置刷量拦截就绪度'),
                  val: result.pillar_scores.ivt_protection,
                  max: 30,
                  sub: result.html_signals.prismuv_installed
                    ? tr('PrismUV Active', '已装 PrismUV 护盾')
                    : tr('Unprotected Edge', '缺少事前拦截脚本'),
                },
              ].map((p) => (
                <div key={p.lbl} className="min-w-0 rounded-2xl border border-[#17304D] bg-[#081224] p-5">
                  <div className="text-[12px] text-[#8FB0BA]">{p.lbl}</div>
                  <div className="font-display tabular mt-2 text-[1.75rem] font-bold text-white">
                    {p.val} <span className="text-[13px] font-normal text-[#8FB0BA]">/ {p.max}</span>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#0F2138]">
                    <div
                      className="h-full rounded-full bg-[#10F5A0]"
                      style={{ width: `${Math.min(100, Math.round((p.val / p.max) * 100))}%` }}
                    />
                  </div>
                  <div className="mt-2 truncate font-mono text-[11.5px] text-[#A9C3CA]">{p.sub}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Checks & Crawler Table */}
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="min-w-0 space-y-3 rounded-2xl border border-[#17304D] bg-[#081224] p-5 lg:col-span-7">
              <h2 className="font-display text-[1.15rem] font-bold text-white">
                {tr('Actionable Policy & Security Checks', '逐项检测结论与整改建议')}
              </h2>
              <div className="space-y-2.5">
                {result.checks.map((chk) => (
                  <div
                    key={chk.id}
                    className="flex items-start gap-3 rounded-xl border border-[#14253B] bg-[#060E1C] p-3.5"
                  >
                    {chk.status === 'pass' ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#10F5A0]" />
                    ) : chk.status === 'warn' ? (
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                    ) : (
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#FB7185]" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-[13.5px] font-semibold text-white">{chk.title}</div>
                      <p className="mt-0.5 break-words text-[12.5px] leading-relaxed text-[#A9C3CA]">{chk.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="min-w-0 rounded-2xl border border-[#17304D] bg-[#081224] p-5 lg:col-span-5">
              <h2 className="font-display text-[1.15rem] font-bold text-white">
                {tr('robots.txt Crawler Access Matrix', 'robots.txt 广告与 AI 爬虫矩阵')}
              </h2>
              <div className="mt-3 divide-y divide-[#14253B] text-[12.5px]">
                {result.crawlers.map((c) => (
                  <div key={c.bot} className="flex items-center justify-between gap-2 py-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="font-mono font-semibold text-white">{c.bot}</div>
                      <div className="break-words text-[11.5px] text-[#8FB0BA]">{c.purpose}</div>
                    </div>
                    <span
                      className={`shrink-0 rounded px-2 py-0.5 font-mono text-[11px] font-bold ${
                        c.robots_allowed
                          ? 'bg-emerald-500/15 text-[#10F5A0]'
                          : c.robots_state === 'unverified'
                          ? 'bg-amber-500/15 text-amber-300'
                          : 'bg-rose-500/20 text-[#FB7185]'
                      }`}
                    >
                      {c.robots_allowed
                        ? tr('Allowed', '放行')
                        : c.robots_state === 'unverified'
                        ? tr('Unverified', '未连通')
                        : tr('Blocked', '拦截')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Ready-to-Copy Fix Snippets */}
          <div className="min-w-0 space-y-4 rounded-2xl border border-[#17304D] bg-[#081224] p-5">
            <h2 className="font-display text-[1.15rem] font-bold text-white">
              {tr('Copy-Ready Fixes for Cloudflare, ads.txt & Pre-Bid Shielding', '一键复制修复配置（ads.txt / Cloudflare WAF / Fail-Open 护盾）')}
            </h2>
            <div className="grid gap-4 md:grid-cols-2">
              {(
                [
                  ['ads_txt', tr('1. Standard /ads.txt Line', '1. 标准 /ads.txt 行'), result.snippets.ads_txt],
                  [
                    'cf_waf',
                    tr('2. Cloudflare WAF Skip Rule (Mediapartners)', '2. Cloudflare WAF 放行规则（防误杀 AdSense 爬虫）'),
                    result.snippets.cf_waf_skip_expression,
                  ],
                  [
                    'robots',
                    tr('3. Safe robots.txt Directives', '3. 推荐 robots.txt 放行片段'),
                    result.snippets.robots_txt,
                  ],
                  [
                    'adguard',
                    tr('4. PrismUV 300ms Fail-Open AdGuard JS', '4. PrismUV 300ms 超时即放行护盾'),
                    result.snippets.prismuv_adguard,
                  ],
                ] as const
              ).map(([key, title, code]) => (
                <div key={key} className="min-w-0 space-y-2 rounded-xl border border-[#14253B] bg-[#050B16] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12.5px] font-semibold text-white">{title}</span>
                    <button
                      type="button"
                      onClick={() => copyText(key, code)}
                      className="inline-flex min-h-[30px] items-center gap-1 rounded border border-white/15 bg-white/5 px-2.5 text-[11.5px] font-semibold text-[#C8DDE0] hover:bg-white/10"
                    >
                      {copiedKey === key ? <Check className="h-3.5 w-3.5 text-[#10F5A0]" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copiedKey === key ? tr('Copied', '已复制') : tr('Copy', '复制')}</span>
                    </button>
                  </div>
                  <pre
                    tabIndex={0}
                    className="max-w-full overflow-x-auto whitespace-pre-wrap break-words rounded-lg bg-black/40 p-2.5 font-mono text-[11.5px] text-[#10F5A0]"
                  >
                    {code}
                  </pre>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* WordPress Publisher Pain Callout + Migration CTA */}
      <section className="rounded-2xl border border-[#17304D] bg-gradient-to-br from-[#081529] to-[#061A20] p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-3xl space-y-2">
            <div className="inline-flex items-center gap-1.5 font-mono text-[12px] font-bold text-[#38BDF8]">
              <ShieldAlert className="h-4 w-4" />
              <span>{tr('WordPress AdSense Publisher Alert', 'WordPress 站长专属避坑提示')}</span>
            </div>
            <h2 className="font-display text-[1.3rem] font-bold text-white">
              {tr(
                'Running Legacy PHP Ad-Click Plugins Behind Cloudflare?',
                '还在 Cloudflare 代理下使用传统 PHP 防恶意点击插件？'
              )}
            </h2>
            <p className="text-[13.5px] leading-relaxed text-[#B4CAD1]">
              {tr(
                'Legacy WordPress IVT plugins often read REMOTE_ADDR (banning Cloudflare shared proxy IPs and hiding ads from 100% of real users) or exhaust free 150 req/min IP lookups with 503 crashes. Switch to the official PrismUV WordPress plugin for Cloudflare-safe IP resolution, Mediapartners-Google allowlisting, and 300ms Fail-Open protection.',
                '许多老牌 WP 防点插件在开启 Cloudflare CDN 后会把代理 IP 误判成同一访客而全站隐藏广告，或因同步调免费 IP 接口配额耗尽把站点拖崩至 503。改用 PrismUV 官方 WordPress 插件即可零崩溃解决上述隐患并显式保护 Mediapartners-Google。'
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/integrations/wordpress"
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#10F5A0] px-5 py-2.5 text-[13.5px] font-bold text-[#031510] hover:opacity-90"
            >
              <span>{tr('Download WordPress Plugin', '下载官方 WordPress 插件')}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/demo?tab=adguard"
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/20 bg-white/5 px-4 py-2.5 text-[13.5px] font-semibold text-white hover:bg-white/10"
            >
              <span>{tr('Try AdGuard Simulator', '试用拦截模拟器')}</span>
            </Link>
          </div>
        </div>
      </section>

      <PublicFaqSection
        heading={tr('AdSense IVT, ads.txt & Cloudflare FAQ', 'AdSense 防无效点击与配置常见问题')}
        faqs={faqs}
      />
    </PublicDarkShell>
  );
}
