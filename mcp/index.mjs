#!/usr/bin/env node
import readline from 'node:readline';

const PROTOCOL_VERSION = '2024-11-05';
const SERVER_INFO = { name: 'prismuv-mcp', version: '1.0.0' };
const PERIODS = ['24h', 'today', '7d', '30d', '90d'];

const TOOLS = [
  {
    name: 'list_sites',
    description: 'List active sites tracked in PrismUV with their site_id, domains, and AdGuard mode.',
    inputSchema: { type: 'object', properties: {} },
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
];

async function apiGet(path, params = {}) {
  const base = (process.env.PRISMUV_API_URL || '').replace(/\/+$/, '');
  const token = process.env.PRISMUV_TOKEN || '';
  if (!base || !token) {
    throw new Error('PRISMUV_API_URL and PRISMUV_TOKEN environment variables are required.');
  }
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

async function runTool(name, args = {}) {
  const period = args.period || '7d';
  const sid = () => {
    if (!args.site_id) throw new Error('site_id is required');
    return encodeURIComponent(args.site_id);
  };
  switch (name) {
    case 'list_sites':
      return apiGet('/v1/sites');
    case 'get_fleet_overview':
      return apiGet('/v1/fleet/overview', { period });
    case 'get_site_overview':
      return apiGet(`/v1/sites/${sid()}/overview`, { period });
    case 'get_timeseries':
      return apiGet(`/v1/sites/${sid()}/timeseries`, { period, interval: args.interval });
    case 'get_pages_funnel':
      return apiGet(`/v1/sites/${sid()}/pages`, { period });
    case 'get_traffic_quality':
      return apiGet(`/v1/sites/${sid()}/quality`, { period });
    case 'get_ai_crawlers':
      return apiGet(`/v1/sites/${sid()}/crawlers`, { period });
    case 'get_js_errors':
      return apiGet(`/v1/sites/${sid()}/errors`, { period });
    case 'get_adguard_simulation':
      return apiGet(`/v1/sites/${sid()}/adguard/simulate`, { period });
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
