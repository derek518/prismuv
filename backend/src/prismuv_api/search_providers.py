from __future__ import annotations

import ipaddress
import logging
from datetime import date, datetime, timedelta, timezone
from typing import Any
from urllib.parse import quote, urlparse
from zoneinfo import ZoneInfo

import httpx

from prismuv_api.config import Settings

logger = logging.getLogger(__name__)

DATAFORSEO_SEARCH_VOLUME_URL = "https://api.dataforseo.com/v3/keywords_data/google_ads/search_volume/live"
DATAFORSEO_RANKED_KEYWORDS_URL = "https://api.dataforseo.com/v3/dataforseo_labs/google/ranked_keywords/live"
DATAFORSEO_SERP_ADVANCED_URL = "https://api.dataforseo.com/v3/serp/google/organic/live/advanced"
DATAFORSEO_CHATGPT_LIVE_URL = "https://api.dataforseo.com/v3/ai_optimization/chat_gpt/llm_responses/live"
SERPER_SEARCH_URL = "https://google.serper.dev/search"
PERPLEXITY_CHAT_URL = "https://api.perplexity.ai/chat/completions"
GSC_SITES_URL = "https://www.googleapis.com/webmasters/v3/sites"

_THIRD_PARTY_AUTHORITY_DOMAINS = {
    "reddit.com",
    "g2.com",
    "producthunt.com",
    "github.com",
    "medium.com",
    "youtube.com",
    "dev.to",
    "substack.com",
    "quora.com",
    "capterra.com",
    "trustradius.com",
    "news.ycombinator.com",
    "linkedin.com",
    "stackoverflow.com",
    "wikipedia.org",
    "forbes.com",
    "techcrunch.com",
    "zapier.com",
    "alternativeto.net",
    "sourceforge.net",
}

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
    had_error = False
    last_err = ""
    owns = client is None
    http_client = client or httpx.Client(timeout=20.0)
    try:
        for start in range(0, len(cleaned), 700):
            batch = cleaned[start : start + 700]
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
                had_error = True
                last_err = err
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
        if had_error and not by_kw:
            raise RuntimeError(f"DataForSEO search_volume error: {last_err}")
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


def _build_rank_result(
    organic_entries: list[dict[str, Any]],
    paa_entries: list[dict[str, str]],
    site_domains: list[str],
) -> dict[str, Any]:
    google_rank: int | None = None
    ranking_url: str | None = None
    ranking_path: str | None = None
    competitors: list[dict[str, Any]] = []

    for idx, entry in enumerate(organic_entries, start=1):
        link = str(entry.get("link") or "").strip()
        if not link:
            continue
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

    return {
        "google_rank": google_rank,
        "ranking_url": ranking_url,
        "ranking_path": ranking_path,
        "top_competitors": competitors,
        "paa_questions": paa_entries[:6],
        "_raw_cache": {
            "organic": organic_entries[:20],
            "paa_questions": paa_entries[:6],
        },
    }


def analyze_cached_serp_for_site(
    raw_cache: dict[str, Any],
    site_domains: list[str],
) -> dict[str, Any]:
    return _build_rank_result(
        list(raw_cache.get("organic") or []),
        list(raw_cache.get("paa_questions") or []),
        site_domains,
    )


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

        organic_entries = [
            {
                "position": int(entry.get("position") or idx),
                "link": str(entry.get("link") or "").strip(),
                "title": str(entry.get("title") or ""),
            }
            for idx, entry in enumerate(data.get("organic") or [], start=1)
        ]
        paa_questions = [
            {
                "question": str(q.get("question") or "")[:200],
                "snippet": str(q.get("snippet") or "")[:240],
            }
            for q in (data.get("peopleAlsoAsk") or [])[:6]
            if q.get("question")
        ]
        return _build_rank_result(organic_entries, paa_questions, site_domains)
    finally:
        if owns:
            http_client.close()


