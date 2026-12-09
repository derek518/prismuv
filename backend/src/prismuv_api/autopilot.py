from __future__ import annotations

from datetime import datetime, timedelta, timezone
import hashlib
import logging
from typing import Any
from urllib.parse import urlparse

import httpx

from prismuv_api.config import Settings
from prismuv_api.db import PrismRepository
from prismuv_api.geo_audit import run_live_geo_audit, run_sitemap_batch_geo_audit
from prismuv_api.plans import get_plan_limits
from prismuv_api.search_providers import (
    fetch_batch_search_volume,
    generate_buyer_prompts,
    reanalyze_cached_ai_citation,
    run_dataforseo_ai_overview_check,
    run_serper_ai_citation_check,
)
from prismuv_api.security import safe_http_request, validate_public_http_url

logger = logging.getLogger(__name__)

GEO_INTERVAL_DAYS = 7
INDEXNOW_INTERVAL_DAYS = 14
AI_INTERVAL_DAYS = 14
VOLUME_INTERVAL_DAYS = 30
MAX_AI_PROMPTS_PER_RUN = 4


def _norm_text(text: Any) -> str:
    return " ".join(str(text or "").strip().lower().split())


def _parse_iso_dt(raw: Any) -> datetime | None:
    if not raw:
        return None
    if isinstance(raw, datetime):
        return raw if raw.tzinfo is not None else raw.replace(tzinfo=timezone.utc)
    try:
        dt = datetime.fromisoformat(str(raw).replace("Z", "+00:00"))
        return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)
    except Exception:
        return None


def _latest_dt(*raws: Any) -> datetime | None:
    best: datetime | None = None
    for raw in raws:
        dt = _parse_iso_dt(raw)
        if dt is not None and (best is None or dt > best):
            best = dt
    return best


def _latest_iso(*raws: Any) -> str | None:
    dt = _latest_dt(*raws)
    return dt.isoformat() if dt is not None else None


def _days_since_iso(raw: Any, now: datetime | None = None) -> float | None:
    dt = _parse_iso_dt(raw)
    if dt is None:
        return None
    ref = now or datetime.now(timezone.utc)
    return max(0.0, (ref - dt).total_seconds() / 86400.0)


def _next_scheduler_window_iso(now: datetime | None = None) -> str:
    ref = now or datetime.now(timezone.utc)
    candidate = ref.replace(hour=3, minute=30, second=0, microsecond=0)
    if candidate <= ref:
        candidate = candidate + timedelta(days=1)
    return candidate.isoformat()


def _next_due_iso(
    last_raw: Any,
    interval_days: int,
    active: bool,
    now: datetime | None = None,
) -> str | None:
    if not active:
        return None
    ref = now or datetime.now(timezone.utc)
    last_dt = _parse_iso_dt(last_raw)
    if last_dt is None:
        return _next_scheduler_window_iso(ref)
    target = last_dt + timedelta(days=interval_days)
    if target <= ref:
        return _next_scheduler_window_iso(ref)
    return target.isoformat()


