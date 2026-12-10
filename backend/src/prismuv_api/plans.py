from __future__ import annotations

import base64
import hashlib
import hmac
import time
from typing import Any

from cryptography.fernet import Fernet, InvalidToken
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
        "daily_serp_checks": 10,
        "monthly_ai_overview_checks": 5,
        "monthly_chatgpt_checks": 0,
        "daily_ai_usd_cap": 0.05,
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
        "daily_serp_checks": 100,
        "monthly_ai_overview_checks": 150,
        "monthly_chatgpt_checks": 30,
        "daily_ai_usd_cap": 0.25,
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
        "daily_serp_checks": 500,
        "monthly_ai_overview_checks": 800,
        "monthly_chatgpt_checks": 150,
        "daily_ai_usd_cap": 1.50,
        "max_webhooks": 100,
        "retention_days": 365,
    },
}

_RESOURCE_TO_LIMIT_KEY = {
    "sites": "max_sites",
    "keywords": "max_keywords_per_site",
    "geo_audits": "daily_geo_audits",
    "serp_checks": "daily_serp_checks",
    "ai_overview_checks": "monthly_ai_overview_checks",
    "chatgpt_checks": "monthly_chatgpt_checks",
    "webhooks": "max_webhooks",
}


def get_plan_limits(plan: str | None) -> dict[str, Any]:
    key = (plan or "free").strip().lower()
    return dict(PLAN_LIMITS.get(key, PLAN_LIMITS["free"]))


FREE_BADGE_BONUS_EVENTS = 200_000


def get_effective_plan_limits(
    plan: str | None,
    *,
    has_verified_badge: bool = False,
) -> dict[str, Any]:
    key = (plan or "free").strip().lower()
    limits = get_plan_limits(key)
    if key == "free" and has_verified_badge:
        limits["monthly_events"] = int(limits["monthly_events"]) + FREE_BADGE_BONUS_EVENTS
        limits["badge_quota_bonus_active"] = True
        limits["badge_bonus_events"] = FREE_BADGE_BONUS_EVENTS
    else:
        limits["badge_quota_bonus_active"] = False
        limits["badge_bonus_events"] = 0
    return limits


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
    if limit == 0 and resource == "chatgpt_checks":
        raise HTTPException(
            status_code=402,
            detail="ChatGPT Web Search requires Fleet Pro or Enterprise plan. Upgrade in Settings & Billing.",
        )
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


def verify_creem_signature(
    raw_body: bytes,
    sig_header: str | None,
    secret: str,
) -> bool:
    if not sig_header or not secret:
        return False
    expected = hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, sig_header.strip().lower())


def _fernet_for_secret(secret: str) -> Fernet:
    key_bytes = base64.urlsafe_b64encode(hashlib.sha256(f"prismuv-gsc:{secret}".encode("utf-8")).digest())
    return Fernet(key_bytes)


def encrypt_secret(plaintext: str, secret: str) -> str:
    return _fernet_for_secret(secret).encrypt(plaintext.encode("utf-8")).decode("ascii")


def decrypt_secret(ciphertext: str, secret: str) -> str:
    try:
        return _fernet_for_secret(secret).decrypt(ciphertext.encode("ascii")).decode("utf-8")
    except (InvalidToken, ValueError) as exc:
        raise ValueError("Unable to decrypt stored OAuth token") from exc
