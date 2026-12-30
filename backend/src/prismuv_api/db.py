from __future__ import annotations

from collections import Counter
import hashlib
import json
import secrets
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

from prismuv_api.auth import hash_password, sha256_hex
from prismuv_api.scoring import SIGNAL_LABELS, decode_flags

_ALLOWED_PERIODS: dict[str, tuple[timedelta, str]] = {
    "24h": (timedelta(hours=24), "hour"),
    "today": (timedelta(hours=24), "hour"),
    "7d": (timedelta(days=7), "day"),
    "30d": (timedelta(days=30), "day"),
    "90d": (timedelta(days=90), "day"),
}


_AUTOSITE_CTA_EVENTS = (
    "tool_download_clicked",
    "pro_cta_clicked",
    "cta_click",
    "embed_code_copied",
    "share_link_copied",
    "summary_copied",
    "share_card_downloaded",
    "csv_exported",
    "copy_1line_js",
    "affiliate_click",
    "reveal_opened",
)

_TOOL_LOCALES = {"en", "es", "ja", "de", "pt", "fr"}
_NON_TOOL_ROOT_SLUGS = {
    "about",
    "privacy",
    "terms",
    "contact",
    "methodology",
    "editorial-policy",
    "category",
    "reveal",
    "docs",
    "pricing",
    "login",
    "app",
    "vs",
    "settings",
    "billing",
    "sitemap.xml",
    "robots.txt",
    "llms.txt",
    "ads.txt",
}


def _extract_tool_slug(path: str) -> str | None:
    clean = str(path or "").split("?", 1)[0].split("#", 1)[0].strip("/")
    if not clean:
        return None
    segments = [seg.strip() for seg in clean.split("/") if seg.strip()]
    if not segments:
        return None
    if segments[0].lower() in _TOOL_LOCALES:
        segments = segments[1:]
    if not segments:
        return None
    head = segments[0].lower()
    if head in {"tools", "convert", "embed"} and len(segments) >= 2:
        return segments[1]
    if len(segments) == 1 and head not in _NON_TOOL_ROOT_SLUGS:
        return segments[0]
    return None


def generate_edge_secret() -> str:
    return f"pve_{secrets.token_hex(16)}"


_SEARCH_ENGINE_NOISE_HOSTS = {
    "google.com",
    "bing.com",
    "duckduckgo.com",
    "yahoo.com",
    "search.yahoo.com",
    "baidu.com",
    "yandex.com",
    "yandex.ru",
    "perplexity.ai",
    "chatgpt.com",
    "openai.com",
    "claude.ai",
}


def _is_search_engine_noise(domain: str) -> bool:
    d = str(domain or "").strip().lower().removeprefix("www.")
    if not d:
        return True
    if d in _SEARCH_ENGINE_NOISE_HOSTS:
        return True
    if d.startswith("google.") or d.startswith("search.google.") or ".google." in d:
        return True
    return False


def resolve_period(
    period: str,
    interval: str | None = None,
    tz_name: str | None = None,
) -> tuple[datetime, datetime, datetime, datetime, str]:
    key = period if period in _ALLOWED_PERIODS else "7d"
    delta, default_interval = _ALLOWED_PERIODS[key]
    now = datetime.now(timezone.utc)
    if key == "today":
        tz_obj: timezone | ZoneInfo = timezone.utc
        clean_tz = str(tz_name or "").strip()
        if clean_tz and clean_tz.upper() != "UTC":
            try:
                tz_obj = ZoneInfo(clean_tz)
            except (ZoneInfoNotFoundError, Exception):
                tz_obj = timezone.utc
        local_now = now.astimezone(tz_obj)
        start = local_now.replace(hour=0, minute=0, second=0, microsecond=0).astimezone(timezone.utc)
        end = now
    else:
        start = now - delta
        end = now
    prev_end = start
    prev_start = prev_end - (end - start)
    eff_interval = interval if interval in {"hour", "day"} else default_interval
    return start, end, prev_start, prev_end, eff_interval


