import React from 'react';
import type { GrowthTaskRow } from '@/lib/types';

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
  const low = s.toLowerCase();
  if (low === 'chatgpt' || low === 'chatgpt.com' || low === 'chat.openai.com') return 'ChatGPT';
  if (low === 'perplexity' || low === 'perplexity.ai') return 'Perplexity';
  if (low === 'claude' || low === 'claude.ai') return 'Claude';
  if (low === 'gemini' || low === 'gemini.google.com') return 'Gemini';
  if (low === 'copilot' || low === 'copilot.microsoft.com') return 'Copilot';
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
    const comps = Array.isArray(ev.top_competitors) ? (ev.top_competitors as string[]) : [];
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
