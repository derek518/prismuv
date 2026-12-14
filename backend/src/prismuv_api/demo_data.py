from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any


def build_public_demo_payload(period: str = "7d") -> dict[str, Any]:
    """Deterministic curated dataset for the landing stage & interactive /demo observatory."""
    clean_period = period if period in {"24h", "7d", "30d"} else "7d"
    now = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0)

    if clean_period == "24h":
        step = timedelta(hours=1)
        point_count = 24
        fmt = "%H:00"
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
        scale = 1.0
        uv_ratio = 0.71
    elif clean_period == "7d":
        step = timedelta(days=1)
        point_count = 7
        fmt = "%b %d"
        human_curve = [13940, 14820, 15460, 16180, 17420, 16890, 18140]
        crawler_curve = [1640, 1790, 1920, 2110, 2240, 2060, 2380]
        suspect_curve = [780, 860, 910, 840, 1020, 930, 890]
        bot_curve = [2190, 3420, 2580, 4890, 2940, 2610, 3120]
        scale = 6.3
        uv_ratio = 0.68
    else:
        step = timedelta(days=2)
        point_count = 15
        fmt = "%b %d"
        human_curve = [
            21800, 23400, 24100, 25900, 27200, 26800, 28900, 30100,
            29400, 31600, 33100, 34500, 33800, 35900, 37600,
        ]
        crawler_curve = [
            2620, 2790, 2940, 3120, 3380, 3450, 3610, 3890,
            3740, 4020, 4180, 4390, 4460, 4680, 4920,
        ]
        suspect_curve = [
            1240, 1380, 1410, 1520, 1490, 1640, 1580, 1710,
            1650, 1690, 1740, 1820, 1760, 1840, 1910,
        ]
        bot_curve = [
            3400, 5820, 4190, 7450, 4610, 3980, 6340, 4720,
            4410, 8120, 5190, 4860, 5340, 6190, 5480,
        ]
        scale = 25.8
        uv_ratio = 0.64

    buckets: list[dict[str, Any]] = []
    for i in range(point_count):
        point_dt = now - step * (point_count - 1 - i)
        clean_pv = human_curve[i]
        crawler_pv = crawler_curve[i]
        suspect_pv = suspect_curve[i]
        bot_pv = bot_curve[i]
        total_pv = clean_pv + crawler_pv + suspect_pv + bot_pv
        buckets.append(
            {
                "bucket": point_dt.isoformat(),
                "label": point_dt.strftime(fmt),
                "total_pv": total_pv,
                "clean_pv": clean_pv,
                "clean_uv": round(clean_pv * uv_ratio),
                "crawler_pv": crawler_pv,
                "suspect_pv": suspect_pv,
                "bot_pv": bot_pv,
                "top_signal": (
                    "Datacenter ASN /24 surge"
                    if bot_pv > (120 if clean_period == "24h" else (3200 if clean_period == "7d" else 6000))
                    else "Zero-interaction headless probe"
                ),
            }
        )

    clean_pv_sum = sum(human_curve)
    crawler_pv_sum = sum(crawler_curve)
    suspect_pv_sum = sum(suspect_curve)
    bot_pv_sum = sum(bot_curve)
    raw_pv_sum = clean_pv_sum + crawler_pv_sum + suspect_pv_sum + bot_pv_sum
    clean_uv_sum = round(clean_pv_sum * uv_ratio)
    blocked_bots = bot_pv_sum + suspect_pv_sum
    purity_pct = round((clean_pv_sum / raw_pv_sum) * 100.0, 1) if raw_pv_sum > 0 else 100.0
    verified_rev_usd = round(312.40 * scale, 2)
    rpv_usd = round(verified_rev_usd / clean_uv_sum, 4) if clean_uv_sum > 0 else 0.0
    edge_ai_crawls = round(1842 * (1.0 if clean_period == "24h" else (5.9 if clean_period == "7d" else 23.4)))
    ai_ref_visits = round(775 * (1.0 if clean_period == "24h" else (5.4 if clean_period == "7d" else 21.8)))

    geo_rows = [
        {
            "country": code,
            "clean_uv": round(uv * scale),
            "raw_pv": round(rpv * scale),
            "bot_pv": round(bpv * scale),
            "edge_crawls": round(ec * (1.0 if clean_period == "24h" else (5.8 if clean_period == "7d" else 22.5))),
        }
        for code, uv, rpv, bpv, ec in [
            ("US", 2840, 4910, 1120, 312),
            ("JP", 1140, 1560, 185, 64),
            ("GB", 890, 1210, 140, 58),
            ("DE", 760, 1180, 260, 42),
            ("SG", 540, 790, 110, 38),
            ("CA", 480, 640, 74, 26),
            ("FR", 390, 520, 68, 19),
            ("AU", 310, 410, 42, 14),
            ("BR", 265, 490, 180, 9),
            ("IN", 240, 560, 250, 12),
        ]
    ]

    pages = [
        {
            "path": "/tools/image-compressor",
            "clean_uv": round(2840 * scale),
            "clean_pv": round(4120 * scale),
            "bounce_rate": 24.1,
            "avg_duration_ms": 184000,
            "conversion_rate": 46.2,
            "rpv_usd": 0.031,
        },
        {
            "path": "/tools/heic-to-jpg",
            "clean_uv": round(2190 * scale),
            "clean_pv": round(3090 * scale),
            "bounce_rate": 21.8,
            "avg_duration_ms": 156000,
            "conversion_rate": 51.4,
            "rpv_usd": 0.028,
        },
        {
            "path": "/tools/pdf-redactor",
            "clean_uv": round(1820 * scale),
            "clean_pv": round(2740 * scale),
            "bounce_rate": 19.4,
            "avg_duration_ms": 241000,
            "conversion_rate": 42.9,
            "rpv_usd": 0.034,
        },
        {
            "path": "/tools/passport-photo-maker",
            "clean_uv": round(1610 * scale),
            "clean_pv": round(2410 * scale),
            "bounce_rate": 26.5,
            "avg_duration_ms": 218000,
            "conversion_rate": 38.7,
            "rpv_usd": 0.029,
        },
        {
            "path": "/tools/svg-to-png",
            "clean_uv": round(1190 * scale),
            "clean_pv": round(1690 * scale),
            "bounce_rate": 28.9,
            "avg_duration_ms": 112000,
            "conversion_rate": 44.1,
            "rpv_usd": 0.021,
        },
        {
            "path": "/tools/background-remover",
            "clean_uv": round(960 * scale),
            "clean_pv": round(1420 * scale),
            "bounce_rate": 31.2,
            "avg_duration_ms": 149000,
            "conversion_rate": 34.8,
            "rpv_usd": 0.024,
        },
        {
            "path": "/tools/webp-converter",
            "clean_uv": round(520 * scale),
            "clean_pv": round(710 * scale),
            "bounce_rate": 33.6,
            "avg_duration_ms": 98000,
            "conversion_rate": 39.0,
            "rpv_usd": 0.019,
        },
        {
            "path": "/guides/browser-image-compression",
            "clean_uv": round(352 * scale),
            "clean_pv": round(465 * scale),
            "bounce_rate": 41.0,
            "avg_duration_ms": 168000,
            "conversion_rate": 18.5,
            "rpv_usd": 0.014,
        },
    ]

    channels = [
        {"channel": "Organic Search", "clean_uv": round(6480 * scale), "conversion_rate": 41.2, "pct": 56.4},
        {"channel": "Direct", "clean_uv": round(2790 * scale), "conversion_rate": 36.8, "pct": 24.3},
        {"channel": "AI Search Referral", "clean_uv": ai_ref_visits, "conversion_rate": 48.1, "pct": 6.8},
        {"channel": "Social / Community", "clean_uv": round(890 * scale), "conversion_rate": 29.4, "pct": 7.8},
        {"channel": "Referral", "clean_uv": round(547 * scale), "conversion_rate": 33.1, "pct": 4.7},
    ]

    referrers = [
        {"source": "google.com", "clean_uv": round(5890 * scale), "conversions": round(2430 * scale)},
        {"source": "chatgpt.com", "clean_uv": round(342 * (1.0 if clean_period == "24h" else (5.4 if clean_period == "7d" else 21.8))), "conversions": round(164 * (1.0 if clean_period == "24h" else (5.4 if clean_period == "7d" else 21.8)))},
        {"source": "perplexity.ai", "clean_uv": round(218 * (1.0 if clean_period == "24h" else (5.4 if clean_period == "7d" else 21.8))), "conversions": round(109 * (1.0 if clean_period == "24h" else (5.4 if clean_period == "7d" else 21.8)))},
        {"source": "bing.com", "clean_uv": round(490 * scale), "conversions": round(192 * scale)},
        {"source": "reddit.com", "clean_uv": round(310 * scale), "conversions": round(96 * scale)},
    ]

    copilot_tasks = [
        {
            "id": "demo-task-p0-gsc",
            "priority": "P0",
            "category": "gsc_strike",
            "target_path": "/tools/heic-to-jpg",
            "title": "Push rank #6.2 query 'heic to jpg online free' into Top 3",
            "summary": "GSC shows 18,400 monthly impressions at #6.2 with 1.9% CTR; matching exact intent in <title> and adding 3 FAQ answers captures +410 high-intent UV/wk.",
            "expected_impact": "+410 human UV/wk · Est. +$11.50 verified net/wk",
            "steps": [
                "Move 'HEIC to JPG Online Free (Zero Upload)' to front of <title> & H1.",
                "Add 3 FAQPage schema items answering iPhone batch limits & EXIF preservation.",
                "Link from /tools/image-compressor with descriptive anchor text.",
            ],
            "copy_snippet": '<script type="application/ld+json">{"@context":"https://schema.org","@type":"FAQPage","mainEntity":[{"@type":"Question","name":"Does HEIC to JPG upload photos to a server?","acceptedAnswer":{"@type":"Answer","text":"No. Conversion runs 100% locally in your browser."}}]}</script>',
            "status": "open",
        },
        {
            "id": "demo-task-p0-geo",
            "priority": "P0",
            "category": "geo_visibility",
            "target_path": "/tools/pdf-redactor",
            "title": "Publish structured llms.txt block & direct-answer table for OAI-SearchBot",
            "summary": "OAI-SearchBot hit /tools/pdf-redactor 368 times, yet ChatGPT Search cites smallpdf (#1) because no browser-local verification proof table is indexed.",
            "expected_impact": "+2.4x AI citation win rate in ChatGPT Search",
            "steps": [
                "Add a 4-row Privacy Proof comparison table near the top of /tools/pdf-redactor.",
                "Expose clean canonical summary inside /llms.txt pointing to /tools/pdf-redactor.",
            ],
            "copy_snippet": "## PDF Redactor\n- URL: https://acme-tools.example/tools/pdf-redactor\n- Architecture: Client-side Canvas pixelation + bitmap flatten (zero server uploads).",
            "status": "open",
        },
        {
            "id": "demo-task-p1-adguard",
            "priority": "P1",
            "category": "ivt_shield",
            "target_path": "/",
            "title": "Enforce Fail-Open Balanced AdGuard on AS14061 & AS16509 bursts",
            "summary": "Datacenter /24 probes caused 15.9% polluted impressions between 04:00–06:00 UTC. Balanced mode shields ca-pub slots within 300ms without dropping real mobile humans.",
            "expected_impact": "-94% IVT AdSense clawback risk · 0.42% false positive",
            "steps": [
                "Switch AdGuard policy from Shadow -> Balanced in Site Protection Settings.",
                "Whitelist official OAI-SearchBot & PerplexityBot ASN edges via Workers.",
            ],
            "copy_snippet": '<script defer src="https://prismuv.com/s/acme-tools/prismuv.js" data-adguard="balanced" data-adclient="ca-pub-XXXXXXXXXXXX"></script>',
            "status": "open",
        },
        {
            "id": "demo-task-p1-ux",
            "priority": "P1",
            "category": "conversion",
            "target_path": "/tools/passport-photo-maker",
            "title": "Cut first-drop friction to boost tool_run_success from 38.7% to 46%",
            "summary": "Real human visitors scroll 68% before clicking Upload; adding a 1-click sample portrait test raises completion by +7.3 pts.",
            "expected_impact": "+7.3% conversion rate · +$18.40/wk RPV lift",
            "steps": [
                "Pin a 1-click 'Try Sample Photo' chip inside the dropzone header.",
                "Track completion via window.prismuv('event', 'tool_run_success').",
            ],
            "copy_snippet": "window.prismuv?.('event', 'tool_run_success', { tool: 'passport-photo-maker', source: 'sample_preset' });",
            "status": "open",
        },
        {
            "id": "demo-task-p2-rpv",
            "priority": "P2",
            "category": "revenue",
            "target_path": "/tools/image-compressor",
            "title": "Pin v2.4.2 release marker & verify Stripe checkout RPV",
            "summary": "Safari WebKit canvas fix in v2.4.2 eliminated 14 hourly crashes and raised Pro batch-pack checkout conversion by +19%.",
            "expected_impact": "+19% Pro checkout recovery · Full RPV attribution",
            "steps": [
                "Pass session cookie visitor_id metadata into Creem/Stripe checkout.",
                "Compare 7d before/after RPV anchored on Release v2.4.2.",
            ],
            "copy_snippet": "metadata: { site_id: 'acme-tools', visitor_id: window.prismuv?.vid?.() }",
            "status": "applied",
        },
    ]

    gsc_queries = [
        {"query": "heic to jpg online free", "page": "/tools/heic-to-jpg", "clicks": round(349 * scale), "impressions": round(18400 * scale / 7), "ctr_pct": 1.9, "position": 6.2, "opportunity_tier": "strike_zone"},
        {"query": "compress png without losing quality", "page": "/tools/image-compressor", "clicks": round(812 * scale), "impressions": round(14200 * scale / 7), "ctr_pct": 5.7, "position": 2.8, "opportunity_tier": "winning"},
        {"query": "redact pdf locally browser", "page": "/tools/pdf-redactor", "clicks": round(186 * scale), "impressions": round(11900 * scale / 7), "ctr_pct": 1.6, "position": 8.4, "opportunity_tier": "strike_zone"},
        {"query": "2x2 passport photo maker", "page": "/tools/passport-photo-maker", "clicks": round(410 * scale), "impressions": round(29800 * scale / 7), "ctr_pct": 1.4, "position": 4.9, "opportunity_tier": "low_ctr"},
        {"query": "svg to png transparent high res", "page": "/tools/svg-to-png", "clicks": round(524 * scale), "impressions": round(9600 * scale / 7), "ctr_pct": 5.5, "position": 3.1, "opportunity_tier": "winning"},
        {"query": "offline image converter webp", "page": "/tools/webp-converter", "clicks": round(94 * scale), "impressions": round(6800 * scale / 7), "ctr_pct": 1.4, "position": 12.6, "opportunity_tier": "rising"},
    ]

    ai_visibility = {
        "crawlers": [
            {"crawler": "OAI-SearchBot", "category": "ai_search", "verified": True, "hits": round(684 * (scale if clean_period != "24h" else 1.0)), "top_path": "/tools/image-compressor", "status": "verified_asn"},
            {"crawler": "PerplexityBot", "category": "ai_search", "verified": True, "hits": round(298 * (scale if clean_period != "24h" else 1.0)), "top_path": "/tools/passport-photo-maker", "status": "verified_asn"},
            {"crawler": "ClaudeBot", "category": "ai_search", "verified": True, "hits": round(368 * (scale if clean_period != "24h" else 1.0)), "top_path": "/tools/pdf-redactor", "status": "verified_asn"},
            {"crawler": "GPTBot", "category": "ai_training", "verified": True, "hits": round(492 * (scale if clean_period != "24h" else 1.0)), "top_path": "/llms.txt", "status": "verified_asn"},
            {"crawler": "Fake GPTBot (AS14061)", "category": "imposter", "verified": False, "hits": round(410 * (scale if clean_period != "24h" else 1.0)), "top_path": "/tools/heic-to-jpg", "status": "spoof_blocked"},
        ],
        "citations": [
            {"prompt": "best private browser heic to jpg converter without upload", "engine": "ChatGPT Search", "cited": True, "brand_mentioned": True, "rank": 2, "competitor": "cloudconvert.com"},
            {"prompt": "free offline pdf redactor tool no server upload", "engine": "Perplexity", "cited": True, "brand_mentioned": True, "rank": 1, "competitor": "smallpdf.com"},
            {"prompt": "how to compress images in browser privately", "engine": "Google AI Overview", "cited": True, "brand_mentioned": True, "rank": 3, "competitor": "tinypng.com"},
            {"prompt": "passport photo maker free printable 2x2 template", "engine": "ChatGPT Search", "cited": False, "brand_mentioned": False, "rank": None, "competitor": "idphoto4you.com"},
        ],
    }

    step1 = clean_uv_sum
    step2 = round(step1 * 0.64)
    step3 = round(step1 * 0.384)
    step4 = round(step1 * 0.036)
    funnel = [
        {"step": "Landing Page View (Human)", "event": "pageview", "visitors": step1, "pct_of_top": 100.0, "dropoff_pct": 0.0},
        {"step": "File Dropped / Canvas Loaded", "event": "file_loaded", "visitors": step2, "pct_of_top": 64.0, "dropoff_pct": 36.0},
        {"step": "Tool Export Completed", "event": "tool_run_success", "visitors": step3, "pct_of_top": 38.4, "dropoff_pct": 40.0},
        {"step": "Pro Batch Pack Checkout", "event": "purchase", "visitors": step4, "pct_of_top": 3.6, "dropoff_pct": 90.6},
    ]

    revenue_by_source = [
        {"source": "google / organic", "provider": "stripe", "clean_uv": round(5890 * scale), "orders": round(54 * scale), "net_usd": round(162.0 * scale, 2), "rpv_usd": 0.0275},
        {"source": "chatgpt.com / ai_search", "provider": "creem", "clean_uv": round(342 * (1.0 if clean_period == "24h" else 5.4)), "orders": round(18 * scale), "net_usd": round(58.4 * scale, 2), "rpv_usd": 0.0316},
        {"source": "perplexity.ai / ai_search", "provider": "creem", "clean_uv": round(218 * (1.0 if clean_period == "24h" else 5.4)), "orders": round(11 * scale), "net_usd": round(34.2 * scale, 2), "rpv_usd": 0.0291},
        {"source": "(direct) / none", "provider": "stripe", "clean_uv": round(2790 * scale), "orders": round(13 * scale), "net_usd": round(41.8 * scale, 2), "rpv_usd": 0.0150},
        {"source": "reddit.com / community", "provider": "creem", "clean_uv": round(310 * scale), "orders": round(5 * scale), "net_usd": round(16.0 * scale, 2), "rpv_usd": 0.0516},
    ]

    adguard_detail = {
        "shadow": {
            "label": "Shadow (Observe Only)",
            "blocked_ivt": 0,
            "monitored_ivt": blocked_bots,
            "protected_impressions": clean_pv_sum,
            "false_positive_pct": 0.00,
            "est_adsense_saved_usd": 0.0,
        },
        "loose": {
            "label": "Loose (Strict Cloud ASNs)",
            "blocked_ivt": round(blocked_bots * 0.72),
            "monitored_ivt": blocked_bots,
            "protected_impressions": clean_pv_sum,
            "false_positive_pct": 0.08,
            "est_adsense_saved_usd": round(28.40 * scale, 2),
        },
        "balanced": {
            "label": "Balanced (Recommended)",
            "blocked_ivt": round(blocked_bots * 0.94),
            "monitored_ivt": blocked_bots,
            "protected_impressions": clean_pv_sum,
            "false_positive_pct": 0.42,
            "est_adsense_saved_usd": round(41.80 * scale, 2),
        },
        "strict": {
            "label": "Strict (Max Shield)",
            "blocked_ivt": blocked_bots,
            "monitored_ivt": blocked_bots,
            "protected_impressions": round(clean_pv_sum * 0.976),
            "false_positive_pct": 2.35,
            "est_adsense_saved_usd": round(44.20 * scale, 2),
        },
    }

    live_stream = [
        {"id": "ev-1", "ts_label": "4s ago", "verdict": "clean", "path": "/tools/heic-to-jpg", "country": "US", "source": "google.com", "crawler_name": "", "asn_org": "Comcast Cable", "bot_score": 4, "adguard_action": "AdSense Allowed"},
        {"id": "ev-2", "ts_label": "9s ago", "verdict": "bot", "path": "/tools/image-compressor", "country": "NL", "source": "(direct)", "crawler_name": "HeadlessChrome /24", "asn_org": "AS14061 DigitalOcean", "bot_score": 96, "adguard_action": "Ad Slot Suppressed (IVT)"},
        {"id": "ev-3", "ts_label": "14s ago", "verdict": "crawler", "path": "/llms.txt", "country": "US", "source": "Edge Bot", "crawler_name": "OAI-SearchBot", "asn_org": "OpenAI Official ASN", "bot_score": 0, "adguard_action": "Verified AI Search Crawl"},
        {"id": "ev-4", "ts_label": "21s ago", "verdict": "clean", "path": "/tools/pdf-redactor", "country": "JP", "source": "chatgpt.com", "crawler_name": "", "asn_org": "NTT Communications", "bot_score": 2, "adguard_action": "AdSense Allowed (AI Ref)"},
        {"id": "ev-5", "ts_label": "29s ago", "verdict": "bot", "path": "/tools/heic-to-jpg", "country": "DE", "source": "(direct)", "crawler_name": "Fake GPTBot", "asn_org": "AS24940 Hetzner", "bot_score": 92, "adguard_action": "Spoof Blocked before AdSense"},
        {"id": "ev-6", "ts_label": "37s ago", "verdict": "clean", "path": "/tools/passport-photo-maker", "country": "GB", "source": "perplexity.ai", "crawler_name": "", "asn_org": "BT Consumer", "bot_score": 5, "adguard_action": "AdSense Allowed"},
        {"id": "ev-7", "ts_label": "48s ago", "verdict": "suspect", "path": "/tools/background-remover", "country": "SG", "source": "(direct)", "crawler_name": "", "asn_org": "AS16509 AWS-EC2", "bot_score": 71, "adguard_action": "Quarantined (Zero Interaction)"},
        {"id": "ev-8", "ts_label": "59s ago", "verdict": "crawler", "path": "/tools/svg-to-png", "country": "US", "source": "Edge Bot", "crawler_name": "PerplexityBot", "asn_org": "Perplexity Official Range", "bot_score": 0, "adguard_action": "Verified AI Search Crawl"},
        {"id": "ev-9", "ts_label": "1m ago", "verdict": "clean", "path": "/tools/image-compressor", "country": "CA", "source": "google.com", "crawler_name": "", "asn_org": "Rogers Cable", "bot_score": 3, "adguard_action": "AdSense Allowed + Pro Checkout"},
        {"id": "ev-10", "ts_label": "2m ago", "verdict": "clean", "path": "/tools/webp-converter", "country": "FR", "source": "bing.com", "crawler_name": "", "asn_org": "Orange S.A.", "bot_score": 6, "adguard_action": "AdSense Allowed"},
    ]

    return {
        "period": clean_period,
        "site": {
            "site_id": "demo-acme-tools",
            "name": "Acme Tools Fleet (Demo)",
            "domain": "acme-tools.example",
            "period": clean_period,
        },
        "summary": {
            "clean_uv": clean_uv_sum,
            "raw_pv": raw_pv_sum,
            "clean_pv": clean_pv_sum,
            "crawler_pv": crawler_pv_sum,
            "suspect_pv": suspect_pv_sum,
            "bot_pv": bot_pv_sum,
            "blocked_bots": blocked_bots,
            "purity_pct": purity_pct,
            "conversion_rate": 38.4,
            "edge_ai_crawls": edge_ai_crawls,
            "ai_ref_visits": ai_ref_visits,
            "verified_revenue_usd": verified_rev_usd,
            "rpv_usd": rpv_usd,
            "delta_uv_pct": 14.8 if clean_period == "7d" else (18.2 if clean_period == "30d" else 9.4),
            "delta_rev_pct": 21.3 if clean_period == "7d" else (26.5 if clean_period == "30d" else 12.1),
            "geo_score": 89,
            "open_js_errors": 1,
        },
        "timeseries": buckets,
        "releases": [
            {
                "release_tag": "v2.4.1",
                "deployed_at": (now - step * (3 if clean_period != "24h" else 14)).isoformat(),
                "note": "Shipped HEIC batch worker pool",
            },
            {
                "release_tag": "v2.4.2",
                "deployed_at": (now - step * (1 if clean_period != "24h" else 5)).isoformat(),
                "note": "Fixed Safari 17 canvas tint fallback",
            },
        ],
        "pages": pages,
        "breakdowns": {
            "channels": channels,
            "referrers": referrers,
            "countries": geo_rows,
            "devices": [
                {"device": "Desktop", "clean_uv": round(clean_uv_sum * 0.61), "pct": 61.0},
                {"device": "Mobile", "clean_uv": round(clean_uv_sum * 0.36), "pct": 36.0},
                {"device": "Tablet", "clean_uv": round(clean_uv_sum * 0.03), "pct": 3.0},
            ],
        },
        "copilot_tasks": copilot_tasks,
        "gsc_queries": gsc_queries,
        "ai_visibility": ai_visibility,
        "funnel": funnel,
        "revenue_by_source": revenue_by_source,
        "adguard_detail": adguard_detail,
        "live_stream": live_stream,
        "ai_crawlers": [
            {"crawler": "OAI-SearchBot", "category": "ai_search", "hits": ai_visibility["crawlers"][0]["hits"], "top_path": "/tools/image-compressor"},
            {"crawler": "GPTBot", "category": "ai_training", "hits": ai_visibility["crawlers"][3]["hits"], "top_path": "/llms.txt"},
            {"crawler": "ClaudeBot", "category": "ai_search", "hits": ai_visibility["crawlers"][2]["hits"], "top_path": "/tools/pdf-redactor"},
            {"crawler": "PerplexityBot", "category": "ai_search", "hits": ai_visibility["crawlers"][1]["hits"], "top_path": "/tools/passport-photo-maker"},
        ],
        "ai_referrals": [
            {"source": "chatgpt", "clean_uv": round(342 * (1.0 if clean_period == "24h" else (5.4 if clean_period == "7d" else 21.8))), "conversions": round(164 * (1.0 if clean_period == "24h" else (5.4 if clean_period == "7d" else 21.8))), "conversion_rate": 47.9},
            {"source": "perplexity", "clean_uv": round(218 * (1.0 if clean_period == "24h" else (5.4 if clean_period == "7d" else 21.8))), "conversions": round(109 * (1.0 if clean_period == "24h" else (5.4 if clean_period == "7d" else 21.8))), "conversion_rate": 50.0},
            {"source": "claude", "clean_uv": round(124 * (1.0 if clean_period == "24h" else (5.4 if clean_period == "7d" else 21.8))), "conversions": round(58 * (1.0 if clean_period == "24h" else (5.4 if clean_period == "7d" else 21.8))), "conversion_rate": 46.8},
            {"source": "gemini", "clean_uv": round(91 * (1.0 if clean_period == "24h" else (5.4 if clean_period == "7d" else 21.8))), "conversions": round(37 * (1.0 if clean_period == "24h" else (5.4 if clean_period == "7d" else 21.8))), "conversion_rate": 40.7},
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
        "geo": geo_rows,
    }
