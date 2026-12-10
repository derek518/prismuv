from __future__ import annotations

from typing import Any, Literal

from fastapi import APIRouter, Body, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from prismuv_api.config import Settings
from prismuv_api.copilot import (
    evaluate_site_keywords_on_page,
    generate_geo_assets,
    synthesize_growth_recommendations,
)
from prismuv_api.db import PrismRepository
from prismuv_api.plans import decrypt_secret
from prismuv_api.routes.sites import inspect_site_install
from prismuv_api.search_providers import (
    exchange_gsc_refresh_token,
    fetch_gsc_search_analytics,
    fetch_gsc_site_totals,
    list_gsc_properties,
    match_gsc_property,
)


class GeneratePlanRequest(BaseModel):
    include_install_check: bool = False


class GrowthRefreshRequest(BaseModel):
    include_install_check: bool = True
    max_paths: int = Field(default=12, ge=1, le=25)


class UpdateTaskRequest(BaseModel):
    status: Literal["open", "applied", "dismissed"]
    applied_release_tag: str | None = None


def _summarize_tasks(tasks: list[dict[str, Any]]) -> dict[str, int]:
    return {
        "total": len(tasks),
        "open": sum(1 for t in tasks if t.get("status") == "open"),
        "p0_open": sum(1 for t in tasks if t.get("status") == "open" and t.get("priority") == "P0"),
        "applied": sum(1 for t in tasks if t.get("status") == "applied"),
        "dismissed": sum(1 for t in tasks if t.get("status") == "dismissed"),
    }


def _is_specific_path(target_path: str | None) -> bool:
    clean = str(target_path or "").strip()
    return bool(clean and clean.startswith("/") and "*" not in clean)


def _page_metrics_map(repo: PrismRepository, site_id: str) -> dict[str, dict[str, Any]]:
    try:
        rows = repo.get_site_pages(site_id, period="7d", limit=200)
    except Exception:
        return {}
    return {
        str(r.get("path") or "/"): {
            "clean_uv": int(r.get("clean_uv") or 0),
            "conversion_rate": float(r.get("conversion_rate") or 0.0),
            "open_js_errors": int(r.get("open_js_errors") or 0),
        }
        for r in rows
    }


def _attach_impact(
    tasks: list[dict[str, Any]],
    current_metrics: dict[str, Any],
    *,
    page_metrics: dict[str, dict[str, Any]] | None = None,
) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    pmap = page_metrics or {}
    for t in tasks:
        item = dict(t)
        base = item.get("baseline_metrics") or {}
        if item.get("status") == "applied" and isinstance(base, dict) and base:
            t_path = str(item.get("target_path") or "").strip()
            use_page_scope = _is_specific_path(t_path) and "page_clean_uv" in base
            if use_page_scope:
                cur_page = pmap.get(t_path) or {"clean_uv": 0, "conversion_rate": 0.0, "open_js_errors": 0}
                uv_delta = int(cur_page.get("clean_uv") or 0) - int(base.get("page_clean_uv") or 0)
                conv_delta = round(
                    float(cur_page.get("conversion_rate") or 0.0) - float(base.get("page_conversion_rate") or 0.0),
                    2,
                )
                err_delta = int(cur_page.get("open_js_errors") or 0) - int(base.get("page_open_js_errors") or 0)
                scope = "page"
            else:
                uv_delta = int(current_metrics.get("clean_uv") or 0) - int(base.get("clean_uv") or 0)
                conv_delta = round(
                    float(current_metrics.get("conversion_rate") or 0.0) - float(base.get("conversion_rate") or 0.0),
                    2,
                )
                err_delta = int(current_metrics.get("open_js_errors") or 0) - int(base.get("open_js_errors") or 0)
                scope = "site"
            item["impact_delta"] = {
                "scope": scope,
                "clean_uv_delta": uv_delta,
                "conversion_rate_delta": conv_delta,
                "geo_score_delta": (
                    int(current_metrics["geo_score"]) - int(base["geo_score"])
                    if current_metrics.get("geo_score") is not None and base.get("geo_score") is not None
                    else None
                ),
                "open_js_errors_delta": err_delta,
            }
        else:
            item["impact_delta"] = None
        out.append(item)
    return out


