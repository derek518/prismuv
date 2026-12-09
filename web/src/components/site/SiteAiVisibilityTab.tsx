'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Bot, Download, ShieldAlert, ShieldCheck, Sparkles } from 'lucide-react';
import { AiVisibilityPanel } from '@/components/site/AiVisibilityPanel';
import { useI18n } from '@/components/I18nProvider';
import { csvExportUrl, formatCompact } from '@/lib/api';
import { formatBrandSource } from '@/lib/localize-ui';
import type { CrawlersResponse, PeriodKey, SiteConfig } from '@/lib/types';

interface SiteAiVisibilityTabProps {
  site: SiteConfig;
  period: PeriodKey;
  crawlers: CrawlersResponse | null;
  onCoachRefresh?: () => void;
}

type CrawlerFilter = 'all' | 'ai_search' | 'ai_training' | 'fake_crawler' | 'search_seo';

export function SiteAiVisibilityTab({ site, period, crawlers, onCoachRefresh }: SiteAiVisibilityTabProps) {
  const { lang, tr } = useI18n();
  const [filter, setFilter] = useState<CrawlerFilter>('all');

  const edgeList = crawlers?.edge_crawlers || [];
  const aiRefs = crawlers?.ai_referrals || [];

  const counts = useMemo(() => {
    const base = {
      all: 0,
      ai_search: 0,
      ai_training: 0,
      fake_crawler: 0,
      search_seo: 0,
    };
    for (const row of edgeList) {
      base.all += row.hits;
      if (row.category === 'ai_search') base.ai_search += row.hits;
      else if (row.category === 'ai_training') base.ai_training += row.hits;
      else if (row.category === 'fake_crawler') base.fake_crawler += row.hits;
      else if (row.category === 'search_engine' || row.category === 'seo_crawler') base.search_seo += row.hits;
    }
    return base;
  }, [edgeList]);

  const filteredCrawlers = useMemo(() => {
    if (filter === 'all') return edgeList;
    if (filter === 'search_seo') {
      return edgeList.filter((r) => r.category === 'search_engine' || r.category === 'seo_crawler');
    }
    return edgeList.filter((r) => r.category === filter);
  }, [edgeList, filter]);

  const getBadgeMeta = (category: string) => {
    switch (category) {
      case 'ai_search':
        return {
          label: tr('AI Search · Live Answer Fetcher', 'AI 实时搜索 · 为用户现查回答'),
          tooltip: tr(
            'Official AI assistant fetcher reading your page right now to cite or summarize in live user answers.',
            '官方 AI 助手实时抓取你的网页，用来在用户提问时直接给出参考与链接。'
          ),
          cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
        };
      case 'ai_training':
        return {
          label: tr('AI Training · Dataset Crawler', '模型训练 · 收录语料'),
          tooltip: tr(
            'Official AI company crawler indexing web pages for future AI model training.',
            'AI 公司用于收集未来大模型训练语料的官方爬虫。'
          ),
          cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/25',
        };
      case 'fake_crawler':
        return {
          label: tr('Fake Bot · IP Didn’t Match Official Owner', '伪装假爬虫 · IP 非官方'),
          tooltip: tr(
            'An unauthorized scraper pretending to be an official AI or search bot — its IP and network did not match the real company range.',
            '冒充官方 AI 或搜索引擎名义来抓站的不明脚本（已比对官方 IP 段/ASN 发现不匹配）。'
          ),
          cls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
        };
      case 'search_engine':
        return {
          label: tr('Search Engine Indexer', '搜索引擎索引'),
          tooltip: tr(
            'Traditional search engine indexing bot such as Googlebot or Bingbot.',
            'Googlebot、Bingbot 等传统搜索引擎官方抓取爬虫。'
          ),
          cls: 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/20',
        };
      case 'seo_crawler':
        return {
          label: tr('SEO Tool Bot', 'SEO 工具爬虫'),
          tooltip: tr(
            'Third-party SEO or AI monitoring crawler (e.g. AhrefsBot, SemrushBot, ProfoundBot).',
            '第三方 SEO 或 AI 监测工具发起的抓取（如 AhrefsBot、SemrushBot、ProfoundBot）。'
          ),
          cls: 'bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/20',
        };
      default:
        return {
          label: tr('Automated Script', '自动化脚本'),
          tooltip: tr('Unclassified automated bot request.', '未归入官方名单的自动化爬虫请求。'),
          cls: 'bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/20',
        };
    }
  };

  return (
    <div className="space-y-6">
      {/* Answer Engine Citation Tracker Directly Above the Fold */}
      <AiVisibilityPanel site={site} onCoachRefresh={onCoachRefresh} />

      {/* Edge AI Crawlers & Human Referrals */}
      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <section className="panel overflow-hidden">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-hairline)] px-5 py-3.5 sm:flex-nowrap">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <Bot className="h-4 w-4 text-[var(--spec-crawler)]" />
                <h2 className="text-[15.5px] font-semibold">
                  {tr('Verified AI Crawlers & Fake Bot Radar', '官方 AI 爬虫与假爬虫识别雷达')}
                </h2>
              </div>
              <p className="mt-0.5 text-[12px] text-[var(--ink-muted)]">
                {tr(
                  'See which official AI engines actually read your pages — and spot fake scrapers pretending to be ChatGPT or Googlebot.',
                  '看清哪些官方 AI 引擎真正在读你的网页，并自动揪出冒充 ChatGPT 或 Googlebot 的假爬虫。'
                )}
              </p>
            </div>
            <a href={csvExportUrl(site.site_id, 'crawlers', period)} className="btn-secondary shrink-0 text-[12px]">
              <Download className="h-3.5 w-3.5" />
              CSV
            </a>
          </div>

          {edgeList.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--border-hairline)] bg-black/[0.02] px-4 py-2.5 text-[11.5px]">
              {(
                [
                  { id: 'all', label: tr('All', '全部'), count: counts.all },
                  { id: 'ai_search', label: tr('AI Search', 'AI 搜索引用'), count: counts.ai_search },
                  { id: 'ai_training', label: tr('AI Training', '模型训练'), count: counts.ai_training },
                  { id: 'fake_crawler', label: tr('Fake / Imposters', '伪装假爬虫'), count: counts.fake_crawler },
                  { id: 'search_seo', label: tr('Search & SEO', '搜索与 SEO'), count: counts.search_seo },
                ] as const
              ).map((tab) => {
                const active = filter === tab.id;
                const isFake = tab.id === 'fake_crawler' && tab.count > 0;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilter(tab.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium transition-colors ${
                      active
                        ? 'border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--bg-canvas)]'
                        : isFake
                          ? 'border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-300'
                          : 'border-[var(--border-hairline)] bg-transparent text-[var(--ink-secondary)] hover:border-[var(--ink-muted)]'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span className="tabular font-mono text-[10.5px] opacity-80">{formatCompact(tab.count)}</span>
                  </button>
                );
              })}
            </div>
          )}

          {edgeList.length === 0 ? (
            <div className="space-y-2 p-6 text-[13px] text-[var(--ink-secondary)]">
              <div className="font-semibold text-[var(--ink-primary)]">
                {tr('No server-side AI crawler hits recorded in this window yet.', '当前时间窗口暂无服务端 AI 爬虫记录。')}
              </div>
              <p className="text-[12.5px] leading-relaxed text-[var(--ink-muted)]">
                {tr(
                  'HTML bots like OAI-SearchBot and ClaudeBot rarely execute browser JS. Forward crawler hits via Cloudflare Worker or Nginx to /t/edge using your per-site PRISMUV_EDGE_SECRET — we automatically verify official IP ranges to catch imposters.',
                  'OAI-SearchBot、ClaudeBot 等大多只拉取 HTML 而不执行前端 JS；建议通过 Worker 或 Nginx 对接 /t/edge，系统会自动比对官方 IP 段区分真爬虫与伪装假爬虫。'
                )}
              </p>
              <Link
                href={`/app/sites/${site.site_id}?tab=integrate`}
                className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-[var(--spec-crawler)] hover:underline"
              >
                {tr('View Site Credentials & Edge Secret ->', '前往站点配置获取 PRISMUV_EDGE_SECRET ->')}
              </Link>
            </div>
          ) : filteredCrawlers.length === 0 ? (
            <div className="p-6 text-center text-[12.5px] text-[var(--ink-muted)]">
              {tr('No crawlers matched this category filter.', '该分类下暂无爬虫记录。')}
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-hairline)] text-[13px]">
              {filteredCrawlers.map((c) => {
                const badge = getBadgeMeta(c.category);
                const isFake = c.category === 'fake_crawler';
                return (
                  <div key={`${c.crawler}:${c.category}`} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {isFake ? (
                          <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-rose-500" />
                        ) : (
                          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                        )}
                        <span className="truncate font-semibold text-[var(--ink-primary)]">{c.crawler}</span>
                        <span
                          title={badge.tooltip}
                          className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10.5px] font-medium ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      </div>
                      <div className="font-mono text-[11.5px] text-[var(--ink-muted)]">
                        {c.unique_paths} {tr('unique pages read', '个不同页面')}
                      </div>
                    </div>
                    <div
                      className={`tabular shrink-0 font-mono font-semibold ${
                        isFake ? 'text-rose-500' : 'text-[var(--spec-crawler)]'
                      }`}
                    >
                      {formatCompact(c.hits)} {tr('hits', '次')}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="panel overflow-hidden">
          <div className="flex items-center gap-2 border-b border-[var(--border-hairline)] px-5 py-3.5">
            <Sparkles className="h-4 w-4 text-[var(--spec-human)]" />
            <div>
              <h2 className="text-[15.5px] font-semibold">
                {tr('Real Human Visitors From AI Citations', '大模型推荐带来的真实人类访客')}
              </h2>
              <p className="mt-0.5 text-[12px] text-[var(--ink-muted)]">
                {tr(
                  'Actual humans who clicked a link to your site inside ChatGPT, Perplexity, or Claude.',
                  '真正在 ChatGPT、Perplexity 或 Claude 回答里点击链接进站的干净人类访客与转化率。'
                )}
              </p>
            </div>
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
            <>
              <div className="divide-y divide-[var(--border-hairline)] text-[13px]">
                {aiRefs.map((r) => (
                  <div key={r.source} className="flex items-center justify-between gap-3 px-4 py-2.5">
                    <span className="font-semibold text-[var(--ink-primary)]">{formatBrandSource(r.source, lang)}</span>
                    <span className="tabular font-mono text-[12.5px]">
                      {formatCompact(r.clean_uv)} UV ·{' '}
                      <span className="font-semibold text-[var(--spec-human)]">
                        {r.conversion_rate}% {tr('conv', '转化')}
                      </span>
                    </span>
                  </div>
                ))}
              </div>
              {aiRefs.length < 3 && (
                <div className="border-t border-[var(--border-hairline)] bg-black/[0.015] px-5 py-4 text-[12px] text-[var(--ink-secondary)]">
                  <div className="font-semibold text-[var(--ink-primary)]">
                    {tr('How to Grow AI Citations & Referral Traffic', '如何进一步提升 AI 回答引用与真实引流')}
                  </div>
                  <ul className="mt-2 space-y-1.5 leading-relaxed text-[var(--ink-muted)]">
                    <li>
                      •{' '}
                      {tr(
                        'Pass /llms.txt <= 8 KB, /llms-full.txt & standalone JSON-LD checks in GEO Audit.',
                        '在 GEO 全站体检中保持 /llms.txt <= 8 KB、/llms-full.txt 与独立 JSON-LD 全绿。'
                      )}
                    </li>
                    <li>
                      •{' '}
                      {tr(
                        'Add concise Q&A & comparison tables targeting uncited prompts above.',
                        '针对上方「未引用」买家提问，在对应核心工具页补充结构化对比表与 FAQ。'
                      )}
                    </li>
                    <li>
                      •{' '}
                      {tr(
                        'Seed third-party authority threads on Reddit, GitHub & Product Hunt that AI search pulls from.',
                        '在 Reddit、GitHub、Product Hunt 等大模型高频引用来源铺设口碑讨论与实测外链。'
                      )}
                    </li>
                  </ul>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
