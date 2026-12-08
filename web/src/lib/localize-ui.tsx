import React from 'react';
import type { GrowthTaskRow, SiteConfig } from '@/lib/types';

export function renderInlineCode(text: string): React.ReactNode {
  if (!text || !text.includes('`')) return text;
  const parts = text.split(/`([^`]+)`/g);
  return parts.map((part, idx) =>
    idx % 2 === 1 ? (
      <code
        key={idx}
        className="mx-0.5 rounded bg-[var(--bg-inset)] px-1.5 py-0.5 font-mono text-[11.5px] text-[var(--ink-primary)]"
      >
        {part}
      </code>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

export function formatBrandSource(source: string, lang: 'en' | 'zh' = 'en'): string {
  const s = (source || '').trim();
  const low = s.toLowerCase().replace(/^www\./, '');
  if (low === 'chatgpt' || low === 'chatgpt.com' || low === 'chat.openai.com') return 'ChatGPT';
  if (low === 'perplexity' || low === 'perplexity.ai') return 'Perplexity';
  if (low === 'claude' || low === 'claude.ai') return 'Claude';
  if (low === 'gemini' || low === 'gemini.google.com') return 'Gemini';
  if (low === 'copilot' || low === 'copilot.microsoft.com') return 'Copilot';
  if (low === 'google' || low === 'google.com' || low.startsWith('google.')) return 'Google';
  if (low === 'bing' || low === 'bing.com') return 'Bing';
  if (low === 'producthunt' || low === 'producthunt.com') return 'Product Hunt';
  if (low === 'reddit' || low === 'reddit.com') return 'Reddit';
  if (low === 'github' || low === 'github.com') return 'GitHub';
  if (low === 'youtube' || low === 'youtube.com') return 'YouTube';
  if (low === '(direct)') return lang === 'zh' ? '(直接访问)' : 'Direct';
  return s;
}

export function formatEngineLabel(engine: string, lang: 'en' | 'zh'): string {
  switch (engine) {
    case 'google_ai_overview':
      return lang === 'zh' ? 'Google AI 摘要' : 'Google AI Overview';
    case 'chatgpt_web_search':
      return lang === 'zh' ? 'ChatGPT 联网搜索' : 'ChatGPT Web';
    case 'serper_serp':
      return lang === 'zh' ? 'Google 前 10 名' : 'Google Top-10';
    case 'perplexity_sonar':
      return 'Perplexity';
    default:
      return engine;
  }
}

export function localizeIvtSignal(label: string, lang: 'en' | 'zh'): string {
  if (lang !== 'zh') return label;
  const map: Record<string, string> = {
    'Datacenter / cloud ASN': '云机房 / 托管商 IP（非家庭宽带）',
    'navigator.webdriver=true': '无头浏览器控制标记（webdriver）',
    'Automation framework global': '检测到自动化脚本全局变量',
    'Zero user interaction signals': '全程零真实点击 / 滚动交互',
    'Headless canvas / font probe': '无头浏览器 Canvas / 字体异常特征',
    'Screen / viewport contradiction': '屏幕分辨率与视口参数矛盾',
    'Missing Sec-Fetch navigation headers': '缺少正常浏览器 Sec-Fetch 请求头',
    'Honeypot trap triggered': '触发反爬隐藏蜜罐陷阱',
    'Blocklisted /24 cluster': '命中高危异常 IP 段黑名单',
    'Imposter crawler (fake IP — pretending to be an official AI/search bot)':
      '伪装假爬虫（冒充官方 AI/谷歌抓取，IP 段核验不符）',
  };
  return map[label] || label;
}

export function localizeGeoCheckLabel(id: string, fallback: string, lang: 'en' | 'zh'): string {
  if (lang !== 'zh') return fallback;
  const map: Record<string, string> = {
    http_ok: '页面 HTTP 状态正常可达',
    meta_robots: '未设置禁止收录或禁止 AI 抓取标记',
    robots_ai: 'robots.txt 允许主流 AI 与搜索爬虫访问',
    llms_txt: '/llms.txt 索引清单已就绪',
    sitemap_xml: '/sitemap.xml 站点地图有效',
    llms_budget: '/llms.txt 体积控制（≤ 8 KB）且格式规范',
    llms_full_txt: '/llms-full.txt 完整文档说明可用',
    edge_cache_headers: '已配置静态边缘缓存头（Cache-Control）',
    title_tag: '页面 Title 长度与关键词结构合格',
    meta_desc: 'Meta Description 摘要完整',
    canonical: '已声明规范链接（Canonical）',
    open_graph: 'OpenGraph 社交卡片标签完整',
    json_ld: '已嵌入丰富 JSON-LD 结构化数据',
    json_ld_standalone: 'JSON-LD 独立对象格式合规',
    ssr_words: '直出 HTML（SSR）正文密度充足',
    h1_structure: '单页唯一且清晰的 H1 主标题',
    h2_structure: 'H2 / H3 内容层级结构清晰',
    structured_blocks: '包含列表、表格或问答等易引用区块',
    ssr_authority_depth: 'SSR 权威深度达标（≥ 1,200 词）',
    press_entity_page: '官方 /press 品牌事实档案页可用',
    observed_ai_signal: '近期真实 AI 抓取与引流信号',
  };
  return map[id] || fallback;
}

export function localizeGeoPriority(priority: string, lang: 'en' | 'zh'): string {
  if (lang !== 'zh') return priority.toUpperCase();
  const low = (priority || '').toLowerCase();
  if (low === 'high') return '高优';
  if (low === 'medium') return '中优';
  if (low === 'low') return '低优';
  return priority;
}

export function localizeGeoRecommendation(
  rec: { title: string; action: string; impact: string },
  lang: 'en' | 'zh'
): { title: string; action: string; impact: string } {
  if (lang !== 'zh') return rec;
  if (rec.title.includes('AI crawl frequency') || rec.title.includes('edge capture')) {
    return {
      title: '提升 AI 爬虫抓取频次与边缘识别覆盖',
      impact: '随抓取与引用增多，最高可再提升 +18 分真实信号分',
      action: '保持 Worker/Middleware 边缘爬虫上报与 IndexNow 推送，增加高权重外部信源引用。',
    };
  }
  return rec;
}

export function localizeTask(
  task: GrowthTaskRow,
  lang: 'en' | 'zh'
): { title: string; summary: string; expectedImpact: string; steps: string[] } {
  if (lang !== 'zh') {
    return {
      title: task.title,
      summary: task.summary,
      expectedImpact: task.expected_impact,
      steps: task.action_steps || [],
    };
  }

  const ev = (task.evidence || {}) as Record<string, unknown>;
  const kw = String(ev.keyword || ev.query || '').trim();
  const vol = typeof ev.search_volume === 'number' && ev.search_volume > 0 ? ev.search_volume.toLocaleString() : '';
  const cpc = typeof ev.cpc_usd === 'number' && ev.cpc_usd > 0 ? `$${ev.cpc_usd.toFixed(2)}` : '';
  const score = ev.match_score;
  const pos = ev.position;
  const imps = ev.impressions;

  if (task.category === 'ai_citation_gap') {
    const rate = ev.citation_rate_pct ?? 0;
    const prompts = Array.isArray(ev.uncited_prompts) ? (ev.uncited_prompts as string[]) : [];
    const comps = Array.isArray(ev.top_competitors)
      ? (ev.top_competitors as string[]).filter((d) => !isSearchEngineNoiseDomain(d))
      : [];
    const tp = Array.isArray(ev.top_third_party_sources) ? (ev.top_third_party_sources as string[]) : [];
    return {
      title: `拿下 ${prompts.length || ''} 个高意图买家提问的 AI 回答引用（当前引用率 ${rate}%）`.replace('  ', ' '),
      summary:
        `Google AI 摘要 / ChatGPT 探测显示当前未引用你的域名：${prompts.slice(0, 3).join('；') || task.summary}` +
        (comps.length ? `。已获引用竞品：${comps.join('、')}` : '') +
        (tp.length ? `；高权重第三方来源：${tp.join('、')}` : ''),
      expectedImpact: '获取 Google AI 摘要及 ChatGPT / Perplexity 零点击引用推荐',
      steps: [
        '在对应核心落地页增加结构化对比表与 FAQ 问答，正面回答上述未获引用问题。',
        '同步完善 `/llms-full.txt` 与独立 `FAQPage` JSON-LD，方便大模型直接抓取核验事实。',
        '在 Reddit、GitHub、Product Hunt 或 YouTube 等 AI 常引用的第三方权威平台铺设讨论与外链。',
      ],
    };
  }

  if (task.category === 'adguard_ivt') {
    const ivt = ev.ivt_pct ?? '';
    const bot = ev.bot_pv ?? 0;
    const susp = ev.suspect_pv ?? 0;
    const raw = ev.raw_pv ?? 0;
    return {
      title: `将 AdGuard 防护从「影子审计」升为「均衡防护」（无效流量 ${ivt}%）`,
      summary: `近 30 天在 ${raw} 次请求中拦截到 ${bot} 次确认机器与 ${susp} 次可疑代理。开启均衡模式可在不影响真实用户的前提下屏蔽机器人广告位加载。`,
      expectedImpact: '保护 AdSense RPM 与账号安全，避免无效点击风险',
      steps: [
        '前往「防护与配置 → AdGuard 广告防护」预览均衡与宽松模式的误伤率对照。',
        '确认真实人类误判率为 0% 后，一键生效 Balanced 均衡防护。',
      ],
    };
  }

  if (task.category === 'seo_quick_win') {
    const posStr = pos != null ? `#${pos}` : '';
    return {
      title: `把 Google 排名 ${posStr} 的真实词「${kw || task.target_path}」推进首页前 3`,
      summary: `GSC 实测该词已在 ${posStr} 获得 ${imps ?? 0} 次展示，页面 ${task.target_path} 处于冲刺窗口期，微调标题吸引力与 FAQ 即可显著涨点击。`,
      expectedImpact: '低成本撬动已有搜索曝光的页面直接出点击',
      steps: [
        `检查 \`${task.target_path}\` 的 \`<title>\` 与 \`<h1>\`，自然前置核心词「${kw}」并写明免费/免登录/立即使用等核心卖点。`,
        '在正文补充 2–3 条真实用户长尾追问 FAQ，并绑定 `FAQPage` JSON-LD。',
        '从首页或高流量关联页面增加一条内链锚文本指向该着陆页。',
      ],
    };
  }

  if (task.category === 'content_gap') {
    if (task.title.includes('People Also Ask')) {
      const qs = Array.isArray(ev.questions) ? (ev.questions as string[]) : [];
      return {
        title: `将 ${qs.length || 6} 条 Google「相关问题 (PAA)」写入可见 FAQ 与 Schema`,
        summary: `搜索结果提取到用户围绕你业务高频追问的问题，写成网页可见问答与 FAQPage 结构化数据更容易进 Google 精选摘要与 AI 引用。`,
        expectedImpact: '提升长尾词覆盖率与 AI 回答直接抓取命中率',
        steps: [
          `筛选与 \`${task.target_path}\` 主题直接匹配的真实用户提问，添加到页面底部的手风琴 FAQ 区块。`,
          '保持页面内展示的问答与 `FAQPage` JSON-LD 数据 1:1 一致。',
        ],
      };
    }

    if (kw) {
      const miss = Array.isArray(ev.missing_signals) ? (ev.missing_signals as string[]).join('、') : 'Title / H1 / 正文密度';
      const demand = [vol ? `${vol}/月搜索` : '', cpc ? `${cpc} CPC` : ''].filter(Boolean).join(' · ');
      return {
        title: `修正「${kw}」在 ${task.target_path} 的页面契合度（${score ?? 0}/100${demand ? ` · ${demand}` : ''}）`,
        summary: `着陆页 ${task.target_path} 当前匹配仅 ${score ?? 0}/100，缺失关键信号：${miss}。补齐基础标签即可明显抬升页面相关性。`,
        expectedImpact: vol ? `承接约 ${vol}/月 高意图搜索需求` : '解决页面主题跑偏，避免有曝光却排不上去',
        steps: [
          `确认「${kw}」是否该页核心词：如是，请在 \`<title>\`、\`<h1>\` 与首段摘要中自然覆盖完整表达；如不是，拆到对应专属子页面。`,
          '检查页面 SSR HTML 正文厚度与 2–3 个实用问答，改完后点击「一键刷新曝光与体检」验证分数回升。',
        ],
      };
    }
  }

  if (task.category === 'technical_error') {
    return {
      title: `排查 ${task.target_path} 的前端 JS 运行报错`,
      summary: task.summary,
      expectedImpact: '避免页面脚本中断导致工具功能失效与用户流失',
      steps: task.action_steps || [],
    };
  }

  return {
    title: task.title,
    summary: task.summary,
    expectedImpact: task.expected_impact,
    steps: task.action_steps || [],
  };
}

