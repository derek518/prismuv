from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone

import httpx
from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.cron import CronTrigger

from prismuv_api.config import Settings
from prismuv_api.db import PrismRepository
from prismuv_api.webhooks import dispatch_webhooks_for_event

logger = logging.getLogger(__name__)


def sync_telemetry_to_autosite_hub(repo: PrismRepository, settings: Settings) -> int:
    hub_url = settings.autosite_hub_url.strip().rstrip("/")
    if not hub_url:
        return 0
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
        synced = sync_telemetry_to_autosite_hub(repo, settings)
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
        logger.info("Daily maintenance completed: clusters=%s autosite_synced=%s", clusters, synced)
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
