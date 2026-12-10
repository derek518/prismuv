from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
import re
from typing import Any
from urllib.parse import urlparse

from fastapi import HTTPException
import httpx

from prismuv_api.geo_audit import parse_robots_txt
from prismuv_api.security import safe_http_request

_GOOGLE_TAG_CERT_ID = "f08c47fec0942fa0"
_BROWSER_UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)
_MEDIAPARTNERS_UA = "Mediapartners-Google/2.1 (+http://www.google.com/bot.html)"

_ADSENSE_BOT_MATRIX = [
    ("Mediapartners-Google", "AdSense contextual ad crawler (must never be blocked)"),
    ("AdsBot-Google", "Google Ads / AdSense landing page quality crawler"),
    ("AdsBot-Google-Mobile", "Mobile AdSense layout & interstitial policy crawler"),
    ("Googlebot", "Primary Google Search & AI Overviews crawler"),
    ("OAI-SearchBot", "OpenAI ChatGPT Search retrieval bot"),
    ("GPTBot", "OpenAI model corpus crawler"),
    ("ClaudeBot", "Anthropic Claude web indexing bot"),
    ("PerplexityBot", "Perplexity real-time answer citation crawler"),
]


def parse_ads_txt(raw_body: str, *, content_type: str = "") -> dict[str, Any]:
    body = raw_body or ""
    trimmed_l = body.lstrip().lower()
    is_html_fallback = "text/html" in content_type.lower() or trimmed_l.startswith("<!doctype") or trimmed_l.startswith("<html")
    if is_html_fallback:
        return {
            "found": True,
            "is_html_fallback": True,
            "valid_lines": 0,
            "invalid_lines": [],
            "google_entries": [],
            "google_pub_ids": [],
            "has_google_cert_id": False,
        }

    google_entries: list[dict[str, Any]] = []
    pub_ids: list[str] = []
    invalid_lines: list[dict[str, Any]] = []
    valid_lines = 0

    for lineno, raw_line in enumerate(body.splitlines(), start=1):
        line = raw_line.split("#", 1)[0].strip()
        if not line:
            continue
        if "=" in line and "," not in line:
            # ads.txt directive lines like OWNERDOMAIN=... or CONTACT=...
            continue
        parts = [p.strip() for p in line.split(",")]
        if len(parts) < 3 or len(parts) > 4:
            if len(invalid_lines) < 5:
                invalid_lines.append({"line": lineno, "text": line[:120]})
            continue

        domain, pub_id, relationship = parts[0].lower(), parts[1], parts[2].upper()
        cert_id = parts[3].lower() if len(parts) == 4 else ""
        if relationship not in {"DIRECT", "RESELLER"} or not pub_id:
            if len(invalid_lines) < 5:
                invalid_lines.append({"line": lineno, "text": line[:120]})
            continue

        valid_lines += 1
        if domain in {"google.com", "google.com."}:
            if pub_id not in pub_ids:
                pub_ids.append(pub_id)
            google_entries.append(
                {
                    "publisher_id": pub_id,
                    "relationship": relationship,
                    "cert_authority_id": cert_id,
                    "valid_google_cert": cert_id == _GOOGLE_TAG_CERT_ID,
                }
            )

    return {
        "found": True,
        "is_html_fallback": False,
        "valid_lines": valid_lines,
        "invalid_lines": invalid_lines,
        "google_entries": google_entries,
        "google_pub_ids": pub_ids,
        "has_google_cert_id": any(e["valid_google_cert"] for e in google_entries),
    }


def _safe_fetch(url: str, *, user_agent: str) -> tuple[int, dict[str, str], str]:
    try:
        resp = safe_http_request(
            "GET",
            url,
            headers={
                "User-Agent": user_agent,
                "Accept": "text/html,text/plain;q=0.9,*/*;q=0.8",
            },
            timeout=7.0,
            max_redirects=3,
        )
        hdrs = {k.lower(): v for k, v in resp.headers.items()}
        return resp.status_code, hdrs, resp.text or ""
    except HTTPException:
        raise
    except (httpx.HTTPError, OSError):
        return 0, {}, ""


