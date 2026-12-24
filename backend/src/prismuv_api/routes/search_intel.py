from __future__ import annotations

import base64
from collections import OrderedDict
from concurrent.futures import ThreadPoolExecutor
from threading import Lock
from datetime import datetime, timezone
import hashlib
import secrets
import time
from typing import Any, Literal
from urllib.parse import urlencode

import httpx
from fastapi import APIRouter, Body, Depends, HTTPException, Query, Response
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, Field

from prismuv_api.auth import sign_ephemeral_payload
from prismuv_api.autopilot import _latest_iso, normalize_autopilot_config
from prismuv_api.config import Settings
from prismuv_api.db import PrismRepository
from prismuv_api.plans import check_quota_or_402, decrypt_secret, get_plan_limits
from prismuv_api.routes.auth_routes import PKCE_COOKIE
from prismuv_api.search_providers import (
    GscApiError,
    analyze_cached_serp_for_site,
    exchange_gsc_refresh_token,
    extract_public_domain,
    fetch_batch_search_volume,
    fetch_dataforseo_rank,
    fetch_domain_ranked_keywords,
    fetch_gsc_ai_performance,
    fetch_gsc_search_analytics,
    fetch_gsc_site_totals,
    fetch_serper_rank,
    generate_buyer_prompts,
    list_gsc_properties,
    match_gsc_property,
    reanalyze_cached_ai_citation,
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


class AutopilotConfigPatch(BaseModel):
    enabled: bool | None = None
    weekly_geo_sitemap: bool | None = None
    paid_intel_enabled: bool | None = None


def _require_write_token(user: dict[str, Any]) -> None:
    if user.get("token_scope") == "read":
        raise HTTPException(status_code=403, detail="Read-only API token cannot mutate resources")


def _norm_cache_text(text: str) -> str:
    return " ".join(str(text or "").strip().lower().split())


def create_search_intel_router(
    repo: PrismRepository,
    settings: Settings,
    require_user,
    require_site_access,
) -> APIRouter:
    router = APIRouter(prefix="/v1", tags=["search-intel"])

    def _autopilot_status_for_site(
        site: dict[str, Any],
        viewer: dict[str, Any],
        *,
        latest_geo_at: Any = None,
        latest_sitemap_at: Any = None,
        latest_ai_at: Any = None,
    ) -> dict[str, Any]:
        owner = viewer
        owner_id = site.get("owner_user_id")
        if owner_id and owner_id != viewer.get("id"):
            user_getter = getattr(repo, "get_user_by_id", None)
            if callable(user_getter):
                found = user_getter(str(owner_id))
                if found:
                    owner = found
        return normalize_autopilot_config(
            site.get("autopilot_config"),
            plan=str(owner.get("plan") or "free"),
            role=str(owner.get("role") or "user"),
            latest_geo_at=latest_geo_at,
            latest_sitemap_at=latest_sitemap_at,
            latest_ai_at=latest_ai_at,
        )

    @router.patch("/sites/{site_id}/autopilot")
    def update_site_autopilot(
        site_id: str,
        body: AutopilotConfigPatch,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        _require_write_token(user)
        site = require_site_access(site_id, user, write=True)
        patch = body.model_dump(exclude_none=True)
        updated_cfg = site.get("autopilot_config") or {}
        if patch:
            patch_fn = getattr(repo, "patch_site_autopilot_config", None)
            if callable(patch_fn):
                res = patch_fn(site_id, patch)
                if res is not None:
                    updated_cfg = res
            else:
                merged = {**(updated_cfg if isinstance(updated_cfg, dict) else {}), **patch}
                repo.update_site(site_id, {"autopilot_config": merged})
                updated_cfg = merged
        site_after = {**site, "autopilot_config": updated_cfg}
        hp_getter = getattr(repo, "get_homepage_geo_audit", None)
        hp_audit = hp_getter(site_id) if callable(hp_getter) else (repo.list_geo_audits(site_id, limit=1) or [None])[0]
        sm_runs = repo.list_sitemap_geo_runs(site_id, limit=1) if hasattr(repo, "list_sitemap_geo_runs") else []
        ai_sum = repo.get_ai_visibility_summary(site_id, days=30) if hasattr(repo, "get_ai_visibility_summary") else {}
        latest_ai_str = _latest_iso(*(p.get("last_checked_at") for p in (ai_sum.get("prompts") or [])))
        return {
            "site_id": site_id,
            "autopilot": _autopilot_status_for_site(
                site_after,
                user,
                latest_geo_at=(hp_audit or {}).get("created_at"),
                latest_sitemap_at=(sm_runs[0] if sm_runs else {}).get("created_at"),
                latest_ai_at=latest_ai_str,
            ),
        }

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

    @router.get("/sites/{site_id}/search-intel/coach")
    def get_search_intel_coach(
        site_id: str,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        site = require_site_access(site_id, user, write=False)
        conn = repo.get_gsc_connection(site_id)
        gsc_summary = repo.get_gsc_summary(site_id)
        gsc_queries = repo.list_gsc_queries(site_id, limit=150) if conn else []
        keywords = repo.list_site_keywords(site_id, period="30d")

        hp_getter = getattr(repo, "get_homepage_geo_audit", None)
        hp_audit = hp_getter(site_id) if callable(hp_getter) else (repo.list_geo_audits(site_id, limit=1) or [None])[0]
        sitemap_runs = repo.list_sitemap_geo_runs(site_id, limit=1) if hasattr(repo, "list_sitemap_geo_runs") else []
        sitemap_run = sitemap_runs[0] if sitemap_runs else None
        ai_summary = repo.get_ai_visibility_summary(site_id, days=30) if hasattr(repo, "get_ai_visibility_summary") else {}

        hp_checks = {
            str(c.get("id") or ""): c
            for c in ((hp_audit or {}).get("checks") or [])
            if isinstance(c, dict)
        }
        bot_access = (hp_audit or {}).get("bot_access") or {}
        blocked_bots = [bot for bot, st in bot_access.items() if str(st).lower() == "blocked"]
        llms_chk = hp_checks.get("llms_txt")
        schema_chk = hp_checks.get("json_ld")
        has_llms = bool(llms_chk and str(llms_chk.get("status") or "").lower() == "pass")
        has_jsonld = bool(
            (schema_chk and str(schema_chk.get("status") or "").lower() == "pass")
            or ((hp_audit or {}).get("schema_types") or [])
        )

        # Pick highest-impact GSC opportunity landing page
        opp_buckets: dict[str, dict[str, Any]] = {}
        for row in gsc_queries:
            p = str(row.get("page") or "/")
            if not p.startswith("/"):
                p = f"/{p}"
            pos = float(row.get("position") or 0.0)
            imps = int(row.get("impressions") or 0)
            clicks = int(row.get("clicks") or 0)
            tier = str(row.get("opportunity_tier") or "")
            is_opp = bool(
                row.get("quick_win")
                or tier in {"strike_zone", "low_ctr", "rising"}
                or (4.0 <= pos <= 35.0 and imps >= 3)
            )
            b = opp_buckets.get(p)
            if b is None:
                opp_buckets[p] = {
                    "path": p,
                    "impressions": imps,
                    "clicks": clicks,
                    "has_opp": is_opp,
                    "top_query": str(row.get("query") or ""),
                    "top_query_impr": imps,
                    "best_pos": pos if pos > 0 else 999.0,
                }
            else:
                b["impressions"] += imps
                b["clicks"] += clicks
                b["has_opp"] = b["has_opp"] or is_opp
                if pos > 0 and pos < b["best_pos"]:
                    b["best_pos"] = pos
                if imps > b["top_query_impr"]:
                    b["top_query"] = str(row.get("query") or "")
                    b["top_query_impr"] = imps

        sorted_opps = sorted(
            opp_buckets.values(),
            key=lambda b: (1 if b["has_opp"] else 0, b["impressions"], -b["best_pos"]),
            reverse=True,
        )
        top_opp = next((b for b in sorted_opps if b["impressions"] >= 3), None)

        low_fit_count = sum(
            1
            for k in keywords
            if k.get("last_match_score") is not None and int(k["last_match_score"]) < 70
        )

        prompts = ai_summary.get("prompts") or []
        ai_checked_count = int(ai_summary.get("checked_prompts") or 0)
        ai_days_since: int | None = None
        latest_ai_dt: datetime | None = None
        for pr in prompts:
            ts_raw = pr.get("last_checked_at")
            if not ts_raw:
                continue
            try:
                dt = datetime.fromisoformat(str(ts_raw).replace("Z", "+00:00"))
                if dt.tzinfo is None:
                    dt = dt.replace(tzinfo=timezone.utc)
                if latest_ai_dt is None or dt > latest_ai_dt:
                    latest_ai_dt = dt
            except Exception:
                continue
        if latest_ai_dt is not None:
            ai_days_since = max(0, (datetime.now(timezone.utc) - latest_ai_dt).days)

        ap_status = _autopilot_status_for_site(
            site,
            user,
            latest_geo_at=(hp_audit or {}).get("created_at"),
            latest_sitemap_at=(sitemap_run or {}).get("created_at"),
            latest_ai_at=latest_ai_dt.isoformat() if latest_ai_dt else None,
        )

        # Deterministic step-by-step coach recommendation
        if not conn:
            primary_action = {
                "action_id": "connect_gsc",
                "target_tab": "keywords",
                "focus_path": "",
                "focus_bucket": "",
                "cost_label": "free",
                "est_minutes": 1,
                "title_en": "Step 1: Connect Google Search Console (takes 30s)",
                "title_zh": "第 1 步：先绑定 Google Search Console（只需 30 秒，免费）",
                "reason_en": "Once connected, PrismUV pulls your real Google impressions every day automatically and shows which pages are closest to Page 1.",
                "reason_zh": "连上后每天 11:30 自动同步你的真实 Google 曝光与排名，系统就能立刻挑出“改一次最容易涨点击”的页面。",
                "cta_en": "Connect GSC Now",
                "cta_zh": "立即连接 GSC",
            }
        elif hp_audit is None:
            primary_action = {
                "action_id": "run_geo_audit",
                "target_tab": "geo",
                "focus_path": "/",
                "focus_bucket": "",
                "cost_label": "free",
                "est_minutes": 1,
                "title_en": "Run your first 100-pt Homepage GEO Audit",
                "title_zh": "先跑 1 次首页 100 分 GEO 体检（免费）",
                "reason_en": "Verifies in 5 seconds whether Google & AI engines can read your title, schema, and /llms.txt cleanly.",
                "reason_zh": "5 秒检查网站有没有误拦 ChatGPT/Google 爬虫、Title/JSON-LD 和 /llms.txt 是否齐全。",
                "cta_en": "Go to GEO Audit",
                "cta_zh": "去跑 1 次 GEO 体检",
            }
        elif blocked_bots or (not has_llms and not has_jsonld):
            primary_action = {
                "action_id": "fix_geo_foundation",
                "target_tab": "geo",
                "focus_path": "/",
                "focus_bucket": "",
                "cost_label": "free",
                "est_minutes": 3,
                "title_en": f"Fix GEO crawl blockers on {site.get('domains', [''])[0] or site_id}",
                "title_zh": (
                    f"先解除 robots.txt 对 {len(blocked_bots)} 个 AI 爬虫的拦截"
                    if blocked_bots
                    else "补齐首页缺失的 /llms.txt 与 JSON-LD（免费）"
                ),
                "reason_en": "Missing discovery files or blocked crawlers stop AI assistants and search snippets from citing your pages.",
                "reason_zh": "先把抓取入口和结构化数据铺好，后面改页面文案才能更快被 Google 和大模型收录引用。",
                "cta_en": "Open GEO Fix & Generator",
                "cta_zh": "打开 GEO 体检与一键生成器",
            }
        elif top_opp is not None:
            pos_str = f"#{round(top_opp['best_pos'], 1)}" if top_opp["best_pos"] < 999 else "SERP"
            primary_action = {
                "action_id": "optimize_top_page",
                "target_tab": "keywords",
                "focus_path": top_opp["path"],
                "focus_bucket": "opportunities",
                "cost_label": "free",
                "est_minutes": 2,
                "title_en": f"Boost {top_opp['path']} — {top_opp['impressions']} Google impressions at {pos_str}",
                "title_zh": f"本周最值得优先改 {top_opp['path']}（已获 {top_opp['impressions']} 次 Google 曝光 · {pos_str}）",
                "reason_en": f'Top query "{top_opp["top_query"]}" already has real impressions. Copy the ready-to-paste Title, Meta & FAQ to convert impressions into clicks.',
                "reason_zh": f"核心词「{top_opp['top_query']}」已经在谷歌拿到真实曝光；点开复制免代码 Title / 描述 / 2 条 FAQ 贴进页面即可撬动点击。",
                "cta_en": f"Open Copy Pack for {top_opp['path']}",
                "cta_zh": "展开这页的免代码修改文案",
            }
        elif low_fit_count > 0:
            primary_action = {
                "action_id": "fix_low_fit",
                "target_tab": "keywords",
                "focus_path": "",
                "focus_bucket": "low_fit",
                "cost_label": "free",
                "est_minutes": 3,
                "title_en": f"Align {low_fit_count} low-fit landing page(s) (<70/100)",
                "title_zh": f"修复 {low_fit_count} 个「主题跑偏待修复」页面（匹配分 <70）",
                "reason_en": "Target keywords are missing from their page <title>, <h1>, or FAQ schema.",
                "reason_zh": "这些追踪页面缺少核心词的 Title / H1 / JSON-LD 信号，直接按清单补词根即可提排名。",
                "cta_en": "View Low-Fit Pages",
                "cta_zh": "查看待修复页面",
            }
        elif ai_days_since is None or ai_days_since >= 14:
            auto_ai_scheduled = bool(ap_status["enabled"] and ap_status["paid_intel_enabled"] and ap_status["paid_tier_eligible"])
            primary_action = {
                "action_id": "probe_ai_citations",
                "target_tab": "ai",
                "focus_path": "",
                "focus_bucket": "",
                "cost_label": "quota_cached",
                "est_minutes": 1,
                "title_en": (
                    "Run bi-weekly AI Answer check (ChatGPT / Google AI Overview)"
                    if ai_days_since is not None
                    else "Run your first AI Answer Citation probe"
                ),
                "title_zh": (
                    f"距上次 AI 引用复盘已过 {ai_days_since} 天 · 可点 1 下立刻重测（或等 11:30 自动跑）"
                    if (ai_days_since is not None and auto_ai_scheduled)
                    else (
                        f"距上次 AI 引用复盘已过 {ai_days_since} 天 · 建议顺手探测 1 次"
                        if ai_days_since is not None
                        else "测 1 次用户问 Google AI Overview 会不会推荐你"
                    )
                ),
                "reason_en": (
                    "Autopilot automatically checks top 4 prompts every 14 days via 24h global cache. Or click below to run right now."
                    if auto_ai_scheduled
                    else "Shared 24h global cache saves quota across sites—check once every 2 weeks, no daily runs needed."
                ),
                "reason_zh": (
                    "全自动托管已开启：系统每 14 天在 11:30 自动探测核心 4 题（全局缓存命中 $0）；如需立刻看结果也可直接点右侧运行。"
                    if auto_ai_scheduled
                    else "不用天天点（每 2 周复盘 1 次即可），已开启 24h 跨站全局缓存，同一提问命中共享结果直接 $0 零扣费。"
                ),
                "cta_en": "Open AI Citation Tracker",
                "cta_zh": "去测一次 AI 回答引用",
            }
        elif sitemap_run is None:
            auto_geo_scheduled = bool(ap_status["enabled"] and ap_status["weekly_geo_sitemap"])
            primary_action = {
                "action_id": "scan_sitemap",
                "target_tab": "geo",
                "focus_path": "",
                "focus_bucket": "",
                "cost_label": "free",
                "est_minutes": 1,
                "title_en": "Run your first Site-Wide Sitemap GEO Scan & IndexNow Push",
                "title_zh": (
                    "跑 1 次全站 Sitemap 扫描（之后每周自动重跑 · 免费）"
                    if auto_geo_scheduled
                    else "跑 1 次全站 Sitemap 扫描并推送 IndexNow（免费）"
                ),
                "reason_en": "Checks all inner tool pages at once for duplicate titles or thin copy and pings search engines.",
                "reason_zh": "一次性检查全站内页是否有重复标题或偏薄页面，并把最新 URL 推给搜索引擎加快收录（全自动托管下周起会定期复查）。",
                "cta_en": "Open Sitemap Scanner",
                "cta_zh": "去扫全站 Sitemap",
            }
        else:
            paid_hosted = bool(ap_status["enabled"] and ap_status["paid_intel_enabled"] and ap_status["paid_tier_eligible"])
            primary_action = {
                "action_id": "all_clear",
                "target_tab": "keywords",
                "focus_path": "",
                "focus_bucket": "opportunities",
                "cost_label": "free",
                "est_minutes": 0,
                "title_en": "All search & AI foundations look solid — autopilot is running",
                "title_zh": "全自动巡检托管中 · 搜索与 AI 基础均已就位",
                "reason_en": (
                    "Daily 03:30 UTC autopilot handles GSC sync, weekly GEO/Sitemap + IndexNow ($0), bi-weekly AI Overview probes, and monthly volume refreshes."
                    if paid_hosted
                    else "Autopilot handles daily GSC sync and weekly GEO/Sitemap + IndexNow ($0) automatically."
                ),
                "reason_zh": (
                    "系统每天 11:30 自动同步 GSC、每周自动复查 GEO/Sitemap + 推 IndexNow（$0）、每 14 天自动测 AI 引用、每 30 天合批补词量；你只需专注发新页与微调高曝光文案。"
                    if paid_hosted
                    else "系统每天 11:30 自动同步 GSC 并每周免费巡检 GEO/Sitemap 与 IndexNow，你今天无需额外操作。"
                ),
                "cta_en": "Browse Opportunity Pages",
                "cta_zh": "查看机会页面",
            }

        hp_score = (hp_audit or {}).get("overall_score")
        total_impr = int(gsc_summary.get("total_impressions") or 0) if conn else 0
        total_clicks = int(gsc_summary.get("total_clicks") or 0) if conn else 0
        cit_rate = ai_summary.get("citation_rate_pct")
        checklist = [
            {
                "step_id": "gsc",
                "target_tab": "keywords",
                "status": "done" if conn else "recommended",
                "label_en": "1. Google Exposure",
                "label_zh": "① 绑 Google 曝光",
                "metric_en": f"{total_impr:,} impr · {total_clicks} clk" if conn else "Not connected",
                "metric_zh": f"{total_impr:,} 曝光 · {total_clicks} 点击" if conn else "未绑定",
            },
            {
                "step_id": "geo",
                "target_tab": "geo",
                "status": (
                    "done"
                    if hp_audit is not None and not blocked_bots and (has_llms or has_jsonld)
                    else ("recommended" if primary_action["target_tab"] == "geo" else "todo")
                ),
                "label_en": "2. Site GEO Ready",
                "label_zh": "② 全站 GEO 基建",
                "metric_en": f"Home {hp_score}/100" if hp_score is not None else "Not audited",
                "metric_zh": f"首页 {hp_score}/100" if hp_score is not None else "未体检",
            },
            {
                "step_id": "optimize",
                "target_tab": "keywords",
                "status": (
                    "recommended"
                    if primary_action["action_id"] in {"optimize_top_page", "fix_low_fit"}
                    else ("done" if conn and low_fit_count == 0 else "todo")
                ),
                "label_en": "3. Boost Top Pages",
                "label_zh": "③ 改高曝光页面",
                "metric_en": f"{len(sorted_opps)} pages w/ impr" if conn else "Wait Step 1",
                "metric_zh": f"{len(sorted_opps)} 个有曝光页" if conn else "需先完成 ①",
            },
            {
                "step_id": "ai",
                "target_tab": "ai",
                "status": (
                    "done"
                    if ai_checked_count > 0 and ai_days_since is not None and ai_days_since < 14
                    else ("recommended" if primary_action["action_id"] == "probe_ai_citations" else "todo")
                ),
                "label_en": "4. Bi-Weekly AI Check",
                "label_zh": "④ AI 引用双周复盘",
                "metric_en": (
                    f"{cit_rate}% cited ({ai_days_since}d ago)"
                    if ai_checked_count > 0 and ai_days_since is not None
                    else "Optional · 24h cache"
                ),
                "metric_zh": (
                    f"引用 {cit_rate}% · {ai_days_since}天前测"
                    if ai_checked_count > 0 and ai_days_since is not None
                    else "每2周1次 · 全局缓存"
                ),
            },
        ]

        return {
            "site_id": site_id,
            "primary_action": primary_action,
            "checklist": checklist,
            "autopilot": ap_status,
            "cache_policy": {
                "scope": "global_cross_site",
                "volume_ttl_days": 30,
                "serp_ttl_hours": 24,
                "ai_citation_ttl_hours": 24,
            },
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
            return {
                "volume_enriched": 0,
                "serp_checked": 0,
                "volume_cache_hits": 0,
                "serp_cache_hits": 0,
                "cost_usd": 0.0,
                "keywords": [],
            }

        limit = body.limit if body else 10
        country = (body.country if body else "US").strip().upper() or "US"
        cache_get = getattr(repo, "get_global_intel_cache_many", None)
        cache_put = getattr(repo, "put_global_intel_cache_many", None)

        volume_enriched = 0
        volume_cache_hits = 0
        serp_checked = 0
        serp_cache_hits = 0
        total_cost = 0.0

        # 1. Batch Search Volume & CPC via Global 30d Cache + DataForSEO fallback
        norm_to_key = {_norm_cache_text(r["keyword"]): f"{country}:{_norm_cache_text(r['keyword'])}" for r in kw_rows if _norm_cache_text(r["keyword"])}
        cached_vols = cache_get("keyword_volume", list(norm_to_key.values())) if callable(cache_get) else {}
        miss_kws: list[str] = []
        seen_miss: set[str] = set()
        for row in kw_rows:
            norm_kw = _norm_cache_text(row["keyword"])
            vkey = norm_to_key.get(norm_kw, "")
            cached_hit = cached_vols.get(vkey) if vkey else None
            if cached_hit is not None:
                volume_cache_hits += 1
                if cached_hit.get("search_volume") is not None or cached_hit.get("cpc_usd") is not None or cached_hit.get("competition_level") is not None:
                    repo.update_keyword_serp_enrichment(
                        site_id,
                        row["id"],
                        search_volume=cached_hit.get("search_volume"),
                        cpc_usd=cached_hit.get("cpc_usd"),
                        competition_level=cached_hit.get("competition_level"),
                        update_rank=False,
                    )
                    volume_enriched += 1
            elif norm_kw and norm_kw not in seen_miss:
                seen_miss.add(norm_kw)
                miss_kws.append(norm_kw)

        if miss_kws and settings.dataforseo_enabled:
            check_quota_or_402(
                user,
                settings,
                resource="serp_checks",
                current_count=repo.get_user_serp_checks_today(user["id"]),
            )
            _, dfs_spent_today = repo.get_global_provider_usage_today("dataforseo")
            if dfs_spent_today < settings.max_daily_dataforseo_usd:
                try:
                    by_kw, cost = fetch_batch_search_volume(
                        miss_kws,
                        settings,
                        country=country,
                    )
                    total_cost += cost
                    repo.record_provider_usage(user["id"], "dataforseo", calls=1, cost_usd=cost)
                    pos_cache: dict[str, dict[str, Any]] = {}
                    neg_cache: dict[str, dict[str, Any]] = {}
                    for norm_kw in miss_kws:
                        hit = by_kw.get(norm_kw)
                        if hit is not None:
                            pos_cache[f"{country}:{norm_kw}"] = hit
                        elif bool(by_kw) or cost > 0:
                            neg_cache[f"{country}:{norm_kw}"] = {
                                "search_volume": None,
                                "cpc_usd": None,
                                "competition_level": None,
                            }
                    if callable(cache_put):
                        if pos_cache:
                            cache_put("keyword_volume", pos_cache, ttl_hours=720, provider="dataforseo")
                        if neg_cache:
                            cache_put("keyword_volume", neg_cache, ttl_hours=168, provider="dataforseo")
                    for row in kw_rows:
                        norm_kw = _norm_cache_text(row["keyword"])
                        hit = by_kw.get(norm_kw)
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

        # 2. Live Google SERP Rank, Top Competitors & PAA via Global 24h Cache + Serper/DataForSEO fallback
        targets = sorted(
            kw_rows,
            key=lambda r: (r.get("serp_checked_at") is not None, r.get("serp_checked_at") or ""),
        )[: min(limit, 15)]
        target_pairs = [
            (row, f"{(row.get('target_country') or country).strip().upper() or country}:{_norm_cache_text(row['keyword'])}")
            for row in targets
        ]
        cached_serps = (
            cache_get("serp_rank", [k for _, k in target_pairs])
            if callable(cache_get)
            else {}
        )
        hit_pairs = [(row, k) for row, k in target_pairs if k in cached_serps]
        live_pairs = [(row, k) for row, k in target_pairs if k not in cached_serps]

        for row, skey in hit_pairs:
            serp = analyze_cached_serp_for_site(cached_serps[skey], site.get("domains") or [])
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
            serp_cache_hits += 1

        serper_calls_today, _ = repo.get_global_provider_usage_today("serper")
        serper_ok = settings.serper_enabled and serper_calls_today < settings.max_daily_serper_calls
        _, dfs_spent_now = repo.get_global_provider_usage_today("dataforseo") if settings.dataforseo_enabled else (0, 0.0)
        dfs_ok = settings.dataforseo_enabled and dfs_spent_now < settings.max_daily_dataforseo_usd

        if live_pairs and (serper_ok or dfs_ok):
            check_quota_or_402(
                user,
                settings,
                resource="serp_checks",
                current_count=repo.get_user_serp_checks_today(user["id"]),
                adding=len(live_pairs),
            )
            new_serp_cache_serper: dict[str, dict[str, Any]] = {}
            new_serp_cache_dfs: dict[str, dict[str, Any]] = {}
            for row, skey in live_pairs:
                serp: dict[str, Any] | None = None
                used_provider = ""
                kw_country = (row.get("target_country") or country).strip().upper() or country
                if serper_ok and serper_calls_today < settings.max_daily_serper_calls:
                    try:
                        serp = fetch_serper_rank(
                            row["keyword"],
                            site.get("domains") or [],
                            settings,
                            country=kw_country,
                            num=20,
                        )
                        used_provider = "serper"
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
                        used_provider = "dataforseo"
                        total_cost += dfs_cost
                        dfs_spent_now += dfs_cost
                        repo.record_provider_usage(user["id"], "dataforseo", calls=1, cost_usd=dfs_cost)
                    except Exception:
                        serp = None
                if serp is None:
                    continue
                raw_cache = serp.pop("_raw_cache", None)
                if isinstance(raw_cache, dict):
                    if used_provider == "serper":
                        new_serp_cache_serper[skey] = raw_cache
                    elif used_provider == "dataforseo":
                        new_serp_cache_dfs[skey] = raw_cache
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

            if callable(cache_put):
                if new_serp_cache_serper:
                    cache_put("serp_rank", new_serp_cache_serper, ttl_hours=24, provider="serper")
                if new_serp_cache_dfs:
                    cache_put("serp_rank", new_serp_cache_dfs, ttl_hours=24, provider="dataforseo")

        return {
            "volume_enriched": volume_enriched,
            "serp_checked": serp_checked,
            "volume_cache_hits": volume_cache_hits,
            "serp_cache_hits": serp_cache_hits,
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

    # Keep finalized results briefly, scoped to the current verified connection.
    ai_cache: OrderedDict[tuple, tuple[float, dict[str, Any]]] = OrderedDict()
    ai_cache_lock = Lock()

    @router.get("/sites/{site_id}/gsc/ai-performance")
    def gsc_ai_performance(
        site_id: str,
        response: Response,
        window_days: int = Query(default=7, ge=1, le=90),
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=False)
        response.headers["Cache-Control"] = "private, no-store"
        conn = repo.get_gsc_connection(site_id)
        if not conn or not conn.get("refresh_token_enc") or not conn.get("property_url"):
            raise HTTPException(status_code=404, detail="Connect a Search Console property first")
        encrypted = conn["refresh_token_enc"]
        key = (site_id, conn["property_url"], window_days, hashlib.sha256(encrypted.encode()).digest())
        with ai_cache_lock:
            cached = ai_cache.get(key)
            if cached and cached[0] > time.monotonic():
                ai_cache.move_to_end(key)
                return cached[1]
        try:
            token = exchange_gsc_refresh_token(decrypt_secret(encrypted, settings.session_secret), settings)
            report = fetch_gsc_ai_performance(token, conn["property_url"], days=window_days)
        except GscApiError as exc:
            if exc.code == "no_data":
                raise HTTPException(status_code=503, detail="Finalized Google metrics unavailable") from None
            raise HTTPException(status_code=502, detail="Search Console request failed") from None
        except (httpx.HTTPError, ValueError, TypeError, KeyError, IndexError, AttributeError):
            raise HTTPException(status_code=502, detail="Search Console report unavailable") from None
        with ai_cache_lock:
            ai_cache[key] = (time.monotonic() + 600, report)
            ai_cache.move_to_end(key)
            if len(ai_cache) > 128:
                ai_cache.popitem(last=False)
        return report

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
            "global_cache_enabled": True,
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
            return {"checked": 0, "cached_skipped": 0, "global_cache_hits": 0, "cost_usd": 0.0, "summary": _ai_summary_with_engines(site_id, user, days=30)}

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
                "global_cache_hits": 0,
                "cost_usd": 0.0,
                "summary": _ai_summary_with_engines(site_id, user, days=30),
            }

        site_domains = site.get("domains") or []
        site_name = str(site.get("name") or "")
        cache_get = getattr(repo, "get_global_intel_cache_many", None)
        cache_put = getattr(repo, "put_global_intel_cache_many", None)

        global_cache_hits = 0
        live_to_probe: list[dict[str, Any]] = []
        if not force_refresh and callable(cache_get):
            probe_keys = [
                f"{effective_engine}:{(m.get('country') or 'US').strip().upper() or 'US'}:{_norm_cache_text(m['prompt'])}"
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
                        engine=effective_engine,
                        prompt=m["prompt"],
                    )
                    repo.save_ai_citation_run(site_id, m["id"], re_scored)
                    global_cache_hits += 1
                else:
                    live_to_probe.append(m)
        else:
            live_to_probe = list(to_probe)

        if not live_to_probe:
            return {
                "checked": global_cache_hits,
                "cached_skipped": cached_skipped,
                "global_cache_hits": global_cache_hits,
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
                adding=len(live_to_probe),
            )
        elif use_dfs_chatgpt:
            cgpt_used, _ = repo.get_user_provider_usage_monthly(user["id"], "dataforseo_chatgpt")
            check_quota_or_402(
                user,
                settings,
                resource="chatgpt_checks",
                current_count=cgpt_used,
                adding=len(live_to_probe),
            )
        else:
            check_quota_or_402(
                user,
                settings,
                resource="serp_checks",
                current_count=repo.get_user_serp_checks_today(user["id"]),
                adding=len(live_to_probe),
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
            live_to_probe = live_to_probe[:allowed_remaining]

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

        if len(live_to_probe) > 1:
            with ThreadPoolExecutor(max_workers=min(2, len(live_to_probe))) as executor:
                probe_results = list(executor.map(_execute_probe, live_to_probe))
        else:
            probe_results = [_execute_probe(m) for m in live_to_probe]

        live_checked = 0
        total_cost = 0.0
        last_err = ""
        new_ai_cache_by_provider: dict[str, dict[str, dict[str, Any]]] = {}
        for m, provider_tag, res, cost, err in probe_results:
            if res is None:
                if err:
                    last_err = err
                continue
            total_cost += cost
            raw_cache = res.pop("_raw_cache", None)
            if isinstance(raw_cache, dict):
                gkey = f"{effective_engine}:{(m.get('country') or 'US').strip().upper() or 'US'}:{_norm_cache_text(m['prompt'])}"
                new_ai_cache_by_provider.setdefault(provider_tag, {})[gkey] = raw_cache
            repo.record_provider_usage(user["id"], provider_tag, calls=1, cost_usd=cost)
            repo.save_ai_citation_run(site_id, m["id"], res)
            live_checked += 1

        if callable(cache_put) and new_ai_cache_by_provider:
            for p_tag, entries in new_ai_cache_by_provider.items():
                cache_put("ai_citation", entries, ttl_hours=24, provider=p_tag)

        if global_cache_hits + live_checked == 0 and last_err:
            raise HTTPException(status_code=502, detail=f"AI citation check failed: {last_err}")

        return {
            "checked": global_cache_hits + live_checked,
            "cached_skipped": cached_skipped,
            "global_cache_hits": global_cache_hits,
            "cost_usd": round(total_cost, 6),
            "summary": _ai_summary_with_engines(site_id, user, days=30),
        }

    return router