def _resolve_homepage_audit(repo: PrismRepository, site_id: str) -> dict[str, Any] | None:
    getter = getattr(repo, "get_homepage_geo_audit", None)
    if callable(getter):
        return getter(site_id)
    audits = repo.list_geo_audits(site_id, limit=15)
    for a in audits:
        if (str(a.get("path") or "/").strip() or "/") == "/":
            return a
    return audits[0] if audits else None


def _prioritize_geo_audits(repo: PrismRepository, site_id: str, limit: int = 5) -> list[dict[str, Any]]:
    hp_audit = _resolve_homepage_audit(repo, site_id)
    recent = repo.list_geo_audits(site_id, limit=limit)
    if not hp_audit:
        return recent
    hp_id = hp_audit.get("id")
    return [hp_audit, *[a for a in recent if a.get("id") != hp_id]][:limit]


def _latest_task_timestamp(tasks: list[dict[str, Any]]) -> str | None:
    stamps = [str(t.get("updated_at") or t.get("created_at") or "") for t in tasks]
    stamps = [s for s in stamps if s]
    return max(stamps) if stamps else None


def _current_snapshot(repo: PrismRepository, site_id: str, *, target_path: str | None = None) -> dict[str, Any]:
    ov = repo.get_site_overview(site_id, period="7d")
    hp_audit = _resolve_homepage_audit(repo, site_id)
    snap: dict[str, Any] = {
        "clean_uv": int(ov.get("clean_uv") or 0),
        "conversion_rate": float(ov.get("conversion_rate") or 0.0),
        "open_js_errors": int(ov.get("open_js_errors") or 0),
        "geo_score": hp_audit.get("overall_score") if hp_audit else None,
        "geo_audit_path": (hp_audit.get("path") or "/") if hp_audit else None,
    }
    if _is_specific_path(target_path):
        pmap = _page_metrics_map(repo, site_id)
        pg = pmap.get(str(target_path).strip()) or {"clean_uv": 0, "conversion_rate": 0.0, "open_js_errors": 0}
        snap["target_path"] = str(target_path).strip()
        snap["page_clean_uv"] = int(pg["clean_uv"])
        snap["page_conversion_rate"] = float(pg["conversion_rate"])
        snap["page_open_js_errors"] = int(pg["open_js_errors"])
    return snap