def normalize_autopilot_config(
    raw: dict[str, Any] | None,
    *,
    plan: str = "free",
    role: str = "user",
    now: datetime | None = None,
    latest_geo_at: Any = None,
    latest_sitemap_at: Any = None,
    latest_ai_at: Any = None,
) -> dict[str, Any]:
    """Normalize per-site Option-B autopilot settings, unified cooldowns & budget caps."""
    src = raw if isinstance(raw, dict) else {}
    ref = now or datetime.now(timezone.utc)
    plan_norm = (plan or "free").strip().lower() or "free"
    role_norm = (role or "user").strip().lower() or "user"
    paid_tier_eligible = (role_norm == "admin") or (plan_norm in {"pro", "enterprise"})

    enabled = True if src.get("enabled") is None else bool(src.get("enabled"))
    weekly_geo_sitemap = True if src.get("weekly_geo_sitemap") is None else bool(src.get("weekly_geo_sitemap"))
    paid_intel_enabled = True if src.get("paid_intel_enabled") is None else bool(src.get("paid_intel_enabled"))

    last_geo = _latest_iso(src.get("last_geo_auto_at"), latest_geo_at, latest_sitemap_at)
    last_ix = _latest_iso(src.get("last_indexnow_auto_at"))
    last_ai = _latest_iso(src.get("last_ai_auto_at"), latest_ai_at)
    last_vol = _latest_iso(src.get("last_volume_auto_at"))

    paid_active = bool(enabled and paid_intel_enabled and paid_tier_eligible)
    est_monthly_usd = (
        round((30.0 / AI_INTERVAL_DAYS) * MAX_AI_PROMPTS_PER_RUN * 0.004 + 0.01, 2)
        if paid_active
        else 0.0
    )

    return {
        "enabled": enabled,
        "weekly_geo_sitemap": weekly_geo_sitemap,
        "paid_intel_enabled": paid_intel_enabled,
        "paid_tier_eligible": paid_tier_eligible,
        "plan": plan_norm,
        "daily_schedule_utc": "03:30",
        "geo_interval_days": GEO_INTERVAL_DAYS,
        "ai_interval_days": AI_INTERVAL_DAYS,
        "volume_interval_days": VOLUME_INTERVAL_DAYS,
        "max_ai_prompts_per_run": MAX_AI_PROMPTS_PER_RUN,
        "last_geo_auto_at": last_geo,
        "last_indexnow_auto_at": last_ix,
        "last_indexnow_url_hash": str(src.get("last_indexnow_url_hash") or ""),
        "last_ai_auto_at": last_ai,
        "last_volume_auto_at": last_vol,
        "last_auto_summary": str(src.get("last_auto_summary") or ""),
        "next_geo_auto_at": _next_due_iso(last_geo, GEO_INTERVAL_DAYS, bool(enabled and weekly_geo_sitemap), ref),
        "next_ai_auto_at": _next_due_iso(last_ai, AI_INTERVAL_DAYS, paid_active, ref),
        "next_volume_auto_at": _next_due_iso(last_vol, VOLUME_INTERVAL_DAYS, paid_active, ref),
        "est_monthly_usd": est_monthly_usd,
        "guards": {
            "active_sites_only": True,
            "low_cost_engines_only": True,
            "global_cache_first": True,
            "budget_cap_protected": True,
        },
    }


def _sort_sites_paid_first(
    sites: list[dict[str, Any]],
    now: datetime,
) -> list[tuple[dict[str, Any], dict[str, Any]]]:
    """Prioritize paying/admin sites so Free sites cannot starve Paid sites or miss cache warm-ups."""
    paired: list[tuple[dict[str, Any], dict[str, Any]]] = []
    for s in sites:
        cfg = normalize_autopilot_config(
            s.get("autopilot_config"),
            plan=str(s.get("owner_plan") or "free"),
            role=str(s.get("owner_role") or "user"),
            now=now,
        )
        paired.append((s, cfg))
    paired.sort(key=lambda pair: 1 if (pair[1]["paid_tier_eligible"] and pair[1]["paid_intel_enabled"]) else 0, reverse=True)
    return paired


def _primary_public_origin(domains: list[str] | None) -> tuple[str, str, str] | None:
    for raw in domains or []:
        d = str(raw or "").strip()
        if not d:
            continue
        candidate = d if d.startswith(("http://", "https://")) else f"https://{d}"
        host_guess = (urlparse(candidate).hostname or "").strip().lower()
        if not host_guess or host_guess in {"localhost", "127.0.0.1", "0.0.0.0"} or host_guess.endswith(".local"):
            continue
        try:
            validated = validate_public_http_url(candidate, resolve_dns=True)
        except Exception:
            continue
        parsed = urlparse(validated)
        origin = f"{parsed.scheme}://{parsed.netloc}"
        bare = (parsed.hostname or "").lower().removeprefix("www.")
        return origin, parsed.netloc, bare
    return None


def _resolve_verified_indexnow_key_location(origin: str, key: str) -> str | None:
    """Confirm /indexnow-key.txt or /{key}.txt actually serves the IndexNow key before pinging Bing."""
    clean_key = key.strip()
    if not clean_key:
        return None
    for candidate in (f"{origin}/indexnow-key.txt", f"{origin}/{clean_key}.txt"):
        try:
            resp = safe_http_request(
                "GET",
                candidate,
                headers={"User-Agent": "PrismUV-IndexNow/1.0"},
                timeout=4.0,
                max_redirects=2,
            )
            if int(resp.status_code) == 200 and clean_key in (resp.text or ""):
                return candidate
        except Exception:
            continue
    return None


def _patch_autopilot_safe(repo: PrismRepository, site_id: str, patch: dict[str, Any]) -> None:
    if not patch:
        return
    patch_fn = getattr(repo, "patch_site_autopilot_config", None)
    if callable(patch_fn):
        patch_fn(site_id, patch)


