from __future__ import annotations

import hashlib
import hmac
import json
import logging
from typing import Any

import httpx
from fastapi import HTTPException

from prismuv_api.security import safe_http_request

logger = logging.getLogger(__name__)


def format_webhook_payload(
    hook: dict[str, Any],
    event_type: str,
    message: str,
    site_id: str | None,
    extra: dict[str, Any] | None = None,
) -> dict[str, Any]:
    channel = hook.get("channel_type") or "generic"
    if channel == "slack":
        return {"text": f"[PrismUV Observatory] {message}"}
    if channel == "discord":
        return {"content": f"**PrismUV Observatory** — {message}"}
    if channel == "feishu":
        return {"msg_type": "text", "content": {"text": f"[PrismUV Observatory] {message}"}}
    payload: dict[str, Any] = {
        "source": "prismuv",
        "event": event_type,
        "site_id": site_id,
        "message": message,
    }
    if extra:
        payload["details"] = extra
    return payload


def send_single_webhook(
    repo: Any,
    hook: dict[str, Any],
    *,
    event_type: str,
    message: str,
    site_id: str | None = None,
    extra: dict[str, Any] | None = None,
    raise_on_unsafe_url: bool = False,
) -> dict[str, Any]:
    payload = format_webhook_payload(hook, event_type, message, site_id, extra=extra)
    raw_body = json.dumps(payload).encode("utf-8")
    headers = {"Content-Type": "application/json", "User-Agent": "PrismUV-Webhook/2.0"}
    secret = hook.get("secret") or ""
    if secret:
        sig = hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
        headers["X-PrismUV-Signature"] = f"sha256={sig}"

    delivered = False
    status_code = 0
    error_msg = ""
    try:
        resp = safe_http_request("POST", hook["url"], content=raw_body, headers=headers, timeout=5.0, max_redirects=1)
        status_code = resp.status_code
        delivered = 200 <= status_code < 300
    except HTTPException as exc:
        if raise_on_unsafe_url:
            raise
        status_code = 400
        error_msg = str(exc.detail)
    except httpx.HTTPError as exc:
        error_msg = str(exc)

    try:
        repo.record_webhook_delivery(hook["id"], status_code)
    except Exception:
        logger.exception("Failed to record webhook delivery for %s", hook.get("id"))

    return {"delivered": delivered, "status_code": status_code, "error": error_msg}


def dispatch_webhooks_for_event(
    repo: Any,
    *,
    site_id: str,
    event_type: str,
    message: str,
    extra: dict[str, Any] | None = None,
) -> int:
    try:
        hooks = repo.list_enabled_webhooks_for_event(site_id, event_type)
    except Exception:
        logger.exception("Failed loading enabled webhooks for site=%s event=%s", site_id, event_type)
        return 0

    sent = 0
    for hook in hooks:
        res = send_single_webhook(
            repo,
            hook,
            event_type=event_type,
            message=message,
            site_id=site_id,
            extra=extra,
            raise_on_unsafe_url=False,
        )
        if res["delivered"]:
            sent += 1
    return sent
