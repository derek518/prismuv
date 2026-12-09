from __future__ import annotations

from contextlib import asynccontextmanager
from urllib.parse import urlparse

from fastapi import FastAPI, Request, Response

from prismuv_api.batcher import EventBatcher
from prismuv_api.config import Settings
from prismuv_api.db import PrismRepository
from prismuv_api.routes.auth_routes import build_auth_dependencies, create_auth_router
from prismuv_api.routes.billing import create_billing_router
from prismuv_api.routes.copilot import create_copilot_router
from prismuv_api.routes.docs_routes import create_docs_router
from prismuv_api.routes.ingest import create_ingest_router
from prismuv_api.routes.public_live import create_public_live_router
from prismuv_api.routes.revenue import create_revenue_router
from prismuv_api.routes.search_intel import create_search_intel_router
from prismuv_api.routes.sites import create_sites_router
from prismuv_api.scheduler import create_scheduler


def create_app(
    settings: Settings | None = None,
    repo: PrismRepository | None = None,
    start_scheduler: bool | None = None,
) -> FastAPI:
    cfg = settings or Settings()
    owns_repo = repo is None
    db_repo = repo or PrismRepository(cfg.database_url, schema_path=cfg.prismuv_schema_path)
    batcher = EventBatcher(db_repo)

    use_scheduler = cfg.scheduler_enabled if start_scheduler is None else start_scheduler
    scheduler = create_scheduler(db_repo, cfg) if use_scheduler else None

    @asynccontextmanager
    async def lifespan(app_instance: FastAPI):
        if cfg.admin_password.strip():
            admin = db_repo.ensure_admin_user(cfg.admin_email, cfg.admin_name, cfg.admin_password)
            if admin:
                db_repo.bootstrap_default_site(
                    owner_user_id=admin["id"],
                    site_id="lokadrop",
                    name="LokaDrop Matrix",
                    domains=["lokadrop.com", "www.lokadrop.com"],
                    public_share_slug="lokadrop",
                )
                from urllib.parse import urlparse

                raw_host = (urlparse(cfg.public_base_url).hostname or "").strip().lower()
                self_domains = ["prismuv.com", "www.prismuv.com", "127.0.0.1", "localhost"]
                if raw_host and raw_host not in self_domains:
                    self_domains.insert(0, raw_host)
                db_repo.bootstrap_default_site(
                    owner_user_id=admin["id"],
                    site_id="prismuv",
                    name="PrismUV Official",
                    domains=self_domains,
                    public_share_slug="prismuv",
                    group_tag="Self-Monitoring",
                    primary_goal_event="copy_1line_js",
                    default_funnel=(
                        "Self-Acquisition Pipeline",
                        ["pageview", "copy_1line_js", "pricing_cta_clicked", "signup_completed"],
                    ),
                    default_goals=[
                        ("Copy 1-Line JS", "copy_1line_js", 0.0),
                        ("Pricing CTA Clicked", "pricing_cta_clicked", 19.0),
                        ("Signup Completed", "signup_completed", 29.0),
                    ],
                )
        batcher.start()
        if scheduler is not None:
            scheduler.start()
        app_instance.state.batcher = batcher
        try:
            yield
        finally:
            if scheduler is not None:
                scheduler.shutdown(wait=False)
            await batcher.stop()
            if owns_repo:
                db_repo.close()

    app = FastAPI(
        title="PrismUV Observatory API",
        version="2.0.0",
        lifespan=lifespan,
        docs_url=None,
        redoc_url=None,
    )

    parsed_pub = urlparse(cfg.public_base_url)
    pub_scheme = parsed_pub.scheme or "https"
    pub_host = (parsed_pub.hostname or "").lower()
    trusted_origins = {
        cfg.public_base_url.rstrip("/"),
        "http://127.0.0.1:18200",
        "http://localhost:18200",
        "http://127.0.0.1:3000",
        "http://localhost:3000",
    }
    if pub_host:
        bare = pub_host.removeprefix("www.")
        trusted_origins.add(f"{pub_scheme}://{bare}")
        trusted_origins.add(f"{pub_scheme}://www.{bare}")

    @app.middleware("http")
    async def scoped_cors_middleware(request: Request, call_next):
        origin = request.headers.get("origin")
        path = request.url.path
        is_public_ingest = (
            path.startswith(("/t/", "/s/", "/p/"))
            or path in ("/f.js", "/prismuv.js")
        )
        if request.method == "OPTIONS" and origin:
            if is_public_ingest:
                return Response(
                    status_code=204,
                    headers={
                        "Access-Control-Allow-Origin": "*",
                        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
                        "Access-Control-Allow-Headers": "Content-Type",
                    },
                )
            if origin in trusted_origins:
                return Response(
                    status_code=204,
                    headers={
                        "Access-Control-Allow-Origin": origin,
                        "Access-Control-Allow-Credentials": "true",
                        "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
                        "Access-Control-Allow-Headers": "Authorization, Content-Type",
                        "Vary": "Origin",
                    },
                )
            return Response(status_code=403, content="CORS origin disallowed")

        response = await call_next(request)
        if origin and not is_public_ingest and origin in trusted_origins:
            response.headers["Access-Control-Allow-Origin"] = origin
            response.headers["Access-Control-Allow-Credentials"] = "true"
            response.headers["Vary"] = "Origin"
        return response

    resolve_optional_user, require_user, require_site_access = build_auth_dependencies(db_repo, cfg)

    app.include_router(create_auth_router(db_repo, cfg, resolve_optional_user, require_user))
    app.include_router(create_ingest_router(db_repo, batcher, cfg))
    app.include_router(create_public_live_router(db_repo))
    app.include_router(create_sites_router(db_repo, cfg, require_user, require_site_access))
    app.include_router(create_revenue_router(db_repo, cfg, require_user, require_site_access))
    app.include_router(create_search_intel_router(db_repo, cfg, require_user, require_site_access))
    app.include_router(create_copilot_router(db_repo, cfg, require_user, require_site_access))
    app.include_router(create_billing_router(db_repo, cfg, require_user))
    app.include_router(create_docs_router(cfg, db_repo))

    @app.get("/health")
    def health() -> dict[str, object]:
        ok = db_repo.health_check()
        b_stats = batcher.stats() if hasattr(batcher, "stats") else {}
        degraded = (not ok) or bool(b_stats.get("consecutive_failures") and b_stats.get("pending"))
        return {
            "status": "degraded" if degraded else "ok",
            "service": "prismuv-api",
            "batcher": b_stats,
        }

    return app