export function formatAdGuardMode(mode: string, lang: 'en' | 'zh'): string {
  switch ((mode || '').toLowerCase()) {
    case 'shadow':
      return lang === 'zh' ? '影子审计' : 'Shadow';
    case 'loose':
      return lang === 'zh' ? '宽松防护' : 'Loose';
    case 'balanced':
      return lang === 'zh' ? '均衡防护' : 'Balanced';
    case 'strict':
      return lang === 'zh' ? '严格防护' : 'Strict';
    case 'off':
      return lang === 'zh' ? '已关闭' : 'Off';
    default:
      return mode;
  }
}

const SEARCH_ENGINE_NOISE = new Set([
  'google.com',
  'bing.com',
  'duckduckgo.com',
  'yahoo.com',
  'search.yahoo.com',
  'baidu.com',
  'yandex.com',
  'yandex.ru',
  'perplexity.ai',
  'chatgpt.com',
  'openai.com',
  'claude.ai',
]);

export function isSearchEngineNoiseDomain(dom: string): boolean {
  const clean = (dom || '').trim().toLowerCase().replace(/^www\./, '');
  if (!clean) return true;
  if (SEARCH_ENGINE_NOISE.has(clean)) return true;
  if (clean.startsWith('google.') || clean.startsWith('search.google.') || clean.includes('.google.')) {
    return true;
  }
  return false;
}

