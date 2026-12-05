'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight, BookOpen, Braces, Cpu, DollarSign, FileCode2, Radar, ShieldCheck } from 'lucide-react';
import { useI18n } from '@/components/I18nProvider';
import { PublicDarkShell } from '@/components/PublicDarkShell';

interface GuideCardMeta {
  slug: string;
  badge: string;
  title: string;
  summary: string;
  readingTime: string;
}

export function GuidesIndexClient({ guides }: { guides: GuideCardMeta[] }) {
  const { tr } = useI18n();

  const freeTools = [
    { href: '/geo-audit', icon: Radar, name: 'GEO Audit & Readiness Checker', desc: 'Grade Access, Schema, SSR Citability & /llms.txt <= 8 KB on any public URL.' },
    { href: '/schema-checker', icon: Braces, name: 'JSON-LD Schema Checker', desc: 'Catch top-level JSON array wrapping and generate 4 standalone GEO schema tags.' },
    { href: '/llms-txt-generator', icon: FileCode2, name: 'llms.txt & llms-full.txt Generator', desc: 'Scan domain sitemaps to build compact index and complete technical manifests.' },
    { href: '/robots-txt-ai-checker', icon: ShieldCheck, name: 'AI Crawler robots.txt Checker', desc: 'Audit 12 AI search vs. training bots (OAI-SearchBot, ClaudeBot, GPTBot, CCBot).' },
    { href: '/mcp', icon: Cpu, name: '36-Tool MCP Analytics Explorer', desc: 'Configure npx -y prismuv-mcp for Claude Code, Cursor, Windsurf & Codex CLI.' },
    { href: '/revenue-attribution', icon: DollarSign, name: 'Stripe & Creem Net RPV Calculator', desc: 'Model refund-adjusted Net RPV comparing AI Search vs. Google SEO traffic.' },
  ];

  return (
    <PublicDarkShell activePath="/guides" ctaSource="guides_index">
      <section className="space-y-4">
        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-[12px] font-semibold text-[#10F5A0]">
          <BookOpen className="h-3.5 w-3.5" />
          <span>{tr('PrismUV Technical GEO & Analytics Engineering Playbooks', 'PrismUV GEO 与无 Cookie 营收归因工程实战手册')}</span>
        </div>

        <h1 className="font-display max-w-4xl text-[clamp(2rem,4vw,3rem)] font-bold leading-[1.12] tracking-[-0.025em] text-white">
          {tr('Technical GEO Playbooks, Edge Caching & AdSense Protection Guides', 'GEO 技术实战手册：ChatGPT 检索排名、llms.txt 规范与 AdSense 防护')}
        </h1>

        <p className="max-w-[76ch] text-[15.5px] leading-relaxed text-[#CFE0E5]">
          {tr(
            'Field-tested architecture guides grounded in real server telemetry, verifiable curl self-checks, and zero-fluff engineering specifications, built directly alongside our free diagnostic tools.',
            '基于线上 AI 爬虫日志、真实 curl 验收清单与纯静态边缘缓存架构编写，每篇手册均可直接配合下方的 PrismUV 免费检测工具闭环落地。'
          )}
        </p>
      </section>

      <section className="grid gap-5 md:grid-cols-2">
        {guides.map((g) => (
          <Link
            key={g.slug}
            href={`/guides/${g.slug}`}
            className="panel group flex min-w-0 flex-col justify-between border border-[#18314D] bg-[#071120] p-6 transition-colors hover:border-[#10F5A0]/50"
          >
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                <span className="font-mono font-semibold text-[#22D3EE]">{g.badge}</span>
                <span className="text-[#8FB0BA]">{g.readingTime}</span>
              </div>
              <h2 className="font-display text-[1.35rem] font-bold leading-snug text-white group-hover:text-[#10F5A0]">
                {g.title}
              </h2>
              <p className="text-[14px] leading-relaxed text-[#B4CAD1]">{g.summary}</p>
            </div>
            <div className="mt-5 inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#10F5A0]">
              <span>{tr('Read full engineering guide', '阅读完整实战指南')}</span>
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </div>
          </Link>
        ))}
      </section>

      <section className="space-y-5">
        <div>
          <h2 className="font-display text-[1.45rem] font-bold text-white">
            {tr('Six Free Interactive Diagnostics Powered by These Playbooks', '配套 6 款免登录 GEO 与营收诊断工具')}
          </h2>
          <p className="mt-1 text-[14px] text-[#9CB7C0]">
            {tr('Test every rule from the guides live in seconds with zero account required.', '对照上述手册中的所有技术门限，无需注册直接实测。')}
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {freeTools.map((t) => {
            const Icon = t.icon;
            return (
              <Link
                key={t.href}
                href={t.href}
                className="panel min-w-0 border border-[#18314D] bg-[#060E1C] p-5 transition-colors hover:border-[#22D3EE]/50"
              >
                <Icon className="h-5 w-5 text-[#10F5A0]" />
                <h3 className="mt-3 font-display text-[1rem] font-bold text-white">{t.name}</h3>
                <p className="mt-1.5 text-[13px] leading-relaxed text-[#9CB7C0]">{t.desc}</p>
              </Link>
            );
          })}
        </div>
      </section>
    </PublicDarkShell>
  );
}
