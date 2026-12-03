from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any


def build_public_demo_payload() -> dict[str, Any]:
    """Deterministic curated dataset for the interactive landing page stage."""
    now = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0)
    buckets: list[dict[str, Any]] = []
    human_curve = [
        412, 398, 435, 488, 520, 565, 590, 612, 648, 671, 694, 718,
        742, 735, 761, 795, 818, 840, 862, 851, 889, 914, 942, 968,
    ]
    crawler_curve = [
        42, 46, 51, 49, 58, 62, 67, 74, 71, 80, 85, 89,
        92, 88, 96, 102, 108, 114, 109, 119, 124, 128, 134, 141,
    ]
    suspect_curve = [
        24, 29, 27, 31, 35, 38, 42, 39, 44, 41, 36, 48,
        52, 47, 45, 51, 56, 49, 53, 48, 46, 52, 49, 55,
    ]
    bot_curve = [
        38, 41, 39, 115, 290, 410, 148, 64, 52, 48, 59, 66,
        71, 68, 84, 165, 240, 92, 61, 58, 64, 69, 63, 74,
    ]
    for i in range(24):
        ts = (now - timedelta(hours=23 - i)).isoformat()
        clean_pv = human_curve[i]
        crawler_pv = crawler_curve[i]
        suspect_pv = suspect_curve[i]
        bot_pv = bot_curve[i]
        total_pv = clean_pv + crawler_pv + suspect_pv + bot_pv
        buckets.append(
            {
                "bucket": ts,
                "label": (now - timedelta(hours=23 - i)).strftime("%H:00"),
                "total_pv": total_pv,
                "clean_pv": clean_pv,
                "clean_uv": round(clean_pv * 0.72),
                "crawler_pv": crawler_pv,
                "suspect_pv": suspect_pv,
                "bot_pv": bot_pv,
                "top_signal": "Datacenter ASN /24 spike" if bot_pv > 120 else "Zero-interaction headless probe",
            }
        )

    return {
        "site": {
            "site_id": "demo-lokadrop",
            "name": "LokaDrop Matrix (Demo)",
            "domain": "lokadrop.com",
            "period": "24h",
        },
        "summary": {
            "clean_uv": 11482,
            "raw_pv": 20346,
            "clean_pv": 16216,
            "crawler_pv": 2098,
            "suspect_pv": 958,
            "bot_pv": 2274,
            "purity_pct": 79.7,
            "conversion_rate": 38.4,
            "edge_ai_crawls": 1842,
            "open_js_errors": 1,
        },
        "timeseries": buckets,
        "releases": [
            {
                "release_tag": "v2.4.1",
                "deployed_at": (now - timedelta(hours=14)).isoformat(),
                "note": "Shipped HEIC batch worker pool",
            },
            {
                "release_tag": "v2.4.2",
                "deployed_at": (now - timedelta(hours=5)).isoformat(),
                "note": "Fixed Safari 17 canvas tint fallback",
            },
        ],
        "ai_crawlers": [
            {"crawler": "OAI-SearchBot", "category": "ai_search", "hits": 684, "top_path": "/tools/image-compressor"},
            {"crawler": "GPTBot", "category": "ai_training", "hits": 492, "top_path": "/llms.txt"},
            {"crawler": "ClaudeBot", "category": "ai_search", "hits": 368, "top_path": "/tools/pdf-redactor"},
            {"crawler": "PerplexityBot", "category": "ai_search", "hits": 298, "top_path": "/tools/passport-photo-maker"},
        ],
        "ai_referrals": [
            {"source": "chatgpt", "clean_uv": 342, "conversions": 164, "conversion_rate": 47.9},
            {"source": "perplexity", "clean_uv": 218, "conversions": 109, "conversion_rate": 50.0},
            {"source": "claude", "clean_uv": 124, "conversions": 58, "conversion_rate": 46.8},
            {"source": "gemini", "clean_uv": 91, "conversions": 37, "conversion_rate": 40.7},
        ],
        "js_errors": [
            {
                "release_tag": "v2.4.1",
                "path": "/tools/heic-to-jpg",
                "message": "OffscreenCanvas.convertToBlob unsupported in legacy WebKit",
                "occurrences": 14,
                "status": "resolved_in_v2.4.2",
            }
        ],
        "adguard_simulation": {
            "loose": {"blocked_pct": 11.2, "false_positive_pct": 0.08},
            "balanced": {"blocked_pct": 15.9, "false_positive_pct": 0.42},
            "strict": {"blocked_pct": 21.4, "false_positive_pct": 2.35},
        },
        "geo": [
            {"country": "US", "clean_uv": 2840, "raw_pv": 4910, "bot_pv": 1120, "edge_crawls": 312},
            {"country": "JP", "clean_uv": 1140, "raw_pv": 1560, "bot_pv": 185, "edge_crawls": 64},
            {"country": "GB", "clean_uv": 890, "raw_pv": 1210, "bot_pv": 140, "edge_crawls": 58},
            {"country": "DE", "clean_uv": 760, "raw_pv": 1180, "bot_pv": 260, "edge_crawls": 42},
            {"country": "SG", "clean_uv": 540, "raw_pv": 790, "bot_pv": 110, "edge_crawls": 38},
            {"country": "CA", "clean_uv": 480, "raw_pv": 640, "bot_pv": 74, "edge_crawls": 26},
            {"country": "FR", "clean_uv": 390, "raw_pv": 520, "bot_pv": 68, "edge_crawls": 19},
            {"country": "AU", "clean_uv": 310, "raw_pv": 410, "bot_pv": 42, "edge_crawls": 14},
        ],
    }
