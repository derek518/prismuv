export type PeriodKey = '24h' | 'today' | '7d' | '30d' | '90d';
export type AdGuardMode = 'off' | 'shadow' | 'loose' | 'balanced' | 'strict';

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  avatar_url?: string | null;
  plan: string;
  role: string;
  weekly_digest_enabled?: boolean;
}

export interface SiteConfig {
  site_id: string;
  name: string;
  domains: string[];
  timezone: string;
  group_tag: string;
  adguard_mode: AdGuardMode;
  adclient: string;
  public_share_slug: string | null;
  public_share_enabled: boolean;
  primary_goal_event: string;
  autosite_sync_enabled: boolean;
  edge_secret?: string;
  badge_verified_at?: string | null;
  badge_verified_url?: string;
  status: string;
  created_at?: string;
}

export interface FleetSiteRow extends SiteConfig {
  clean_uv: number;
  raw_pv: number;
  clean_pv: number;
  crawler_pv?: number;
  suspect_pv?: number;
  bot_pv?: number;
  purity_pct: number;
  conversion_rate: number;
  conversions: number;
  edge_ai_crawls: number;
  open_js_errors: number;
  external_share_pct: number;
  sparkline: number[];
  last_event_at: string | null;
  gsc_connected?: boolean;
  gsc_impressions_28d?: number;
  gsc_clicks_28d?: number;
  gsc_top10_queries?: number;
  open_tasks_count?: number;
  p0_tasks_count?: number;
  top_task_title?: string | null;
  top_task_path?: string | null;
}

export interface FleetOverviewResponse {
  period: PeriodKey;
  totals: {
    sites_count: number;
    clean_uv: number;
    raw_pv: number;
    purity_pct: number;
    edge_ai_crawls: number;
    open_js_errors: number;
    gsc_impressions_28d?: number;
    gsc_clicks_28d?: number;
    open_tasks_count?: number;
  };
  sites: FleetSiteRow[];
}

export interface GeoCountryRow {
  country: string;
  clean_uv: number;
  raw_pv: number;
  bot_pv: number;
  edge_crawls: number;
}

export interface TimeseriesBucket {
  bucket: string;
  label: string;
  total_pv: number;
  clean_pv: number;
  clean_uv: number;
  crawler_pv: number;
  suspect_pv: number;
  bot_pv: number;
  top_signal?: string;
}

export interface ReleasePin {
  release_tag: string;
  deployed_at: string;
  note?: string;
}

export interface GscSummary {
  connected: boolean;
  query_count: number;
  total_impressions: number;
  total_clicks: number;
  avg_ctr_pct: number;
  avg_position: number;
  top10_queries: number;
  page2_3_queries: number;
  query_impressions?: number;
  query_clicks?: number;
  anonymized_impressions?: number;
  anonymized_clicks?: number;
}

export interface SiteOverviewResponse {
  site_id: string;
  period: string;
  primary_goal_event: string;
  clean_uv: number;
  raw_pv: number;
  clean_pv: number;
  crawler_pv: number;
  suspect_pv: number;
  bot_pv: number;
  sessions: number;
  purity_pct: number;
  bounce_rate: number;
  avg_duration_ms: number;
  goal_conversions: number;
  goal_visitors?: number;
  conversion_rate: number;
  revenue_usd: number;
  verified_revenue_usd?: number;
  payments_count?: number;
  rpv_usd?: number;
  edge_ai_crawls: number;
  total_edge_crawls?: number;
  ai_ref_visits: number;
  open_js_errors: number;
  gsc_summary?: GscSummary;
  delta_clean_uv_pct: number;
  delta_purity_pts: number;
  delta_conversion_pts?: number;
  delta_ai_crawls_pct?: number;
  delta_revenue_pct?: number;
  delta_avg_duration_pct?: number;
}

export interface DemoCopilotTask {
  id: string;
  priority: 'P0' | 'P1' | 'P2';
  category: string;
  target_path: string;
  title: string;
  summary: string;
  expected_impact: string;
  steps: string[];
  copy_snippet: string;
  status: 'open' | 'applied';
}