def run_autopilot_geo_and_indexnow(
    repo: PrismRepository,
    settings: Settings,
    *,
    max_sites: int = 40,
) -> dict[str, int]:
    """$0 weekly GEO + Sitemap audit + verified IndexNow + GSC top keyword auto-seeding."""
    list_fn = getattr(repo, "list_all_active_sites_for_autopilot", None)
    if not callable(list_fn):
        return {
            "sites_geo_audited": 0,
            "sites_sitemap_audited": 0,
            "indexnow_submitted": 0,
            "indexnow_skipped_no_key": 0,
            "keywords_seeded": 0,
            "skipped_inactive": 0,
            "errors": 0,
        }

    stats = {
        "sites_geo_audited": 0,
        "sites_sitemap_audited": 0,
        "indexnow_submitted": 0,
        "indexnow_skipped_no_key": 0,
        "keywords_seeded": 0,
        "skipped_inactive": 0,
        "errors": 0,
    }
    now = datetime.now(timezone.utc)
    processed = 0

    for site, cfg in _sort_sites_paid_first(list_fn(), now):
        if processed >= max_sites:
            break
        if not bool(site.get("has_recent_activity", True)):
            stats["skipped_inactive"] += 1
            continue
        if not cfg["enabled"] or not cfg["weekly_geo_sitemap"]:
            continue

        origin_info = _primary_public_origin(site.get("domains"))
        if origin_info is None:
            continue
        origin, host, bare_host = origin_info
        site_id = site["site_id"]

        hp_getter = getattr(repo, "get_homepage_geo_audit", None)
        hp_audit = hp_getter(site_id) if callable(hp_getter) else None
        sm_lister = getattr(repo, "list_sitemap_geo_runs", None)
        sm_runs = sm_lister(site_id, limit=1) if callable(sm_lister) else []
        sm_prev = sm_runs[0] if sm_runs else None

        last_hp_dt = _latest_dt(cfg.get("last_geo_auto_at"), (hp_audit or {}).get("created_at"))
        last_sm_dt = _latest_dt(cfg.get("last_geo_auto_at"), (sm_prev or {}).get("created_at"))
        days_hp = _days_since_iso(last_hp_dt, now)
        days_sm = _days_since_iso(last_sm_dt, now)

        hp_due = (hp_audit is None) or (days_hp is None) or (days_hp >= GEO_INTERVAL_DAYS)
        sm_due = (sm_prev is None) or (days_sm is None) or (days_sm >= GEO_INTERVAL_DAYS)
        if not hp_due and not sm_due:
            continue

        processed += 1
        now_iso = now.isoformat()
        summary_parts: list[str] = []
        geo_ok = False
        sm_ok = False
        patch_payload: dict[str, Any] = {}

        # 1. Free Homepage GEO Audit (only when due)
        if hp_due:
            try:
                telem = repo.get_site_geo_telemetry(site_id, "/")
                audit = run_live_geo_audit(f"{origin}/", telemetry=telem)
                repo.save_geo_audit(site_id, audit)
                geo_ok = True
                stats["sites_geo_audited"] += 1
                summary_parts.append(f"GEO {audit.get('overall_score', '-')}/100")
            except Exception as exc:
                stats["errors"] += 1
                logger.warning("Autopilot homepage GEO audit skipped for site=%s: %s", site_id, exc)

        # 2. Free Site-Wide Sitemap Audit (only when due)
        sm_result: dict[str, Any] | None = None
        if sm_due:
            try:
                sm_result = run_sitemap_batch_geo_audit(site.get("domains") or [], max_pages=20)
                repo.save_sitemap_geo_run(site_id, sm_result)
                sm_ok = True
                stats["sites_sitemap_audited"] += 1
                summary_parts.append(f"Sitemap {sm_result.get('avg_score', '-')}/100")
            except Exception as exc:
                stats["errors"] += 1
                logger.info("Autopilot sitemap GEO skipped for site=%s: %s", site_id, exc)

        # Preserve retry on complete failure: only stamp last_geo_auto_at if at least one succeeded
        if geo_ok or sm_ok:
            patch_payload["last_geo_auto_at"] = now_iso

        # 3. Verified IndexNow Push (never falsify success when target site lacks key file)
        ix_key = (settings.indexnow_key or "").strip()
        if ix_key and (geo_ok or sm_ok):
            raw_candidates = (
                (sm_result or {}).get("discovered_urls")
                or [p.get("url") for p in ((sm_result or sm_prev or {}).get("pages") or []) if p.get("url")]
            )
            url_list: list[str] = []
            for cand in raw_candidates:
                u = str(cand or "").strip()
                if not u.startswith(("http://", "https://")):
                    continue
                u_host = (urlparse(u).hostname or "").lower().removeprefix("www.")
                if u_host == bare_host and u not in url_list:
                    url_list.append(u)
                if len(url_list) >= 100:
                    break
            if not url_list:
                url_list = [f"{origin}/"]
            url_hash = hashlib.sha256("\n".join(sorted(url_list)).encode("utf-8")).hexdigest()[:24]
            days_ix = _days_since_iso(cfg.get("last_indexnow_auto_at"), now)
            if url_hash != cfg.get("last_indexnow_url_hash") or days_ix is None or days_ix >= INDEXNOW_INTERVAL_DAYS:
                verified_key_loc = _resolve_verified_indexnow_key_location(origin, ix_key)
                if not verified_key_loc:
                    stats["indexnow_skipped_no_key"] += 1
                else:
                    try:
                        ix_resp = httpx.post(
                            "https://api.indexnow.org/indexnow",
                            json={
                                "host": host,
                                "key": ix_key,
                                "keyLocation": verified_key_loc,
                                "urlList": url_list,
                            },
                            headers={"Content-Type": "application/json; charset=utf-8"},
                            timeout=10.0,
                        )
                        if ix_resp.status_code in (200, 202):
                            stats["indexnow_submitted"] += 1
                            patch_payload["last_indexnow_auto_at"] = now_iso
                            patch_payload["last_indexnow_url_hash"] = url_hash
                            summary_parts.append(f"IndexNow {len(url_list)} URLs")
                    except Exception as exc:
                        logger.info("Autopilot IndexNow failed for site=%s: %s", site_id, exc)

        # 4. Free GSC Top Query Auto-Seed when site has < 5 tracked keywords
        try:
            if repo.get_gsc_connection(site_id):
                existing_kws = repo.list_site_keywords(site_id, period="30d")
                if len(existing_kws) < 5:
                    existing_norm = {_norm_text(k.get("keyword")) for k in existing_kws}
                    gsc_rows = repo.list_gsc_queries(site_id, limit=25)
                    top_rows = sorted(
                        gsc_rows,
                        key=lambda r: (int(r.get("impressions") or 0), int(r.get("clicks") or 0)),
                        reverse=True,
                    )
                    seeds: list[dict[str, Any]] = []
                    for row in top_rows:
                        q_raw = str(row.get("query") or "").strip()
                        qn = _norm_text(q_raw)
                        if not qn or qn in existing_norm or len(qn) > 120:
                            continue
                        existing_norm.add(qn)
                        page_path = str(row.get("page") or "/").strip() or "/"
                        if not page_path.startswith("/"):
                            page_path = f"/{page_path}"
                        seeds.append(
                            {
                                "keyword": q_raw[:120],
                                "target_path": page_path[:200],
                                "intent": "commercial",
                                "target_country": "US",
                                "source": "gsc_auto",
                            }
                        )
                        if len(existing_kws) + len(seeds) >= 5:
                            break
                    if seeds:
                        repo.upsert_site_keywords(site_id, seeds)
                        stats["keywords_seeded"] += len(seeds)
        except Exception as exc:
            logger.info("Autopilot GSC keyword auto-seed skipped for site=%s: %s", site_id, exc)

        if summary_parts and patch_payload:
            patch_payload["last_auto_summary"] = " · ".join(summary_parts)[:180]
        _patch_autopilot_safe(repo, site_id, patch_payload)

    return stats


