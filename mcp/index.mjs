#!/usr/bin/env node
import readline from 'node:readline';

const SUPPORTED_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];
const DEFAULT_PROTOCOL_VERSION = '2025-03-26';
const SERVER_INFO = { name: 'prismuv-mcp', version: '2.1.1' };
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

const ANNOT_READ = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};
const ANNOT_WRITE_IDEMPOTENT = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};
const ANNOT_WRITE_ACTION = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
  openWorldHint: true,
};

const SITE_ID_PROP = {
  type: 'string',
  description: 'PrismUV site slug identifier (e.g. "prismuv-abc123") returned by list_sites.',
};
const PERIOD_7D_PROP = {
  type: 'string',
  enum: PERIODS,
  default: '7d',
  description: 'Lookback window relative to now (default "7d").',
};
const PERIOD_30D_PROP = {
  type: 'string',
  enum: PERIODS,
  default: '30d',
  description: 'Lookback window relative to now (default "30d").',
};

const TOOLS = [
  {
    name: 'list_sites',
    title: 'List Tracked PrismUV Sites',
    annotations: ANNOT_READ,
    description:
      'List all active properties in your PrismUV workspace with each site_id, domains, AdGuard mode, and goal config. Use this to discover valid site slugs; for cross-site traffic totals, use get_fleet_overview. Read-only with a read token; returns a JSON site array.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'create_site',
    title: 'Register New PrismUV Site',
    annotations: ANNOT_WRITE_ACTION,
    description:
      'Create a new tracked property in PrismUV and return its site_id, snippet script tag, and ingestion secret. Use this only to provision a new domain; for existing properties, use list_sites. Requires a write token (HTTP 403 if read-only) and persists in the workspace until deleted.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Human-readable display name for the tracked property.' },
        domains: {
          type: 'array',
          items: { type: 'string' },
          description: 'Allowed hostnames without scheme (e.g. ["example.com", "www.example.com"]).',
        },
        site_id: {
          type: 'string',
          description: 'Optional URL-safe slug identifier; generated automatically from name when omitted.',
        },
        adguard_mode: {
          type: 'string',
          enum: ['off', 'shadow', 'loose', 'balanced', 'strict'],
          default: 'shadow',
          description: 'Initial Fail-Open AdGuard invalid-traffic defense mode (default "shadow").',
        },
        primary_goal_event: {
          type: 'string',
          default: 'tool_run_success',
          description: 'Primary custom conversion event name tracked for this site (default "tool_run_success").',
        },
        public_share_enabled: {
          type: 'boolean',
          default: false,
          description: 'Whether a read-only public dashboard share link should be enabled (default false).',
        },
      },
      required: ['name', 'domains'],
    },
  },
  {
    name: 'get_fleet_overview',
    title: 'Get Workspace Fleet Overview',
    annotations: ANNOT_READ,
    description:
      'Aggregate clean human UV, raw PV, optical purity %, AI edge crawls, and open JS crashes across all workspace sites. Use for cross-portfolio health checks; for one property, use get_site_overview. Read-only via read token; excludes confirmed bots from clean UV totals.',
    inputSchema: {
      type: 'object',
      properties: { period: PERIOD_7D_PROP },
    },
  },
  {
    name: 'get_fleet_geo',
    title: 'Get Workspace Country Distribution',
    annotations: ANNOT_READ,
    description:
      'Aggregate country-level clean human UV, AI edge crawls, and bot counts across all sites in the workspace. Use for portfolio geography rollups; for one site country breakdown, use get_geo_map. Read-only via read token; returns sorted country rows.',
    inputSchema: {
      type: 'object',
      properties: { period: PERIOD_7D_PROP },
    },
  },
  {
    name: 'get_site_overview',
    title: 'Get Single Site Overview',
    annotations: ANNOT_READ,
    description:
      'Return headline optical metrics for one site: clean human UV, optical purity %, bounce rate, conversion rate, AI crawls, and open JS errors. Use for single-site snapshots; for multi-site rollups or bucketed trends, use get_fleet_overview or get_timeseries. Read-only via read token; HTTP 404 if unknown site_id.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: SITE_ID_PROP,
        period: PERIOD_7D_PROP,
      },
      required: ['site_id'],
    },
  },
  {
    name: 'get_realtime',
    title: 'Get Live 30-Minute Telemetry',
    annotations: ANNOT_READ,
    description:
      'Retrieve the trailing 30-minute live stream for a site, returning active human UV, minute-by-minute pulse counts, and recent session events. Use for live deploy verification or current sessions; for historical periods, use get_timeseries. Read-only via read token; HTTP 404 if unknown site_id.',
    inputSchema: {
      type: 'object',
      properties: { site_id: SITE_ID_PROP },
      required: ['site_id'],
    },
  },
  {
    name: 'get_geo_map',
    title: 'Get Site Country Breakdown',
    annotations: ANNOT_READ,
    description:
      'Retrieve country-level clean human UV, raw PV, bot hits, and AI edge crawls for a single site. Use to inspect regional traffic quality; for workspace-wide country rollups or sub-country filters, use get_fleet_geo or get_breakdown. Read-only via read token; HTTP 404 if unknown site_id.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: SITE_ID_PROP,
        period: PERIOD_7D_PROP,
      },
      required: ['site_id'],
    },
  },
  {
    name: 'get_timeseries',
    title: 'Get Site Traffic Timeseries',
    annotations: ANNOT_READ,
    description:
      'Fetch ordered hourly or daily time buckets with raw PV, clean PV, AI crawler PV, suspect PV, bot PV, and release pins. Use to chart traffic shifts or correlate deploys; for headline totals or live 30-minute pulses, use get_site_overview or get_realtime. Read-only via read token; omits empty release markers.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: SITE_ID_PROP,
        period: PERIOD_7D_PROP,
        interval: {
          type: 'string',
          enum: ['hour', 'day'],
          description: 'Bucket granularity; omit to let PrismUV pick automatically for the chosen period.',
        },
      },
      required: ['site_id'],
    },
  },
  {
    name: 'get_pages_funnel',
    title: 'Get Top Pages Engagement Funnel',
    annotations: ANNOT_READ,
    description:
      'Rank landing and content paths by clean human UV alongside dwell time, scroll depth, goal conversion rate, and JS error counts. Use for page-level performance; for multi-step funnels or non-page dimensions, use get_funnel_report or get_breakdown. Read-only via read token; excludes bot traffic.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: SITE_ID_PROP,
        period: PERIOD_7D_PROP,
      },
      required: ['site_id'],
    },
  },
  {
    name: 'get_breakdown',
    title: 'Get Dimension Traffic Breakdown',
    annotations: ANNOT_READ,
    description:
      'Group clean site traffic by one selected dimension (referrers, AI referrals, UTM tags, devices, geo, entry/exit pages, goals, or downloads). Use when slicing by a single attribute; for per-page engagement stats, use get_pages_funnel. Read-only via read token; capped by limit.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: SITE_ID_PROP,
        dim: {
          type: 'string',
          enum: DIMS,
          default: 'source',
          description: 'Traffic dimension to group by (default "source").',
        },
        period: PERIOD_7D_PROP,
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 20,
          description: 'Maximum ranked breakdown rows to return (default 20).',
        },
      },
      required: ['site_id'],
    },
  },
  {
    name: 'list_funnels',
    title: 'List Site Conversion Funnels',
    annotations: ANNOT_READ,
    description:
      'List all conversion funnel definitions configured for a site with each funnel_id, step definitions, and metadata. Use to discover funnel IDs; to compute step conversion rates, use get_funnel_report. Read-only via read token; HTTP 404 if unknown site_id.',
    inputSchema: {
      type: 'object',
      properties: { site_id: SITE_ID_PROP },
      required: ['site_id'],
    },
  },
  {
    name: 'get_funnel_report',
    title: 'Evaluate Funnel Step Conversion',
    annotations: ANNOT_READ,
    description:
      'Compute step-by-step clean user counts, drop-off %, and overall completion rate for one funnel. Use to diagnose funnel bottlenecks; to browse funnel IDs or individual page metrics, use list_funnels or get_pages_funnel. Read-only via read token; HTTP 404 if unknown site_id or funnel_id.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: SITE_ID_PROP,
        funnel_id: {
          type: 'string',
          description: 'Funnel UUID or slug returned by list_funnels.',
        },
        period: PERIOD_7D_PROP,
      },
      required: ['site_id', 'funnel_id'],
    },
  },
  {
    name: 'get_traffic_quality',
    title: 'Inspect Invalid Traffic Quality',
    annotations: ANNOT_READ,
    description:
      'Return the 3-layer IVT quality audit for a site: verdict counts, bot-score histogram, fired signals, anomalies, and flagged session_ids. Use for bot/fraud diagnostics; to inspect one session or preview blocking thresholds, use get_session_timeline or get_adguard_simulation. Read-only via read token.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: SITE_ID_PROP,
        period: PERIOD_7D_PROP,
      },
      required: ['site_id'],
    },
  },
  {
    name: 'get_ai_crawlers',
    title: 'Get AI Crawler Edge Telemetry',
    annotations: ANNOT_READ,
    description:
      'Report edge hits by AI/search bots (GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot, Googlebot) paired with human AI referral conversions. Use for crawler activity and referral volume; for live prompt citations, use run_ai_citation_check or get_ai_visibility_report. Read-only via read token.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: SITE_ID_PROP,
        period: PERIOD_7D_PROP,
      },
      required: ['site_id'],
    },
  },
  {
    name: 'get_js_errors',
    title: 'Get Release JS Errors and Vitals',
    annotations: ANNOT_READ,
    description:
      'List release-grouped client JavaScript exceptions with occurrence counts alongside P75 Core Web Vitals (LCP, INP, CLS). Use for frontend regression triage; for a single visitor trace, use get_session_timeline. Read-only via read token; HTTP 404 if unknown site_id.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: SITE_ID_PROP,
        period: PERIOD_7D_PROP,
      },
      required: ['site_id'],
    },
  },
  {
    name: 'get_adguard_simulation',
    title: 'Simulate AdGuard IVT Thresholds',
    annotations: ANNOT_READ,
    description:
      'Simulate how loose, balanced, and strict Fail-Open AdGuard modes affect blocked IVT % and estimated human false positives on historical traffic. Use to tune blocking sensitivity without altering live rules; for signal breakdown, use get_traffic_quality. Read-only via read token; changes nothing.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: SITE_ID_PROP,
        period: PERIOD_7D_PROP,
      },
      required: ['site_id'],
    },
  },
  {
    name: 'get_session_timeline',
    title: 'Inspect Single Session Timeline',
    annotations: ANNOT_READ,
    description:
      'Retrieve the chronological event sequence, IVT risk signals, Web Vitals, and device context for a single session_id. Use for deep forensic debugging; for aggregate bot reports or recent sessions, use get_traffic_quality or get_realtime. Read-only via read token; HTTP 404 if unknown session_id.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: SITE_ID_PROP,
        session_id: {
          type: 'string',
          description: 'Session identifier obtained from get_realtime or get_traffic_quality.',
        },
      },
      required: ['site_id', 'session_id'],
    },
  },
  {
    name: 'run_self_test',
    title: 'Run Site Integration Self-Test',
    annotations: ANNOT_WRITE_IDEMPOTENT,
    description:
      'Execute a 6-point diagnostic verifying ingestion handshake, IVT scoring, GEO classification, and SDK bundle health, returning pass/fail checks. Use to validate tracking setup; for SEO/AI readiness scoring, use run_geo_audit. Requires a write token (HTTP 403 if read-only) and logs a test check result.',
    inputSchema: {
      type: 'object',
      properties: { site_id: SITE_ID_PROP },
      required: ['site_id'],
    },
  },
  {
    name: 'run_geo_audit',
    title: 'Run Live Single-Page GEO Audit',
    annotations: ANNOT_WRITE_ACTION,
    description:
      'Crawl a live site URL (or site root if url is omitted) along with robots.txt, /llms.txt, sitemap.xml, and JSON-LD to store a 100-point GEO citability report. Use for one URL; for multi-page sitemap audits or cached past audits, use run_sitemap_geo_audit or get_geo_audits. Requires a write token and makes outbound HTTP fetches.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: SITE_ID_PROP,
        url: {
          type: 'string',
          description: 'Optional full HTTPS page URL on the site domain; defaults to the primary homepage.',
        },
      },
      required: ['site_id'],
    },
  },
  {
    name: 'get_geo_audits',
    title: 'List Historical GEO Audit Reports',
    annotations: ANNOT_READ,
    description:
      'Fetch stored 100-point GEO audit reports and action items for a site without triggering a new crawl. Use to review previous audits; to run a fresh live check or view multi-day score curves, use run_geo_audit or get_geo_trend. Read-only via read token; capped by limit.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: SITE_ID_PROP,
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 50,
          default: 10,
          description: 'Maximum stored audit reports to return, newest first (default 10).',
        },
      },
      required: ['site_id'],
    },
  },
  {
    name: 'list_keywords',
    title: 'List Tracked SEO Keywords',
    annotations: ANNOT_READ,
    description:
      'List tracked SEO/GEO keywords for a site alongside latest on-page match scores, target page clean UV, AI referrals, edge crawls, and conversions. Use to inspect keyword metrics; to view multi-day history or add keywords, use get_keyword_history or add_keywords. Read-only via read token.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: SITE_ID_PROP,
        period: PERIOD_7D_PROP,
      },
      required: ['site_id'],
    },
  },
  {
    name: 'add_keywords',
    title: 'Register Tracked SEO Keywords',
    annotations: ANNOT_WRITE_IDEMPOTENT,
    description:
      'Register one keyword (via top-level fields) or a batch (via items) mapped to target_path and intent on a site. Use to start tracking new terms; to auto-import ranked Google keywords from DataForSEO, use pull_ranked_keywords. Requires a write token (HTTP 403 if read-only); persists keywords safely in DB.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: SITE_ID_PROP,
        keyword: {
          type: 'string',
          description: 'Single target search term to track when items array is omitted.',
        },
        target_path: {
          type: 'string',
          default: '/',
          description: 'Site route path mapped to this keyword (default "/").',
        },
        intent: {
          type: 'string',
          enum: ['commercial', 'informational', 'transactional', 'navigational'],
          default: 'commercial',
          description: 'Search intent classification for the single keyword (default "commercial").',
        },
        items: {
          type: 'array',
          description: 'Batch array of keyword definitions; overrides top-level single-keyword fields when supplied.',
          items: {
            type: 'object',
            properties: {
              keyword: { type: 'string', description: 'Target search term to track.' },
              target_path: { type: 'string', default: '/', description: 'Site route path mapped to this keyword.' },
              intent: {
                type: 'string',
                enum: ['commercial', 'informational', 'transactional', 'navigational'],
                default: 'commercial',
                description: 'Search intent classification.',
              },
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
    title: 'Re-Score Keyword On-Page Fit',
    annotations: ANNOT_WRITE_ACTION,
    description:
      'Fetch live target pages for tracked keywords and record updated Title/H1/Meta/Body/Schema alignment scores and daily snapshots. Use after page edits; to inspect stored scores without live crawling, use list_keywords. Requires a write token (HTTP 403 if read-only) and crawls live site pages.',
    inputSchema: {
      type: 'object',
      properties: { site_id: SITE_ID_PROP },
      required: ['site_id'],
    },
  },
  {
    name: 'pull_ranked_keywords',
    title: 'Import Google Ranked Keywords',
    annotations: ANNOT_WRITE_ACTION,
    description:
      'Query DataForSEO for Google Top-100 ranked keywords on a site domain (with search volume, CPC, difficulty, and est. traffic) and import them. Use to discover existing rankings; for manual additions or live Serper checks on tracked terms, use add_keywords or enrich_keywords_serp. Requires a write token and consumes DataForSEO quota.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: SITE_ID_PROP,
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 30,
          description: 'Maximum top ranked keywords to fetch from DataForSEO (default 30).',
        },
        country: {
          type: 'string',
          default: 'US',
          description: 'ISO 3166-1 alpha-2 country code for Google location (e.g. "US", "GB", default "US").',
        },
      },
      required: ['site_id'],
    },
  },
  {
    name: 'enrich_keywords_serp',
    title: 'Enrich Keywords With SERP Data',
    annotations: ANNOT_WRITE_ACTION,
    description:
      'Fetch DataForSEO volume/CPC and live Serper Google rank, competing domains, and People Also Ask questions for tracked keywords. Use for SERP intelligence on existing keywords; to discover unadded ranked terms, use pull_ranked_keywords. Requires a write token and consumes DataForSEO/Serper quota.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: SITE_ID_PROP,
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 50,
          default: 10,
          description: 'Maximum tracked keywords to probe via live SERP check (default 10).',
        },
        country: {
          type: 'string',
          default: 'US',
          description: 'ISO 3166-1 alpha-2 country code for SERP ranking locale (default "US").',
        },
      },
      required: ['site_id'],
    },
  },
  {
    name: 'get_gsc_queries',
    title: 'Get Google Search Console Queries',
    annotations: ANNOT_READ,
    description:
      'Retrieve synced Google Search Console queries (clicks, impressions, CTR, avg position, quick-win flags) joined with PrismUV clean UV and conversions. Use for real Google organic query analysis; for keyword SERP audits, use list_keywords. Read-only via read token; returns empty if GSC is unconnected.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: SITE_ID_PROP,
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 500,
          default: 100,
          description: 'Maximum synced Search Console query rows to return (default 100).',
        },
      },
      required: ['site_id'],
    },
  },
  {
    name: 'generate_growth_plan',
    title: 'Generate Growth Copilot Plan',
    annotations: ANNOT_WRITE_ACTION,
    description:
      'Analyze site telemetry, GEO audits, tracked keywords, GSC quick wins, and JS errors to synthesize and store prioritized Growth Copilot tasks. Use to refresh recommendations; to read existing tasks without regenerating, use list_growth_tasks. Requires a write token; optional install check crawls live HTML/SDK.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: SITE_ID_PROP,
        include_install_check: {
          type: 'boolean',
          default: false,
          description: 'Set true to fetch live site HTML and verify SDK bundle installation during the scan (default false).',
        },
      },
      required: ['site_id'],
    },
  },
  {
    name: 'list_growth_tasks',
    title: 'List Growth Copilot Tasks',
    annotations: ANNOT_READ,
    description:
      'Return existing Growth Copilot optimization tasks, AI fix prompts, and Before/After impact metrics filtered by status. Use to read pending or completed tasks; to recompute tasks from fresh signals or change task status, use generate_growth_plan or update_growth_task. Read-only via read token.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: SITE_ID_PROP,
        status: {
          type: 'string',
          enum: ['all', 'open', 'applied', 'dismissed'],
          default: 'all',
          description: 'Task lifecycle filter (default "all").',
        },
      },
      required: ['site_id'],
    },
  },
  {
    name: 'update_growth_task',
    title: 'Update Growth Task Status',
    annotations: ANNOT_WRITE_IDEMPOTENT,
    description:
      'Change a Growth Copilot task_id status; setting status to applied also records a telemetry baseline and optional applied_release_tag for Before/After verification. Use after fixing or skipping a task; to list IDs, use list_growth_tasks. Requires a write token (HTTP 403 if read-only); HTTP 404 if unknown task_id.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: SITE_ID_PROP,
        task_id: {
          type: 'string',
          description: 'Growth Copilot task identifier returned by list_growth_tasks.',
        },
        status: {
          type: 'string',
          enum: ['open', 'applied', 'dismissed'],
          description: 'New lifecycle status; transitions are reversible.',
        },
        applied_release_tag: {
          type: 'string',
          description: 'Optional deploy release identifier (e.g. git SHA or tag) pinned with an applied task.',
        },
      },
      required: ['site_id', 'task_id', 'status'],
    },
  },
  {
    name: 'generate_geo_assets',
    title: 'Generate GEO JSON-LD and llms.txt',
    annotations: ANNOT_WRITE_IDEMPOTENT,
    description:
      'Generate and return ready-to-deploy llms.txt, FAQPage JSON-LD (derived from PAA/keywords), and SoftwareApplication JSON-LD tailored to a site. Use for drop-in GEO files; to score live pages, use run_geo_audit. Requires a write token (HTTP 403 if read-only) without modifying external site files.',
    inputSchema: {
      type: 'object',
      properties: { site_id: SITE_ID_PROP },
      required: ['site_id'],
    },
  },
  {
    name: 'get_revenue_summary',
    title: 'Get Verified Net Revenue & RPV',
    annotations: ANNOT_READ,
    description:
      'Return verified Creem and Stripe net payment revenue (after refunds), Revenue Per Visitor (RPV), and attributed referral/AI channel breakdown. Use for monetization attribution; for non-monetary step funnels, use get_funnel_report. Read-only via read token; derived from signed payment webhooks.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: SITE_ID_PROP,
        period: PERIOD_30D_PROP,
      },
      required: ['site_id'],
    },
  },
  {
    name: 'get_keyword_history',
    title: 'Get Keyword Rank & Fit History',
    annotations: ANNOT_READ,
    description:
      'Retrieve daily historical snapshots (Google rank, on-page fit score, clean UV, AI referrals) and deployed release pins for a single keyword_id. Use for trend diagnostics on one keyword; for current summary rows across all keywords, use list_keywords. Read-only via read token; HTTP 404 if unknown keyword_id.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: SITE_ID_PROP,
        keyword_id: {
          type: 'string',
          description: 'Keyword identifier obtained from list_keywords.',
        },
        days: {
          type: 'integer',
          minimum: 7,
          maximum: 180,
          default: 30,
          description: 'Number of trailing days to include in daily history (default 30).',
        },
      },
      required: ['site_id', 'keyword_id'],
    },
  },
  {
    name: 'get_geo_trend',
    title: 'Get Multi-Day GEO Score Trend',
    annotations: ANNOT_READ,
    description:
      'Fetch multi-day GEO Citability overall and category sub-score progression alongside deployed release pins for a site. Use to verify GEO improvements over time; for individual audit reports or multi-page scans, use get_geo_audits or run_sitemap_geo_audit. Read-only via read token.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: SITE_ID_PROP,
        days: {
          type: 'integer',
          minimum: 7,
          maximum: 180,
          default: 90,
          description: 'Number of trailing days of audit score trend points to fetch (default 90).',
        },
      },
      required: ['site_id'],
    },
  },
  {
    name: 'run_sitemap_geo_audit',
    title: 'Run Full Sitemap GEO Audit',
    annotations: ANNOT_WRITE_ACTION,
    description:
      'Recursively crawl an XML sitemap (up to max_pages), score each URL for JSON-LD, thin SSR, and duplicate titles/meta, and store llms-full.txt data. Use for site-wide audits; for one page or score history, use run_geo_audit or get_geo_trend. Requires a write token and makes outbound HTTP crawls.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: SITE_ID_PROP,
        sitemap_url: {
          type: 'string',
          description: 'Optional override HTTPS URL for sitemap.xml; defaults to the site domain /sitemap.xml.',
        },
        max_pages: {
          type: 'integer',
          minimum: 1,
          maximum: 50,
          default: 20,
          description: 'Maximum sitemap URLs to crawl and evaluate in this run (default 20).',
        },
      },
      required: ['site_id'],
    },
  },
  {
    name: 'run_ai_citation_check',
    title: 'Probe Live AI Citation Engines',
    annotations: ANNOT_WRITE_ACTION,
    description:
      'Query Google AI Overview and/or ChatGPT Web Search across tracked prompts to capture brand mentions, domain citations, and competitors, caching results for 24h unless force_refresh is true. Use to refresh citations; for Share-of-Voice history without probing, use get_ai_visibility_report. Requires a write token and consumes AI quota.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: SITE_ID_PROP,
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 10,
          default: 5,
          description: 'Maximum monitored prompts to probe in one batch (default 5).',
        },
        engine: {
          type: 'string',
          enum: ['auto', 'google_ai_overview', 'chatgpt_web_search', 'serper_serp', 'perplexity_sonar'],
          default: 'auto',
          description: 'Target AI search engine to query (default "auto").',
        },
        force_refresh: {
          type: 'boolean',
          default: false,
          description: 'Bypass 24-hour prompt+engine cache and consume monthly AI check quota (default false).',
        },
      },
      required: ['site_id'],
    },
  },
  {
    name: 'get_ai_visibility_report',
    title: 'Get AI Visibility Share of Voice',
    annotations: ANNOT_READ,
    description:
      'Return AI visibility Share-of-Voice (mention %, citation %), top cited competitors, 3rd-party authority sources (Reddit/G2/GitHub), and AI referral UV. Use for cached visibility reporting; to trigger fresh live AI probes or view edge bot hits, use run_ai_citation_check or get_ai_crawlers. Read-only via read token.',
    inputSchema: {
      type: 'object',
      properties: {
        site_id: SITE_ID_PROP,
        days: {
          type: 'integer',
          minimum: 7,
          maximum: 180,
          default: 30,
          description: 'Lookback window in days for aggregated AI citation reports (default 30).',
        },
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
      const protocolVersion = SUPPORTED_VERSIONS.includes(params?.protocolVersion)
        ? params.protocolVersion
        : DEFAULT_PROTOCOL_VERSION;
      send({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion,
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
