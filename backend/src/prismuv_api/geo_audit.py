from __future__ import annotations

from collections import Counter
from collections.abc import Sequence
from concurrent.futures import ThreadPoolExecutor
import json
import re
from html.parser import HTMLParser
from pathlib import PurePosixPath
from typing import Any
from urllib.parse import urlparse
import xml.etree.ElementTree as ET

from prismuv_api.security import safe_http_request, validate_public_http_url

_TRACKED_BOTS = [
    "GPTBot",
    "OAI-SearchBot",
    "ClaudeBot",
    "PerplexityBot",
    "Google-Extended",
    "Googlebot",
]

_RICH_SCHEMA_TYPES = {
    "FAQPage",
    "SoftwareApplication",
    "WebApplication",
    "Article",
    "TechArticle",
    "BlogPosting",
    "HowTo",
    "Product",
    "Organization",
    "WebSite",
}

_AUDIT_UA = "PrismUV-GEO-Auditor/2.0 (+https://prismuv.com)"
_WORD_RE = re.compile(r"[A-Za-z0-9][A-Za-z0-9_'-]*|[\u4e00-\u9fff]")
_SKIP_TAGS = {"script", "style", "noscript", "svg", "template"}


class _GeoHtmlExtractor(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.title_parts: list[str] = []
        self.meta_description = ""
        self.meta_robots = ""
        self.canonical = ""
        self.og_tags: dict[str, str] = {}
        self.h1s: list[str] = []
        self.h2s: list[str] = []
        self.h3s: list[str] = []
        self.json_ld_blocks: list[str] = []
        self.tables = 0
        self.lists = 0
        self.links = 0
        self.text_parts: list[str] = []

        self._in_title = False
        self._in_jsonld = False
        self._jsonld_buf: list[str] = []
        self._heading_tag: str | None = None
        self._heading_buf: list[str] = []
        self._skip_depth = 0

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        t = tag.lower()
        attr_map = {k.lower(): (v or "") for k, v in attrs}

        if t == "script":
            if attr_map.get("type", "").strip().lower() == "application/ld+json":
                self._in_jsonld = True
                self._jsonld_buf = []
            self._skip_depth += 1
            return
        if t in _SKIP_TAGS:
            self._skip_depth += 1
            return

        if t == "title":
            self._in_title = True
        elif t == "meta":
            name = attr_map.get("name", "").strip().lower()
            prop = attr_map.get("property", "").strip().lower()
            content = attr_map.get("content", "").strip()
            if name == "description" and not self.meta_description:
                self.meta_description = content
            elif name == "robots":
                self.meta_robots = f"{self.meta_robots} {content}".strip()
            elif prop in {"og:title", "og:description", "og:image"} and content:
                self.og_tags[prop] = content
        elif t == "link":
            rel_tokens = {r.strip().lower() for r in attr_map.get("rel", "").split()}
            if "canonical" in rel_tokens and attr_map.get("href"):
                self.canonical = attr_map["href"].strip()
        elif t in {"h1", "h2", "h3"}:
            self._heading_tag = t
            self._heading_buf = []
        elif t == "table":
            self.tables += 1
        elif t in {"ul", "ol"}:
            self.lists += 1
        elif t == "a":
            self.links += 1

    def handle_endtag(self, tag: str) -> None:
        t = tag.lower()
        if t == "script" and self._in_jsonld:
            raw = "".join(self._jsonld_buf).strip()
            if raw:
                self.json_ld_blocks.append(raw)
            self._in_jsonld = False
            self._jsonld_buf = []
        if t in _SKIP_TAGS:
            self._skip_depth = max(0, self._skip_depth - 1)
            return

        if t == "title":
            self._in_title = False
        elif t == self._heading_tag:
            text = re.sub(r"\s+", " ", "".join(self._heading_buf)).strip()
            if text:
                if t == "h1":
                    self.h1s.append(text)
                elif t == "h2":
                    self.h2s.append(text)
                elif t == "h3":
                    self.h3s.append(text)
            self._heading_tag = None
            self._heading_buf = []

    def handle_data(self, data: str) -> None:
        if self._in_jsonld:
            self._jsonld_buf.append(data)
            return
        if self._skip_depth > 0:
            return
        if self._in_title:
            self.title_parts.append(data)
        if self._heading_tag:
            self._heading_buf.append(data)
        cleaned = data.strip()
        if cleaned:
            self.text_parts.append(cleaned)


def _collect_schema_types(node: Any, out: list[str]) -> None:
    if isinstance(node, list):
        for item in node:
            _collect_schema_types(item, out)
        return
    if isinstance(node, dict):
        t_val = node.get("@type")
        if isinstance(t_val, str) and t_val.strip():
            if t_val.strip() not in out:
                out.append(t_val.strip())
        elif isinstance(t_val, list):
            for entry in t_val:
                if isinstance(entry, str) and entry.strip() and entry.strip() not in out:
                    out.append(entry.strip())
        if "@graph" in node:
            _collect_schema_types(node["@graph"], out)


def parse_html_for_geo(html: str) -> dict[str, Any]:
    parser = _GeoHtmlExtractor()
    parser.feed(html[:524_288])
    parser.close()

    title = re.sub(r"\s+", " ", "".join(parser.title_parts)).strip()
    body_text = re.sub(r"\s+", " ", " ".join(parser.text_parts)).strip()
    words = _WORD_RE.findall(body_text)

    schema_types: list[str] = []
    invalid_jsonld = 0
    for block in parser.json_ld_blocks:
        try:
            parsed = json.loads(block)
            _collect_schema_types(parsed, schema_types)
        except Exception:
            invalid_jsonld += 1

    return {
        "title": title,
        "meta_description": parser.meta_description,
        "meta_robots": parser.meta_robots.lower(),
        "canonical": parser.canonical,
        "og_tags": parser.og_tags,
        "h1s": parser.h1s,
        "h2s": parser.h2s,
        "h3s": parser.h3s,
        "tables": parser.tables,
        "lists": parser.lists,
        "links": parser.links,
        "body_text": body_text,
        "word_count": len(words),
        "schema_types": schema_types,
        "json_ld_raw": " ".join(parser.json_ld_blocks),
        "invalid_jsonld": invalid_jsonld,
    }


def parse_robots_txt(text: str | None, *, tracked_bots: Sequence[str] | None = None) -> dict[str, str]:
    target_bots = list(tracked_bots) if tracked_bots is not None else _TRACKED_BOTS
    if not text or not text.strip():
        return {bot: "default_allowed" for bot in target_bots}

    groups: dict[str, list[tuple[str, str]]] = {}
    current_agents: list[str] = []
    saw_rule_in_group = False

    for raw_line in text.splitlines():
        line = raw_line.split("#", 1)[0].strip()
        if not line or ":" not in line:
            continue
        directive, _, val = line.partition(":")
        key = directive.strip().lower()
        value = val.strip()

        if key == "user-agent":
            agent = value.lower()
            if saw_rule_in_group:
                current_agents = [agent]
                saw_rule_in_group = False
            else:
                current_agents.append(agent)
            groups.setdefault(agent, [])
        elif key in {"allow", "disallow"} and current_agents:
            saw_rule_in_group = True
            for agent in current_agents:
                groups.setdefault(agent, []).append((key, value))

    def _eval_rules(rules: list[tuple[str, str]]) -> str | None:
        best_len = -1
        best_decision: str | None = None
        for rule_type, pattern in rules:
            if rule_type == "disallow" and pattern == "":
                continue
            if pattern in {"/", "/*"}:
                plen = len(pattern)
                if plen > best_len or (plen == best_len and rule_type == "allow"):
                    best_len = plen
                    best_decision = "allowed" if rule_type == "allow" else "blocked"
        return best_decision

    result: dict[str, str] = {}
    wildcard_rules = groups.get("*", [])
    for bot in target_bots:
        bot_key = bot.lower()
        if bot_key in groups:
            decision = _eval_rules(groups[bot_key])
            result[bot] = decision or "allowed"
        elif wildcard_rules:
            decision = _eval_rules(wildcard_rules)
            result[bot] = decision or "allowed"
        else:
            result[bot] = "default_allowed"
    return result


def _safe_probe(url: str, timeout: float = 5.0) -> tuple[int, str, dict[str, str]]:
    try:
        resp = safe_http_request(
            "GET",
            url,
            headers={"User-Agent": _AUDIT_UA},
            timeout=timeout,
            max_redirects=2,
        )
        headers = {k.lower(): v for k, v in resp.headers.items()}
        return int(resp.status_code), resp.text[:262_144], headers
    except Exception:
        return 0, "", {}


def run_live_geo_audit(url: str, *, telemetry: dict[str, Any] | None = None) -> dict[str, Any]:
    target_url = validate_public_http_url(url)
    resp = safe_http_request(
        "GET",
        target_url,
        headers={
            "User-Agent": _AUDIT_UA,
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        },
        timeout=8.0,
        max_redirects=3,
    )
    final_url = str(resp.url) if resp.url else target_url
    parsed_url = urlparse(final_url)
    origin = f"{parsed_url.scheme}://{parsed_url.netloc}"
    path = parsed_url.path or "/"
    http_status = int(resp.status_code)
    x_robots = resp.headers.get("x-robots-tag", "").lower()

    parsed = parse_html_for_geo(resp.text)
    robots_status, robots_body, _ = _safe_probe(f"{origin}/robots.txt")
    llms_status, llms_body, _ = _safe_probe(f"{origin}/llms.txt")
    sitemap_status, sitemap_body, _ = _safe_probe(f"{origin}/sitemap.xml")

    bot_access = parse_robots_txt(robots_body if robots_status == 200 else None)
    checks: list[dict[str, str]] = []
    recs: list[dict[str, str]] = []

    def add_check(
        cid: str,
        category: str,
        status_val: str,
        label: str,
        detail: str,
        *,
        rec_priority: str = "medium",
        rec_title: str = "",
        rec_impact: str = "",
        rec_action: str = "",
    ) -> None:
        checks.append({
            "id": cid,
            "category": category,
            "status": status_val,
            "label": label,
            "detail": detail,
        })
        if status_val != "pass" and rec_title:
            recs.append({
                "priority": rec_priority,
                "title": rec_title,
                "impact": rec_impact,
                "action": rec_action,
            })

    # 1. Access Score (0-25)
    access_score = 0
    if 200 <= http_status < 300:
        access_score += 5
        add_check("http_ok", "access", "pass", "HTTP Status Reachable", f"HTTP {http_status} returned from {final_url}")
    else:
        add_check(
            "http_ok",
            "access",
            "fail",
            "HTTP Status Unhealthy",
            f"HTTP {http_status} returned from {final_url}",
            rec_priority="high",
            rec_title="Serve HTTP 200 for target landing page",
            rec_impact="+5 Access pts · AI search engines drop non-200 pages immediately",
            rec_action="Fix routing, redirects, or server errors so the target URL responds with HTTP 200.",
        )

    robots_directive = f"{parsed['meta_robots']} {x_robots}"
    if "noindex" in robots_directive or "noai" in robots_directive or "noimageai" in robots_directive:
        add_check(
            "meta_robots",
            "access",
            "fail",
            "Meta / Header Blocking Directives",
            f"Detected restrictive directive in robots metadata: {robots_directive.strip()}",
            rec_priority="high",
            rec_title="Remove noindex / noai restrictions on public pages",
            rec_impact="+5 Access pts · Unblocks search and LLM citation indexing",
            rec_action="Allow indexing on public pages in meta[name=robots] and X-Robots-Tag.",
        )
    else:
        access_score += 5
        add_check("meta_robots", "access", "pass", "Indexable Meta & Headers", "No noindex or noai directive found.")

    blocked_bots = [b for b, st in bot_access.items() if st == "blocked"]
    search_bots_blocked = [b for b in ("OAI-SearchBot", "ClaudeBot", "PerplexityBot", "Googlebot") if bot_access.get(b) == "blocked"]
    if not blocked_bots:
        access_score += 7
        add_check("robots_ai", "access", "pass", "AI Crawlers Allowed in robots.txt", "All key AI & Search bots allowed.")
    elif not search_bots_blocked:
        access_score += 4
        add_check(
            "robots_ai",
            "access",
            "warn",
            "Training Bots Restricted in robots.txt",
            f"Search bots allowed; blocked: {', '.join(blocked_bots)}",
            rec_priority="low",
            rec_title="Review blocked bots in robots.txt",
            rec_impact="+3 Access pts",
            rec_action=f"Currently blocking {', '.join(blocked_bots)} while keeping AI search bots open.",
        )
    else:
        add_check(
            "robots_ai",
            "access",
            "fail",
            "AI Search Bots Blocked in robots.txt",
            f"Blocked AI/search bots: {', '.join(blocked_bots)}",
            rec_priority="high",
            rec_title="Unblock AI Search crawlers in /robots.txt",
            rec_impact="+7 Access pts · Restores citation eligibility in ChatGPT/Claude/Perplexity",
            rec_action=f"Add Allow: / rules in /robots.txt for {', '.join(search_bots_blocked)}.",
        )

    if llms_status == 200 and len(llms_body.strip()) >= 80:
        access_score += 5
        add_check("llms_txt", "access", "pass", "/llms.txt Present", f"/llms.txt returned HTTP 200 ({len(llms_body.strip())} chars).")
    elif llms_status == 200:
        access_score += 2
        add_check(
            "llms_txt",
            "access",
            "warn",
            "/llms.txt Too Sparse",
            "/llms.txt exists but is under 80 characters.",
            rec_priority="medium",
            rec_title="Expand /llms.txt with canonical summary & doc links",
            rec_impact="+3 Access pts",
            rec_action="Add concise product summary, key feature bullets, and markdown/doc URLs to /llms.txt.",
        )
    else:
        add_check(
            "llms_txt",
            "access",
            "fail",
            "/llms.txt Missing",
            f"GET /llms.txt returned HTTP {llms_status or 'unreachable'}",
            rec_priority="medium",
            rec_title="Publish /llms.txt at site root",
            rec_impact="+5 Access pts · Gives AI agents clean structured site navigation",
            rec_action="Serve a concise Markdown /llms.txt listing core pages, capabilities, and docs URLs.",
        )

    if sitemap_status == 200 and ("<urlset" in sitemap_body.lower() or "<sitemapindex" in sitemap_body.lower() or len(sitemap_body.strip()) > 30):
        access_score += 3
        add_check("sitemap_xml", "access", "pass", "/sitemap.xml Valid", "/sitemap.xml returned HTTP 200.")
    else:
        add_check(
            "sitemap_xml",
            "access",
            "warn",
            "/sitemap.xml Missing or Invalid",
            f"GET /sitemap.xml returned HTTP {sitemap_status or 'unreachable'}",
            rec_priority="medium",
            rec_title="Expose valid XML /sitemap.xml",
            rec_impact="+3 Access pts",
            rec_action="Serve an up-to-date /sitemap.xml covering all public landing and tool pages.",
        )

    # 2. Schema & Metadata Score (0-25)
    schema_score = 0
    t_len = len(parsed["title"])
    if 20 <= t_len <= 70:
        schema_score += 5
        add_check("title_tag", "schema", "pass", "Title Tag Optimized", f"{t_len} chars: \"{parsed['title'][:64]}\"")
    elif t_len > 0:
        schema_score += 3
        add_check(
            "title_tag",
            "schema",
            "warn",
            "Title Length Suboptimal",
            f"{t_len} chars (recommended 20-70 chars).",
            rec_priority="medium",
            rec_title="Tune <title> length to 20-70 characters",
            rec_impact="+2 Schema pts",
            rec_action="Keep primary keyword early in a concise 35-65 char <title> without duplicate suffixes.",
        )
    else:
        add_check(
            "title_tag",
            "schema",
            "fail",
            "Missing <title>",
            "No <title> tag rendered in SSR HTML.",
            rec_priority="high",
            rec_title="Add descriptive SSR <title> tag",
            rec_impact="+5 Schema pts",
            rec_action="Render a unique keyword-aligned <title> tag in server HTML.",
        )

    d_len = len(parsed["meta_description"])
    if 50 <= d_len <= 170:
        schema_score += 4
        add_check("meta_desc", "schema", "pass", "Meta Description Optimized", f"{d_len} chars.")
    elif d_len > 0:
        schema_score += 2
        add_check(
            "meta_desc",
            "schema",
            "warn",
            "Meta Description Length Suboptimal",
            f"{d_len} chars (recommended 50-170 chars).",
            rec_priority="low",
            rec_title="Adjust meta description to 70-160 characters",
            rec_impact="+2 Schema pts",
            rec_action="Summarize concrete value and target terms inside meta[name=description].",
        )
    else:
        add_check(
            "meta_desc",
            "schema",
            "fail",
            "Missing Meta Description",
            "No meta[name=description] found.",
            rec_priority="medium",
            rec_title="Add meta description tag",
            rec_impact="+4 Schema pts",
            rec_action="Provide a 110-155 character factual summary in meta[name=description].",
        )

    if parsed["canonical"]:
        schema_score += 3
        add_check("canonical", "schema", "pass", "Canonical Link Set", parsed["canonical"][:100])
    else:
        add_check(
            "canonical",
            "schema",
            "warn",
            "Missing Canonical Link",
            "No <link rel=\"canonical\"> found.",
            rec_priority="low",
            rec_title="Add self-referencing rel=canonical",
            rec_impact="+3 Schema pts",
            rec_action="Prevent duplicate URL splitting by setting <link rel=\"canonical\" href=\"...\">.",
        )

    if parsed["og_tags"].get("og:title") and (parsed["og_tags"].get("og:description") or parsed["og_tags"].get("og:image")):
        schema_score += 3
        add_check("open_graph", "schema", "pass", "OpenGraph Social Cards Ready", ", ".join(sorted(parsed["og_tags"].keys())))
    else:
        add_check(
            "open_graph",
            "schema",
            "warn",
            "Incomplete OpenGraph Metadata",
            "Missing og:title, og:description, or og:image.",
            rec_priority="low",
            rec_title="Complete OpenGraph og:title / og:description / og:image",
            rec_impact="+3 Schema pts",
            rec_action="Add OpenGraph tags for clean social and AI link previews.",
        )

    schema_types = parsed["schema_types"]
    if schema_types:
        rich_hits = [s for s in schema_types if s in _RICH_SCHEMA_TYPES]
        if rich_hits:
            schema_score += 10
            add_check("json_ld", "schema", "pass", "Rich JSON-LD Schema Found", f"Types: {', '.join(schema_types)}")
        else:
            schema_score += 6
            add_check(
                "json_ld",
                "schema",
                "warn",
                "Basic JSON-LD Only",
                f"Detected {', '.join(schema_types)}; consider FAQPage / SoftwareApplication / TechArticle.",
                rec_priority="medium",
                rec_title="Add FAQPage or SoftwareApplication JSON-LD",
                rec_impact="+4 Schema pts · Strongly boosts AI citation extraction",
                rec_action="Embed FAQPage Q&A pairs and SoftwareApplication schema in SSR JSON-LD.",
            )
    else:
        add_check(
            "json_ld",
            "schema",
            "fail",
            "No JSON-LD Structured Data",
            f"0 valid JSON-LD blocks detected (invalid={parsed['invalid_jsonld']}).",
            rec_priority="high",
            rec_title="Add valid JSON-LD structured data",
            rec_impact="+10 Schema pts · Machine-readable entity graph for search & LLMs",
            rec_action="Include <script type=\"application/ld+json\"> with SoftwareApplication and FAQPage.",
        )

    # 3. Citability Density Score (0-25)
    citability_score = 0
    wc = parsed["word_count"]
    if wc >= 150:
        citability_score += 8
        add_check("ssr_words", "citability", "pass", "Substantial SSR Content", f"{wc} visible SSR tokens parsed without JS execution.")
    elif wc >= 60:
        citability_score += 4
        add_check(
            "ssr_words",
            "citability",
            "warn",
            "Moderate SSR Content",
            f"{wc} visible tokens in SSR HTML (target >= 150 for strong citability).",
            rec_priority="medium",
            rec_title="Enrich SSR visible copy above 150 words",
            rec_impact="+4 Citability pts",
            rec_action="Ensure definitions, factual claims, and comparisons render server-side rather than client-only.",
        )
    else:
        add_check(
            "ssr_words",
            "citability",
            "fail",
            "Thin or Client-Only HTML Shell",
            f"Only {wc} visible tokens in SSR HTML — non-JS AI crawlers see nearly empty page.",
            rec_priority="high",
            rec_title="Render primary copy via SSR/SSG instead of client JS",
            rec_impact="+8 Citability pts · Critical for GPTBot/ClaudeBot extraction",
            rec_action="Move hero copy, feature specs, and FAQ answers into server-rendered HTML.",
        )

    h1_count = len(parsed["h1s"])
    if h1_count == 1:
        citability_score += 5
        add_check("h1_structure", "citability", "pass", "Single Clear H1", f"\"{parsed['h1s'][0][:70]}\"")
    elif h1_count > 1:
        citability_score += 3
        add_check(
            "h1_structure",
            "citability",
            "warn",
            "Multiple H1 Tags",
            f"Found {h1_count} H1 elements; prefer exactly one main topic H1.",
            rec_priority="low",
            rec_title="Consolidate to a single H1 heading",
            rec_impact="+2 Citability pts",
            rec_action="Convert secondary H1 tags to H2.",
        )
    else:
        add_check(
            "h1_structure",
            "citability",
            "fail",
            "Missing H1 Heading",
            "No <h1> tag found in SSR HTML.",
            rec_priority="high",
            rec_title="Add primary <h1> headline",
            rec_impact="+5 Citability pts",
            rec_action="Render a descriptive <h1> summarizing the core page topic.",
        )

    h2_count = len(parsed["h2s"])
    if h2_count >= 2:
        citability_score += 5
        add_check("h2_structure", "citability", "pass", "Section Hierarchy Clear", f"{h2_count} H2 and {len(parsed['h3s'])} H3 headings.")
    elif h2_count == 1:
        citability_score += 3
        add_check(
            "h2_structure",
            "citability",
            "warn",
            "Minimal Subheadings",
            "Only 1 H2 subheading found.",
            rec_priority="low",
            rec_title="Break long sections into >= 2 H2 subheadings",
            rec_impact="+2 Citability pts",
            rec_action="Add answer-style H2 headings so LLMs can extract cleanly scoped chunks.",
        )
    else:
        add_check(
            "h2_structure",
            "citability",
            "fail",
            "No H2 Subheadings",
            "0 <h2> tags found in SSR HTML.",
            rec_priority="medium",
            rec_title="Add structured H2 topic headings",
            rec_impact="+5 Citability pts",
            rec_action="Organize page blocks with clear <h2> question or feature headings.",
        )

    has_lists_or_tables = (parsed["lists"] + parsed["tables"]) >= 1
    qa_headings = sum(1 for h in (parsed["h2s"] + parsed["h3s"]) if "?" in h or "？" in h or "faq" in h.lower())
    if has_lists_or_tables or qa_headings >= 1:
        citability_score += 4
        add_check(
            "structured_blocks",
            "citability",
            "pass",
            "Citable Lists / Tables / Q&A Present",
            f"lists={parsed['lists']}, tables={parsed['tables']}, Q&A headings={qa_headings}",
        )
    else:
        add_check(
            "structured_blocks",
            "citability",
            "warn",
            "Lacks Lists, Tables, or Q&A Headings",
            "No bulleted lists, comparison tables, or Q&A headings detected.",
            rec_priority="medium",
            rec_title="Add comparison table, bullet specs, or FAQ section",
            rec_impact="+4 Citability pts · LLMs cite concise structured blocks most often",
            rec_action="Include feature tables or crisp question-and-answer headings in SSR HTML.",
        )

    if len(parsed["body_text"]) >= 240 and h1_count >= 1:
        citability_score += 3

    # 4. Observed Signal Score (0-25) from live PrismUV DB
    tel = telemetry or {}
    edge_ai = int(tel.get("edge_ai_crawls_30d") or 0)
    ai_ref_uv = int(tel.get("ai_ref_uv_30d") or 0)
    lcp_p75 = tel.get("lcp_p75_ms")
    clean_uv_30d = int(tel.get("clean_uv_30d") or 0)

    signal_score = 0
    if edge_ai >= 10:
        signal_score += 10
    elif edge_ai >= 1:
        signal_score += 6

    if ai_ref_uv >= 5:
        signal_score += 8
    elif ai_ref_uv >= 1:
        signal_score += 5

    if lcp_p75 is None or int(lcp_p75) <= 2500:
        signal_score += 7
    elif int(lcp_p75) <= 4000:
        signal_score += 4
    else:
        signal_score += 1

    if edge_ai > 0 and ai_ref_uv > 0:
        add_check(
            "observed_ai_signal",
            "signal",
            "pass",
            "Verified AI Crawl & Referral Activity",
            f"30d observed: {edge_ai} AI edge crawls, {ai_ref_uv} human AI referral UV, LCP P75={lcp_p75 or 'OK'}.",
        )
    else:
        add_check(
            "observed_ai_signal",
            "signal",
            "warn",
            "Low Observed AI Signal Yet",
            f"30d observed: {edge_ai} AI edge crawls, {ai_ref_uv} human AI referral UV (LCP P75={lcp_p75 if lcp_p75 is not None else '—'} ms).",
            rec_priority="medium",
            rec_title="Grow AI crawl frequency & edge capture coverage",
            rec_impact="+up to 18 Signal pts as crawls & AI citations arrive",
            rec_action="Verify edge crawler reporting (/t/edge or Next.js middleware) and submit /sitemap.xml & /llms.txt.",
        )

    access_score = min(25, access_score)
    schema_score = min(25, schema_score)
    citability_score = min(25, citability_score)
    signal_score = min(25, signal_score)
    overall_score = access_score + schema_score + citability_score + signal_score

    priority_rank = {"high": 0, "medium": 1, "low": 2}
    recs.sort(key=lambda r: priority_rank.get(r["priority"], 9))

    return {
        "url": final_url,
        "path": path,
        "overall_score": overall_score,
        "access_score": access_score,
        "schema_score": schema_score,
        "citability_score": citability_score,
        "signal_score": signal_score,
        "http_status": http_status,
        "title": parsed["title"],
        "meta_description": parsed["meta_description"],
        "word_count": wc,
        "schema_types": schema_types,
        "bot_access": bot_access,
        "checks": checks,
        "recommendations": recs,
        "metrics": {
            "robots_status": robots_status,
            "llms_status": llms_status,
            "llms_chars": len(llms_body.strip()),
            "sitemap_status": sitemap_status,
            "h1_count": h1_count,
            "h2_count": h2_count,
            "tables": parsed["tables"],
            "lists": parsed["lists"],
            "edge_ai_crawls_30d": edge_ai,
            "ai_ref_uv_30d": ai_ref_uv,
            "clean_uv_30d": clean_uv_30d,
            "lcp_p75_ms": lcp_p75,
        },
        "parsed_html": parsed,
    }


def _zone_match(keyword_lower: str, tokens: list[str], text: str) -> bool:
    hay = (text or "").lower()
    if not hay:
        return False
    if keyword_lower in hay:
        return True
    if not tokens:
        return False
    hits = sum(1 for t in tokens if t in hay)
    return hits / len(tokens) >= 0.75


def evaluate_keyword_on_page(keyword: str, parsed_html: dict[str, Any]) -> dict[str, Any]:
    kw_lower = keyword.strip().lower()
    tokens = [t for t in _WORD_RE.findall(kw_lower) if len(t) >= 2]

    in_title = _zone_match(kw_lower, tokens, parsed_html.get("title", ""))
    in_h1 = _zone_match(kw_lower, tokens, " ".join(parsed_html.get("h1s") or []))
    in_meta = _zone_match(kw_lower, tokens, parsed_html.get("meta_description", ""))
    in_headings = _zone_match(kw_lower, tokens, " ".join((parsed_html.get("h2s") or []) + (parsed_html.get("h3s") or [])))
    in_body = _zone_match(kw_lower, tokens, parsed_html.get("body_text", ""))
    in_schema = _zone_match(kw_lower, tokens, parsed_html.get("json_ld_raw", ""))

    score = (
        (30 if in_title else 0)
        + (25 if in_h1 else 0)
        + (15 if in_meta else 0)
        + (15 if in_headings else 0)
        + (10 if in_body else 0)
        + (5 if in_schema else 0)
    )

    missing: list[str] = []
    if not in_title:
        missing.append("<title>")
    if not in_h1:
        missing.append("<h1>")
    if not in_meta:
        missing.append("meta description")
    if not in_headings:
        missing.append("H2/H3")
    if not in_schema:
        missing.append("JSON-LD")

    if not missing and in_body:
        suggestion = "Strong alignment across title, H1, metadata, and structured schema."
    elif score == 0:
        suggestion = f"Keyword not found in SSR HTML; add '{keyword}' cleanly to title, H1, and intro copy."
    else:
        suggestion = f"Add '{keyword}' naturally into {', '.join(missing[:3])} to strengthen ranking & AI relevance."

    return {
        "match_score": score,
        "in_title": in_title,
        "in_h1": in_h1,
        "in_meta": in_meta,
        "in_headings": in_headings,
        "in_body": in_body,
        "in_schema": in_schema,
        "suggestion": suggestion,
    }


def extract_candidate_keywords(parsed_html: dict[str, Any], path: str = "/") -> list[dict[str, str]]:
    candidates: list[tuple[str, str]] = []
    title = parsed_html.get("title") or ""
    for seg in re.split(r"[|—·\-:]", title):
        candidates.append((seg, "commercial"))
    for h1 in (parsed_html.get("h1s") or [])[:3]:
        candidates.append((h1, "commercial"))
    for h2 in (parsed_html.get("h2s") or [])[:6]:
        candidates.append((h2, "informational"))

    seen: set[str] = set()
    results: list[dict[str, str]] = []
    for raw, intent in candidates:
        cleaned = re.sub(r"[^\w\s\u4e00-\u9fff-]", " ", raw)
        cleaned = re.sub(r"\s+", " ", cleaned).strip()
        if len(cleaned) < 4 or len(cleaned) > 64:
            continue
        words = cleaned.split()
        if len(words) > 6:
            cleaned = " ".join(words[:5])
        key = cleaned.lower()
        if key in seen:
            continue
        seen.add(key)
        inferred_intent = intent
        if any(q in key for q in ("how ", "what ", "why ", "guide", "docs")):
            inferred_intent = "informational"
        elif any(c in key for c in ("pricing", "tool", "generator", "converter", "compressor", "analytics")):
            inferred_intent = "commercial"
        results.append({
            "keyword": cleaned,
            "target_path": path or "/",
            "intent": inferred_intent,
        })
        if len(results) >= 12:
            break
    return results


# ---------------- Site-Wide Sitemap Batch GEO Crawler ----------------

_NON_HTML_EXTS = {
    ".txt",
    ".md",
    ".xml",
    ".json",
    ".pdf",
    ".png",
    ".jpg",
    ".jpeg",
    ".webp",
    ".gif",
    ".svg",
    ".ico",
    ".css",
    ".js",
    ".zip",
    ".gz",
    ".mp4",
    ".mp3",
    ".woff",
    ".woff2",
}


def _normalize_site_hosts(site_domains: list[str]) -> list[str]:
    hosts: list[str] = []
    for raw in site_domains or []:
        text = str(raw or "").strip().lower()
        if not text:
            continue
        host = urlparse(text).hostname if "://" in text else text.split("/", 1)[0].split(":", 1)[0]
        host = (host or "").removeprefix("www.")
        if host and host not in hosts:
            hosts.append(host)
    return hosts


def _host_matches_site_domains(url: str, site_domains: list[str]) -> bool:
    host = (urlparse(url).hostname or "").lower().removeprefix("www.")
    if not host:
        return False
    allowed = _normalize_site_hosts(site_domains)
    return any(host == dom or host.endswith(f".{dom}") for dom in allowed)


def parse_sitemap_xml(xml_text: str) -> dict[str, Any]:
    raw = (xml_text or "").strip()
    if not raw:
        return {"kind": "urlset", "locs": []}

    locs: list[str] = []
    seen: set[str] = set()
    kind = "urlset"

    try:
        root = ET.fromstring(raw)
        root_tag = root.tag.rsplit("}", 1)[-1].lower()
        if root_tag == "sitemapindex":
            kind = "sitemapindex"
        for el in root.iter():
            if el.tag.rsplit("}", 1)[-1].lower() == "loc" and el.text:
                loc = el.text.strip()
                if loc and loc not in seen:
                    seen.add(loc)
                    locs.append(loc)
    except ET.ParseError:
        if "<sitemapindex" in raw.lower():
            kind = "sitemapindex"
        for m in re.finditer(r"<loc[^>]*>(.*?)</loc>", raw, flags=re.IGNORECASE | re.DOTALL):
            loc = re.sub(r"\s+", "", m.group(1)).strip()
            if loc and loc not in seen:
                seen.add(loc)
                locs.append(loc)

    return {"kind": kind, "locs": locs}


def _is_path_allowed_robots(robots_text: str | None, path: str) -> bool:
    if not robots_text or not robots_text.strip():
        return True
    groups: dict[str, list[tuple[str, str]]] = {}
    current_agents: list[str] = []
    saw_rule = False
    for raw_line in robots_text.splitlines():
        line = raw_line.split("#", 1)[0].strip()
        if not line or ":" not in line:
            continue
        directive, _, val = line.partition(":")
        key = directive.strip().lower()
        value = val.strip()
        if key == "user-agent":
            agent = value.lower()
            if saw_rule:
                current_agents = [agent]
                saw_rule = False
            else:
                current_agents.append(agent)
            groups.setdefault(agent, [])
        elif key in {"allow", "disallow"} and current_agents:
            saw_rule = True
            for agent in current_agents:
                groups.setdefault(agent, []).append((key, value))

    rules = groups.get("oai-searchbot") or groups.get("googlebot") or groups.get("*") or []
    if not rules:
        return True
    norm_path = path if path.startswith("/") else f"/{path}"
    best_len = -1
    allowed = True
    for rule_type, pattern in rules:
        if rule_type == "disallow" and pattern == "":
            continue
        if not pattern:
            continue
        pat = pattern.rstrip("*") if pattern != "*" else "/"
        if norm_path.startswith(pat):
            plen = len(pat)
            if plen > best_len or (plen == best_len and rule_type == "allow"):
                best_len = plen
                allowed = rule_type == "allow"
    return allowed


def score_static_page_geo(
    parsed: dict[str, Any],
    *,
    status_code: int,
    robots_allowed: bool,
) -> dict[str, Any]:
    score = 0
    issues: list[str] = []

    if 200 <= status_code < 400:
        score += 10
    else:
        issues.append("http_error")

    if robots_allowed and "noindex" not in (parsed.get("meta_robots") or "").lower():
        score += 10
    else:
        issues.append("noindex")

    title = (parsed.get("title") or "").strip()
    t_len = len(title)
    if 20 <= t_len <= 70:
        score += 10
    elif t_len > 0:
        score += 5
        issues.append("title_suboptimal")
    else:
        issues.append("missing_title")

    meta = (parsed.get("meta_description") or "").strip()
    m_len = len(meta)
    if 50 <= m_len <= 170:
        score += 10
    elif m_len > 0:
        score += 5
        issues.append("meta_suboptimal")
    else:
        issues.append("missing_meta")

    if (parsed.get("canonical") or "").strip():
        score += 10
    else:
        issues.append("missing_canonical")

    if parsed.get("schema_types"):
        score += 10
    else:
        issues.append("missing_json_ld")

    words = int(parsed.get("word_count") or 0)
    if words >= 150:
        score += 10
    elif words >= 60:
        score += 5
        issues.append("thin_ssr")
    else:
        issues.append("thin_ssr")

    h1_cnt = len(parsed.get("h1s") or [])
    if h1_cnt == 1:
        score += 10
    elif h1_cnt > 1:
        score += 5
        issues.append("multiple_h1")
    else:
        issues.append("missing_h1")

    h2_cnt = len(parsed.get("h2s") or [])
    if h2_cnt >= 2:
        score += 10
    elif h2_cnt == 1:
        score += 5
    else:
        issues.append("weak_headings")

    if (int(parsed.get("tables") or 0) + int(parsed.get("lists") or 0)) >= 1:
        score += 10
    else:
        score += 5

    return {"score": max(0, min(100, score)), "issues": issues}


def run_sitemap_batch_geo_audit(
    site_domains: list[str],
    *,
    sitemap_url: str | None = None,
    max_pages: int = 20,
) -> dict[str, Any]:
    hosts = _normalize_site_hosts(site_domains)
    if not hosts:
        raise ValueError("Site has no configured public domain")
    primary_host = hosts[0]

    raw_sm = (sitemap_url or "").strip()
    if not raw_sm:
        raw_sm = f"https://{primary_host}/sitemap.xml"
    elif not raw_sm.startswith(("http://", "https://")):
        raw_sm = f"https://{raw_sm}"
    validated_sm_url = validate_public_http_url(raw_sm)

    sm_resp = safe_http_request(
        "GET",
        validated_sm_url,
        headers={"User-Agent": _AUDIT_UA, "Accept": "application/xml,text/xml,*/*;q=0.8"},
        timeout=8.0,
        max_redirects=3,
    )
    if sm_resp.status_code >= 400 or not sm_resp.text.strip():
        raise RuntimeError(f"Sitemap returned HTTP {sm_resp.status_code}")

    parsed_sm = parse_sitemap_xml(sm_resp.text)
    raw_urls: list[str] = []
    if parsed_sm["kind"] == "sitemapindex":
        child_sitemaps = [u for u in parsed_sm["locs"] if _host_matches_site_domains(u, hosts)][:3]
        for child_url in child_sitemaps:
            try:
                safe_child = validate_public_http_url(child_url)
                c_resp = safe_http_request(
                    "GET",
                    safe_child,
                    headers={"User-Agent": _AUDIT_UA},
                    timeout=6.0,
                    max_redirects=2,
                )
                if c_resp.status_code < 400 and c_resp.text.strip():
                    raw_urls.extend(parse_sitemap_xml(c_resp.text)["locs"])
            except Exception:
                continue
    else:
        raw_urls.extend(parsed_sm["locs"])

    seen_urls: set[str] = set()
    same_site_urls: list[str] = []
    for u in raw_urls:
        clean_u = u.strip()
        if not clean_u.startswith(("http://", "https://")):
            continue
        if not _host_matches_site_domains(clean_u, hosts):
            continue
        if clean_u in seen_urls:
            continue
        seen_urls.add(clean_u)
        same_site_urls.append(clean_u)

    total_discovered = len(same_site_urls)
    if total_discovered == 0:
        raise RuntimeError("No same-site URLs found in sitemap.xml")

    html_candidates: list[str] = []
    skipped_non_html = 0
    for u in same_site_urls:
        ext = PurePosixPath(urlparse(u).path or "/").suffix.lower()
        if ext in _NON_HTML_EXTS:
            skipped_non_html += 1
            continue
        html_candidates.append(u)

    cap = max(1, min(int(max_pages), 50))
    targets = html_candidates[:cap]

    sm_parsed = urlparse(str(sm_resp.url or validated_sm_url))
    robots_url = f"{sm_parsed.scheme}://{sm_parsed.netloc}/robots.txt"
    robots_status, robots_body, _ = _safe_probe(robots_url, timeout=4.0)
    robots_text = robots_body if robots_status == 200 else None

    def _audit_one(target: str) -> tuple[str, dict[str, Any] | None]:
        t_path = urlparse(target).path or "/"
        try:
            safe_u = validate_public_http_url(target)
            resp = safe_http_request(
                "GET",
                safe_u,
                headers={"User-Agent": _AUDIT_UA, "Accept": "text/html,application/xhtml+xml,*/*;q=0.8"},
                timeout=5.0,
                max_redirects=2,
            )
            ctype = (resp.headers.get("content-type") or "").lower()
            if ctype and "html" not in ctype:
                return "non_html", None
            parsed = parse_html_for_geo(resp.text)
            robots_ok = _is_path_allowed_robots(robots_text, t_path)
            x_robots = (resp.headers.get("x-robots-tag") or "").lower()
            if "noindex" in x_robots:
                robots_ok = False
            scored = score_static_page_geo(parsed, status_code=int(resp.status_code), robots_allowed=robots_ok)
            return "ok", {
                "url": str(resp.url or safe_u),
                "path": t_path,
                "status_code": int(resp.status_code),
                "score": scored["score"],
                "title": (parsed["title"] or "")[:200],
                "meta_description": (parsed["meta_description"] or "")[:300],
                "h1": (parsed["h1s"][0] if parsed["h1s"] else "")[:160],
                "h2s": [h[:120] for h in (parsed["h2s"] or [])[:4]],
                "word_count": int(parsed["word_count"] or 0),
                "schema_types": parsed["schema_types"][:6],
                "canonical": (parsed["canonical"] or "")[:300],
                "issues": scored["issues"],
            }
        except Exception:
            return "ok", {
                "url": target,
                "path": t_path,
                "status_code": 0,
                "score": 0,
                "title": "",
                "meta_description": "",
                "h1": "",
                "h2s": [],
                "word_count": 0,
                "schema_types": [],
                "canonical": "",
                "issues": ["fetch_error"],
            }

    audited_pages: list[dict[str, Any]] = []
    if targets:
        with ThreadPoolExecutor(max_workers=min(5, len(targets))) as pool:
            for kind, page_obj in pool.map(_audit_one, targets):
                if kind == "non_html":
                    skipped_non_html += 1
                elif page_obj is not None:
                    audited_pages.append(page_obj)

    # Cross-page duplicate <title> and <meta name="description"> detection on 2xx/3xx pages
    ok_pages = [p for p in audited_pages if 200 <= int(p.get("status_code") or 0) < 400]
    title_counts = Counter(p["title"].strip().lower() for p in ok_pages if p.get("title", "").strip())
    meta_counts = Counter(p["meta_description"].strip().lower() for p in ok_pages if p.get("meta_description", "").strip())

    dup_titles_count = 0
    dup_metas_count = 0
    for p in ok_pages:
        t_norm = p.get("title", "").strip().lower()
        if t_norm and title_counts.get(t_norm, 0) >= 2:
            if "duplicate_title" not in p["issues"]:
                p["issues"].append("duplicate_title")
                p["score"] = max(0, int(p["score"]) - 5)
            dup_titles_count += 1
        m_norm = p.get("meta_description", "").strip().lower()
        if m_norm and meta_counts.get(m_norm, 0) >= 2:
            if "duplicate_meta" not in p["issues"]:
                p["issues"].append("duplicate_meta")
                p["score"] = max(0, int(p["score"]) - 5)
            dup_metas_count += 1

    audited_pages.sort(key=lambda p: (int(p.get("score") or 0), p.get("path") or "/"))

    pages_audited = len(audited_pages)
    avg_score = round(sum(int(p.get("score") or 0) for p in audited_pages) / pages_audited) if pages_audited else 0
    failed_pages = sum(
        1
        for p in audited_pages
        if int(p.get("status_code") or 0) == 0 or int(p.get("status_code") or 0) >= 400 or int(p.get("score") or 0) < 50
    )
    missing_schema_count = sum(1 for p in audited_pages if "missing_json_ld" in (p.get("issues") or []))
    thin_ssr_count = sum(1 for p in audited_pages if "thin_ssr" in (p.get("issues") or []))

    issue_counter: Counter[str] = Counter()
    for p in audited_pages:
        for iss in p.get("issues") or []:
            issue_counter[iss] += 1

    return {
        "sitemap_url": str(sm_resp.url or validated_sm_url),
        "total_discovered": total_discovered,
        "pages_audited": pages_audited,
        "skipped_non_html": skipped_non_html,
        "avg_score": avg_score,
        "failed_pages": failed_pages,
        "missing_schema_count": missing_schema_count,
        "thin_ssr_count": thin_ssr_count,
        "duplicate_titles_count": dup_titles_count,
        "duplicate_metas_count": dup_metas_count,
        "issues_summary": dict(issue_counter),
        "pages": audited_pages,
    }
