'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Bot,
  Check,
  ChevronDown,
  Copy,
  Globe2,
  Languages,
  LogOut,
  Menu,
  Radar,
  ShieldCheck,
  Sparkles,
  Terminal,
  X,
  Zap,
} from 'lucide-react';
import { PrismMark } from '@/components/PrismMark';
import { PrismaticAuroraBackdrop } from '@/components/PrismaticAuroraBackdrop';
import { OpticalBeamCanvas } from '@/components/OpticalBeamCanvas';
import { DualTrackPrismChart } from '@/components/DualTrackPrismChart';
import { LiveWorldPulseMap } from '@/components/LiveWorldPulseMap';
import { AnimatedNumber } from '@/components/AnimatedNumber';
import { useI18n } from '@/components/I18nProvider';
import { buildFrameworkSnippet, buildSingleJsLine, type FrameworkTab } from '@/lib/snippets';
import type { DemoPayload, GeoCountryRow, UserProfile } from '@/lib/types';

export interface FaqItem {
  qEn: string;
  qZh: string;
  aEn: string;
  aZh: string;
}

const FALLBACK_GEO: GeoCountryRow[] = [
  { country: 'US', clean_uv: 2840, raw_pv: 4910, bot_pv: 1120, edge_crawls: 312 },
  { country: 'JP', clean_uv: 1140, raw_pv: 1560, bot_pv: 185, edge_crawls: 64 },
  { country: 'GB', clean_uv: 890, raw_pv: 1210, bot_pv: 140, edge_crawls: 58 },
  { country: 'DE', clean_uv: 760, raw_pv: 1180, bot_pv: 260, edge_crawls: 42 },
  { country: 'SG', clean_uv: 540, raw_pv: 790, bot_pv: 110, edge_crawls: 38 },
  { country: 'CA', clean_uv: 480, raw_pv: 640, bot_pv: 74, edge_crawls: 26 },
  { country: 'FR', clean_uv: 390, raw_pv: 520, bot_pv: 68, edge_crawls: 19 },
  { country: 'AU', clean_uv: 310, raw_pv: 410, bot_pv: 42, edge_crawls: 14 },
];