export function getObservationState(
  appliedAt: string | null | undefined,
  lang: 'en' | 'zh'
): { isCoolingDown: boolean; label: string } {
  if (!appliedAt) {
    return {
      isCoolingDown: true,
      label: lang === 'zh' ? '观测采集中（建议 7 天后对比真实流量增量）' : 'Observing impact (auto-evaluates after 7 days)',
    };
  }
  const ts = new Date(appliedAt).getTime();
  const hrs = Number.isFinite(ts) ? (Date.now() - ts) / 3_600_000 : 0;
  if (hrs < 72) {
    return {
      isCoolingDown: true,
      label:
        lang === 'zh'
          ? '观测采集中（建议 7 天后验收 Google 曝光与 UV 增量）'
          : 'Observing impact (evaluates Google & UV lift after 7 days)',
    };
  }
  return { isCoolingDown: false, label: '' };
}

export interface ReadyCopyPack {
  keyword: string;
  path: string;
  title: string;
  metaDescription: string;
  h1: string;
  faqs: { q: string; a: string }[];
  cmsSteps: string[];
  fullBundleText: string;
}

function smartTitleCase(phrase: string): string {
  const minor = new Set(['a', 'an', 'and', 'as', 'at', 'by', 'for', 'in', 'of', 'on', 'or', 'the', 'to', 'via', 'with', 'y', 'de', 'da', 'do', 'et', 'pour']);
  const words = phrase.trim().split(/\s+/).filter(Boolean);
  return words
    .map((w, idx) => {
      const low = w.toLowerCase();
      if (idx > 0 && idx < words.length - 1 && minor.has(low)) return low;
      return w.charAt(0).toUpperCase() + w.slice(1);
    })
    .join(' ');
}