def fetch_dataforseo_rank(
    keyword: str,
    site_domains: list[str],
    settings: Settings,
    *,
    country: str = "US",
    num: int = 20,
    client: httpx.Client | None = None,
) -> tuple[dict[str, Any], float]:
    if not settings.dataforseo_enabled:
        raise ValueError("DataForSEO credentials are not configured")
    loc = _location_code_for_country(country)
    depth = min(max(int(num), 10), 30)
    body = [
        {
            "keyword": keyword,
            "location_code": loc,
            "language_code": "en",
            "depth": depth,
            "device": "desktop",
        }
    ]
    owns = client is None
    http_client = client or httpx.Client(timeout=30.0)
    try:
        resp = http_client.post(
            DATAFORSEO_SERP_ADVANCED_URL,
            auth=(settings.dataforseo_login.strip(), settings.dataforseo_password.strip()),
            json=body,
        )
        resp.raise_for_status()
        payload = resp.json()
        tasks = payload.get("tasks") or []
        cost = float((tasks[0].get("cost") if tasks else None) or payload.get("cost") or 0.002)
        err = _extract_dfs_error(payload)
        if err:
            raise RuntimeError(err)
        res_list = (tasks[0].get("result") or []) if tasks else []
        raw_items = (res_list[0].get("items") or []) if res_list else []

        organic_entries: list[dict[str, Any]] = []
        paa_questions: list[dict[str, str]] = []
        for entry in raw_items:
            if not isinstance(entry, dict):
                continue
            etype = str(entry.get("type") or "").lower()
            if etype == "organic":
                link = str(entry.get("url") or "").strip()
                if link:
                    organic_entries.append({
                        "position": int(entry.get("rank_group") or entry.get("rank_absolute") or (len(organic_entries) + 1)),
                        "link": link,
                        "title": str(entry.get("title") or ""),
                    })
            elif etype == "people_also_ask":
                for q_item in entry.get("items") or []:
                    if not isinstance(q_item, dict):
                        continue
                    q_txt = str(q_item.get("title") or "").strip()
                    if not q_txt:
                        continue
                    expanded = q_item.get("expanded_element") or []
                    first_exp = expanded[0] if expanded and isinstance(expanded[0], dict) else {}
                    paa_questions.append({
                        "question": q_txt[:200],
                        "snippet": str(first_exp.get("description") or "")[:240],
                    })

        return _build_rank_result(organic_entries, paa_questions, site_domains), round(cost, 6)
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
    return ""