export function LandingClient({ faqItems }: { faqItems: FaqItem[] }) {
  const { lang, toggleLang, tr } = useI18n();
  const [demo, setDemo] = useState<DemoPayload | null>(null);
  const [prismSplit, setPrismSplit] = useState(true);
  const [persona, setPersona] = useState<'adsense' | 'saas' | 'geo'>('adsense');
  const [fwTab, setFwTab] = useState<FrameworkTab>('html');
  const [origin, setOrigin] = useState('https://prismuv.com');
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [copiedKey, setCopiedKey] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    try {
      setOrigin(window.location.origin);
    } catch {}
    fetch('/v1/public/demo')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: DemoPayload | null) => {
        if (d) setDemo(d);
      })
      .catch(() => {});
    fetch('/auth/session', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((res: { authenticated?: boolean; user?: UserProfile | null } | null) => {
        if (res?.authenticated && res.user) {
          setCurrentUser(res.user);
        }
      })
      .catch(() => {});
  }, []);

  const handleSignOut = async () => {
    try {
      await fetch('/auth/logout', { method: 'POST', credentials: 'include' });
    } catch {}
    setCurrentUser(null);
  };

  const emitSelfEvent = (eventName: string, props?: Record<string, unknown>) => {
    try {
      (window as unknown as { pvuv?: (...a: unknown[]) => void }).pvuv?.('event', eventName, props || {});
    } catch {}
  };

  const copyText = (key: string, value: string) => {
    navigator.clipboard?.writeText(value);
    setCopiedKey(key);
    emitSelfEvent('copy_1line_js', { surface: key });
    setTimeout(() => setCopiedKey(''), 1800);
  };

  const singleLine = buildSingleJsLine({ siteId: 'your-site', origin });
  const snippet = buildFrameworkSnippet(fwTab, {
    siteId: 'your-site',
    origin,
    adguardMode: 'shadow',
    releaseTag: 'v3.2.0',
  });

  const comparisonRows = [
    {
      label: tr('1-Line Single JS Install (/s/{site}/prismuv.js)', '单文件一行 JS 极速接入'),
      prism: tr('Built-in (3.9 KB gzip, auto-config)', '原生内置（3.9 KB gzip，零配置）'),
      ga4: tr('Complex container + tag setup', '需配置复杂 GTM / gtag'),
      lite: tr('Manual data-domain + script path', '需手填域名与多参数属性'),
    },
    {
      label: tr('3-Layer Bot & Datacenter ASN Separation', '三层风控与机房 ASN 真假分离'),
      prism: tr('Clean / Crawler / Suspect / Bot spectrum', '四维光谱独立隔离（非简单过滤列表）'),
      ga4: tr('Opaque partial filter, mixes headless scrapers', '黑盒弱过滤，大量无头脚本污染指标'),
      lite: tr('Basic UA filter only', '仅靠基础 User-Agent 黑名单'),
    },
    {
      label: tr('Fail-Open AdGuard (<300ms AdSense Shield)', 'Fail-Open AdSense 防护护盾'),
      prism: tr('Shadow / Loose / Balanced / Strict simulator', '支持沙盒反事实模拟与毫秒放行'),
      ga4: tr('Not supported', '不支持'),
      lite: tr('Not supported', '不支持'),
    },
    {
      label: tr('GEO AI Radar, SERP & Growth Copilot', 'GEO AI 雷达 · 搜索词库 · 增长副驾'),
      prism: tr('Edge AI crawls + Sitemap Batch GEO + Google AI Overview & ChatGPT Web citations + llms-full.txt', '边缘 AI 抓取 + 全站 Sitemap GEO + Google AIO / ChatGPT 引用监测 + llms-full.txt'),
      ga4: tr('Session referrer only, zero edge crawls or AI audits', '仅记录极少数引荐来源，无边缘爬虫监控或 GEO 体检'),
      lite: tr('Referral list only', '仅浅层来源展示'),
    },
    {
      label: tr('Verified Payment Revenue & RPV (Creem / Stripe)', '真实支付营收归因与 RPV (Creem / Stripe)'),
      prism: tr('Webhook-verified net USD (refunds deducted) + RPV by source & AI engine', '签名回调真实入账（自动扣退款）+ 按渠道/ChatGPT 核算每访客收入 RPV'),
      ga4: tr('Client JS purchase events easily blocked/spoofed', '纯前端事件上报，易被拦截且无法同步退款'),
      lite: tr('Manual event value only, no refund sync', '仅手工传参估算，无支付网关校验'),
    },
    {
      label: tr('AI Agent Ecosystem (MCP + SKILL.md + /llms.txt)', '面向 AI 编程助手的开放体系'),
      prism: tr('36 GEO/analytics/Copilot MCP tools + SKILL.md + work-order fixes', '内置 36 项监测/GEO/Copilot MCP 工具 + SKILL.md + 自动修单'),
      ga4: tr('Heavy OAuth + complex Data API', '鉴权极重，AI 极难自配'),
      lite: tr('Stats API/MCP without AdGuard or GEO Copilot', '提供基础统计 API/MCP，缺少广告风控与 GEO 修单闭环'),
    },
  ];

  return (
    <div data-theme="darkroom" className="relative min-h-screen bg-[#050914] text-[var(--ink-primary)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-[var(--chamber-bg)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        {tr('Skip to main content', '跳到主要内容')}
      </a>

      {/* Clean Borderless Sticky Topbar Pinned at y = 0 */}
      <div className="sticky top-0 z-30 border-b border-white/10 bg-[#050914]/85 backdrop-blur-xl">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <header className="flex h-[60px] flex-nowrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-3 xl:gap-5">
              <Link href="/" className="inline-flex min-h-[36px] shrink-0 items-center hover:opacity-90">
                <PrismMark size={22} variant="dark" />
              </Link>
              <nav aria-label={tr('Primary navigation', '主导航')} className="hidden min-w-0 items-center gap-1 text-[13px] font-medium text-[var(--chamber-muted)] lg:flex xl:gap-2">
                <Link href="/demo" className="inline-flex min-h-[36px] shrink-0 whitespace-nowrap items-center px-1.5 xl:px-2 transition-colors hover:text-white">
                  {tr('Live Demo', '在线演示')}
                </Link>
                <Link href="/geo-audit" className="inline-flex min-h-[36px] shrink-0 whitespace-nowrap items-center px-1.5 xl:px-2 transition-colors hover:text-white">
                  {tr('GEO Audit', 'GEO 体检')}
                </Link>
                <Link href="/ai-visibility" className="inline-flex min-h-[36px] shrink-0 whitespace-nowrap items-center px-1.5 xl:px-2 transition-colors hover:text-white">
                  {tr('AI Visibility', 'AI 可见性')}
                </Link>
                <Link href="/adguard" className="hidden xl:inline-flex min-h-[36px] shrink-0 whitespace-nowrap items-center px-1.5 xl:px-2 transition-colors hover:text-white">
                  AdGuard
                </Link>
                <Link href="/vs/plausible" className="hidden xl:inline-flex min-h-[36px] shrink-0 whitespace-nowrap items-center px-1.5 xl:px-2 transition-colors hover:text-white">
                  {tr('vs Plausible', '竞品对比')}
                </Link>
                <a href="#pricing" className="inline-flex min-h-[36px] shrink-0 whitespace-nowrap items-center px-1.5 xl:px-2 transition-colors hover:text-white">
                  {tr('Pricing', '价格')}
                </a>
                <Link href="/docs" className="inline-flex min-h-[36px] shrink-0 whitespace-nowrap items-center px-1.5 xl:px-2 transition-colors hover:text-white">
                  {tr('Docs', '文档')}
                </Link>
              </nav>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={toggleLang}
                aria-label="Toggle language"
                className="hidden sm:inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-white/15 bg-white/5 px-2.5 sm:px-3 py-1 text-[12px] font-medium text-[var(--chamber-ink)] hover:bg-white/10"
              >
                <Languages className="h-3.5 w-3.5 text-[var(--chamber-emerald)]" />
                <span>{lang === 'en' ? '中文' : 'EN'}</span>
              </button>
              <div className="hidden min-w-[104px] items-center justify-end gap-1.5 sm:flex">
                {currentUser ? (
                  <>
                    <Link
                      href="/app"
                      title={currentUser.name || currentUser.email}
                      className="inline-flex min-h-[36px] shrink-0 items-center gap-2 rounded-full border border-emerald-400/25 bg-white/5 p-1 text-[12px] font-medium text-[var(--chamber-ink)] hover:bg-white/10 xl:pl-1.5 xl:pr-3"
                    >
                      {currentUser.avatar_url ? (
                        <img
                          src={currentUser.avatar_url}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="h-6 w-6 shrink-0 rounded-full object-cover"
                        />
                      ) : (
                        <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-[11px] font-bold text-[#10F5A0]">
                          {(currentUser.name || currentUser.email || 'U').slice(0, 1).toUpperCase()}
                        </span>
                      )}
                      <span className="hidden max-w-[80px] truncate xl:inline">{currentUser.name || currentUser.email}</span>
                    </Link>
                    <button
                      type="button"
                      onClick={handleSignOut}
                      aria-label={tr('Sign out', '退出登录')}
                      title={tr('Sign out', '退出登录')}
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 text-[var(--chamber-muted)] hover:bg-white/10 hover:text-white"
                    >
                      <LogOut className="h-4 w-4" />
                    </button>
                  </>
                ) : (
                  <Link
                    href="/login"
                    className="inline-flex min-h-[36px] shrink-0 whitespace-nowrap items-center rounded-full border border-white/15 bg-white/5 px-3.5 py-1 text-[12px] font-medium text-[var(--chamber-ink)] hover:bg-white/10"
                  >
                    {tr('Sign In', '登录')}
                  </Link>
                )}
              </div>
              <Link
                href="/app"
                className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-gradient-to-r from-[#10F5A0] via-[#22D3EE] to-[#3B82F6] px-3 sm:px-4 py-1.5 text-[12px] font-bold text-[#041512] shadow-[0_8px_20px_rgba(2,8,20,0.45)] ring-1 ring-white/25 transition-transform hover:-translate-y-0.5"
              >
                {tr('Observatory', '控制台')}
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                aria-expanded={mobileMenuOpen}
                aria-label={tr('Open navigation menu', '打开站点导航')}
                className="inline-flex min-h-[36px] shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 px-2.5 text-[var(--chamber-ink)] hover:bg-white/10 lg:hidden"
              >
                {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
              </button>
            </div>
          </header>

          {mobileMenuOpen && (
            <nav
              aria-label={tr('Mobile navigation', '移动端导航')}
              className="mt-2 grid grid-cols-2 gap-1.5 rounded-2xl border border-white/15 bg-[#071120]/95 p-3 text-[13px] font-medium text-[#CFE0E5] shadow-2xl backdrop-blur-xl lg:hidden"
            >
              <a
                href="#pricing"
                onClick={() => setMobileMenuOpen(false)}
                className="inline-flex min-h-[40px] items-center rounded-lg px-3 py-2 hover:bg-white/10 hover:text-white"
              >
                {tr('Pricing ($0 / $19)', '价格方案 ($0 / $19)')}
              </a>
              <Link
                href="/demo"
                onClick={() => setMobileMenuOpen(false)}
                className="inline-flex min-h-[40px] items-center rounded-lg px-3 py-2 hover:bg-white/10 hover:text-white"
              >
                {tr('Live Demo', '在线演示')}
              </Link>
              <Link
                href="/geo-audit"
                onClick={() => setMobileMenuOpen(false)}
                className="inline-flex min-h-[40px] items-center rounded-lg px-3 py-2 hover:bg-white/10 hover:text-white"
              >
                {tr('Free GEO Audit', '免费 GEO 体检')}
              </Link>
              <Link
                href="/ai-visibility"
                onClick={() => setMobileMenuOpen(false)}
                className="inline-flex min-h-[40px] items-center rounded-lg px-3 py-2 hover:bg-white/10 hover:text-white"
              >
                {tr('AI Visibility', 'AI 可见性')}
              </Link>
              <Link
                href="/vs/plausible"
                onClick={() => setMobileMenuOpen(false)}
                className="inline-flex min-h-[40px] items-center rounded-lg px-3 py-2 hover:bg-white/10 hover:text-white"
              >
                {tr('vs Plausible', '竞品对比')}
              </Link>
              <Link
                href="/docs"
                onClick={() => setMobileMenuOpen(false)}
                className="inline-flex min-h-[40px] items-center rounded-lg px-3 py-2 hover:bg-white/10 hover:text-white"
              >
                {tr('Docs & MCP', '接入文档')}
              </Link>
              <div className="col-span-2 mt-1 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5">
                <button
                  type="button"
                  onClick={toggleLang}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[12px] font-medium text-[var(--chamber-ink)] hover:bg-white/10 sm:hidden"
                >
                  <Languages className="h-3.5 w-3.5 text-[var(--chamber-emerald)]" />
                  <span>{lang === 'en' ? '切换中文' : 'English'}</span>
                </button>
                {!currentUser ? (
                  <Link
                    href="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="inline-flex min-h-[38px] flex-1 items-center justify-center rounded-lg border border-white/15 bg-white/5 px-3 py-2 font-semibold text-[#10F5A0] hover:bg-white/10"
                  >
                    {tr('Sign In / Create Account', '登录或免费注册')}
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      void handleSignOut();
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-[12px] text-[var(--chamber-muted)] hover:text-white sm:hidden"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>{tr('Sign Out', '退出登录')}</span>
                  </button>
                )}
              </div>
            </nav>
          )}
        </div>
      </div>

      <main id="main-content">
        {/* 1. PRISMATIC AURORA HERO CHAMBER */}
        <section className="aurora-hero relative overflow-hidden pt-10 sm:pt-14">
          <PrismaticAuroraBackdrop variant="hero" />

          {/* Centered Hero + Wide Prismatic Observatory Stage */}
          <div className="relative z-20 mx-auto max-w-6xl px-4 pb-12 pt-2 text-center sm:px-6 sm:pt-4">
            <h1 className="font-display mx-auto max-w-4xl text-[clamp(2.1rem,4.5vw,3.65rem)] font-bold leading-[1.1] tracking-[-0.03em] text-white">
              {lang === 'zh' ? (
                <>
                  <span className="block">PrismUV: 彻底剥离刷量假流量，</span>
                  <span className="prism-headline-refract">守护 AdSense 收益与 AI 搜索增长</span>
                </>
              ) : (
                <>
                  Stop Counting Bots.{' '}
                  <span className="prism-headline-refract">Defend AdSense</span> &amp; AI Search Revenue.
                </>
              )}
            </h1>

            <p className="mx-auto mt-4 max-w-2xl text-[15.5px] leading-relaxed text-[#B2CBD2]">
              {tr(
                'One <4KB cookieless script separates real humans, official AI crawlers, and datacenter IVT bots — with 300ms Fail-Open AdGuard, Creem/Stripe RPV, and weekly fix plans.',
                '引入一行不到 4KB 的无 Cookie 脚本，毫秒级隔离真人访客、官方 AI 爬虫与机房刷量，内置 300ms AdSense 防护、Creem/Stripe 营收归因与每周增长行动清单。'
              )}
            </p>

            {/* Focused 2-Button Hero Hierarchy + Inline Audit Shortcut */}
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/login?mode=signup&next=/app/sites/new"
                onClick={() => emitSelfEvent('pricing_cta_clicked', { tier: 'hero_free_signup' })}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-gradient-to-r from-[#10F5A0] to-[#22D3EE] px-6 py-3 text-[13.5px] font-bold text-[#031510] shadow-[0_10px_24px_rgba(2,8,20,0.5)] ring-1 ring-white/25 transition-transform hover:-translate-y-0.5"
              >
                {tr('Add Your Site Free', '免费接入我的网站')}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/demo"
                onClick={() => emitSelfEvent('demo_cta_clicked', { surface: 'hero' })}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[#10F5A0]/40 bg-[#081A20]/85 px-6 py-3 text-[13.5px] font-semibold text-[#10F5A0] backdrop-blur hover:bg-[#0D252C]"
              >
                <Radar className="h-4 w-4" />
                {tr('Try Live Sandbox Demo', '免登录体验交互 Demo')}
              </Link>
            </div>

            <div className="mt-3">
              <Link
                href="/geo-audit"
                onClick={() => emitSelfEvent('geo_audit_cta_clicked', { surface: 'hero_inline' })}
                className="inline-flex min-h-[32px] items-center gap-1 text-[13px] font-medium text-[#A9C3CA] underline-offset-4 hover:text-white hover:underline"
              >
                {tr('Or run a free 100-pt GEO Audit on any URL →', '或先免费运行一次 100 分制网站 AI 可见性体检 (GEO Audit) →')}
              </Link>
            </div>

            {/* 1-Line Preview Snippet Pill + Direct Site ID Signup Link */}
            <div className="mx-auto mt-6 flex max-w-3xl flex-wrap items-center justify-between gap-3 rounded-xl border border-white/15 bg-[#071120]/85 px-4 py-3 text-left backdrop-blur">
              <div className="min-w-0 flex-1">
                <div className="text-[12.5px] font-semibold text-[var(--chamber-emerald)]">
                  {tr(
                    '1-Line Install Preview · Replace "your-site" with your generated Site ID',
                    '一行代码接入预览 · 免费注册后替换 your-site 为专属站点 ID'
                  )}
                </div>
                <div className="mt-0.5 overflow-x-auto whitespace-nowrap font-mono text-[12.5px] text-[#E6F4F1]">{singleLine}</div>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <Link
                  href="/login?mode=signup&next=/app/sites/new"
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-[#10F5A0]/35 bg-[#10F5A0]/10 px-3 py-2 text-[12px] font-semibold text-[#10F5A0] hover:bg-[#10F5A0]/20"
                >
                  {tr('Get Site ID →', '获取专属 ID →')}
                </Link>
                <button
                  type="button"
                  onClick={() => copyText('hero-1line', singleLine)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3.5 py-2 text-[12.5px] font-semibold text-white hover:bg-white/15"
                >
                  {copiedKey === 'hero-1line' ? <Check className="h-3.5 w-3.5 text-[var(--chamber-emerald)]" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedKey === 'hero-1line' ? tr('Copied', '已复制') : tr('Copy JS', '复制代码')}
                </button>
              </div>
            </div>

            {/* Interactive 3-Persona Value Switcher */}
            <div className="mx-auto mt-6 max-w-4xl rounded-2xl border border-[#17304D] bg-[#071222]/90 p-4 text-left backdrop-blur sm:p-5">
              <div
                role="tablist"
                aria-label={tr('Select your workflow focus', '按站点类型查看核心价值')}
                className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3"
              >
                <span className="text-[12px] font-semibold uppercase tracking-wider text-[#8FB0BA]">
                  {tr('Built for 3 Core Site Models', '三大高频站点模型专属闭环')}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ['adsense', tr('AdSense Publishers', 'AdSense 内容 / 工具站')],
                      ['saas', tr('Indie SaaS (RPV)', '出海 SaaS (支付营收 RPV)')],
                      ['geo', tr('SEO & GEO Builders', 'SEO 与 AI 搜索增长')],
                    ] as const
                  ).map(([pid, plabel]) => (
                    <button
                      key={pid}
                      type="button"
                      role="tab"
                      aria-selected={persona === pid}
                      onClick={() => {
                        setPersona(pid);
                        emitSelfEvent('persona_switched', { persona: pid });
                      }}
                      className={`min-h-[34px] rounded-lg px-3 text-[12px] font-semibold transition-colors ${
                        persona === pid
                          ? 'bg-[#10F5A0] text-[#031510]'
                          : 'border border-white/10 bg-white/5 text-[#C8DDE0] hover:text-white'
                      }`}
                    >
                      {plabel}
                    </button>
                  ))}
                </div>
              </div>

              {(() => {
                const activePersona =
                  persona === 'adsense'
                    ? {
                        metric: tr('-94% Invalid Traffic Before AdSense Loads', '拦截 94% 无效机房点击，不误伤正常广告展现'),
                        href: '/demo?tab=adguard',
                        cta: tr('Simulate AdGuard in /demo →', '在沙盒试用 AdGuard 挡位模拟 →'),
                        bullets: [
                          tr('300ms Fail-Open decision API protects ca-pub slots from bot surges.', '300ms 超时自动放行机制，只屏蔽异常机房 ASN 与无头浏览器刷量。'),
                          tr('See fake bots vs. official search crawlers separated clearly.', '清晰区分虚假爬虫与 Googlebot/Bingbot，不再污染站长转化分析。'),
                          tr('Weekly Monday ROI email proves exact blocked bot volume.', '每周一自动发送 ROI 简报，直观汇总 7 天拦截刷量数与保住的收益。'),
                        ],
                      }
                    : persona === 'saas'
                    ? {
                        metric: tr('$0.0316 AI-Search RPV Verified via Stripe & Creem', 'Creem / Stripe 实名回款归因：AI 搜索单访客产值高出基线'),
                        href: '/demo?tab=revenue',
                        cta: tr('Inspect Live RPV Funnel in /demo →', '在沙盒查看 RPV 营收归因看板 →'),
                        bullets: [
                          tr('HMAC webhook sync deducts refunds for true net USD attribution.', '服务端签名校验直连支付网关，自动扣除退款，告别前端假购买事件。'),
                          tr('Compare ChatGPT, Perplexity, Google & Reddit RPV side by side.', '横向对比 ChatGPT、Perplexity 与 Google 的真实下单率与每访客产值。'),
                          tr('Pin release tags (v2.4.2) directly onto conversion timelines.', '发版时间轴直连付费转化与报错波动，快速验证改版是否真赚钱。'),
                        ],
                      }
                    : {
                        metric: tr('#4–#15 GSC Strike-Zone & AI Imposter Detection', '锁定 Google #4–#15 排名冲刺词 + 真假 GPTBot 核验'),
                        href: '/demo?tab=search',
                        cta: tr('Explore Search & AI Tab in /demo →', '在沙盒体验搜索与 AI 曝光面板 →'),
                        bullets: [
                          tr('Combine GSC impressions/positions with real human conversions.', '将 Search Console 展示/排名词与站内真实人类转化绑定排序。'),
                          tr('Verify OAI-SearchBot & PerplexityBot ASN vs. Fake GPTBot scrapers.', '通过官方 ASN 范围核验 AI 爬虫真伪，精准生成 llms.txt 与 Schema。'),
                          tr('Turn findings into copy-ready Copilot tickets for Cursor or Claude.', '一键打包 P0/P1 修复清单，支持 Cursor/Claude 通过 MCP 调取改码。'),
                        ],
                      };

                return (
                  <div className="mt-3.5 grid items-center gap-4 md:grid-cols-12">
                    <div className="space-y-2 md:col-span-8">
                      <div className="font-mono text-[12.5px] font-bold text-[#38BDF8]">
                        {activePersona.metric}
                      </div>
                      <ul className="space-y-1.5 text-[13px] text-[#DCECED]">
                        {activePersona.bullets.map((b) => (
                          <li key={b} className="flex items-start gap-2">
                            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#10F5A0]" />
                            <span>{b}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div className="flex flex-col items-start justify-end gap-2 md:col-span-4 md:items-end">
                      <Link
                        href={activePersona.href}
                        onClick={() => emitSelfEvent('persona_demo_clicked', { persona })}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#10F5A0]/40 bg-[#10F5A0]/15 px-4 py-2 text-[12.5px] font-bold text-[#10F5A0] hover:bg-[#10F5A0]/25"
                      >
                        {activePersona.cta}
                      </Link>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Wide Glowing Prismatic Frame holding Live Interactive Traffic Physics Stage */}
            <div className="prism-frame mx-auto mt-9 text-left">
              <div className="prism-frame-inner min-h-[360px] p-2 sm:min-h-[420px] sm:p-3">
                <OpticalBeamCanvas />
              </div>
            </div>
          </div>
        </section>

        {/* 2. DUAL-TRACK SPECTRUM BAND */}
        <section id="spectrum" className="border-b border-[#14253B] bg-[#070F1E] py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-[clamp(1.65rem,2.7vw,2.25rem)] font-bold text-[var(--ink-primary)]">
                  {tr('Real Time Web Analytics: Raw Requests vs. Optical Human Truth', '实时流量对比：去噪前 vs. 去噪后')}
                </h2>
                <p className="mt-2 max-w-[64ch] text-[15px] text-[var(--ink-secondary)]">
                  {tr(
                    'Toggle between inflated raw traffic totals and PrismUV’s 4-band split. Every bot surge is hatched out before conversion rates or AdSense decisions are computed.',
                    '一键切换未过滤的原始访问总量与四维去噪视图，清晰剥离机房爬虫与脚本洪峰，只用真实人类行为计算转化率与广告放行策略。'
                  )}
                </p>
              </div>

              <div className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1 text-[13px]">
                <button
                  type="button"
                  onClick={() => setPrismSplit(false)}
                  className={`min-h-[38px] rounded-md px-3.5 py-1.5 font-semibold transition-colors ${
                    !prismSplit
                      ? 'bg-[var(--accent-ink)] text-[var(--accent-ink-fg)]'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {tr('Legacy Raw View', '原始混杂数据')}
                </button>
                <button
                  type="button"
                  onClick={() => setPrismSplit(true)}
                  className={`min-h-[38px] rounded-md px-3.5 py-1.5 font-semibold transition-colors ${
                    prismSplit
                      ? 'bg-[var(--spec-human)] text-[var(--spec-human-fg)]'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {tr('Prism 4-Band Split', '四维去噪视图')}
                </button>
              </div>
            </div>

            <div className="panel p-5 sm:p-6">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-4">
                <div className="flex items-center gap-2 text-[13px] font-medium text-[var(--ink-secondary)]">
                  <span className="inline-flex rounded border border-emerald-400/25 bg-[var(--spec-human-soft)] px-2 py-0.5 font-mono text-[12px] font-semibold text-[var(--spec-human)]">
                    SAMPLE TELEMETRY
                  </span>
                  <span>{demo ? `${demo.site.name} · ${demo.site.domain}` : 'PrismUV Official · prismuv.com'}</span>
                </div>
                <Link
                  href="/live/prismuv"
                  className="inline-flex min-h-[36px] items-center text-[13px] font-semibold text-[var(--spec-crawler)] hover:underline"
                >
                  {tr('Open Public Verified Board ->', '查看 PrismUV 实时公开看板 ->')}
                </Link>
              </div>

              <div className="mb-6 grid grid-cols-2 divide-x divide-[var(--border-hairline)] border-b border-[var(--border-hairline)] pb-5 md:grid-cols-4">
                <div className="pr-4">
                  <div className="text-[12.5px] text-[var(--ink-muted)]">{tr('Verified Human UV', '真实人类访客')}</div>
                  <div className="font-display mt-1 text-[1.9rem] font-bold text-[var(--spec-human)]">
                    <AnimatedNumber value={demo?.summary.clean_uv ?? 6840} />
                  </div>
                </div>
                <div className="px-4">
                  <div className="text-[12.5px] text-[var(--ink-muted)]">{tr('Optical Purity', '人类流量占比')}</div>
                  <div className="font-display mt-1 text-[1.9rem] font-bold text-[var(--ink-primary)]">
                    <AnimatedNumber value={demo?.summary.purity_pct ?? 74.2} format="percent" />
                  </div>
                </div>
                <div className="px-4">
                  <div className="text-[12.5px] text-[var(--ink-muted)]">{tr('AI & Search Crawls', 'AI 边缘抓取')}</div>
                  <div className="font-display mt-1 text-[1.9rem] font-bold text-[var(--spec-crawler)]">
                    <AnimatedNumber value={demo?.summary.edge_ai_crawls ?? 924} />
                  </div>
                </div>
                <div className="pl-4">
                  <div className="text-[12.5px] text-[var(--ink-muted)]">{tr('Goal Conversion', '真实转化率')}</div>
                  <div className="font-display mt-1 text-[1.9rem] font-bold text-[var(--ink-primary)]">
                    <AnimatedNumber value={demo?.summary.conversion_rate ?? 42.6} format="percent" />
                  </div>
                </div>
              </div>

              <div className="min-h-[280px]">
                <DualTrackPrismChart
                  buckets={demo?.timeseries || []}
                  releases={demo?.releases || []}
                  forcePrismSplit={prismSplit}
                />
              </div>
            </div>
          </div>
        </section>

        {/* 3. MULTI-HUE IRIDESCENT BENTO MATRIX */}
        <section id="features" className="aurora-hero relative overflow-hidden border-b border-[var(--chamber-border)] py-16">
          <PrismaticAuroraBackdrop variant="section" />
          <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mb-9">
              <h2 className="font-display text-[clamp(1.65rem,2.7vw,2.25rem)] font-bold text-white">
                {tr('Four-Spectrum Architecture Built for Builders', '专为独立站、工具站与出海 SaaS 打造的四大核心能力')}
              </h2>
              <p className="mt-2 max-w-[64ch] text-[15px] text-[#B0C8CF]">
                {tr(
                  'Color-coded by signal purpose across privacy analytics, AdSense defense, AI search visibility, and automated AI coding workflows.',
                  '围绕流量清洗、广告护航、AI 搜索可见度与真实商业变现打造，一套轻量系统覆盖运营全链路。'
                )}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-12">
              <div className="bento-aurora border-t-2 border-t-[#10F5A0] p-6 md:col-span-7">
                <div className="flex items-center justify-between text-[12px] font-bold uppercase tracking-wider text-[var(--chamber-emerald)]">
                  <span>{tr('Fail-Open AdGuard Shield', 'Fail-Open 零误伤广告防护')}</span>
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <h3 className="font-display mt-3 text-[1.35rem] font-bold text-white">
                  {tr('Block invalid AdSense clicks fast without dropping RPM', '50ms 级拦截机器刷量，保护 AdSense 账号与收益')}
                </h3>
                <p className="mt-2 max-w-[64ch] text-[14px] leading-relaxed text-[#ADC4CC]">
                  {tr(
                    'Three defense layers score WebDriver globals, canvas anomalies, datacenter ASNs, and honeypots. Simulate Loose, Balanced, or Strict tiers on historical hits before enforcing.',
                    '融合自动化指纹、Canvas 异常、机房 ASN 与诱饵陷阱三层评分。支持 Shadow 模式下先基于历史数据预估误伤率，确认稳妥后再切至拦截模式。'
                  )}
                </p>
                <Link href="/adguard" className="mt-3 inline-flex min-h-[28px] items-center gap-1 text-[13px] font-semibold text-[#10F5A0] hover:underline">
                  {tr('Try interactive AdSense IVT simulator ->', '体验 AdSense 防护收益测算器 ->')}
                </Link>
              </div>

              <div className="bento-aurora border-t-2 border-t-[#22D3EE] p-6 md:col-span-5">
                <div className="flex items-center justify-between text-[12px] font-bold uppercase tracking-wider text-[var(--chamber-cyan)]">
                  <span>{tr('GEO AI Radar · SERP & GSC Intel', 'GEO 雷达 · 搜索词库 · GSC 监控')}</span>
                  <Bot className="h-4 w-4" />
                </div>
                <h3 className="font-display mt-3 text-[1.35rem] font-bold text-white">
                  {tr('Link AI citations, DataForSEO/Serper ranks & Sitemap GEO', '打通 AI 引用监控、Google 排名与全站 GEO 体检')}
                </h3>
                <p className="mt-2 max-w-[60ch] text-[14px] leading-relaxed text-[#ADC4CC]">
                  {tr(
                    'Log OAI-SearchBot and ClaudeBot edge crawls, audit up to 50 sitemap pages in one batch, track Google AI Overview & ChatGPT Web citations, and generate llms.txt + llms-full.txt + JSON-LD.',
                    '捕获 OAI-SearchBot、ClaudeBot 等边缘抓取，支持 50 页全站 Sitemap GEO 巡检，追踪 Google AI Overview 与 ChatGPT 联网引用排名并一键生成 llms-full.txt。'
                  )}
                </p>
              </div>

              <div className="bento-aurora border-t-2 border-t-[#FBBF24] p-6 md:col-span-5">
                <div className="flex items-center justify-between text-[12px] font-bold uppercase tracking-wider text-[var(--chamber-amber)]">
                  <span>{tr('Funnels, Vitals & Release Sentry', '纯人类漏斗 · 性能 · 版本报错')}</span>
                  <Zap className="h-4 w-4" />
                </div>
                <h3 className="font-display mt-3 text-[1.35rem] font-bold text-white">
                  {tr('Human conversion funnels and P75 Web Vitals per deploy', '纯人类转化漏斗 + 关联发版号的 JS 崩溃定位')}
                </h3>
                <p className="mt-2 max-w-[60ch] text-[14px] leading-relaxed text-[#ADC4CC]">
                  {tr(
                    'Build ordered funnels, measure USD goal revenue, inspect P75 LCP/INP/CLS, and link JS stacktraces directly to release markers.',
                    '只用真人流量计算多步转化率、P75 Core Web Vitals 指标，并将前端 JS 报错自动关联每次发版的 release 标签，第一时间回溯回归故障。'
                  )}
                </p>
              </div>

              <div className="bento-aurora border-t-2 border-t-[#FB7185] p-6 md:col-span-7">
                <div className="flex items-center justify-between text-[12px] font-bold uppercase tracking-wider text-[var(--chamber-coral)]">
                  <span>{tr('1-Line /s/SITE/prismuv.js · 36 MCP Tools · Creem/Stripe RPV', '一行极简 JS · 36 项 MCP 工具 · 真实 RPV 归因')}</span>
                  <Sparkles className="h-4 w-4" />
                </div>
                <h3 className="font-display mt-3 text-[1.35rem] font-bold text-white">
                  {tr('Growth Copilot, Creem/Stripe RPV & 36 MCP tools for AI agents', 'AI 增长副驾 + Creem / Stripe 净营收归因 + 36 项 MCP 工具')}
                </h3>
              <p className="mt-2 max-w-[64ch] text-[14px] leading-relaxed text-[#ADC4CC]">
                  {tr(
                    'One /s/{site_id}/prismuv.js tag carries SDK + daily fail_open monitoring + .vid() RPV revenue attribution. Growth Copilot synthesizes P0–P2 fixes alongside 36 MCP tools, CSV export, and webhooks.',
                    '一条脚本兼顾全站监测与每日 fail_open 存活巡检；签名对接 Creem / Stripe 回调自动扣减退款计算 RPV，并开放 36 项 MCP 工具供 Cursor / Claude 直接调用。'
                  )}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 4. GLOBAL GEO PULSE BAND */}
        <section id="geo" className="marine-band border-b border-[#11313D] py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-[clamp(1.65rem,2.6vw,2.2rem)] font-bold text-white">
                  {tr('Global Pulse & AI Search Analytics Attribution', '全球访问分布与 AI 搜索引流追踪')}
                </h2>
                <p className="mt-2 max-w-[64ch] text-[15px] text-[#AFC8CF]">
                  {tr(
                    'Live origin distribution showing real human presence vs. AI crawl volume vs. filtered datacenter traffic.',
                    '直观呈现全球各地区真实访客分布、AI 爬虫热门抓取路径与机房异常流量占比。'
                  )}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <Link
                  href="/geo-audit"
                  className="inline-flex min-h-[36px] items-center gap-1.5 text-[13.5px] font-semibold text-[var(--chamber-emerald)] hover:underline"
                >
                  <Radar className="h-4 w-4" />
                  {tr('Try Free Live GEO Audit ->', '免费实时测 GEO 体检 ->')}
                </Link>
                <Link
                  href="/schema-checker"
                  className="inline-flex min-h-[36px] items-center gap-1.5 text-[13.5px] font-semibold text-white hover:underline"
                >
                  {tr('JSON-LD Schema Checker ->', 'JSON-LD 校验器 ->')}
                </Link>
                <Link
                  href="/llms-txt-generator"
                  className="inline-flex min-h-[36px] items-center gap-1.5 text-[13.5px] font-semibold text-white hover:underline"
                >
                  {tr('llms.txt Generator ->', '全站 llms.txt 生成器 ->')}
                </Link>
                <Link
                  href="/robots-txt-ai-checker"
                  className="inline-flex min-h-[36px] items-center gap-1.5 text-[13.5px] font-semibold text-[var(--chamber-cyan)] hover:underline"
                >
                  {tr('AI robots.txt Checker ->', '12 大 AI 爬虫检测 ->')}
                </Link>
                <Link
                  href="/mcp"
                  className="inline-flex min-h-[36px] items-center gap-1.5 text-[13.5px] font-semibold text-[var(--chamber-cyan)] hover:underline"
                >
                  {tr('36 MCP Tools ->', '36 项 MCP 工具 ->')}
                </Link>
                <Link
                  href="/revenue-attribution"
                  className="inline-flex min-h-[36px] items-center gap-1.5 text-[13.5px] font-semibold text-[var(--chamber-emerald)] hover:underline"
                >
                  {tr('Stripe/Creem RPV ->', '净 RPV 测算 ->')}
                </Link>
                <Link
                  href="/guides"
                  className="inline-flex min-h-[36px] items-center gap-1.5 text-[13.5px] font-semibold text-white hover:underline"
                >
                  {tr('GEO Playbooks ->', 'GEO 实战手册 ->')}
                </Link>
                <Link
                  href="/utm-builder"
                  className="inline-flex min-h-[36px] items-center gap-1.5 text-[13.5px] font-semibold text-[#10F5A0] hover:underline"
                >
                  UTM Builder -&gt;
                </Link>
                <Link
                  href="/og-preview"
                  className="inline-flex min-h-[36px] items-center gap-1.5 text-[13.5px] font-semibold text-[#22D3EE] hover:underline"
                >
                  OG Preview -&gt;
                </Link>
                <Link
                  href="/bots"
                  className="inline-flex min-h-[36px] items-center gap-1.5 text-[13.5px] font-semibold text-white hover:underline"
                >
                  {tr('AI Bots Directory ->', 'AI 爬虫百科 ->')}
                </Link>
                <Link
                  href="/answer-engine-optimization"
                  className="inline-flex min-h-[36px] items-center gap-1.5 text-[13.5px] font-semibold text-white hover:underline"
                >
                  AEO Guide -&gt;
                </Link>
              </div>
            </div>

            <LiveWorldPulseMap countries={demo?.geo?.length ? demo.geo : FALLBACK_GEO} headingAs="h3" />

            <div className="mt-6 grid gap-6 md:grid-cols-2">
              <div className="marine-card p-5">
                <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-3">
                  <h3 className="text-[15px] font-semibold text-white">
                    {tr('AI & Search Edge Crawler Pulse', '边缘 AI 爬虫收录活跃榜')}
                  </h3>
                  <Bot className="h-4 w-4 text-[var(--chamber-cyan)]" />
                </div>
                <div className="divide-y divide-white/10 text-[13px]">
                  {(demo?.ai_crawlers || [
                    { crawler: 'OAI-SearchBot', category: 'ai_search', hits: 312, top_path: '/tools/image-compressor' },
                    { crawler: 'GPTBot', category: 'ai_training', hits: 248, top_path: '/llms.txt' },
                    { crawler: 'ClaudeBot', category: 'ai_search', hits: 194, top_path: '/tools/pdf-redactor' },
                    { crawler: 'PerplexityBot', category: 'ai_search', hits: 142, top_path: '/tools/passport-photo-maker' },
                  ]).map((c) => (
                    <div key={c.crawler} className="flex items-center justify-between py-2.5">
                      <div>
                        <div className="font-medium text-white">{c.crawler}</div>
                        <div className="font-mono text-[12px] text-[#9EBEC6]">{c.top_path}</div>
                      </div>
                      <div className="tabular font-mono font-semibold text-[var(--chamber-cyan)]">{c.hits} hits</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="marine-card p-5">
                <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-3">
                  <h3 className="text-[15px] font-semibold text-white">
                    {tr('Human Visitors Cited from AI Engines', '大模型引流带来的真实转化')}
                  </h3>
                  <Globe2 className="h-4 w-4 text-[var(--chamber-emerald)]" />
                </div>
                <div className="divide-y divide-white/10 text-[13px]">
                  {(demo?.ai_referrals || [
                    { source: 'chatgpt', clean_uv: 418, conversions: 192, conversion_rate: 45.9 },
                    { source: 'perplexity', clean_uv: 264, conversions: 118, conversion_rate: 44.7 },
                    { source: 'claude', clean_uv: 175, conversions: 84, conversion_rate: 48.0 },
                    { source: 'gemini', clean_uv: 122, conversions: 52, conversion_rate: 42.6 },
                  ]).map((r) => (
                    <div key={r.source} className="flex items-center justify-between py-2.5">
                      <div className="font-medium capitalize text-white">{r.source}.com</div>
                      <div className="tabular flex items-center gap-4">
                        <span className="text-[#AFC8CF]">{r.clean_uv} UV</span>
                        <span className="font-semibold text-[var(--chamber-emerald)]">{r.conversion_rate}% conv</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 5. 1-LINE JS SNIPPET & AI ECOSYSTEM */}
        <section id="ai-docs" className="border-b border-[#14253B] bg-[#070E1A] py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-[clamp(1.65rem,2.6vw,2.2rem)] font-bold text-[var(--ink-primary)]">
                  {tr('Integrate with 1 JS Line or 1 AI Link', '1 分钟接入网站，或交给 AI 编程助手自动完成')}
                </h2>
                <p className="mt-2 max-w-[64ch] text-[15px] text-[var(--ink-secondary)]">
                  {tr(
                    'Drop one pre-configured `/s/YOUR_SITE_ID/prismuv.js` tag into your HTML, Next.js, Vite, Astro, or WordPress root layout, with zero manual script wiring.',
                    '只需把 `/s/你的站点ID/prismuv.js` 放进网页 `<head>` 或根布局，无需手动填复杂参数；也可让 Claude Code / Cursor 直接读取 Agent Skill 完成部署。'
                  )}
                </p>
              </div>
              <Link href="/docs" className="btn-primary">
                {tr('Open Interactive Docs Portal', '打开完整接码与 AI 文档')}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="grid gap-6 lg:grid-cols-12">
              <div className="panel min-w-0 overflow-hidden lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-inset)] px-4 py-2.5">
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        ['html', tr('1-Line HTML', '一行 HTML')],
                        ['nextjs', 'Next.js'],
                        ['worker', 'CF Worker /_t'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setFwTab(id)}
                        className={`min-h-[36px] rounded px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${
                          fwTab === id
                            ? 'bg-[var(--accent-ink)] text-[var(--accent-ink-fg)]'
                            : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText('hero-snip', snippet)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-[12.5px] font-medium hover:bg-[var(--bg-inset)]"
                  >
                    {copiedKey === 'hero-snip' ? <Check className="h-3.5 w-3.5 text-[var(--spec-human)]" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedKey === 'hero-snip' ? tr('Copied', '已复制') : tr('Copy', '复制代码')}
                  </button>
                </div>
                <pre className="overflow-x-auto bg-[#040812] p-4 font-mono text-[12px] leading-relaxed text-[#D8EAE7]">
                  {snippet}
                </pre>
              </div>

              <div className="panel flex flex-col justify-between divide-y divide-[var(--border-hairline)] p-5 lg:col-span-5">
                <div className="pb-4">
                  <div className="flex items-center gap-2 font-semibold text-[var(--ink-primary)]">
                    <Sparkles className="h-4 w-4 text-[var(--spec-human)]" />
                    <span>{tr('Machine-Readable Agent Endpoints', '面向 AI 工具的标准机器直读接口')}</span>
                  </div>
                  <p className="mt-1 max-w-[54ch] text-[13px] text-[var(--ink-secondary)]">
                    {tr(
                      'Give coding assistants one URL to read installation rules, query funnels via MCP, and verify ingestion.',
                      '支持标准 /llms.txt、Agent SKILL.md、OpenAPI JSON 与 36 项 MCP 工具。'
                    )}
                  </p>
                </div>
                <div className="space-y-2 py-4 text-[13px]">
                  <a href="/llms.txt" className="flex min-h-[40px] items-center justify-between rounded-md bg-[var(--bg-inset)] px-3 py-2 font-mono text-[12.5px] hover:underline">
                    <span>/llms.txt</span>
                    <span className="font-semibold text-[var(--spec-human)]">LLM Index -&gt;</span>
                  </a>
                  <a href="/llms-full.txt" className="flex min-h-[40px] items-center justify-between rounded-md bg-[var(--bg-inset)] px-3 py-2 font-mono text-[12.5px] hover:underline">
                    <span>/llms-full.txt</span>
                    <span className="font-semibold text-[var(--spec-human)]">Full Spec -&gt;</span>
                  </a>
                  <a href="/docs/prismuv-skill.md" className="flex min-h-[40px] items-center justify-between rounded-md bg-[var(--bg-inset)] px-3 py-2 font-mono text-[12.5px] hover:underline">
                    <span>/docs/prismuv-skill.md</span>
                    <span className="font-semibold text-[var(--spec-crawler)]">SKILL.md -&gt;</span>
                  </a>
                  <a href="/docs/ai-integration.md" className="flex min-h-[40px] items-center justify-between rounded-md bg-[var(--bg-inset)] px-3 py-2 font-mono text-[12.5px] hover:underline">
                    <span>/docs/ai-integration.md</span>
                    <span className="font-semibold text-[var(--spec-crawler)]">MCP Guide -&gt;</span>
                  </a>
                  <a href="/docs/api.md" className="flex min-h-[40px] items-center justify-between rounded-md bg-[var(--bg-inset)] px-3 py-2 font-mono text-[12.5px] hover:underline">
                    <span>/docs/api.md</span>
                    <span className="text-[var(--ink-secondary)]">REST Spec -&gt;</span>
                  </a>
                </div>
                <div className="pt-4 text-[12.5px] text-[var(--ink-secondary)]">
                  <span className="inline-flex items-center gap-2 font-medium">
                    <Terminal className="h-4 w-4 text-[var(--spec-crawler)]" />
                    {tr('Pre-configured single-file SDK bundle: /s/{site_id}/prismuv.js', '每站点专属预配置脚本：/s/{site_id}/prismuv.js')}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 6. EVIDENCE-BASED COMPARISON TABLE */}
        <section id="compare" className="border-b border-[#14253B] bg-[#091322] py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-[clamp(1.65rem,2.6vw,2.2rem)] font-bold text-[var(--ink-primary)]">
                  {tr('Plausible & GA4 Alternative: PrismUV vs. Traditional Web Analytics', 'Plausible / GA4 进阶替代：PrismUV 与传统网站统计对比')}
                </h2>
                <p className="mt-2 max-w-[64ch] text-[15px] text-[var(--ink-secondary)]">
                  {tr(
                    'Same-criteria technical comparison across installation friction, invalid-traffic defense, AdSense safety, and AI agent readiness.',
                    '围绕接入成本、无效流量隔离、AdSense 防护、AI 引用追踪与支付营收归因，进行同口径工程对比。'
                  )}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <Link
                  href="/vs/plausible"
                  className="inline-flex min-h-[38px] items-center gap-1.5 text-[13.5px] font-semibold text-[var(--spec-human)] hover:underline"
                >
                  {tr('vs Plausible & Umami ->', '对比 Plausible & Umami ->')}
                </Link>
                <Link
                  href="/vs/ga4"
                  className="inline-flex min-h-[38px] items-center gap-1.5 text-[13.5px] font-semibold text-[var(--spec-crawler)] hover:underline"
                >
                  {tr('GA4 Alternative Guide ->', '对比 Google Analytics 4 ->')}
                </Link>
              </div>
            </div>

            <div className="panel overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px] sm:text-[13.5px]">
                  <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[12px] uppercase tracking-wider text-[var(--ink-muted)]">
                    <tr>
                      <th className="px-3 py-3 sm:px-4">{tr('Capability', '核心维度')}</th>
                      <th className="px-3 py-3 font-bold text-[var(--spec-human)] sm:px-4">PrismUV 3.2</th>
                      <th className="px-3 py-3 sm:px-4">Google Analytics 4</th>
                      <th className="px-3 py-3 sm:px-4">Plausible / Umami</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {comparisonRows.map((row) => (
                      <tr key={row.label}>
                        <td className="px-3 py-3 font-semibold text-[var(--ink-primary)] sm:px-4">{row.label}</td>
                        <td className="px-3 py-3 font-medium text-[var(--spec-human)] sm:px-4">{row.prism}</td>
                        <td className="px-3 py-3 text-[var(--ink-secondary)] sm:px-4">{row.ga4}</td>
                        <td className="px-3 py-3 text-[var(--ink-secondary)] sm:px-4">{row.lite}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>

        {/* VERIFIABLE PRODUCT FACTS & GEO BOUNDARIES */}
        <section id="facts" className="border-b border-[#14253B] bg-[#070E1A] py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-[clamp(1.65rem,2.6vw,2.15rem)] font-bold text-[var(--ink-primary)]">
                  {tr('Verifiable Product Facts & Measurement Boundaries', '可核验产品规格与评测口径')}
                </h2>
                <p className="mt-2 max-w-[66ch] text-[15px] text-[var(--ink-secondary)]">
                  {tr(
                    'Explicit specs, verification dates, and operational limits structured for engineering due diligence and AI answer engines.',
                    '公开披露脚本体积、延迟 SLA、隐私哈希规则与使用边界，方便技术选型核对及 AI 搜索引擎准确引用。'
                  )}
                </p>
              </div>
              <span className="inline-flex rounded-full border border-white/15 bg-white/5 px-3 py-1 font-mono text-[12px] text-[var(--chamber-emerald)]">
                PrismUV v3.3.0 · Verified Dec 4, 2026
              </span>
            </div>

            <dl className="panel grid divide-y divide-[var(--border-hairline)] overflow-hidden md:grid-cols-2 md:divide-x md:divide-y-0">
              <div className="space-y-4 divide-y divide-[var(--border-hairline)] p-6">
                <div className="pb-4">
                  <dt className="text-[12.5px] font-semibold uppercase tracking-wider text-[var(--spec-human)]">
                    {tr('SDK Footprint & Zero-Cookie Default', '脚本体积与零 Cookie 默认策略')}
                  </dt>
                  <dd className="mt-1.5 text-[14px] leading-relaxed text-[var(--ink-secondary)]">
                    {tr(
                      'Canonical `/s/{site_id}/prismuv.js` measures 3.9 KB gzip (~8.2 KB raw), supports cookieless counting by default, and captures SPA transitions, Core Web Vitals, and release-linked JS errors.',
                      '单文件 `/s/{site_id}/prismuv.js` 压缩后仅 3.9 KB（未压缩约 8.2 KB），默认支持零 Cookie 统计，内置 SPA 路由、Core Web Vitals 与按 release 标签聚合的 JS 异常采集。'
                    )}
                  </dd>
                </div>
                <div className="py-4">
                  <dt className="text-[12.5px] font-semibold uppercase tracking-wider text-[var(--spec-human)]">
                    {tr('Fail-Open AdGuard Latency & Policy Boundary', 'Fail-Open 广告防护延迟与边界')}
                  </dt>
                  <dd className="mt-1.5 text-[14px] leading-relaxed text-[var(--ink-secondary)]">
                    {tr(
                      'Pre-bid verdict endpoint `/t/v` enforces a strict 300ms timeout and fails open on network timeout so human ad impressions never drop. AdGuard is an advisory IVT filter; publishers retain AdSense account compliance.',
                      '广告渲染前调用 `/t/v` 严格执行 300ms 超时兜底（Fail-Open），绝不因网络抖动丢掉人类广告曝光；AdGuard 属于风控辅助层，最终广告账户合规仍由站点方把关。'
                    )}
                  </dd>
                </div>
                <div className="pt-4">
                  <dt className="text-[12.5px] font-semibold uppercase tracking-wider text-[var(--spec-human)]">
                    {tr('Zero Plaintext IPs & Per-Site Edge Isolation', '零明文 IP 存储与单站密钥隔离')}
                  </dt>
                  <dd className="mt-1.5 text-[14px] leading-relaxed text-[var(--ink-secondary)]">
                    {tr(
                      'Visitor IPs are hashed immediately into daily rotating salted SHA-256 digests (`ip_hash` and `/24`). Each site issues an isolated `pve_*` secret for server-side `/t/edge` AI crawler forwarding.',
                      '访客 IP 入库前即按日轮转盐值计算单向 SHA-256 哈希；每个站点分配独立 `pve_*` 密钥隔离 `/t/edge` 服务端上报，可在控制台一键复制或轮换。'
                    )}
                  </dd>
                </div>
              </div>

              <div className="space-y-4 divide-y divide-[var(--border-hairline)] p-6">
                <div className="pb-4">
                  <dt className="text-[12.5px] font-semibold uppercase tracking-wider text-[var(--spec-crawler)]">
                    {tr('AI Search Crawlers & Sitemap GEO Audits', 'AI 搜索爬虫与全站 Sitemap GEO')}
                  </dt>
                  <dd className="mt-1.5 text-[14px] leading-relaxed text-[var(--ink-secondary)]">
                    {tr(
                      'Classifies `OAI-SearchBot`, `GPTBot`, `ChatGPT-User`, `ClaudeBot`, `PerplexityBot`, and `Googlebot`, audits up to 50 sitemap URLs per run, and probes Google AI Overview & ChatGPT Web with a 24h dedupe cache.',
                      '精准区分 `OAI-SearchBot`、`GPTBot`、`ClaudeBot`、`PerplexityBot` 与 `Googlebot`，单次可批量巡检 50 个 Sitemap 页面，并提供带 24 小时防重缓存的 Google AIO / ChatGPT 引用探测。'
                    )}
                  </dd>
                </div>
                <div className="py-4">
                  <dt className="text-[12.5px] font-semibold uppercase tracking-wider text-[var(--spec-crawler)]">
                    {tr('Verified Payment Revenue (Net RPV)', '真实支付净营收与 RPV 口径')}
                  </dt>
                  <dd className="mt-1.5 text-[14px] leading-relaxed text-[var(--ink-secondary)]">
                    {tr(
                      'Signed Creem and Stripe webhooks reconcile `metadata.prism_vid`, automatically subtract refunds and chargebacks, and divide verified net USD by Clean Human UV per referral channel.',
                      '通过 Creem 与 Stripe 签名 Webhook 匹配 `metadata.prism_vid` 归因，自动扣除退款与拒付，按干净人类 UV 精确核算每个搜索词与 AI 渠道的净营收 RPV。'
                    )}
                  </dd>
                </div>
                <div className="pt-4">
                  <dt className="text-[12.5px] font-semibold uppercase tracking-wider text-[var(--spec-crawler)]">
                    {tr('Live Auditable Telemetry Proof', '可公开审计的线上真实数据样例')}
                  </dt>
                  <dd className="mt-1.5 text-[14px] leading-relaxed text-[var(--ink-secondary)]">
                    {tr('All headline claims map directly to production endpoints; inspect live Clean UV, IVT ratios, and edge AI crawls on our public observatory board:', '上述所有指标均可直接在公开页面或机读接口复验，欢迎查看实时运行的真实站群数据看板：')}{' '}
                    <Link href="/live/prismuv" className="inline-flex min-h-[28px] items-center font-medium text-[var(--chamber-cyan)] hover:underline">
                      /live/prismuv
                    </Link>
                    {' · '}
                    <a href="/llms-full.txt" className="inline-flex min-h-[28px] items-center font-medium text-[var(--chamber-emerald)] hover:underline">
                      /llms-full.txt
                    </a>
                  </dd>
                </div>
              </div>
            </dl>
          </div>
        </section>

        {/* FAQ SECTION (BACKED BY JSON-LD FAQPage) */}
        <section id="faq" className="border-b border-[#14253B] bg-[#060D18] py-16">
          <div className="mx-auto max-w-4xl px-4 sm:px-6">
            <h2 className="font-display mb-8 text-[clamp(1.65rem,2.6vw,2.15rem)] font-bold text-[var(--ink-primary)]">
              {tr('Frequently Asked Technical Questions', '常见技术与架构问题 (FAQ)')}
            </h2>
            <div className="panel divide-y divide-[var(--border-hairline)] overflow-hidden">
              {faqItems.map((item, idx) => (
                <details key={item.qEn} open={idx === 0} className="group">
                  <summary className="flex min-h-[52px] w-full cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-left font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-inset)] [&::-webkit-details-marker]:hidden">
                    <span className="text-[14.5px]">{lang === 'zh' ? item.qZh : item.qEn}</span>
                    <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" />
                  </summary>
                  <div className="max-w-[66ch] px-5 pb-4 text-[14px] leading-relaxed text-[var(--ink-secondary)]">
                    <p className="m-0">{lang === 'zh' ? item.aZh : item.aEn}</p>
                  </div>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* 7. PRICING / DEPLOYMENT TIERS */}
        <section id="pricing" className="bg-[#081221] py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mb-9">
              <h2 className="font-display text-[clamp(1.65rem,2.6vw,2.2rem)] font-bold text-[var(--ink-primary)]">
                {tr('Own Your Stack With Zero Per-Event Taxes', '完全自主掌控数据 · 告别高昂按量计费')}
              </h2>
            </div>

            <div className="panel grid divide-y divide-[#16273E] overflow-hidden bg-[#0A1526] md:grid-cols-3 md:divide-x md:divide-y-0">
              <div className="flex flex-col justify-between p-6">
                <div>
                  <h3 className="text-[17px] font-bold text-white">{tr('Self-Hosted / Cloud Free', '开源自部署 · 免费版')}</h3>
                  <div className="font-display tabular mt-2 text-[2.2rem] font-bold text-white">$0</div>
                  <p className="mt-1 max-w-[34ch] text-[13.5px] text-[var(--ink-secondary)]">
                    {tr('Cloud Free (3 sites · 100K events/mo) or unlimited self-hosted on PostgreSQL 17.', '云端免费版（3 站 · 10 万事件/月），或私有 PostgreSQL 17 无限量自部署。')}
                  </p>
                  <ul className="mt-5 space-y-2 text-[13.5px] text-[var(--ink-secondary)]">
                    <li className="flex items-center gap-2"><Check className="h-4 w-4 shrink-0 text-[var(--spec-human)]" />{tr('1-Line /s/{site}/prismuv.js (<4KB) + Fail-Open AdGuard', '单文件一行 JS (<4KB) + Fail-Open 广告防护')}</li>
                    <li className="flex items-center gap-2"><Check className="h-4 w-4 shrink-0 text-[var(--spec-human)]" />{tr('Sitemap Batch GEO, llms-full.txt & 5 Google AIO checks/mo', '全站 Sitemap GEO、llms-full.txt 与每月 5 次 Google AIO 引用探测')}</li>
                    <li className="flex items-center gap-2"><Check className="h-4 w-4 shrink-0 text-[var(--spec-human)]" />{tr('36-Tool MCP + Growth Copilot + Creem/Stripe RPV', '36 工具 MCP + Growth Copilot + 真实 RPV 归因')}</li>
                  </ul>
                </div>
                <Link
                  href={currentUser ? '/app' : '/login?mode=signup'}
                  onClick={() => emitSelfEvent('pricing_cta_clicked', { tier: 'free' })}
                  className="btn-primary mt-6 w-full"
                >
                  {currentUser ? tr('Open Dashboard', '进入控制台') : tr('Start Free Workspace', '免费创建账户')}
                </Link>
              </div>

              <div className="flex flex-col justify-between border-t-2 border-t-[#10F5A0] bg-[#0E1C31] p-6 text-[var(--chamber-ink)]">
                <div>
                  <h3 className="text-[17px] font-bold text-white">{tr('Fleet Pro Studio', '工具站矩阵商业版')}</h3>
                  <div className="font-display tabular mt-2 text-[2.2rem] font-bold text-[var(--chamber-emerald)]">
                    $19<span className="text-[14px] font-normal text-[var(--chamber-muted)]">/mo</span>
                  </div>
                  <p className="mt-1 max-w-[34ch] text-[13.5px] text-[#AFC8CF]">
                    {tr('Up to 25 sites · 2M events/mo · 90d retention via Creem or Stripe.', '支持 25 个站点、200 万事件/月、90 天留存，支持 Creem（支付宝）/ Stripe 开通。')}
                  </p>
                  <ul className="mt-5 space-y-2 text-[13.5px] text-[#C8DDE0]">
                    <li className="flex items-center gap-2"><Check className="h-4 w-4 shrink-0 text-[var(--chamber-emerald)]" />{tr('150 Google AIO + 30 ChatGPT Web checks/mo (24h dedupe)', '每月 150 次 Google AIO + 30 次 ChatGPT 联网引用（24h 智能去重）')}</li>
                    <li className="flex items-center gap-2"><Check className="h-4 w-4 shrink-0 text-[var(--chamber-emerald)]" />{tr('Creem & Stripe Verified RPV + AI Referral Attribution', 'Creem / Stripe 签名回调净收入与 ChatGPT RPV 归因')}</li>
                    <li className="flex items-center gap-2"><Check className="h-4 w-4 shrink-0 text-[var(--chamber-emerald)]" />{tr('Growth Copilot, 90d Rank/GEO Trends & 20 Webhooks', 'Growth Copilot、90 天排名/GEO 趋势与 20 路告警')}</li>
                  </ul>
                </div>
                <Link
                  href={currentUser ? '/app/settings?plan=pro#billing' : '/login?mode=signup&next=%2Fapp%2Fsettings%3Fplan%3Dpro%23billing'}
                  onClick={() => emitSelfEvent('pricing_cta_clicked', { tier: 'pro' })}
                  className="btn-emerald mt-6 w-full"
                >
                  {currentUser ? tr('Upgrade to Pro ($19/mo)', '前往开通 Pro ($19/月)') : tr('Start Pro Workspace', '注册并开通 Pro')}
                </Link>
              </div>

              <div className="flex flex-col justify-between p-6">
                <div>
                  <h3 className="text-[17px] font-bold text-white">{tr('AutoSite Network', '自动化站群闭环版')}</h3>
                  <div className="font-display tabular mt-2 text-[2.2rem] font-bold text-white">
                    $79<span className="text-[14px] font-normal text-[var(--ink-muted)]">/mo</span>
                  </div>
                  <p className="mt-1 max-w-[34ch] text-[13.5px] text-[var(--ink-secondary)]">
                    {tr('Up to 200 sites · 20M events/mo · 365d retention + AutoSite Hub Sync.', '最高 200 个站点、2,000 万事件/月、365 天留存与 AutoSite 中枢同步。')}
                  </p>
                  <ul className="mt-5 space-y-2 text-[13.5px] text-[var(--ink-secondary)]">
                    <li className="flex items-center gap-2"><Check className="h-4 w-4 shrink-0 text-[var(--spec-crawler)]" />{tr('800 Google AIO + 150 ChatGPT Web citation checks/mo', '每月 800 次 Google AIO + 150 次 ChatGPT 联网引用追踪')}</li>
                    <li className="flex items-center gap-2"><Check className="h-4 w-4 shrink-0 text-[var(--spec-crawler)]" />{tr('Clean UV Keyword ROI Feedback & 100 Webhooks', 'Clean UV 反向校准关键词 ROI 与 100 路告警通道')}</li>
                    <li className="flex items-center gap-2"><Check className="h-4 w-4 shrink-0 text-[var(--spec-crawler)]" />{tr('Public Share Boards (/live), CSV & Full REST/MCP', '内置可审计公开增长看板（/live）、CSV 导出与 MCP 自动化')}</li>
                  </ul>
                </div>
                <Link
                  href={currentUser ? '/app/settings?plan=enterprise#billing' : '/login?mode=signup&next=%2Fapp%2Fsettings%3Fplan%3Denterprise%23billing'}
                  onClick={() => emitSelfEvent('pricing_cta_clicked', { tier: 'enterprise' })}
                  className="btn-secondary mt-6 w-full"
                >
                  {currentUser ? tr('Upgrade to Enterprise ($79/mo)', '前往开通 Enterprise ($79/月)') : tr('Start Enterprise Workspace', '注册并开通企业版')}
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* FOOTER */}
      <footer className="border-t border-[var(--chamber-border)] bg-[var(--chamber-bg)] py-10 text-[13px] text-[var(--chamber-muted)]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-4">
            <PrismMark size={22} variant="dark" />
            <span>{tr('Prismatic Aurora Optical Observatory', 'PrismUV: 面向独立站与出海 SaaS 的真实流量统计与 GEO 增长平台')}</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/geo-audit" className="inline-flex min-h-[36px] items-center hover:text-white">{tr('GEO Audit', 'GEO 体检')}</Link>
            <Link href="/schema-checker" className="inline-flex min-h-[36px] items-center hover:text-white">Schema Checker</Link>
            <Link href="/utm-builder" className="inline-flex min-h-[36px] items-center hover:text-white">UTM Builder</Link>
            <Link href="/og-preview" className="inline-flex min-h-[36px] items-center hover:text-white">OG Preview</Link>
            <Link href="/bots" className="inline-flex min-h-[36px] items-center hover:text-white">{tr('AI Bots', 'AI 爬虫库')}</Link>
            <Link href="/integrations" className="inline-flex min-h-[36px] items-center hover:text-white">{tr('Integrations', '框架接入')}</Link>
            <Link href="/llms-txt-generator" className="inline-flex min-h-[36px] items-center hover:text-white">llms.txt Generator</Link>
            <Link href="/robots-txt-ai-checker" className="inline-flex min-h-[36px] items-center hover:text-white">robots.txt AI Checker</Link>
            <Link href="/mcp" className="inline-flex min-h-[36px] items-center hover:text-white">36 MCP Tools</Link>
            <Link href="/revenue-attribution" className="inline-flex min-h-[36px] items-center hover:text-white">Creem/Stripe RPV</Link>
            <Link href="/guides" className="inline-flex min-h-[36px] items-center hover:text-white">{tr('GEO Playbooks', 'GEO 手册')}</Link>
            <Link href="/ai-visibility" className="inline-flex min-h-[36px] items-center hover:text-white">{tr('AI Visibility', 'AI 可见性')}</Link>
            <Link href="/answer-engine-optimization" className="inline-flex min-h-[36px] items-center hover:text-white">AEO &amp; Citations</Link>
            <Link href="/adguard" className="inline-flex min-h-[36px] items-center hover:text-white">AdGuard IVT</Link>
            <Link href="/vs/plausible" className="inline-flex min-h-[36px] items-center hover:text-white">{tr('vs Plausible', '对比 Plausible')}</Link>
            <Link href="/vs/umami" className="inline-flex min-h-[36px] items-center hover:text-white">vs Umami</Link>
            <Link href="/vs/fathom" className="inline-flex min-h-[36px] items-center hover:text-white">vs Fathom</Link>
            <Link href="/vs/posthog" className="inline-flex min-h-[36px] items-center hover:text-white">vs PostHog</Link>
            <Link href="/vs/cloudflare-web-analytics" className="inline-flex min-h-[36px] items-center hover:text-white">vs Cloudflare</Link>
            <Link href="/vs/pvuv-ai" className="inline-flex min-h-[36px] items-center hover:text-white">vs PVUV.ai</Link>
            <Link href="/vs/profound" className="inline-flex min-h-[36px] items-center hover:text-white">vs Profound</Link>
            <Link href="/vs/ga4" className="inline-flex min-h-[36px] items-center hover:text-white">{tr('vs GA4', '对比 GA4')}</Link>
            <Link href="/docs" className="inline-flex min-h-[36px] items-center hover:text-white">{tr('Docs Portal', '用户文档')}</Link>
            <a href="/llms.txt" className="inline-flex min-h-[36px] items-center hover:text-white">/llms.txt</a>
            <a href="/llms-full.txt" className="inline-flex min-h-[36px] items-center hover:text-white">/llms-full.txt</a>
            <a href="/sitemap.xml" className="inline-flex min-h-[36px] items-center hover:text-white">sitemap.xml</a>
            <a href="/robots.txt" className="inline-flex min-h-[36px] items-center hover:text-white">robots.txt</a>
            <a href="/docs/prismuv-skill.md" className="inline-flex min-h-[36px] items-center hover:text-white">SKILL.md</a>
            <Link href="/press" className="inline-flex min-h-[36px] items-center hover:text-white">Press Kit</Link>
            <Link href="/live/prismuv" className="inline-flex min-h-[36px] items-center hover:text-white">{tr('Live Board', '实时公开看板')}</Link>
            <Link href="/about" className="inline-flex min-h-[36px] items-center hover:text-white">{tr('About', '关于我们')}</Link>
            <Link href="/contact" className="inline-flex min-h-[36px] items-center hover:text-white">{tr('Contact', '联系我们')}</Link>
            <Link href="/privacy" className="inline-flex min-h-[36px] items-center hover:text-white">{tr('Privacy', '隐私政策')}</Link>
            <Link href="/terms" className="inline-flex min-h-[36px] items-center hover:text-white">{tr('Terms', '服务条款')}</Link>
            {currentUser ? (
              <Link href="/app" className="inline-flex min-h-[36px] items-center hover:text-white">{tr('Observatory', '控制台')}</Link>
            ) : (
              <Link href="/login" className="inline-flex min-h-[36px] items-center hover:text-white">{tr('Sign In', '登录')}</Link>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
