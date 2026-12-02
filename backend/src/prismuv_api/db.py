from __future__ import annotations

import hashlib
import json
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any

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


def resolve_period(period: str, interval: str | None = None) -> tuple[datetime, datetime, datetime, datetime, str]:
    key = period if period in _ALLOWED_PERIODS else "7d"
    delta, default_interval = _ALLOWED_PERIODS[key]
    now = datetime.now(timezone.utc)
    if key == "today":
        start = now.replace(hour=0, minute=0, second=0, microsecond=0)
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
                SELECT id::text AS id, email, name, avatar_url, google_sub, password_hash, plan, role, created_at, last_login_at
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
                RETURNING id::text AS id, email, name, avatar_url, plan, role, created_at
                """,
                (clean_email, name or clean_email.split("@")[0], avatar_url, google_sub, role),
            ).fetchone()
            conn.commit()
        assert row is not None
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
                SELECT u.id::text AS id, u.email, u.name, u.avatar_url, u.plan, u.role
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
                       group_tag, adguard_mode, adguard_config, adclient,
                       public_share_slug, public_share_enabled, primary_goal_event,
                       autosite_sync_enabled, status, created_at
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
                       group_tag, adguard_mode, adguard_config, adclient,
                       public_share_slug, public_share_enabled, primary_goal_event,
                       autosite_sync_enabled, status, created_at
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
                       public_share_slug, public_share_enabled, primary_goal_event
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
    ) -> dict[str, Any]:
        with self.pool.connection() as conn:
            row = conn.execute(
                """
                INSERT INTO sites (
                    site_id, owner_user_id, name, domains, timezone, group_tag,
                    adguard_mode, adclient, primary_goal_event,
                    public_share_slug, public_share_enabled, autosite_sync_enabled
                )
                VALUES (%s, %s::uuid, %s, %s::jsonb, %s, %s, %s, %s, %s, %s, %s, %s)
                RETURNING site_id, owner_user_id::text AS owner_user_id, name, domains, timezone,
                          group_tag, adguard_mode, adguard_config, adclient,
                          public_share_slug, public_share_enabled, primary_goal_event,
                          autosite_sync_enabled, status, created_at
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
            "adclient",
            "public_share_slug",
            "public_share_enabled",
            "primary_goal_event",
            "autosite_sync_enabled",
            "status",
        }
        sets: list[str] = []
        vals: list[Any] = []
        for k, v in patch.items():
            if k not in allowed:
                continue
            if k in {"domains", "adguard_config"}:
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
                          group_tag, adguard_mode, adguard_config, adclient,
                          public_share_slug, public_share_enabled, primary_goal_event,
                          autosite_sync_enabled, status, created_at
                """,
                tuple(vals),
            ).fetchone()
            conn.commit()
        return row

    def delete_site(self, site_id: str) -> bool:
        with self.pool.connection() as conn:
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
    ) -> None:
        with self.pool.connection() as conn:
            conn.execute(
                """
                INSERT INTO sites (
                    site_id, owner_user_id, name, domains, timezone, group_tag,
                    adguard_mode, primary_goal_event, public_share_slug,
                    public_share_enabled, autosite_sync_enabled
                )
                VALUES (%s, %s::uuid, %s, %s::jsonb, 'UTC', 'Tools Matrix', 'shadow', 'tool_run_success', %s, TRUE, TRUE)
                ON CONFLICT (site_id) DO NOTHING
                """,
                (site_id, owner_user_id, name, json.dumps(domains), public_share_slug),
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
    ) -> None:
        normalized_msg = message.strip()[:280]
        fp = hashlib.sha256(f"{normalized_msg}|{filename or ''}|{path}".encode("utf-8")).hexdigest()[:24]
        with self.pool.connection() as conn:
            conn.execute(
                """
                INSERT INTO js_errors (
                    site_id, fingerprint, release_tag, path, message, filename, lineno, colno, stack, browser, os
                )
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                ON CONFLICT (site_id, fingerprint, release_tag) DO UPDATE SET
                    occurrences = js_errors.occurrences + 1,
                    last_seen_at = NOW(),
                    path = EXCLUDED.path
                """,
                (site_id, fp, release_tag or "unknown", path, normalized_msg, filename, lineno, colno, stack, browser, os_name),
            )
            conn.commit()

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

    def get_fleet_overview(self, user_id: str, period: str = "7d") -> dict[str, Any]:
        start, end, _, _, _ = resolve_period(period)
        sites = self.list_sites_for_user(user_id)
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
                       COUNT(*)::int AS conversions
                FROM events e
                JOIN sites s ON s.site_id = e.site_id
                WHERE e.site_id = ANY(%s) AND e.ts >= %s AND e.ts <= %s
                  AND e.verdict = 'clean' AND e.event = s.primary_goal_event
                GROUP BY e.site_id
                """,
                (site_ids, start, end),
            ).fetchall()
            goal_map = {r["site_id"]: int(r["conversions"]) for r in goal_rows}

            crawl_rows = conn.execute(
                """
                SELECT site_id, COUNT(*)::int AS crawls
                FROM edge_crawls
                WHERE site_id = ANY(%s) AND ts >= %s AND ts <= %s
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

        for s in sites:
            sid = s["site_id"]
            ev = ev_map.get(sid) or {}
            raw_pv = int(ev.get("raw_pv") or 0)
            clean_pv = int(ev.get("clean_pv") or 0)
            clean_uv = int(ev.get("clean_uv") or 0)
            purity = round((clean_pv / raw_pv) * 100.0, 1) if raw_pv > 0 else 100.0
            convs = goal_map.get(sid, 0)
            conv_rate = round((convs / clean_uv) * 100.0, 1) if clean_uv > 0 else 0.0
            crawls = crawl_map.get(sid, 0)
            open_errs = err_map.get(sid, 0)
            internal_pv = int(ev.get("internal_ref_pv") or 0)
            ext_share = round(((clean_pv - internal_pv) / clean_pv) * 100.0, 1) if clean_pv > 0 else 100.0
            site_spark = [spark_by_site.get(sid, {}).get(d, 0) for d in spark_days]

            total_clean_uv += clean_uv
            total_raw_pv += raw_pv
            total_clean_pv += clean_pv
            total_crawls += crawls
            total_errors += open_errs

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
                    "purity_pct": purity,
                    "conversion_rate": conv_rate,
                    "conversions": convs,
                    "edge_ai_crawls": crawls,
                    "open_js_errors": open_errs,
                    "external_share_pct": ext_share,
                    "sparkline": site_spark,
                    "last_event_at": ev["last_event_at"].isoformat() if ev.get("last_event_at") else None,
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
            },
            "sites": out_sites,
        }

    def get_site_overview(self, site_id: str, period: str = "7d") -> dict[str, Any]:
        site = self.get_site(site_id)
        if not site:
            raise ValueError(f"Unknown site_id: {site_id}")
        start, end, prev_start, prev_end, _ = resolve_period(period)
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
                    COALESCE(SUM(revenue_usd) FILTER (WHERE verdict = 'clean'), 0)::float AS revenue_usd,
                    COUNT(DISTINCT visitor_id) FILTER (WHERE event = 'pageview' AND verdict = 'clean' AND ai_ref_source IS NOT NULL)::int AS ai_ref_visits
                FROM events
                WHERE site_id = %s AND ts >= %s AND ts <= %s
                """,
                (goal_event, site_id, start, end),
            ).fetchone() or {}

            prev_ev = conn.execute(
                """
                SELECT
                    COUNT(*) FILTER (WHERE event = 'pageview')::int AS raw_pv,
                    COUNT(*) FILTER (WHERE event = 'pageview' AND verdict = 'clean')::int AS clean_pv,
                    COUNT(DISTINCT visitor_id) FILTER (WHERE event = 'pageview' AND verdict = 'clean')::int AS clean_uv
                FROM events
                WHERE site_id = %s AND ts >= %s AND ts < %s
                """,
                (site_id, prev_start, prev_end),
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

            crawls_row = conn.execute(
                """
                SELECT COUNT(*)::int AS edge_ai_crawls
                FROM edge_crawls
                WHERE site_id = %s AND ts >= %s AND ts <= %s
                """,
                (site_id, start, end),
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
        conv_rate = round((convs / clean_uv) * 100.0, 1) if clean_uv > 0 else 0.0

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
            "avg_duration_ms": int(sess.get("avg_duration_ms") or 0),
            "goal_conversions": convs,
            "conversion_rate": conv_rate,
            "revenue_usd": round(float(cur_ev.get("revenue_usd") or 0.0), 2),
            "edge_ai_crawls": int(crawls_row.get("edge_ai_crawls") or 0),
            "ai_ref_visits": int(cur_ev.get("ai_ref_visits") or 0),
            "open_js_errors": int(err_row.get("open_js_errors") or 0),
            "delta_clean_uv_pct": delta_uv_pct,
            "delta_purity_pts": delta_purity_pts,
        }

    def get_site_timeseries(self, site_id: str, period: str = "7d", interval: str | None = None) -> dict[str, Any]:
        start, end, _, _, eff_interval = resolve_period(period, interval)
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
        start, end, _, _, _ = resolve_period(period)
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
                           COUNT(*) FILTER (WHERE event = %s AND verdict = 'clean')::int AS goal_conversions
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
                (goal_event, site_id, start, end, limit, site_id),
            ).fetchall()

        out: list[dict[str, Any]] = []
        for r in rows:
            c_uv = int(r["clean_uv"] or 0)
            convs = int(r["goal_conversions"] or 0)
            out.append(
                {
                    "path": r["path"],
                    "raw_pv": int(r["raw_pv"] or 0),
                    "clean_pv": int(r["clean_pv"] or 0),
                    "clean_uv": c_uv,
                    "avg_duration_ms": int(r["avg_duration_ms"] or 0),
                    "avg_scroll": int(r["avg_scroll"] or 0),
                    "goal_conversions": convs,
                    "conversion_rate": round((convs / c_uv) * 100.0, 1) if c_uv > 0 else 0.0,
                    "open_js_errors": int(r["open_js_errors"] or 0),
                }
            )
        return out

    def get_site_breakdown(self, site_id: str, period: str = "7d", dim: str = "source", limit: int = 20) -> list[dict[str, Any]]:
        site = self.get_site(site_id)
        if not site:
            return []
        goal_event = site["primary_goal_event"]
        start, end, _, _, _ = resolve_period(period)

        dim_expr_map = {
            "source": "COALESCE(NULLIF(ref_domain, ''), NULLIF(utm_source, ''), '(direct)')",
            "channel": "COALESCE(NULLIF(channel_group, ''), 'Direct')",
            "ai_ref": "COALESCE(NULLIF(ai_ref_source, ''), 'none')",
            "country": "COALESCE(NULLIF(country, ''), 'XX')",
            "device": "COALESCE(NULLIF(device_type, ''), 'desktop')",
            "browser": "COALESCE(NULLIF(browser, ''), 'Unknown')",
            "os": "COALESCE(NULLIF(os, ''), 'Unknown')",
            "utm_campaign": "COALESCE(NULLIF(utm_campaign, ''), '(none)')",
            "goal": "event",
        }
        expr = dim_expr_map.get(dim, dim_expr_map["source"])

        with self.pool.connection() as conn:
            if dim == "goal":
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
                    WITH conv_vids AS (
                        SELECT DISTINCT visitor_id
                        FROM events
                        WHERE site_id = %s AND ts >= %s AND ts <= %s
                          AND event = %s AND verdict = 'clean'
                    )
                    SELECT e.ai_ref_source AS key,
                           COUNT(DISTINCT e.visitor_id) FILTER (WHERE e.event = 'pageview' AND e.verdict = 'clean')::int AS clean_uv,
                           COUNT(*) FILTER (WHERE e.event = 'pageview')::int AS raw_pv,
                           COUNT(*) FILTER (WHERE e.event = 'pageview' AND e.verdict = 'clean')::int AS clean_pv,
                           COUNT(DISTINCT cv.visitor_id) FILTER (WHERE e.event = 'pageview' AND e.verdict = 'clean')::int AS conversions,
                           COALESCE(SUM(e.revenue_usd) FILTER (WHERE e.verdict = 'clean'), 0)::float AS revenue_usd
                    FROM events e
                    LEFT JOIN conv_vids cv ON cv.visitor_id = e.visitor_id
                    WHERE e.site_id = %s AND e.ts >= %s AND e.ts <= %s AND e.ai_ref_source IS NOT NULL
                    GROUP BY e.ai_ref_source
                    ORDER BY clean_uv DESC
                    LIMIT %s
                    """,
                    (site_id, start, end, goal_event, site_id, start, end, limit),
                ).fetchall()
            else:
                rows = conn.execute(
                    f"""
                    WITH conv_vids AS (
                        SELECT DISTINCT visitor_id
                        FROM events
                        WHERE site_id = %s AND ts >= %s AND ts <= %s
                          AND event = %s AND verdict = 'clean'
                    )
                    SELECT {expr} AS key,
                           COUNT(DISTINCT e.visitor_id) FILTER (WHERE e.event = 'pageview' AND e.verdict = 'clean')::int AS clean_uv,
                           COUNT(*) FILTER (WHERE e.event = 'pageview')::int AS raw_pv,
                           COUNT(*) FILTER (WHERE e.event = 'pageview' AND e.verdict = 'clean')::int AS clean_pv,
                           COUNT(DISTINCT cv.visitor_id) FILTER (WHERE e.event = 'pageview' AND e.verdict = 'clean')::int AS conversions,
                           COALESCE(SUM(e.revenue_usd) FILTER (WHERE e.verdict = 'clean'), 0)::float AS revenue_usd
                    FROM events e
                    LEFT JOIN conv_vids cv ON cv.visitor_id = e.visitor_id
                    WHERE e.site_id = %s AND e.ts >= %s AND e.ts <= %s
                    GROUP BY 1
                    ORDER BY clean_uv DESC, raw_pv DESC
                    LIMIT %s
                    """,
                    (site_id, start, end, goal_event, site_id, start, end, limit),
                ).fetchall()

        return [
            {
                "key": r["key"],
                "clean_uv": int(r["clean_uv"] or 0),
                "raw_pv": int(r["raw_pv"] or 0),
                "clean_pv": int(r["clean_pv"] or 0),
                "conversions": int(r["conversions"] or 0),
                "conversion_rate": round((int(r["conversions"] or 0) / int(r["clean_uv"] or 1)) * 100.0, 1)
                if int(r["clean_uv"] or 0) > 0
                else 0.0,
                "revenue_usd": round(float(r["revenue_usd"] or 0.0), 2),
            }
            for r in rows
        ]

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
        return {
            "site_id": site_id,
            "period": period,
            "edge_crawlers": [
                {
                    "crawler": r["crawler_name"],
                    "category": r["crawler_category"],
                    "hits": int(r["hits"]),
                    "unique_paths": int(r["unique_paths"]),
                    "last_seen_at": r["last_seen_at"].isoformat(),
                }
                for r in crawlers
            ],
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
                       percentile_cont(0.75) WITHIN GROUP (ORDER BY lcp_ms) FILTER (WHERE lcp_ms IS NOT NULL)::int AS lcp_p75,
                       percentile_cont(0.75) WITHIN GROUP (ORDER BY inp_ms) FILTER (WHERE inp_ms IS NOT NULL)::int AS inp_p75,
                       percentile_cont(0.75) WITHIN GROUP (ORDER BY cls_score) FILTER (WHERE cls_score IS NOT NULL)::float AS cls_p75
                FROM events
                WHERE site_id = %s AND event = 'page_leave' AND verdict = 'clean' AND ts >= %s AND ts <= %s
                GROUP BY 1
                ORDER BY samples DESC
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
                    WHERE ts >= %s::timestamptz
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

    def get_autosite_sync_rows(self, metric_date: date | None = None) -> list[dict[str, Any]]:
        target_day = metric_date or datetime.now(timezone.utc).date()
        with self.pool.connection() as conn:
            rows = conn.execute(
                """
                SELECT s.site_id, s.domains, s.primary_goal_event,
                       e.path,
                       COUNT(DISTINCT e.visitor_id) FILTER (WHERE e.event = 'pageview' AND e.verdict = 'clean')::int AS real_uv,
                       COUNT(*) FILTER (WHERE e.event = s.primary_goal_event AND e.verdict = 'clean')::int AS tool_runs,
                       COUNT(*) FILTER (WHERE e.event IN ('tool_download_clicked', 'pro_cta_clicked') AND e.verdict = 'clean')::int AS cta_clicks
                FROM sites s
                JOIN events e ON e.site_id = s.site_id
                WHERE s.autosite_sync_enabled = TRUE
                  AND s.status = 'active'
                  AND e.ts >= %s::timestamptz
                  AND e.ts < (%s::date + INTERVAL '1 day')::timestamptz
                GROUP BY s.site_id, s.domains, s.primary_goal_event, e.path
                """,
                (target_day, target_day),
            ).fetchall()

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
        for r in rows:
            domains = r["domains"] or []
            primary_dom = domains[0] if domains else r["site_id"]
            page_url = f"https://{primary_dom}{r['path']}"
            slug = r["path"].split("/tools/")[-1].split("/")[0] if "/tools/" in r["path"] else None
            out.append(
                {
                    "metric_date": target_day.isoformat(),
                    "site_id": r["site_id"],
                    "slug": slug,
                    "page_url": page_url,
                    "real_uv": int(r["real_uv"] or 0),
                    "tool_runs": int(r["tool_runs"] or 0),
                    "cta_clicks": int(r["cta_clicks"] or 0),
                    "js_errors": err_map.get((r["site_id"], r["path"]), 0),
                }
            )
        return out
