#!/usr/bin/env node
import readline from 'node:readline';

const PROTOCOL_VERSION = '2024-11-05';
const SERVER_INFO = { name: 'prismuv-mcp', version: '2.1.0' };
const PERIODS = ['24h', 'today', '7d', '30d', '90d'];
const DIMS = [
  'source',
  'channel',
  'ai_ref',
  'country',
  'region',
  'city',
  'device',
  'browser',
  'os',
  'screen_size',
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'entry_page',
  'exit_page',
  'goal',
  'outbound',
  'downloads',
];

const TOOLS = [
  {
    name: 'list_sites',
    description: 'List active sites tracked in PrismUV with their site_id, domains, and AdGuard mode.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'create_site',
    description: 'Register a new site in PrismUV (requires a write-scoped API token). Returns created site metadata and site_id.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Display name of the site' },
        domains: { type: 'array', items: { type: 'string' }, description: 'Allowed hostnames e.g. ["example.com", "www.example.com"]' },
        site_id: { type: 'string', description: 'Optional custom slug ID' },
        adguard_mode: { type: 'string', enum: ['off', 'shadow', 'loose', 'balanced', 'strict'] },
        primary_goal_event: { type: 'string', description: 'Primary conversion event name (default tool_run_success)' },
        public_share_enabled: { type: 'boolean' },
      },
      required: ['name', 'domains'],
    },
  },
  {
    name: 'get_fleet_overview',
    description: 'Get aggregated human UV, raw PV, optical purity %, AI edge crawls, and JS crashes across all sites.',
    inputSchema: {
      type: 'object',
      properties: { period: { type: 'string', enum: PERIODS, description: 'Window (default 7d)' } },
    },
  },
  {
    name: 'get_fleet_geo',
    description: 'Country-level traffic and AI edge crawl aggregation across all sites in the workspace.',
    inputSchema: {
      type: 'object',
      properties: { period: { type: 'string', enum: PERIODS, description: 'Window (default 7d)' } },
    },
  },
  {
    name: 'get_site_overview',
    description: 'Headline optical metrics for one site: verified human UV, purity %, bounce rate, conversion rate, AI crawls, and open JS errors.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: { type: 'string' },
        period: { type: 'string', enum: PERIODS },
      },
      required: ['site_id'],
    },
  },
  {
    name: 'get_realtime',
    description: 'Last 30 minutes live traffic telemetry: active human UV, minute-by-minute pulse bars, and recent live hits.',
    inputSchema: {
      type: 'object',
      properties: { site_id: { type: 'string' } },
      required: ['site_id'],
    },
  },
  {
    name: 'get_geo_map',
    description: 'Country breakdown (clean UV, raw PV, bot hits, and AI edge crawls) for one site.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: { type: 'string' },
        period: { type: 'string', enum: PERIODS },
      },
      required: ['site_id'],
    },
  },
  {
    name: 'get_timeseries',
    description: 'Hourly or daily time buckets with raw PV, clean PV, crawler PV, suspect PV, bot PV, and deploy release pins.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: { type: 'string' },
        period: { type: 'string', enum: PERIODS },
        interval: { type: 'string', enum: ['hour', 'day'] },
      },
      required: ['site_id'],
    },
  },
  {
    name: 'get_pages_funnel',
    description: 'Top pages ranked by clean human UV with dwell time, scroll depth, goal conversion rate, and JS error count.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: { type: 'string' },
        period: { type: 'string', enum: PERIODS },
      },
      required: ['site_id'],
    },
  },
  {
    name: 'get_breakdown',
    description: 'Break down traffic across source, channel, UTM tags, GEO AI referrals, device, browser, country, entry/exit pages, outbound links, or downloads.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: { type: 'string' },
        dim: { type: 'string', enum: DIMS },
        period: { type: 'string', enum: PERIODS },
        limit: { type: 'number' },
      },
      required: ['site_id'],
    },
  },
  {
    name: 'list_funnels',
    description: 'List configured conversion funnels for a site.',
    inputSchema: {
      type: 'object',
      properties: { site_id: { type: 'string' } },
      required: ['site_id'],
    },
  },
  {
    name: 'get_funnel_report',
    description: 'Evaluate step-by-step drop-off and conversion rate for a funnel.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: { type: 'string' },
        funnel_id: { type: 'string' },
        period: { type: 'string', enum: PERIODS },
      },
      required: ['site_id', 'funnel_id'],
    },
  },
  {
    name: 'get_traffic_quality',
    description: 'Invalid-traffic quality report: verdict breakdown, score histogram, fired signals, suspicious sessions, and anomalies.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: { type: 'string' },
        period: { type: 'string', enum: PERIODS },
      },
      required: ['site_id'],
    },
  },
  {
    name: 'get_ai_crawlers',
    description: 'GEO telemetry: AI/Search edge crawlers (GPTBot, ClaudeBot, PerplexityBot, Googlebot) and human AI citation referral conversions.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: { type: 'string' },
        period: { type: 'string', enum: PERIODS },
      },
      required: ['site_id'],
    },
  },
  {
    name: 'get_js_errors',
    description: 'Release-grouped client JS runtime exceptions and P75 Core Web Vitals (LCP, INP, CLS).',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: { type: 'string' },
        period: { type: 'string', enum: PERIODS },
      },
      required: ['site_id'],
    },
  },
  {
    name: 'get_adguard_simulation',
    description: 'Simulate loose, balanced, and strict Fail-Open AdGuard blocking rates and estimated human false-positives.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: { type: 'string' },
        period: { type: 'string', enum: PERIODS },
      },
      required: ['site_id'],
    },
  },
  {
    name: 'get_session_timeline',
    description: 'Inspect the ordered event timeline, IVT risk flags, device metadata, and Web Vitals for a single session.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: { type: 'string' },
        session_id: { type: 'string' },
      },
      required: ['site_id', 'session_id'],
    },
  },
  {
    name: 'run_self_test',
    description: 'Run the 6-point infrastructure, IVT scoring, GEO classifier, SDK size, and ingestion handshake self-diagnostic for a site.',
    inputSchema: {
      type: 'object',
      properties: { site_id: { type: 'string' } },
      required: ['site_id'],
    },
  },
  {
    name: 'run_geo_audit',
    description: 'Fetch live SSR HTML, robots.txt, /llms.txt, sitemap.xml, and JSON-LD schema for a site URL and compute a 100-pt GEO citability score + prioritized action plan.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: { type: 'string' },
        url: { type: 'string', description: 'Optional specific page URL on the site domain' },
      },
      required: ['site_id'],
    },
  },
  {
    name: 'get_geo_audits',
    description: 'Fetch historical GEO citability & readiness audit reports for a site.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: { type: 'string' },
        limit: { type: 'number' },
      },
      required: ['site_id'],
    },
  },
  {
    name: 'list_keywords',
    description: 'List tracked SEO/GEO keywords for a site correlated with on-page match score, target page clean UV, AI referrals, AI edge crawls, and conversion rate.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: { type: 'string' },
        period: { type: 'string', enum: PERIODS },
      },
      required: ['site_id'],
    },
  },
  {
    name: 'add_keywords',
    description: 'Register one keyword or a list of keywords mapped to target paths and intent (requires write token).',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: { type: 'string' },
        keyword: { type: 'string' },
        target_path: { type: 'string' },
        intent: { type: 'string', enum: ['commercial', 'informational', 'transactional', 'navigational'] },
        items: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              keyword: { type: 'string' },
              target_path: { type: 'string' },
              intent: { type: 'string' },
            },
            required: ['keyword'],
          },
        },
      },
      required: ['site_id'],
    },
  },
  {
    name: 'check_keywords',
    description: 'Fetch live target pages for tracked keywords and recompute Title/H1/Meta/Headings/Body/Schema alignment scores and daily snapshots (requires write token).',
    inputSchema: {
      type: 'object',
      properties: { site_id: { type: 'string' } },
      required: ['site_id'],
    },
  },
  {
    name: 'pull_ranked_keywords',
    description: 'Pull existing Google Top-100 ranked keywords for a site domain via DataForSEO with monthly search volume, CPC, keyword difficulty, and estimated traffic (requires write token).',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: { type: 'string' },
        limit: { type: 'number', description: 'Max keywords to pull (default 30)' },
        country: { type: 'string', description: 'ISO country code e.g. US, GB (default US)' },
      },
      required: ['site_id'],
    },
  },
  {
    name: 'enrich_keywords_serp',
    description: 'Enrich tracked keywords with DataForSEO monthly search volume + CPC ($) and Serper live Google rank, top competing domains, and People Also Ask questions (requires write token).',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: { type: 'string' },
        limit: { type: 'number', description: 'Max keywords for live SERP check (default 10)' },
        country: { type: 'string', description: 'ISO country code e.g. US (default US)' },
      },
      required: ['site_id'],
    },
  },
  {
    name: 'get_gsc_queries',
    description: 'Fetch synced real incoming Google Search Console queries (clicks, impressions, CTR, average position, quick wins) correlated with PrismUV clean UV and conversions.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: { type: 'string' },
        limit: { type: 'number' },
      },
      required: ['site_id'],
    },
  },
  {
    name: 'generate_growth_plan',
    description: 'Scan live telemetry, SDK delivery (including fail_open detection), GEO audits, keywords, GSC quick wins & JS errors to generate prioritized optimization tasks (requires write token).',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: { type: 'string' },
        include_install_check: { type: 'boolean', description: 'Verify live HTML & SDK bundle during scan (default false)' },
      },
      required: ['site_id'],
    },
  },
  {
    name: 'list_growth_tasks',
    description: 'List prioritized Growth Copilot optimization tasks, ready AI fix prompts, and Before/After impact metrics.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: { type: 'string' },
        status: { type: 'string', description: 'all | open | applied | dismissed' },
      },
      required: ['site_id'],
    },
  },
  {
    name: 'update_growth_task',
    description: 'Mark a Growth Copilot optimization task applied (capturing telemetry baseline) or dismissed/reopened (requires write token).',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: { type: 'string' },
        task_id: { type: 'string' },
        status: { type: 'string', description: 'open | applied | dismissed' },
        applied_release_tag: { type: 'string' },
      },
      required: ['site_id', 'task_id', 'status'],
    },
  },
  {
    name: 'generate_geo_assets',
    description: 'Generate ready-to-deploy llms.txt, FAQPage JSON-LD (from PAA/keywords), and SoftwareApplication JSON-LD for a site.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: { type: 'string' },
      },
      required: ['site_id'],
    },
  },
  {
    name: 'get_revenue_summary',
    description: 'Get verified Creem/Stripe net payment revenue, refunds deducted, Revenue Per Visitor (RPV), and attributed source/channel breakdown for a site.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: { type: 'string' },
        period: { type: 'string', description: '24h | today | 7d | 30d | 90d (default 30d)' },
      },
      required: ['site_id'],
    },
  },
  {
    name: 'get_keyword_history',
    description: 'Fetch 30d/90d daily snapshots (Google rank, fit score, clean UV, AI referrals) and deployed release pins for a tracked keyword.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: { type: 'string' },
        keyword_id: { type: 'string' },
        days: { type: 'number', description: 'Window days 7..180 (default 30)' },
      },
      required: ['site_id', 'keyword_id'],
    },
  },
  {
    name: 'get_geo_trend',
    description: 'Fetch multi-day GEO Citability overall & sub-score progression alongside deployed release pins.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: { type: 'string' },
        days: { type: 'number', description: 'Window days 7..180 (default 90)' },
      },
      required: ['site_id'],
    },
  },
  {
    name: 'run_sitemap_geo_audit',
    description: 'Recursively crawl /sitemap.xml for a site, score up to 50 pages for JSON-LD, thin SSR, and duplicate titles/meta, and power llms-full.txt.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: { type: 'string' },
        sitemap_url: { type: 'string', description: 'Optional override sitemap URL' },
        max_pages: { type: 'number', description: 'Max pages to audit 1..50 (default 20)' },
      },
      required: ['site_id'],
    },
  },
  {
    name: 'run_ai_citation_check',
    description: 'Probe Google AI Overview (DataForSEO load_async_ai_overview) and/or ChatGPT Web Search across monitored buyer prompts for brand mentions, domain citations & competitors. Uses 24h dedupe cache unless force_refresh is true.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: { type: 'string' },
        limit: { type: 'number', description: 'Max prompts to probe 1..10 (default 5)' },
        engine: { type: 'string', description: 'auto | google_ai_overview | chatgpt_web_search | serper_serp | perplexity_sonar' },
        force_refresh: { type: 'boolean', description: 'Bypass 24h same-prompt+engine dedupe cache (consumes monthly AI quota)' },
      },
      required: ['site_id'],
    },
  },
  {
    name: 'get_ai_visibility_report',
    description: 'Get Share-of-Voice metrics (mention %, citation %), Top Cited Competitors, 3rd-Party Authority sources (Reddit/G2/GitHub), and 30d AI referral UV.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: { type: 'string' },
        days: { type: 'number', description: 'Window days 7..180 (default 30)' },
      },
      required: ['site_id'],
    },
  },
];

