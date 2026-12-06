from __future__ import annotations

import hashlib
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any
from urllib.parse import urlparse

FLAG_WEBDRIVER = 0x0001
FLAG_AUTOMATION = 0x0002
FLAG_CANVAS_FONT = 0x0004
FLAG_DATACENTER_ASN = 0x0008
FLAG_NO_SEC_FETCH = 0x0010
FLAG_ZERO_INTERACT = 0x0020
FLAG_HONEYPOT = 0x0040
FLAG_SCREEN_MISMATCH = 0x0080
FLAG_CLUSTER_BLOCK = 0x0100

SIGNAL_LABELS: list[tuple[int, str]] = [
    (FLAG_WEBDRIVER, "navigator.webdriver=true"),
    (FLAG_AUTOMATION, "Automation framework global"),
    (FLAG_CANVAS_FONT, "Headless canvas / font probe"),
    (FLAG_DATACENTER_ASN, "Datacenter / cloud ASN"),
    (FLAG_NO_SEC_FETCH, "Missing Sec-Fetch navigation headers"),
    (FLAG_ZERO_INTERACT, "Zero user interaction signals"),
    (FLAG_HONEYPOT, "Honeypot trap triggered"),
    (FLAG_SCREEN_MISMATCH, "Screen / viewport contradiction"),
    (FLAG_CLUSTER_BLOCK, "Blocklisted /24 cluster"),
]

_DATACENTER_ORG_KEYWORDS = (
    "amazon",
    "aws",
    "google cloud",
    "google llc",
    "microsoft",
    "azure",
    "digitalocean",
    "hetzner",
    "ovh",
    "linode",
    "akamai connected cloud",
    "vultr",
    "choopa",
    "oracle",
    "alibaba",
    "tencent",
    "leaseweb",
    "m247",
    "datacamp",
    "contabo",
    "scaleway",
    "upcloud",
    "zenlayer",
)

# Known crawlers: ordered most-specific first
_CRAWLERS: list[tuple[str, str, str]] = [
    ("oai-searchbot", "OAI-SearchBot", "ai_search"),
    ("chatgpt-user", "ChatGPT-User", "ai_search"),
    ("gptbot", "GPTBot", "ai_training"),
    ("claude-searchbot", "Claude-SearchBot", "ai_search"),
    ("claude-user", "Claude-User", "ai_search"),
    ("claudebot", "ClaudeBot", "ai_search"),
    ("claude-web", "Claude-Web", "ai_search"),
    ("anthropic-ai", "ClaudeBot", "ai_training"),
    ("perplexitybot", "PerplexityBot", "ai_search"),
    ("perplexity-user", "Perplexity-User", "ai_search"),
    ("google-extended", "Google-Extended", "ai_training"),
    ("applebot-extended", "Applebot-Extended", "ai_training"),
    ("bytespider", "Bytespider", "ai_training"),
    ("ccbot", "CCBot", "ai_training"),
    ("googlebot", "Googlebot", "search_engine"),
    ("bingbot", "Bingbot", "search_engine"),
    ("duckduckbot", "DuckDuckBot", "search_engine"),
    ("yandexbot", "YandexBot", "search_engine"),
    ("applebot", "Applebot", "search_engine"),
    ("ahrefsbot", "AhrefsBot", "seo_crawler"),
    ("semrushbot", "SemrushBot", "seo_crawler"),
    ("mj12bot", "MJ12bot", "seo_crawler"),
    ("dotbot", "DotBot", "seo_crawler"),
    ("petalbot", "PetalBot", "search_engine"),
]

_GENERIC_BOT_TOKENS = (
    "bot/",
    "spider",
    "crawler",
    "headlesschrome",
    "playwright",
    "puppeteer",
    "python-requests",
    "python-httpx",
    "curl/",
    "wget/",
    "go-http-client",
    "scrapy",
)

_AI_REFERRERS: list[tuple[str, str]] = [
    ("chatgpt.com", "chatgpt"),
    ("chat.openai.com", "chatgpt"),
    ("perplexity.ai", "perplexity"),
    ("claude.ai", "claude"),
    ("gemini.google.com", "gemini"),
    ("copilot.microsoft.com", "copilot"),
    ("grok.com", "grok"),
    ("you.com", "you"),
]

_SEARCH_DOMAINS = (
    "google.",
    "bing.com",
    "duckduckgo.com",
    "search.yahoo.com",
    "baidu.com",
    "yandex.",
    "search.brave.com",
    "ecosia.org",
    "kagi.com",
)

