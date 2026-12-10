import type { Metadata } from 'next';
import { AiVisibilityClient } from '@/components/AiVisibilityClient';
import { FlagshipDeepGuideSection } from '@/components/FlagshipDeepGuideSection';
import { JsonLdScripts } from '@/components/JsonLdScripts';
import type { PublicFaqItem } from '@/components/PublicDarkShell';
import { getSiteBaseUrl } from '@/lib/siteUrl';

const base = getSiteBaseUrl();

export const metadata: Metadata = {
  title: 'AI Visibility Tools, LLM SEO & AI Overview Tracker',
  description:
    'Compare AI visibility tools, LLM SEO, and answer engine optimization tool workflows with an AI overview tracker, ChatGPT rank tracker & AI citation tracker.',
  alternates: {
    canonical: '/ai-visibility',
  },
  openGraph: {
    url: `${base}/ai-visibility`,
    type: 'article',
    title: 'AI Visibility Tools & Google AI Overview Tracker · PrismUV',
    description:
      'Monitor Google AI Overviews and ChatGPT Web citations alongside edge OAI-SearchBot/ClaudeBot crawls and Creem/Stripe verified RPV.',
  },
};

const AI_VISIBILITY_FAQS: PublicFaqItem[] = [
  {
    qEn: 'How do you rank in AI Overviews and earn citations in ChatGPT Web Search?',
    qZh: '如何提高网页在 Google AI Overviews 与 ChatGPT 联网回答中的引用概率？',
    aEn: 'First, confirm OAI-SearchBot, ChatGPT-User, ClaudeBot, PerplexityBot, and Googlebot are unblocked in /robots.txt and publish structured Markdown specs at /llms.txt. Second, deliver >= 150 words of server-rendered answer-first definitions, verified metrics, comparison tables, and FAQPage JSON-LD without requiring client JS execution.',
    aZh: '首先确保 robots.txt 放行 OAI-SearchBot、ChatGPT-User、ClaudeBot 与 PerplexityBot 并暴露结构化 /llms.txt；其次保证页面无需 JS 即可渲染充足事实内容（如对照表、核验日期、定义段落与 FAQPage Schema），方便搜索引擎与大模型直接抽取片段。',
  },
  {
    qEn: 'What is the difference between AI crawler tracking and an AI citation tracker?',
    qZh: '监控 AI 爬虫抓取和 AI 引用探测（Citation Tracker）有什么区别？',
    aEn: 'Edge AI crawler analytics (/t/edge) tells you when OAI-SearchBot or ClaudeBot physically fetches a URL on your server. An AI citation tracker queries Google AI Overviews and ChatGPT Web Search with buyer prompts to confirm whether your brand is mentioned and your domain link is actually cited alongside competitors.',
    aZh: '边缘 AI 爬虫雷达记录模型后端爬虫有没有来抓取你的站点路径；AI 引用探测则是模拟真实买家提问去询问 Google AIO 和 ChatGPT，检查最终生成回答里是否点名了你的品牌、是否给出可点击引用链接以及还出现了哪些竞品。',
  },
  {
    qEn: 'How does 24-hour smart dedupe caching control AI visibility costs?',
    qZh: '24 小时智能防重缓存如何帮我省下昂贵的 AI 查询预算？',
    aEn: 'Repeatedly clicking check on the same prompt and engine within 24 hours returns the latest snapshot immediately without burning monthly AIO or ChatGPT quota or third-party API spend, unless you explicitly pass `force_refresh: true`.',
    aZh: '24 小时内对同一个提问和同一引擎重复发起检测时，系统自动返回最新快照并跳过第三方 API 计费，不扣除当月配额（仅在显式开启 force_refresh 时强制重跑）。',
  },
  {
    qEn: 'What are the monthly Google AI Overview and ChatGPT Web check limits across plans?',
    qZh: 'Free、Pro 与企业档分别包含多少次 Google AIO 和 ChatGPT 引用监测？',
    aEn: 'Cloud Free ($0) includes 5 Google AI Overview checks/month across up to 3 sites. Fleet Pro Studio ($19/mo) unlocks 150 Google AIO + 30 ChatGPT Web checks/month (plus $0.25/day AI spend safety cap). AutoSite Network ($79/mo) scales to 800 Google AIO + 150 ChatGPT Web checks/month, while self-hosted runs with your own DataForSEO keys.',
    aZh: '免费版每月提供 5 次 Google AIO 检测（最多 3 站）；Pro 版（$19/月）包含每月 150 次 Google AIO 与 30 次 ChatGPT 联网搜索追踪；企业站群版（$79/月）升级至每月 800 次 Google AIO 与 150 次 ChatGPT，自部署版接入自己的 DataForSEO Key 即不受限制。',
  },
  {
    qEn: 'Can Claude Code, Cursor, or Codex query AI visibility data automatically via MCP?',
    qZh: 'Cursor 或 Claude Code 可以通过 MCP 直接查询并修复 AI 可见性问题吗？',
    aEn: 'Yes. Attach `prismuv-mcp` to call `run_ai_citation_check`, `get_ai_visibility_report`, `run_sitemap_geo_audit`, `get_ai_crawlers`, and `generate_growth_plan` straight from your coding assistant without leaving your editor.',
    aZh: '可以。挂载 `prismuv-mcp` 后，编程助手能直接调用 `run_ai_citation_check`、`get_ai_visibility_report`、`run_sitemap_geo_audit` 与 `generate_growth_plan` 等 36 项工具查出引用缺口并自动修改代码。',
  },
  {
    qEn: 'Why pair AI citation share with Creem and Stripe Net RPV attribution?',
    qZh: '为什么要把 AI 引用监测和 Creem / Stripe 的净 RPV 营收放在同一个系统看？',
    aEn: 'High mention counts mean little if cited queries never send paying customers. Connecting `/t/pay` webhooks proves which ChatGPT and Perplexity citations translate into collected net USD revenue.',
    aZh: '只看不转化的提及率容易陷入自嗨；接通 `/t/pay` 签名回调后，你能直接确认哪些大模型引用真正在创造高 RPV 付费订单。',
  },
  {
    qEn: 'Which third-party platforms help break a 0% AI brand mention baseline?',
    qZh: '当新站初始 AI 提及率为 0% 时，哪几类第三方信源最有效？',
    aEn: 'Clean open-source GitHub repositories, npm or PyPI packages, verified software directories (AlternativeTo, SaaSHub, Glama), and benchmark articles citing real verifiable specs help answer engines corroborate brand entities.',
    aZh: '公开 MIT 代码库、npm/PyPI 包、AlternativeTo / SaaSHub / Glama 等高权重目录以及附带真实数字对比的技术长文，能迅速帮大模型建立第三方可信背书。',
  },
  {
    qEn: 'How frequently should commercial buyer prompts be checked?',
    qZh: '高商业意图提问应该隔多久检测一次引用变化？',
    aEn: 'Weekly or after major GEO release pushes. Because 24-hour smart dedupe prevents accidental double charges, teams typically inspect core prompts once a week and correlate jumps with release pins.',
    aZh: '建议每周或每次大版本 GEO 升级上线后监测一次，结合内置 24 小时防重缓存和发版时间戳就能清晰观察引用趋势。',
  },
  {
    qEn: 'How can I see AI search volume and estimate ChatGPT or Google AI Overview demand?',
    qZh: '如何查看 AI 搜索量（AI Search Volume）并估算 ChatGPT 与 Google AIO 的真实需求？',
    aEn: 'Because AI engines do not publish a public keyword planner yet, teams see AI search volume indirectly by combining three live signals inside PrismUV: Google Search Console impressions on informational/commercial queries, edge crawler hits from OAI-SearchBot, ChatGPT-User, ClaudeBot, and PerplexityBot (/t/edge), and direct human referral UV arriving from chatgpt.com and perplexity.ai.',
    aZh: '由于大模型尚未开放官方关键词规划工具，你可以通过 PrismUV 把三路信号合并查看：GSC 信息/商业词展示量、OAI-SearchBot / ClaudeBot 等边缘爬虫实时抓取频次，以及来自 chatgpt.com 与 perplexity.ai 的真实人类引流 UV。',
  },
];

