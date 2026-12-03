from __future__ import annotations

import csv
import hashlib
import hmac
import io
import json
import re
from typing import Any, Literal
from urllib.parse import urlparse

import httpx
from fastapi import APIRouter, Body, Depends, HTTPException, Query
from fastapi.responses import Response
from pydantic import BaseModel, Field

from prismuv_api.auth import generate_api_token
from prismuv_api.config import Settings
from prismuv_api.db import PrismRepository
from prismuv_api.scheduler import sync_telemetry_to_autosite_hub


class CreateSiteRequest(BaseModel):
    site_id: str | None = None
    name: str
    domains: list[str] = Field(min_length=1)
    timezone: str = "UTC"
    group_tag: str = "Default"
    adguard_mode: Literal["off", "shadow", "loose", "balanced", "strict"] = "shadow"
    adclient: str = ""
    primary_goal_event: str = "tool_run_success"
    public_share_enabled: bool = False
    public_share_slug: str | None = None
    autosite_sync_enabled: bool = False


class UpdateSiteRequest(BaseModel):
    name: str | None = None
    domains: list[str] | None = None
    timezone: str | None = None
    group_tag: str | None = None
    adguard_mode: Literal["off", "shadow", "loose", "balanced", "strict"] | None = None
    adclient: str | None = None
    primary_goal_event: str | None = None
    public_share_enabled: bool | None = None
    public_share_slug: str | None = None
    autosite_sync_enabled: bool | None = None


class UpdateErrorStatusRequest(BaseModel):
    status: Literal["open", "resolved", "ignored"]


class CreateTokenRequest(BaseModel):
    name: str
    site_id: str | None = None
    scope: Literal["read", "write"] = "read"


class CreateFunnelRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    steps: list[str] = Field(min_length=2, max_length=12)


class CreateGoalRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    event_name: str = Field(min_length=1, max_length=80)
    default_value_usd: float = Field(default=0.0, ge=0.0)


class VerifyInstallRequest(BaseModel):
    url: str | None = None


class CreateWebhookRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    site_id: str | None = None
    url: str = Field(min_length=8, max_length=500)
    channel_type: Literal["generic", "slack", "discord", "feishu"] = "generic"
    events: list[str] = Field(default_factory=lambda: ["ivt_spike", "js_error_new", "daily_digest"])
    secret: str = ""


class UpdateWebhookRequest(BaseModel):
    enabled: bool


def _require_write_token(user: dict[str, Any]) -> None:
    if user.get("token_scope") == "read":
        raise HTTPException(status_code=403, detail="Read-only API token cannot mutate resources")


def _validate_http_url(raw: str) -> str:
    candidate = raw.strip()
    if not candidate.startswith(("http://", "https://")):
        raise HTTPException(status_code=400, detail="URL must start with http:// or https://")
    parsed = urlparse(candidate)
    if not parsed.netloc:
        raise HTTPException(status_code=400, detail="Invalid target URL")
    return candidate


def _format_webhook_payload(hook: dict[str, Any], message: str, site_id: str | None) -> dict[str, Any]:
    channel = hook.get("channel_type") or "generic"
    if channel == "slack":
        return {"text": f"[PrismUV Observatory] {message}"}
    if channel == "discord":
        return {"content": f"**PrismUV Observatory** — {message}"}
    if channel == "feishu":
        return {"msg_type": "text", "content": {"text": f"[PrismUV Observatory] {message}"}}
    return {
        "source": "prismuv",
        "event": "webhook_test",
        "site_id": site_id,
        "message": message,
    }


def _slugify_site_id(raw: str) -> str:
    clean = re.sub(r"[^a-z0-9-]+", "-", raw.lower()).strip("-")
    return (clean or "site")[:40]