def fetch_gsc_search_analytics(
    access_token: str,
    property_url: str,
    *,
    days: int = 28,
    row_limit: int = 25000,
    max_rows: int = 2000,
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
        merged: dict[tuple[str, str], dict[str, Any]] = {}
        for row in raw_rows:
            keys = row.get("keys") or []
            if not keys:
                continue
            query_str = str(keys[0] or "").strip()
            if not query_str:
                continue
            raw_page = str(keys[1] if len(keys) > 1 else "/").strip()
            path = (urlparse(raw_page).path or "/") if "://" in raw_page else (raw_page if raw_page.startswith("/") else f"/{raw_page}")
            clicks = int(row.get("clicks") or 0)
            impressions = int(row.get("impressions") or 0)
            position = float(row.get("position") or 0.0)
            norm_q = query_str[:200]
            norm_path = path[:200]
            key = (norm_q.lower(), norm_path)
            bucket = merged.get(key)
            if bucket is None:
                merged[key] = {
                    "query": norm_q,
                    "page": norm_path,
                    "clicks": clicks,
                    "impressions": impressions,
                    "_pos_weight_sum": position * impressions,
                    "_pos_fallback_sum": position,
                    "_pos_fallback_count": 1,
                }
            else:
                bucket["clicks"] += clicks
                bucket["impressions"] += impressions
                bucket["_pos_weight_sum"] += position * impressions
                bucket["_pos_fallback_sum"] += position
                bucket["_pos_fallback_count"] += 1

        out: list[dict[str, Any]] = []
        for bucket in merged.values():
            impressions = bucket["impressions"]
            clicks = bucket["clicks"]
            if impressions > 0:
                avg_pos = bucket["_pos_weight_sum"] / impressions
                ctr_val = clicks / impressions
            else:
                avg_pos = bucket["_pos_fallback_sum"] / max(1, bucket["_pos_fallback_count"])
                ctr_val = 0.0
            out.append({
                "query": bucket["query"],
                "page": bucket["page"],
                "clicks": clicks,
                "impressions": impressions,
                "ctr": round(ctr_val, 4),
                "position": round(avg_pos, 2),
            })

        out.sort(key=lambda r: (-r["clicks"], -r["impressions"], r["position"], r["query"].lower()))
        return out[:max_rows]
    finally:
        if owns:
            http_client.close()


def fetch_gsc_ai_performance(
    access_token: str,
    property_url: str,
    *,
    days: int = 7,
    client: httpx.Client | None = None,
) -> dict[str, Any]:
    """Compare property totals, never sums of page rows, on the same finalized PT dates."""
    if not property_url or not 1 <= days <= 90:
        raise ValueError("Missing GSC property or unsupported window")
    today = datetime.now(ZoneInfo("America/Los_Angeles")).date()
    one = timedelta(days=1)
    url = f"{GSC_SITES_URL}/{quote(property_url, safe='')}/searchAnalytics/query"
    http = client or httpx.Client(timeout=8.0)

    def query(scope: str, start: date, end: date, dimension: str = "", state: str = "final"):
        body = {
            "type": "web", "scope": scope, "dataState": state,
            "startDate": start.isoformat(), "endDate": end.isoformat(),
            "rowLimit": 25000 if dimension == "page" else 100,
        }
        if dimension:
            body["dimensions"] = [dimension]
        response = http.post(url, headers={"Authorization": f"Bearer {access_token}"}, json=body)
        if response.status_code != 200:
            raise _parse_google_api_error(response)
        data = response.json()
        if not isinstance(data, dict) or "error" in data:
            raise ValueError("Unexpected Google response")
        return data

    def metrics(row: dict[str, Any]) -> dict[str, Any]:
        clicks, impressions, ctr = int(row["clicks"]), int(row["impressions"]), float(row["ctr"])
        if min(clicks, impressions) < 0 or not 0 <= ctr <= 1:
            raise ValueError("Invalid Google metrics")
        return {"clicks": clicks, "impressions": impressions, "ctr": ctr}

    try:
        end = today - one
        for scope in ("overall", "generativeAi"):
            meta = query(scope, today - timedelta(days=14), today, "date", "all").get("metadata") or {}
            incomplete = meta.get("firstIncompleteDate") or meta.get("first_incomplete_date")
            # Use a conservative lag when Google omits freshness metadata.
            end = min(end, date.fromisoformat(incomplete) - one if incomplete else today - 3 * one)
        start = end - timedelta(days=days - 1)
        if start < date(2026, 5, 18):
            raise GscApiError("no_data", "The selected window precedes generative AI reporting")

        def totals(scope: str):
            rows = query(scope, start, end).get("rows")
            if not rows:
                raise GscApiError("no_data", "Google did not return property totals")
            return metrics(rows[0])

        overall = totals("overall")
        ai = totals("generativeAi")
        daily = [
            {"date": row["keys"][0], **metrics(row)}
            for row in query("generativeAi", start, end, "date").get("rows", [])
        ]
        # Omit parameterized URLs rather than merging distinct URLs into a misleading row.
        # The independently queried property totals still include these impressions.
        pages = []
        for row in query("generativeAi", start, end, "page").get("rows", []):
            page = row["keys"][0]
            parsed = urlparse(page)
            if parsed.scheme not in {"http", "https"} or not parsed.hostname:
                continue
            if parsed.query or parsed.fragment or parsed.params or parsed.username is not None:
                continue
            pages.append({"page": page, **metrics(row)})
        return {
            "start_date": start.isoformat(), "end_date": end.isoformat(),
            "overall": overall, "generative_ai": ai,
            "daily": sorted(daily, key=lambda r: r["date"]),
            "pages": sorted(pages, key=lambda r: (-r["impressions"], -r["clicks"], r["page"]))[:20],
        }
    finally:
        if client is None:
            http.close()


def fetch_gsc_site_totals(
    access_token: str,
    property_url: str,
    *,
    days: int = 28,
    client: httpx.Client | None = None,
) -> dict[str, Any] | None:
    if not property_url:
        return None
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
            },
        )
        if resp.status_code >= 400:
            raise _parse_google_api_error(resp)
        rows = resp.json().get("rows") or []
        if not rows:
            return {
                "total_impressions": 0,
                "total_clicks": 0,
                "avg_ctr": 0.0,
                "avg_position": 0.0,
            }
        row = rows[0]
        return {
            "total_impressions": int(row.get("impressions") or 0),
            "total_clicks": int(row.get("clicks") or 0),
            "avg_ctr": round(float(row.get("ctr") or 0.0), 4),
            "avg_position": round(float(row.get("position") or 0.0), 2),
        }
    finally:
        if owns:
            http_client.close()


