from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone

import httpx
from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.cron import CronTrigger

from prismuv_api.autopilot import run_daily_autopilot_cycle
from prismuv_api.config import Settings
from prismuv_api.copilot import (
    build_sdk_health_task,
    evaluate_site_keywords_on_page,
    synthesize_growth_recommendations,
)
from prismuv_api.db import PrismRepository
from prismuv_api.plans import decrypt_secret
from prismuv_api.search_providers import exchange_gsc_refresh_token, fetch_gsc_search_analytics, fetch_gsc_site_totals
from prismuv_api.webhooks import dispatch_webhooks_for_event

logger = logging.getLogger(__name__)


def sync_all_gsc_connections(repo: PrismRepository, settings: Settings) -> int:
    list_fn = getattr(repo, "list_all_gsc_connections", None)
    if not list_fn or not settings.google_oauth_enabled:
        return 0
    synced_sites = 0
    for conn in list_fn():
        site_id = conn["site_id"]
        prop_url = conn.get("property_url") or ""
        enc = conn.get("refresh_token_enc") or ""
        if not prop_url or not enc:
            continue
        try:
            rt = decrypt_secret(enc, settings.session_secret)
            at = exchange_gsc_refresh_token(rt, settings)
            rows = fetch_gsc_search_analytics(at, prop_url, days=28)
            site_totals = fetch_gsc_site_totals(at, prop_url, days=28)
            repo.replace_gsc_query_metrics(site_id, rows, window_days=28, site_totals=site_totals)
            synced_sites += 1
        except Exception as exc:
            logger.warning("Daily GSC sync failed for site=%s: %s", site_id, exc)
            upd = getattr(repo, "update_gsc_sync_status", None)
            if upd:
                upd(site_id, last_error=str(exc))
    return synced_sites


def refresh_daily_keyword_snapshots(repo: PrismRepository) -> int:
    list_fn = getattr(repo, "list_all_active_sites_with_keywords", None)
    if not list_fn:
        return 0
    total_checked = 0
    for site in list_fn():
        try:
            total_checked += evaluate_site_keywords_on_page(repo, site, max_paths=25, timeout=6.0)
        except Exception:
            logger.exception("Daily keyword check failed for site=%s", site.get("site_id"))
    return total_checked


def refresh_daily_copilot_plans(repo: PrismRepository) -> int:
    list_fn = getattr(repo, "list_all_active_sites", None)
    if not list_fn:
        return 0
    updated_sites = 0
    for site in list_fn():
        site_id = site["site_id"]
        try:
            hp_getter = getattr(repo, "get_homepage_geo_audit", None)
            hp_audit = hp_getter(site_id) if callable(hp_getter) else None
            recent_audits = repo.list_geo_audits(site_id, limit=5)
            geo_audits = (
                [hp_audit, *[a for a in recent_audits if a.get("id") != hp_audit.get("id")]][:5]
                if hp_audit
                else recent_audits
            )
            items = synthesize_growth_recommendations(
                site,
                overview=repo.get_site_overview(site_id, period="30d"),
                pages=repo.get_site_pages(site_id, period="30d", limit=30),
                geo_audits=geo_audits,
                keywords=repo.list_site_keywords(site_id, period="30d"),
                gsc_queries=repo.list_gsc_queries(site_id, limit=200),
                errors=repo.get_site_errors(site_id, period="30d").get("errors") or [],
                install_check=None,
                sitemap_run=(repo.list_sitemap_geo_runs(site_id, limit=1) or [None])[0],
                ai_visibility=repo.get_ai_visibility_summary(site_id, days=30),
            )
            repo.upsert_growth_recommendations(site_id, items, prune_stale_open=True)
            updated_sites += 1
        except Exception:
            logger.warning("Daily copilot plan synthesis failed for site=%s", site_id)
    return updated_sites


def sync_telemetry_to_autosite_hub(
    repo: PrismRepository,
    settings: Settings,
    days_back: int = 2,
) -> int:
    hub_url = settings.autosite_hub_url.strip().rstrip("/")
    if not hub_url:
        return 0
    try:
        rows = repo.get_autosite_sync_rows(days_back=days_back)
    except TypeError:
        rows = repo.get_autosite_sync_rows()
    if not rows:
        return 0
    headers = {"Content-Type": "application/json"}
    if settings.autosite_hub_token.strip():
        headers["Authorization"] = f"Bearer {settings.autosite_hub_token.strip()}"
    try:
        resp = httpx.post(
            f"{hub_url}/telemetry/ingest-daily",
            json={"rows": rows},
            headers=headers,
            timeout=15.0,
        )
        resp.raise_for_status()
        logger.info("Synced %s telemetry rows to AutoSite Cloud Hub", len(rows))
        return len(rows)
    except Exception:
        logger.exception("Telemetry sync to AutoSite Cloud Hub failed")
        return 0