def run_autopilot_consolidated_volumes(
    repo: PrismRepository,
    settings: Settings,
    *,
    max_sites: int = 60,
) -> dict[str, Any]:
    """Monthly cross-site single-batch Search Volume & CPC refresh ($0 cache hydration for all tiers)."""
    list_fn = getattr(repo, "list_all_active_sites_for_autopilot", None)
    if not callable(list_fn):
        return {
            "sites_checked": 0,
            "cache_hydrated": 0,
            "live_keywords_fetched": 0,
            "live_batches": 0,
            "cost_usd": 0.0,
            "skipped_inactive": 0,
            "skipped_budget_or_quota": 0,
        }

    now = datetime.now(timezone.utc)
    stats: dict[str, Any] = {
        "sites_checked": 0,
        "cache_hydrated": 0,
        "live_keywords_fetched": 0,
        "live_batches": 0,
        "cost_usd": 0.0,
        "skipped_inactive": 0,
        "skipped_budget_or_quota": 0,
    }

    due_sites: list[dict[str, Any]] = []
    pending_items: list[dict[str, Any]] = []
    owner_spend_today_cache: dict[str, float] = {}

    for site, cfg in _sort_sites_paid_first(list_fn(), now):
        if len(due_sites) >= max_sites:
            break
        if not bool(site.get("has_recent_activity", True)):
            stats["skipped_inactive"] += 1
            continue
        if not cfg["enabled"]:
            continue
        days_vol = _days_since_iso(cfg.get("last_volume_auto_at"), now)
        if days_vol is not None and days_vol < cfg["volume_interval_days"]:
            continue

        site_id = site["site_id"]
        kws = repo.list_site_keywords(site_id, period="30d")
        missing = [
            kw for kw in kws if kw.get("search_volume") is None and _norm_text(kw.get("keyword"))
        ][:15]
        if not missing:
            continue

        owner_id = str(site.get("owner_user_id") or "")
        role = str(site.get("owner_role") or "user").strip().lower() or "user"
        plan = str(site.get("owner_plan") or "free").strip().lower() or "free"
        paid_live_ok = bool(cfg["paid_tier_eligible"] and cfg["paid_intel_enabled"])

        # Enforce per-owner daily AI spend cap before admitting paid sites to Phase B live batch
        if paid_live_ok and settings.enforce_plan_quotas and role != "admin" and owner_id:
            if owner_id not in owner_spend_today_cache:
                owner_spend_today_cache[owner_id] = repo.get_user_ai_spend_today(owner_id)
            limits = get_plan_limits(plan)
            if owner_spend_today_cache[owner_id] >= float(limits["daily_ai_usd_cap"]):
                paid_live_ok = False
                stats["skipped_budget_or_quota"] += 1

        req_countries: set[str] = set()
        for kw in missing:
            country = str(kw.get("target_country") or "US").strip().upper() or "US"
            nkw = _norm_text(kw["keyword"])
            req_countries.add(country)
            pending_items.append(
                {
                    "site_id": site_id,
                    "owner_user_id": owner_id,
                    "paid_live_ok": paid_live_ok,
                    "kw_id": kw["id"],
                    "norm_kw": nkw,
                    "country": country,
                    "cache_key": f"{country}:{nkw}",
                    "hydrated": False,
                }
            )
        due_sites.append(
            {
                "site": site,
                "cfg": cfg,
                "paid_live_ok": paid_live_ok,
                "missing_count": len(missing),
                "required_countries": req_countries,
            }
        )

    if not pending_items:
        return stats

    stats["sites_checked"] = len(due_sites)
    cache_get = getattr(repo, "get_global_intel_cache_many", None)
    cache_put = getattr(repo, "put_global_intel_cache_many", None)
    all_keys = list({item["cache_key"] for item in pending_items})
    cached_map = cache_get("keyword_volume", all_keys) if callable(cache_get) else {}

    # Phase A: $0 Global 30d Cache Hydration across ALL tiers (Free + Pro + Enterprise)
    for item in pending_items:
        hit = cached_map.get(item["cache_key"])
        if hit is None:
            continue
        item["hydrated"] = True
        if (
            hit.get("search_volume") is not None
            or hit.get("cpc_usd") is not None
            or hit.get("competition_level") is not None
        ):
            repo.update_keyword_serp_enrichment(
                item["site_id"],
                item["kw_id"],
                search_volume=hit.get("search_volume"),
                cpc_usd=hit.get("cpc_usd"),
                competition_level=hit.get("competition_level"),
                update_rank=False,
            )
            stats["cache_hydrated"] += 1

    # Phase B: Cross-site single-batch consolidation ONLY for eligible paid sites
    miss_by_country: dict[str, dict[str, list[str]]] = {}
    for item in pending_items:
        if item["hydrated"] or not item["paid_live_ok"]:
            continue
        grp = miss_by_country.setdefault(item["country"], {"kws": [], "owners": []})
        if item["norm_kw"] not in grp["kws"]:
            grp["kws"].append(item["norm_kw"])
        if item["owner_user_id"] and item["owner_user_id"] not in grp["owners"]:
            grp["owners"].append(item["owner_user_id"])

    fetched_countries: set[str] = set()
    if miss_by_country and settings.dataforseo_enabled:
        _, dfs_spent_today = repo.get_global_provider_usage_today("dataforseo")
        for country, grp in miss_by_country.items():
            unique_kws = grp["kws"]
            owners = grp["owners"]
            if dfs_spent_today >= settings.max_daily_dataforseo_usd:
                stats["skipped_budget_or_quota"] += 1
                logger.info("Autopilot volume batch stopped at global USD cap ($%.2f)", settings.max_daily_dataforseo_usd)
                break
            try:
                by_kw, cost = fetch_batch_search_volume(unique_kws, settings, country=country)
            except Exception as exc:
                logger.warning("Autopilot consolidated volume batch failed (country=%s): %s", country, exc)
                continue

            cost_f = float(cost or 0.0)
            dfs_spent_today += cost_f
            stats["cost_usd"] = round(float(stats["cost_usd"]) + cost_f, 6)
            stats["live_batches"] += 1
            stats["live_keywords_fetched"] += len(unique_kws)
            fetched_countries.add(country)

            # Fair multi-tenant cost allocation across contributing paid owners
            if owners:
                share = round(cost_f / len(owners), 6)
                for idx, oid in enumerate(owners):
                    repo.record_provider_usage(oid, "dataforseo", calls=(1 if idx == 0 else 0), cost_usd=share)
                    owner_spend_today_cache[oid] = owner_spend_today_cache.get(oid, 0.0) + share

            # Positive results cached 30d; confirmed empty misses cached 7d only on valid non-empty batch/billable call
            pos_cache: dict[str, dict[str, Any]] = {}
            neg_cache: dict[str, dict[str, Any]] = {}
            for nkw in unique_kws:
                hit = by_kw.get(nkw)
                if hit is not None:
                    pos_cache[f"{country}:{nkw}"] = hit
                elif bool(by_kw) or cost_f > 0:
                    neg_cache[f"{country}:{nkw}"] = {
                        "search_volume": None,
                        "cpc_usd": None,
                        "competition_level": None,
                    }
            if callable(cache_put):
                if pos_cache:
                    cache_put("keyword_volume", pos_cache, ttl_hours=720, provider="dataforseo")
                if neg_cache:
                    cache_put("keyword_volume", neg_cache, ttl_hours=168, provider="dataforseo")

            # Hydrate ALL sites (both Paid and Free neighbors!) whose keywords were in this fetched country batch
            unique_set = set(unique_kws)
            for item in pending_items:
                if item["hydrated"] or item["country"] != country or item["norm_kw"] not in unique_set:
                    continue
                item["hydrated"] = True
                hit = by_kw.get(item["norm_kw"])
                if hit:
                    repo.update_keyword_serp_enrichment(
                        item["site_id"],
                        item["kw_id"],
                        search_volume=hit.get("search_volume"),
                        cpc_usd=hit.get("cpc_usd"),
                        competition_level=hit.get("competition_level"),
                        update_rank=False,
                    )

    # Stamp last_volume_auto_at ONLY when all pending items hydrated OR all site's required countries succeeded
    now_iso = now.isoformat()
    resolved_by_site: dict[str, int] = {}
    for item in pending_items:
        if item["hydrated"]:
            resolved_by_site[item["site_id"]] = resolved_by_site.get(item["site_id"], 0) + 1
    for entry in due_sites:
        sid = entry["site"]["site_id"]
        all_hydrated = resolved_by_site.get(sid, 0) >= entry["missing_count"]
        paid_countries_complete = bool(
            entry["paid_live_ok"]
            and entry["required_countries"]
            and entry["required_countries"].issubset(fetched_countries)
        )
        if all_hydrated or paid_countries_complete:
            _patch_autopilot_safe(repo, sid, {"last_volume_auto_at": now_iso})

    return stats


