from __future__ import annotations

import ipaddress
import logging
from datetime import datetime, timedelta, timezone
from typing import Any
from urllib.parse import quote, urlparse

import httpx

from prismuv_api.config import Settings

logger = logging.getLogger(__name__)

DATAFORSEO_SEARCH_VOLUME_URL = "https://api.dataforseo.com/v3/keywords_data/google_ads/search_volume/live"
DATAFORSEO_RANKED_KEYWORDS_URL = "https://api.dataforseo.com/v3/dataforseo_labs/google/ranked_keywords/live"
SERPER_SEARCH_URL = "https://google.serper.dev/search"
GSC_SITES_URL = "https://www.googleapis.com/webmasters/v3/sites"

_LOCATION_CODES = {
    "US": 2840,
    "GB": 2826,
    "UK": 2826,
    "CA": 2124,
    "AU": 2036,
    "DE": 2276,
    "JP": 2392,
    "FR": 2250,
    "SG": 2702,
    "IN": 2356,
}


class GscApiError(RuntimeError):
    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code
        self.message = message


def _is_ip_literal(host: str) -> bool:
    try:
        ipaddress.ip_address(host)
        return True
    except ValueError:
        return False


def extract_public_domain(domains: list[str]) -> str:
    for raw in domains or []:
        text = str(raw or "").strip().lower()
        if not text:
            continue
        host = urlparse(text).hostname if "://" in text else text.split("/", 1)[0].split(":", 1)[0]
        if not host:
            continue
        host = host.removeprefix("www.")
        if host in {"localhost", "127.0.0.1"} or _is_ip_literal(host) or "." not in host:
            continue
        return host
    return ""


def _location_code_for_country(country: str | None) -> int:
    return _LOCATION_CODES.get((country or "US").strip().upper(), 2840)


def _extract_dfs_error(payload: dict[str, Any]) -> str | None:
    top_code = payload.get("status_code")
    if top_code is not None and int(top_code) != 20000:
        return f"DataForSEO error {top_code}: {payload.get('status_message') or ''}".strip()
    tasks = payload.get("tasks") or []
    if tasks and tasks[0].get("status_code") not in (None, 20000):
        t = tasks[0]
        return f"DataForSEO task {t.get('status_code')}: {t.get('status_message') or ''}".strip()
    return None


def fetch_domain_ranked_keywords(
    domain: str,
    settings: Settings,
    *,
    limit: int = 50,
    country: str = "US",
    client: httpx.Client | None = None,
) -> tuple[list[dict[str, Any]], float]:
    if not settings.dataforseo_enabled:
        raise ValueError("DataForSEO credentials are not configured")
    loc = _location_code_for_country(country)
    body = [
        {
            "target": domain,
            "location_code": loc,
            "language_code": "en",
            "limit": limit,
            "order_by": ["ranked_serp_element.serp_item.etv,desc"],
        }
    ]
    owns = client is None
    http_client = client or httpx.Client(timeout=30.0)
    try:
        resp = http_client.post(
            DATAFORSEO_RANKED_KEYWORDS_URL,
            auth=(settings.dataforseo_login.strip(), settings.dataforseo_password.strip()),
            json=body,
        )
        resp.raise_for_status()
        payload = resp.json()
        cost = float(payload.get("cost") or 0.0)
        err = _extract_dfs_error(payload)
        if err:
            raise RuntimeError(err)

        tasks = payload.get("tasks") or []
        result_list = (tasks[0].get("result") or []) if tasks else []
        raw_items = (result_list[0].get("items") or []) if result_list else []

        items: list[dict[str, Any]] = []
        seen: set[str] = set()
        for raw in raw_items:
            kd_box = raw.get("keyword_data") or {}
            kw = " ".join(str(kd_box.get("keyword") or "").strip().lower().split())
            if not kw or kw in seen:
                continue
            seen.add(kw)

            info = kd_box.get("keyword_info") or {}
            props = kd_box.get("keyword_properties") or {}
            serp_el = raw.get("ranked_serp_element") or {}
            serp_item = serp_el.get("serp_item") or {}

            rank_raw = serp_item.get("rank_absolute") or serp_item.get("rank_group")
            rank_val = int(rank_raw) if rank_raw is not None else None
            rel_url = str(serp_item.get("relative_url") or serp_item.get("urlpath") or "/").strip()
            full_url = str(serp_item.get("url") or "").strip()
            if not rel_url.startswith("/"):
                rel_url = (urlparse(full_url).path or "/") if full_url else f"/{rel_url}"

            vol_raw = info.get("search_volume")
            vol = int(vol_raw) if vol_raw is not None else None
            cpc = float(info["cpc"]) if info.get("cpc") is not None else None
            kd_raw = props.get("keyword_difficulty") if props.get("keyword_difficulty") is not None else info.get("keyword_difficulty")
            kd_val = int(kd_raw) if kd_raw is not None else None
            comp = info.get("competition_level")
            if comp is None and info.get("competition") is not None:
                comp = str(info["competition"])
            etv_raw = serp_item.get("etv")
            etv = round(float(etv_raw), 2) if etv_raw is not None else None

            items.append({
                "keyword": kw[:120],
                "target_path": (rel_url or "/")[:200],
                "intent": "commercial",
                "target_country": (country or "US").upper()[:8],
                "source": "dataforseo_ranked",
                "search_volume": vol,
                "cpc_usd": cpc,
                "keyword_difficulty": kd_val,
                "competition_level": str(comp) if comp is not None else None,
                "google_rank": rank_val,
                "ranking_url": full_url[:500] if full_url else None,
                "est_traffic": etv,
            })
        return items, round(cost, 6)
    finally:
        if owns:
            http_client.close()


