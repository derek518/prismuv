from __future__ import annotations

import hashlib
import ipaddress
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
FLAG_FAKE_CRAWLER = 0x0200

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
    (FLAG_FAKE_CRAWLER, "Imposter crawler (fake IP — pretending to be an official AI/search bot)"),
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
    "cloudflare",
    "hostroyale",
    "hostpapa",
    "truview",
    "ipnetzone",
    "chiron software",
    "web2objects",
    "egihosting",
    "g-core",
    "google switzerland",
    "atlas networks",
    "cisco systems",
    "colocrossing",
    "packethub",
    "stark industries",
    "melbikomas",
    "aeza",
    "psychz",
    "quadranet",
    "sharktech",
    "frantech",
    "buyvm",
    "cdn77",
    "fastly",
    "datacenter",
    "data center",
    "colocation",
    "hosting",
    "vps",
)

# Pure cloud, hosting, or proxy ASNs (never add shared ISP/transit ASNs like 22773, 6079, 3257).
_DATACENTER_ASNS: frozenset[int] = frozenset({
    14618,
    16509,
    15169,
    8075,
    14061,
    24940,
    16276,
    63949,
    20473,
    31898,
    45102,
    207990,
    203020,
    36352,
    13335,
    199524,
    45566,
    36692,
    11426,
})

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
    ("mediapartners-google", "Mediapartners-Google", "ad_crawler"),
    ("adsbot-google-mobile", "AdsBot-Google-Mobile", "ad_crawler"),
    ("adsbot-google", "AdsBot-Google", "ad_crawler"),
    ("googlebot", "Googlebot", "search_engine"),
    ("bingbot", "Bingbot", "search_engine"),
    ("duckduckbot", "DuckDuckBot", "search_engine"),
    ("yandexbot", "YandexBot", "search_engine"),
    ("applebot", "Applebot", "search_engine"),
    ("ahrefsbot", "AhrefsBot", "seo_crawler"),
    ("semrushbot", "SemrushBot", "seo_crawler"),
    ("profoundbot", "ProfoundBot", "seo_crawler"),
    ("profoundknowledgebase", "ProfoundBot", "seo_crawler"),
    ("profoundsheetssitemapimporter", "ProfoundBot", "seo_crawler"),
    ("mj12bot", "MJ12bot", "seo_crawler"),
    ("dotbot", "DotBot", "seo_crawler"),
    ("petalbot", "PetalBot", "search_engine"),
]

# Official operator CIDR blocks + ASN allowlists to catch spoofed crawler User-Agents
def _nets(*cidrs: str) -> tuple[ipaddress.IPv4Network | ipaddress.IPv6Network, ...]:
    return tuple(ipaddress.ip_network(c, strict=False) for c in cidrs)


_OPENAI_RULE = {
    "cidrs": _nets(
        "20.15.240.64/28",
        "20.171.206.0/24",
        "20.171.207.0/24",
        "23.98.142.176/28",
        "40.84.180.224/28",
        "52.230.152.0/24",
        "74.7.227.0/24",
        "132.196.86.0/24",
        "172.182.202.0/24",
        "20.42.10.176/28",
        "4.227.36.0/25",
        "13.65.240.240/28",
    ),
    "asns": frozenset({8075}),
    "orgs": ("openai", "microsoft"),
}
_ANTHROPIC_RULE = {
    "cidrs": _nets("160.79.104.0/21", "2607:6bc0::/48"),
    "asns": frozenset({399358, 396982, 15169, 16509, 14618}),
    "orgs": ("anthropic", "google", "amazon"),
}
_PERPLEXITY_RULE = {
    "cidrs": _nets("18.97.1.0/24", "3.224.62.45/32", "107.20.236.150/32", "44.208.221.197/32"),
    "asns": frozenset({16509, 14618}),
    "orgs": ("perplexity", "amazon"),
}
_GOOGLE_RULE = {
    "cidrs": _nets(
        "66.249.64.0/19",
        "64.233.160.0/19",
        "34.100.182.96/28",
        "35.247.243.240/28",
        "192.178.4.0/22",
        "2001:4860:4801::/48",
    ),
    "asns": frozenset({15169}),
    "orgs": ("google",),
}
_BING_RULE = {
    "cidrs": _nets("40.77.167.0/24", "157.55.39.0/24", "207.46.13.0/24", "52.167.144.0/24"),
    "asns": frozenset({8075}),
    "orgs": ("microsoft",),
}
_APPLE_RULE = {
    "cidrs": _nets("17.0.0.0/8", "2620:149::/32"),
    "asns": frozenset({714}),
    "orgs": ("apple",),
}
_META_RULE = {
    "cidrs": _nets("66.220.144.0/20", "69.63.176.0/20", "173.252.64.0/18", "2a03:2880::/32"),
    "asns": frozenset({32934}),
    "orgs": ("meta", "facebook"),
}
_AMAZON_RULE = {
    "cidrs": (),
    "asns": frozenset({16509, 14618}),
    "orgs": ("amazon",),
}
_DUCKDUCKGO_RULE = {
    "cidrs": _nets("20.191.45.212/32", "40.88.21.235/32", "52.142.26.175/32"),
    "asns": frozenset({8075}),
    "orgs": ("duckduckgo", "microsoft"),
}