def create_sites_router(
    repo: PrismRepository,
    settings: Settings,
    require_user,
    require_site_access,
) -> APIRouter:
    router = APIRouter(prefix="/v1", tags=["analytics"])

    @router.get("/fleet/overview")
    def fleet_overview(
        period: str = Query(default="7d"),
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        return repo.get_fleet_overview(user["id"], period=period)

    @router.get("/fleet/geo")
    def fleet_geo(
        period: str = Query(default="7d"),
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        return {"period": period, "countries": repo.get_fleet_geo_map(user["id"], period=period)}

    @router.get("/sites")
    def list_sites(user: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
        return {"sites": repo.list_sites_for_user(user["id"])}

    @router.post("/sites", status_code=201)
    def create_site(
        body: CreateSiteRequest,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        if user.get("token_scope") == "read":
            raise HTTPException(status_code=403, detail="Read-only API token cannot create sites")
        clean_domains = [d.strip().lower().removeprefix("https://").removeprefix("http://").split("/")[0] for d in body.domains if d.strip()]
        if not clean_domains:
            raise HTTPException(status_code=400, detail="At least one domain is required")

        candidate_id = _slugify_site_id(body.site_id or clean_domains[0].split(".")[0])
        if repo.get_site(candidate_id):
            import secrets

            candidate_id = f"{candidate_id}-{secrets.token_hex(2)}"

        share_slug = body.public_share_slug
        if body.public_share_enabled and not share_slug:
            share_slug = candidate_id

        site = repo.create_site(
            site_id=candidate_id,
            owner_user_id=user["id"],
            name=body.name.strip(),
            domains=clean_domains,
            timezone_name=body.timezone.strip() or "UTC",
            group_tag=body.group_tag.strip() or "Default",
            adguard_mode=body.adguard_mode,
            adclient=body.adclient.strip(),
            primary_goal_event=body.primary_goal_event.strip() or "tool_run_success",
            public_share_slug=_slugify_site_id(share_slug) if share_slug else None,
            public_share_enabled=body.public_share_enabled,
            autosite_sync_enabled=body.autosite_sync_enabled,
        )
        return {"site": site}

    @router.get("/sites/{site_id}")
    def get_site_detail(
        site_id: str,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        site = require_site_access(site_id, user, write=False)
        return {"site": site}

    @router.patch("/sites/{site_id}")
    def patch_site(
        site_id: str,
        body: UpdateSiteRequest,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=True)
        patch = body.model_dump(exclude_none=True)
        if "domains" in patch:
            patch["domains"] = [
                d.strip().lower().removeprefix("https://").removeprefix("http://").split("/")[0]
                for d in patch["domains"]
                if d.strip()
            ]
        if patch.get("public_share_enabled") and not patch.get("public_share_slug"):
            existing = repo.get_site(site_id)
            if existing and not existing.get("public_share_slug"):
                patch["public_share_slug"] = site_id
        updated = repo.update_site(site_id, patch)
        return {"site": updated}

    @router.delete("/sites/{site_id}")
    def remove_site(
        site_id: str,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=True)
        ok = repo.delete_site(site_id)
        return {"deleted": ok}

    @router.get("/sites/{site_id}/verify-handshake")
    def verify_handshake(
        site_id: str,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=False)
        return repo.verify_handshake(site_id)

    @router.get("/sites/{site_id}/overview")
    def site_overview(
        site_id: str,
        period: str = Query(default="7d"),
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=False)
        return repo.get_site_overview(site_id, period=period)

    @router.get("/sites/{site_id}/timeseries")
    def site_timeseries(
        site_id: str,
        period: str = Query(default="7d"),
        interval: str | None = Query(default=None),
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=False)
        return repo.get_site_timeseries(site_id, period=period, interval=interval)

    @router.get("/sites/{site_id}/pages")
    def site_pages(
        site_id: str,
        period: str = Query(default="7d"),
        limit: int = Query(default=30, ge=1, le=200),
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=False)
        return {"site_id": site_id, "period": period, "pages": repo.get_site_pages(site_id, period=period, limit=limit)}

    @router.get("/sites/{site_id}/breakdown")
    def site_breakdown(
        site_id: str,
        period: str = Query(default="7d"),
        dim: str = Query(default="source"),
        limit: int = Query(default=20, ge=1, le=200),
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=False)
        return {"site_id": site_id, "period": period, "dim": dim, "items": repo.get_site_breakdown(site_id, period=period, dim=dim, limit=limit)}

    @router.get("/sites/{site_id}/quality")
    def site_quality(
        site_id: str,
        period: str = Query(default="7d"),
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=False)
        return repo.get_site_quality(site_id, period=period)

    @router.get("/sites/{site_id}/adguard/simulate")
    def site_adguard_simulate(
        site_id: str,
        period: str = Query(default="7d"),
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=False)
        return repo.simulate_adguard(site_id, period=period)

    @router.get("/sites/{site_id}/crawlers")
    def site_crawlers(
        site_id: str,
        period: str = Query(default="7d"),
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=False)
        return repo.get_site_crawlers(site_id, period=period)

    @router.get("/sites/{site_id}/errors")
    def site_errors(
        site_id: str,
        period: str = Query(default="7d"),
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=False)
        return repo.get_site_errors(site_id, period=period)

    @router.patch("/sites/{site_id}/errors/{error_id}")
    def patch_site_error(
        site_id: str,
        error_id: int,
        body: UpdateErrorStatusRequest,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=True)
        updated = repo.update_js_error_status(site_id, error_id, body.status)
        if not updated:
            raise HTTPException(status_code=404, detail="JS error record not found")
        return {"error": updated}

    @router.post("/sites/{site_id}/sync-autosite")
    def trigger_autosite_sync(
        site_id: str,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=True)
        count = sync_telemetry_to_autosite_hub(repo, settings)
        return {"synced_rows": count}

    # ---------------- Realtime, Geo Map, Session Timeline ----------------

    @router.get("/sites/{site_id}/realtime")
    def site_realtime(
        site_id: str,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=False)
        return repo.get_site_realtime(site_id)

    @router.get("/sites/{site_id}/geo")
    def site_geo(
        site_id: str,
        period: str = Query(default="7d"),
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=False)
        return {"site_id": site_id, "period": period, "countries": repo.get_site_geo_map(site_id, period=period)}

    @router.get("/sites/{site_id}/sessions/{session_id}")
    def site_session_timeline(
        site_id: str,
        session_id: str,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=False)
        res = repo.get_session_timeline(site_id, session_id)
        if not res:
            raise HTTPException(status_code=404, detail="Session not found")
        return res

    # ---------------- Funnels & Goals ----------------

    @router.get("/sites/{site_id}/funnels")
    def list_funnels(
        site_id: str,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=False)
        return {"site_id": site_id, "funnels": repo.list_funnels(site_id)}

    @router.post("/sites/{site_id}/funnels", status_code=201)
    def create_funnel(
        site_id: str,
        body: CreateFunnelRequest,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=True)
        _require_write_token(user)
        return {"funnel": repo.create_funnel(site_id, body.name, body.steps)}

    @router.delete("/sites/{site_id}/funnels/{funnel_id}")
    def remove_funnel(
        site_id: str,
        funnel_id: str,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=True)
        _require_write_token(user)
        if not repo.delete_funnel(site_id, funnel_id):
            raise HTTPException(status_code=404, detail="Funnel not found")
        return {"deleted": True}

    @router.get("/sites/{site_id}/funnels/{funnel_id}")
    @router.get("/sites/{site_id}/funnels/{funnel_id}/report")
    def get_funnel_report(
        site_id: str,
        funnel_id: str,
        period: str = Query(default="7d"),
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=False)
        res = repo.evaluate_funnel(site_id, funnel_id, period=period)
        if not res:
            raise HTTPException(status_code=404, detail="Funnel not found")
        return res

    @router.get("/sites/{site_id}/goals")
    def list_goals(
        site_id: str,
        period: str = Query(default="7d"),
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=False)
        return {"site_id": site_id, "period": period, "goals": repo.list_goals_with_stats(site_id, period=period)}

    @router.post("/sites/{site_id}/goals", status_code=201)
    def create_goal(
        site_id: str,
        body: CreateGoalRequest,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=True)
        _require_write_token(user)
        return {"goal": repo.create_goal(site_id, body.name, body.event_name, body.default_value_usd)}

    @router.delete("/sites/{site_id}/goals/{goal_id}")
    def remove_goal(
        site_id: str,
        goal_id: str,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=True)
        _require_write_token(user)
        if not repo.delete_goal(site_id, goal_id):
            raise HTTPException(status_code=404, detail="Goal not found")
        return {"deleted": True}

    # ---------------- Self-Test, Install Verifier & CSV Export ----------------

    @router.get("/sites/{site_id}/self-test")
    @router.post("/sites/{site_id}/self-test")
    def site_self_test(
        site_id: str,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=False)
        return repo.run_site_self_test(
            site_id,
            sdk_path=settings.prismuv_sdk_path,
            autosite_hub_url=settings.autosite_hub_url,
        )

    @router.post("/sites/{site_id}/verify-install")
    def verify_site_install(
        site_id: str,
        body: VerifyInstallRequest | None = Body(default=None),
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        site = require_site_access(site_id, user, write=False)
        raw_url = (body.url if body and body.url else "").strip()
        if not raw_url:
            domains = site.get("domains") or []
            if not domains:
                raise HTTPException(status_code=400, detail="Site has no configured domain")
            raw_url = f"https://{domains[0]}/"
        elif not raw_url.startswith(("http://", "https://")):
            raw_url = f"https://{raw_url}"
        target_url = _validate_http_url(raw_url)

        reachable = False
        status_code = 0
        html = ""
        error_msg = ""
        try:
            with httpx.Client(
                follow_redirects=True,
                timeout=8.0,
                headers={"User-Agent": "PrismUV-InstallVerifier/2.0"},
            ) as client:
                resp = client.get(target_url)
                status_code = resp.status_code
                reachable = 200 <= status_code < 400
                html = resp.text[:400_000]
        except httpx.HTTPError as exc:
            error_msg = str(exc)

        has_single_js = f"/s/{site_id}/prismuv.js" in html or f"/p/{site_id}.js" in html
        has_script = has_single_js or "/prismuv.js" in html or "/f.js" in html or "pvuv.js" in html
        has_site_attr = (
            has_single_js
            or f'data-site="{site_id}"' in html
            or f"data-site='{site_id}'" in html
            or f"site={site_id}" in html
        )
        has_error_queue = "__eq" in html or has_single_js
        has_adguard = "data-adguard" in html or has_single_js
        verified = reachable and has_script and has_site_attr
        return {
            "site_id": site_id,
            "url": target_url,
            "reachable": reachable,
            "status_code": status_code,
            "has_script": has_script,
            "has_site_attr": has_site_attr,
            "has_error_queue": has_error_queue,
            "has_adguard": has_adguard,
            "verified": verified,
            "message": error_msg or ("SDK tag verified on live HTML" if verified else "Target fetched; waiting for matching PrismUV script tag"),
        }

    @router.get("/sites/{site_id}/export.csv")
    def export_site_csv(
        site_id: str,
        period: str = Query(default="7d"),
        kind: Literal["pages", "sources", "crawlers", "errors"] = Query(default="pages"),
        user: dict[str, Any] = Depends(require_user),
    ) -> Response:
        require_site_access(site_id, user, write=False)
        buf = io.StringIO()
        writer = csv.writer(buf)
        if kind == "pages":
            writer.writerow(["path", "clean_uv", "clean_pv", "raw_pv", "avg_duration_ms", "avg_scroll", "goal_conversions", "conversion_rate", "open_js_errors"])
            for p in repo.get_site_pages(site_id, period=period, limit=200):
                writer.writerow([
                    p.get("path"),
                    p.get("clean_uv"),
                    p.get("clean_pv"),
                    p.get("raw_pv"),
                    p.get("avg_duration_ms"),
                    p.get("avg_scroll"),
                    p.get("goal_conversions"),
                    p.get("conversion_rate"),
                    p.get("open_js_errors"),
                ])
        elif kind == "sources":
            writer.writerow(["source", "clean_uv", "clean_pv", "raw_pv", "conversions", "conversion_rate", "revenue_usd"])
            for row in repo.get_site_breakdown(site_id, period=period, dim="source", limit=200):
                writer.writerow([
                    row.get("key"),
                    row.get("clean_uv"),
                    row.get("clean_pv"),
                    row.get("raw_pv"),
                    row.get("conversions"),
                    row.get("conversion_rate"),
                    row.get("revenue_usd"),
                ])
        elif kind == "crawlers":
            writer.writerow(["crawler", "category", "hits", "unique_paths", "last_seen_at"])
            for row in repo.get_site_crawlers(site_id, period=period).get("edge_crawlers", []):
                writer.writerow([
                    row.get("crawler"),
                    row.get("category"),
                    row.get("hits"),
                    row.get("unique_paths"),
                    row.get("last_seen_at"),
                ])
        else:
            writer.writerow(["id", "release_tag", "path", "message", "occurrences", "status", "last_seen_at"])
            for row in repo.get_site_errors(site_id, period=period).get("errors", []):
                writer.writerow([
                    row.get("id"),
                    row.get("release_tag"),
                    row.get("path"),
                    row.get("message"),
                    row.get("occurrences"),
                    row.get("status"),
                    row.get("last_seen_at"),
                ])

        filename = f"prismuv-{site_id}-{kind}-{period}.csv"
        return Response(
            content=buf.getvalue(),
            media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )

    # ---------------- Webhooks ----------------

    @router.get("/webhooks")
    def list_webhooks(user: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
        return {"webhooks": repo.list_webhooks(user["id"])}

    @router.post("/webhooks", status_code=201)
    def create_webhook(
        body: CreateWebhookRequest,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        _require_write_token(user)
        if body.site_id:
            require_site_access(body.site_id, user, write=True)
        clean_url = _validate_http_url(body.url)
        hook = repo.create_webhook(
            user_id=user["id"],
            site_id=body.site_id,
            name=body.name,
            url=clean_url,
            channel_type=body.channel_type,
            events=body.events,
            secret=body.secret,
        )
        return {"webhook": hook}

    @router.patch("/webhooks/{webhook_id}")
    def update_webhook(
        webhook_id: str,
        body: UpdateWebhookRequest,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        _require_write_token(user)
        updated = repo.update_webhook(user["id"], webhook_id, body.enabled)
        if not updated:
            raise HTTPException(status_code=404, detail="Webhook not found")
        return {"webhook": updated}

    @router.delete("/webhooks/{webhook_id}")
    def delete_webhook(
        webhook_id: str,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        _require_write_token(user)
        if not repo.delete_webhook(user["id"], webhook_id):
            raise HTTPException(status_code=404, detail="Webhook not found")
        return {"deleted": True}

    @router.post("/webhooks/{webhook_id}/test")
    def test_webhook(
        webhook_id: str,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        _require_write_token(user)
        hook = repo.get_webhook(user["id"], webhook_id)
        if not hook:
            raise HTTPException(status_code=404, detail="Webhook not found")
        payload = _format_webhook_payload(
            hook,
            f"Test ping from PrismUV webhook '{hook['name']}'",
            hook.get("site_id"),
        )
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
            with httpx.Client(timeout=6.0) as client:
                resp = client.post(hook["url"], content=raw_body, headers=headers)
                status_code = resp.status_code
                delivered = 200 <= status_code < 300
        except httpx.HTTPError as exc:
            error_msg = str(exc)

        repo.record_webhook_delivery(webhook_id, status_code)
        return {"delivered": delivered, "status_code": status_code, "error": error_msg}

    # ---------------- Scoped API Tokens ----------------

    @router.get("/tokens")
    def list_tokens(user: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
        return {"tokens": repo.list_api_tokens(user["id"])}

    @router.post("/tokens", status_code=201)
    def create_token(
        body: CreateTokenRequest,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        if body.site_id:
            require_site_access(body.site_id, user, write=False)
        raw, prefix, tok_hash = generate_api_token()
        meta = repo.create_api_token(
            user_id=user["id"],
            name=body.name.strip() or "API Token",
            token_prefix=prefix,
            token_hash=tok_hash,
            site_id=body.site_id,
            scope=body.scope,
        )
        return {"token": meta, "plaintext": raw}

    @router.delete("/tokens/{token_id}")
    def revoke_token(
        token_id: str,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        ok = repo.revoke_api_token(user["id"], token_id)
        if not ok:
            raise HTTPException(status_code=404, detail="Token not found")
        return {"revoked": True}

    return router
