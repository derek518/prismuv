from __future__ import annotations

from collections import deque
import csv
import io
import json
import re
import secrets
import time
from typing import Any, Literal
from urllib.parse import quote, urljoin, urlparse

import httpx
from fastapi import APIRouter, Body, Depends, HTTPException, Query
from fastapi.responses import Response
from pydantic import BaseModel, Field

from prismuv_api.auth import generate_api_token
from prismuv_api.config import Settings
from prismuv_api.db import PrismRepository
from prismuv_api.geo_audit import (
    evaluate_keyword_on_page,
    extract_candidate_keywords,
    parse_html_for_geo,
    parse_sitemap_xml,
    run_live_geo_audit,
    run_sitemap_batch_geo_audit,
)
from prismuv_api.mailer import (
    format_weekly_roi_webhook_message,
    render_weekly_roi_digest_email,
    send_email,
)
from prismuv_api.plans import FREE_BADGE_BONUS_EVENTS, PLAN_LIMITS, check_quota_or_402
from prismuv_api.scheduler import sync_telemetry_to_autosite_hub
from prismuv_api.security import safe_http_request, validate_public_http_url
from prismuv_api.webhooks import send_single_webhook

_BADGE_VERIFY_HITS: dict[str, deque[float]] = {}


def reset_badge_verify_rate_limit() -> None:
    _BADGE_VERIFY_HITS.clear()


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


class CreateReleaseRequest(BaseModel):
    release_tag: str = Field(min_length=1, max_length=120)
    note: str | None = Field(default=None, max_length=500)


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
    events: list[str] = Field(default_factory=lambda: ["ivt_spike", "js_error_new", "sdk_fail_open", "daily_digest"])
    secret: str = ""


class UpdateWebhookRequest(BaseModel):
    enabled: bool


class GeoAuditRequest(BaseModel):
    url: str | None = None


class SitemapGeoAuditRequest(BaseModel):
    sitemap_url: str | None = None
    max_pages: int = Field(default=20, ge=1, le=50)


class IndexNowSubmitRequest(BaseModel):
    urls: list[str] = Field(default_factory=list, max_length=100)
    key: str = Field(default="", max_length=128)
    key_location: str = Field(default="", max_length=300)


class KeywordItemInput(BaseModel):
    keyword: str = Field(min_length=1, max_length=120)
    target_path: str = "/"
    intent: Literal["commercial", "informational", "transactional", "navigational"] = "commercial"
    target_country: str = "US"
    search_volume: int | None = None


class CreateKeywordsRequest(BaseModel):
    keyword: str | None = None
    target_path: str = "/"
    intent: Literal["commercial", "informational", "transactional", "navigational"] = "commercial"
    target_country: str = "US"
    search_volume: int | None = None
    items: list[KeywordItemInput] = Field(default_factory=list, max_length=50)


class AccountPreferencesRequest(BaseModel):
    weekly_digest_enabled: bool


class SendTestDigestRequest(BaseModel):
    period: Literal["24h", "7d", "30d"] = "7d"
    channel: Literal["email", "webhook", "both"] = "both"


def _require_write_token(user: dict[str, Any]) -> None:
    if user.get("token_scope") == "read":
        raise HTTPException(status_code=403, detail="Read-only API token cannot mutate resources")


def _require_account_scope(user: dict[str, Any], *, write: bool = False) -> None:
    if write and user.get("token_scope") == "read":
        raise HTTPException(status_code=403, detail="Read-only API token cannot mutate resources")
    if user.get("scoped_site_id"):
        raise HTTPException(status_code=403, detail="Site-scoped API token cannot access account-level resources")


_RESERVED_SITE_IDS = {
    "new",
    "settings",
    "login",
    "docs",
    "app",
    "api",
    "admin",
    "www",
    "live",
    "demo",
    "billing",
    "auth",
    "health",
    "static",
    "assets",
    "public",
    "t",
    "s",
    "p",
    "v1",
}
_GENERIC_SUBDOMAINS = {
    "www",
    "m",
    "mobile",
    "app",
    "web",
    "blog",
    "docs",
    "doc",
    "shop",
    "store",
    "portal",
    "dashboard",
    "admin",
    "staging",
    "stage",
    "dev",
    "test",
    "beta",
    "preview",
    "api",
    "cdn",
    "static",
}
_SECOND_LEVEL_TLDS = {"co", "com", "org", "net", "edu", "gov", "ac", "io"}
_SITE_ID_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"


def _slugify_site_id(raw: str) -> str:
    clean = re.sub(r"[^a-z0-9-]+", "-", raw.lower()).strip("-")
    return (clean or "site")[:40]


def _normalize_domains(domains: list[str]) -> list[str]:
    out: list[str] = []
    seen: set[str] = set()
    for d in domains:
        clean = d.strip().lower().removeprefix("https://").removeprefix("http://").split("/")[0].rstrip(".")
        if clean and clean not in seen:
            seen.add(clean)
            out.append(clean)
    return out


def _derive_domain_label(host: str) -> str:
    clean = host.strip().lower().split(":")[0].strip(".")
    parts = [p for p in clean.split(".") if p]
    while len(parts) > 2 and parts[0] in _GENERIC_SUBDOMAINS:
        parts.pop(0)
    if len(parts) >= 3 and len(parts[-1]) == 2 and parts[-2] in _SECOND_LEVEL_TLDS:
        raw = parts[-3]
    elif len(parts) >= 2:
        raw = parts[-2]
    elif parts:
        raw = parts[0]
    else:
        raw = "site"
    slug = re.sub(r"[^a-z0-9-]+", "-", raw.lower()).strip("-")[:24]
    if not slug or slug in _RESERVED_SITE_IDS:
        return "site"
    return slug


def _generate_site_id(repo: PrismRepository, clean_domains: list[str], requested_site_id: str | None) -> str:
    if requested_site_id and requested_site_id.strip():
        custom = _slugify_site_id(requested_site_id.strip())
        if len(custom) < 3 or len(custom) > 48 or custom in _RESERVED_SITE_IDS:
            raise HTTPException(status_code=400, detail="Invalid or reserved site_id")
        if repo.get_site(custom):
            raise HTTPException(status_code=409, detail="Site ID is already in use")
        return custom

    prefix = _derive_domain_label(clean_domains[0])
    for _ in range(10):
        suffix = "".join(secrets.choice(_SITE_ID_ALPHABET) for _ in range(6))
        candidate = f"{prefix}-{suffix}"
        if candidate not in _RESERVED_SITE_IDS and not repo.get_site(candidate):
            return candidate
    raise HTTPException(status_code=500, detail="Could not allocate unique site_id")


