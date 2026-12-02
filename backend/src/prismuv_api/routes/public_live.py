from __future__ import annotations

from typing import Any

from fastapi import APIRouter, HTTPException, Query

from prismuv_api.db import PrismRepository
from prismuv_api.demo_data import build_public_demo_payload


def create_public_live_router(repo: PrismRepository) -> APIRouter:
    router = APIRouter(prefix="/v1/public", tags=["public"])

    @router.get("/demo")
    def public_demo() -> dict[str, Any]:
        return build_public_demo_payload()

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
