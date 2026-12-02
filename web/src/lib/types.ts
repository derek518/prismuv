export type PeriodKey = '24h' | 'today' | '7d' | '30d' | '90d';

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  avatar_url?: string | null;
  plan: string;
  role: string;
}

export interface SiteConfig {
  site_id: string;
  name: string;
  domains: string[];
  timezone: string;
  group_tag: string;
  adguard_mode: 'off' | 'shadow' | 'loose' | 'balanced' | 'strict';
  adclient: string;
  public_share_slug: string | null;
  public_share_enabled: boolean;
  primary_goal_event: string;
  autosite_sync_enabled: boolean;
  status: string;
  created_at?: string;
}

export interface FleetSiteRow extends SiteConfig {
  clean_uv: number;
  raw_pv: number;
  clean_pv: number;
  purity_pct: number;
  conversion_rate: number;
  conversions: number;
  edge_ai_crawls: number;
  open_js_errors: number;
  external_share_pct: number;
  sparkline: number[];
  last_event_at: string | null;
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
  };
  sites: FleetSiteRow[];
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
  conversion_rate: number;
  revenue_usd: number;
  edge_ai_crawls: number;
  ai_ref_visits: number;
  open_js_errors: number;
  delta_clean_uv_pct: number;
  delta_purity_pts: number;
}

export interface DemoPayload {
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
    purity_pct: number;
    conversion_rate: number;
    edge_ai_crawls: number;
    open_js_errors: number;
  };
  timeseries: TimeseriesBucket[];
  releases: ReleasePin[];
  ai_crawlers: { crawler: string; category: string; hits: number; top_path: string }[];
  ai_referrals: { source: string; clean_uv: number; conversions: number; conversion_rate: number }[];
  js_errors: { release_tag: string; path: string; message: string; occurrences: number; status: string }[];
  adguard_simulation: Record<'loose' | 'balanced' | 'strict', { blocked_pct: number; false_positive_pct: number }>;
}
