-- PrismUV Multi-Tenant Optical Traffic & GEO Observatory Schema (PostgreSQL 17)
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Users & Google OAuth / Admin Fallback Auth
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT UNIQUE NOT NULL,
    name TEXT,
    avatar_url TEXT,
    google_sub TEXT UNIQUE,
    password_hash TEXT,
    plan TEXT NOT NULL DEFAULT 'free',
    role TEXT NOT NULL DEFAULT 'user',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_login_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS user_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT UNIQUE NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_sessions_user ON user_sessions(user_id, expires_at DESC);

-- 2. Tracked Sites (Multi-site & Fleet Grouping)
CREATE TABLE IF NOT EXISTS sites (
    site_id TEXT PRIMARY KEY,
    owner_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    domains JSONB NOT NULL DEFAULT '[]'::jsonb,
    timezone TEXT NOT NULL DEFAULT 'UTC',
    group_tag TEXT NOT NULL DEFAULT 'Default',
    adguard_mode TEXT NOT NULL DEFAULT 'shadow',
    adguard_config JSONB NOT NULL DEFAULT '{}'::jsonb,
    autopilot_config JSONB NOT NULL DEFAULT '{}'::jsonb,
    adclient TEXT NOT NULL DEFAULT '',
    public_share_slug TEXT UNIQUE,
    public_share_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    primary_goal_event TEXT NOT NULL DEFAULT 'tool_run_success',
    autosite_sync_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    edge_secret TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'active',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sites_owner ON sites(owner_user_id, created_at DESC);

-- 3. Scoped API & MCP Tokens
CREATE TABLE IF NOT EXISTS api_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    site_id TEXT REFERENCES sites(site_id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    token_prefix TEXT NOT NULL,
    token_hash TEXT UNIQUE NOT NULL,
    scope TEXT NOT NULL DEFAULT 'read',
    last_used_at TIMESTAMPTZ,
    revoked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_api_tokens_user ON api_tokens(user_id, created_at DESC);

-- 4. Partitioned Raw Events Table (Monthly Partitions)
CREATE TABLE IF NOT EXISTS events (
    id BIGSERIAL,
    site_id TEXT NOT NULL,
    event TEXT NOT NULL,
    visitor_id TEXT NOT NULL,
    session_id TEXT NOT NULL,
    user_id TEXT,
    url TEXT NOT NULL,
    hostname TEXT NOT NULL,
    path TEXT NOT NULL,
    referrer TEXT,
    ref_domain TEXT,
    channel_group TEXT,
    ai_ref_source TEXT,
    utm_source TEXT,
    utm_medium TEXT,
    utm_campaign TEXT,
    utm_term TEXT,
    utm_content TEXT,
    click_id TEXT,
    click_id_type TEXT,
    country TEXT,
    region TEXT,
    city TEXT,
    browser TEXT,
    os TEXT,
    device_type TEXT,
    screen_w INT,
    screen_h INT,
    lang TEXT,
    ip_hash TEXT,
    ip24_hash TEXT,
    asn INT,
    asn_org TEXT,
    asn_type TEXT,
    duration_ms INT,
    scroll_depth INT,
    had_interaction BOOLEAN DEFAULT FALSE,
    lcp_ms INT,
    inp_ms INT,
    cls_score NUMERIC(6,4),
    release_tag TEXT,
    revenue_usd NUMERIC(12,4),
    props JSONB NOT NULL DEFAULT '{}'::jsonb,
    bot_score INT NOT NULL DEFAULT 0,
    verdict TEXT NOT NULL DEFAULT 'clean',
    bot_flags INT NOT NULL DEFAULT 0,
    crawler_name TEXT,
    crawler_category TEXT,
    ts TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id, ts)
) PARTITION BY RANGE (ts);

CREATE OR REPLACE FUNCTION ensure_events_partition(target_date DATE)
RETURNS VOID AS $$
DECLARE
    month_start DATE := date_trunc('month', target_date)::DATE;
    month_end   DATE := (date_trunc('month', target_date) + INTERVAL '1 month')::DATE;
    part_name   TEXT := 'events_' || to_char(month_start, 'YYYY_MM');
BEGIN
    BEGIN
        EXECUTE format(
            'CREATE TABLE IF NOT EXISTS %I PARTITION OF events FOR VALUES FROM (%L) TO (%L)',
            part_name,
            month_start,
            month_end
        );
    EXCEPTION WHEN duplicate_table THEN
        NULL;
    END;

    EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON %I (site_id, ts DESC)', 'idx_' || part_name || '_site_ts', part_name);
    EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON %I (site_id, verdict, ts DESC)', 'idx_' || part_name || '_verdict', part_name);
    EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON %I (site_id, path, ts DESC)', 'idx_' || part_name || '_path', part_name);
    EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON %I (site_id, session_id)', 'idx_' || part_name || '_session', part_name);
END;
$$ LANGUAGE plpgsql;

SELECT ensure_events_partition(CURRENT_DATE);
SELECT ensure_events_partition((CURRENT_DATE + INTERVAL '1 month')::DATE);
SELECT ensure_events_partition((CURRENT_DATE + INTERVAL '2 months')::DATE);
SELECT ensure_events_partition((CURRENT_DATE + INTERVAL '3 months')::DATE);

-- 5. Sessions Table
CREATE TABLE IF NOT EXISTS sessions (
    session_id TEXT PRIMARY KEY,
    site_id TEXT NOT NULL,
    visitor_id TEXT NOT NULL,
    entry_page TEXT,
    exit_page TEXT,
    pageviews INT DEFAULT 0,
    events_count INT DEFAULT 0,
    duration_ms INT DEFAULT 0,
    max_scroll INT DEFAULT 0,
    had_interaction BOOLEAN DEFAULT FALSE,
    is_bounce BOOLEAN DEFAULT TRUE,
    source TEXT,
    channel_group TEXT,
    ai_ref_source TEXT,
    country TEXT,
    device_type TEXT,
    release_tag TEXT,
    bot_score INT DEFAULT 0,
    verdict TEXT DEFAULT 'clean',
    bot_flags INT DEFAULT 0,
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_active_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sessions_site_started ON sessions(site_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_sessions_visitor ON sessions(site_id, visitor_id);
CREATE INDEX IF NOT EXISTS idx_sessions_verdict ON sessions(site_id, verdict, started_at DESC);

-- 6. Edge AI & Search Crawler Beacons (Non-JS HTML fetches observed by Cloudflare Worker)
CREATE TABLE IF NOT EXISTS edge_crawls (
    id BIGSERIAL PRIMARY KEY,
    site_id TEXT NOT NULL,
    path TEXT NOT NULL,
    status_code INT NOT NULL DEFAULT 200,
    crawler_name TEXT NOT NULL,
    crawler_category TEXT NOT NULL,
    user_agent TEXT,
    country TEXT,
    asn INT,
    ip24_hash TEXT,
    ts TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_edge_crawls_site_ts ON edge_crawls(site_id, ts DESC);
CREATE INDEX IF NOT EXISTS idx_edge_crawls_crawler ON edge_crawls(site_id, crawler_name, ts DESC);

-- 7. Deduplicated Client JS Errors & Releases
CREATE TABLE IF NOT EXISTS js_errors (
    id BIGSERIAL PRIMARY KEY,
    site_id TEXT NOT NULL,
    fingerprint TEXT NOT NULL,
    release_tag TEXT NOT NULL DEFAULT 'unknown',
    path TEXT NOT NULL,
    message TEXT NOT NULL,
    filename TEXT,
    lineno INT,
    colno INT,
    stack TEXT,
    browser TEXT,
    os TEXT,
    occurrences INT NOT NULL DEFAULT 1,
    first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    status TEXT NOT NULL DEFAULT 'open',
    UNIQUE (site_id, fingerprint, release_tag)
);

CREATE INDEX IF NOT EXISTS idx_js_errors_site_status ON js_errors(site_id, status, last_seen_at DESC);

CREATE TABLE IF NOT EXISTS releases (
    id BIGSERIAL PRIMARY KEY,
    site_id TEXT NOT NULL,
    release_tag TEXT NOT NULL,
    note TEXT,
    deployed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (site_id, release_tag)
);

CREATE INDEX IF NOT EXISTS idx_releases_site_deployed ON releases(site_id, deployed_at DESC);

-- 8. Daily Pre-Aggregated Rollup Tables
CREATE TABLE IF NOT EXISTS rollup_site_daily (
    site_id TEXT NOT NULL,
    day DATE NOT NULL,
    pv INT NOT NULL DEFAULT 0,
    uv INT NOT NULL DEFAULT 0,
    clean_pv INT NOT NULL DEFAULT 0,
    clean_uv INT NOT NULL DEFAULT 0,
    suspect_pv INT NOT NULL DEFAULT 0,
    bot_pv INT NOT NULL DEFAULT 0,
    crawler_pv INT NOT NULL DEFAULT 0,
    sessions INT NOT NULL DEFAULT 0,
    bounces INT NOT NULL DEFAULT 0,
    avg_duration_ms INT NOT NULL DEFAULT 0,
    goal_conversions INT NOT NULL DEFAULT 0,
    revenue_usd NUMERIC(12,4) NOT NULL DEFAULT 0,
    edge_ai_crawls INT NOT NULL DEFAULT 0,
    ai_ref_visits INT NOT NULL DEFAULT 0,
    js_error_count INT NOT NULL DEFAULT 0,
    PRIMARY KEY (site_id, day)
);

CREATE TABLE IF NOT EXISTS rollup_page_daily (
    site_id TEXT NOT NULL,
    day DATE NOT NULL,
    path TEXT NOT NULL,
    pv INT NOT NULL DEFAULT 0,
    clean_pv INT NOT NULL DEFAULT 0,
    clean_uv INT NOT NULL DEFAULT 0,
    avg_duration_ms INT NOT NULL DEFAULT 0,
    avg_scroll INT NOT NULL DEFAULT 0,
    goal_conversions INT NOT NULL DEFAULT 0,
    PRIMARY KEY (site_id, day, path)
);

CREATE TABLE IF NOT EXISTS rollup_crawler_daily (
    site_id TEXT NOT NULL,
    day DATE NOT NULL,
    crawler_name TEXT NOT NULL,
    crawler_category TEXT NOT NULL,
    hits INT NOT NULL DEFAULT 0,
    unique_paths INT NOT NULL DEFAULT 0,
    PRIMARY KEY (site_id, day, crawler_name)
);

-- 9. Batch IVT Cluster Blocklist & Baseline Anomalies
CREATE TABLE IF NOT EXISTS cluster_flags (
    cluster_id TEXT PRIMARY KEY,
    site_id TEXT NOT NULL,
    cluster_type TEXT NOT NULL,
    key_hash TEXT NOT NULL,
    member_count INT NOT NULL DEFAULT 0,
    zero_interaction_ratio NUMERIC(5,4) NOT NULL DEFAULT 0,
    action TEXT NOT NULL DEFAULT 'block',
    evidence JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '14 days')
);

CREATE INDEX IF NOT EXISTS idx_cluster_flags_lookup ON cluster_flags(site_id, key_hash, expires_at DESC);

CREATE TABLE IF NOT EXISTS anomaly_reports (
    id BIGSERIAL PRIMARY KEY,
    site_id TEXT NOT NULL,
    day DATE NOT NULL,
    dimension TEXT NOT NULL,
    metric TEXT NOT NULL,
    baseline NUMERIC(12,2) NOT NULL DEFAULT 0,
    actual NUMERIC(12,2) NOT NULL DEFAULT 0,
    deviation NUMERIC(8,2) NOT NULL DEFAULT 0,
    summary TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'open',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_anomaly_reports_site ON anomaly_reports(site_id, day DESC);

-- 10. Custom Conversion Funnels
CREATE TABLE IF NOT EXISTS funnels (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    site_id TEXT NOT NULL REFERENCES sites(site_id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    steps JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (site_id, name)
);

CREATE INDEX IF NOT EXISTS idx_funnels_site ON funnels(site_id, created_at ASC);

-- 11. Custom Revenue & Conversion Goals
CREATE TABLE IF NOT EXISTS goals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    site_id TEXT NOT NULL REFERENCES sites(site_id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    event_name TEXT NOT NULL,
    default_value_usd NUMERIC(10,2) NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (site_id, event_name)
);

CREATE INDEX IF NOT EXISTS idx_goals_site ON goals(site_id, created_at ASC);

-- 12. Alert & Digest Webhooks (Slack / Discord / Feishu / Generic)
CREATE TABLE IF NOT EXISTS webhooks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    site_id TEXT REFERENCES sites(site_id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    url TEXT NOT NULL,
    channel_type TEXT NOT NULL DEFAULT 'generic',
    events JSONB NOT NULL DEFAULT '["bot_spike","js_error","daily_digest"]'::jsonb,
    secret TEXT NOT NULL DEFAULT '',
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    last_triggered_at TIMESTAMPTZ,
    last_status INT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_webhooks_user ON webhooks(user_id, created_at DESC);

-- 13. Phase 2 Billing, Plan Quotas, GEO Citability Audits & Keyword Monitor
ALTER TABLE users ADD COLUMN IF NOT EXISTS stripe_customer_id TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS stripe_subscription_id TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS subscription_status TEXT NOT NULL DEFAULT 'inactive';
ALTER TABLE users ADD COLUMN IF NOT EXISTS plan_period_end TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_users_stripe_customer ON users(stripe_customer_id) WHERE stripe_customer_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS billing_events (
    stripe_event_id TEXT PRIMARY KEY,
    event_type TEXT NOT NULL,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS geo_audits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    site_id TEXT NOT NULL REFERENCES sites(site_id) ON DELETE CASCADE,
    url TEXT NOT NULL,
    path TEXT NOT NULL DEFAULT '/',
    overall_score INT NOT NULL DEFAULT 0,
    access_score INT NOT NULL DEFAULT 0,
    schema_score INT NOT NULL DEFAULT 0,
    citability_score INT NOT NULL DEFAULT 0,
    signal_score INT NOT NULL DEFAULT 0,
    http_status INT NOT NULL DEFAULT 0,
    title TEXT NOT NULL DEFAULT '',
    meta_description TEXT NOT NULL DEFAULT '',
    word_count INT NOT NULL DEFAULT 0,
    schema_types JSONB NOT NULL DEFAULT '[]'::jsonb,
    bot_access JSONB NOT NULL DEFAULT '{}'::jsonb,
    checks JSONB NOT NULL DEFAULT '[]'::jsonb,
    recommendations JSONB NOT NULL DEFAULT '[]'::jsonb,
    metrics JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_geo_audits_site ON geo_audits(site_id, created_at DESC);

CREATE TABLE IF NOT EXISTS site_keywords (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    site_id TEXT NOT NULL REFERENCES sites(site_id) ON DELETE CASCADE,
    keyword TEXT NOT NULL,
    target_path TEXT NOT NULL DEFAULT '/',
    intent TEXT NOT NULL DEFAULT 'commercial',
    target_country TEXT NOT NULL DEFAULT 'US',
    search_volume INT,
    last_match_score INT,
    last_checked_at TIMESTAMPTZ,
    last_signals JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (site_id, keyword)
);

CREATE INDEX IF NOT EXISTS idx_site_keywords_site ON site_keywords(site_id, created_at DESC);

CREATE TABLE IF NOT EXISTS keyword_snapshots (
    id BIGSERIAL PRIMARY KEY,
    keyword_id UUID NOT NULL REFERENCES site_keywords(id) ON DELETE CASCADE,
    site_id TEXT NOT NULL REFERENCES sites(site_id) ON DELETE CASCADE,
    day DATE NOT NULL DEFAULT CURRENT_DATE,
    match_score INT NOT NULL DEFAULT 0,
    clean_uv INT NOT NULL DEFAULT 0,
    organic_uv INT NOT NULL DEFAULT 0,
    ai_ref_uv INT NOT NULL DEFAULT 0,
    ai_crawl_hits INT NOT NULL DEFAULT 0,
    conversions INT NOT NULL DEFAULT 0,
    conversion_rate NUMERIC(6,2) NOT NULL DEFAULT 0,
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (keyword_id, day)
);

CREATE INDEX IF NOT EXISTS idx_keyword_snapshots_site_day ON keyword_snapshots(site_id, day DESC);

-- 14. Phase 2B Search Intelligence (DataForSEO / Serper) & Google Search Console
ALTER TABLE site_keywords ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'manual';
ALTER TABLE site_keywords ADD COLUMN IF NOT EXISTS cpc_usd NUMERIC(10,4);
ALTER TABLE site_keywords ADD COLUMN IF NOT EXISTS keyword_difficulty INT;
ALTER TABLE site_keywords ADD COLUMN IF NOT EXISTS competition_level TEXT;
ALTER TABLE site_keywords ADD COLUMN IF NOT EXISTS google_rank INT;
ALTER TABLE site_keywords ADD COLUMN IF NOT EXISTS prev_google_rank INT;
ALTER TABLE site_keywords ADD COLUMN IF NOT EXISTS ranking_url TEXT;
ALTER TABLE site_keywords ADD COLUMN IF NOT EXISTS est_traffic NUMERIC(12,2);
ALTER TABLE site_keywords ADD COLUMN IF NOT EXISTS top_competitors JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE site_keywords ADD COLUMN IF NOT EXISTS paa_questions JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE site_keywords ADD COLUMN IF NOT EXISTS serp_checked_at TIMESTAMPTZ;

ALTER TABLE keyword_snapshots ADD COLUMN IF NOT EXISTS google_rank INT;
ALTER TABLE keyword_snapshots ADD COLUMN IF NOT EXISTS search_volume INT;
ALTER TABLE keyword_snapshots ADD COLUMN IF NOT EXISTS cpc_usd NUMERIC(10,4);

CREATE TABLE IF NOT EXISTS provider_usage_daily (
    day DATE NOT NULL DEFAULT CURRENT_DATE,
    provider TEXT NOT NULL,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    calls INT NOT NULL DEFAULT 0,
    cost_usd NUMERIC(10,6) NOT NULL DEFAULT 0,
    PRIMARY KEY (day, provider, user_id)
);

CREATE TABLE IF NOT EXISTS gsc_connections (
    site_id TEXT PRIMARY KEY REFERENCES sites(site_id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    google_email TEXT NOT NULL DEFAULT '',
    property_url TEXT NOT NULL DEFAULT '',
    available_properties JSONB NOT NULL DEFAULT '[]'::jsonb,
    refresh_token_enc TEXT NOT NULL,
    last_synced_at TIMESTAMPTZ,
    last_error TEXT NOT NULL DEFAULT '',
    site_total_impressions INT,
    site_total_clicks INT,
    site_avg_ctr NUMERIC(6,4),
    site_avg_position NUMERIC(6,2),
    site_totals_window_days INT NOT NULL DEFAULT 28,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE gsc_connections ADD COLUMN IF NOT EXISTS site_total_impressions INT;
ALTER TABLE gsc_connections ADD COLUMN IF NOT EXISTS site_total_clicks INT;
ALTER TABLE gsc_connections ADD COLUMN IF NOT EXISTS site_avg_ctr NUMERIC(6,4);
ALTER TABLE gsc_connections ADD COLUMN IF NOT EXISTS site_avg_position NUMERIC(6,2);
ALTER TABLE gsc_connections ADD COLUMN IF NOT EXISTS site_totals_window_days INT NOT NULL DEFAULT 28;

CREATE TABLE IF NOT EXISTS gsc_query_metrics (
    id BIGSERIAL PRIMARY KEY,
    site_id TEXT NOT NULL REFERENCES sites(site_id) ON DELETE CASCADE,
    query TEXT NOT NULL,
    page TEXT NOT NULL DEFAULT '/',
    clicks INT NOT NULL DEFAULT 0,
    impressions INT NOT NULL DEFAULT 0,
    ctr NUMERIC(6,4) NOT NULL DEFAULT 0,
    position NUMERIC(6,2) NOT NULL DEFAULT 0,
    window_days INT NOT NULL DEFAULT 28,
    synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (site_id, query, page, window_days)
);

CREATE INDEX IF NOT EXISTS idx_gsc_query_metrics_site ON gsc_query_metrics(site_id, clicks DESC, impressions DESC);

-- 15. Phase 3B Growth Copilot & Autonomous GEO/SEO Optimization Work Orders
CREATE TABLE IF NOT EXISTS growth_recommendations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    site_id TEXT NOT NULL REFERENCES sites(site_id) ON DELETE CASCADE,
    fingerprint TEXT NOT NULL,
    category TEXT NOT NULL,
    priority TEXT NOT NULL DEFAULT 'P1',
    status TEXT NOT NULL DEFAULT 'open',
    target_path TEXT NOT NULL DEFAULT '/',
    title TEXT NOT NULL,
    summary TEXT NOT NULL DEFAULT '',
    expected_impact TEXT NOT NULL DEFAULT '',
    evidence JSONB NOT NULL DEFAULT '{}'::jsonb,
    action_steps JSONB NOT NULL DEFAULT '[]'::jsonb,
    ai_prompt TEXT NOT NULL DEFAULT '',
    code_snippet TEXT NOT NULL DEFAULT '',
    applied_release_tag TEXT,
    applied_at TIMESTAMPTZ,
    baseline_metrics JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (site_id, fingerprint)
);

CREATE INDEX IF NOT EXISTS idx_growth_recs_site ON growth_recommendations(site_id, status, priority, updated_at DESC);

-- 16. Phase 4A Dual Creem/Stripe Billing & Native Payment Revenue Attribution (RPV)
ALTER TABLE users ADD COLUMN IF NOT EXISTS billing_provider TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS creem_customer_id TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS creem_subscription_id TEXT;
CREATE INDEX IF NOT EXISTS idx_users_creem_customer ON users(creem_customer_id) WHERE creem_customer_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS site_payment_connectors (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    site_id TEXT NOT NULL REFERENCES sites(site_id) ON DELETE CASCADE,
    provider TEXT NOT NULL,
    webhook_secret_enc TEXT NOT NULL DEFAULT '',
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    last_event_at TIMESTAMPTZ,
    total_events INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (site_id, provider)
);

CREATE TABLE IF NOT EXISTS revenue_payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    site_id TEXT NOT NULL REFERENCES sites(site_id) ON DELETE CASCADE,
    provider TEXT NOT NULL,
    external_event_id TEXT NOT NULL,
    external_order_id TEXT NOT NULL DEFAULT '',
    payment_type TEXT NOT NULL DEFAULT 'payment',
    amount_usd NUMERIC(12,2) NOT NULL DEFAULT 0,
    currency TEXT NOT NULL DEFAULT 'USD',
    visitor_id TEXT,
    customer_email_hash TEXT,
    source TEXT NOT NULL DEFAULT '(direct)',
    channel_group TEXT NOT NULL DEFAULT 'Direct',
    ai_ref_source TEXT,
    country TEXT NOT NULL DEFAULT 'XX',
    entry_page TEXT NOT NULL DEFAULT '/',
    utm_source TEXT,
    utm_campaign TEXT,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (site_id, provider, external_event_id)
);

CREATE INDEX IF NOT EXISTS idx_revenue_payments_site_ts ON revenue_payments(site_id, occurred_at DESC);

-- 17. Phase 4B Site-Wide Sitemap GEO Audits & AI Answer Citation Tracker
CREATE TABLE IF NOT EXISTS sitemap_geo_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    site_id TEXT NOT NULL REFERENCES sites(site_id) ON DELETE CASCADE,
    sitemap_url TEXT NOT NULL,
    total_discovered INT NOT NULL DEFAULT 0,
    pages_audited INT NOT NULL DEFAULT 0,
    skipped_non_html INT NOT NULL DEFAULT 0,
    avg_score INT NOT NULL DEFAULT 0,
    failed_pages INT NOT NULL DEFAULT 0,
    missing_schema_count INT NOT NULL DEFAULT 0,
    thin_ssr_count INT NOT NULL DEFAULT 0,
    duplicate_titles_count INT NOT NULL DEFAULT 0,
    duplicate_metas_count INT NOT NULL DEFAULT 0,
    pages_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    issues_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sitemap_geo_runs_site ON sitemap_geo_runs(site_id, created_at DESC);

CREATE TABLE IF NOT EXISTS ai_prompt_monitors (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    site_id TEXT NOT NULL REFERENCES sites(site_id) ON DELETE CASCADE,
    prompt TEXT NOT NULL,
    topic_keyword TEXT NOT NULL DEFAULT '',
    country TEXT NOT NULL DEFAULT 'US',
    brand_terms JSONB NOT NULL DEFAULT '[]'::jsonb,
    last_engine TEXT,
    last_has_ai_answer BOOLEAN,
    last_mentioned BOOLEAN,
    last_cited BOOLEAN,
    last_citation_rank INT,
    last_organic_rank INT,
    last_answer_excerpt TEXT NOT NULL DEFAULT '',
    last_cited_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
    last_competitor_domains JSONB NOT NULL DEFAULT '[]'::jsonb,
    last_third_party_sources JSONB NOT NULL DEFAULT '[]'::jsonb,
    last_checked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (site_id, prompt)
);

CREATE INDEX IF NOT EXISTS idx_ai_prompt_monitors_site ON ai_prompt_monitors(site_id, created_at DESC);

CREATE TABLE IF NOT EXISTS ai_citation_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    monitor_id UUID NOT NULL REFERENCES ai_prompt_monitors(id) ON DELETE CASCADE,
    site_id TEXT NOT NULL REFERENCES sites(site_id) ON DELETE CASCADE,
    engine TEXT NOT NULL,
    prompt TEXT NOT NULL,
    has_ai_answer BOOLEAN NOT NULL DEFAULT FALSE,
    brand_mentioned BOOLEAN NOT NULL DEFAULT FALSE,
    domain_cited BOOLEAN NOT NULL DEFAULT FALSE,
    citation_rank INT,
    organic_rank INT,
    cited_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
    competitor_domains JSONB NOT NULL DEFAULT '[]'::jsonb,
    third_party_sources JSONB NOT NULL DEFAULT '[]'::jsonb,
    answer_excerpt TEXT NOT NULL DEFAULT '',
    checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 18. Global Cross-Site Search Volume, SERP & AI Citation Cache
CREATE TABLE IF NOT EXISTS global_intel_cache (
    cache_kind TEXT NOT NULL,
    cache_key TEXT NOT NULL,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    provider TEXT NOT NULL DEFAULT '',
    fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL,
    hit_count INT NOT NULL DEFAULT 0,
    PRIMARY KEY (cache_kind, cache_key)
);

CREATE INDEX IF NOT EXISTS idx_global_intel_cache_expires ON global_intel_cache(expires_at);

CREATE INDEX IF NOT EXISTS idx_ai_citation_runs_site_ts ON ai_citation_runs(site_id, checked_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_citation_runs_monitor ON ai_citation_runs(monitor_id, checked_at DESC);

ALTER TABLE sites ADD COLUMN IF NOT EXISTS autopilot_config JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE sites ADD COLUMN IF NOT EXISTS edge_secret TEXT NOT NULL DEFAULT '';
UPDATE sites
SET edge_secret = 'pve_' || replace(gen_random_uuid()::text, '-', '')
WHERE COALESCE(edge_secret, '') = '';

-- Wave 0: Weekly ROI Digest opt-in, Self-Serve Password Reset & External Activation Funnel
ALTER TABLE users ADD COLUMN IF NOT EXISTS weekly_digest_enabled BOOLEAN NOT NULL DEFAULT TRUE;

CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT UNIQUE NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_user
    ON password_reset_tokens(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS account_lifecycle_events (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    site_id TEXT,
    event_name TEXT NOT NULL,
    is_internal BOOLEAN NOT NULL DEFAULT FALSE,
    meta JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_account_lifecycle_user_evt
    ON account_lifecycle_events(user_id, event_name, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_account_lifecycle_internal_evt
    ON account_lifecycle_events(is_internal, event_name, created_at DESC);

-- Wave 1: Verified Human Traffic Certificate & 3x Free Event Quota Bonus
ALTER TABLE sites ADD COLUMN IF NOT EXISTS badge_verified_at TIMESTAMPTZ;
ALTER TABLE sites ADD COLUMN IF NOT EXISTS badge_verified_url TEXT NOT NULL DEFAULT '';

-- Shareable read-only public GEO audit snapshots (zero site_id/user_id/PII, 30-day TTL)
CREATE TABLE IF NOT EXISTS public_geo_reports (
    share_token TEXT PRIMARY KEY,
    normalized_url TEXT NOT NULL,
    payload JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 days')
);

CREATE INDEX IF NOT EXISTS idx_public_geo_reports_expires_at
    ON public_geo_reports (expires_at);

