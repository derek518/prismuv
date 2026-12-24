import json
from datetime import datetime, timezone
from unittest.mock import patch

import httpx
import pytest

from prismuv_api.search_providers import GscApiError, fetch_gsc_ai_performance


def test_final_ai_report_uses_common_pt_window_and_property_totals():
    calls = []
    ai = {"impressions": 42, "clicks": 1, "ctr": 1 / 42}
    overall = {"impressions": 58, "clicks": 2, "ctr": 2 / 58}

    def handler(request):
        assert request.headers["Authorization"] == "Bearer fixture"
        assert "sc-domain%3Aexample.com/" in str(request.url)
        body = json.loads(request.content)
        calls.append(body)
        assert body["type"] == "web"
        scope = body["scope"]
        if body["dataState"] == "all":
            assert body["dimensions"] == ["date"] and body["endDate"] == "2026-12-23"
            meta = {"firstIncompleteDate": "2026-12-23"} if scope == "overall" else {"first_incomplete_date": "2026-12-22"}
            return httpx.Response(200, json={"metadata": meta})
        assert body["dataState"] == "final"
        assert (body["startDate"], body["endDate"]) == ("2026-12-15", "2026-12-21")
        if "dimensions" not in body:
            return httpx.Response(200, json={"rows": [overall if scope == "overall" else ai]})
        assert scope == "generativeAi"
        if body["dimensions"] == ["date"]:
            rows = [{**ai, "keys": [d]} for d in ("2026-12-21", "2026-12-19")]
        else:
            assert body["dimensions"] == ["page"]
            rows = [{**ai, "keys": [f"https://example.com/{n}"], "impressions": n} for n in range(1, 23)]
            for unsafe in ("?token=private", "#invite", "https://guest:secret@example.com/", "javascript:alert(1)"):
                page = "https://example.com/" + unsafe if unsafe.startswith(("?", "#")) else unsafe
                rows.append({**ai, "keys": [page], "impressions": 200})
        return httpx.Response(200, json={"rows": rows})

    with httpx.Client(transport=httpx.MockTransport(handler)) as client, patch("prismuv_api.search_providers.datetime") as clock:
        clock.now.side_effect = lambda zone: datetime(2026, 12, 24, 1, tzinfo=timezone.utc).astimezone(zone)
        report = fetch_gsc_ai_performance("fixture", "sc-domain:example.com", client=client)
    assert len(calls) == 6
    assert report["overall"] == overall
    assert report["generative_ai"] == ai
    assert len(report["pages"]) == 20
    assert report["pages"][0]["page"] == "https://example.com/22"
    assert [r["date"] for r in report["daily"]] == ["2026-12-19", "2026-12-21"]


@pytest.mark.parametrize("missing", [True, False])
def test_explicit_zero_ai_impressions_differ_from_missing_totals(missing):
    zero = {"clicks": 0, "impressions": 0, "ctr": 0}

    def handler(request):
        body = json.loads(request.content)
        if "dimensions" in body or (missing and body["scope"] == "generativeAi"):
            return httpx.Response(200, json={})
        return httpx.Response(200, json={"rows": [zero]})

    with httpx.Client(transport=httpx.MockTransport(handler)) as client, patch("prismuv_api.search_providers.datetime") as clock:
        clock.now.return_value = datetime(2026, 12, 24, tzinfo=timezone.utc)
        if missing:
            with pytest.raises(GscApiError, match="property totals"):
                fetch_gsc_ai_performance("fixture", "sc-domain:example.com", client=client)
        else:
            report = fetch_gsc_ai_performance("fixture", "sc-domain:example.com", client=client)
            assert report["generative_ai"] == zero
            assert report["end_date"] == "2026-12-21"
            assert not report["pages"] and not report["daily"]