export default function AiVisibilityPage() {
  const webPageSchema = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: 'AI Visibility Tools & Google AI Overview Tracker · PrismUV',
    url: `${base}/ai-visibility`,
    description:
      'Compare AI visibility tools and answer engine optimization tool workflows for LLM SEO across Google AI Overviews, ChatGPT citations, OAI-SearchBot crawls, and verified RPV.',
  };

  const softwareSchema = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'PrismUV AI Visibility Tools & Answer Engine Optimization Tracker',
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web, Linux, Docker',
    url: `${base}/ai-visibility`,
    description:
      'AI visibility tracker and answer engine optimization tool for LLM SEO, Google AI Overview monitoring, and ChatGPT Web citations.',
    offers: [
      { '@type': 'Offer', name: 'Cloud Free', price: '0', priceCurrency: 'USD' },
      { '@type': 'Offer', name: 'Fleet Pro Studio', price: '19', priceCurrency: 'USD' },
      { '@type': 'Offer', name: 'AutoSite Network', price: '79', priceCurrency: 'USD' },
    ],
  };

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'PrismUV', item: `${base}/` },
      { '@type': 'ListItem', position: 2, name: 'AI Visibility Tracker', item: `${base}/ai-visibility` },
    ],
  };

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: AI_VISIBILITY_FAQS.map((item) => ({
      '@type': 'Question',
      name: item.qEn,
      acceptedAnswer: { '@type': 'Answer', text: item.aEn },
    })),
  };

  return (
    <>
      <JsonLdScripts
        idPrefix="ai-visibility"
        schemas={[webPageSchema, softwareSchema, breadcrumbSchema, faqSchema]}
      />
      <AiVisibilityClient
        faqs={AI_VISIBILITY_FAQS}
        deepGuideSlot={<FlagshipDeepGuideSection slug="ai-visibility" />}
      />
    </>
  );
}
