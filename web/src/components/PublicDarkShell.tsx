'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ChevronDown, Languages, Menu, X } from 'lucide-react';
import { PrismMark } from '@/components/PrismMark';
import { useI18n } from '@/components/I18nProvider';

export interface PublicFaqItem {
  qEn: string;
  qZh: string;
  aEn: string;
  aZh: string;
}

export function trackPublicEvent(eventName: string, props?: Record<string, unknown>) {
  try {
    const w = window as unknown as {
      prismuv?: (...a: unknown[]) => void;
      pvuv?: (...a: unknown[]) => void;
    };
    (w.prismuv || w.pvuv)?.('event', eventName, props || {});
  } catch {}
}

function renderAtSegments(chunk: string, keyPrefix: string) {
  if (!chunk.includes('@')) return chunk;
  const parts = chunk.split('@');
  return parts.map((part, idx) => (
    <React.Fragment key={`${keyPrefix}-${idx}`}>
      {idx > 0 && <span>@</span>}
      {part}
    </React.Fragment>
  ));
}

export function SafeAtText({ text }: { text: string }) {
  if (!text.includes('`')) {
    if (!text.includes('@')) return <>{text}</>;
    return <>{renderAtSegments(text, 'plain')}</>;
  }
  const codeParts = text.split(/`([^`]+)`/g);
  return (
    <>
      {codeParts.map((part, idx) =>
        idx % 2 === 1 ? (
          <code
            key={`code-${idx}`}
            className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[0.9em] text-[#E6F8F5]"
          >
            {renderAtSegments(part, `c-${idx}`)}
          </code>
        ) : (
          <React.Fragment key={`txt-${idx}`}>{renderAtSegments(part, `t-${idx}`)}</React.Fragment>
        )
      )}
    </>
  );
}

export function PublicDarkShell({
  activePath,
  ctaSource,
  children,
}: {
  activePath: string;
  ctaSource: string;
  children: React.ReactNode;
}) {
  const { lang, toggleLang, tr } = useI18n();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = [
    { href: '/', label: tr('Home', '首页') },
    { href: '/demo', label: tr('Live Demo', '在线演示') },
    { href: '/geo-audit', label: tr('GEO Audit', 'GEO 体检') },
    { href: '/utm-builder', label: 'UTM Builder' },
    { href: '/og-preview', label: 'OG Preview' },
    { href: '/bots', label: tr('AI Bots', 'AI 爬虫库') },
    { href: '/mcp', label: 'MCP' },
    { href: '/guides', label: tr('Guides', '实战手册') },
    { href: '/integrations', label: tr('Setup', '接入') },
  ] as const;

  return (
    <div data-theme="darkroom" className="min-h-screen bg-[#050914] text-[#EEF6F5]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-[#070F1E] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[#10F5A0] focus:ring-2 focus:ring-[#10F5A0]"
      >
        {tr('Skip to main content', '跳到主要内容')}
      </a>
      <header className="border-b border-[#14253B] bg-[#070F1E]">
        <div className="mx-auto flex max-w-6xl flex-nowrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-4 xl:gap-5">
            <Link href="/" className="inline-flex min-h-[40px] shrink-0 items-center hover:opacity-90">
              <PrismMark size={24} variant="dark" />
            </Link>
            <nav aria-label={tr('Primary site navigation', '站点主导航')} className="hidden min-w-0 items-center gap-1.5 text-[13px] font-medium text-[#A4C1CA] lg:flex xl:gap-2.5">
              {navItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`${
                    item.href === '/' ? 'hidden xl:inline-flex' : 'inline-flex'
                  } min-h-[36px] shrink-0 items-center whitespace-nowrap rounded-md px-2 transition-colors ${
                    activePath === item.href || (item.href !== '/' && activePath.startsWith(`${item.href}/`))
                      ? 'bg-white/10 font-semibold text-[#10F5A0]'
                      : 'hover:text-white'
                  }`}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={toggleLang}
              className="hidden sm:inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[12.5px] font-medium text-[#EBF4F3] hover:bg-white/10"
            >
              <Languages className="h-3.5 w-3.5 text-[#10F5A0]" />
              <span>{lang === 'en' ? '中文' : 'EN'}</span>
            </button>
            <Link
              href="/app/sites/new"
              onClick={() => trackPublicEvent('public_cta_clicked', { source: ctaSource, tier: 'header_signup' })}
              className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#10F5A0] px-3.5 sm:px-4 py-1.5 text-[12.5px] font-bold text-[#031510] hover:opacity-90"
            >
              {tr('Try Free', '免费试用')}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-expanded={mobileOpen}
              aria-label={tr('Open navigation menu', '打开站点导航')}
              className="inline-flex min-h-[38px] shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 px-2.5 text-[#EBF4F3] hover:bg-white/10 lg:hidden"
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>
        {mobileOpen && (
          <nav
            aria-label={tr('Mobile navigation', '移动端导航')}
            className="mx-auto grid max-w-6xl grid-cols-2 gap-1.5 border-t border-[#14253B] px-4 py-3 text-[13px] font-medium text-[#C8DDE0] sm:px-6 lg:hidden"
          >
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`inline-flex min-h-[38px] items-center rounded-md px-2.5 py-1.5 ${
                  activePath === item.href || (item.href !== '/' && activePath.startsWith(`${item.href}/`))
                    ? 'bg-white/10 font-semibold text-[#10F5A0]'
                    : 'hover:bg-white/5 hover:text-white'
                }`}
              >
                {item.label}
              </Link>
            ))}
            <div className="col-span-2 mt-1 flex items-center justify-between gap-2 border-t border-white/10 pt-2.5 sm:hidden">
              <button
                type="button"
                onClick={toggleLang}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[12px] font-medium text-[#EBF4F3] hover:bg-white/10"
              >
                <Languages className="h-3.5 w-3.5 text-[#10F5A0]" />
                <span>{lang === 'en' ? '切换中文' : 'English'}</span>
              </button>
            </div>
          </nav>
        )}
      </header>

      <main id="main-content" className="mx-auto max-w-6xl space-y-14 px-4 py-10 sm:px-6 sm:py-12">{children}</main>

      <footer className="border-t border-[#14253B] bg-[#040812] py-8 text-[13px] text-[#8FB0BA]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 sm:px-6">
          <span>
            PrismUV · {tr('Pure Human Analytics, AdGuard Shield & GEO Radar', '面向独立站与出海 SaaS 的真实统计与 GEO 平台')}
          </span>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            <Link href="/" className="inline-flex min-h-[32px] items-center py-1 hover:text-white">{tr('Home', '首页')}</Link>
            <Link href="/demo" className="inline-flex min-h-[32px] items-center py-1 hover:text-white">{tr('Live Demo', '在线演示')}</Link>
            <Link href="/geo-audit" className="inline-flex min-h-[32px] items-center py-1 hover:text-white">{tr('GEO Audit', 'GEO 体检')}</Link>
            <Link href="/adsense-ivt-checker" className="inline-flex min-h-[32px] items-center py-1 hover:text-white">AdSense IVT Checker</Link>
            <Link href="/llms-txt-generator" className="inline-flex min-h-[32px] items-center py-1 hover:text-white">llms.txt Generator</Link>
            <Link href="/robots-txt-ai-checker" className="inline-flex min-h-[32px] items-center py-1 hover:text-white">robots.txt AI Checker</Link>
            <Link href="/schema-checker" className="inline-flex min-h-[32px] items-center py-1 hover:text-white">Schema Checker</Link>
            <Link href="/utm-builder" className="inline-flex min-h-[32px] items-center py-1 hover:text-white">UTM Builder</Link>
            <Link href="/og-preview" className="inline-flex min-h-[32px] items-center py-1 hover:text-white">OG Preview</Link>
            <Link href="/bots" className="inline-flex min-h-[32px] items-center py-1 hover:text-white">{tr('AI Bots Directory', 'AI 爬虫百科')}</Link>
            <Link href="/integrations" className="inline-flex min-h-[32px] items-center py-1 hover:text-white">{tr('Integrations', '框架接入')}</Link>
            <Link href="/integrations/wordpress" className="inline-flex min-h-[32px] items-center py-1 hover:text-white">WordPress Plugin</Link>
            <Link href="/integrations/chrome-extension" className="inline-flex min-h-[32px] items-center py-1 hover:text-white">Chrome GEO Extension</Link>
            <Link href="/integrations/vercel" className="inline-flex min-h-[32px] items-center py-1 hover:text-white">Vercel /_t Proxy</Link>
            <Link href="/mcp" className="inline-flex min-h-[32px] items-center py-1 hover:text-white">36 MCP Tools</Link>
            <Link href="/revenue-attribution" className="inline-flex min-h-[32px] items-center py-1 hover:text-white">Creem/Stripe RPV</Link>
            <Link href="/guides" className="inline-flex min-h-[32px] items-center py-1 hover:text-white">{tr('GEO Guides', 'GEO 手册')}</Link>
            <Link href="/guides/ai-crawler-referral-ratio-adsense-ivt-2026-benchmark" className="inline-flex min-h-[32px] items-center py-1 hover:text-white">2026 IVT &amp; AI Benchmark</Link>
            <Link href="/ai-visibility" className="inline-flex min-h-[32px] items-center py-1 hover:text-white">{tr('AI Visibility', 'AI 可见性')}</Link>
            <Link href="/answer-engine-optimization" className="inline-flex min-h-[32px] items-center py-1 hover:text-white">AEO &amp; Citations</Link>
            <Link href="/adguard" className="inline-flex min-h-[32px] items-center py-1 hover:text-white">AdGuard IVT</Link>
            <Link href="/vs/plausible" className="inline-flex min-h-[32px] items-center py-1 hover:text-white">{tr('vs Plausible', '对比 Plausible')}</Link>
            <Link href="/vs/umami" className="inline-flex min-h-[32px] items-center py-1 hover:text-white">vs Umami</Link>
            <Link href="/vs/fathom" className="inline-flex min-h-[32px] items-center py-1 hover:text-white">vs Fathom</Link>
            <Link href="/vs/posthog" className="inline-flex min-h-[32px] items-center py-1 hover:text-white">vs PostHog</Link>
            <Link href="/vs/datafast" className="inline-flex min-h-[32px] items-center py-1 hover:text-white">vs DataFast</Link>
            <Link href="/vs/rybbit" className="inline-flex min-h-[32px] items-center py-1 hover:text-white">vs Rybbit</Link>
            <Link href="/vs/peec-ai" className="inline-flex min-h-[32px] items-center py-1 hover:text-white">vs Peec AI</Link>
            <Link href="/vs/otterly" className="inline-flex min-h-[32px] items-center py-1 hover:text-white">vs Otterly.AI</Link>
            <Link href="/vs/clickcease" className="inline-flex min-h-[32px] items-center py-1 hover:text-white">vs ClickCease</Link>
            <Link href="/vs/ahrefs-web-analytics" className="inline-flex min-h-[32px] items-center py-1 hover:text-white">vs Ahrefs Analytics</Link>
            <Link href="/vs/pvuv-ai" className="inline-flex min-h-[32px] items-center py-1 hover:text-white">vs PVUV.ai</Link>
            <Link href="/vs/profound" className="inline-flex min-h-[32px] items-center py-1 hover:text-white">vs Profound</Link>
            <Link href="/vs/ga4" className="inline-flex min-h-[32px] items-center py-1 hover:text-white">{tr('vs GA4', '对比 GA4')}</Link>
            <Link href="/docs" className="inline-flex min-h-[32px] items-center py-1 hover:text-white">{tr('Docs', '文档')}</Link>
            <Link href="/press" className="inline-flex min-h-[32px] items-center py-1 hover:text-white">Press Kit</Link>
            <Link href="/live/prismuv" className="inline-flex min-h-[32px] items-center py-1 hover:text-white">{tr('Live Board', '实时公开看板')}</Link>
            <a href="/llms.txt" className="inline-flex min-h-[32px] items-center py-1 hover:text-white">/llms.txt</a>
            <a href="/llms-full.txt" className="inline-flex min-h-[32px] items-center py-1 hover:text-white">/llms-full.txt</a>
            <Link href="/about" className="inline-flex min-h-[32px] items-center py-1 hover:text-white">{tr('About', '关于我们')}</Link>
            <Link href="/contact" className="inline-flex min-h-[32px] items-center py-1 hover:text-white">{tr('Contact', '联系我们')}</Link>
            <Link href="/privacy" className="inline-flex min-h-[32px] items-center py-1 hover:text-white">{tr('Privacy', '隐私政策')}</Link>
            <Link href="/terms" className="inline-flex min-h-[32px] items-center py-1 hover:text-white">{tr('Terms', '服务条款')}</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

export function PublicFaqSection({
  heading,
  faqs,
}: {
  heading: string;
  faqs: PublicFaqItem[];
}) {
  const { lang } = useI18n();
  return (
    <section className="space-y-5">
      <h2 className="font-display text-[1.55rem] font-bold text-white">{heading}</h2>
      <div className="panel divide-y divide-[#14253B] overflow-hidden">
        {faqs.map((item, idx) => (
          <details key={item.qEn} open={idx === 0} className="group">
            <summary className="flex min-h-[52px] w-full cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-left font-semibold text-white hover:bg-[#0D1A2D] [&::-webkit-details-marker]:hidden">
              <span className="text-[14.5px]"><SafeAtText text={lang === 'zh' ? item.qZh : item.qEn} /></span>
              <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" />
            </summary>
            <div className="max-w-[74ch] px-5 pb-4 text-[14px] leading-relaxed text-[#B4CAD1] [overflow-wrap:anywhere]">
              <p className="m-0"><SafeAtText text={lang === 'zh' ? item.aZh : item.aEn} /></p>
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}
