from __future__ import annotations

import argparse
import json
import sys

import uvicorn

from prismuv_api.app import create_app
from prismuv_api.config import Settings
from prismuv_api.db import PrismRepository
from prismuv_api.scheduler import run_daily_maintenance


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="PrismUV CLI & API server")
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("init-db", help="Apply PostgreSQL schema & bootstrap admin user + LokaDrop")
    sub.add_parser("serve", help="Run FastAPI server")
    sub.add_parser("maintenance", help="Run rollup, cluster detection & autosite sync now")
    seed_p = sub.add_parser("seed-showcase", help="Seed LokaDrop showcase telemetry dataset")
    seed_p.add_argument("--site-id", default="lokadrop")
    clear_p = sub.add_parser("clear-showcase", help="Remove showcase-* synthetic rows")
    clear_p.add_argument("--site-id", default="lokadrop")

    args = parser.parse_args(argv)
    cfg = Settings()

    if args.command == "init-db":
        repo = PrismRepository(cfg.database_url, schema_path=cfg.prismuv_schema_path)
        try:
            repo.init_db()
            if cfg.admin_password.strip():
                admin = repo.ensure_admin_user(cfg.admin_email, cfg.admin_name, cfg.admin_password)
                if admin:
                    repo.bootstrap_default_site(
                        owner_user_id=admin["id"],
                        site_id="lokadrop",
                        name="LokaDrop Matrix",
                        domains=["lokadrop.com", "www.lokadrop.com"],
                        public_share_slug="lokadrop",
                    )
        finally:
            repo.close()
        return 0

    if args.command == "maintenance":
        repo = PrismRepository(cfg.database_url, schema_path=cfg.prismuv_schema_path)
        try:
            run_daily_maintenance(repo, cfg)
        finally:
            repo.close()
        return 0

    if args.command == "seed-showcase":
        repo = PrismRepository(cfg.database_url, schema_path=cfg.prismuv_schema_path)
        try:
            res = repo.seed_showcase_dataset(args.site_id)
            print(json.dumps({"site_id": args.site_id, **res}))
        finally:
            repo.close()
        return 0

    if args.command == "clear-showcase":
        repo = PrismRepository(cfg.database_url, schema_path=cfg.prismuv_schema_path)
        try:
            deleted = repo.clear_showcase_dataset(args.site_id)
            print(json.dumps({"site_id": args.site_id, "deleted_events": deleted}))
        finally:
            repo.close()
        return 0

    if args.command == "serve":
        app = create_app(cfg)
        uvicorn.run(app, host=cfg.api_host, port=cfg.api_port, log_level="info")
        return 0

    return 1


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