function config() {
  const base = (process.env.PRISMUV_API_URL || '').replace(/\/+$/, '');
  const token = process.env.PRISMUV_TOKEN || '';
  if (!base || !token) {
    throw new Error('PRISMUV_API_URL and PRISMUV_TOKEN environment variables are required.');
  }
  return { base, token };
}

async function apiGet(path, params = {}) {
  const { base, token } = config();
  const url = new URL(base + path);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
  }
  const res = await fetch(url, {
    headers: { authorization: `Bearer ${token}`, accept: 'application/json' },
  });
  const txt = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${txt.slice(0, 200)}`);
  return JSON.parse(txt);
}

async function apiWrite(method, path, body = {}) {
  const { base, token } = config();
  const res = await fetch(new URL(base + path), {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
      accept: 'application/json',
    },
    body: JSON.stringify(body),
  });
  const txt = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${txt.slice(0, 200)}`);
  return JSON.parse(txt);
}

const apiPost = (path, body = {}) => apiWrite('POST', path, body);
const apiPatch = (path, body = {}) => apiWrite('PATCH', path, body);

async function runTool(name, args = {}) {
  const period = args.period || '7d';
  const sid = () => {
    if (!args.site_id) throw new Error('site_id is required');
    return encodeURIComponent(args.site_id);
  };
  switch (name) {
    case 'list_sites':
      return apiGet('/v1/sites');
    case 'create_site':
      return apiPost('/v1/sites', {
        name: args.name,
        domains: args.domains,
        site_id: args.site_id,
        adguard_mode: args.adguard_mode || 'shadow',
        primary_goal_event: args.primary_goal_event || 'tool_run_success',
        public_share_enabled: Boolean(args.public_share_enabled),
      });
    case 'get_fleet_overview':
      return apiGet('/v1/fleet/overview', { period });
    case 'get_fleet_geo':
      return apiGet('/v1/fleet/geo', { period });
    case 'get_site_overview':
      return apiGet(`/v1/sites/${sid()}/overview`, { period });
    case 'get_realtime':
      return apiGet(`/v1/sites/${sid()}/realtime`);
    case 'get_geo_map':
      return apiGet(`/v1/sites/${sid()}/geo`, { period });
    case 'get_timeseries':
      return apiGet(`/v1/sites/${sid()}/timeseries`, { period, interval: args.interval });
    case 'get_pages_funnel':
      return apiGet(`/v1/sites/${sid()}/pages`, { period });
    case 'get_breakdown':
      return apiGet(`/v1/sites/${sid()}/breakdown`, {
        period,
        dim: args.dim || 'source',
        limit: args.limit || 20,
      });
    case 'list_funnels':
      return apiGet(`/v1/sites/${sid()}/funnels`);
    case 'get_funnel_report':
      if (!args.funnel_id) throw new Error('funnel_id is required');
      return apiGet(`/v1/sites/${sid()}/funnels/${encodeURIComponent(args.funnel_id)}/report`, { period });
    case 'get_traffic_quality':
      return apiGet(`/v1/sites/${sid()}/quality`, { period });
    case 'get_ai_crawlers':
      return apiGet(`/v1/sites/${sid()}/crawlers`, { period });
    case 'get_js_errors':
      return apiGet(`/v1/sites/${sid()}/errors`, { period });
    case 'get_adguard_simulation':
      return apiGet(`/v1/sites/${sid()}/adguard/simulate`, { period });
    case 'get_session_timeline':
      if (!args.session_id) throw new Error('session_id is required');
      return apiGet(`/v1/sites/${sid()}/sessions/${encodeURIComponent(args.session_id)}`);
    case 'run_self_test':
      return apiPost(`/v1/sites/${sid()}/self-test`, {});
    case 'run_geo_audit':
      return apiPost(`/v1/sites/${sid()}/geo/audit`, args.url ? { url: args.url } : {});
    case 'get_geo_audits':
      return apiGet(`/v1/sites/${sid()}/geo/audits`, { limit: args.limit || 10 });
    case 'list_keywords':
      return apiGet(`/v1/sites/${sid()}/keywords`, { period });
    case 'add_keywords':
      return apiPost(`/v1/sites/${sid()}/keywords`, args.items ? { items: args.items } : {
        keyword: args.keyword,
        target_path: args.target_path || '/',
        intent: args.intent || 'commercial',
      });
    case 'check_keywords':
      return apiPost(`/v1/sites/${sid()}/keywords/check`, {});
    case 'pull_ranked_keywords':
      return apiPost(`/v1/sites/${sid()}/keywords/pull-ranked`, {
        limit: args.limit || 30,
        country: args.country || 'US',
      });
    case 'enrich_keywords_serp':
      return apiPost(`/v1/sites/${sid()}/keywords/enrich`, {
        limit: args.limit || 10,
        country: args.country || 'US',
      });
    case 'get_gsc_queries':
      return apiGet(`/v1/sites/${sid()}/gsc/queries`, { limit: args.limit || 100 });
    case 'generate_growth_plan':
      return apiPost(`/v1/sites/${sid()}/copilot/generate`, {
        include_install_check: Boolean(args.include_install_check),
      });
    case 'list_growth_tasks':
      return apiGet(`/v1/sites/${sid()}/copilot/tasks`, { status: args.status || 'all' });
    case 'update_growth_task':
      if (!args.task_id) throw new Error('task_id is required');
      return apiPatch(`/v1/sites/${sid()}/copilot/tasks/${encodeURIComponent(args.task_id)}`, {
        status: args.status || 'applied',
        applied_release_tag: args.applied_release_tag,
      });
    case 'generate_geo_assets':
      return apiPost(`/v1/sites/${sid()}/copilot/generate-assets`, {});
    case 'get_revenue_summary':
      return apiGet(`/v1/sites/${sid()}/revenue/summary`, { period: args.period || '30d' });
    case 'get_keyword_history':
      if (!args.keyword_id) throw new Error('keyword_id is required');
      return apiGet(`/v1/sites/${sid()}/keywords/${encodeURIComponent(args.keyword_id)}/history`, {
        days: args.days || 30,
      });
    case 'get_geo_trend':
      return apiGet(`/v1/sites/${sid()}/geo/trend`, { days: args.days || 90 });
    case 'run_sitemap_geo_audit':
      return apiPost(`/v1/sites/${sid()}/geo/audit-sitemap`, {
        sitemap_url: args.sitemap_url,
        max_pages: args.max_pages || 20,
      });
    case 'run_ai_citation_check':
      return apiPost(`/v1/sites/${sid()}/ai-visibility/check`, {
        limit: args.limit || 5,
        engine: args.engine || 'auto',
        force_refresh: Boolean(args.force_refresh),
      });
    case 'get_ai_visibility_report':
      return apiGet(`/v1/sites/${sid()}/ai-visibility/summary`, { days: args.days || 30 });
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

function send(obj) {
  process.stdout.write(JSON.stringify(obj) + '\n');
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', async (line) => {
  if (!line.trim()) return;
  let req;
  try {
    req = JSON.parse(line);
  } catch {
    return;
  }
  const { id, method, params } = req;
  if (method === 'notifications/initialized') return;

  try {
    if (method === 'initialize') {
      send({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: PROTOCOL_VERSION,
          capabilities: { tools: {} },
          serverInfo: SERVER_INFO,
        },
      });
    } else if (method === 'tools/list') {
      send({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
    } else if (method === 'tools/call') {
      const out = await runTool(params?.name, params?.arguments || {});
      send({
        jsonrpc: '2.0',
        id,
        result: { content: [{ type: 'text', text: JSON.stringify(out, null, 2) }] },
      });
    } else if (id !== undefined) {
      send({ jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } });
    }
  } catch (err) {
    if (id !== undefined) {
      send({
        jsonrpc: '2.0',
        id,
        result: { isError: true, content: [{ type: 'text', text: err?.message || String(err) }] },
      });
    }
  }
});