export interface DemoPayload {
  period?: '24h' | '7d' | '30d' | string;
  site: {
    site_id: string;
    name: string;
    domain: string;
    period: string;
  };
  summary: {
    clean_uv: number;
    raw_pv: number;
    clean_pv: number;
    crawler_pv: number;
    suspect_pv: number;
    bot_pv: number;
    blocked_bots?: number;
    purity_pct: number;
    conversion_rate: number;
    edge_ai_crawls: number;
    ai_ref_visits?: number;
    verified_revenue_usd?: number;
    rpv_usd?: number;
    delta_uv_pct?: number;
    delta_rev_pct?: number;
    geo_score?: number;
    open_js_errors: number;
  };
  timeseries: TimeseriesBucket[];
  releases: ReleasePin[];
  pages?: {
    path: string;
    clean_uv: number;
    clean_pv: number;
    bounce_rate: number;
    avg_duration_ms: number;
    conversion_rate: number;
    rpv_usd: number;
  }[];
  breakdowns?: {
    channels: { channel: string; clean_uv: number; conversion_rate: number; pct: number }[];
    referrers: { source: string; clean_uv: number; conversions: number }[];
    countries: GeoCountryRow[];
    devices: { device: string; clean_uv: number; pct: number }[];
  };
  copilot_tasks?: DemoCopilotTask[];
  gsc_queries?: {
    query: string;
    page: string;
    clicks: number;
    impressions: number;
    ctr_pct: number;
    position: number;
    opportunity_tier: string;
  }[];
  ai_visibility?: {
    crawlers: {
      crawler: string;
      category: string;
      verified: boolean;
      hits: number;
      top_path: string;
      status: string;
    }[];
    citations: {
      prompt: string;
      engine: string;
      cited: boolean;
      brand_mentioned: boolean;
      rank: number | null;
      competitor: string;
    }[];
  };
  funnel?: {
    step: string;
    event: string;
    visitors: number;
    pct_of_top: number;
    dropoff_pct: number;
  }[];
  revenue_by_source?: {
    source: string;
    provider: string;
    clean_uv: number;
    orders: number;
    net_usd: number;
    rpv_usd: number;
  }[];
  adguard_detail?: Record<
    'shadow' | 'loose' | 'balanced' | 'strict',
    {
      label: string;
      blocked_ivt: number;
      monitored_ivt: number;
      protected_impressions: number;
      false_positive_pct: number;
      est_adsense_saved_usd: number;
    }
  >;
  live_stream?: {
    id: string;
    ts_label: string;
    verdict: 'clean' | 'crawler' | 'suspect' | 'bot';
    path: string;
    country: string;
    source: string;
    crawler_name: string;
    asn_org: string;
    bot_score: number;
    adguard_action: string;
  }[];
  ai_crawlers: { crawler: string; category: string; hits: number; top_path: string }[];
  ai_referrals: { source: string; clean_uv: number; conversions: number; conversion_rate: number }[];
  js_errors: { release_tag: string; path: string; message: string; occurrences: number; status: string }[];
  adguard_simulation: Record<'loose' | 'balanced' | 'strict', { blocked_pct: number; false_positive_pct: number }>;
  geo?: GeoCountryRow[];
}

export interface RealtimeMinuteBucket {
  minute: string;
  label: string;
  clean: number;
  crawler: number;
  bot: number;
}

export interface RealtimeEventRow {
  id: number;
  ts: string;
  event: string;
  path: string;
  country: string;
  source: string;
  browser: string;
  os: string;
  device_type: string;
  verdict: 'clean' | 'crawler' | 'suspect' | 'bot';
  bot_score: number;
  session_id: string;
  release_tag: string;
}

export interface RealtimeResponse {
  site_id: string;
  window_minutes: number;
  active_human_uv: number;
  human_pv_30m: number;
  crawler_30m: number;
  blocked_30m: number;
  minute_series: RealtimeMinuteBucket[];
  recent_events: RealtimeEventRow[];
}

