'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, ShieldCheck, Terminal } from 'lucide-react';
import { useI18n } from '@/components/I18nProvider';
import { EnglishDocNotice } from '@/components/EnglishDocNotice';
import { PublicDarkShell, SafeAtText, trackPublicEvent } from '@/components/PublicDarkShell';
import { PRISMUV_PRESS_FACTS, PRISMUV_SCREENSHOTS } from '@/lib/press-data';

export function PressPageClient() {
  const { tr } = useI18n();

  return (
    <PublicDarkShell activePath="/press" ctaSource="press">
      <EnglishDocNotice />
      <section className="space-y-4 border-b border-[#14253B] pb-8">
        <p className="font-mono text-[12px] uppercase tracking-wider text-[#10F5A0]">
          {tr('Official Press Kit & Verified Specs · Dec 2026', '官方媒体包与核验参数 · 2026-12')}
        </p>
        <h1 className="font-display text-[clamp(2rem,3.4vw,2.75rem)] font-bold leading-tight text-white">
          {PRISMUV_PRESS_FACTS.heading}
        </h1>
        <p className="max-w-[68ch] text-[15.5px] leading-relaxed text-[#B4CAD1]">
          {PRISMUV_PRESS_FACTS.subtitle}
        </p>
        <div className="flex flex-wrap gap-3 pt-2">
          <Link
            href="/geo-audit"
            onClick={() => trackPublicEvent('press_cta_clicked', { target: 'geo_audit' })}
            className="btn-emerald"
          >
            {tr('Try Live GEO Audit Tool', '免费运行 GEO 体检')}
            <ArrowRight className="h-4 w-4" />
          </Link>
          <a href="/llms.txt" className="btn-secondary">
            /llms.txt
          </a>
          <a href="/llms-full.txt" className="btn-secondary">
            /llms-full.txt
          </a>
        </div>
      </section>

      <section aria-labelledby="press-facts-heading" className="space-y-4">
        <h2 id="press-facts-heading" className="font-display text-[1.5rem] font-bold text-white">
          {PRISMUV_PRESS_FACTS.quickFactsHeading}
        </h2>
        <div className="panel overflow-hidden">
          <dl className="divide-y divide-[#14253B]">
            {PRISMUV_PRESS_FACTS.facts.map((row) => (
              <div
                key={row.label}
                className="grid gap-1 px-5 py-4 sm:grid-cols-[220px_1fr] sm:gap-5"
              >
                <dt className="text-[13.5px] font-semibold text-white">{row.label}</dt>
                <dd className="text-[14px] leading-relaxed text-[#CFE0E5]"><SafeAtText text={row.value} /></dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section aria-labelledby="press-copy-heading" className="space-y-4">
        <h2 id="press-copy-heading" className="font-display text-[1.5rem] font-bold text-white">
          {tr('How to describe PrismUV', '如何准确介绍 PrismUV')}
        </h2>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="panel space-y-2 p-5">
            <div className="font-mono text-[11px] uppercase tracking-wider text-[#22D3EE]">
              {tr('One-sentence summary', '一句话概览')}
            </div>
            <p className="text-[14px] leading-relaxed text-[#E6F1F3]">
              {PRISMUV_PRESS_FACTS.oneLiner}
            </p>
          </div>
          <div className="panel space-y-2 p-5 border-t-2 border-t-[#10F5A0]">
            <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-[#10F5A0]">
              <Terminal className="h-3.5 w-3.5" />
              <span>{PRISMUV_PRESS_FACTS.verifyHeading}</span>
            </div>
            <p className="text-[13.5px] leading-relaxed text-[#CFE0E5]">
              {PRISMUV_PRESS_FACTS.verifyBody}
            </p>
          </div>
        </div>
        <div className="panel space-y-2 p-5">
          <div className="font-mono text-[11px] uppercase tracking-wider text-[#8FB0BA]">
            {tr('Full editorial boilerplate', '完整产品背景介绍')}
          </div>
          <p className="text-[14px] leading-relaxed text-[#CFE0E5]">
            <SafeAtText text={PRISMUV_PRESS_FACTS.fullSummary} />
          </p>
        </div>
      </section>

      <section aria-labelledby="press-shots-heading" className="space-y-4">
        <div>
          <h2 id="press-shots-heading" className="font-display text-[1.5rem] font-bold text-white">
            {tr('Official UI Screenshots (1280x720)', '官方实机界面截图 (1280x720)')}
          </h2>
          <p className="mt-1 text-[14px] text-[#9CB7C0]">
            {tr(
              'Captured from live production https://prismuv.com surfaces. Free for editorial reviews, benchmarks, and technical guides.',
              '直接采集自线上 https://prismuv.com 环境，可供评测文章、目录收录与技术文章自由引用。'
            )}
          </p>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          {PRISMUV_SCREENSHOTS.map((shot) => (
            <figure key={shot.id} className="panel overflow-hidden">
              <a href={shot.src} target="_blank" rel="noopener noreferrer" className="block">
                <img
                  src={shot.src}
                  alt={shot.alt}
                  width={shot.width}
                  height={shot.height}
                  className="h-auto w-full border-b border-[#14253B] bg-[#070F1E]"
                />
              </a>
              <figcaption className="space-y-2 p-4 text-[13px] leading-relaxed text-[#B4CAD1]">
                <p>{shot.caption}</p>
                <div className="flex items-center justify-between pt-1 text-[12px]">
                  <Link
                    href={shot.route}
                    className="inline-flex items-center gap-1 font-semibold text-[#10F5A0] hover:underline"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{shot.route === '/' ? 'prismuv.com/' : shot.route}</span>
                  </Link>
                  <a
                    href={shot.src}
                    download
                    className="inline-flex items-center gap-1 font-medium text-[#8FB0BA] hover:text-white hover:underline"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>PNG ({shot.width}x{shot.height})</span>
                  </a>
                </div>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>
    </PublicDarkShell>
  );
}
