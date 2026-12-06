'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Bot, Check, Copy, Cpu, Search, Terminal } from 'lucide-react';
import { useI18n } from '@/components/I18nProvider';
import { PublicDarkShell, PublicFaqSection, trackPublicEvent, type PublicFaqItem } from '@/components/PublicDarkShell';

type McpDomain = 'all' | 'fleet' | 'geo' | 'ai_seo' | 'adguard' | 'revenue';

interface McpToolItem {
  name: string;
  domain: Exclude<McpDomain, 'all'>;
  access: 'read' | 'write';
  desc: string;
  prompt: string;
}

const MCP_TOOLS_CATALOG: McpToolItem[] = [
  { name: 'list_sites', domain: 'fleet', access: 'read', desc: 'List workspace properties with site_id, domains, AdGuard mode, and primary goals.', prompt: 'List all my PrismUV sites and summarize their AdGuard protection modes.' },
  { name: 'create_site', domain: 'fleet', access: 'write', desc: 'Create a tracked site and return its site_id, 1-line script tag, and PRISMUV_EDGE_SECRET.', prompt: 'Create a new PrismUV site for example.com and give me its 1-line script snippet.' },
  { name: 'get_fleet_overview', domain: 'fleet', access: 'read', desc: 'Aggregate clean human UV, raw PV, optical purity %, AI crawls, and JS crashes across all sites.', prompt: 'Run get_fleet_overview for 30d and rank sites by optical purity and AI crawler growth.' },
  { name: 'get_fleet_geo', domain: 'fleet', access: 'read', desc: 'Country-level clean human UV, bot hits, and AI edge crawls across your whole portfolio.', prompt: 'Show top countries across my entire site fleet sorted by clean human UV.' },
  { name: 'get_site_overview', domain: 'fleet', access: 'read', desc: 'Headline optical metrics for one property: clean UV, purity %, bounce rate, conversions, AI crawls, and RPV.', prompt: 'Pull the 7d overview for my main site and flag any drop in optical purity.' },
  { name: 'get_realtime', domain: 'fleet', access: 'read', desc: 'Trailing 30-minute active human UV stream, minute pulse buckets, and live referrers.', prompt: 'Check trailing 30m realtime activity and see what paths are active right now.' },
  { name: 'get_geo_map', domain: 'fleet', access: 'read', desc: 'Per-country breakdown of human sessions, raw PV, and bot counts for one site.', prompt: 'Identify the top 5 non-English countries visiting my site for localization planning.' },
  { name: 'get_timeseries', domain: 'fleet', access: 'read', desc: 'Hourly or daily buckets separating clean PV, AI crawlers, suspect traffic, bots, and release pins.', prompt: 'Fetch 30d daily timeseries with release pins to check post-deploy traffic impact.' },
  { name: 'get_pages_funnel', domain: 'fleet', access: 'read', desc: 'Rank paths by clean UV alongside dwell time, scroll depth, conversion %, and open JS crashes.', prompt: 'Find the top 10 pages with high clean UV yet low goal conversion rate.' },
  { name: 'get_breakdown', domain: 'fleet', access: 'read', desc: 'Group clean sessions by channel, referrer, ai_ref, country, device, UTM, or downloads.', prompt: 'Run get_breakdown with dim=ai_ref to count ChatGPT and Perplexity human referrals.' },
  { name: 'list_funnels', domain: 'fleet', access: 'read', desc: 'List configured multi-step conversion funnels for a property.', prompt: 'Show all conversion funnels defined for my SaaS site.' },
  { name: 'get_funnel_report', domain: 'fleet', access: 'read', desc: 'Step-by-step clean user counts, drop-off %, and completion rate for one funnel.', prompt: 'Inspect step drop-offs on my signup funnel and tell me where users stall.' },
  { name: 'get_traffic_quality', domain: 'adguard', access: 'read', desc: '3-layer IVT quality audit: clean/suspect/bot verdicts, risk-score histogram, and fired signals.', prompt: 'Run get_traffic_quality to see which datacenter ASNs are generating bot hits.' },
  { name: 'get_ai_crawlers', domain: 'geo', access: 'read', desc: 'Edge hits by OAI-SearchBot, GPTBot, ClaudeBot, PerplexityBot, and Googlebot paired with AI referrals.', prompt: 'Check which URLs OAI-SearchBot and ClaudeBot crawled most often in the last 30d.' },
  { name: 'get_js_errors', domain: 'adguard', access: 'read', desc: 'Release-grouped frontend JS exceptions and P75 Core Web Vitals (LCP, INP, CLS).', prompt: 'List open JS exceptions from my latest release tag alongside P75 LCP and INP.' },
  { name: 'get_adguard_simulation', domain: 'adguard', access: 'read', desc: 'Simulate Loose, Balanced, and Strict Fail-Open AdGuard modes for blocked IVT % vs false positives.', prompt: 'Simulate Balanced vs Strict AdGuard modes on trailing 7d traffic before enabling blocking.' },
  { name: 'get_session_timeline', domain: 'adguard', access: 'read', desc: 'Chronological event sequence, Web Vitals, and IVT risk signals for a single session_id.', prompt: 'Inspect session timeline signals on a flagged suspect session to verify scoring.' },
  { name: 'run_self_test', domain: 'fleet', access: 'read', desc: '6-point diagnostic verifying ingestion handshake, IVT pipeline, GEO classifier, and SDK health.', prompt: 'Run a 6-point self-test verifying my PrismUV ingestion and AdGuard setup.' },
  { name: 'run_geo_audit', domain: 'geo', access: 'write', desc: 'Crawl live URL + robots.txt + /llms.txt + sitemap.xml + JSON-LD to score 100-point GEO readiness.', prompt: 'Run a live GEO audit on our flagship landing page and show top action items.' },
  { name: 'get_geo_audits', domain: 'geo', access: 'read', desc: 'Fetch saved 100-point GEO audit history without launching a new HTTP fetch.', prompt: 'Show historical GEO audit scores for our pricing page.' },
  { name: 'run_sitemap_geo_audit', domain: 'geo', access: 'write', desc: 'Batch crawl up to 50 sitemap URLs scoring SSR depth, JSON-LD coverage, and duplicate TDK.', prompt: 'Audit up to 40 sitemap URLs and list pages with missing JSON-LD or thin SSR copy.' },
  { name: 'get_geo_trend', domain: 'geo', access: 'read', desc: 'Multi-day GEO score progression aligned with deployed release pins.', prompt: 'Compare GEO scores before and after yesterday’s release tag.' },
  { name: 'generate_geo_assets', domain: 'geo', access: 'read', desc: 'Synthesize copy-ready llms.txt, FAQPage JSON-LD, and SoftwareApplication JSON-LD for a page.', prompt: 'Generate updated /llms.txt and FAQPage JSON-LD drafts for /geo-audit.' },
  { name: 'run_ai_citation_check', domain: 'ai_seo', access: 'write', desc: 'Query Google AI Overview and/or ChatGPT Web Search across tracked prompts (24h dedupe cache).', prompt: 'Check whether our domain is cited on Google AIO and ChatGPT Web for our top buyer prompts.' },
  { name: 'get_ai_visibility_report', domain: 'ai_seo', access: 'read', desc: 'Return mention %, citation %, top cited competitors, and third-party authority sources.', prompt: 'Pull the 30d AI Visibility report and list external competitor domains cited ahead of us.' },
  { name: 'list_keywords', domain: 'ai_seo', access: 'read', desc: 'List tracked SEO/GEO keywords alongside page fit scores, UV, AI referrals, and volume/CPC.', prompt: 'List tracked keywords sorted by opportunity and highlight low on-page alignment.' },
  { name: 'add_keywords', domain: 'ai_seo', access: 'write', desc: 'Register target keywords mapped to target_path and search intent.', prompt: 'Add 5 commercial keywords to track against our new /revenue-attribution page.' },
  { name: 'check_keywords', domain: 'ai_seo', access: 'write', desc: 'Fetch live pages for tracked keywords and update Title/H1/Meta/Body/Schema alignment scores.', prompt: 'Re-score live on-page alignment for all tracked keywords after our deploy.' },
  { name: 'pull_ranked_keywords', domain: 'ai_seo', access: 'write', desc: 'Query DataForSEO for Google Top-100 ranked keywords on your site domain.', prompt: 'Pull top Google-ranked keywords for our domain to seed expansion ideas.' },
  { name: 'enrich_keywords_serp', domain: 'ai_seo', access: 'write', desc: 'Fetch DataForSEO volume/CPC and Serper live SERP ranks + People Also Ask questions.', prompt: 'Enrich tracked keywords with live Serper ranks and People Also Ask questions.' },
  { name: 'get_gsc_queries', domain: 'ai_seo', access: 'read', desc: 'Retrieve synced Google Search Console clicks, impressions, CTR, and strike-distance flags.', prompt: 'Find GSC strike-distance queries at positions 4-15 with high impressions.' },
  { name: 'get_keyword_history', domain: 'ai_seo', access: 'read', desc: 'Daily historical snapshots combining Google rank, on-page fit, clean UV, and release pins.', prompt: 'Inspect 30d rank and clean UV trajectory for our primary commercial keyword.' },
  { name: 'generate_growth_plan', domain: 'geo', access: 'write', desc: 'Correlate telemetry, GEO audits, GSC wins, and crashes into prioritized Copilot work orders.', prompt: 'Generate a prioritized Growth Copilot plan and write fix prompts for the top 3 gaps.' },
  { name: 'list_growth_tasks', domain: 'geo', access: 'read', desc: 'Return open/applied Growth Copilot tasks and Before/After impact metrics.', prompt: 'List open P0 Growth Copilot tasks with their exact AI remediation prompts.' },
  { name: 'update_growth_task', domain: 'geo', access: 'write', desc: 'Mark a task applied and lock in Before/After telemetry and applied release tag.', prompt: 'Mark the schema task applied with release tag v2026.12.05 so we track uplift.' },
  { name: 'get_revenue_summary', domain: 'revenue', access: 'read', desc: 'Return Creem and Stripe verified net USD revenue (after refunds) and Net RPV by source.', prompt: 'Show 30d refund-adjusted USD Net Revenue and RPV comparing Google Search vs ChatGPT.' },
];