def run_autopilot_ai_overview_probes(
    repo: PrismRepository,
    settings: Settings,
    *,
    max_sites: int = 40,
) -> dict[str, Any]:
    """Bi-weekly low-cost Google AI Overview probe ($0.004/prompt) with 4 budget guards & 24h global cache."""
    list_fn = getattr(repo, "list_all_active_sites_for_autopilot", None)
    if not callable(list_fn):
        return {
            "sites_processed": 0,
            "cache_hits": 0,
            "live_probes": 0,
            "cost_usd": 0.0,
            "skipped_inactive": 0,
            "skipped_cold_site": 0,
            "skipped_budget_or_quota": 0,
        }

    now = datetime.now(timezone.utc)
    stats: dict[str, Any] = {
        "sites_processed": 0,
        "cache_hits": 0,
        "live_probes": 0,
        "cost_usd": 0.0,
        "skipped_inactive": 0,
        "skipped_cold_site": 0,
        "skipped_budget_or_quota": 0,
    }

    cache_get = getattr(repo, "get_global_intel_cache_many", None)
    cache_put = getattr(repo, "put_global_intel_cache_many", None)
    use_dfs_aio = bool(settings.dataforseo_enabled)
    use_serper = bool(not use_dfs_aio and settings.serper_enabled)
    engine = "google_ai_overview"

    _, dfs_spent_today = repo.get_global_provider_usage_today("dataforseo") if use_dfs_aio else (0, 0.0)
    serper_calls_today, _ = repo.get_global_provider_usage_today("serper") if use_serper else (0, 0.0)
    owner_aio_used_cache: dict[str, int] = {}
    owner_serp_used_cache: dict[str, int] = {}
    owner_spend_today_cache: dict[str, float] = {}

    for site, cfg in _sort_sites_paid_first(list_fn(), now):
        if stats["sites_processed"] >= max_sites:
            break
        if not bool(site.get("has_recent_activity", True)):
            stats["skipped_inactive"] += 1
            continue
        if not cfg["enabled"]:
            continue

        site_id = site["site_id"]
        plan = str(site.get("owner_plan") or "free").strip().lower() or "free"
        role = str(site.get("owner_role") or "user").strip().lower() or "user"
        owner_id = str(site.get("owner_user_id") or "")
        site_domains = site.get("domains") or []
        site_name = str(site.get("name") or "")

        monitors = repo.list_ai_prompt_monitors(site_id)

        # Unified 14-day cooldown: respect BOTH last_ai_auto_at AND manual monitor last_checked_at
        monitor_latest_dt = _latest_dt(*(m.get("last_checked_at") for m in monitors))
        eff_ai_dt = _latest_dt(cfg.get("last_ai_auto_at"), monitor_latest_dt)
        days_ai = _days_since_iso(eff_ai_dt, now)
        if days_ai is not None and days_ai < cfg["ai_interval_days"]:
            continue

        if not monitors:
            if not (cfg["paid_tier_eligible"] and cfg["paid_intel_enabled"]):
                continue
            kws = repo.list_site_keywords(site_id, period="30d")
            gsc_conn = repo.get_gsc_connection(site_id)
            gsc_cnt = repo.count_gsc_queries(site_id) if gsc_conn else 0
            # Guard: do NOT waste paid probes auto-seeding pure cold sites with 0 keywords and 0 GSC queries
            if not kws and gsc_cnt == 0:
                stats["skipped_cold_site"] += 1
                continue
            seeded = generate_buyer_prompts(site, kws)
            monitors = repo.upsert_ai_prompt_monitors(site_id, seeded) if seeded else []
        if not monitors:
            continue

        targets = sorted(
            monitors,
            key=lambda m: (m.get("last_checked_at") is not None, m.get("last_checked_at") or ""),
        )[:MAX_AI_PROMPTS_PER_RUN]

        to_probe: list[dict[str, Any]] = []
        for m in targets:
            recent = repo.get_recent_ai_citation_run(site_id, m["id"], engine, within_hours=24)
            if recent is None:
                to_probe.append(m)
        if not to_probe:
            continue

        checked_for_site = 0
        live_candidates: list[dict[str, Any]] = []

        # Step 1: $0 Global 24h Cache Hydration (Paid runs first so Free shares cache in same cycle!)
        if callable(cache_get):
            probe_keys = [
                f"{engine}:{(m.get('country') or 'US').strip().upper() or 'US'}:{_norm_text(m['prompt'])}"
                for m in to_probe
            ]
            global_hits = cache_get("ai_citation", probe_keys)
            for m, gkey in zip(to_probe, probe_keys):
                if gkey in global_hits:
                    re_scored = reanalyze_cached_ai_citation(
                        global_hits[gkey],
                        site_domains,
                        m.get("brand_terms") or [],
                        site_name=site_name,
                        engine=engine,
                        prompt=m["prompt"],
                    )
                    repo.save_ai_citation_run(site_id, m["id"], re_scored)
                    stats["cache_hits"] += 1
                    checked_for_site += 1
                else:
                    live_candidates.append(m)
        else:
            live_candidates = list(to_probe)

        # Step 2: Paid Live Probes (STRICTLY low-cost google_ai_overview ONLY; never chatgpt_web_search)
        if live_candidates and cfg["paid_tier_eligible"] and cfg["paid_intel_enabled"] and (use_dfs_aio or use_serper):
            limits = get_plan_limits(plan)
            new_cache_entries: dict[str, dict[str, Any]] = {}
            provider_tag = "dataforseo_aio" if use_dfs_aio else "serper"

            for m in live_candidates:
                if use_dfs_aio and dfs_spent_today >= settings.max_daily_dataforseo_usd:
                    stats["skipped_budget_or_quota"] += 1
                    break
                if use_serper and serper_calls_today >= settings.max_daily_serper_calls:
                    stats["skipped_budget_or_quota"] += 1
                    break

                if settings.enforce_plan_quotas and role != "admin" and owner_id:
                    if use_dfs_aio:
                        if owner_id not in owner_aio_used_cache:
                            used_m, _ = repo.get_user_provider_usage_monthly(owner_id, "dataforseo_aio")
                            owner_aio_used_cache[owner_id] = used_m
                        if owner_id not in owner_spend_today_cache:
                            owner_spend_today_cache[owner_id] = repo.get_user_ai_spend_today(owner_id)
                        if owner_aio_used_cache[owner_id] >= int(limits["monthly_ai_overview_checks"]):
                            stats["skipped_budget_or_quota"] += 1
                            break
                        if owner_spend_today_cache[owner_id] >= float(limits["daily_ai_usd_cap"]):
                            stats["skipped_budget_or_quota"] += 1
                            break
                    elif use_serper:
                        if owner_id not in owner_serp_used_cache:
                            owner_serp_used_cache[owner_id] = repo.get_user_serp_checks_today(owner_id)
                        if owner_serp_used_cache[owner_id] >= int(limits["daily_serp_checks"]):
                            stats["skipped_budget_or_quota"] += 1
                            break

                try:
                    if use_dfs_aio:
                        res, cost = run_dataforseo_ai_overview_check(
                            m["prompt"],
                            site_domains,
                            m.get("brand_terms") or [],
                            settings,
                            site_name=site_name,
                            country=m.get("country") or "US",
                        )
                        cost_f = float(cost or 0.0)
                    else:
                        res = run_serper_ai_citation_check(
                            m["prompt"],
                            site_domains,
                            m.get("brand_terms") or [],
                            settings,
                            site_name=site_name,
                            country=m.get("country") or "US",
                            engine=engine,
                        )
                        cost_f = 0.0
                except Exception as exc:
                    logger.warning("Autopilot AI Overview probe failed for site=%s: %s", site_id, exc)
                    continue

                raw_cache = res.pop("_raw_cache", None)
                if isinstance(raw_cache, dict):
                    gkey = f"{engine}:{(m.get('country') or 'US').strip().upper() or 'US'}:{_norm_text(m['prompt'])}"
                    new_cache_entries[gkey] = raw_cache

                if owner_id:
                    repo.record_provider_usage(owner_id, provider_tag, calls=1, cost_usd=cost_f)
                repo.save_ai_citation_run(site_id, m["id"], res)

                if use_dfs_aio:
                    dfs_spent_today += cost_f
                    if owner_id:
                        owner_aio_used_cache[owner_id] = owner_aio_used_cache.get(owner_id, 0) + 1
                        owner_spend_today_cache[owner_id] = owner_spend_today_cache.get(owner_id, 0.0) + cost_f
                else:
                    serper_calls_today += 1
                    if owner_id:
                        owner_serp_used_cache[owner_id] = owner_serp_used_cache.get(owner_id, 0) + 1

                stats["live_probes"] += 1
                stats["cost_usd"] = round(float(stats["cost_usd"]) + cost_f, 6)
                checked_for_site += 1

            if callable(cache_put) and new_cache_entries:
                cache_put("ai_citation", new_cache_entries, ttl_hours=24, provider=provider_tag)

        if checked_for_site > 0:
            stats["sites_processed"] += 1
            _patch_autopilot_safe(repo, site_id, {"last_ai_auto_at": now.isoformat()})

    return stats


def run_daily_autopilot_cycle(repo: PrismRepository, settings: Settings) -> dict[str, Any]:
    """Run all Option-B autopilot tasks in sequence before daily Copilot synthesis."""
    geo = run_autopilot_geo_and_indexnow(repo, settings)
    volumes = run_autopilot_consolidated_volumes(repo, settings)
    ai = run_autopilot_ai_overview_probes(repo, settings)
    return {"geo": geo, "volumes": volumes, "ai": ai}
