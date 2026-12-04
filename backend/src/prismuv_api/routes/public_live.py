from __future__ import annotations

from collections import OrderedDict, deque
import time
from typing import Any
from urllib.parse import urlparse

from fastapi import APIRouter, HTTPException, Query, Request
import httpx
from pydantic import BaseModel, Field

from prismuv_api.db import PrismRepository
from prismuv_api.demo_data import build_public_demo_payload
from prismuv_api.geo_audit import run_live_geo_audit
from prismuv_api.security import validate_public_http_url

_PUBLIC_AUDIT_WINDOW_SECONDS = 600.0
_PUBLIC_AUDIT_MAX_PER_IP = 10
_PUBLIC_AUDIT_CACHE_TTL = 300.0
_PUBLIC_AUDIT_CACHE_MAX = 200

_PUBLIC_AUDIT_HITS: dict[str, deque[float]] = {}
_PUBLIC_AUDIT_CACHE: OrderedDict[str, tuple[float, dict[str, Any]]] = OrderedDict()


def reset_public_audit_state() -> None:
    _PUBLIC_AUDIT_HITS.clear()
    _PUBLIC_AUDIT_CACHE.clear()


class PublicGeoAuditRequest(BaseModel):
    url: str = Field(min_length=3, max_length=300)


def _client_ip_from_request(request: Request) -> str:
    raw = (
        request.headers.get("cf-connecting-ip")
        or (request.headers.get("x-forwarded-for") or "").split(",")[0].strip()
        or (request.client.host if request.client else "")
    )
    return (raw or "unknown")[:128]


def _enforce_public_audit_rate_limit(ip: str, now: float) -> None:
    bucket = _PUBLIC_AUDIT_HITS.get(ip)
    if bucket is None:
        bucket = deque()
        _PUBLIC_AUDIT_HITS[ip] = bucket
    cutoff = now - _PUBLIC_AUDIT_WINDOW_SECONDS
    while bucket and bucket[0] < cutoff:
        bucket.popleft()
    if len(bucket) >= _PUBLIC_AUDIT_MAX_PER_IP:
        raise HTTPException(
            status_code=429,
            detail="Public GEO audit limit reached (10 checks per 10 minutes). Sign up free for batch sitemap audits.",
        )
    bucket.append(now)


def _normalize_public_url(raw_url: str) -> str:
    candidate = raw_url.strip()
    if not candidate:
        raise HTTPException(status_code=400, detail="Target URL is required")
    if "://" not in candidate:
        candidate = f"https://{candidate}"
    validated = validate_public_http_url(candidate, resolve_dns=True)
    parsed = urlparse(validated)
    norm_path = parsed.path or "/"
    normalized = f"{parsed.scheme.lower()}://{parsed.netloc.lower()}{norm_path}"
    if parsed.query:
        normalized = f"{normalized}?{parsed.query}"
    return normalized


def _build_llms_txt_draft(audit: dict[str, Any]) -> str:
    parsed_url = urlparse(audit.get("url") or "")
    origin = f"{parsed_url.scheme}://{parsed_url.netloc}" if parsed_url.netloc else ""
    host = parsed_url.netloc or "example.com"
    parsed_html = audit.get("parsed_html") or {}
    h1s = parsed_html.get("h1s") or []
    title = (audit.get("title") or "").strip() or (h1s[0] if h1s else host)
    meta_desc = (audit.get("meta_description") or "").strip() or (
        h1s[0] if h1s else f"Official product documentation and resources for {host}."
    )
    page_path = audit.get("path") or "/"
    page_url = f"{origin}{page_path}" if origin else page_path

    lines = [
        f"# {title}",
        "",
        f"> {meta_desc}",
        "",
        "## Primary Pages & Machine-Readable Endpoints",
        f"- [Home / Audited Page]({page_url})",
    ]
    if origin:
        lines.extend([
            f"- [XML Sitemap]({origin}/sitemap.xml)",
            f"- [Crawler Policy (robots.txt)]({origin}/robots.txt)",
        ])
    lines.extend([
        "",
        "## Technical Verification Notes",
        "- Replace or expand bullet links above with documentation, comparison, and pricing URLs.",
        "- Expose plain Markdown or SSR HTML content without blocking OAI-SearchBot, ClaudeBot, or PerplexityBot.",
    ])
    return "\n".join(lines) + "\n"