# ---------------- AI Answer Citation & Share-of-Voice Engine ----------------


def _extract_domain(url: str) -> str:
    host = (urlparse(url).hostname or "").lower().removeprefix("www.")
    if not host and "://" not in (url or ""):
        host = str(url or "").strip().lower().split("/", 1)[0].split(":", 1)[0].removeprefix("www.")
    return host


def _is_third_party_authority(dom: str) -> bool:
    if not dom:
        return False
    return any(dom == auth or dom.endswith(f".{auth}") for auth in _THIRD_PARTY_AUTHORITY_DOMAINS)


def _normalize_brand_terms(
    site_domains: list[str],
    brand_terms: list[str] | None = None,
    site_name: str = "",
) -> list[str]:
    terms: list[str] = []
    seen: set[str] = set()

    def _add(val: str) -> None:
        clean = " ".join(str(val or "").strip().lower().split())
        if len(clean) >= 3 and clean not in seen:
            seen.add(clean)
            terms.append(clean)

    for raw in brand_terms or []:
        _add(raw)
    if site_name:
        _add(site_name)
    for d in site_domains or []:
        dom = _extract_domain(d)
        if dom:
            _add(dom)
            stem = dom.split(".")[0]
            if len(stem) >= 3:
                _add(stem)
    return terms


def _collect_text_blocks(node: Any, parts: list[str]) -> None:
    if isinstance(node, str):
        s = node.strip()
        if s:
            parts.append(s)
        return
    if isinstance(node, list):
        for item in node:
            _collect_text_blocks(item, parts)
        return
    if isinstance(node, dict):
        for k in ("title", "snippet", "text", "content", "answer"):
            v = node.get(k)
            if isinstance(v, str) and v.strip():
                parts.append(v.strip())
        for k in ("list", "items", "textBlocks", "children"):
            if k in node and node[k]:
                _collect_text_blocks(node[k], parts)


