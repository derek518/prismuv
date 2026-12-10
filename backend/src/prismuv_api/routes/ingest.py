from __future__ import annotations

import asyncio
import hmac
import json
import re
from datetime import datetime, timezone
from typing import Any
from urllib.parse import urlparse

from fastapi import APIRouter, HTTPException, Request, Response
from fastapi.responses import FileResponse, JSONResponse

from prismuv_api.batcher import EventBatcher
from prismuv_api.config import Settings
from prismuv_api.db import PrismRepository
from prismuv_api.scoring import (
    classify_crawler,
    classify_referrer,
    evaluate_adguard_decision,
    extract_domain,
    hash_ip_daily,
    parse_user_agent,
    score_hit,
    verify_crawler_identity,
)
from prismuv_api.webhooks import dispatch_webhooks_for_event

_INGEST_CORS_HEADERS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
}
_SEEN_FIRST_BEACON_SITES: set[str] = set()


def _record_first_beacon_sync(repo: PrismRepository, user_id: str, site_id: str, path: str) -> None:
    fn = getattr(repo, "record_account_lifecycle_event", None)
    if not callable(fn):
        return
    try:
        fn(
            user_id=user_id,
            site_id=site_id,
            event_name="first_verified_beacon",
            is_internal=(site_id == "prismuv"),
            meta={"path": path},
            dedupe_per_site=True,
        )
    except Exception:
        pass


def _domain_matches(origin_or_ref: str | None, allowed_domains: list[str]) -> bool:
    if not origin_or_ref or not allowed_domains:
        return True
    try:
        host = (urlparse(origin_or_ref).hostname or "").lower().removeprefix("www.")
        if not host or host in {"localhost", "127.0.0.1"}:
            return True
        allowed = {str(d).lower().removeprefix("www.") for d in allowed_domains}
        return host in allowed or any(host.endswith("." + d) for d in allowed)
    except Exception:
        return True


def _extract_edge_meta(request: Request) -> tuple[str | None, str | None, str | None, int | None, str | None, str | None]:
    country = (
        request.headers.get("x-prism-country")
        or request.headers.get("cf-ipcountry")
        or None
    )
    region = request.headers.get("x-prism-region") or None
    city = request.headers.get("x-prism-city") or None
    asn_raw = request.headers.get("x-prism-asn")
    asn = int(asn_raw) if asn_raw and asn_raw.isdigit() else None
    asn_org = request.headers.get("x-prism-asn-org") or None
    client_ip = (
        request.headers.get("x-prism-client-ip")
        or request.headers.get("cf-connecting-ip")
        or request.headers.get("x-forwarded-for")
        or (request.client.host if request.client else None)
    )
    return country, region, city, asn, asn_org, client_ip


async def _parse_json_body(request: Request) -> dict[str, Any]:
    raw = await request.body()
    if not raw:
        raise HTTPException(status_code=400, detail="Empty body")
    try:
        data = json.loads(raw.decode("utf-8"))
        if not isinstance(data, dict):
            raise HTTPException(status_code=400, detail="Expected JSON object")
        return data
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Invalid JSON") from exc


