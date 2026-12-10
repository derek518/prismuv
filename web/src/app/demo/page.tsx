import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { DemoObservatoryClient } from '@/components/DemoObservatoryClient';
import { JsonLdScripts } from '@/components/JsonLdScripts';
import { PublicDarkShell, PublicFaqSection, type PublicFaqItem } from '@/components/PublicDarkShell';
import { PRISMUV_SCREENSHOTS, buildImageObjectSchema } from '@/lib/press-data';
import { getSiteBaseUrl } from '@/lib/siteUrl';

const base = getSiteBaseUrl();

export const metadata: Metadata = {
  title: 'Interactive Live Demo · Cookieless Analytics, AdGuard & GEO Radar',
  description:
    'Explore PrismUV without signing up: inspect live 4-band traffic purity, Fail-Open AdGuard simulation, AI crawler verification, GSC opportunities, and Creem/Stripe RPV.',
  alternates: {
    canonical: '/demo',
  },
  openGraph: {
    url: `${base}/demo`,
    type: 'website',
    title: 'Interactive Live Observatory Demo · PrismUV',
    description:
      'Zero-login 5-tab sandbox: switch 24h/7d/30d views, test AdGuard IVT policies, inspect OAI-SearchBot vs Fake GPTBot, and apply Growth Copilot actions.',
  },
};

const DEMO_FAQS: PublicFaqItem[] = [
  {
    qEn: 'Does this interactive demo require an account or tracking setup first?',
    qZh: '体验这个交互式站长工作台需要提前注册或接入脚本吗？',
    aEn: 'No. Every tab on `/demo` runs immediately against a curated multi-period telemetry dataset modeled on a multi-tool web utility fleet so you can test every filter before creating an account.',
    aZh: '完全不需要。`/demo` 直接内置多时间周期样本数据集，无需登录或埋点即可亲自切换全部 5 个核心观测模块，满意后再一键注册接入自己的站点。',
  },
  {
    qEn: 'How much overhead does PrismUV add once I connect my real site?',
    qZh: '正式接入我自己的网站后，脚本体积与性能开销大吗？',
    aEn: 'The cookieless script (`/s/YOUR_SITE_ID/prismuv.js`) is ~3.9 KB gzipped and runs deferred, while AdGuard IVT verification fails open within 300ms so human visitors never experience blocked layouts.',
    aZh: '无 Cookie 采集脚本仅约 3.9 KB（gzip），异步加载不阻塞首屏；AdGuard 遵循 300ms 超时即放行原则，确保真人访客和广告位绝不会因网络波动被误伤。',
  },
  {
    qEn: 'Can AI coding agents query this same workspace automatically via MCP?',
    qZh: '除了网页端面板，我的 Claude Code 或 Cursor Agent 能直接调这些数据吗？',
    aEn: 'Yes. Run `npx -y prismuv-mcp` with a scoped read or write token to expose all 36 telemetry, GEO audit, and Growth Copilot tools inside Claude Code, Cursor, Windsurf, or Codex CLI.',
    aZh: '可以。在桌面终端配好 `npx -y prismuv-mcp` 与只读/读写隔离令牌后，AI 助手即可直接读取这 5 个维度的实时指标与每周待办工单并协助改代码。',
  },
];

export default function PublicDemoPage() {
  const softwareSchema = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'PrismUV Optical Observatory Demo',
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web',
    url: `${base}/demo`,
    description:
      'Interactive zero-login web analytics, Fail-Open AdSense IVT defense, AI crawler verification, and Creem/Stripe revenue attribution sandbox.',
    screenshot: buildImageObjectSchema(PRISMUV_SCREENSHOTS[0], base),
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'USD',
    },
  };

  return (
    <PublicDarkShell activePath="/demo" ctaSource="demo_page">
      <JsonLdScripts idPrefix="demo-jsonld" schemas={[softwareSchema]} />
      <Suspense
        fallback={
          <div className="h-64 animate-pulse rounded-2xl border border-[#14253B] bg-[#081224]" />
        }
      >
        <DemoObservatoryClient />
      </Suspense>
      <PublicFaqSection
        heading="Live Demo & Self-Onboarding FAQ / 免登录沙盒与接入常见问题"
        faqs={DEMO_FAQS}
      />
    </PublicDarkShell>
  );
}