def _extract_serper_ai_overview(data: dict[str, Any]) -> tuple[str, list[dict[str, str]]]:
    text_parts: list[str] = []
    cited_sources: list[dict[str, str]] = []
    seen_urls: set[str] = set()

    def _add_source(url: str, title: str = "", domain: str = "") -> None:
        u = str(url or "").strip()
        if not u or not u.startswith(("http://", "https://")) or u in seen_urls:
            return
        seen_urls.add(u)
        cited_sources.append({
            "url": u[:500],
            "title": str(title or "")[:180],
            "domain": (domain or _extract_domain(u))[:120],
        })

    aio = data.get("aiOverview")
    if isinstance(aio, dict):
        for key in ("content", "snippet", "text", "answer"):
            val = aio.get(key)
            if isinstance(val, str) and val.strip():
                text_parts.append(val.strip())
        if aio.get("textBlocks"):
            _collect_text_blocks(aio["textBlocks"], text_parts)
        for src_key in ("sources", "references", "links"):
            for src in aio.get(src_key) or []:
                if isinstance(src, str):
                    _add_source(src)
                elif isinstance(src, dict):
                    _add_source(
                        src.get("link") or src.get("url") or src.get("sourceLink") or "",
                        src.get("title") or src.get("name") or "",
                        src.get("domain") or "",
                    )

    ab = data.get("answerBox")
    if isinstance(ab, dict):
        for key in ("title", "answer", "snippet"):
            val = ab.get(key)
            if isinstance(val, str) and val.strip():
                text_parts.append(val.strip())
        if ab.get("link"):
            _add_source(
                ab.get("link") or "",
                ab.get("title") or ab.get("displayedLink") or "",
            )

    combined = " ".join(text_parts)
    return combined, cited_sources


def _analyze_citation_payload(
    ai_text: str,
    cited_sources: list[dict[str, str]],
    organic_items: list[dict[str, Any]],
    site_domains: list[str],
    brand_terms: list[str],
    *,
    engine: str,
    prompt: str,
) -> dict[str, Any]:
    has_ai_answer = bool(ai_text.strip() or cited_sources)
    ai_lower = ai_text.lower()
    brand_mentioned = bool(has_ai_answer and any(term in ai_lower for term in brand_terms))

    domain_cited = False
    citation_rank: int | None = None
    competitor_domains: list[str] = []
    seen_comp: set[str] = set()
    third_party_sources: list[str] = []
    seen_tp: set[str] = set()

    for idx, src in enumerate(cited_sources, start=1):
        u = str(src.get("url") or "")
        dom = _extract_domain(u) or str(src.get("domain") or "").lower().removeprefix("www.")
        if _host_matches_site(u, site_domains):
            domain_cited = True
            brand_mentioned = True
            if citation_rank is None:
                citation_rank = idx
        elif dom:
            if _is_third_party_authority(dom):
                if dom not in seen_tp:
                    seen_tp.add(dom)
                    third_party_sources.append(dom)
            elif dom not in seen_comp:
                seen_comp.add(dom)
                competitor_domains.append(dom)

    organic_rank: int | None = None
    for idx, entry in enumerate(organic_items[:10], start=1):
        link = str(entry.get("link") or "").strip()
        pos = int(entry.get("position") or idx)
        dom = _extract_domain(link)
        if _host_matches_site(link, site_domains):
            if organic_rank is None:
                organic_rank = pos
        elif dom and idx <= 6:
            if _is_third_party_authority(dom):
                if dom not in seen_tp and len(third_party_sources) < 6:
                    seen_tp.add(dom)
                    third_party_sources.append(dom)
            elif dom not in seen_comp and len(competitor_domains) < 6:
                seen_comp.add(dom)
                competitor_domains.append(dom)

    excerpt = " ".join(ai_text.split())[:600]
    if not excerpt and organic_items:
        top = organic_items[0]
        excerpt = " ".join(f"{top.get('title') or ''} — {top.get('snippet') or ''}".split())[:600]

    return {
        "engine": engine,
        "prompt": prompt,
        "has_ai_answer": has_ai_answer,
        "brand_mentioned": brand_mentioned,
        "domain_cited": domain_cited,
        "citation_rank": citation_rank,
        "organic_rank": organic_rank,
        "cited_urls": cited_sources[:12],
        "competitor_domains": competitor_domains[:8],
        "third_party_sources": third_party_sources[:8],
        "answer_excerpt": excerpt,
        "_raw_cache": {
            "ai_text": ai_text[:4000],
            "cited_sources": cited_sources[:15],
            "organic_items": organic_items[:10],
        },
    }