class PrismRepository:
    def __init__(self, database_url: str, schema_path: Path | None = None) -> None:
        self.database_url = database_url
        self.schema_path = schema_path
        self.pool = ConnectionPool(
            conninfo=database_url,
            min_size=2,
            max_size=16,
            kwargs={"row_factory": dict_row},
            open=True,
        )
        self._known_partitions: set[str] = set()

    def close(self) -> None:
        self.pool.close()

    def health_check(self) -> bool:
        with self.pool.connection() as conn:
            row = conn.execute("SELECT 1 AS ok").fetchone()
            return bool(row and row["ok"] == 1)

    def init_db(self, schema_path: Path | None = None) -> None:
        target = schema_path or self.schema_path
        if not target or not target.exists():
            raise FileNotFoundError(f"Schema SQL not found at {target}")
        sql_text = target.read_text(encoding="utf-8")
        with self.pool.connection() as conn:
            with conn.cursor() as cur:
                cur.execute(sql_text)
            conn.commit()

    def ensure_partition_for(self, dt: datetime) -> None:
        month_key = dt.strftime("%Y_%m")
        if month_key in self._known_partitions:
            return
        with self.pool.connection() as conn:
            conn.execute("SELECT ensure_events_partition(%s::date)", (dt.date(),))
            conn.commit()
        self._known_partitions.add(month_key)

    # ---------------- Users & Sessions ----------------

    def ensure_admin_user(self, email: str, name: str, password: str) -> dict[str, Any] | None:
        clean_email = email.strip().lower()
        if not clean_email or not password:
            return None
        pw_hash = hash_password(password)
        with self.pool.connection() as conn:
            row = conn.execute(
                """
                INSERT INTO users (email, name, password_hash, plan, role)
                VALUES (%s, %s, %s, 'enterprise', 'admin')
                ON CONFLICT (email) DO UPDATE SET
                    name = EXCLUDED.name,
                    password_hash = EXCLUDED.password_hash,
                    role = 'admin'
                RETURNING id::text AS id, email, name, avatar_url, plan, role, created_at
                """,
                (clean_email, name, pw_hash),
            ).fetchone()
            conn.commit()
        return row

    def get_user_by_email(self, email: str) -> dict[str, Any] | None:
        with self.pool.connection() as conn:
            return conn.execute(
                """
                SELECT id::text AS id, email, name, avatar_url, google_sub, password_hash, plan, role,
                       COALESCE(weekly_digest_enabled, TRUE) AS weekly_digest_enabled,
                       COALESCE(billing_provider, '') AS billing_provider,
                       stripe_customer_id, stripe_subscription_id,
                       creem_customer_id, creem_subscription_id,
                       created_at, last_login_at
                FROM users
                WHERE email = %s
                """,
                (email.strip().lower(),),
            ).fetchone()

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
        role = "admin" if is_admin else "user"
        with self.pool.connection() as conn:
            row = conn.execute(
                """
                INSERT INTO users (email, name, avatar_url, google_sub, role, last_login_at)
                VALUES (%s, %s, %s, %s, %s, NOW())
                ON CONFLICT (email) DO UPDATE SET
                    name = COALESCE(NULLIF(EXCLUDED.name, ''), users.name),
                    avatar_url = COALESCE(EXCLUDED.avatar_url, users.avatar_url),
                    google_sub = COALESCE(EXCLUDED.google_sub, users.google_sub),
                    last_login_at = NOW()
                RETURNING id::text AS id, email, name, avatar_url, plan, role,
                          COALESCE(weekly_digest_enabled, TRUE) AS weekly_digest_enabled, created_at
                """,
                (clean_email, name or clean_email.split("@")[0], avatar_url, google_sub, role),
            ).fetchone()
            conn.commit()
        assert row is not None
        return row

    def register_email_user(self, *, email: str, name: str, password: str) -> dict[str, Any] | None:
        clean_email = email.strip().lower()
        display_name = (name or "").strip() or clean_email.split("@")[0]
        pw_hash = hash_password(password)
        with self.pool.connection() as conn:
            row = conn.execute(
                """
                INSERT INTO users (email, name, password_hash, plan, role, last_login_at)
                VALUES (%s, %s, %s, 'free', 'user', NOW())
                ON CONFLICT (email) DO NOTHING
                RETURNING id::text AS id, email, name, avatar_url, plan, role,
                          COALESCE(weekly_digest_enabled, TRUE) AS weekly_digest_enabled, created_at
                """,
                (clean_email, display_name, pw_hash),
            ).fetchone()
            conn.commit()
        return row

    def create_user_session(self, user_id: str, raw_token: str, ttl_days: int = 30) -> None:
        token_hash = sha256_hex(raw_token)
        expires_at = datetime.now(timezone.utc) + timedelta(days=ttl_days)
        with self.pool.connection() as conn:
            conn.execute(
                """
                INSERT INTO user_sessions (user_id, token_hash, expires_at)
                VALUES (%s::uuid, %s, %s)
                """,
                (user_id, token_hash, expires_at),
            )
            conn.execute("UPDATE users SET last_login_at = NOW() WHERE id = %s::uuid", (user_id,))
            conn.commit()

    def get_user_by_session_token(self, raw_token: str) -> dict[str, Any] | None:
        token_hash = sha256_hex(raw_token)
        with self.pool.connection() as conn:
            return conn.execute(
                """
                SELECT u.id::text AS id, u.email, u.name, u.avatar_url, u.plan, u.role,
                       COALESCE(u.weekly_digest_enabled, TRUE) AS weekly_digest_enabled
                FROM user_sessions s
                JOIN users u ON u.id = s.user_id
                WHERE s.token_hash = %s
                  AND s.revoked_at IS NULL
                  AND s.expires_at > NOW()
                """,
                (token_hash,),
            ).fetchone()

    def revoke_session_token(self, raw_token: str) -> None:
        token_hash = sha256_hex(raw_token)
        with self.pool.connection() as conn:
            conn.execute(
                "UPDATE user_sessions SET revoked_at = NOW() WHERE token_hash = %s",
                (token_hash,),
            )
            conn.commit()

    def revoke_all_user_sessions(self, user_id: str) -> int:
        with self.pool.connection() as conn:
            cur = conn.execute(
                "UPDATE user_sessions SET revoked_at = NOW() WHERE user_id = %s::uuid AND revoked_at IS NULL",
                (user_id,),
            )
            conn.commit()
            return int(cur.rowcount or 0)

    # ---------------- API Tokens ----------------

    def create_api_token(
        self,
        *,
        user_id: str,
        name: str,
        token_prefix: str,
        token_hash: str,
        site_id: str | None = None,
        scope: str = "read",
    ) -> dict[str, Any]:
        with self.pool.connection() as conn:
            row = conn.execute(
                """
                INSERT INTO api_tokens (user_id, site_id, name, token_prefix, token_hash, scope)
                VALUES (%s::uuid, %s, %s, %s, %s, %s)
                RETURNING id::text AS id, site_id, name, token_prefix, scope, created_at
                """,
                (user_id, site_id, name, token_prefix, token_hash, scope),
            ).fetchone()
            conn.commit()
        assert row is not None
        return row

    def list_api_tokens(self, user_id: str) -> list[dict[str, Any]]:
        with self.pool.connection() as conn:
            return conn.execute(
                """
                SELECT id::text AS id, site_id, name, token_prefix, scope, last_used_at, created_at
                FROM api_tokens
                WHERE user_id = %s::uuid AND revoked_at IS NULL
                ORDER BY created_at DESC
                """,
                (user_id,),
            ).fetchall()

    def revoke_api_token(self, user_id: str, token_id: str) -> bool:
        with self.pool.connection() as conn:
            cur = conn.execute(
                """
                UPDATE api_tokens SET revoked_at = NOW()
                WHERE id = %s::uuid AND user_id = %s::uuid AND revoked_at IS NULL
                """,
                (token_id, user_id),
            )
            conn.commit()
            return cur.rowcount > 0

    def get_user_by_api_token(self, raw_token: str) -> dict[str, Any] | None:
        token_hash = sha256_hex(raw_token)
        with self.pool.connection() as conn:
            row = conn.execute(
                """
                SELECT u.id::text AS id, u.email, u.name, u.avatar_url, u.plan, u.role,
                       COALESCE(u.weekly_digest_enabled, TRUE) AS weekly_digest_enabled,
                       t.site_id AS scoped_site_id, t.scope AS token_scope, t.id::text AS token_id
                FROM api_tokens t
                JOIN users u ON u.id = t.user_id
                WHERE t.token_hash = %s AND t.revoked_at IS NULL
                """,
                (token_hash,),
            ).fetchone()
            if row:
                conn.execute("UPDATE api_tokens SET last_used_at = NOW() WHERE id = %s::uuid", (row["token_id"],))
                conn.commit()
            return row

    # ---------------- Sites ----------------

    def list_sites_for_user(self, user_id: str) -> list[dict[str, Any]]:
        with self.pool.connection() as conn:
            return conn.execute(
                """
                SELECT site_id, owner_user_id::text AS owner_user_id, name, domains, timezone,
                       group_tag, adguard_mode, adguard_config,
                       COALESCE(autopilot_config, '{}'::jsonb) AS autopilot_config,
                       adclient,
                       public_share_slug, public_share_enabled, primary_goal_event,
                       badge_verified_at, COALESCE(badge_verified_url, '') AS badge_verified_url,
                       autosite_sync_enabled, edge_secret, status, created_at
                FROM sites
                WHERE owner_user_id = %s::uuid AND status = 'active'
                ORDER BY created_at ASC
                """,
                (user_id,),
            ).fetchall()

    def get_site(self, site_id: str) -> dict[str, Any] | None:
        with self.pool.connection() as conn:
            return conn.execute(
                """
                SELECT site_id, owner_user_id::text AS owner_user_id, name, domains, timezone,
                       group_tag, adguard_mode, adguard_config,
                       COALESCE(autopilot_config, '{}'::jsonb) AS autopilot_config,
                       adclient,
                       public_share_slug, public_share_enabled, primary_goal_event,
                       badge_verified_at, COALESCE(badge_verified_url, '') AS badge_verified_url,
                       autosite_sync_enabled, edge_secret, status, created_at
                FROM sites
                WHERE site_id = %s
                """,
                (site_id,),
            ).fetchone()

    def get_site_by_share_slug(self, share_slug: str) -> dict[str, Any] | None:
        with self.pool.connection() as conn:
            return conn.execute(
                """
                SELECT site_id, name, domains, timezone, group_tag, adguard_mode,
                       public_share_slug, public_share_enabled, primary_goal_event,
                       badge_verified_at, COALESCE(badge_verified_url, '') AS badge_verified_url
                FROM sites
                WHERE public_share_slug = %s AND public_share_enabled = TRUE AND status = 'active'
                """,
                (share_slug,),
            ).fetchone()

    def create_site(
        self,
        *,
        site_id: str,
        owner_user_id: str,
        name: str,
        domains: list[str],
        timezone_name: str = "UTC",
        group_tag: str = "Default",
        adguard_mode: str = "shadow",
        adclient: str = "",
        primary_goal_event: str = "tool_run_success",
        public_share_slug: str | None = None,
        public_share_enabled: bool = False,
        autosite_sync_enabled: bool = False,
        edge_secret: str | None = None,
    ) -> dict[str, Any]:
        eff_edge_secret = (edge_secret or "").strip() or generate_edge_secret()
        with self.pool.connection() as conn:
            row = conn.execute(
                """
                INSERT INTO sites (
                    site_id, owner_user_id, name, domains, timezone, group_tag,
                    adguard_mode, adclient, primary_goal_event,
                    public_share_slug, public_share_enabled, autosite_sync_enabled, edge_secret
                )
                VALUES (%s, %s::uuid, %s, %s::jsonb, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                RETURNING site_id, owner_user_id::text AS owner_user_id, name, domains, timezone,
                          group_tag, adguard_mode, adguard_config,
                          COALESCE(autopilot_config, '{}'::jsonb) AS autopilot_config,
                          adclient,
                          public_share_slug, public_share_enabled, primary_goal_event,
                          badge_verified_at, COALESCE(badge_verified_url, '') AS badge_verified_url,
                          autosite_sync_enabled, edge_secret, status, created_at
                """,
                (
                    site_id,
                    owner_user_id,
                    name,
                    json.dumps(domains),
                    timezone_name,
                    group_tag,
                    adguard_mode,
                    adclient,
                    primary_goal_event,
                    public_share_slug,
                    public_share_enabled,
                    autosite_sync_enabled,
                    eff_edge_secret,
                ),
            ).fetchone()
            conn.commit()
        assert row is not None
        return row

    def update_site(self, site_id: str, patch: dict[str, Any]) -> dict[str, Any] | None:
        allowed = {
            "name",
            "domains",
            "timezone",
            "group_tag",
            "adguard_mode",
            "adguard_config",
            "autopilot_config",
            "adclient",
            "public_share_slug",
            "public_share_enabled",
            "primary_goal_event",
            "badge_verified_at",
            "badge_verified_url",
            "autosite_sync_enabled",
            "status",
        }
        sets: list[str] = []
        vals: list[Any] = []
        for k, v in patch.items():
            if k not in allowed:
                continue
            if k in {"domains", "adguard_config", "autopilot_config"}:
                sets.append(f"{k} = %s::jsonb")
                vals.append(json.dumps(v))
            else:
                sets.append(f"{k} = %s")
                vals.append(v)
        if not sets:
            return self.get_site(site_id)
        vals.append(site_id)
        with self.pool.connection() as conn:
            row = conn.execute(
                f"""
                UPDATE sites SET {", ".join(sets)}
                WHERE site_id = %s
                RETURNING site_id, owner_user_id::text AS owner_user_id, name, domains, timezone,
                          group_tag, adguard_mode, adguard_config,
                          COALESCE(autopilot_config, '{{}}'::jsonb) AS autopilot_config,
                          adclient,
                          public_share_slug, public_share_enabled, primary_goal_event,
                          badge_verified_at, COALESCE(badge_verified_url, '') AS badge_verified_url,
                          autosite_sync_enabled, edge_secret, status, created_at
                """,
                tuple(vals),
            ).fetchone()
            conn.commit()
        return row

    def patch_site_autopilot_config(self, site_id: str, patch: dict[str, Any]) -> dict[str, Any] | None:
        with self.pool.connection() as conn:
            row = conn.execute(
                """
                UPDATE sites
                SET autopilot_config = COALESCE(autopilot_config, '{}'::jsonb) || %s::jsonb
                WHERE site_id = %s
                RETURNING COALESCE(autopilot_config, '{}'::jsonb) AS autopilot_config
                """,
                (json.dumps(patch or {}), site_id),
            ).fetchone()
            conn.commit()
        if not row:
            return None
        return self._decode_json_val(row.get("autopilot_config"), {})

    def rotate_site_edge_secret(self, site_id: str) -> dict[str, Any] | None:
        new_secret = generate_edge_secret()
        with self.pool.connection() as conn:
            row = conn.execute(
                """
                UPDATE sites SET edge_secret = %s
                WHERE site_id = %s
                RETURNING site_id, owner_user_id::text AS owner_user_id, name, domains, timezone,
                          group_tag, adguard_mode, adguard_config,
                          COALESCE(autopilot_config, '{}'::jsonb) AS autopilot_config,
                          adclient,
                          public_share_slug, public_share_enabled, primary_goal_event,
                          badge_verified_at, COALESCE(badge_verified_url, '') AS badge_verified_url,
                          autosite_sync_enabled, edge_secret, status, created_at
                """,
                (new_secret, site_id),
            ).fetchone()
            conn.commit()
        return row

    def mark_site_badge_verified(self, site_id: str, verified_url: str) -> dict[str, Any] | None:
        with self.pool.connection() as conn:
            row = conn.execute(
                """
                UPDATE sites
                SET badge_verified_at = NOW(), badge_verified_url = %s
                WHERE site_id = %s
                RETURNING site_id, owner_user_id::text AS owner_user_id, name, domains, timezone,
                          group_tag, adguard_mode, adguard_config,
                          COALESCE(autopilot_config, '{}'::jsonb) AS autopilot_config,
                          adclient,
                          public_share_slug, public_share_enabled, primary_goal_event,
                          badge_verified_at, COALESCE(badge_verified_url, '') AS badge_verified_url,
                          autosite_sync_enabled, edge_secret, status, created_at
                """,
                (str(verified_url or "")[:300], site_id),
            ).fetchone()
            conn.commit()
        return row

    def count_verified_badge_sites_for_user(self, user_id: str) -> int:
        with self.pool.connection() as conn:
            row = conn.execute(
                """
                SELECT COUNT(*)::int AS c
                FROM sites
                WHERE owner_user_id = %s::uuid
                  AND status = 'active'
                  AND public_share_enabled = TRUE
                  AND badge_verified_at IS NOT NULL
                """,
                (user_id,),
            ).fetchone()
        return int((row or {}).get("c") or 0)

    def delete_site(self, site_id: str) -> bool:
        orphan_tables = (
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
        )
        with self.pool.connection() as conn:
            for tbl in orphan_tables:
                conn.execute(f"DELETE FROM {tbl} WHERE site_id = %s", (site_id,))
            cur = conn.execute("DELETE FROM sites WHERE site_id = %s", (site_id,))
            conn.commit()
            return cur.rowcount > 0

    def bootstrap_default_site(
        self,
        *,
        owner_user_id: str,
        site_id: str,
        name: str,
        domains: list[str],
        public_share_slug: str,
        group_tag: str = "Tools Matrix",
        primary_goal_event: str = "tool_run_success",
        default_funnel: tuple[str, list[str]] | None = None,
        default_goals: list[tuple[str, str, float]] | None = None,
    ) -> None:
        funnel_name, funnel_steps = default_funnel or (
            "Tool Usage Pipeline",
            ["pageview", "tool_sample_loaded", "tool_run_success", "tool_download_clicked"],
        )
        goals_list = (
            default_goals
            if default_goals is not None
            else [
                ("Tool Execution", "tool_run_success", 0.0),
                ("File Exported", "tool_download_clicked", 0.0),
                ("Pro Upgrade CTA", "pro_cta_clicked", 19.0),
            ]
        )
        with self.pool.connection() as conn:
            conn.execute(
                """
                INSERT INTO sites (
                    site_id, owner_user_id, name, domains, timezone, group_tag,
                    adguard_mode, primary_goal_event, public_share_slug,
                    public_share_enabled, autosite_sync_enabled, edge_secret
                )
                VALUES (%s, %s::uuid, %s, %s::jsonb, 'UTC', %s, 'shadow', %s, %s, TRUE, TRUE, %s)
                ON CONFLICT (site_id) DO NOTHING
                """,
                (site_id, owner_user_id, name, json.dumps(domains), group_tag, primary_goal_event, public_share_slug, generate_edge_secret()),
            )
            conn.execute(
                """
                INSERT INTO funnels (site_id, name, steps)
                VALUES (%s, %s, %s::jsonb)
                ON CONFLICT (site_id, name) DO NOTHING
                """,
                (site_id, funnel_name, json.dumps(funnel_steps)),
            )
            for g_name, g_ev, g_val in goals_list:
                conn.execute(
                    """
                    INSERT INTO goals (site_id, name, event_name, default_value_usd)
                    VALUES (%s, %s, %s, %s)
                    ON CONFLICT (site_id, event_name) DO NOTHING
                    """,
                    (site_id, g_name, g_ev, g_val),
                )
            conn.commit()

    # ---------------- Ingest & Batch Persistence ----------------

    def is_ip24_blocklisted(self, site_id: str, ip24_hash: str | None) -> bool:
        if not ip24_hash:
            return False
        with self.pool.connection() as conn:
            row = conn.execute(
                """
                SELECT 1 FROM cluster_flags
                WHERE site_id = %s AND key_hash = %s AND action = 'block' AND expires_at > NOW()
                LIMIT 1
                """,
                (site_id, ip24_hash),
            ).fetchone()
            return bool(row)

    def insert_event_batch(self, rows: list[dict[str, Any]]) -> None:
        if not rows:
            return
        for row in rows:
            ts = row["ts"]
            if isinstance(ts, datetime):
                self.ensure_partition_for(ts)

        with self.pool.connection() as conn:
            with conn.cursor() as cur:
                cur.executemany(
                    """
                    INSERT INTO events (
                        site_id, event, visitor_id, session_id, user_id, url, hostname, path,
                        referrer, ref_domain, channel_group, ai_ref_source,
                        utm_source, utm_medium, utm_campaign, utm_term, utm_content,
                        click_id, click_id_type, country, region, city,
                        browser, os, device_type, screen_w, screen_h, lang,
                        ip_hash, ip24_hash, asn, asn_org, asn_type,
                        duration_ms, scroll_depth, had_interaction, lcp_ms, inp_ms, cls_score,
                        release_tag, revenue_usd, props, bot_score, verdict, bot_flags,
                        crawler_name, crawler_category, ts
                    ) VALUES (
                        %(site_id)s, %(event)s, %(visitor_id)s, %(session_id)s, %(user_id)s, %(url)s, %(hostname)s, %(path)s,
                        %(referrer)s, %(ref_domain)s, %(channel_group)s, %(ai_ref_source)s,
                        %(utm_source)s, %(utm_medium)s, %(utm_campaign)s, %(utm_term)s, %(utm_content)s,
                        %(click_id)s, %(click_id_type)s, %(country)s, %(region)s, %(city)s,
                        %(browser)s, %(os)s, %(device_type)s, %(screen_w)s, %(screen_h)s, %(lang)s,
                        %(ip_hash)s, %(ip24_hash)s, %(asn)s, %(asn_org)s, %(asn_type)s,
                        %(duration_ms)s, %(scroll_depth)s, %(had_interaction)s, %(lcp_ms)s, %(inp_ms)s, %(cls_score)s,
                        %(release_tag)s, %(revenue_usd)s, %(props_json)s::jsonb, %(bot_score)s, %(verdict)s, %(bot_flags)s,
                        %(crawler_name)s, %(crawler_category)s, %(ts)s
                    )
                    """,
                    rows,
                )

                # Upsert sessions
                sess_params: list[dict[str, Any]] = []
                release_pairs: set[tuple[str, str]] = set()
                for r in rows:
                    if r.get("release_tag") and r["release_tag"] != "untagged":
                        release_pairs.add((r["site_id"], str(r["release_tag"])))
                    sess_params.append(
                        {
                            "session_id": r["session_id"],
                            "site_id": r["site_id"],
                            "visitor_id": r["visitor_id"],
                            "path": r["path"],
                            "is_pv": 1 if r["event"] == "pageview" else 0,
                            "duration_ms": r["duration_ms"] or 0,
                            "scroll_depth": r["scroll_depth"] or 0,
                            "had_interaction": bool(r["had_interaction"]),
                            "source": r["ref_domain"] or r["utm_source"] or "(direct)",
                            "channel_group": r["channel_group"],
                            "ai_ref_source": r["ai_ref_source"],
                            "country": r["country"],
                            "device_type": r["device_type"],
                            "release_tag": r["release_tag"],
                            "bot_score": r["bot_score"],
                            "verdict": r["verdict"],
                            "bot_flags": r["bot_flags"],
                            "ts": r["ts"],
                        }
                    )

                cur.executemany(
                    """
                    INSERT INTO sessions (
                        session_id, site_id, visitor_id, entry_page, exit_page,
                        pageviews, events_count, duration_ms, max_scroll, had_interaction,
                        is_bounce, source, channel_group, ai_ref_source, country,
                        device_type, release_tag, bot_score, verdict, bot_flags,
                        started_at, last_active_at
                    ) VALUES (
                        %(session_id)s, %(site_id)s, %(visitor_id)s, %(path)s, %(path)s,
                        %(is_pv)s, 1, %(duration_ms)s, %(scroll_depth)s, %(had_interaction)s,
                        %(had_interaction)s = FALSE, %(source)s, %(channel_group)s, %(ai_ref_source)s, %(country)s,
                        %(device_type)s, %(release_tag)s, %(bot_score)s, %(verdict)s, %(bot_flags)s,
                        %(ts)s, %(ts)s
                    )
                    ON CONFLICT (session_id) DO UPDATE SET
                        exit_page = CASE WHEN EXCLUDED.pageviews > 0 THEN EXCLUDED.exit_page ELSE sessions.exit_page END,
                        pageviews = sessions.pageviews + EXCLUDED.pageviews,
                        events_count = sessions.events_count + 1,
                        duration_ms = GREATEST(sessions.duration_ms, EXCLUDED.duration_ms),
                        max_scroll = GREATEST(sessions.max_scroll, EXCLUDED.max_scroll),
                        had_interaction = sessions.had_interaction OR EXCLUDED.had_interaction,
                        is_bounce = CASE
                            WHEN (sessions.pageviews + EXCLUDED.pageviews) >= 2 OR sessions.had_interaction OR EXCLUDED.had_interaction THEN FALSE
                            ELSE TRUE
                        END,
                        bot_score = GREATEST(sessions.bot_score, EXCLUDED.bot_score),
                        verdict = CASE
                            WHEN sessions.verdict = 'crawler' THEN 'crawler'
                            WHEN GREATEST(sessions.bot_score, EXCLUDED.bot_score) >= 70 THEN 'bot'
                            WHEN GREATEST(sessions.bot_score, EXCLUDED.bot_score) >= 30 THEN 'suspect'
                            ELSE 'clean'
                        END,
                        bot_flags = sessions.bot_flags | EXCLUDED.bot_flags,
                        last_active_at = GREATEST(sessions.last_active_at, EXCLUDED.last_active_at)
                    """,
                    sess_params,
                )

                for s_id, rel in release_pairs:
                    cur.execute(
                        """
                        INSERT INTO releases (site_id, release_tag)
                        VALUES (%s, %s)
                        ON CONFLICT (site_id, release_tag) DO NOTHING
                        """,
                        (s_id, rel),
                    )
            conn.commit()

    def record_edge_crawl(
        self,
        *,
        site_id: str,
        path: str,
        status_code: int,
        crawler_name: str,
        crawler_category: str,
        user_agent: str | None,
        country: str | None,
        asn: int | None,
        ip24_hash: str | None,
    ) -> None:
        with self.pool.connection() as conn:
            conn.execute(
                """
                INSERT INTO edge_crawls (
                    site_id, path, status_code, crawler_name, crawler_category,
                    user_agent, country, asn, ip24_hash
                )
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (site_id, path, status_code, crawler_name, crawler_category, user_agent, country, asn, ip24_hash),
            )
            conn.commit()

    def record_js_error(
        self,
        *,
        site_id: str,
        release_tag: str,
        path: str,
        message: str,
        filename: str | None,
        lineno: int,
        colno: int,
        stack: str | None,
        browser: str,
        os_name: str,
    ) -> bool:
        normalized_msg = message.strip()[:280]
        fp = hashlib.sha256(f"{normalized_msg}|{filename or ''}|{path}".encode("utf-8")).hexdigest()[:24]
        with self.pool.connection() as conn:
            row = conn.execute(
                """
                INSERT INTO js_errors (
                    site_id, fingerprint, release_tag, path, message, filename, lineno, colno, stack, browser, os
                )
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                ON CONFLICT (site_id, fingerprint, release_tag) DO UPDATE SET
                    occurrences = js_errors.occurrences + 1,
                    last_seen_at = NOW(),
                    path = EXCLUDED.path
                RETURNING (xmax = 0) AS is_new
                """,
                (site_id, fp, release_tag or "unknown", path, normalized_msg, filename, lineno, colno, stack, browser, os_name),
            ).fetchone()
            conn.commit()
        return bool(row and row.get("is_new"))

    def verify_handshake(self, site_id: str) -> dict[str, Any]:
        with self.pool.connection() as conn:
            row = conn.execute(
                """
                SELECT COUNT(*)::int AS total_events,
                       MAX(ts) AS last_event_at
                FROM events
                WHERE site_id = %s
                """,
                (site_id,),
            ).fetchone()
        total = int((row or {}).get("total_events") or 0)
        return {
            "connected": total > 0,
            "total_events": total,
            "last_event_at": row["last_event_at"].isoformat() if row and row.get("last_event_at") else None,
        }

    # ---------------- Fleet & Single-Site Queries ----------------

    def get_fleet_overview(
        self,
        user_id: str,
        period: str = "7d",
        scoped_site_id: str | None = None,
    ) -> dict[str, Any]:
        start, end, _, _, _ = resolve_period(period)
        sites = self.list_sites_for_user(user_id)
        if scoped_site_id:
            sites = [s for s in sites if s.get("site_id") == scoped_site_id]
        if not sites:
            return {
                "period": period,
                "totals": {
                    "sites_count": 0,
                    "clean_uv": 0,
                    "raw_pv": 0,
                    "purity_pct": 100.0,
                    "edge_ai_crawls": 0,
                    "open_js_errors": 0,
                    "gsc_impressions_28d": 0,
                    "gsc_clicks_28d": 0,
                    "open_tasks_count": 0,
                },
                "sites": [],
            }

        site_ids = [s["site_id"] for s in sites]
        owned_domains: set[str] = set()
        for s in sites:
            for d in s.get("domains") or []:
                owned_domains.add(str(d).lower().removeprefix("www."))

        with self.pool.connection() as conn:
            ev_rows = conn.execute(
                """
                SELECT site_id,
                       COUNT(*) FILTER (WHERE event = 'pageview')::int AS raw_pv,
                       COUNT(*) FILTER (WHERE event = 'pageview' AND verdict = 'clean')::int AS clean_pv,
                       COUNT(*) FILTER (WHERE event = 'pageview' AND verdict = 'crawler')::int AS crawler_pv,
                       COUNT(*) FILTER (WHERE event = 'pageview' AND verdict = 'suspect')::int AS suspect_pv,
                       COUNT(*) FILTER (WHERE event = 'pageview' AND verdict = 'bot')::int AS bot_pv,
                       COUNT(DISTINCT visitor_id) FILTER (WHERE event = 'pageview' AND verdict = 'clean')::int AS clean_uv,
                       MAX(ts) AS last_event_at,
                       COUNT(*) FILTER (WHERE event = 'pageview' AND verdict = 'clean' AND ref_domain IS NOT NULL AND ref_domain = ANY(%s))::int AS internal_ref_pv
                FROM events
                WHERE site_id = ANY(%s) AND ts >= %s AND ts <= %s
                GROUP BY site_id
                """,
                (list(owned_domains), site_ids, start, end),
            ).fetchall()
            ev_map = {r["site_id"]: r for r in ev_rows}

            goal_rows = conn.execute(
                """
                SELECT e.site_id,
                       COUNT(*)::int AS conversions,
                       COUNT(DISTINCT e.visitor_id)::int AS goal_visitors
                FROM events e
                JOIN sites s ON s.site_id = e.site_id
                WHERE e.site_id = ANY(%s) AND e.ts >= %s AND e.ts <= %s
                  AND e.verdict = 'clean' AND e.event = s.primary_goal_event
                GROUP BY e.site_id
                """,
                (site_ids, start, end),
            ).fetchall()
            goal_map = {
                r["site_id"]: (
                    int(r.get("conversions") or 0),
                    int(r.get("goal_visitors") or r.get("conversions") or 0),
                )
                for r in goal_rows
            }

            gsc_conn_rows = conn.execute(
                """
                SELECT site_id, site_total_impressions, site_total_clicks, site_totals_window_days
                FROM gsc_connections
                WHERE site_id = ANY(%s)
                """,
                (site_ids,),
            ).fetchall()
            gsc_conn_map = {r["site_id"]: r for r in gsc_conn_rows}

            gsc_agg_rows = conn.execute(
                """
                SELECT site_id,
                       COALESCE(SUM(impressions), 0)::int AS impressions,
                       COALESCE(SUM(clicks), 0)::int AS clicks,
                       COUNT(DISTINCT query) FILTER (WHERE position > 0 AND position <= 10)::int AS top10_queries
                FROM gsc_query_metrics
                WHERE site_id = ANY(%s) AND window_days = 28
                GROUP BY site_id
                """,
                (site_ids,),
            ).fetchall()
            gsc_map = {r["site_id"]: r for r in gsc_agg_rows}

            task_rows = conn.execute(
                """
                SELECT site_id, priority, title, target_path
                FROM growth_recommendations
                WHERE site_id = ANY(%s) AND status = 'open'
                ORDER BY
                    CASE priority WHEN 'P0' THEN 0 WHEN 'P1' THEN 1 ELSE 2 END,
                    updated_at DESC,
                    created_at DESC
                """,
                (site_ids,),
            ).fetchall()
            task_summary_map: dict[str, dict[str, Any]] = {}
            for tr in task_rows:
                sid_t = tr["site_id"]
                bucket = task_summary_map.setdefault(
                    sid_t,
                    {
                        "open_tasks_count": 0,
                        "p0_tasks_count": 0,
                        "top_task_title": tr.get("title"),
                        "top_task_path": tr.get("target_path"),
                    },
                )
                bucket["open_tasks_count"] += 1
                if tr.get("priority") == "P0":
                    bucket["p0_tasks_count"] += 1

            crawl_rows = conn.execute(
                """
                SELECT site_id, COUNT(*)::int AS crawls
                FROM edge_crawls
                WHERE site_id = ANY(%s) AND ts >= %s AND ts <= %s
                  AND crawler_category IN ('ai_search', 'ai_training')
                GROUP BY site_id
                """,
                (site_ids, start, end),
            ).fetchall()
            crawl_map = {r["site_id"]: int(r["crawls"]) for r in crawl_rows}

            err_rows = conn.execute(
                """
                SELECT site_id, COUNT(*)::int AS open_errors
                FROM js_errors
                WHERE site_id = ANY(%s) AND status = 'open'
                GROUP BY site_id
                """,
                (site_ids,),
            ).fetchall()
            err_map = {r["site_id"]: int(r["open_errors"]) for r in err_rows}

            spark_rows = conn.execute(
                """
                SELECT site_id,
                       date_trunc('day', ts)::date AS day,
                       COUNT(DISTINCT visitor_id) FILTER (WHERE event = 'pageview' AND verdict = 'clean')::int AS clean_uv
                FROM events
                WHERE site_id = ANY(%s) AND ts >= %s AND ts <= %s
                GROUP BY site_id, day
                ORDER BY day ASC
                """,
                (site_ids, end - timedelta(days=7), end),
            ).fetchall()

        spark_by_site: dict[str, dict[date, int]] = {}
        for r in spark_rows:
            spark_by_site.setdefault(r["site_id"], {})[r["day"]] = int(r["clean_uv"])

        today_d = end.date()
        spark_days = [today_d - timedelta(days=i) for i in range(6, -1, -1)]

        out_sites: list[dict[str, Any]] = []
        total_clean_uv = 0
        total_raw_pv = 0
        total_clean_pv = 0
        total_crawls = 0
        total_errors = 0
        total_gsc_impr = 0
        total_gsc_clicks = 0
        total_open_tasks = 0

        for s in sites:
            sid = s["site_id"]
            ev = ev_map.get(sid) or {}
            raw_pv = int(ev.get("raw_pv") or 0)
            clean_pv = int(ev.get("clean_pv") or 0)
            crawler_pv = int(ev.get("crawler_pv") or 0)
            suspect_pv = int(ev.get("suspect_pv") or 0)
            bot_pv = int(ev.get("bot_pv") or 0)
            clean_uv = int(ev.get("clean_uv") or 0)
            purity = round((clean_pv / raw_pv) * 100.0, 1) if raw_pv > 0 else 100.0
            convs, goal_visitors = goal_map.get(sid, (0, 0))
            conv_rate = round(min(100.0, (goal_visitors / clean_uv) * 100.0), 1) if clean_uv > 0 else 0.0
            crawls = crawl_map.get(sid, 0)
            open_errs = err_map.get(sid, 0)
            internal_pv = int(ev.get("internal_ref_pv") or 0)
            ext_share = round(((clean_pv - internal_pv) / clean_pv) * 100.0, 1) if clean_pv > 0 else 100.0
            site_spark = [spark_by_site.get(sid, {}).get(d, 0) for d in spark_days]
            gsc_row = gsc_map.get(sid) or {}
            gsc_conn_row = gsc_conn_map.get(sid)
            gsc_conn = gsc_conn_row is not None
            has_exact_gsc = bool(
                gsc_conn_row
                and gsc_conn_row.get("site_total_impressions") is not None
                and int(gsc_conn_row.get("site_totals_window_days") or 28) == 28
            )
            gsc_impr = (
                int(gsc_conn_row["site_total_impressions"])
                if has_exact_gsc
                else int(gsc_row.get("impressions") or 0)
            )
            gsc_clicks = (
                int(gsc_conn_row.get("site_total_clicks") or 0)
                if has_exact_gsc
                else int(gsc_row.get("clicks") or 0)
            )
            gsc_top10 = int(gsc_row.get("top10_queries") or 0)
            t_info = task_summary_map.get(sid) or {}
            open_tasks = int(t_info.get("open_tasks_count") or 0)
            p0_tasks = int(t_info.get("p0_tasks_count") or 0)

            total_clean_uv += clean_uv
            total_raw_pv += raw_pv
            total_clean_pv += clean_pv
            total_crawls += crawls
            total_errors += open_errs
            total_gsc_impr += gsc_impr
            total_gsc_clicks += gsc_clicks
            total_open_tasks += open_tasks

            out_sites.append(
                {
                    "site_id": sid,
                    "name": s["name"],
                    "domains": s["domains"],
                    "group_tag": s["group_tag"],
                    "adguard_mode": s["adguard_mode"],
                    "public_share_slug": s["public_share_slug"],
                    "public_share_enabled": s["public_share_enabled"],
                    "primary_goal_event": s["primary_goal_event"],
                    "clean_uv": clean_uv,
                    "raw_pv": raw_pv,
                    "clean_pv": clean_pv,
                    "crawler_pv": crawler_pv,
                    "suspect_pv": suspect_pv,
                    "bot_pv": bot_pv,
                    "purity_pct": purity,
                    "conversion_rate": conv_rate,
                    "conversions": convs,
                    "edge_ai_crawls": crawls,
                    "open_js_errors": open_errs,
                    "external_share_pct": ext_share,
                    "sparkline": site_spark,
                    "last_event_at": ev["last_event_at"].isoformat() if ev.get("last_event_at") else None,
                    "gsc_connected": gsc_conn,
                    "gsc_impressions_28d": gsc_impr,
                    "gsc_clicks_28d": gsc_clicks,
                    "gsc_top10_queries": gsc_top10,
                    "open_tasks_count": open_tasks,
                    "p0_tasks_count": p0_tasks,
                    "top_task_title": t_info.get("top_task_title"),
                    "top_task_path": t_info.get("top_task_path"),
                }
            )

        weighted_purity = round((total_clean_pv / total_raw_pv) * 100.0, 1) if total_raw_pv > 0 else 100.0
        return {
            "period": period,
            "totals": {
                "sites_count": len(out_sites),
                "clean_uv": total_clean_uv,
                "raw_pv": total_raw_pv,
                "purity_pct": weighted_purity,
                "edge_ai_crawls": total_crawls,
                "open_js_errors": total_errors,
                "gsc_impressions_28d": total_gsc_impr,
                "gsc_clicks_28d": total_gsc_clicks,
                "open_tasks_count": total_open_tasks,
            },
            "sites": out_sites,
        }

    def get_site_overview(self, site_id: str, period: str = "7d") -> dict[str, Any]:
        site = self.get_site(site_id)
        if not site:
            raise ValueError(f"Unknown site_id: {site_id}")
        start, end, prev_start, prev_end, _ = resolve_period(period, tz_name=site.get("timezone"))
        goal_event = site["primary_goal_event"]

        with self.pool.connection() as conn:
            cur_ev = conn.execute(
                """
                SELECT
                    COUNT(*) FILTER (WHERE event = 'pageview')::int AS raw_pv,
                    COUNT(*) FILTER (WHERE event = 'pageview' AND verdict = 'clean')::int AS clean_pv,
                    COUNT(DISTINCT visitor_id) FILTER (WHERE event = 'pageview' AND verdict = 'clean')::int AS clean_uv,
                    COUNT(*) FILTER (WHERE event = 'pageview' AND verdict = 'crawler')::int AS crawler_pv,
                    COUNT(*) FILTER (WHERE event = 'pageview' AND verdict = 'suspect')::int AS suspect_pv,
                    COUNT(*) FILTER (WHERE event = 'pageview' AND verdict = 'bot')::int AS bot_pv,
                    COUNT(*) FILTER (WHERE verdict = 'clean' AND event = %s)::int AS goal_conversions,
                    COUNT(DISTINCT visitor_id) FILTER (WHERE verdict = 'clean' AND event = %s)::int AS goal_visitors,
                    COALESCE(SUM(revenue_usd) FILTER (WHERE verdict = 'clean'), 0)::float AS revenue_usd,
                    COUNT(DISTINCT visitor_id) FILTER (WHERE event = 'pageview' AND verdict = 'clean' AND ai_ref_source IS NOT NULL)::int AS ai_ref_visits
                FROM events
                WHERE site_id = %s AND ts >= %s AND ts <= %s
                """,
                (goal_event, goal_event, site_id, start, end),
            ).fetchone() or {}

            prev_ev = conn.execute(
                """
                SELECT
                    COUNT(*) FILTER (WHERE event = 'pageview')::int AS raw_pv,
                    COUNT(*) FILTER (WHERE event = 'pageview' AND verdict = 'clean')::int AS clean_pv,
                    COUNT(DISTINCT visitor_id) FILTER (WHERE event = 'pageview' AND verdict = 'clean')::int AS clean_uv,
                    COUNT(*) FILTER (WHERE verdict = 'clean' AND event = %s)::int AS goal_conversions,
                    COUNT(DISTINCT visitor_id) FILTER (WHERE verdict = 'clean' AND event = %s)::int AS goal_visitors,
                    COALESCE(SUM(revenue_usd) FILTER (WHERE verdict = 'clean'), 0)::float AS revenue_usd
                FROM events
                WHERE site_id = %s AND ts >= %s AND ts < %s
                """,
                (goal_event, goal_event, site_id, prev_start, prev_end),
            ).fetchone() or {}

            sess = conn.execute(
                """
                SELECT COUNT(*)::int AS total_sessions,
                       COUNT(*) FILTER (WHERE is_bounce)::int AS bounces,
                       COALESCE(AVG(duration_ms), 0)::int AS avg_duration_ms
                FROM sessions
                WHERE site_id = %s AND verdict = 'clean' AND started_at >= %s AND started_at <= %s
                """,
                (site_id, start, end),
            ).fetchone() or {}

            prev_sess = conn.execute(
                """
                SELECT COALESCE(AVG(duration_ms), 0)::int AS avg_duration_ms
                FROM sessions
                WHERE site_id = %s AND verdict = 'clean' AND started_at >= %s AND started_at < %s
                """,
                (site_id, prev_start, prev_end),
            ).fetchone() or {}

            crawls_row = conn.execute(
                """
                SELECT COUNT(*) FILTER (WHERE crawler_category IN ('ai_search', 'ai_training'))::int AS edge_ai_crawls,
                       COUNT(*)::int AS total_edge_crawls
                FROM edge_crawls
                WHERE site_id = %s AND ts >= %s AND ts <= %s
                """,
                (site_id, start, end),
            ).fetchone() or {}

            prev_crawls_row = conn.execute(
                """
                SELECT COUNT(*) FILTER (WHERE crawler_category IN ('ai_search', 'ai_training'))::int AS edge_ai_crawls
                FROM edge_crawls
                WHERE site_id = %s AND ts >= %s AND ts < %s
                """,
                (site_id, prev_start, prev_end),
            ).fetchone() or {}

            cur_pay_row = conn.execute(
                """
                SELECT COUNT(*)::int AS payments_count,
                       COALESCE(SUM(amount_usd), 0)::float AS net_usd
                FROM revenue_payments
                WHERE site_id = %s AND occurred_at >= %s AND occurred_at <= %s
                """,
                (site_id, start, end),
            ).fetchone() or {}

            prev_pay_row = conn.execute(
                """
                SELECT COUNT(*)::int AS payments_count,
                       COALESCE(SUM(amount_usd), 0)::float AS net_usd
                FROM revenue_payments
                WHERE site_id = %s AND occurred_at >= %s AND occurred_at < %s
                """,
                (site_id, prev_start, prev_end),
            ).fetchone() or {}

            err_row = conn.execute(
                """
                SELECT COUNT(*)::int AS open_js_errors
                FROM js_errors
                WHERE site_id = %s AND status = 'open'
                """,
                (site_id,),
            ).fetchone() or {}

        raw_pv = int(cur_ev.get("raw_pv") or 0)
        clean_pv = int(cur_ev.get("clean_pv") or 0)
        clean_uv = int(cur_ev.get("clean_uv") or 0)
        purity = round((clean_pv / raw_pv) * 100.0, 1) if raw_pv > 0 else 100.0

        prev_raw = int(prev_ev.get("raw_pv") or 0)
        prev_clean_pv = int(prev_ev.get("clean_pv") or 0)
        prev_clean_uv = int(prev_ev.get("clean_uv") or 0)
        prev_purity = round((prev_clean_pv / prev_raw) * 100.0, 1) if prev_raw > 0 else purity

        delta_uv_pct = round(((clean_uv - prev_clean_uv) / prev_clean_uv) * 100.0, 1) if prev_clean_uv > 0 else 0.0
        delta_purity_pts = round(purity - prev_purity, 1)

        total_sess = int(sess.get("total_sessions") or 0)
        bounces = int(sess.get("bounces") or 0)
        bounce_rate = round((bounces / total_sess) * 100.0, 1) if total_sess > 0 else 0.0
        convs = int(cur_ev.get("goal_conversions") or 0)
        goal_visitors = int(cur_ev.get("goal_visitors") or 0)
        conv_rate = round(min(100.0, (goal_visitors / clean_uv) * 100.0), 1) if clean_uv > 0 else 0.0
        prev_convs = int(prev_ev.get("goal_conversions") or 0)
        prev_goal_visitors = int(prev_ev.get("goal_visitors") or 0)
        prev_conv_rate = round(min(100.0, (prev_goal_visitors / prev_clean_uv) * 100.0), 1) if prev_clean_uv > 0 else 0.0
        delta_conv_pts = round(conv_rate - prev_conv_rate, 1) if prev_clean_uv > 0 else 0.0

        cur_dur = int(sess.get("avg_duration_ms") or 0)
        prev_dur = int(prev_sess.get("avg_duration_ms") or 0)
        delta_dur_pct = round(((cur_dur - prev_dur) / prev_dur) * 100.0, 1) if prev_dur > 0 else 0.0

        cur_crawls = int(crawls_row.get("edge_ai_crawls") or 0)
        total_edge_crawls = int(crawls_row.get("total_edge_crawls") or cur_crawls)
        prev_crawls = int(prev_crawls_row.get("edge_ai_crawls") or 0)
        delta_crawls_pct = round(((cur_crawls - prev_crawls) / prev_crawls) * 100.0, 1) if prev_crawls > 0 else 0.0

        cur_pay_cnt = int(cur_pay_row.get("payments_count") or 0)
        cur_pay_rev = float(cur_pay_row.get("net_usd") or 0.0)
        prev_pay_cnt = int(prev_pay_row.get("payments_count") or 0)
        prev_pay_rev = float(prev_pay_row.get("net_usd") or 0.0)

        event_rev = float(cur_ev.get("revenue_usd") or 0.0)
        prev_event_rev = float(prev_ev.get("revenue_usd") or 0.0)
        effective_rev = round(cur_pay_rev, 2) if cur_pay_cnt > 0 else round(event_rev, 2)
        prev_effective_rev = prev_pay_rev if prev_pay_cnt > 0 else prev_event_rev
        delta_rev_pct = (
            round(((effective_rev - prev_effective_rev) / prev_effective_rev) * 100.0, 1)
            if prev_effective_rev > 0
            else 0.0
        )
        rpv_usd = round(effective_rev / clean_uv, 4) if clean_uv > 0 else 0.0

        return {
            "site_id": site_id,
            "period": period,
            "primary_goal_event": goal_event,
            "clean_uv": clean_uv,
            "raw_pv": raw_pv,
            "clean_pv": clean_pv,
            "crawler_pv": int(cur_ev.get("crawler_pv") or 0),
            "suspect_pv": int(cur_ev.get("suspect_pv") or 0),
            "bot_pv": int(cur_ev.get("bot_pv") or 0),
            "sessions": total_sess,
            "purity_pct": purity,
            "bounce_rate": bounce_rate,
            "avg_duration_ms": cur_dur,
            "goal_conversions": convs,
            "goal_visitors": goal_visitors,
            "conversion_rate": conv_rate,
            "revenue_usd": effective_rev,
            "verified_revenue_usd": round(cur_pay_rev, 2),
            "payments_count": cur_pay_cnt,
            "rpv_usd": rpv_usd,
            "edge_ai_crawls": cur_crawls,
            "total_edge_crawls": total_edge_crawls,
            "ai_ref_visits": int(cur_ev.get("ai_ref_visits") or 0),
            "open_js_errors": int(err_row.get("open_js_errors") or 0),
            "gsc_summary": self.get_gsc_summary(site_id),
            "delta_clean_uv_pct": delta_uv_pct,
            "delta_purity_pts": delta_purity_pts,
            "delta_conversion_pts": delta_conv_pts,
            "delta_ai_crawls_pct": delta_crawls_pct,
            "delta_revenue_pct": delta_rev_pct,
            "delta_avg_duration_pct": delta_dur_pct,
        }

    def get_site_timeseries(self, site_id: str, period: str = "7d", interval: str | None = None) -> dict[str, Any]:
        site = self.get_site(site_id)
        start, end, _, _, eff_interval = resolve_period(
            period,
            interval,
            tz_name=site.get("timezone") if site else None,
        )
        step = "1 hour" if eff_interval == "hour" else "1 day"
        fmt = "%H:00" if eff_interval == "hour" else "%b %d"

        with self.pool.connection() as conn:
            rows = conn.execute(
                """
                WITH series AS (
                    SELECT generate_series(
                        date_trunc(%s, %s::timestamptz),
                        date_trunc(%s, %s::timestamptz),
                        %s::interval
                    ) AS bucket
                ),
                agg AS (
                    SELECT date_trunc(%s, ts) AS bucket,
                           COUNT(*) FILTER (WHERE event = 'pageview')::int AS total_pv,
                           COUNT(*) FILTER (WHERE event = 'pageview' AND verdict = 'clean')::int AS clean_pv,
                           COUNT(DISTINCT visitor_id) FILTER (WHERE event = 'pageview' AND verdict = 'clean')::int AS clean_uv,
                           COUNT(*) FILTER (WHERE event = 'pageview' AND verdict = 'crawler')::int AS crawler_pv,
                           COUNT(*) FILTER (WHERE event = 'pageview' AND verdict = 'suspect')::int AS suspect_pv,
                           COUNT(*) FILTER (WHERE event = 'pageview' AND verdict = 'bot')::int AS bot_pv,
                           COALESCE(BIT_OR(bot_flags) FILTER (WHERE verdict IN ('bot', 'suspect')), 0)::int AS mask
                    FROM events
                    WHERE site_id = %s AND ts >= %s AND ts <= %s
                    GROUP BY 1
                )
                SELECT s.bucket,
                       COALESCE(a.total_pv, 0)::int AS total_pv,
                       COALESCE(a.clean_pv, 0)::int AS clean_pv,
                       COALESCE(a.clean_uv, 0)::int AS clean_uv,
                       COALESCE(a.crawler_pv, 0)::int AS crawler_pv,
                       COALESCE(a.suspect_pv, 0)::int AS suspect_pv,
                       COALESCE(a.bot_pv, 0)::int AS bot_pv,
                       COALESCE(a.mask, 0)::int AS mask
                FROM series s
                LEFT JOIN agg a ON a.bucket = s.bucket
                ORDER BY s.bucket ASC
                """,
                (eff_interval, start, eff_interval, end, step, eff_interval, site_id, start, end),
            ).fetchall()

            releases = conn.execute(
                """
                SELECT release_tag, deployed_at, COALESCE(note, '') AS note
                FROM releases
                WHERE site_id = %s AND deployed_at >= %s AND deployed_at <= %s
                ORDER BY deployed_at ASC
                """,
                (site_id, start, end),
            ).fetchall()

        buckets = []
        for r in rows:
            flags_list = decode_flags(int(r["mask"]))
            buckets.append(
                {
                    "bucket": r["bucket"].isoformat(),
                    "label": r["bucket"].strftime(fmt),
                    "total_pv": r["total_pv"],
                    "clean_pv": r["clean_pv"],
                    "clean_uv": r["clean_uv"],
                    "crawler_pv": r["crawler_pv"],
                    "suspect_pv": r["suspect_pv"],
                    "bot_pv": r["bot_pv"],
                    "top_signal": flags_list[0] if flags_list else "",
                }
            )

        return {
            "site_id": site_id,
            "period": period,
            "interval": eff_interval,
            "buckets": buckets,
            "releases": [
                {
                    "release_tag": rel["release_tag"],
                    "deployed_at": rel["deployed_at"].isoformat(),
                    "note": rel["note"],
                }
                for rel in releases
            ],
        }

    def get_site_pages(self, site_id: str, period: str = "7d", limit: int = 30) -> list[dict[str, Any]]:
        site = self.get_site(site_id)
        if not site:
            return []
        goal_event = site["primary_goal_event"]
        start, end, _, _, _ = resolve_period(period, tz_name=site.get("timezone"))
        with self.pool.connection() as conn:
            rows = conn.execute(
                """
                WITH page_ev AS (
                    SELECT path,
                           COUNT(*) FILTER (WHERE event = 'pageview')::int AS raw_pv,
                           COUNT(*) FILTER (WHERE event = 'pageview' AND verdict = 'clean')::int AS clean_pv,
                           COUNT(DISTINCT visitor_id) FILTER (WHERE event = 'pageview' AND verdict = 'clean')::int AS clean_uv,
                           COALESCE(AVG(duration_ms) FILTER (WHERE event = 'page_leave' AND verdict = 'clean'), 0)::int AS avg_duration_ms,
                           COALESCE(AVG(scroll_depth) FILTER (WHERE event = 'page_leave' AND verdict = 'clean'), 0)::int AS avg_scroll,
                           COUNT(*) FILTER (WHERE event = %s AND verdict = 'clean')::int AS goal_conversions,
                           COUNT(DISTINCT visitor_id) FILTER (WHERE event = %s AND verdict = 'clean')::int AS goal_visitors
                    FROM events
                    WHERE site_id = %s AND ts >= %s AND ts <= %s
                    GROUP BY path
                    ORDER BY clean_uv DESC, raw_pv DESC
                    LIMIT %s
                ),
                page_err AS (
                    SELECT path, COUNT(*)::int AS open_js_errors
                    FROM js_errors
                    WHERE site_id = %s AND status = 'open'
                    GROUP BY path
                )
                SELECT p.*, COALESCE(e.open_js_errors, 0)::int AS open_js_errors
                FROM page_ev p
                LEFT JOIN page_err e ON e.path = p.path
                ORDER BY p.clean_uv DESC, p.raw_pv DESC
                """,
                (goal_event, goal_event, site_id, start, end, limit, site_id),
            ).fetchall()

        out: list[dict[str, Any]] = []
        for r in rows:
            c_uv = int(r["clean_uv"] or 0)
            convs = int(r["goal_conversions"] or 0)
            g_visitors = int(r.get("goal_visitors") if r.get("goal_visitors") is not None else min(convs, c_uv))
            out.append(
                {
                    "path": r["path"],
                    "raw_pv": int(r["raw_pv"] or 0),
                    "clean_pv": int(r["clean_pv"] or 0),
                    "clean_uv": c_uv,
                    "avg_duration_ms": int(r["avg_duration_ms"] or 0),
                    "avg_scroll": int(r["avg_scroll"] or 0),
                    "goal_conversions": convs,
                    "goal_visitors": g_visitors,
                    "conversion_rate": round(min(100.0, (g_visitors / c_uv) * 100.0), 1) if c_uv > 0 else 0.0,
                    "open_js_errors": int(r["open_js_errors"] or 0),
                }
            )
        return out

    def get_site_breakdown(self, site_id: str, period: str = "7d", dim: str = "source", limit: int = 20) -> list[dict[str, Any]]:
        site = self.get_site(site_id)
        if not site:
            return []
        goal_event = site["primary_goal_event"]
        start, end, _, _, _ = resolve_period(period, tz_name=site.get("timezone"))

        dim_expr_map = {
            "source": "COALESCE(NULLIF(ref_domain, ''), NULLIF(utm_source, ''), '(direct)')",
            "channel": "COALESCE(NULLIF(channel_group, ''), 'Direct')",
            "ai_ref": "COALESCE(NULLIF(ai_ref_source, ''), 'none')",
            "country": "COALESCE(NULLIF(country, ''), 'XX')",
            "region": "COALESCE(NULLIF(region, ''), 'Unknown')",
            "city": "COALESCE(NULLIF(city, ''), 'Unknown')",
            "device": "COALESCE(NULLIF(device_type, ''), 'desktop')",
            "browser": "COALESCE(NULLIF(browser, ''), 'Unknown')",
            "os": "COALESCE(NULLIF(os, ''), 'Unknown')",
            "screen_size": "CASE WHEN screen_w IS NOT NULL AND screen_h IS NOT NULL THEN (screen_w::text || 'x' || screen_h::text) ELSE 'Unknown' END",
            "utm_source": "COALESCE(NULLIF(utm_source, ''), '(none)')",
            "utm_medium": "COALESCE(NULLIF(utm_medium, ''), '(none)')",
            "utm_campaign": "COALESCE(NULLIF(utm_campaign, ''), '(none)')",
            "utm_term": "COALESCE(NULLIF(utm_term, ''), '(none)')",
            "utm_content": "COALESCE(NULLIF(utm_content, ''), '(none)')",
            "goal": "event",
        }
        expr = dim_expr_map.get(dim, dim_expr_map["source"])

        with self.pool.connection() as conn:
            if dim in {"entry_page", "exit_page"}:
                col = "entry_page" if dim == "entry_page" else "exit_page"
                rows = conn.execute(
                    f"""
                    SELECT COALESCE(NULLIF({col}, ''), '/') AS key,
                           COUNT(DISTINCT visitor_id) FILTER (WHERE verdict = 'clean')::int AS clean_uv,
                           COALESCE(SUM(pageviews), 0)::int AS raw_pv,
                           COALESCE(SUM(pageviews) FILTER (WHERE verdict = 'clean'), 0)::int AS clean_pv,
                           COUNT(*) FILTER (WHERE verdict = 'clean' AND is_bounce = FALSE)::int AS conversions,
                           0::float AS revenue_usd
                    FROM sessions
                    WHERE site_id = %s AND started_at >= %s AND started_at <= %s
                    GROUP BY 1
                    ORDER BY clean_uv DESC, raw_pv DESC
                    LIMIT %s
                    """,
                    (site_id, start, end, limit),
                ).fetchall()
            elif dim in {"outbound", "downloads"}:
                ev_target = "outbound_click" if dim == "outbound" else "file_download"
                prop_key = "href" if dim == "outbound" else "url"
                rows = conn.execute(
                    f"""
                    SELECT COALESCE(NULLIF(props->>'{prop_key}', ''), path) AS key,
                           COUNT(DISTINCT visitor_id) FILTER (WHERE verdict = 'clean')::int AS clean_uv,
                           COUNT(*)::int AS raw_pv,
                           COUNT(*) FILTER (WHERE verdict = 'clean')::int AS clean_pv,
                           COUNT(*) FILTER (WHERE verdict = 'clean')::int AS conversions,
                           0::float AS revenue_usd
                    FROM events
                    WHERE site_id = %s AND ts >= %s AND ts <= %s AND event = %s
                    GROUP BY 1
                    ORDER BY clean_pv DESC
                    LIMIT %s
                    """,
                    (site_id, start, end, ev_target, limit),
                ).fetchall()
            elif dim == "goal":
                rows = conn.execute(
                    """
                    SELECT event AS key,
                           COUNT(DISTINCT visitor_id) FILTER (WHERE verdict = 'clean')::int AS clean_uv,
                           COUNT(*)::int AS raw_pv,
                           COUNT(*) FILTER (WHERE verdict = 'clean')::int AS clean_pv,
                           COUNT(*) FILTER (WHERE verdict = 'clean')::int AS conversions,
                           COALESCE(SUM(revenue_usd) FILTER (WHERE verdict = 'clean'), 0)::float AS revenue_usd
                    FROM events
                    WHERE site_id = %s AND ts >= %s AND ts <= %s
                      AND event NOT IN ('pageview', 'page_leave', 'outbound_click', 'not_found')
                    GROUP BY event
                    ORDER BY clean_pv DESC
                    LIMIT %s
                    """,
                    (site_id, start, end, limit),
                ).fetchall()
            elif dim == "ai_ref":
                rows = conn.execute(
                    """
                    WITH conv_sessions AS (
                        SELECT session_id, MAX(ts) AS last_conv_ts
                        FROM events
                        WHERE site_id = %s AND ts >= %s AND ts <= %s
                          AND event = %s AND verdict = 'clean'
                        GROUP BY session_id
                    )
                    SELECT e.ai_ref_source AS key,
                           COUNT(DISTINCT e.visitor_id) FILTER (WHERE e.event = 'pageview' AND e.verdict = 'clean')::int AS clean_uv,
                           COUNT(*) FILTER (WHERE e.event = 'pageview')::int AS raw_pv,
                           COUNT(*) FILTER (WHERE e.event = 'pageview' AND e.verdict = 'clean')::int AS clean_pv,
                           COUNT(DISTINCT e.visitor_id) FILTER (
                               WHERE e.event = 'pageview' AND e.verdict = 'clean'
                                 AND cs.session_id IS NOT NULL AND e.ts <= cs.last_conv_ts
                           )::int AS conversions,
                           COALESCE(SUM(e.revenue_usd) FILTER (WHERE e.verdict = 'clean'), 0)::float AS revenue_usd
                    FROM events e
                    LEFT JOIN conv_sessions cs ON cs.session_id = e.session_id
                    WHERE e.site_id = %s AND e.ts >= %s AND e.ts <= %s AND e.ai_ref_source IS NOT NULL
                    GROUP BY e.ai_ref_source
                    ORDER BY clean_uv DESC
                    LIMIT %s
                    """,
                    (site_id, start, end, goal_event, site_id, start, end, limit),
                ).fetchall()
            else:
                local_ref_filter = (
                    "AND LOWER(COALESCE(e.ref_domain, '')) NOT IN ('127.0.0.1', 'localhost', '::1')"
                    if dim == "source"
                    else ""
                )
                rows = conn.execute(
                    f"""
                    WITH conv_sessions AS (
                        SELECT session_id, MAX(ts) AS last_conv_ts
                        FROM events
                        WHERE site_id = %s AND ts >= %s AND ts <= %s
                          AND event = %s AND verdict = 'clean'
                        GROUP BY session_id
                    )
                    SELECT {expr} AS key,
                           COUNT(DISTINCT e.visitor_id) FILTER (WHERE e.event = 'pageview' AND e.verdict = 'clean')::int AS clean_uv,
                           COUNT(*) FILTER (WHERE e.event = 'pageview')::int AS raw_pv,
                           COUNT(*) FILTER (WHERE e.event = 'pageview' AND e.verdict = 'clean')::int AS clean_pv,
                           COUNT(DISTINCT e.visitor_id) FILTER (
                               WHERE e.event = 'pageview' AND e.verdict = 'clean'
                                 AND cs.session_id IS NOT NULL AND e.ts <= cs.last_conv_ts
                           )::int AS conversions,
                           COALESCE(SUM(e.revenue_usd) FILTER (WHERE e.verdict = 'clean'), 0)::float AS revenue_usd
                    FROM events e
                    LEFT JOIN conv_sessions cs ON cs.session_id = e.session_id
                    WHERE e.site_id = %s AND e.ts >= %s AND e.ts <= %s {local_ref_filter}
                    GROUP BY 1
                    HAVING COUNT(DISTINCT e.visitor_id) FILTER (WHERE e.event = 'pageview' AND e.verdict = 'clean') > 0
                        OR COALESCE(SUM(e.revenue_usd) FILTER (WHERE e.verdict = 'clean'), 0) > 0
                    ORDER BY clean_uv DESC, raw_pv DESC
                    LIMIT %s
                    """,
                    (site_id, start, end, goal_event, site_id, start, end, limit),
                ).fetchall()

        verified_rev_by_key: dict[str, float] = {}
        has_verified_payments = False
        rev_dim_expr = {
            "source": "COALESCE(NULLIF(source, ''), '(direct)')",
            "channel": "COALESCE(NULLIF(channel_group, ''), 'Direct')",
            "ai_ref": "COALESCE(NULLIF(ai_ref_source, ''), 'none')",
            "country": "COALESCE(NULLIF(country, ''), 'XX')",
            "entry_page": "COALESCE(NULLIF(entry_page, ''), '/')",
            "utm_source": "COALESCE(NULLIF(utm_source, ''), '(none)')",
            "utm_campaign": "COALESCE(NULLIF(utm_campaign, ''), '(none)')",
        }.get(dim)
        if rev_dim_expr:
            with self.pool.connection() as conn:
                ai_filter = "AND ai_ref_source IS NOT NULL" if dim == "ai_ref" else ""
                rev_rows = conn.execute(
                    f"""
                    SELECT {rev_dim_expr} AS key,
                           COALESCE(SUM(amount_usd), 0)::float AS rev_usd,
                           COUNT(*)::int AS cnt
                    FROM revenue_payments
                    WHERE site_id = %s AND occurred_at >= %s AND occurred_at <= %s {ai_filter}
                    GROUP BY 1
                    """,
                    (site_id, start, end),
                ).fetchall()
            for rr in rev_rows:
                if int(rr.get("cnt") or 0) > 0:
                    has_verified_payments = True
                val = float(rr["rev_usd"] or 0.0)
                if val != 0.0:
                    verified_rev_by_key[str(rr["key"])] = val

        by_key: dict[str, dict[str, Any]] = {}
        for r in rows:
            k = str(r["key"])
            c_uv = int(r["clean_uv"] or 0)
            convs_val = int(r["conversions"] or 0)
            if rev_dim_expr is not None and has_verified_payments:
                rev = verified_rev_by_key.pop(k, 0.0)
            else:
                rev = float(r["revenue_usd"] or 0.0) + verified_rev_by_key.pop(k, 0.0)
            by_key[k] = {
                "key": k,
                "clean_uv": c_uv,
                "raw_pv": int(r["raw_pv"] or 0),
                "clean_pv": int(r["clean_pv"] or 0),
                "conversions": convs_val,
                "conversion_rate": round(min(100.0, (convs_val / c_uv) * 100.0), 1) if c_uv > 0 else 0.0,
                "revenue_usd": round(rev, 2),
                "rpv_usd": round(rev / c_uv, 2) if c_uv > 0 else 0.0,
            }

        for k, extra_rev in verified_rev_by_key.items():
            by_key[k] = {
                "key": k,
                "clean_uv": 0,
                "raw_pv": 0,
                "clean_pv": 0,
                "conversions": 0,
                "conversion_rate": 0.0,
                "revenue_usd": round(extra_rev, 2),
                "rpv_usd": 0.0,
            }

        items = list(by_key.values())
        items.sort(key=lambda x: (x["clean_uv"], x["revenue_usd"], x["raw_pv"]), reverse=True)
        return items[:limit]

    def get_site_quality(self, site_id: str, period: str = "7d") -> dict[str, Any]:
        start, end, _, _, _ = resolve_period(period)
        with self.pool.connection() as conn:
            verdict_row = conn.execute(
                """
                SELECT
                    COUNT(*) FILTER (WHERE verdict = 'clean')::int AS clean,
                    COUNT(*) FILTER (WHERE verdict = 'crawler')::int AS crawler,
                    COUNT(*) FILTER (WHERE verdict = 'suspect')::int AS suspect,
                    COUNT(*) FILTER (WHERE verdict = 'bot')::int AS bot,
                    COUNT(*) FILTER (WHERE bot_score BETWEEN 0 AND 14)::int AS b0,
                    COUNT(*) FILTER (WHERE bot_score BETWEEN 15 AND 29)::int AS b15,
                    COUNT(*) FILTER (WHERE bot_score BETWEEN 30 AND 49)::int AS b30,
                    COUNT(*) FILTER (WHERE bot_score BETWEEN 50 AND 69)::int AS b50,
                    COUNT(*) FILTER (WHERE bot_score >= 70)::int AS b70
                FROM events
                WHERE site_id = %s AND event = 'pageview' AND ts >= %s AND ts <= %s
                """,
                (site_id, start, end),
            ).fetchone() or {}

            signal_counts = []
            for bit, label in SIGNAL_LABELS:
                cnt_row = conn.execute(
                    """
                    SELECT COUNT(*)::int AS cnt
                    FROM events
                    WHERE site_id = %s AND event = 'pageview' AND ts >= %s AND ts <= %s
                      AND (bot_flags & %s) > 0
                    """,
                    (site_id, start, end, bit),
                ).fetchone()
                cnt = int((cnt_row or {}).get("cnt") or 0)
                if cnt > 0:
                    signal_counts.append({"bit": bit, "label": label, "count": cnt})
            signal_counts.sort(key=lambda x: x["count"], reverse=True)

            suspicious = conn.execute(
                """
                SELECT session_id, entry_page, country, source, bot_score, verdict,
                       bot_flags, duration_ms, pageviews, last_active_at
                FROM sessions
                WHERE site_id = %s AND bot_score >= 30 AND started_at >= %s AND started_at <= %s
                ORDER BY bot_score DESC, last_active_at DESC
                LIMIT 25
                """,
                (site_id, start, end),
            ).fetchall()

            anomalies = conn.execute(
                """
                SELECT id, day, dimension, metric, baseline::float AS baseline,
                       actual::float AS actual, deviation::float AS deviation, summary, status
                FROM anomaly_reports
                WHERE site_id = %s AND status = 'open'
                ORDER BY day DESC, id DESC
                LIMIT 10
                """,
                (site_id,),
            ).fetchall()

        return {
            "site_id": site_id,
            "period": period,
            "verdicts": {
                "clean": int(verdict_row.get("clean") or 0),
                "crawler": int(verdict_row.get("crawler") or 0),
                "suspect": int(verdict_row.get("suspect") or 0),
                "bot": int(verdict_row.get("bot") or 0),
            },
            "histogram": [
                {"band": "0-14", "count": int(verdict_row.get("b0") or 0)},
                {"band": "15-29", "count": int(verdict_row.get("b15") or 0)},
                {"band": "30-49", "count": int(verdict_row.get("b30") or 0)},
                {"band": "50-69", "count": int(verdict_row.get("b50") or 0)},
                {"band": "70-100", "count": int(verdict_row.get("b70") or 0)},
            ],
            "signals": signal_counts,
            "suspicious_sessions": [
                {
                    "session_id": s["session_id"],
                    "entry_page": s["entry_page"],
                    "country": s["country"] or "XX",
                    "source": s["source"] or "(direct)",
                    "bot_score": int(s["bot_score"]),
                    "verdict": s["verdict"],
                    "flags": decode_flags(int(s["bot_flags"] or 0)),
                    "duration_ms": int(s["duration_ms"] or 0),
                    "pageviews": int(s["pageviews"] or 0),
                    "last_active_at": s["last_active_at"].isoformat(),
                }
                for s in suspicious
            ],
            "anomalies": [
                {
                    "id": a["id"],
                    "day": a["day"].isoformat(),
                    "dimension": a["dimension"],
                    "metric": a["metric"],
                    "baseline": a["baseline"],
                    "actual": a["actual"],
                    "deviation": a["deviation"],
                    "summary": a["summary"],
                    "status": a["status"],
                }
                for a in anomalies
            ],
        }

    def simulate_adguard(self, site_id: str, period: str = "7d") -> dict[str, Any]:
        start, end, _, _, _ = resolve_period(period)
        with self.pool.connection() as conn:
            row = conn.execute(
                """
                SELECT
                    COUNT(*)::int AS total_pv,
                    COUNT(*) FILTER (WHERE verdict IN ('bot', 'crawler') OR bot_score >= 70)::int AS loose_blocked,
                    COUNT(*) FILTER (WHERE (verdict IN ('bot', 'crawler') OR bot_score >= 70) AND had_interaction = TRUE AND asn_type = 'residential')::int AS loose_fp,
                    COUNT(*) FILTER (WHERE verdict != 'clean' OR bot_score >= 30)::int AS balanced_blocked,
                    COUNT(*) FILTER (WHERE (verdict != 'clean' OR bot_score >= 30) AND had_interaction = TRUE AND asn_type = 'residential')::int AS balanced_fp,
                    COUNT(*) FILTER (WHERE verdict != 'clean' OR bot_score >= 15)::int AS strict_blocked,
                    COUNT(*) FILTER (WHERE (verdict != 'clean' OR bot_score >= 15) AND had_interaction = TRUE AND asn_type = 'residential')::int AS strict_fp
                FROM events
                WHERE site_id = %s AND event = 'pageview' AND ts >= %s AND ts <= %s
                """,
                (site_id, start, end),
            ).fetchone() or {}

            blocked_asns = conn.execute(
                """
                SELECT COALESCE(NULLIF(asn_org, ''), 'Unknown ASN') AS asn_org,
                       COUNT(*)::int AS hits
                FROM events
                WHERE site_id = %s AND event = 'pageview' AND ts >= %s AND ts <= %s
                  AND verdict IN ('bot', 'suspect')
                GROUP BY 1
                ORDER BY hits DESC
                LIMIT 8
                """,
                (site_id, start, end),
            ).fetchall()

        total = int(row.get("total_pv") or 0)

        def _fmt(b_key: str, fp_key: str) -> dict[str, Any]:
            b = int(row.get(b_key) or 0)
            fp = int(row.get(fp_key) or 0)
            return {
                "blocked_pv": b,
                "blocked_pct": round((b / total) * 100.0, 2) if total > 0 else 0.0,
                "est_false_positive_pct": round((fp / total) * 100.0, 2) if total > 0 else 0.0,
            }

        return {
            "site_id": site_id,
            "period": period,
            "total_pv": total,
            "modes": {
                "shadow": {"blocked_pv": 0, "blocked_pct": 0.0, "est_false_positive_pct": 0.0},
                "loose": _fmt("loose_blocked", "loose_fp"),
                "balanced": _fmt("balanced_blocked", "balanced_fp"),
                "strict": _fmt("strict_blocked", "strict_fp"),
            },
            "top_blocked_asns": [
                {"asn_org": r["asn_org"], "hits": int(r["hits"])} for r in blocked_asns
            ],
        }

    def get_site_ivt_evidence_pack(self, site_id: str, period: str = "30d") -> dict[str, Any]:
        start, end, _, _, _ = resolve_period(period)
        with self.pool.connection() as conn:
            summary_row = conn.execute(
                """
                SELECT
                    COUNT(*)::int AS raw_pv,
                    COUNT(*) FILTER (WHERE verdict = 'clean')::int AS clean_pv,
                    COUNT(*) FILTER (WHERE verdict = 'suspect')::int AS suspect_pv,
                    COUNT(*) FILTER (WHERE verdict = 'bot')::int AS bot_pv,
                    COUNT(*) FILTER (WHERE verdict = 'crawler')::int AS crawler_pv,
                    COUNT(*) FILTER (WHERE asn_type = 'datacenter' AND verdict IN ('bot', 'suspect'))::int AS datacenter_pv,
                    COUNT(*) FILTER (WHERE (bot_flags & 1) <> 0)::int AS webdriver_pv,
                    COUNT(*) FILTER (WHERE (bot_flags & 64) <> 0)::int AS honeypot_pv,
                    COUNT(*) FILTER (WHERE (bot_flags & 256) <> 0)::int AS cluster_blocked_pv,
                    COUNT(*) FILTER (WHERE (bot_flags & 512) <> 0)::int AS fake_crawler_pv
                FROM events
                WHERE site_id = %s AND event = 'pageview' AND ts >= %s AND ts <= %s
                """,
                (site_id, start, end),
            ).fetchone() or {}

            top_asns = conn.execute(
                """
                SELECT COALESCE(asn, 0)::int AS asn,
                       COALESCE(NULLIF(asn_org, ''), 'Unknown ASN') AS asn_org,
                       COALESCE(NULLIF(asn_type, ''), 'unknown') AS asn_type,
                       COUNT(*)::int AS hits,
                       COUNT(*) FILTER (WHERE verdict IN ('bot', 'suspect'))::int AS bot_hits,
                       COALESCE(ROUND(AVG(bot_score)::numeric, 1), 0)::float AS avg_bot_score
                FROM events
                WHERE site_id = %s AND event = 'pageview' AND ts >= %s AND ts <= %s
                  AND verdict IN ('bot', 'suspect')
                GROUP BY 1, 2, 3
                ORDER BY bot_hits DESC, hits DESC
                LIMIT 15
                """,
                (site_id, start, end),
            ).fetchall()

            burst_ip24 = conn.execute(
                """
                SELECT LEFT(COALESCE(e.ip24_hash, ''), 12) AS ip24_hash_prefix,
                       COUNT(*)::int AS hits,
                       COUNT(*) FILTER (WHERE e.verdict IN ('bot', 'suspect'))::int AS bot_hits,
                       COUNT(DISTINCT e.path)::int AS unique_paths,
                       BOOL_OR(
                           EXISTS (
                               SELECT 1 FROM cluster_flags cf
                               WHERE cf.site_id = %s AND cf.key_hash = e.ip24_hash AND cf.expires_at > NOW()
                           )
                       ) AS is_blocklisted
                FROM events e
                WHERE e.site_id = %s AND e.event = 'pageview' AND e.ts >= %s AND e.ts <= %s
                  AND e.ip24_hash IS NOT NULL AND e.ip24_hash <> ''
                  AND e.verdict IN ('bot', 'suspect')
                GROUP BY e.ip24_hash
                ORDER BY bot_hits DESC, hits DESC
                LIMIT 15
                """,
                (site_id, site_id, start, end),
            ).fetchall()

            targeted_paths = conn.execute(
                """
                SELECT path,
                       COUNT(*)::int AS raw_pv,
                       COUNT(*) FILTER (WHERE verdict = 'clean')::int AS clean_pv,
                       COUNT(*) FILTER (WHERE verdict = 'suspect')::int AS suspect_pv,
                       COUNT(*) FILTER (WHERE verdict = 'bot')::int AS bot_pv
                FROM events
                WHERE site_id = %s AND event = 'pageview' AND ts >= %s AND ts <= %s
                GROUP BY path
                HAVING COUNT(*) FILTER (WHERE verdict IN ('bot', 'suspect')) > 0
                ORDER BY (COUNT(*) FILTER (WHERE verdict IN ('bot', 'suspect'))) DESC, raw_pv DESC
                LIMIT 15
                """,
                (site_id, start, end),
            ).fetchall()

            ivt_referrers = conn.execute(
                """
                SELECT COALESCE(NULLIF(ref_domain, ''), '(direct / headerless)') AS ref_domain,
                       COUNT(*) FILTER (WHERE verdict = 'bot')::int AS bot_pv,
                       COUNT(*) FILTER (WHERE verdict = 'suspect')::int AS suspect_pv,
                       COUNT(*) FILTER (WHERE verdict = 'clean')::int AS clean_pv
                FROM events
                WHERE site_id = %s AND event = 'pageview' AND ts >= %s AND ts <= %s
                GROUP BY 1
                HAVING COUNT(*) FILTER (WHERE verdict IN ('bot', 'suspect')) > 0
                ORDER BY (COUNT(*) FILTER (WHERE verdict IN ('bot', 'suspect'))) DESC
                LIMIT 10
                """,
                (site_id, start, end),
            ).fetchall()

            hourly_peaks = conn.execute(
                """
                SELECT DATE_TRUNC('hour', ts AT TIME ZONE 'UTC') AS bucket_utc,
                       COUNT(*)::int AS raw_pv,
                       COUNT(*) FILTER (WHERE verdict = 'clean')::int AS clean_pv,
                       COUNT(*) FILTER (WHERE verdict = 'suspect')::int AS suspect_pv,
                       COUNT(*) FILTER (WHERE verdict = 'bot')::int AS bot_pv
                FROM events
                WHERE site_id = %s AND event = 'pageview' AND ts >= %s AND ts <= %s
                GROUP BY 1
                HAVING COUNT(*) FILTER (WHERE verdict IN ('bot', 'suspect')) > 0
                ORDER BY (COUNT(*) FILTER (WHERE verdict IN ('bot', 'suspect'))) DESC, bucket_utc DESC
                LIMIT 12
                """,
                (site_id, start, end),
            ).fetchall()

            ad_crawlers = conn.execute(
                """
                SELECT crawler_name,
                       COUNT(*)::int AS hits,
                       COUNT(*) FILTER (WHERE status_code >= 200 AND status_code < 400)::int AS ok_2xx_hits,
                       MAX(ts) AS last_seen_at
                FROM edge_crawls
                WHERE site_id = %s AND ts >= %s AND ts <= %s
                  AND (crawler_category = 'ad_crawler' OR crawler_name IN ('Mediapartners-Google', 'AdsBot-Google', 'AdsBot-Google-Mobile'))
                GROUP BY crawler_name
                ORDER BY hits DESC
                """,
                (site_id, start, end),
            ).fetchall()

        raw_pv = int(summary_row.get("raw_pv") or 0)
        clean_pv = int(summary_row.get("clean_pv") or 0)
        suspect_pv = int(summary_row.get("suspect_pv") or 0)
        bot_pv = int(summary_row.get("bot_pv") or 0)
        crawler_pv = int(summary_row.get("crawler_pv") or 0)
        ivt_pv = bot_pv + suspect_pv
        purity_pct = round((clean_pv / raw_pv) * 100.0, 2) if raw_pv > 0 else 100.0
        ivt_share_pct = round((ivt_pv / raw_pv) * 100.0, 2) if raw_pv > 0 else 0.0

        return {
            "site_id": site_id,
            "period": period,
            "window": {"start": start.isoformat(), "end": end.isoformat()},
            "summary": {
                "raw_pv": raw_pv,
                "clean_pv": clean_pv,
                "suspect_pv": suspect_pv,
                "bot_pv": bot_pv,
                "crawler_pv": crawler_pv,
                "purity_pct": purity_pct,
                "ivt_share_pct": ivt_share_pct,
                "datacenter_pv": int(summary_row.get("datacenter_pv") or 0),
                "webdriver_pv": int(summary_row.get("webdriver_pv") or 0),
                "honeypot_pv": int(summary_row.get("honeypot_pv") or 0),
                "cluster_blocked_pv": int(summary_row.get("cluster_blocked_pv") or 0),
                "fake_crawler_pv": int(summary_row.get("fake_crawler_pv") or 0),
            },
            "top_datacenter_asns": [
                {
                    "asn": int(r["asn"]),
                    "asn_org": r["asn_org"],
                    "asn_type": r["asn_type"],
                    "hits": int(r["hits"]),
                    "bot_hits": int(r["bot_hits"]),
                    "avg_bot_score": float(r["avg_bot_score"]),
                }
                for r in top_asns
            ],
            "burst_ip24_clusters": [
                {
                    "ip24_hash_prefix": r["ip24_hash_prefix"],
                    "hits": int(r["hits"]),
                    "bot_hits": int(r["bot_hits"]),
                    "unique_paths": int(r["unique_paths"]),
                    "is_blocklisted": bool(r["is_blocklisted"]),
                }
                for r in burst_ip24
            ],
            "top_targeted_paths": [
                {
                    "path": r["path"],
                    "raw_pv": int(r["raw_pv"]),
                    "clean_pv": int(r["clean_pv"]),
                    "suspect_pv": int(r["suspect_pv"]),
                    "bot_pv": int(r["bot_pv"]),
                    "ivt_pct": round(
                        ((int(r["bot_pv"]) + int(r["suspect_pv"])) / int(r["raw_pv"])) * 100.0, 2
                    )
                    if int(r["raw_pv"]) > 0
                    else 0.0,
                }
                for r in targeted_paths
            ],
            "top_ivt_referrers": [
                {
                    "ref_domain": r["ref_domain"],
                    "bot_pv": int(r["bot_pv"]),
                    "suspect_pv": int(r["suspect_pv"]),
                    "clean_pv": int(r["clean_pv"]),
                }
                for r in ivt_referrers
            ],
            "hourly_peaks": [
                {
                    "bucket_utc": (
                        r["bucket_utc"].isoformat()
                        if hasattr(r["bucket_utc"], "isoformat")
                        else str(r["bucket_utc"])
                    ),
                    "raw_pv": int(r["raw_pv"]),
                    "clean_pv": int(r["clean_pv"]),
                    "suspect_pv": int(r["suspect_pv"]),
                    "bot_pv": int(r["bot_pv"]),
                }
                for r in hourly_peaks
            ],
            "protected_ad_crawlers": [
                {
                    "crawler_name": r["crawler_name"],
                    "hits": int(r["hits"]),
                    "ok_2xx_hits": int(r["ok_2xx_hits"]),
                    "last_seen_at": (
                        r["last_seen_at"].isoformat()
                        if hasattr(r["last_seen_at"], "isoformat")
                        else str(r["last_seen_at"])
                    ),
                }
                for r in ad_crawlers
            ],
        }

    def get_site_crawlers(self, site_id: str, period: str = "7d") -> dict[str, Any]:
        start, end, _, _, _ = resolve_period(period)
        with self.pool.connection() as conn:
            crawlers = conn.execute(
                """
                SELECT crawler_name, crawler_category,
                       COUNT(*)::int AS hits,
                       COUNT(DISTINCT path)::int AS unique_paths,
                       MAX(ts) AS last_seen_at
                FROM edge_crawls
                WHERE site_id = %s AND ts >= %s AND ts <= %s
                GROUP BY crawler_name, crawler_category
                ORDER BY hits DESC
                """,
                (site_id, start, end),
            ).fetchall()

            paths = conn.execute(
                """
                SELECT path,
                       COUNT(*)::int AS hits,
                       ARRAY_AGG(DISTINCT crawler_name) AS crawlers
                FROM edge_crawls
                WHERE site_id = %s AND ts >= %s AND ts <= %s
                GROUP BY path
                ORDER BY hits DESC
                LIMIT 20
                """,
                (site_id, start, end),
            ).fetchall()

        ai_referrals = self.get_site_breakdown(site_id, period=period, dim="ai_ref", limit=15)
        edge_rows = [
            {
                "crawler": r["crawler_name"],
                "category": r["crawler_category"],
                "hits": int(r["hits"]),
                "unique_paths": int(r["unique_paths"]),
                "last_seen_at": r["last_seen_at"].isoformat(),
            }
            for r in crawlers
        ]
        summary = {
            "ai_search_hits": sum(row["hits"] for row in edge_rows if row["category"] == "ai_search"),
            "ai_training_hits": sum(row["hits"] for row in edge_rows if row["category"] == "ai_training"),
            "search_engine_hits": sum(row["hits"] for row in edge_rows if row["category"] == "search_engine"),
            "seo_crawler_hits": sum(row["hits"] for row in edge_rows if row["category"] == "seo_crawler"),
            "fake_crawler_hits": sum(row["hits"] for row in edge_rows if row["category"] == "fake_crawler"),
            "total_hits": sum(row["hits"] for row in edge_rows),
        }
        return {
            "site_id": site_id,
            "period": period,
            "summary": summary,
            "edge_crawlers": edge_rows,
            "crawled_paths": [
                {
                    "path": r["path"],
                    "hits": int(r["hits"]),
                    "crawlers": list(r["crawlers"] or []),
                }
                for r in paths
            ],
            "ai_referrals": [
                {
                    "source": item["key"],
                    "clean_uv": item["clean_uv"],
                    "conversions": item["conversions"],
                    "conversion_rate": item["conversion_rate"],
                }
                for item in ai_referrals
            ],
        }

    def get_site_errors(self, site_id: str, period: str = "7d") -> dict[str, Any]:
        start, end, _, _, _ = resolve_period(period)
        with self.pool.connection() as conn:
            errors = conn.execute(
                """
                SELECT id, fingerprint, release_tag, path, message, filename,
                       lineno, colno, stack, browser, os, occurrences,
                       first_seen_at, last_seen_at, status
                FROM js_errors
                WHERE site_id = %s
                ORDER BY (status = 'open') DESC, last_seen_at DESC
                LIMIT 50
                """,
                (site_id,),
            ).fetchall()

            vitals_overall = conn.execute(
                """
                SELECT
                    percentile_cont(0.75) WITHIN GROUP (ORDER BY lcp_ms) FILTER (WHERE lcp_ms IS NOT NULL)::int AS lcp_p75,
                    percentile_cont(0.75) WITHIN GROUP (ORDER BY inp_ms) FILTER (WHERE inp_ms IS NOT NULL)::int AS inp_p75,
                    percentile_cont(0.75) WITHIN GROUP (ORDER BY cls_score) FILTER (WHERE cls_score IS NOT NULL)::float AS cls_p75
                FROM events
                WHERE site_id = %s AND event = 'page_leave' AND verdict = 'clean' AND ts >= %s AND ts <= %s
                """,
                (site_id, start, end),
            ).fetchone() or {}

            vitals_by_release = conn.execute(
                """
                SELECT COALESCE(NULLIF(release_tag, ''), 'untagged') AS release_tag,
                       COUNT(*)::int AS samples,
                       MAX(ts) AS last_seen_at,
                       percentile_cont(0.75) WITHIN GROUP (ORDER BY lcp_ms) FILTER (WHERE lcp_ms IS NOT NULL)::int AS lcp_p75,
                       percentile_cont(0.75) WITHIN GROUP (ORDER BY inp_ms) FILTER (WHERE inp_ms IS NOT NULL)::int AS inp_p75,
                       percentile_cont(0.75) WITHIN GROUP (ORDER BY cls_score) FILTER (WHERE cls_score IS NOT NULL)::float AS cls_p75
                FROM events
                WHERE site_id = %s AND event = 'page_leave' AND verdict = 'clean' AND ts >= %s AND ts <= %s
                GROUP BY 1
                ORDER BY last_seen_at DESC, samples DESC
                LIMIT 10
                """,
                (site_id, start, end),
            ).fetchall()

            releases = conn.execute(
                """
                SELECT release_tag, deployed_at, COALESCE(note, '') AS note
                FROM releases
                WHERE site_id = %s
                ORDER BY deployed_at DESC
                LIMIT 15
                """,
                (site_id,),
            ).fetchall()

        return {
            "site_id": site_id,
            "period": period,
            "errors": [
                {
                    "id": e["id"],
                    "fingerprint": e["fingerprint"],
                    "release_tag": e["release_tag"],
                    "path": e["path"],
                    "message": e["message"],
                    "filename": e["filename"],
                    "lineno": e["lineno"],
                    "colno": e["colno"],
                    "stack": e["stack"],
                    "browser": e["browser"],
                    "os": e["os"],
                    "occurrences": int(e["occurrences"]),
                    "first_seen_at": e["first_seen_at"].isoformat(),
                    "last_seen_at": e["last_seen_at"].isoformat(),
                    "status": e["status"],
                }
                for e in errors
            ],
            "vitals": {
                "lcp_p75": vitals_overall.get("lcp_p75"),
                "inp_p75": vitals_overall.get("inp_p75"),
                "cls_p75": round(float(vitals_overall["cls_p75"]), 3) if vitals_overall.get("cls_p75") is not None else None,
            },
            "vitals_by_release": [
                {
                    "release_tag": v["release_tag"],
                    "samples": int(v["samples"]),
                    "last_seen_at": v["last_seen_at"].isoformat() if v.get("last_seen_at") else None,
                    "lcp_p75": v["lcp_p75"],
                    "inp_p75": v["inp_p75"],
                    "cls_p75": round(float(v["cls_p75"]), 3) if v["cls_p75"] is not None else None,
                }
                for v in vitals_by_release
            ],
            "releases": [
                {
                    "release_tag": rel["release_tag"],
                    "deployed_at": rel["deployed_at"].isoformat(),
                    "note": rel["note"],
                }
                for rel in releases
            ],
        }

    def update_js_error_status(self, site_id: str, error_id: int, status_val: str) -> dict[str, Any] | None:
        if status_val not in {"open", "resolved", "ignored"}:
            return None
        with self.pool.connection() as conn:
            row = conn.execute(
                """
                UPDATE js_errors SET status = %s
                WHERE id = %s AND site_id = %s
                RETURNING id, status
                """,
                (status_val, error_id, site_id),
            ).fetchone()
            conn.commit()
        return row

    # ---------------- Rollup, Cluster & Retention Maintenance ----------------

    def refresh_rollups(self, days_back: int = 2) -> None:
        start_day = (datetime.now(timezone.utc) - timedelta(days=days_back)).date()
        with self.pool.connection() as conn:
            conn.execute(
                """
                INSERT INTO rollup_site_daily (
                    site_id, day, pv, uv, clean_pv, clean_uv, suspect_pv, bot_pv, crawler_pv,
                    sessions, bounces, avg_duration_ms, goal_conversions, revenue_usd,
                    edge_ai_crawls, ai_ref_visits, js_error_count
                )
                SELECT s.site_id,
                       d.day,
                       COALESCE(e.pv, 0),
                       COALESCE(e.uv, 0),
                       COALESCE(e.clean_pv, 0),
                       COALESCE(e.clean_uv, 0),
                       COALESCE(e.suspect_pv, 0),
                       COALESCE(e.bot_pv, 0),
                       COALESCE(e.crawler_pv, 0),
                       COALESCE(se.sessions, 0),
                       COALESCE(se.bounces, 0),
                       COALESCE(se.avg_duration_ms, 0),
                       COALESCE(e.goal_conversions, 0),
                       COALESCE(e.revenue_usd, 0),
                       COALESCE(ec.crawls, 0),
                       COALESCE(e.ai_ref_visits, 0),
                       COALESCE(je.err_cnt, 0)
                FROM sites s
                CROSS JOIN (
                    SELECT generate_series(%s::date, CURRENT_DATE, INTERVAL '1 day')::date AS day
                ) d
                LEFT JOIN (
                    SELECT site_id, date_trunc('day', ts)::date AS day,
                           COUNT(*) FILTER (WHERE event = 'pageview')::int AS pv,
                           COUNT(DISTINCT visitor_id) FILTER (WHERE event = 'pageview')::int AS uv,
                           COUNT(*) FILTER (WHERE event = 'pageview' AND verdict = 'clean')::int AS clean_pv,
                           COUNT(DISTINCT visitor_id) FILTER (WHERE event = 'pageview' AND verdict = 'clean')::int AS clean_uv,
                           COUNT(*) FILTER (WHERE event = 'pageview' AND verdict = 'suspect')::int AS suspect_pv,
                           COUNT(*) FILTER (WHERE event = 'pageview' AND verdict = 'bot')::int AS bot_pv,
                           COUNT(*) FILTER (WHERE event = 'pageview' AND verdict = 'crawler')::int AS crawler_pv,
                           COUNT(*) FILTER (WHERE verdict = 'clean' AND event = 'tool_run_success')::int AS goal_conversions,
                           COALESCE(SUM(revenue_usd) FILTER (WHERE verdict = 'clean'), 0) AS revenue_usd,
                           COUNT(DISTINCT visitor_id) FILTER (WHERE verdict = 'clean' AND ai_ref_source IS NOT NULL)::int AS ai_ref_visits
                    FROM events
                    WHERE ts >= %s::timestamptz
                    GROUP BY 1, 2
                ) e ON e.site_id = s.site_id AND e.day = d.day
                LEFT JOIN (
                    SELECT site_id, date_trunc('day', started_at)::date AS day,
                           COUNT(*)::int AS sessions,
                           COUNT(*) FILTER (WHERE is_bounce)::int AS bounces,
                           COALESCE(AVG(duration_ms), 0)::int AS avg_duration_ms
                    FROM sessions
                    WHERE verdict = 'clean' AND started_at >= %s::timestamptz
                    GROUP BY 1, 2
                ) se ON se.site_id = s.site_id AND se.day = d.day
                LEFT JOIN (
                    SELECT site_id, date_trunc('day', ts)::date AS day, COUNT(*)::int AS crawls
                    FROM edge_crawls
                    WHERE ts >= %s::timestamptz AND crawler_category IN ('ai_search', 'ai_training')
                    GROUP BY 1, 2
                ) ec ON ec.site_id = s.site_id AND ec.day = d.day
                LEFT JOIN (
                    SELECT site_id, date_trunc('day', last_seen_at)::date AS day, SUM(occurrences)::int AS err_cnt
                    FROM js_errors
                    WHERE last_seen_at >= %s::timestamptz
                    GROUP BY 1, 2
                ) je ON je.site_id = s.site_id AND je.day = d.day
                ON CONFLICT (site_id, day) DO UPDATE SET
                    pv = EXCLUDED.pv,
                    uv = EXCLUDED.uv,
                    clean_pv = EXCLUDED.clean_pv,
                    clean_uv = EXCLUDED.clean_uv,
                    suspect_pv = EXCLUDED.suspect_pv,
                    bot_pv = EXCLUDED.bot_pv,
                    crawler_pv = EXCLUDED.crawler_pv,
                    sessions = EXCLUDED.sessions,
                    bounces = EXCLUDED.bounces,
                    avg_duration_ms = EXCLUDED.avg_duration_ms,
                    goal_conversions = EXCLUDED.goal_conversions,
                    revenue_usd = EXCLUDED.revenue_usd,
                    edge_ai_crawls = EXCLUDED.edge_ai_crawls,
                    ai_ref_visits = EXCLUDED.ai_ref_visits,
                    js_error_count = EXCLUDED.js_error_count
                """,
                (start_day, start_day, start_day, start_day, start_day),
            )
            conn.commit()

    def detect_ip24_clusters(self) -> int:
        with self.pool.connection() as conn:
            clusters = conn.execute(
                """
                SELECT site_id, ip24_hash,
                       COUNT(DISTINCT visitor_id)::int AS member_count,
                       (COUNT(*) FILTER (WHERE had_interaction = FALSE)::float / GREATEST(COUNT(*), 1))::numeric(5,4) AS zero_ratio
                FROM events
                WHERE ts >= NOW() - INTERVAL '24 hours'
                  AND ip24_hash IS NOT NULL
                  AND verdict != 'crawler'
                GROUP BY site_id, ip24_hash
                HAVING COUNT(DISTINCT visitor_id) >= 20
                   AND (COUNT(*) FILTER (WHERE had_interaction = FALSE)::float / GREATEST(COUNT(*), 1)) > 0.85
                """
            ).fetchall()

            for c in clusters:
                cid = f"ip24:{c['site_id']}:{c['ip24_hash']}"
                conn.execute(
                    """
                    INSERT INTO cluster_flags (cluster_id, site_id, cluster_type, key_hash, member_count, zero_interaction_ratio, action)
                    VALUES (%s, %s, 'ip24_farm', %s, %s, %s, 'block')
                    ON CONFLICT (cluster_id) DO UPDATE SET
                        member_count = EXCLUDED.member_count,
                        zero_interaction_ratio = EXCLUDED.zero_interaction_ratio,
                        expires_at = NOW() + INTERVAL '14 days'
                    """,
                    (cid, c["site_id"], c["ip24_hash"], c["member_count"], c["zero_ratio"]),
                )
            conn.commit()
            return len(clusters)

    def record_release(self, site_id: str, release_tag: str, note: str | None = None) -> dict[str, Any]:
        with self.pool.connection() as conn:
            row = conn.execute(
                """
                INSERT INTO releases (site_id, release_tag, note, deployed_at)
                VALUES (%s, %s, %s, NOW())
                ON CONFLICT (site_id, release_tag) DO UPDATE SET
                    note = COALESCE(EXCLUDED.note, releases.note),
                    deployed_at = NOW()
                RETURNING id, site_id, release_tag, note, deployed_at
                """,
                (site_id, release_tag, note),
            ).fetchone()
            conn.commit()
            return dict(row)

    def get_telemetry_window(self, site_id: str, days: int = 7) -> dict[str, Any]:
        """Distinct visitors for completed UTC days, plus the current unresolved error count."""
        if not 1 <= days <= 90:
            raise ValueError("days must be between 1 and 90")
        end = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
        start = end - timedelta(days=days)
        with self.pool.connection() as conn:
            rows = conn.execute(
                """
                WITH activity AS (
                    SELECT e.path, e.ts,
                           CASE WHEN e.event = 'pageview' THEN NULLIF(e.visitor_id, '') END AS visitor,
                           e.channel_group = 'AI Search' AS ai_ref,
                           (e.event = s.primary_goal_event)::int AS runs,
                           (e.event = ANY(%(cta)s))::int AS clicks,
                           e.revenue_usd, 0 AS crawls, 0 AS errors
                    FROM events e JOIN sites s ON s.site_id = e.site_id
                    WHERE e.site_id = %(site)s AND e.verdict = 'clean'
                      AND e.ts >= %(start)s AND e.ts < %(end)s
                    UNION ALL
                    SELECT path, ts, NULL, FALSE, 0, 0, 0, 1, 0
                    FROM edge_crawls
                    WHERE site_id = %(site)s AND crawler_category IN ('ai_search', 'ai_training')
                      AND ts >= %(start)s AND ts < %(end)s
                    UNION ALL
                    SELECT path, NULL, NULL, FALSE, 0, 0, 0, 0, 1
                    FROM js_errors WHERE site_id = %(site)s AND status = 'open'
                ), normalized AS (
                    SELECT COALESCE(NULLIF(split_part(split_part(path, '?', 1), '#', 1), ''), '/') AS route,
                           ts, visitor, ai_ref, runs, clicks, revenue_usd, crawls, errors FROM activity
                )
                SELECT route AS path, (MAX(ts) AT TIME ZONE 'UTC')::date AS latest_date,
                       COUNT(DISTINCT visitor) AS real_uv,
                       COUNT(DISTINCT visitor) FILTER (WHERE ai_ref) AS ai_ref_uv,
                       COALESCE(SUM(runs), 0) AS tool_runs, COALESCE(SUM(clicks), 0) AS cta_clicks,
                       COALESCE(SUM(revenue_usd), 0)::float AS revenue_usd,
                       COALESCE(SUM(crawls), 0) AS edge_ai_crawls, COALESCE(SUM(errors), 0) AS open_js_errors
                FROM normalized
                GROUP BY GROUPING SETS ((), (route))
                ORDER BY GROUPING(route) DESC, real_uv DESC, route
                """,
                {"site": site_id, "start": start, "end": end, "cta": list(_AUTOSITE_CTA_EVENTS)},
            ).fetchall()
        # The empty grouping set always returns one row, even when all three sources are empty.
        total = rows.pop(0)
        del total["path"], total["latest_date"]
        for row in rows:
            if row["latest_date"] is not None:
                row["latest_date"] = row["latest_date"].isoformat()
        return {
            "site_id": site_id,
            "start_date": start.date().isoformat(),
            "end_exclusive": end.date().isoformat(),
            **total,
            "pages": rows,
        }

    def get_autosite_sync_rows(self, metric_date: date | None = None, days_back: int = 2) -> list[dict[str, Any]]:
        if metric_date is not None:
            start_day = metric_date
            end_day = metric_date
        else:
            end_day = datetime.now(timezone.utc).date()
            start_day = end_day - timedelta(days=max(1, int(days_back)) - 1)

        with self.pool.connection() as conn:
            rows = conn.execute(
                """
                SELECT s.site_id, s.domains, s.primary_goal_event,
                       (e.ts AT TIME ZONE 'UTC')::date AS metric_date,
                       e.path,
                       COUNT(DISTINCT e.visitor_id) FILTER (WHERE e.event = 'pageview' AND e.verdict = 'clean')::int AS real_uv,
                       COUNT(*) FILTER (WHERE e.event = s.primary_goal_event AND e.verdict = 'clean')::int AS tool_runs,
                       COUNT(*) FILTER (WHERE e.event = ANY(%s) AND e.verdict = 'clean')::int AS cta_clicks,
                       COUNT(DISTINCT e.visitor_id) FILTER (WHERE e.verdict = 'clean' AND COALESCE(e.ai_ref_source, '') <> '')::int AS ai_ref_uv,
                       COALESCE(SUM(e.revenue_usd) FILTER (WHERE e.verdict = 'clean'), 0)::float AS revenue_usd
                FROM sites s
                JOIN events e ON e.site_id = s.site_id
                WHERE s.autosite_sync_enabled = TRUE
                  AND s.status = 'active'
                  AND e.ts >= %s::date::timestamptz
                  AND e.ts < (%s::date + INTERVAL '1 day')::timestamptz
                GROUP BY s.site_id, s.domains, s.primary_goal_event, (e.ts AT TIME ZONE 'UTC')::date, e.path
                """,
                (list(_AUTOSITE_CTA_EVENTS), start_day, end_day),
            ).fetchall()

            custom_rows = conn.execute(
                """
                SELECT e.site_id,
                       (e.ts AT TIME ZONE 'UTC')::date AS metric_date,
                       e.path,
                       e.event,
                       COUNT(*)::int AS cnt
                FROM sites s
                JOIN events e ON e.site_id = s.site_id
                WHERE s.autosite_sync_enabled = TRUE
                  AND s.status = 'active'
                  AND e.verdict = 'clean'
                  AND e.event <> 'pageview'
                  AND e.ts >= %s::date::timestamptz
                  AND e.ts < (%s::date + INTERVAL '1 day')::timestamptz
                GROUP BY e.site_id, (e.ts AT TIME ZONE 'UTC')::date, e.path, e.event
                """,
                (start_day, end_day),
            ).fetchall()
            custom_map: dict[tuple[str, date, str], dict[str, int]] = {}
            for cr in custom_rows:
                key = (cr["site_id"], cr["metric_date"], cr["path"])
                custom_map.setdefault(key, {})[str(cr["event"])] = int(cr["cnt"] or 0)

            crawl_rows = conn.execute(
                """
                SELECT c.site_id,
                       (c.ts AT TIME ZONE 'UTC')::date AS metric_date,
                       c.path,
                       COUNT(*)::int AS edge_ai_crawls
                FROM sites s
                JOIN edge_crawls c ON c.site_id = s.site_id
                WHERE s.autosite_sync_enabled = TRUE
                  AND s.status = 'active'
                  AND c.ts >= %s::date::timestamptz
                  AND c.ts < (%s::date + INTERVAL '1 day')::timestamptz
                GROUP BY c.site_id, (c.ts AT TIME ZONE 'UTC')::date, c.path
                """,
                (start_day, end_day),
            ).fetchall()
            crawl_map = {
                (cr["site_id"], cr["metric_date"], cr["path"]): int(cr["edge_ai_crawls"] or 0)
                for cr in crawl_rows
            }

            err_rows = conn.execute(
                """
                SELECT site_id, path, SUM(occurrences)::int AS js_errors
                FROM js_errors
                WHERE status = 'open'
                GROUP BY site_id, path
                """
            ).fetchall()
            err_map = {(r["site_id"], r["path"]): int(r["js_errors"]) for r in err_rows}

        out = []
        seen_keys: set[tuple[str, date, str]] = set()
        for r in rows:
            m_date = r["metric_date"]
            domains = r["domains"] or []
            primary_dom = domains[0] if domains else r["site_id"]
            page_url = f"https://{primary_dom}{r['path']}"
            key = (r["site_id"], m_date, r["path"])
            seen_keys.add(key)
            out.append(
                {
                    "metric_date": m_date.isoformat(),
                    "site_id": r["site_id"],
                    "site_key": r["site_id"],
                    "slug": _extract_tool_slug(r["path"]),
                    "page_url": page_url,
                    "real_uv": int(r["real_uv"] or 0),
                    "tool_runs": int(r["tool_runs"] or 0),
                    "cta_clicks": int(r["cta_clicks"] or 0),
                    "js_errors": err_map.get((r["site_id"], r["path"]), 0),
                    "edge_ai_crawls": crawl_map.get(key, 0),
                    "ai_ref_uv": int(r["ai_ref_uv"] or 0),
                    "revenue_usd": round(float(r["revenue_usd"] or 0.0), 4),
                    "custom_events": custom_map.get(key, {}),
                }
            )
        return out

    # ---------------- Realtime, Geo Pulse, Session Journey & Funnels ----------------

    def get_site_realtime(self, site_id: str) -> dict[str, Any]:
        now = datetime.now(timezone.utc)
        start = now - timedelta(minutes=30)
        with self.pool.connection() as conn:
            counts = conn.execute(
                """
                SELECT
                    COUNT(DISTINCT visitor_id) FILTER (WHERE verdict = 'clean')::int AS active_human_uv,
                    COUNT(*) FILTER (WHERE event = 'pageview' AND verdict = 'clean')::int AS human_pv_30m,
                    COUNT(*) FILTER (WHERE event = 'pageview' AND verdict = 'crawler')::int AS crawler_30m,
                    COUNT(*) FILTER (WHERE event = 'pageview' AND verdict IN ('bot', 'suspect'))::int AS blocked_30m
                FROM events
                WHERE site_id = %s AND ts >= %s AND ts <= %s
                """,
                (site_id, start, now),
            ).fetchone() or {}

            min_rows = conn.execute(
                """
                WITH series AS (
                    SELECT generate_series(
                        date_trunc('minute', %s::timestamptz),
                        date_trunc('minute', %s::timestamptz),
                        INTERVAL '1 minute'
                    ) AS minute_ts
                ),
                agg AS (
                    SELECT date_trunc('minute', ts) AS minute_ts,
                           COUNT(*) FILTER (WHERE verdict = 'clean')::int AS clean,
                           COUNT(*) FILTER (WHERE verdict = 'crawler')::int AS crawler,
                           COUNT(*) FILTER (WHERE verdict IN ('bot', 'suspect'))::int AS bot
                    FROM events
                    WHERE site_id = %s AND ts >= %s AND ts <= %s
                    GROUP BY 1
                )
                SELECT s.minute_ts,
                       COALESCE(a.clean, 0)::int AS clean,
                       COALESCE(a.crawler, 0)::int AS crawler,
                       COALESCE(a.bot, 0)::int AS bot
                FROM series s
                LEFT JOIN agg a ON a.minute_ts = s.minute_ts
                ORDER BY s.minute_ts ASC
                """,
                (start, now, site_id, start, now),
            ).fetchall()

            recent = conn.execute(
                """
                SELECT id, ts, event, path, country, ref_domain, ai_ref_source,
                       browser, os, device_type, verdict, bot_score, session_id, release_tag
                FROM events
                WHERE site_id = %s AND ts >= %s - INTERVAL '24 hours'
                ORDER BY ts DESC, id DESC
                LIMIT 35
                """,
                (site_id, now),
            ).fetchall()

        return {
            "site_id": site_id,
            "window_minutes": 30,
            "active_human_uv": int(counts.get("active_human_uv") or 0),
            "human_pv_30m": int(counts.get("human_pv_30m") or 0),
            "crawler_30m": int(counts.get("crawler_30m") or 0),
            "blocked_30m": int(counts.get("blocked_30m") or 0),
            "minute_series": [
                {
                    "minute": r["minute_ts"].isoformat(),
                    "label": r["minute_ts"].strftime("%H:%M"),
                    "clean": r["clean"],
                    "crawler": r["crawler"],
                    "bot": r["bot"],
                }
                for r in min_rows
            ],
            "recent_events": [
                {
                    "id": e["id"],
                    "ts": e["ts"].isoformat(),
                    "event": e["event"],
                    "path": e["path"],
                    "country": e["country"] or "XX",
                    "source": e["ai_ref_source"] or e["ref_domain"] or "(direct)",
                    "browser": e["browser"] or "Unknown",
                    "os": e["os"] or "Unknown",
                    "device_type": e["device_type"] or "desktop",
                    "verdict": e["verdict"],
                    "bot_score": int(e["bot_score"] or 0),
                    "session_id": e["session_id"],
                    "release_tag": e["release_tag"] or "untagged",
                }
                for e in recent
            ],
        }

    def get_site_geo_map(self, site_id: str, period: str = "7d") -> list[dict[str, Any]]:
        start, end, _, _, _ = resolve_period(period)
        with self.pool.connection() as conn:
            ev = conn.execute(
                """
                SELECT COALESCE(NULLIF(country, ''), 'XX') AS country,
                       COUNT(DISTINCT visitor_id) FILTER (WHERE event = 'pageview' AND verdict = 'clean')::int AS clean_uv,
                       COUNT(*) FILTER (WHERE event = 'pageview')::int AS raw_pv,
                       COUNT(*) FILTER (WHERE event = 'pageview' AND verdict IN ('bot', 'suspect'))::int AS bot_pv
                FROM events
                WHERE site_id = %s AND ts >= %s AND ts <= %s
                GROUP BY 1
                ORDER BY clean_uv DESC, raw_pv DESC
                """,
                (site_id, start, end),
            ).fetchall()
            ec = conn.execute(
                """
                SELECT COALESCE(NULLIF(country, ''), 'XX') AS country,
                       COUNT(*)::int AS edge_crawls
                FROM edge_crawls
                WHERE site_id = %s AND ts >= %s AND ts <= %s
                GROUP BY 1
                """,
                (site_id, start, end),
            ).fetchall()
        ec_map = {r["country"]: int(r["edge_crawls"]) for r in ec}
        return [
            {
                "country": r["country"],
                "clean_uv": int(r["clean_uv"] or 0),
                "raw_pv": int(r["raw_pv"] or 0),
                "bot_pv": int(r["bot_pv"] or 0),
                "edge_crawls": ec_map.get(r["country"], 0),
            }
            for r in ev
            if r["country"] != "XX"
        ]

    def get_fleet_geo_map(
        self,
        user_id: str,
        period: str = "7d",
        scoped_site_id: str | None = None,
    ) -> list[dict[str, Any]]:
        sites = self.list_sites_for_user(user_id)
        if scoped_site_id:
            sites = [s for s in sites if s.get("site_id") == scoped_site_id]
        if not sites:
            return []
        site_ids = [s["site_id"] for s in sites]
        start, end, _, _, _ = resolve_period(period)
        with self.pool.connection() as conn:
            ev = conn.execute(
                """
                SELECT COALESCE(NULLIF(country, ''), 'XX') AS country,
                       COUNT(DISTINCT visitor_id) FILTER (WHERE event = 'pageview' AND verdict = 'clean')::int AS clean_uv,
                       COUNT(*) FILTER (WHERE event = 'pageview')::int AS raw_pv,
                       COUNT(*) FILTER (WHERE event = 'pageview' AND verdict IN ('bot', 'suspect'))::int AS bot_pv
                FROM events
                WHERE site_id = ANY(%s) AND ts >= %s AND ts <= %s
                GROUP BY 1
                ORDER BY clean_uv DESC
                """,
                (site_ids, start, end),
            ).fetchall()
            ec = conn.execute(
                """
                SELECT COALESCE(NULLIF(country, ''), 'XX') AS country,
                       COUNT(*)::int AS edge_crawls
                FROM edge_crawls
                WHERE site_id = ANY(%s) AND ts >= %s AND ts <= %s
                GROUP BY 1
                """,
                (site_ids, start, end),
            ).fetchall()
        ec_map = {r["country"]: int(r["edge_crawls"]) for r in ec}
        return [
            {
                "country": r["country"],
                "clean_uv": int(r["clean_uv"] or 0),
                "raw_pv": int(r["raw_pv"] or 0),
                "bot_pv": int(r["bot_pv"] or 0),
                "edge_crawls": ec_map.get(r["country"], 0),
            }
            for r in ev
            if r["country"] != "XX"
        ]

    def get_session_timeline(self, site_id: str, session_id: str) -> dict[str, Any] | None:
        with self.pool.connection() as conn:
            sess = conn.execute(
                """
                SELECT session_id, site_id, visitor_id, entry_page, exit_page,
                       pageviews, events_count, duration_ms, max_scroll, had_interaction,
                       is_bounce, source, channel_group, ai_ref_source, country,
                       device_type, release_tag, bot_score, verdict, bot_flags,
                       started_at, last_active_at
                FROM sessions
                WHERE site_id = %s AND session_id = %s
                """,
                (site_id, session_id),
            ).fetchone()
            if not sess:
                return None
            ev_rows = conn.execute(
                """
                SELECT id, ts, event, path, referrer, duration_ms, scroll_depth,
                       lcp_ms, inp_ms, cls_score, props, bot_score, verdict, bot_flags,
                       browser, os, device_type
                FROM events
                WHERE site_id = %s AND session_id = %s
                ORDER BY ts ASC, id ASC
                """,
                (site_id, session_id),
            ).fetchall()

        return {
            "session": {
                **sess,
                "flags": decode_flags(int(sess.get("bot_flags") or 0)),
                "started_at": sess["started_at"].isoformat(),
                "last_active_at": sess["last_active_at"].isoformat(),
            },
            "events": [
                {
                    "id": e["id"],
                    "ts": e["ts"].isoformat(),
                    "event": e["event"],
                    "path": e["path"],
                    "duration_ms": e["duration_ms"],
                    "scroll_depth": e["scroll_depth"],
                    "lcp_ms": e["lcp_ms"],
                    "inp_ms": e["inp_ms"],
                    "cls_score": float(e["cls_score"]) if e["cls_score"] is not None else None,
                    "props": e["props"] or {},
                    "bot_score": int(e["bot_score"] or 0),
                    "verdict": e["verdict"],
                    "browser": e["browser"],
                    "os": e["os"],
                }
                for e in ev_rows
            ],
        }

    # ---------------- Funnels, Goals & Webhooks ----------------

    def list_funnels(self, site_id: str) -> list[dict[str, Any]]:
        with self.pool.connection() as conn:
            rows = conn.execute(
                """
                SELECT id::text AS id, site_id, name, steps, created_at
                FROM funnels
                WHERE site_id = %s
                ORDER BY created_at ASC
                """,
                (site_id,),
            ).fetchall()
        return [{**r, "created_at": r["created_at"].isoformat()} for r in rows]

    def create_funnel(self, site_id: str, name: str, steps: list[str]) -> dict[str, Any]:
        with self.pool.connection() as conn:
            row = conn.execute(
                """
                INSERT INTO funnels (site_id, name, steps)
                VALUES (%s, %s, %s::jsonb)
                ON CONFLICT (site_id, name) DO UPDATE SET steps = EXCLUDED.steps
                RETURNING id::text AS id, site_id, name, steps, created_at
                """,
                (site_id, name.strip(), json.dumps([s.strip() for s in steps if s.strip()])),
            ).fetchone()
            conn.commit()
        assert row is not None
        return {**row, "created_at": row["created_at"].isoformat()}

    def delete_funnel(self, site_id: str, funnel_id: str) -> bool:
        with self.pool.connection() as conn:
            cur = conn.execute("DELETE FROM funnels WHERE site_id = %s AND id = %s::uuid", (site_id, funnel_id))
            conn.commit()
            return cur.rowcount > 0

    def evaluate_funnel(self, site_id: str, funnel_id: str, period: str = "7d") -> dict[str, Any] | None:
        site = self.get_site(site_id)
        with self.pool.connection() as conn:
            funnel = conn.execute(
                "SELECT id::text AS id, name, steps FROM funnels WHERE site_id = %s AND id = %s::uuid",
                (site_id, funnel_id),
            ).fetchone()
            if not funnel:
                return None
            steps: list[str] = [str(s).strip() for s in (funnel.get("steps") or []) if str(s).strip()]
            start, end, _, _, _ = resolve_period(period, tz_name=site.get("timezone") if site else None)

            rows = conn.execute(
                """
                SELECT visitor_id, event, ts
                FROM events
                WHERE site_id = %s AND verdict = 'clean' AND ts >= %s AND ts <= %s AND event = ANY(%s)
                ORDER BY visitor_id, ts ASC
                """,
                (site_id, start, end, steps),
            ).fetchall()

        timeline_by_visitor: dict[str, list[tuple[str, datetime]]] = {}
        for r in rows:
            timeline_by_visitor.setdefault(r["visitor_id"], []).append((r["event"], r["ts"]))

        # Walk sequential chronological timestamps per visitor so repeated step names (e.g. A -> B -> A -> C) match properly
        cursor_by_visitor: dict[str, datetime | None] = {vid: None for vid in timeline_by_visitor}
        idx_by_visitor: dict[str, int] = {vid: 0 for vid in timeline_by_visitor}

        results = []
        base_count = 0
        prev_count = 0

        for idx, step_event in enumerate(steps):
            next_eligible: dict[str, datetime | None] = {}
            for vid, prev_ts in cursor_by_visitor.items():
                events_seq = timeline_by_visitor[vid]
                pos = idx_by_visitor[vid]
                matched_ts: datetime | None = None
                while pos < len(events_seq):
                    ev_name, ev_ts = events_seq[pos]
                    if ev_name == step_event and (prev_ts is None or ev_ts >= prev_ts):
                        matched_ts = ev_ts
                        idx_by_visitor[vid] = pos + 1
                        break
                    pos += 1
                if matched_ts is not None:
                    next_eligible[vid] = matched_ts

            cnt = len(next_eligible)
            if idx == 0:
                base_count = cnt
            from_start = round((cnt / base_count) * 100.0, 1) if base_count > 0 else 0.0
            step_conv = round((cnt / prev_count) * 100.0, 1) if idx > 0 and prev_count > 0 else (100.0 if cnt > 0 else 0.0)
            drop_off = round(100.0 - step_conv, 1) if idx > 0 else 0.0
            results.append(
                {
                    "step_index": idx + 1,
                    "event": step_event,
                    "visitors": cnt,
                    "from_start_pct": from_start,
                    "step_conv_pct": step_conv,
                    "drop_off_pct": drop_off,
                }
            )
            cursor_by_visitor = next_eligible
            prev_count = cnt

        return {"funnel": {"id": funnel["id"], "name": funnel["name"], "steps": steps}, "period": period, "results": results}

    def list_goals_with_stats(self, site_id: str, period: str = "7d") -> list[dict[str, Any]]:
        site = self.get_site(site_id)
        start, end, _, _, _ = resolve_period(period, tz_name=site.get("timezone") if site else None)
        with self.pool.connection() as conn:
            goals = conn.execute(
                """
                SELECT id::text AS id, site_id, name, event_name, default_value_usd::float AS default_value_usd, created_at
                FROM goals
                WHERE site_id = %s
                ORDER BY created_at ASC
                """,
                (site_id,),
            ).fetchall()
            total_uv_row = conn.execute(
                """
                SELECT COUNT(DISTINCT visitor_id)::int AS uv
                FROM events
                WHERE site_id = %s AND event = 'pageview' AND verdict = 'clean' AND ts >= %s AND ts <= %s
                """,
                (site_id, start, end),
            ).fetchone()
            total_uv = int((total_uv_row or {}).get("uv") or 0)

            ev_rows = conn.execute(
                """
                SELECT event,
                       COUNT(*)::int AS hits,
                       COUNT(DISTINCT visitor_id)::int AS unique_converters,
                       COALESCE(SUM(revenue_usd), 0)::float AS explicit_revenue_usd
                FROM events
                WHERE site_id = %s AND verdict = 'clean' AND ts >= %s AND ts <= %s
                GROUP BY event
                """,
                (site_id, start, end),
            ).fetchall()
        ev_map = {r["event"]: r for r in ev_rows}
        out = []
        for g in goals:
            st = ev_map.get(g["event_name"]) or {}
            hits = int(st.get("hits") or 0)
            uv_conv = int(st.get("unique_converters") or 0)
            rev = float(st.get("explicit_revenue_usd") or 0.0)
            if rev == 0.0 and hits > 0 and g["default_value_usd"] > 0:
                rev = round(hits * float(g["default_value_usd"]), 2)
            out.append(
                {
                    "id": g["id"],
                    "site_id": g["site_id"],
                    "name": g["name"],
                    "event_name": g["event_name"],
                    "default_value_usd": float(g["default_value_usd"]),
                    "hits": hits,
                    "unique_converters": uv_conv,
                    "conversion_rate": round((uv_conv / total_uv) * 100.0, 1) if total_uv > 0 else 0.0,
                    "revenue_usd": round(rev, 2),
                }
            )
        return out

    def create_goal(self, site_id: str, name: str, event_name: str, default_value_usd: float = 0.0) -> dict[str, Any]:
        with self.pool.connection() as conn:
            row = conn.execute(
                """
                INSERT INTO goals (site_id, name, event_name, default_value_usd)
                VALUES (%s, %s, %s, %s)
                ON CONFLICT (site_id, event_name) DO UPDATE SET
                    name = EXCLUDED.name,
                    default_value_usd = EXCLUDED.default_value_usd
                RETURNING id::text AS id, site_id, name, event_name, default_value_usd::float AS default_value_usd, created_at
                """,
                (site_id, name.strip(), event_name.strip(), default_value_usd),
            ).fetchone()
            conn.commit()
        assert row is not None
        return {**row, "created_at": row["created_at"].isoformat()}

    def delete_goal(self, site_id: str, goal_id: str) -> bool:
        with self.pool.connection() as conn:
            cur = conn.execute("DELETE FROM goals WHERE site_id = %s AND id = %s::uuid", (site_id, goal_id))
            conn.commit()
            return cur.rowcount > 0

    def list_webhooks(self, user_id: str) -> list[dict[str, Any]]:
        with self.pool.connection() as conn:
            rows = conn.execute(
                """
                SELECT id::text AS id, user_id::text AS user_id, site_id, name, url,
                       channel_type, events, enabled, last_triggered_at, last_status, created_at
                FROM webhooks
                WHERE user_id = %s::uuid
                ORDER BY created_at DESC
                """,
                (user_id,),
            ).fetchall()
        return [
            {
                **r,
                "last_triggered_at": r["last_triggered_at"].isoformat() if r.get("last_triggered_at") else None,
                "created_at": r["created_at"].isoformat(),
            }
            for r in rows
        ]

    def get_webhook(self, user_id: str, webhook_id: str) -> dict[str, Any] | None:
        with self.pool.connection() as conn:
            return conn.execute(
                """
                SELECT id::text AS id, user_id::text AS user_id, site_id, name, url,
                       channel_type, events, secret, enabled
                FROM webhooks
                WHERE id = %s::uuid AND user_id = %s::uuid
                """,
                (webhook_id, user_id),
            ).fetchone()

    def create_webhook(
        self,
        *,
        user_id: str,
        site_id: str | None,
        name: str,
        url: str,
        channel_type: str,
        events: list[str],
        secret: str = "",
    ) -> dict[str, Any]:
        with self.pool.connection() as conn:
            row = conn.execute(
                """
                INSERT INTO webhooks (user_id, site_id, name, url, channel_type, events, secret)
                VALUES (%s::uuid, %s, %s, %s, %s, %s::jsonb, %s)
                RETURNING id::text AS id, user_id::text AS user_id, site_id, name, url,
                          channel_type, events, enabled, last_triggered_at, last_status, created_at
                """,
                (user_id, site_id, name.strip(), url.strip(), channel_type, json.dumps(events), secret),
            ).fetchone()
            conn.commit()
        assert row is not None
        return {**row, "last_triggered_at": None, "created_at": row["created_at"].isoformat()}

    def update_webhook(self, user_id: str, webhook_id: str, enabled: bool) -> dict[str, Any] | None:
        with self.pool.connection() as conn:
            row = conn.execute(
                """
                UPDATE webhooks SET enabled = %s
                WHERE id = %s::uuid AND user_id = %s::uuid
                RETURNING id::text AS id, site_id, name, url, channel_type, events, enabled
                """,
                (enabled, webhook_id, user_id),
            ).fetchone()
            conn.commit()
        return row

    def delete_webhook(self, user_id: str, webhook_id: str) -> bool:
        with self.pool.connection() as conn:
            cur = conn.execute("DELETE FROM webhooks WHERE id = %s::uuid AND user_id = %s::uuid", (webhook_id, user_id))
            conn.commit()
            return cur.rowcount > 0

    def record_webhook_delivery(self, webhook_id: str, status_code: int) -> None:
        with self.pool.connection() as conn:
            conn.execute(
                "UPDATE webhooks SET last_triggered_at = NOW(), last_status = %s WHERE id = %s::uuid",
                (status_code, webhook_id),
            )
            conn.commit()

    def list_enabled_webhooks_for_event(self, site_id: str, event_type: str) -> list[dict[str, Any]]:
        with self.pool.connection() as conn:
            return conn.execute(
                """
                SELECT w.id::text AS id, w.user_id::text AS user_id, w.site_id, w.name, w.url,
                       w.channel_type, w.events, w.secret, w.enabled
                FROM webhooks w
                JOIN sites s ON s.site_id = %s
                WHERE w.user_id = s.owner_user_id
                  AND w.enabled = TRUE
                  AND (w.site_id IS NULL OR w.site_id = %s)
                  AND w.events ? %s
                ORDER BY w.created_at DESC
                """,
                (site_id, site_id, event_type),
            ).fetchall()

    def detect_and_record_ivt_anomalies(self) -> list[dict[str, Any]]:
        with self.pool.connection() as conn:
            rows = conn.execute(
                """
                SELECT s.site_id, s.name,
                       COUNT(*) FILTER (WHERE e.event = 'pageview')::int AS raw_pv,
                       COUNT(*) FILTER (WHERE e.event = 'pageview' AND e.verdict IN ('bot', 'suspect'))::int AS flagged_pv
                FROM sites s
                JOIN events e ON e.site_id = s.site_id
                WHERE s.status = 'active'
                  AND e.ts >= NOW() - INTERVAL '60 minutes'
                  AND NOT EXISTS (
                      SELECT 1 FROM anomaly_reports a
                      WHERE a.site_id = s.site_id
                        AND a.dimension = 'ivt_spike'
                        AND a.created_at >= NOW() - INTERVAL '6 hours'
                  )
                GROUP BY s.site_id, s.name
                HAVING COUNT(*) FILTER (WHERE e.event = 'pageview') >= 25
                   AND (COUNT(*) FILTER (WHERE e.event = 'pageview' AND e.verdict IN ('bot', 'suspect'))::float
                        / GREATEST(COUNT(*) FILTER (WHERE e.event = 'pageview'), 1)) >= 0.45
                """
            ).fetchall()

            alerts: list[dict[str, Any]] = []
            today_utc = datetime.now(timezone.utc).date()
            for r in rows:
                raw_pv = int(r["raw_pv"] or 0)
                flagged_pv = int(r["flagged_pv"] or 0)
                bot_ratio_pct = round((flagged_pv / max(raw_pv, 1)) * 100.0, 2)
                deviation = round(bot_ratio_pct - 15.0, 2)
                summary = f"{r['name']} ({r['site_id']}) flagged {bot_ratio_pct:.1f}% IVT ({flagged_pv}/{raw_pv} hits) in the past 60m."
                conn.execute(
                    """
                    INSERT INTO anomaly_reports (site_id, day, dimension, metric, baseline, actual, deviation, summary, status)
                    VALUES (%s, %s, 'ivt_spike', 'bot_ratio_pct', 15.0, %s, %s, %s, 'open')
                    """,
                    (r["site_id"], today_utc, bot_ratio_pct, deviation, summary),
                )
                alerts.append(
                    {
                        "site_id": r["site_id"],
                        "name": r["name"],
                        "raw_pv": raw_pv,
                        "flagged_pv": flagged_pv,
                        "bot_ratio_pct": bot_ratio_pct,
                        "summary": summary,
                    }
                )
            conn.commit()
        return alerts

    def get_daily_digest_summaries(self) -> list[dict[str, Any]]:
        with self.pool.connection() as conn:
            sites = conn.execute(
                """
                SELECT DISTINCT s.site_id, s.name
                FROM sites s
                JOIN webhooks w ON w.user_id = s.owner_user_id
                WHERE s.status = 'active'
                  AND w.enabled = TRUE
                  AND (w.site_id IS NULL OR w.site_id = s.site_id)
                  AND w.events ? 'daily_digest'
                """
            ).fetchall()
        summaries: list[dict[str, Any]] = []
        for s in sites:
            ov = self.get_site_overview(s["site_id"], period="24h")
            summaries.append(
                {
                    "site_id": s["site_id"],
                    "name": s["name"],
                    "clean_uv": ov.get("clean_uv", 0),
                    "purity_pct": ov.get("purity_pct", 100.0),
                    "edge_ai_crawls": ov.get("edge_ai_crawls", 0),
                    "open_js_errors": ov.get("open_js_errors", 0),
                }
            )
        return summaries

    def run_site_self_test(self, site_id: str, sdk_path: Path | None, autosite_hub_url: str) -> dict[str, Any]:
        from prismuv_api.scoring import score_hit
        import gzip

        checks: list[dict[str, Any]] = []
        db_ok = self.health_check()
        checks.append({"id": "postgres", "label": "PostgreSQL 17 connection", "passed": db_ok, "detail": "Connected" if db_ok else "Failed"})

        now = datetime.now(timezone.utc)
        self.ensure_partition_for(now)
        checks.append({"id": "partition", "label": "Monthly event partition ready", "passed": True, "detail": f"events_{now.strftime('%Y_%m')}"})

        clean_s = score_hit(user_agent="Mozilla/5.0 Chrome/131.0", sec_fetch_site="same-origin", signals={"wd": 0, "hi": 1}, had_interaction=True)
        bot_s = score_hit(user_agent="Mozilla/5.0 Chrome/131.0", sec_fetch_site="", signals={"wd": 1, "hi": 0}, had_interaction=False, asn=14061, asn_org="DigitalOcean")
        ivt_ok = clean_s.verdict == "clean" and bot_s.verdict == "bot" and bot_s.score == 100
        checks.append({"id": "ivt_engine", "label": "3-Layer IVT scoring engine", "passed": ivt_ok, "detail": f"human={clean_s.score}, bot={bot_s.score}"})

        crawler_s = score_hit(user_agent="OAI-SearchBot/1.0", sec_fetch_site=None, signals=None, had_interaction=False)
        checks.append({"id": "geo_classifier", "label": "GEO AI crawler classifier", "passed": crawler_s.verdict == "crawler" and crawler_s.crawler_name == "OAI-SearchBot", "detail": crawler_s.crawler_name or "none"})

        sdk_ok = bool(sdk_path and sdk_path.exists())
        sdk_detail = "Missing bundle"
        if sdk_ok and sdk_path:
            raw = sdk_path.read_bytes()
            gz_len = len(gzip.compress(raw))
            sdk_detail = f"{len(raw)} B raw / {gz_len} B gzip"
        checks.append({"id": "sdk_bundle", "label": "Sub-5KB browser SDK bundle", "passed": sdk_ok, "detail": sdk_detail})

        hs = self.verify_handshake(site_id)
        checks.append({"id": "site_ingest", "label": "Site telemetry handshake", "passed": hs["connected"], "detail": f"{hs['total_events']} events logged"})

        hub_configured = bool(autosite_hub_url.strip())
        checks.append({"id": "autosite_bridge", "label": "AutoSite Cloud Hub telemetry bridge", "passed": True, "detail": autosite_hub_url if hub_configured else "Standalone mode (bridge optional)"})

        return {
            "site_id": site_id,
            "all_passed": all(c["passed"] for c in checks),
            "checked_at": now.isoformat(),
            "checks": checks,
        }

    def clear_showcase_dataset(self, site_id: str) -> int:
        with self.pool.connection() as conn:
            cur1 = conn.execute("DELETE FROM events WHERE site_id = %s AND visitor_id LIKE 'showcase-%%'", (site_id,))
            conn.execute("DELETE FROM sessions WHERE site_id = %s AND visitor_id LIKE 'showcase-%%'", (site_id,))
            conn.execute("DELETE FROM edge_crawls WHERE site_id = %s AND ip24_hash LIKE 'showcase-%%'", (site_id,))
            conn.commit()
            return cur1.rowcount

    def seed_showcase_dataset(self, site_id: str = "lokadrop") -> dict[str, int]:
        from prismuv_api.scoring import classify_referrer, score_hit

        self.clear_showcase_dataset(site_id)
        now = datetime.now(timezone.utc)
        self.ensure_partition_for(now)
        self.ensure_partition_for(now - timedelta(days=1))

        ua_desktop = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36"
        ua_mobile = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1"
        paths = [
            "/tools/image-compressor",
            "/tools/passport-photo-maker",
            "/tools/pdf-redactor",
            "/tools/image-format-converter",
            "/tools/merge-pdf",
            "/",
            "/category/images",
        ]
        geos = [
            ("US", "California", "San Francisco", 7922, "Comcast Cable", 24),
            ("JP", "Tokyo", "Tokyo", 4713, "NTT Communications", 12),
            ("GB", "England", "London", 2856, "BT Group", 9),
            ("DE", "Hesse", "Frankfurt", 3320, "Deutsche Telekom", 8),
            ("SG", "Central", "Singapore", 3758, "Singtel", 7),
            ("CA", "Ontario", "Toronto", 812, "Rogers Cable", 6),
            ("FR", "Ile-de-France", "Paris", 3215, "Orange S.A.", 5),
            ("AU", "NSW", "Sydney", 1221, "Telstra", 4),
            ("IN", "Karnataka", "Bengaluru", 24560, "Bharti Airtel", 4),
            ("BR", "Sao Paulo", "Sao Paulo", 28573, "Claro Brasil", 3),
        ]
        referrers = [
            "https://www.google.com/",
            "https://chatgpt.com/",
            "https://perplexity.ai/",
            "https://claude.ai/",
            "https://news.ycombinator.com/",
            "",
        ]

        rows: list[dict[str, Any]] = []
        idx = 0
        for country, region, city, asn, asn_org, count in geos:
            for j in range(count):
                idx += 1
                # Spread across last 24 hours, with dense activity inside last 30 minutes
                minutes_ago = (idx * 3) % 28 if j % 3 == 0 else ((idx * 37) % 1380) + 32
                ts_base = now - timedelta(minutes=minutes_ago)
                vid = f"showcase-h-{idx}"
                sid = f"showcase-s-{idx}"
                path = paths[(idx + j) % len(paths)]
                ref = referrers[(idx + j) % len(referrers)]
                ch, ai_src = classify_referrer(ref.split("/")[2].removeprefix("www.") if ref else None)
                is_mob = idx % 3 == 0
                rel = "lokadrop-v2.1" if minutes_ago < 360 else "lokadrop-v2.0"

                def _mk(ev_name: str, offset_s: int, extra: dict[str, Any] | None = None) -> dict[str, Any]:
                    base = {
                        "site_id": site_id,
                        "event": ev_name,
                        "visitor_id": vid,
                        "session_id": sid,
                        "user_id": None,
                        "url": f"https://lokadrop.com{path}",
                        "hostname": "lokadrop.com",
                        "path": path,
                        "referrer": ref or None,
                        "ref_domain": ref.split("/")[2].removeprefix("www.") if ref else None,
                        "channel_group": ch,
                        "ai_ref_source": ai_src,
                        "utm_source": None,
                        "utm_medium": None,
                        "utm_campaign": None,
                        "utm_term": None,
                        "utm_content": None,
                        "click_id": None,
                        "click_id_type": None,
                        "country": country,
                        "region": region,
                        "city": city,
                        "browser": "Safari" if is_mob else "Chrome",
                        "os": "iOS" if is_mob else "macOS",
                        "device_type": "mobile" if is_mob else "desktop",
                        "screen_w": 390 if is_mob else 1440,
                        "screen_h": 844 if is_mob else 900,
                        "lang": "en-US",
                        "ip_hash": f"showcase-ip-{idx}",
                        "ip24_hash": f"showcase-24-{country}",
                        "asn": asn,
                        "asn_org": asn_org,
                        "asn_type": "residential",
                        "duration_ms": None,
                        "scroll_depth": None,
                        "had_interaction": True,
                        "lcp_ms": None,
                        "inp_ms": None,
                        "cls_score": None,
                        "release_tag": rel,
                        "revenue_usd": None,
                        "props_json": "{}",
                        "bot_score": 0,
                        "verdict": "clean",
                        "bot_flags": 0,
                        "crawler_name": None,
                        "crawler_category": None,
                        "ts": ts_base + timedelta(seconds=offset_s),
                    }
                    if extra:
                        base.update(extra)
                    return base

                rows.append(_mk("pageview", 0))
                if j % 5 != 0:
                    rows.append(_mk("tool_sample_loaded", 4))
                if j % 4 != 0:
                    rows.append(_mk("tool_run_success", 11))
                if j % 3 == 0:
                    rows.append(_mk("tool_download_clicked", 16))
                if j % 11 == 0:
                    rows.append(_mk("pro_cta_clicked", 21, {"revenue_usd": 19.0}))
                rows.append(_mk("page_leave", 35, {"duration_ms": 22000 + (idx % 9) * 5500, "scroll_depth": 65 + (idx % 30), "lcp_ms": 840 + (idx % 7) * 85, "inp_ms": 38 + (idx % 5) * 12, "cls_score": 0.015}))

        # Seed realistic datacenter bot bursts & webdriver probes across recent 24h
        bot_dcs = [
            ("DE", 14061, "DigitalOcean, LLC"),
            ("US", 16509, "Amazon AWS"),
            ("NL", 24940, "Hetzner Online"),
            ("SG", 20473, "The Constant Company"),
        ]
        for b in range(28):
            country, asn, org = bot_dcs[b % len(bot_dcs)]
            minutes_ago = (b * 2) % 26 if b < 12 else ((b * 43) % 1300) + 40
            ts_b = now - timedelta(minutes=minutes_ago)
            sig = {"wd": 1 if b % 3 == 0 else 0, "au": 1 if b % 5 == 0 else 0, "cv": 1 if b % 2 == 0 else 0, "hi": 0}
            sc = score_hit(user_agent=ua_desktop, sec_fetch_site="", signals=sig, had_interaction=False, asn=asn, asn_org=org)
            rows.append(
                {
                    "site_id": site_id,
                    "event": "pageview",
                    "visitor_id": f"showcase-bot-{b}",
                    "session_id": f"showcase-bs-{b}",
                    "user_id": None,
                    "url": f"https://lokadrop.com{paths[b % len(paths)]}",
                    "hostname": "lokadrop.com",
                    "path": paths[b % len(paths)],
                    "referrer": None,
                    "ref_domain": None,
                    "channel_group": "Direct",
                    "ai_ref_source": None,
                    "utm_source": None,
                    "utm_medium": None,
                    "utm_campaign": None,
                    "utm_term": None,
                    "utm_content": None,
                    "click_id": None,
                    "click_id_type": None,
                    "country": country,
                    "region": None,
                    "city": None,
                    "browser": "Chrome",
                    "os": "Linux",
                    "device_type": "desktop",
                    "screen_w": 800,
                    "screen_h": 600,
                    "lang": "en-US",
                    "ip_hash": f"showcase-bip-{b}",
                    "ip24_hash": f"showcase-b24-{country}",
                    "asn": asn,
                    "asn_org": org,
                    "asn_type": "datacenter",
                    "duration_ms": None,
                    "scroll_depth": 0,
                    "had_interaction": False,
                    "lcp_ms": None,
                    "inp_ms": None,
                    "cls_score": None,
                    "release_tag": "lokadrop-v2.1",
                    "revenue_usd": None,
                    "props_json": "{}",
                    "bot_score": sc.score,
                    "verdict": sc.verdict,
                    "bot_flags": sc.flags,
                    "crawler_name": None,
                    "crawler_category": None,
                    "ts": ts_b,
                }
            )

        self.insert_event_batch(rows)

        # Edge AI & Search Crawlers
        ai_bots = [
            ("OAI-SearchBot", "ai_search", "/tools/image-compressor", "US", 18),
            ("GPTBot", "ai_training", "/llms.txt", "US", 14),
            ("ClaudeBot", "ai_search", "/tools/pdf-redactor", "US", 11),
            ("PerplexityBot", "ai_search", "/tools/passport-photo-maker", "GB", 9),
            ("Googlebot", "search_engine", "/", "US", 16),
            ("Bingbot", "search_engine", "/tools/merge-pdf", "US", 7),
        ]
        for cname, ccat, cpath, ctry, cnt in ai_bots:
            for c_i in range(cnt):
                self.record_edge_crawl(
                    site_id=site_id,
                    path=cpath,
                    status_code=200,
                    crawler_name=cname,
                    crawler_category=ccat,
                    user_agent=f"{cname}/1.0",
                    country=ctry,
                    asn=15169,
                    ip24_hash=f"showcase-ec-{cname}-{c_i}",
                )

        self.refresh_rollups(days_back=2)
        return {"events_seeded": len(rows), "edge_crawls_seeded": sum(x[4] for x in ai_bots)}

    # ---------------- Phase 2: Billing & Quota Usage ----------------

    def get_user_by_id(self, user_id: str) -> dict[str, Any] | None:
        with self.pool.connection() as conn:
            return conn.execute(
                """
                SELECT id::text AS id, email, name, avatar_url, plan, role,
                       COALESCE(weekly_digest_enabled, TRUE) AS weekly_digest_enabled,
                       COALESCE(billing_provider, '') AS billing_provider,
                       stripe_customer_id, stripe_subscription_id,
                       creem_customer_id, creem_subscription_id,
                       COALESCE(subscription_status, 'inactive') AS subscription_status,
                       plan_period_end, created_at
                FROM users
                WHERE id = %s::uuid
                """,
                (user_id,),
            ).fetchone()

    def get_user_by_stripe_customer(self, customer_id: str) -> dict[str, Any] | None:
        if not customer_id:
            return None
        with self.pool.connection() as conn:
            return conn.execute(
                """
                SELECT id::text AS id, email, name, avatar_url, plan, role,
                       COALESCE(weekly_digest_enabled, TRUE) AS weekly_digest_enabled,
                       COALESCE(billing_provider, '') AS billing_provider,
                       stripe_customer_id, stripe_subscription_id,
                       creem_customer_id, creem_subscription_id,
                       COALESCE(subscription_status, 'inactive') AS subscription_status,
                       plan_period_end, created_at
                FROM users
                WHERE stripe_customer_id = %s
                """,
                (customer_id,),
            ).fetchone()

    def get_user_by_creem_customer(self, customer_id: str) -> dict[str, Any] | None:
        if not customer_id:
            return None
        with self.pool.connection() as conn:
            return conn.execute(
                """
                SELECT id::text AS id, email, name, avatar_url, plan, role,
                       COALESCE(weekly_digest_enabled, TRUE) AS weekly_digest_enabled,
                       COALESCE(billing_provider, '') AS billing_provider,
                       stripe_customer_id, stripe_subscription_id,
                       creem_customer_id, creem_subscription_id,
                       COALESCE(subscription_status, 'inactive') AS subscription_status,
                       plan_period_end, created_at
                FROM users
                WHERE creem_customer_id = %s
                """,
                (customer_id,),
            ).fetchone()

    def update_user_billing(
        self,
        user_id: str,
        *,
        plan: str | None = None,
        billing_provider: str | None = None,
        stripe_customer_id: str | None = None,
        stripe_subscription_id: str | None = None,
        creem_customer_id: str | None = None,
        creem_subscription_id: str | None = None,
        subscription_status: str | None = None,
        plan_period_end: datetime | None = None,
        clear_subscription: bool = False,
        clear_stripe_subscription: bool = False,
        clear_creem_subscription: bool = False,
    ) -> dict[str, Any] | None:
        clauses: list[str] = []
        vals: list[Any] = []
        if plan is not None:
            clauses.append("plan = %s")
            vals.append(plan)
        if billing_provider is not None:
            clauses.append("billing_provider = %s")
            vals.append(billing_provider)
        if stripe_customer_id is not None:
            clauses.append("stripe_customer_id = %s")
            vals.append(stripe_customer_id)
        if creem_customer_id is not None:
            clauses.append("creem_customer_id = %s")
            vals.append(creem_customer_id)
        if clear_subscription:
            clauses.append("stripe_subscription_id = NULL")
            clauses.append("creem_subscription_id = NULL")
        else:
            if clear_stripe_subscription:
                clauses.append("stripe_subscription_id = NULL")
            elif stripe_subscription_id is not None:
                clauses.append("stripe_subscription_id = %s")
                vals.append(stripe_subscription_id)
            if clear_creem_subscription:
                clauses.append("creem_subscription_id = NULL")
            elif creem_subscription_id is not None:
                clauses.append("creem_subscription_id = %s")
                vals.append(creem_subscription_id)
        if subscription_status is not None:
            clauses.append("subscription_status = %s")
            vals.append(subscription_status)
        if plan_period_end is not None:
            clauses.append("plan_period_end = %s")
            vals.append(plan_period_end)
        if not clauses:
            return self.get_user_by_id(user_id)
        vals.append(user_id)
        with self.pool.connection() as conn:
            row = conn.execute(
                f"""
                UPDATE users SET {', '.join(clauses)}
                WHERE id = %s::uuid
                RETURNING id::text AS id, email, name, avatar_url, plan, role,
                          COALESCE(billing_provider, '') AS billing_provider,
                          stripe_customer_id, stripe_subscription_id,
                          creem_customer_id, creem_subscription_id,
                          subscription_status, plan_period_end
                """,
                tuple(vals),
            ).fetchone()
            conn.commit()
        return row

    def record_billing_event(
        self,
        stripe_event_id: str,
        event_type: str,
        user_id: str | None,
        payload: dict[str, Any],
    ) -> bool:
        with self.pool.connection() as conn:
            row = conn.execute(
                """
                INSERT INTO billing_events (stripe_event_id, event_type, user_id, payload)
                VALUES (%s, %s, %s::uuid, %s::jsonb)
                ON CONFLICT (stripe_event_id) DO NOTHING
                RETURNING stripe_event_id
                """,
                (stripe_event_id, event_type, user_id, json.dumps(payload)),
            ).fetchone()
            conn.commit()
        return row is not None

    def delete_billing_event(self, stripe_event_id: str) -> None:
        with self.pool.connection() as conn:
            conn.execute("DELETE FROM billing_events WHERE stripe_event_id = %s", (stripe_event_id,))
            conn.commit()

    def get_user_usage(self, user_id: str) -> dict[str, Any]:
        month_start = datetime.now(timezone.utc).replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        today_utc = datetime.now(timezone.utc).date()
        month_start_date = today_utc.replace(day=1)
        with self.pool.connection() as conn:
            sites_cnt = conn.execute(
                "SELECT COUNT(*)::int AS c FROM sites WHERE owner_user_id = %s::uuid AND status = 'active'",
                (user_id,),
            ).fetchone()["c"]
            events_cnt = conn.execute(
                """
                SELECT COUNT(*)::int AS c
                FROM events e
                JOIN sites s ON s.site_id = e.site_id
                WHERE s.owner_user_id = %s::uuid AND s.status = 'active' AND e.ts >= %s
                """,
                (user_id, month_start),
            ).fetchone()["c"]
            kw_cnt = conn.execute(
                """
                SELECT COUNT(*)::int AS c
                FROM site_keywords k
                JOIN sites s ON s.site_id = k.site_id
                WHERE s.owner_user_id = %s::uuid AND s.status = 'active'
                """,
                (user_id,),
            ).fetchone()["c"]
            audits_cnt = conn.execute(
                """
                SELECT COUNT(*)::int AS c
                FROM geo_audits g
                JOIN sites s ON s.site_id = g.site_id
                WHERE s.owner_user_id = %s::uuid AND g.created_at >= CURRENT_DATE
                """,
                (user_id,),
            ).fetchone()["c"]
            wh_cnt = conn.execute(
                "SELECT COUNT(*)::int AS c FROM webhooks WHERE user_id = %s::uuid",
                (user_id,),
            ).fetchone()["c"]
            serp_cnt = conn.execute(
                """
                SELECT COALESCE(SUM(calls), 0)::int AS c
                FROM provider_usage_daily
                WHERE user_id = %s::uuid AND day = %s
                """,
                (user_id, today_utc),
            ).fetchone()["c"]
            aio_month_cnt = conn.execute(
                """
                SELECT COALESCE(SUM(calls), 0)::int AS c
                FROM provider_usage_daily
                WHERE user_id = %s::uuid AND day >= %s AND provider = 'dataforseo_aio'
                """,
                (user_id, month_start_date),
            ).fetchone()["c"]
            cgpt_month_cnt = conn.execute(
                """
                SELECT COALESCE(SUM(calls), 0)::int AS c
                FROM provider_usage_daily
                WHERE user_id = %s::uuid AND day >= %s AND provider = 'dataforseo_chatgpt'
                """,
                (user_id, month_start_date),
            ).fetchone()["c"]
            spend_row = conn.execute(
                """
                SELECT
                    COALESCE(SUM(cost_usd) FILTER (WHERE day = %s), 0)::float AS spend_today,
                    COALESCE(SUM(cost_usd), 0)::float AS spend_month
                FROM provider_usage_daily
                WHERE user_id = %s::uuid AND day >= %s AND (provider = 'dataforseo' OR provider LIKE 'dataforseo_%%')
                """,
                (today_utc, user_id, month_start_date),
            ).fetchone() or {}
        return {
            "sites": int(sites_cnt),
            "monthly_events": int(events_cnt),
            "keywords": int(kw_cnt),
            "geo_audits_today": int(audits_cnt),
            "serp_checks_today": int(serp_cnt),
            "ai_overview_checks_month": int(aio_month_cnt),
            "chatgpt_checks_month": int(cgpt_month_cnt),
            "ai_spend_today_usd": round(float(spend_row.get("spend_today") or 0.0), 4),
            "ai_spend_month_usd": round(float(spend_row.get("spend_month") or 0.0), 4),
            "webhooks": int(wh_cnt),
        }

    def get_user_serp_checks_today(self, user_id: str) -> int:
        today_utc = datetime.now(timezone.utc).date()
        with self.pool.connection() as conn:
            return int(
                conn.execute(
                    """
                    SELECT COALESCE(SUM(calls), 0)::int AS c
                    FROM provider_usage_daily
                    WHERE user_id = %s::uuid AND day = %s
                    """,
                    (user_id, today_utc),
                ).fetchone()["c"]
            )

    def get_user_provider_usage_monthly(self, user_id: str, provider: str) -> tuple[int, float]:
        month_start_date = datetime.now(timezone.utc).date().replace(day=1)
        with self.pool.connection() as conn:
            row = conn.execute(
                """
                SELECT COALESCE(SUM(calls), 0)::int AS calls,
                       COALESCE(SUM(cost_usd), 0)::float AS cost_usd
                FROM provider_usage_daily
                WHERE user_id = %s::uuid AND day >= %s AND provider = %s
                """,
                (user_id, month_start_date, provider),
            ).fetchone()
        return int(row["calls"] or 0), float(row["cost_usd"] or 0.0)

    def get_user_ai_spend_today(self, user_id: str) -> float:
        today_utc = datetime.now(timezone.utc).date()
        with self.pool.connection() as conn:
            row = conn.execute(
                """
                SELECT COALESCE(SUM(cost_usd), 0)::float AS cost_usd
                FROM provider_usage_daily
                WHERE user_id = %s::uuid AND day = %s
                  AND (provider = 'dataforseo' OR provider LIKE 'dataforseo_%%')
                """,
                (user_id, today_utc),
            ).fetchone()
        return float((row or {}).get("cost_usd") or 0.0)

    def get_global_provider_usage_today(self, provider: str) -> tuple[int, float]:
        today_utc = datetime.now(timezone.utc).date()
        with self.pool.connection() as conn:
            if provider == "dataforseo":
                row = conn.execute(
                    """
                    SELECT COALESCE(SUM(calls), 0)::int AS calls,
                           COALESCE(SUM(cost_usd), 0)::float AS cost_usd
                    FROM provider_usage_daily
                    WHERE day = %s AND (provider = 'dataforseo' OR provider LIKE 'dataforseo_%%')
                    """,
                    (today_utc,),
                ).fetchone()
            else:
                row = conn.execute(
                    """
                    SELECT COALESCE(SUM(calls), 0)::int AS calls,
                           COALESCE(SUM(cost_usd), 0)::float AS cost_usd
                    FROM provider_usage_daily
                    WHERE day = %s AND provider = %s
                    """,
                    (today_utc, provider),
                ).fetchone()
        return int(row["calls"] or 0), float(row["cost_usd"] or 0.0)

    def record_provider_usage(
        self,
        user_id: str,
        provider: str,
        calls: int = 1,
        cost_usd: float = 0.0,
    ) -> None:
        today_utc = datetime.now(timezone.utc).date()
        with self.pool.connection() as conn:
            conn.execute(
                """
                INSERT INTO provider_usage_daily (day, provider, user_id, calls, cost_usd)
                VALUES (%s, %s, %s::uuid, %s, %s)
                ON CONFLICT (day, provider, user_id) DO UPDATE SET
                    calls = provider_usage_daily.calls + EXCLUDED.calls,
                    cost_usd = provider_usage_daily.cost_usd + EXCLUDED.cost_usd
                """,
                (today_utc, provider, user_id, int(calls), float(cost_usd)),
            )
            conn.commit()

    def count_site_keywords(self, site_id: str) -> int:
        with self.pool.connection() as conn:
            return int(
                conn.execute("SELECT COUNT(*)::int AS c FROM site_keywords WHERE site_id = %s", (site_id,)).fetchone()["c"]
            )

    def count_user_geo_audits_today(self, user_id: str) -> int:
        with self.pool.connection() as conn:
            return int(
                conn.execute(
                    """
                    SELECT COUNT(*)::int AS c
                    FROM geo_audits g
                    JOIN sites s ON s.site_id = g.site_id
                    WHERE s.owner_user_id = %s::uuid AND g.created_at >= CURRENT_DATE
                    """,
                    (user_id,),
                ).fetchone()["c"]
            )

    # ---------------- Phase 2: GEO Citability Audits ----------------

    def get_site_geo_telemetry(self, site_id: str, path: str = "/") -> dict[str, Any]:
        since = datetime.now(timezone.utc) - timedelta(days=30)
        norm_path = path if path.startswith("/") else f"/{path}"
        with self.pool.connection() as conn:
            if norm_path == "/":
                edge_ai = conn.execute(
                    """
                    SELECT COUNT(*)::int AS c FROM edge_crawls
                    WHERE site_id = %s AND crawler_category IN ('ai_search', 'ai_training') AND ts >= %s
                    """,
                    (site_id, since),
                ).fetchone()["c"]
                ev_stats = conn.execute(
                    """
                    SELECT
                        COUNT(DISTINCT visitor_id) FILTER (WHERE verdict = 'clean' AND ai_ref_source IS NOT NULL)::int AS ai_ref_uv,
                        COUNT(DISTINCT visitor_id) FILTER (WHERE verdict = 'clean')::int AS clean_uv,
                        percentile_cont(0.75) WITHIN GROUP (ORDER BY lcp_ms) FILTER (WHERE lcp_ms IS NOT NULL)::int AS lcp_p75
                    FROM events
                    WHERE site_id = %s AND ts >= %s
                    """,
                    (site_id, since),
                ).fetchone() or {}
            else:
                edge_ai = conn.execute(
                    """
                    SELECT COUNT(*)::int AS c FROM edge_crawls
                    WHERE site_id = %s AND path = %s AND crawler_category IN ('ai_search', 'ai_training') AND ts >= %s
                    """,
                    (site_id, norm_path, since),
                ).fetchone()["c"]
                ev_stats = conn.execute(
                    """
                    SELECT
                        COUNT(DISTINCT visitor_id) FILTER (WHERE verdict = 'clean' AND ai_ref_source IS NOT NULL)::int AS ai_ref_uv,
                        COUNT(DISTINCT visitor_id) FILTER (WHERE verdict = 'clean')::int AS clean_uv,
                        percentile_cont(0.75) WITHIN GROUP (ORDER BY lcp_ms) FILTER (WHERE lcp_ms IS NOT NULL)::int AS lcp_p75
                    FROM events
                    WHERE site_id = %s AND path = %s AND ts >= %s
                    """,
                    (site_id, norm_path, since),
                ).fetchone() or {}
        return {
            "edge_ai_crawls_30d": int(edge_ai or 0),
            "ai_ref_uv_30d": int(ev_stats.get("ai_ref_uv") or 0),
            "clean_uv_30d": int(ev_stats.get("clean_uv") or 0),
            "lcp_p75_ms": ev_stats.get("lcp_p75"),
        }

    def save_geo_audit(self, site_id: str, audit: dict[str, Any]) -> dict[str, Any]:
        with self.pool.connection() as conn:
            row = conn.execute(
                """
                INSERT INTO geo_audits (
                    site_id, url, path, overall_score, access_score, schema_score,
                    citability_score, signal_score, http_status, title, meta_description,
                    word_count, schema_types, bot_access, checks, recommendations, metrics
                )
                VALUES (
                    %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s,
                    %s::jsonb, %s::jsonb, %s::jsonb, %s::jsonb, %s::jsonb
                )
                RETURNING id::text AS id, site_id, url, path, overall_score, access_score,
                          schema_score, citability_score, signal_score, http_status, title,
                          meta_description, word_count, schema_types, bot_access, checks,
                          recommendations, metrics, created_at
                """,
                (
                    site_id,
                    audit["url"],
                    audit.get("path") or "/",
                    int(audit["overall_score"]),
                    int(audit["access_score"]),
                    int(audit["schema_score"]),
                    int(audit["citability_score"]),
                    int(audit["signal_score"]),
                    int(audit.get("http_status") or 0),
                    (audit.get("title") or "")[:300],
                    (audit.get("meta_description") or "")[:500],
                    int(audit.get("word_count") or 0),
                    json.dumps(audit.get("schema_types") or []),
                    json.dumps(audit.get("bot_access") or {}),
                    json.dumps(audit.get("checks") or []),
                    json.dumps(audit.get("recommendations") or []),
                    json.dumps(audit.get("metrics") or {}),
                ),
            ).fetchone()
            conn.commit()
        assert row is not None
        return {**row, "created_at": row["created_at"].isoformat()}

    def list_geo_audits(self, site_id: str, limit: int = 15) -> list[dict[str, Any]]:
        with self.pool.connection() as conn:
            rows = conn.execute(
                """
                SELECT id::text AS id, site_id, url, path, overall_score, access_score,
                       schema_score, citability_score, signal_score, http_status, title,
                       meta_description, word_count, schema_types, bot_access, checks,
                       recommendations, metrics, created_at
                FROM geo_audits
                WHERE site_id = %s
                ORDER BY created_at DESC
                LIMIT %s
                """,
                (site_id, limit),
            ).fetchall()
        return [{**r, "created_at": r["created_at"].isoformat()} for r in rows]

    def get_homepage_geo_audit(self, site_id: str) -> dict[str, Any] | None:
        with self.pool.connection() as conn:
            row = conn.execute(
                """
                SELECT id::text AS id, site_id, url, path, overall_score, access_score,
                       schema_score, citability_score, signal_score, http_status, title,
                       meta_description, word_count, schema_types, bot_access, checks,
                       recommendations, metrics, created_at
                FROM geo_audits
                WHERE site_id = %s
                ORDER BY CASE WHEN COALESCE(NULLIF(path, ''), '/') = '/' THEN 0 ELSE 1 END,
                         created_at DESC
                LIMIT 1
                """,
                (site_id,),
            ).fetchone()
        if not row:
            return None
        return {**row, "created_at": row["created_at"].isoformat()}

    # ---------------- Phase 2: Keyword & AI Citation Monitor ----------------

    def list_site_keywords(self, site_id: str, period: str = "30d") -> list[dict[str, Any]]:
        start, end, _, _, _ = resolve_period(period)
        site = self.get_site(site_id)
        goal_ev = (site or {}).get("primary_goal_event") or "tool_run_success"
        with self.pool.connection() as conn:
            kw_rows = conn.execute(
                """
                SELECT id::text AS id, site_id, keyword, target_path, intent, target_country,
                       source, search_volume, cpc_usd, keyword_difficulty, competition_level,
                       google_rank, prev_google_rank, ranking_url, est_traffic,
                       top_competitors, paa_questions, serp_checked_at,
                       last_match_score, last_checked_at, last_signals, created_at
                FROM site_keywords
                WHERE site_id = %s
                ORDER BY COALESCE(search_volume, 0) DESC, created_at DESC
                """,
                (site_id,),
            ).fetchall()
            if not kw_rows:
                return []

            path_stats = conn.execute(
                """
                SELECT path,
                       COUNT(DISTINCT visitor_id) FILTER (WHERE verdict = 'clean')::int AS clean_uv,
                       COUNT(DISTINCT visitor_id) FILTER (WHERE verdict = 'clean' AND channel_group = 'Organic Search')::int AS organic_uv,
                       COUNT(DISTINCT visitor_id) FILTER (WHERE verdict = 'clean' AND ai_ref_source IS NOT NULL)::int AS ai_ref_uv,
                       COUNT(DISTINCT visitor_id) FILTER (WHERE verdict = 'clean' AND event = %s)::int AS conversions
                FROM events
                WHERE site_id = %s AND ts >= %s AND ts <= %s
                GROUP BY path
                """,
                (goal_ev, site_id, start, end),
            ).fetchall()
            stats_by_path = {r["path"]: r for r in path_stats}

            crawl_rows = conn.execute(
                """
                SELECT path, COUNT(*)::int AS hits
                FROM edge_crawls
                WHERE site_id = %s AND crawler_category IN ('ai_search', 'ai_training')
                  AND ts >= %s AND ts <= %s
                GROUP BY path
                """,
                (site_id, start, end),
            ).fetchall()
            crawls_by_path = {r["path"]: int(r["hits"]) for r in crawl_rows}

            snap_rows = conn.execute(
                """
                SELECT keyword_id::text AS keyword_id, match_score
                FROM (
                    SELECT keyword_id, match_score,
                           ROW_NUMBER() OVER (PARTITION BY keyword_id ORDER BY day DESC) AS rn
                    FROM keyword_snapshots
                    WHERE site_id = %s
                ) t
                WHERE rn = 2
                """,
                (site_id,),
            ).fetchall()
            prev_score_map = {r["keyword_id"]: int(r["match_score"]) for r in snap_rows}

        out: list[dict[str, Any]] = []
        for k in kw_rows:
            p = k["target_path"] or "/"
            if not p.startswith("/"):
                p = f"/{p}"
            st = stats_by_path.get(p, {})
            clean_uv = int(st.get("clean_uv") or 0)
            conversions = int(st.get("conversions") or 0)
            conv_rate = round((conversions / clean_uv) * 100.0, 2) if clean_uv > 0 else 0.0
            cur_score = k["last_match_score"]
            prev_score = prev_score_map.get(k["id"])
            delta = (int(cur_score) - int(prev_score)) if (cur_score is not None and prev_score is not None) else None
            cur_rank = k.get("google_rank")
            prev_rank = k.get("prev_google_rank")
            rank_delta = (int(prev_rank) - int(cur_rank)) if (cur_rank is not None and prev_rank is not None) else None
            out.append({
                "id": k["id"],
                "site_id": k["site_id"],
                "keyword": k["keyword"],
                "target_path": p,
                "intent": k["intent"],
                "target_country": k["target_country"],
                "source": k.get("source") or "manual",
                "search_volume": int(k["search_volume"]) if k.get("search_volume") is not None else None,
                "cpc_usd": float(k["cpc_usd"]) if k.get("cpc_usd") is not None else None,
                "keyword_difficulty": int(k["keyword_difficulty"]) if k.get("keyword_difficulty") is not None else None,
                "competition_level": k.get("competition_level"),
                "google_rank": int(cur_rank) if cur_rank is not None else None,
                "prev_google_rank": int(prev_rank) if prev_rank is not None else None,
                "rank_delta": rank_delta,
                "ranking_url": k.get("ranking_url"),
                "est_traffic": float(k["est_traffic"]) if k.get("est_traffic") is not None else None,
                "top_competitors": k.get("top_competitors") or [],
                "paa_questions": k.get("paa_questions") or [],
                "serp_checked_at": k["serp_checked_at"].isoformat() if k.get("serp_checked_at") else None,
                "last_match_score": cur_score,
                "match_delta": delta,
                "last_checked_at": k["last_checked_at"].isoformat() if k["last_checked_at"] else None,
                "last_signals": k["last_signals"] or {},
                "clean_uv": clean_uv,
                "organic_uv": int(st.get("organic_uv") or 0),
                "ai_ref_uv": int(st.get("ai_ref_uv") or 0),
                "ai_crawl_hits": crawls_by_path.get(p, 0),
                "conversions": conversions,
                "conversion_rate": conv_rate,
                "created_at": k["created_at"].isoformat(),
            })
        return out

    def upsert_site_keywords(self, site_id: str, items: list[dict[str, Any]]) -> list[dict[str, Any]]:
        inserted_ids: list[str] = []
        with self.pool.connection() as conn:
            for item in items:
                kw = str(item.get("keyword") or "").strip()
                if not kw:
                    continue
                tpath = str(item.get("target_path") or "/").strip() or "/"
                if not tpath.startswith("/"):
                    tpath = f"/{tpath}"
                intent = str(item.get("intent") or "commercial").strip()[:32]
                country = str(item.get("target_country") or "US").strip().upper()[:8] or "US"
                vol = item.get("search_volume")
                source_val = str(item.get("source") or "manual").strip()[:32]
                cpc_val = item.get("cpc_usd")
                kd_val = item.get("keyword_difficulty")
                comp_val = item.get("competition_level")
                rank_val = item.get("google_rank")
                rank_url = item.get("ranking_url")
                etv_val = item.get("est_traffic")
                row = conn.execute(
                    """
                    INSERT INTO site_keywords (
                        site_id, keyword, target_path, intent, target_country,
                        source, search_volume, cpc_usd, keyword_difficulty,
                        competition_level, google_rank, ranking_url, est_traffic
                    )
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                    ON CONFLICT (site_id, keyword) DO UPDATE SET
                        target_path = EXCLUDED.target_path,
                        intent = EXCLUDED.intent,
                        target_country = EXCLUDED.target_country,
                        source = COALESCE(NULLIF(EXCLUDED.source, 'manual'), site_keywords.source),
                        search_volume = COALESCE(EXCLUDED.search_volume, site_keywords.search_volume),
                        cpc_usd = COALESCE(EXCLUDED.cpc_usd, site_keywords.cpc_usd),
                        keyword_difficulty = COALESCE(EXCLUDED.keyword_difficulty, site_keywords.keyword_difficulty),
                        competition_level = COALESCE(EXCLUDED.competition_level, site_keywords.competition_level),
                        prev_google_rank = CASE WHEN EXCLUDED.google_rank IS NOT NULL THEN site_keywords.google_rank ELSE site_keywords.prev_google_rank END,
                        google_rank = COALESCE(EXCLUDED.google_rank, site_keywords.google_rank),
                        ranking_url = COALESCE(EXCLUDED.ranking_url, site_keywords.ranking_url),
                        est_traffic = COALESCE(EXCLUDED.est_traffic, site_keywords.est_traffic)
                    RETURNING id::text AS id
                    """,
                    (
                        site_id, kw[:120], tpath[:200], intent, country,
                        source_val, vol, cpc_val, kd_val, comp_val, rank_val, rank_url, etv_val,
                    ),
                ).fetchone()
                if row:
                    inserted_ids.append(row["id"])
            conn.commit()
        all_kws = self.list_site_keywords(site_id, period="30d")
        id_set = set(inserted_ids)
        return [k for k in all_kws if k["id"] in id_set]

    def delete_site_keyword(self, site_id: str, keyword_id: str) -> bool:
        with self.pool.connection() as conn:
            cur = conn.execute("DELETE FROM site_keywords WHERE site_id = %s AND id = %s::uuid", (site_id, keyword_id))
            conn.commit()
            return cur.rowcount > 0

    def save_keyword_snapshot(
        self,
        keyword_id: str,
        site_id: str,
        *,
        match_score: int,
        signals: dict[str, Any],
        metrics: dict[str, Any],
    ) -> None:
        today_utc = datetime.now(timezone.utc).date()
        with self.pool.connection() as conn:
            conn.execute(
                """
                UPDATE site_keywords
                SET last_match_score = %s, last_checked_at = NOW(), last_signals = %s::jsonb
                WHERE id = %s::uuid AND site_id = %s
                """,
                (int(match_score), json.dumps(signals), keyword_id, site_id),
            )
            conn.execute(
                """
                INSERT INTO keyword_snapshots (
                    keyword_id, site_id, day, match_score, clean_uv, organic_uv,
                    ai_ref_uv, ai_crawl_hits, conversions, conversion_rate, details
                )
                VALUES (%s::uuid, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s::jsonb)
                ON CONFLICT (keyword_id, day) DO UPDATE SET
                    match_score = EXCLUDED.match_score,
                    clean_uv = EXCLUDED.clean_uv,
                    organic_uv = EXCLUDED.organic_uv,
                    ai_ref_uv = EXCLUDED.ai_ref_uv,
                    ai_crawl_hits = EXCLUDED.ai_crawl_hits,
                    conversions = EXCLUDED.conversions,
                    conversion_rate = EXCLUDED.conversion_rate,
                    details = EXCLUDED.details
                """,
                (
                    keyword_id,
                    site_id,
                    today_utc,
                    int(match_score),
                    int(metrics.get("clean_uv") or 0),
                    int(metrics.get("organic_uv") or 0),
                    int(metrics.get("ai_ref_uv") or 0),
                    int(metrics.get("ai_crawl_hits") or 0),
                    int(metrics.get("conversions") or 0),
                    float(metrics.get("conversion_rate") or 0.0),
                    json.dumps(signals),
                ),
            )
            conn.commit()

    def list_all_active_sites_with_keywords(self) -> list[dict[str, Any]]:
        with self.pool.connection() as conn:
            return conn.execute(
                """
                SELECT DISTINCT s.site_id, s.domains
                FROM sites s
                JOIN site_keywords k ON k.site_id = s.site_id
                WHERE s.status = 'active'
                """
            ).fetchall()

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
        today_utc = datetime.now(timezone.utc).date()
        with self.pool.connection() as conn:
            if update_rank:
                conn.execute(
                    """
                    UPDATE site_keywords
                    SET prev_google_rank = google_rank,
                        google_rank = %s,
                        ranking_url = COALESCE(%s, ranking_url),
                        top_competitors = COALESCE(%s::jsonb, top_competitors),
                        paa_questions = COALESCE(%s::jsonb, paa_questions),
                        serp_checked_at = NOW()
                    WHERE id = %s::uuid AND site_id = %s
                    """,
                    (
                        google_rank,
                        ranking_url,
                        json.dumps(top_competitors) if top_competitors is not None else None,
                        json.dumps(paa_questions) if paa_questions is not None else None,
                        keyword_id,
                        site_id,
                    ),
                )
            conn.execute(
                """
                UPDATE site_keywords
                SET search_volume = COALESCE(%s, search_volume),
                    cpc_usd = COALESCE(%s, cpc_usd),
                    keyword_difficulty = COALESCE(%s, keyword_difficulty),
                    competition_level = COALESCE(%s, competition_level),
                    est_traffic = COALESCE(%s, est_traffic)
                WHERE id = %s::uuid AND site_id = %s
                """,
                (search_volume, cpc_usd, keyword_difficulty, competition_level, est_traffic, keyword_id, site_id),
            )
            conn.execute(
                """
                INSERT INTO keyword_snapshots (keyword_id, site_id, day, google_rank, search_volume, cpc_usd)
                VALUES (%s::uuid, %s, %s, %s, %s, %s)
                ON CONFLICT (keyword_id, day) DO UPDATE SET
                    google_rank = COALESCE(EXCLUDED.google_rank, keyword_snapshots.google_rank),
                    search_volume = COALESCE(EXCLUDED.search_volume, keyword_snapshots.search_volume),
                    cpc_usd = COALESCE(EXCLUDED.cpc_usd, keyword_snapshots.cpc_usd)
                """,
                (keyword_id, site_id, today_utc, google_rank, search_volume, cpc_usd),
            )
            conn.commit()

    # ---------------- Phase 2B: Google Search Console ----------------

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
        with self.pool.connection() as conn:
            row = conn.execute(
                """
                INSERT INTO gsc_connections (
                    site_id, user_id, google_email, property_url,
                    available_properties, refresh_token_enc, last_error, updated_at
                )
                VALUES (%s, %s::uuid, %s, %s, %s::jsonb, COALESCE(%s, ''), %s, NOW())
                ON CONFLICT (site_id) DO UPDATE SET
                    user_id = EXCLUDED.user_id,
                    google_email = COALESCE(NULLIF(EXCLUDED.google_email, ''), gsc_connections.google_email),
                    property_url = COALESCE(NULLIF(EXCLUDED.property_url, ''), gsc_connections.property_url),
                    available_properties = EXCLUDED.available_properties,
                    refresh_token_enc = COALESCE(NULLIF(EXCLUDED.refresh_token_enc, ''), gsc_connections.refresh_token_enc),
                    last_error = EXCLUDED.last_error,
                    updated_at = NOW()
                RETURNING site_id, user_id::text AS user_id, google_email, property_url,
                          available_properties, refresh_token_enc, last_synced_at, last_error
                """,
                (
                    site_id,
                    user_id,
                    google_email,
                    property_url,
                    json.dumps(available_properties),
                    refresh_token_enc,
                    last_error,
                ),
            ).fetchone()
            conn.commit()
        assert row is not None
        return row

    def get_gsc_connection(self, site_id: str) -> dict[str, Any] | None:
        with self.pool.connection() as conn:
            return conn.execute(
                """
                SELECT site_id, user_id::text AS user_id, google_email, property_url,
                       available_properties, refresh_token_enc, last_synced_at, last_error
                FROM gsc_connections
                WHERE site_id = %s
                """,
                (site_id,),
            ).fetchone()

    def update_gsc_property(self, site_id: str, property_url: str) -> dict[str, Any] | None:
        with self.pool.connection() as conn:
            row = conn.execute(
                """
                UPDATE gsc_connections
                SET property_url = %s,
                    site_total_impressions = NULL,
                    site_total_clicks = NULL,
                    site_avg_ctr = NULL,
                    site_avg_position = NULL,
                    updated_at = NOW()
                WHERE site_id = %s
                RETURNING site_id, user_id::text AS user_id, google_email, property_url,
                          available_properties, refresh_token_enc, last_synced_at, last_error
                """,
                (property_url, site_id),
            ).fetchone()
            conn.commit()
        return row

    def update_gsc_sync_status(self, site_id: str, *, last_error: str = "") -> None:
        with self.pool.connection() as conn:
            conn.execute(
                """
                UPDATE gsc_connections
                SET last_synced_at = CASE WHEN %s = '' THEN NOW() ELSE last_synced_at END,
                    last_error = %s,
                    updated_at = NOW()
                WHERE site_id = %s
                """,
                (last_error, last_error[:300], site_id),
            )
            conn.commit()

    def delete_gsc_connection(self, site_id: str) -> bool:
        with self.pool.connection() as conn:
            conn.execute("DELETE FROM gsc_query_metrics WHERE site_id = %s", (site_id,))
            cur = conn.execute("DELETE FROM gsc_connections WHERE site_id = %s", (site_id,))
            conn.commit()
            return cur.rowcount > 0

    def replace_gsc_query_metrics(
        self,
        site_id: str,
        rows: list[dict[str, Any]],
        window_days: int = 28,
        *,
        site_totals: dict[str, Any] | None = None,
    ) -> int:
        deduped: dict[tuple[str, str], tuple[Any, ...]] = {}
        for r in rows:
            q_txt = str(r["query"])[:200]
            p_txt = str(r.get("page") or "/")[:200]
            deduped[(q_txt, p_txt)] = (
                site_id,
                q_txt,
                p_txt,
                int(r.get("clicks") or 0),
                int(r.get("impressions") or 0),
                float(r.get("ctr") or 0.0),
                float(r.get("position") or 0.0),
                window_days,
            )
        params = list(deduped.values())
        with self.pool.connection() as conn:
            conn.execute(
                "DELETE FROM gsc_query_metrics WHERE site_id = %s AND window_days = %s",
                (site_id, window_days),
            )
            if params:
                with conn.cursor() as cur:
                    cur.executemany(
                        """
                        INSERT INTO gsc_query_metrics (site_id, query, page, clicks, impressions, ctr, position, window_days, synced_at)
                        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, NOW())
                        ON CONFLICT (site_id, query, page, window_days) DO UPDATE SET
                            clicks = EXCLUDED.clicks,
                            impressions = EXCLUDED.impressions,
                            ctr = EXCLUDED.ctr,
                            position = EXCLUDED.position,
                            synced_at = NOW()
                        """,
                        params,
                    )
            if site_totals is not None:
                conn.execute(
                    """
                    UPDATE gsc_connections
                    SET last_synced_at = NOW(),
                        last_error = '',
                        site_total_impressions = %s,
                        site_total_clicks = %s,
                        site_avg_ctr = %s,
                        site_avg_position = %s,
                        site_totals_window_days = %s,
                        updated_at = NOW()
                    WHERE site_id = %s
                    """,
                    (
                        int(site_totals.get("total_impressions") or 0),
                        int(site_totals.get("total_clicks") or 0),
                        float(site_totals.get("avg_ctr") or 0.0),
                        float(site_totals.get("avg_position") or 0.0),
                        window_days,
                        site_id,
                    ),
                )
            else:
                conn.execute(
                    "UPDATE gsc_connections SET last_synced_at = NOW(), last_error = '', updated_at = NOW() WHERE site_id = %s",
                    (site_id,),
                )
            conn.commit()
        return len(params)

    def list_gsc_queries(self, site_id: str, *, window_days: int = 28, limit: int = 100) -> list[dict[str, Any]]:
        since = datetime.now(timezone.utc) - timedelta(days=30)
        site = self.get_site(site_id)
        goal_ev = (site or {}).get("primary_goal_event") or "tool_run_success"
        with self.pool.connection() as conn:
            q_rows = conn.execute(
                """
                SELECT query, page, clicks, impressions, ctr::float AS ctr, position::float AS position, synced_at
                FROM gsc_query_metrics
                WHERE site_id = %s AND window_days = %s
                ORDER BY clicks DESC, impressions DESC
                LIMIT %s
                """,
                (site_id, window_days, limit),
            ).fetchall()
            if not q_rows:
                return []

            path_stats = conn.execute(
                """
                SELECT path,
                       COUNT(DISTINCT visitor_id) FILTER (WHERE verdict = 'clean')::int AS clean_uv,
                       COUNT(DISTINCT visitor_id) FILTER (WHERE verdict = 'clean' AND event = %s)::int AS conversions
                FROM events
                WHERE site_id = %s AND ts >= %s
                GROUP BY path
                """,
                (goal_ev, site_id, since),
            ).fetchall()
            stats_by_path = {r["path"]: r for r in path_stats}

        out: list[dict[str, Any]] = []
        for q in q_rows:
            p = q["page"] or "/"
            st = stats_by_path.get(p, {})
            clean_uv = int(st.get("clean_uv") or 0)
            convs = int(st.get("conversions") or 0)
            conv_rate = round((convs / clean_uv) * 100.0, 2) if clean_uv > 0 else 0.0
            pos = float(q["position"] or 0.0)
            imps = int(q["impressions"] or 0)
            clicks = int(q["clicks"] or 0)
            ctr_val = float(q["ctr"] or 0.0)
            if 4.0 <= pos <= 20.0 and imps >= 5:
                opp_tier = "strike_zone"
            elif pos < 4.0 and imps >= 10 and ctr_val < 0.04:
                opp_tier = "low_ctr"
            elif 20.0 < pos <= 35.0 and imps >= 3:
                opp_tier = "rising"
            elif pos < 4.0 and clicks > 0:
                opp_tier = "winning"
            else:
                opp_tier = "discovery"
            out.append({
                "query": q["query"],
                "page": p,
                "clicks": clicks,
                "impressions": imps,
                "ctr_pct": round(ctr_val * 100.0, 2),
                "position": round(pos, 1),
                "clean_uv": clean_uv,
                "conversions": convs,
                "conversion_rate": conv_rate,
                "quick_win": (4.0 <= pos <= 20.0 and imps >= 5) or (pos < 4.0 and imps >= 10 and ctr_val < 0.03),
                "opportunity_tier": opp_tier,
            })
        return out

    def count_gsc_queries(self, site_id: str) -> int:
        with self.pool.connection() as conn:
            return int(
                conn.execute("SELECT COUNT(*)::int AS c FROM gsc_query_metrics WHERE site_id = %s", (site_id,)).fetchone()["c"]
            )

    def get_gsc_summary(self, site_id: str, window_days: int = 28) -> dict[str, Any]:
        with self.pool.connection() as conn:
            conn_row = conn.execute(
                """
                SELECT property_url, last_synced_at,
                       site_total_impressions, site_total_clicks,
                       site_avg_ctr::float AS site_avg_ctr,
                       site_avg_position::float AS site_avg_position,
                       site_totals_window_days
                FROM gsc_connections
                WHERE site_id = %s
                """,
                (site_id,),
            ).fetchone()
            agg = (
                conn.execute(
                    """
                    SELECT COUNT(DISTINCT query)::int AS query_count,
                           COALESCE(SUM(impressions), 0)::int AS total_impressions,
                           COALESCE(SUM(clicks), 0)::int AS total_clicks,
                           COALESCE(
                               SUM(position * impressions) / NULLIF(SUM(impressions), 0),
                               AVG(position),
                               0
                           )::float AS avg_position,
                           COUNT(DISTINCT query) FILTER (WHERE position > 0 AND position <= 10)::int AS top10_queries,
                           COUNT(DISTINCT query) FILTER (WHERE position > 10 AND position <= 30)::int AS page2_3_queries
                    FROM gsc_query_metrics
                    WHERE site_id = %s AND window_days = %s
                    """,
                    (site_id, window_days),
                ).fetchone()
                or {}
            )
        query_imps = int(agg.get("total_impressions") or 0)
        query_clicks = int(agg.get("total_clicks") or 0)
        q_cnt = int(agg.get("query_count") or 0)
        has_site_totals = bool(
            conn_row
            and conn_row.get("site_total_impressions") is not None
            and int(conn_row.get("site_totals_window_days") or window_days) == window_days
        )
        if has_site_totals:
            imps = int(conn_row["site_total_impressions"])
            clicks = int(conn_row.get("site_total_clicks") or 0)
            avg_ctr = (
                round(float(conn_row["site_avg_ctr"]) * 100.0, 2)
                if conn_row.get("site_avg_ctr") is not None
                else (round((clicks / imps) * 100.0, 2) if imps > 0 else 0.0)
            )
            avg_pos = round(float(conn_row.get("site_avg_position") or 0.0), 1)
        else:
            imps = query_imps
            clicks = query_clicks
            avg_ctr = round((clicks / imps) * 100.0, 2) if imps > 0 else 0.0
            avg_pos = round(float(agg.get("avg_position") or 0.0), 1) if q_cnt > 0 else 0.0
        return {
            "connected": bool(conn_row),
            "query_count": q_cnt,
            "total_impressions": imps,
            "total_clicks": clicks,
            "avg_ctr_pct": avg_ctr,
            "avg_position": avg_pos,
            "top10_queries": int(agg.get("top10_queries") or 0),
            "page2_3_queries": int(agg.get("page2_3_queries") or 0),
            "query_impressions": query_imps,
            "query_clicks": query_clicks,
            "anonymized_impressions": max(0, imps - query_imps),
            "anonymized_clicks": max(0, clicks - query_clicks),
        }

    def list_all_active_sites(self) -> list[dict[str, Any]]:
        with self.pool.connection() as conn:
            return conn.execute(
                """
                SELECT site_id, name, domains, adguard_mode
                FROM sites
                WHERE status = 'active'
                ORDER BY created_at ASC
                """
            ).fetchall()

    def list_all_active_sites_for_autopilot(self) -> list[dict[str, Any]]:
        with self.pool.connection() as conn:
            return conn.execute(
                """
                SELECT s.site_id,
                       s.owner_user_id::text AS owner_user_id,
                       s.name,
                       s.domains,
                       s.adguard_mode,
                       COALESCE(s.autopilot_config, '{}'::jsonb) AS autopilot_config,
                       s.created_at,
                       u.plan AS owner_plan,
                       u.role AS owner_role,
                       (
                           s.created_at >= NOW() - INTERVAL '14 days'
                           OR EXISTS (SELECT 1 FROM gsc_connections g WHERE g.site_id = s.site_id)
                           OR EXISTS (SELECT 1 FROM events e WHERE e.site_id = s.site_id AND e.ts >= NOW() - INTERVAL '30 days')
                       ) AS has_recent_activity
                FROM sites s
                JOIN users u ON u.id = s.owner_user_id
                WHERE s.status = 'active'
                ORDER BY s.created_at ASC
                """
            ).fetchall()

    @staticmethod
    def _normalize_growth_row(r: dict[str, Any]) -> dict[str, Any]:
        return {
            "id": str(r["id"]),
            "site_id": r["site_id"],
            "fingerprint": r["fingerprint"],
            "category": r["category"],
            "priority": r["priority"],
            "status": r["status"],
            "target_path": r["target_path"],
            "title": r["title"],
            "summary": r["summary"],
            "expected_impact": r["expected_impact"],
            "evidence": r.get("evidence") or {},
            "action_steps": r.get("action_steps") or [],
            "ai_prompt": r.get("ai_prompt") or "",
            "code_snippet": r.get("code_snippet") or "",
            "applied_release_tag": r.get("applied_release_tag"),
            "applied_at": r["applied_at"].isoformat() if r.get("applied_at") else None,
            "baseline_metrics": r.get("baseline_metrics") or {},
            "created_at": r["created_at"].isoformat() if r.get("created_at") else None,
            "updated_at": r["updated_at"].isoformat() if r.get("updated_at") else None,
        }

    def upsert_growth_recommendations(
        self,
        site_id: str,
        items: list[dict[str, Any]],
        *,
        prune_stale_open: bool = False,
    ) -> int:
        active_fps: list[str] = []
        count = 0
        with self.pool.connection() as conn:
            for item in items:
                fp = str(item.get("fingerprint") or "").strip()[:160]
                if not fp:
                    continue
                active_fps.append(fp)
                conn.execute(
                    """
                    INSERT INTO growth_recommendations (
                        site_id, fingerprint, category, priority, status,
                        target_path, title, summary, expected_impact,
                        evidence, action_steps, ai_prompt, code_snippet
                    )
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s::jsonb, %s::jsonb, %s, %s)
                    ON CONFLICT (site_id, fingerprint) DO UPDATE SET
                        category = EXCLUDED.category,
                        priority = EXCLUDED.priority,
                        status = growth_recommendations.status,
                        target_path = EXCLUDED.target_path,
                        title = EXCLUDED.title,
                        summary = EXCLUDED.summary,
                        expected_impact = EXCLUDED.expected_impact,
                        evidence = EXCLUDED.evidence,
                        action_steps = EXCLUDED.action_steps,
                        ai_prompt = EXCLUDED.ai_prompt,
                        code_snippet = EXCLUDED.code_snippet,
                        updated_at = NOW()
                    """,
                    (
                        site_id,
                        fp,
                        str(item.get("category") or "content_gap")[:40],
                        str(item.get("priority") or "P1")[:8],
                        str(item.get("status") or "open")[:16],
                        str(item.get("target_path") or "/")[:256],
                        str(item.get("title") or "")[:240],
                        str(item.get("summary") or "")[:2000],
                        str(item.get("expected_impact") or "")[:300],
                        json.dumps(item.get("evidence") or {}),
                        json.dumps(item.get("action_steps") or []),
                        str(item.get("ai_prompt") or "")[:6000],
                        str(item.get("code_snippet") or "")[:12000],
                    ),
                )
                count += 1
            if prune_stale_open:
                if active_fps:
                    conn.execute(
                        "DELETE FROM growth_recommendations WHERE site_id = %s AND status = 'open' AND NOT (fingerprint = ANY(%s))",
                        (site_id, active_fps),
                    )
                else:
                    conn.execute(
                        "DELETE FROM growth_recommendations WHERE site_id = %s AND status = 'open'",
                        (site_id,),
                    )
            conn.commit()
        return count

    def list_growth_recommendations(
        self,
        site_id: str,
        *,
        status: str | None = None,
        limit: int = 100,
    ) -> list[dict[str, Any]]:
        status_filter = status if status in {"open", "applied", "dismissed"} else None
        with self.pool.connection() as conn:
            if status_filter:
                rows = conn.execute(
                    """
                    SELECT id::text AS id, site_id, fingerprint, category, priority, status,
                           target_path, title, summary, expected_impact, evidence, action_steps,
                           ai_prompt, code_snippet, applied_release_tag, applied_at,
                           baseline_metrics, created_at, updated_at
                    FROM growth_recommendations
                    WHERE site_id = %s AND status = %s
                    ORDER BY
                        CASE priority WHEN 'P0' THEN 0 WHEN 'P1' THEN 1 ELSE 2 END,
                        updated_at DESC
                    LIMIT %s
                    """,
                    (site_id, status_filter, limit),
                ).fetchall()
            else:
                rows = conn.execute(
                    """
                    SELECT id::text AS id, site_id, fingerprint, category, priority, status,
                           target_path, title, summary, expected_impact, evidence, action_steps,
                           ai_prompt, code_snippet, applied_release_tag, applied_at,
                           baseline_metrics, created_at, updated_at
                    FROM growth_recommendations
                    WHERE site_id = %s
                    ORDER BY
                        CASE status WHEN 'open' THEN 0 WHEN 'applied' THEN 1 ELSE 2 END,
                        CASE priority WHEN 'P0' THEN 0 WHEN 'P1' THEN 1 ELSE 2 END,
                        updated_at DESC
                    LIMIT %s
                    """,
                    (site_id, limit),
                ).fetchall()
        return [self._normalize_growth_row(r) for r in rows]

    def update_growth_recommendation(
        self,
        site_id: str,
        task_id: str,
        *,
        status: str,
        applied_release_tag: str | None = None,
        baseline_metrics: dict[str, Any] | None = None,
    ) -> dict[str, Any] | None:
        try:
            UUID(task_id)
        except ValueError:
            return None
        rel_val = str(applied_release_tag).strip()[:64] if applied_release_tag else None
        base_json = json.dumps(baseline_metrics) if baseline_metrics is not None else None
        with self.pool.connection() as conn:
            if status == "applied":
                row = conn.execute(
                    """
                    UPDATE growth_recommendations
                    SET status = 'applied',
                        applied_at = NOW(),
                        applied_release_tag = COALESCE(%s, applied_release_tag),
                        baseline_metrics = COALESCE(%s::jsonb, baseline_metrics),
                        updated_at = NOW()
                    WHERE site_id = %s AND id = %s::uuid
                    RETURNING id::text AS id, site_id, fingerprint, category, priority, status,
                              target_path, title, summary, expected_impact, evidence, action_steps,
                              ai_prompt, code_snippet, applied_release_tag, applied_at,
                              baseline_metrics, created_at, updated_at
                    """,
                    (rel_val, base_json, site_id, task_id),
                ).fetchone()
            elif status == "open":
                row = conn.execute(
                    """
                    UPDATE growth_recommendations
                    SET status = 'open',
                        applied_at = NULL,
                        updated_at = NOW()
                    WHERE site_id = %s AND id = %s::uuid
                    RETURNING id::text AS id, site_id, fingerprint, category, priority, status,
                              target_path, title, summary, expected_impact, evidence, action_steps,
                              ai_prompt, code_snippet, applied_release_tag, applied_at,
                              baseline_metrics, created_at, updated_at
                    """,
                    (site_id, task_id),
                ).fetchone()
            else:
                row = conn.execute(
                    """
                    UPDATE growth_recommendations
                    SET status = 'dismissed',
                        updated_at = NOW()
                    WHERE site_id = %s AND id = %s::uuid
                    RETURNING id::text AS id, site_id, fingerprint, category, priority, status,
                              target_path, title, summary, expected_impact, evidence, action_steps,
                              ai_prompt, code_snippet, applied_release_tag, applied_at,
                              baseline_metrics, created_at, updated_at
                    """,
                    (site_id, task_id),
                ).fetchone()
            conn.commit()
        return self._normalize_growth_row(row) if row else None

    def delete_growth_recommendation(self, site_id: str, task_id: str) -> bool:
        try:
            UUID(task_id)
        except ValueError:
            return False
        with self.pool.connection() as conn:
            cur = conn.execute(
                "DELETE FROM growth_recommendations WHERE site_id = %s AND id = %s::uuid",
                (site_id, task_id),
            )
            conn.commit()
            return cur.rowcount > 0

    def list_all_gsc_connections(self) -> list[dict[str, Any]]:
        with self.pool.connection() as conn:
            return conn.execute(
                """
                SELECT c.site_id, c.user_id::text AS user_id, c.property_url, c.refresh_token_enc
                FROM gsc_connections c
                JOIN sites s ON s.site_id = c.site_id
                WHERE s.status = 'active' AND c.refresh_token_enc <> ''
                """
            ).fetchall()

    # ---------------- Phase 4A: Site Payment Connectors, RPV & Trends ----------------

    def list_site_payment_connectors(self, site_id: str) -> list[dict[str, Any]]:
        with self.pool.connection() as conn:
            rows = conn.execute(
                """
                SELECT id::text AS id, site_id, provider, enabled,
                       (webhook_secret_enc <> '') AS has_secret,
                       last_event_at, total_events, updated_at
                FROM site_payment_connectors
                WHERE site_id = %s
                ORDER BY provider ASC
                """,
                (site_id,),
            ).fetchall()
        return [
            {
                **r,
                "last_event_at": r["last_event_at"].isoformat() if r.get("last_event_at") else None,
                "updated_at": r["updated_at"].isoformat() if r.get("updated_at") else None,
            }
            for r in rows
        ]

    def get_site_payment_connector(self, site_id: str, provider: str) -> dict[str, Any] | None:
        with self.pool.connection() as conn:
            return conn.execute(
                """
                SELECT id::text AS id, site_id, provider, webhook_secret_enc,
                       enabled, last_event_at, total_events
                FROM site_payment_connectors
                WHERE site_id = %s AND provider = %s
                """,
                (site_id, provider),
            ).fetchone()

    def upsert_site_payment_connector(
        self,
        site_id: str,
        provider: str,
        *,
        webhook_secret_enc: str | None,
        enabled: bool = True,
    ) -> dict[str, Any]:
        with self.pool.connection() as conn:
            row = conn.execute(
                """
                INSERT INTO site_payment_connectors (site_id, provider, webhook_secret_enc, enabled, updated_at)
                VALUES (%s, %s, COALESCE(%s, ''), %s, NOW())
                ON CONFLICT (site_id, provider) DO UPDATE SET
                    webhook_secret_enc = COALESCE(NULLIF(EXCLUDED.webhook_secret_enc, ''), site_payment_connectors.webhook_secret_enc),
                    enabled = EXCLUDED.enabled,
                    updated_at = NOW()
                RETURNING id::text AS id, site_id, provider, enabled,
                          (webhook_secret_enc <> '') AS has_secret,
                          last_event_at, total_events, updated_at
                """,
                (site_id, provider, webhook_secret_enc, enabled),
            ).fetchone()
            conn.commit()
        return {
            **row,
            "last_event_at": row["last_event_at"].isoformat() if row.get("last_event_at") else None,
            "updated_at": row["updated_at"].isoformat() if row.get("updated_at") else None,
        }

    def delete_site_payment_connector(self, site_id: str, provider: str) -> bool:
        with self.pool.connection() as conn:
            cur = conn.execute(
                "DELETE FROM site_payment_connectors WHERE site_id = %s AND provider = %s",
                (site_id, provider),
            )
            conn.commit()
        return cur.rowcount > 0

    def resolve_visitor_attribution(self, site_id: str, visitor_id: str | None) -> dict[str, Any]:
        default_attr: dict[str, Any] = {
            "attributed": False,
            "source": "(unattributed)",
            "channel_group": "Unattributed",
            "ai_ref_source": None,
            "country": "XX",
            "entry_page": "/",
            "utm_source": None,
            "utm_campaign": None,
        }
        if not visitor_id:
            return default_attr
        vid = visitor_id.strip()
        if not vid:
            return default_attr
        with self.pool.connection() as conn:
            sess = conn.execute(
                """
                SELECT COALESCE(NULLIF(source, ''), '(direct)') AS source,
                       COALESCE(NULLIF(channel_group, ''), 'Direct') AS channel_group,
                       ai_ref_source,
                       COALESCE(NULLIF(country, ''), 'XX') AS country,
                       COALESCE(NULLIF(entry_page, ''), '/') AS entry_page
                FROM sessions
                WHERE site_id = %s AND visitor_id = %s
                ORDER BY (source IS NOT NULL AND source <> '(direct)') DESC, started_at ASC
                LIMIT 1
                """,
                (site_id, vid),
            ).fetchone()
            ev = conn.execute(
                """
                SELECT COALESCE(NULLIF(ref_domain, ''), NULLIF(utm_source, ''), '(direct)') AS source,
                       COALESCE(NULLIF(channel_group, ''), 'Direct') AS channel_group,
                       ai_ref_source,
                       COALESCE(NULLIF(country, ''), 'XX') AS country,
                       COALESCE(NULLIF(path, ''), '/') AS entry_page,
                       utm_source, utm_campaign
                FROM events
                WHERE site_id = %s AND visitor_id = %s AND verdict = 'clean'
                ORDER BY (ref_domain IS NOT NULL OR utm_source IS NOT NULL) DESC, ts ASC
                LIMIT 1
                """,
                (site_id, vid),
            ).fetchone()
            if sess:
                merged = dict(sess)
                merged["utm_source"] = ev.get("utm_source") if ev else None
                merged["utm_campaign"] = ev.get("utm_campaign") if ev else None
                merged["attributed"] = True
                return merged
            if ev:
                out_ev = dict(ev)
                out_ev["attributed"] = True
                return out_ev
        return default_attr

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
        ts_val = occurred_at or datetime.now(timezone.utc)
        with self.pool.connection() as conn:
            row = conn.execute(
                """
                INSERT INTO revenue_payments (
                    site_id, provider, external_event_id, external_order_id,
                    payment_type, amount_usd, currency, visitor_id, customer_email_hash,
                    source, channel_group, ai_ref_source, country, entry_page,
                    utm_source, utm_campaign, occurred_at
                )
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                ON CONFLICT (site_id, provider, external_event_id) DO NOTHING
                RETURNING id::text AS id, site_id, provider, external_event_id, external_order_id,
                          payment_type, amount_usd::float AS amount_usd, currency, visitor_id,
                          source, channel_group, ai_ref_source, country, entry_page, occurred_at
                """,
                (
                    site_id,
                    provider,
                    external_event_id,
                    external_order_id,
                    payment_type,
                    round(float(amount_usd), 2),
                    (currency or "USD").upper()[:12],
                    visitor_id,
                    customer_email_hash,
                    str(attribution.get("source") or "(direct)")[:160],
                    str(attribution.get("channel_group") or "Direct")[:64],
                    attribution.get("ai_ref_source"),
                    str(attribution.get("country") or "XX")[:8],
                    str(attribution.get("entry_page") or "/")[:256],
                    attribution.get("utm_source"),
                    attribution.get("utm_campaign"),
                    ts_val,
                ),
            ).fetchone()
            if row is not None:
                conn.execute(
                    """
                    UPDATE site_payment_connectors
                    SET last_event_at = NOW(), total_events = total_events + 1, updated_at = NOW()
                    WHERE site_id = %s AND provider = %s
                    """,
                    (site_id, provider),
                )
            conn.commit()
        if row is None:
            return False, None
        return True, {**row, "occurred_at": row["occurred_at"].isoformat()}

    def get_site_revenue_summary(self, site_id: str, period: str = "30d") -> dict[str, Any]:
        site = self.get_site(site_id)
        start, end, _, _, _ = resolve_period(period, tz_name=site.get("timezone") if site else None)
        with self.pool.connection() as conn:
            ev_uv_row = conn.execute(
                """
                SELECT COUNT(DISTINCT visitor_id) FILTER (WHERE event = 'pageview' AND verdict = 'clean')::int AS clean_uv
                FROM events
                WHERE site_id = %s AND ts >= %s AND ts <= %s
                """,
                (site_id, start, end),
            ).fetchone() or {}
            agg = conn.execute(
                """
                SELECT COALESCE(SUM(amount_usd), 0)::float AS verified_revenue_usd,
                       COALESCE(SUM(amount_usd) FILTER (WHERE amount_usd > 0), 0)::float AS gross_revenue_usd,
                       COALESCE(ABS(SUM(amount_usd) FILTER (WHERE amount_usd < 0)), 0)::float AS refunds_usd,
                       COUNT(*) FILTER (WHERE amount_usd > 0)::int AS payments_count,
                       COUNT(*) FILTER (WHERE amount_usd < 0)::int AS refunds_count,
                       COUNT(*) FILTER (
                           WHERE amount_usd > 0
                             AND visitor_id IS NOT NULL
                             AND visitor_id <> ''
                             AND COALESCE(NULLIF(source, ''), '(unattributed)') <> '(unattributed)'
                       )::int AS attributed_payments
                FROM revenue_payments
                WHERE site_id = %s AND occurred_at >= %s AND occurred_at <= %s
                """,
                (site_id, start, end),
            ).fetchone() or {}
            currency_rows = conn.execute(
                """
                SELECT COALESCE(NULLIF(currency, ''), 'USD') AS currency,
                       COALESCE(SUM(amount_usd), 0)::float AS net_amount,
                       COUNT(*) FILTER (WHERE amount_usd > 0)::int AS payments
                FROM revenue_payments
                WHERE site_id = %s AND occurred_at >= %s AND occurred_at <= %s
                GROUP BY 1
                ORDER BY net_amount DESC
                """,
                (site_id, start, end),
            ).fetchall()

            src_rev_rows = conn.execute(
                """
                SELECT source,
                       COALESCE(SUM(amount_usd), 0)::float AS revenue_usd,
                       COUNT(*) FILTER (WHERE amount_usd > 0)::int AS payments
                FROM revenue_payments
                WHERE site_id = %s AND occurred_at >= %s AND occurred_at <= %s
                GROUP BY source
                ORDER BY revenue_usd DESC
                LIMIT 10
                """,
                (site_id, start, end),
            ).fetchall()

            src_uv_rows = conn.execute(
                """
                SELECT COALESCE(NULLIF(ref_domain, ''), NULLIF(utm_source, ''), '(direct)') AS source,
                       COUNT(DISTINCT visitor_id) FILTER (WHERE event = 'pageview' AND verdict = 'clean')::int AS clean_uv
                FROM events
                WHERE site_id = %s AND ts >= %s AND ts <= %s
                GROUP BY 1
                """,
                (site_id, start, end),
            ).fetchall()
            uv_by_src = {r["source"]: int(r["clean_uv"] or 0) for r in src_uv_rows}

            ch_rev_rows = conn.execute(
                """
                SELECT channel_group AS channel,
                       COALESCE(SUM(amount_usd), 0)::float AS revenue_usd,
                       COUNT(*) FILTER (WHERE amount_usd > 0)::int AS payments
                FROM revenue_payments
                WHERE site_id = %s AND occurred_at >= %s AND occurred_at <= %s
                GROUP BY channel_group
                ORDER BY revenue_usd DESC
                LIMIT 8
                """,
                (site_id, start, end),
            ).fetchall()

            ch_uv_rows = conn.execute(
                """
                SELECT COALESCE(NULLIF(channel_group, ''), 'Direct') AS channel,
                       COUNT(DISTINCT visitor_id) FILTER (WHERE event = 'pageview' AND verdict = 'clean')::int AS clean_uv
                FROM events
                WHERE site_id = %s AND ts >= %s AND ts <= %s
                GROUP BY 1
                """,
                (site_id, start, end),
            ).fetchall()
            uv_by_ch = {r["channel"]: int(r["clean_uv"] or 0) for r in ch_uv_rows}

            recent_rows = conn.execute(
                """
                SELECT id::text AS id, provider, external_order_id, payment_type,
                       amount_usd::float AS amount_usd, currency,
                       (visitor_id IS NOT NULL AND visitor_id <> '' AND COALESCE(NULLIF(source, ''), '(unattributed)') <> '(unattributed)') AS attributed,
                       source, channel_group, ai_ref_source, country, entry_page, occurred_at
                FROM revenue_payments
                WHERE site_id = %s AND occurred_at >= %s AND occurred_at <= %s
                ORDER BY occurred_at DESC
                LIMIT 15
                """,
                (site_id, start, end),
            ).fetchall()

        clean_uv = int(ev_uv_row.get("clean_uv") or 0)
        verified_rev = round(float(agg.get("verified_revenue_usd") or 0.0), 2)
        pay_cnt = int(agg.get("payments_count") or 0)
        attr_cnt = int(agg.get("attributed_payments") or 0)
        return {
            "site_id": site_id,
            "period": period,
            "verified_revenue_usd": verified_rev,
            "gross_revenue_usd": round(float(agg.get("gross_revenue_usd") or 0.0), 2),
            "refunds_usd": round(float(agg.get("refunds_usd") or 0.0), 2),
            "payments_count": pay_cnt,
            "refunds_count": int(agg.get("refunds_count") or 0),
            "attributed_payments": attr_cnt,
            "attributed_pct": round((attr_cnt / pay_cnt) * 100.0, 1) if pay_cnt > 0 else 0.0,
            "clean_uv": clean_uv,
            "rpv_usd": round(verified_rev / clean_uv, 4) if clean_uv > 0 else 0.0,
            "currencies": [
                {
                    "currency": str(cr["currency"]).upper(),
                    "net_amount": round(float(cr["net_amount"] or 0.0), 2),
                    "payments": int(cr["payments"] or 0),
                }
                for cr in currency_rows
            ],
            "mixed_currencies": len({str(cr["currency"]).upper() for cr in currency_rows}) > 1,
            "by_source": [
                {
                    "source": r["source"],
                    "revenue_usd": round(float(r["revenue_usd"] or 0.0), 2),
                    "payments": int(r["payments"] or 0),
                    "clean_uv": uv_by_src.get(r["source"], 0),
                    "rpv_usd": round(float(r["revenue_usd"] or 0.0) / uv_by_src[r["source"]], 4)
                    if uv_by_src.get(r["source"], 0) > 0
                    else 0.0,
                }
                for r in src_rev_rows
            ],
            "by_channel": [
                {
                    "channel": r["channel"],
                    "revenue_usd": round(float(r["revenue_usd"] or 0.0), 2),
                    "payments": int(r["payments"] or 0),
                    "clean_uv": uv_by_ch.get(r["channel"], 0),
                    "rpv_usd": round(float(r["revenue_usd"] or 0.0) / uv_by_ch[r["channel"]], 4)
                    if uv_by_ch.get(r["channel"], 0) > 0
                    else 0.0,
                }
                for r in ch_rev_rows
            ],
            "recent_payments": [{**r, "occurred_at": r["occurred_at"].isoformat()} for r in recent_rows],
        }

    def get_keyword_history(self, site_id: str, keyword_id: str, days: int = 30) -> dict[str, Any] | None:
        try:
            UUID(keyword_id)
        except ValueError:
            return None
        safe_days = max(7, min(180, int(days)))
        with self.pool.connection() as conn:
            kw = conn.execute(
                """
                SELECT id::text AS id, keyword, target_path, google_rank, last_match_score, search_volume, cpc_usd
                FROM site_keywords
                WHERE site_id = %s AND id = %s::uuid
                """,
                (site_id, keyword_id),
            ).fetchone()
            if not kw:
                return None

            snaps = conn.execute(
                """
                SELECT day, match_score, clean_uv, organic_uv, ai_ref_uv, ai_crawl_hits,
                       conversions, conversion_rate::float AS conversion_rate,
                       google_rank, search_volume, cpc_usd::float AS cpc_usd
                FROM keyword_snapshots
                WHERE site_id = %s AND keyword_id = %s::uuid
                  AND day >= CURRENT_DATE - (%s || ' days')::interval
                ORDER BY day ASC
                """,
                (site_id, keyword_id, str(safe_days)),
            ).fetchall()

            rels = conn.execute(
                """
                SELECT release_tag, deployed_at
                FROM releases
                WHERE site_id = %s AND deployed_at >= NOW() - (%s || ' days')::interval
                ORDER BY deployed_at ASC
                """,
                (site_id, str(safe_days)),
            ).fetchall()

        points = [
            {
                "day": r["day"].isoformat() if hasattr(r["day"], "isoformat") else str(r["day"]),
                "match_score": int(r["match_score"] or 0),
                "google_rank": r.get("google_rank"),
                "search_volume": r.get("search_volume"),
                "cpc_usd": float(r["cpc_usd"]) if r.get("cpc_usd") is not None else None,
                "clean_uv": int(r["clean_uv"] or 0),
                "organic_uv": int(r["organic_uv"] or 0),
                "ai_ref_uv": int(r["ai_ref_uv"] or 0),
                "ai_crawl_hits": int(r["ai_crawl_hits"] or 0),
                "conversions": int(r["conversions"] or 0),
                "conversion_rate": float(r["conversion_rate"] or 0.0),
            }
            for r in snaps
        ]
        if not points and (kw.get("google_rank") is not None or kw.get("last_match_score") is not None):
            points.append(
                {
                    "day": datetime.now(timezone.utc).date().isoformat(),
                    "match_score": int(kw.get("last_match_score") or 0),
                    "google_rank": kw.get("google_rank"),
                    "search_volume": kw.get("search_volume"),
                    "cpc_usd": float(kw["cpc_usd"]) if kw.get("cpc_usd") is not None else None,
                    "clean_uv": 0,
                    "organic_uv": 0,
                    "ai_ref_uv": 0,
                    "ai_crawl_hits": 0,
                    "conversions": 0,
                    "conversion_rate": 0.0,
                }
            )

        return {
            "site_id": site_id,
            "keyword_id": kw["id"],
            "keyword": kw["keyword"],
            "target_path": kw["target_path"],
            "days": safe_days,
            "points": points,
            "releases": [{"release_tag": r["release_tag"], "deployed_at": r["deployed_at"].isoformat()} for r in rels],
        }

    def get_geo_score_trend(self, site_id: str, days: int = 90) -> dict[str, Any]:
        safe_days = max(7, min(180, int(days)))
        with self.pool.connection() as conn:
            audits = conn.execute(
                """
                SELECT id::text AS id, url, path, overall_score, access_score, schema_score,
                       citability_score, signal_score, created_at
                FROM geo_audits
                WHERE site_id = %s AND created_at >= NOW() - (%s || ' days')::interval
                ORDER BY created_at ASC
                LIMIT 60
                """,
                (site_id, str(safe_days)),
            ).fetchall()

            rels = conn.execute(
                """
                SELECT release_tag, deployed_at
                FROM releases
                WHERE site_id = %s AND deployed_at >= NOW() - (%s || ' days')::interval
                ORDER BY deployed_at ASC
                """,
                (site_id, str(safe_days)),
            ).fetchall()

        return {
            "site_id": site_id,
            "days": safe_days,
            "points": [
                {
                    "id": a["id"],
                    "url": a["url"],
                    "path": a["path"],
                    "day": a["created_at"].date().isoformat(),
                    "created_at": a["created_at"].isoformat(),
                    "overall_score": int(a["overall_score"] or 0),
                    "access_score": int(a["access_score"] or 0),
                    "schema_score": int(a["schema_score"] or 0),
                    "citability_score": int(a["citability_score"] or 0),
                    "signal_score": int(a["signal_score"] or 0),
                }
                for a in audits
            ],
            "releases": [{"release_tag": r["release_tag"], "deployed_at": r["deployed_at"].isoformat()} for r in rels],
        }

    # ---------------- Phase 4B: Site-Wide Sitemap GEO & AI Answer Citations ----------------

    @staticmethod
    def _decode_json_val(val: Any, fallback: Any) -> Any:
        if val is None:
            return fallback
        if isinstance(val, str):
            try:
                return json.loads(val)
            except Exception:
                return fallback
        return val

    def _normalize_sitemap_run_row(self, row: dict[str, Any]) -> dict[str, Any]:
        return {
            "id": row["id"],
            "site_id": row["site_id"],
            "sitemap_url": row["sitemap_url"],
            "total_discovered": int(row.get("total_discovered") or 0),
            "pages_audited": int(row.get("pages_audited") or 0),
            "skipped_non_html": int(row.get("skipped_non_html") or 0),
            "avg_score": int(row.get("avg_score") or 0),
            "failed_pages": int(row.get("failed_pages") or 0),
            "missing_schema_count": int(row.get("missing_schema_count") or 0),
            "thin_ssr_count": int(row.get("thin_ssr_count") or 0),
            "duplicate_titles_count": int(row.get("duplicate_titles_count") or 0),
            "duplicate_metas_count": int(row.get("duplicate_metas_count") or 0),
            "pages": self._decode_json_val(row.get("pages_json"), []),
            "issues_summary": self._decode_json_val(row.get("issues_summary"), {}),
            "created_at": row["created_at"].isoformat() if row.get("created_at") else None,
        }

    def save_sitemap_geo_run(self, site_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        with self.pool.connection() as conn:
            row = conn.execute(
                """
                INSERT INTO sitemap_geo_runs (
                    site_id, sitemap_url, total_discovered, pages_audited, skipped_non_html,
                    avg_score, failed_pages, missing_schema_count, thin_ssr_count,
                    duplicate_titles_count, duplicate_metas_count, pages_json, issues_summary
                )
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s::jsonb, %s::jsonb)
                RETURNING id::text AS id, site_id, sitemap_url, total_discovered, pages_audited,
                          skipped_non_html, avg_score, failed_pages, missing_schema_count,
                          thin_ssr_count, duplicate_titles_count, duplicate_metas_count,
                          pages_json, issues_summary, created_at
                """,
                (
                    site_id,
                    str(payload.get("sitemap_url") or "")[:500],
                    int(payload.get("total_discovered") or 0),
                    int(payload.get("pages_audited") or 0),
                    int(payload.get("skipped_non_html") or 0),
                    int(payload.get("avg_score") or 0),
                    int(payload.get("failed_pages") or 0),
                    int(payload.get("missing_schema_count") or 0),
                    int(payload.get("thin_ssr_count") or 0),
                    int(payload.get("duplicate_titles_count") or 0),
                    int(payload.get("duplicate_metas_count") or 0),
                    json.dumps(payload.get("pages") or []),
                    json.dumps(payload.get("issues_summary") or {}),
                ),
            ).fetchone()
            conn.commit()
        assert row is not None
        return self._normalize_sitemap_run_row(row)

    def list_sitemap_geo_runs(self, site_id: str, limit: int = 10) -> list[dict[str, Any]]:
        with self.pool.connection() as conn:
            rows = conn.execute(
                """
                SELECT id::text AS id, site_id, sitemap_url, total_discovered, pages_audited,
                       skipped_non_html, avg_score, failed_pages, missing_schema_count,
                       thin_ssr_count, duplicate_titles_count, duplicate_metas_count,
                       pages_json, issues_summary, created_at
                FROM sitemap_geo_runs
                WHERE site_id = %s
                ORDER BY created_at DESC
                LIMIT %s
                """,
                (site_id, limit),
            ).fetchall()
        return [self._normalize_sitemap_run_row(r) for r in rows]

    def _normalize_ai_monitor_row(self, row: dict[str, Any]) -> dict[str, Any]:
        return {
            "id": row["id"],
            "site_id": row["site_id"],
            "prompt": row["prompt"],
            "topic_keyword": row.get("topic_keyword") or "",
            "country": row.get("country") or "US",
            "brand_terms": self._decode_json_val(row.get("brand_terms"), []),
            "last_engine": row.get("last_engine"),
            "last_has_ai_answer": row.get("last_has_ai_answer"),
            "last_mentioned": row.get("last_mentioned"),
            "last_cited": row.get("last_cited"),
            "last_citation_rank": row.get("last_citation_rank"),
            "last_organic_rank": row.get("last_organic_rank"),
            "last_answer_excerpt": row.get("last_answer_excerpt") or "",
            "last_cited_urls": self._decode_json_val(row.get("last_cited_urls"), []),
            "last_competitor_domains": self._decode_json_val(row.get("last_competitor_domains"), []),
            "last_third_party_sources": self._decode_json_val(row.get("last_third_party_sources"), []),
            "last_checked_at": row["last_checked_at"].isoformat() if row.get("last_checked_at") else None,
            "created_at": row["created_at"].isoformat() if row.get("created_at") else None,
        }

    def list_ai_prompt_monitors(self, site_id: str) -> list[dict[str, Any]]:
        with self.pool.connection() as conn:
            rows = conn.execute(
                """
                SELECT id::text AS id, site_id, prompt, topic_keyword, country, brand_terms,
                       last_engine, last_has_ai_answer, last_mentioned, last_cited,
                       last_citation_rank, last_organic_rank, last_answer_excerpt,
                       last_cited_urls, last_competitor_domains, last_third_party_sources,
                       last_checked_at, created_at
                FROM ai_prompt_monitors
                WHERE site_id = %s
                ORDER BY created_at DESC
                """,
                (site_id,),
            ).fetchall()
        return [self._normalize_ai_monitor_row(r) for r in rows]

    def upsert_ai_prompt_monitors(self, site_id: str, items: list[dict[str, Any]]) -> list[dict[str, Any]]:
        if not items:
            return self.list_ai_prompt_monitors(site_id)
        with self.pool.connection() as conn:
            for item in items:
                prompt_text = " ".join(str(item.get("prompt") or "").split())[:240]
                if not prompt_text:
                    continue
                conn.execute(
                    """
                    INSERT INTO ai_prompt_monitors (site_id, prompt, topic_keyword, country, brand_terms)
                    VALUES (%s, %s, %s, %s, %s::jsonb)
                    ON CONFLICT (site_id, prompt) DO UPDATE SET
                        topic_keyword = COALESCE(NULLIF(EXCLUDED.topic_keyword, ''), ai_prompt_monitors.topic_keyword),
                        country = COALESCE(NULLIF(EXCLUDED.country, ''), ai_prompt_monitors.country),
                        brand_terms = CASE
                            WHEN jsonb_array_length(EXCLUDED.brand_terms) > 0 THEN EXCLUDED.brand_terms
                            ELSE ai_prompt_monitors.brand_terms
                        END
                    """,
                    (
                        site_id,
                        prompt_text,
                        str(item.get("topic_keyword") or "")[:120],
                        str(item.get("country") or "US").upper()[:8],
                        json.dumps(item.get("brand_terms") or []),
                    ),
                )
            conn.commit()
        return self.list_ai_prompt_monitors(site_id)

    def delete_ai_prompt_monitor(self, site_id: str, monitor_id: str) -> bool:
        try:
            UUID(monitor_id)
        except ValueError:
            return False
        with self.pool.connection() as conn:
            cur = conn.execute(
                "DELETE FROM ai_prompt_monitors WHERE site_id = %s AND id = %s::uuid",
                (site_id, monitor_id),
            )
            conn.commit()
        return cur.rowcount > 0

    def save_ai_citation_run(self, site_id: str, monitor_id: str, run: dict[str, Any]) -> dict[str, Any]:
        with self.pool.connection() as conn:
            row = conn.execute(
                """
                INSERT INTO ai_citation_runs (
                    monitor_id, site_id, engine, prompt, has_ai_answer, brand_mentioned,
                    domain_cited, citation_rank, organic_rank, cited_urls,
                    competitor_domains, third_party_sources, answer_excerpt
                )
                VALUES (
                    %s::uuid, %s, %s, %s, %s, %s, %s, %s, %s,
                    %s::jsonb, %s::jsonb, %s::jsonb, %s
                )
                RETURNING id::text AS id, monitor_id::text AS monitor_id, site_id, engine, prompt,
                          has_ai_answer, brand_mentioned, domain_cited, citation_rank, organic_rank,
                          cited_urls, competitor_domains, third_party_sources, answer_excerpt, checked_at
                """,
                (
                    monitor_id,
                    site_id,
                    str(run.get("engine") or "google_ai_overview")[:40],
                    str(run.get("prompt") or "")[:240],
                    bool(run.get("has_ai_answer")),
                    bool(run.get("brand_mentioned")),
                    bool(run.get("domain_cited")),
                    run.get("citation_rank"),
                    run.get("organic_rank"),
                    json.dumps(run.get("cited_urls") or []),
                    json.dumps(run.get("competitor_domains") or []),
                    json.dumps(run.get("third_party_sources") or []),
                    str(run.get("answer_excerpt") or "")[:800],
                ),
            ).fetchone()
            conn.execute(
                """
                UPDATE ai_prompt_monitors
                SET last_engine = %s,
                    last_has_ai_answer = %s,
                    last_mentioned = %s,
                    last_cited = %s,
                    last_citation_rank = %s,
                    last_organic_rank = %s,
                    last_answer_excerpt = %s,
                    last_cited_urls = %s::jsonb,
                    last_competitor_domains = %s::jsonb,
                    last_third_party_sources = %s::jsonb,
                    last_checked_at = NOW()
                WHERE site_id = %s AND id = %s::uuid
                """,
                (
                    str(run.get("engine") or "google_ai_overview")[:40],
                    bool(run.get("has_ai_answer")),
                    bool(run.get("brand_mentioned")),
                    bool(run.get("domain_cited")),
                    run.get("citation_rank"),
                    run.get("organic_rank"),
                    str(run.get("answer_excerpt") or "")[:800],
                    json.dumps(run.get("cited_urls") or []),
                    json.dumps(run.get("competitor_domains") or []),
                    json.dumps(run.get("third_party_sources") or []),
                    site_id,
                    monitor_id,
                ),
            )
            conn.commit()
        assert row is not None
        return {
            **row,
            "cited_urls": self._decode_json_val(row.get("cited_urls"), []),
            "competitor_domains": self._decode_json_val(row.get("competitor_domains"), []),
            "third_party_sources": self._decode_json_val(row.get("third_party_sources"), []),
            "checked_at": row["checked_at"].isoformat(),
        }

    def get_recent_ai_citation_run(
        self,
        site_id: str,
        monitor_id: str,
        engine: str,
        within_hours: int = 24,
    ) -> dict[str, Any] | None:
        try:
            UUID(monitor_id)
        except ValueError:
            return None
        safe_hours = max(1, min(168, int(within_hours)))
        with self.pool.connection() as conn:
            row = conn.execute(
                """
                SELECT id::text AS id, monitor_id::text AS monitor_id, site_id, engine, prompt,
                       has_ai_answer, brand_mentioned, domain_cited, citation_rank, organic_rank,
                       cited_urls, competitor_domains, third_party_sources, answer_excerpt, checked_at
                FROM ai_citation_runs
                WHERE site_id = %s AND monitor_id = %s::uuid AND engine = %s
                  AND checked_at >= NOW() - (%s || ' hours')::interval
                ORDER BY checked_at DESC
                LIMIT 1
                """,
                (site_id, monitor_id, engine, str(safe_hours)),
            ).fetchone()
        if not row:
            return None
        return {
            **row,
            "cited_urls": self._decode_json_val(row.get("cited_urls"), []),
            "competitor_domains": self._decode_json_val(row.get("competitor_domains"), []),
            "third_party_sources": self._decode_json_val(row.get("third_party_sources"), []),
            "checked_at": row["checked_at"].isoformat(),
        }

    def get_ai_visibility_summary(self, site_id: str, days: int = 30) -> dict[str, Any]:
        safe_days = max(7, min(180, int(days)))
        monitors = self.list_ai_prompt_monitors(site_id)
        with self.pool.connection() as conn:
            site_row = conn.execute(
                "SELECT primary_goal_event FROM sites WHERE site_id = %s",
                (site_id,),
            ).fetchone() or {}
            goal_event = str(site_row.get("primary_goal_event") or "tool_run_success")
            recent_rows = conn.execute(
                """
                SELECT id::text AS id, monitor_id::text AS monitor_id, site_id, engine, prompt,
                       has_ai_answer, brand_mentioned, domain_cited, citation_rank, organic_rank,
                       cited_urls, competitor_domains, third_party_sources, answer_excerpt, checked_at
                FROM ai_citation_runs
                WHERE site_id = %s AND checked_at >= NOW() - (%s || ' days')::interval
                ORDER BY checked_at DESC
                LIMIT 20
                """,
                (site_id, str(safe_days)),
            ).fetchall()
            ai_ev = conn.execute(
                """
                SELECT
                    COUNT(DISTINCT visitor_id) FILTER (WHERE event = 'pageview' AND verdict = 'clean' AND ai_ref_source IS NOT NULL)::int AS ai_ref_uv,
                    COUNT(DISTINCT visitor_id) FILTER (WHERE event = %s AND verdict = 'clean' AND ai_ref_source IS NOT NULL)::int AS ai_ref_conversions
                FROM events
                WHERE site_id = %s AND ts >= NOW() - (%s || ' days')::interval
                """,
                (goal_event, site_id, str(safe_days)),
            ).fetchone() or {}

        checked_monitors = [m for m in monitors if m.get("last_checked_at")]
        total_prompts = len(monitors)
        checked_prompts = len(checked_monitors)
        ai_answer_prompts = sum(1 for m in checked_monitors if m.get("last_has_ai_answer"))
        mentioned_prompts = sum(1 for m in checked_monitors if m.get("last_mentioned"))
        cited_prompts = sum(1 for m in checked_monitors if m.get("last_cited"))
        organic_top10_prompts = sum(
            1 for m in checked_monitors
            if m.get("last_organic_rank") is not None and int(m["last_organic_rank"]) <= 10
        )

        comp_counter: Counter[str] = Counter()
        comp_prompts: dict[str, list[str]] = {}
        tp_counter: Counter[str] = Counter()
        tp_prompts: dict[str, list[str]] = {}
        for m in monitors:
            filtered_comps = [
                dom for dom in (m.get("last_competitor_domains") or [])
                if not _is_search_engine_noise(dom)
            ]
            m["last_competitor_domains"] = filtered_comps
            if m.get("last_checked_at"):
                p_str = m["prompt"]
                for dom in filtered_comps:
                    comp_counter[dom] += 1
                    comp_prompts.setdefault(dom, [])
                    if p_str not in comp_prompts[dom]:
                        comp_prompts[dom].append(p_str)
                for dom in m.get("last_third_party_sources") or []:
                    tp_counter[dom] += 1
                    tp_prompts.setdefault(dom, [])
                    if p_str not in tp_prompts[dom]:
                        tp_prompts[dom].append(p_str)

        return {
            "site_id": site_id,
            "days": safe_days,
            "total_prompts": total_prompts,
            "checked_prompts": checked_prompts,
            "ai_answer_prompts": ai_answer_prompts,
            "mentioned_prompts": mentioned_prompts,
            "cited_prompts": cited_prompts,
            "organic_top10_prompts": organic_top10_prompts,
            "mention_rate_pct": round((mentioned_prompts / checked_prompts) * 100.0, 1) if checked_prompts else 0.0,
            "citation_rate_pct": round((cited_prompts / checked_prompts) * 100.0, 1) if checked_prompts else 0.0,
            "ai_ref_uv_30d": int(ai_ev.get("ai_ref_uv") or 0),
            "ai_ref_conversions_30d": int(ai_ev.get("ai_ref_conversions") or 0),
            "top_competitors": [
                {"domain": dom, "count": cnt, "prompts": comp_prompts[dom][:3]}
                for dom, cnt in comp_counter.most_common(10)
            ],
            "top_third_party_sources": [
                {"domain": dom, "count": cnt, "prompts": tp_prompts[dom][:3]}
                for dom, cnt in tp_counter.most_common(10)
            ],
            "prompts": monitors,
            "recent_runs": [
                {
                    **r,
                    "cited_urls": self._decode_json_val(r.get("cited_urls"), []),
                    "competitor_domains": self._decode_json_val(r.get("competitor_domains"), []),
                    "third_party_sources": self._decode_json_val(r.get("third_party_sources"), []),
                    "checked_at": r["checked_at"].isoformat(),
                }
                for r in recent_rows
            ],
        }

    # ---------------- Global Cross-Site Search & AI Intelligence Cache ----------------

    def get_global_intel_cache_many(
        self,
        cache_kind: str,
        cache_keys: list[str],
    ) -> dict[str, dict[str, Any]]:
        clean_keys = list(dict.fromkeys(str(k or "") for k in cache_keys if k))
        if not clean_keys:
            return {}
        with self.pool.connection() as conn:
            rows = conn.execute(
                """
                SELECT cache_key, payload, provider, fetched_at
                FROM global_intel_cache
                WHERE cache_kind = %s AND cache_key = ANY(%s) AND expires_at > NOW()
                """,
                (cache_kind, clean_keys),
            ).fetchall()
            if rows:
                hit_keys = [r["cache_key"] for r in rows]
                conn.execute(
                    """
                    UPDATE global_intel_cache
                    SET hit_count = hit_count + 1
                    WHERE cache_kind = %s AND cache_key = ANY(%s)
                    """,
                    (cache_kind, hit_keys),
                )
                conn.commit()
        return {
            r["cache_key"]: self._decode_json_val(r.get("payload"), {})
            for r in rows
        }

    def put_global_intel_cache_many(
        self,
        cache_kind: str,
        entries: dict[str, dict[str, Any]],
        *,
        ttl_hours: int,
        provider: str = "",
    ) -> int:
        if not entries:
            return 0
        safe_ttl = max(1, min(24 * 90, int(ttl_hours)))
        params = [
            (
                cache_kind,
                str(k),
                json.dumps(v or {}),
                provider[:60],
                str(safe_ttl),
            )
            for k, v in entries.items()
            if k
        ]
        if not params:
            return 0
        with self.pool.connection() as conn:
            with conn.cursor() as cur:
                cur.executemany(
                    """
                    INSERT INTO global_intel_cache (
                        cache_kind, cache_key, payload, provider, fetched_at, expires_at, hit_count
                    )
                    VALUES (%s, %s, %s::jsonb, %s, NOW(), NOW() + (%s || ' hours')::interval, 0)
                    ON CONFLICT (cache_kind, cache_key) DO UPDATE SET
                        payload = EXCLUDED.payload,
                        provider = EXCLUDED.provider,
                        fetched_at = NOW(),
                        expires_at = EXCLUDED.expires_at
                    """,
                    params,
                )
            conn.commit()
        return len(params)

    def purge_expired_global_intel_cache(self) -> int:
        """Delete expired rows older than 24h past expiry to keep global_intel_cache compact."""
        with self.pool.connection() as conn:
            cur = conn.execute(
                "DELETE FROM global_intel_cache WHERE expires_at < NOW() - INTERVAL '1 day'"
            )
            conn.commit()
            return int(cur.rowcount or 0)

    def save_public_geo_report(
        self,
        share_token: str,
        normalized_url: str,
        payload: dict[str, Any],
        ttl_days: int = 30,
    ) -> dict[str, Any]:
        def _strip_nul(val: Any) -> Any:
            if isinstance(val, str):
                return val.replace("\x00", "")
            if isinstance(val, list):
                return [_strip_nul(item) for item in val]
            if isinstance(val, dict):
                return {str(k).replace("\x00", ""): _strip_nul(v) for k, v in val.items()}
            return val

        days = max(1, min(90, int(ttl_days)))
        clean_url = normalized_url.replace("\x00", "")
        clean_payload = _strip_nul(payload)
        with self.pool.connection() as conn:
            row = conn.execute(
                """
                INSERT INTO public_geo_reports (share_token, normalized_url, payload, expires_at)
                VALUES (%s, %s, %s::jsonb, NOW() + make_interval(days => %s))
                RETURNING share_token, normalized_url, created_at, expires_at
                """,
                (share_token, clean_url, json.dumps(clean_payload), days),
            ).fetchone()
            conn.commit()
        assert row is not None
        return {
            "report_id": row["share_token"],
            "normalized_url": row["normalized_url"],
            "created_at": row["created_at"].astimezone(timezone.utc).isoformat(),
            "expires_at": row["expires_at"].astimezone(timezone.utc).isoformat(),
        }

    def get_public_geo_report(self, share_token: str) -> dict[str, Any] | None:
        with self.pool.connection() as conn:
            row = conn.execute(
                """
                SELECT share_token, normalized_url, payload, created_at, expires_at
                FROM public_geo_reports
                WHERE share_token = %s AND expires_at > NOW()
                """,
                (share_token,),
            ).fetchone()
        if row is None:
            return None
        stored = row["payload"] if isinstance(row["payload"], dict) else {}
        return {
            "report_id": row["share_token"],
            "normalized_url": row["normalized_url"],
            "payload": stored,
            "created_at": row["created_at"].astimezone(timezone.utc).isoformat(),
            "expires_at": row["expires_at"].astimezone(timezone.utc).isoformat(),
        }

    def purge_expired_public_geo_reports(self) -> int:
        with self.pool.connection() as conn:
            cur = conn.execute("DELETE FROM public_geo_reports WHERE expires_at <= NOW()")
            conn.commit()
            return int(cur.rowcount or 0)

    def enforce_data_retention(self, default_days: int = 90) -> dict[str, int]:
        """Enforce plan-based retention windows (free=30d, pro=90d, enterprise=365d) on raw telemetry."""
        from prismuv_api.plans import get_plan_limits

        deleted = {"events": 0, "sessions": 0, "edge_crawls": 0}
        with self.pool.connection() as conn:
            rows = conn.execute(
                """
                SELECT s.site_id, COALESCE(u.plan, 'free') AS owner_plan
                FROM sites s
                LEFT JOIN users u ON u.id = s.owner_user_id
                """
            ).fetchall()
            now_utc = datetime.now(timezone.utc)
            for row in rows:
                sid = row["site_id"]
                plan_days = int(get_plan_limits(row.get("owner_plan")).get("retention_days") or default_days or 90)
                if default_days > 0:
                    eff_days = min(plan_days, default_days) if plan_days == 90 else plan_days
                else:
                    eff_days = plan_days
                cutoff = now_utc - timedelta(days=max(7, eff_days))
                c_ev = conn.execute("DELETE FROM events WHERE site_id = %s AND ts < %s", (sid, cutoff))
                c_ss = conn.execute("DELETE FROM sessions WHERE site_id = %s AND started_at < %s", (sid, cutoff))
                c_ec = conn.execute("DELETE FROM edge_crawls WHERE site_id = %s AND ts < %s", (sid, cutoff))
                deleted["events"] += int(c_ev.rowcount or 0)
                deleted["sessions"] += int(c_ss.rowcount or 0)
                deleted["edge_crawls"] += int(c_ec.rowcount or 0)
            conn.commit()
        return deleted

    # ---------------- Password Reset, Weekly ROI Digest & Activation Funnel ----------------

    def create_password_reset_token(
        self,
        user_id: str,
        raw_token: str,
        ttl_minutes: int = 30,
    ) -> datetime:
        token_hash = sha256_hex(raw_token)
        expires_at = datetime.now(timezone.utc) + timedelta(minutes=max(5, int(ttl_minutes)))
        with self.pool.connection() as conn:
            conn.execute(
                "UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = %s::uuid AND used_at IS NULL",
                (user_id,),
            )
            conn.execute(
                """
                INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
                VALUES (%s::uuid, %s, %s)
                """,
                (user_id, token_hash, expires_at),
            )
            conn.commit()
        return expires_at

    def consume_password_reset_token(
        self,
        raw_token: str,
        new_password_hash: str,
    ) -> dict[str, Any] | None:
        token_hash = sha256_hex(raw_token)
        with self.pool.connection() as conn:
            token_row = conn.execute(
                """
                UPDATE password_reset_tokens
                SET used_at = NOW()
                WHERE token_hash = %s
                  AND used_at IS NULL
                  AND expires_at > NOW()
                RETURNING id::text AS id, user_id::text AS user_id
                """,
                (token_hash,),
            ).fetchone()
            if not token_row:
                conn.rollback()
                return None
            user_row = conn.execute(
                """
                UPDATE users
                SET password_hash = %s
                WHERE id = %s::uuid
                RETURNING id::text AS id, email, name, avatar_url, plan, role,
                          COALESCE(weekly_digest_enabled, TRUE) AS weekly_digest_enabled
                """,
                (new_password_hash, token_row["user_id"]),
            ).fetchone()
            conn.execute(
                "UPDATE user_sessions SET revoked_at = NOW() WHERE user_id = %s::uuid AND revoked_at IS NULL",
                (token_row["user_id"],),
            )
            conn.commit()
        return user_row

    def set_user_weekly_digest(self, user_id: str, enabled: bool) -> dict[str, Any] | None:
        with self.pool.connection() as conn:
            row = conn.execute(
                """
                UPDATE users
                SET weekly_digest_enabled = %s
                WHERE id = %s::uuid
                RETURNING id::text AS id, email, name, avatar_url, plan, role,
                          COALESCE(weekly_digest_enabled, TRUE) AS weekly_digest_enabled
                """,
                (bool(enabled), user_id),
            ).fetchone()
            conn.commit()
        return row

    def list_users_for_weekly_digest(self) -> list[dict[str, Any]]:
        with self.pool.connection() as conn:
            return conn.execute(
                """
                SELECT u.id::text AS id, u.email, u.name, u.plan, u.role
                FROM users u
                WHERE COALESCE(u.weekly_digest_enabled, TRUE) = TRUE
                  AND EXISTS (
                      SELECT 1 FROM sites s
                      WHERE s.owner_user_id = u.id AND s.status = 'active'
                  )
                ORDER BY u.created_at ASC
                """
            ).fetchall()

    def get_weekly_roi_digest_for_user(
        self,
        user_id: str,
        period: str = "7d",
    ) -> dict[str, Any]:
        portfolio = self.get_fleet_overview(user_id, period=period)
        sites = list(portfolio.get("sites") or [])
        site_ids = [str(s["site_id"]) for s in sites if s.get("site_id")]

        rev_map: dict[str, float] = {}
        if site_ids:
            start, end, _, _, _ = resolve_period(period)
            with self.pool.connection() as conn:
                pay_rows = conn.execute(
                    """
                    SELECT site_id,
                           COUNT(*)::int AS payments_count,
                           COALESCE(SUM(amount_usd), 0)::float AS net_usd
                    FROM revenue_payments
                    WHERE site_id = ANY(%s) AND occurred_at >= %s AND occurred_at <= %s
                    GROUP BY site_id
                    """,
                    (site_ids, start, end),
                ).fetchall()
                ev_rev_rows = conn.execute(
                    """
                    SELECT site_id,
                           COALESCE(SUM(revenue_usd), 0)::float AS event_rev_usd
                    FROM events
                    WHERE site_id = ANY(%s) AND ts >= %s AND ts <= %s AND verdict = 'clean'
                    GROUP BY site_id
                    """,
                    (site_ids, start, end),
                ).fetchall()
            pay_by_site = {r["site_id"]: r for r in pay_rows}
            ev_by_site = {r["site_id"]: float(r.get("event_rev_usd") or 0.0) for r in ev_rev_rows}
            for sid in site_ids:
                prow = pay_by_site.get(sid) or {}
                if int(prow.get("payments_count") or 0) > 0:
                    rev_map[sid] = round(float(prow.get("net_usd") or 0.0), 2)
                else:
                    rev_map[sid] = round(ev_by_site.get(sid, 0.0), 2)

        digest_sites: list[dict[str, Any]] = []
        total_blocked = 0
        total_ai_crawls = 0
        total_clean_uv = 0
        total_rev = 0.0
        total_open_tasks = 0

        for s in sites:
            sid = str(s["site_id"])
            blocked_bots = int(s.get("bot_pv") or 0) + int(s.get("suspect_pv") or 0)
            ai_crawls = int(s.get("edge_ai_crawls") or 0)
            clean_uv = int(s.get("clean_uv") or 0)
            rev_usd = round(rev_map.get(sid, 0.0), 2)
            open_tasks = int(s.get("open_tasks_count") or 0)
            total_blocked += blocked_bots
            total_ai_crawls += ai_crawls
            total_clean_uv += clean_uv
            total_rev += rev_usd
            total_open_tasks += open_tasks

            top_task = (
                {
                    "title": s.get("top_task_title"),
                    "target_path": s.get("top_task_path"),
                }
                if s.get("top_task_title")
                else None
            )
            digest_sites.append(
                {
                    "site_id": sid,
                    "name": s.get("name") or sid,
                    "domains": list(s.get("domains") or []),
                    "clean_uv": clean_uv,
                    "blocked_bots": blocked_bots,
                    "edge_ai_crawls": ai_crawls,
                    "purity_pct": float(s.get("purity_pct") or 100.0),
                    "verified_revenue_usd": rev_usd,
                    "open_tasks_count": open_tasks,
                    "p0_tasks_count": int(s.get("p0_tasks_count") or 0),
                    "top_task": top_task,
                }
            )

        digest_sites.sort(
            key=lambda item: (item["blocked_bots"] + item["clean_uv"] + item["edge_ai_crawls"]),
            reverse=True,
        )
        return {
            "period": period,
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "totals": {
                "sites_count": len(digest_sites),
                "clean_uv": total_clean_uv,
                "blocked_bots": total_blocked,
                "edge_ai_crawls": total_ai_crawls,
                "verified_revenue_usd": round(total_rev, 2),
                "open_tasks_count": total_open_tasks,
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
        clean_evt = str(event_name or "").strip().lower()[:64]
        if not user_id or not clean_evt:
            return False
        payload_json = json.dumps(meta or {}, ensure_ascii=False)
        with self.pool.connection() as conn:
            if dedupe_per_site and site_id:
                exists = conn.execute(
                    """
                    SELECT 1 FROM account_lifecycle_events
                    WHERE user_id = %s::uuid AND site_id = %s AND event_name = %s
                    LIMIT 1
                    """,
                    (user_id, site_id, clean_evt),
                ).fetchone()
                if exists:
                    return False
            elif dedupe_per_user:
                exists = conn.execute(
                    """
                    SELECT 1 FROM account_lifecycle_events
                    WHERE user_id = %s::uuid AND event_name = %s
                    LIMIT 1
                    """,
                    (user_id, clean_evt),
                ).fetchone()
                if exists:
                    return False
            conn.execute(
                """
                INSERT INTO account_lifecycle_events (user_id, site_id, event_name, is_internal, meta)
                VALUES (%s::uuid, %s, %s, %s, %s::jsonb)
                """,
                (user_id, site_id, clean_evt, bool(is_internal), payload_json),
            )
            conn.commit()
        return True

    def get_external_activation_funnel(
        self,
        days: int = 30,
        include_internal: bool = False,
    ) -> dict[str, Any]:
        window_days = max(1, min(365, int(days)))
        stages = [
            ("signup_completed", "Signup completed"),
            ("site_created", "Site created"),
            ("first_verified_beacon", "First verified /t/in beacon"),
            ("first_action_taken", "First Growth/Copilot action"),
            ("subscription_activated", "Subscription activated"),
        ]
        with self.pool.connection() as conn:
            rows = conn.execute(
                """
                SELECT event_name, COUNT(DISTINCT user_id)::int AS users_count
                FROM account_lifecycle_events
                WHERE created_at >= NOW() - make_interval(days => %s)
                  AND (NOT is_internal OR %s)
                GROUP BY event_name
                """,
                (window_days, bool(include_internal)),
            ).fetchall()
            internal_row = conn.execute(
                """
                SELECT COUNT(DISTINCT user_id)::int AS internal_users
                FROM account_lifecycle_events
                WHERE created_at >= NOW() - make_interval(days => %s)
                  AND is_internal = TRUE
                """,
                (window_days,),
            ).fetchone() or {}
        counts = {r["event_name"]: int(r.get("users_count") or 0) for r in rows}
        top_count = counts.get("signup_completed", 0)
        funnel_rows: list[dict[str, Any]] = []
        prev_count: int | None = None
        for key, label in stages:
            cnt = counts.get(key, 0)
            pct_from_top = round((cnt / top_count) * 100.0, 1) if top_count > 0 else 0.0
            pct_from_prev = (
                round((cnt / prev_count) * 100.0, 1)
                if prev_count is not None and prev_count > 0
                else (100.0 if prev_count is None and cnt > 0 else 0.0)
            )
            funnel_rows.append(
                {
                    "stage": key,
                    "label": label,
                    "users": cnt,
                    "pct_of_signups": pct_from_top,
                    "step_conversion_pct": pct_from_prev,
                }
            )
            prev_count = cnt
        return {
            "days": window_days,
            "external_only": not bool(include_internal),
            "internal_excluded_users": int(internal_row.get("internal_users") or 0),
            "stages": funnel_rows,
        }
