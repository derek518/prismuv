"""Calendar-window regression using synthetic rows, never a production connection."""

import os
from contextlib import nullcontext
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

import psycopg
import pytest
from psycopg.rows import dict_row

from prismuv_api.db import PrismRepository


def test_telemetry_window_deduplication_and_sources() -> None:
    dsn = os.environ.get("PRISMUV_TEST_POSTGRES_DSN")
    if not dsn:
        pytest.skip("Set PRISMUV_TEST_POSTGRES_DSN to run the PostgreSQL fixture")
    with psycopg.connect(dsn, row_factory=dict_row) as conn:
        conn.execute("SET LOCAL TIME ZONE 'Pacific/Honolulu'")
        conn.execute("""
            CREATE TEMP TABLE sites(site_id text, primary_goal_event text);
            CREATE TEMP TABLE events(site_id text, path text, ts timestamptz, event text,
                visitor_id text, channel_group text, verdict text, revenue_usd numeric);
            CREATE TEMP TABLE edge_crawls(site_id text, path text, ts timestamptz, crawler_category text);
            CREATE TEMP TABLE js_errors(site_id text, path text, status text);
            INSERT INTO sites VALUES ('a','export_complete'), ('b','export_complete');
            INSERT INTO js_errors VALUES ('a','/old?x','resolved'), ('a','/active#private','open'), ('b','/other','open');
        """)
        end = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
        start = end - timedelta(days=7)
        conn.execute("""
            INSERT INTO events VALUES
                ('a','/x',%(start)s,'pageview','one','AI Search','clean',0),
                ('a','/x?private',%(start)s + interval '1 day','pageview','one','AI Search','clean',0),
                ('a','/y',%(end)s - interval '1 second','pageview','one','AI Search','clean',0),
                ('a','/x#private',%(start)s,'pageview','two','Direct','clean',0),
                ('a','/x',%(start)s,'pageview','','Direct','clean',0),
                ('a','/x',%(start)s,'export_complete','two','AI Search','clean',4.25),
                ('a','/x',%(start)s,'tool_download_clicked','two','Direct','clean',0),
                ('a','/x',%(start)s,'tool_run_success','two','Direct','clean',0),
                ('a','/x',%(start)s,'pageview','bot','Direct','bot',8),
                ('a','/x',%(end)s,'pageview','today','Direct','clean',0),
                ('a','/x',%(start)s - interval '1 second','pageview','old','AI Search','clean',0),
                ('b','/x',%(start)s,'pageview','other','AI Search','clean',9)
            """, {"start": start, "end": end})
        conn.execute("""
            INSERT INTO edge_crawls VALUES
                ('a','/x',%(start)s,'ai_training'), ('a','/bot',%(start)s,'ai_search'),
                ('a','/x',%(start)s,'search_engine'), ('a','/x',%(start)s,'fake_crawler'),
                ('a','/x',%(end)s,'ai_search'), ('b','/x',%(start)s,'ai_training')
            """, {"start": start, "end": end})
        repo = object.__new__(PrismRepository)
        repo.pool = SimpleNamespace(connection=lambda: nullcontext(conn))
        report = repo.get_telemetry_window("a", days=7)
        pages = {page["path"]: page for page in report.pop("pages")}
        assert set(pages) == {"/x", "/y", "/bot", "/active"}
        assert pages["/x"]["real_uv"] == 2 and pages["/y"]["real_uv"] == 1
        assert pages["/x"]["ai_ref_uv"] == pages["/y"]["ai_ref_uv"] == 1
        assert pages["/bot"]["edge_ai_crawls"] == 1
        assert pages["/active"]["open_js_errors"] == 1
        assert pages["/active"]["latest_date"] is None
        assert report == {
            "site_id": "a", "start_date": start.date().isoformat(), "end_exclusive": end.date().isoformat(),
            "real_uv": 2, "ai_ref_uv": 1, "open_js_errors": 1, "tool_runs": 1,
            "cta_clicks": 1, "edge_ai_crawls": 2, "revenue_usd": 4.25,
        }
        empty = repo.get_telemetry_window("empty", days=1)
        assert not empty["pages"] and empty["real_uv"] == empty["open_js_errors"] == 0
