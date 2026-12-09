from __future__ import annotations

import base64
from concurrent.futures import ThreadPoolExecutor
import hashlib
import secrets
import time
from typing import Any, Literal
from urllib.parse import urlencode

from fastapi import APIRouter, Body, Depends, HTTPException, Query
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, Field

from prismuv_api.auth import sign_ephemeral_payload
from prismuv_api.config import Settings
from prismuv_api.db import PrismRepository
from prismuv_api.plans import check_quota_or_402, decrypt_secret, get_plan_limits
from prismuv_api.routes.auth_routes import PKCE_COOKIE
from prismuv_api.search_providers import (
    GscApiError,
    exchange_gsc_refresh_token,
    extract_public_domain,
    fetch_batch_search_volume,
    fetch_dataforseo_rank,
    fetch_domain_ranked_keywords,
    fetch_gsc_search_analytics,
    fetch_gsc_site_totals,
    fetch_serper_rank,
    generate_buyer_prompts,
    list_gsc_properties,
    match_gsc_property,
    run_dataforseo_ai_overview_check,
    run_dataforseo_chatgpt_citation_check,
    run_perplexity_citation_check,
    run_serper_ai_citation_check,
)


class PullRankedRequest(BaseModel):
    limit: int = Field(default=30, ge=1, le=100)
    country: str = Field(default="US", max_length=8)


class EnrichKeywordsRequest(BaseModel):
    limit: int = Field(default=10, ge=1, le=20)
    country: str = Field(default="US", max_length=8)


class UpdateGscPropertyRequest(BaseModel):
    property_url: str = Field(min_length=3, max_length=300)


class CreateAiPromptsRequest(BaseModel):
    prompt: str | None = Field(default=None, max_length=240)
    prompts: list[str] = Field(default_factory=list, max_length=20)
    topic_keyword: str = Field(default="", max_length=120)
    country: str = Field(default="US", max_length=8)
    brand_terms: list[str] = Field(default_factory=list, max_length=10)


class RunAiCitationCheckRequest(BaseModel):
    monitor_ids: list[str] = Field(default_factory=list, max_length=15)
    limit: int = Field(default=5, ge=1, le=10)
    engine: Literal["auto", "google_ai_overview", "chatgpt_web_search", "serper_serp", "perplexity_sonar"] = "auto"
    force_refresh: bool = False


def _require_write_token(user: dict[str, Any]) -> None:
    if user.get("token_scope") == "read":
        raise HTTPException(status_code=403, detail="Read-only API token cannot mutate resources")


