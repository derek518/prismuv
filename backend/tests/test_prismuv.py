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

    def bootstrap_default_site(self, *, owner_user_id: str, site_id: str, name: str, domains: list[str], public_share_slug: str) -> None:
        if site_id not in self.sites:
            self.sites[site_id] = {
                "site_id": site_id,
                "owner_user_id": owner_user_id,
                "name": name,
                "domains": domains,
                "timezone": "UTC",
                "group_tag": "Tools",
                "adguard_mode": "shadow",
                "adguard_config": {},
                "adclient": "",
                "public_share_slug": public_share_slug,
                "public_share_enabled": True,
                "primary_goal_event": "tool_run_success",
                "autosite_sync_enabled": True,
                "status": "active",
            }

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

    def record_js_error(self, **kwargs: Any) -> None:
        self.js_errors.append(kwargs)

    def record_edge_crawl(self, **kwargs: Any) -> None:
        self.edge_crawls.append(kwargs)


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
    cfg = Settings(
        admin_email="owner@prismuv.com",
        admin_password="dev-password-123",
        scheduler_enabled=False,
        prismuv_sdk_path=sdk_file,
        edge_ingest_secret="edge-sec",
    )
    repo = FakeRepo()
    app = create_app(settings=cfg, repo=repo, start_scheduler=False)

    with TestClient(app) as client:
        assert client.get("/health").json()["status"] == "ok"
        assert client.get("/auth/providers").json()["admin_login"] is True
        assert client.get("/v1/public/demo").status_code == 200
        assert "prism" in client.get("/f.js").text

        # Auth login
        bad = client.post("/auth/login", json={"email": "owner@prismuv.com", "password": "wrong"})
        assert bad.status_code == 401
        ok = client.post("/auth/login", json={"email": "owner@prismuv.com", "password": "dev-password-123"})
        assert ok.status_code == 200

        # AdGuard verdict text/plain
        v_resp = client.post(
            "/t/v",
            content=json.dumps({"s": "lokadrop", "x": {"wd": 1}}),
            headers={"content-type": "text/plain"},
        )
        assert v_resp.status_code == 200
        assert v_resp.json()["shadow"] is True
        assert v_resp.json()["allow_ads"] is True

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

        # API token creation & bearer auth
        tok_res = client.post("/v1/tokens", json={"name": "MCP Test", "site_id": "lokadrop"})
        assert tok_res.status_code == 201
        raw_tok = tok_res.json()["plaintext"]
        client.post("/auth/logout")
        sites_res = client.get("/v1/sites", headers={"Authorization": f"Bearer {raw_tok}"})
        assert sites_res.status_code == 200
        assert sites_res.json()["sites"][0]["site_id"] == "lokadrop"