def create_ingest_router(repo: PrismRepository, batcher: EventBatcher, settings: Settings) -> APIRouter:
    router = APIRouter(tags=["ingest"])

    def _serve_raw_sdk() -> FileResponse:
        sdk_file = settings.prismuv_sdk_path
        if not sdk_file.exists():
            raise HTTPException(status_code=404, detail="SDK bundle missing")
        return FileResponse(
            sdk_file,
            media_type="application/javascript; charset=utf-8",
            headers={
                "Cache-Control": "public, max-age=3600",
                "Access-Control-Allow-Origin": "*",
            },
        )

    def _build_preconfigured_sdk_response(site_id: str, request: Request) -> Response:
        if not re.fullmatch(r"[a-z0-9][a-z0-9-]{0,63}", site_id):
            raise HTTPException(status_code=400, detail="Invalid site_id")
        sdk_file = settings.prismuv_sdk_path
        if not sdk_file.exists():
            raise HTTPException(status_code=404, detail="SDK bundle missing")

        site = repo.get_site(site_id)
        ag_mode = str(site.get("adguard_mode") or "shadow") if site else "shadow"
        adclient = str(site.get("adclient") or "") if site else ""

        proto = (request.headers.get("x-forwarded-proto") or request.url.scheme or "https").split(",")[0].strip()
        host = (request.headers.get("x-forwarded-host") or request.headers.get("host") or "").split(",")[0].strip()
        api_url = f"{proto}://{host}/t" if host else f"{settings.public_base_url.rstrip('/')}/t"

        bootstrap = json.dumps(
            {"s": site_id, "api": api_url, "ag": ag_mode, "ac": adclient},
            separators=(",", ":"),
        )
        bundle = f"window.__prismSite={bootstrap};\n{sdk_file.read_text(encoding='utf-8')}"
        return Response(
            content=bundle,
            media_type="application/javascript; charset=utf-8",
            headers={
                "Cache-Control": "public, max-age=300",
                "Access-Control-Allow-Origin": "*",
            },
        )

    @router.get("/f.js")
    def serve_sdk():
        return _serve_raw_sdk()

    @router.get("/prismuv.js")
    def serve_branded_sdk(request: Request) -> Response:
        site_id = (request.query_params.get("site") or "").strip()
        if site_id:
            return _build_preconfigured_sdk_response(site_id, request)
        return _serve_raw_sdk()

    @router.get("/s/{site_id}/prismuv.js")
    def serve_canonical_site_sdk(site_id: str, request: Request) -> Response:
        return _build_preconfigured_sdk_response(site_id, request)

    @router.get("/p/{site_id}.js")
    def serve_preconfigured_sdk(site_id: str, request: Request) -> Response:
        return _build_preconfigured_sdk_response(site_id, request)

    @router.options("/t/{path:path}")
    def preflight_telemetry(path: str) -> Response:
        return Response(status_code=204, headers=_INGEST_CORS_HEADERS)

    @router.post("/t/in", status_code=204)
    async def ingest_event(request: Request) -> Response:
        data = await _parse_json_body(request)
        site_id = str(data.get("s") or "").strip()
        event_name = str(data.get("e") or "pageview").strip()[:64]
        if not site_id or not event_name:
            raise HTTPException(status_code=400, detail="Missing site_id or event")

        site = repo.get_site(site_id)
        if not site or site["status"] != "active":
            return Response(status_code=204)

        origin_hdr = request.headers.get("origin") or request.headers.get("referer")
        if not _domain_matches(origin_hdr, site.get("domains") or []):
            return Response(status_code=204)

        ua = request.headers.get("user-agent")
        sec_fetch_site = request.headers.get("sec-fetch-site")
        country, region, city, asn, asn_org, client_ip = _extract_edge_meta(request)

        now_ts = datetime.now(timezone.utc)
        ip_hash, ip24_hash = hash_ip_daily(client_ip, settings.ip_salt_secret, now_ts)
        in_cluster = repo.is_ip24_blocklisted(site_id, ip24_hash)

        had_interaction = bool(data.get("hi"))
        signals = data.get("x") if isinstance(data.get("x"), dict) else {}
        scored = score_hit(
            user_agent=ua,
            sec_fetch_site=sec_fetch_site,
            signals=signals,
            had_interaction=had_interaction,
            asn=asn,
            asn_org=asn_org,
            in_cluster_blocklist=in_cluster,
            client_ip=client_ip,
        )

        url_str = str(data.get("url") or "/")[:512]
        parsed_url = urlparse(url_str)
        hostname = (parsed_url.hostname or (site["domains"][0] if site.get("domains") else site_id)).lower()
        path = str(data.get("path") or parsed_url.path or "/")[:256]

        referrer = str(data.get("r") or "")[:512] or None
        ref_domain = extract_domain(referrer)
        if ref_domain and ref_domain == hostname.removeprefix("www."):
            ref_domain = None

        utm_source = str(data.get("utm_source") or "")[:128] or None
        utm_medium = str(data.get("utm_medium") or "")[:128] or None
        utm_campaign = str(data.get("utm_campaign") or "")[:128] or None
        utm_term = str(data.get("utm_term") or "")[:128] or None
        utm_content = str(data.get("utm_content") or "")[:128] or None
        click_id = str(data.get("click_id") or "")[:128] or None
        click_id_type = str(data.get("click_id_type") or "")[:32] or None

        channel_group, ai_ref_source = classify_referrer(ref_domain, utm_source, utm_medium, click_id_type)
        browser, os_name, device_type = parse_user_agent(ua)

        props = data.get("p") if isinstance(data.get("p"), dict) else {}
        rev_val = data.get("rev")
        revenue_usd = float(rev_val) if isinstance(rev_val, (int, float)) else None

        await batcher.enqueue(
            {
                "site_id": site_id,
                "event": event_name,
                "visitor_id": str(data.get("vid") or "anon")[:64],
                "session_id": str(data.get("sid") or "sess")[:64],
                "user_id": str(data.get("uid"))[:128] if data.get("uid") else None,
                "url": url_str,
                "hostname": hostname,
                "path": path,
                "referrer": referrer,
                "ref_domain": ref_domain,
                "channel_group": channel_group,
                "ai_ref_source": ai_ref_source,
                "utm_source": utm_source,
                "utm_medium": utm_medium,
                "utm_campaign": utm_campaign,
                "utm_term": utm_term,
                "utm_content": utm_content,
                "click_id": click_id,
                "click_id_type": click_id_type,
                "country": country,
                "region": region,
                "city": city,
                "browser": browser,
                "os": os_name,
                "device_type": device_type,
                "screen_w": int(data["sw"]) if isinstance(data.get("sw"), (int, float)) else None,
                "screen_h": int(data["sh"]) if isinstance(data.get("sh"), (int, float)) else None,
                "lang": str(data.get("lang") or "")[:32] or None,
                "ip_hash": ip_hash,
                "ip24_hash": ip24_hash,
                "asn": asn,
                "asn_org": asn_org,
                "asn_type": scored.asn_type,
                "duration_ms": int(data["dur"]) if isinstance(data.get("dur"), (int, float)) else None,
                "scroll_depth": int(data["sc"]) if isinstance(data.get("sc"), (int, float)) else None,
                "had_interaction": had_interaction,
                "lcp_ms": int(data["lcp"]) if isinstance(data.get("lcp"), (int, float)) else None,
                "inp_ms": int(data["inp"]) if isinstance(data.get("inp"), (int, float)) else None,
                "cls_score": float(data["cls"]) if isinstance(data.get("cls"), (int, float)) else None,
                "release_tag": str(data.get("rel") or "untagged")[:64],
                "revenue_usd": revenue_usd,
                "props_json": json.dumps(props),
                "bot_score": scored.score,
                "verdict": scored.verdict,
                "bot_flags": scored.flags,
                "crawler_name": scored.crawler_name,
                "crawler_category": scored.crawler_category,
                "ts": now_ts,
            }
        )
        if scored.verdict == "clean" and site_id not in _SEEN_FIRST_BEACON_SITES and site.get("owner_user_id"):
            if len(_SEEN_FIRST_BEACON_SITES) > 10000:
                _SEEN_FIRST_BEACON_SITES.clear()
            _SEEN_FIRST_BEACON_SITES.add(site_id)
            await asyncio.to_thread(
                _record_first_beacon_sync,
                repo,
                str(site["owner_user_id"]),
                site_id,
                path,
            )
        return Response(status_code=204, headers=_INGEST_CORS_HEADERS)

    @router.post("/t/v")
    async def adguard_verdict(request: Request) -> Response:
        data = await _parse_json_body(request)
        site_id = str(data.get("s") or "").strip()
        site = repo.get_site(site_id) if site_id else None
        if not site or site["status"] != "active":
            return JSONResponse(
                content={"verdict": "clean", "score": 0, "allow_ads": True, "mode": "off", "shadow": True},
                headers=_INGEST_CORS_HEADERS,
            )

        ua = request.headers.get("user-agent")
        sec_fetch_site = request.headers.get("sec-fetch-site")
        _, _, _, asn, asn_org, client_ip = _extract_edge_meta(request)
        _, ip24_hash = hash_ip_daily(client_ip, settings.ip_salt_secret)
        in_cluster = repo.is_ip24_blocklisted(site_id, ip24_hash)

        signals = data.get("x") if isinstance(data.get("x"), dict) else {}
        scored = score_hit(
            user_agent=ua,
            sec_fetch_site=sec_fetch_site,
            signals=signals,
            had_interaction=bool(signals.get("hi")),
            asn=asn,
            asn_org=asn_org,
            in_cluster_blocklist=in_cluster,
            client_ip=client_ip,
        )
        mode = site.get("adguard_mode") or "shadow"
        allow_ads, is_shadow = evaluate_adguard_decision(
            scored.score,
            scored.verdict,
            mode,
            crawler_category=scored.crawler_category,
        )
        return JSONResponse(
            content={
                "verdict": scored.verdict,
                "score": scored.score,
                "allow_ads": allow_ads,
                "mode": mode,
                "shadow": is_shadow,
            },
            headers=_INGEST_CORS_HEADERS,
        )

    @router.post("/t/err", status_code=204)
    async def ingest_js_error(request: Request) -> Response:
        data = await _parse_json_body(request)
        site_id = str(data.get("s") or "").strip()
        msg = str(data.get("m") or "").strip()
        if not site_id or not msg:
            return Response(status_code=204, headers=_INGEST_CORS_HEADERS)
        site = repo.get_site(site_id)
        if not site or site["status"] != "active":
            return Response(status_code=204, headers=_INGEST_CORS_HEADERS)

        browser, os_name, _ = parse_user_agent(request.headers.get("user-agent"))
        rel_tag = str(data.get("rel") or "unknown")[:64]
        err_path = str(data.get("p") or "/")[:256]
        is_new = repo.record_js_error(
            site_id=site_id,
            release_tag=rel_tag,
            path=err_path,
            message=msg,
            filename=str(data.get("f") or "")[:200] or None,
            lineno=int(data.get("l") or 0),
            colno=int(data.get("c") or 0),
            stack=str(data.get("st") or "")[:1500] or None,
            browser=browser,
            os_name=os_name,
        )
        if is_new:
            try:
                asyncio.create_task(
                    asyncio.to_thread(
                        dispatch_webhooks_for_event,
                        repo,
                        site_id=site_id,
                        event_type="js_error_new",
                        message=f"[{site_id}] New JS error on {err_path} ({rel_tag}): {msg[:180]}",
                        extra={"release_tag": rel_tag, "path": err_path, "message": msg[:280]},
                    )
                )
            except RuntimeError:
                pass
        return Response(status_code=204, headers=_INGEST_CORS_HEADERS)

    @router.post("/t/edge", status_code=204)
    async def ingest_edge_crawler(request: Request) -> Response:
        data = await _parse_json_body(request)
        site_id = str(data.get("site_id") or "").strip()
        site = repo.get_site(site_id) if site_id else None

        provided = (request.headers.get("x-prism-edge-secret") or "").strip()
        site_secret = str((site or {}).get("edge_secret") or "").strip()
        global_secret = settings.edge_ingest_secret.strip()

        if site and site["status"] == "active":
            if site_secret or global_secret:
                valid = (bool(site_secret) and hmac.compare_digest(provided, site_secret)) or (
                    bool(global_secret) and hmac.compare_digest(provided, global_secret)
                )
                if not valid:
                    raise HTTPException(status_code=403, detail="Invalid edge ingest secret")
        else:
            if global_secret and not hmac.compare_digest(provided, global_secret):
                raise HTTPException(status_code=403, detail="Invalid edge ingest secret")
            return Response(status_code=204)

        ua = str(data.get("ua") or request.headers.get("user-agent") or "")
        match = classify_crawler(ua)
        crawler_name = str(data.get("crawler_name") or (match.name if match else "Unknown Bot"))
        crawler_category = str(data.get("crawler_category") or (match.category if match else "generic_bot"))

        # Inspect only payload ip/asn/asn_org on /t/edge because HTTP request.client is the edge Worker proxy, not the crawler.
        raw_ip = str(data.get("ip") or "").strip() or None
        raw_asn = data.get("asn")
        crawler_asn = int(raw_asn) if isinstance(raw_asn, int) else (int(raw_asn) if isinstance(raw_asn, str) and raw_asn.strip().isdigit() else None)
        crawler_asn_org = str(data.get("asn_org") or "").strip() or None

        verified, verify_reason = verify_crawler_identity(
            crawler_name,
            ip=raw_ip,
            asn=crawler_asn,
            asn_org=crawler_asn_org,
        )
        if verified is False:
            crawler_name = crawler_name if crawler_name.startswith("Fake ") else f"Fake {crawler_name}"
            crawler_category = "fake_crawler"

        _, ip24_hash = hash_ip_daily(raw_ip, settings.ip_salt_secret)

        repo.record_edge_crawl(
            site_id=site_id,
            path=str(data.get("path") or "/")[:256],
            status_code=int(data.get("status_code") or 200),
            crawler_name=crawler_name[:64],
            crawler_category=crawler_category[:32],
            user_agent=ua[:300],
            country=str(data.get("country") or "")[:8] or None,
            asn=crawler_asn,
            ip24_hash=ip24_hash,
        )
        return Response(
            status_code=204,
            headers={
                "X-Prism-Crawler": crawler_name[:64],
                "X-Prism-Crawler-Category": crawler_category[:32],
                "X-Prism-Crawler-Verified": "true" if verified is True else ("false" if verified is False else "unverified"),
                "X-Prism-Verify-Reason": verify_reason,
            },
        )

    return router