def create_search_intel_router(
    repo: PrismRepository,
    settings: Settings,
    require_user,
    require_site_access,
) -> APIRouter:
    router = APIRouter(prefix="/v1", tags=["search-intel"])

    @router.get("/sites/{site_id}/search-intel/status")
    def search_intel_status(
        site_id: str,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=False)
        plan = (user.get("plan") or "free").strip().lower()
        limits = get_plan_limits(plan)
        serp_used = repo.get_user_serp_checks_today(user["id"])
        conn = repo.get_gsc_connection(site_id)
        return {
            "site_id": site_id,
            "dataforseo_enabled": settings.dataforseo_enabled,
            "serper_enabled": settings.serper_enabled,
            "perplexity_enabled": settings.perplexity_enabled,
            "google_oauth_enabled": settings.google_oauth_enabled,
            "serp_checks_today": serp_used,
            "serp_checks_limit": int(limits["daily_serp_checks"]),
            "gsc": {
                "connected": bool(conn),
                "google_email": conn.get("google_email", "") if conn else "",
                "property_url": conn.get("property_url", "") if conn else "",
                "available_properties": conn.get("available_properties", []) if conn else [],
                "last_synced_at": conn["last_synced_at"].isoformat() if (conn and conn.get("last_synced_at")) else None,
                "last_error": conn.get("last_error", "") if conn else "",
            },
            "gsc_queries_count": repo.count_gsc_queries(site_id) if conn else 0,
        }

    @router.post("/sites/{site_id}/keywords/pull-ranked")
    def pull_domain_ranked_keywords(
        site_id: str,
        body: PullRankedRequest | None = Body(default=None),
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        site = require_site_access(site_id, user, write=True)
        _require_write_token(user)
        if not settings.dataforseo_enabled:
            raise HTTPException(
                status_code=503,
                detail="DataForSEO credentials are not configured on this server.",
            )

        check_quota_or_402(
            user,
            settings,
            resource="serp_checks",
            current_count=repo.get_user_serp_checks_today(user["id"]),
        )
        _, dfs_spent_today = repo.get_global_provider_usage_today("dataforseo")
        if dfs_spent_today >= settings.max_daily_dataforseo_usd:
            raise HTTPException(
                status_code=429,
                detail=f"Daily DataForSEO USD budget cap reached (${settings.max_daily_dataforseo_usd:.2f}).",
            )

        domain = extract_public_domain(site.get("domains") or [])
        if not domain:
            raise HTTPException(
                status_code=400,
                detail="Site must have a public domain (non-localhost) to pull Google ranked keywords.",
            )

        plan = (user.get("plan") or "free").strip().lower()
        limits = get_plan_limits(plan)
        cur_kw_count = repo.count_site_keywords(site_id)
        remaining_kw = int(limits["max_keywords_per_site"]) - cur_kw_count
        if user.get("role") != "admin" and settings.enforce_plan_quotas and remaining_kw <= 0:
            check_quota_or_402(user, settings, resource="keywords", current_count=cur_kw_count, adding=1)

        req_limit = body.limit if body else 30
        country = body.country if body else "US"
        try:
            items, cost_usd = fetch_domain_ranked_keywords(domain, settings, limit=req_limit, country=country)
        except Exception as exc:
            raise HTTPException(status_code=502, detail=f"DataForSEO request failed: {exc}") from exc

        repo.record_provider_usage(user["id"], "dataforseo", calls=1, cost_usd=cost_usd)

        existing_lower = {r["keyword"].lower() for r in repo.list_site_keywords(site_id, period="30d")}
        new_items = [it for it in items if it["keyword"].lower() not in existing_lower]
        upd_items = [it for it in items if it["keyword"].lower() in existing_lower]
        if user.get("role") != "admin" and settings.enforce_plan_quotas:
            new_items = new_items[: max(0, remaining_kw)]
        to_save = upd_items + new_items
        saved_rows = repo.upsert_site_keywords(site_id, to_save) if to_save else []

        return {
            "domain": domain,
            "fetched": len(items),
            "saved": len(saved_rows),
            "cost_usd": cost_usd,
            "keywords": repo.list_site_keywords(site_id, period="30d"),
        }

    @router.post("/sites/{site_id}/keywords/enrich")
    def enrich_site_keywords(
        site_id: str,
        body: EnrichKeywordsRequest | None = Body(default=None),
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        site = require_site_access(site_id, user, write=True)
        _require_write_token(user)
        if not settings.dataforseo_enabled and not settings.serper_enabled:
            raise HTTPException(
                status_code=503,
                detail="Neither DataForSEO nor Serper API keys are configured on this server.",
            )

        kw_rows = repo.list_site_keywords(site_id, period="30d")
        if not kw_rows:
            return {"volume_enriched": 0, "serp_checked": 0, "cost_usd": 0.0, "keywords": []}

        limit = body.limit if body else 10
        country = body.country if body else "US"
        check_quota_or_402(
            user,
            settings,
            resource="serp_checks",
            current_count=repo.get_user_serp_checks_today(user["id"]),
        )

        volume_enriched = 0
        serp_checked = 0
        total_cost = 0.0

        # 1. Batch Search Volume & CPC via DataForSEO (1 call covers up to 100 keywords)
        if settings.dataforseo_enabled:
            _, dfs_spent_today = repo.get_global_provider_usage_today("dataforseo")
            if dfs_spent_today < settings.max_daily_dataforseo_usd:
                try:
                    by_kw, cost = fetch_batch_search_volume(
                        [r["keyword"] for r in kw_rows],
                        settings,
                        country=country,
                    )
                    total_cost += cost
                    repo.record_provider_usage(user["id"], "dataforseo", calls=1, cost_usd=cost)
                    for row in kw_rows:
                        hit = by_kw.get(row["keyword"].strip().lower())
                        if not hit:
                            continue
                        repo.update_keyword_serp_enrichment(
                            site_id,
                            row["id"],
                            search_volume=hit.get("search_volume"),
                            cpc_usd=hit.get("cpc_usd"),
                            competition_level=hit.get("competition_level"),
                            update_rank=False,
                        )
                        volume_enriched += 1
                except Exception as exc:
                    raise HTTPException(status_code=502, detail=f"DataForSEO volume check failed: {exc}") from exc

        # 2. Live Google SERP Rank, Top Competitors & PAA (Serper with automatic DataForSEO fallback)
        serper_calls_today, _ = repo.get_global_provider_usage_today("serper")
        serper_ok = settings.serper_enabled and serper_calls_today < settings.max_daily_serper_calls
        _, dfs_spent_now = repo.get_global_provider_usage_today("dataforseo") if settings.dataforseo_enabled else (0, 0.0)
        dfs_ok = settings.dataforseo_enabled and dfs_spent_now < settings.max_daily_dataforseo_usd

        if serper_ok or dfs_ok:
            targets = sorted(
                kw_rows,
                key=lambda r: (r.get("serp_checked_at") is not None, r.get("serp_checked_at") or ""),
            )[: min(limit, 15)]
            check_quota_or_402(
                user,
                settings,
                resource="serp_checks",
                current_count=repo.get_user_serp_checks_today(user["id"]),
                adding=len(targets),
            )
            for row in targets:
                serp: dict[str, Any] | None = None
                kw_country = row.get("target_country") or country
                if serper_ok and serper_calls_today < settings.max_daily_serper_calls:
                    try:
                        serp = fetch_serper_rank(
                            row["keyword"],
                            site.get("domains") or [],
                            settings,
                            country=kw_country,
                            num=20,
                        )
                        repo.record_provider_usage(user["id"], "serper", calls=1, cost_usd=0.0)
                        serper_calls_today += 1
                    except Exception as exc:
                        status_code = getattr(getattr(exc, "response", None), "status_code", None)
                        if status_code in (400, 402, 403, 429):
                            serper_ok = False
                if serp is None and dfs_ok and dfs_spent_now < settings.max_daily_dataforseo_usd:
                    try:
                        serp, dfs_cost = fetch_dataforseo_rank(
                            row["keyword"],
                            site.get("domains") or [],
                            settings,
                            country=kw_country,
                            num=20,
                        )
                        total_cost += dfs_cost
                        dfs_spent_now += dfs_cost
                        repo.record_provider_usage(user["id"], "dataforseo", calls=1, cost_usd=dfs_cost)
                    except Exception:
                        serp = None
                if serp is None:
                    continue
                repo.update_keyword_serp_enrichment(
                    site_id,
                    row["id"],
                    google_rank=serp.get("google_rank"),
                    ranking_url=serp.get("ranking_url"),
                    top_competitors=serp.get("top_competitors") or [],
                    paa_questions=serp.get("paa_questions") or [],
                    update_rank=True,
                )
                serp_checked += 1

        return {
            "volume_enriched": volume_enriched,
            "serp_checked": serp_checked,
            "cost_usd": round(total_cost, 6),
            "keywords": repo.list_site_keywords(site_id, period="30d"),
        }

    # ---------------- Google Search Console Per-Site OAuth ----------------

    @router.get("/sites/{site_id}/gsc/start")
    def gsc_oauth_start(
        site_id: str,
        user: dict[str, Any] = Depends(require_user),
    ):
        require_site_access(site_id, user, write=True)
        if user.get("token_scope") in ("read", "write"):
            raise HTTPException(status_code=403, detail="GSC connection requires an authenticated browser session")
        if not settings.google_oauth_enabled:
            raise HTTPException(
                status_code=501,
                detail="Google OAuth is not configured (set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET).",
            )

        state = secrets.token_urlsafe(24)
        code_verifier = secrets.token_urlsafe(48)
        digest = hashlib.sha256(code_verifier.encode("ascii")).digest()
        code_challenge = base64.urlsafe_b64encode(digest).decode("ascii").rstrip("=")

        signed = sign_ephemeral_payload(
            {
                "purpose": "gsc_connect",
                "site_id": site_id,
                "user_id": user["id"],
                "state": state,
                "cv": code_verifier,
                "exp": int(time.time()) + 600,
            },
            settings.session_secret,
        )
        params = urlencode(
            {
                "client_id": settings.google_client_id.strip(),
                "redirect_uri": settings.effective_google_redirect_uri,
                "response_type": "code",
                "scope": "openid email https://www.googleapis.com/auth/webmasters.readonly",
                "state": state,
                "code_challenge": code_challenge,
                "code_challenge_method": "S256",
                "access_type": "offline",
                "prompt": "consent select_account",
            }
        )
        resp = RedirectResponse(url=f"https://accounts.google.com/o/oauth2/v2/auth?{params}", status_code=302)
        resp.set_cookie(
            key=PKCE_COOKIE,
            value=signed,
            httponly=True,
            secure=settings.cookie_secure,
            samesite="lax",
            path="/auth/google",
            max_age=600,
        )
        return resp

    @router.patch("/sites/{site_id}/gsc/property")
    def update_gsc_site_property(
        site_id: str,
        body: UpdateGscPropertyRequest,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=True)
        _require_write_token(user)
        conn = repo.get_gsc_connection(site_id)
        if not conn:
            raise HTTPException(status_code=404, detail="Google Search Console is not connected for this site")
        updated = repo.update_gsc_property(site_id, body.property_url.strip())
        synced_rows = 0
        if updated and updated.get("refresh_token_enc"):
            try:
                rt = decrypt_secret(updated["refresh_token_enc"], settings.session_secret)
                at = exchange_gsc_refresh_token(rt, settings)
                rows = fetch_gsc_search_analytics(at, body.property_url.strip(), days=28)
                site_totals = fetch_gsc_site_totals(at, body.property_url.strip(), days=28)
                synced_rows = repo.replace_gsc_query_metrics(site_id, rows, window_days=28, site_totals=site_totals)
            except GscApiError as exc:
                repo.update_gsc_sync_status(site_id, last_error=exc.message)
                raise HTTPException(status_code=400, detail=exc.message) from exc
            except Exception as exc:
                repo.update_gsc_sync_status(site_id, last_error=str(exc))
        return {
            "property_url": body.property_url.strip(),
            "synced_rows": synced_rows,
            "queries": repo.list_gsc_queries(site_id, limit=100),
            "summary": repo.get_gsc_summary(site_id),
        }

    @router.post("/sites/{site_id}/gsc/sync")
    def sync_gsc_queries(
        site_id: str,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        site = require_site_access(site_id, user, write=True)
        _require_write_token(user)
        conn = repo.get_gsc_connection(site_id)
        if not conn or not conn.get("refresh_token_enc"):
            raise HTTPException(status_code=404, detail="Google Search Console is not connected for this site")

        try:
            rt = decrypt_secret(conn["refresh_token_enc"], settings.session_secret)
            at = exchange_gsc_refresh_token(rt, settings)
            props = list_gsc_properties(at)
            prop_url = (conn.get("property_url") or "").strip() or match_gsc_property(props, site.get("domains") or [])
            if not prop_url:
                raise HTTPException(
                    status_code=400,
                    detail="No matching verified Search Console property found for this site. Verify the domain in Google Search Console or select a property manually.",
                )
            rows = fetch_gsc_search_analytics(at, prop_url, days=28)
            site_totals = fetch_gsc_site_totals(at, prop_url, days=28)
            synced_rows = repo.replace_gsc_query_metrics(site_id, rows, window_days=28, site_totals=site_totals)
            repo.upsert_gsc_connection(
                site_id,
                user_id=conn["user_id"],
                google_email=conn.get("google_email", ""),
                property_url=prop_url,
                available_properties=props,
                refresh_token_enc=None,
                last_error="",
            )
            return {
                "synced_rows": synced_rows,
                "queries": repo.list_gsc_queries(site_id, limit=100),
                "summary": repo.get_gsc_summary(site_id),
            }
        except GscApiError as exc:
            repo.update_gsc_sync_status(site_id, last_error=exc.message)
            status_code = 400 if exc.code == "api_not_enabled" else 502
            raise HTTPException(status_code=status_code, detail=exc.message) from exc
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    @router.delete("/sites/{site_id}/gsc")
    def disconnect_gsc(
        site_id: str,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=True)
        _require_write_token(user)
        return {"disconnected": repo.delete_gsc_connection(site_id)}

    @router.get("/sites/{site_id}/gsc/queries")
    def list_gsc_queries(
        site_id: str,
        limit: int = Query(default=100, ge=1, le=1000),
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=False)
        return {
            "site_id": site_id,
            "queries": repo.list_gsc_queries(site_id, limit=limit),
            "summary": repo.get_gsc_summary(site_id),
        }

    @router.get("/sites/{site_id}/keywords/{keyword_id}/history")
    def get_keyword_history(
        site_id: str,
        keyword_id: str,
        days: int = Query(default=30, ge=7, le=180),
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=False)
        hist = repo.get_keyword_history(site_id, keyword_id, days=days)
        if not hist:
            raise HTTPException(status_code=404, detail="Tracked keyword not found")
        return hist

    # ---------------- Phase 4B: AI Answer Citation & Share-of-Voice Tracker ----------------

    def _ai_summary_with_engines(site_id: str, user: dict[str, Any], days: int = 30) -> dict[str, Any]:
        summary = repo.get_ai_visibility_summary(site_id, days=days)
        summary["engines"] = {
            "google_ai_overview": settings.dataforseo_enabled or settings.serper_enabled,
            "google_ai_overview_provider": "dataforseo" if settings.dataforseo_enabled else ("serper" if settings.serper_enabled else "none"),
            "chatgpt_web_search": settings.dataforseo_enabled,
            "serper_serp": settings.serper_enabled,
            "perplexity_sonar": settings.perplexity_enabled,
        }
        plan = (user.get("plan") or "free").strip().lower()
        limits = get_plan_limits(plan)
        aio_used, _ = repo.get_user_provider_usage_monthly(user["id"], "dataforseo_aio")
        cgpt_used, _ = repo.get_user_provider_usage_monthly(user["id"], "dataforseo_chatgpt")
        ai_spend_today = repo.get_user_ai_spend_today(user["id"])
        summary["quotas"] = {
            "plan": plan,
            "is_admin": user.get("role") == "admin",
            "ai_overview_used_month": aio_used,
            "ai_overview_limit_month": int(limits["monthly_ai_overview_checks"]),
            "chatgpt_used_month": cgpt_used,
            "chatgpt_limit_month": int(limits["monthly_chatgpt_checks"]),
            "ai_spend_today_usd": round(ai_spend_today, 4),
            "daily_ai_usd_cap": float(limits["daily_ai_usd_cap"]),
            "cache_ttl_hours": 24,
        }
        return summary

    @router.get("/sites/{site_id}/ai-visibility/summary")
    def get_site_ai_visibility_summary(
        site_id: str,
        days: int = Query(default=30, ge=7, le=180),
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=False)
        return _ai_summary_with_engines(site_id, user, days=days)

    @router.post("/sites/{site_id}/ai-visibility/prompts", status_code=201)
    def add_site_ai_prompts(
        site_id: str,
        body: CreateAiPromptsRequest,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=True)
        _require_write_token(user)
        raw_list: list[str] = list(body.prompts or [])
        if body.prompt and body.prompt.strip():
            raw_list.insert(0, body.prompt.strip())
        if not raw_list:
            raise HTTPException(status_code=400, detail="Provide at least one prompt")

        existing = repo.list_ai_prompt_monitors(site_id)
        if len(existing) >= 30:
            raise HTTPException(status_code=400, detail="Maximum 30 monitored prompts per site reached")

        items = [
            {
                "prompt": p.strip()[:240],
                "topic_keyword": body.topic_keyword.strip()[:120],
                "country": body.country.strip().upper()[:8] or "US",
                "brand_terms": body.brand_terms,
            }
            for p in raw_list
            if p and p.strip()
        ]
        repo.upsert_ai_prompt_monitors(site_id, items[: max(1, 30 - len(existing))])
        return _ai_summary_with_engines(site_id, user, days=30)

    @router.post("/sites/{site_id}/ai-visibility/auto-seed")
    def auto_seed_site_ai_prompts(
        site_id: str,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        site = require_site_access(site_id, user, write=True)
        _require_write_token(user)
        kws = repo.list_site_keywords(site_id, period="30d")
        generated = generate_buyer_prompts(site, kws)
        if generated:
            repo.upsert_ai_prompt_monitors(site_id, generated)
        return {"seeded": len(generated), "summary": _ai_summary_with_engines(site_id, user, days=30)}

    @router.delete("/sites/{site_id}/ai-visibility/prompts/{monitor_id}")
    def remove_site_ai_prompt(
        site_id: str,
        monitor_id: str,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=True)
        _require_write_token(user)
        if not repo.delete_ai_prompt_monitor(site_id, monitor_id):
            raise HTTPException(status_code=404, detail="Prompt monitor not found")
        return {"deleted": True}

    @router.post("/sites/{site_id}/ai-visibility/check")
    def run_site_ai_visibility_checks(
        site_id: str,
        body: RunAiCitationCheckRequest | None = Body(default=None),
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        site = require_site_access(site_id, user, write=True)
        _require_write_token(user)

        req_engine = body.engine if body else "auto"
        use_dfs_aio = False
        use_dfs_chatgpt = False
        use_serper = False
        use_pplx = False

        if req_engine in ("auto", "google_ai_overview"):
            if settings.dataforseo_enabled:
                use_dfs_aio = True
            elif settings.serper_enabled:
                use_serper = True
            elif req_engine == "google_ai_overview":
                raise HTTPException(
                    status_code=503,
                    detail="Configure DataForSEO (recommended for Google AI Overview) or Serper credentials.",
                )
        elif req_engine == "chatgpt_web_search":
            if not settings.dataforseo_enabled:
                raise HTTPException(status_code=503, detail="DataForSEO credentials are not configured on this server.")
            use_dfs_chatgpt = True
        elif req_engine == "serper_serp":
            if not settings.serper_enabled:
                raise HTTPException(status_code=503, detail="SERPER_API_KEY is not configured on this server.")
            use_serper = True
        elif req_engine == "perplexity_sonar":
            if not settings.perplexity_enabled:
                raise HTTPException(status_code=503, detail="PERPLEXITY_API_KEY is not configured on this server.")
            use_pplx = True

        if not (use_dfs_aio or use_dfs_chatgpt or use_serper or use_pplx):
            raise HTTPException(
                status_code=503,
                detail="No AI Citation provider (DataForSEO, Serper, or Perplexity) is configured.",
            )

        monitors = repo.list_ai_prompt_monitors(site_id)
        if not monitors:
            kws = repo.list_site_keywords(site_id, period="30d")
            seeded = generate_buyer_prompts(site, kws)
            monitors = repo.upsert_ai_prompt_monitors(site_id, seeded) if seeded else []
        if not monitors:
            return {"checked": 0, "cached_skipped": 0, "cost_usd": 0.0, "summary": _ai_summary_with_engines(site_id, user, days=30)}

        req_ids = set(body.monitor_ids if body else [])
        limit = body.limit if body else 5
        if req_ids:
            targets = [m for m in monitors if m["id"] in req_ids][:limit]
        else:
            targets = sorted(
                monitors,
                key=lambda m: (m.get("last_checked_at") is not None, m.get("last_checked_at") or ""),
            )[:limit]

        effective_engine = (
            "chatgpt_web_search"
            if use_dfs_chatgpt
            else (
                "serper_serp"
                if (use_serper and req_engine == "serper_serp")
                else ("perplexity_sonar" if use_pplx else "google_ai_overview")
            )
        )

        # Tier gate before cache so Free plan cannot invoke ChatGPT Web Search even if cached runs exist
        if use_dfs_chatgpt:
            cgpt_used, _ = repo.get_user_provider_usage_monthly(user["id"], "dataforseo_chatgpt")
            check_quota_or_402(user, settings, resource="chatgpt_checks", current_count=cgpt_used, adding=1)

        force_refresh = bool(body and body.force_refresh)
        to_probe: list[dict[str, Any]] = []
        cached_skipped = 0
        if force_refresh:
            to_probe = list(targets)
        else:
            for m in targets:
                recent = repo.get_recent_ai_citation_run(site_id, m["id"], effective_engine, within_hours=24)
                if recent is not None:
                    cached_skipped += 1
                else:
                    to_probe.append(m)

        if not to_probe:
            return {
                "checked": 0,
                "cached_skipped": cached_skipped,
                "cost_usd": 0.0,
                "summary": _ai_summary_with_engines(site_id, user, days=30),
            }

        plan = (user.get("plan") or "free").strip().lower()
        limits = get_plan_limits(plan)
        if use_dfs_aio:
            aio_used, _ = repo.get_user_provider_usage_monthly(user["id"], "dataforseo_aio")
            check_quota_or_402(
                user,
                settings,
                resource="ai_overview_checks",
                current_count=aio_used,
                adding=len(to_probe),
            )
        elif use_dfs_chatgpt:
            cgpt_used, _ = repo.get_user_provider_usage_monthly(user["id"], "dataforseo_chatgpt")
            check_quota_or_402(
                user,
                settings,
                resource="chatgpt_checks",
                current_count=cgpt_used,
                adding=len(to_probe),
            )
        else:
            check_quota_or_402(
                user,
                settings,
                resource="serp_checks",
                current_count=repo.get_user_serp_checks_today(user["id"]),
                adding=len(to_probe),
            )

        if use_dfs_aio or use_dfs_chatgpt:
            if settings.enforce_plan_quotas and user.get("role") != "admin":
                user_spend = repo.get_user_ai_spend_today(user["id"])
                if user_spend >= float(limits["daily_ai_usd_cap"]):
                    raise HTTPException(
                        status_code=429,
                        detail=f"Daily workspace AI budget cap reached (${float(limits['daily_ai_usd_cap']):.2f}/day on {plan} plan).",
                    )
            _, dfs_spent_today = repo.get_global_provider_usage_today("dataforseo")
            if dfs_spent_today >= settings.max_daily_dataforseo_usd:
                raise HTTPException(
                    status_code=429,
                    detail=f"Daily DataForSEO USD budget cap reached (${settings.max_daily_dataforseo_usd:.2f}).",
                )
        if use_serper:
            serper_calls_today, _ = repo.get_global_provider_usage_today("serper")
            if serper_calls_today >= settings.max_daily_serper_calls:
                raise HTTPException(status_code=429, detail="Daily Serper API quota cap reached.")
            allowed_remaining = max(0, settings.max_daily_serper_calls - serper_calls_today)
            to_probe = to_probe[:allowed_remaining]

        site_domains = site.get("domains") or []
        site_name = str(site.get("name") or "")

        def _execute_probe(m: dict[str, Any]) -> tuple[dict[str, Any], str, dict[str, Any] | None, float, str]:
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
                    return (m, "dataforseo_aio", res, float(cost), "")
                if use_dfs_chatgpt:
                    res, cost = run_dataforseo_chatgpt_citation_check(
                        m["prompt"],
                        site_domains,
                        m.get("brand_terms") or [],
                        settings,
                        site_name=site_name,
                        country=m.get("country") or "US",
                    )
                    return (m, "dataforseo_chatgpt", res, float(cost), "")
                if use_serper:
                    res = run_serper_ai_citation_check(
                        m["prompt"],
                        site_domains,
                        m.get("brand_terms") or [],
                        settings,
                        site_name=site_name,
                        country=m.get("country") or "US",
                        engine="serper_serp" if req_engine == "serper_serp" else "google_ai_overview",
                    )
                    return (m, "serper", res, 0.0, "")
                if use_pplx:
                    res_p = run_perplexity_citation_check(
                        m["prompt"],
                        site_domains,
                        m.get("brand_terms") or [],
                        settings,
                        site_name=site_name,
                    )
                    return (m, "perplexity", res_p, 0.0, "")
            except Exception as exc:
                return (m, "", None, 0.0, str(exc))
            return (m, "", None, 0.0, "No provider configured")

        if len(to_probe) > 1:
            with ThreadPoolExecutor(max_workers=min(2, len(to_probe))) as executor:
                probe_results = list(executor.map(_execute_probe, to_probe))
        else:
            probe_results = [_execute_probe(m) for m in to_probe]

        checked = 0
        total_cost = 0.0
        last_err = ""
        for m, provider_tag, res, cost, err in probe_results:
            if res is None:
                if err:
                    last_err = err
                continue
            total_cost += cost
            repo.record_provider_usage(user["id"], provider_tag, calls=1, cost_usd=cost)
            repo.save_ai_citation_run(site_id, m["id"], res)
            checked += 1

        if checked == 0 and last_err:
            raise HTTPException(status_code=502, detail=f"AI citation check failed: {last_err}")

        return {
            "checked": checked,
            "cached_skipped": cached_skipped,
            "cost_usd": round(total_cost, 6),
            "summary": _ai_summary_with_engines(site_id, user, days=30),
        }

    return router