_SOCIAL_DOMAINS = (
    "reddit.com",
    "x.com",
    "twitter.com",
    "t.co",
    "linkedin.com",
    "facebook.com",
    "l.facebook.com",
    "news.ycombinator.com",
    "producthunt.com",
    "youtube.com",
    "threads.net",
    "bsky.app",
    "instagram.com",
    "tiktok.com",
)


@dataclass(frozen=True)
class CrawlerMatch:
    name: str
    category: str


@dataclass(frozen=True)
class ScoreResult:
    score: int
    verdict: str
    flags: int
    crawler_name: str | None
    crawler_category: str | None
    asn_type: str


def classify_crawler(user_agent: str | None) -> CrawlerMatch | None:
    if not user_agent:
        return None
    low = user_agent.lower()
    for token, name, cat in _CRAWLERS:
        if token in low:
            return CrawlerMatch(name=name, category=cat)
    for token in _GENERIC_BOT_TOKENS:
        if token in low:
            return CrawlerMatch(name="Automated Bot", category="generic_bot")
    return None


def classify_asn_type(asn: int | None, asn_org: str | None) -> str:
    if asn_org:
        low = asn_org.lower()
        for kw in _DATACENTER_ORG_KEYWORDS:
            if kw in low:
                return "datacenter"
    if asn in {14618, 16509, 15169, 8075, 14061, 24940, 16276, 63949, 20473, 31898, 45102}:
        return "datacenter"
    if asn:
        return "residential"
    return "unknown"


def extract_domain(url_str: str | None) -> str | None:
    if not url_str:
        return None
    try:
        host = urlparse(url_str).hostname
        if not host:
            return None
        return host.lower().removeprefix("www.")
    except Exception:
        return None


def classify_referrer(
    ref_domain: str | None,
    utm_source: str | None = None,
    utm_medium: str | None = None,
    click_id_type: str | None = None,
) -> tuple[str, str | None]:
    ai_source: str | None = None
    if ref_domain:
        for dom, label in _AI_REFERRERS:
            if ref_domain == dom or ref_domain.endswith("." + dom):
                ai_source = label
                break
    if not ai_source and utm_source:
        low_utm = utm_source.lower()
        for dom, label in _AI_REFERRERS:
            if label in low_utm or dom in low_utm:
                ai_source = label
                break

    if ai_source:
        return "AI Search", ai_source

    med_low = (utm_medium or "").lower()
    if click_id_type == "gclid" or med_low in {"cpc", "ppc", "paidsearch", "paid_search"}:
        return "Paid Search", None
    if utm_source or utm_medium or click_id_type in {"fbclid", "ttclid", "msclkid"}:
        return "Campaign", None

    if not ref_domain:
        return "Direct", None

    for sd in _SEARCH_DOMAINS:
        if sd.endswith("."):
            if ref_domain.startswith(sd) or ref_domain.startswith("m." + sd):
                return "Organic Search", None
        elif ref_domain == sd or ref_domain.endswith("." + sd):
            return "Organic Search", None
    if ref_domain == "ya.ru":
        return "Organic Search", None
    for soc in _SOCIAL_DOMAINS:
        if ref_domain == soc or ref_domain.endswith("." + soc):
            return "Social", None
    return "Referral", None


def parse_user_agent(ua: str | None) -> tuple[str, str, str]:
    if not ua:
        return "Unknown", "Unknown", "desktop"
    low = ua.lower()

    if "ipad" in low or "tablet" in low:
        device = "tablet"
    elif "mobile" in low or "iphone" in low or "android" in low:
        device = "mobile"
    else:
        device = "desktop"

    if "edg/" in low or "edge/" in low:
        browser = "Edge"
    elif "firefox/" in low:
        browser = "Firefox"
    elif "chrome/" in low or "crios/" in low:
        browser = "Chrome"
    elif "safari/" in low:
        browser = "Safari"
    else:
        browser = "Other"

    if "windows" in low:
        os_name = "Windows"
    elif "iphone" in low or "ipad" in low or "ios" in low:
        os_name = "iOS"
    elif "android" in low:
        os_name = "Android"
    elif "mac os" in low or "macintosh" in low:
        os_name = "macOS"
    elif "linux" in low:
        os_name = "Linux"
    else:
        os_name = "Other"

    return browser, os_name, device


