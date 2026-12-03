from __future__ import annotations

import json
from datetime import datetime, timezone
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
                "adclient": "",
                "public_share_slug": public_share_slug,
                "public_share_enabled": True,
                "primary_goal_event": primary_goal_event,
                "autosite_sync_enabled": True,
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
        }
        self.users[clean_email] = u
        return u

    def get_user_by_email(self, email: str) -> dict[str, Any] | None:
        return self.users.get(email.lower())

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

    def create_api_token(self, *, user_id: str, name: str, token_prefix: str, token_hash: str, site_id: str | None = None, scope: str = "read") -> dict[str, Any]:
        tok = {
            "id": "tok-1",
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

    def list_sites_for_user(self, user_id: str) -> list[dict[str, Any]]:
        return [s for s in self.sites.values() if s["owner_user_id"] == user_id]

    def get_site(self, site_id: str) -> dict[str, Any] | None:
        return self.sites.get(site_id)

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

    def get_fleet_geo_map(self, user_id: str, period: str = "7d") -> list[dict[str, Any]]:
        return [{"country": "US", "clean_uv": 24, "raw_pv": 30, "bot_pv": 2, "edge_crawls": 4}]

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
    assert wd.verdict == "crawler" or wd.score == 100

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

        # API token creation & bearer auth (read-only + write scopes)
        tok_res = client.post("/v1/tokens", json={"name": "MCP Read", "site_id": "lokadrop", "scope": "read"})
        assert tok_res.status_code == 201
        raw_tok = tok_res.json()["plaintext"]
        w_res = client.post("/v1/tokens", json={"name": "MCP Write", "site_id": "lokadrop", "scope": "write"})
        assert w_res.status_code == 201
        write_tok = w_res.json()["plaintext"]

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
                headers=wh_hdr,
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
                headers=wh_hdr,
            ).status_code == 400

        with patch(
            "prismuv_api.security.socket.getaddrinfo",
            return_value=[(_socket.AF_INET, _socket.SOCK_STREAM, 6, "", ("162.159.135.232", 443))],
        ):
            w_create = client.post("/v1/webhooks", json={"name": "Discord Alert", "url": "https://discord.com/api/webhooks/1/2", "channel_type": "discord"}, headers=wh_hdr)
        assert w_create.status_code == 201
        wid = w_create.json()["webhook"]["id"]
        assert client.patch(f"/v1/webhooks/{wid}", json={"enabled": False}, headers=wh_hdr).json()["webhook"]["enabled"] is False
        assert client.delete(f"/v1/webhooks/{wid}", headers=wh_hdr).status_code == 200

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
