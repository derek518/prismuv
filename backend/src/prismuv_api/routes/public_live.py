from __future__ import annotations

from collections import OrderedDict, deque
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from html.parser import HTMLParser
import re
import secrets
import time
from typing import Any, Literal
from urllib.parse import urljoin, urlparse

from fastapi import APIRouter, HTTPException, Query, Request
from fastapi.responses import JSONResponse, Response
import httpx
from pydantic import BaseModel, Field

from prismuv_api.adsense_checker import inspect_adsense_ivt_readiness
from prismuv_api.db import PrismRepository
from prismuv_api.demo_data import build_public_demo_payload
from prismuv_api.geo_audit import (
    inspect_page_schemas,
    parse_html_for_geo,
    parse_robots_txt,
    parse_sitemap_xml,
    run_live_geo_audit,
)
from prismuv_api.security import safe_http_request, validate_public_http_url

_PUBLIC_AUDIT_WINDOW_SECONDS = 600.0
_PUBLIC_AUDIT_MAX_PER_IP = 10
_PUBLIC_TOOLS_MAX_PER_IP = 20
_PUBLIC_AUDIT_CACHE_TTL = 300.0
_PUBLIC_BADGE_CACHE_TTL = 3600.0
_PUBLIC_AUDIT_CACHE_MAX = 200
_PUBLIC_REPORT_TOKEN_RE = re.compile(r"^[A-Za-z0-9_-]{16,43}$")
_PUBLIC_REPORT_BASE_URL = "https://prismuv.com/geo-audit/r"

_PUBLIC_AUDIT_HITS: dict[str, deque[float]] = {}
_PUBLIC_TOOLS_HITS: dict[str, deque[float]] = {}
_PUBLIC_AUDIT_CACHE: OrderedDict[str, tuple[float, dict[str, Any]]] = OrderedDict()
_PUBLIC_ADSENSE_CACHE: OrderedDict[str, tuple[float, dict[str, Any]]] = OrderedDict()
_PUBLIC_VERIFIED_BADGE_CACHE: OrderedDict[tuple[str, str], tuple[float, str]] = OrderedDict()

_NON_HTML_SUFFIXES = (
    ".xml", ".txt", ".md", ".json", ".png", ".jpg", ".jpeg",
    ".webp", ".gif", ".svg", ".ico", ".pdf", ".zip", ".css", ".js",
)

_ROBOTS_BOT_CATALOG: list[dict[str, str]] = [
    {"bot": "OAI-SearchBot", "operator": "OpenAI", "group": "ai_search", "impact": "ChatGPT Search live retrieval & citations"},
    {"bot": "ChatGPT-User", "operator": "OpenAI", "group": "ai_search", "impact": "On-demand ChatGPT browsing fetches"},
    {"bot": "ClaudeBot", "operator": "Anthropic", "group": "ai_search", "impact": "Claude web search & citation indexing"},
    {"bot": "Claude-SearchBot", "operator": "Anthropic", "group": "ai_search", "impact": "Claude Search dedicated index crawler"},
    {"bot": "PerplexityBot", "operator": "Perplexity", "group": "ai_search", "impact": "Perplexity real-time answer citations"},
    {"bot": "Googlebot", "operator": "Google", "group": "ai_search", "impact": "Google Search & Google AI Overviews"},
    {"bot": "Bingbot", "operator": "Microsoft", "group": "ai_search", "impact": "Bing index (also feeds ChatGPT Search)"},
    {"bot": "GPTBot", "operator": "OpenAI", "group": "ai_training", "impact": "OpenAI foundation model pre-training corpus"},
    {"bot": "Google-Extended", "operator": "Google", "group": "ai_training", "impact": "Gemini model training & Vertex grounding control"},
    {"bot": "CCBot", "operator": "Common Crawl", "group": "ai_training", "impact": "Open-web pre-training archive crawler"},
    {"bot": "Bytespider", "operator": "ByteDance", "group": "ai_training", "impact": "ByteDance model training & scraping crawler"},
    {"bot": "anthropic-ai", "operator": "Anthropic", "group": "ai_training", "impact": "Legacy Anthropic training user-agent"},
]


def reset_public_audit_state() -> None:
    _PUBLIC_AUDIT_HITS.clear()
    _PUBLIC_TOOLS_HITS.clear()
    _PUBLIC_AUDIT_CACHE.clear()
    _PUBLIC_ADSENSE_CACHE.clear()
    _PUBLIC_VERIFIED_BADGE_CACHE.clear()


class PublicGeoAuditRequest(BaseModel):
    url: str = Field(min_length=3, max_length=300)