def _format_public_audit_payload(audit: dict[str, Any], *, cached: bool) -> dict[str, Any]:
    access_score = int(audit.get("access_score") or 0)
    schema_score = int(audit.get("schema_score") or 0)
    citability_score = int(audit.get("citability_score") or 0)
    signal_score = int(audit.get("signal_score") or 0)
    readiness_score = round(((access_score + schema_score + citability_score) / 75.0) * 100)

    public_checks = [
        c for c in (audit.get("checks") or []) if c.get("id") != "observed_ai_signal"
    ]
    raw_recs = audit.get("recommendations") or []
    public_recs = [
        r for r in raw_recs if "Grow AI crawl frequency" not in str(r.get("title") or "")
    ]

    metrics = audit.get("metrics") or {}
    return {
        "url": audit.get("url"),
        "path": audit.get("path"),
        "http_status": audit.get("http_status"),
        "cached": cached,
        "telemetry_locked": True,
        "readiness_score": readiness_score,
        "overall_score": int(audit.get("overall_score") or 0),
        "access_score": access_score,
        "schema_score": schema_score,
        "citability_score": citability_score,
        "signal_score": signal_score,
        "title": audit.get("title") or "",
        "meta_description": audit.get("meta_description") or "",
        "word_count": int(audit.get("word_count") or 0),
        "schema_types": audit.get("schema_types") or [],
        "bot_access": audit.get("bot_access") or {},
        "checks": public_checks,
        "recommendations": public_recs,
        "metrics": {
            "robots_status": metrics.get("robots_status"),
            "llms_status": metrics.get("llms_status"),
            "llms_chars": metrics.get("llms_chars"),
            "sitemap_status": metrics.get("sitemap_status"),
            "h1_count": metrics.get("h1_count"),
            "h2_count": metrics.get("h2_count"),
            "tables": metrics.get("tables"),
            "lists": metrics.get("lists"),
        },
        "llms_txt_draft": _build_llms_txt_draft(audit),
    }


def create_public_live_router(repo: PrismRepository) -> APIRouter:
    router = APIRouter(prefix="/v1/public", tags=["public"])

    @router.get("/demo")
    def public_demo() -> dict[str, Any]:
        return build_public_demo_payload()

    @router.post("/geo-audit")
    def public_geo_audit(body: PublicGeoAuditRequest, request: Request) -> dict[str, Any]:
        now = time.monotonic()
        client_ip = _client_ip_from_request(request)
        _enforce_public_audit_rate_limit(client_ip, now)

        normalized_url = _normalize_public_url(body.url)

        cached_entry = _PUBLIC_AUDIT_CACHE.get(normalized_url)
        if cached_entry is not None:
            ts, cached_payload = cached_entry
            if (now - ts) < _PUBLIC_AUDIT_CACHE_TTL:
                _PUBLIC_AUDIT_CACHE.move_to_end(normalized_url)
                return {**cached_payload, "cached": True}
            _PUBLIC_AUDIT_CACHE.pop(normalized_url, None)

        try:
            raw_audit = run_live_geo_audit(normalized_url, telemetry=None)
        except HTTPException:
            raise
        except (httpx.HTTPError, OSError) as exc:
            raise HTTPException(status_code=502, detail=f"Could not reach target URL: {exc}") from exc
        except Exception as exc:
            raise HTTPException(status_code=502, detail=f"GEO audit fetch failed: {exc}") from exc

        payload = _format_public_audit_payload(raw_audit, cached=False)
        _PUBLIC_AUDIT_CACHE[normalized_url] = (now, payload)
        _PUBLIC_AUDIT_CACHE.move_to_end(normalized_url)
        while len(_PUBLIC_AUDIT_CACHE) > _PUBLIC_AUDIT_CACHE_MAX:
            _PUBLIC_AUDIT_CACHE.popitem(last=False)

        return payload

    @router.get("/live/{share_slug}")
    def public_live_board(share_slug: str, period: str = Query(default="7d")) -> dict[str, Any]:
        site = repo.get_site_by_share_slug(share_slug)
        if not site:
            raise HTTPException(status_code=404, detail="Public board not found or disabled")
        site_id = site["site_id"]
        overview = repo.get_site_overview(site_id, period=period)
        timeseries = repo.get_site_timeseries(site_id, period=period)
        pages = repo.get_site_pages(site_id, period=period, limit=10)
        countries = repo.get_site_breakdown(site_id, period=period, dim="country", limit=10)
        sources = repo.get_site_breakdown(site_id, period=period, dim="channel", limit=8)
        crawlers = repo.get_site_crawlers(site_id, period=period)
        return {
            "site": site,
            "overview": overview,
            "timeseries": timeseries,
            "top_pages": pages,
            "top_countries": countries,
            "top_channels": sources,
            "ai_crawlers": crawlers.get("edge_crawlers", [])[:6],
        }

    return router