export interface SessionTimelineResponse {
  session: {
    session_id: string;
    site_id: string;
    visitor_id: string;
    entry_page: string;
    exit_page: string;
    pageviews: number;
    events_count: number;
    duration_ms: number;
    max_scroll: number;
    had_interaction: boolean;
    is_bounce: boolean;
    source: string | null;
    channel_group: string | null;
    ai_ref_source: string | null;
    country: string | null;
    device_type: string | null;
    release_tag: string | null;
    bot_score: number;
    verdict: 'clean' | 'crawler' | 'suspect' | 'bot';
    flags: string[];
    started_at: string;
    last_active_at: string;
  };
  events: {
    id: number;
    ts: string;
    event: string;
    path: string;
    duration_ms: number | null;
    scroll_depth: number | null;
    lcp_ms: number | null;
    inp_ms: number | null;
    cls_score: number | null;
    props: Record<string, unknown>;
    bot_score: number;
    verdict: string;
    browser: string | null;
    os: string | null;
  }[];
}

export interface SitePageRow {
  path: string;
  raw_pv: number;
  clean_pv: number;
  clean_uv: number;
  avg_duration_ms: number;
  avg_scroll: number;
  goal_conversions: number;
  conversion_rate: number;
  open_js_errors: number;
}

export interface BreakdownRow {
  key: string;
  clean_uv: number;
  raw_pv: number;
  clean_pv: number;
  conversions: number;
  conversion_rate: number;
  revenue_usd: number;
  rpv_usd?: number;
}

export interface FunnelConfig {
  id: string;
  site_id: string;
  name: string;
  steps: string[];
  created_at: string;
}

export interface FunnelStepResult {
  step_index: number;
  event: string;
  visitors: number;
  from_start_pct: number;
  step_conv_pct: number;
  drop_off_pct: number;
}

export interface FunnelReport {
  funnel: { id: string; name: string; steps: string[] };
  period: string;
  results: FunnelStepResult[];
}

export interface GoalRow {
  id: string;
  site_id: string;
  name: string;
  event_name: string;
  default_value_usd: number;
  hits: number;
  unique_converters: number;
  conversion_rate: number;
  revenue_usd: number;
}

export interface WebhookConfig {
  id: string;
  user_id: string;
  site_id: string | null;
  name: string;
  url: string;
  channel_type: 'generic' | 'slack' | 'discord' | 'feishu';
  events: string[];
  enabled: boolean;
  last_triggered_at: string | null;
  last_status: number | null;
  created_at: string;
}

export interface ApiTokenRow {
  id: string;
  site_id: string | null;
  name: string;
  token_prefix: string;
  scope: 'read' | 'write';
  last_used_at: string | null;
  created_at: string;
}