class PublicLlmsGenerateRequest(BaseModel):
    url: str = Field(min_length=3, max_length=300)
    max_pages: int = Field(default=15, ge=1, le=20)


class PublicRobotsCheckRequest(BaseModel):
    url: str = Field(min_length=3, max_length=300)


class PublicSchemaCheckRequest(BaseModel):
    url: str = Field(min_length=3, max_length=300)


class PublicOgCheckRequest(BaseModel):
    url: str = Field(min_length=3, max_length=300)


class PublicAdsenseCheckRequest(BaseModel):
    url: str = Field(min_length=3, max_length=300)


class _OgHtmlParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self._in_title = False
        self.title_parts: list[str] = []
        self.description = ""
        self.canonical = ""
        self.og: dict[str, str] = {}
        self.twitter: dict[str, str] = {}

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        lower_tag = tag.lower()
        attr_map = {k.lower(): (v or "") for k, v in attrs if k}
        if lower_tag == "title":
            self._in_title = True
            return
        if lower_tag == "link":
            rel = attr_map.get("rel", "").lower().split()
            href = attr_map.get("href", "").strip()
            if "canonical" in rel and href and not self.canonical:
                self.canonical = href
            return
        if lower_tag == "meta":
            prop = attr_map.get("property", "").strip().lower()
            name = attr_map.get("name", "").strip().lower()
            content = attr_map.get("content", "").strip()
            if not content:
                return
            if name == "description" and not self.description:
                self.description = content
            if prop.startswith("og:"):
                self.og.setdefault(prop[3:], content)
            elif name.startswith("og:"):
                self.og.setdefault(name[3:], content)
            if name.startswith("twitter:"):
                self.twitter.setdefault(name[8:], content)
            elif prop.startswith("twitter:"):
                self.twitter.setdefault(prop[8:], content)

    def handle_endtag(self, tag: str) -> None:
        if tag.lower() == "title":
            self._in_title = False

    def handle_data(self, data: str) -> None:
        if self._in_title and data:
            self.title_parts.append(data)


def _inspect_og_metadata(html: str, final_url: str, *, requested_url: str, status_code: int) -> dict[str, Any]:
    parser = _OgHtmlParser()
    parser.feed(html[:512_000])
    parser.close()

    doc_title = " ".join("".join(parser.title_parts).split())
    canonical = urljoin(final_url, parser.canonical) if parser.canonical else ""
    og = dict(parser.og)
    twitter = dict(parser.twitter)
    if og.get("image"):
        og["image"] = urljoin(final_url, og["image"])
    if og.get("url"):
        og["url"] = urljoin(final_url, og["url"])
    if twitter.get("image"):
        twitter["image"] = urljoin(final_url, twitter["image"])

    resolved_title = og.get("title") or twitter.get("title") or doc_title
    resolved_desc = og.get("description") or twitter.get("description") or parser.description
    resolved_image = og.get("image") or twitter.get("image") or ""
    resolved_card = twitter.get("card") or ("summary_large_image" if resolved_image else "summary")
    domain = urlparse(final_url).netloc

    checks: list[dict[str, str]] = []
    score = 0

    og_title = og.get("title") or ""
    if og_title and 15 <= len(og_title) <= 70:
        score += 20
        checks.append({"id": "og_title", "status": "pass", "label": "og:title length optimal", "detail": f"{len(og_title)} chars (15–70 target)"})
    elif og_title:
        score += 10
        checks.append({"id": "og_title", "status": "warn", "label": "og:title length needs tuning", "detail": f"{len(og_title)} chars (recommended 15–70 chars for LinkedIn/X)"})
    else:
        checks.append({"id": "og_title", "status": "fail", "label": "Missing og:title", "detail": "Add <meta property=\"og:title\" content=\"...\" /> so social cards do not guess the title."})

    og_desc = og.get("description") or ""
    if og_desc and 50 <= len(og_desc) <= 200:
        score += 20
        checks.append({"id": "og_description", "status": "pass", "label": "og:description length optimal", "detail": f"{len(og_desc)} chars (50–200 target)"})
    elif og_desc:
        score += 10
        checks.append({"id": "og_description", "status": "warn", "label": "og:description length needs tuning", "detail": f"{len(og_desc)} chars (recommended 50–200 chars)"})
    else:
        checks.append({"id": "og_description", "status": "fail", "label": "Missing og:description", "detail": "Add <meta property=\"og:description\" content=\"...\" />."})

    og_img = og.get("image") or ""
    if og_img.startswith(("https://", "http://")):
        score += 25
        checks.append({"id": "og_image", "status": "pass", "label": "og:image resolved to absolute URL", "detail": og_img[:120]})
    else:
        checks.append({"id": "og_image", "status": "fail", "label": "Missing og:image", "detail": "Add a 1200x630 PNG/JPG og:image URL for rich X, LinkedIn, and Slack previews."})

    tw_card = twitter.get("card") or ""
    if tw_card in {"summary_large_image", "summary", "app", "player"}:
        score += 15
        checks.append({"id": "twitter_card", "status": "pass", "label": "twitter:card configured", "detail": tw_card})
    else:
        score += 5 if tw_card else 0
        checks.append({"id": "twitter_card", "status": "warn", "label": "Missing twitter:card meta tag", "detail": "Add <meta name=\"twitter:card\" content=\"summary_large_image\" />."})

    if og.get("url") or canonical:
        score += 10
        checks.append({"id": "canonical_og_url", "status": "pass", "label": "Canonical / og:url present", "detail": og.get("url") or canonical})
    else:
        checks.append({"id": "canonical_og_url", "status": "warn", "label": "Missing canonical & og:url", "detail": "Set matching <link rel=\"canonical\"> and og:url."})

    if resolved_image and ((og.get("image:width") and og.get("image:height")) or og.get("image:alt")):
        score += 10
        checks.append({"id": "image_dimensions_alt", "status": "pass", "label": "Image dimensions or alt metadata present", "detail": f"width={og.get('image:width') or '—'} height={og.get('image:height') or '—'}"})
    elif resolved_image:
        score += 5
        checks.append({"id": "image_dimensions_alt", "status": "warn", "label": "Missing og:image width/height or alt", "detail": "Declare og:image:width (1200), og:image:height (630), and og:image:alt."})
    else:
        checks.append({"id": "image_dimensions_alt", "status": "fail", "label": "No social preview image metadata", "detail": "Declare og:image plus width/height/alt tags."})

    return {
        "url": requested_url,
        "final_url": final_url,
        "http_status": status_code,
        "title": doc_title,
        "description": parser.description,
        "canonical": canonical,
        "og": og,
        "twitter": twitter,
        "resolved": {
            "title": resolved_title,
            "description": resolved_desc,
            "image": resolved_image,
            "domain": domain,
            "card_type": resolved_card,
        },
        "score": min(100, score),
        "checks": checks,
    }