type ClientTab = 'claude_code' | 'cursor' | 'windsurf' | 'codex' | 'antigravity';

export function McpExplorerClient({
  faqs,
  deepGuideSlot,
}: {
  faqs: PublicFaqItem[];
  deepGuideSlot?: React.ReactNode;
}) {
  const { tr } = useI18n();
  const [clientTab, setClientTab] = useState<ClientTab>('claude_code');
  const [copiedClient, setCopiedClient] = useState(false);
  const [domainFilter, setDomainFilter] = useState<McpDomain>('all');
  const [query, setQuery] = useState('');
  const [copiedPrompt, setCopiedPrompt] = useState('');

  const snippets: Record<ClientTab, { label: string; fileHint: string; code: string }> = {
    claude_code: {
      label: 'Claude Code CLI',
      fileHint: 'Terminal command',
      code: `claude mcp add prismuv \\\n  -e PRISMUV_API_URL=https://prismuv.com \\\n  -e PRISMUV_TOKEN=prism_live_YOUR_TOKEN \\\n  -- npx -y prismuv-mcp`,
    },
    cursor: {
      label: 'Cursor',
      fileHint: '.cursor/mcp.json',
      code: JSON.stringify(
        {
          mcpServers: {
            prismuv: {
              command: 'npx',
              args: ['-y', 'prismuv-mcp'],
              env: { PRISMUV_API_URL: 'https://prismuv.com', PRISMUV_TOKEN: 'prism_live_YOUR_TOKEN' },
            },
          },
        },
        null,
        2
      ),
    },
    windsurf: {
      label: 'Windsurf',
      fileHint: '~/.codeium/windsurf/mcp_config.json',
      code: JSON.stringify(
        {
          mcpServers: {
            prismuv: {
              command: 'npx',
              args: ['-y', 'prismuv-mcp'],
              env: { PRISMUV_API_URL: 'https://prismuv.com', PRISMUV_TOKEN: 'prism_live_YOUR_TOKEN' },
            },
          },
        },
        null,
        2
      ),
    },
    codex: {
      label: 'OpenAI Codex CLI',
      fileHint: '~/.codex/config.toml',
      code: `[mcp_servers.prismuv]\ncommand = "npx"\nargs = ["-y", "prismuv-mcp"]\n\n[mcp_servers.prismuv.env]\nPRISMUV_API_URL = "https://prismuv.com"\nPRISMUV_TOKEN = "prism_live_YOUR_TOKEN"`,
    },
    antigravity: {
      label: 'Antigravity',
      fileHint: '~/.gemini/config/mcp_config.json',
      code: JSON.stringify(
        {
          mcpServers: {
            prismuv: {
              command: 'npx',
              args: ['-y', 'prismuv-mcp'],
              env: { PRISMUV_API_URL: 'https://prismuv.com', PRISMUV_TOKEN: 'prism_live_YOUR_TOKEN' },
            },
          },
        },
        null,
        2
      ),
    },
  };

  const filteredTools = useMemo(() => {
    const q = query.trim().toLowerCase();
    return MCP_TOOLS_CATALOG.filter((item) => {
      if (domainFilter !== 'all' && item.domain !== domainFilter) return false;
      if (!q) return true;
      return item.name.toLowerCase().includes(q) || item.desc.toLowerCase().includes(q) || item.prompt.toLowerCase().includes(q);
    });
  }, [domainFilter, query]);

  const copyClientSnippet = () => {
    navigator.clipboard?.writeText(snippets[clientTab].code);
    setCopiedClient(true);
    trackPublicEvent('copy_mcp_config', { client: clientTab });
    setTimeout(() => setCopiedClient(false), 1800);
  };

  const copyToolPrompt = (name: string, prompt: string) => {
    navigator.clipboard?.writeText(prompt);
    setCopiedPrompt(name);
    trackPublicEvent('copy_mcp_prompt', { tool: name });
    setTimeout(() => setCopiedPrompt(''), 1600);
  };

  return (
    <PublicDarkShell activePath="/mcp" ctaSource="mcp_explorer">
      <section className="space-y-6">
        <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-3 py-1 text-[12px] font-semibold text-[#22D3EE]">
          <Cpu className="h-3.5 w-3.5" />
          <span>prismuv-mcp<span>@</span>2.1.2 · Official MCP Registry: io.github.derek518/prismuv · 36 Tools</span>
        </div>

        <div className="space-y-3">
          <h1 className="font-display max-w-4xl text-[clamp(2rem,4vw,3rem)] font-bold leading-[1.12] tracking-[-0.025em] text-white">
            {tr('MCP Analytics Server for Claude Code, Cursor & Codex (36 Tools)', '面向 Claude Code、Cursor 与 Codex 的 36 工具 MCP 分析服务')}
          </h1>
          <p className="max-w-[76ch] text-[15.5px] leading-relaxed text-[#CFE0E5]">
            {tr(
              'Give your coding assistant direct access to Clean Human UV, OAI-SearchBot edge crawls, 50-page Sitemap GEO audits, Google AIO & ChatGPT citation reports, JS crash logs, and Creem/Stripe Net RPV using zero-install npx -y prismuv-mcp.',
              '无需部署本地后端，通过一行 `npx -y prismuv-mcp` 让 Claude Code、Cursor、Windsurf 与 Codex 直接读取干净人类 UV、边缘 AI 爬虫日志、全站 GEO 体检、AIO 引用表现、前端 JS 崩溃与真实美元净营收 RPV。'
            )}
          </p>
        </div>

        {/* Client Setup Generator */}
        <div className="panel border border-[#1B3552] bg-[#081323] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#14253B] pb-4">
            <div className="flex flex-wrap gap-2">
              {(Object.keys(snippets) as ClientTab[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setClientTab(key)}
                  className={`min-h-[36px] rounded-lg px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${
                    clientTab === key ? 'bg-[#10F5A0] text-[#031510]' : 'border border-white/15 bg-white/5 text-[#CFE0E5] hover:bg-white/10'
                  }`}
                >
                  {snippets[key].label}
                </button>
              ))}
            </div>
            <button type="button" onClick={copyClientSnippet} className="btn-secondary px-3 py-1.5 text-[12.5px]">
              {copiedClient ? <Check className="h-3.5 w-3.5 text-[#10F5A0]" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedClient ? tr('Copied ✓', '已复制 ✓') : tr('Copy Config', '复制配置')}
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#8FB0BA]">
            <span>Target config: <code className="font-mono text-[#22D3EE]">{snippets[clientTab].fileHint}</code></span>
            <Link href="/app/settings" className="font-semibold text-[#10F5A0] hover:underline">
              {tr('Create scoped API token ->', '去控制台生成 API Token ->')}
            </Link>
          </div>
          <pre className="overflow-x-auto rounded-lg border border-white/10 bg-[#040914] p-4 font-mono text-[12px] leading-relaxed text-[#D8EAE7]">
            {snippets[clientTab].code}
          </pre>
        </div>

        {/* Interactive 36-Tool Directory Explorer */}
        <div className="panel border border-[#1B3552] bg-[#081323] p-5 sm:p-6 space-y-5">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="font-display text-[1.25rem] font-bold text-white">
                {tr('Interactive 36-Tool MCP Catalog Explorer', '36 项 MCP 工具实时检索与提问模板库')}
              </h2>
              <p className="text-[13px] text-[#9CB7C0]">
                {tr('Search tool names, capabilities, or click any card to copy a working prompt for your coding agent.', '支持按领域筛选或关键词搜索，点击即可复制真实 AI 编程助手提问词。')}
              </p>
            </div>
            <div className="relative w-full md:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7FA0AC]" />
              <label htmlFor="mcp-tool-search" className="sr-only">Filter 36 MCP tools</label>
              <input
                id="mcp-tool-search"
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search tools (e.g. geo, adguard, rpv)"
                className="min-h-[40px] w-full rounded-lg border border-[#1E3A58] bg-[#050C17] pl-9 pr-3 text-[13px] text-white outline-none focus:border-[#10F5A0]"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              { id: 'all', label: `All Tools (${MCP_TOOLS_CATALOG.length})` },
              {
                id: 'fleet',
                label: `Fleet, Realtime & Funnels (${MCP_TOOLS_CATALOG.filter((t) => t.domain === 'fleet').length})`,
              },
              {
                id: 'geo',
                label: `GEO, Sitemap & Copilot (${MCP_TOOLS_CATALOG.filter((t) => t.domain === 'geo').length})`,
              },
              {
                id: 'ai_seo',
                label: `AI Citations & Keywords (${MCP_TOOLS_CATALOG.filter((t) => t.domain === 'ai_seo').length})`,
              },
              {
                id: 'adguard',
                label: `AdGuard IVT & JS Crashes (${MCP_TOOLS_CATALOG.filter((t) => t.domain === 'adguard').length})`,
              },
              {
                id: 'revenue',
                label: `Creem/Stripe RPV (${MCP_TOOLS_CATALOG.filter((t) => t.domain === 'revenue').length})`,
              },
            ].map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setDomainFilter(pill.id as McpDomain)}
                className={`min-h-[34px] rounded-full px-3 py-1 text-[12px] font-medium transition-colors ${
                  domainFilter === pill.id ? 'bg-[#22D3EE] text-[#031510] font-semibold' : 'border border-white/15 bg-white/5 text-[#CFE0E5] hover:bg-white/10'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>

          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {filteredTools.map((tool) => (
              <div key={tool.name} className="min-w-0 flex flex-col justify-between rounded-lg border border-[#18314D] bg-[#060E1C] p-4 space-y-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <code className="truncate font-mono text-[13px] font-bold text-white">{tool.name}</code>
                    <span
                      className={`shrink-0 rounded px-2 py-0.5 font-mono text-[10.5px] font-semibold uppercase ${
                        tool.access === 'read' ? 'bg-emerald-500/15 text-[#10F5A0]' : 'bg-amber-500/15 text-[#FBBF24]'
                      }`}
                    >
                      {tool.access}
                    </span>
                  </div>
                  <p className="text-[12.5px] leading-relaxed text-[#B4CAD1]">{tool.desc}</p>
                </div>
                <button
                  type="button"
                  onClick={() => copyToolPrompt(tool.name, tool.prompt)}
                  className="inline-flex min-h-[32px] w-full items-center justify-between gap-2 rounded border border-white/10 bg-[#040914] px-2.5 py-1.5 text-left text-[11.5px] text-[#9CB7C0] hover:border-[#22D3EE]/50 hover:text-white"
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <Terminal className="h-3 w-3 shrink-0 text-[#22D3EE]" />
                    <span className="truncate">{tool.prompt}</span>
                  </span>
                  <span className="shrink-0 font-mono text-[11px] font-semibold text-[#10F5A0]">
                    {copiedPrompt === tool.name ? 'Copied ✓' : 'Prompt'}
                  </span>
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {deepGuideSlot}

      <PublicFaqSection
        heading={tr('PrismUV MCP Analytics Server FAQ', 'PrismUV 36 工具 MCP 服务常见问题')}
        faqs={faqs}
      />

      <section className="panel border-t-2 border-t-[#22D3EE] flex flex-wrap items-center justify-between gap-4 p-6">
        <div>
          <h2 className="font-display flex items-center gap-2 text-[1.3rem] font-bold text-white">
            <Bot className="h-4 w-4 text-[#22D3EE]" />
            <span>{tr('Verify Live Package via Official MCP Registry or Glama', '在官方 MCP Registry 与 Glama 查看开源认证')}</span>
          </h2>
          <p className="mt-1 max-w-[64ch] text-[14px] text-[#9CB7C0]">
            {tr(
              'Start free on Cloud Free ($0, 100k events/mo) or self-host MIT Docker + PostgreSQL 17 with unlimited workspace API tokens.',
              '云端免费版 $0 起步（每月 10 万次事件）或直接自托管 MIT 开源版本，生成 Token 即连 Claude Code 与 Cursor。'
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link href="/app/sites/new" className="btn-emerald">
            {tr('Create Free API Token', '免费创建 API Token')}
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link href="/docs" className="btn-secondary">
            {tr('Read Full Docs', '阅读完整开发文档')}
          </Link>
        </div>
      </section>
    </PublicDarkShell>
  );
}