export function buildReadyCopyPack(opts: {
  siteName: string;
  host: string;
  path: string;
  keyword: string;
  extraKeywords?: string[];
  missingTokens?: string[];
  presetQuestions?: string[];
  lang: 'en' | 'zh';
}): ReadyCopyPack {
  const cleanKw = (opts.keyword || 'online tool').trim();
  const capped = smartTitleCase(cleanKw);
  const brand = (opts.siteName || opts.host || 'Site').trim();
  const cleanPath = opts.path || '/';
  const extras = (opts.extraKeywords || []).filter((e) => e.trim().toLowerCase() !== cleanKw.toLowerCase()).slice(0, 2);

  const hasFreeWord = /\b(free|online|no signup|instant|gratis|gratuit|kostenlos)\b/i.test(cleanKw);
  const titleCore = hasFreeWord ? capped : `${capped} — Free Online Tool`;
  const rawTitle = `${titleCore} | ${brand}`;
  const title = rawTitle.length <= 64 ? rawTitle : `${capped} | ${brand}`;

  const extraClause = extras.length > 0 ? ` Supports ${extras.join(' and ')} directly in your browser.` : ' Fast, privacy-friendly, and mobile-ready.';
  const rawMeta = `Try ${cleanKw} free with ${brand} — instant results right in your browser with no signup required.${extraClause}`;
  const metaDescription = rawMeta.length <= 158 ? rawMeta : `${rawMeta.slice(0, 155).replace(/\s+\S*$/, '')}...`;

  const h1 = hasFreeWord ? capped : `Free Online ${capped}`;

  const faq1Q =
    opts.presetQuestions?.[0] ||
    `How do I use ${cleanKw} online without signing up?`;
  const faq1A = `Open ${brand}${cleanPath === '/' ? '' : ` (${cleanPath})`} in any desktop or mobile browser, enter your inputs, and get instant results with zero account setup or downloads.`;

  const faq2Q =
    opts.presetQuestions?.[1] ||
    `Is ${brand}'s ${cleanKw} completely free to use?`;
  const faq2A = `Yes. ${brand} keeps ${cleanKw} 100% free with unlimited runs and browser-local privacy—no login walls or hidden paywalls.`;

  const faqs = [
    { q: faq1Q, a: faq1A },
    { q: faq2Q, a: faq2A },
  ];

  const cmsSteps =
    opts.lang === 'zh'
      ? [
          `打开你网站后台（WordPress / Shopify / Webflow 等）对应页面 ${cleanPath} 的「SEO 设置」，替换「SEO 标题 (Title)」与「页面摘要 (Meta Description)」。`,
          `把页面最顶上的主大字标题（H1）微调为「${h1}」，确保读者 1 秒看懂能做什么。`,
          `在页面底部正文区加一个简短的「常见问题 (FAQ)」，直接粘入下方 2 组问答后点击保存发布即可。`,
        ]
      : [
          `Open page SEO settings for ${cleanPath} in your CMS (WordPress / Shopify / Webflow) and paste the SEO Title & Meta Description below.`,
          `Update the main top headline (H1) to "${h1}" so visitors immediately see the exact solution.`,
          `Paste the 2 short Q&A items into an FAQ block near the bottom of the page and publish.`,
        ];

  const fullBundleText = [
    `Page / 页面路径: ${cleanPath}`,
    `SEO Title: ${title}`,
    `Meta Description: ${metaDescription}`,
    `H1 Headline: ${h1}`,
    '',
    `FAQ 1 Q: ${faq1Q}`,
    `FAQ 1 A: ${faq1A}`,
    '',
    `FAQ 2 Q: ${faq2Q}`,
    `FAQ 2 A: ${faq2A}`,
  ].join('\n');

  return {
    keyword: cleanKw,
    path: cleanPath,
    title,
    metaDescription,
    h1,
    faqs,
    cmsSteps,
    fullBundleText,
  };
}