def _is_cf_challenged(status_code: int, headers: dict[str, str], body: str) -> bool:
    if headers.get("cf-mitigated", "").lower() == "challenge":
        return True
    lower = body.lower()
    if status_code in {403, 429, 503} and (
        "just a moment..." in lower
        or "/cdn-cgi/challenge-platform" in lower
        or "cf-browser-verification" in lower
    ):
        return True
    return False


def inspect_adsense_ivt_readiness(normalized_url: str) -> dict[str, Any]:
    parsed = urlparse(normalized_url)
    origin = f"{parsed.scheme}://{parsed.netloc}"

    # Execute independent HTTP probes concurrently so slow hosts stay bounded (~7s vs ~28s).
    with ThreadPoolExecutor(max_workers=4) as pool:
        f_ads = pool.submit(_safe_fetch, f"{origin}/ads.txt", user_agent=_BROWSER_UA)
        f_rob = pool.submit(_safe_fetch, f"{origin}/robots.txt", user_agent=_BROWSER_UA)
        f_mp = pool.submit(_safe_fetch, normalized_url, user_agent=_MEDIAPARTNERS_UA)
        f_br = pool.submit(_safe_fetch, normalized_url, user_agent=_BROWSER_UA)
        ads_status, ads_hdrs, ads_body = f_ads.result()
        rob_status, _rob_hdrs, rob_body = f_rob.result()
        mp_status, mp_hdrs, mp_body = f_mp.result()
        br_status, br_hdrs, br_body = f_br.result()

    origin_reachable = any(s > 0 for s in (ads_status, rob_status, mp_status, br_status))

    # 1. Inspect /ads.txt
    if ads_status == 200:
        ads_parsed = parse_ads_txt(ads_body, content_type=ads_hdrs.get("content-type", ""))
        ads_parsed["status_code"] = 200
    else:
        ads_parsed = {
            "found": False,
            "status_code": ads_status,
            "is_html_fallback": False,
            "valid_lines": 0,
            "invalid_lines": [],
            "google_entries": [],
            "google_pub_ids": [],
            "has_google_cert_id": False,
        }

    # 2. Inspect /robots.txt (RFC 9309: 200 -> parse rules; 404/410 -> default_allowed; 0/5xx -> unverified)
    bot_names = [b[0] for b in _ADSENSE_BOT_MATRIX]
    robots_verified = rob_status in {200, 404, 410}
    if robots_verified:
        robots_raw = parse_robots_txt(rob_body if rob_status == 200 else None, tracked_bots=bot_names)
        robots_access = {bot: robots_raw.get(bot, "default_allowed") != "blocked" for bot in bot_names}
    else:
        robots_access = {bot: False for bot in bot_names}
    crawlers = [
        {
            "bot": bot,
            "purpose": purpose,
            "robots_allowed": robots_access.get(bot, False),
            "robots_state": (
                "allowed"
                if robots_access.get(bot, False)
                else ("blocked" if robots_verified else "unverified")
            ),
        }
        for bot, purpose in _ADSENSE_BOT_MATRIX
    ]

    # 3. Mediapartners-Google probe evaluation
    mp_challenged = _is_cf_challenged(mp_status, mp_hdrs, mp_body)
    mp_accessible = 200 <= mp_status < 400 and not mp_challenged

    # 4. Desktop browser HTML signals (strict ca-pub-* & explicit script attributes)
    br_lower = br_body.lower()
    behind_cf = bool(br_hdrs.get("cf-ray") or "cloudflare" in br_hdrs.get("server", "").lower())
    adsense_pub_ids = list(
        dict.fromkeys(m.lower() for m in re.findall(r"ca-(pub-\d{10,20})", br_body, flags=re.IGNORECASE))
    )
    has_adsense_script = "pagead2.googlesyndication.com" in br_lower or bool(adsense_pub_ids)
    prismuv_installed = ("prismuv.js" in br_lower) or ("/f.js" in br_lower)
    adguard_configured = (
        ("data-adguard=" in br_lower)
        or ("data-adclient=" in br_lower)
        or (prismuv_installed and "ca-pub-" in br_lower)
    )

    pub_mismatch = bool(
        adsense_pub_ids
        and ads_parsed.get("google_pub_ids")
        and not any(pid in ads_parsed["google_pub_ids"] for pid in adsense_pub_ids)
    )

    # 5. Scoring across 3 pillars (max 100 pts; unreachable targets score 0 cleanly)
    if not origin_reachable:
        ads_txt_score = 0
        crawler_score = 0
        ivt_score = 0
        total_score = 0
    else:
        ads_txt_score = 0
        if ads_parsed["found"] and not ads_parsed["is_html_fallback"]:
            ads_txt_score += 15
        if ads_parsed["google_pub_ids"] and not pub_mismatch:
            ads_txt_score += 15
        elif ads_parsed["google_pub_ids"]:
            ads_txt_score += 5
        if ads_parsed["has_google_cert_id"]:
            ads_txt_score += 5

        crawler_score = 0
        if robots_verified and robots_access.get("Mediapartners-Google", False):
            crawler_score += 12
        if robots_verified and robots_access.get("AdsBot-Google", False):
            crawler_score += 8
        if mp_accessible:
            crawler_score += 15

        ivt_score = 0
        if 200 <= br_status < 400:
            ivt_score += 10
        if prismuv_installed:
            ivt_score += 15 if adguard_configured else 10
        elif not has_adsense_script and 200 <= br_status < 400:
            ivt_score += 5
        if robots_verified and all(
            robots_access.get(b, False) for b in ("Googlebot", "OAI-SearchBot", "PerplexityBot")
        ):
            ivt_score += 5

        total_score = min(100, ads_txt_score + crawler_score + ivt_score)

    checks: list[dict[str, str]] = [
        {
            "id": "ads_txt_present",
            "pillar": "ads_txt",
            "status": (
                "fail"
                if not ads_parsed["found"] or ads_parsed["is_html_fallback"]
                else ("pass" if ads_parsed["google_pub_ids"] else "warn")
            ),
            "title": (
                "Valid Google AdSense publisher entry in /ads.txt"
                if ads_parsed["google_pub_ids"] and not ads_parsed["is_html_fallback"]
                else (
                    "/ads.txt returned HTML fallback instead of plain text"
                    if ads_parsed["is_html_fallback"]
                    else "Missing valid Google entry in /ads.txt"
                )
            ),
            "detail": (
                f"Detected publisher IDs: {', '.join(ads_parsed['google_pub_ids'])}"
                if ads_parsed["google_pub_ids"]
                else f"HTTP {ads_status or 'unreachable'} on {origin}/ads.txt — add google.com, pub-XXXXXXXXXXXXXXXX, DIRECT, {_GOOGLE_TAG_CERT_ID}"
            ),
        },
        {
            "id": "ads_txt_pub_match",
            "pillar": "ads_txt",
            "status": "fail" if pub_mismatch else ("pass" if adsense_pub_ids else "warn"),
            "title": (
                "HTML ca-pub mismatch against /ads.txt"
                if pub_mismatch
                else (
                    "On-page ca-pub matches /ads.txt"
                    if adsense_pub_ids
                    else "No public ca-pub script detected on landing HTML"
                )
            ),
            "detail": (
                f"Page references {', '.join(adsense_pub_ids)} while /ads.txt lists {', '.join(ads_parsed['google_pub_ids'])}."
                if pub_mismatch
                else (
                    f"Matched {adsense_pub_ids[0]} across HTML and /ads.txt."
                    if adsense_pub_ids
                    else "If AdSense is loaded dynamically or delayed behind consent, double check ca-pub IDs match /ads.txt."
                )
            ),
        },
        {
            "id": "mediapartners_live",
            "pillar": "crawler_access",
            "status": "pass" if mp_accessible else "fail",
            "title": (
                "Mediapartners-Google reaches page cleanly (HTTP 200)"
                if mp_accessible
                else "Mediapartners-Google blocked or Cloudflare-challenged"
            ),
            "detail": (
                "Live crawl with Mediapartners-Google UA returned clean indexable HTML without WAF challenge."
                if mp_accessible
                else f"HTTP {mp_status or 'timeout'}{' (Cloudflare challenge triggered)' if mp_challenged else ''} — add a Cloudflare WAF Skip rule for verified Mediapartners-Google."
            ),
        },
        {
            "id": "robots_adsense",
            "pillar": "crawler_access",
            "status": (
                "pass"
                if (robots_verified and robots_access.get("Mediapartners-Google") and robots_access.get("AdsBot-Google"))
                else ("warn" if (origin_reachable and not robots_verified) else "fail")
            ),
            "title": (
                "robots.txt permits Mediapartners-Google & AdsBot-Google"
                if (robots_verified and robots_access.get("Mediapartners-Google") and robots_access.get("AdsBot-Google"))
                else (
                    "Could not verify /robots.txt"
                    if not robots_verified
                    else "robots.txt blocks AdSense crawlers"
                )
            ),
            "detail": (
                "Google contextual ad targeting & landing-page quality crawlers are unblocked."
                if (robots_verified and robots_access.get("Mediapartners-Google") and robots_access.get("AdsBot-Google"))
                else (
                    f"HTTP {rob_status or 'unreachable'} while fetching {origin}/robots.txt — verify origin reachability and ensure Mediapartners-Google is allowed."
                    if not robots_verified
                    else "Blocking Mediapartners-Google reduces ad relevance, RPM, and policy verification."
                )
            ),
        },
        {
            "id": "prebid_ivt_shield",
            "pillar": "ivt_protection",
            "status": "pass" if prismuv_installed else "warn",
            "title": (
                "Pre-bid bot & IVT shield active on page"
                if prismuv_installed
                else "No pre-bid IVT bot shield detected before AdSense loads"
            ),
            "detail": (
                "PrismUV script present to isolate datacenter ASNs & headless click bots."
                if prismuv_installed
                else (
                    "Site runs behind Cloudflare proxy without client+edge pre-bid gating — beware legacy WordPress AICP proxy-IP self-bans! Add PrismUV 300ms Fail-Open AdGuard."
                    if behind_cf
                    else "Add PrismUV's 3.9 KB Fail-Open script to block datacenter scrapers and headless click farms within 300ms before ads render."
                )
            ),
        },
    ]

    sample_pub = (adsense_pub_ids or ads_parsed["google_pub_ids"] or ["pub-0000000000000000"])[0]
    snippets = {
        "ads_txt": f"google.com, {sample_pub}, DIRECT, {_GOOGLE_TAG_CERT_ID}",
        "robots_txt": (
            "User-agent: Mediapartners-Google\nAllow: /\n\n"
            "User-agent: AdsBot-Google\nAllow: /\n\n"
            "User-agent: OAI-SearchBot\nAllow: /"
        ),
        "cf_waf_skip_expression": (
            '(http.user_agent contains "Mediapartners-Google" or http.user_agent contains "AdsBot-Google") '
            'and cf.client.bot'
        ),
        "prismuv_adguard": (
            f'<script defer src="https://prismuv.com/s/YOUR_SITE_ID/prismuv.js" '
            f'data-adguard="balanced" data-adclient="ca-{sample_pub}"></script>'
        ),
    }

    return {
        "url": normalized_url,
        "origin": origin,
        "origin_reachable": origin_reachable,
        "robots_status": rob_status,
        "readiness_score": total_score,
        "pillar_scores": {
            "ads_txt": ads_txt_score,
            "crawler_access": crawler_score,
            "ivt_protection": ivt_score,
        },
        "ads_txt": ads_parsed,
        "mediapartners_probe": {
            "status_code": mp_status,
            "cf_challenged": mp_challenged,
            "accessible": mp_accessible,
        },
        "html_signals": {
            "status_code": br_status,
            "behind_cloudflare": behind_cf,
            "has_adsense_script": has_adsense_script,
            "adsense_pub_ids": adsense_pub_ids,
            "pub_mismatch": pub_mismatch,
            "prismuv_installed": prismuv_installed,
            "adguard_configured": adguard_configured,
        },
        "crawlers": crawlers,
        "checks": checks,
        "snippets": snippets,
    }