def _client_ip_from_request(request: Request) -> str:
    raw = (
        request.headers.get("cf-connecting-ip")
        or (request.headers.get("x-forwarded-for") or "").split(",")[0].strip()
        or (request.client.host if request.client else "")
    )
    return (raw or "unknown")[:128]


def _enforce_rate_limit(
    buckets: dict[str, deque[float]],
    ip: str,
    now: float,
    *,
    max_hits: int,
    detail: str,
) -> None:
    bucket = buckets.get(ip)
    if bucket is None:
        bucket = deque()
        buckets[ip] = bucket
    cutoff = now - _PUBLIC_AUDIT_WINDOW_SECONDS
    while bucket and bucket[0] < cutoff:
        bucket.popleft()
    if len(bucket) >= max_hits:
        raise HTTPException(status_code=429, detail=detail)
    bucket.append(now)


def _enforce_public_audit_rate_limit(ip: str, now: float) -> None:
    _enforce_rate_limit(
        _PUBLIC_AUDIT_HITS,
        ip,
        now,
        max_hits=_PUBLIC_AUDIT_MAX_PER_IP,
        detail="Public GEO audit limit reached (10 checks per 10 minutes). Sign up free for batch sitemap audits.",
    )


def _enforce_public_tools_rate_limit(ip: str, now: float) -> None:
    _enforce_rate_limit(
        _PUBLIC_TOOLS_HITS,
        ip,
        now,
        max_hits=_PUBLIC_TOOLS_MAX_PER_IP,
        detail="Public GEO tools rate limit reached (20 checks per 10 minutes). Please retry shortly or sign up free.",
    )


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
            "llms_bytes": metrics.get("llms_bytes"),
            "llms_full_status": metrics.get("llms_full_status"),
            "press_status": metrics.get("press_status"),
            "sitemap_status": metrics.get("sitemap_status"),
            "h1_count": metrics.get("h1_count"),
            "h2_count": metrics.get("h2_count"),
            "tables": metrics.get("tables"),
            "lists": metrics.get("lists"),
            "jsonld_array_blocks": metrics.get("jsonld_array_blocks", 0),
            "has_image_object": metrics.get("has_image_object", False),
            "has_faq_schema": metrics.get("has_faq_schema", False),
            "cache_control": metrics.get("cache_control", ""),
            "assets_checked": int(metrics.get("assets_checked") or 0),
            "assets_broken": int(metrics.get("assets_broken") or 0),
        },
        "llms_txt_draft": _build_llms_txt_draft(audit),
    }


