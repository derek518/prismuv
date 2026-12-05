'use client';

import React from 'react';
import Link from 'next/link';
import { Bot, Download, Sparkles } from 'lucide-react';
import { AiVisibilityPanel } from '@/components/site/AiVisibilityPanel';
import { useI18n } from '@/components/I18nProvider';
import { csvExportUrl, formatCompact } from '@/lib/api';
import type { CrawlersResponse, PeriodKey, SiteConfig } from '@/lib/types';

interface SiteAiVisibilityTabProps {
  site: SiteConfig;
  period: PeriodKey;
  crawlers: CrawlersResponse | null;
}

export function SiteAiVisibilityTab({ site, period, crawlers }: SiteAiVisibilityTabProps) {
  const { tr } = useI18n();
  const edgeList = crawlers?.edge_crawlers || [];
  const aiRefs = crawlers?.ai_referrals || [];

  return (
    <div className="space-y-6">
      {/* Answer Engine Citation Tracker Directly Above the Fold */}
      <AiVisibilityPanel site={site} />

      {/* Edge AI Crawlers & Human Referrals */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="panel overflow-hidden">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-5 py-3.5">
            <div className="flex items-center gap-2">
              <Bot className="h-4 w-4 text-[var(--spec-crawler)]" />
              <h2 className="text-[15.5px] font-semibold">
                {tr('Edge AI & Search Crawlers', '边缘 AI 与搜索引擎爬虫')}
              </h2>
            </div>
            <a href={csvExportUrl(site.site_id, 'crawlers', period)} className="btn-secondary text-[12px]">
              <Download className="h-3.5 w-3.5" />
              CSV
            </a>
          </div>

          {edgeList.length === 0 ? (
            <div className="space-y-2 p-6 text-[13px] text-[var(--ink-secondary)]">
              <div className="font-semibold text-[var(--ink-primary)]">
                {tr('No server-side AI crawler hits recorded in this window yet.', '当前时间窗口暂无服务端 AI 爬虫记录。')}
              </div>
              <p className="text-[12.5px] leading-relaxed text-[var(--ink-muted)]">
                {tr(
                  'HTML bots like OAI-SearchBot and ClaudeBot rarely execute browser JS. Forward crawler hits via Cloudflare Worker or Nginx to /t/edge using your per-site PRISMUV_EDGE_SECRET.',
                  'OAI-SearchBot、ClaudeBot 等大多只拉取 HTML 而不执行前端 JS；建议通过 Worker 或 Nginx 对接 /t/edge 采集实时抓取频次。'
                )}
              </p>
              <Link
                href={`/app/sites/${site.site_id}?tab=integrate`}
                className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-[var(--spec-crawler)] hover:underline"
              >
                {tr('View Site Credentials & Edge Secret ->', '前往站点配置获取 PRISMUV_EDGE_SECRET ->')}
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-hairline)] text-[13px]">
              {edgeList.map((c) => (
                <div key={c.crawler} className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-[var(--ink-primary)]">{c.crawler}</div>
                    <div className="font-mono text-[11.5px] text-[var(--ink-muted)]">
                      {c.category} · {c.unique_paths} {tr('paths', '个路径')}
                    </div>
                  </div>
                  <div className="tabular shrink-0 font-mono font-semibold text-[var(--spec-crawler)]">
                    {formatCompact(c.hits)} {tr('hits', '次')}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="panel overflow-hidden">
          <div className="flex items-center gap-2 border-b border-[var(--border-hairline)] px-5 py-3.5">
            <Sparkles className="h-4 w-4 text-[var(--spec-human)]" />
            <h2 className="text-[15.5px] font-semibold">
              {tr('AI Engine Human Referrals & Conversions', '大模型引用带来的人类访客与转化')}
            </h2>
          </div>

          {aiRefs.length === 0 ? (
            <div className="space-y-2 p-6 text-[13px] text-[var(--ink-secondary)]">
              <div className="font-semibold text-[var(--ink-primary)]">
                {tr('No human clicks from ChatGPT, Perplexity, or Claude yet.', '暂未观察到 ChatGPT / Perplexity / Claude 引流人类访客。')}
              </div>
              <p className="text-[12.5px] leading-relaxed text-[var(--ink-muted)]">
                {tr(
                  'Make sure /llms.txt <= 8 KB, standalone JSON-LD schemas, and explicit OAI-SearchBot Allow rules are passing inside GEO & Sitemap Audit.',
                  '建议在 GEO 体检中确保 /llms.txt <= 8 KB、独立 JSON-LD 完整且放行 OAI-SearchBot，随后通过 IndexNow 推送核心页。'
                )}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-hairline)] text-[13px]">
              {aiRefs.map((r) => (
                <div key={r.source} className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <span className="font-semibold capitalize text-[var(--ink-primary)]">{r.source}</span>
                  <span className="tabular font-mono text-[12.5px]">
                    {formatCompact(r.clean_uv)} UV ·{' '}
                    <span className="font-semibold text-[var(--spec-human)]">
                      {r.conversion_rate}% {tr('conv', '转化')}
                    </span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
