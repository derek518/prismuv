from __future__ import annotations

import re
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query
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
