from __future__ import annotations

import hashlib
import hmac
import time
from typing import Any

from fastapi import HTTPException

from prismuv_api.config import Settings

PLAN_LIMITS: dict[str, dict[str, Any]] = {
    "free": {
        "id": "free",
        "label": "Self-Hosted / Free",
        "price_usd": 0,
        "max_sites": 3,
        "monthly_events": 100_000,
        "max_keywords_per_site": 20,
        "daily_geo_audits": 10,
        "max_webhooks": 2,
        "retention_days": 30,
    },
    "pro": {
        "id": "pro",
        "label": "Fleet Pro Studio",
        "price_usd": 19,
        "max_sites": 25,
        "monthly_events": 2_000_000,
        "max_keywords_per_site": 200,
        "daily_geo_audits": 100,
        "max_webhooks": 20,
        "retention_days": 90,
    },
    "enterprise": {
        "id": "enterprise",
        "label": "AutoSite Network",
        "price_usd": 79,
        "max_sites": 200,
        "monthly_events": 20_000_000,
        "max_keywords_per_site": 2_000,
        "daily_geo_audits": 1_000,
        "max_webhooks": 100,
        "retention_days": 365,
    },
}

_RESOURCE_TO_LIMIT_KEY = {
    "sites": "max_sites",
    "keywords": "max_keywords_per_site",
    "geo_audits": "daily_geo_audits",
    "webhooks": "max_webhooks",
}


def get_plan_limits(plan: str | None) -> dict[str, Any]:
    key = (plan or "free").strip().lower()
    return dict(PLAN_LIMITS.get(key, PLAN_LIMITS["free"]))


def check_quota_or_402(
    user: dict[str, Any],
    settings: Settings,
    *,
    resource: str,
    current_count: int,
    adding: int = 1,
) -> None:
    if not settings.enforce_plan_quotas or user.get("role") == "admin":
        return
    limit_key = _RESOURCE_TO_LIMIT_KEY.get(resource)
    if not limit_key:
        return
    plan = (user.get("plan") or "free").strip().lower()
    limits = get_plan_limits(plan)
    limit = int(limits[limit_key])
    if current_count + adding > limit:
        raise HTTPException(
            status_code=402,
            detail=(
                f"Plan quota reached: {current_count}/{limit} {resource} on {plan} plan. "
                "Upgrade in Settings & Billing."
            ),
        )


def verify_stripe_signature(
    raw_body: bytes,
    sig_header: str | None,
    secret: str,
    tolerance_sec: int = 300,
) -> bool:
    if not sig_header or not secret:
        return False
    timestamp: str | None = None
    v1_sigs: list[str] = []
    for part in sig_header.split(","):
        k, _, v = part.strip().partition("=")
        if k == "t" and v.isdigit():
            timestamp = v
        elif k == "v1" and v:
            v1_sigs.append(v)

    if not timestamp or not v1_sigs:
        return False
    try:
        ts_int = int(timestamp)
    except ValueError:
        return False
    if abs(time.time() - ts_int) > tolerance_sec:
        return False

    signed_payload = f"{timestamp}.".encode("utf-8") + raw_body
    expected = hmac.new(secret.encode("utf-8"), signed_payload, hashlib.sha256).hexdigest()
    return any(hmac.compare_digest(expected, candidate) for candidate in v1_sigs)