def check_active_sites_sdk_health(repo: PrismRepository) -> int:
    from prismuv_api.routes.sites import inspect_site_install

    list_fn = getattr(repo, "list_all_active_sites", None)
    if not list_fn:
        return 0
    flagged = 0
    for site in list_fn():
        domains = site.get("domains") or []
        if not domains:
            continue
        site_id = site["site_id"]
        try:
            check = inspect_site_install(site_id, f"https://{domains[0]}/")
            is_unhealthy = bool(check.get("sdk_fail_open")) or not bool(check.get("reachable"))
            if is_unhealthy:
                flagged += 1
                task = build_sdk_health_task(site, check)
                upsert_fn = getattr(repo, "upsert_growth_recommendations", None)
                if task and upsert_fn:
                    upsert_fn(site_id, [task])
                ev_type = "sdk_fail_open" if check.get("sdk_fail_open") else "site_unreachable"
                msg = (
                    f"[{site_id}] Alert: {check.get('sdk_url') or domains[0]} returned a fail_open stub. "
                    "Check Worker PRISMUV_UPSTREAM."
                    if check.get("sdk_fail_open")
                    else f"[{site_id}] Alert: https://{domains[0]}/ unreachable ({check.get('message') or check.get('status_code') or 'connection error'})."
                )
                dispatch_webhooks_for_event(
                    repo,
                    site_id=site_id,
                    event_type=ev_type,
                    message=msg,
                    extra=check,
                )
        except Exception:
            logger.warning("Daily SDK health check failed for site=%s", site_id)
    return flagged


def run_hourly_maintenance(repo: PrismRepository, settings: Settings) -> None:
    try:
        repo.refresh_rollups(days_back=2)
        anomalies = repo.detect_and_record_ivt_anomalies()
        for alert in anomalies:
            dispatch_webhooks_for_event(
                repo,
                site_id=alert["site_id"],
                event_type="ivt_spike",
                message=alert["summary"],
                extra=alert,
            )
    except Exception:
        logger.exception("Hourly rollup refresh failed")


def run_daily_maintenance(repo: PrismRepository, settings: Settings) -> None:
    try:
        repo.refresh_rollups(days_back=3)
        clusters = repo.detect_ip24_clusters()
        # Ensure next month partition ahead of time
        next_month = datetime.now(timezone.utc) + timedelta(days=32)
        repo.ensure_partition_for(next_month)
        purge_fn = getattr(repo, "purge_expired_global_intel_cache", None)
        purged_cache = purge_fn() if callable(purge_fn) else 0
        retain_fn = getattr(repo, "enforce_data_retention", None)
        retention_deleted = retain_fn(default_days=settings.raw_retention_days) if callable(retain_fn) else {}
        synced = sync_telemetry_to_autosite_hub(repo, settings)
        kw_checked = refresh_daily_keyword_snapshots(repo)
        gsc_synced = sync_all_gsc_connections(repo, settings)
        sdk_alerts = check_active_sites_sdk_health(repo)
        autopilot_stats = run_daily_autopilot_cycle(repo, settings)
        plans_refreshed = refresh_daily_copilot_plans(repo)
        for item in repo.get_daily_digest_summaries():
            dispatch_webhooks_for_event(
                repo,
                site_id=item["site_id"],
                event_type="daily_digest",
                message=(
                    f"[{item['name']}] 24h Digest: {item['clean_uv']} Human UV · "
                    f"{item['purity_pct']}% Purity · {item['edge_ai_crawls']} AI Crawls · "
                    f"{item['open_js_errors']} Open JS Errors"
                ),
                extra=item,
            )
        logger.info(
            "Daily maintenance completed: clusters=%s purged_cache=%s retention=%s autosite_synced=%s keywords=%s gsc=%s sdk_alerts=%s autopilot=%s plans=%s",
            clusters,
            purged_cache,
            retention_deleted,
            synced,
            kw_checked,
            gsc_synced,
            sdk_alerts,
            autopilot_stats,
            plans_refreshed,
        )
    except Exception:
        logger.exception("Daily maintenance failed")


def create_scheduler(repo: PrismRepository, settings: Settings) -> BackgroundScheduler:
    sched = BackgroundScheduler(timezone="UTC")
    sched.add_job(
        run_hourly_maintenance,
        args=[repo, settings],
        trigger=CronTrigger(minute=5, timezone="UTC"),
        id="prismuv_hourly_rollup",
        replace_existing=True,
    )
    sched.add_job(
        run_daily_maintenance,
        args=[repo, settings],
        trigger=CronTrigger(hour=3, minute=30, timezone="UTC"),
        id="prismuv_daily_ivt_sync",
        replace_existing=True,
    )
    return sched