def fetch_batch_search_volume(
    keywords: list[str],
    settings: Settings,
    *,
    country: str = "US",
    client: httpx.Client | None = None,
) -> tuple[dict[str, dict[str, Any]], float]:
    if not settings.dataforseo_enabled:
        return {}, 0.0
    cleaned: list[str] = []
    seen: set[str] = set()
    for raw in keywords:
        norm = " ".join(str(raw).strip().lower().split())
        if norm and norm not in seen:
            seen.add(norm)
            cleaned.append(norm)
    if not cleaned:
        return {}, 0.0

    loc = _location_code_for_country(country)
    by_kw: dict[str, dict[str, Any]] = {}
    total_cost = 0.0
    owns = client is None
    http_client = client or httpx.Client(timeout=20.0)
    try:
        for start in range(0, len(cleaned), 100):
            batch = cleaned[start : start + 100]
            resp = http_client.post(
                DATAFORSEO_SEARCH_VOLUME_URL,
                auth=(settings.dataforseo_login.strip(), settings.dataforseo_password.strip()),
                json=[{"keywords": batch, "location_code": loc, "language_code": "en"}],
            )
            resp.raise_for_status()
            payload = resp.json()
            total_cost += float(payload.get("cost") or 0.0)
            err = _extract_dfs_error(payload)
            if err:
                logger.warning("DataForSEO search_volume error: %s", err)
                continue
            tasks = payload.get("tasks") or []
            for entry in (tasks[0].get("result") or []) if tasks else []:
                kw = " ".join(str(entry.get("keyword") or "").strip().lower().split())
                if not kw:
                    continue
                comp = entry.get("competition_level")
                if comp is None and entry.get("competition") is not None:
                    comp = str(entry["competition"])
                by_kw[kw] = {
                    "search_volume": int(entry["search_volume"]) if entry.get("search_volume") is not None else None,
                    "cpc_usd": float(entry["cpc"]) if entry.get("cpc") is not None else None,
                    "competition_level": str(comp) if comp is not None else None,
                }
        return by_kw, round(total_cost, 6)
    finally:
        if owns:
            http_client.close()


def _host_matches_site(url: str, site_domains: list[str]) -> bool:
    host = (urlparse(url).hostname or "").lower().removeprefix("www.")
    if not host:
        return False
    allowed = {
        str(d).strip().lower().removeprefix("https://").removeprefix("http://").split("/", 1)[0].split(":", 1)[0].removeprefix("www.")
        for d in (site_domains or [])
        if str(d).strip()
    }
    return any(host == dom or host.endswith(f".{dom}") for dom in allowed if dom)


def fetch_serper_rank(
    keyword: str,
    site_domains: list[str],
    settings: Settings,
    *,
    country: str = "US",
    num: int = 20,
    client: httpx.Client | None = None,
) -> dict[str, Any]:
    if not settings.serper_enabled:
        raise ValueError("SERPER_API_KEY is not configured")
    owns = client is None
    http_client = client or httpx.Client(timeout=15.0)
    try:
        resp = http_client.post(
            SERPER_SEARCH_URL,
            headers={"X-API-KEY": settings.serper_api_key.strip(), "Content-Type": "application/json"},
            json={"q": keyword, "gl": (country or "US").strip().lower(), "hl": "en", "num": num},
        )
        resp.raise_for_status()
        data = resp.json()

        google_rank: int | None = None
        ranking_url: str | None = None
        ranking_path: str | None = None
        competitors: list[dict[str, Any]] = []

        for idx, entry in enumerate(data.get("organic") or [], start=1):
            link = str(entry.get("link") or "").strip()
            pos = int(entry.get("position") or idx)
            dom = (urlparse(link).hostname or "").lower().removeprefix("www.")
            if _host_matches_site(link, site_domains):
                if google_rank is None:
                    google_rank = pos
                    ranking_url = link[:500]
                    ranking_path = urlparse(link).path or "/"
            elif dom and len(competitors) < 3:
                competitors.append({
                    "position": pos,
                    "domain": dom,
                    "title": str(entry.get("title") or "")[:140],
                    "link": link[:300],
                })

        paa_questions = [
            {
                "question": str(q.get("question") or "")[:200],
                "snippet": str(q.get("snippet") or "")[:240],
            }
            for q in (data.get("peopleAlsoAsk") or [])[:6]
            if q.get("question")
        ]

        return {
            "google_rank": google_rank,
            "ranking_url": ranking_url,
            "ranking_path": ranking_path,
            "top_competitors": competitors,
            "paa_questions": paa_questions,
        }
    finally:
        if owns:
            http_client.close()