export interface SelfTestCheck {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface SelfTestReport {
  site_id: string;
  all_passed: boolean;
  checked_at: string;
  checks: SelfTestCheck[];
}

export interface InstallVerifyResponse {
  site_id: string;
  url: string;
  reachable: boolean;
  status_code: number;
  has_script: boolean;
  has_site_attr: boolean;
  has_error_queue: boolean;
  has_adguard: boolean;
  sdk_url?: string;
  sdk_status_code?: number;
  sdk_live?: boolean;
  sdk_fail_open?: boolean;
  verified: boolean;
  message: string;
}

export interface QualityResponse {
  site_id: string;
  period: string;
  verdicts: Record<'clean' | 'crawler' | 'suspect' | 'bot', number>;
  histogram: { band: string; count: number }[];
  signals: { bit: number; label: string; count: number }[];
  suspicious_sessions: {
    session_id: string;
    entry_page: string;
    country: string;
    source: string;
    bot_score: number;
    verdict: string;
    flags: string[];
    duration_ms: number;
    pageviews: number;
    last_active_at: string;
  }[];
  anomalies?: { id: number; day: string; dimension: string; metric: string; summary: string; status: string }[];
}

export interface CrawlersResponse {
  site_id: string;
  period: string;
  summary?: {
    ai_search_hits: number;
    ai_training_hits: number;
    search_engine_hits: number;
    seo_crawler_hits: number;
    fake_crawler_hits: number;
    total_hits: number;
  };
  edge_crawlers: { crawler: string; category: string; hits: number; unique_paths: number; last_seen_at: string }[];
  crawled_paths: { path: string; hits: number; crawlers: string[] }[];
  ai_referrals: { source: string; clean_uv: number; conversions: number; conversion_rate: number }[];
}

export interface ErrorsResponse {
  site_id: string;
  period: string;
  errors: {
    id: number;
    fingerprint: string;
    release_tag: string;
    path: string;
    message: string;
    filename: string | null;
    lineno: number | null;
    colno: number | null;
    stack: string | null;
    browser: string | null;
    os: string | null;
    occurrences: number;
    first_seen_at: string;
    last_seen_at: string;
    status: 'open' | 'resolved' | 'ignored';
  }[];
  vitals: { lcp_p75: number | null; inp_p75: number | null; cls_p75: number | null };
  vitals_by_release: {
    release_tag: string;
    samples: number;
    last_seen_at?: string | null;
    lcp_p75: number | null;
    inp_p75: number | null;
    cls_p75: number | null;
  }[];
  releases: ReleasePin[];
}

export interface AdGuardSimulation {
  total_pv: number;
  modes: Record<
    'shadow' | 'loose' | 'balanced' | 'strict',
    { blocked_pv: number; blocked_pct: number; est_false_positive_pct: number }
  >;
  top_blocked_asns: { asn_org: string; hits: number }[];
}

export interface GeoAuditCheck {
  id: string;
  category: string;
  status: 'pass' | 'warn' | 'fail';
  label: string;
  detail: string;
}

export interface GeoAuditRecommendation {
  priority: 'high' | 'medium' | 'low';
  title: string;
  impact: string;
  action: string;
}

export interface GeoAuditRecord {
  id: string;
  site_id: string;
  url: string;
  path: string;
  overall_score: number;
  access_score: number;
  schema_score: number;
  citability_score: number;
  signal_score: number;
  http_status: number;
  title: string;
  meta_description: string;
  word_count: number;
  schema_types: string[];
  bot_access: Record<string, string>;
  checks: GeoAuditCheck[];
  recommendations: GeoAuditRecommendation[];
  metrics: Record<string, unknown>;
  created_at: string;
}

export interface SiteKeywordRow {
  id: string;
  site_id: string;
  keyword: string;
  target_path: string;
  intent: string;
  target_country: string;
  source?: string;
  search_volume: number | null;
  cpc_usd?: number | null;
  keyword_difficulty?: number | null;
  competition_level?: string | null;
  google_rank?: number | null;
  prev_google_rank?: number | null;
  rank_delta?: number | null;
  ranking_url?: string | null;
  est_traffic?: number | null;
  top_competitors?: { position: number; domain: string; title: string; link: string }[];
  paa_questions?: { question: string; snippet: string }[];
  serp_checked_at?: string | null;
  last_match_score: number | null;
  match_delta: number | null;
  last_checked_at: string | null;
  last_signals: {
    in_title?: boolean;
    in_h1?: boolean;
    in_meta?: boolean;
    in_headings?: boolean;
    in_body?: boolean;
    in_schema?: boolean;
    missing_tokens?: string[];
    suggestion?: string;
  };
  clean_uv: number;
  organic_uv: number;
  ai_ref_uv: number;
  ai_crawl_hits: number;
  conversions: number;
  conversion_rate: number;
  created_at: string;
}

export interface GscProperty {
  site_url: string;
  permission_level: string;
}

export interface SearchIntelStatus {
  site_id: string;
  dataforseo_enabled: boolean;
  serper_enabled: boolean;
  perplexity_enabled?: boolean;
  google_oauth_enabled: boolean;
  serp_checks_today: number;
  serp_checks_limit: number;
  gsc: {
    connected: boolean;
    google_email: string;
    property_url: string;
    available_properties: GscProperty[];
    last_synced_at: string | null;
    last_error: string;
  };
  gsc_queries_count: number;
}

export type GscOpportunityTier = 'strike_zone' | 'low_ctr' | 'rising' | 'winning' | 'discovery';

export interface GscQueryRow {
  query: string;
  page: string;
  clicks: number;
  impressions: number;
  ctr_pct: number;
  position: number;
  clean_uv: number;
  conversions: number;
  conversion_rate: number;
  quick_win: boolean;
  opportunity_tier?: GscOpportunityTier;
}

export interface KeywordSuggestion {
  keyword: string;
  target_path: string;
  intent: string;
}

export interface PlanTierInfo {
  id: 'free' | 'pro' | 'enterprise';
  label: string;
  price_usd: number;
  max_sites: number;
  monthly_events: number;
  max_keywords_per_site: number;
  daily_geo_audits: number;
  daily_serp_checks: number;
  monthly_ai_overview_checks?: number;
  monthly_chatgpt_checks?: number;
  daily_ai_usd_cap?: number;
  max_webhooks: number;
  retention_days: number;
  badge_quota_bonus_active?: boolean;
  badge_bonus_events?: number;
}

export interface BillingStatusResponse {
  plan: string;
  role: string;
  billing_provider?: string;
  subscription_status: string;
  plan_period_end: string | null;
  has_active_subscription?: boolean;
  has_stripe_customer: boolean;
  has_creem_customer?: boolean;
  has_billing_portal?: boolean;
  stripe_enabled: boolean;
  creem_enabled?: boolean;
  billing_enabled?: boolean;
  available_plans?: { pro: boolean; enterprise: boolean };
  active_providers?: ('creem' | 'stripe')[];
  enforce_quotas: boolean;
  verified_badge_sites?: number;
  limits: PlanTierInfo;
  usage: {
    sites: number;
    monthly_events: number;
    keywords: number;
    geo_audits_today: number;
    serp_checks_today: number;
    ai_overview_checks_month?: number;
    chatgpt_checks_month?: number;
    ai_spend_today_usd?: number;
    ai_spend_month_usd?: number;
    webhooks: number;
  };
  plans: PlanTierInfo[];
}

export interface PaymentConnectorRow {
  id: string;
  site_id: string;
  provider: 'creem' | 'stripe';
  enabled: boolean;
  has_secret: boolean;
  last_event_at: string | null;
  total_events: number;
  updated_at: string | null;
}

export interface RevenueSummaryResponse {
  site_id: string;
  period: string;
  verified_revenue_usd: number;
  gross_revenue_usd: number;
  refunds_usd: number;
  payments_count: number;
  refunds_count: number;
  attributed_payments: number;
  attributed_pct: number;
  clean_uv: number;
  rpv_usd: number;
  currencies?: { currency: string; net_amount: number; payments: number }[];
  mixed_currencies?: boolean;
  by_source: { source: string; revenue_usd: number; payments: number; clean_uv: number; rpv_usd: number }[];
  by_channel: { channel: string; revenue_usd: number; payments: number; clean_uv: number; rpv_usd: number }[];
  recent_payments: {
    id: string;
    provider: string;
    external_order_id: string;
    payment_type: string;
    amount_usd: number;
    currency: string;
    attributed: boolean;
    source: string;
    channel_group: string;
    ai_ref_source: string | null;
    country: string;
    entry_page: string;
    occurred_at: string;
  }[];
}

export interface KeywordHistoryPoint {
  day: string;
  match_score: number;
  google_rank: number | null;
  search_volume: number | null;
  cpc_usd: number | null;
  clean_uv: number;
  organic_uv: number;
  ai_ref_uv: number;
  ai_crawl_hits: number;
  conversions: number;
  conversion_rate: number;
}

export interface KeywordHistoryResponse {
  site_id: string;
  keyword_id: string;
  keyword: string;
  target_path: string;
  days: number;
  points: KeywordHistoryPoint[];
  releases: ReleasePin[];
}

export interface GeoTrendPoint {
  id: string;
  url: string;
  path: string;
  day: string;
  created_at: string;
  overall_score: number;
  access_score: number;
  schema_score: number;
  citability_score: number;
  signal_score: number;
}

export interface GeoTrendResponse {
  site_id: string;
  days: number;
  points: GeoTrendPoint[];
  releases: ReleasePin[];
}

export interface GrowthTaskImpactDelta {
  scope?: 'page' | 'site';
  clean_uv_delta: number;
  conversion_rate_delta: number;
  geo_score_delta: number | null;
  open_js_errors_delta: number;
}

export interface GrowthTaskRow {
  id: string;
  site_id: string;
  fingerprint: string;
  category: string;
  priority: 'P0' | 'P1' | 'P2' | string;
  status: 'open' | 'applied' | 'dismissed' | string;
  target_path: string;
  title: string;
  summary: string;
  expected_impact: string;
  evidence: Record<string, unknown>;
  action_steps: string[];
  ai_prompt: string;
  code_snippet: string;
  applied_release_tag: string | null;
  applied_at: string | null;
  baseline_metrics: {
    clean_uv?: number;
    conversion_rate?: number;
    open_js_errors?: number;
    geo_score?: number | null;
  };
  impact_delta: GrowthTaskImpactDelta | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface CopilotCurrentMetrics {
  clean_uv: number;
  conversion_rate: number;
  open_js_errors: number;
  geo_score: number | null;
  geo_audit_path?: string | null;
}

export interface CopilotTasksResponse {
  site_id: string;
  tasks: GrowthTaskRow[];
  summary: {
    total: number;
    open: number;
    p0_open: number;
    applied: number;
    dismissed: number;
  };
  current_metrics: CopilotCurrentMetrics;
  last_refreshed_at?: string | null;
  auto_schedule_utc?: string;
}

export interface CopilotAssetsResponse {
  site_id: string;
  domain: string;
  llms_txt: string;
  llms_full_txt?: string;
  json_ld_faq: string;
  json_ld_app: string;
  ai_apply_prompt: string;
  source_counts: {
    keywords: number;
    paa_questions: number;
    pages: number;
    sitemap_pages?: number;
    has_geo_audit: boolean;
  };
  existing_status?: {
    has_llms_txt: boolean;
    has_json_ld: boolean;
    audit_path: string | null;
    audit_score: number | null;
  };
}

export interface SitemapPageAudit {
  url: string;
  path: string;
  status_code: number;
  score: number;
  title: string;
  meta_description: string;
  h1: string;
  h2s: string[];
  word_count: number;
  schema_types: string[];
  canonical: string;
  issues: string[];
}

export interface SitemapGeoRunRecord {
  id: string;
  site_id: string;
  sitemap_url: string;
  total_discovered: number;
  pages_audited: number;
  skipped_non_html: number;
  avg_score: number;
  failed_pages: number;
  missing_schema_count: number;
  thin_ssr_count: number;
  duplicate_titles_count: number;
  duplicate_metas_count: number;
  pages: SitemapPageAudit[];
  issues_summary: Record<string, number>;
  created_at: string | null;
}

export interface AiPromptMonitorRow {
  id: string;
  site_id: string;
  prompt: string;
  topic_keyword: string;
  country: string;
  brand_terms: string[];
  last_engine: string | null;
  last_has_ai_answer: boolean | null;
  last_mentioned: boolean | null;
  last_cited: boolean | null;
  last_citation_rank: number | null;
  last_organic_rank: number | null;
  last_answer_excerpt: string;
  last_cited_urls: { url: string; title?: string; domain?: string }[];
  last_competitor_domains: string[];
  last_third_party_sources: string[];
  last_checked_at: string | null;
  created_at: string | null;
}

export interface AiCitationDomainStat {
  domain: string;
  count: number;
  prompts: string[];
}

export interface AiVisibilitySummaryResponse {
  site_id: string;
  days: number;
  total_prompts: number;
  checked_prompts: number;
  ai_answer_prompts: number;
  mentioned_prompts: number;
  cited_prompts: number;
  organic_top10_prompts: number;
  mention_rate_pct: number;
  citation_rate_pct: number;
  ai_ref_uv_30d: number;
  ai_ref_conversions_30d: number;
  engines: {
    google_ai_overview: boolean;
    google_ai_overview_provider?: 'dataforseo' | 'serper' | 'none';
    chatgpt_web_search?: boolean;
    serper_serp?: boolean;
    perplexity_sonar: boolean;
  };
  quotas?: {
    plan: string;
    is_admin: boolean;
    ai_overview_used_month: number;
    ai_overview_limit_month: number;
    chatgpt_used_month: number;
    chatgpt_limit_month: number;
    ai_spend_today_usd: number;
    daily_ai_usd_cap: number;
    cache_ttl_hours: number;
    global_cache_enabled?: boolean;
  };
  top_competitors: AiCitationDomainStat[];
  top_third_party_sources: AiCitationDomainStat[];
  prompts: AiPromptMonitorRow[];
}

export interface SearchCoachAction {
  action_id: string;
  target_tab: 'keywords' | 'ai' | 'geo';
  focus_path: string;
  focus_bucket: '' | 'opportunities' | 'low_fit' | 'all';
  cost_label: 'free' | 'quota_cached';
  est_minutes: number;
  title_en: string;
  title_zh: string;
  reason_en: string;
  reason_zh: string;
  cta_en: string;
  cta_zh: string;
}

export interface SearchCoachStep {
  step_id: string;
  target_tab: 'keywords' | 'ai' | 'geo';
  status: 'done' | 'recommended' | 'todo';
  label_en: string;
  label_zh: string;
  metric_en: string;
  metric_zh: string;
}

export interface SearchAutopilotStatus {
  enabled: boolean;
  weekly_geo_sitemap: boolean;
  paid_intel_enabled: boolean;
  paid_tier_eligible: boolean;
  plan: string;
  daily_schedule_utc: string;
  geo_interval_days: number;
  ai_interval_days: number;
  volume_interval_days: number;
  max_ai_prompts_per_run: number;
  last_geo_auto_at: string | null;
  last_indexnow_auto_at: string | null;
  last_ai_auto_at: string | null;
  last_volume_auto_at: string | null;
  last_auto_summary: string;
  next_geo_auto_at: string | null;
  next_ai_auto_at: string | null;
  next_volume_auto_at: string | null;
  est_monthly_usd: number;
  guards?: {
    active_sites_only: boolean;
    low_cost_engines_only: boolean;
    global_cache_first: boolean;
    budget_cap_protected: boolean;
  };
}

export interface SearchCoachResponse {
  site_id: string;
  primary_action: SearchCoachAction;
  checklist: SearchCoachStep[];
  autopilot?: SearchAutopilotStatus;
  cache_policy: {
    scope: string;
    volume_ttl_days: number;
    serp_ttl_hours: number;
    ai_citation_ttl_hours: number;
  };
}

export interface GrowthRefreshResponse {
  site_id: string;
  gsc_synced_rows: number;
  keywords_checked: number;
  generated_count: number;
  warnings: string[];
  tasks: GrowthTaskRow[];
  summary: CopilotTasksResponse['summary'];
  current_metrics: CopilotCurrentMetrics;
  last_refreshed_at?: string | null;
  auto_schedule_utc?: string;
}

export interface WeeklyDigestSiteItem {
  site_id: string;
  name: string;
  domains: string[];
  clean_uv: number;
  blocked_bots: number;
  edge_ai_crawls: number;
  purity_pct: number;
  verified_revenue_usd: number;
  open_tasks_count: number;
  p0_tasks_count: number;
  top_task: {
    title: string;
    target_path?: string | null;
  } | null;
}

export interface WeeklyDigestPayload {
  period: string;
  generated_at: string;
  totals: {
    sites_count: number;
    clean_uv: number;
    blocked_bots: number;
    edge_ai_crawls: number;
    verified_revenue_usd: number;
    open_tasks_count: number;
  };
  sites: WeeklyDigestSiteItem[];
}

export interface WeeklyDigestPreviewResponse {
  weekly_digest_enabled: boolean;
  email_enabled: boolean;
  email_provider: 'resend' | 'smtp' | 'none' | string;
  recipient?: string | null;
  subject: string;
  text_preview: string;
  webhook_message: string;
  digest: WeeklyDigestPayload;
}