export function buildTaskReadyCopyPack(
  task: GrowthTaskRow,
  site: SiteConfig,
  lang: 'en' | 'zh'
): ReadyCopyPack | null {
  if (!['content_gap', 'seo_quick_win', 'ai_citation_gap'].includes(task.category)) {
    return null;
  }
  const ev = (task.evidence || {}) as Record<string, unknown>;
  const host = (site.domains?.[0] || site.site_id).replace(/^https?:\/\//, '').split('/')[0];
  let kw = String(ev.keyword || ev.query || '').trim();
  const questions = Array.isArray(ev.questions) ? (ev.questions as string[]).filter(Boolean) : [];
  const uncited = Array.isArray(ev.uncited_prompts) ? (ev.uncited_prompts as string[]).filter(Boolean) : [];
  if (!kw && uncited.length > 0) {
    kw = uncited[0];
  }
  if (!kw && questions.length > 0) {
    kw = (task.target_path || '/').replace(/^\//, '').replace(/[-/]+/g, ' ').trim() || site.name;
  }
  if (!kw) return null;
  const missTokens = Array.isArray(ev.missing_tokens) ? (ev.missing_tokens as string[]).filter(Boolean) : [];
  return buildReadyCopyPack({
    siteName: site.name,
    host,
    path: task.target_path || '/',
    keyword: kw,
    missingTokens: missTokens,
    presetQuestions: questions.length > 0 ? questions.slice(0, 2) : uncited.slice(0, 2),
    lang,
  });
}