# ---------------- Google Search Console OAuth Client ----------------


def exchange_gsc_refresh_token(
    refresh_token: str,
    settings: Settings,
    client: httpx.Client | None = None,
) -> str:
    owns = client is None
    http_client = client or httpx.Client(timeout=12.0)
    try:
        resp = http_client.post(
            "https://oauth2.googleapis.com/token",
            data={
                "client_id": settings.google_client_id.strip(),
                "client_secret": settings.google_client_secret.strip(),
                "refresh_token": refresh_token,
                "grant_type": "refresh_token",
            },
        )
        if resp.status_code != 200:
            raise GscApiError("token_refresh_failed", f"Google OAuth refresh failed (HTTP {resp.status_code})")
        tok = resp.json().get("access_token")
        if not tok:
            raise GscApiError("token_missing", "Google OAuth did not return an access_token")
        return str(tok)
    finally:
        if owns:
            http_client.close()


def _parse_google_api_error(resp: httpx.Response) -> GscApiError:
    msg = f"Google Search Console HTTP {resp.status_code}"
    code = "gsc_error"
    try:
        err = resp.json().get("error") or {}
        msg = str(err.get("message") or msg)
        reasons = [str(e.get("reason") or "") for e in (err.get("errors") or [])]
        if (
            resp.status_code == 403
            and (
                "accessNotConfigured" in reasons
                or "SERVICE_DISABLED" in msg
                or "has not been used in project" in msg.lower()
                or "it is disabled" in msg.lower()
            )
        ):
            code = "api_not_enabled"
    except Exception:
        pass
    return GscApiError(code, msg[:300])


def list_gsc_properties(
    access_token: str,
    client: httpx.Client | None = None,
) -> list[dict[str, str]]:
    owns = client is None
    http_client = client or httpx.Client(timeout=12.0)
    try:
        resp = http_client.get(
            GSC_SITES_URL,
            headers={"Authorization": f"Bearer {access_token}"},
        )
        if resp.status_code >= 400:
            raise _parse_google_api_error(resp)
        entries = resp.json().get("siteEntry") or []
        return [
            {
                "site_url": str(e.get("siteUrl") or ""),
                "permission_level": str(e.get("permissionLevel") or ""),
            }
            for e in entries
            if e.get("siteUrl")
        ]
    finally:
        if owns:
            http_client.close()


def match_gsc_property(properties: list[dict[str, str]], domains: list[str]) -> str:
    verified = [p["site_url"] for p in properties if p.get("permission_level") != "siteUnverifiedUser"]
    pool = verified or [p["site_url"] for p in properties]
    if not pool:
        return ""
    clean_doms = [
        str(d).strip().lower().removeprefix("https://").removeprefix("http://").split("/", 1)[0].removeprefix("www.")
        for d in (domains or [])
        if str(d).strip()
    ]
    for dom in clean_doms:
        candidates = (f"sc-domain:{dom}", f"https://{dom}/", f"https://www.{dom}/", f"http://{dom}/")
        for cand in candidates:
            for p_url in pool:
                if p_url.lower() == cand.lower():
                    return p_url
    return pool[0]


def fetch_gsc_search_analytics(
    access_token: str,
    property_url: str,
    *,
    days: int = 28,
    row_limit: int = 500,
    client: httpx.Client | None = None,
) -> list[dict[str, Any]]:
    if not property_url:
        return []
    end_date = datetime.now(timezone.utc).date()
    start_date = end_date - timedelta(days=days)
    owns = client is None
    http_client = client or httpx.Client(timeout=20.0)
    try:
        url = f"{GSC_SITES_URL}/{quote(property_url, safe='')}/searchAnalytics/query"
        resp = http_client.post(
            url,
            headers={"Authorization": f"Bearer {access_token}"},
            json={
                "startDate": start_date.isoformat(),
                "endDate": end_date.isoformat(),
                "dimensions": ["query", "page"],
                "rowLimit": row_limit,
            },
        )
        if resp.status_code >= 400:
            raise _parse_google_api_error(resp)
        raw_rows = resp.json().get("rows") or []
        out: list[dict[str, Any]] = []
        for row in raw_rows:
            keys = row.get("keys") or []
            if not keys:
                continue
            query_str = str(keys[0] or "").strip()
            if not query_str:
                continue
            raw_page = str(keys[1] if len(keys) > 1 else "/").strip()
            path = (urlparse(raw_page).path or "/") if "://" in raw_page else (raw_page if raw_page.startswith("/") else f"/{raw_page}")
            out.append({
                "query": query_str[:200],
                "page": path[:200],
                "clicks": int(row.get("clicks") or 0),
                "impressions": int(row.get("impressions") or 0),
                "ctr": round(float(row.get("ctr") or 0.0), 4),
                "position": round(float(row.get("position") or 0.0), 2),
            })
        return out
    finally:
        if owns:
            http_client.close()
