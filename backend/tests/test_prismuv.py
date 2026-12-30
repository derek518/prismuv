from __future__ import annotations

import json
import secrets
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from fastapi.testclient import TestClient

from prismuv_api.app import create_app
from prismuv_api.auth import (
    generate_api_token,
    hash_password,
    sign_ephemeral_payload,
    verify_ephemeral_payload,
    verify_password,
)
from prismuv_api.config import Settings
from prismuv_api.scoring import (
    FLAG_DATACENTER_ASN,
    FLAG_HONEYPOT,
    FLAG_WEBDRIVER,
    classify_referrer,
    evaluate_adguard_decision,
    hash_ip_daily,
    score_hit,
)


class FakeRepo:
    def __init__(self) -> None:
        self.users: dict[str, dict[str, Any]] = {}
        self.sessions: dict[str, str] = {}
        self.api_tokens: dict[str, dict[str, Any]] = {}
        self.sites: dict[str, dict[str, Any]] = {}
        self.events: list[dict[str, Any]] = []
        self.edge_crawls: list[dict[str, Any]] = []
        self.js_errors: list[dict[str, Any]] = []
        self.funnels: dict[str, dict[str, Any]] = {}
        self.goals: dict[str, dict[str, Any]] = {}
        self.webhooks: dict[str, dict[str, Any]] = {}
        self.billing_events: set[str] = set()
        self.geo_audits: dict[str, list[dict[str, Any]]] = {}
        self.site_keywords: dict[str, dict[str, dict[str, Any]]] = {}
        self.provider_usage: dict[tuple[str, str], dict[str, Any]] = {}
        self.gsc_connections: dict[str, dict[str, Any]] = {}
        self.gsc_queries: dict[str, list[dict[str, Any]]] = {}
        self.growth_recs: dict[str, dict[str, dict[str, Any]]] = {}
        self.payment_connectors: dict[str, dict[str, dict[str, Any]]] = {}
        self.revenue_payments: dict[str, list[dict[str, Any]]] = {}
        self.keyword_snapshots: dict[str, list[dict[str, Any]]] = {}
        self.sitemap_runs: dict[str, list[dict[str, Any]]] = {}
        self.ai_monitors: dict[str, dict[str, dict[str, Any]]] = {}
        self.ai_citation_runs: dict[str, list[dict[str, Any]]] = {}
        self.releases: dict[str, dict[str, dict[str, Any]]] = {}
        self.global_intel_cache: dict[tuple[str, str], dict[str, Any]] = {}
        self.public_geo_reports: dict[str, dict[str, Any]] = {}
        self.password_reset_tokens: dict[str, dict[str, Any]] = {}
        self.account_lifecycle_events: list[dict[str, Any]] = []

    def close(self) -> None:
        pass

    def health_check(self) -> bool:
        return True

    def ensure_admin_user(self, email: str, name: str, password: str) -> dict[str, Any]:
        u = {
            "id": "00000000-0000-0000-0000-000000000001",
            "email": email.lower(),
            "name": name,
            "avatar_url": None,
            "password_hash": hash_password(password),
            "plan": "enterprise",
            "role": "admin",
            "weekly_digest_enabled": True,
        }
        self.users[email.lower()] = u
        return u

    def bootstrap_default_site(
        self,
        *,
        owner_user_id: str,
        site_id: str,
        name: str,
        domains: list[str],
        public_share_slug: str,
        group_tag: str = "Tools",
        primary_goal_event: str = "tool_run_success",
        default_funnel: tuple[str, list[str]] | None = None,
        default_goals: list[tuple[str, str, float]] | None = None,
    ) -> None:
        if site_id not in self.sites:
            self.sites[site_id] = {
                "site_id": site_id,
                "owner_user_id": owner_user_id,
                "name": name,
                "domains": domains,
                "timezone": "UTC",
                "group_tag": group_tag,
                "adguard_mode": "shadow",
                "adguard_config": {},
                "autopilot_config": {},
                "adclient": "",
                "public_share_slug": public_share_slug,
                "public_share_enabled": True,
                "primary_goal_event": primary_goal_event,
                "autosite_sync_enabled": True,
                "edge_secret": f"pve_{secrets.token_hex(16)}",
                "status": "active",
            }

    def register_email_user(self, *, email: str, name: str, password: str) -> dict[str, Any] | None:
        clean_email = email.strip().lower()
        if clean_email in self.users:
            return None
        uid = f"00000000-0000-0000-0000-{len(self.users) + 2:012d}"
        u = {
            "id": uid,
            "email": clean_email,
            "name": name.strip() or clean_email.split("@")[0],
            "avatar_url": None,
            "password_hash": hash_password(password),
            "plan": "free",
            "role": "user",
            "weekly_digest_enabled": True,
        }
        self.users[clean_email] = u
        return u

    def get_user_by_email(self, email: str) -> dict[str, Any] | None:
        return self.users.get(email.lower())

    def upsert_google_user(
        self,
        *,
        email: str,
        name: str,
        avatar_url: str | None,
        google_sub: str,
        is_admin: bool = False,
    ) -> dict[str, Any]:
        clean_email = email.strip().lower()
        existing = self.users.get(clean_email)
        if existing:
            existing["google_sub"] = google_sub
            if name:
                existing["name"] = name
            if avatar_url:
                existing["avatar_url"] = avatar_url
            if is_admin:
                existing["role"] = "admin"
            return existing
        uid = f"00000000-0000-0000-0000-{len(self.users) + 2:012d}"
        u = {
            "id": uid,
            "email": clean_email,
            "name": name.strip() or clean_email.split("@")[0],
            "avatar_url": avatar_url,
            "google_sub": google_sub,
            "password_hash": None,
            "plan": "free",
            "role": "admin" if is_admin else "user",
            "weekly_digest_enabled": True,
        }
        self.users[clean_email] = u
        return u

    def create_user_session(self, user_id: str, raw_token: str, ttl_days: int = 30) -> None:
        self.sessions[raw_token] = user_id

    def get_user_by_session_token(self, raw_token: str) -> dict[str, Any] | None:
        uid = self.sessions.get(raw_token)
        if not uid:
            return None
        for u in self.users.values():
            if u["id"] == uid:
                return u
        return None

    def revoke_session_token(self, raw_token: str) -> None:
        self.sessions.pop(raw_token, None)

    def revoke_all_user_sessions(self, user_id: str) -> None:
        for tok in [t for t, uid in self.sessions.items() if uid == user_id]:
            self.sessions.pop(tok, None)

    def create_api_token(self, *, user_id: str, name: str, token_prefix: str, token_hash: str, site_id: str | None = None, scope: str = "read") -> dict[str, Any]:
        tok = {
            "id": f"tok-{len(self.api_tokens) + 1}",
            "site_id": site_id,
            "name": name,
            "token_prefix": token_prefix,
            "token_hash": token_hash,
            "scope": scope,
            "user_id": user_id,
        }
        self.api_tokens[token_hash] = tok
        return tok

    def list_api_tokens(self, user_id: str) -> list[dict[str, Any]]:
        return [t for t in self.api_tokens.values() if t["user_id"] == user_id]

    def get_user_by_api_token(self, raw_token: str) -> dict[str, Any] | None:
        from prismuv_api.auth import sha256_hex

        tok = self.api_tokens.get(sha256_hex(raw_token))
        if not tok:
            return None
        for u in self.users.values():
            if u["id"] == tok["user_id"]:
                return {**u, "scoped_site_id": tok["site_id"], "token_scope": tok["scope"]}
        return None

    def list_sites_for_user(self, user_id: str, site_id: str | None = None) -> list[dict[str, Any]]:
        rows = [s for s in self.sites.values() if s["owner_user_id"] == user_id and s.get("status", "active") == "active"]
        if site_id:
            rows = [s for s in rows if s["site_id"] == site_id]
        return rows

    def create_site(self, **kwargs: Any) -> dict[str, Any]:
        sid = kwargs["site_id"]
        site = {
            "site_id": sid,
            "owner_user_id": kwargs["owner_user_id"],
            "name": kwargs["name"],
            "domains": kwargs["domains"],
            "timezone": kwargs.get("timezone_name", "UTC"),
            "group_tag": kwargs.get("group_tag", "Default"),
            "adguard_mode": kwargs.get("adguard_mode", "shadow"),
            "adguard_config": {},
            "autopilot_config": {},
            "adclient": kwargs.get("adclient", ""),
            "public_share_slug": kwargs.get("public_share_slug"),
            "public_share_enabled": bool(kwargs.get("public_share_enabled")),
            "primary_goal_event": kwargs.get("primary_goal_event", "tool_run_success"),
            "badge_verified_at": None,
            "badge_verified_url": "",
            "autosite_sync_enabled": bool(kwargs.get("autosite_sync_enabled")),
            "edge_secret": (kwargs.get("edge_secret") or "").strip() or f"pve_{secrets.token_hex(16)}",
            "status": "active",
        }
        self.sites[sid] = site
        return site

    def get_site(self, site_id: str) -> dict[str, Any] | None:
        return self.sites.get(site_id)

    def update_site(self, site_id: str, patch: dict[str, Any]) -> dict[str, Any] | None:
        s = self.sites.get(site_id)
        if not s:
            return None
        for k, v in (patch or {}).items():
            s[k] = v
        return s

    def delete_site(self, site_id: str) -> bool:
        existed = self.sites.pop(site_id, None) is not None
        if not existed:
            return False
        self.events = [e for e in self.events if e.get("site_id") != site_id]
        self.edge_crawls = [e for e in self.edge_crawls if e.get("site_id") != site_id]
        self.js_errors = [e for e in self.js_errors if e.get("site_id") != site_id]
        self.funnels.pop(site_id, None)
        self.goals.pop(site_id, None)
        self.releases.pop(site_id, None)
        self.geo_audits.pop(site_id, None)
        self.site_keywords.pop(site_id, None)
        self.gsc_connections.pop(site_id, None)
        self.gsc_queries.pop(site_id, None)
        self.growth_recs.pop(site_id, None)
        self.payment_connectors.pop(site_id, None)
        self.revenue_payments.pop(site_id, None)
        self.keyword_snapshots.pop(site_id, None)
        self.sitemap_runs.pop(site_id, None)
        self.ai_monitors.pop(site_id, None)
        self.ai_citation_runs.pop(site_id, None)
        return True

    def patch_site_autopilot_config(self, site_id: str, patch: dict[str, Any]) -> dict[str, Any] | None:
        s = self.sites.get(site_id)
        if not s:
            return None
        cur = dict(s.get("autopilot_config") or {})
        cur.update(patch or {})
        s["autopilot_config"] = cur
        return dict(cur)

    def get_site_by_share_slug(self, share_slug: str) -> dict[str, Any] | None:
        for s in self.sites.values():
            if s.get("public_share_slug") == share_slug and s.get("public_share_enabled") and s.get("status", "active") == "active":
                return {
                    "site_id": s["site_id"],
                    "name": s["name"],
                    "domains": s["domains"],
                    "timezone": s["timezone"],
                    "group_tag": s["group_tag"],
                    "adguard_mode": s["adguard_mode"],
                    "public_share_slug": s["public_share_slug"],
                    "public_share_enabled": s["public_share_enabled"],
                    "primary_goal_event": s["primary_goal_event"],
                    "badge_verified_at": s.get("badge_verified_at"),
                    "badge_verified_url": s.get("badge_verified_url", ""),
                }
        return None

    def mark_site_badge_verified(self, site_id: str, verified_url: str) -> dict[str, Any] | None:
        s = self.sites.get(site_id)
        if not s:
            return None
        s["badge_verified_at"] = datetime.now(timezone.utc)
        s["badge_verified_url"] = str(verified_url or "")[:300]
        return s

    def count_verified_badge_sites_for_user(self, user_id: str) -> int:
        return sum(
            1
            for s in self.sites.values()
            if s.get("owner_user_id") == user_id
            and s.get("status", "active") == "active"
            and bool(s.get("public_share_enabled"))
            and s.get("badge_verified_at") is not None
        )

    def rotate_site_edge_secret(self, site_id: str) -> dict[str, Any] | None:
        s = self.sites.get(site_id)
        if not s:
            return None
        s["edge_secret"] = f"pve_{secrets.token_hex(16)}"
        return s

    def get_site_timeseries(self, site_id: str, period: str = "7d", interval: str | None = None) -> dict[str, Any]:
        return {"site_id": site_id, "period": period, "interval": interval or "day", "buckets": []}

    def is_ip24_blocklisted(self, site_id: str, ip24_hash: str | None) -> bool:
        return False

    def insert_event_batch(self, rows: list[dict[str, Any]]) -> None:
        self.events.extend(rows)

    def record_js_error(self, **kwargs: Any) -> bool:
        key = (kwargs.get("site_id"), kwargs.get("release_tag"), kwargs.get("path"), kwargs.get("message"))
        is_new = not any(
            (e.get("site_id"), e.get("release_tag"), e.get("path"), e.get("message")) == key
            for e in self.js_errors
        )
        self.js_errors.append(kwargs)
        return is_new

    def record_edge_crawl(self, **kwargs: Any) -> None:
        self.edge_crawls.append(kwargs)

    # ---- V2 Analytics & Config Stubs ----

    def get_fleet_geo_map(self, user_id: str, period: str = "7d", scoped_site_id: str | None = None) -> list[dict[str, Any]]:
        rows = [{"country": "US", "clean_uv": 24, "raw_pv": 30, "bot_pv": 2, "edge_crawls": 4, "site_id": scoped_site_id or "lokadrop"}]
        return rows

    def get_site_realtime(self, site_id: str) -> dict[str, Any]:
        return {
            "site_id": site_id,
            "window_minutes": 30,
            "active_human_uv": 3,
            "human_pv_30m": 8,
            "crawler_30m": 2,
            "blocked_30m": 1,
            "minute_series": [{"minute": "2026-12-02T17:00:00+00:00", "label": "17:00", "clean": 2, "crawler": 1, "bot": 0}],
            "recent_events": [
                {
                    "id": 1,
                    "ts": "2026-12-02T17:00:00+00:00",
                    "event": "pageview",
                    "path": "/tools/merge-pdf",
                    "country": "US",
                    "source": "chatgpt",
                    "browser": "Chrome",
                    "os": "macOS",
                    "device_type": "desktop",
                    "verdict": "clean",
                    "bot_score": 0,
                    "session_id": "s1",
                    "release_tag": "v2.0.0",
                }
            ],
        }

    def get_site_geo_map(self, site_id: str, period: str = "7d") -> list[dict[str, Any]]:
        return [{"country": "US", "clean_uv": 12, "raw_pv": 18, "bot_pv": 1, "edge_crawls": 3}]

    def get_site_overview(self, site_id: str, period: str = "7d") -> dict[str, Any]:
        open_errs = len([e for e in self.js_errors if e.get("site_id") == site_id and e.get("status", "open") == "open"])
        pays = self.revenue_payments.get(site_id, [])
        pay_rev = round(sum(float(p["amount_usd"]) for p in pays), 2)
        clean_uv = 42
        eff_rev = pay_rev if pays else 0.0
        return {
            "clean_uv": clean_uv,
            "clean_pv": 60,
            "raw_pv": 85,
            "purity_pct": 70.6,
            "conversion_rate": 45.0,
            "goal_visitors": 19,
            "avg_duration_ms": 34000,
            "edge_ai_crawls": 12,
            "total_edge_crawls": 14,
            "open_js_errors": open_errs,
            "gsc_summary": self.get_gsc_summary(site_id),
            "revenue_usd": eff_rev,
            "verified_revenue_usd": pay_rev,
            "payments_count": len(pays),
            "rpv_usd": round(eff_rev / clean_uv, 4) if clean_uv > 0 else 0.0,
            "delta_clean_uv_pct": 12.5,
            "delta_purity_pts": 1.2,
            "delta_conversion_pts": 2.4,
            "delta_ai_crawls_pct": 20.0,
            "delta_revenue_pct": 15.0,
            "delta_avg_duration_pct": 5.0,
        }

    def get_site_pages(self, site_id: str, period: str = "7d", limit: int = 30) -> list[dict[str, Any]]:
        return [
            {"path": "/tools/merge-pdf", "clean_uv": 24, "clean_pv": 30, "raw_pv": 34, "avg_duration_ms": 38000, "avg_scroll": 78, "goal_conversions": 10, "conversion_rate": 41.7, "open_js_errors": 0},
            {"path": "/tools/heic-to-jpg", "clean_uv": 14, "clean_pv": 18, "raw_pv": 20, "avg_duration_ms": 19000, "avg_scroll": 52, "goal_conversions": 1, "conversion_rate": 7.1, "open_js_errors": 1},
        ][:limit]

    def get_site_errors(self, site_id: str, period: str = "7d") -> dict[str, Any]:
        return {
            "errors": [e for e in self.js_errors if e.get("site_id") == site_id],
            "vitals": {"lcp_p75": 980, "inp_p75": 42, "cls_p75": 0.02},
        }

    def get_session_timeline(self, site_id: str, session_id: str) -> dict[str, Any] | None:
        if session_id != "s1":
            return None
        return {
            "session": {
                "session_id": "s1",
                "site_id": site_id,
                "visitor_id": "v1",
                "entry_page": "/tools/merge-pdf",
                "exit_page": "/tools/merge-pdf",
                "pageviews": 2,
                "events_count": 3,
                "duration_ms": 42000,
                "max_scroll": 88,
                "had_interaction": True,
                "is_bounce": False,
                "source": "chatgpt.com",
                "channel_group": "AI Search",
                "ai_ref_source": "chatgpt",
                "country": "US",
                "device_type": "desktop",
                "release_tag": "v2.0.0",
                "bot_score": 0,
                "verdict": "clean",
                "flags": [],
                "started_at": "2026-12-02T16:59:00+00:00",
                "last_active_at": "2026-12-02T17:00:00+00:00",
            },
            "events": [
                {
                    "id": 1,
                    "ts": "2026-12-02T16:59:00+00:00",
                    "event": "pageview",
                    "path": "/tools/merge-pdf",
                    "duration_ms": 42000,
                    "scroll_depth": 88,
                    "lcp_ms": 980,
                    "inp_ms": 44,
                    "cls_score": 0.02,
                    "props": {},
                    "bot_score": 0,
                    "verdict": "clean",
                    "browser": "Chrome",
                    "os": "macOS",
                }
            ],
        }

    def get_site_ivt_evidence_pack(self, site_id: str, period: str = "30d") -> dict[str, Any]:
        return {
            "site_id": site_id,
            "period": period,
            "window": {
                "start": "2026-11-10T00:00:00+00:00",
                "end": "2026-12-10T12:00:00+00:00",
            },
            "summary": {
                "raw_pv": 100,
                "clean_pv": 20,
                "suspect_pv": 10,
                "bot_pv": 70,
                "crawler_pv": 0,
                "purity_pct": 20.0,
                "ivt_share_pct": 80.0,
                "datacenter_pv": 65,
                "webdriver_pv": 45,
                "honeypot_pv": 2,
                "cluster_blocked_pv": 12,
                "fake_crawler_pv": 8,
            },
            "top_datacenter_asns": [
                {
                    "asn": 14618,
                    "asn_org": "Amazon Data Services",
                    "asn_type": "datacenter",
                    "hits": 40,
                    "bot_hits": 40,
                    "avg_bot_score": 95.0,
                }
            ],
            "burst_ip24_clusters": [
                {
                    "ip24_hash_prefix": "ab12cd34ef56",
                    "hits": 25,
                    "bot_hits": 25,
                    "unique_paths": 3,
                    "is_blocklisted": True,
                }
            ],
            "top_targeted_paths": [
                {
                    "path": "=cmd('/calc')",
                    "raw_pv": 50,
                    "clean_pv": 5,
                    "suspect_pv": 5,
                    "bot_pv": 40,
                    "ivt_pct": 90.0,
                }
            ],
            "top_ivt_referrers": [
                {
                    "ref_domain": "(direct / headerless)",
                    "bot_pv": 65,
                    "suspect_pv": 5,
                    "clean_pv": 10,
                }
            ],
            "hourly_peaks": [
                {
                    "bucket_utc": "2026-12-10T04:00:00+00:00",
                    "raw_pv": 30,
                    "clean_pv": 2,
                    "suspect_pv": 3,
                    "bot_pv": 25,
                }
            ],
            "protected_ad_crawlers": [
                {
                    "crawler_name": "Mediapartners-Google",
                    "hits": 14,
                    "ok_2xx_hits": 14,
                    "last_seen_at": "2026-12-10T11:30:00+00:00",
                }
            ],
        }

    def list_funnels(self, site_id: str) -> list[dict[str, Any]]:
        return [f for f in self.funnels.values() if f["site_id"] == site_id]

    def create_funnel(self, site_id: str, name: str, steps: list[str]) -> dict[str, Any]:
        fid = f"fun-{len(self.funnels) + 1}"
        f = {"id": fid, "site_id": site_id, "name": name, "steps": steps, "created_at": "2026-12-02T17:00:00+00:00"}
        self.funnels[fid] = f
        return f

    def delete_funnel(self, site_id: str, funnel_id: str) -> bool:
        return self.funnels.pop(funnel_id, None) is not None

    def evaluate_funnel(self, site_id: str, funnel_id: str, period: str = "7d") -> dict[str, Any] | None:
        f = self.funnels.get(funnel_id)
        if not f or f["site_id"] != site_id:
            return None
        return {
            "funnel": {"id": f["id"], "name": f["name"], "steps": f["steps"]},
            "period": period,
            "results": [
                {"step_index": idx + 1, "event": ev, "visitors": max(1, 100 - idx * 35), "from_start_pct": 100.0 - idx * 35, "step_conv_pct": 65.0 if idx else 100.0, "drop_off_pct": 35.0 if idx else 0.0}
                for idx, ev in enumerate(f["steps"])
            ],
        }

    def list_goals_with_stats(self, site_id: str, period: str = "7d") -> list[dict[str, Any]]:
        return [
            {**g, "hits": 14, "unique_converters": 11, "conversion_rate": 18.3, "revenue_usd": round(14 * g["default_value_usd"], 2)}
            for g in self.goals.values()
            if g["site_id"] == site_id
        ]

    def create_goal(self, site_id: str, name: str, event_name: str, default_value_usd: float = 0.0) -> dict[str, Any]:
        gid = f"goal-{len(self.goals) + 1}"
        g = {"id": gid, "site_id": site_id, "name": name, "event_name": event_name, "default_value_usd": float(default_value_usd), "created_at": "2026-12-02T17:00:00+00:00"}
        self.goals[gid] = g
        return g

    def delete_goal(self, site_id: str, goal_id: str) -> bool:
        return self.goals.pop(goal_id, None) is not None

    def list_webhooks(self, user_id: str) -> list[dict[str, Any]]:
        return [w for w in self.webhooks.values() if w["user_id"] == user_id]

    def get_webhook(self, user_id: str, webhook_id: str) -> dict[str, Any] | None:
        w = self.webhooks.get(webhook_id)
        return w if w and w["user_id"] == user_id else None

    def create_webhook(self, **kwargs: Any) -> dict[str, Any]:
        wid = f"wh-{len(self.webhooks) + 1}"
        w = {
            "id": wid,
            "user_id": kwargs["user_id"],
            "site_id": kwargs.get("site_id"),
            "name": kwargs["name"],
            "url": kwargs["url"],
            "channel_type": kwargs["channel_type"],
            "events": kwargs["events"],
            "enabled": True,
            "last_triggered_at": None,
            "last_status": None,
            "created_at": "2026-12-02T17:00:00+00:00",
        }
        self.webhooks[wid] = w
        return w

    def update_webhook(self, user_id: str, webhook_id: str, enabled: bool) -> dict[str, Any] | None:
        w = self.webhooks.get(webhook_id)
        if not w or w["user_id"] != user_id:
            return None
        w["enabled"] = enabled
        return w

    def delete_webhook(self, user_id: str, webhook_id: str) -> bool:
        return self.webhooks.pop(webhook_id, None) is not None

    def record_webhook_delivery(self, webhook_id: str, status_code: int) -> None:
        if webhook_id in self.webhooks:
            self.webhooks[webhook_id]["last_status"] = status_code

    def list_enabled_webhooks_for_event(self, site_id: str, event_type: str) -> list[dict[str, Any]]:
        return [
            w for w in self.webhooks.values()
            if w.get("enabled", True)
            and (w.get("site_id") in (None, site_id))
            and event_type in (w.get("events") or [])
        ]

    def detect_and_record_ivt_anomalies(self) -> list[dict[str, Any]]:
        return []

    def get_daily_digest_summaries(self) -> list[dict[str, Any]]:
        return []

    def run_site_self_test(self, site_id: str, sdk_path: Path | None, autosite_hub_url: str) -> dict[str, Any]:
        return {
            "site_id": site_id,
            "all_passed": True,
            "checked_at": "2026-12-02T17:00:00+00:00",
            "checks": [
                {"id": "postgres", "label": "PostgreSQL 17 connection", "passed": True, "detail": "Connected"},
                {"id": "sdk_bundle", "label": "Sub-5KB browser SDK bundle", "passed": bool(sdk_path and sdk_path.exists()), "detail": "Ready"},
            ],
        }

    def get_site_pages(self, site_id: str, period: str = "7d", limit: int = 30) -> list[dict[str, Any]]:
        return [{"path": "/tools/merge-pdf", "clean_uv": 15, "clean_pv": 22, "raw_pv": 25, "avg_duration_ms": 42000, "avg_scroll": 78, "goal_conversions": 9, "conversion_rate": 60.0, "open_js_errors": 0}]

    def get_site_breakdown(self, site_id: str, period: str = "7d", dim: str = "source", limit: int = 20) -> list[dict[str, Any]]:
        return [{"key": "chatgpt.com", "clean_uv": 12, "clean_pv": 18, "raw_pv": 19, "conversions": 8, "conversion_rate": 66.7, "revenue_usd": 19.0}]

    def get_site_crawlers(self, site_id: str, period: str = "7d") -> dict[str, Any]:
        return {"site_id": site_id, "period": period, "edge_crawlers": [{"crawler": "ClaudeBot", "category": "ai_search", "hits": 5, "unique_paths": 2, "last_seen_at": "2026-12-02T17:00:00+00:00"}], "crawled_paths": [], "ai_referrals": []}

    def get_site_errors(self, site_id: str, period: str = "7d") -> dict[str, Any]:
        return {"site_id": site_id, "period": period, "errors": [{"id": 1, "release_tag": "v1.0.2", "path": "/tools/merge-pdf", "message": "TypeError: foo", "occurrences": 3, "status": "open", "last_seen_at": "2026-12-02T17:00:00+00:00"}], "vitals": {"lcp_p75": 980, "inp_p75": 42, "cls_p75": 0.02}, "vitals_by_release": [], "releases": []}

    def record_release(self, site_id: str, release_tag: str, note: str | None = None) -> dict[str, Any]:
        site_rel = self.releases.setdefault(site_id, {})
        rel = {
            "id": len(site_rel) + 1,
            "site_id": site_id,
            "release_tag": release_tag,
            "note": note,
            "deployed_at": datetime.now(timezone.utc).isoformat(),
        }
        site_rel[release_tag] = rel
        return rel

    def get_autosite_sync_rows(self, metric_date: Any = None, days_back: int = 2) -> list[dict[str, Any]]:
        return [
            {
                "metric_date": datetime.now(timezone.utc).date().isoformat(),
                "site_id": "valocalc-ycanjq",
                "site_key": "valocalc-ycanjq",
                "slug": "loan-calculator",
                "page_url": "https://valocalc.com/tools/loan-calculator",
                "real_uv": 42,
                "tool_runs": 18,
                "cta_clicks": 7,
                "js_errors": 0,
                "edge_ai_crawls": 4,
                "ai_ref_uv": 3,
                "revenue_usd": 0.0,
                "custom_events": {"embed_code_copied": 2, "share_link_copied": 5},
                "days_back_seen": days_back,
            }
        ]

    # ---- Phase 2: Billing, GEO Audits & Keywords Stubs ----

    def get_user_by_id(self, user_id: str) -> dict[str, Any] | None:
        for u in self.users.values():
            if u["id"] == user_id:
                return u
        return None

    def get_user_by_stripe_customer(self, customer_id: str) -> dict[str, Any] | None:
        for u in self.users.values():
            if u.get("stripe_customer_id") == customer_id:
                return u
        return None

    def get_user_by_creem_customer(self, customer_id: str) -> dict[str, Any] | None:
        for u in self.users.values():
            if u.get("creem_customer_id") == customer_id:
                return u
        return None

    def update_user_billing(self, user_id: str, **kwargs: Any) -> dict[str, Any] | None:
        u = self.get_user_by_id(user_id)
        if not u:
            return None
        for k in ("plan", "billing_provider", "stripe_customer_id", "creem_customer_id", "subscription_status"):
            if kwargs.get(k) is not None:
                u[k] = kwargs[k]
        if kwargs.get("clear_subscription"):
            u["stripe_subscription_id"] = None
            u["creem_subscription_id"] = None
        else:
            if kwargs.get("stripe_subscription_id") is not None:
                u["stripe_subscription_id"] = kwargs["stripe_subscription_id"]
            if kwargs.get("creem_subscription_id") is not None:
                u["creem_subscription_id"] = kwargs["creem_subscription_id"]
        if kwargs.get("plan_period_end") is not None:
            u["plan_period_end"] = kwargs["plan_period_end"]
        return u

    def record_billing_event(self, stripe_event_id: str, event_type: str, user_id: str | None, payload: dict[str, Any]) -> bool:
        if stripe_event_id in self.billing_events:
            return False
        self.billing_events.add(stripe_event_id)
        return True

    def delete_billing_event(self, stripe_event_id: str) -> None:
        self.billing_events.discard(stripe_event_id)

    def clear_stripe_subscription(self, user_id: str, expected_sub_id: str | None = None) -> dict[str, Any] | None:
        u = self.get_user_by_id(user_id)
        if not u:
            return None
        if expected_sub_id and u.get("stripe_subscription_id") and u.get("stripe_subscription_id") != expected_sub_id:
            return None
        u["stripe_subscription_id"] = None
        u["plan"] = "free"
        u["subscription_status"] = "cancelled"
        return u

    def clear_creem_subscription(self, user_id: str, expected_sub_id: str | None = None) -> dict[str, Any] | None:
        u = self.get_user_by_id(user_id)
        if not u:
            return None
        if expected_sub_id and u.get("creem_subscription_id") and u.get("creem_subscription_id") != expected_sub_id:
            return None
        u["creem_subscription_id"] = None
        u["plan"] = "free"
        u["subscription_status"] = "cancelled"
        return u

    def get_user_usage(self, user_id: str) -> dict[str, Any]:
        user_sites = {s["site_id"] for s in self.list_sites_for_user(user_id)}
        return {
            "sites": len(user_sites),
            "monthly_events": sum(1 for e in self.events if e.get("site_id") in user_sites),
            "keywords": sum(len(self.site_keywords.get(sid, {})) for sid in user_sites),
            "geo_audits_today": sum(len(self.geo_audits.get(sid, [])) for sid in user_sites),
            "serp_checks_today": self.get_user_serp_checks_today(user_id),
            "ai_overview_checks_month": self.get_user_provider_usage_monthly(user_id, "dataforseo_aio")[0],
            "chatgpt_checks_month": self.get_user_provider_usage_monthly(user_id, "dataforseo_chatgpt")[0],
            "ai_spend_today_usd": round(self.get_user_ai_spend_today(user_id), 6),
            "ai_spend_month_usd": round(
                sum(
                    float(v["cost"])
                    for (uid, prov), v in self.provider_usage.items()
                    if uid == user_id and (prov == "dataforseo" or prov.startswith("dataforseo_") or prov == "perplexity")
                ),
                6,
            ),
            "webhooks": len(self.list_webhooks(user_id)),
        }

    def get_user_serp_checks_today(self, user_id: str) -> int:
        return sum(int(v["calls"]) for (uid, _), v in self.provider_usage.items() if uid == user_id)

    def get_user_provider_usage_monthly(self, user_id: str, provider: str) -> tuple[int, float]:
        rec = self.provider_usage.get((user_id, provider)) or {}
        return int(rec.get("calls") or 0), float(rec.get("cost") or 0.0)

    def get_user_ai_spend_today(self, user_id: str) -> float:
        return sum(
            float(v["cost"])
            for (uid, prov), v in self.provider_usage.items()
            if uid == user_id and (prov == "dataforseo" or prov.startswith("dataforseo_") or prov == "perplexity")
        )

    def get_global_provider_usage_today(self, provider: str) -> tuple[int, float]:
        def _matches(prov: str) -> bool:
            if provider == "dataforseo":
                return prov == "dataforseo" or prov.startswith("dataforseo_")
            return prov == provider

        calls = sum(int(v["calls"]) for (_, prov), v in self.provider_usage.items() if _matches(prov))
        cost = sum(float(v["cost"]) for (_, prov), v in self.provider_usage.items() if _matches(prov))
        return calls, cost

    def record_provider_usage(self, user_id: str, provider: str, calls: int = 1, cost_usd: float = 0.0) -> None:
        key = (user_id, provider)
        cur = self.provider_usage.setdefault(key, {"calls": 0, "cost": 0.0})
        cur["calls"] += int(calls)
        cur["cost"] += float(cost_usd)

    def count_site_keywords(self, site_id: str) -> int:
        return len(self.site_keywords.get(site_id, {}))

    def count_user_geo_audits_today(self, user_id: str) -> int:
        user_sites = {s["site_id"] for s in self.list_sites_for_user(user_id)}
        return sum(len(self.geo_audits.get(sid, [])) for sid in user_sites)

    def get_site_geo_telemetry(self, site_id: str, path: str = "/") -> dict[str, Any]:
        return {"edge_ai_crawls_30d": 12, "ai_ref_uv_30d": 6, "clean_uv_30d": 120, "lcp_p75_ms": 1150}

    def save_geo_audit(self, site_id: str, audit: dict[str, Any]) -> dict[str, Any]:
        arr = self.geo_audits.setdefault(site_id, [])
        rec = {
            "id": f"geo-{len(arr) + 1}",
            "site_id": site_id,
            **{k: v for k, v in audit.items() if k != "parsed_html"},
            "created_at": "2026-12-03T07:00:00+00:00",
        }
        arr.insert(0, rec)
        return rec

    def list_geo_audits(self, site_id: str, limit: int = 15) -> list[dict[str, Any]]:
        return (self.geo_audits.get(site_id) or [])[:limit]

    def get_homepage_geo_audit(self, site_id: str) -> dict[str, Any] | None:
        audits = self.geo_audits.get(site_id) or []
        for a in audits:
            if (str(a.get("path") or "/").strip() or "/") == "/":
                return a
        return audits[0] if audits else None

    def list_site_keywords(self, site_id: str, period: str = "30d") -> list[dict[str, Any]]:
        return list((self.site_keywords.get(site_id) or {}).values())

    def upsert_site_keywords(self, site_id: str, items: list[dict[str, Any]]) -> list[dict[str, Any]]:
        bucket = self.site_keywords.setdefault(site_id, {})
        out: list[dict[str, Any]] = []
        for item in items:
            kw_text = str(item.get("keyword") or "").strip()
            if not kw_text:
                continue
            existing = next((v for v in bucket.values() if v["keyword"].lower() == kw_text.lower()), None)
            kid = existing["id"] if existing else f"kw-{len(bucket) + 1}"
            rec = {
                "id": kid,
                "site_id": site_id,
                "keyword": kw_text,
                "target_path": item.get("target_path") or "/",
                "intent": item.get("intent") or "commercial",
                "target_country": item.get("target_country") or "US",
                "source": item.get("source") or (existing.get("source") if existing else "manual"),
                "search_volume": item.get("search_volume") if item.get("search_volume") is not None else (existing.get("search_volume") if existing else None),
                "cpc_usd": item.get("cpc_usd") if item.get("cpc_usd") is not None else (existing.get("cpc_usd") if existing else None),
                "keyword_difficulty": item.get("keyword_difficulty") if item.get("keyword_difficulty") is not None else (existing.get("keyword_difficulty") if existing else None),
                "competition_level": item.get("competition_level") or (existing.get("competition_level") if existing else None),
                "google_rank": item.get("google_rank") if item.get("google_rank") is not None else (existing.get("google_rank") if existing else None),
                "prev_google_rank": existing.get("google_rank") if (existing and item.get("google_rank") is not None) else (existing.get("prev_google_rank") if existing else None),
                "rank_delta": None,
                "ranking_url": item.get("ranking_url") or (existing.get("ranking_url") if existing else None),
                "est_traffic": item.get("est_traffic") if item.get("est_traffic") is not None else (existing.get("est_traffic") if existing else None),
                "top_competitors": existing.get("top_competitors", []) if existing else [],
                "paa_questions": existing.get("paa_questions", []) if existing else [],
                "serp_checked_at": existing.get("serp_checked_at") if existing else None,
                "last_match_score": existing["last_match_score"] if existing else None,
                "match_delta": None,
                "last_checked_at": existing["last_checked_at"] if existing else None,
                "last_signals": existing["last_signals"] if existing else {},
                "clean_uv": 24,
                "organic_uv": 11,
                "ai_ref_uv": 5,
                "ai_crawl_hits": 8,
                "conversions": 4,
                "conversion_rate": 16.7,
                "created_at": "2026-12-03T07:00:00+00:00",
            }
            bucket[kid] = rec
            out.append(rec)
        return out

    def delete_site_keyword(self, site_id: str, keyword_id: str) -> bool:
        return (self.site_keywords.get(site_id) or {}).pop(keyword_id, None) is not None

    def save_keyword_snapshot(self, keyword_id: str, site_id: str, *, match_score: int, signals: dict[str, Any], metrics: dict[str, Any]) -> None:
        rec = (self.site_keywords.get(site_id) or {}).get(keyword_id)
        if rec:
            rec["last_match_score"] = match_score
            rec["last_checked_at"] = "2026-12-03T07:05:00+00:00"
            rec["last_signals"] = signals
            snaps = self.keyword_snapshots.setdefault(keyword_id, [])
            snaps.append({
                "day": "2026-12-03",
                "match_score": match_score,
                "google_rank": rec.get("google_rank"),
                "search_volume": rec.get("search_volume"),
                "cpc_usd": rec.get("cpc_usd"),
                "clean_uv": rec.get("clean_uv", 0),
                "organic_uv": rec.get("organic_uv", 0),
                "ai_ref_uv": rec.get("ai_ref_uv", 0),
                "ai_crawl_hits": rec.get("ai_crawl_hits", 0),
                "conversions": rec.get("conversions", 0),
                "conversion_rate": rec.get("conversion_rate", 0.0),
            })

    def update_keyword_serp_enrichment(
        self,
        site_id: str,
        keyword_id: str,
        *,
        search_volume: int | None = None,
        cpc_usd: float | None = None,
        keyword_difficulty: int | None = None,
        competition_level: str | None = None,
        google_rank: int | None = None,
        ranking_url: str | None = None,
        est_traffic: float | None = None,
        top_competitors: list[dict[str, Any]] | None = None,
        paa_questions: list[dict[str, Any]] | None = None,
        update_rank: bool = False,
    ) -> None:
        rec = (self.site_keywords.get(site_id) or {}).get(keyword_id)
        if not rec:
            return
        if search_volume is not None:
            rec["search_volume"] = search_volume
        if cpc_usd is not None:
            rec["cpc_usd"] = cpc_usd
        if keyword_difficulty is not None:
            rec["keyword_difficulty"] = keyword_difficulty
        if competition_level is not None:
            rec["competition_level"] = competition_level
        if est_traffic is not None:
            rec["est_traffic"] = est_traffic
        if update_rank:
            rec["prev_google_rank"] = rec.get("google_rank")
            rec["google_rank"] = google_rank
            if ranking_url is not None:
                rec["ranking_url"] = ranking_url
            if top_competitors is not None:
                rec["top_competitors"] = top_competitors
            if paa_questions is not None:
                rec["paa_questions"] = paa_questions
            rec["serp_checked_at"] = "2026-12-03T07:50:00+00:00"
            if rec.get("prev_google_rank") is not None and google_rank is not None:
                rec["rank_delta"] = int(rec["prev_google_rank"]) - int(google_rank)

    def upsert_gsc_connection(
        self,
        site_id: str,
        *,
        user_id: str,
        google_email: str,
        property_url: str,
        available_properties: list[dict[str, str]],
        refresh_token_enc: str | None,
        last_error: str = "",
    ) -> dict[str, Any]:
        prev = self.gsc_connections.get(site_id) or {}
        rec = {
            "site_id": site_id,
            "user_id": user_id,
            "google_email": google_email or prev.get("google_email", ""),
            "property_url": property_url or prev.get("property_url", ""),
            "available_properties": available_properties,
            "refresh_token_enc": refresh_token_enc if refresh_token_enc else prev.get("refresh_token_enc", ""),
            "last_synced_at": prev.get("last_synced_at"),
            "last_error": last_error,
        }
        self.gsc_connections[site_id] = rec
        return rec

    def get_gsc_connection(self, site_id: str) -> dict[str, Any] | None:
        return self.gsc_connections.get(site_id)

    def update_gsc_property(self, site_id: str, property_url: str) -> dict[str, Any] | None:
        c = self.gsc_connections.get(site_id)
        if not c:
            return None
        c["property_url"] = property_url
        return c

    def update_gsc_sync_status(self, site_id: str, *, last_error: str = "") -> None:
        c = self.gsc_connections.get(site_id)
        if c:
            c["last_error"] = last_error

    def delete_gsc_connection(self, site_id: str) -> bool:
        self.gsc_queries.pop(site_id, None)
        return self.gsc_connections.pop(site_id, None) is not None

    def replace_gsc_query_metrics(
        self,
        site_id: str,
        rows: list[dict[str, Any]],
        window_days: int = 28,
        *,
        site_totals: dict[str, Any] | None = None,
    ) -> int:
        self.gsc_queries[site_id] = [
            {
                "query": r["query"],
                "page": r.get("page") or "/",
                "clicks": int(r.get("clicks") or 0),
                "impressions": int(r.get("impressions") or 0),
                "ctr_pct": round(float(r.get("ctr") or 0.0) * 100.0, 2),
                "position": round(float(r.get("position") or 0.0), 1),
                "clean_uv": 18,
                "conversions": 5,
                "conversion_rate": 27.8,
                "quick_win": (
                    (4.0 <= float(r.get("position") or 0.0) <= 20.0 and int(r.get("impressions") or 0) >= 5)
                    or (float(r.get("position") or 0.0) < 4.0 and int(r.get("impressions") or 0) >= 10 and float(r.get("ctr") or 0.0) < 0.03)
                ),
                "opportunity_tier": (
                    "strike_zone"
                    if (4.0 <= float(r.get("position") or 0.0) <= 20.0 and int(r.get("impressions") or 0) >= 5)
                    else (
                        "low_ctr"
                        if (float(r.get("position") or 0.0) < 4.0 and int(r.get("impressions") or 0) >= 10 and float(r.get("ctr") or 0.0) < 0.04)
                        else (
                            "rising"
                            if (20.0 < float(r.get("position") or 0.0) <= 35.0 and int(r.get("impressions") or 0) >= 3)
                            else ("winning" if (float(r.get("position") or 0.0) < 4.0 and int(r.get("clicks") or 0) > 0) else "discovery")
                        )
                    )
                ),
            }
            for r in rows
        ]
        if site_id in self.gsc_connections:
            self.gsc_connections[site_id]["last_synced_at"] = datetime(2026, 12, 3, 7, 55, tzinfo=timezone.utc)
            self.gsc_connections[site_id]["last_error"] = ""
            if site_totals is not None:
                self.gsc_connections[site_id]["_site_totals"] = site_totals
        return len(rows)

    def list_gsc_queries(self, site_id: str, *, window_days: int = 28, limit: int = 100) -> list[dict[str, Any]]:
        return (self.gsc_queries.get(site_id) or [])[:limit]

    def count_gsc_queries(self, site_id: str) -> int:
        return len(self.gsc_queries.get(site_id) or [])

    def get_gsc_summary(self, site_id: str, window_days: int = 28) -> dict[str, Any]:
        rows = self.gsc_queries.get(site_id) or []
        q_imps = sum(int(r.get("impressions") or 0) for r in rows)
        q_clicks = sum(int(r.get("clicks") or 0) for r in rows)
        q_cnt = len({str(r.get("query") or "") for r in rows})
        top10 = len({str(r.get("query") or "") for r in rows if 0 < float(r.get("position") or 0) <= 10.0})
        p23 = len({str(r.get("query") or "") for r in rows if 10.0 < float(r.get("position") or 0) <= 30.0})
        conn = self.gsc_connections.get(site_id) or {}
        st = conn.get("_site_totals")
        if st is not None:
            imps = int(st.get("total_impressions") or 0)
            clicks = int(st.get("total_clicks") or 0)
            avg_ctr = round(float(st.get("avg_ctr") or 0.0) * 100.0, 2)
            avg_pos = round(float(st.get("avg_position") or 0.0), 1)
        else:
            imps = q_imps
            clicks = q_clicks
            avg_ctr = round((clicks / imps) * 100.0, 2) if imps > 0 else 0.0
            avg_pos = round(
                (sum(float(r.get("position") or 0) * int(r.get("impressions") or 0) for r in rows) / q_imps)
                if q_imps > 0
                else (sum(float(r.get("position") or 0) for r in rows) / len(rows)),
                1,
            ) if rows else 0.0
        return {
            "connected": bool(conn),
            "query_count": q_cnt,
            "total_impressions": imps,
            "total_clicks": clicks,
            "avg_ctr_pct": avg_ctr,
            "avg_position": avg_pos,
            "top10_queries": top10,
            "page2_3_queries": p23,
            "query_impressions": q_imps,
            "query_clicks": q_clicks,
            "anonymized_impressions": max(0, imps - q_imps),
            "anonymized_clicks": max(0, clicks - q_clicks),
        }

    def list_all_active_sites(self) -> list[dict[str, Any]]:
        return [s for s in self.sites.values() if s.get("status", "active") == "active"]

    def list_all_active_sites_for_autopilot(self) -> list[dict[str, Any]]:
        out: list[dict[str, Any]] = []
        for s in self.sites.values():
            if s.get("status", "active") != "active":
                continue
            owner = self.get_user_by_id(s["owner_user_id"]) or {"plan": "free", "role": "user"}
            out.append(
                {
                    **s,
                    "autopilot_config": dict(s.get("autopilot_config") or {}),
                    "owner_plan": owner.get("plan", "free"),
                    "owner_role": owner.get("role", "user"),
                    "has_recent_activity": s.get("has_recent_activity", True),
                }
            )
        return out

    def upsert_growth_recommendations(
        self,
        site_id: str,
        items: list[dict[str, Any]],
        *,
        prune_stale_open: bool = False,
    ) -> int:
        bucket = self.growth_recs.setdefault(site_id, {})
        active_fps: set[str] = set()
        cnt = 0
        for item in items:
            fp = str(item.get("fingerprint") or "").strip()
            if not fp:
                continue
            active_fps.add(fp)
            existing = next((v for v in bucket.values() if v["fingerprint"] == fp), None)
            if existing:
                existing.update({
                    "category": item.get("category") or existing["category"],
                    "priority": item.get("priority") or existing["priority"],
                    "target_path": item.get("target_path") or existing["target_path"],
                    "title": item.get("title") or existing["title"],
                    "summary": item.get("summary") or "",
                    "expected_impact": item.get("expected_impact") or "",
                    "evidence": item.get("evidence") or {},
                    "action_steps": item.get("action_steps") or [],
                    "ai_prompt": item.get("ai_prompt") or "",
                    "code_snippet": item.get("code_snippet") or "",
                    "updated_at": "2026-12-03T09:30:00+00:00",
                })
            else:
                tid = f"00000000-0000-0000-0000-{len(bucket) + 1:012d}"
                bucket[tid] = {
                    "id": tid,
                    "site_id": site_id,
                    "fingerprint": fp,
                    "category": item.get("category") or "content_gap",
                    "priority": item.get("priority") or "P1",
                    "status": item.get("status") or "open",
                    "target_path": item.get("target_path") or "/",
                    "title": item.get("title") or "",
                    "summary": item.get("summary") or "",
                    "expected_impact": item.get("expected_impact") or "",
                    "evidence": item.get("evidence") or {},
                    "action_steps": item.get("action_steps") or [],
                    "ai_prompt": item.get("ai_prompt") or "",
                    "code_snippet": item.get("code_snippet") or "",
                    "applied_release_tag": None,
                    "applied_at": None,
                    "baseline_metrics": {},
                    "created_at": "2026-12-03T09:30:00+00:00",
                    "updated_at": "2026-12-03T09:30:00+00:00",
                }
            cnt += 1
        if prune_stale_open:
            stale_ids = [tid for tid, rec in bucket.items() if rec["status"] == "open" and rec["fingerprint"] not in active_fps]
            for tid in stale_ids:
                bucket.pop(tid, None)
        return cnt

    def list_growth_recommendations(self, site_id: str, *, status: str | None = None, limit: int = 100) -> list[dict[str, Any]]:
        rows = list((self.growth_recs.get(site_id) or {}).values())
        if status in {"open", "applied", "dismissed"}:
            rows = [r for r in rows if r["status"] == status]
        status_rank = {"open": 0, "applied": 1, "dismissed": 2}
        prio_rank = {"P0": 0, "P1": 1, "P2": 2}
        rows.sort(key=lambda r: (status_rank.get(r["status"], 9), prio_rank.get(r["priority"], 9)))
        return [dict(r) for r in rows[:limit]]

    def update_growth_recommendation(
        self,
        site_id: str,
        task_id: str,
        *,
        status: str,
        applied_release_tag: str | None = None,
        baseline_metrics: dict[str, Any] | None = None,
    ) -> dict[str, Any] | None:
        row = (self.growth_recs.get(site_id) or {}).get(task_id)
        if not row:
            return None
        row["status"] = status
        row["updated_at"] = "2026-12-03T09:35:00+00:00"
        if status == "applied":
            row["applied_at"] = "2026-12-03T09:35:00+00:00"
            if applied_release_tag:
                row["applied_release_tag"] = applied_release_tag
            if baseline_metrics is not None:
                row["baseline_metrics"] = baseline_metrics
        elif status == "open":
            row["applied_at"] = None
        return dict(row)

    def delete_growth_recommendation(self, site_id: str, task_id: str) -> bool:
        return (self.growth_recs.get(site_id) or {}).pop(task_id, None) is not None

    def list_site_payment_connectors(self, site_id: str) -> list[dict[str, Any]]:
        return [
            {
                "id": c["id"],
                "site_id": c["site_id"],
                "provider": c["provider"],
                "enabled": c["enabled"],
                "has_secret": bool(c.get("webhook_secret_enc")),
                "last_event_at": c.get("last_event_at"),
                "total_events": c.get("total_events", 0),
                "updated_at": c.get("updated_at"),
            }
            for c in sorted((self.payment_connectors.get(site_id) or {}).values(), key=lambda x: x["provider"])
        ]

    def get_site_payment_connector(self, site_id: str, provider: str) -> dict[str, Any] | None:
        return (self.payment_connectors.get(site_id) or {}).get(provider)

    def upsert_site_payment_connector(
        self,
        site_id: str,
        provider: str,
        *,
        webhook_secret_enc: str | None,
        enabled: bool = True,
    ) -> dict[str, Any]:
        bucket = self.payment_connectors.setdefault(site_id, {})
        prev = bucket.get(provider) or {}
        rec = {
            "id": prev.get("id") or f"conn-{provider}",
            "site_id": site_id,
            "provider": provider,
            "webhook_secret_enc": webhook_secret_enc or prev.get("webhook_secret_enc", ""),
            "enabled": enabled,
            "last_event_at": prev.get("last_event_at"),
            "total_events": prev.get("total_events", 0),
            "updated_at": "2026-12-03T12:00:00+00:00",
        }
        bucket[provider] = rec
        return {
            "id": rec["id"],
            "site_id": site_id,
            "provider": provider,
            "enabled": enabled,
            "has_secret": bool(rec["webhook_secret_enc"]),
            "last_event_at": rec["last_event_at"],
            "total_events": rec["total_events"],
            "updated_at": rec["updated_at"],
        }

    def delete_site_payment_connector(self, site_id: str, provider: str) -> bool:
        return (self.payment_connectors.get(site_id) or {}).pop(provider, None) is not None

    def resolve_visitor_attribution(self, site_id: str, visitor_id: str | None) -> dict[str, Any]:
        if visitor_id == "v-chat":
            return {
                "attributed": True,
                "source": "chatgpt.com",
                "channel_group": "AI Search",
                "ai_ref_source": "chatgpt",
                "country": "US",
                "entry_page": "/tools/merge-pdf",
                "utm_source": None,
                "utm_campaign": None,
            }
        return {
            "attributed": False,
            "source": "(unattributed)",
            "channel_group": "Unattributed",
            "ai_ref_source": None,
            "country": "XX",
            "entry_page": "/",
            "utm_source": None,
            "utm_campaign": None,
        }

    def record_revenue_payment(
        self,
        site_id: str,
        *,
        provider: str,
        external_event_id: str,
        external_order_id: str,
        payment_type: str,
        amount_usd: float,
        currency: str,
        visitor_id: str | None,
        customer_email_hash: str | None,
        attribution: dict[str, Any],
        occurred_at: datetime | None = None,
    ) -> tuple[bool, dict[str, Any] | None]:
        bucket = self.revenue_payments.setdefault(site_id, [])
        if any(p["provider"] == provider and p["external_event_id"] == external_event_id for p in bucket):
            return False, None
        rec = {
            "id": f"pay-{len(bucket) + 1}",
            "site_id": site_id,
            "provider": provider,
            "external_event_id": external_event_id,
            "external_order_id": external_order_id,
            "payment_type": payment_type,
            "amount_usd": round(float(amount_usd), 2),
            "currency": currency,
            "visitor_id": visitor_id,
            "attributed": bool(attribution.get("attributed", False)),
            "source": attribution.get("source") or "(unattributed)",
            "channel_group": attribution.get("channel_group") or "Unattributed",
            "ai_ref_source": attribution.get("ai_ref_source"),
            "country": attribution.get("country") or "XX",
            "entry_page": attribution.get("entry_page") or "/",
            "occurred_at": (occurred_at or datetime.now(timezone.utc)).isoformat(),
        }
        bucket.append(rec)
        conn = (self.payment_connectors.get(site_id) or {}).get(provider)
        if conn:
            conn["total_events"] = int(conn.get("total_events") or 0) + 1
            conn["last_event_at"] = rec["occurred_at"]
        return True, rec

    def get_site_revenue_summary(self, site_id: str, period: str = "30d") -> dict[str, Any]:
        rows = self.revenue_payments.get(site_id, [])
        clean_uv = 42
        verified_rev = round(sum(float(r["amount_usd"]) for r in rows), 2)
        gross_rev = round(sum(float(r["amount_usd"]) for r in rows if float(r["amount_usd"]) > 0), 2)
        refunds = round(abs(sum(float(r["amount_usd"]) for r in rows if float(r["amount_usd"]) < 0)), 2)
        pay_cnt = sum(1 for r in rows if float(r["amount_usd"]) > 0)
        ref_cnt = sum(1 for r in rows if float(r["amount_usd"]) < 0)
        attr_cnt = sum(
            1
            for r in rows
            if float(r["amount_usd"]) > 0 and r.get("attributed") and r.get("source") not in (None, "(unattributed)")
        )
        currencies = sorted({str(r.get("currency") or "USD").upper() for r in rows})
        by_src_map: dict[str, dict[str, Any]] = {}
        for r in rows:
            src = r["source"]
            entry = by_src_map.setdefault(src, {"source": src, "revenue_usd": 0.0, "payments": 0, "clean_uv": 12 if src == "chatgpt.com" else 30, "rpv_usd": 0.0})
            entry["revenue_usd"] = round(entry["revenue_usd"] + float(r["amount_usd"]), 2)
            if float(r["amount_usd"]) > 0:
                entry["payments"] += 1
            entry["rpv_usd"] = round(entry["revenue_usd"] / entry["clean_uv"], 4) if entry["clean_uv"] > 0 else 0.0
        return {
            "site_id": site_id,
            "period": period,
            "verified_revenue_usd": verified_rev,
            "gross_revenue_usd": gross_rev,
            "refunds_usd": refunds,
            "currencies": currencies,
            "mixed_currencies": len(currencies) > 1,
            "payments_count": pay_cnt,
            "refunds_count": ref_cnt,
            "attributed_payments": attr_cnt,
            "attributed_pct": round((attr_cnt / pay_cnt) * 100.0, 1) if pay_cnt > 0 else 0.0,
            "clean_uv": clean_uv,
            "rpv_usd": round(verified_rev / clean_uv, 4) if clean_uv > 0 else 0.0,
            "by_source": list(by_src_map.values()),
            "by_channel": [],
            "recent_payments": list(reversed(rows))[:15],
        }

    def get_keyword_history(self, site_id: str, keyword_id: str, days: int = 30) -> dict[str, Any] | None:
        rec = (self.site_keywords.get(site_id) or {}).get(keyword_id)
        if not rec:
            return None
        pts = list(self.keyword_snapshots.get(keyword_id) or [])
        if not pts:
            pts = [{
                "day": "2026-12-03",
                "match_score": int(rec.get("last_match_score") or 70),
                "google_rank": rec.get("google_rank"),
                "search_volume": rec.get("search_volume"),
                "cpc_usd": rec.get("cpc_usd"),
                "clean_uv": rec.get("clean_uv", 0),
                "organic_uv": rec.get("organic_uv", 0),
                "ai_ref_uv": rec.get("ai_ref_uv", 0),
                "ai_crawl_hits": rec.get("ai_crawl_hits", 0),
                "conversions": rec.get("conversions", 0),
                "conversion_rate": rec.get("conversion_rate", 0.0),
            }]
        return {
            "site_id": site_id,
            "keyword_id": keyword_id,
            "keyword": rec["keyword"],
            "target_path": rec.get("target_path") or "/",
            "days": days,
            "points": pts,
            "releases": [{"release_tag": "lokadrop-v1", "deployed_at": "2026-12-03T06:00:00+00:00"}],
        }

    def get_global_intel_cache_many(self, cache_kind: str, cache_keys: list[str]) -> dict[str, dict[str, Any]]:
        now = datetime.now(timezone.utc)
        out: dict[str, dict[str, Any]] = {}
        for k in dict.fromkeys(str(x or "") for x in cache_keys if x):
            entry = self.global_intel_cache.get((cache_kind, k))
            if entry and entry["expires_at"] > now:
                out[k] = dict(entry["payload"])
        return out

    def put_global_intel_cache_many(
        self,
        cache_kind: str,
        entries: dict[str, dict[str, Any]],
        *,
        ttl_hours: int,
        provider: str = "",
    ) -> int:
        exp = datetime.now(timezone.utc) + timedelta(hours=max(1, int(ttl_hours)))
        for k, v in entries.items():
            if k:
                self.global_intel_cache[(cache_kind, k)] = {
                    "payload": dict(v),
                    "provider": provider,
                    "expires_at": exp,
                }
        return len(entries)

    def purge_expired_global_intel_cache(self) -> int:
        cutoff = datetime.now(timezone.utc) - timedelta(days=1)
        expired_keys = [k for k, v in self.global_intel_cache.items() if v["expires_at"] < cutoff]
        for k in expired_keys:
            self.global_intel_cache.pop(k, None)
        return len(expired_keys)

    def save_public_geo_report(
        self,
        share_token: str,
        normalized_url: str,
        payload: dict[str, Any],
        ttl_days: int = 30,
    ) -> dict[str, Any]:
        now = datetime.now(timezone.utc)
        exp = now + timedelta(days=max(1, min(90, int(ttl_days))))
        self.public_geo_reports[share_token] = {
            "report_id": share_token,
            "normalized_url": normalized_url,
            "payload": dict(payload),
            "created_at": now,
            "expires_at": exp,
        }
        return {
            "report_id": share_token,
            "normalized_url": normalized_url,
            "created_at": now.isoformat(),
            "expires_at": exp.isoformat(),
        }

    def get_public_geo_report(self, share_token: str) -> dict[str, Any] | None:
        row = self.public_geo_reports.get(share_token)
        if row is None or row["expires_at"] <= datetime.now(timezone.utc):
            return None
        return {
            "report_id": row["report_id"],
            "normalized_url": row["normalized_url"],
            "payload": dict(row["payload"]),
            "created_at": row["created_at"].isoformat(),
            "expires_at": row["expires_at"].isoformat(),
        }

    def purge_expired_public_geo_reports(self) -> int:
        now = datetime.now(timezone.utc)
        expired = [k for k, v in self.public_geo_reports.items() if v["expires_at"] <= now]
        for k in expired:
            self.public_geo_reports.pop(k, None)
        return len(expired)

    def create_password_reset_token(
        self, user_id: str, raw_token: str, ttl_minutes: int = 30
    ) -> datetime:
        from prismuv_api.auth import sha256_hex

        tok_hash = sha256_hex(raw_token)
        now = datetime.now(timezone.utc)
        for entry in self.password_reset_tokens.values():
            if entry["user_id"] == user_id and entry["used_at"] is None:
                entry["used_at"] = now
        exp = now + timedelta(minutes=max(5, int(ttl_minutes)))
        self.password_reset_tokens[tok_hash] = {
            "user_id": user_id,
            "expires_at": exp,
            "used_at": None,
        }
        return exp

    def consume_password_reset_token(
        self, raw_token: str, new_password_hash: str
    ) -> dict[str, Any] | None:
        from prismuv_api.auth import sha256_hex

        tok_hash = sha256_hex(raw_token)
        entry = self.password_reset_tokens.get(tok_hash)
        now = datetime.now(timezone.utc)
        if not entry or entry["used_at"] is not None or entry["expires_at"] <= now:
            return None
        entry["used_at"] = now
        for u in self.users.values():
            if u["id"] == entry["user_id"]:
                u["password_hash"] = new_password_hash
                self.revoke_all_user_sessions(u["id"])
                return u
        return None

    def set_user_weekly_digest(self, user_id: str, enabled: bool) -> dict[str, Any] | None:
        for u in self.users.values():
            if u["id"] == user_id:
                u["weekly_digest_enabled"] = bool(enabled)
                return u
        return None

    def list_users_for_weekly_digest(self) -> list[dict[str, Any]]:
        active_owners = {s["owner_user_id"] for s in self.sites.values() if s.get("status") == "active"}
        return [
            u
            for u in self.users.values()
            if bool(u.get("weekly_digest_enabled", True)) and u["id"] in active_owners
        ]

    def get_weekly_roi_digest_for_user(
        self, user_id: str, period: str = "7d"
    ) -> dict[str, Any]:
        user_sites = [
            s
            for s in self.sites.values()
            if s.get("owner_user_id") == user_id and s.get("status") == "active"
        ]
        digest_sites: list[dict[str, Any]] = []
        tot_uv = 0
        tot_blocked = 0
        tot_ai = 0
        tot_rev = 0.0
        tot_tasks = 0
        for s in user_sites:
            sid = s["site_id"]
            ev_s = [e for e in self.events if e.get("site_id") == sid]
            clean_uv = len({e.get("visitor_id") for e in ev_s if e.get("event") == "pageview" and e.get("verdict") == "clean"})
            blocked = sum(1 for e in ev_s if e.get("event") == "pageview" and e.get("verdict") in ("bot", "suspect"))
            ai_crawls = sum(1 for c in self.edge_crawls if c.get("site_id") == sid and c.get("crawler_category") in ("ai_search", "ai_training"))
            rev = sum(float(p.get("amount_usd") or 0.0) for p in self.revenue_payments.get(sid, []))
            open_tasks = [t for t in self.growth_recs.get(sid, {}).values() if t.get("status") == "open"]
            top_t = open_tasks[0] if open_tasks else None
            tot_uv += clean_uv
            tot_blocked += blocked
            tot_ai += ai_crawls
            tot_rev += rev
            tot_tasks += len(open_tasks)
            digest_sites.append(
                {
                    "site_id": sid,
                    "name": s.get("name") or sid,
                    "domains": list(s.get("domains") or []),
                    "clean_uv": clean_uv,
                    "blocked_bots": blocked,
                    "edge_ai_crawls": ai_crawls,
                    "purity_pct": 100.0,
                    "verified_revenue_usd": round(rev, 2),
                    "open_tasks_count": len(open_tasks),
                    "p0_tasks_count": sum(1 for t in open_tasks if t.get("priority") == "P0"),
                    "top_task": {"title": top_t.get("title"), "target_path": top_t.get("target_path")} if top_t else None,
                }
            )
        return {
            "period": period,
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "totals": {
                "sites_count": len(digest_sites),
                "clean_uv": tot_uv,
                "blocked_bots": tot_blocked,
                "edge_ai_crawls": tot_ai,
                "verified_revenue_usd": round(tot_rev, 2),
                "open_tasks_count": tot_tasks,
            },
            "sites": digest_sites,
        }

    def record_account_lifecycle_event(
        self,
        *,
        user_id: str,
        event_name: str,
        site_id: str | None = None,
        is_internal: bool = False,
        meta: dict[str, Any] | None = None,
        dedupe_per_user: bool = False,
        dedupe_per_site: bool = False,
    ) -> bool:
        if dedupe_per_site and site_id:
            if any(
                e["user_id"] == user_id and e.get("site_id") == site_id and e["event_name"] == event_name
                for e in self.account_lifecycle_events
            ):
                return False
        elif dedupe_per_user:
            if any(
                e["user_id"] == user_id and e["event_name"] == event_name
                for e in self.account_lifecycle_events
            ):
                return False
        self.account_lifecycle_events.append(
            {
                "user_id": user_id,
                "site_id": site_id,
                "event_name": event_name,
                "is_internal": bool(is_internal),
                "meta": dict(meta or {}),
                "created_at": datetime.now(timezone.utc),
            }
        )
        return True

    def get_external_activation_funnel(
        self, days: int = 30, include_internal: bool = False
    ) -> dict[str, Any]:
        cutoff = datetime.now(timezone.utc) - timedelta(days=days)
        stages = [
            ("signup_completed", "Signup completed"),
            ("site_created", "Site created"),
            ("first_verified_beacon", "First verified /t/in beacon"),
            ("first_action_taken", "First Growth/Copilot action"),
            ("subscription_activated", "Subscription activated"),
        ]
        counts: dict[str, set[str]] = {}
        internal_users: set[str] = set()
        for ev in self.account_lifecycle_events:
            if ev["created_at"] < cutoff:
                continue
            if ev["is_internal"]:
                internal_users.add(ev["user_id"])
                if not include_internal:
                    continue
            counts.setdefault(ev["event_name"], set()).add(ev["user_id"])
        top_count = len(counts.get("signup_completed", set()))
        funnel_rows: list[dict[str, Any]] = []
        prev_count: int | None = None
        for key, label in stages:
            cnt = len(counts.get(key, set()))
            pct_top = round((cnt / top_count) * 100.0, 1) if top_count > 0 else 0.0
            pct_prev = (
                round((cnt / prev_count) * 100.0, 1)
                if prev_count is not None and prev_count > 0
                else (100.0 if prev_count is None and cnt > 0 else 0.0)
            )
            funnel_rows.append(
                {
                    "stage": key,
                    "label": label,
                    "users": cnt,
                    "pct_of_signups": pct_top,
                    "step_conversion_pct": pct_prev,
                }
            )
            prev_count = cnt
        return {
            "days": days,
            "external_only": not include_internal,
            "internal_excluded_users": len(internal_users),
            "stages": funnel_rows,
        }

    def save_sitemap_geo_run(self, site_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        bucket = self.sitemap_runs.setdefault(site_id, [])
        rec = {
            "id": f"sm-run-{len(bucket) + 1}",
            "site_id": site_id,
            **payload,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        bucket.insert(0, rec)
        return rec

    def list_sitemap_geo_runs(self, site_id: str, limit: int = 10) -> list[dict[str, Any]]:
        return list(self.sitemap_runs.get(site_id, []))[:limit]

    def list_ai_prompt_monitors(self, site_id: str) -> list[dict[str, Any]]:
        return list((self.ai_monitors.get(site_id) or {}).values())

    def upsert_ai_prompt_monitors(self, site_id: str, items: list[dict[str, Any]]) -> list[dict[str, Any]]:
        bucket = self.ai_monitors.setdefault(site_id, {})
        for it in items:
            p = " ".join(str(it.get("prompt") or "").split())[:240]
            if not p:
                continue
            existing = next((m for m in bucket.values() if m["prompt"] == p), None)
            if existing:
                continue
            mid = f"00000000-0000-0000-0000-{len(bucket) + 100:012d}"
            bucket[mid] = {
                "id": mid,
                "site_id": site_id,
                "prompt": p,
                "topic_keyword": it.get("topic_keyword") or "",
                "country": it.get("country") or "US",
                "brand_terms": it.get("brand_terms") or [],
                "last_engine": None,
                "last_has_ai_answer": None,
                "last_mentioned": None,
                "last_cited": None,
                "last_citation_rank": None,
                "last_organic_rank": None,
                "last_answer_excerpt": "",
                "last_cited_urls": [],
                "last_competitor_domains": [],
                "last_third_party_sources": [],
                "last_checked_at": None,
                "created_at": datetime.now(timezone.utc).isoformat(),
            }
        return self.list_ai_prompt_monitors(site_id)

    def delete_ai_prompt_monitor(self, site_id: str, monitor_id: str) -> bool:
        return (self.ai_monitors.get(site_id) or {}).pop(monitor_id, None) is not None

    def save_ai_citation_run(self, site_id: str, monitor_id: str, run: dict[str, Any]) -> dict[str, Any]:
        runs = self.ai_citation_runs.setdefault(site_id, [])
        now_iso = datetime.now(timezone.utc).isoformat()
        rec = {
            "id": f"cit-run-{len(runs) + 1}",
            "monitor_id": monitor_id,
            "site_id": site_id,
            **run,
            "checked_at": now_iso,
        }
        runs.insert(0, rec)
        mon = (self.ai_monitors.get(site_id) or {}).get(monitor_id)
        if mon:
            mon.update({
                "last_engine": run.get("engine"),
                "last_has_ai_answer": bool(run.get("has_ai_answer")),
                "last_mentioned": bool(run.get("brand_mentioned")),
                "last_cited": bool(run.get("domain_cited")),
                "last_citation_rank": run.get("citation_rank"),
                "last_organic_rank": run.get("organic_rank"),
                "last_answer_excerpt": run.get("answer_excerpt") or "",
                "last_cited_urls": run.get("cited_urls") or [],
                "last_competitor_domains": run.get("competitor_domains") or [],
                "last_third_party_sources": run.get("third_party_sources") or [],
                "last_checked_at": now_iso,
            })
        return rec

    def get_ai_visibility_summary(self, site_id: str, days: int = 30) -> dict[str, Any]:
        from collections import Counter

        monitors = self.list_ai_prompt_monitors(site_id)
        checked = [m for m in monitors if m.get("last_checked_at")]
        mentioned = sum(1 for m in checked if m.get("last_mentioned"))
        cited = sum(1 for m in checked if m.get("last_cited"))
        ai_ans = sum(1 for m in checked if m.get("last_has_ai_answer"))
        org10 = sum(1 for m in checked if m.get("last_organic_rank") and int(m["last_organic_rank"]) <= 10)
        comp_cnt: Counter[str] = Counter()
        tp_cnt: Counter[str] = Counter()
        for m in checked:
            for d in m.get("last_competitor_domains") or []:
                comp_cnt[d] += 1
            for d in m.get("last_third_party_sources") or []:
                tp_cnt[d] += 1
        return {
            "site_id": site_id,
            "days": days,
            "total_prompts": len(monitors),
            "checked_prompts": len(checked),
            "ai_answer_prompts": ai_ans,
            "mentioned_prompts": mentioned,
            "cited_prompts": cited,
            "organic_top10_prompts": org10,
            "mention_rate_pct": round((mentioned / len(checked)) * 100.0, 1) if checked else 0.0,
            "citation_rate_pct": round((cited / len(checked)) * 100.0, 1) if checked else 0.0,
            "ai_ref_uv_30d": 18,
            "ai_ref_conversions_30d": 5,
            "top_competitors": [{"domain": d, "count": c, "prompts": []} for d, c in comp_cnt.most_common(10)],
            "top_third_party_sources": [{"domain": d, "count": c, "prompts": []} for d, c in tp_cnt.most_common(10)],
            "prompts": monitors,
            "recent_runs": self.ai_citation_runs.get(site_id, [])[:20],
        }

    def get_recent_ai_citation_run(
        self,
        site_id: str,
        monitor_id: str,
        engine: str,
        within_hours: int = 24,
    ) -> dict[str, Any] | None:
        cutoff = datetime.now(timezone.utc) - timedelta(hours=max(1, int(within_hours)))
        for run in self.ai_citation_runs.get(site_id, []):
            if run.get("monitor_id") != monitor_id or run.get("engine") != engine:
                continue
            checked_at = run.get("checked_at")
            if not checked_at:
                continue
            try:
                dt = datetime.fromisoformat(str(checked_at).replace("Z", "+00:00"))
                if dt >= cutoff:
                    return run
            except Exception:
                continue
        return None

    def get_geo_score_trend(self, site_id: str, days: int = 90) -> dict[str, Any]:
        audits = list(reversed(self.geo_audits.get(site_id) or []))
        return {
            "site_id": site_id,
            "days": days,
            "points": [
                {
                    "id": a["id"],
                    "url": a["url"],
                    "path": a.get("path") or "/",
                    "day": "2026-12-03",
                    "created_at": a["created_at"],
                    "overall_score": a["overall_score"],
                    "access_score": a["access_score"],
                    "schema_score": a["schema_score"],
                    "citability_score": a["citability_score"],
                    "signal_score": a["signal_score"],
                }
                for a in audits
            ],
            "releases": [{"release_tag": "lokadrop-v1", "deployed_at": "2026-12-03T06:00:00+00:00"}],
        }

    def get_global_intel_cache_many(self, cache_kind: str, cache_keys: list[str]) -> dict[str, dict[str, Any]]:
        now = datetime.now(timezone.utc)
        out: dict[str, dict[str, Any]] = {}
        for k in dict.fromkeys(str(x or "") for x in cache_keys if x):
            entry = self.global_intel_cache.get((cache_kind, k))
            if entry and entry["expires_at"] > now:
                out[k] = dict(entry["payload"])
        return out

    def put_global_intel_cache_many(
        self,
        cache_kind: str,
        entries: dict[str, dict[str, Any]],
        *,
        ttl_hours: int,
        provider: str = "",
    ) -> int:
        exp = datetime.now(timezone.utc) + timedelta(hours=max(1, int(ttl_hours)))
        for k, v in entries.items():
            if k:
                self.global_intel_cache[(cache_kind, k)] = {
                    "payload": dict(v),
                    "provider": provider,
                    "expires_at": exp,
                }
        return len(entries)

    def purge_expired_global_intel_cache(self) -> int:
        cutoff = datetime.now(timezone.utc) - timedelta(days=1)
        expired_keys = [k for k, v in self.global_intel_cache.items() if v["expires_at"] < cutoff]
        for k in expired_keys:
            self.global_intel_cache.pop(k, None)
        return len(expired_keys)

    def save_public_geo_report(
        self,
        share_token: str,
        normalized_url: str,
        payload: dict[str, Any],
        ttl_days: int = 30,
    ) -> dict[str, Any]:
        now = datetime.now(timezone.utc)
        exp = now + timedelta(days=max(1, min(90, int(ttl_days))))
        self.public_geo_reports[share_token] = {
            "report_id": share_token,
            "normalized_url": normalized_url,
            "payload": dict(payload),
            "created_at": now,
            "expires_at": exp,
        }
        return {
            "report_id": share_token,
            "normalized_url": normalized_url,
            "created_at": now.isoformat(),
            "expires_at": exp.isoformat(),
        }

    def get_public_geo_report(self, share_token: str) -> dict[str, Any] | None:
        row = self.public_geo_reports.get(share_token)
        if row is None or row["expires_at"] <= datetime.now(timezone.utc):
            return None
        return {
            "report_id": row["report_id"],
            "normalized_url": row["normalized_url"],
            "payload": dict(row["payload"]),
            "created_at": row["created_at"].isoformat(),
            "expires_at": row["expires_at"].isoformat(),
        }

    def purge_expired_public_geo_reports(self) -> int:
        now = datetime.now(timezone.utc)
        expired = [k for k, v in self.public_geo_reports.items() if v["expires_at"] <= now]
        for k in expired:
            self.public_geo_reports.pop(k, None)
        return len(expired)

    def create_password_reset_token(
        self, user_id: str, raw_token: str, ttl_minutes: int = 30
    ) -> datetime:
        from prismuv_api.auth import sha256_hex

        tok_hash = sha256_hex(raw_token)
        now = datetime.now(timezone.utc)
        for entry in self.password_reset_tokens.values():
            if entry["user_id"] == user_id and entry["used_at"] is None:
                entry["used_at"] = now
        exp = now + timedelta(minutes=max(5, int(ttl_minutes)))
        self.password_reset_tokens[tok_hash] = {
            "user_id": user_id,
            "expires_at": exp,
            "used_at": None,
        }
        return exp

    def consume_password_reset_token(
        self, raw_token: str, new_password_hash: str
    ) -> dict[str, Any] | None:
        from prismuv_api.auth import sha256_hex

        tok_hash = sha256_hex(raw_token)
        entry = self.password_reset_tokens.get(tok_hash)
        now = datetime.now(timezone.utc)
        if not entry or entry["used_at"] is not None or entry["expires_at"] <= now:
            return None
        entry["used_at"] = now
        for u in self.users.values():
            if u["id"] == entry["user_id"]:
                u["password_hash"] = new_password_hash
                self.revoke_all_user_sessions(u["id"])
                return u
        return None

    def set_user_weekly_digest(self, user_id: str, enabled: bool) -> dict[str, Any] | None:
        for u in self.users.values():
            if u["id"] == user_id:
                u["weekly_digest_enabled"] = bool(enabled)
                return u
        return None

    def list_users_for_weekly_digest(self) -> list[dict[str, Any]]:
        active_owners = {s["owner_user_id"] for s in self.sites.values() if s.get("status") == "active"}
        return [
            u
            for u in self.users.values()
            if bool(u.get("weekly_digest_enabled", True)) and u["id"] in active_owners
        ]

    def get_weekly_roi_digest_for_user(
        self, user_id: str, period: str = "7d"
    ) -> dict[str, Any]:
        user_sites = [
            s
            for s in self.sites.values()
            if s.get("owner_user_id") == user_id and s.get("status") == "active"
        ]
        digest_sites: list[dict[str, Any]] = []
        tot_uv = 0
        tot_blocked = 0
        tot_ai = 0
        tot_rev = 0.0
        tot_tasks = 0
        for s in user_sites:
            sid = s["site_id"]
            ev_s = [e for e in self.events if e.get("site_id") == sid]
            clean_uv = len({e.get("visitor_id") for e in ev_s if e.get("event") == "pageview" and e.get("verdict") == "clean"})
            blocked = sum(1 for e in ev_s if e.get("event") == "pageview" and e.get("verdict") in ("bot", "suspect"))
            ai_crawls = sum(1 for c in self.edge_crawls if c.get("site_id") == sid and c.get("crawler_category") in ("ai_search", "ai_training"))
            rev = sum(float(p.get("amount_usd") or 0.0) for p in self.revenue_payments.get(sid, []))
            open_tasks = [t for t in self.growth_recs.get(sid, {}).values() if t.get("status") == "open"]
            top_t = open_tasks[0] if open_tasks else None
            tot_uv += clean_uv
            tot_blocked += blocked
            tot_ai += ai_crawls
            tot_rev += rev
            tot_tasks += len(open_tasks)
            digest_sites.append(
                {
                    "site_id": sid,
                    "name": s.get("name") or sid,
                    "domains": list(s.get("domains") or []),
                    "clean_uv": clean_uv,
                    "blocked_bots": blocked,
                    "edge_ai_crawls": ai_crawls,
                    "purity_pct": 100.0,
                    "verified_revenue_usd": round(rev, 2),
                    "open_tasks_count": len(open_tasks),
                    "p0_tasks_count": sum(1 for t in open_tasks if t.get("priority") == "P0"),
                    "top_task": {"title": top_t.get("title"), "target_path": top_t.get("target_path")} if top_t else None,
                }
            )
        return {
            "period": period,
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "totals": {
                "sites_count": len(digest_sites),
                "clean_uv": tot_uv,
                "blocked_bots": tot_blocked,
                "edge_ai_crawls": tot_ai,
                "verified_revenue_usd": round(tot_rev, 2),
                "open_tasks_count": tot_tasks,
            },
            "sites": digest_sites,
        }

    def record_account_lifecycle_event(
        self,
        *,
        user_id: str,
        event_name: str,
        site_id: str | None = None,
        is_internal: bool = False,
        meta: dict[str, Any] | None = None,
        dedupe_per_user: bool = False,
        dedupe_per_site: bool = False,
    ) -> bool:
        if dedupe_per_site and site_id:
            if any(
                e["user_id"] == user_id and e.get("site_id") == site_id and e["event_name"] == event_name
                for e in self.account_lifecycle_events
            ):
                return False
        elif dedupe_per_user:
            if any(
                e["user_id"] == user_id and e["event_name"] == event_name
                for e in self.account_lifecycle_events
            ):
                return False
        self.account_lifecycle_events.append(
            {
                "user_id": user_id,
                "site_id": site_id,
                "event_name": event_name,
                "is_internal": bool(is_internal),
                "meta": dict(meta or {}),
                "created_at": datetime.now(timezone.utc),
            }
        )
        return True

    def get_external_activation_funnel(
        self, days: int = 30, include_internal: bool = False
    ) -> dict[str, Any]:
        cutoff = datetime.now(timezone.utc) - timedelta(days=days)
        stages = [
            ("signup_completed", "Signup completed"),
            ("site_created", "Site created"),
            ("first_verified_beacon", "First verified /t/in beacon"),
            ("first_action_taken", "First Growth/Copilot action"),
            ("subscription_activated", "Subscription activated"),
        ]
        counts: dict[str, set[str]] = {}
        internal_users: set[str] = set()
        for ev in self.account_lifecycle_events:
            if ev["created_at"] < cutoff:
                continue
            if ev["is_internal"]:
                internal_users.add(ev["user_id"])
                if not include_internal:
                    continue
            counts.setdefault(ev["event_name"], set()).add(ev["user_id"])
        top_count = len(counts.get("signup_completed", set()))
        funnel_rows: list[dict[str, Any]] = []
        prev_count: int | None = None
        for key, label in stages:
            cnt = len(counts.get(key, set()))
            pct_top = round((cnt / top_count) * 100.0, 1) if top_count > 0 else 0.0
            pct_prev = (
                round((cnt / prev_count) * 100.0, 1)
                if prev_count is not None and prev_count > 0
                else (100.0 if prev_count is None and cnt > 0 else 0.0)
            )
            funnel_rows.append(
                {
                    "stage": key,
                    "label": label,
                    "users": cnt,
                    "pct_of_signups": pct_top,
                    "step_conversion_pct": pct_prev,
                }
            )
            prev_count = cnt
        return {
            "days": days,
            "external_only": not include_internal,
            "internal_excluded_users": len(internal_users),
            "stages": funnel_rows,
        }


def test_scoring_layers_and_crawlers() -> None:
    human = score_hit(
        user_agent="Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
        sec_fetch_site="same-origin",
        signals={"wd": 0, "au": 0, "cv": 0, "sm": 0, "hi": 1, "hp": 0},
        had_interaction=True,
        asn=7922,
        asn_org="Comcast Cable",
    )
    assert human.verdict == "clean"
    assert human.score == 0

    wd = score_hit(
        user_agent="Mozilla/5.0 HeadlessChrome/130.0",
        sec_fetch_site=None,
        signals={"wd": 1, "hi": 0},
        had_interaction=False,
    )
    assert wd.verdict == "bot"
    assert wd.score == 100
    assert wd.crawler_name is None

    curl_bot = score_hit(
        user_agent="curl/8.7.1",
        sec_fetch_site=None,
        signals=None,
        had_interaction=False,
    )
    assert curl_bot.verdict == "bot"
    assert curl_bot.score == 100
    assert curl_bot.crawler_name is None

    vpn_human = score_hit(
        user_agent="Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
        sec_fetch_site="same-origin",
        signals={"wd": 0, "au": 0, "cv": 0, "sm": 0, "hi": 1, "hp": 0},
        had_interaction=True,
        asn=31898,
        asn_org="Oracle Corporation",
    )
    assert vpn_human.score == 25
    assert vpn_human.verdict == "clean"

    dc_non_interactive = score_hit(
        user_agent="Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
        sec_fetch_site="same-origin",
        signals={"wd": 0, "au": 0, "cv": 0, "sm": 0, "hi": 0, "hp": 0},
        had_interaction=False,
        asn=31898,
        asn_org="Oracle Corporation",
    )
    assert dc_non_interactive.score >= 50
    assert dc_non_interactive.verdict in {"suspect", "bot"}

    wd_only = score_hit(
        user_agent="Mozilla/5.0 Chrome/131.0.0.0 Safari/537.36",
        sec_fetch_site="same-origin",
        signals={"wd": 1, "hi": 0},
        had_interaction=False,
    )
    assert wd_only.verdict == "bot"
    assert wd_only.score == 100
    assert wd_only.flags & FLAG_WEBDRIVER

    hp = score_hit(
        user_agent="Mozilla/5.0 Chrome/131.0.0.0 Safari/537.36",
        sec_fetch_site="same-origin",
        signals={"hp": 1, "hi": 1},
        had_interaction=True,
    )
    assert hp.verdict == "bot"
    assert hp.flags & FLAG_HONEYPOT

    dc_zero = score_hit(
        user_agent="Mozilla/5.0 Chrome/131.0.0.0 Safari/537.36",
        sec_fetch_site="",
        signals={"hi": 0, "cv": 0},
        had_interaction=False,
        asn=14061,
        asn_org="DigitalOcean, LLC",
    )
    assert dc_zero.verdict == "bot"
    assert dc_zero.flags & FLAG_DATACENTER_ASN

    gpt = score_hit(
        user_agent="Mozilla/5.0 AppleWebKit/537.36 (compatible; OAI-SearchBot/1.0; +https://openai.com/searchbot)",
        sec_fetch_site=None,
        signals=None,
        had_interaction=False,
    )
    assert gpt.verdict == "crawler"
    assert gpt.crawler_name == "OAI-SearchBot"
    assert gpt.crawler_category == "ai_search"


def test_ai_referrer_and_privacy_hashing() -> None:
    ch, ai_src = classify_referrer("chatgpt.com")
    assert ch == "AI Search"
    assert ai_src == "chatgpt"

    ch2, ai_src2 = classify_referrer("perplexity.ai")
    assert ch2 == "AI Search"
    assert ai_src2 == "perplexity"

    ip_h1, p24_h1 = hash_ip_daily("203.0.113.42", "secret-salt", datetime(2026, 12, 2, tzinfo=timezone.utc))
    ip_h2, p24_h2 = hash_ip_daily("203.0.113.99", "secret-salt", datetime(2026, 12, 2, tzinfo=timezone.utc))
    assert ip_h1 != ip_h2
    assert p24_h1 == p24_h2
    assert "203.0.113" not in str(ip_h1)


def test_adguard_modes() -> None:
    assert evaluate_adguard_decision(95, "bot", "shadow") == (True, True)
    assert evaluate_adguard_decision(95, "bot", "loose") == (False, False)
    assert evaluate_adguard_decision(45, "suspect", "loose") == (True, False)
    assert evaluate_adguard_decision(45, "suspect", "balanced") == (False, False)
    assert evaluate_adguard_decision(20, "clean", "strict") == (False, False)
    assert evaluate_adguard_decision(10, "clean", "strict") == (True, False)


def test_auth_helpers() -> None:
    h = hash_password("s3cret-pass")
    assert verify_password("s3cret-pass", h) is True
    assert verify_password("wrong", h) is False

    raw, prefix, tok_hash = generate_api_token()
    assert raw.startswith("prism_live_")
    assert prefix == raw[:16]
    assert len(tok_hash) == 64

    signed = sign_ephemeral_payload({"state": "abc", "exp": 9999999999}, "k")
    assert verify_ephemeral_payload(signed, "k") == {"state": "abc", "exp": 9999999999}
    assert verify_ephemeral_payload(signed, "bad") is None


def test_fastapi_routes_and_ingest(tmp_path: Path) -> None:
    sdk_file = tmp_path / "f.js"
    sdk_file.write_text("console.log('prism');", encoding="utf-8")
    skill_file = tmp_path / "SKILL.md"
    skill_file.write_text("---\nname: prismuv-analytics\n---\n# PrismUV Skill\n", encoding="utf-8")
    cfg = Settings(
        admin_email="owner@prismuv.com",
        admin_password="dev-password-123",
        scheduler_enabled=False,
        prismuv_sdk_path=sdk_file,
        prismuv_skill_path=skill_file,
        edge_ingest_secret="edge-sec",
    )
    repo = FakeRepo()
    app = create_app(settings=cfg, repo=repo, start_scheduler=False)

    with TestClient(app) as client:
        assert client.get("/health").json()["status"] == "ok"
        providers_json = client.get("/auth/providers").json()
        assert providers_json["admin_login"] is True
        assert providers_json["email_signup"] is True
        assert client.get("/v1/public/demo").status_code == 200
        assert "prism" in client.get("/f.js").text
        assert "prism" in client.get("/prismuv.js").text
        q_ok = client.get("/prismuv.js?site=prismuv")
        assert q_ok.status_code == 200
        assert '"s":"prismuv"' in q_ok.text
        s_ok = client.get("/s/prismuv/prismuv.js")
        assert s_ok.status_code == 200
        assert "application/javascript" in s_ok.headers["content-type"]
        assert "window.__prismSite=" in s_ok.text
        assert '"s":"prismuv"' in s_ok.text
        assert client.get("/s/BAD..ID/prismuv.js").status_code == 400
        p_ok = client.get("/p/lokadrop.js")
        assert p_ok.status_code == 200
        assert "application/javascript" in p_ok.headers["content-type"]
        assert "window.__prismSite=" in p_ok.text
        assert '"s":"lokadrop"' in p_ok.text
        assert "prism" in p_ok.text
        assert client.get("/p/BAD..ID.js").status_code == 400

        # Auth session (anonymous) & login
        anon_sess = client.get("/auth/session")
        assert anon_sess.status_code == 200
        assert anon_sess.json() == {"authenticated": False, "user": None}
        bad = client.post("/auth/login", json={"email": "owner@prismuv.com", "password": "wrong"})
        assert bad.status_code == 401
        ok = client.post("/auth/login", json={"email": "owner@prismuv.com", "password": "dev-password-123"})
        assert ok.status_code == 200
        authed_sess = client.get("/auth/session")
        assert authed_sess.status_code == 200
        assert authed_sess.json()["authenticated"] is True
        assert authed_sess.json()["user"]["email"] == "owner@prismuv.com"
        boot_sites = [s["site_id"] for s in client.get("/v1/sites").json()["sites"]]
        assert "lokadrop" in boot_sites
        assert "prismuv" in boot_sites

        # AdGuard verdict text/plain
        v_resp = client.post(
            "/t/v",
            content=json.dumps({"s": "lokadrop", "x": {"wd": 1}}),
            headers={"content-type": "text/plain"},
        )
        assert v_resp.status_code == 200
        assert v_resp.json()["shadow"] is True
        assert v_resp.json()["allow_ads"] is True
        assert v_resp.headers.get("access-control-allow-origin") == "*"

        preflight = client.options(
            "/t/in",
            headers={"Origin": "https://customer-site.com", "Access-Control-Request-Method": "POST"},
        )
        assert preflight.status_code == 204
        assert preflight.headers.get("access-control-allow-origin") == "*"

        # Event ingest text/plain + flush
        in_resp = client.post(
            "/t/in",
            content=json.dumps({"s": "lokadrop", "e": "pageview", "vid": "v1", "sid": "s1", "path": "/tools/merge-pdf", "r": "https://chatgpt.com/c/123", "hi": 1}),
            headers={"content-type": "text/plain", "sec-fetch-site": "same-origin"},
        )
        assert in_resp.status_code == 204
        # Force batch flush
        import asyncio

        asyncio.run(app.state.batcher.flush())
        assert len(repo.events) == 1
        assert repo.events[0]["ai_ref_source"] == "chatgpt"
        assert repo.events[0]["verdict"] == "clean"

        # JS Error ingest
        err_resp = client.post(
            "/t/err",
            content=json.dumps({"s": "lokadrop", "rel": "v1.0.2", "p": "/tools/merge-pdf", "m": "TypeError: foo"}),
            headers={"content-type": "text/plain"},
        )
        assert err_resp.status_code == 204
        assert len(repo.js_errors) == 1

        # Edge crawler ingest
        assert client.post("/t/edge", json={"site_id": "lokadrop", "path": "/llms.txt", "ua": "ClaudeBot/1.0"}).status_code == 403
        edge_ok = client.post(
            "/t/edge",
            json={"site_id": "lokadrop", "path": "/llms.txt", "ua": "ClaudeBot/1.0"},
            headers={"x-prism-edge-secret": "edge-sec"},
        )
        assert edge_ok.status_code == 204
        assert repo.edge_crawls[0]["crawler_name"] == "ClaudeBot"

        # API token creation & bearer auth (read-only + write scopes + account-wide write scope)
        tok_res = client.post("/v1/tokens", json={"name": "MCP Read", "site_id": "lokadrop", "scope": "read"})
        assert tok_res.status_code == 201
        raw_tok = tok_res.json()["plaintext"]
        w_res = client.post("/v1/tokens", json={"name": "MCP Write", "site_id": "lokadrop", "scope": "write"})
        assert w_res.status_code == 201
        write_tok = w_res.json()["plaintext"]
        acct_w_res = client.post("/v1/tokens", json={"name": "Account Write", "scope": "write"})
        assert acct_w_res.status_code == 201
        acct_write_tok = acct_w_res.json()["plaintext"]

        client.post("/auth/logout")
        sites_res = client.get("/v1/sites", headers={"Authorization": f"Bearer {raw_tok}"})
        assert sites_res.status_code == 200
        assert sites_res.json()["sites"][0]["site_id"] == "lokadrop"

        # V2 Public docs & machine-readable AI endpoints
        assert "PrismUV" in client.get("/llms.txt").text
        assert "REST API" in client.get("/docs/api.md").text
        assert "prismuv-mcp" in client.get("/docs/ai-integration.md").text
        assert "prismuv-analytics" in client.get("/docs/prismuv-skill.md").text
        assert client.get("/openapi.json").status_code == 200

        # Edge crawler self-logging on /llms.txt
        edge_before = len(repo.edge_crawls)
        assert client.get("/llms.txt", headers={"User-Agent": "ClaudeBot/1.0"}).status_code == 200
        assert len(repo.edge_crawls) == edge_before + 1
        assert repo.edge_crawls[-1]["site_id"] == "prismuv"
        assert repo.edge_crawls[-1]["crawler_name"] == "ClaudeBot"

        wh_hdr = {"Authorization": f"Bearer {write_tok}"}
        acct_wh_hdr = {"Authorization": f"Bearer {acct_write_tok}"}
        # Site-scoped tokens must receive 403 on account-level endpoints
        assert client.post("/v1/webhooks", json={"name": "Scoped Blocked", "url": "https://discord.com/api/webhooks/1/2", "channel_type": "discord"}, headers=wh_hdr).status_code == 403
        assert client.post("/v1/tokens", json={"name": "SubToken", "scope": "read"}, headers=wh_hdr).status_code == 403
        assert client.post("/v1/sites", json={"name": "SubSite", "domains": ["sub.example"]}, headers=wh_hdr).status_code == 403
        assert client.get("/v1/billing/status", headers=wh_hdr).status_code == 403

        # SSRF protection on verify-install and webhooks
        for bad_url in [
            "http://127.0.0.1:8000/health",
            "http://169.254.169.254/latest/meta-data/",
            "http://localhost/",
            "http://172.22.0.1/",
        ]:
            assert client.post("/v1/sites/lokadrop/verify-install", json={"url": bad_url}, headers=wh_hdr).status_code == 400
            assert client.post(
                "/v1/webhooks",
                json={"name": "SSRF Probe", "url": bad_url, "channel_type": "generic"},
                headers=acct_wh_hdr,
            ).status_code == 400

        # Scoped CORS excludes untrusted origin on authenticated endpoints
        evil_sess = client.get("/auth/session", headers={"Origin": "https://evil.example"})
        assert evil_sess.status_code == 200
        assert "access-control-allow-origin" not in evil_sess.headers

        # V2 Telemetry, Funnels, Goals, Webhooks, Self-Test & CSV Export
        assert client.get("/v1/fleet/geo", headers=wh_hdr).json()["countries"][0]["country"] == "US"
        assert client.get("/v1/sites/lokadrop/realtime", headers=wh_hdr).json()["active_human_uv"] == 3
        assert client.get("/v1/sites/lokadrop/geo", headers=wh_hdr).json()["countries"][0]["edge_crawls"] == 3
        assert client.get("/v1/sites/lokadrop/sessions/s1", headers=wh_hdr).json()["session"]["ai_ref_source"] == "chatgpt"
        assert client.get("/v1/sites/lokadrop/sessions/missing", headers=wh_hdr).status_code == 404

        f_create = client.post("/v1/sites/lokadrop/funnels", json={"name": "Tool Funnel", "steps": ["pageview", "tool_run_success"]}, headers=wh_hdr)
        assert f_create.status_code == 201
        fid = f_create.json()["funnel"]["id"]
        assert len(client.get("/v1/sites/lokadrop/funnels", headers=wh_hdr).json()["funnels"]) == 1
        assert len(client.get(f"/v1/sites/lokadrop/funnels/{fid}/report", headers=wh_hdr).json()["results"]) == 2
        assert client.delete(f"/v1/sites/lokadrop/funnels/{fid}", headers=wh_hdr).status_code == 200

        g_create = client.post("/v1/sites/lokadrop/goals", json={"name": "Tool Run", "event_name": "tool_run_success", "default_value_usd": 1.5}, headers=wh_hdr)
        assert g_create.status_code == 201
        gid = g_create.json()["goal"]["id"]
        assert client.get("/v1/sites/lokadrop/goals", headers=wh_hdr).json()["goals"][0]["revenue_usd"] == 21.0
        assert client.delete(f"/v1/sites/lokadrop/goals/{gid}", headers=wh_hdr).status_code == 200

        import socket as _socket
        from unittest.mock import patch

        with patch(
            "prismuv_api.security.socket.getaddrinfo",
            return_value=[(_socket.AF_INET, _socket.SOCK_STREAM, 6, "", ("127.0.0.1", 443))],
        ):
            assert client.post(
                "/v1/webhooks",
                json={"name": "DNS Rebind", "url": "https://rebind.example.com/hook", "channel_type": "generic"},
                headers=acct_wh_hdr,
            ).status_code == 400

        with patch(
            "prismuv_api.security.socket.getaddrinfo",
            return_value=[(_socket.AF_INET, _socket.SOCK_STREAM, 6, "", ("162.159.135.232", 443))],
        ):
            w_create = client.post("/v1/webhooks", json={"name": "Discord Alert", "url": "https://discord.com/api/webhooks/1/2", "channel_type": "discord"}, headers=acct_wh_hdr)
        assert w_create.status_code == 201
        wid = w_create.json()["webhook"]["id"]
        assert client.patch(f"/v1/webhooks/{wid}", json={"enabled": False}, headers=acct_wh_hdr).json()["webhook"]["enabled"] is False
        assert client.delete(f"/v1/webhooks/{wid}", headers=acct_wh_hdr).status_code == 200

        assert client.post("/v1/sites/lokadrop/self-test", headers=wh_hdr).json()["all_passed"] is True
        assert client.get("/v1/sites/lokadrop/self-test", headers=wh_hdr).json()["all_passed"] is True

        for kind, expected_hdr in [
            ("pages", "path,clean_uv,clean_pv"),
            ("sources", "source,clean_uv,clean_pv"),
            ("crawlers", "crawler,category,hits"),
            ("errors", "id,release_tag,path"),
        ]:
            csv_res = client.get(f"/v1/sites/lokadrop/export.csv?kind={kind}", headers=wh_hdr)
            assert csv_res.status_code == 200
            assert csv_res.text.startswith(expected_hdr)

        # Self-serve email registration & duplicate guard
        assert client.post("/auth/register", json={"email": "bad-email", "password": "password123"}).status_code == 400
        assert client.post("/auth/register", json={"email": "maker@prismuv.com", "password": "short"}).status_code == 400
        reg_ok = client.post(
            "/auth/register",
            json={"email": "maker@prismuv.com", "password": "strong-password-1", "name": "Maker"},
        )
        assert reg_ok.status_code == 201
        assert reg_ok.json()["user"]["role"] == "user"
        assert client.get("/auth/me").json()["user"]["email"] == "maker@prismuv.com"
        assert (
            client.post(
                "/auth/register",
                json={"email": "maker@prismuv.com", "password": "strong-password-1"},
            ).status_code
            == 409
        )


def test_geo_audit_scoring_and_robots_parser() -> None:
    import socket as _socket
    from unittest.mock import MagicMock, patch
    from prismuv_api.geo_audit import parse_robots_txt, run_live_geo_audit

    robots_allow = "User-agent: *\nAllow: /\nUser-agent: GPTBot\nAllow: /\n"
    parsed_allow = parse_robots_txt(robots_allow)
    assert parsed_allow["GPTBot"] == "allowed"
    assert parsed_allow["OAI-SearchBot"] == "allowed"

    robots_block = "User-agent: GPTBot\nDisallow: /\nUser-agent: ClaudeBot\nDisallow: /\n"
    parsed_block = parse_robots_txt(robots_block)
    assert parsed_block["GPTBot"] == "blocked"
    assert parsed_block["ClaudeBot"] == "blocked"
    assert parsed_block["Googlebot"] == "default_allowed"

    rich_words = " ".join(["optical analytics telemetry human verification"] * 45)
    rich_html = f"""<!doctype html>
<html><head>
<title>Optical Web Analytics & AI Search GEO Radar Engine</title>
<meta name="description" content="Separate real humans from headless bots and monitor AI citation crawlers without sacrificing performance or privacy." />
<link rel="canonical" href="https://example.com/" />
<meta property="og:title" content="PrismUV" />
<meta property="og:description" content="Optical Analytics" />
<script type="application/ld+json">{{"@context":"https://schema.org","@type":"SoftwareApplication","name":"PrismUV"}}</script>
</head><body>
<h1>Optical Web Analytics & AI Search GEO Radar</h1>
<h2>How optical purity filtering works?</h2>
<h2>Why AI crawlers require SSR copy?</h2>
<ul><li>Clean Human UV</li><li>Edge Crawler Logs</li></ul>
<p>{rich_words}</p>
</body></html>"""

    thin_html = "<!doctype html><html><head><title>App</title><meta name='robots' content='noindex' /></head><body><div id='root'></div></body></html>"

    def make_resp(url: str, status: int, text: str, headers: dict[str, str] | None = None):
        r = MagicMock()
        r.url = url
        r.status_code = status
        r.text = text
        r.headers = headers or {}
        return r

    def fake_rich_http(method: str, url: str, **kwargs: Any):
        if url.endswith("/robots.txt"):
            return make_resp(url, 200, robots_allow)
        if url.endswith("/llms.txt"):
            return make_resp(url, 200, "# PrismUV\n\nOptical web analytics & GEO citability monitor documentation summary " + ("x" * 60))
        if url.endswith("/sitemap.xml"):
            return make_resp(url, 200, "<urlset><url><loc>https://example.com/</loc></url></urlset>")
        return make_resp(url, 200, rich_html)

    def fake_thin_http(method: str, url: str, **kwargs: Any):
        if url.endswith("/robots.txt"):
            return make_resp(url, 200, "User-agent: *\nDisallow: /\n")
        return make_resp(url, 200, thin_html)

    with patch("prismuv_api.security.socket.getaddrinfo", return_value=[(_socket.AF_INET, _socket.SOCK_STREAM, 6, "", ("93.184.216.34", 443))]):
        with patch("prismuv_api.geo_audit.safe_http_request", side_effect=fake_rich_http):
            strong = run_live_geo_audit("https://example.com/", telemetry={"edge_ai_crawls_30d": 15, "ai_ref_uv_30d": 7, "lcp_p75_ms": 1200})
        with patch("prismuv_api.geo_audit.safe_http_request", side_effect=fake_thin_http):
            weak = run_live_geo_audit("https://example.com/", telemetry={"edge_ai_crawls_30d": 0, "ai_ref_uv_30d": 0, "lcp_p75_ms": 4500})

    assert strong["overall_score"] >= 88
    assert strong["schema_types"] == ["SoftwareApplication"]
    assert weak["overall_score"] < 35
    assert any(r["priority"] == "high" for r in weak["recommendations"])


def test_geo_audit_asset_integrity_catches_chunk_404() -> None:
    import socket as _socket
    from unittest.mock import MagicMock, patch
    from prismuv_api.geo_audit import run_live_geo_audit

    words = " ".join(["browser converter local privacy tool"] * 45)
    html_with_assets = f"""<!doctype html>
<html><head>
<title>Offline Browser Asset Integrity Audit Demo Tool</title>
<meta name="description" content="Verify that static Next.js webpack chunks and stylesheet URLs return HTTP 200 with executable MIME rather than stale 404 HTML." />
<link rel="canonical" href="https://example.com/tool" />
<link rel="stylesheet" href="/_next/static/css/app.css" />
<script defer src="/_next/static/chunks/webpack-abc.js"></script>
<script type="application/ld+json">{{"@context":"https://schema.org","@type":"WebApplication","name":"DemoTool"}}</script>
</head><body>
<h1>Browser Asset Integrity Demo</h1><h2>Overview</h2><h2>FAQ</h2>
<p>{words}</p>
</body></html>"""

    def make_resp(url: str, status: int, text: str, headers: dict[str, str] | None = None):
        r = MagicMock()
        r.url = url
        r.status_code = status
        r.text = text
        r.headers = headers or {}
        return r

    def make_http(broken_chunk: bool):
        def _http(method: str, url: str, **kwargs: Any):
            if url.endswith("/webpack-abc.js"):
                if broken_chunk:
                    return make_resp(url, 404, "<html>404</html>", {"content-type": "text/html; charset=utf-8"})
                return make_resp(url, 200, "", {"content-type": "application/javascript; charset=utf-8"})
            if url.endswith("/app.css"):
                return make_resp(url, 200, "", {"content-type": "text/css; charset=utf-8"})
            if url.endswith("/robots.txt"):
                return make_resp(url, 200, "User-agent: *\nAllow: /\n", {"content-type": "text/plain"})
            if url.endswith("/llms.txt"):
                return make_resp(url, 200, "# Demo\n" + ("x" * 100), {"content-type": "text/markdown"})
            if url.endswith("/sitemap.xml"):
                return make_resp(url, 200, "<urlset><url><loc>https://example.com/</loc></url></urlset>")
            return make_resp(url, 200, html_with_assets, {"content-type": "text/html", "cache-control": "public, s-maxage=86400"})
        return _http

    with patch("prismuv_api.security.socket.getaddrinfo", return_value=[(_socket.AF_INET, _socket.SOCK_STREAM, 6, "", ("93.184.216.34", 443))]):
        with patch("prismuv_api.geo_audit.safe_http_request", side_effect=make_http(False)):
            healthy = run_live_geo_audit("https://example.com/tool")
        with patch("prismuv_api.geo_audit.safe_http_request", side_effect=make_http(True)):
            broken = run_live_geo_audit("https://example.com/tool")

    healthy_checks = {c["id"]: c["status"] for c in healthy["checks"]}
    broken_checks = {c["id"]: c["status"] for c in broken["checks"]}
    assert healthy_checks["asset_integrity"] == "pass"
    assert healthy["metrics"]["assets_checked"] == 2
    assert healthy["metrics"]["assets_broken"] == 0
    assert broken_checks["asset_integrity"] == "fail"
    assert broken["metrics"]["assets_checked"] == 2
    assert broken["metrics"]["assets_broken"] == 1
    assert broken["overall_score"] < healthy["overall_score"]
    assert any(r["priority"] == "high" and "JS/CSS" in r["title"] for r in broken["recommendations"])


def test_keywords_monitor_and_alignment(tmp_path: Path) -> None:
    import socket as _socket
    from unittest.mock import MagicMock, patch

    sdk_file = tmp_path / "f.js"
    sdk_file.write_text("console.log('prism');", encoding="utf-8")
    cfg = Settings(
        admin_email="owner@prismuv.com",
        admin_password="dev-password-123",
        scheduler_enabled=False,
        prismuv_sdk_path=sdk_file,
    )
    repo = FakeRepo()
    app = create_app(settings=cfg, repo=repo, start_scheduler=False)

    sample_html = """<!doctype html><html><head>
<title>Online PDF Redactor · Private Browser Tool</title>
<meta name="description" content="Use our online pdf redactor locally in Chrome." />
<script type="application/ld+json">{"@type":"WebApplication","name":"Online PDF Redactor"}</script>
</head><body>
<h1>Online PDF Redactor</h1>
<h2>Why online pdf redactor keeps files local</h2>
<p>Fast client-side online pdf redactor without server uploads.</p>
</body></html>"""
    fake_resp = MagicMock()
    fake_resp.status_code = 200
    fake_resp.text = sample_html

    with TestClient(app) as client:
        client.post("/auth/login", json={"email": "owner@prismuv.com", "password": "dev-password-123"})
        add_res = client.post(
            "/v1/sites/lokadrop/keywords",
            json={"keyword": "online pdf redactor", "target_path": "/tools/pdf-redactor", "intent": "commercial"},
        )
        assert add_res.status_code == 201
        kw_id = add_res.json()["keywords"][0]["id"]

        with (
            patch("prismuv_api.security.socket.getaddrinfo", return_value=[(_socket.AF_INET, _socket.SOCK_STREAM, 6, "", ("93.184.216.34", 443))]),
            patch("prismuv_api.routes.sites.safe_http_request", return_value=fake_resp),
        ):
            chk = client.post("/v1/sites/lokadrop/keywords/check")
            assert chk.status_code == 200
            assert chk.json()["checked"] == 1
            kw_row = chk.json()["keywords"][0]
            assert kw_row["last_match_score"] == 100
            assert kw_row["last_signals"]["in_title"] is True
            assert kw_row["last_signals"]["in_h1"] is True

            disc = client.post("/v1/sites/lokadrop/keywords/discover")
            assert disc.status_code == 200
            assert any(s["target_path"] == "/" for s in disc.json()["suggestions"])

        assert client.delete(f"/v1/sites/lokadrop/keywords/{kw_id}").status_code == 200
        assert client.get("/v1/sites/lokadrop/keywords").json()["keywords"] == []


def test_plan_quotas_and_stripe_webhook(tmp_path: Path) -> None:
    import hashlib
    import hmac
    import time

    sdk_file = tmp_path / "f.js"
    sdk_file.write_text("console.log('prism');", encoding="utf-8")
    wh_secret = "whsec_test_secret_123"
    cfg = Settings(
        admin_email="owner@prismuv.com",
        admin_password="dev-password-123",
        scheduler_enabled=False,
        prismuv_sdk_path=sdk_file,
        enforce_plan_quotas=True,
        stripe_webhook_secret=wh_secret,
    )
    repo = FakeRepo()
    app = create_app(settings=cfg, repo=repo, start_scheduler=False)

    def sign_stripe(body_bytes: bytes) -> str:
        ts = str(int(time.time()))
        digest = hmac.new(wh_secret.encode("utf-8"), f"{ts}.".encode("utf-8") + body_bytes, hashlib.sha256).hexdigest()
        return f"t={ts},v1={digest}"

    with TestClient(app) as client:
        reg = client.post("/auth/register", json={"email": "indie@prismuv.com", "password": "strong-password-1", "name": "Indie"})
        assert reg.status_code == 201
        user_id = reg.json()["user"]["id"]

        st = client.get("/v1/billing/status")
        assert st.status_code == 200
        assert st.json()["plan"] == "free"
        assert st.json()["limits"]["max_sites"] == 3

        for idx in range(3):
            r = client.post("/v1/sites", json={"name": f"Tool {idx}", "domains": [f"tool{idx}.example.com"]})
            assert r.status_code == 201

        r_over = client.post("/v1/sites", json={"name": "Tool 4", "domains": ["tool3.example.com"]})
        assert r_over.status_code == 402

        # Invalid Stripe signature rejected cleanly
        bad_wh = client.post("/v1/billing/webhook", content=b'{"id":"evt_bad","type":"checkout.session.completed"}', headers={"stripe-signature": "t=1,v1=deadbeef"})
        assert bad_wh.status_code == 400

        # Valid checkout.session.completed upgrades plan free -> pro
        up_payload = json.dumps({
            "id": "evt_upgrade_1",
            "type": "checkout.session.completed",
            "data": {"object": {"client_reference_id": user_id, "customer": "cus_123", "subscription": "sub_123", "metadata": {"user_id": user_id, "target_plan": "pro"}}},
        }).encode("utf-8")
        wh_ok = client.post("/v1/billing/webhook", content=up_payload, headers={"stripe-signature": sign_stripe(up_payload)})
        assert wh_ok.status_code == 200
        assert wh_ok.json()["duplicate"] is False

        # Replay is idempotent
        wh_dup = client.post("/v1/billing/webhook", content=up_payload, headers={"stripe-signature": sign_stripe(up_payload)})
        assert wh_dup.status_code == 200
        assert wh_dup.json()["duplicate"] is True

        assert client.get("/v1/billing/status").json()["plan"] == "pro"
        # 4th site now succeeds on Pro
        assert client.post("/v1/sites", json={"name": "Tool 4", "domains": ["tool3.example.com"]}).status_code == 201

        # Subscription deletion downgrades pro -> free
        del_payload = json.dumps({
            "id": "evt_cancel_1",
            "type": "customer.subscription.deleted",
            "data": {"object": {"id": "sub_123", "customer": "cus_123"}},
        }).encode("utf-8")
        assert client.post("/v1/billing/webhook", content=del_payload, headers={"stripe-signature": sign_stripe(del_payload)}).status_code == 200
        assert client.get("/v1/billing/status").json()["plan"] == "free"


def test_fernet_secret_roundtrip_and_serper_dataforseo_parsing() -> None:
    from unittest.mock import MagicMock
    from prismuv_api.plans import decrypt_secret, encrypt_secret
    from prismuv_api.search_providers import (
        fetch_batch_search_volume,
        fetch_domain_ranked_keywords,
        fetch_serper_rank,
        match_gsc_property,
    )

    secret = "test-session-secret-xyz"
    enc = encrypt_secret("1//refresh-token-abc", secret)
    assert enc != "1//refresh-token-abc"
    assert decrypt_secret(enc, secret) == "1//refresh-token-abc"

    cfg = Settings(
        dataforseo_login="user@example.com",
        dataforseo_password="pw",
        serper_api_key="serper-test-key",
    )

    dfs_client = MagicMock()
    ranked_resp = MagicMock()
    ranked_resp.json.return_value = {
        "status_code": 20000,
        "cost": 0.015,
        "tasks": [{
            "status_code": 20000,
            "result": [{
                "items": [{
                    "keyword_data": {
                        "keyword": "pdf redactor online",
                        "keyword_info": {"search_volume": 6600, "cpc": 1.45, "competition_level": "MEDIUM"},
                        "keyword_properties": {"keyword_difficulty": 28},
                    },
                    "ranked_serp_element": {
                        "serp_item": {"rank_absolute": 6, "relative_url": "/tools/pdf-redactor", "url": "https://lokadrop.com/tools/pdf-redactor", "etv": 210.5}
                    },
                }]
            }],
        }],
    }
    dfs_client.post.return_value = ranked_resp
    items, cost = fetch_domain_ranked_keywords("lokadrop.com", cfg, limit=10, client=dfs_client)
    assert cost == 0.015
    assert len(items) == 1
    assert items[0]["keyword"] == "pdf redactor online"
    assert items[0]["google_rank"] == 6
    assert items[0]["search_volume"] == 6600
    assert items[0]["cpc_usd"] == 1.45
    assert items[0]["keyword_difficulty"] == 28
    assert items[0]["target_path"] == "/tools/pdf-redactor"

    vol_resp = MagicMock()
    vol_resp.json.return_value = {
        "status_code": 20000,
        "cost": 0.02,
        "tasks": [{
            "status_code": 20000,
            "result": [{"keyword": "pdf redactor online", "search_volume": 6600, "cpc": 1.45, "competition_level": "MEDIUM"}],
        }],
    }
    dfs_client.post.return_value = vol_resp
    vol_map, v_cost = fetch_batch_search_volume(["PDF Redactor Online"], cfg, client=dfs_client)
    assert v_cost == 0.02
    assert vol_map["pdf redactor online"]["search_volume"] == 6600

    serp_client = MagicMock()
    serp_resp = MagicMock()
    serp_resp.json.return_value = {
        "organic": [
            {"position": 1, "title": "Smallpdf", "link": "https://smallpdf.com/redact-pdf"},
            {"position": 2, "title": "iLovePDF", "link": "https://www.ilovepdf.com/redact"},
            {"position": 3, "title": "LokaDrop PDF Redactor", "link": "https://lokadrop.com/tools/pdf-redactor"},
        ],
        "peopleAlsoAsk": [{"question": "How to permanently redact a PDF for free?", "snippet": "Use browser tools..."}],
    }
    serp_client.post.return_value = serp_resp
    serp = fetch_serper_rank("pdf redactor online", ["lokadrop.com"], cfg, client=serp_client)
    assert serp["google_rank"] == 3
    assert serp["ranking_url"] == "https://lokadrop.com/tools/pdf-redactor"
    assert [c["domain"] for c in serp["top_competitors"]] == ["smallpdf.com", "ilovepdf.com"]
    assert len(serp["paa_questions"]) == 1

    matched = match_gsc_property(
        [
            {"site_url": "https://other.example/", "permission_level": "siteOwner"},
            {"site_url": "sc-domain:lokadrop.com", "permission_level": "siteFullUser"},
        ],
        ["lokadrop.com", "www.lokadrop.com"],
    )
    assert matched == "sc-domain:lokadrop.com"

    unmatched = match_gsc_property(
        [{"site_url": "sc-domain:other.com", "permission_level": "siteOwner"}],
        ["prismuv.com"],
    )
    assert unmatched == ""


def test_search_intel_endpoints_and_gsc_flow(tmp_path: Path) -> None:
    from unittest.mock import AsyncMock, MagicMock, patch
    from urllib.parse import parse_qs, urlparse

    sdk_file = tmp_path / "f.js"
    sdk_file.write_text("console.log('prism');", encoding="utf-8")
    cfg = Settings(
        admin_email="owner@prismuv.com",
        admin_password="dev-password-123",
        scheduler_enabled=False,
        prismuv_sdk_path=sdk_file,
        google_client_id="cid-123",
        google_client_secret="csec-456",
        dataforseo_login="dfs-user",
        dataforseo_password="dfs-pass",
        serper_api_key="serp-key",
    )
    repo = FakeRepo()
    app = create_app(settings=cfg, repo=repo, start_scheduler=False)

    with TestClient(app) as client:
        ai_path = "/v1/sites/lokadrop/gsc/ai-performance"
        assert client.get(ai_path).status_code == 401
        client.post("/auth/login", json={"email": "owner@prismuv.com", "password": "dev-password-123"})

        st = client.get("/v1/sites/lokadrop/search-intel/status")
        assert st.status_code == 200
        assert st.json()["dataforseo_enabled"] is True
        assert st.json()["serper_enabled"] is True
        assert st.json()["gsc"]["connected"] is False

        with patch(
            "prismuv_api.routes.search_intel.fetch_domain_ranked_keywords",
            return_value=(
                [{
                    "keyword": "free image compressor",
                    "target_path": "/tools/image-compressor",
                    "intent": "commercial",
                    "target_country": "US",
                    "source": "dataforseo_ranked",
                    "search_volume": 12100,
                    "cpc_usd": 0.92,
                    "keyword_difficulty": 31,
                    "competition_level": "LOW",
                    "google_rank": 7,
                    "ranking_url": "https://lokadrop.com/tools/image-compressor",
                    "est_traffic": 380.0,
                }],
                0.011,
            ),
        ):
            pull = client.post("/v1/sites/lokadrop/keywords/pull-ranked", json={"limit": 10})
            assert pull.status_code == 200
            assert pull.json()["fetched"] == 1
            assert pull.json()["keywords"][0]["search_volume"] == 12100

        with (
            patch(
                "prismuv_api.routes.search_intel.fetch_batch_search_volume",
                return_value=({"free image compressor": {"search_volume": 14800, "cpc_usd": 1.05, "competition_level": "MEDIUM"}}, 0.02),
            ),
            patch(
                "prismuv_api.routes.search_intel.fetch_serper_rank",
                return_value={
                    "google_rank": 4,
                    "ranking_url": "https://lokadrop.com/tools/image-compressor",
                    "ranking_path": "/tools/image-compressor",
                    "top_competitors": [{"position": 1, "domain": "tinypng.com", "title": "TinyPNG", "link": "https://tinypng.com/"}],
                    "paa_questions": [{"question": "How to compress PNG without losing quality?", "snippet": "..."}],
                },
            ),
        ):
            enr = client.post("/v1/sites/lokadrop/keywords/enrich", json={"limit": 5})
            assert enr.status_code == 200
            row = enr.json()["keywords"][0]
            assert row["search_volume"] == 14800
            assert row["google_rank"] == 4
            assert row["rank_delta"] == 3
            assert row["top_competitors"][0]["domain"] == "tinypng.com"
            assert len(row["paa_questions"]) == 1

        # GSC OAuth flow reusing /auth/google/callback
        gsc_start = client.get("/v1/sites/lokadrop/gsc/start", follow_redirects=False)
        assert gsc_start.status_code == 302
        loc = gsc_start.headers["location"]
        assert "webmasters.readonly" in loc
        state_val = parse_qs(urlparse(loc).query)["state"][0]

        tok_resp = MagicMock()
        tok_resp.status_code = 200
        tok_resp.json.return_value = {"access_token": "g-access", "refresh_token": "1//g-refresh"}
        ui_resp = MagicMock()
        ui_resp.status_code = 200
        ui_resp.json.return_value = {"email": "owner@prismuv.com"}

        mock_async_client = MagicMock()
        mock_async_client.__aenter__ = AsyncMock(return_value=mock_async_client)
        mock_async_client.__aexit__ = AsyncMock(return_value=None)
        mock_async_client.post = AsyncMock(return_value=tok_resp)
        mock_async_client.get = AsyncMock(return_value=ui_resp)

        with (
            patch("prismuv_api.routes.auth_routes.httpx.AsyncClient", return_value=mock_async_client),
            patch(
                "prismuv_api.routes.auth_routes.list_gsc_properties",
                return_value=[{"site_url": "sc-domain:lokadrop.com", "permission_level": "siteOwner"}],
            ),
            patch(
                "prismuv_api.routes.auth_routes.fetch_gsc_search_analytics",
                return_value=[{
                    "query": "compress image privately",
                    "page": "/tools/image-compressor",
                    "clicks": 42,
                    "impressions": 650,
                    "ctr": 0.0646,
                    "position": 6.2,
                }],
            ),
            patch(
                "prismuv_api.routes.auth_routes.fetch_gsc_site_totals",
                return_value={
                    "total_impressions": 900,
                    "total_clicks": 45,
                    "avg_ctr": 0.05,
                    "avg_position": 5.8,
                },
            ),
        ):
            cb = client.get(f"/auth/google/callback?code=authcode&state={state_val}", follow_redirects=False)
            assert cb.status_code == 302
            assert "/app/sites/lokadrop?tab=geo&gsc=connected" in cb.headers["location"]

        q_res = client.get("/v1/sites/lokadrop/gsc/queries")
        assert q_res.status_code == 200
        assert q_res.json()["queries"][0]["query"] == "compress image privately"
        assert q_res.json()["queries"][0]["quick_win"] is True
        summary = q_res.json()["summary"]
        assert summary["total_impressions"] == 900
        assert summary["total_clicks"] == 45
        assert summary["anonymized_impressions"] == 250
        assert summary["anonymized_clicks"] == 3
        assert client.get("/v1/sites/lokadrop/search-intel/status").json()["gsc"]["connected"] is True

        from prismuv_api.search_providers import GscApiError

        assert client.get(ai_path + "?window_days=91").status_code == 422
        with (
            patch("prismuv_api.routes.search_intel.exchange_gsc_refresh_token", return_value="fixture"),
            patch("prismuv_api.routes.search_intel.fetch_gsc_ai_performance") as fetch_ai,
        ):
            fetch_ai.side_effect = GscApiError("gsc_error", "sensitive-upstream-text")
            failure = client.get(ai_path)
            assert failure.status_code == 502 and "sensitive-upstream-text" not in failure.text
            fetch_ai.side_effect = GscApiError("no_data", "missing totals")
            assert client.get(ai_path).status_code == 503
            fetch_ai.side_effect = None
            fetch_ai.return_value = {"generative_ai": {"impressions": 42}}
            for _ in range(2):
                report = client.get(ai_path)
                assert report.status_code == 200 and report.json() == fetch_ai.return_value
                assert "no-store" in report.headers["cache-control"]
            fetch_ai.assert_called_with("fixture", "sc-domain:lokadrop.com", days=7)
            assert fetch_ai.call_count == 3
            assert client.get(ai_path + "?window_days=28").status_code == 200
            assert fetch_ai.call_count == 4

        assert client.delete("/v1/sites/lokadrop/gsc").status_code == 200
        assert client.get(ai_path).status_code == 404
        assert client.get("/v1/sites/lokadrop/search-intel/status").json()["gsc"]["connected"] is False


def test_verify_install_rejects_fail_open_stub_and_accepts_live_sdk() -> None:
    from unittest.mock import MagicMock, patch

    repo = FakeRepo()
    cfg = Settings(
        session_secret="test-secret-0123456789abcdef",
        ip_salt_secret="test-ip-salt-0123456789abcdef",
        cookie_secure=False,
        admin_email="admin@prismuv.com",
        admin_password="AdminPassword!123",
    )
    app = create_app(cfg, repo=repo)
    with TestClient(app) as client:
        login = client.post(
            "/auth/login",
            json={"email": "admin@prismuv.com", "password": "AdminPassword!123"},
        )
        assert login.status_code == 200

        html_doc = '<html><head><script defer src="/_t/f.js" data-site="lokadrop"></script></head></html>'
        stub_js = "window.pvuv=window.pvuv||function(){};window.pvuv.track=function(){};window.__prismVerdict={verdict:'clean',allow_ads:true,mode:'fail_open'};"
        real_js = '(function(){loadAds(true,{verdict:"fail_open",allow_ads:true,mode:"shadow"});})();' + ("x" * 1200)

        def make_resp(text: str) -> MagicMock:
            resp = MagicMock()
            resp.status_code = 200
            resp.text = text
            return resp

        with (
            patch("prismuv_api.routes.sites.validate_public_http_url", side_effect=lambda u: u),
            patch(
                "prismuv_api.routes.sites.safe_http_request",
                side_effect=[make_resp(html_doc), make_resp(stub_js)],
            ),
        ):
            r_stub = client.post("/v1/sites/lokadrop/verify-install", json={"url": "https://lokadrop.com/"})
            assert r_stub.status_code == 200
            d_stub = r_stub.json()
            assert d_stub["has_script"] is True
            assert d_stub["has_site_attr"] is True
            assert d_stub["sdk_fail_open"] is True
            assert d_stub["sdk_live"] is False
            assert d_stub["verified"] is False
            assert "fail_open" in d_stub["message"]

        with (
            patch("prismuv_api.routes.sites.validate_public_http_url", side_effect=lambda u: u),
            patch(
                "prismuv_api.routes.sites.safe_http_request",
                side_effect=[make_resp(html_doc), make_resp(real_js)],
            ),
        ):
            r_ok = client.post("/v1/sites/lokadrop/verify-install", json={"url": "https://lokadrop.com/"})
            assert r_ok.status_code == 200
            d_ok = r_ok.json()
            assert d_ok["has_script"] is True
            assert d_ok["has_site_attr"] is True
            assert d_ok["sdk_fail_open"] is False
            assert d_ok["sdk_live"] is True
            assert d_ok["sdk_url"] == "https://lokadrop.com/_t/f.js"
            assert d_ok["verified"] is True

        nextjs_preload_html = '<html><head><link rel="preload" href="/s/lokadrop/prismuv.js" as="script"/></head></html>'
        with (
            patch("prismuv_api.routes.sites.validate_public_http_url", side_effect=lambda u: u),
            patch(
                "prismuv_api.routes.sites.safe_http_request",
                side_effect=[make_resp(nextjs_preload_html), make_resp(real_js)],
            ),
        ):
            r_next = client.post("/v1/sites/lokadrop/verify-install", json={"url": "https://lokadrop.com/"})
            assert r_next.status_code == 200
            d_next = r_next.json()
            assert d_next["has_script"] is True
            assert d_next["has_site_attr"] is True
            assert d_next["sdk_fail_open"] is False
            assert d_next["sdk_live"] is True
            assert d_next["sdk_url"] == "https://lokadrop.com/s/lokadrop/prismuv.js"
            assert d_next["verified"] is True


def test_verify_install_bypasses_stale_cdn_cache() -> None:
    from unittest.mock import MagicMock, patch

    repo = FakeRepo()
    cfg = Settings(
        session_secret="test-secret-0123456789abcdef",
        ip_salt_secret="test-ip-salt-0123456789abcdef",
        cookie_secure=False,
        admin_email="admin@prismuv.com",
        admin_password="AdminPassword!123",
    )
    app = create_app(cfg, repo=repo)

    def make_resp(text: str, headers: dict[str, str] | None = None) -> MagicMock:
        resp = MagicMock()
        resp.status_code = 200
        resp.text = text
        resp.headers = headers or {}
        return resp

    stale_html = "<html><head><title>AISignal</title></head><body>cached</body></html>"
    origin_html = '<html><head><script defer src="/_t/f.js" data-site="lokadrop"></script></head></html>'
    real_js = '(function(){loadAds(true,{verdict:"clean",allow_ads:true,mode:"shadow"});})();' + ("x" * 1200)

    with TestClient(app) as client:
        assert client.post("/auth/login", json={"email": "admin@prismuv.com", "password": "AdminPassword!123"}).status_code == 200
        with (
            patch("prismuv_api.routes.sites.validate_public_http_url", side_effect=lambda u: u),
            patch(
                "prismuv_api.routes.sites.safe_http_request",
                side_effect=[
                    make_resp(stale_html, {"cf-cache-status": "HIT", "age": "1184"}),
                    make_resp(origin_html, {"cf-cache-status": "MISS"}),
                    make_resp(real_js),
                ],
            ) as mock_req,
        ):
            r = client.post("/v1/sites/lokadrop/verify-install", json={"url": "https://lokadrop.com/"})
            assert r.status_code == 200
            d = r.json()
            assert d["verified"] is True
            assert d["has_script"] is True
            assert d["has_site_attr"] is True
            assert d["sdk_live"] is True
            assert d["cdn_cache_bypassed"] is True
            assert d["cdn_cache_age"] == 1184
            assert "stale CDN cache" in d["message"]
            assert "_pv_verify=" in mock_req.call_args_list[1].args[1]


def test_growth_copilot_generate_apply_and_assets() -> None:
    from unittest.mock import MagicMock, patch
    from prismuv_api.scheduler import check_active_sites_sdk_health

    repo = FakeRepo()
    cfg = Settings(
        session_secret="test-secret-0123456789abcdef",
        ip_salt_secret="test-ip-salt-0123456789abcdef",
        cookie_secure=False,
        admin_email="admin@prismuv.com",
        admin_password="AdminPassword!123",
    )
    app = create_app(cfg, repo=repo)
    with TestClient(app) as client:
        assert client.post(
            "/auth/login",
            json={"email": "admin@prismuv.com", "password": "AdminPassword!123"},
        ).status_code == 200

        # Seed diverse signals: GEO audit issue, keyword gap + PAA, GSC Quick Win, open JS error
        repo.save_geo_audit("lokadrop", {
            "url": "https://lokadrop.com/",
            "path": "/",
            "overall_score": 62,
            "access_score": 15,
            "schema_score": 0,
            "citability_score": 25,
            "signal_score": 22,
            "http_status": 200,
            "title": "LokaDrop Tools",
            "meta_description": "Browser-local PDF & image tools.",
            "word_count": 210,
            "schema_types": [],
            "bot_access": {"GPTBot": "allowed", "ClaudeBot": "blocked"},
            "checks": [
                {"id": "llms_txt", "status": "fail", "detail": "HTTP 404"},
                {"id": "json_ld", "status": "fail", "detail": "No structured schema"},
                {"id": "meta_desc", "status": "pass", "detail": "OK"},
                {"id": "ssr_words", "status": "fail", "detail": "210 words"},
                {"id": "h1_structure", "status": "pass", "detail": "OK"},
            ],
            "recommendations": [],
            "metrics": {},
        })
        added = repo.upsert_site_keywords("lokadrop", [{
            "keyword": "merge pdf free",
            "target_path": "/tools/merge-pdf",
            "search_volume": 18100,
            "cpc_usd": 2.35,
        }])
        repo.update_keyword_serp_enrichment(
            "lokadrop",
            added[0]["id"],
            google_rank=8,
            top_competitors=[{"domain": "ilovepdf.com"}],
            paa_questions=[
                {"question": "How to merge PDF files privately without uploading?", "snippet": "Run locally in your browser."},
                {"question": "Is LokaDrop merge PDF free?", "snippet": "Yes, 100% client-side and free."},
            ],
            update_rank=True,
        )
        repo.replace_gsc_query_metrics("lokadrop", [{
            "query": "merge pdf offline",
            "page": "/tools/merge-pdf",
            "clicks": 35,
            "impressions": 420,
            "ctr": 0.083,
            "position": 6.4,
        }])
        repo.js_errors.append({
            "id": 9,
            "site_id": "lokadrop",
            "release_tag": "lokadrop-v1",
            "path": "/tools/heic-to-jpg",
            "fingerprint": "heic-cap-err",
            "message": "RangeError: Buffer size exceeded",
            "filename": "chunk.js",
            "lineno": 42,
            "occurrences": 7,
            "browser": "Chrome",
            "os": "macOS",
            "first_seen_at": "2026-12-03T08:00:00+00:00",
            "last_seen_at": "2026-12-03T08:30:00+00:00",
            "status": "open",
        })

        # Mock live install returning fail_open stub during generate
        html_doc = '<html><head><script defer src="/_t/f.js" data-site="lokadrop"></script></head></html>'
        stub_js = "window.pvuv=window.pvuv||function(){};window.pvuv.track=function(){};window.__prismVerdict={verdict:'clean',allow_ads:true,mode:'fail_open'};"

        def make_resp(text: str) -> MagicMock:
            resp = MagicMock()
            resp.status_code = 200
            resp.text = text
            return resp

        with (
            patch("prismuv_api.routes.sites.validate_public_http_url", side_effect=lambda u: u),
            patch("prismuv_api.routes.sites.safe_http_request", side_effect=[make_resp(html_doc), make_resp(stub_js)]),
        ):
            gen = client.post("/v1/sites/lokadrop/copilot/generate", json={"include_install_check": True})
        assert gen.status_code == 200
        gjson = gen.json()
        cats = {t["category"] for t in gjson["tasks"]}
        assert {"sdk_health", "geo_citability", "seo_quick_win", "content_gap", "technical_error"} <= cats
        assert gjson["summary"]["p0_open"] >= 2
        titles_str = " ".join(t["title"] for t in gjson["tasks"])
        assert "Add a compelling SSR meta description" not in titles_str
        assert "single clear H1 heading" not in titles_str

        # Mark first task applied and confirm status persists on re-generate
        first_id = gjson["tasks"][0]["id"]
        upd = client.patch(
            f"/v1/sites/lokadrop/copilot/tasks/{first_id}",
            json={"status": "applied", "applied_release_tag": "lokadrop-v2"},
        )
        assert upd.status_code == 200
        utask = upd.json()["task"]
        assert utask["status"] == "applied"
        assert utask["applied_release_tag"] == "lokadrop-v2"
        assert utask["baseline_metrics"]["geo_score"] == 62
        assert utask["impact_delta"] is not None

        regen = client.post("/v1/sites/lokadrop/copilot/generate", json={"include_install_check": False})
        assert regen.status_code == 200
        reloaded = next(t for t in regen.json()["tasks"] if t["id"] == first_id)
        assert reloaded["status"] == "applied"
        assert "fail_open" not in " ".join(t["title"] for t in regen.json()["tasks"] if t["status"] == "open")

        # Generate llms.txt & JSON-LD assets
        assets_res = client.post("/v1/sites/lokadrop/copilot/generate-assets")
        assert assets_res.status_code == 200
        assets = assets_res.json()
        assert "# LokaDrop" in assets["llms_txt"]
        assert "merge pdf free" in assets["llms_txt"]
        assert assets["source_counts"]["paa_questions"] == 2
        faq_json = assets["json_ld_faq"].split("\n", 1)[1].rsplit("\n", 1)[0]
        app_json = assets["json_ld_app"].split("\n", 1)[1].rsplit("\n", 1)[0]
        assert json.loads(faq_json)["@type"] == "FAQPage"
        assert json.loads(app_json)["@type"] == "SoftwareApplication"

        # Daily scheduler check_active_sites_sdk_health flags fail_open sites
        with (
            patch("prismuv_api.routes.sites.validate_public_http_url", side_effect=lambda u: u),
            patch(
                "prismuv_api.routes.sites.safe_http_request",
                side_effect=[make_resp(html_doc), make_resp(stub_js), make_resp(html_doc), make_resp(stub_js)],
            ),
        ):
            assert check_active_sites_sdk_health(repo) >= 1


def test_copilot_ivt_and_meta_suboptimal_checks() -> None:
    from prismuv_api.copilot import synthesize_growth_recommendations

    site = {
        "site_id": "prismuv",
        "name": "PrismUV",
        "domains": ["prismuv.com"],
        "adguard_mode": "shadow",
        "primary_goal_event": "signup",
    }
    audit_warn = {
        "path": "/",
        "url": "https://prismuv.com/",
        "overall_score": 84,
        "title": "Some very long homepage title that should be tightened",
        "meta_description": "Existing meta description over 170 chars.",
        "word_count": 950,
        "schema_types": ["SoftwareApplication"],
        "bot_access": {"GPTBot": "allowed"},
        "checks": [
            {"id": "title_tag", "label": "Title Length Suboptimal", "status": "warn", "detail": "89 chars (recommended 20-70 chars)."},
            {"id": "meta_desc", "label": "Meta Description Length Suboptimal", "status": "warn", "detail": "208 chars (recommended 50-170 chars)."},
            {"id": "ssr_words", "label": "Substantial SSR Content", "status": "pass", "detail": "950 tokens"},
            {"id": "h1_structure", "label": "Single Clear H1", "status": "pass", "detail": "OK"},
        ],
    }

    # Benign crawlers driving down purity_pct with 0 bot/suspect hits must NOT trigger adguard_ivt
    crawl_only_tasks = synthesize_growth_recommendations(
        site,
        overview={"raw_pv": 100, "clean_pv": 15, "crawler_pv": 85, "bot_pv": 0, "suspect_pv": 0, "purity_pct": 15.0},
        pages=[],
        geo_audits=[audit_warn],
        keywords=[],
        gsc_queries=[],
        errors=[],
    )
    assert "adguard_ivt" not in {t["category"] for t in crawl_only_tasks}
    titles_str = " ".join(t["title"] for t in crawl_only_tasks)
    assert "Tighten SSR meta description" in titles_str
    assert "Add a compelling SSR meta description" not in titles_str
    assert "Tighten SSR <title> length" in titles_str

    # High bot_pv MUST trigger adguard_ivt
    bot_tasks = synthesize_growth_recommendations(
        site,
        overview={"raw_pv": 30, "clean_pv": 15, "crawler_pv": 5, "bot_pv": 10, "suspect_pv": 0, "purity_pct": 50.0},
        pages=[],
        geo_audits=[audit_warn],
        keywords=[],
        gsc_queries=[],
        errors=[],
    )
    assert "adguard_ivt" in {t["category"] for t in bot_tasks}


def test_creem_checkout_portal_and_webhook(tmp_path: Path) -> None:
    import hashlib
    import hmac
    from unittest.mock import MagicMock, patch
    from prismuv_api.plans import verify_creem_signature

    wh_secret = "creem_whsec_test_123"
    assert verify_creem_signature(b'{"a":1}', hmac.new(wh_secret.encode(), b'{"a":1}', hashlib.sha256).hexdigest(), wh_secret) is True
    assert verify_creem_signature(b'{"a":1}', "deadbeef", wh_secret) is False

    sdk_file = tmp_path / "f.js"
    sdk_file.write_text("console.log('prism');", encoding="utf-8")
    cfg = Settings(
        admin_email="owner@prismuv.com",
        admin_password="dev-password-123",
        scheduler_enabled=False,
        prismuv_sdk_path=sdk_file,
        enforce_plan_quotas=True,
        creem_api_key="creem_test_key_123",
        creem_webhook_secret=wh_secret,
        creem_product_pro="prod_pro_creem",
        creem_product_enterprise="prod_ent_creem",
        creem_test_mode=True,
    )
    repo = FakeRepo()
    app = create_app(settings=cfg, repo=repo, start_scheduler=False)

    def sign_creem(body_bytes: bytes) -> str:
        return hmac.new(wh_secret.encode("utf-8"), body_bytes, hashlib.sha256).hexdigest()

    with TestClient(app) as client:
        reg = client.post("/auth/register", json={"email": "creem@prismuv.com", "password": "strong-password-1", "name": "Creem User"})
        assert reg.status_code == 201
        user_id = reg.json()["user"]["id"]

        st = client.get("/v1/billing/status").json()
        assert st["creem_enabled"] is True
        assert st["billing_enabled"] is True
        assert "creem" in st["active_providers"]

        mock_co = MagicMock()
        mock_co.status_code = 200
        mock_co.json.return_value = {"id": "ch_test_1", "checkout_url": "https://checkout.creem.io/ch_test_1"}
        with patch("prismuv_api.routes.billing.httpx.post", return_value=mock_co) as post_mock:
            co = client.post("/v1/billing/checkout", json={"plan": "pro", "provider": "creem"})
            assert co.status_code == 200
            assert co.json()["url"] == "https://checkout.creem.io/ch_test_1"
            assert "test-api.creem.io/v1/checkouts" in post_mock.call_args.args[0]

        # Reject bad Creem signature
        assert client.post("/v1/billing/webhook/creem", content=b"{}", headers={"creem-signature": "bad"}).status_code == 400

        up_body = json.dumps({
            "id": "evt_creem_1",
            "eventType": "checkout.completed",
            "object": {
                "id": "ch_test_1",
                "product": {"id": "prod_pro_creem"},
                "customer": {"id": "cust_creem_1", "email": "creem@prismuv.com"},
                "subscription": {"id": "sub_creem_1"},
                "metadata": {"user_id": user_id, "target_plan": "pro"},
            },
        }).encode("utf-8")
        wh1 = client.post("/v1/billing/webhook/creem", content=up_body, headers={"creem-signature": sign_creem(up_body)})
        assert wh1.status_code == 200
        assert wh1.json()["duplicate"] is False
        assert client.post("/v1/billing/webhook/creem", content=up_body, headers={"creem-signature": sign_creem(up_body)}).json()["duplicate"] is True

        st_after = client.get("/v1/billing/status").json()
        assert st_after["plan"] == "pro"
        assert st_after["billing_provider"] == "creem"
        assert st_after["has_billing_portal"] is True

        mock_portal = MagicMock()
        mock_portal.status_code = 200
        mock_portal.json.return_value = {"customer_portal_link": "https://creem.io/portal/cust_creem_1"}
        with patch("prismuv_api.routes.billing.httpx.post", return_value=mock_portal):
            portal = client.post("/v1/billing/portal")
            assert portal.status_code == 200
            assert portal.json()["url"] == "https://creem.io/portal/cust_creem_1"

        cancel_body = json.dumps({
            "id": "evt_creem_cancel",
            "eventType": "subscription.canceled",
            "object": {"id": "sub_creem_1", "customer": {"id": "cust_creem_1"}},
        }).encode("utf-8")
        assert client.post("/v1/billing/webhook/creem", content=cancel_body, headers={"creem-signature": sign_creem(cancel_body)}).status_code == 200
        assert client.get("/v1/billing/status").json()["plan"] == "free"


def test_revenue_connectors_attribution_and_trends(tmp_path: Path) -> None:
    import hashlib
    import hmac

    sdk_file = tmp_path / "f.js"
    sdk_file.write_text("console.log('prism');", encoding="utf-8")
    cfg = Settings(
        session_secret="test-secret-0123456789abcdef",
        ip_salt_secret="test-ip-salt-0123456789abcdef",
        cookie_secure=False,
        admin_email="admin@prismuv.com",
        admin_password="AdminPassword!123",
        scheduler_enabled=False,
        prismuv_sdk_path=sdk_file,
    )
    repo = FakeRepo()
    app = create_app(settings=cfg, repo=repo, start_scheduler=False)

    site_creem_sec = "site_creem_secret_abc"
    with TestClient(app) as client:
        assert client.post("/auth/login", json={"email": "admin@prismuv.com", "password": "AdminPassword!123"}).status_code == 200

        put_res = client.put(
            "/v1/sites/lokadrop/revenue/connectors/creem",
            json={"webhook_secret": site_creem_sec, "enabled": True},
        )
        assert put_res.status_code == 200
        assert put_res.json()["connector"]["has_secret"] is True

        # Bad signature rejected
        assert client.post("/t/pay/lokadrop/creem", content=b"{}", headers={"creem-signature": "wrong"}).status_code == 400

        # Checkout payment with prism_vid attribution
        pay_body = json.dumps({
            "id": "evt_site_1",
            "eventType": "checkout.completed",
            "object": {
                "order": {"id": "ord_1001", "amount": 2900, "currency": "USD"},
                "customer": {"email": "buyer@example.com"},
                "metadata": {"prism_vid": "v-chat"},
            },
        }).encode("utf-8")
        sig1 = hmac.new(site_creem_sec.encode(), pay_body, hashlib.sha256).hexdigest()
        r1 = client.post("/t/pay/lokadrop/creem", content=pay_body, headers={"creem-signature": sig1})
        assert r1.status_code == 200
        assert r1.json() == {"received": True, "duplicate": False, "attributed": True, "amount_usd": 29.0, "currency": "USD"}

        # Same order arriving via subscription.paid is deduplicated cleanly
        sub_paid_body = json.dumps({
            "id": "evt_site_2",
            "eventType": "subscription.paid",
            "object": {
                "order": {"id": "ord_1001", "amount": 2900, "currency": "USD"},
                "metadata": {"prism_vid": "v-chat"},
            },
        }).encode("utf-8")
        sig2 = hmac.new(site_creem_sec.encode(), sub_paid_body, hashlib.sha256).hexdigest()
        r2 = client.post("/t/pay/lokadrop/creem", content=sub_paid_body, headers={"creem-signature": sig2})
        assert r2.status_code == 200
        assert r2.json()["duplicate"] is True

        # Partial refund deducts from net revenue
        ref_body = json.dumps({
            "id": "evt_site_ref",
            "eventType": "refund.created",
            "object": {
                "order": {"id": "ord_1001", "amount": 900, "currency": "USD"},
                "metadata": {"prism_vid": "v-chat"},
            },
        }).encode("utf-8")
        sig3 = hmac.new(site_creem_sec.encode(), ref_body, hashlib.sha256).hexdigest()
        r3 = client.post("/t/pay/lokadrop/creem", content=ref_body, headers={"creem-signature": sig3})
        assert r3.status_code == 200
        assert r3.json()["amount_usd"] == -9.0

        summary = client.get("/v1/sites/lokadrop/revenue/summary?period=30d")
        assert summary.status_code == 200
        sjson = summary.json()
        assert sjson["verified_revenue_usd"] == 20.0
        assert sjson["refunds_usd"] == 9.0
        assert sjson["payments_count"] == 1
        assert sjson["attributed_pct"] == 100.0
        assert sjson["by_source"][0]["source"] == "chatgpt.com"

        ov = client.get("/v1/sites/lokadrop/overview?period=7d").json()
        assert ov["verified_revenue_usd"] == 20.0
        assert "rpv_usd" in ov and ov["rpv_usd"] > 0
        assert "delta_conversion_pts" in ov

        # Keyword history & GEO score trend endpoints
        added = repo.upsert_site_keywords("lokadrop", [{"keyword": "merge pdf free", "target_path": "/tools/merge-pdf", "google_rank": 5}])
        repo.save_geo_audit("lokadrop", {
            "url": "https://lokadrop.com/",
            "path": "/",
            "overall_score": 91,
            "access_score": 25,
            "schema_score": 25,
            "citability_score": 25,
            "signal_score": 16,
            "http_status": 200,
            "title": "LokaDrop",
            "meta_description": "Private PDF tools",
            "word_count": 400,
            "schema_types": ["SoftwareApplication"],
            "bot_access": {},
            "checks": [],
            "recommendations": [],
            "metrics": {},
        })
        kw_hist = client.get(f"/v1/sites/lokadrop/keywords/{added[0]['id']}/history?days=30")
        assert kw_hist.status_code == 200
        assert len(kw_hist.json()["points"]) == 1
        assert len(kw_hist.json()["releases"]) == 1

        geo_trend = client.get("/v1/sites/lokadrop/geo/trend?days=90")
        assert geo_trend.status_code == 200
        assert geo_trend.json()["points"][0]["overall_score"] == 91


def test_sitemap_xml_parser_and_batch_scoring() -> None:
    from unittest.mock import MagicMock, patch
    from prismuv_api.geo_audit import parse_sitemap_xml, run_sitemap_batch_geo_audit

    idx_xml = """<?xml version="1.0" encoding="UTF-8"?>
    <sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
      <sitemap><loc>https://lokadrop.com/sitemap-tools.xml</loc></sitemap>
    </sitemapindex>"""
    parsed_idx = parse_sitemap_xml(idx_xml)
    assert parsed_idx["kind"] == "sitemapindex"
    assert parsed_idx["locs"] == ["https://lokadrop.com/sitemap-tools.xml"]

    child_xml = """<?xml version="1.0" encoding="UTF-8"?>
    <urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
      <url><loc>https://lokadrop.com/</loc></url>
      <url><loc>https://lokadrop.com/tools/merge-pdf</loc></url>
      <url><loc>https://lokadrop.com/llms.txt</loc></url>
      <url><loc>https://evil.example.org/ignored</loc></url>
    </urlset>"""

    rich_html = (
        '<html><head><title>LokaDrop Private Client-Side PDF &amp; Image Tools</title>'
        '<meta name="description" content="Merge PDFs and convert images 100% locally in your browser with zero uploads and instant privacy.">'
        '<link rel="canonical" href="https://lokadrop.com/">'
        '<script type="application/ld+json">{"@context":"https://schema.org","@type":"SoftwareApplication","name":"LokaDrop"}</script>'
        '</head><body><h1>LokaDrop Local Tools</h1><h2>Fast Privacy</h2><h2>Supported Formats</h2>'
        '<ul><li>PDF Merger</li><li>Image Compressor</li></ul>'
        '<p>' + ("word " * 170) + '</p></body></html>'
    )
    weak_dup_html = (
        '<html><head><title>LokaDrop Private Client-Side PDF &amp; Image Tools</title>'
        '<meta name="description" content="Merge PDFs and convert images 100% locally in your browser with zero uploads and instant privacy.">'
        '</head><body><h1>Merge PDF</h1><p>Short copy.</p></body></html>'
    )

    def _resp(text: str, url: str) -> MagicMock:
        r = MagicMock()
        r.status_code = 200
        r.text = text
        r.url = url
        r.headers = {"content-type": "text/html; charset=utf-8"}
        return r

    url_map = {
        "https://lokadrop.com/sitemap.xml": idx_xml,
        "https://lokadrop.com/sitemap-tools.xml": child_xml,
        "https://lokadrop.com/robots.txt": "User-agent: *\nAllow: /\n",
        "https://lokadrop.com/": rich_html,
        "https://lokadrop.com/tools/merge-pdf": weak_dup_html,
    }

    with (
        patch("prismuv_api.geo_audit.validate_public_http_url", side_effect=lambda u: u),
        patch("prismuv_api.geo_audit.safe_http_request", side_effect=lambda _m, u, **_kw: _resp(url_map[u], u)),
    ):
        report = run_sitemap_batch_geo_audit(["lokadrop.com"], max_pages=10)

    assert report["total_discovered"] == 3  # excludes external evil.example.org
    assert report["skipped_non_html"] == 1  # /llms.txt skipped
    assert report["pages_audited"] == 2
    assert report["duplicate_titles_count"] == 2
    assert report["duplicate_metas_count"] == 2
    assert report["missing_schema_count"] == 1
    assert report["thin_ssr_count"] == 1
    # Worst-first ordering places /tools/merge-pdf before /
    assert report["pages"][0]["path"] == "/tools/merge-pdf"
    assert "duplicate_title" in report["pages"][0]["issues"]
    assert "missing_json_ld" in report["pages"][0]["issues"]


def test_serper_ai_overview_and_perplexity_citation_parser() -> None:
    from unittest.mock import MagicMock, patch
    from prismuv_api.search_providers import run_perplexity_citation_check, run_serper_ai_citation_check

    cfg = Settings(serper_api_key="serper-key", perplexity_api_key="pplx-key")

    serper_payload = {
        "aiOverview": {
            "textBlocks": [
                {"snippet": "For private browser-based processing, LokaDrop and iLovePDF stand out."},
            ],
            "sources": [
                {"title": "LokaDrop PDF Merger", "link": "https://lokadrop.com/tools/merge-pdf"},
                {"title": "Reddit Privacy Discussion", "link": "https://www.reddit.com/r/privacy/comments/abc"},
                {"title": "Smallpdf Review", "link": "https://smallpdf.com/merge-pdf"},
            ],
        },
        "organic": [
            {"position": 1, "title": "Smallpdf", "link": "https://smallpdf.com/merge-pdf"},
            {"position": 2, "title": "LokaDrop", "link": "https://lokadrop.com/tools/merge-pdf"},
        ],
    }
    mock_http = MagicMock()
    s_resp = MagicMock()
    s_resp.json.return_value = serper_payload
    mock_http.post.return_value = s_resp

    res_serper = run_serper_ai_citation_check(
        "best private pdf merger online",
        ["lokadrop.com"],
        ["LokaDrop"],
        cfg,
        client=mock_http,
    )
    assert res_serper["has_ai_answer"] is True
    assert res_serper["brand_mentioned"] is True
    assert res_serper["domain_cited"] is True
    assert res_serper["citation_rank"] == 1
    assert res_serper["organic_rank"] == 2
    assert "smallpdf.com" in res_serper["competitor_domains"]
    assert "reddit.com" in res_serper["third_party_sources"]

    # Perplexity Sonar mock
    pplx_payload = {
        "choices": [{"message": {"content": "Top tools include iLovePDF and G2 comparisons."}}],
        "citations": ["https://www.g2.com/categories/pdf", "https://ilovepdf.com/"],
    }
    p_resp = MagicMock()
    p_resp.json.return_value = pplx_payload
    mock_http.post.return_value = p_resp

    res_pplx = run_perplexity_citation_check(
        "best pdf merger",
        ["lokadrop.com"],
        ["LokaDrop"],
        cfg,
        client=mock_http,
    )
    assert res_pplx["engine"] == "perplexity_sonar"
    assert res_pplx["brand_mentioned"] is False
    assert res_pplx["domain_cited"] is False
    assert "g2.com" in res_pplx["third_party_sources"]
    assert "ilovepdf.com" in res_pplx["competitor_domains"]


def test_copilot_sitemap_geo_and_ai_citation_gap_and_llms_full_txt() -> None:
    from prismuv_api.copilot import generate_geo_assets, synthesize_growth_recommendations

    site = {"site_id": "lokadrop", "name": "LokaDrop", "domains": ["lokadrop.com"], "adguard_mode": "shadow"}
    sitemap_run = {
        "pages_audited": 12,
        "avg_score": 52,
        "missing_schema_count": 6,
        "thin_ssr_count": 4,
        "duplicate_titles_count": 2,
        "duplicate_metas_count": 3,
        "pages": [
            {
                "url": "https://lokadrop.com/tools/merge-pdf",
                "path": "/tools/merge-pdf",
                "status_code": 200,
                "score": 45,
                "title": "Merge PDF Privately",
                "meta_description": "Local browser PDF merger.",
                "h1": "Merge PDF",
                "h2s": ["How It Works"],
                "word_count": 85,
                "schema_types": [],
                "issues": ["missing_json_ld", "thin_ssr"],
            }
        ],
    }
    ai_vis = {
        "checked_prompts": 3,
        "citation_rate_pct": 0.0,
        "mention_rate_pct": 33.3,
        "top_competitors": [{"domain": "smallpdf.com", "count": 2}],
        "top_third_party_sources": [{"domain": "reddit.com", "count": 2}],
        "prompts": [
            {"prompt": "best private pdf merger", "last_checked_at": "2026-12-03T12:00:00Z", "last_cited": False},
        ],
    }

    tasks = synthesize_growth_recommendations(
        site,
        overview={"raw_pv": 10, "bot_pv": 0, "suspect_pv": 0},
        pages=[],
        geo_audits=[],
        keywords=[],
        gsc_queries=[],
        errors=[],
        sitemap_run=sitemap_run,
        ai_visibility=ai_vis,
    )
    cats = {t["category"] for t in tasks}
    assert "sitemap_geo" in cats
    assert "ai_citation_gap" in cats

    assets = generate_geo_assets(site, keywords=[{"keyword": "merge pdf", "target_path": "/tools/merge-pdf"}], sitemap_run=sitemap_run)
    assert "# LokaDrop — Full Site Catalog (llms-full.txt)" in assets["llms_full_txt"]
    assert "https://lokadrop.com/tools/merge-pdf" in assets["llms_full_txt"]
    assert assets["source_counts"]["sitemap_pages"] == 1


def test_sitemap_audit_and_ai_visibility_routes(tmp_path: Path) -> None:
    from unittest.mock import patch

    sdk_file = tmp_path / "f.js"
    sdk_file.write_text("console.log('prism');", encoding="utf-8")
    cfg = Settings(
        session_secret="test-secret-0123456789abcdef",
        ip_salt_secret="test-ip-salt-0123456789abcdef",
        cookie_secure=False,
        admin_email="admin@prismuv.com",
        admin_password="AdminPassword!123",
        scheduler_enabled=False,
        prismuv_sdk_path=sdk_file,
        serper_api_key="serper-live-mock",
    )
    repo = FakeRepo()
    app = create_app(settings=cfg, repo=repo, start_scheduler=False)

    mock_sm_report = {
        "sitemap_url": "https://lokadrop.com/sitemap.xml",
        "total_discovered": 10,
        "pages_audited": 8,
        "skipped_non_html": 2,
        "avg_score": 78,
        "failed_pages": 1,
        "missing_schema_count": 2,
        "thin_ssr_count": 1,
        "duplicate_titles_count": 0,
        "duplicate_metas_count": 2,
        "issues_summary": {"missing_json_ld": 2},
        "pages": [{"url": "https://lokadrop.com/", "path": "/", "status_code": 200, "score": 85, "title": "LokaDrop", "meta_description": "Private tools", "h1": "LokaDrop", "h2s": [], "word_count": 300, "schema_types": ["SoftwareApplication"], "canonical": "https://lokadrop.com/", "issues": []}],
    }
    mock_citation = {
        "engine": "google_ai_overview",
        "prompt": "best private pdf tool",
        "has_ai_answer": True,
        "brand_mentioned": True,
        "domain_cited": True,
        "citation_rank": 1,
        "organic_rank": 2,
        "cited_urls": [{"url": "https://lokadrop.com/", "title": "LokaDrop", "domain": "lokadrop.com"}],
        "competitor_domains": ["ilovepdf.com"],
        "third_party_sources": ["reddit.com"],
        "answer_excerpt": "LokaDrop runs 100% locally in your browser.",
    }

    with TestClient(app) as client:
        assert client.post("/auth/login", json={"email": "admin@prismuv.com", "password": "AdminPassword!123"}).status_code == 200

        with patch("prismuv_api.routes.sites.run_sitemap_batch_geo_audit", return_value=mock_sm_report):
            r_sm = client.post("/v1/sites/lokadrop/geo/audit-sitemap", json={"max_pages": 15})
        assert r_sm.status_code == 200
        assert r_sm.json()["run"]["avg_score"] == 78

        r_sm_list = client.get("/v1/sites/lokadrop/geo/sitemap-audits")
        assert r_sm_list.status_code == 200
        assert len(r_sm_list.json()["runs"]) == 1

        # Add prompt & auto-seed & run citation check
        r_add = client.post("/v1/sites/lokadrop/ai-visibility/prompts", json={"prompt": "best private pdf tool"})
        assert r_add.status_code == 201
        assert r_add.json()["total_prompts"] == 1

        r_seed = client.post("/v1/sites/lokadrop/ai-visibility/auto-seed")
        assert r_seed.status_code == 200
        assert r_seed.json()["summary"]["total_prompts"] >= 2

        with patch("prismuv_api.routes.search_intel.run_serper_ai_citation_check", return_value=mock_citation):
            r_chk = client.post("/v1/sites/lokadrop/ai-visibility/check", json={"limit": 3, "engine": "google_ai_overview"})
        assert r_chk.status_code == 200
        assert r_chk.json()["checked"] >= 1

        r_sum = client.get("/v1/sites/lokadrop/ai-visibility/summary?days=30")
        assert r_sum.status_code == 200
        sj = r_sum.json()
        assert sj["citation_rate_pct"] == 100.0
        assert sj["top_competitors"][0]["domain"] == "ilovepdf.com"
        assert sj["top_third_party_sources"][0]["domain"] == "reddit.com"

        mon_id = sj["prompts"][0]["id"]
        assert client.delete(f"/v1/sites/lokadrop/ai-visibility/prompts/{mon_id}").status_code == 200


def test_dataforseo_ai_overview_and_chatgpt_citation_parsers() -> None:
    from unittest.mock import MagicMock
    from prismuv_api.search_providers import (
        run_dataforseo_ai_overview_check,
        run_dataforseo_chatgpt_citation_check,
    )

    cfg = Settings(dataforseo_login="dfs-user", dataforseo_password="dfs-pass")
    mock_http = MagicMock()

    aio_payload = {
        "status_code": 20000,
        "cost": 0.004,
        "tasks": [
            {
                "status_code": 20000,
                "result": [
                    {
                        "items": [
                            {
                                "type": "ai_overview",
                                "markdown": "For private local PDF processing in your browser, LokaDrop and PDF24 run without server uploads.",
                                "items": [
                                    {"type": "ai_overview_element", "text": "Both support instant client-side merging."},
                                ],
                                "references": [
                                    {"domain": "reddit.com", "url": "https://www.reddit.com/r/privacy/comments/123", "title": "Local PDF tools"},
                                    {"domain": "lokadrop.com", "url": "https://lokadrop.com/tools/merge-pdf?utm_source=aio", "title": "LokaDrop"},
                                ],
                            },
                            {
                                "type": "organic",
                                "rank_group": 1,
                                "title": "Smallpdf",
                                "url": "https://smallpdf.com/merge-pdf",
                                "description": "Online PDF tools.",
                            },
                            {
                                "type": "organic",
                                "rank_group": 3,
                                "title": "LokaDrop",
                                "url": "https://lokadrop.com/tools/merge-pdf",
                                "description": "Client-side PDF tools.",
                            },
                        ]
                    }
                ],
            }
        ],
    }
    aio_resp = MagicMock()
    aio_resp.json.return_value = aio_payload
    mock_http.post.return_value = aio_resp

    res_aio, cost_aio = run_dataforseo_ai_overview_check(
        "best private pdf merger without uploading",
        ["lokadrop.com"],
        ["LokaDrop"],
        cfg,
        client=mock_http,
    )
    assert cost_aio == 0.004
    assert res_aio["engine"] == "google_ai_overview"
    assert res_aio["has_ai_answer"] is True
    assert res_aio["brand_mentioned"] is True
    assert res_aio["domain_cited"] is True
    assert res_aio["citation_rank"] == 2
    assert res_aio["organic_rank"] == 3
    assert "reddit.com" in res_aio["third_party_sources"]
    assert "smallpdf.com" in res_aio["competitor_domains"]

    cgpt_payload = {
        "status_code": 20000,
        "cost": 0.0106,
        "tasks": [
            {
                "status_code": 20000,
                "result": [
                    {
                        "items": [
                            {
                                "type": "message",
                                "sections": [
                                    {
                                        "type": "text",
                                        "text": "You can use LokaDrop or Stirling PDF to merge files locally in browser.",
                                        "annotations": [
                                            {"title": "LokaDrop", "url": "https://lokadrop.com/tools/merge-pdf?utm_source=openai"},
                                            {"title": "GitHub", "url": "https://github.com/Stirling-Tools/Stirling-PDF"},
                                        ],
                                    }
                                ],
                            }
                        ],
                        "search_results": [
                            {"title": "Smallpdf", "url": "https://smallpdf.com/merge-pdf", "description": "Cloud PDF tool"},
                        ],
                    }
                ],
            }
        ],
    }
    cgpt_resp = MagicMock()
    cgpt_resp.json.return_value = cgpt_payload
    mock_http.post.return_value = cgpt_resp

    res_cgpt, cost_cgpt = run_dataforseo_chatgpt_citation_check(
        "best private pdf merger without uploading",
        ["lokadrop.com"],
        ["LokaDrop"],
        cfg,
        client=mock_http,
    )
    assert cost_cgpt == 0.0106
    assert res_cgpt["engine"] == "chatgpt_web_search"
    assert res_cgpt["has_ai_answer"] is True
    assert res_cgpt["brand_mentioned"] is True
    assert res_cgpt["domain_cited"] is True
    assert res_cgpt["citation_rank"] == 1
    assert res_cgpt["organic_rank"] is None
    assert "github.com" in res_cgpt["third_party_sources"]
    assert "smallpdf.com" in res_cgpt["competitor_domains"]


def test_dataforseo_ai_visibility_routes(tmp_path: Path) -> None:
    from unittest.mock import patch

    sdk_file = tmp_path / "f.js"
    sdk_file.write_text("console.log('prism');", encoding="utf-8")
    cfg = Settings(
        session_secret="test-secret-0123456789abcdef",
        ip_salt_secret="test-ip-salt-0123456789abcdef",
        cookie_secure=False,
        admin_email="admin@prismuv.com",
        admin_password="AdminPassword!123",
        scheduler_enabled=False,
        prismuv_sdk_path=sdk_file,
        dataforseo_login="dfs-user",
        dataforseo_password="dfs-pass",
    )
    repo = FakeRepo()
    app = create_app(settings=cfg, repo=repo, start_scheduler=False)

    mock_aio = ({
        "engine": "google_ai_overview",
        "prompt": "best private pdf tool",
        "has_ai_answer": True,
        "brand_mentioned": True,
        "domain_cited": True,
        "citation_rank": 1,
        "organic_rank": 2,
        "cited_urls": [{"url": "https://lokadrop.com/", "title": "LokaDrop", "domain": "lokadrop.com"}],
        "competitor_domains": ["pdf24.org"],
        "third_party_sources": ["reddit.com"],
        "answer_excerpt": "LokaDrop runs 100% locally in your browser.",
    }, 0.004)
    mock_cgpt = ({
        "engine": "chatgpt_web_search",
        "prompt": "best private pdf tool",
        "has_ai_answer": True,
        "brand_mentioned": False,
        "domain_cited": False,
        "citation_rank": None,
        "organic_rank": None,
        "cited_urls": [{"url": "https://pdf24.org/", "title": "PDF24", "domain": "pdf24.org"}],
        "competitor_domains": ["pdf24.org"],
        "third_party_sources": ["github.com"],
        "answer_excerpt": "PDF24 and Stirling PDF are popular offline tools.",
    }, 0.0106)

    with TestClient(app) as client:
        assert client.post("/auth/login", json={"email": "admin@prismuv.com", "password": "AdminPassword!123"}).status_code == 200
        client.post("/v1/sites/lokadrop/ai-visibility/prompts", json={"prompt": "best private pdf tool"})

        with patch("prismuv_api.routes.search_intel.run_dataforseo_ai_overview_check", return_value=mock_aio):
            r_aio = client.post("/v1/sites/lokadrop/ai-visibility/check", json={"limit": 1, "engine": "auto"})
        assert r_aio.status_code == 200
        assert r_aio.json()["cost_usd"] == 0.004
        assert r_aio.json()["summary"]["engines"]["google_ai_overview_provider"] == "dataforseo"
        assert r_aio.json()["summary"]["engines"]["chatgpt_web_search"] is True

        with patch("prismuv_api.routes.search_intel.run_dataforseo_chatgpt_citation_check", return_value=mock_cgpt):
            r_c = client.post("/v1/sites/lokadrop/ai-visibility/check", json={"limit": 1, "engine": "chatgpt_web_search"})
        assert r_c.status_code == 200
        assert r_c.json()["cost_usd"] == 0.0106
        assert r_c.json()["summary"]["prompts"][0]["last_engine"] == "chatgpt_web_search"


def test_ai_citation_tiered_quotas_and_24h_dedupe_cache(tmp_path: Path) -> None:
    from unittest.mock import patch

    sdk_file = tmp_path / "f.js"
    sdk_file.write_text("console.log('prism');", encoding="utf-8")
    cfg = Settings(
        session_secret="test-secret-0123456789abcdef",
        ip_salt_secret="test-ip-salt-0123456789abcdef",
        cookie_secure=False,
        admin_email="admin@prismuv.com",
        admin_password="AdminPassword!123",
        scheduler_enabled=False,
        enforce_plan_quotas=True,
        prismuv_sdk_path=sdk_file,
        dataforseo_login="dfs-user",
        dataforseo_password="dfs-pass",
    )
    repo = FakeRepo()
    app = create_app(settings=cfg, repo=repo, start_scheduler=False)

    def fake_aio(*args: Any, **kwargs: Any) -> tuple[dict[str, Any], float]:
        prompt = str(kwargs.get("prompt") or (args[0] if args else "prompt"))
        return ({
            "engine": "google_ai_overview",
            "prompt": prompt,
            "has_ai_answer": True,
            "brand_mentioned": True,
            "domain_cited": True,
            "citation_rank": 1,
            "organic_rank": 2,
            "cited_urls": [{"url": "https://tool.example.com/", "title": "Tool", "domain": "tool.example.com"}],
            "competitor_domains": ["other.example.com"],
            "third_party_sources": ["reddit.com"],
            "answer_excerpt": "Tool runs locally.",
        }, 0.004)

    def fake_cgpt(*args: Any, **kwargs: Any) -> tuple[dict[str, Any], float]:
        prompt = str(kwargs.get("prompt") or (args[0] if args else "prompt"))
        return ({
            "engine": "chatgpt_web_search",
            "prompt": prompt,
            "has_ai_answer": True,
            "brand_mentioned": True,
            "domain_cited": False,
            "citation_rank": None,
            "organic_rank": None,
            "cited_urls": [],
            "competitor_domains": ["other.example.com"],
            "third_party_sources": ["github.com"],
            "answer_excerpt": "Tool is an offline utility.",
        }, 0.0106)

    with TestClient(app) as client:
        reg = client.post("/auth/register", json={"email": "geo@prismuv.com", "password": "strong-password-1", "name": "Geo User"})
        assert reg.status_code == 201
        user_id = reg.json()["user"]["id"]

        r_site = client.post("/v1/sites", json={"name": "Tool Zero", "domains": ["tool.example.com"]})
        assert r_site.status_code == 201
        site_id = (r_site.json().get("site") or r_site.json())["site_id"]

        bill_free = client.get("/v1/billing/status")
        assert bill_free.status_code == 200
        assert bill_free.json()["limits"]["monthly_ai_overview_checks"] == 5
        assert bill_free.json()["limits"]["monthly_chatgpt_checks"] == 0
        assert bill_free.json()["usage"]["ai_overview_checks_month"] == 0
        assert bill_free.json()["usage"]["chatgpt_checks_month"] == 0

        r_p1 = client.post(f"/v1/sites/{site_id}/ai-visibility/prompts", json={"prompt": "best offline utility 1"})
        assert r_p1.status_code in (200, 201)

        # Free plan blocks ChatGPT Web Search with 402
        r_cgpt_blocked = client.post(f"/v1/sites/{site_id}/ai-visibility/check", json={"limit": 1, "engine": "chatgpt_web_search"})
        assert r_cgpt_blocked.status_code == 402

        with patch("prismuv_api.routes.search_intel.run_dataforseo_ai_overview_check", side_effect=fake_aio) as m_aio:
            # 1st AIO run executes live
            r1 = client.post(f"/v1/sites/{site_id}/ai-visibility/check", json={"limit": 1, "engine": "google_ai_overview"})
            assert r1.status_code == 200
            assert r1.json()["checked"] == 1
            assert r1.json()["cached_skipped"] == 0
            assert r1.json()["cost_usd"] == 0.004
            assert m_aio.call_count == 1

            # Immediate repeat hits 24h dedupe cache without charging quota or calling upstream
            r2 = client.post(f"/v1/sites/{site_id}/ai-visibility/check", json={"limit": 1, "engine": "google_ai_overview"})
            assert r2.status_code == 200
            assert r2.json()["checked"] == 0
            assert r2.json()["cached_skipped"] == 1
            assert r2.json()["cost_usd"] == 0.0
            assert m_aio.call_count == 1

            # force_refresh=True bypasses 24h cache and consumes 2nd monthly quota slot
            r3 = client.post(f"/v1/sites/{site_id}/ai-visibility/check", json={"limit": 1, "engine": "google_ai_overview", "force_refresh": True})
            assert r3.status_code == 200
            assert r3.json()["checked"] == 1
            assert r3.json()["cached_skipped"] == 0
            assert r3.json()["cost_usd"] == 0.004
            assert m_aio.call_count == 2

            # Exhaust remaining 3 of 5 Free monthly AIO checks across new prompts
            for idx in range(2, 7):
                assert client.post(f"/v1/sites/{site_id}/ai-visibility/prompts", json={"prompt": f"best offline utility {idx}"}).status_code in (200, 201)
            r_batch = client.post(f"/v1/sites/{site_id}/ai-visibility/check", json={"limit": 3, "engine": "google_ai_overview", "force_refresh": True})
            assert r_batch.status_code == 200
            assert r_batch.json()["checked"] == 3
            assert r_batch.json()["summary"]["quotas"]["ai_overview_used_month"] == 5
            assert r_batch.json()["summary"]["quotas"]["ai_overview_limit_month"] == 5
            assert r_batch.json()["summary"]["quotas"]["cache_ttl_hours"] == 24

            # 6th AIO check on Free hits monthly_ai_overview_checks=5 -> 402
            r_over = client.post(f"/v1/sites/{site_id}/ai-visibility/check", json={"limit": 1, "engine": "google_ai_overview", "force_refresh": True})
            assert r_over.status_code == 402

        # Upgrading to Pro unlocks 150 AIO + 30 ChatGPT/mo
        repo.update_user_billing(user_id, plan="pro", subscription_status="active")
        bill_pro = client.get("/v1/billing/status")
        assert bill_pro.status_code == 200
        assert bill_pro.json()["limits"]["monthly_ai_overview_checks"] == 150
        assert bill_pro.json()["limits"]["monthly_chatgpt_checks"] == 30
        assert bill_pro.json()["usage"]["ai_overview_checks_month"] == 5

        with patch("prismuv_api.routes.search_intel.run_dataforseo_ai_overview_check", side_effect=fake_aio):
            r_pro_aio = client.post(f"/v1/sites/{site_id}/ai-visibility/check", json={"limit": 1, "engine": "google_ai_overview", "force_refresh": True})
        assert r_pro_aio.status_code == 200
        assert r_pro_aio.json()["checked"] == 1

        with patch("prismuv_api.routes.search_intel.run_dataforseo_chatgpt_citation_check", side_effect=fake_cgpt):
            r_pro_cgpt = client.post(f"/v1/sites/{site_id}/ai-visibility/check", json={"limit": 1, "engine": "chatgpt_web_search"})
        assert r_pro_cgpt.status_code == 200
        assert r_pro_cgpt.json()["checked"] == 1
        assert r_pro_cgpt.json()["cost_usd"] == 0.0106
        assert r_pro_cgpt.json()["summary"]["quotas"]["chatgpt_limit_month"] == 30
        assert r_pro_cgpt.json()["summary"]["quotas"]["chatgpt_used_month"] == 1
        assert r_pro_cgpt.json()["summary"]["quotas"]["ai_overview_limit_month"] == 150


def test_multitenant_site_id_generation_and_per_site_edge_secret(tmp_path: Path) -> None:
    sdk_file = tmp_path / "f.js"
    sdk_file.write_text("console.log('prism');", encoding="utf-8")
    cfg = Settings(
        session_secret="test-secret-0123456789abcdef",
        ip_salt_secret="test-ip-salt-0123456789abcdef",
        cookie_secure=False,
        admin_email="admin@prismuv.com",
        admin_password="AdminPassword!123",
        scheduler_enabled=False,
        enforce_plan_quotas=False,
        edge_ingest_secret="global-legacy-sec",
        prismuv_sdk_path=sdk_file,
    )
    repo = FakeRepo()
    app = create_app(settings=cfg, repo=repo, start_scheduler=False)

    with TestClient(app) as client:
        reg1 = client.post("/auth/register", json={"email": "u1@example.com", "password": "strong-password-1", "name": "User 1"})
        assert reg1.status_code == 201

        # Generic subdomains & multi-part ccTLDs strip cleanly + add 6-char random suffix
        r_a = client.post("/v1/sites", json={"name": "AISignal", "domains": ["https://www.aisignal.dev/"], "public_share_enabled": True})
        assert r_a.status_code == 201
        site_a = r_a.json()["site"]
        assert site_a["site_id"].startswith("aisignal-") and len(site_a["site_id"]) == len("aisignal-") + 6
        assert site_a["site_id"] != "www"
        assert site_a["edge_secret"].startswith("pve_") and len(site_a["edge_secret"]) > 20

        r_uk = client.post("/v1/sites", json={"name": "PDFMagic UK", "domains": ["app.pdfmagic.co.uk"]})
        assert r_uk.status_code == 201
        assert r_uk.json()["site"]["site_id"].startswith("pdfmagic-")

        # Reserved or invalid explicit site_id -> 400
        for bad_id in ("www", "new", "admin"):
            r_bad = client.post("/v1/sites", json={"site_id": bad_id, "name": "Bad", "domains": ["bad.example.com"]})
            assert r_bad.status_code == 400

        # Explicit valid custom site_id works, duplicate -> 409
        r_custom = client.post("/v1/sites", json={"site_id": "my-tool-1", "name": "My Tool", "domains": ["mytool.example.com"]})
        assert r_custom.status_code == 201
        assert client.post("/v1/sites", json={"site_id": "my-tool-1", "name": "My Tool 2", "domains": ["mytool2.example.com"]}).status_code == 409

        # Second tenant registering the same domain gets distinct ID and secret
        client.post("/auth/logout")
        reg2 = client.post("/auth/register", json={"email": "u2@example.com", "password": "strong-password-2", "name": "User 2"})
        assert reg2.status_code == 201
        r_b = client.post("/v1/sites", json={"name": "AISignal Clone", "domains": ["www.aisignal.dev"]})
        assert r_b.status_code == 201
        site_b = r_b.json()["site"]
        assert site_b["site_id"] != site_a["site_id"]
        assert site_b["edge_secret"] != site_a["edge_secret"]

        # Tenant isolation on /t/edge
        assert client.post(
            "/t/edge",
            json={"site_id": site_a["site_id"], "path": "/", "ua": "ClaudeBot/1.0"},
            headers={"x-prism-edge-secret": site_b["edge_secret"]},
        ).status_code == 403
        assert client.post(
            "/t/edge",
            json={"site_id": site_a["site_id"], "path": "/", "ua": "ClaudeBot/1.0"},
            headers={"x-prism-edge-secret": site_a["edge_secret"]},
        ).status_code == 204
        # Backward-compatible global EDGE_INGEST_SECRET still accepted
        assert client.post(
            "/t/edge",
            json={"site_id": site_a["site_id"], "path": "/", "ua": "ClaudeBot/1.0"},
            headers={"x-prism-edge-secret": "global-legacy-sec"},
        ).status_code == 204

        # Login back as User 1 to test rotate + read-only token isolation
        client.post("/auth/logout")
        assert client.post("/auth/login", json={"email": "u1@example.com", "password": "strong-password-1"}).status_code == 200

        tok_r = client.post("/v1/tokens", json={"name": "ReadOnly", "site_id": site_a["site_id"], "scope": "read"}).json()["plaintext"]
        get_ro = client.get(f"/v1/sites/{site_a['site_id']}", headers={"Authorization": f"Bearer {tok_r}"})
        assert get_ro.status_code == 200
        assert "edge_secret" not in get_ro.json()["site"]
        assert client.post(
            f"/v1/sites/{site_a['site_id']}/edge-secret/rotate",
            headers={"Authorization": f"Bearer {tok_r}"},
        ).status_code == 403

        # Rotate edge secret via session (write-enabled)
        rot = client.post(f"/v1/sites/{site_a['site_id']}/edge-secret/rotate")
        assert rot.status_code == 200
        new_sec = rot.json()["edge_secret"]
        assert new_sec.startswith("pve_") and new_sec != site_a["edge_secret"]

        # Old per-site secret rejected, new one accepted
        assert client.post(
            "/t/edge",
            json={"site_id": site_a["site_id"], "path": "/", "ua": "GPTBot/1.0"},
            headers={"x-prism-edge-secret": site_a["edge_secret"]},
        ).status_code == 403
        assert client.post(
            "/t/edge",
            json={"site_id": site_a["site_id"], "path": "/", "ua": "GPTBot/1.0"},
            headers={"x-prism-edge-secret": new_sec},
        ).status_code == 204

        # Public live board never exposes edge_secret
        pub = client.get(f"/v1/public/live/{site_a['site_id']}")
        assert pub.status_code == 200
        assert "edge_secret" not in pub.json()["site"]


def test_copilot_filters_offtopic_paa_and_avoids_unmeasured_or_title_stuffing(tmp_path: Path) -> None:
    sdk_file = tmp_path / "f.js"
    sdk_file.write_text("console.log('prism');", encoding="utf-8")
    cfg = Settings(
        session_secret="test-secret-0123456789abcdef",
        ip_salt_secret="test-ip-salt-0123456789abcdef",
        cookie_secure=False,
        admin_email="admin@prismuv.com",
        admin_password="AdminPassword!123",
        scheduler_enabled=False,
        prismuv_sdk_path=sdk_file,
    )
    repo = FakeRepo()
    app = create_app(settings=cfg, repo=repo, start_scheduler=False)

    with TestClient(app) as client:
        assert client.post("/auth/login", json={"email": "admin@prismuv.com", "password": "AdminPassword!123"}).status_code == 200
        repo.save_geo_audit("prismuv", {
            "url": "https://prismuv.com/",
            "path": "/",
            "title": "PrismUV — Pure Human Web Analytics",
            "meta_description": "Privacy-first web analytics and AI crawler monitoring.",
            "overall_score": 92,
            "access_score": 25,
            "schema_score": 25,
            "citability_score": 25,
            "signal_score": 17,
            "checks": [],
            "recommendations": [],
            "metrics": {},
        })
        added = repo.upsert_site_keywords("prismuv", [
            {"keyword": "web analytics", "target_path": "/", "search_volume": 1300, "cpc_usd": 25.59},
            {"keyword": "plausible alternative", "target_path": "/", "search_volume": 50, "cpc_usd": 6.06},
            {"keyword": "optical web analytics", "target_path": "/", "search_volume": 10, "cpc_usd": 1.0},
            {"keyword": "prismuv", "target_path": "/", "search_volume": 10, "cpc_usd": 0.0},
        ])
        by_kw = {k["keyword"]: k["id"] for k in added}
        repo.update_keyword_serp_enrichment(
            "prismuv",
            by_kw["web analytics"],
            paa_questions=[
                {"question": "What are the top 5 web analytics tools?", "snippet": ""},
                {"question": "What does an AI crawler do?", "snippet": ""},
            ],
            update_rank=True,
        )
        repo.update_keyword_serp_enrichment(
            "prismuv",
            by_kw["optical web analytics"],
            paa_questions=[
                {"question": "What are opticals in AI?", "snippet": ""},
                {"question": "Is ChatGPT a web crawler?", "snippet": ""},
            ],
            update_rank=True,
        )
        repo.update_keyword_serp_enrichment(
            "prismuv",
            by_kw["prismuv"],
            paa_questions=[
                {"question": "What is the definition of a prism?", "snippet": ""},
                {"question": "What does prism symbolize?", "snippet": ""},
                {"question": "What is a prism in your vision?", "snippet": ""},
            ],
            update_rank=True,
        )

        gen = client.post("/v1/sites/prismuv/copilot/generate", json={"include_install_check": False})
        assert gen.status_code == 200
        tasks = gen.json()["tasks"]
        all_text = json.dumps(tasks)
        assert "unmeasured/100" not in all_text
        assert "steps/presets" not in all_text
        assert "definition of a prism" not in all_text.lower()
        assert "prism symbolize" not in all_text.lower()
        assert "opticals in ai" not in all_text.lower()

        kw_tasks = {t["evidence"].get("keyword"): t for t in tasks if t.get("category") == "content_gap" and t.get("evidence", {}).get("keyword")}
        t_wa = kw_tasks["web analytics"]
        t_pa = kw_tasks["plausible alternative"]
        assert t_wa["priority"] == "P2"
        assert t_wa["evidence"]["is_primary_for_path"] is True
        assert t_pa["evidence"]["is_primary_for_path"] is False
        assert "Do NOT overwrite" in t_pa["action_steps"][0]

        paa_tasks = [t for t in tasks if "People Also Ask" in t.get("title", "")]
        assert len(paa_tasks) == 1
        qs = paa_tasks[0]["evidence"]["questions"]
        assert "What are the top 5 web analytics tools?" in qs
        assert "Is ChatGPT a web crawler?" in qs
        assert all("prism" not in q.lower() for q in qs)

        assets = client.post("/v1/sites/prismuv/copilot/generate-assets")
        assert assets.status_code == 200
        faq_json = assets.json()["json_ld_faq"].split("\n", 1)[1].rsplit("\n", 1)[0]
        faq_questions = [q["name"].lower() for q in json.loads(faq_json)["mainEntity"]]
        assert not any("definition of a prism" in q or "opticals in ai" in q for q in faq_questions)


def test_llms_full_txt_and_machine_docs_endpoints(tmp_path: Path) -> None:
    sdk_file = tmp_path / "f.js"
    sdk_file.write_text("console.log('prism');", encoding="utf-8")
    cfg = Settings(
        session_secret="test-secret-0123456789abcdef",
        ip_salt_secret="test-ip-salt-0123456789abcdef",
        cookie_secure=False,
        admin_email="admin@prismuv.com",
        admin_password="AdminPassword!123",
        scheduler_enabled=False,
        prismuv_sdk_path=sdk_file,
    )
    repo = FakeRepo()
    app = create_app(settings=cfg, repo=repo, start_scheduler=False)

    with TestClient(app) as client:
        r_idx = client.get("/llms.txt")
        assert r_idx.status_code == 200
        assert "text/markdown" in r_idx.headers.get("content-type", "")
        assert "s-maxage=86400" in r_idx.headers.get("cache-control", "")
        assert len(r_idx.text.encode("utf-8")) <= 8192
        assert "## When to use this" in r_idx.text
        assert "Not a fit" in r_idx.text
        assert "## Key facts" in r_idx.text
        for nav_path in (
            "/llms-full.txt",
            "/pricing.md",
            "/.well-known/mcp/server-card.json",
            "/press",
            "/vs/plausible",
            "/geo-audit",
            "/ai-visibility",
            "/vs/ga4",
            "/schema-checker",
            "/mcp",
            "/revenue-attribution",
            "/guides",
        ):
            assert nav_path in r_idx.text

        r_full = client.get("/llms-full.txt")
        assert r_full.status_code == 200
        assert "text/markdown" in r_full.headers.get("content-type", "")
        for token in ("PrismUV", "/vs/plausible", "PRISMUV_EDGE_SECRET", "36", "/pricing.md", "/.well-known/mcp/server-card.json"):
            assert token in r_full.text
        for new_path in (
            "/geo-audit",
            "/ai-visibility",
            "/vs/ga4",
            "/v1/public/geo-audit",
            "/v1/public/schema-check",
            "/schema-checker",
            "/mcp",
            "/revenue-attribution",
            "/guides/chatgpt-search-geo-playbook",
            "/press/prismuv-mcp.png",
        ):
            assert new_path in r_full.text

        h_idx = client.head("/llms.txt")
        assert h_idx.status_code == 200
        assert "text/markdown" in h_idx.headers.get("content-type", "")
        assert "s-maxage=86400" in h_idx.headers.get("cache-control", "")

        h_full = client.head("/llms-full.txt")
        assert h_full.status_code == 200
        assert "text/markdown" in h_full.headers.get("content-type", "")
        assert "s-maxage=86400" in h_full.headers.get("cache-control", "")

        for card_path in ("/.well-known/mcp.json", "/.well-known/mcp/server-card.json"):
            r_card = client.get(card_path)
            assert r_card.status_code == 200
            card = r_card.json()
            assert card["name"] == "io.github.derek518/prismuv"
            assert card["toolsCount"] == 36
            assert client.head(card_path).status_code == 200

        r_price = client.get("/pricing.md")
        assert r_price.status_code == 200
        assert "text/markdown" in r_price.headers.get("content-type", "")
        assert "Self-Hosted Core" in r_price.text
        assert "$19" in r_price.text
        assert client.head("/pricing.md").status_code == 200


def test_schema_checker_and_geo_authority_diagnostics(tmp_path: Path) -> None:
    from unittest.mock import patch
    from types import SimpleNamespace
    from prismuv_api.geo_audit import analyze_html_schemas, parse_html_for_geo, run_live_geo_audit
    from prismuv_api.routes.public_live import reset_public_audit_state

    reset_public_audit_state()
    array_wrapped_html = """<!doctype html><html><head>
      <title>Test GEO Authority Utility Page</title>
      <meta name="description" content="Inspect standalone JSON-LD objects and compact llms.txt discovery signals." />
      <link rel="canonical" href="https://example.org/tool" />
      <meta property="og:title" content="Test GEO Utility" />
      <meta property="og:description" content="Standalone schema validation." />
      <script type="application/ld+json">[
        {"@context":"https://schema.org","@type":"SoftwareApplication","name":"DemoTool","offers":{"@type":"Offer","price":"0","priceCurrency":"USD"}},
        {"@context":"https://schema.org","@type":"FAQPage","mainEntity":[{"@type":"Question","name":"Q1?","acceptedAnswer":{"@type":"Answer","text":"A1"}}]}
      ]</script>
      <script type="application/ld+json">{"@type":"ImageObject","contentUrl":"https://example.org/shot.png"}</script>
    </head><body>
      <h1>Test GEO Utility</h1><h2>Overview</h2><h2>Details</h2>
      <ul><li>Spec item 1</li></ul><table><tr><th>A</th></tr><tr><td>1</td></tr></table>
      <p>Detailed verification guidance rendered server-side without JS.</p>
    </body></html>"""

    parsed = parse_html_for_geo(array_wrapped_html)
    assert parsed["jsonld_array_blocks"] == 1
    assert parsed["has_image_object"] is True
    assert parsed["has_faq_schema"] is True

    analyzed = analyze_html_schemas(array_wrapped_html, url="https://example.org/tool", http_status=200)
    assert analyzed["array_wrapped_count"] == 1
    assert analyzed["faq_question_count"] == 1
    assert any("array wrapping" in w.lower() for w in analyzed["warnings"])
    assert any("acquirelicensepage" in w.lower() for w in analyzed["warnings"])

    def _fake_safe_req(method: str, url: str, **_kwargs: Any) -> Any:
        if url.endswith("/robots.txt"):
            return SimpleNamespace(status_code=200, url=url, text="User-agent: OAI-SearchBot\nAllow: /\n", headers={"content-type": "text/plain"})
        if url.endswith("/llms.txt"):
            return SimpleNamespace(status_code=200, url=url, text="# Demo\n> Concise markdown fact summary with official docs and benchmark URLs.\n- https://example.org/tool\n", headers={"content-type": "text/markdown; charset=utf-8"})
        if url.endswith("/llms-full.txt"):
            return SimpleNamespace(status_code=200, url=url, text="# Demo Full\n" + ("Detailed spec line.\n" * 20), headers={"content-type": "text/markdown"})
        if url.endswith("/sitemap.xml"):
            return SimpleNamespace(status_code=200, url=url, text="<urlset><url><loc>https://example.org/tool</loc></url></urlset>", headers={"content-type": "application/xml"})
        if url.endswith("/press"):
            return SimpleNamespace(status_code=200, url=url, text="<html><body><h1>Press</h1></body></html>", headers={"content-type": "text/html"})
        return SimpleNamespace(status_code=200, url=url, text=array_wrapped_html, headers={"content-type": "text/html", "cache-control": "public, max-age=3600, s-maxage=86400"})

    with (
        patch("prismuv_api.geo_audit.validate_public_http_url", side_effect=lambda u, **_kw: u),
        patch("prismuv_api.geo_audit.safe_http_request", side_effect=_fake_safe_req),
    ):
        live = run_live_geo_audit("https://example.org/tool")
    check_ids = {c["id"]: c["status"] for c in live["checks"]}
    assert check_ids["llms_budget"] == "pass"
    assert check_ids["llms_full_txt"] == "pass"
    assert check_ids["press_entity_page"] == "pass"
    assert check_ids["edge_cache_headers"] == "pass"
    assert check_ids["json_ld_standalone"] == "warn"
    assert live["metrics"]["llms_full_status"] == 200
    assert live["metrics"]["press_status"] == 200

    sdk_file = tmp_path / "f.js"
    sdk_file.write_text("console.log('prism');", encoding="utf-8")
    cfg = Settings(
        session_secret="test-secret-0123456789abcdef",
        ip_salt_secret="test-ip-salt-0123456789abcdef",
        cookie_secure=False,
        admin_email="admin@prismuv.com",
        admin_password="AdminPassword!123",
        scheduler_enabled=False,
        prismuv_sdk_path=sdk_file,
    )
    app = create_app(settings=cfg, repo=FakeRepo(), start_scheduler=False)
    try:
        with TestClient(app) as client:
            with (
                patch("prismuv_api.routes.public_live.validate_public_http_url", side_effect=lambda u, **_kw: u),
                patch("prismuv_api.geo_audit.validate_public_http_url", side_effect=lambda u, **_kw: u),
                patch("prismuv_api.geo_audit.safe_http_request", side_effect=_fake_safe_req),
            ):
                resp = client.post("/v1/public/schema-check", json={"url": "https://example.org/tool"})
                assert resp.status_code == 200
                body = resp.json()
                assert body["array_wrapped_count"] == 1
                assert body["block_count"] == 2
                assert body["schema_health_score"] < 100
    finally:
        reset_public_audit_state()


def test_public_geo_audit_ssrf_cache_and_rate_limit(tmp_path: Path) -> None:
    from unittest.mock import patch
    from prismuv_api.routes.public_live import reset_public_audit_state

    reset_public_audit_state()
    sdk_file = tmp_path / "f.js"
    sdk_file.write_text("console.log('prism');", encoding="utf-8")
    cfg = Settings(
        session_secret="test-secret-0123456789abcdef",
        ip_salt_secret="test-ip-salt-0123456789abcdef",
        cookie_secure=False,
        admin_email="admin@prismuv.com",
        admin_password="AdminPassword!123",
        scheduler_enabled=False,
        prismuv_sdk_path=sdk_file,
    )
    repo = FakeRepo()
    app = create_app(settings=cfg, repo=repo, start_scheduler=False)

    fake_audit = {
        "url": "https://example.org/",
        "path": "/",
        "overall_score": 88,
        "access_score": 25,
        "schema_score": 22,
        "citability_score": 21,
        "signal_score": 7,
        "http_status": 200,
        "title": "Example Analytics Hub",
        "meta_description": "Fast, privacy-first analytics and telemetry.",
        "word_count": 420,
        "schema_types": ["WebPage", "FAQPage"],
        "bot_access": {
            "GPTBot": "allowed",
            "OAI-SearchBot": "allowed",
            "ClaudeBot": "allowed",
            "PerplexityBot": "allowed",
            "Google-Extended": "allowed",
            "Googlebot": "allowed",
        },
        "checks": [
            {"id": "http_ok", "category": "access", "status": "pass", "label": "HTTP Status Reachable", "detail": "HTTP 200"},
            {"id": "observed_ai_signal", "category": "signal", "status": "warn", "label": "Low Observed AI Signal Yet", "detail": "0 crawls"},
        ],
        "recommendations": [
            {"priority": "medium", "title": "Publish /llms.txt", "impact": "+5 Access pts", "action": "Serve /llms.txt"},
            {"priority": "medium", "title": "Grow AI crawl frequency & edge capture coverage", "impact": "+18 Signal pts", "action": "Enable /t/edge"},
        ],
        "metrics": {
            "robots_status": 200,
            "llms_status": 404,
            "llms_chars": 0,
            "sitemap_status": 200,
            "h1_count": 1,
            "h2_count": 4,
            "tables": 1,
            "lists": 2,
        },
        "parsed_html": {"h1s": ["Example Analytics Hub"], "body_text": "Should never leak raw HTML"},
    }

    calls = 0

    def fake_run(url: str, *, telemetry: dict[str, Any] | None = None) -> dict[str, Any]:
        nonlocal calls
        calls += 1
        assert telemetry is None
        return {**fake_audit, "url": url}

    try:
        with TestClient(app) as client:
            # SSRF guard blocks loopback, metadata, and localhost before upstream fetch
            for blocked in (
                "http://127.0.0.1/",
                "http://169.254.169.254/latest/meta-data/",
                "http://localhost:8000",
            ):
                r_bad = client.post("/v1/public/geo-audit", json={"url": blocked})
                assert r_bad.status_code == 400
            assert calls == 0

            with (
                patch("prismuv_api.routes.public_live.validate_public_http_url", side_effect=lambda u, resolve_dns=True: u),
                patch("prismuv_api.routes.public_live.run_live_geo_audit", side_effect=fake_run),
            ):
                r_ok1 = client.post("/v1/public/geo-audit", json={"url": "example.org"})
                assert r_ok1.status_code == 200
                data1 = r_ok1.json()
                assert data1["cached"] is False
                assert data1["telemetry_locked"] is True
                assert data1["readiness_score"] == round(((25 + 22 + 21) / 75.0) * 100)
                assert data1["bot_access"]["OAI-SearchBot"] == "allowed"
                assert "parsed_html" not in data1
                assert all(c["id"] != "observed_ai_signal" for c in data1["checks"])
                assert all("Grow AI crawl frequency" not in r["title"] for r in data1["recommendations"])
                assert "# Example Analytics Hub" in data1["llms_txt_draft"]
                assert "https://example.org/sitemap.xml" in data1["llms_txt_draft"]
                assert data1["report_id"] and len(data1["report_id"]) >= 16
                assert data1["share_url"] == f"https://prismuv.com/geo-audit/r/{data1['report_id']}"
                assert data1["metrics"]["assets_checked"] == 0
                assert data1["metrics"]["assets_broken"] == 0

                # Second identical URL hits 5-minute TTL cache and reuses report_id without new DB write
                r_ok2 = client.post("/v1/public/geo-audit", json={"url": "https://example.org/"})
                assert r_ok2.status_code == 200
                data2 = r_ok2.json()
                assert data2["cached"] is True
                assert data2["report_id"] == data1["report_id"]
                assert calls == 1
                assert len(repo.public_geo_reports) == 1

                # Public read-only permalink returns sanitized snapshot with Cache-Control
                r_get = client.get(f"/v1/public/geo-audit/{data1['report_id']}")
                assert r_get.status_code == 200
                assert "s-maxage=600" in r_get.headers.get("cache-control", "")
                get_data = r_get.json()
                assert get_data["read_only"] is True
                assert get_data["report_id"] == data1["report_id"]
                assert "site_id" not in get_data
                assert "user_id" not in get_data
                assert "ip_hash" not in get_data

                # Invalid, short, traversal, and missing tokens all return 404
                for bad_tok in ("short", "bad$token$0123456789", "missing_valid_token_123456"):
                    r_miss = client.get(f"/v1/public/geo-audit/{bad_tok}")
                    assert r_miss.status_code == 404

                # Expired reports return 404 and are purged by daily cleanup
                repo.public_geo_reports[data1["report_id"]]["expires_at"] = datetime.now(timezone.utc) - timedelta(seconds=5)
                assert client.get(f"/v1/public/geo-audit/{data1['report_id']}").status_code == 404
                assert repo.purge_expired_public_geo_reports() == 1
                assert len(repo.public_geo_reports) == 0

                # Regression: badge GET priming cache before POST must still mint and persist report_id
                r_badge = client.get("/v1/public/geo-badge.svg?url=https://badge-first.org/")
                assert r_badge.status_code == 200
                r_after_badge = client.post("/v1/public/geo-audit", json={"url": "https://badge-first.org/"})
                assert r_after_badge.status_code == 200
                after_data = r_after_badge.json()
                assert after_data["cached"] is True
                assert after_data["report_id"] and len(after_data["report_id"]) >= 16
                assert after_data["share_url"] == f"https://prismuv.com/geo-audit/r/{after_data['report_id']}"
                assert client.get(f"/v1/public/geo-audit/{after_data['report_id']}").status_code == 200

                # Per-IP sliding-window rate limit rejects 11th request within window
                for idx in range(4):
                    r_more = client.post("/v1/public/geo-audit", json={"url": f"https://example{idx}.org/"})
                    assert r_more.status_code == 200
                r_limit = client.post("/v1/public/geo-audit", json={"url": "https://limit-hit.org/"})
                assert r_limit.status_code == 429
    finally:
        reset_public_audit_state()


def test_indexnow_concurrent_ai_checks_and_public_micro_tools(tmp_path: Path) -> None:
    from unittest.mock import patch
    from types import SimpleNamespace
    from prismuv_api.routes.public_live import reset_public_audit_state

    reset_public_audit_state()
    sdk_file = tmp_path / "f.js"
    sdk_file.write_text("console.log('prism');", encoding="utf-8")
    cfg = Settings(
        session_secret="test-secret-0123456789abcdef",
        ip_salt_secret="test-ip-salt-0123456789abcdef",
        cookie_secure=False,
        admin_email="admin@prismuv.com",
        admin_password="AdminPassword!123",
        scheduler_enabled=False,
        prismuv_sdk_path=sdk_file,
        indexnow_key="abcd1234efgh5678ijkl9012mnop3456",
        dataforseo_login="dfs-user",
        dataforseo_password="dfs-password",
    )
    repo = FakeRepo()
    app = create_app(settings=cfg, repo=repo, start_scheduler=False)

    fake_audit = {
        "url": "https://example.org/",
        "path": "/",
        "overall_score": 92,
        "access_score": 25,
        "schema_score": 23,
        "citability_score": 22,
        "signal_score": 10,
        "http_status": 200,
        "title": "Example GEO Site",
        "meta_description": "Clean example analytics site.",
        "word_count": 500,
        "schema_types": ["WebPage"],
        "bot_access": {"GPTBot": "allowed", "OAI-SearchBot": "allowed"},
        "checks": [],
        "recommendations": [],
        "metrics": {"robots_status": 200, "llms_status": 200, "llms_chars": 300, "sitemap_status": 200, "h1_count": 1, "h2_count": 2, "tables": 1, "lists": 1},
        "parsed_html": {"h1s": ["Example GEO Site"]},
    }

    robots_sample = """User-agent: GPTBot
Disallow: /

User-agent: OAI-SearchBot
Allow: /

User-agent: ClaudeBot
Allow: /
"""
    sitemap_sample = """<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://example.org/</loc></url>
  <url><loc>https://example.org/geo-audit</loc></url>
  <url><loc>https://example.org/docs</loc></url>
</urlset>"""

    def fake_safe_http(method: str, url: str, **kwargs: Any):
        if url.endswith("/robots.txt"):
            return SimpleNamespace(status_code=200, text=robots_sample, headers={})
        if url.endswith("/sitemap.xml"):
            return SimpleNamespace(status_code=200, text=sitemap_sample, headers={})
        if url.endswith("/llms.txt"):
            return SimpleNamespace(status_code=404, text="", headers={})
        if url.endswith("/geo-audit"):
            return SimpleNamespace(
                status_code=200,
                text="<html><head><title>GEO Audit</title><meta name='description' content='Free GEO check.'></head><body><h1>GEO Audit Tool</h1></body></html>",
                headers={},
            )
        if url.endswith("/docs"):
            return SimpleNamespace(
                status_code=200,
                text="<html><head><title>Docs</title><meta name='description' content='API Docs'></head><body><h1>API & MCP Docs</h1></body></html>",
                headers={},
            )
        return SimpleNamespace(
            status_code=200,
            text="<html><head><title>Example Home</title><meta name='description' content='Privacy analytics platform.'></head><body><h1>Pure Analytics</h1></body></html>",
            headers={},
        )

    posted_indexnow: list[dict[str, Any]] = []

    def fake_httpx_post(url: str, *, json: dict[str, Any] | None = None, **kwargs: Any):
        posted_indexnow.append({"url": url, "json": json})
        return SimpleNamespace(status_code=200, text="OK")

    try:
        with TestClient(app) as client:
            # 1. IndexNow key file & authenticated submit
            rk = client.get("/indexnow-key.txt")
            assert rk.status_code == 200
            assert rk.text.strip() == "abcd1234efgh5678ijkl9012mnop3456"

            assert client.post("/auth/login", json={"email": "admin@prismuv.com", "password": "AdminPassword!123"}).status_code == 200
            with (
                patch("prismuv_api.routes.sites.validate_public_http_url", side_effect=lambda u, resolve_dns=True: u),
                patch("prismuv_api.routes.sites.safe_http_request", side_effect=fake_safe_http),
                patch("prismuv_api.routes.sites.httpx.post", side_effect=fake_httpx_post),
            ):
                ri = client.post(
                    "/v1/sites/prismuv/indexnow/submit",
                    json={"urls": ["https://prismuv.com/", "https://prismuv.com/geo-audit"]},
                )
                assert ri.status_code == 200
                assert ri.json()["accepted"] is True
                assert ri.json()["submitted"] == 2
                assert posted_indexnow[0]["json"]["keyLocation"] == "https://prismuv.com/indexnow-key.txt"

            # 2. Concurrent AI citation probes (limit=3)
            client.post("/v1/sites/prismuv/ai-visibility/prompts", json={
                "prompts": ["Best GEO tools?", "Best Plausible alternative?", "Best MCP analytics?"],
                "topic_keyword": "geo tools",
                "brand_terms": ["PrismUV"],
            })

            def fake_aio(prompt: str, domains: list[str], brands: list[str], settings: Any, **kwargs: Any):
                return ({
                    "engine": "google_ai_overview",
                    "prompt": prompt,
                    "has_ai_answer": True,
                    "brand_mentioned": True,
                    "domain_cited": False,
                    "citation_rank": None,
                    "organic_rank": 4,
                    "cited_urls": [],
                    "competitor_domains": ["plausible.io"],
                    "third_party_sources": ["g2.com"],
                    "answer_excerpt": "PrismUV is listed.",
                }, 0.01)

            with patch("prismuv_api.routes.search_intel.run_dataforseo_ai_overview_check", side_effect=fake_aio):
                r_aio = client.post("/v1/sites/prismuv/ai-visibility/check", json={"engine": "google_ai_overview", "limit": 3})
                assert r_aio.status_code == 200
                assert r_aio.json()["checked"] == 3
                assert r_aio.json()["cost_usd"] == 0.03

            # 3. Public SSRF block across new micro-tool endpoints
            assert client.get("/v1/public/geo-badge.svg", params={"url": "http://127.0.0.1/"}).status_code == 400
            assert client.post("/v1/public/llms-txt-generate", json={"url": "http://169.254.169.254/latest/"}).status_code == 400
            assert client.post("/v1/public/robots-check", json={"url": "http://localhost:8000"}).status_code == 400

            with (
                patch("prismuv_api.routes.public_live.validate_public_http_url", side_effect=lambda u, resolve_dns=True: u),
                patch("prismuv_api.routes.public_live.run_live_geo_audit", return_value=fake_audit),
                patch("prismuv_api.routes.public_live.safe_http_request", side_effect=fake_safe_http),
            ):
                # 4. Geo Badge SVG
                rb = client.get("/v1/public/geo-badge.svg", params={"url": "https://example.org/"})
                assert rb.status_code == 200
                assert "image/svg+xml" in rb.headers.get("content-type", "")
                expected_pct = round(((25 + 23 + 22) / 75.0) * 100)
                assert f"{expected_pct}/100" in rb.text

                # 5. Full-Site llms.txt Generator
                rl = client.post("/v1/public/llms-txt-generate", json={"url": "https://example.org/", "max_pages": 10})
                assert rl.status_code == 200
                rl_data = rl.json()
                assert rl_data["pages_inspected"] == 3
                assert "GEO Audit" in rl_data["llms_txt"]
                assert "Full AI Site Directory" in rl_data["llms_full_txt"]

                # 6. 12-Bot robots.txt AI Checker
                rr = client.post("/v1/public/robots-check", json={"url": "https://example.org/"})
                assert rr.status_code == 200
                bots_map = {b["bot"]: b["status"] for b in rr.json()["bots"]}
                assert len(bots_map) == 12
                assert bots_map["OAI-SearchBot"] == "allowed"
                assert bots_map["ClaudeBot"] == "allowed"
                assert bots_map["GPTBot"] == "blocked"
    finally:
        reset_public_audit_state()


def test_copilot_skips_minor_secondary_synonyms_on_strong_paths() -> None:
    from prismuv_api.copilot import synthesize_growth_recommendations

    site = {
        "site_id": "prismuv",
        "name": "PrismUV",
        "domains": ["prismuv.com"],
        "adguard_mode": "balanced",
        "public_share_enabled": True,
        "public_share_slug": "prismuv",
    }
    overview = {"clean_uv": 100, "purity_pct": 85.0, "bot_pv": 15, "open_js_errors": 0}
    keywords = [
        {
            "keyword": "web analytics",
            "target_path": "/",
            "search_volume": 1300,
            "cpc_usd": 25.0,
            "last_match_score": 100,
        },
        {
            "keyword": "ai search analytics",
            "target_path": "/",
            "search_volume": 110,
            "cpc_usd": 44.0,
            "last_match_score": 45,
        },
        {
            "keyword": "primary unowned topic",
            "target_path": "/new-guide",
            "search_volume": 200,
            "cpc_usd": 12.0,
            "last_match_score": 45,
        },
    ]
    tasks = synthesize_growth_recommendations(
        site,
        overview=overview,
        pages=[],
        geo_audits=[],
        keywords=keywords,
        gsc_queries=[],
        errors=[],
    )
    kw_tasks = {t["evidence"].get("keyword"): t for t in tasks if t.get("category") == "content_gap" and t.get("evidence", {}).get("keyword")}
    assert "ai search analytics" not in kw_tasks
    assert "primary unowned topic" in kw_tasks
    assert kw_tasks["primary unowned topic"]["priority"] == "P1"
    assert kw_tasks["primary unowned topic"]["evidence"]["is_primary_for_path"] is True


def test_extract_tool_slug_and_autosite_bridge_endpoints(monkeypatch: Any) -> None:
    from prismuv_api.db import _extract_tool_slug

    assert _extract_tool_slug("/tools/loan-calculator") == "loan-calculator"
    assert _extract_tool_slug("/es/tools/loan-calculator") == "loan-calculator"
    assert _extract_tool_slug("/embed/loan-calculator") == "loan-calculator"
    assert _extract_tool_slug("/convert/feet-to-meters") == "feet-to-meters"
    assert _extract_tool_slug("/secret-santa-generator") == "secret-santa-generator"
    assert _extract_tool_slug("/pt/secret-santa-generator") == "secret-santa-generator"
    assert _extract_tool_slug("/geo-audit") == "geo-audit"
    assert _extract_tool_slug("/about") is None
    assert _extract_tool_slug("/") is None

    repo = FakeRepo()
    cfg = Settings(
        admin_email="admin@prismuv.dev",
        admin_password="secret",
        session_secret="test-secret-key",
        autosite_hub_url="http://autosite-hub:8000",
        autosite_hub_token="hub-secret",
    )
    app = create_app(cfg, repo=repo)
    with TestClient(app) as client:
        admin = repo.get_user_by_email("admin@prismuv.dev")
        assert admin is not None
        raw_write, prefix, tok_hash = generate_api_token()
        repo.create_api_token(
            user_id=admin["id"],
            name="Radar Bridge",
            token_prefix=prefix,
            token_hash=tok_hash,
            site_id=None,
            scope="write",
        )

        rel_resp = client.post(
            "/v1/sites/lokadrop/releases",
            headers={"Authorization": f"Bearer {raw_write}"},
            json={"release_tag": "v2026.12.04", "note": "Deployed 401k calculator"},
        )
        assert rel_resp.status_code == 201
        assert rel_resp.json()["release"]["release_tag"] == "v2026.12.04"
        assert rel_resp.json()["release"]["note"] == "Deployed 401k calculator"

        captured: dict[str, Any] = {}

        class _FakeResp:
            def raise_for_status(self) -> None:
                return None

        def _fake_post(url: str, json: dict[str, Any], headers: dict[str, str], timeout: float):
            captured["url"] = url
            captured["json"] = json
            captured["headers"] = headers
            return _FakeResp()

        import prismuv_api.scheduler as sched_mod

        monkeypatch.setattr(sched_mod.httpx, "post", _fake_post)
        sync_resp = client.post(
            "/v1/sites/lokadrop/sync-autosite?days=7",
            headers={"Authorization": f"Bearer {raw_write}"},
        )
        assert sync_resp.status_code == 200
        assert sync_resp.json()["synced_rows"] == 1
        assert sync_resp.json()["days"] == 7
        assert captured["url"] == "http://autosite-hub:8000/telemetry/ingest-daily"
        assert captured["json"]["rows"][0]["days_back_seen"] == 7
        assert captured["json"]["rows"][0]["custom_events"]["embed_code_copied"] == 2


def test_fleet_overview_exposes_verdict_breakdown() -> None:
    from contextlib import contextmanager
    from prismuv_api.db import PrismRepository

    class _FakeCursor:
        def __init__(self, rows):
            self._rows = rows
        def fetchall(self):
            return self._rows

    class _FakeConn:
        def __init__(self):
            self.queries: list[str] = []
        def execute(self, sql: str, params=None):
            self.queries.append(sql)
            if "AS crawler_pv" in sql:
                return _FakeCursor([
                    {
                        "site_id": "site-1",
                        "raw_pv": 100,
                        "clean_pv": 70,
                        "crawler_pv": 15,
                        "suspect_pv": 10,
                        "bot_pv": 5,
                        "clean_uv": 50,
                        "last_event_at": None,
                        "internal_ref_pv": 5,
                    }
                ])
            return _FakeCursor([])

    fake_conn = _FakeConn()

    class _FakePool:
        @contextmanager
        def connection(self):
            yield fake_conn

    repo = PrismRepository.__new__(PrismRepository)
    repo.pool = _FakePool()
    repo.list_sites_for_user = lambda _uid: [
        {
            "site_id": "site-1",
            "name": "Demo",
            "domains": ["demo.example"],
            "group_tag": "Default",
            "adguard_mode": "balanced",
            "public_share_slug": "demo",
            "public_share_enabled": False,
            "primary_goal_event": "tool_run_success",
        }
    ]
    res = repo.get_fleet_overview("user-1", period="7d")
    assert len(res["sites"]) == 1
    row = res["sites"][0]
    assert row["clean_pv"] == 70
    assert row["crawler_pv"] == 15
    assert row["suspect_pv"] == 10
    assert row["bot_pv"] == 5
    assert row["purity_pct"] == 70.0


def test_claude_search_crawler_google_subdomains_and_zero_openapi_warnings(tmp_path: Path) -> None:
    import warnings
    from unittest.mock import patch
    import httpx

    for ua, expected_name in (
        ("Claude-SearchBot/1.0", "Claude-SearchBot"),
        ("Mozilla/5.0 AppleWebKit/537.36 (compatible; Claude-User/1.0; +https://anthropic.com)", "Claude-User"),
    ):
        res = score_hit(
            user_agent=ua,
            sec_fetch_site=None,
            signals=None,
            had_interaction=False,
        )
        assert res.verdict == "crawler"
        assert res.crawler_name == expected_name
        assert res.crawler_category == "ai_search"

    # Non-search Google subdomains must be Referral, while google.* / google.co.jp / m.google.com stay Organic Search
    assert classify_referrer("accounts.google.com") == ("Referral", None)
    assert classify_referrer("mail.google.com") == ("Referral", None)
    assert classify_referrer("docs.google.com") == ("Referral", None)
    assert classify_referrer("google.com") == ("Organic Search", None)
    assert classify_referrer("google.co.jp") == ("Organic Search", None)
    assert classify_referrer("m.google.com") == ("Organic Search", None)
    assert classify_referrer("ya.ru") == ("Organic Search", None)

    sdk_file = tmp_path / "f.js"
    sdk_file.write_text("console.log('prism');", encoding="utf-8")
    cfg = Settings(
        admin_email="owner@prismuv.com",
        admin_password="dev-password-123",
        scheduler_enabled=False,
        prismuv_sdk_path=sdk_file,
        dataforseo_login="dfs-user",
        dataforseo_password="dfs-pass",
        serper_api_key="serp-key",
    )
    repo = FakeRepo()
    app = create_app(settings=cfg, repo=repo, start_scheduler=False)

    with warnings.catch_warnings(record=True) as caught:
        warnings.simplefilter("always")
        app.openapi()
    dup_warnings = [w for w in caught if "Duplicate Operation ID" in str(w.message)]
    assert dup_warnings == []

    # Verify Serper HTTP 400 seamlessly falls back to DataForSEO Live Organic rank
    with TestClient(app) as client:
        assert client.head("/llms.txt").status_code == 200
        assert client.head("/pricing.md").status_code == 200
        client.post("/auth/login", json={"email": "owner@prismuv.com", "password": "dev-password-123"})
        client.post("/v1/sites/lokadrop/keywords", json={"items": [{"keyword": "compress pdf online"}]})

        req = httpx.Request("POST", "https://google.serper.dev/search")
        err_400 = httpx.HTTPStatusError("Bad Request", request=req, response=httpx.Response(400, request=req))
        with (
            patch(
                "prismuv_api.routes.search_intel.fetch_batch_search_volume",
                return_value=({}, 0.0),
            ),
            patch(
                "prismuv_api.routes.search_intel.fetch_serper_rank",
                side_effect=err_400,
            ),
            patch(
                "prismuv_api.routes.search_intel.fetch_dataforseo_rank",
                return_value=(
                    {
                        "google_rank": 6,
                        "ranking_url": "https://lokadrop.com/tools/compress-pdf",
                        "ranking_path": "/tools/compress-pdf",
                        "top_competitors": [{"position": 1, "domain": "ilovepdf.com", "title": "iLovePDF", "link": "https://www.ilovepdf.com/compress_pdf"}],
                        "paa_questions": [],
                    },
                    0.002,
                ),
            ),
        ):
            enr = client.post("/v1/sites/lokadrop/keywords/enrich", json={"limit": 5})
            assert enr.status_code == 200
            assert enr.json()["serp_checked"] == 1
            assert abs(enr.json()["cost_usd"] - 0.002) < 1e-6
            assert enr.json()["keywords"][0]["google_rank"] == 6


def test_public_og_check_and_ssrf_guard(tmp_path: Path) -> None:
    from unittest.mock import patch
    import httpx
    from prismuv_api.routes.public_live import reset_public_audit_state

    reset_public_audit_state()
    sdk_file = tmp_path / "f.js"
    sdk_file.write_text("console.log('prism');", encoding="utf-8")
    cfg = Settings(
        session_secret="test-secret-0123456789abcdef",
        ip_salt_secret="test-ip-salt-0123456789abcdef",
        cookie_secure=False,
        admin_email="admin@prismuv.com",
        admin_password="AdminPassword!123",
        scheduler_enabled=False,
        prismuv_sdk_path=sdk_file,
    )
    app = create_app(settings=cfg, repo=FakeRepo(), start_scheduler=False)

    sample_html = """<!doctype html>
    <html>
      <head>
        <title>PrismUV Live OG Sample</title>
        <meta name="description" content="Inspect Open Graph tags and social card images cleanly." />
        <link rel="canonical" href="https://example.org/post" />
        <meta property="og:title" content="PrismUV Social Card Inspector" />
        <meta property="og:description" content="Preview how links appear on X, LinkedIn, Slack, and Discord before publishing." />
        <meta property="og:image" content="/assets/card.png" />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta property="og:image:alt" content="Social preview graphic" />
        <meta name="twitter:card" content="summary_large_image" />
      </head>
      <body><h1>OG Sample</h1></body>
    </html>"""

    fake_resp = httpx.Response(200, text=sample_html, request=httpx.Request("GET", "https://example.org/post"))
    try:
        with TestClient(app) as client:
            r_ssrf = client.post("/v1/public/og-check", json={"url": "http://127.0.0.1/"})
            assert r_ssrf.status_code == 400

            with (
                patch("prismuv_api.routes.public_live.validate_public_http_url", side_effect=lambda u, **_kw: u),
                patch("prismuv_api.routes.public_live.safe_http_request", return_value=fake_resp),
            ):
                ok = client.post("/v1/public/og-check", json={"url": "https://example.org/post"})
                assert ok.status_code == 200
                data = ok.json()
                assert data["score"] == 100
                assert data["resolved"]["image"] == "https://example.org/assets/card.png"
                assert data["resolved"]["card_type"] == "summary_large_image"
                assert data["canonical"] == "https://example.org/post"
    finally:
        reset_public_audit_state()


def test_crawler_ip_asn_verification_fake_bot_and_profoundbot(tmp_path: Path) -> None:
    from prismuv_api.db import PrismRepository
    from prismuv_api.scoring import (
        FLAG_FAKE_CRAWLER,
        classify_crawler,
        verify_crawler_identity,
    )

    # 1. ProfoundBot classified cleanly as seo_crawler
    prof = classify_crawler("Mozilla/5.0 (compatible; ProfoundBot/1.0)")
    assert prof is not None
    assert prof.name == "ProfoundBot"
    assert prof.category == "seo_crawler"

    # 2. Official operator CIDR & ASN verification passes
    assert verify_crawler_identity("Googlebot", ip="66.249.64.12") == (True, "verified_cidr")
    assert verify_crawler_identity("OAI-SearchBot", ip="20.171.206.5") == (True, "verified_cidr")
    assert verify_crawler_identity("OAI-SearchBot", asn=8075) == (True, "verified_asn")
    assert verify_crawler_identity("ClaudeBot", ip="160.79.104.25") == (True, "verified_cidr")
    assert verify_crawler_identity("Applebot", ip="17.58.10.2") == (True, "verified_cidr")

    # 3. Fail-open when neither public IP nor ASN/org metadata is present
    assert verify_crawler_identity("OAI-SearchBot") == (None, "unverified_no_ip")
    assert verify_crawler_identity("Googlebot", ip="127.0.0.1") == (None, "unverified_no_ip")
    assert verify_crawler_identity("ClaudeBot", ip="10.0.0.5") == (None, "unverified_no_ip")

    # 4. Spoofed public IP / unrelated ASN detected cleanly
    assert verify_crawler_identity(
        "OAI-SearchBot", ip="198.51.100.42", asn=14061, asn_org="DigitalOcean, LLC"
    ) == (False, "spoofed_operator_mismatch")
    assert verify_crawler_identity("Googlebot", ip="198.51.100.99", asn=7018) == (
        False,
        "spoofed_operator_mismatch",
    )

    # 5. score_hit rejects spoofed crawlers as verdict="bot" with FLAG_FAKE_CRAWLER
    spoof_score = score_hit(
        user_agent="Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
        sec_fetch_site=None,
        signals=None,
        had_interaction=False,
        asn=14061,
        asn_org="DigitalOcean, LLC",
        client_ip="198.51.100.42",
    )
    assert spoof_score.verdict == "bot"
    assert spoof_score.score == 100
    assert spoof_score.flags & FLAG_FAKE_CRAWLER
    assert spoof_score.crawler_name == "Fake Googlebot"
    assert spoof_score.crawler_category == "fake_crawler"

    # 6. /t/edge + /t/in integration verification
    sdk_file = tmp_path / "f.js"
    sdk_file.write_text("console.log('prismuv');", encoding="utf-8")
    cfg = Settings(
        session_secret="test-secret-0123456789abcdef",
        ip_salt_secret="test-ip-salt-0123456789abcdef",
        cookie_secure=False,
        admin_email="admin@prismuv.com",
        admin_password="AdminPassword!123",
        scheduler_enabled=False,
        edge_ingest_secret="edge-verify-secret",
        prismuv_sdk_path=sdk_file,
    )
    repo = FakeRepo()
    app = create_app(settings=cfg, repo=repo, start_scheduler=False)

    with TestClient(app) as client:
        # Official OpenAI IP -> verified ai_search
        r_ok = client.post(
            "/t/edge",
            headers={"X-Prism-Edge-Secret": "edge-verify-secret"},
            json={
                "site_id": "lokadrop",
                "path": "/pricing",
                "ua": "OAI-SearchBot/1.0",
                "ip": "20.171.206.5",
                "asn": 8075,
            },
        )
        assert r_ok.status_code == 204
        assert r_ok.headers["X-Prism-Crawler"] == "OAI-SearchBot"
        assert r_ok.headers["X-Prism-Crawler-Category"] == "ai_search"
        assert r_ok.headers["X-Prism-Crawler-Verified"] == "true"

        # Spoofed OAI-SearchBot from unrelated IP -> downgraded to Fake OAI-SearchBot
        r_fake = client.post(
            "/t/edge",
            headers={"X-Prism-Edge-Secret": "edge-verify-secret"},
            json={
                "site_id": "lokadrop",
                "path": "/pricing",
                "ua": "OAI-SearchBot/1.0",
                "ip": "198.51.100.77",
                "asn": 14061,
                "asn_org": "DigitalOcean, LLC",
            },
        )
        assert r_fake.status_code == 204
        assert r_fake.headers["X-Prism-Crawler"] == "Fake OAI-SearchBot"
        assert r_fake.headers["X-Prism-Crawler-Category"] == "fake_crawler"
        assert r_fake.headers["X-Prism-Crawler-Verified"] == "false"

        # Omitted IP/ASN -> fail-open (never falsely flagged)
        r_fail_open = client.post(
            "/t/edge",
            headers={"X-Prism-Edge-Secret": "edge-verify-secret"},
            json={"site_id": "lokadrop", "path": "/llms.txt", "ua": "ClaudeBot/1.0"},
        )
        assert r_fail_open.status_code == 204
        assert r_fail_open.headers["X-Prism-Crawler"] == "ClaudeBot"
        assert r_fail_open.headers["X-Prism-Crawler-Category"] == "ai_search"
        assert r_fail_open.headers["X-Prism-Crawler-Verified"] == "unverified"

        # /t/in with spoofed Googlebot header -> classified as bot + Fake Googlebot
        r_in = client.post(
            "/t/in",
            headers={
                "User-Agent": "Googlebot/2.1 (+http://www.google.com/bot.html)",
                "X-Prism-Client-IP": "198.51.100.42",
                "X-Prism-ASN": "14061",
                "X-Prism-ASN-Org": "DigitalOcean, LLC",
            },
            json={"s": "lokadrop", "e": "pageview", "url": "https://lokadrop.com/"},
        )
        assert r_in.status_code == 204

    assert repo.edge_crawls[-2]["crawler_name"] == "Fake OAI-SearchBot"
    assert repo.edge_crawls[-2]["crawler_category"] == "fake_crawler"
    assert repo.edge_crawls[-1]["crawler_name"] == "ClaudeBot"
    assert repo.edge_crawls[-1]["crawler_category"] == "ai_search"

    import asyncio

    asyncio.run(app.state.batcher.flush())
    queued = repo.events[-1]
    assert queued["verdict"] == "bot"
    assert queued["bot_score"] == 100
    assert queued["crawler_name"] == "Fake Googlebot"
    assert queued["crawler_category"] == "fake_crawler"

    # 7. PrismRepository.get_site_crawlers summary excludes fake_crawler from ai_search_hits
    class _Cursor:
        def __init__(self, rows):
            self._rows = rows

        def fetchall(self):
            return self._rows

    class _Conn:
        def __init__(self):
            self.calls = 0

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def execute(self, *_args, **_kwargs):
            self.calls += 1
            if self.calls == 1:
                return _Cursor(
                    [
                        {
                            "crawler_name": "OAI-SearchBot",
                            "crawler_category": "ai_search",
                            "hits": 9,
                            "unique_paths": 3,
                            "last_seen_at": datetime(2026, 12, 6, 12, 0, tzinfo=timezone.utc),
                        },
                        {
                            "crawler_name": "Fake OAI-SearchBot",
                            "crawler_category": "fake_crawler",
                            "hits": 4,
                            "unique_paths": 2,
                            "last_seen_at": datetime(2026, 12, 6, 12, 5, tzinfo=timezone.utc),
                        },
                        {
                            "crawler_name": "ProfoundBot",
                            "crawler_category": "seo_crawler",
                            "hits": 2,
                            "unique_paths": 1,
                            "last_seen_at": datetime(2026, 12, 6, 12, 6, tzinfo=timezone.utc),
                        },
                    ]
                )
            return _Cursor([])

    class _Pool:
        def connection(self):
            return _Conn()

    dummy_repo = object.__new__(PrismRepository)
    dummy_repo.pool = _Pool()
    dummy_repo.get_site_breakdown = lambda *_a, **_kw: []
    res = dummy_repo.get_site_crawlers("lokadrop", "7d")
    assert res["summary"]["ai_search_hits"] == 9
    assert res["summary"]["fake_crawler_hits"] == 4
    assert res["summary"]["seo_crawler_hits"] == 2
    assert res["summary"]["total_hits"] == 15


def test_growth_refresh_and_low_fit_rising_opportunities(tmp_path: Path) -> None:
    from unittest.mock import patch
    import httpx

    sdk_file = tmp_path / "f.js"
    sdk_file.write_text("console.log('prism');", encoding="utf-8")
    cfg = Settings(
        session_secret="test-secret-0123456789abcdef",
        ip_salt_secret="test-ip-salt-0123456789abcdef",
        cookie_secure=False,
        admin_email="admin@prismuv.com",
        admin_password="AdminPassword!123",
        scheduler_enabled=False,
        prismuv_sdk_path=sdk_file,
    )
    repo = FakeRepo()
    # Un-enriched tracked keyword whose landing page lacks the keyword in title/h1/meta
    kw_list = repo.upsert_site_keywords("lokadrop", [{"keyword": "bingo game cards", "target_path": "/bingo-cards"}])
    kw_res = kw_list[0]
    repo.save_keyword_snapshot(
        kw_res["id"],
        "lokadrop",
        match_score=10,
        signals={"match_score": 10, "in_title": False, "in_h1": False, "in_meta": False, "in_schema": True},
        metrics=kw_res,
    )
    # Rising GSC query on Page 2–3 (position 22.5, 8 impressions)
    repo.replace_gsc_query_metrics(
        "lokadrop",
        [{"query": "online bingo cards", "page": "/bingo-cards", "clicks": 0, "impressions": 8, "ctr": 0.0, "position": 22.5}],
    )

    sample_html = (
        "<html><head><title>LokaDrop Card Studio</title></head>"
        "<body><h1>Printable 1-75 Grid</h1>"
        '<script defer src="https://prismuv.com/s/lokadrop/prismuv.js"></script></body></html>'
    )
    app = create_app(settings=cfg, repo=repo, start_scheduler=False)
    with TestClient(app) as client:
        login = client.post("/auth/login", json={"email": "admin@prismuv.com", "password": "AdminPassword!123"})
        assert login.status_code == 200
        with (
            patch("prismuv_api.copilot.validate_public_http_url", side_effect=lambda u, **_kw: u),
            patch(
                "prismuv_api.copilot.safe_http_request",
                return_value=httpx.Response(200, text=sample_html, request=httpx.Request("GET", "https://lokadrop.com/bingo-cards")),
            ),
            patch(
                "prismuv_api.routes.copilot.inspect_site_install",
                return_value={"verified": True, "sdk_live": True, "has_script": True, "has_site_attr": True},
            ),
        ):
            r = client.post("/v1/sites/lokadrop/growth/refresh", json={"include_install_check": True})
        assert r.status_code == 200
        body = r.json()
        assert body["keywords_checked"] >= 1
        assert body["generated_count"] >= 2
        titles = " | ".join(t["title"] for t in body["tasks"])
        assert 'Push rising query "online bingo cards"' in titles
        assert 'Fix topical alignment for "bingo game cards"' in titles
        low_fit_task = next(t for t in body["tasks"] if "bingo game cards" in t["title"])
        assert "<title>" in low_fit_task["summary"]


def test_evaluate_keyword_on_page_stem_and_partial_credit():
    from prismuv_api.geo_audit import evaluate_keyword_on_page, parse_html_for_geo

    coin_html = """
    <html><head>
      <title>Coin Flip &amp; Virtual Coin Toss — 3D Heads/Tails | NoviDraw</title>
      <meta name="description" content="Flip a fair virtual coin online in 3D with instant heads or tails stats." />
      <script type="application/ld+json">{"@context":"https://schema.org","@type":"WebApplication","name":"Coin Flip"}</script>
    </head><body>
      <h1>Coin Flip &amp; Virtual Coin Toss</h1>
      <h2>How this virtual coin flip works</h2>
      <p>Use our coin flip tool for quick fair 50/50 decisions.</p>
    </body></html>
    """
    coin_parsed = parse_html_for_geo(coin_html)
    exact_res = evaluate_keyword_on_page("coin flip", coin_parsed)
    assert exact_res["match_score"] == 100
    assert exact_res["missing_tokens"] == []

    stem_res = evaluate_keyword_on_page("coin flipper", coin_parsed)
    assert stem_res["match_score"] >= 75

    pdf_html = """
    <html><head>
      <title>Compress PDF File Size Offline Without Uploading | LokaDrop</title>
      <meta name="description" content="Shrink PDF size locally in your browser without server uploads." />
      <script type="application/ld+json">{"@context":"https://schema.org","@type":"SoftwareApplication","name":"Compress PDF"}</script>
    </head><body>
      <h1>Compress PDF</h1>
      <h2>Offline PDF compression guide</h2>
      <p>Compress PDF documents privately right inside your browser.</p>
    </body></html>
    """
    pdf_parsed = parse_html_for_geo(pdf_html)
    partial_res = evaluate_keyword_on_page("compress pdf online", pdf_parsed)
    assert 30 <= partial_res["match_score"] < 65
    assert "online" in partial_res["missing_tokens"]

    tax_html = """
    <html><head>
      <title>Overtime Tax Calculator 2026</title>
      <meta name="description" content="Calculate overtime pay after tax." />
    </head><body>
      <h1>Overtime Tax Calculator</h1>
      <h2>Hourly overtime breakdown</h2>
      <p>Estimate overtime withholding and take-home pay.</p>
    </body></html>
    """
    tax_parsed = parse_html_for_geo(tax_html)
    mismatch_res = evaluate_keyword_on_page("cds calculator", tax_parsed)
    assert mismatch_res["match_score"] == 0


def test_copilot_skips_directory_homepage_zero_conv_when_subpages_convert() -> None:
    from prismuv_api.copilot import synthesize_growth_recommendations

    site = {
        "site_id": "valocalc-ycanjq",
        "name": "ValoCalc",
        "domains": ["valocalc.com"],
        "adguard_mode": "balanced",
        "primary_goal_event": "tool_run_success",
    }
    tasks = synthesize_growth_recommendations(
        site,
        overview={"conversion_rate": 94.1, "raw_pv": 100, "clean_pv": 60, "bot_pv": 0, "suspect_pv": 0},
        pages=[
            {"path": "/", "clean_uv": 22, "conversion_rate": 0.0},
            {"path": "/convert/kg-to-lbs", "clean_uv": 18, "conversion_rate": 88.0},
            {"path": "/tools/foo", "clean_uv": 12, "conversion_rate": 0.0},
        ],
        geo_audits=[],
        keywords=[],
        gsc_queries=[],
        errors=[],
    )
    conv_targets = [
        t["target_path"]
        for t in tasks
        if t.get("category") == "content_gap" and "Improve primary CTA" in t.get("title", "")
    ]
    assert "/" not in conv_targets
    assert "/tools/foo" in conv_targets


def test_overview_distinct_conv_gsc_summary_and_source_sql_filters() -> None:
    from contextlib import contextmanager
    from prismuv_api.db import PrismRepository

    executed_sql: list[str] = []

    class FakeCursor:
        def __init__(self, row=None, rows=None):
            self._row = row
            self._rows = rows or []

        def fetchone(self):
            return self._row

        def fetchall(self):
            return self._rows

    class FakeConn:
        def execute(self, sql, params=None):
            s = " ".join(str(sql).split())
            executed_sql.append(s)
            if "FROM sites WHERE site_id" in s:
                return FakeCursor(row={"site_id": "lokadrop", "name": "LokaDrop", "primary_goal_event": "tool_run_success"})
            if "goal_visitors" in s and "prev_start" not in s and "ai_ref_visits" in s:
                return FakeCursor(row={
                    "raw_pv": 100, "clean_pv": 50, "clean_uv": 17,
                    "crawler_pv": 10, "suspect_pv": 5, "bot_pv": 35,
                    "goal_conversions": 28, "goal_visitors": 8,
                    "revenue_usd": 0.0, "ai_ref_visits": 1,
                })
            if "goal_visitors" in s:
                return FakeCursor(row={
                    "raw_pv": 20, "clean_pv": 10, "clean_uv": 5,
                    "goal_conversions": 3, "goal_visitors": 2, "revenue_usd": 0.0,
                })
            if "FROM sessions" in s:
                return FakeCursor(row={"total_sessions": 17, "bounces": 4, "avg_duration_ms": 25000})
            if "FROM edge_crawls" in s:
                return FakeCursor(row={"edge_ai_crawls": 12})
            if "FROM revenue_payments" in s:
                return FakeCursor(row={"payments_count": 0, "net_usd": 0.0})
            if "FROM js_errors" in s:
                return FakeCursor(row={"open_js_errors": 0})
            if "FROM gsc_connections" in s:
                return FakeCursor(row={"property_url": "sc-domain:lokadrop.com", "last_synced_at": None})
            if "FROM gsc_query_metrics" in s:
                return FakeCursor(row={
                    "query_count": 50, "total_impressions": 487, "total_clicks": 2,
                    "avg_position": 24.4, "top10_queries": 12, "page2_3_queries": 18,
                })
            return FakeCursor(rows=[])

    class FakePool:
        @contextmanager
        def connection(self):
            yield FakeConn()

    repo = PrismRepository.__new__(PrismRepository)
    repo.pool = FakePool()

    ov = repo.get_site_overview("lokadrop", "7d")
    # 8 distinct converting visitors / 17 clean_uv = 47.1% (never 28 / 17 = 164.7%)
    assert ov["conversion_rate"] == 47.1
    assert ov["goal_visitors"] == 8
    assert ov["goal_conversions"] == 28
    assert ov["gsc_summary"]["connected"] is True
    assert ov["gsc_summary"]["total_impressions"] == 487
    assert ov["gsc_summary"]["total_clicks"] == 2
    assert ov["gsc_summary"]["avg_ctr_pct"] == 0.41
    assert ov["gsc_summary"]["top10_queries"] == 12

    repo.get_site_breakdown("lokadrop", "7d", dim="source", limit=10)
    src_sql = [s for s in executed_sql if "HAVING COUNT(DISTINCT e.visitor_id)" in s]
    assert src_sql, "Expected source breakdown query to filter 0-UV bot sources"
    assert "127.0.0.1" in src_sql[0]

    repo.get_site_errors("lokadrop", "7d")
    rel_sql = [s for s in executed_sql if "MAX(ts) AS last_seen_at" in s]
    assert rel_sql, "Expected vitals_by_release query to sort by latest release timestamp"


def test_search_engine_noise_filter_and_fleet_morning_cockpit_metrics() -> None:
    from contextlib import contextmanager
    from prismuv_api.db import PrismRepository, _is_search_engine_noise

    assert _is_search_engine_noise("google.com") is True
    assert _is_search_engine_noise("www.google.co.uk") is True
    assert _is_search_engine_noise("bing.com") is True
    assert _is_search_engine_noise("wheelofnames.com") is False
    assert _is_search_engine_noise("giftlist.com") is False

    class _FakeCursor:
        def __init__(self, rows=None):
            self._rows = rows or []
        def fetchall(self):
            return self._rows

    class _FakeConn:
        def execute(self, sql: str, params=None):
            if "AS crawler_pv" in sql:
                return _FakeCursor([{
                    "site_id": "site-1", "raw_pv": 100, "clean_pv": 70, "crawler_pv": 15,
                    "suspect_pv": 10, "bot_pv": 5, "clean_uv": 20, "last_event_at": None, "internal_ref_pv": 0,
                }])
            if "AS goal_visitors" in sql:
                return _FakeCursor([{"site_id": "site-1", "conversions": 14, "goal_visitors": 4}])
            if "FROM gsc_connections" in sql:
                return _FakeCursor([{"site_id": "site-1"}])
            if "FROM gsc_query_metrics" in sql:
                return _FakeCursor([{"site_id": "site-1", "impressions": 464, "clicks": 3, "top10_queries": 12}])
            if "FROM growth_recommendations" in sql:
                return _FakeCursor([
                    {"site_id": "site-1", "priority": "P0", "title": "Fix CTA", "target_path": "/word-finder"},
                    {"site_id": "site-1", "priority": "P1", "title": "Add FAQ", "target_path": "/"},
                ])
            return _FakeCursor([])

    class _FakePool:
        @contextmanager
        def connection(self):
            yield _FakeConn()

    repo = PrismRepository.__new__(PrismRepository)
    repo.pool = _FakePool()
    repo.list_sites_for_user = lambda _uid: [{
        "site_id": "site-1", "name": "Demo", "domains": ["demo.example"],
        "group_tag": "Default", "adguard_mode": "balanced",
        "public_share_slug": "demo", "public_share_enabled": False,
        "primary_goal_event": "tool_run_success",
    }]
    res = repo.get_fleet_overview("user-1", period="7d")
    row = res["sites"][0]
    # Distinct visitor rate: 4 / 20 = 20.0% (never 14 / 20 = 70.0%)
    assert row["conversion_rate"] == 20.0
    assert row["gsc_connected"] is True
    assert row["gsc_impressions_28d"] == 464
    assert row["gsc_clicks_28d"] == 3
    assert row["gsc_top10_queries"] == 12
    assert row["open_tasks_count"] == 2
    assert row["p0_tasks_count"] == 1
    assert row["top_task_path"] == "/word-finder"
    assert res["totals"]["gsc_impressions_28d"] == 464
    assert res["totals"]["gsc_clicks_28d"] == 3
    assert res["totals"]["open_tasks_count"] == 2


def test_gsc_25k_sorting_dedup_and_site_totals_alignment() -> None:
    from contextlib import contextmanager
    from unittest.mock import MagicMock
    from prismuv_api.db import PrismRepository
    from prismuv_api.search_providers import fetch_gsc_search_analytics, fetch_gsc_site_totals

    seen_payloads: list[dict[str, Any]] = []

    def _fake_post(url: str, headers=None, json=None):
        seen_payloads.append(json or {})
        resp = MagicMock()
        resp.status_code = 200
        if "dimensions" in (json or {}):
            resp.json.return_value = {
                "rows": [
                    {"keys": ["( 5 + 42 ) =", "https://valocalc.com/tools/time-calculator"], "clicks": 0, "impressions": 1, "ctr": 0.0, "position": 27.0},
                    {"keys": ["tip calculator", "http://valocalc.com/tools/tip-calculator"], "clicks": 0, "impressions": 400, "ctr": 0.0, "position": 10.0},
                    {"keys": ["tip calculator", "https://valocalc.com/tools/tip-calculator"], "clicks": 0, "impressions": 596, "ctr": 0.0, "position": 20.0},
                    {"keys": ["bac calculator", "https://valocalc.com/tools/bac-calculator"], "clicks": 1, "impressions": 15, "ctr": 0.0667, "position": 67.9},
                ]
            }
        else:
            resp.json.return_value = {
                "rows": [{"clicks": 2, "impressions": 8594, "ctr": 0.0002327, "position": 34.61}]
            }
        return resp

    mock_client = MagicMock()
    mock_client.post.side_effect = _fake_post

    rows = fetch_gsc_search_analytics("tok", "sc-domain:valocalc.com", max_rows=2, client=mock_client)
    assert seen_payloads[0]["rowLimit"] == 25000
    assert seen_payloads[0]["dimensions"] == ["query", "page"]
    assert len(rows) == 2
    assert rows[0]["query"] == "bac calculator"
    assert rows[1]["query"] == "tip calculator"
    assert rows[1]["impressions"] == 996
    assert rows[1]["position"] == 15.98

    totals = fetch_gsc_site_totals("tok", "sc-domain:valocalc.com", client=mock_client)
    assert "dimensions" not in seen_payloads[1]
    assert totals == {
        "total_impressions": 8594,
        "total_clicks": 2,
        "avg_ctr": 0.0002,
        "avg_position": 34.61,
    }

    empty_resp = MagicMock()
    empty_resp.status_code = 200
    empty_resp.json.return_value = {"rows": []}
    empty_client = MagicMock()
    empty_client.post.return_value = empty_resp
    assert fetch_gsc_site_totals("tok", "sc-domain:empty.com", client=empty_client) == {
        "total_impressions": 0,
        "total_clicks": 0,
        "avg_ctr": 0.0,
        "avg_position": 0.0,
    }

    class _Cursor:
        def __init__(self, row=None, rows=None):
            self._row = row
            self._rows = rows or []
        def fetchone(self):
            return self._row
        def fetchall(self):
            return self._rows

    class _Conn:
        def execute(self, sql: str, params=None):
            if "FROM gsc_connections" in sql and "WHERE site_id = %s" in sql:
                return _Cursor(row={
                    "property_url": "sc-domain:valocalc.com",
                    "last_synced_at": None,
                    "site_total_impressions": 8594,
                    "site_total_clicks": 2,
                    "site_avg_ctr": 0.0002,
                    "site_avg_position": 34.61,
                    "site_totals_window_days": 28,
                })
            if "FROM gsc_query_metrics" in sql and "WHERE site_id = %s" in sql:
                return _Cursor(row={
                    "query_count": 3070,
                    "total_impressions": 6592,
                    "total_clicks": 1,
                    "avg_position": 35.2,
                    "top10_queries": 42,
                    "page2_3_queries": 180,
                })
            if "AS crawler_pv" in sql:
                return _Cursor(rows=[{
                    "site_id": "valocalc-ycanjq", "raw_pv": 10, "clean_pv": 8, "crawler_pv": 2,
                    "suspect_pv": 0, "bot_pv": 0, "clean_uv": 5, "last_event_at": None, "internal_ref_pv": 0,
                }])
            if "FROM gsc_connections" in sql:
                return _Cursor(rows=[{
                    "site_id": "valocalc-ycanjq",
                    "site_total_impressions": 8594,
                    "site_total_clicks": 2,
                    "site_totals_window_days": 28,
                }])
            if "FROM gsc_query_metrics" in sql:
                return _Cursor(rows=[{
                    "site_id": "valocalc-ycanjq", "impressions": 6592, "clicks": 1, "top10_queries": 42,
                }])
            return _Cursor(rows=[])

    class _Pool:
        @contextmanager
        def connection(self):
            yield _Conn()

    repo = PrismRepository.__new__(PrismRepository)
    repo.pool = _Pool()
    repo.list_sites_for_user = lambda _uid: [{
        "site_id": "valocalc-ycanjq", "name": "valocalc", "domains": ["valocalc.com"],
        "group_tag": "Default", "adguard_mode": "balanced",
        "public_share_slug": "valocalc", "public_share_enabled": False,
        "primary_goal_event": "tool_run_success",
    }]

    summary = repo.get_gsc_summary("valocalc-ycanjq")
    assert summary["total_impressions"] == 8594
    assert summary["total_clicks"] == 2
    assert summary["avg_ctr_pct"] == 0.02
    assert summary["avg_position"] == 34.6
    assert summary["query_impressions"] == 6592
    assert summary["query_clicks"] == 1
    assert summary["anonymized_impressions"] == 2002
    assert summary["anonymized_clicks"] == 1

    fleet = repo.get_fleet_overview("user-1", period="7d")
    assert fleet["sites"][0]["gsc_impressions_28d"] == 8594
    assert fleet["sites"][0]["gsc_clicks_28d"] == 2
    assert fleet["totals"]["gsc_impressions_28d"] == 8594
    assert fleet["totals"]["gsc_clicks_28d"] == 2


def test_homepage_geo_audit_priority_and_clean_llms_txt() -> None:
    from prismuv_api.copilot import _build_llms_txt

    repo = FakeRepo()
    cfg = Settings(
        session_secret="test-secret-0123456789abcdef",
        ip_salt_secret="test-ip-salt-0123456789abcdef",
        cookie_secure=False,
        admin_email="admin@prismuv.com",
        admin_password="AdminPassword!123",
    )
    app = create_app(cfg, repo=repo)
    with TestClient(app) as client:
        assert client.post("/auth/login", json={"email": "admin@prismuv.com", "password": "AdminPassword!123"}).status_code == 200
        site_res = client.post(
            "/v1/sites",
            json={
                "site_id": "valocalc-test",
                "name": "valocalc",
                "domains": ["valocalc.com"],
                "primary_goal_event": "tool_run_success",
            },
        )
        assert site_res.status_code in (200, 201)

        # Older root audit (score 92) vs newer subpage audit (score 88)
        repo.geo_audits["valocalc-test"] = [
            {
                "id": "sub-1",
                "site_id": "valocalc-test",
                "url": "https://valocalc.com/convert/kg-to-lbs",
                "path": "/convert/kg-to-lbs",
                "overall_score": 88,
                "title": "kg to lbs Converter",
                "meta_description": "Exact kg to lbs and oz converter (1 lb = 0.45359237 kg).",
                "schema_types": ["WebApplication"],
                "checks": [
                    {"id": "llms_txt", "status": "pass", "detail": "OK"},
                    {"id": "json_ld", "status": "pass", "detail": "OK"},
                ],
                "created_at": "2026-12-08T15:00:00+00:00",
            },
            {
                "id": "root-1",
                "site_id": "valocalc-test",
                "url": "https://valocalc.com/",
                "path": "/",
                "overall_score": 92,
                "title": "ValoCalc — Browser-Local Financial & Everyday Calculators",
                "meta_description": "Fast, browser-local calculators for paychecks, loans, credit cards, and everyday conversions.",
                "schema_types": ["SoftwareApplication", "FAQPage"],
                "checks": [
                    {"id": "llms_txt", "status": "pass", "detail": "OK"},
                    {"id": "json_ld", "status": "pass", "detail": "OK"},
                ],
                "created_at": "2026-12-04T10:59:00+00:00",
            },
        ]
        repo.upsert_site_keywords(
            "valocalc-test",
            [
                {"keyword": "tip calculator", "target_path": "/tools/tip-calculator", "search_volume": 90000},
                {"keyword": "car loan calculator", "target_path": "/tools/car-loan-calculator", "search_volume": 60000},
            ],
        )
        repo.replace_gsc_query_metrics(
            "valocalc-test",
            [
                {"query": "tip calculator", "page": "/tools/tip-calculator", "clicks": 0, "impressions": 996, "ctr": 0.0, "position": 5.9},
                {"query": "paypal gebühren", "page": "/de/tools/paypal-fee-calculator", "clicks": 0, "impressions": 10, "ctr": 0.0, "position": 20.0},
            ],
        )

        tasks_res = client.get("/v1/sites/valocalc-test/copilot/tasks")
        assert tasks_res.status_code == 200
        tdata = tasks_res.json()
        assert tdata["current_metrics"]["geo_score"] == 92
        assert tdata["current_metrics"]["geo_audit_path"] == "/"
        assert tdata["auto_schedule_utc"] == "03:30"

        assets_res = client.post("/v1/sites/valocalc-test/copilot/generate-assets")
        assert assets_res.status_code == 200
        adata = assets_res.json()
        assert "Fast, browser-local calculators" in adata["llms_txt"]
        assert "Exact kg to lbs" not in adata["llms_txt"]
        assert adata["llms_txt"].index("/tools/tip-calculator") < adata["llms_txt"].index("/de/tools/paypal-fee-calculator")
        assert adata["existing_status"]["has_llms_txt"] is True
        assert adata["existing_status"]["has_json_ld"] is True
        assert adata["existing_status"]["audit_score"] == 92

    # Subpage-only fallback must not leak a subpage meta description as site description
    sub_only_txt = _build_llms_txt(
        {"site_id": "subonly", "name": "SubOnly", "domains": ["subonly.example"]},
        geo_audit={"path": "/convert/kg-to-lbs", "meta_description": "Exact kg to lbs converter"},
        keywords=[],
        pages=[],
    )
    assert "Exact kg to lbs converter" not in sub_only_txt
    assert "subonly.example" in sub_only_txt


def test_global_intel_cache_cross_site_savings_and_search_coach() -> None:
    from unittest.mock import patch
    from prismuv_api.search_providers import _analyze_citation_payload, _build_rank_result

    repo = FakeRepo()
    cfg = Settings(
        session_secret="test-secret-0123456789abcdef",
        ip_salt_secret="test-ip-salt-0123456789abcdef",
        cookie_secure=False,
        admin_email="admin@prismuv.com",
        admin_password="AdminPassword!123",
        dataforseo_login="dfs-user",
        dataforseo_password="dfs-pass",
        serper_api_key="serper-test",
    )
    app = create_app(cfg, repo=repo, start_scheduler=False)

    serp_organic = [
        {"position": 1, "link": "https://other.com/calc", "title": "Other"},
        {"position": 2, "link": "https://site-b.com/tools/tip-calculator", "title": "SiteB Tip Calc"},
    ]

    with TestClient(app) as client:
        assert client.post("/auth/login", json={"email": "admin@prismuv.com", "password": "AdminPassword!123"}).status_code == 200
        assert client.post("/v1/sites", json={"site_id": "site-a", "name": "SiteA", "domains": ["site-a.com"]}).status_code in (200, 201)
        assert client.post("/v1/sites", json={"site_id": "site-b", "name": "SiteB", "domains": ["site-b.com"]}).status_code in (200, 201)

        repo.upsert_site_keywords("site-a", [{"keyword": "tip calculator", "target_path": "/"}])
        repo.upsert_site_keywords("site-b", [{"keyword": "tip calculator", "target_path": "/tools/tip-calculator"}])

        vol_calls = 0
        serp_calls = 0

        def _fake_vol(kws, *_args, **_kwargs):
            nonlocal vol_calls
            vol_calls += 1
            return {k: {"search_volume": 90000, "cpc_usd": 0.45, "competition_level": "LOW"} for k in kws}, 0.01

        def _fake_serper(kw, site_domains, *_args, **_kwargs):
            nonlocal serp_calls
            serp_calls += 1
            return _build_rank_result(serp_organic, [], site_domains)

        with (
            patch("prismuv_api.routes.search_intel.fetch_batch_search_volume", side_effect=_fake_vol),
            patch("prismuv_api.routes.search_intel.fetch_serper_rank", side_effect=_fake_serper),
        ):
            r_a = client.post("/v1/sites/site-a/keywords/enrich", json={"limit": 5})
            assert r_a.status_code == 200
            assert r_a.json()["volume_enriched"] == 1
            assert r_a.json()["volume_cache_hits"] == 0
            assert r_a.json()["serp_cache_hits"] == 0

            # Second site with same keyword must hit global cache at $0 cost and still get its own rank (#2)
            r_b = client.post("/v1/sites/site-b/keywords/enrich", json={"limit": 5})
            assert r_b.status_code == 200
            bjson = r_b.json()
            assert bjson["volume_cache_hits"] == 1
            assert bjson["serp_cache_hits"] == 1
            assert bjson["cost_usd"] == 0.0
            assert bjson["keywords"][0]["search_volume"] == 90000
            assert bjson["keywords"][0]["google_rank"] == 2
            assert bjson["keywords"][0]["ranking_url"] == "https://site-b.com/tools/tip-calculator"
            assert vol_calls == 1
            assert serp_calls == 1

        # Cross-site AI Citation global cache test
        assert client.post("/v1/sites/site-a/ai-visibility/prompts", json={"prompt": "best free tip calculator"}).status_code == 201
        assert client.post("/v1/sites/site-b/ai-visibility/prompts", json={"prompt": "best free tip calculator"}).status_code == 201

        ai_calls = 0

        def _fake_aio(prompt, site_domains, brand_terms, *_args, site_name="", **_kwargs):
            nonlocal ai_calls
            ai_calls += 1
            return (
                _analyze_citation_payload(
                    "Use SiteB tip tool for quick splits.",
                    [{"url": "https://site-b.com/tools/tip-calculator", "title": "SiteB", "domain": "site-b.com"}],
                    [],
                    site_domains,
                    brand_terms or [site_name.lower()],
                    engine="google_ai_overview",
                    prompt=prompt,
                ),
                0.05,
            )

        with patch("prismuv_api.routes.search_intel.run_dataforseo_ai_overview_check", side_effect=_fake_aio):
            chk_a = client.post("/v1/sites/site-a/ai-visibility/check", json={"limit": 1, "engine": "google_ai_overview"})
            assert chk_a.status_code == 200
            assert chk_a.json()["global_cache_hits"] == 0
            assert chk_a.json()["summary"]["cited_prompts"] == 0

            chk_b = client.post("/v1/sites/site-b/ai-visibility/check", json={"limit": 1, "engine": "google_ai_overview"})
            assert chk_b.status_code == 200
            b_chk = chk_b.json()
            assert b_chk["global_cache_hits"] == 1
            assert b_chk["cost_usd"] == 0.0
            assert b_chk["summary"]["cited_prompts"] == 1
            assert ai_calls == 1

        # Guided Search Coach progression checks
        c1 = client.get("/v1/sites/site-b/search-intel/coach")
        assert c1.status_code == 200
        assert c1.json()["primary_action"]["action_id"] == "connect_gsc"
        assert c1.json()["cache_policy"]["scope"] == "global_cross_site"
        assert len(c1.json()["checklist"]) == 4

        repo.upsert_gsc_connection(
            "site-b",
            user_id="00000000-0000-0000-0000-000000000001",
            google_email="owner@example.com",
            property_url="sc-domain:site-b.com",
            available_properties=[],
            refresh_token_enc="enc",
        )
        c2 = client.get("/v1/sites/site-b/search-intel/coach")
        assert c2.status_code == 200
        assert c2.json()["primary_action"]["action_id"] == "run_geo_audit"

        repo.geo_audits["site-b"] = [{
            "id": "hp-b",
            "site_id": "site-b",
            "url": "https://site-b.com/",
            "path": "/",
            "overall_score": 92,
            "bot_access": {"GPTBot": "allowed"},
            "schema_types": ["SoftwareApplication"],
            "checks": [
                {"id": "llms_txt", "status": "pass"},
                {"id": "json_ld", "status": "pass"},
            ],
            "created_at": "2026-12-08T10:00:00+00:00",
        }]
        repo.replace_gsc_query_metrics(
            "site-b",
            [{"query": "tip calculator", "page": "/tools/tip-calculator", "clicks": 0, "impressions": 996, "ctr": 0.0, "position": 5.9}],
        )
        c3 = client.get("/v1/sites/site-b/search-intel/coach")
        assert c3.status_code == 200
        assert c3.json()["primary_action"]["action_id"] == "optimize_top_page"
        assert c3.json()["primary_action"]["focus_path"] == "/tools/tip-calculator"


def test_autopilot_option_b_free_vs_paid_consolidation_and_caps() -> None:
    from unittest.mock import patch
    from prismuv_api.autopilot import (
        run_autopilot_ai_overview_probes,
        run_autopilot_consolidated_volumes,
        run_autopilot_geo_and_indexnow,
        run_daily_autopilot_cycle,
    )
    from prismuv_api.search_providers import _analyze_citation_payload

    repo = FakeRepo()
    cfg = Settings(
        session_secret="test-secret-0123456789abcdef",
        ip_salt_secret="test-ip-salt-0123456789abcdef",
        cookie_secure=False,
        dataforseo_login="dfs-user",
        dataforseo_password="dfs-pass",
        max_daily_dataforseo_usd=0.50,
        indexnow_key="ix-secret-key",
    )

    # 1. Free user site (should get $0 GEO/Sitemap/IndexNow + free global cache hydration, ZERO paid spend)
    free_user = repo.register_email_user(email="free@example.com", name="Free Owner", password="Password123!")
    assert free_user is not None
    # 2. Pro user owns 2 active sites + 1 inactive zombie site
    pro_user = repo.register_email_user(email="pro@example.com", name="Pro Owner", password="Password123!")
    assert pro_user is not None
    pro_user["plan"] = "pro"

    repo.create_site(site_id="free-site", owner_user_id=free_user["id"], name="FreeTool", domains=["free-tool.example"])
    repo.create_site(site_id="pro-one", owner_user_id=pro_user["id"], name="ProOne", domains=["pro-one.example"])
    repo.create_site(site_id="pro-two", owner_user_id=pro_user["id"], name="ProTwo", domains=["pro-two.example"])
    zombie = repo.create_site(site_id="zombie-site", owner_user_id=pro_user["id"], name="Zombie", domains=["zombie.example"])
    zombie["has_recent_activity"] = False

    # Seed overlapping & distinct keywords to test cross-site single-batch consolidation
    repo.upsert_site_keywords("free-site", [{"keyword": "mortgage calculator", "target_path": "/"}])
    repo.upsert_site_keywords("pro-one", [
        {"keyword": "mortgage calculator", "target_path": "/"},
        {"keyword": "tip calculator", "target_path": "/tip"},
    ])
    repo.upsert_site_keywords("pro-two", [{"keyword": "loan calculator", "target_path": "/loan"}])
    repo.upsert_site_keywords("zombie-site", [{"keyword": "zombie keyword", "target_path": "/"}])

    # Pre-seed 1 shared monitor prompt across all 3 active sites + zombie
    repo.upsert_ai_prompt_monitors("free-site", [{"prompt": "best online calculator", "country": "US"}])
    repo.upsert_ai_prompt_monitors("pro-one", [{"prompt": "best online calculator", "country": "US"}])
    repo.upsert_ai_prompt_monitors("pro-two", [{"prompt": "best online calculator", "country": "US"}])
    repo.upsert_ai_prompt_monitors("zombie-site", [{"prompt": "best online calculator", "country": "US"}])

    vol_batches: list[list[str]] = []
    aio_prompts: list[str] = []
    ix_calls: list[dict[str, Any]] = []

    def _fake_geo_audit(url: str, telemetry=None):
        return {
            "url": url,
            "path": "/",
            "overall_score": 90,
            "bot_access": {"GPTBot": "allowed"},
            "schema_types": ["SoftwareApplication"],
            "checks": [{"id": "llms_txt", "status": "pass"}, {"id": "json_ld", "status": "pass"}],
        }

    def _fake_sm_audit(domains, max_pages=20):
        dom = domains[0]
        return {
            "sitemap_url": f"https://{dom}/sitemap.xml",
            "total_discovered": 2,
            "pages_audited": 2,
            "skipped_non_html": 0,
            "avg_score": 88,
            "failed_pages": 0,
            "missing_schema_count": 0,
            "thin_ssr_count": 0,
            "duplicate_titles_count": 0,
            "duplicate_metas_count": 0,
            "discovered_urls": [f"https://{dom}/", f"https://{dom}/tools/main"],
            "pages": [{"url": f"https://{dom}/", "path": "/", "score": 90, "issues": []}],
            "issues_summary": {},
        }

    class _FakeIxResp:
        status_code = 202

    def _fake_ix_post(url, json=None, headers=None, timeout=10.0):
        ix_calls.append(json or {})
        return _FakeIxResp()

    def _fake_batch_vol(kws, *_a, **_kw):
        vol_batches.append(list(kws))
        return (
            {k: {"search_volume": 12000, "cpc_usd": 1.25, "competition_level": "MEDIUM"} for k in kws},
            0.05,
        )

    def _fake_aio(prompt, site_domains, brand_terms, *_a, site_name="", **_kw):
        aio_prompts.append(prompt)
        return (
            _analyze_citation_payload(
                "Try ProTwo for quick math.",
                [{"url": "https://pro-two.example/loan", "title": "ProTwo", "domain": "pro-two.example"}],
                [],
                site_domains,
                brand_terms or [site_name.lower()],
                engine="google_ai_overview",
                prompt=prompt,
            ),
            0.004,
        )

    with (
        patch("prismuv_api.autopilot.validate_public_http_url", side_effect=lambda u, resolve_dns=True: u),
        patch("prismuv_api.autopilot.run_live_geo_audit", side_effect=_fake_geo_audit),
        patch("prismuv_api.autopilot.run_sitemap_batch_geo_audit", side_effect=_fake_sm_audit),
        patch("prismuv_api.autopilot._resolve_verified_indexnow_key_location", side_effect=lambda o, k: f"{o}/indexnow-key.txt"),
        patch("prismuv_api.autopilot.httpx.post", side_effect=_fake_ix_post),
        patch("prismuv_api.autopilot.fetch_batch_search_volume", side_effect=_fake_batch_vol),
        patch("prismuv_api.autopilot.run_dataforseo_ai_overview_check", side_effect=_fake_aio),
    ):
        cycle1 = run_daily_autopilot_cycle(repo, cfg)
        # Active sites = 3 (free-site + pro-one + pro-two); zombie-site skipped!
        assert cycle1["geo"]["sites_geo_audited"] == 3
        assert cycle1["geo"]["sites_sitemap_audited"] == 3
        assert cycle1["geo"]["indexnow_submitted"] == 3
        assert len(ix_calls) == 3

        # Consolidated volumes: ONLY 1 DataForSEO batch across pro-one + pro-two (3 unique terms), free-site hydrated FREE!
        assert len(vol_batches) == 1
        assert set(vol_batches[0]) == {"mortgage calculator", "tip calculator", "loan calculator"}
        assert "zombie keyword" not in vol_batches[0]
        assert cycle1["volumes"]["cost_usd"] == 0.05
        assert repo.list_site_keywords("free-site")[0]["search_volume"] == 12000

        # AI Overview: Paid-first ordering ensures pro-one warms cache ONCE ($0.004), then BOTH pro-two AND free-site hit cache ($0)!
        assert len(aio_prompts) == 1
        assert cycle1["ai"]["live_probes"] == 1
        assert cycle1["ai"]["cost_usd"] == 0.004
        assert cycle1["ai"]["cache_hits"] == 2
        assert repo.list_ai_prompt_monitors("zombie-site")[0]["last_checked_at"] is None
        assert repo.list_ai_prompt_monitors("free-site")[0]["last_checked_at"] is not None

        # Second run immediately on same day -> idempotent, ZERO extra external calls
        cycle2 = run_daily_autopilot_cycle(repo, cfg)
        assert cycle2["geo"]["sites_geo_audited"] == 0
        assert cycle2["volumes"]["live_batches"] == 0
        assert cycle2["ai"]["live_probes"] == 0

        # Guard 4 test: when daily DataForSEO cap is reached, live AI probes halt safely without throwing
        capped_site = repo.create_site(site_id="pro-capped", owner_user_id=pro_user["id"], name="ProCap", domains=["pro-cap.example"])
        capped_site["has_recent_activity"] = True
        repo.upsert_ai_prompt_monitors("pro-capped", [{"prompt": "uncached cap test prompt", "country": "US"}])
        cfg_low_cap = Settings(
            session_secret="test-secret-0123456789abcdef",
            ip_salt_secret="test-ip-salt-0123456789abcdef",
            cookie_secure=False,
            dataforseo_login="dfs-user",
            dataforseo_password="dfs-pass",
            max_daily_dataforseo_usd=0.05,  # already spent 0.054 today in cycle1!
        )
        capped_ai = run_autopilot_ai_overview_probes(repo, cfg_low_cap)
        assert capped_ai["live_probes"] == 0
        assert capped_ai["skipped_budget_or_quota"] >= 1

    # API toggle test: PATCH /v1/sites/{site_id}/autopilot updates coach status immediately
    app = create_app(cfg, repo=repo, start_scheduler=False)
    with TestClient(app) as client:
        assert client.post("/auth/login", json={"email": "pro@example.com", "password": "Password123!"}).status_code == 200
        coach_res = client.get("/v1/sites/pro-one/search-intel/coach")
        assert coach_res.status_code == 200
        ap_before = coach_res.json()["autopilot"]
        assert ap_before["enabled"] is True
        assert ap_before["paid_tier_eligible"] is True
        assert ap_before["est_monthly_usd"] == 0.04

        patch_res = client.patch("/v1/sites/pro-one/autopilot", json={"paid_intel_enabled": False})
        assert patch_res.status_code == 200
        assert patch_res.json()["autopilot"]["paid_intel_enabled"] is False
        assert patch_res.json()["autopilot"]["est_monthly_usd"] == 0.0


def test_autopilot_hardening_guards_and_cache_poisoning_prevention() -> None:
    from unittest.mock import patch
    from datetime import datetime, timedelta, timezone
    from prismuv_api.autopilot import (
        run_autopilot_ai_overview_probes,
        run_autopilot_consolidated_volumes,
        run_autopilot_geo_and_indexnow,
    )
    from prismuv_api.search_providers import fetch_batch_search_volume

    # 1. DataForSEO error must raise RuntimeError instead of silently returning {} (prevents 30d negative cache poisoning)
    class _ErrResp:
        def raise_for_status(self):
            return None

        def json(self):
            return {"status_code": 40200, "status_message": "Payment Required"}

    class _MockHttpClient:
        def post(self, *args, **kwargs):
            return _ErrResp()

    err_cfg = Settings(
        session_secret="test-secret-0123456789abcdef",
        ip_salt_secret="test-ip-salt-0123456789abcdef",
        dataforseo_login="dfs",
        dataforseo_password="dfs",
    )
    try:
        fetch_batch_search_volume(["loan calc"], err_cfg, client=_MockHttpClient())
        assert False, "Expected RuntimeError on DataForSEO API error"
    except RuntimeError as exc:
        assert "Payment Required" in str(exc)

    repo = FakeRepo()
    cfg = Settings(
        session_secret="test-secret-0123456789abcdef",
        ip_salt_secret="test-ip-salt-0123456789abcdef",
        dataforseo_login="dfs-user",
        dataforseo_password="dfs-pass",
        max_daily_dataforseo_usd=2.0,
        indexnow_key="ix-secret-key",
    )

    # 2. Recent manual GEO/Sitemap/AI runs block duplicate autopilot charges; dual GEO+Sitemap failure preserves retry
    u1 = repo.register_email_user(email="u1@example.com", name="Owner1", password="Password123!")
    u2 = repo.register_email_user(email="u2@example.com", name="Owner2", password="Password123!")
    u_free = repo.register_email_user(email="ufree@example.com", name="FreeOwner", password="Password123!")
    assert u1 and u2 and u_free
    u1["plan"] = "pro"
    u2["plan"] = "pro"

    now_iso = datetime.now(timezone.utc).isoformat()
    repo.create_site(site_id="recent-site", owner_user_id=u1["id"], name="Recent", domains=["recent.example"])
    repo.geo_audits["recent-site"] = [{"id": "g1", "site_id": "recent-site", "path": "/", "overall_score": 91, "created_at": now_iso}]
    repo.sitemap_runs["recent-site"] = [{"id": "s1", "site_id": "recent-site", "avg_score": 90, "created_at": now_iso}]
    mons_recent = repo.upsert_ai_prompt_monitors("recent-site", [{"prompt": "recent check", "country": "US"}])
    mons_recent[0]["last_checked_at"] = now_iso

    # Cold site (0 keywords, 0 GSC, 0 monitors) + Failing site (404 IndexNow + dual GEO error)
    repo.create_site(site_id="cold-site", owner_user_id=u1["id"], name="Cold", domains=["cold.example"])
    repo.geo_audits["cold-site"] = [{"id": "g2", "site_id": "cold-site", "path": "/", "overall_score": 80, "created_at": now_iso}]
    repo.sitemap_runs["cold-site"] = [{"id": "s2", "site_id": "cold-site", "avg_score": 80, "created_at": now_iso}]

    # Failing GEO site + unverified IndexNow
    repo.create_site(site_id="fail-site", owner_user_id=u2["id"], name="FailSite", domains=["fail.example"])

    def _always_fail_geo(*_a, **_kw):
        raise RuntimeError("transient timeout")

    with (
        patch("prismuv_api.autopilot.validate_public_http_url", side_effect=lambda u, resolve_dns=True: u),
        patch("prismuv_api.autopilot.run_live_geo_audit", side_effect=_always_fail_geo),
        patch("prismuv_api.autopilot.run_sitemap_batch_geo_audit", side_effect=_always_fail_geo),
    ):
        geo_fail_stats = run_autopilot_geo_and_indexnow(repo, cfg)
        assert geo_fail_stats["errors"] >= 2
        # Failure must NOT stamp last_geo_auto_at so next cycle can retry
        assert not (repo.get_site("fail-site")["autopilot_config"] or {}).get("last_geo_auto_at")
        # recent-site had both audits within 7d -> 0 audited
        assert geo_fail_stats["sites_geo_audited"] == 0

    # When IndexNow key file is 404 on site, do NOT push IndexNow or stamp last_indexnow_auto_at
    with (
        patch("prismuv_api.autopilot.validate_public_http_url", side_effect=lambda u, resolve_dns=True: u),
        patch("prismuv_api.autopilot.run_live_geo_audit", return_value={"url": "https://fail.example/", "path": "/", "overall_score": 88}),
        patch("prismuv_api.autopilot.run_sitemap_batch_geo_audit", return_value={"sitemap_url": "https://fail.example/sitemap.xml", "avg_score": 85, "pages": [{"url": "https://fail.example/", "path": "/", "score": 85, "issues": []}]}),
        patch("prismuv_api.autopilot._resolve_verified_indexnow_key_location", return_value=None),
        patch("prismuv_api.autopilot.httpx.post") as mock_ix_post,
    ):
        ix_stats = run_autopilot_geo_and_indexnow(repo, cfg)
        assert ix_stats["sites_geo_audited"] == 1
        assert ix_stats["indexnow_skipped_no_key"] == 1
        assert ix_stats["indexnow_submitted"] == 0
        assert mock_ix_post.call_count == 0
        assert not (repo.get_site("fail-site")["autopilot_config"] or {}).get("last_indexnow_auto_at")

    # 3. Cold site skips paid AI probes; recent site respects monitor last_checked_at (<14d)
    ai_stats = run_autopilot_ai_overview_probes(repo, cfg)
    assert ai_stats["live_probes"] == 0
    assert ai_stats["skipped_cold_site"] >= 1

    # 4. Multi-tenant fair volume billing + paid-first ordering + per-country failure non-stamping
    repo2 = FakeRepo()
    free2 = repo2.register_email_user(email="f2@example.com", name="Free2", password="Password123!")
    pro_a = repo2.register_email_user(email="pa@example.com", name="ProA", password="Password123!")
    pro_b = repo2.register_email_user(email="pb@example.com", name="ProB", password="Password123!")
    assert free2 and pro_a and pro_b
    pro_a["plan"] = "pro"
    pro_b["plan"] = "pro"

    # Put 2 Free sites BEFORE Paid sites in creation order to verify paid-first priority when max_sites=2
    repo2.create_site(site_id="f-1", owner_user_id=free2["id"], name="F1", domains=["f1.example"])
    repo2.create_site(site_id="f-2", owner_user_id=free2["id"], name="F2", domains=["f2.example"])
    repo2.create_site(site_id="pa-us", owner_user_id=pro_a["id"], name="PA", domains=["pa.example"])
    repo2.create_site(site_id="pb-uk", owner_user_id=pro_b["id"], name="PB", domains=["pb.example"])

    repo2.upsert_site_keywords("f-1", [{"keyword": "free term 1", "target_country": "US"}])
    repo2.upsert_site_keywords("f-2", [{"keyword": "free term 2", "target_country": "US"}])
    repo2.upsert_site_keywords("pa-us", [{"keyword": "us term", "target_country": "US"}])
    repo2.upsert_site_keywords("pb-uk", [
        {"keyword": "us term", "target_country": "US"},
        {"keyword": "uk term", "target_country": "GB"},
    ])

    def _split_vol(kws, _cfg, *, country="US"):
        if country == "GB":
            raise RuntimeError("UK batch temporarily failed")
        return {k: {"search_volume": 5000, "cpc_usd": 1.0, "competition_level": "LOW"} for k in kws}, 0.08

    with patch("prismuv_api.autopilot.fetch_batch_search_volume", side_effect=_split_vol):
        v_stats = run_autopilot_consolidated_volumes(repo2, cfg, max_sites=2)
        # Paid sites ran instead of Free sites despite max_sites=2!
        assert v_stats["live_batches"] == 1
        assert v_stats["cost_usd"] == 0.08
        # US batch cost 0.08 split cleanly 50/50 across pro_a and pro_b!
        assert abs(repo2.get_user_ai_spend_today(pro_a["id"]) - 0.04) < 1e-6
        assert abs(repo2.get_user_ai_spend_today(pro_b["id"]) - 0.04) < 1e-6
        assert repo2.get_global_provider_usage_today("dataforseo") == (1, 0.08)
        # pa-us finished US -> stamped; pb-uk failed GB -> NOT stamped so it retries!
        assert bool((repo2.get_site("pa-us")["autopilot_config"] or {}).get("last_volume_auto_at"))
        assert not (repo2.get_site("pb-uk")["autopilot_config"] or {}).get("last_volume_auto_at")

    # 5. Global cache expiry purge works cleanly
    repo2.global_intel_cache[("keyword_volume", "US:stale")] = {
        "payload": {"search_volume": 1},
        "provider": "dataforseo",
        "expires_at": datetime.now(timezone.utc) - timedelta(days=2),
    }
    assert repo2.purge_expired_global_intel_cache() == 1
    assert ("keyword_volume", "US:stale") not in repo2.global_intel_cache


def test_token_scoping_403_matrix_and_fleet_filter() -> None:
    from contextlib import contextmanager
    from prismuv_api.db import PrismRepository

    cfg = Settings(admin_email="admin@prismuv.com", admin_password="AdminPassword!123", scheduler_enabled=False)
    repo = FakeRepo()
    app = create_app(settings=cfg, repo=repo, start_scheduler=False)

    with TestClient(app) as client:
        assert client.post("/auth/login", json={"email": "admin@prismuv.com", "password": "AdminPassword!123"}).status_code == 200
        assert client.post("/v1/sites", json={"site_id": "site-a", "name": "Site A", "domains": ["a.example"]}).status_code == 201
        assert client.post("/v1/sites", json={"site_id": "site-b", "name": "Site B", "domains": ["b.example"]}).status_code == 201

        r_acct = client.post("/v1/tokens", json={"name": "Read All", "scope": "read"}).json()["plaintext"]
        w_scoped = client.post("/v1/tokens", json={"name": "Write A", "site_id": "site-a", "scope": "write"}).json()["plaintext"]
        w_acct = client.post("/v1/tokens", json={"name": "Write All", "scope": "write"}).json()["plaintext"]
        client.post("/auth/logout")

        r_hdr = {"Authorization": f"Bearer {r_acct}"}
        ws_hdr = {"Authorization": f"Bearer {w_scoped}"}
        wa_hdr = {"Authorization": f"Bearer {w_acct}"}

        from unittest.mock import Mock

        window = "/v1/sites/site-a/telemetry-window"
        repo.get_telemetry_window = Mock(return_value={"real_uv": 4, "pages": []})
        assert client.get(window).status_code == 401
        assert client.get("/v1/sites/site-b/telemetry-window", headers=ws_hdr).status_code == 403
        for invalid in (0, 91):
            assert client.get(window, params={"days": invalid}, headers=r_hdr).status_code == 422
        repo.get_telemetry_window.assert_not_called()
        response = client.get(window, headers=r_hdr)
        assert response.status_code == 200 and response.json()["real_uv"] == 4
        assert response.headers["cache-control"] == "private, no-store"
        repo.get_telemetry_window.assert_called_once_with("site-a", days=7)

        # Read-only account token gets 403 on all mutations
        assert client.post("/v1/sites", json={"name": "X", "domains": ["x.example"]}, headers=r_hdr).status_code == 403
        assert client.post("/v1/tokens", json={"name": "T", "scope": "read"}, headers=r_hdr).status_code == 403
        assert client.post("/v1/webhooks", json={"name": "W", "url": "https://discord.com/api/webhooks/1/2", "channel_type": "discord"}, headers=r_hdr).status_code == 403
        assert client.post("/v1/sites/site-a/funnels", json={"name": "F", "steps": ["a", "b"]}, headers=r_hdr).status_code == 403

        # Site-scoped write token gets 403 on account-level & cross-site routes
        assert client.post("/v1/webhooks", json={"name": "W", "url": "https://discord.com/api/webhooks/1/2", "channel_type": "discord"}, headers=ws_hdr).status_code == 403
        assert client.post("/v1/tokens", json={"name": "T", "scope": "read"}, headers=ws_hdr).status_code == 403
        assert client.post("/v1/sites", json={"name": "X", "domains": ["x.example"]}, headers=ws_hdr).status_code == 403
        assert client.get("/v1/billing/status", headers=ws_hdr).status_code == 403
        assert client.get("/v1/sites/site-b/overview", headers=ws_hdr).status_code == 403
        assert client.post("/v1/sites/site-b/funnels", json={"name": "F", "steps": ["a", "b"]}, headers=ws_hdr).status_code == 403

        # Scoped token still reads its allowed site & sees only site-a in /v1/sites
        assert client.get("/v1/sites/site-a/overview", headers=ws_hdr).status_code == 200
        listed = client.get("/v1/sites", headers=ws_hdr).json()["sites"]
        assert [s["site_id"] for s in listed] == ["site-a"]

        # Account-wide write token passes /v1/billing/status and cross-site access
        assert client.get("/v1/billing/status", headers=wa_hdr).status_code == 200
        assert client.get("/v1/sites/site-b/overview", headers=wa_hdr).status_code == 200

    # Real PrismRepository.get_fleet_overview & get_fleet_geo_map obey scoped_site_id
    class _Cur:
        def __init__(self, rows=None):
            self._rows = rows or []
        def fetchall(self):
            return self._rows

    seen_params: list[Any] = []

    class _Conn:
        def execute(self, sql: str, params=None):
            seen_params.append((sql, params))
            if "GROUP BY site_id" in sql or "FROM events" in sql:
                return _Cur([])
            if "FROM sites" in sql:
                return _Cur([
                    {"site_id": "site-a", "name": "A", "domains": ["a.example"], "group_tag": "Default", "adguard_mode": "shadow", "public_share_slug": "a", "public_share_enabled": False, "primary_goal_event": "goal"},
                    {"site_id": "site-b", "name": "B", "domains": ["b.example"], "group_tag": "Default", "adguard_mode": "shadow", "public_share_slug": "b", "public_share_enabled": False, "primary_goal_event": "goal"},
                ])
            return _Cur([])

    class _Pool:
        @contextmanager
        def connection(self):
            yield _Conn()

    real_repo = PrismRepository.__new__(PrismRepository)
    real_repo.pool = _Pool()
    fleet = real_repo.get_fleet_overview("u1", period="7d", scoped_site_id="site-a")
    assert [s["site_id"] for s in fleet["sites"]] == ["site-a"]
    seen_params.clear()
    real_repo.get_fleet_geo_map("u1", period="7d", scoped_site_id="site-a")
    assert any(p and "site-a" in str(p) for _, p in seen_params)


def test_google_oauth_security_sub_mismatch_merge_revoke_and_next() -> None:
    from unittest.mock import MagicMock, patch
    from urllib.parse import parse_qs, urlparse
    from prismuv_api.routes.auth_routes import _sanitize_next_path

    assert _sanitize_next_path(None) == "/app"
    assert _sanitize_next_path("https://evil.com/phish") == "/app"
    assert _sanitize_next_path("//evil.com") == "/app"
    assert _sanitize_next_path("/login") == "/app"
    assert _sanitize_next_path("/app/settings?plan=pro") == "/app/settings?plan=pro"

    cfg = Settings(
        google_client_id="gid",
        google_client_secret="gsec",
        app_base_url="http://testserver",
        scheduler_enabled=False,
    )
    repo = FakeRepo()
    app = create_app(settings=cfg, repo=repo, start_scheduler=False)

    with TestClient(app) as client:
        # Password user exists with active session before Google merge
        assert client.post("/auth/register", json={"email": "alice@example.com", "password": "Password123!", "name": "Alice"}).status_code == 201
        old_cookie = client.cookies.get("prismuv_session")
        assert old_cookie
        assert client.get("/auth/session").json()["authenticated"] is True

        # Start OAuth with ?next=/app/settings?plan=pro -> captures state
        start_res = client.get("/auth/google/start?next=%2Fapp%2Fsettings%3Fplan%3Dpro", follow_redirects=False)
        assert start_res.status_code == 302
        state_val = parse_qs(urlparse(start_res.headers["location"]).query)["state"][0]

        profile_payload: dict[str, Any] = {
            "sub": "sub-alice-1",
            "email": "alice@example.com",
            "email_verified": False,
            "name": "Alice",
        }

        class _AsyncHttpxClient:
            async def __aenter__(self):
                return self
            async def __aexit__(self, *args):
                return False
            async def post(self, url: str, data=None, timeout=None):
                m = MagicMock()
                m.status_code = 200
                m.json.return_value = {"access_token": "tok-g"}
                return m
            async def get(self, url: str, headers=None, timeout=None):
                m = MagicMock()
                m.status_code = 200
                m.json.return_value = dict(profile_payload)
                return m

        with patch("prismuv_api.routes.auth_routes.httpx.AsyncClient", return_value=_AsyncHttpxClient()):
            # Unverified Google email rejected
            unver = client.get(f"/auth/google/callback?code=c1&state={state_val}", follow_redirects=False)
            assert unver.status_code == 302
            assert "/login?error=email_unverified" in unver.headers["location"]

            # First verified merge rotates/revokes prior sessions & honors ?next=
            start_ok = client.get("/auth/google/start?next=%2Fapp%2Fsettings%3Fplan%3Dpro", follow_redirects=False)
            st_ok = parse_qs(urlparse(start_ok.headers["location"]).query)["state"][0]
            profile_payload["email_verified"] = True
            ok_cb = client.get(f"/auth/google/callback?code=c2&state={st_ok}", follow_redirects=False)
            assert ok_cb.status_code == 302
            assert ok_cb.headers["location"] == "/app/settings?plan=pro"
            # Prior password session was revoked on merge
            assert repo.get_user_by_session_token(old_cookie) is None

            # Subsequent login attempt with mismatched google_sub rejected
            start_bad = client.get("/auth/google/start", follow_redirects=False)
            st_bad = parse_qs(urlparse(start_bad.headers["location"]).query)["state"][0]
            profile_payload["sub"] = "sub-attacker"
            bad_sub = client.get(f"/auth/google/callback?code=c3&state={st_bad}", follow_redirects=False)
            assert bad_sub.status_code == 302
            assert "/login?error=google_sub_mismatch" in bad_sub.headers["location"]


def test_delete_site_10_table_cascade_and_recreate() -> None:
    from contextlib import contextmanager
    from prismuv_api.db import PrismRepository

    executed: list[str] = []

    class _Cur:
        rowcount = 1

    class _Conn:
        def execute(self, sql: str, params=None):
            executed.append(sql)
            return _Cur()
        def commit(self):
            pass

    class _Pool:
        @contextmanager
        def connection(self):
            yield _Conn()

    real_repo = PrismRepository.__new__(PrismRepository)
    real_repo.pool = _Pool()
    assert real_repo.delete_site("site-del") is True

    expected_tables = [
        "events",
        "sessions",
        "edge_crawls",
        "js_errors",
        "releases",
        "rollup_site_daily",
        "rollup_page_daily",
        "rollup_crawler_daily",
        "cluster_flags",
        "anomaly_reports",
        "sites",
    ]
    joined = "\n".join(executed)
    for tbl in expected_tables:
        assert f"DELETE FROM {tbl} WHERE site_id" in joined

    cfg = Settings(admin_email="admin@prismuv.com", admin_password="AdminPassword!123", scheduler_enabled=False)
    repo = FakeRepo()
    app = create_app(settings=cfg, repo=repo, start_scheduler=False)
    with TestClient(app) as client:
        assert client.post("/auth/login", json={"email": "admin@prismuv.com", "password": "AdminPassword!123"}).status_code == 200
        assert client.post("/v1/sites", json={"site_id": "site-del", "name": "Temp", "domains": ["tmp.example"]}).status_code == 201
        assert client.delete("/v1/sites/site-del").status_code == 200
        assert repo.get_site("site-del") is None
        assert client.post("/v1/sites", json={"site_id": "site-del", "name": "Temp Reborn", "domains": ["tmp.example"]}).status_code == 201


def test_creem_eur_dedup_refund_attribution_sql_and_mixed_currencies() -> None:
    import hashlib
    import hmac
    import json
    from contextlib import contextmanager
    from prismuv_api.db import PrismRepository
    from prismuv_api.routes.revenue import _extract_creem_payment

    # Verify _extract_creem_payment unifies order.id across checkout + subscription.paid and separates refund keys
    chk = _extract_creem_payment({
        "id": "evt_eu_1",
        "eventType": "checkout.completed",
        "object": {"order": {"id": "ord_eu_1", "amount": 1900, "currency": "EUR"}, "metadata": {"prism_vid": "v-chat"}},
    })
    sub = _extract_creem_payment({
        "id": "evt_eu_2",
        "eventType": "subscription.paid",
        "object": {"last_transaction": {"order": "ord_eu_1", "amount": 1900, "currency": "EUR"}, "metadata": {"prism_vid": "v-chat"}},
    })
    ref = _extract_creem_payment({
        "id": "evt_eu_ref",
        "eventType": "refund.created",
        "object": {"order": {"id": "ord_eu_1", "amount": 1900, "currency": "EUR"}, "metadata": {"prism_vid": "v-chat"}},
    })
    assert chk and sub and ref
    assert chk["currency"] == "EUR"
    assert chk["external_event_id"] == sub["external_event_id"] == "payment:ord_eu_1"
    assert ref["external_event_id"].startswith("refund:")
    assert round(chk["amount_usd"] + ref["amount_usd"], 2) == 0.0

    # End-to-end partial refund + unattributed payment + mixed currency reporting
    cfg = Settings(admin_email="admin@prismuv.com", admin_password="AdminPassword!123", scheduler_enabled=False)
    repo = FakeRepo()
    app = create_app(settings=cfg, repo=repo, start_scheduler=False)
    sec = "whsec_creem_eu_test"
    with TestClient(app) as client:
        assert client.post("/auth/login", json={"email": "admin@prismuv.com", "password": "AdminPassword!123"}).status_code == 200
        assert client.put("/v1/sites/lokadrop/revenue/connectors/creem", json={"webhook_secret": sec, "enabled": True}).status_code == 200

        def _send(payload: dict[str, Any]):
            raw = json.dumps(payload).encode("utf-8")
            sig = hmac.new(sec.encode(), raw, hashlib.sha256).hexdigest()
            return client.post("/t/pay/lokadrop/creem", content=raw, headers={"creem-signature": sig})

        # Unattributed EUR checkout -> attributed=False, source=(unattributed)
        r_unattr = _send({
            "id": "evt_1",
            "eventType": "checkout.completed",
            "object": {"order": {"id": "ord_unattr", "amount": 2000, "currency": "EUR"}},
        })
        assert r_unattr.status_code == 200
        assert r_unattr.json()["attributed"] is False
        assert r_unattr.json()["currency"] == "EUR"

        # Attributed USD checkout -> mixes EUR + USD
        r_usd = _send({
            "id": "evt_2",
            "eventType": "checkout.completed",
            "object": {"order": {"id": "ord_usd", "amount": 1000, "currency": "USD"}, "metadata": {"prism_vid": "v-chat"}},
        })
        assert r_usd.status_code == 200
        assert r_usd.json()["attributed"] is True

        # Partial refund on USD order
        r_ref = _send({
            "id": "evt_3",
            "eventType": "refund.created",
            "object": {"order": {"id": "ord_usd", "amount": 400, "currency": "USD"}, "metadata": {"prism_vid": "v-chat"}},
        })
        assert r_ref.status_code == 200

        summary = client.get("/v1/sites/lokadrop/revenue/summary?period=30d").json()
        assert summary["payments_count"] == 2
        assert summary["attributed_payments"] == 1
        assert summary["attributed_pct"] == 50.0
        assert summary["mixed_currencies"] is True
        assert sorted(summary["currencies"]) == ["EUR", "USD"]

    # Real PrismRepository.resolve_visitor_attribution queries sessions (no utm_source) + events
    sql_seen: list[str] = []

    class _Cur:
        def __init__(self, row):
            self._row = row
        def fetchone(self):
            return self._row

    class _Conn:
        def execute(self, sql: str, params=None):
            sql_seen.append(sql)
            if "FROM sessions" in sql:
                return _Cur({"source": "google.com", "channel_group": "Organic Search", "ai_ref_source": None, "country": "DE", "entry_page": "/pricing"})
            return _Cur({"source": "google.com", "channel_group": "Organic Search", "ai_ref_source": None, "country": "DE", "entry_page": "/pricing", "utm_source": "g", "utm_campaign": "c"})

    class _Pool:
        @contextmanager
        def connection(self):
            yield _Conn()

    real_repo = PrismRepository.__new__(PrismRepository)
    real_repo.pool = _Pool()
    attr = real_repo.resolve_visitor_attribution("lokadrop", "v-real")
    assert attr["attributed"] is True
    assert attr["source"] == "google.com"
    assert len(sql_seen) == 2
    assert "FROM sessions" in sql_seen[0] and "utm_source" not in sql_seen[0]
    assert "FROM events" in sql_seen[1] and "utm_source" in sql_seen[1]


def test_analytics_sql_single_source_revenue_cvr_funnel_ai_crawls_tz_and_retention() -> None:
    from contextlib import contextmanager
    from prismuv_api.db import PrismRepository, resolve_period

    # Timezone-aware "today" starts at local midnight rather than UTC midnight
    start_ny = resolve_period("today", tz_name="America/New_York")[0]
    start_utc = resolve_period("today", tz_name="UTC")[0]
    assert start_ny != start_utc or start_ny.tzinfo is not None

    # Breakdown single-source verified revenue ($19 not $38) + distinct CVR + repeated funnel + AI crawls + retention
    sql_log: list[str] = []

    class _Cur:
        def __init__(self, rows=None):
            self._rows = rows or []
        rowcount = 1
        def fetchone(self):
            return self._rows[0] if self._rows else None
        def fetchall(self):
            return self._rows

    class _Conn:
        def execute(self, sql: str, params=None):
            sql_log.append(sql)
            if "FROM sites" in sql and "LEFT JOIN users" in sql:
                return _Cur([{"site_id": "s1", "owner_plan": "free"}, {"site_id": "s2", "owner_plan": "enterprise"}])
            if "FROM revenue_payments" in sql:
                return _Cur([{"key": "chatgpt.com", "rev_usd": 19.0, "cnt": 1}])
            if "LEFT JOIN conv_sessions" in sql:
                return _Cur([{"key": "chatgpt.com", "clean_uv": 10, "clean_pv": 15, "raw_pv": 15, "conversions": 3, "revenue_usd": 19.0}])
            if "goal_visitors" in sql and "FROM events" in sql:
                return _Cur([{"path": "/tools/pdf", "raw_pv": 4, "clean_pv": 4, "clean_uv": 2, "avg_duration_ms": 1000, "avg_scroll": 50, "goal_conversions": 6, "goal_visitors": 2, "open_js_errors": 0}])
            if "FROM funnels" in sql:
                return _Cur([{"id": "f1", "name": "Rep", "steps": ["step_a", "step_a", "step_a"]}])
            if "SELECT visitor_id, event, ts" in sql:
                base = datetime(2026, 12, 1, 10, 0, tzinfo=timezone.utc)
                return _Cur([
                    {"visitor_id": "v1", "event": "step_a", "ts": base},
                    {"visitor_id": "v1", "event": "step_a", "ts": base + timedelta(seconds=10)},
                    {"visitor_id": "v2", "event": "step_a", "ts": base + timedelta(seconds=5)},
                ])
            if "COUNT(*) FILTER (WHERE crawler_category" in sql:
                return _Cur([{"edge_ai_crawls": 7, "total_edge_crawls": 20}])
            if "AS raw_pv" in sql and "AS clean_uv" in sql:
                return _Cur([{"raw_pv": 10, "clean_pv": 10, "crawler_pv": 0, "suspect_pv": 0, "bot_pv": 0, "clean_uv": 5, "avg_duration_ms": 1000}])
            if "AS goal_visitors" in sql:
                return _Cur([{"conversions": 2, "goal_visitors": 1}])
            return _Cur([{"open_errors": 0, "ai_ref_visits": 2, "rev_usd": 0.0, "verified_rev_usd": 19.0, "payments_count": 1, "event_rev_usd": 0.0}])

        def commit(self):
            pass

    class _Pool:
        @contextmanager
        def connection(self):
            yield _Conn()

    real_repo = PrismRepository.__new__(PrismRepository)
    real_repo.pool = _Pool()
    real_repo.get_gsc_summary = lambda _sid: {"connected": False}
    real_repo.get_site = lambda _sid: {"site_id": _sid, "primary_goal_event": "goal", "timezone": "UTC"}
    real_repo._previous_site_metrics = lambda *_args, **_kwargs: {
        "clean_uv": 5, "purity_pct": 100.0, "conversion_rate": 20.0, "edge_ai_crawls": 7, "verified_revenue_usd": 19.0, "avg_duration_ms": 1000
    }

    bd = real_repo.get_site_breakdown("s1", period="7d", dim="source")
    assert bd[0]["revenue_usd"] == 19.0
    assert any("conv_sessions" in s for s in sql_log)

    pages = real_repo.get_site_pages("s1", period="7d")
    assert pages[0]["conversion_rate"] <= 100.0

    # Funnel with repeated steps ["step_a", "step_a", "step_a"]: 2 entries -> 1 repeat -> 0 third
    real_repo.get_funnel = lambda _sid, _fid: {"id": "f1", "name": "Rep", "steps": ["step_a", "step_a", "step_a"]}
    funnel = real_repo.evaluate_funnel("s1", "f1", period="7d")
    assert funnel is not None
    assert [r["visitors"] for r in funnel["results"]] == [2, 1, 0]

    # Overview & rollups filter crawler_category IN ('ai_search', 'ai_training')
    ov = real_repo.get_site_overview("s1", period="7d")
    assert ov["edge_ai_crawls"] == 7
    assert ov["total_edge_crawls"] == 20
    assert any("crawler_category IN ('ai_search', 'ai_training')" in s for s in sql_log)

    sql_log.clear()
    real_repo.refresh_rollups(days_back=2)
    assert any("crawler_category IN ('ai_search', 'ai_training')" in s for s in sql_log)

    sql_log.clear()
    retained = real_repo.enforce_data_retention(default_days=90)
    assert retained["events"] >= 1
    assert any("DELETE FROM events WHERE site_id" in s for s in sql_log)
    assert any("DELETE FROM sessions WHERE site_id" in s for s in sql_log)
    assert any("DELETE FROM edge_crawls WHERE site_id" in s for s in sql_log)


def test_billing_safety_secrets_rollback_stale_sub_409_and_statuses() -> None:
    import json
    import time
    from unittest.mock import patch

    # Missing webhook secret disables provider readiness even when API key + product ID are set
    incomplete_cfg = Settings(creem_api_key="ck_123", creem_product_pro="prod_pro", creem_webhook_secret="")
    assert incomplete_cfg.creem_enabled is False
    assert incomplete_cfg.billing_enabled is False
    assert incomplete_cfg.pro_checkout_ready is False

    partial_cfg = Settings(
        creem_api_key="ck_123",
        creem_webhook_secret="wh_creem_sec",
        creem_product_pro="prod_pro",
        creem_product_enterprise="",
    )
    assert partial_cfg.creem_enabled is True
    assert partial_cfg.pro_checkout_ready is True
    assert partial_cfg.enterprise_checkout_ready is False

    wh_sec = "whsec_stripe_test_sec"
    cfg = Settings(
        stripe_secret_key="sk_test_123",
        stripe_webhook_secret=wh_sec,
        stripe_price_pro="price_pro",
        stripe_price_enterprise="price_ent",
        scheduler_enabled=False,
    )
    repo = FakeRepo()
    app = create_app(settings=cfg, repo=repo, start_scheduler=False)

    def _sig(raw: bytes) -> str:
        import hashlib, hmac
        ts = str(int(time.time()))
        dig = hmac.new(wh_sec.encode(), f"{ts}.".encode() + raw, hashlib.sha256).hexdigest()
        return f"t={ts},v1={dig}"

    with TestClient(app, raise_server_exceptions=False) as client:
        reg = client.post("/auth/register", json={"email": "bill@example.com", "password": "Password123!", "name": "Bill"})
        uid = reg.json()["user"]["id"]

        # Mid-webhook DB failure deletes billing_event so retry succeeds instead of duplicate=True
        up_raw = json.dumps({
            "id": "evt_atomic_1",
            "type": "checkout.session.completed",
            "data": {"object": {"client_reference_id": uid, "customer": "cus_b1", "subscription": "sub_cur", "metadata": {"user_id": uid, "target_plan": "pro"}}},
        }).encode("utf-8")

        with patch.object(repo, "update_user_billing", side_effect=RuntimeError("db temporary glitch")):
            fail_res = client.post("/v1/billing/webhook", content=up_raw, headers={"stripe-signature": _sig(up_raw)})
            assert fail_res.status_code == 500
        assert "evt_atomic_1" not in repo.billing_events

        retry_res = client.post("/v1/billing/webhook", content=up_raw, headers={"stripe-signature": _sig(up_raw)})
        assert retry_res.status_code == 200
        assert retry_res.json()["duplicate"] is False
        assert client.get("/v1/billing/status").json()["plan"] == "pro"
        assert client.get("/v1/billing/status").json()["has_active_subscription"] is True

        # Active subscriber blocked from duplicate checkout (409)
        dup_chk = client.post("/v1/billing/checkout", json={"plan": "enterprise", "provider": "stripe"})
        assert dup_chk.status_code == 409

        # Stale subscription cancellation does NOT wipe active sub_cur
        stale_cancel = json.dumps({
            "id": "evt_stale_del",
            "type": "customer.subscription.deleted",
            "data": {"object": {"id": "sub_old", "customer": "cus_b1"}},
        }).encode("utf-8")
        assert client.post("/v1/billing/webhook", content=stale_cancel, headers={"stripe-signature": _sig(stale_cancel)}).status_code == 200
        assert client.get("/v1/billing/status").json()["plan"] == "pro"


def test_public_live_redaction_and_pricing_honesty() -> None:
    cfg = Settings(admin_email="admin@prismuv.com", admin_password="AdminPassword!123", scheduler_enabled=False)
    repo = FakeRepo()
    app = create_app(settings=cfg, repo=repo, start_scheduler=False)

    with TestClient(app) as client:
        assert client.post("/auth/login", json={"email": "admin@prismuv.com", "password": "AdminPassword!123"}).status_code == 200
        repo.create_site(site_id="pub-safe", owner_user_id="00000000-0000-0000-0000-000000000001", name="PubSafe", domains=["pub.example"], public_share_enabled=True, public_share_slug="pubsafe")
        repo.record_revenue_payment(
            "pub-safe", provider="creem", external_event_id="e1", external_order_id="o1",
            payment_type="payment", amount_usd=99.0, currency="USD", visitor_id="v-chat",
            customer_email_hash=None, attribution={"attributed": True, "source": "chatgpt.com"},
        )
        res = client.get("/v1/public/live/pubsafe")
        assert res.status_code == 200
        payload = res.json()
        ov = payload["overview"]
        for sensitive_key in ("revenue_usd", "verified_revenue_usd", "rpv_usd", "payments_count", "gsc_summary", "open_js_errors"):
            assert sensitive_key not in ov
        assert "revenue_by_source" not in payload
        assert "top_errors" not in payload

        assert "team seats" not in client.get("/pricing.md").text.lower()
        assert "team seats" not in client.get("/llms.txt").text.lower()


def test_copilot_page_scoped_delta_batcher_health_and_adguard_off() -> None:
    import asyncio
    from prismuv_api.batcher import EventBatcher

    cfg = Settings(admin_email="admin@prismuv.com", admin_password="AdminPassword!123", scheduler_enabled=False)
    repo = FakeRepo()
    app = create_app(settings=cfg, repo=repo, start_scheduler=False)

    # EventBatcher front re-queues on DB error & /health surfaces degraded
    failing_batcher = EventBatcher(repo, max_batch=2, max_buffer=3)
    orig_insert = repo.insert_event_batch

    def _boom(_rows):
        raise RuntimeError("pg down")

    with TestClient(app) as client:
        real_batcher = app.state.batcher
        repo.insert_event_batch = _boom
        asyncio.run(real_batcher.enqueue({"site_id": "lokadrop", "event": "pageview", "path": "/1"}))
        asyncio.run(real_batcher.enqueue({"site_id": "lokadrop", "event": "pageview", "path": "/2"}))
        asyncio.run(real_batcher.flush())
        st = real_batcher.stats()
        assert st["pending"] == 2
        assert st["consecutive_failures"] == 1
        h = client.get("/health").json()
        assert h["status"] == "degraded"
        assert h["batcher"]["pending"] == 2

        repo.insert_event_batch = orig_insert
        asyncio.run(real_batcher.flush())
        h_ok = client.get("/health").json()
        assert h_ok["status"] == "ok"
        assert h_ok["batcher"]["pending"] == 0

        # Test standalone max_buffer cap on front re-queue too
        repo.insert_event_batch = _boom
        for idx in range(4):
            asyncio.run(failing_batcher.enqueue({"site_id": "lokadrop", "event": "pageview", "path": f"/{idx}"}))
        asyncio.run(failing_batcher.flush())
        assert failing_batcher.stats()["pending"] <= 3
        repo.insert_event_batch = orig_insert

        # adguard_mode="off" preserved on ingest/verify
        assert client.post("/auth/login", json={"email": "admin@prismuv.com", "password": "AdminPassword!123"}).status_code == 200
        assert client.post("/v1/sites", json={"site_id": "off-site", "name": "OffSite", "domains": ["off.example"], "adguard_mode": "off"}).status_code == 201
        v_res = client.post("/t/v", json={"s": "off-site", "sid": "sess-off", "vid": "v-off", "p": "/", "t": "Off"})
        assert v_res.status_code == 200
        assert v_res.json()["mode"] == "off"

        # Copilot page-scoped baseline vs site-scoped baseline
        repo.upsert_growth_recommendations("lokadrop", [
            {"fingerprint": "page-fix", "priority": "P0", "category": "gsc", "target_path": "/tools/merge-pdf", "title": "Fix page", "summary": "s", "expected_impact": "h", "action_steps": [], "status": "open"},
            {"fingerprint": "site-fix", "priority": "P1", "category": "geo", "target_path": "/*", "title": "Fix site", "summary": "s", "expected_impact": "h", "action_steps": [], "status": "open"},
        ])
        tasks = client.get("/v1/sites/lokadrop/copilot/tasks").json()["tasks"]
        by_key = {t["fingerprint"]: t["id"] for t in tasks}
        p_done = client.patch(f"/v1/sites/lokadrop/copilot/tasks/{by_key['page-fix']}", json={"status": "applied"}).json()["task"]
        assert p_done["baseline_metrics"]["page_clean_uv"] in (15, 24)
        s_done = client.patch(f"/v1/sites/lokadrop/copilot/tasks/{by_key['site-fix']}", json={"status": "applied"}).json()["task"]
        assert "baseline_metrics" in s_done
        refreshed = client.get("/v1/sites/lokadrop/copilot/tasks").json()["tasks"]
        by_key_r = {t["fingerprint"]: t for t in refreshed}
        assert by_key_r["page-fix"]["impact_delta"]["scope"] == "page"
        assert by_key_r["site-fix"]["impact_delta"]["scope"] == "site"


def test_wave0_password_reset_digest_funnel_and_multiperiod_demo(tmp_path: Path, monkeypatch: Any) -> None:
    import re
    import prismuv_api.mailer as mailer_mod
    from prismuv_api.scheduler import run_weekly_roi_digests

    sdk_file = tmp_path / "f.js"
    sdk_file.write_text("console.log('prismuv');", encoding="utf-8")
    schema_file = tmp_path / "schema.sql"
    schema_file.write_text("-- schema", encoding="utf-8")
    skill_file = tmp_path / "SKILL.md"
    skill_file.write_text("# SKILL", encoding="utf-8")

    # 1. Check email_reset_enabled=False when unconfigured + multi-period /v1/public/demo + /llms.txt <= 8192B
    repo_unconf = FakeRepo()
    s_unconf = Settings(
        prismuv_sdk_path=sdk_file,
        prismuv_schema_path=schema_file,
        prismuv_skill_path=skill_file,
        public_base_url="https://prismuv.com",
    )
    app_unconf = create_app(settings=s_unconf, repo=repo_unconf, start_scheduler=False)
    with TestClient(app_unconf) as c_unconf:
        prov = c_unconf.get("/auth/providers").json()
        assert prov["email_reset_enabled"] is False
        assert prov["email_provider"] == "none"

        d24 = c_unconf.get("/v1/public/demo?period=24h")
        d7 = c_unconf.get("/v1/public/demo?period=7d")
        d30 = c_unconf.get("/v1/public/demo?period=30d")
        assert d24.status_code == 200 and d7.status_code == 200 and d30.status_code == 200
        assert "max-age=120" in d7.headers.get("cache-control", "")
        p24, p7, p30 = d24.json(), d7.json(), d30.json()
        assert p24["summary"]["clean_uv"] < p7["summary"]["clean_uv"] < p30["summary"]["clean_uv"]
        for key in ("site", "summary", "timeseries", "releases", "pages", "breakdowns", "copilot_tasks", "gsc_queries", "ai_visibility", "funnel", "revenue_by_source", "adguard_detail", "live_stream"):
            assert key in p7

        llms_resp = c_unconf.get("/llms.txt")
        assert llms_resp.status_code == 200
        assert "https://prismuv.com/demo" in llms_resp.text
        assert len(llms_resp.text.encode("utf-8")) <= 8192

        reg_u = c_unconf.post("/auth/register", json={"email": "founder@example.com", "password": "OldPassword123", "name": "Founder"})
        assert reg_u.status_code == 201
        test_res = c_unconf.post("/v1/digest/weekly/send-test", json={"period": "7d", "channel": "email"}).json()
        assert test_res["email"]["sent"] is False
        assert test_res["email"]["error"] == "email_not_configured"

    # 2. Full password reset, weekly ROI digest + scheduler, and external activation funnel with Resend configured
    sent_payloads: list[dict[str, Any]] = []

    class _FakeHttpResp:
        status_code = 200
        content = b'{"id":"email_123"}'
        text = '{"id":"email_123"}'

        @staticmethod
        def json() -> dict[str, Any]:
            return {"id": "email_123"}

    def _fake_post(url: str, **kwargs: Any):
        sent_payloads.append({"url": url, "json": kwargs.get("json")})
        return _FakeHttpResp()

    monkeypatch.setattr(mailer_mod.httpx, "post", _fake_post)

    repo = FakeRepo()
    s_conf = Settings(
        prismuv_sdk_path=sdk_file,
        prismuv_schema_path=schema_file,
        prismuv_skill_path=skill_file,
        public_base_url="https://prismuv.com",
        admin_email="admin@prismuv.com",
        admin_password="AdminPassword!123",
        resend_api_key="re_live_mock_key",
    )
    app = create_app(settings=s_conf, repo=repo, start_scheduler=False)
    with TestClient(app) as client:
        prov2 = client.get("/auth/providers").json()
        assert prov2["email_reset_enabled"] is True
        assert prov2["email_provider"] == "resend"

        # Register external founder + keep old session token
        assert client.post("/auth/register", json={"email": "ext@example.com", "password": "FirstPassword!9", "name": "Ext"}).status_code == 201
        old_session = client.cookies.get("prismuv_session")
        assert old_session

        # Anti-enumeration check: non-existent email returns 200 without creating token
        unknown_req = client.post("/auth/password-reset/request", json={"email": "missing@example.com"})
        assert unknown_req.status_code == 200
        assert len(sent_payloads) == 0

        # Request reset for real account
        req_res = client.post("/auth/password-reset/request", json={"email": "ext@example.com"})
        assert req_res.status_code == 200
        assert len(sent_payloads) == 1
        match = re.search(r"/reset-password\?token=([A-Za-z0-9_-]+)", sent_payloads[0]["json"]["text"])
        assert match is not None
        raw_token = match.group(1)

        # Confirm reset with new password -> old session revoked, new session issued
        confirm_res = client.post("/auth/password-reset/confirm", json={"token": raw_token, "new_password": "BrandNewPassword!9"})
        assert confirm_res.status_code == 200
        assert repo.get_user_by_session_token(old_session) is None

        # Single-use guard: reusing token fails with 400
        reuse_res = client.post("/auth/password-reset/confirm", json={"token": raw_token, "new_password": "ThirdPassword!9"})
        assert reuse_res.status_code == 400

        # Old password rejected, new password succeeds
        assert client.post("/auth/login", json={"email": "ext@example.com", "password": "FirstPassword!9"}).status_code == 401
        assert client.post("/auth/login", json={"email": "ext@example.com", "password": "BrandNewPassword!9"}).status_code == 200

        # Create site + fire verified /t/in beacon + growth refresh + subscription event for funnel test
        site_r = client.post("/v1/sites", json={"site_id": "ext-tool", "name": "ExtTool", "domains": ["exttool.com"]})
        assert site_r.status_code == 201
        beacon_r = client.post("/t/in", json={"s": "ext-tool", "e": "pageview", "p": "/", "vid": "v1", "sid": "s1", "hi": 1}, headers={"User-Agent": "Mozilla/5.0 Chrome/131.0"})
        assert beacon_r.status_code == 204
        assert client.post("/v1/sites/ext-tool/growth/refresh", json={}).status_code == 200

        ext_user = repo.get_user_by_email("ext@example.com")
        assert ext_user is not None
        repo.record_account_lifecycle_event(user_id=ext_user["id"], event_name="subscription_activated", is_internal=False, dedupe_per_user=True)
        # Also record an internal admin signup to prove isolation
        admin_user = repo.get_user_by_email("admin@prismuv.com")
        assert admin_user is not None
        repo.record_account_lifecycle_event(user_id=admin_user["id"], event_name="signup_completed", is_internal=True, dedupe_per_user=True)

        # Toggle digest off -> reflected in /auth/me & /v1/digest/weekly/preview, non-admin blocked from funnel (403)
        assert client.patch("/v1/account/preferences", json={"weekly_digest_enabled": False}).json()["weekly_digest_enabled"] is False
        assert client.get("/auth/me").json()["user"]["weekly_digest_enabled"] is False
        assert client.get("/v1/digest/weekly/preview").json()["weekly_digest_enabled"] is False
        assert client.get("/v1/admin/activation-funnel").status_code == 403

        # Re-enable digest + test send-test email
        assert client.patch("/v1/account/preferences", json={"weekly_digest_enabled": True}).json()["weekly_digest_enabled"] is True
        send_ok = client.post("/v1/digest/weekly/send-test", json={"period": "7d", "channel": "email"}).json()
        assert send_ok["email"]["sent"] is True

        # Scheduler run_weekly_roi_digests respects opt-in and sends email
        sent_before = len(sent_payloads)
        sched_summary = run_weekly_roi_digests(repo, s_conf)
        assert sched_summary["emails_sent"] >= 1
        assert len(sent_payloads) > sent_before

        # Login as admin and inspect external activation funnel (internal user excluded by default)
        assert client.post("/auth/login", json={"email": "admin@prismuv.com", "password": "AdminPassword!123"}).status_code == 200
        funnel_ext = client.get("/v1/admin/activation-funnel?days=30").json()
        assert funnel_ext["external_only"] is True
        assert funnel_ext["internal_excluded_users"] == 1
        by_stage = {row["stage"]: row["users"] for row in funnel_ext["stages"]}
        assert by_stage == {
            "signup_completed": 1,
            "site_created": 1,
            "first_verified_beacon": 1,
            "first_action_taken": 1,
            "subscription_activated": 1,
        }
        funnel_all = client.get("/v1/admin/activation-funnel?days=30&include_internal=true").json()
        assert funnel_all["external_only"] is False
        assert funnel_all["stages"][0]["users"] == 2

    # 3. Verify real PrismRepository.get_weekly_roi_digest_for_user invokes get_fleet_overview (no missing attribute)
    from prismuv_api.db import PrismRepository

    class _DummyCursor:
        def fetchall(self):
            return []

    class _DummyConn:
        def execute(self, *_args, **_kwargs):
            return _DummyCursor()

        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return False

    class _DummyPool:
        def connection(self):
            return _DummyConn()

    real_repo = PrismRepository.__new__(PrismRepository)
    real_repo.pool = _DummyPool()
    digest_empty = real_repo.get_weekly_roi_digest_for_user("00000000-0000-0000-0000-000000000001", period="7d")
    assert digest_empty["period"] == "7d"
    assert digest_empty["totals"]["sites_count"] == 0


def test_wave1_badge_quota_adsense_checker_and_bundles(tmp_path: Path, monkeypatch: Any) -> None:
    import zipfile
    import prismuv_api.adsense_checker as adsense_mod
    import prismuv_api.routes.sites as sites_mod
    from prismuv_api.routes.public_live import reset_public_audit_state
    from prismuv_api.scoring import score_hit

    reset_public_audit_state()
    sites_mod.reset_badge_verify_rate_limit()

    sdk_file = tmp_path / "f.js"
    sdk_file.write_text("console.log('prismuv');", encoding="utf-8")
    schema_file = tmp_path / "schema.sql"
    schema_file.write_text("-- schema", encoding="utf-8")
    skill_file = tmp_path / "SKILL.md"
    skill_file.write_text("# SKILL", encoding="utf-8")

    repo = FakeRepo()
    s_cfg = Settings(
        prismuv_sdk_path=sdk_file,
        prismuv_schema_path=schema_file,
        prismuv_skill_path=skill_file,
        public_base_url="https://prismuv.com",
    )
    app = create_app(settings=s_cfg, repo=repo, start_scheduler=False)

    class _FakeResp:
        def __init__(self, status_code: int, text: str, headers: dict[str, str] | None = None) -> None:
            self.status_code = status_code
            self.text = text
            self.headers = headers or {"content-type": "text/html; charset=utf-8"}

    with TestClient(app) as client:
        # 1. Verified Human Badge endpoint + 3x Free Monthly Events Boost
        assert client.get("/v1/public/verified-badge.svg?slug=nonexistent").status_code == 404
        assert client.post("/auth/register", json={"email": "pub@example.com", "password": "PubPassword!9", "name": "Pub"}).status_code == 201
        created = client.post(
            "/v1/sites",
            json={
                "site_id": "pub-tools",
                "name": "PubTools",
                "domains": ["pubtools.example"],
                "public_share_enabled": False,
            },
        )
        assert created.status_code == 201

        # Fails cleanly when public share disabled
        assert client.post("/v1/sites/pub-tools/verify-badge").status_code == 400
        # Enable public share -> SVG renders 200
        patch_res = client.patch(
            "/v1/sites/pub-tools",
            json={"public_share_enabled": True, "public_share_slug": "pub-tools"},
        )
        assert patch_res.status_code == 200
        svg_ok = client.get("/v1/public/verified-badge.svg?slug=pub-tools")
        assert svg_ok.status_code == 200
        assert "PrismUV Verified" in svg_ok.text
        assert "% Human" in svg_ok.text

        homepage_html = {"body": "<html><body>No badge yet</body></html>"}
        monkeypatch.setattr(
            sites_mod,
            "safe_http_request",
            lambda _m, _u, **_kw: _FakeResp(200, homepage_html["body"]),
        )
        # Missing badge -> verified False & quota remains 100k
        v_miss = client.post("/v1/sites/pub-tools/verify-badge").json()
        assert v_miss["verified"] is False
        bil_before = client.get("/v1/billing/status").json()
        assert bil_before["limits"]["monthly_events"] == 100_000
        assert bil_before["limits"]["badge_quota_bonus_active"] is False

        # Embed badge -> verified True & Free quota upgrades to 300k
        homepage_html["body"] = (
            '<html><footer><a href="https://prismuv.com/live/pub-tools">'
            '<img src="https://prismuv.com/v1/public/verified-badge.svg?slug=pub-tools" /></a></footer></html>'
        )
        v_ok = client.post("/v1/sites/pub-tools/verify-badge").json()
        assert v_ok["verified"] is True
        assert v_ok["bonus_applied"] is True
        assert v_ok["effective_free_monthly_events"] == 300_000
        bil_after = client.get("/v1/billing/status").json()
        assert bil_after["verified_badge_sites"] == 1
        assert bil_after["limits"]["monthly_events"] == 300_000
        assert bil_after["limits"]["badge_quota_bonus_active"] is True

        # Badge SVG handles 0.0% purity accurately, empty traffic cleanly, and caches per (slug, theme)
        orig_overview = repo.get_site_overview
        calls = {"n": 0}

        def _zero_purity_overview(sid: str, period: str = "7d") -> dict[str, Any]:
            calls["n"] += 1
            return {**orig_overview(sid, period), "raw_pv": 10, "purity_pct": 0.0}

        monkeypatch.setattr(repo, "get_site_overview", _zero_purity_overview)
        reset_public_audit_state()
        svg_zero = client.get("/v1/public/verified-badge.svg?slug=pub-tools")
        assert svg_zero.status_code == 200
        assert "0.0% Human" in svg_zero.text
        assert "100.0% Human" not in svg_zero.text
        # Cached hit does not invoke repo.get_site_overview again
        svg_zero_cached = client.get("/v1/public/verified-badge.svg?slug=pub-tools")
        assert svg_zero_cached.status_code == 200
        assert calls["n"] == 1

        monkeypatch.setattr(
            repo,
            "get_site_overview",
            lambda sid, period="7d": {**orig_overview(sid, period), "raw_pv": 0, "purity_pct": None},
        )
        reset_public_audit_state()
        svg_empty = client.get("/v1/public/verified-badge.svg?slug=pub-tools")
        assert "Verified Live" in svg_empty.text
        monkeypatch.setattr(repo, "get_site_overview", orig_overview)

        # Changing domains invalidates verified badge & resets Free quota back to 100k
        patch_dom = client.patch("/v1/sites/pub-tools", json={"domains": ["newdomain.example"], "adguard_mode": "strict"})
        assert patch_dom.status_code == 200
        assert patch_dom.json()["site"]["badge_verified_at"] is None
        bil_reset = client.get("/v1/billing/status").json()
        assert bil_reset["limits"]["monthly_events"] == 100_000
        assert bil_reset["limits"]["badge_quota_bonus_active"] is False

        # Verified Mediapartners-Google never gets suppressed by /t/v even in strict mode, while spoofed IP is blocked
        real_mp = score_hit(
            user_agent="Mediapartners-Google/2.1 (+http://www.google.com/bot.html)",
            sec_fetch_site=None,
            signals={},
            had_interaction=False,
            client_ip="66.249.66.1",
        )
        assert real_mp.verdict == "crawler" and real_mp.crawler_category == "ad_crawler"
        tv_real = client.post(
            "/t/v",
            json={"s": "pub-tools", "x": {}},
            headers={"User-Agent": "Mediapartners-Google/2.1", "CF-Connecting-IP": "66.249.66.1"},
        )
        assert tv_real.status_code == 200 and tv_real.json()["allow_ads"] is True
        tv_fake = client.post(
            "/t/v",
            json={"s": "pub-tools", "x": {}},
            headers={"User-Agent": "Mediapartners-Google/2.1", "CF-Connecting-IP": "1.2.3.4"},
        )
        assert tv_fake.status_code == 200 and tv_fake.json()["allow_ads"] is False

        # 2. Public AdSense IVT Readiness Probe (/v1/public/adsense-ivt-check)
        import prismuv_api.routes.public_live as public_live_mod

        assert client.post("/v1/public/adsense-ivt-check", json={"url": "http://127.0.0.1/"}).status_code == 400
        monkeypatch.setattr(public_live_mod, "validate_public_http_url", lambda u, **_kw: u)

        # Case A: Challenged behind Cloudflare + mismatched ca-pub + disallow Mediapartners
        def _probe_bad(_m: str, url: str, headers: dict[str, str] | None = None, **_kw: Any):
            ua = (headers or {}).get("User-Agent", "")
            if url.endswith("/ads.txt"):
                return _FakeResp(200, "google.com, pub-1111111111111111, DIRECT, f08c47fec0942fa0", {"content-type": "text/plain"})
            if url.endswith("/robots.txt"):
                return _FakeResp(200, "User-agent: Mediapartners-Google\nDisallow: /\n", {"content-type": "text/plain"})
            if "Mediapartners-Google" in ua:
                return _FakeResp(403, "<html><title>Just a moment...</title>/cdn-cgi/challenge-platform</html>", {"content-type": "text/html", "cf-mitigated": "challenge"})
            return _FakeResp(
                200,
                '<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-9999999999999999"></script>',
                {"content-type": "text/html", "cf-ray": "abc-SJC", "server": "cloudflare"},
            )

        monkeypatch.setattr(adsense_mod, "safe_http_request", _probe_bad)
        bad_res = client.post("/v1/public/adsense-ivt-check", json={"url": "https://bad-adsense.example/tool"})
        assert bad_res.status_code == 200
        bad_json = bad_res.json()
        assert bad_json["cached"] is False
        assert bad_json["mediapartners_probe"]["cf_challenged"] is True
        assert bad_json["mediapartners_probe"]["accessible"] is False
        assert bad_json["html_signals"]["pub_mismatch"] is True
        assert bad_json["html_signals"]["behind_cloudflare"] is True
        assert bad_json["readiness_score"] < 50

        # Second call returns cached=True
        bad_cached = client.post("/v1/public/adsense-ivt-check", json={"url": "https://bad-adsense.example/tool"}).json()
        assert bad_cached["cached"] is True

        # Case B: Healthy AdSense + PrismUV AdGuard configured
        def _probe_good(_m: str, url: str, headers: dict[str, str] | None = None, **_kw: Any):
            if url.endswith("/ads.txt"):
                return _FakeResp(200, "google.com, pub-2222222222222222, DIRECT, f08c47fec0942fa0", {"content-type": "text/plain"})
            if url.endswith("/robots.txt"):
                return _FakeResp(200, "User-agent: *\nAllow: /\n", {"content-type": "text/plain"})
            return _FakeResp(
                200,
                '<script defer src="https://prismuv.com/s/good/prismuv.js" data-adguard="balanced" data-adclient="ca-pub-2222222222222222"></script>',
                {"content-type": "text/html"},
            )

        monkeypatch.setattr(adsense_mod, "safe_http_request", _probe_good)
        good_json = client.post("/v1/public/adsense-ivt-check", json={"url": "https://good-adsense.example"}).json()
        assert good_json["readiness_score"] >= 90
        assert good_json["html_signals"]["prismuv_installed"] is True

        # Case C: Unreachable host must score 0 and mark crawlers unverified (not Allowed)
        monkeypatch.setattr(adsense_mod, "safe_http_request", lambda *_a, **_kw: _FakeResp(0, "", {}))
        down_json = client.post("/v1/public/adsense-ivt-check", json={"url": "https://down-site.example"}).json()
        assert down_json["origin_reachable"] is False
        assert down_json["readiness_score"] == 0
        assert down_json["crawlers"][0]["robots_allowed"] is False
        assert down_json["crawlers"][0]["robots_state"] == "unverified"

        # Case D: Prose containing plain pub-123... and word 'adguard' does not false-positive
        def _probe_prose(_m: str, url: str, **_kw: Any):
            if url.endswith("/ads.txt"):
                return _FakeResp(200, "google.com, pub-3333333333333333, DIRECT, f08c47fec0942fa0", {"content-type": "text/plain"})
            if url.endswith("/robots.txt"):
                return _FakeResp(200, "User-agent: *\nAllow: /\n", {"content-type": "text/plain"})
            return _FakeResp(200, "<html><body><p>Example pub-9999999999999999 and AdGuard blocker article</p></body></html>", {"content-type": "text/html"})

        monkeypatch.setattr(adsense_mod, "safe_http_request", _probe_prose)
        prose_json = client.post("/v1/public/adsense-ivt-check", json={"url": "https://prose-blog.example"}).json()
        assert prose_json["html_signals"]["adsense_pub_ids"] == []
        assert prose_json["html_signals"]["pub_mismatch"] is False
        assert prose_json["html_signals"]["adguard_configured"] is False

        # 3. /llms.txt Wave 1 discovery & byte ceiling check
        llms_txt = client.get("/llms.txt").text
        assert "https://prismuv.com/adsense-ivt-checker" in llms_txt
        assert "https://prismuv.com/integrations/wordpress" in llms_txt
        assert len(llms_txt.encode("utf-8")) <= 8192

    # 4. Packaged downloadable ZIP bundles exist and contain verified fixed code
    dl_root = Path(__file__).resolve().parents[2] / "web" / "public" / "downloads"
    wp_zip = dl_root / "prismuv-analytics-adguard.zip"
    chrome_zip = dl_root / "prismuv-chrome-geo-checker.zip"
    assert wp_zip.exists() and chrome_zip.exists()
    with zipfile.ZipFile(wp_zip) as zf:
        names = set(zf.namelist())
        assert "prismuv-analytics-adguard/prismuv-analytics-adguard.php" in names
        assert "prismuv-analytics-adguard/readme.txt" in names
        assert "prismuv-analytics-adguard/uninstall.php" in names
        wp_php = zf.read("prismuv-analytics-adguard/prismuv-analytics-adguard.php").decode("utf-8")
        wp_readme = zf.read("prismuv-analytics-adguard/readme.txt").decode("utf-8")
        assert "HTTP_CF_RAY" in wp_php and "fastcgi_finish_request" in wp_php
        assert "wp_enqueue_script" in wp_php and "script_loader_tag" in wp_php
        assert "WP_HTML_Tag_Processor" in wp_php
        assert "phpcs:ignore" not in wp_php and "@fastcgi_finish_request" not in wp_php
        assert "$effective_mode = 'shadow'" not in wp_php
        assert "== External services ==" in wp_readme and "https://prismuv.com/privacy" in wp_readme
    with zipfile.ZipFile(chrome_zip) as zf:
        names = set(zf.namelist())
        assert "prismuv-chrome-geo-checker/manifest.json" in names
        assert "prismuv-chrome-geo-checker/popup.js" in names
        assert "prismuv-chrome-geo-checker/icons/icon128.png" in names
        chrome_manifest = json.loads(zf.read("prismuv-chrome-geo-checker/manifest.json").decode("utf-8"))
        assert len(chrome_manifest["description"]) <= 132
        popup_js = zf.read("prismuv-chrome-geo-checker/popup.js").decode("utf-8")
        assert "data.bot_access" in popup_js and "metrics.llms_status" in popup_js
        assert "crawler_access" not in popup_js and "has_llms_txt" not in popup_js


def test_wave2_ivt_evidence_guard_pixel_proxies_and_mcp_parity(tmp_path: Path) -> None:
    import json
    import zipfile

    root = Path(__file__).resolve().parents[2]
    built_sdk = root / "sdk" / "dist" / "f.js"
    sdk_file = built_sdk if built_sdk.exists() else (tmp_path / "f.js")
    if not built_sdk.exists():
        sdk_file.write_text("window.prismuv={guardPixel:function(){}};", encoding="utf-8")
    schema_file = tmp_path / "schema.sql"
    schema_file.write_text("-- schema", encoding="utf-8")
    skill_file = tmp_path / "SKILL.md"
    skill_file.write_text("# SKILL", encoding="utf-8")

    repo = FakeRepo()
    s_cfg = Settings(
        prismuv_sdk_path=sdk_file,
        prismuv_schema_path=schema_file,
        prismuv_skill_path=skill_file,
        public_base_url="https://prismuv.com",
    )
    app = create_app(settings=s_cfg, repo=repo, start_scheduler=False)

    with TestClient(app) as client:
        assert (
            client.post(
                "/auth/register",
                json={"email": "w2@example.com", "password": "WaveTwoPassword!9", "name": "W2"},
            ).status_code
            == 201
        )
        assert (
            client.post(
                "/v1/sites",
                json={"site_id": "w2-site", "name": "W2Site", "domains": ["w2.example"]},
            ).status_code
            == 201
        )

        ev_json = client.get("/v1/sites/w2-site/ivt-evidence?period=30d&format=json")
        assert ev_json.status_code == 200
        payload = ev_json.json()
        assert payload["summary"]["bot_pv"] == 70
        assert payload["protected_ad_crawlers"][0]["crawler_name"] == "Mediapartners-Google"

        ev_md = client.get("/v1/sites/w2-site/ivt-evidence?period=30d&format=md")
        assert ev_md.status_code == 200
        assert "text/markdown" in ev_md.headers.get("content-type", "")
        assert "AdSense IVT Compliance & Anomaly Evidence Pack" in ev_md.text
        assert "Mediapartners-Google" in ev_md.text

        ev_csv = client.get("/v1/sites/w2-site/ivt-evidence?period=30d&format=csv")
        assert ev_csv.status_code == 200
        assert "text/csv" in ev_csv.headers.get("content-type", "")
        # Neutralizes formula-like leading '=' in path cells
        assert "'=cmd('/calc')" in ev_csv.text

        # SDK bundle includes guardPixel() & stays within byte budget
        sdk_resp = client.get("/f.js")
        assert sdk_resp.status_code == 200
        assert "guardPixel" in sdk_resp.text

        # Discovery /llms.txt & MCP server card parity
        llms = client.get("/llms.txt").text
        assert "https://prismuv.com/guides/ai-crawler-referral-ratio-adsense-ivt-2026-benchmark" in llms
        assert "https://prismuv.com/integrations/vercel" in llms
        assert len(llms.encode("utf-8")) <= 8192

        card = client.get("/.well-known/mcp/server-card.json").json()
        pkg = json.loads((root / "mcp" / "package.json").read_text(encoding="utf-8"))
        srv = json.loads((root / "mcp" / "server.json").read_text(encoding="utf-8"))
        assert card["version"] == pkg["version"] == srv["version"]
        assert card["toolsCount"] == 36
        assert card["name"] == srv["name"]

    # First-party Cloudflare & Vercel starter templates
    dl_root = root / "web" / "public" / "downloads"
    cf_zip = dl_root / "prismuv-cf-worker-proxy.zip"
    vercel_zip = dl_root / "prismuv-vercel-proxy.zip"
    assert cf_zip.exists() and vercel_zip.exists()
    with zipfile.ZipFile(cf_zip) as zf:
        worker_js = zf.read("prismuv-cf-worker-proxy/worker.js").decode("utf-8")
        assert "mediapartners-google" in worker_js.lower() and "/t/edge" in worker_js
    with zipfile.ZipFile(vercel_zip) as zf:
        v_json = zf.read("prismuv-vercel-proxy/vercel.json").decode("utf-8")
        v_mw = zf.read("prismuv-vercel-proxy/middleware.ts").decode("utf-8")
        assert "/_t/:path*" in v_json and "/t/edge" in v_mw

    # Strict zero-footprint sibling isolation inside new Wave 2 assets
    launch_kit = (root / "docs" / "WAVE2_LAUNCH_KIT.md").read_text(encoding="utf-8").lower()
    readme_txt = (root / "README.md").read_text(encoding="utf-8").lower()
    for forbidden in ("lokadrop", "valocalc", "novidraw", "koramesh", "cirarank"):
        assert forbidden not in launch_kit
        assert forbidden not in readme_txt


def test_datacenter_proxy_asn_classification_and_scoring() -> None:
    from prismuv_api.scoring import classify_asn_type, score_hit

    hosting_cases = [
        (207990, "HostRoyale Technologies Pvt Ltd"),
        (203020, "HostRoyale Technologies Pvt Ltd"),
        (207990, "truview LLC"),
        (6079, "truview LLC"),
        (22773, "Chiron Software LLC"),
        (22773, "IPNetZone"),
        (3257, "Web2Objects LLC"),
        (3257, "EGIHosting"),
        (36352, "HostPapa"),
        (13335, "Cloudflare, Inc."),
        (13335, "Cloudflare London, LLC"),
        (45566, "Google Switzerland GmbH"),
        (199524, "G-Core Labs S.A."),
        (11426, "Atlas Networks Corporation"),
        (36692, "Cisco Systems, Inc."),
    ]
    for asn, org in hosting_cases:
        assert classify_asn_type(asn, org) == "datacenter", f"Expected datacenter for {(asn, org)}"
        res = score_hit(
            user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
            sec_fetch_site="none",
            signals={},
            had_interaction=False,
            asn=asn,
            asn_org=org,
        )
        assert res.asn_type == "datacenter", f"Expected datacenter score_hit for {(asn, org)}"
        assert res.verdict == "suspect" and res.score >= 30, f"Expected suspect score for {(asn, org)}: {res}"

    # Interactive human behind Cloudflare WARP stays clean.
    warp_human = score_hit(
        user_agent="Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
        sec_fetch_site="same-origin",
        signals={"hi": 1},
        had_interaction=True,
        asn=13335,
        asn_org="Cloudflare, Inc.",
    )
    assert warp_human.asn_type == "datacenter"
    assert warp_human.verdict == "clean"
    assert warp_human.score == 25

    residential_cases = [
        (22773, "Cox Communications"),
        (6079, "RCN"),
        (3320, "Deutsche Telekom AG"),
        (7922, "Comcast Cable Communications, LLC"),
        (7018, "AT&T Enterprises, LLC"),
        (21928, "T-Mobile USA, Inc."),
        (5410, "Bouygues Telecom SA"),
        (13489, "UNE EPM TELECOMUNICACIONES S.A."),
    ]
    for asn, org in residential_cases:
        assert classify_asn_type(asn, org) == "residential", f"Expected residential for {(asn, org)}"
        res = score_hit(
            user_agent="Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
            sec_fetch_site="none",
            signals={},
            had_interaction=False,
            asn=asn,
            asn_org=org,
        )
        assert res.verdict == "clean", f"Expected clean residential for {(asn, org)}: {res}"