def create_public_live_router(repo: PrismRepository) -> APIRouter:
    router = APIRouter(prefix="/v1/public", tags=["public"])

    @router.get("/demo")
    def public_demo(
        period: Literal["24h", "7d", "30d"] = Query(default="7d"),
    ) -> JSONResponse:
        return JSONResponse(
            content=build_public_demo_payload(period=period),
            headers={"Cache-Control": "public, max-age=120, s-maxage=600"},
        )

    def _persist_public_report(normalized_url: str, payload: dict[str, Any], now: float) -> dict[str, Any]:
        report_id = secrets.token_urlsafe(16)
        saved = repo.save_public_geo_report(report_id, normalized_url, payload, ttl_days=30)
        enriched = {
            **payload,
            "report_id": saved["report_id"],
            "share_url": f"{_PUBLIC_REPORT_BASE_URL}/{saved['report_id']}",
            "created_at": saved["created_at"],
            "expires_at": saved["expires_at"],
        }
        _PUBLIC_AUDIT_CACHE[normalized_url] = (now, enriched)
        _PUBLIC_AUDIT_CACHE.move_to_end(normalized_url)
        while len(_PUBLIC_AUDIT_CACHE) > _PUBLIC_AUDIT_CACHE_MAX:
            _PUBLIC_AUDIT_CACHE.popitem(last=False)
        return enriched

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
                if not cached_payload.get("report_id"):
                    return {**_persist_public_report(normalized_url, cached_payload, ts), "cached": True}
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
        return _persist_public_report(normalized_url, payload, now)

    @router.get("/geo-audit/{report_id}")
    def public_geo_audit_report(report_id: str) -> JSONResponse:
        if not _PUBLIC_REPORT_TOKEN_RE.fullmatch(report_id):
            raise HTTPException(status_code=404, detail="GEO audit report not found or expired")
        row = repo.get_public_geo_report(report_id)
        if row is None:
            raise HTTPException(status_code=404, detail="GEO audit report not found or expired")
        stored_payload = row.get("payload") if isinstance(row.get("payload"), dict) else {}
        remaining = 600
        try:
            exp_dt = datetime.fromisoformat(str(row["expires_at"]).replace("Z", "+00:00"))
            remaining = max(0, int((exp_dt - datetime.now(timezone.utc)).total_seconds()))
        except ValueError:
            remaining = 60
        max_age = min(300, remaining)
        s_maxage = min(600, remaining)
        body = {
            **stored_payload,
            "report_id": row["report_id"],
            "share_url": f"{_PUBLIC_REPORT_BASE_URL}/{row['report_id']}",
            "created_at": row["created_at"],
            "expires_at": row["expires_at"],
            "read_only": True,
            "cached": True,
        }
        return JSONResponse(
            content=body,
            headers={"Cache-Control": f"public, max-age={max_age}, s-maxage={s_maxage}"},
        )

    @router.get("/geo-badge.svg")
    def public_geo_badge_svg(request: Request, url: str = Query(min_length=3, max_length=300)) -> Response:
        now = time.monotonic()
        client_ip = _client_ip_from_request(request)
        normalized_url = _normalize_public_url(url)

        score: int | None = None
        cached_entry = _PUBLIC_AUDIT_CACHE.get(normalized_url)
        if cached_entry is not None:
            ts, cached_payload = cached_entry
            if (now - ts) < _PUBLIC_BADGE_CACHE_TTL:
                score = int(cached_payload.get("readiness_score") or 0)

        if score is None:
            _enforce_public_tools_rate_limit(client_ip, now)
            try:
                raw_audit = run_live_geo_audit(normalized_url, telemetry=None)
                payload = _format_public_audit_payload(raw_audit, cached=False)
                _PUBLIC_AUDIT_CACHE[normalized_url] = (now, payload)
                _PUBLIC_AUDIT_CACHE.move_to_end(normalized_url)
                while len(_PUBLIC_AUDIT_CACHE) > _PUBLIC_AUDIT_CACHE_MAX:
                    _PUBLIC_AUDIT_CACHE.popitem(last=False)
                score = int(payload["readiness_score"])
            except Exception:
                score = 0

        color = "#10B981" if score >= 85 else ("#0284C7" if score >= 65 else "#D97706")
        score_text = f"{score}/100" if score > 0 else "N/A"
        svg = (
            '<svg xmlns="http://www.w3.org/2000/svg" width="216" height="24" role="img" '
            'aria-label="PrismUV GEO Readiness Score">'
            '<rect width="128" height="24" rx="4" fill="#0B1728"/>'
            f'<rect x="128" width="88" height="24" rx="4" fill="{color}"/>'
            '<rect x="124" width="8" height="24" fill="#0B1728"/>'
            '<g fill="#FFFFFF" font-family="ui-sans-serif,system-ui,-apple-system,sans-serif" font-size="11.5" font-weight="600">'
            '<text x="14" y="16">PrismUV GEO</text>'
            f'<text x="172" y="16" text-anchor="middle">{score_text}</text>'
            "</g></svg>"
        )
        return Response(
            content=svg,
            media_type="image/svg+xml",
            headers={"Cache-Control": "public, max-age=3600"},
        )

    @router.get("/verified-badge.svg")
    def public_verified_badge_svg(
        slug: str = Query(min_length=1, max_length=80),
        theme: Literal["dark", "light"] = Query(default="dark"),
    ) -> Response:
        slug_clean = slug.strip()
        cache_key = (slug_clean.lower(), theme)
        now = time.monotonic()
        cached_badge = _PUBLIC_VERIFIED_BADGE_CACHE.get(cache_key)
        if cached_badge is not None:
            ts, cached_svg = cached_badge
            if (now - ts) < _PUBLIC_AUDIT_CACHE_TTL:
                _PUBLIC_VERIFIED_BADGE_CACHE.move_to_end(cache_key)
                return Response(
                    content=cached_svg,
                    media_type="image/svg+xml",
                    headers={"Cache-Control": "public, max-age=300, s-maxage=900"},
                )
            _PUBLIC_VERIFIED_BADGE_CACHE.pop(cache_key, None)

        site = repo.get_site_by_share_slug(slug_clean)
        if not site or not site.get("public_share_enabled"):
            svg_unverified = (
                '<svg xmlns="http://www.w3.org/2000/svg" width="216" height="24" role="img" '
                'aria-label="PrismUV Unverified">'
                '<rect width="124" height="24" rx="4" fill="#0B1728"/>'
                '<rect x="124" width="92" height="24" rx="4" fill="#475569"/>'
                '<rect x="120" width="8" height="24" fill="#0B1728"/>'
                '<g fill="#FFFFFF" font-family="ui-sans-serif,system-ui,-apple-system,sans-serif" font-size="11.5" font-weight="600">'
                '<text x="12" y="16">PrismUV</text>'
                '<text x="170" y="16" text-anchor="middle">Unverified</text>'
                "</g></svg>"
            )
            return Response(
                content=svg_unverified,
                status_code=404,
                media_type="image/svg+xml",
                headers={"Cache-Control": "public, max-age=30"},
            )

        ov = repo.get_site_overview(site["site_id"], period="30d")
        raw_pv = int(ov.get("raw_pv") or 0)
        raw_purity = ov.get("purity_pct")
        if raw_pv <= 0 or raw_purity is None:
            right_label = "Verified Live"
            accent = "#0284C7"
        else:
            purity_pct = max(0.0, min(100.0, round(float(raw_purity), 1)))
            right_label = f"{purity_pct:.1f}% Human"
            accent = "#10B981" if purity_pct >= 80.0 else ("#0284C7" if purity_pct >= 65.0 else "#D97706")

        is_light = theme == "light"
        left_bg = "#F1F5F9" if is_light else "#0B1728"
        left_fg = "#0F172A" if is_light else "#FFFFFF"
        border = '<rect x="0.5" y="0.5" width="235" height="23" rx="4" fill="none" stroke="#CBD5E1"/>' if is_light else ""
        svg = (
            '<svg xmlns="http://www.w3.org/2000/svg" width="236" height="24" role="img" '
            'aria-label="PrismUV Verified Human Traffic">'
            f'<rect width="128" height="24" rx="4" fill="{left_bg}"/>'
            f'<rect x="128" width="108" height="24" rx="4" fill="{accent}"/>'
            f'<rect x="124" width="8" height="24" fill="{left_bg}"/>'
            f'{border}'
            f'<text x="12" y="16" fill="{left_fg}" font-family="ui-sans-serif,system-ui,-apple-system,sans-serif" font-size="11.5" font-weight="600">PrismUV Verified</text>'
            f'<text x="182" y="16" text-anchor="middle" fill="#FFFFFF" font-family="ui-sans-serif,system-ui,-apple-system,sans-serif" font-size="11.5" font-weight="700">{right_label}</text>'
            "</svg>"
        )
        _PUBLIC_VERIFIED_BADGE_CACHE[cache_key] = (now, svg)
        _PUBLIC_VERIFIED_BADGE_CACHE.move_to_end(cache_key)
        while len(_PUBLIC_VERIFIED_BADGE_CACHE) > 400:
            _PUBLIC_VERIFIED_BADGE_CACHE.popitem(last=False)
        return Response(
            content=svg,
            media_type="image/svg+xml",
            headers={"Cache-Control": "public, max-age=300, s-maxage=900"},
        )

    @router.post("/adsense-ivt-check")
    def public_adsense_ivt_check(body: PublicAdsenseCheckRequest, request: Request) -> dict[str, Any]:
        now = time.monotonic()
        client_ip = _client_ip_from_request(request)
        _enforce_public_tools_rate_limit(client_ip, now)
        normalized_url = _normalize_public_url(body.url)

        cached_entry = _PUBLIC_ADSENSE_CACHE.get(normalized_url)
        if cached_entry is not None:
            ts, cached_payload = cached_entry
            if (now - ts) < _PUBLIC_AUDIT_CACHE_TTL:
                _PUBLIC_ADSENSE_CACHE.move_to_end(normalized_url)
                return {**cached_payload, "cached": True}
            _PUBLIC_ADSENSE_CACHE.pop(normalized_url, None)

        try:
            payload = inspect_adsense_ivt_readiness(normalized_url)
        except HTTPException:
            raise
        except Exception as exc:
            raise HTTPException(status_code=502, detail=f"AdSense IVT readiness probe failed: {exc}") from exc

        payload["cached"] = False
        _PUBLIC_ADSENSE_CACHE[normalized_url] = (now, payload)
        _PUBLIC_ADSENSE_CACHE.move_to_end(normalized_url)
        while len(_PUBLIC_ADSENSE_CACHE) > _PUBLIC_AUDIT_CACHE_MAX:
            _PUBLIC_ADSENSE_CACHE.popitem(last=False)
        return payload

    @router.post("/llms-txt-generate")
    def public_llms_txt_generate(body: PublicLlmsGenerateRequest, request: Request) -> dict[str, Any]:
        now = time.monotonic()
        client_ip = _client_ip_from_request(request)
        _enforce_public_tools_rate_limit(client_ip, now)

        normalized_url = _normalize_public_url(body.url)
        parsed = urlparse(normalized_url)
        origin = f"{parsed.scheme}://{parsed.netloc}"
        host_bare = (parsed.hostname or "").lower().removeprefix("www.")
        headers = {"User-Agent": "PrismUV-GEO-Auditor/2.0 (+https://prismuv.com)"}

        try:
            home_resp = safe_http_request("GET", f"{origin}/", headers=headers, timeout=6.0, max_redirects=2)
            home_parsed = parse_html_for_geo(home_resp.text) if home_resp.status_code < 400 else {}
        except HTTPException:
            raise
        except Exception as exc:
            raise HTTPException(status_code=502, detail=f"Could not reach site homepage: {exc}") from exc

        existing_llms_status = 0
        try:
            llms_resp = safe_http_request("GET", f"{origin}/llms.txt", headers=headers, timeout=4.0, max_redirects=2)
            existing_llms_status = int(llms_resp.status_code)
        except Exception:
            existing_llms_status = 0

        candidate_urls: list[str] = [f"{origin}/"]
        discovered_count = 1
        try:
            sm_resp = safe_http_request("GET", f"{origin}/sitemap.xml", headers=headers, timeout=5.0, max_redirects=2)
            if sm_resp.status_code == 200:
                locs = parse_sitemap_xml(sm_resp.text).get("locs") or []
                discovered_count = max(1, len(locs))
                for loc in locs:
                    p_loc = urlparse(loc)
                    loc_host = (p_loc.hostname or "").lower().removeprefix("www.")
                    path_lower = (p_loc.path or "/").lower()
                    if loc_host != host_bare:
                        continue
                    if path_lower.endswith(_NON_HTML_SUFFIXES):
                        continue
                    clean_url = f"{p_loc.scheme.lower()}://{p_loc.netloc.lower()}{p_loc.path or '/'}"
                    if clean_url not in candidate_urls:
                        candidate_urls.append(clean_url)
                    if len(candidate_urls) >= body.max_pages:
                        break
        except Exception:
            pass

        def _inspect_page(target_url: str) -> dict[str, Any]:
            p_target = urlparse(target_url).path or "/"
            if target_url == f"{origin}/" and home_parsed:
                return {
                    "url": target_url,
                    "path": "/",
                    "status": int(home_resp.status_code),
                    "title": (home_parsed.get("title") or "").strip(),
                    "description": (home_parsed.get("meta_description") or "").strip(),
                    "h1": (home_parsed.get("h1s") or [""])[0],
                }
            try:
                resp = safe_http_request("GET", target_url, headers=headers, timeout=4.0, max_redirects=2)
                parsed_p = parse_html_for_geo(resp.text) if resp.status_code < 400 else {}
                return {
                    "url": target_url,
                    "path": p_target,
                    "status": int(resp.status_code),
                    "title": (parsed_p.get("title") or "").strip(),
                    "description": (parsed_p.get("meta_description") or "").strip(),
                    "h1": (parsed_p.get("h1s") or [""])[0],
                }
            except Exception:
                return {"url": target_url, "path": p_target, "status": 0, "title": "", "description": "", "h1": ""}

        pages: list[dict[str, Any]]
        if len(candidate_urls) > 1:
            with ThreadPoolExecutor(max_workers=min(5, len(candidate_urls))) as ex:
                pages = list(ex.map(_inspect_page, candidate_urls))
        else:
            pages = [_inspect_page(candidate_urls[0])]

        pages = [p for p in pages if 200 <= int(p.get("status") or 0) < 400] or pages[:1]
        site_title = (home_parsed.get("title") or "").strip() or (home_parsed.get("h1s") or [parsed.netloc])[0]
        site_desc = (home_parsed.get("meta_description") or "").strip() or (
            f"Official website and structured resources for {parsed.netloc}."
        )

        llms_lines = [
            f"# {site_title}",
            "",
            f"> {site_desc}",
            "",
            "## Key Pages & Documentation",
        ]
        full_lines = [
            f"# {site_title} — Full AI Site Directory (llms-full.txt)",
            "",
            f"> Origin: {origin}/ | Pages Inspected: {len(pages)}",
            f"> Summary: {site_desc}",
            "",
        ]
        for pg in pages:
            label = pg.get("title") or pg.get("h1") or pg.get("path") or origin
            desc = pg.get("description") or pg.get("h1") or ""
            suffix = f": {desc}" if desc else ""
            llms_lines.append(f"- [{label}]({pg['url']}){suffix}")
            full_lines.extend([
                f"## {label}",
                f"- URL: {pg['url']}",
                f"- Path: `{pg['path']}`",
                f"- Headline (H1): {pg.get('h1') or label}",
                f"- Summary: {desc or 'No meta description provided.'}",
                "",
            ])

        llms_lines.extend([
            "",
            "## Discovery Endpoints",
            f"- [XML Sitemap]({origin}/sitemap.xml)",
            f"- [Crawler Policy (robots.txt)]({origin}/robots.txt)",
        ])

        return {
            "origin": origin,
            "site_title": site_title,
            "site_description": site_desc,
            "existing_llms_status": existing_llms_status,
            "pages_discovered": discovered_count,
            "pages_inspected": len(pages),
            "pages": pages,
            "llms_txt": "\n".join(llms_lines) + "\n",
            "llms_full_txt": "\n".join(full_lines),
        }

    @router.post("/robots-check")
    def public_robots_check(body: PublicRobotsCheckRequest, request: Request) -> dict[str, Any]:
        now = time.monotonic()
        client_ip = _client_ip_from_request(request)
        _enforce_public_tools_rate_limit(client_ip, now)

        normalized_url = _normalize_public_url(body.url)
        parsed = urlparse(normalized_url)
        origin = f"{parsed.scheme}://{parsed.netloc}"
        robots_url = f"{origin}/robots.txt"
        headers = {"User-Agent": "PrismUV-GEO-Auditor/2.0 (+https://prismuv.com)"}

        try:
            resp = safe_http_request("GET", robots_url, headers=headers, timeout=6.0, max_redirects=2)
            robots_status = int(resp.status_code)
            raw_robots = resp.text[:16384] if robots_status == 200 else ""
        except HTTPException:
            raise
        except Exception as exc:
            raise HTTPException(status_code=502, detail=f"Could not fetch {robots_url}: {exc}") from exc

        bot_names = [b["bot"] for b in _ROBOTS_BOT_CATALOG]
        decisions = parse_robots_txt(raw_robots if robots_status == 200 else None, tracked_bots=bot_names)
        bots_out = [
            {
                **entry,
                "status": decisions.get(entry["bot"], "default_allowed"),
            }
            for entry in _ROBOTS_BOT_CATALOG
        ]
        search_bots = [b for b in bots_out if b["group"] == "ai_search"]
        train_bots = [b for b in bots_out if b["group"] == "ai_training"]

        return {
            "origin": origin,
            "robots_url": robots_url,
            "robots_status": robots_status,
            "raw_robots_txt": raw_robots,
            "bots": bots_out,
            "summary": {
                "search_allowed": sum(1 for b in search_bots if b["status"] != "blocked"),
                "search_blocked": sum(1 for b in search_bots if b["status"] == "blocked"),
                "training_allowed": sum(1 for b in train_bots if b["status"] != "blocked"),
                "training_blocked": sum(1 for b in train_bots if b["status"] == "blocked"),
            },
        }

    @router.post("/schema-check")
    def public_schema_check(body: PublicSchemaCheckRequest, request: Request) -> dict[str, Any]:
        now = time.monotonic()
        client_ip = _client_ip_from_request(request)
        _enforce_public_tools_rate_limit(client_ip, now)

        normalized_url = _normalize_public_url(body.url)
        try:
            return inspect_page_schemas(normalized_url)
        except HTTPException:
            raise
        except (httpx.HTTPError, OSError) as exc:
            raise HTTPException(status_code=502, detail=f"Could not inspect URL schemas: {exc}") from exc
        except Exception as exc:
            raise HTTPException(status_code=502, detail=f"Schema inspection failed: {exc}") from exc

    @router.post("/og-check")
    def public_og_check(body: PublicOgCheckRequest, request: Request) -> dict[str, Any]:
        now = time.monotonic()
        client_ip = _client_ip_from_request(request)
        _enforce_public_tools_rate_limit(client_ip, now)

        normalized_url = _normalize_public_url(body.url)
        headers = {"User-Agent": "PrismUV-OG-Inspector/1.0 (+https://prismuv.com)"}
        try:
            resp = safe_http_request("GET", normalized_url, headers=headers, timeout=8.0, max_redirects=3)
        except HTTPException:
            raise
        except (httpx.HTTPError, OSError) as exc:
            raise HTTPException(status_code=502, detail=f"Could not fetch target URL: {exc}") from exc
        except Exception as exc:
            raise HTTPException(status_code=502, detail=f"Open Graph inspection failed: {exc}") from exc

        return _inspect_og_metadata(
            resp.text,
            str(resp.url),
            requested_url=normalized_url,
            status_code=int(resp.status_code),
        )

    @router.get("/live/{share_slug}")
    def public_live_board(share_slug: str, period: str = Query(default="7d")) -> dict[str, Any]:
        site = repo.get_site_by_share_slug(share_slug)
        if not site:
            raise HTTPException(status_code=404, detail="Public board not found or disabled")
        site_id = site["site_id"]
        overview_raw = repo.get_site_overview(site_id, period=period)
        timeseries = repo.get_site_timeseries(site_id, period=period)
        pages_raw = repo.get_site_pages(site_id, period=period, limit=10)
        countries_raw = repo.get_site_breakdown(site_id, period=period, dim="country", limit=10)
        sources_raw = repo.get_site_breakdown(site_id, period=period, dim="channel", limit=8)
        crawlers = repo.get_site_crawlers(site_id, period=period)

        # Explicitly strip private business/revenue/GSC/error fields on anonymous public boards
        safe_site = {
            k: site[k]
            for k in (
                "site_id",
                "name",
                "domains",
                "timezone",
                "group_tag",
                "adguard_mode",
                "public_share_slug",
                "public_share_enabled",
                "primary_goal_event",
            )
            if k in site
        }
        safe_overview = {
            k: overview_raw[k]
            for k in (
                "site_id",
                "period",
                "primary_goal_event",
                "clean_uv",
                "raw_pv",
                "clean_pv",
                "crawler_pv",
                "suspect_pv",
                "bot_pv",
                "sessions",
                "purity_pct",
                "bounce_rate",
                "avg_duration_ms",
                "goal_conversions",
                "goal_visitors",
                "conversion_rate",
                "edge_ai_crawls",
                "ai_ref_visits",
                "delta_clean_uv_pct",
                "delta_purity_pts",
                "delta_conversion_pts",
                "delta_ai_crawls_pct",
                "delta_avg_duration_pct",
            )
            if k in overview_raw
        }
        safe_pages = [
            {k: v for k, v in p.items() if k != "open_js_errors"}
            for p in pages_raw
        ]
        safe_countries = [
            {k: v for k, v in c.items() if k not in {"revenue_usd", "rpv_usd"}}
            for c in countries_raw
        ]
        safe_channels = [
            {k: v for k, v in ch.items() if k not in {"revenue_usd", "rpv_usd"}}
            for ch in sources_raw
        ]

        return {
            "site": safe_site,
            "overview": safe_overview,
            "timeseries": timeseries,
            "top_pages": safe_pages,
            "top_countries": safe_countries,
            "top_channels": safe_channels,
            "ai_crawlers": crawlers.get("edge_crawlers", [])[:6],
        }

    return router