def create_copilot_router(
    repo: PrismRepository,
    settings: Settings,
    require_user,
    require_site_access,
) -> APIRouter:
    router = APIRouter(prefix="/v1", tags=["copilot"])

    @router.get("/sites/{site_id}/copilot/tasks")
    def list_copilot_tasks(
        site_id: str,
        status: Literal["all", "open", "applied", "dismissed"] = Query(default="all"),
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=False)
        all_tasks = repo.list_growth_recommendations(site_id, status=None, limit=100)
        summary = _summarize_tasks(all_tasks)
        current = _current_snapshot(repo, site_id)
        pmap = _page_metrics_map(repo, site_id)
        filtered = all_tasks if status == "all" else [t for t in all_tasks if t.get("status") == status]
        return {
            "site_id": site_id,
            "tasks": _attach_impact(filtered, current, page_metrics=pmap),
            "summary": summary,
            "current_metrics": current,
            "last_refreshed_at": _latest_task_timestamp(all_tasks),
            "auto_schedule_utc": "03:30",
        }

    @router.post("/sites/{site_id}/copilot/generate")
    def generate_copilot_tasks(
        site_id: str,
        body: GeneratePlanRequest | None = Body(default=None),
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        site = require_site_access(site_id, user, write=True)
        overview = repo.get_site_overview(site_id, period="30d")
        pages = repo.get_site_pages(site_id, period="30d", limit=30)
        geo_audits = _prioritize_geo_audits(repo, site_id, limit=5)
        keywords = repo.list_site_keywords(site_id, period="30d")
        gsc_queries = repo.list_gsc_queries(site_id, limit=200)
        errors_payload = repo.get_site_errors(site_id, period="30d")
        sitemap_runs = repo.list_sitemap_geo_runs(site_id, limit=1)
        ai_visibility = repo.get_ai_visibility_summary(site_id, days=30)

        install_check: dict[str, Any] | None = None
        if body and body.include_install_check and (site.get("domains") or []):
            try:
                install_check = inspect_site_install(site_id, f"https://{site['domains'][0]}/")
            except Exception:
                install_check = None

        items = synthesize_growth_recommendations(
            site,
            overview=overview,
            pages=pages,
            geo_audits=geo_audits,
            keywords=keywords,
            gsc_queries=gsc_queries,
            errors=errors_payload.get("errors") or [],
            install_check=install_check,
            sitemap_run=sitemap_runs[0] if sitemap_runs else None,
            ai_visibility=ai_visibility,
        )
        generated_count = repo.upsert_growth_recommendations(site_id, items, prune_stale_open=True)
        rec_evt = getattr(repo, "record_account_lifecycle_event", None)
        if callable(rec_evt):
            try:
                rec_evt(
                    user_id=user["id"],
                    site_id=site_id,
                    event_name="first_action_taken",
                    is_internal=(user.get("role") == "admin"),
                    meta={"action": "growth_refresh", "generated_count": generated_count},
                    dedupe_per_user=True,
                )
            except Exception:
                pass
        all_tasks = repo.list_growth_recommendations(site_id, status=None, limit=100)
        current = _current_snapshot(repo, site_id)
        pmap = _page_metrics_map(repo, site_id)
        return {
            "site_id": site_id,
            "generated_count": generated_count,
            "install_check": install_check,
            "tasks": _attach_impact(all_tasks, current, page_metrics=pmap),
            "summary": _summarize_tasks(all_tasks),
            "current_metrics": current,
            "last_refreshed_at": _latest_task_timestamp(all_tasks),
            "auto_schedule_utc": "03:30",
        }

    @router.post("/sites/{site_id}/growth/refresh")
    def refresh_site_growth_loop(
        site_id: str,
        body: GrowthRefreshRequest | None = Body(default=None),
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        """Zero-paid-quota one-click refresh: syncs GSC (if connected), checks on-page keyword fit, and updates Growth Actions."""
        site = require_site_access(site_id, user, write=True)
        warnings: list[str] = []
        gsc_synced_rows = 0

        if settings.google_oauth_enabled:
            conn = repo.get_gsc_connection(site_id)
            if conn and conn.get("refresh_token_enc"):
                try:
                    rt = decrypt_secret(conn["refresh_token_enc"], settings.session_secret)
                    at = exchange_gsc_refresh_token(rt, settings)
                    props = list_gsc_properties(at)
                    prop_url = (conn.get("property_url") or "").strip() or match_gsc_property(props, site.get("domains") or [])
                    if prop_url:
                        rows = fetch_gsc_search_analytics(at, prop_url, days=28)
                        site_totals = fetch_gsc_site_totals(at, prop_url, days=28)
                        gsc_synced_rows = repo.replace_gsc_query_metrics(site_id, rows, window_days=28, site_totals=site_totals)
                        repo.upsert_gsc_connection(
                            site_id,
                            user_id=conn["user_id"],
                            google_email=conn.get("google_email", ""),
                            property_url=prop_url,
                            available_properties=props,
                            refresh_token_enc=None,
                            last_error="",
                        )
                except Exception as exc:
                    warnings.append(f"GSC sync skipped: {exc}")

        keywords_checked = 0
        try:
            max_paths = body.max_paths if body else 12
            keywords_checked = evaluate_site_keywords_on_page(repo, site, max_paths=max_paths)
        except Exception as exc:
            warnings.append(f"On-page fit check partial: {exc}")

        install_check: dict[str, Any] | None = None
        if (body is None or body.include_install_check) and (site.get("domains") or []):
            try:
                install_check = inspect_site_install(site_id, f"https://{site['domains'][0]}/")
            except Exception:
                install_check = None

        items = synthesize_growth_recommendations(
            site,
            overview=repo.get_site_overview(site_id, period="30d"),
            pages=repo.get_site_pages(site_id, period="30d", limit=30),
            geo_audits=_prioritize_geo_audits(repo, site_id, limit=5),
            keywords=repo.list_site_keywords(site_id, period="30d"),
            gsc_queries=repo.list_gsc_queries(site_id, limit=200),
            errors=repo.get_site_errors(site_id, period="30d").get("errors") or [],
            install_check=install_check,
            sitemap_run=(repo.list_sitemap_geo_runs(site_id, limit=1) or [None])[0],
            ai_visibility=repo.get_ai_visibility_summary(site_id, days=30),
        )
        generated_count = repo.upsert_growth_recommendations(site_id, items, prune_stale_open=True)
        rec_evt = getattr(repo, "record_account_lifecycle_event", None)
        if callable(rec_evt):
            try:
                rec_evt(
                    user_id=user["id"],
                    site_id=site_id,
                    event_name="first_action_taken",
                    is_internal=(user.get("role") == "admin"),
                    meta={"action": "growth_refresh", "generated_count": generated_count},
                    dedupe_per_user=True,
                )
            except Exception:
                pass
        all_tasks = repo.list_growth_recommendations(site_id, status=None, limit=100)
        current = _current_snapshot(repo, site_id)
        pmap = _page_metrics_map(repo, site_id)
        return {
            "site_id": site_id,
            "gsc_synced_rows": gsc_synced_rows,
            "keywords_checked": keywords_checked,
            "generated_count": generated_count,
            "warnings": warnings,
            "tasks": _attach_impact(all_tasks, current, page_metrics=pmap),
            "summary": _summarize_tasks(all_tasks),
            "current_metrics": current,
            "last_refreshed_at": _latest_task_timestamp(all_tasks),
            "auto_schedule_utc": "03:30",
        }

    @router.patch("/sites/{site_id}/copilot/tasks/{task_id}")
    def patch_copilot_task(
        site_id: str,
        task_id: str,
        body: UpdateTaskRequest,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=True)
        existing_tasks = repo.list_growth_recommendations(site_id, status=None, limit=100)
        target_rec = next((t for t in existing_tasks if str(t.get("id")) == str(task_id)), None)
        target_path = str(target_rec.get("target_path") or "") if target_rec else None
        baseline = _current_snapshot(repo, site_id, target_path=target_path) if body.status == "applied" else None
        updated = repo.update_growth_recommendation(
            site_id,
            task_id,
            status=body.status,
            applied_release_tag=body.applied_release_tag,
            baseline_metrics=baseline,
        )
        if not updated:
            raise HTTPException(status_code=404, detail="Growth task not found")
        if body.status == "applied":
            rec_evt = getattr(repo, "record_account_lifecycle_event", None)
            if callable(rec_evt):
                try:
                    rec_evt(
                        user_id=user["id"],
                        site_id=site_id,
                        event_name="first_action_taken",
                        is_internal=(user.get("role") == "admin"),
                        meta={"action": "task_applied", "task_id": str(task_id)},
                        dedupe_per_user=True,
                    )
                except Exception:
                    pass
        current = _current_snapshot(repo, site_id)
        pmap = _page_metrics_map(repo, site_id)
        return {"task": _attach_impact([updated], current, page_metrics=pmap)[0], "current_metrics": current}

    @router.delete("/sites/{site_id}/copilot/tasks/{task_id}")
    def remove_copilot_task(
        site_id: str,
        task_id: str,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        require_site_access(site_id, user, write=True)
        if not repo.delete_growth_recommendation(site_id, task_id):
            raise HTTPException(status_code=404, detail="Growth task not found")
        return {"deleted": True}

    @router.post("/sites/{site_id}/copilot/generate-assets")
    def build_copilot_geo_assets(
        site_id: str,
        user: dict[str, Any] = Depends(require_user),
    ) -> dict[str, Any]:
        site = require_site_access(site_id, user, write=False)
        hp_audit = _resolve_homepage_audit(repo, site_id)
        keywords = repo.list_site_keywords(site_id, period="30d")
        pages = repo.get_site_pages(site_id, period="30d", limit=15)
        sitemap_runs = repo.list_sitemap_geo_runs(site_id, limit=1)
        gsc_queries = repo.list_gsc_queries(site_id, limit=200)
        return generate_geo_assets(
            site,
            geo_audit=hp_audit,
            keywords=keywords,
            pages=pages,
            sitemap_run=sitemap_runs[0] if sitemap_runs else None,
            gsc_queries=gsc_queries,
        )

    return router