def reanalyze_cached_ai_citation(
    raw_cache: dict[str, Any],
    site_domains: list[str],
    brand_terms: list[str],
    *,
    site_name: str = "",
    engine: str,
    prompt: str,
) -> dict[str, Any]:
    terms = _normalize_brand_terms(site_domains, brand_terms, site_name=site_name)
    parsed = _analyze_citation_payload(
        str(raw_cache.get("ai_text") or ""),
        list(raw_cache.get("cited_sources") or []),
        list(raw_cache.get("organic_items") or []),
        site_domains,
        terms,
        engine=engine,
        prompt=prompt,
    )
    if engine == "chatgpt_web_search":
        parsed["organic_rank"] = None
    return parsed


def run_serper_ai_citation_check(
    prompt: str,
    site_domains: list[str],
    brand_terms: list[str],
    settings: Settings,
    *,
    site_name: str = "",
    country: str = "US",
    engine: str = "google_ai_overview",
    client: httpx.Client | None = None,
) -> dict[str, Any]:
    if not settings.serper_enabled:
        raise ValueError("SERPER_API_KEY is not configured")
    terms = _normalize_brand_terms(site_domains, brand_terms, site_name=site_name)
    owns = client is None
    http_client = client or httpx.Client(timeout=18.0)
    try:
        resp = http_client.post(
            SERPER_SEARCH_URL,
            headers={"X-API-KEY": settings.serper_api_key.strip(), "Content-Type": "application/json"},
            json={"q": prompt, "gl": (country or "US").strip().lower(), "hl": "en", "num": 10},
        )
        resp.raise_for_status()
        data = resp.json()
        ai_text, cited_sources = _extract_serper_ai_overview(data)
        return _analyze_citation_payload(
            ai_text,
            cited_sources,
            data.get("organic") or [],
            site_domains,
            terms,
            engine=engine,
            prompt=prompt,
        )
    finally:
        if owns:
            http_client.close()