def hash_ip_daily(ip: str | None, secret: str, day_dt: datetime | None = None) -> tuple[str | None, str | None]:
    if not ip:
        return None, None
    clean_ip = ip.split(",")[0].strip()
    if not clean_ip:
        return None, None
    day_key = (day_dt or datetime.now(timezone.utc)).strftime("%Y-%m-%d")
    ip_hash = hashlib.sha256(f"{secret}:{day_key}:ip:{clean_ip}".encode("utf-8")).hexdigest()[:24]

    if ":" in clean_ip:
        prefix = ":".join(clean_ip.split(":")[:3])
    else:
        parts = clean_ip.split(".")
        prefix = ".".join(parts[:3]) if len(parts) == 4 else clean_ip
    ip24_hash = hashlib.sha256(f"{secret}:{day_key}:p24:{prefix}".encode("utf-8")).hexdigest()[:24]
    return ip_hash, ip24_hash


def score_hit(
    *,
    user_agent: str | None,
    sec_fetch_site: str | None,
    signals: dict[str, Any] | None,
    had_interaction: bool,
    asn: int | None = None,
    asn_org: str | None = None,
    in_cluster_blocklist: bool = False,
) -> ScoreResult:
    asn_type = classify_asn_type(asn, asn_org)
    crawler = classify_crawler(user_agent)
    sig = signals or {}
    if crawler is not None:
        if crawler.category != "generic_bot":
            return ScoreResult(
                score=0,
                verdict="crawler",
                flags=0,
                crawler_name=crawler.name,
                crawler_category=crawler.category,
                asn_type=asn_type,
            )
        bot_flags = FLAG_AUTOMATION
        if sig.get("wd"):
            bot_flags |= FLAG_WEBDRIVER
        if asn_type == "datacenter":
            bot_flags |= FLAG_DATACENTER_ASN
        if sig.get("hp"):
            bot_flags |= FLAG_HONEYPOT
        return ScoreResult(
            score=100,
            verdict="bot",
            flags=bot_flags,
            crawler_name=None,
            crawler_category=None,
            asn_type=asn_type,
        )

    flags = 0
    score = 0

    if sig.get("wd"):
        flags |= FLAG_WEBDRIVER
        score = 100
    if sig.get("au"):
        flags |= FLAG_AUTOMATION
        score = 100
    if sig.get("hp"):
        flags |= FLAG_HONEYPOT
        score = 100

    if sig.get("cv"):
        flags |= FLAG_CANVAS_FONT
        score += 30
    if asn_type == "datacenter":
        flags |= FLAG_DATACENTER_ASN
        score += 35
    if sec_fetch_site is not None and sec_fetch_site == "":
        flags |= FLAG_NO_SEC_FETCH
        score += 20
    if sig.get("hi") == 0 and not had_interaction:
        flags |= FLAG_ZERO_INTERACT
        score += 15
    if sig.get("sm"):
        flags |= FLAG_SCREEN_MISMATCH
        score += 15
    if in_cluster_blocklist:
        flags |= FLAG_CLUSTER_BLOCK
        score += 40

    if asn_type == "residential" and (had_interaction or sig.get("hi") == 1):
        score -= 10
    elif asn_type == "datacenter" and (had_interaction or sig.get("hi") == 1) and flags == FLAG_DATACENTER_ASN:
        # Interactive browser sessions behind a corporate proxy or consumer VPN
        # without any browser/header anomalies should not be penalized as IVT.
        score -= 10

    score = max(0, min(100, score))
    if score >= 70:
        verdict = "bot"
    elif score >= 30:
        verdict = "suspect"
    else:
        verdict = "clean"

    return ScoreResult(
        score=score,
        verdict=verdict,
        flags=flags,
        crawler_name=None,
        crawler_category=None,
        asn_type=asn_type,
    )


def evaluate_adguard_decision(score: int, verdict: str, mode: str) -> tuple[bool, bool]:
    """Return (allow_ads, is_shadow). Fail-open by default."""
    normalized = (mode or "off").lower()
    if normalized == "off":
        return True, False
    if normalized == "shadow":
        return True, True
    if normalized == "loose":
        return verdict not in {"bot", "crawler"} and score < 70, False
    if normalized == "balanced":
        return verdict == "clean" and score < 30, False
    if normalized == "strict":
        return verdict == "clean" and score < 15, False
    return True, True


def decode_flags(bitmask: int) -> list[str]:
    return [label for bit, label in SIGNAL_LABELS if bitmask & bit]