def _sanitize_site_for_user(site: dict[str, Any] | None, user: dict[str, Any]) -> dict[str, Any] | None:
    if not site:
        return None
    out = dict(site)
    if user.get("token_scope") == "read":
        out.pop("edge_secret", None)
    return out


def _scan_html_tags(site_id: str, html: str) -> tuple[bool, bool, bool, bool, bool]:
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
    return has_single_js, has_script, has_site_attr, has_error_queue, has_adguard


def _header_str(headers: Any, key: str) -> str:
    if not headers or not hasattr(headers, "get"):
        return ""
    val = headers.get(key)
    return val.strip() if isinstance(val, str) else ""


def inspect_site_install(site_id: str, raw_url: str) -> dict[str, Any]:
    url_input = raw_url.strip()
    if not url_input.startswith(("http://", "https://")):
        url_input = f"https://{url_input}"
    target_url = validate_public_http_url(url_input)

    reachable = False
    status_code = 0
    html = ""
    error_msg = ""
    cf_cache = ""
    x_cache = ""
    age_raw = ""
    try:
        resp = safe_http_request(
            "GET",
            target_url,
            timeout=12.0,
            max_redirects=3,
            headers={"User-Agent": "PrismUV-InstallVerifier/2.0"},
        )
        status_code = resp.status_code
        reachable = 200 <= status_code < 400
        html = resp.text[:400_000]
        hdrs = getattr(resp, "headers", None)
        cf_cache = _header_str(hdrs, "cf-cache-status")
        x_cache = _header_str(hdrs, "x-cache")
        age_raw = _header_str(hdrs, "age")
    except httpx.HTTPError as exc:
        error_msg = str(exc)

    has_single_js, has_script, has_site_attr, has_error_queue, has_adguard = _scan_html_tags(site_id, html)
    cdn_cache_age = int(age_raw) if age_raw.isdigit() else None
    stale_cdn_hit = (
        (cf_cache.upper() in {"HIT", "STALE", "UPDATING", "REVALIDATED"})
        or ("HIT" in x_cache.upper())
        or (cdn_cache_age is not None and cdn_cache_age > 0)
    )
    cdn_cache_bypassed = False
    if reachable and not (has_script and has_site_attr) and stale_cdn_hit:
        sep = "&" if "?" in target_url else "?"
        bust_url = f"{target_url}{sep}_pv_verify={int(time.time())}"
        try:
            bust_resp = safe_http_request(
                "GET",
                bust_url,
                timeout=12.0,
                max_redirects=3,
                headers={
                    "User-Agent": "PrismUV-InstallVerifier/2.0",
                    "Cache-Control": "no-cache",
                    "Pragma": "no-cache",
                },
            )
            if 200 <= bust_resp.status_code < 400:
                bust_html = bust_resp.text[:400_000]
                b_single, b_script, b_site, b_eq, b_ag = _scan_html_tags(site_id, bust_html)
                if b_script and b_site:
                    html = bust_html
                    status_code = bust_resp.status_code
                    has_single_js, has_script, has_site_attr, has_error_queue, has_adguard = (
                        b_single,
                        b_script,
                        b_site,
                        b_eq,
                        b_ag,
                    )
                    cdn_cache_bypassed = True
        except httpx.HTTPError:
            pass

    sdk_url = ""
    sdk_status_code = 0
    sdk_fail_open = False
    sdk_live = False
    if reachable and has_script:
        sdk_markers = (f"/s/{site_id}/prismuv.js", f"/p/{site_id}.js", "/prismuv.js", "/f.js", "pvuv.js")
        sdk_src = ""
        patterns = (
            r"""<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>""",
            r"""<link\b[^>]*\bhref=["']([^"']+)["'][^>]*>""",
            r"""["']((?:https?://[^"'\s<>]+)?/(?:s/[a-z0-9-]+/prismuv\.js|p/[a-z0-9-]+\.js|prismuv\.js|_t/f\.js|f\.js)(?:\?[^"'\s<>]*)?)["']""",
        )
        for pat in patterns:
            for match in re.finditer(pat, html, re.IGNORECASE):
                candidate = match.group(1).strip()
                if any(marker in candidate for marker in sdk_markers):
                    sdk_src = candidate
                    break
            if sdk_src:
                break
        if sdk_src:
            candidate_url = urljoin(target_url, sdk_src)
            try:
                sdk_url = validate_public_http_url(candidate_url)
                sdk_resp = safe_http_request(
                    "GET",
                    sdk_url,
                    timeout=6.0,
                    max_redirects=2,
                    headers={"User-Agent": "PrismUV-InstallVerifier/2.0"},
                )
                sdk_status_code = sdk_resp.status_code
                sdk_text = sdk_resp.text[:50_000]
                sdk_fail_open = (
                    ("window.prismuv.track=function(){}" in sdk_text)
                    or ("window.pvuv.track=function(){}" in sdk_text)
                    or ("mode:'fail_open'" in sdk_text)
                    or ('mode:"fail_open"' in sdk_text)
                )
                sdk_live = (
                    200 <= sdk_status_code < 400
                    and not sdk_fail_open
                    and len(sdk_text.strip()) >= 500
                )
            except (HTTPException, httpx.HTTPError):
                sdk_live = False

    verified = reachable and has_script and has_site_attr and sdk_live
    if error_msg:
        msg = error_msg
    elif verified:
        if cdn_cache_bypassed:
            age_txt = f" age {cdn_cache_age}s" if cdn_cache_age is not None else ""
            msg = f"SDK tag and live bundle verified on origin (bypassed stale CDN cache{age_txt}; purge CDN cache so all visitors receive it immediately)"
        else:
            msg = "SDK tag and live bundle verified"
    elif has_script and has_site_attr and sdk_fail_open:
        msg = "SDK tag found, but endpoint returned a fail_open stub (check Worker PRISMUV_UPSTREAM)"
    elif has_script and has_site_attr and not sdk_live:
        msg = f"SDK tag found, but failed to fetch valid SDK bundle from {sdk_url or target_url} (HTTP {sdk_status_code})"
    else:
        msg = "Target fetched; waiting for matching PrismUV script tag"

    return {
        "site_id": site_id,
        "url": target_url,
        "reachable": reachable,
        "status_code": status_code,
        "has_script": has_script,
        "has_site_attr": has_site_attr,
        "has_error_queue": has_error_queue,
        "has_adguard": has_adguard,
        "sdk_url": sdk_url,
        "sdk_status_code": sdk_status_code,
        "sdk_live": sdk_live,
        "sdk_fail_open": sdk_fail_open,
        "cdn_cache_bypassed": cdn_cache_bypassed,
        "cdn_cache_age": cdn_cache_age,
        "verified": verified,
        "message": msg,
    }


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
        scoped_sid = user.get("scoped_site_id")
        try:
            return repo.get_fleet_overview(user["id"], period=period, scoped_site_id=scoped_sid)
        except TypeError:
            return repo.get_fleet_overview(user["id"], period=period)

    @router.get("/fleet/geo")
    def fleet_geo(
        period: str = Query(default="7d"),
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        scoped_sid = user.get("scoped_site_id")
        try:
            countries = repo.get_fleet_geo_map(user["id"], period=period, scoped_site_id=scoped_sid)
        except TypeError:
            countries = repo.get_fleet_geo_map(user["id"], period=period)
        return {"period": period, "countries": countries}

    @router.get("/sites")
    def list_sites(user: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
        all_sites = repo.list_sites_for_user(user["id"])
        scoped_sid = user.get("scoped_site_id")
        if scoped_sid:
            all_sites = [s for s in all_sites if s.get("site_id") == scoped_sid]
        return {"sites": [_sanitize_site_for_user(s, user) for s in all_sites]}

    @router.post("/sites", status_code=201)
    def create_site(
        body: CreateSiteRequest,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        _require_account_scope(user, write=True)
        check_quota_or_402(
            user,
            settings,
            resource="sites",
            current_count=len(repo.list_sites_for_user(user["id"])),
        )
        clean_domains = _normalize_domains(body.domains)
        if not clean_domains:
            raise HTTPException(status_code=400, detail="At least one domain is required")

        candidate_id = _generate_site_id(repo, clean_domains, body.site_id)

        share_slug: str | None = None
        if body.public_share_slug and body.public_share_slug.strip():
            share_slug = _slugify_site_id(body.public_share_slug.strip())
            if share_slug in _RESERVED_SITE_IDS:
                raise HTTPException(status_code=400, detail="Reserved public_share_slug")
        elif body.public_share_enabled:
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
            public_share_slug=share_slug,
            public_share_enabled=body.public_share_enabled,
            autosite_sync_enabled=body.autosite_sync_enabled,
        )
        record_evt = getattr(repo, "record_account_lifecycle_event", None)
        if callable(record_evt):
            try:
                record_evt(
                    user_id=user["id"],
                    site_id=site["site_id"],
                    event_name="site_created",
                    is_internal=(user.get("role") == "admin"),
                    meta={"name": site.get("name"), "domain": clean_domains[0]},
                    dedupe_per_user=True,
                )
            except Exception:
                pass
        return {"site": _sanitize_site_for_user(site, user)}

    @router.get("/sites/{site_id}")
    def get_site_detail(
        site_id: str,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        site = require_site_access(site_id, user, write=False)
        return {"site": _sanitize_site_for_user(site, user)}

    @router.patch("/sites/{site_id}")
    def patch_site(
        site_id: str,
        body: UpdateSiteRequest,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=True)
        patch = body.model_dump(exclude_none=True)
        existing = (
            repo.get_site(site_id)
            if any(k in patch for k in ("domains", "public_share_slug", "public_share_enabled"))
            else None
        )
        if "domains" in patch:
            patch["domains"] = _normalize_domains(patch["domains"])
            if not patch["domains"]:
                raise HTTPException(status_code=400, detail="At least one valid domain is required")
        if "public_share_slug" in patch:
            slug_clean = _slugify_site_id(patch["public_share_slug"])
            if slug_clean in _RESERVED_SITE_IDS:
                raise HTTPException(status_code=400, detail="Reserved public_share_slug")
            patch["public_share_slug"] = slug_clean
        if patch.get("public_share_enabled") and not patch.get("public_share_slug"):
            if existing and not existing.get("public_share_slug"):
                patch["public_share_slug"] = site_id

        # Reset previously verified badge status if domains, public share slug, or share toggle turned invalid.
        if existing is not None:
            domains_changed = (
                "domains" in patch and list(patch["domains"]) != list(existing.get("domains") or [])
            )
            slug_changed = (
                "public_share_slug" in patch
                and str(patch["public_share_slug"]) != str(existing.get("public_share_slug") or "")
            )
            share_disabled = "public_share_enabled" in patch and not bool(patch["public_share_enabled"])
            if (domains_changed or slug_changed or share_disabled) and existing.get("badge_verified_at"):
                patch["badge_verified_at"] = None
                patch["badge_verified_url"] = ""

        updated = repo.update_site(site_id, patch)
        return {"site": _sanitize_site_for_user(updated, user)}

    @router.post("/sites/{site_id}/edge-secret/rotate")
    def rotate_edge_secret(
        site_id: str,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        _require_write_token(user)
        require_site_access(site_id, user, write=True)
        updated = repo.rotate_site_edge_secret(site_id)
        if not updated:
            raise HTTPException(status_code=404, detail="Site not found")
        return {"site": _sanitize_site_for_user(updated, user), "edge_secret": updated["edge_secret"]}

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

    @router.post("/sites/{site_id}/verify-badge")
    def verify_site_badge(
        site_id: str,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        _require_write_token(user)
        now_m = time.monotonic()
        uid_key = str(user.get("id") or "")
        hits = _BADGE_VERIFY_HITS.setdefault(uid_key, deque())
        while hits and hits[0] < now_m - 600.0:
            hits.popleft()
        if len(hits) >= 6:
            raise HTTPException(
                status_code=429,
                detail="Too many badge verification checks. Please wait a few minutes before retrying.",
            )
        hits.append(now_m)

        site = require_site_access(site_id, user, write=True)
        slug = str(site.get("public_share_slug") or "").strip()
        if not site.get("public_share_enabled") or not slug:
            raise HTTPException(
                status_code=400,
                detail="Enable Public Share Board (/live/<slug>) before verifying your badge on your site.",
            )
        domains = list(site.get("domains") or [])
        if not domains:
            raise HTTPException(status_code=400, detail="Site has no configured domain to verify.")

        slug_l = slug.lower()
        slug_enc_l = quote(slug, safe="").lower()
        last_checked = ""
        last_err = ""
        for raw_dom in domains[:2]:
            dom = str(raw_dom).strip().removeprefix("https://").removeprefix("http://").rstrip("/")
            if not dom:
                continue
            target_url = f"https://{dom}/"
            last_checked = target_url
            try:
                resp = safe_http_request(
                    "GET",
                    target_url,
                    headers={"User-Agent": "PrismUV-Badge-Verifier/1.0 (+https://prismuv.com)"},
                    timeout=8.0,
                    max_redirects=3,
                )
            except HTTPException:
                raise
            except Exception as exc:
                last_err = f"Could not reach {target_url}: {exc}"
                continue

            if int(resp.status_code) >= 400:
                last_err = f"{target_url} returned HTTP {resp.status_code}."
                continue
            lower = (resp.text or "").lower()
            matched = (
                f"prismuv.com/live/{slug_l}" in lower
                or f"prismuv.com/live/{slug_enc_l}" in lower
                or f"verified-badge.svg?slug={slug_l}" in lower
                or f"verified-badge.svg?slug={slug_enc_l}" in lower
            )
            if matched:
                updated = repo.mark_site_badge_verified(site_id, target_url)
                plan_key = str(user.get("plan") or "free").strip().lower()
                is_free = plan_key == "free"
                base_free = int(PLAN_LIMITS["free"]["monthly_events"])
                return {
                    "verified": True,
                    "checked_url": target_url,
                    "user_plan": plan_key,
                    "bonus_applied": is_free,
                    "bonus_monthly_events": FREE_BADGE_BONUS_EVENTS if is_free else 0,
                    "effective_free_monthly_events": base_free + FREE_BADGE_BONUS_EVENTS,
                    "site": _sanitize_site_for_user(updated or site, user),
                }
            last_err = f"Could not find link to prismuv.com/live/{slug} or verified-badge.svg on {target_url}."

        return {
            "verified": False,
            "checked_url": last_checked,
            "reason": last_err or "Could not verify badge on site homepage.",
        }

    @router.get("/sites/{site_id}/overview")
    def site_overview(
        site_id: str,
        period: str = Query(default="7d"),
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=False)
        return repo.get_site_overview(site_id, period=period)

    @router.get("/sites/{site_id}/telemetry-window")
    def site_telemetry_window(
        site_id: str,
        response: Response,
        days: int = Query(default=7, ge=1, le=90),
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        """Return site and page metrics for the last N completed UTC days."""
        require_site_access(site_id, user, write=False)
        response.headers["Cache-Control"] = "private, no-store"
        return repo.get_telemetry_window(site_id, days=days)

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

    @router.post("/sites/{site_id}/releases", status_code=201)
    def create_site_release(
        site_id: str,
        body: CreateReleaseRequest,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=True)
        _require_write_token(user)
        release = repo.record_release(
            site_id=site_id,
            release_tag=body.release_tag.strip(),
            note=body.note.strip() if body.note and body.note.strip() else None,
        )
        return {"release": release}

    @router.post("/sites/{site_id}/sync-autosite")
    def trigger_autosite_sync(
        site_id: str,
        days: int = Query(default=2, ge=1, le=30),
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=True)
        count = sync_telemetry_to_autosite_hub(repo, settings, days_back=days)
        return {"synced_rows": count, "days": days}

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
        return inspect_site_install(site_id, raw_url)

    @router.get("/sites/{site_id}/export.csv")
    def export_site_csv(
        site_id: str,
        period: str = Query(default="7d"),
        kind: Literal["pages", "sources", "crawlers", "errors"] = Query(default="pages"),
        dim: str = Query(default="source"),
        user: dict[str, Any] = Depends(require_user),
    ) -> Response:
        require_site_access(site_id, user, write=False)
        buf = io.StringIO()
        writer = csv.writer(buf)
        safe_dim = (dim or "source").strip()
        if kind == "pages":
            writer.writerow(["path", "clean_uv", "clean_pv", "raw_pv", "avg_duration_ms", "avg_scroll", "goal_conversions", "conversion_rate", "open_js_errors"])
            for p in repo.get_site_pages(site_id, period=period, limit=2000):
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
            col_name = "source" if safe_dim == "source" else re.sub(r"[^a-z0-9_]", "_", safe_dim.lower()) or "source"
            writer.writerow([col_name, "clean_uv", "clean_pv", "raw_pv", "conversions", "conversion_rate", "revenue_usd"])
            for row in repo.get_site_breakdown(site_id, period=period, dim=safe_dim, limit=2000):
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

        suffix = kind if kind != "sources" or safe_dim == "source" else f"sources-{re.sub(r'[^a-z0-9_-]', '', safe_dim.lower())}"
        filename = f"prismuv-{site_id}-{suffix}-{period}.csv"
        return Response(
            content=buf.getvalue(),
            media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )

    @router.get("/sites/{site_id}/ivt-evidence")
    def export_site_ivt_evidence(
        site_id: str,
        period: Literal["24h", "7d", "30d", "90d"] = Query(default="30d"),
        format: Literal["json", "md", "csv"] = Query(default="json"),
        user: dict[str, Any] = Depends(require_user),
    ) -> Any:
        site = require_site_access(site_id, user, write=False)
        pack = repo.get_site_ivt_evidence_pack(site_id, period=period)
        generated_at = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        site_meta = {
            "site_id": site_id,
            "name": site.get("name") or site_id,
            "domains": list(site.get("domains") or []),
            "adguard_mode": site.get("adguard_mode") or "shadow",
            "generated_at_utc": generated_at,
        }
        disclaimer = (
            "Self-audit & supporting diagnostic evidence generated from first-party telemetry (zero plaintext IPs). "
            "Use this packet to pinpoint abusive ASNs/paths and document pre-bid AdGuard mitigations during publisher reviews."
        )
        full_pack = {
            "site": site_meta,
            "disclaimer": disclaimer,
            **pack,
        }

        if format == "json":
            return Response(
                content=json.dumps(full_pack, indent=2),
                media_type="application/json; charset=utf-8",
                headers={
                    "Content-Disposition": f'attachment; filename="prismuv-{site_id}-ivt-evidence-{period}.json"'
                },
            )

        summary = pack["summary"]
        if format == "csv":
            def _safe_cell(val: Any) -> Any:
                s = str(val if val is not None else "")
                return ("'" + s) if s.startswith(("=", "+", "-", "@")) else val

            buf = io.StringIO()
            writer = csv.writer(buf)
            writer.writerow(["section", "key", "metric_1", "metric_2", "metric_3", "notes"])
            writer.writerow(["meta", site_id, period, site_meta["adguard_mode"], generated_at, ",".join(site_meta["domains"])])
            writer.writerow(["summary", "raw_pv", summary["raw_pv"], summary["clean_pv"], f"{summary['purity_pct']}% purity", f"bot_pv={summary['bot_pv']}, suspect_pv={summary['suspect_pv']}"])
            writer.writerow(["summary", "ivt_signals", summary["datacenter_pv"], summary["webdriver_pv"], summary["fake_crawler_pv"], f"honeypot={summary['honeypot_pv']}, cluster_blocked={summary['cluster_blocked_pv']}"])
            for row in pack["top_datacenter_asns"]:
                writer.writerow(["top_asn", _safe_cell(f"AS{row['asn']} {row['asn_org']}"), row["bot_hits"], row["hits"], row["avg_bot_score"], row["asn_type"]])
            for row in pack["burst_ip24_clusters"]:
                writer.writerow(["burst_ip24_hash", row["ip24_hash_prefix"], row["bot_hits"], row["hits"], row["unique_paths"], "blocklisted" if row["is_blocklisted"] else "observed"])
            for row in pack["top_targeted_paths"]:
                writer.writerow(["targeted_path", _safe_cell(row["path"]), row["bot_pv"], row["suspect_pv"], row["clean_pv"], f"{row['ivt_pct']}% IVT"])
            for row in pack["top_ivt_referrers"]:
                writer.writerow(["ivt_referrer", _safe_cell(row["ref_domain"]), row["bot_pv"], row["suspect_pv"], row["clean_pv"], ""])
            for row in pack["hourly_peaks"]:
                writer.writerow(["hourly_peak_utc", row["bucket_utc"], row["bot_pv"], row["suspect_pv"], row["clean_pv"], f"raw_pv={row['raw_pv']}"])
            for row in pack["protected_ad_crawlers"]:
                writer.writerow(["protected_ad_crawler", row["crawler_name"], row["hits"], row["ok_2xx_hits"], row["last_seen_at"], "Never suppressed by AdGuard"])
            return Response(
                content=buf.getvalue(),
                media_type="text/csv; charset=utf-8",
                headers={
                    "Content-Disposition": f'attachment; filename="prismuv-{site_id}-ivt-evidence-{period}.csv"'
                },
            )

        lines = [
            f"# PrismUV AdSense IVT Compliance & Anomaly Evidence Pack — {site_meta['name']}",
            "",
            f"- **Site ID**: `{site_id}`",
            f"- **Domains**: {', '.join(site_meta['domains']) or 'N/A'}",
            f"- **Active AdGuard Policy**: `{site_meta['adguard_mode']}`",
            f"- **Observation Window**: `{period}` ({pack['window']['start']} -> {pack['window']['end']})",
            f"- **Generated (UTC)**: `{generated_at}`",
            "",
            f"> {disclaimer}",
            "",
            "## 1. Executive Traffic Purity Summary",
            f"- Total Raw Pageviews: **{summary['raw_pv']}**",
            f"- Verified Clean Human Pageviews: **{summary['clean_pv']}** (**{summary['purity_pct']}%** Optical Purity)",
            f"- Confirmed Bot Hits Isolated: **{summary['bot_pv']}** | Suspect Proxy Hits: **{summary['suspect_pv']}** ({summary['ivt_share_pct']}% non-clean share)",
            f"- Technical Trigger Breakdown: WebDriver=`{summary['webdriver_pv']}`, Datacenter ASN=`{summary['datacenter_pv']}`, Spoofed AI Crawlers=`{summary['fake_crawler_pv']}`, Honeypot=`{summary['honeypot_pv']}`, Blocklisted /24=`{summary['cluster_blocked_pv']}`",
            "",
            "## 2. Top Non-Human & Datacenter ASNs",
            "| ASN | Organization | Type | Bot/Suspect Hits | Avg Score |",
            "|---|---|---|---|---|",
        ]
        if pack["top_datacenter_asns"]:
            for r in pack["top_datacenter_asns"]:
                lines.append(f"| AS{r['asn']} | {r['asn_org']} | {r['asn_type']} | {r['bot_hits']} | {r['avg_bot_score']} |")
        else:
            lines.append("| — | No flagged non-human ASN bursts recorded in window | — | 0 | 0 |")

        lines.extend([
            "",
            "## 3. High-Burst /24 Hash Clusters (Zero Plaintext IPs)",
            "| Anonymized /24 Prefix | Bot/Suspect Hits | Total Hits | Unique Paths | Cluster Action |",
            "|---|---|---|---|---|",
        ])
        if pack["burst_ip24_clusters"]:
            for r in pack["burst_ip24_clusters"]:
                lines.append(f"| `{r['ip24_hash_prefix']}` | {r['bot_hits']} | {r['hits']} | {r['unique_paths']} | {'blocklisted' if r['is_blocklisted'] else 'scored'} |")
        else:
            lines.append("| — | 0 | 0 | 0 | none |")

        lines.extend([
            "",
            "## 4. Top Targeted Landing Paths & Referrers",
            "| Path | Bot PV | Suspect PV | Clean Human PV | Non-Clean % |",
            "|---|---|---|---|---|",
        ])
        if pack["top_targeted_paths"]:
            for r in pack["top_targeted_paths"]:
                lines.append(f"| `{r['path']}` | {r['bot_pv']} | {r['suspect_pv']} | {r['clean_pv']} | {r['ivt_pct']}% |")
        else:
            lines.append("| `/` | 0 | 0 | 0 | 0% |")

        lines.extend([
            "",
            "## 5. Peak Hourly Anomaly Windows (UTC)",
            "| Hour (UTC) | Bot PV | Suspect PV | Clean PV | Raw PV |",
            "|---|---|---|---|---|",
        ])
        if pack["hourly_peaks"]:
            for r in pack["hourly_peaks"]:
                lines.append(f"| `{r['bucket_utc']}` | {r['bot_pv']} | {r['suspect_pv']} | {r['clean_pv']} | {r['raw_pv']} |")
        else:
            lines.append("| — | 0 | 0 | 0 | 0 |")

        lines.extend([
            "",
            "## 6. Verified Google AdSense Crawler Preservation Log",
            "Verified `Mediapartners-Google` and `AdsBot-Google` requests (authenticated against official Google IP CIDRs / AS15169) are never suppressed by AdGuard:",
            "| Crawler | Edge Hits | HTTP 2xx/3xx | Last Seen (UTC) |",
            "|---|---|---|---|",
        ])
        if pack["protected_ad_crawlers"]:
            for r in pack["protected_ad_crawlers"]:
                lines.append(f"| `{r['crawler_name']}` | {r['hits']} | {r['ok_2xx_hits']} | `{r['last_seen_at']}` |")
        else:
            lines.append("| `Mediapartners-Google` | 0 recorded on `/t/edge` in window | 0 | — |")

        return Response(
            content="\n".join(lines) + "\n",
            media_type="text/markdown; charset=utf-8",
            headers={
                "Content-Disposition": f'attachment; filename="prismuv-{site_id}-ivt-evidence-{period}.md"'
            },
        )

    # ---------------- Phase 2: GEO Citability Audit & Keyword Monitor ----------------

    def _site_default_url(site: dict[str, Any], path: str = "/") -> str:
        domains = site.get("domains") or []
        if not domains:
            raise HTTPException(status_code=400, detail="Site has no configured domain")
        raw_host = str(domains[0]).strip().removeprefix("https://").removeprefix("http://").split("/")[0]
        norm_path = path if path.startswith("/") else f"/{path}"
        return f"https://{raw_host}{norm_path}"

    @router.get("/sites/{site_id}/geo/audits")
    def list_site_geo_audits(
        site_id: str,
        limit: int = Query(default=15, ge=1, le=50),
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=False)
        return {"site_id": site_id, "audits": repo.list_geo_audits(site_id, limit=limit)}

    @router.get("/sites/{site_id}/geo/trend")
    def get_site_geo_trend(
        site_id: str,
        days: int = Query(default=90, ge=7, le=180),
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=False)
        return repo.get_geo_score_trend(site_id, days=days)

    @router.post("/sites/{site_id}/geo/audit")
    def run_site_geo_audit(
        site_id: str,
        body: GeoAuditRequest | None = Body(default=None),
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        site = require_site_access(site_id, user, write=True)
        _require_write_token(user)
        check_quota_or_402(
            user,
            settings,
            resource="geo_audits",
            current_count=repo.count_user_geo_audits_today(user["id"]),
        )
        raw_url = (body.url if body and body.url else "").strip()
        if not raw_url:
            raw_url = _site_default_url(site, "/")
        elif not raw_url.startswith(("http://", "https://")):
            raw_url = f"https://{raw_url}"
        target_url = validate_public_http_url(raw_url)
        target_path = urlparse(target_url).path or "/"
        telemetry = repo.get_site_geo_telemetry(site_id, target_path)
        try:
            audit = run_live_geo_audit(target_url, telemetry=telemetry)
        except HTTPException:
            raise
        except Exception as exc:
            raise HTTPException(status_code=502, detail=f"Could not fetch target page: {exc}") from exc
        saved = repo.save_geo_audit(site_id, audit)
        return {"audit": saved}

    @router.get("/sites/{site_id}/geo/sitemap-audits")
    def list_site_sitemap_geo_audits(
        site_id: str,
        limit: int = Query(default=10, ge=1, le=20),
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=False)
        return {"site_id": site_id, "runs": repo.list_sitemap_geo_runs(site_id, limit=limit)}

    @router.post("/sites/{site_id}/geo/audit-sitemap")
    def run_site_sitemap_geo_audit(
        site_id: str,
        body: SitemapGeoAuditRequest | None = Body(default=None),
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        site = require_site_access(site_id, user, write=True)
        _require_write_token(user)
        check_quota_or_402(
            user,
            settings,
            resource="geo_audits",
            current_count=repo.count_user_geo_audits_today(user["id"]),
        )
        sm_url = (body.sitemap_url if body and body.sitemap_url else None)
        max_pg = body.max_pages if body else 20
        try:
            result = run_sitemap_batch_geo_audit(
                site.get("domains") or [],
                sitemap_url=sm_url,
                max_pages=max_pg,
            )
        except HTTPException:
            raise
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        except Exception as exc:
            raise HTTPException(status_code=502, detail=f"Could not audit sitemap: {exc}") from exc
        saved = repo.save_sitemap_geo_run(site_id, result)
        return {"run": saved}

    @router.post("/sites/{site_id}/indexnow/submit")
    def submit_site_indexnow(
        site_id: str,
        body: IndexNowSubmitRequest | None = Body(default=None),
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        site = require_site_access(site_id, user, write=True)
        _require_write_token(user)

        origin_url = validate_public_http_url(_site_default_url(site, "/"), resolve_dns=True)
        parsed_origin = urlparse(origin_url)
        host = parsed_origin.netloc
        origin = f"{parsed_origin.scheme}://{host}"
        host_bare = (parsed_origin.hostname or "").lower().removeprefix("www.")

        eff_key = ((body.key if body else "") or settings.indexnow_key).strip()
        if not eff_key:
            raise HTTPException(
                status_code=400,
                detail="IndexNow key is missing. Set INDEXNOW_KEY in server env or pass key in request.",
            )
        eff_key_loc = ((body.key_location if body else "") or "").strip() or f"{origin}/indexnow-key.txt"

        url_list: list[str] = []
        raw_urls = [u.strip() for u in (body.urls if body else []) if u and u.strip()]
        if raw_urls:
            for candidate in raw_urls[:100]:
                u_valid = validate_public_http_url(candidate, resolve_dns=True)
                u_host = (urlparse(u_valid).hostname or "").lower().removeprefix("www.")
                if u_host == host_bare and u_valid not in url_list:
                    url_list.append(u_valid)
        else:
            try:
                sm_resp = safe_http_request(
                    "GET",
                    f"{origin}/sitemap.xml",
                    headers={"User-Agent": "PrismUV-IndexNow/1.0"},
                    timeout=8.0,
                )
                if sm_resp.status_code == 200:
                    parsed_sm = parse_sitemap_xml(sm_resp.text)
                    for loc in parsed_sm.get("locs") or []:
                        loc_host = (urlparse(loc).hostname or "").lower().removeprefix("www.")
                        if loc_host == host_bare and loc not in url_list:
                            url_list.append(loc)
                        if len(url_list) >= 100:
                            break
            except Exception:
                pass
        if not url_list:
            url_list = [f"{origin}/"]

        try:
            res = httpx.post(
                "https://api.indexnow.org/indexnow",
                json={
                    "host": host,
                    "key": eff_key,
                    "keyLocation": eff_key_loc,
                    "urlList": url_list,
                },
                headers={"Content-Type": "application/json; charset=utf-8"},
                timeout=12.0,
            )
        except Exception as exc:
            raise HTTPException(status_code=502, detail=f"IndexNow request failed: {exc}") from exc

        return {
            "host": host,
            "key_location": eff_key_loc,
            "submitted": len(url_list),
            "status_code": int(res.status_code),
            "accepted": res.status_code in (200, 202),
            "urls": url_list,
        }

    @router.get("/sites/{site_id}/keywords")
    def list_site_keywords(
        site_id: str,
        period: str = Query(default="30d"),
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=False)
        return {"site_id": site_id, "period": period, "keywords": repo.list_site_keywords(site_id, period=period)}

    @router.post("/sites/{site_id}/keywords", status_code=201)
    def add_site_keywords(
        site_id: str,
        body: CreateKeywordsRequest,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=True)
        _require_write_token(user)
        raw_items: list[dict[str, Any]] = [item.model_dump() for item in body.items]
        if body.keyword and body.keyword.strip():
            raw_items.append({
                "keyword": body.keyword.strip(),
                "target_path": body.target_path,
                "intent": body.intent,
                "target_country": body.target_country,
                "search_volume": body.search_volume,
            })
        if not raw_items:
            raise HTTPException(status_code=400, detail="Provide keyword or items list")
        check_quota_or_402(
            user,
            settings,
            resource="keywords",
            current_count=repo.count_site_keywords(site_id),
            adding=len(raw_items),
        )
        created = repo.upsert_site_keywords(site_id, raw_items)
        return {"keywords": created}

    @router.delete("/sites/{site_id}/keywords/{keyword_id}")
    def remove_site_keyword(
        site_id: str,
        keyword_id: str,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=True)
        _require_write_token(user)
        if not repo.delete_site_keyword(site_id, keyword_id):
            raise HTTPException(status_code=404, detail="Keyword not found")
        return {"deleted": True}

    @router.post("/sites/{site_id}/keywords/check")
    def check_site_keywords(
        site_id: str,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        site = require_site_access(site_id, user, write=True)
        _require_write_token(user)
        kw_rows = repo.list_site_keywords(site_id, period="30d")
        if not kw_rows:
            return {"checked": 0, "keywords": []}

        parsed_cache: dict[str, dict[str, Any] | None] = {}
        unique_paths: list[str] = []
        for row in kw_rows:
            p = row["target_path"] or "/"
            if p not in unique_paths:
                unique_paths.append(p)
            if len(unique_paths) >= 20:
                break

        for p in unique_paths:
            try:
                url = validate_public_http_url(_site_default_url(site, p))
                resp = safe_http_request(
                    "GET",
                    url,
                    headers={"User-Agent": "PrismUV-GEO-Auditor/2.0 (+https://prismuv.com)"},
                    timeout=6.0,
                )
                parsed_cache[p] = parse_html_for_geo(resp.text) if resp.status_code < 400 else None
            except HTTPException:
                raise
            except Exception:
                parsed_cache[p] = None

        checked = 0
        for row in kw_rows:
            p = row["target_path"] or "/"
            parsed = parsed_cache.get(p)
            if not parsed:
                continue
            ev = evaluate_keyword_on_page(row["keyword"], parsed)
            repo.save_keyword_snapshot(
                row["id"],
                site_id,
                match_score=ev["match_score"],
                signals=ev,
                metrics=row,
            )
            checked += 1

        return {"checked": checked, "keywords": repo.list_site_keywords(site_id, period="30d")}

    @router.post("/sites/{site_id}/keywords/discover")
    def discover_site_keywords(
        site_id: str,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        site = require_site_access(site_id, user, write=False)
        candidate_paths = ["/"]
        try:
            for pg in repo.get_site_pages(site_id, period="30d", limit=3):
                p = pg.get("path") or "/"
                if p not in candidate_paths:
                    candidate_paths.append(p)
        except Exception:
            pass

        existing = {row["keyword"].lower() for row in repo.list_site_keywords(site_id, period="30d")}
        seen: set[str] = set(existing)
        suggestions: list[dict[str, str]] = []

        for p in candidate_paths[:4]:
            try:
                url = validate_public_http_url(_site_default_url(site, p))
                resp = safe_http_request(
                    "GET",
                    url,
                    headers={"User-Agent": "PrismUV-GEO-Auditor/2.0 (+https://prismuv.com)"},
                    timeout=6.0,
                )
                if resp.status_code >= 400:
                    continue
                parsed = parse_html_for_geo(resp.text)
                for cand in extract_candidate_keywords(parsed, path=p):
                    key = cand["keyword"].lower()
                    if key not in seen:
                        seen.add(key)
                        suggestions.append(cand)
            except HTTPException:
                raise
            except Exception:
                continue
        return {"site_id": site_id, "suggestions": suggestions[:20]}

    # ---------------- Webhooks ----------------

    @router.get("/webhooks")
    def list_webhooks(user: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
        _require_account_scope(user, write=False)
        return {"webhooks": repo.list_webhooks(user["id"])}

    @router.post("/webhooks", status_code=201)
    def create_webhook(
        body: CreateWebhookRequest,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        _require_account_scope(user, write=True)
        check_quota_or_402(
            user,
            settings,
            resource="webhooks",
            current_count=len(repo.list_webhooks(user["id"])),
        )
        if body.site_id:
            require_site_access(body.site_id, user, write=True)
        clean_url = validate_public_http_url(body.url)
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
        _require_account_scope(user, write=True)
        updated = repo.update_webhook(user["id"], webhook_id, body.enabled)
        if not updated:
            raise HTTPException(status_code=404, detail="Webhook not found")
        return {"webhook": updated}

    @router.delete("/webhooks/{webhook_id}")
    def delete_webhook(
        webhook_id: str,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        _require_account_scope(user, write=True)
        if not repo.delete_webhook(user["id"], webhook_id):
            raise HTTPException(status_code=404, detail="Webhook not found")
        return {"deleted": True}

    @router.post("/webhooks/{webhook_id}/test")
    def test_webhook(
        webhook_id: str,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        _require_account_scope(user, write=True)
        hook = repo.get_webhook(user["id"], webhook_id)
        if not hook:
            raise HTTPException(status_code=404, detail="Webhook not found")
        return send_single_webhook(
            repo,
            hook,
            event_type="webhook_test",
            message=f"Test ping from PrismUV webhook '{hook['name']}'",
            site_id=hook.get("site_id"),
            raise_on_unsafe_url=True,
        )

    # ---------------- Scoped API Tokens ----------------

    @router.get("/tokens")
    def list_tokens(user: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
        _require_account_scope(user, write=False)
        return {"tokens": repo.list_api_tokens(user["id"])}

    @router.post("/tokens", status_code=201)
    def create_token(
        body: CreateTokenRequest,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        _require_account_scope(user, write=True)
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
        _require_account_scope(user, write=True)
        ok = repo.revoke_api_token(user["id"], token_id)
        if not ok:
            raise HTTPException(status_code=404, detail="Token not found")
        return {"revoked": True}

    # ---------------- Account Preferences, Weekly ROI Digest & External Activation Funnel ----------------

    @router.patch("/account/preferences")
    def update_account_preferences(
        body: AccountPreferencesRequest,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        _require_account_scope(user, write=True)
        updated = repo.set_user_weekly_digest(user["id"], body.weekly_digest_enabled)
        return {
            "weekly_digest_enabled": bool(
                (updated or {}).get("weekly_digest_enabled", body.weekly_digest_enabled)
            )
        }

    @router.get("/digest/weekly/preview")
    def preview_weekly_digest(
        period: Literal["24h", "7d", "30d"] = Query(default="7d"),
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        _require_account_scope(user, write=False)
        digest = repo.get_weekly_roi_digest_for_user(user["id"], period=period)
        subject, _html_body, text_body = render_weekly_roi_digest_email(
            user_name=str(user.get("name") or ""),
            digest=digest,
            app_base_url=settings.public_base_url,
        )
        webhook_message = format_weekly_roi_webhook_message(digest, settings.public_base_url)
        return {
            "weekly_digest_enabled": bool(user.get("weekly_digest_enabled", True)),
            "email_enabled": settings.email_enabled,
            "email_provider": settings.email_provider,
            "recipient": user.get("email"),
            "subject": subject,
            "text_preview": text_body,
            "webhook_message": webhook_message,
            "digest": digest,
        }

    @router.post("/digest/weekly/send-test")
    def send_test_weekly_digest(
        body: SendTestDigestRequest = Body(default_factory=SendTestDigestRequest),
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        _require_account_scope(user, write=True)
        digest = repo.get_weekly_roi_digest_for_user(user["id"], period=body.period)
        subject, html_body, text_body = render_weekly_roi_digest_email(
            user_name=str(user.get("name") or ""),
            digest=digest,
            app_base_url=settings.public_base_url,
        )
        webhook_message = format_weekly_roi_webhook_message(digest, settings.public_base_url)

        email_result: dict[str, Any] | None = None
        if body.channel in ("email", "both"):
            if settings.email_enabled:
                email_result = send_email(
                    settings,
                    to_email=str(user.get("email") or ""),
                    subject=subject,
                    html_body=html_body,
                    text_body=text_body,
                )
            else:
                email_result = {
                    "sent": False,
                    "provider": "none",
                    "error": "email_not_configured",
                }

        webhook_result: dict[str, Any] | None = None
        if body.channel in ("webhook", "both"):
            hooks = [h for h in repo.list_webhooks(user["id"]) if h.get("enabled")]
            top_site_id = str((digest.get("sites") or [{}])[0].get("site_id") or "portfolio")
            delivered = 0
            attempted = 0
            last_err = ""
            for hook in hooks:
                attempted += 1
                res = send_single_webhook(
                    repo,
                    hook,
                    event_type="weekly_digest",
                    message=webhook_message,
                    site_id=str(hook.get("site_id") or top_site_id),
                    extra={"totals": digest.get("totals"), "period": body.period},
                    raise_on_unsafe_url=False,
                )
                if res.get("delivered"):
                    delivered += 1
                elif res.get("error"):
                    last_err = str(res["error"])
            webhook_result = {
                "attempted": attempted,
                "delivered": delivered,
                "error": last_err,
            }

        return {
            "ok": True,
            "email": email_result,
            "webhooks": webhook_result,
            "digest": digest,
        }

    @router.get("/admin/activation-funnel")
    def admin_activation_funnel(
        days: int = Query(default=30, ge=1, le=365),
        include_internal: bool = Query(default=False),
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        _require_account_scope(user, write=False)
        if user.get("role") != "admin":
            raise HTTPException(status_code=403, detail="Admin access required")
        return repo.get_external_activation_funnel(days=days, include_internal=include_internal)

    return router