def run_dataforseo_ai_overview_check(
    prompt: str,
    site_domains: list[str],
    brand_terms: list[str],
    settings: Settings,
    *,
    site_name: str = "",
    country: str = "US",
    client: httpx.Client | None = None,
) -> tuple[dict[str, Any], float]:
    if not settings.dataforseo_enabled:
        raise ValueError("DataForSEO credentials are not configured")
    terms = _normalize_brand_terms(site_domains, brand_terms, site_name=site_name)
    loc = _location_code_for_country(country)
    body = [
        {
            "keyword": prompt[:300],
            "location_code": loc,
            "language_code": "en",
            "depth": 10,
            "load_async_ai_overview": True,
        }
    ]
    owns = client is None
    http_client = client or httpx.Client(timeout=55.0)
    try:
        resp = http_client.post(
            DATAFORSEO_SERP_ADVANCED_URL,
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
        res_list = (tasks[0].get("result") or []) if tasks else []
        raw_items = (res_list[0].get("items") or []) if res_list else []

        ai_text_parts: list[str] = []
        cited_sources: list[dict[str, str]] = []
        seen_urls: set[str] = set()
        organic_items: list[dict[str, Any]] = []

        def _add_ref(ref: Any) -> None:
            if not isinstance(ref, dict):
                return
            u = str(ref.get("url") or "").strip()
            if not u.startswith(("http://", "https://")) or u in seen_urls:
                return
            seen_urls.add(u)
            cited_sources.append({
                "url": u[:500],
                "title": str(ref.get("title") or ref.get("source") or "")[:180],
                "domain": str(ref.get("domain") or _extract_domain(u))[:120],
            })

        def _walk_aio(node: Any) -> None:
            if isinstance(node, list):
                for entry in node:
                    _walk_aio(entry)
                return
            if not isinstance(node, dict):
                return
            for key in ("markdown", "text", "title"):
                v = node.get(key)
                if isinstance(v, str) and v.strip():
                    ai_text_parts.append(v.strip())
            for r in node.get("references") or []:
                _add_ref(r)
            if node.get("items"):
                _walk_aio(node["items"])

        for entry in raw_items:
            etype = str(entry.get("type") or "").lower()
            if etype == "ai_overview":
                _walk_aio(entry)
            elif etype == "featured_snippet" and not ai_text_parts:
                snippet_txt = " ".join(
                    str(entry.get(k) or "").strip() for k in ("title", "description") if entry.get(k)
                )
                if snippet_txt:
                    ai_text_parts.append(snippet_txt)
                _add_ref({
                    "url": entry.get("url"),
                    "title": entry.get("title"),
                    "domain": entry.get("domain"),
                })
            elif etype == "organic":
                link = str(entry.get("url") or "").strip()
                if link:
                    organic_items.append({
                        "position": int(entry.get("rank_group") or entry.get("rank_absolute") or (len(organic_items) + 1)),
                        "title": str(entry.get("title") or ""),
                        "link": link,
                        "snippet": str(entry.get("description") or ""),
                    })

        parsed = _analyze_citation_payload(
            " ".join(ai_text_parts),
            cited_sources,
            organic_items,
            site_domains,
            terms,
            engine="google_ai_overview",
            prompt=prompt,
        )
        return parsed, round(cost, 6)
    finally:
        if owns:
            http_client.close()


def run_dataforseo_chatgpt_citation_check(
    prompt: str,
    site_domains: list[str],
    brand_terms: list[str],
    settings: Settings,
    *,
    site_name: str = "",
    country: str = "US",
    model_name: str = "gpt-4o-mini",
    client: httpx.Client | None = None,
) -> tuple[dict[str, Any], float]:
    if not settings.dataforseo_enabled:
        raise ValueError("DataForSEO credentials are not configured")
    terms = _normalize_brand_terms(site_domains, brand_terms, site_name=site_name)
    iso = (country or "US").strip().upper()[:2]
    if iso == "UK":
        iso = "GB"
    body = [
        {
            "user_prompt": prompt[:500],
            "model_name": model_name,
            "web_search": True,
            "force_web_search": True,
            "web_search_country_iso_code": iso,
            "max_output_tokens": 450,
        }
    ]
    owns = client is None
    http_client = client or httpx.Client(timeout=45.0)
    try:
        resp = http_client.post(
            DATAFORSEO_CHATGPT_LIVE_URL,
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
        res_list = (tasks[0].get("result") or []) if tasks else []
        first_res = res_list[0] if res_list and isinstance(res_list[0], dict) else {}

        text_parts: list[str] = []
        cited_sources: list[dict[str, str]] = []
        seen_urls: set[str] = set()

        for msg_item in first_res.get("items") or []:
            if not isinstance(msg_item, dict):
                continue
            for sec in msg_item.get("sections") or []:
                if not isinstance(sec, dict):
                    continue
                if isinstance(sec.get("text"), str) and sec["text"].strip():
                    text_parts.append(sec["text"].strip())
                for ann in sec.get("annotations") or []:
                    if not isinstance(ann, dict):
                        continue
                    u = str(ann.get("url") or "").strip()
                    if u.startswith(("http://", "https://")) and u not in seen_urls:
                        seen_urls.add(u)
                        cited_sources.append({
                            "url": u[:500],
                            "title": str(ann.get("title") or "")[:180],
                            "domain": _extract_domain(u)[:120],
                        })

        search_pool: list[dict[str, Any]] = []
        for idx, sr in enumerate(first_res.get("search_results") or [], start=1):
            if isinstance(sr, dict) and str(sr.get("url") or "").startswith(("http://", "https://")):
                search_pool.append({
                    "position": idx,
                    "title": str(sr.get("title") or ""),
                    "link": str(sr.get("url") or "").strip(),
                    "snippet": str(sr.get("description") or sr.get("snippet") or ""),
                })

        parsed = _analyze_citation_payload(
            " ".join(text_parts),
            cited_sources,
            search_pool,
            site_domains,
            terms,
            engine="chatgpt_web_search",
            prompt=prompt,
        )
        # search_results order in ChatGPT is discovery context, not Google SERP organic rank
        parsed["organic_rank"] = None
        return parsed, round(cost, 6)
    finally:
        if owns:
            http_client.close()


def run_perplexity_citation_check(
    prompt: str,
    site_domains: list[str],
    brand_terms: list[str],
    settings: Settings,
    *,
    site_name: str = "",
    client: httpx.Client | None = None,
) -> dict[str, Any]:
    if not settings.perplexity_enabled:
        raise ValueError("PERPLEXITY_API_KEY is not configured")
    terms = _normalize_brand_terms(site_domains, brand_terms, site_name=site_name)
    owns = client is None
    http_client = client or httpx.Client(timeout=25.0)
    try:
        resp = http_client.post(
            PERPLEXITY_CHAT_URL,
            headers={
                "Authorization": f"Bearer {settings.perplexity_api_key.strip()}",
                "Content-Type": "application/json",
            },
            json={
                "model": "sonar",
                "messages": [
                    {
                        "role": "system",
                        "content": "Answer concisely with concrete tool recommendations and cite verified sources.",
                    },
                    {"role": "user", "content": prompt},
                ],
                "max_tokens": 450,
            },
        )
        resp.raise_for_status()
        data = resp.json()
        choices = data.get("choices") or []
        content = ""
        if choices and isinstance(choices[0], dict):
            msg = choices[0].get("message") or {}
            content = str(msg.get("content") or "")

        cited_sources: list[dict[str, str]] = []
        seen_u: set[str] = set()
        for raw_u in data.get("citations") or []:
            u = str(raw_u or "").strip()
            if u.startswith(("http://", "https://")) and u not in seen_u:
                seen_u.add(u)
                cited_sources.append({"url": u[:500], "title": "", "domain": _extract_domain(u)[:120]})
        for sr in data.get("search_results") or []:
            if isinstance(sr, dict):
                u = str(sr.get("url") or "").strip()
                if u.startswith(("http://", "https://")) and u not in seen_u:
                    seen_u.add(u)
                    cited_sources.append({
                        "url": u[:500],
                        "title": str(sr.get("title") or "")[:180],
                        "domain": _extract_domain(u)[:120],
                    })

        return _analyze_citation_payload(
            content,
            cited_sources,
            [],
            site_domains,
            terms,
            engine="perplexity_sonar",
            prompt=prompt,
        )
    finally:
        if owns:
            http_client.close()


def generate_buyer_prompts(
    site: dict[str, Any],
    keywords: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    name = str(site.get("name") or "").strip()
    domains = site.get("domains") or []
    primary = _extract_domain(domains[0]) if domains else ""
    brand = name or primary.split(".")[0] or "this tool"
    brand_terms = _normalize_brand_terms(domains, [], site_name=name)

    prompts: list[dict[str, Any]] = []
    seen: set[str] = set()

    def _add(p: str, topic: str = "") -> None:
        clean = " ".join(p.split())[:220]
        if clean and clean.lower() not in seen:
            seen.add(clean.lower())
            prompts.append({"prompt": clean, "topic_keyword": topic[:120], "brand_terms": brand_terms})

    ranked_kws = sorted(
        keywords or [],
        key=lambda k: (int(k.get("search_volume") or 0), int(k.get("clean_uv") or 0)),
        reverse=True,
    )
    for kw in ranked_kws[:3]:
        k_str = str(kw.get("keyword") or "").strip()
        if not k_str:
            continue
        if k_str.lower().startswith(("best ", "top ", "how to ")):
            _add(k_str, k_str)
        else:
            _add(f"best {k_str} online tool", k_str)
            if len(prompts) < 4:
                _add(f"how to {k_str} without uploading files" if "pdf" in k_str.lower() or "image" in k_str.lower() else f"best {k_str} software tools", k_str)

    if brand:
        _add(f"what is {brand} and is it worth using", brand.lower())
        _add(f"best alternatives to {brand}", brand.lower())

    return prompts[:6]