_CRAWLER_VERIFY_RULES: dict[str, dict[str, Any]] = {
    "OAI-SearchBot": _OPENAI_RULE,
    "GPTBot": _OPENAI_RULE,
    "ChatGPT-User": _OPENAI_RULE,
    "ClaudeBot": _ANTHROPIC_RULE,
    "Claude-SearchBot": _ANTHROPIC_RULE,
    "Claude-User": _ANTHROPIC_RULE,
    "Claude-Web": _ANTHROPIC_RULE,
    "PerplexityBot": _PERPLEXITY_RULE,
    "Perplexity-User": _PERPLEXITY_RULE,
    "Googlebot": _GOOGLE_RULE,
    "Google-Extended": _GOOGLE_RULE,
    "GoogleOther": _GOOGLE_RULE,
    "Mediapartners-Google": _GOOGLE_RULE,
    "AdsBot-Google": _GOOGLE_RULE,
    "AdsBot-Google-Mobile": _GOOGLE_RULE,
    "Bingbot": _BING_RULE,
    "Applebot": _APPLE_RULE,
    "Applebot-Extended": _APPLE_RULE,
    "Meta-ExternalAgent": _META_RULE,
    "Amazonbot": _AMAZON_RULE,
    "DuckDuckBot": _DUCKDUCKGO_RULE,
}


def verify_crawler_identity(
    crawler_name: str,
    ip: str | None = None,
    asn: int | None = None,
    asn_org: str | None = None,
) -> tuple[bool | None, str]:
    """Verify whether a claimed official crawler IP/ASN matches its operator's published network.

    Fail-open guarantee: when neither a public IP nor ASN/org metadata is present,
    returns (None, 'unverified_no_ip') so legitimate callers without network metadata
    are never falsely flagged as imposter bots.
    """
    rule = _CRAWLER_VERIFY_RULES.get(crawler_name)
    if rule is None:
        return None, "no_rule"

    public_ip: ipaddress.IPv4Address | ipaddress.IPv6Address | None = None
    if ip:
        first_ip = ip.split(",")[0].strip()
        if first_ip:
            try:
                parsed = ipaddress.ip_address(first_ip)
                if not (parsed.is_private or parsed.is_loopback or parsed.is_link_local or parsed.is_reserved or parsed.is_multicast):
                    public_ip = parsed
            except ValueError:
                public_ip = None

    clean_org = (asn_org or "").strip().lower()
    if public_ip is None and asn is None and not clean_org:
        return None, "unverified_no_ip"

    if public_ip is not None:
        for net in rule["cidrs"]:
            if public_ip.version == net.version and public_ip in net:
                return True, "verified_cidr"

    if asn is not None and asn in rule["asns"]:
        return True, "verified_asn"

    if clean_org:
        for org_kw in rule["orgs"]:
            if org_kw in clean_org:
                return True, "verified_org"

    return False, "spoofed_operator_mismatch"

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
    if asn in _DATACENTER_ASNS:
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
    client_ip: str | None = None,
) -> ScoreResult:
    asn_type = classify_asn_type(asn, asn_org)
    crawler = classify_crawler(user_agent)
    sig = signals or {}
    if crawler is not None:
        if crawler.category != "generic_bot":
            verified, _ = verify_crawler_identity(
                crawler.name,
                ip=client_ip,
                asn=asn,
                asn_org=asn_org,
            )
            if verified is False:
                fake_flags = FLAG_FAKE_CRAWLER | (FLAG_DATACENTER_ASN if asn_type == "datacenter" else 0)
                return ScoreResult(
                    score=100,
                    verdict="bot",
                    flags=fake_flags,
                    crawler_name=f"Fake {crawler.name}",
                    crawler_category="fake_crawler",
                    asn_type=asn_type,
                )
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


def evaluate_adguard_decision(
    score: int,
    verdict: str,
    mode: str,
    *,
    crawler_category: str | None = None,
) -> tuple[bool, bool]:
    """Return (allow_ads, is_shadow). Fail-open by default."""
    normalized = (mode or "off").lower()
    if normalized == "off":
        return True, False
    if normalized == "shadow":
        return True, True
    if verdict == "crawler" and crawler_category == "ad_crawler":
        return True, False
    if normalized == "loose":
        return verdict not in {"bot", "crawler"} and score < 70, False
    if normalized == "balanced":
        return verdict == "clean" and score < 30, False
    if normalized == "strict":
        return verdict == "clean" and score < 15, False
    return True, True


def decode_flags(bitmask: int) -> list[str]:
    return [label for bit, label in SIGNAL_LABELS if bitmask & bit]
