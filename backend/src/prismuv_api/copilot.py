from __future__ import annotations

import hashlib
import json
import re
from typing import Any

from prismuv_api.geo_audit import evaluate_keyword_on_page, parse_html_for_geo
from prismuv_api.security import safe_http_request, validate_public_http_url


def _fp(prefix: str, key: str) -> str:
    digest = hashlib.sha256(f"{prefix}:{key}".encode("utf-8")).hexdigest()[:20]
    return f"{prefix}:{digest}"


def _check_passed(chk: dict[str, Any] | None) -> bool:
    if chk is None:
        return True
    if "status" in chk:
        return str(chk.get("status") or "").lower() == "pass"
    return bool(chk.get("passed"))


def _primary_host(site: dict[str, Any]) -> str:
    domains = site.get("domains") or []
    raw = str(domains[0] if domains else f"{site['site_id']}.com").strip()
    return raw.removeprefix("https://").removeprefix("http://").split("/")[0] or f"{site['site_id']}.com"


def build_sdk_health_task(site: dict[str, Any], install_check: dict[str, Any]) -> dict[str, Any] | None:
    """Create a P0 sdk_health recommendation when live SDK verification fails or hits fail_open."""
    if install_check.get("verified"):
        return None
    site_id = site["site_id"]
    host = _primary_host(site)
    sdk_url = str(install_check.get("sdk_url") or f"https://{host}/_t/f.js")
    is_stub = bool(install_check.get("sdk_fail_open"))

    if is_stub:
        return {
            "fingerprint": _fp("sdk_health", "fail_open_stub"),
            "category": "sdk_health",
            "priority": "P0",
            "status": "open",
            "target_path": "/",
            "title": "Worker telemetry fell back to fail_open stub — real traffic is being dropped",
            "summary": (
                f"Checking {install_check.get('url')} detected the PrismUV tag pointing to {sdk_url}, "
                "but the endpoint returned the empty fail_open stub. Live visitors and bots are not recorded."
            ),
            "expected_impact": "Restores 100% live human analytics, conversions & AdGuard protection",
            "evidence": {
                "url": install_check.get("url"),
                "sdk_url": sdk_url,
                "sdk_status_code": install_check.get("sdk_status_code"),
                "sdk_fail_open": True,
            },
            "action_steps": [
                'Set "vars": { "PRISMUV_UPSTREAM": "https://prismuv.com" } in wrangler.jsonc.',
                "Sync PRISMUV_EDGE_SECRET via `npx wrangler secret put PRISMUV_EDGE_SECRET` and deploy the Worker.",
                f"Verify `{sdk_url}` returns ~8KB live JS (not mode:'fail_open') using Verify Tag.",
            ],
            "ai_prompt": (
                f"In this Cloudflare Worker repo for {host} (site_id={site_id}), ensure wrangler.jsonc defines "
                '"vars": { "PRISMUV_UPSTREAM": "https://prismuv.com" }, verify /_t/f.js proxies to ${PRISMUV_UPSTREAM}/f.js, '
                "redeploy with wrangler, and confirm POST /v1/sites/{site_id}/verify-install returns sdk_live=true."
            ).replace("{site_id}", site_id),
            "code_snippet": json.dumps(
                {"vars": {"PRISMUV_UPSTREAM": "https://prismuv.com"}},
                indent=2,
            ),
        }

    return {
        "fingerprint": _fp("sdk_health", "tag_or_sdk_missing"),
        "category": "sdk_health",
        "priority": "P0",
        "status": "open",
        "target_path": "/",
        "title": "PrismUV tracking script missing or unreachable on homepage",
        "summary": str(install_check.get("message") or f"Could not verify live SDK bundle on https://{host}/."),
        "expected_impact": "Enables visitor, conversion, and JS crash collection",
        "evidence": {
            "url": install_check.get("url"),
            "status_code": install_check.get("status_code"),
            "has_script": install_check.get("has_script"),
            "has_site_attr": install_check.get("has_site_attr"),
            "sdk_live": install_check.get("sdk_live"),
        },
        "action_steps": [
            f"Add `<script defer src=\"https://prismuv.com/s/{site_id}/prismuv.js\"></script>` to the root `<head>` or layout.",
            "Deploy the frontend bundle and verify HTTP 200 on the script URL.",
            "Run Verify Tag in PrismUV Install & Export to confirm `sdk_live: true`.",
        ],
        "ai_prompt": (
            f"Add PrismUV tracking `<script defer src=\"https://prismuv.com/s/{site_id}/prismuv.js\"></script>` to "
            f"the root layout of {host}, rebuild, and confirm POST /v1/sites/{site_id}/verify-install returns verified=true."
        ),
        "code_snippet": f'<script defer src="https://prismuv.com/s/{site_id}/prismuv.js"></script>',
    }


_LOCALE_SEGMENT_PREFIXES = {"de", "es", "fr", "ja", "pt", "zh", "ko", "it", "ru", "ar", "nl", "en"}
_UTILITY_SKIP_PATHS = {
    "/about",
    "/privacy",
    "/terms",
    "/contact",
    "/login",
    "/signup",
    "/editorial-policy",
    "/methodology",
    "/settings",
    "/billing",
}


def _is_homepage_audit(audit: dict[str, Any] | None) -> bool:
    if not audit:
        return False
    p = str(audit.get("path") or "/").strip() or "/"
    return p == "/"


def _is_locale_prefixed_path(path: str) -> bool:
    clean = str(path or "").strip().split("?", 1)[0].split("#", 1)[0].strip("/")
    if not clean:
        return False
    first = clean.split("/", 1)[0].lower()
    return first in _LOCALE_SEGMENT_PREFIXES


def _build_llms_txt(
    site: dict[str, Any],
    *,
    geo_audit: dict[str, Any] | None,
    keywords: list[dict[str, Any]],
    pages: list[dict[str, Any]],
    gsc_queries: list[dict[str, Any]] | None = None,
) -> str:
    host = _primary_host(site)
    name = site.get("name") or host
    hp_audit = geo_audit if _is_homepage_audit(geo_audit) else None
    desc = (
        (hp_audit or {}).get("meta_description")
        or (hp_audit or {}).get("title")
        or f"{name} ({host}) web utilities and interactive resources."
    )

    gsc_page_stats: dict[str, list[int]] = {}
    for row in gsc_queries or []:
        p = str(row.get("page") or "/").strip()
        if not p.startswith("/"):
            p = f"/{p}"
        st = gsc_page_stats.setdefault(p, [0, 0])
        st[0] += int(row.get("clicks") or 0)
        st[1] += int(row.get("impressions") or 0)
    gsc_paths = [
        p
        for p, _ in sorted(
            gsc_page_stats.items(),
            key=lambda kv: (-kv[1][0], -kv[1][1], kv[0]),
        )
    ]
    kw_paths = [str(k.get("target_path") or "") for k in keywords if k.get("target_path")]
    top_pages = [str(p.get("path") or "") for p in pages if p.get("path")]

    canonical_paths: list[str] = ["/"]
    locale_paths: list[str] = []
    seen_paths: set[str] = {"/"}
    for raw_p in [*gsc_paths, *kw_paths, *top_pages]:
        p = raw_p.strip()
        if not p:
            continue
        if not p.startswith("/"):
            p = f"/{p}"
        if p in seen_paths or p.lower() in _UTILITY_SKIP_PATHS:
            continue
        seen_paths.add(p)
        if _is_locale_prefixed_path(p):
            locale_paths.append(p)
        else:
            canonical_paths.append(p)

    merged_paths = (canonical_paths + locale_paths)[:10]

    lines = [
        f"# {name}",
        "",
        f"> {desc}",
        "",
        "## Primary Pages",
    ]
    for p in merged_paths:
        lines.append(f"- https://{host}{p}")
    if keywords:
        lines.extend(["", "## Core Capabilities & Topics"])
        for kw in keywords[:10]:
            lines.append(f"- {kw['keyword']} (`https://{host}{kw.get('target_path') or '/'}`)")
    lines.extend([
        "",
        "## AI Search & Indexing Policy",
        "- OAI-SearchBot, ChatGPT-User, ClaudeBot, PerplexityBot, and Googlebot are permitted for public landing and tool pages.",
    ])
    return "\n".join(lines) + "\n"


_PAA_OFFTOPIC_RE = re.compile(
    r"\b(definition of|figurative meaning|symbolize|etymology|pronounce|in your vision|in physics|in geometry|in optics|opticals? in)\b",
    re.IGNORECASE,
)
_COMPARISON_KW_RE = re.compile(
    r"\b(alternative|alternatives|vs|versus|compare|comparison|competitor|competitors)\b",
    re.IGNORECASE,
)
_PAA_STOPWORDS = {
    "what", "is", "are", "the", "a", "an", "in", "of", "for", "to", "do", "does",
    "how", "why", "can", "my", "your", "with", "and", "or", "on", "be", "best",
    "free", "top", "good", "online", "web", "site", "website", "using", "used",
    "mean", "meant", "meaning", "two", "main", "types",
}


def _norm_tokens(text: str) -> set[str]:
    tokens: set[str] = set()
    for raw in re.findall(r"[a-z0-9]+", (text or "").lower()):
        if len(raw) < 3 or raw in _PAA_STOPWORDS:
            continue
        tokens.add(raw)
        if raw.endswith("s") and len(raw) > 4:
            tokens.add(raw[:-1])
    return tokens


def _extract_relevant_paa_pairs(
    site: dict[str, Any],
    keywords: list[dict[str, Any]],
    geo_audit: dict[str, Any] | None = None,
) -> list[dict[str, str]]:
    host = _primary_host(site)
    name = site.get("name") or host

    topic_tokens: set[str] = set()
    for k in keywords:
        kw_txt = str(k.get("keyword") or "").strip()
        if " " in kw_txt:
            topic_tokens |= _norm_tokens(kw_txt)
    if geo_audit:
        topic_tokens |= _norm_tokens(str(geo_audit.get("title") or ""))
        topic_tokens |= _norm_tokens(str(geo_audit.get("meta_description") or ""))

    ordered_kws = sorted(
        keywords,
        key=lambda k: (
            1 if " " in str(k.get("keyword") or "").strip() else 0,
            int(k.get("search_volume") or 0),
            float(k.get("cpc_usd") or 0),
        ),
        reverse=True,
    )

    seen_q: set[str] = set()
    qa_pairs: list[dict[str, str]] = []
    for kw in ordered_kws:
        kw_str = str(kw.get("keyword") or "").strip()
        kw_path = str(kw.get("target_path") or "/")
        is_single_word = " " not in kw_str
        for item in kw.get("paa_questions") or []:
            q = str(item.get("question") or "").strip()
            if not q or q.lower() in seen_q:
                continue
            if _PAA_OFFTOPIC_RE.search(q):
                continue
            q_tokens = _norm_tokens(q)
            if is_single_word and kw_str.lower() not in q.lower() and not (q_tokens & topic_tokens):
                continue
            seen_q.add(q.lower())
            ans = str(item.get("snippet") or "").strip() or (
                f"{name} addresses {kw_str} on https://{host}{kw_path} with verified live metrics and documentation."
            )
            qa_pairs.append({"question": q, "answer": ans})
            if len(qa_pairs) >= 6:
                return qa_pairs
    return qa_pairs


def _build_faq_jsonld(
    site: dict[str, Any],
    keywords: list[dict[str, Any]],
    geo_audit: dict[str, Any] | None = None,
) -> tuple[str, list[dict[str, str]]]:
    host = _primary_host(site)
    name = site.get("name") or host
    qa_pairs = _extract_relevant_paa_pairs(site, keywords, geo_audit=geo_audit)

    if not qa_pairs:
        for kw in keywords[:3]:
            topic = str(kw.get("keyword") or "").strip()
            if not topic:
                continue
            qa_pairs.append({
                "question": f"How does {name} handle {topic}?",
                "answer": f"Visit https://{host}{kw.get('target_path') or '/'} to explore {topic} cleanly without heavyweight setup.",
            })

    if not qa_pairs:
        qa_pairs.append({
            "question": f"What does {name} offer?",
            "answer": f"{name} provides fast, privacy-respecting web capabilities accessible directly at https://{host}/.",
        })

    payload = {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        "mainEntity": [
            {
                "@type": "Question",
                "name": item["question"],
                "acceptedAnswer": {"@type": "Answer", "text": item["answer"]},
            }
            for item in qa_pairs
        ],
    }
    snippet = '<script type="application/ld+json">\n' + json.dumps(payload, indent=2, ensure_ascii=False) + "\n</script>"
    return snippet, qa_pairs


def _build_app_jsonld(
    site: dict[str, Any],
    *,
    geo_audit: dict[str, Any] | None,
    keywords: list[dict[str, Any]],
) -> str:
    host = _primary_host(site)
    name = site.get("name") or host
    hp_audit = geo_audit if _is_homepage_audit(geo_audit) else None
    desc = (
        (hp_audit or {}).get("meta_description")
        or f"{name} online web application available at https://{host}/."
    )
    payload: dict[str, Any] = {
        "@context": "https://schema.org",
        "@type": "SoftwareApplication",
        "name": name,
        "url": f"https://{host}/",
        "applicationCategory": "WebApplication",
        "operatingSystem": "Web Browser",
        "description": desc,
        "offers": {"@type": "Offer", "price": "0", "priceCurrency": "USD"},
    }
    if keywords:
        payload["keywords"] = ", ".join(str(k["keyword"]) for k in keywords[:8] if k.get("keyword"))
    return '<script type="application/ld+json">\n' + json.dumps(payload, indent=2, ensure_ascii=False) + "\n</script>"


def _build_llms_full_txt(
    site: dict[str, Any],
    *,
    geo_audit: dict[str, Any] | None,
    keywords: list[dict[str, Any]],
    pages: list[dict[str, Any]],
    sitemap_run: dict[str, Any] | None = None,
) -> str:
    host = _primary_host(site)
    name = site.get("name") or host
    hp_audit = geo_audit if _is_homepage_audit(geo_audit) else None
    desc = (
        (hp_audit or {}).get("meta_description")
        or (hp_audit or {}).get("title")
        or f"{name} ({host}) web utilities and interactive resources."
    )
    lines = [
        f"# {name} — Full Site Catalog (llms-full.txt)",
        "",
        f"> {desc}",
        "",
        f"Canonical Domain: https://{host}/",
        "",
        "## Page-by-Page Reference",
    ]

    sm_pages = [
        p for p in ((sitemap_run or {}).get("pages") or [])
        if int(p.get("status_code") or 0) in range(200, 400) or not p.get("status_code")
    ]
    if sm_pages:
        sorted_pages = sorted(sm_pages, key=lambda p: str(p.get("path") or "/"))
        for pg in sorted_pages[:50]:
            p_path = str(pg.get("path") or "/")
            p_url = str(pg.get("url") or f"https://{host}{p_path}")
            p_title = str(pg.get("title") or pg.get("h1") or p_path).strip()
            lines.extend(["", f"### {p_title}", f"- URL: {p_url}"])
            if pg.get("meta_description"):
                lines.append(f"- Summary: {pg['meta_description']}")
            if pg.get("h1") and pg["h1"] != p_title:
                lines.append(f"- Heading: {pg['h1']}")
            if pg.get("h2s"):
                lines.append(f"- Sections: {', '.join(str(h) for h in pg['h2s'][:4])}")
            lines.append(
                f"- SSR Depth: {int(pg.get('word_count') or 0)} words | Schema: {', '.join(pg.get('schema_types') or []) or 'None'}"
            )
    else:
        for pg in pages[:12]:
            p_path = str(pg.get("path") or "/")
            lines.extend(["", f"### {p_path}", f"- URL: https://{host}{p_path}"])
            if pg.get("clean_uv"):
                lines.append(f"- Monthly Human Visitors: {pg['clean_uv']}")

    if keywords:
        lines.extend(["", "## Key Topics & Capabilities"])
        for kw in keywords[:12]:
            lines.append(f"- **{kw['keyword']}**: https://{host}{kw.get('target_path') or '/'}")

    return "\n".join(lines) + "\n"


def generate_geo_assets(
    site: dict[str, Any],
    *,
    geo_audit: dict[str, Any] | None = None,
    keywords: list[dict[str, Any]] | None = None,
    pages: list[dict[str, Any]] | None = None,
    sitemap_run: dict[str, Any] | None = None,
    gsc_queries: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Generate ready-to-deploy llms.txt, llms-full.txt and JSON-LD assets grounded in live keywords & pages."""
    kws = keywords or []
    pgs = pages or []
    llms_txt = _build_llms_txt(
        site,
        geo_audit=geo_audit,
        keywords=kws,
        pages=pgs,
        gsc_queries=gsc_queries,
    )
    llms_full_txt = _build_llms_full_txt(
        site,
        geo_audit=geo_audit,
        keywords=kws,
        pages=pgs,
        sitemap_run=sitemap_run,
    )
    json_ld_faq, qa_pairs = _build_faq_jsonld(site, kws, geo_audit=geo_audit)
    json_ld_app = _build_app_jsonld(site, geo_audit=geo_audit, keywords=kws)
    host = _primary_host(site)
    ai_apply_prompt = (
        f"Update {host} SEO & AI Search readiness using these generated assets:\n"
        "1. Write `public/llms.txt` and `public/llms-full.txt` using the blocks below.\n"
        "2. Add the SoftwareApplication and FAQPage `<script type=\"application/ld+json\">` tags to the root/landing SSR HTML and mirror the FAQ questions as visible H2/Q&A sections so AI engines and users see identical answers.\n"
        "3. Rebuild, deploy, and re-run POST /v1/sites/{site_id}/geo/audit to verify score improvement."
    ).replace("{site_id}", site["site_id"])

    checks = {
        str(c.get("id") or ""): c
        for c in ((geo_audit or {}).get("checks") or [])
        if isinstance(c, dict)
    }
    llms_chk = checks.get("llms_txt")
    schema_chk = checks.get("json_ld")
    has_llms_txt = bool(llms_chk and _check_passed(llms_chk))
    has_json_ld = bool(
        (schema_chk and _check_passed(schema_chk))
        or ((geo_audit or {}).get("schema_types") or [])
    )

    return {
        "site_id": site["site_id"],
        "domain": host,
        "llms_txt": llms_txt,
        "llms_full_txt": llms_full_txt,
        "json_ld_faq": json_ld_faq,
        "json_ld_app": json_ld_app,
        "ai_apply_prompt": ai_apply_prompt,
        "source_counts": {
            "keywords": len(kws),
            "paa_questions": len(qa_pairs),
            "pages": len(pgs),
            "sitemap_pages": len((sitemap_run or {}).get("pages") or []),
            "has_geo_audit": geo_audit is not None,
        },
        "existing_status": {
            "has_llms_txt": has_llms_txt,
            "has_json_ld": has_json_ld,
            "audit_path": (geo_audit or {}).get("path") or None,
            "audit_score": (geo_audit or {}).get("overall_score"),
        },
    }


def synthesize_growth_recommendations(
    site: dict[str, Any],
    *,
    overview: dict[str, Any],
    pages: list[dict[str, Any]],
    geo_audits: list[dict[str, Any]],
    keywords: list[dict[str, Any]],
    gsc_queries: list[dict[str, Any]],
    errors: list[dict[str, Any]],
    install_check: dict[str, Any] | None = None,
    sitemap_run: dict[str, Any] | None = None,
    ai_visibility: dict[str, Any] | None = None,
) -> list[dict[str, Any]]:
    """Convert telemetry, GEO audits, SERP/CPC, GSC quick wins & JS crashes into actionable work orders."""
    site_id = site["site_id"]
    host = _primary_host(site)
    tasks: list[dict[str, Any]] = []
    latest_audit = geo_audits[0] if geo_audits else None

    if install_check is not None:
        sdk_task = build_sdk_health_task(site, install_check)
        if sdk_task:
            tasks.append(sdk_task)

    # 2. GEO Citability & robots.txt / Schema / llms.txt
    if latest_audit is None:
        tasks.append({
            "fingerprint": _fp("geo", "run_initial_audit"),
            "category": "geo_citability",
            "priority": "P2",
            "status": "open",
            "target_path": "/",
            "title": "Run initial 100-pt Live GEO Audit for AI crawler & schema baseline",
            "summary": f"No live GEO audit has been stored yet for {host}. Running one checks GPTBot/ClaudeBot access, llms.txt, JSON-LD, and SSR word density.",
            "expected_impact": "Establishes AI Search citation baseline",
            "evidence": {"url": f"https://{host}/"},
            "action_steps": [
                "Open Search & GEO and click Run Live GEO Audit (100-pt Check).",
                "Re-scan Growth Copilot once the audit completes to unpack page fixes.",
            ],
            "ai_prompt": f"Run POST /v1/sites/{site_id}/geo/audit for https://{host}/ and address every failed check.",
            "code_snippet": "",
        })
    else:
        bot_access = latest_audit.get("bot_access") or {}
        blocked_bots = [bot for bot, status in bot_access.items() if str(status).lower() == "blocked"]
        if blocked_bots:
            bot_rules = "\n".join(f"User-agent: {b}\nAllow: /" for b in blocked_bots)
            tasks.append({
                "fingerprint": _fp("geo", "blocked_bots"),
                "category": "geo_citability",
                "priority": "P0",
                "status": "open",
                "target_path": latest_audit.get("path") or "/robots.txt",
                "title": f"Unblock {len(blocked_bots)} AI & search crawler(s) in robots.txt",
                "summary": f"robots.txt is currently blocking: {', '.join(blocked_bots)}. Blocked crawlers cannot index your pages for ChatGPT, Claude, or Perplexity answers.",
                "expected_impact": "Unlocks AI Search crawling and referrals",
                "evidence": {"blocked_bots": blocked_bots, "audit_url": latest_audit.get("url")},
                "action_steps": [
                    "Update `robots.txt` to allow public tool and landing paths for blocked bots.",
                    "Deploy and re-run Live GEO Audit to verify `allowed` status.",
                ],
                "ai_prompt": f"Update robots.txt on {host} so {', '.join(blocked_bots)} are explicitly allowed on `/` and public pages.",
                "code_snippet": bot_rules,
            })

        checks = {str(c.get("id") or ""): c for c in (latest_audit.get("checks") or []) if isinstance(c, dict)}
        assets = generate_geo_assets(
            site,
            geo_audit=latest_audit,
            keywords=keywords,
            pages=pages,
            gsc_queries=gsc_queries,
        )
        llms_check = checks.get("llms_txt")
        if llms_check and not _check_passed(llms_check):
            tasks.append({
                "fingerprint": _fp("geo", "missing_llms_txt"),
                "category": "geo_citability",
                "priority": "P1",
                "status": "open",
                "target_path": "/llms.txt",
                "title": "Publish /llms.txt so AI assistants can discover your site pages accurately",
                "summary": "Live GEO Audit did not find a valid `/llms.txt` index on this domain.",
                "expected_impact": "+10 GEO points & clearer AI answer links",
                "evidence": {"detail": llms_check.get("detail", ""), "audit_score": latest_audit.get("overall_score")},
                "action_steps": [
                    "Save the generated `llms.txt` snippet at `/public/llms.txt` (or static root).",
                    "Verify `https://" + host + "/llms.txt` returns HTTP 200.",
                ],
                "ai_prompt": f"Create `public/llms.txt` on {host} with the Markdown index below so AI search engines accurately summarize all core pages.",
                "code_snippet": assets["llms_txt"],
            })

        schema_check = checks.get("json_ld")
        schema_missing = (
            not _check_passed(schema_check)
            if schema_check is not None
            else not (latest_audit.get("schema_types") or [])
        )
        if schema_missing:
            tasks.append({
                "fingerprint": _fp("geo", "missing_schema"),
                "category": "geo_citability",
                "priority": "P1",
                "status": "open",
                "target_path": latest_audit.get("path") or "/",
                "title": "Add SoftwareApplication + FAQPage JSON-LD structured data",
                "summary": f"Rich structured schema was missing on {latest_audit.get('path') or '/'}. Search engines and LLMs rely on JSON-LD to parse product capabilities and FAQs.",
                "expected_impact": "+15 GEO points & rich Google snippets",
                "evidence": {"schema_types": latest_audit.get("schema_types") or [], "audit_score": latest_audit.get("overall_score")},
                "action_steps": [
                    "Inject the SoftwareApplication JSON-LD block into your root/page `<head>` SSR output.",
                    "Re-run Live GEO Audit to confirm JSON-LD detection.",
                ],
                "ai_prompt": f"Inject the SoftwareApplication JSON-LD script below into SSR `<head>` on {host} (`{latest_audit.get('path') or '/'}`).",
                "code_snippet": assets["json_ld_app"],
            })

        meta_chk = next((checks.get(k) for k in ("meta_desc", "meta_description") if k in checks), None)
        meta_label = str((meta_chk or {}).get("label") or "").lower()
        meta_detail = str((meta_chk or {}).get("detail") or "").lower()
        meta_suboptimal = "suboptimal" in meta_label or "chars" in meta_detail or bool(latest_audit.get("meta_description"))
        meta_title = (
            "Tighten SSR meta description to 50–170 chars"
            if meta_suboptimal
            else "Add a compelling SSR meta description (~140–160 chars)"
        )

        title_chk = checks.get("title_tag")
        title_title = (
            "Tighten SSR <title> length to 20–70 chars"
            if latest_audit.get("title")
            else "Add a descriptive SSR <title> tag (20–70 chars)"
        )

        for check_keys, canonical_id, prio, title, msg in [
            (("title_tag",), "title_tag", "P2", title_title, "Search titles outside 20–70 chars may truncate in SERPs and AI cards."),
            (("meta_desc", "meta_description"), "meta_description", "P1", meta_title, "Missing or suboptimal meta description reduces search click-through rate."),
            (("ssr_words",), "ssr_words", "P1", "Expand SSR above-the-fold prose & FAQ copy (150+ tokens)", "Current HTML word count is thin for AI summarization and Google relevance."),
            (("h1_structure", "h1_tag"), "h1_tag", "P2", "Add a single clear H1 heading in SSR HTML", "Landing HTML H1 structure should have one concise descriptive heading."),
        ]:
            chk = next((checks.get(k) for k in check_keys if k in checks), None)
            if chk and not _check_passed(chk):
                tasks.append({
                    "fingerprint": _fp("geo", f"check_{canonical_id}"),
                    "category": "geo_citability",
                    "priority": prio,
                    "status": "open",
                    "target_path": latest_audit.get("path") or "/",
                    "title": title,
                    "summary": f"{msg} Audit detail: {chk.get('detail') or 'needs attention'}.",
                    "expected_impact": "Higher search CTR & GEO citability score",
                    "evidence": {"check": canonical_id, "detail": chk.get("detail"), "word_count": latest_audit.get("word_count")},
                    "action_steps": [
                        f"Update `{latest_audit.get('path') or '/'}` SSR template metadata / semantic content.",
                        "Deploy and re-run Live GEO Audit to confirm pass.",
                    ],
                    "ai_prompt": f"Update SSR HTML on `{host}{latest_audit.get('path') or '/'}` to resolve `{canonical_id}` ({chk.get('detail')}).",
                    "code_snippet": "",
                })

    # 3. GSC Quick Wins (#4–#20 positions) + Rising Queries (#20–#35) fallback
    quick_wins = [q for q in gsc_queries if q.get("quick_win")]
    quick_wins.sort(key=lambda q: int(q.get("impressions") or 0), reverse=True)
    selected_gsc: list[dict[str, Any]] = list(quick_wins[:3])
    if len(selected_gsc) < 3:
        seen_pairs = {(str(q.get("page") or "/"), str(q.get("query") or "").lower()) for q in selected_gsc}
        rising = [
            q
            for q in gsc_queries
            if (
                q.get("opportunity_tier") == "rising"
                or (20.0 < float(q.get("position") or 0.0) <= 35.0 and int(q.get("impressions") or 0) >= 3)
            )
            and (str(q.get("page") or "/"), str(q.get("query") or "").lower()) not in seen_pairs
        ]
        rising.sort(key=lambda q: int(q.get("impressions") or 0), reverse=True)
        selected_gsc.extend(rising[: 3 - len(selected_gsc)])

    for qw in selected_gsc:
        q_text = str(qw.get("query") or "")
        q_path = str(qw.get("page") or "/")
        pos = float(qw.get("position") or 0.0)
        imps = int(qw.get("impressions") or 0)
        ctr = qw.get("ctr_pct")
        conv_rate = qw.get("conversion_rate")
        is_rising = pos > 20.0
        tasks.append({
            "fingerprint": _fp("seo_quick_win", f"{q_path}:{q_text.lower()}"),
            "category": "seo_quick_win",
            "priority": "P0" if imps >= 300 else ("P1" if not is_rising else "P2"),
            "status": "open",
            "target_path": q_path,
            "title": (
                f'Push rising query "{q_text}" (#{pos:.1f}) onto Page 1'
                if is_rising
                else f'Push Quick Win query "{q_text}" from #{pos} into Top 3'
            ),
            "summary": (
                f'Google Search Console shows "{q_text}" already receives {imps} impressions at position #{pos} '
                f"({ctr}% CTR) with {conv_rate}% PrismUV conversion rate on `{q_path}`."
            ),
            "expected_impact": (
                f"Est. 2x–3x clicks from {imps} Page 2–3 impressions"
                if is_rising
                else f"Est. 2x–3x clicks on {imps} monthly search impressions"
            ),
            "evidence": {
                "query": q_text,
                "position": pos,
                "impressions": imps,
                "clicks": qw.get("clicks"),
                "ctr_pct": ctr,
                "conversion_rate": conv_rate,
                "opportunity_tier": qw.get("opportunity_tier") or ("rising" if is_rising else "strike_zone"),
            },
            "action_steps": [
                f'Put the exact phrase "{q_text}" cleanly in `<title>`, `<h1>`/`<h2>`, and opening paragraph of `{q_path}`.',
                f"Add 2 concise FAQ questions answering common follow-up intents around `{q_text}` + matching `FAQPage` JSON-LD.",
                "Add internal links from the homepage or category hub using natural descriptive anchor text.",
            ],
            "ai_prompt": (
                f'Optimize `{q_path}` on {host} for the {"rising" if is_rising else "Quick Win"} query "{q_text}" '
                f'(currently Google position #{pos} with {imps} impressions): '
                "refine `<title>`, meta description, H1/H2 structure, add 2 concise FAQs matching search intent without keyword stuffing, and strengthen internal links."
            ),
            "code_snippet": "",
        })

    # 4. Tracked Keyword Coverage Gaps (paid-demand OR low on-page fit <60 even before volume enrichment) & Google PAA FAQ Opportunity
    strong_paths: set[str] = {
        str(k.get("target_path") or "/")
        for k in keywords
        if k.get("last_match_score") is not None and int(k.get("last_match_score") or 0) >= 75
    }
    high_val_kws = []
    for k in keywords:
        vol = int(k.get("search_volume") or 0)
        cpc_val = float(k.get("cpc_usd") or 0.0)
        raw_score = k.get("last_match_score")
        has_paid_demand = vol >= 50 or cpc_val >= 1.0
        is_low_fit = raw_score is not None and int(raw_score) < 60
        if not (has_paid_demand or is_low_fit):
            continue
        if raw_score is not None and int(raw_score) >= 75:
            continue
        k_path = str(k.get("target_path") or "/")
        if has_paid_demand and k_path in strong_paths and raw_score is not None and int(raw_score) >= 40 and vol < 250:
            continue
        high_val_kws.append(k)

    high_val_kws.sort(
        key=lambda k: (
            1 if ((k.get("search_volume") or 0) >= 50 or (k.get("cpc_usd") or 0) >= 1.0) else 0,
            int(k.get("search_volume") or 0),
            float(k.get("cpc_usd") or 0),
            100 - int(k.get("last_match_score") if k.get("last_match_score") is not None else 50),
        ),
        reverse=True,
    )
    claimed_head_paths: set[str] = set(strong_paths)
    for kw in high_val_kws[:3]:
        kw_str = str(kw.get("keyword") or "")
        kw_path = str(kw.get("target_path") or "/")
        vol = int(kw.get("search_volume") or 0)
        cpc = kw.get("cpc_usd")
        score = kw.get("last_match_score")
        sig = kw.get("last_signals") or {}
        missing_parts: list[str] = []
        if score is not None:
            if not sig.get("in_title"):
                missing_parts.append("<title>")
            if not sig.get("in_h1"):
                missing_parts.append("<h1>")
            if not sig.get("in_meta"):
                missing_parts.append("meta description")
            if not sig.get("in_schema"):
                missing_parts.append("JSON-LD schema")
        missing_desc = f" Missing on-page signals: {', '.join(missing_parts)}." if missing_parts else ""
        comps = [str(c.get("domain") or "") for c in (kw.get("top_competitors") or [])[:3] if isinstance(c, dict)]
        cpc_label = f"${cpc:.2f} CPC" if cpc is not None else "On-page alignment"
        is_unmeasured = score is None
        is_comparison = bool(_COMPARISON_KW_RE.search(kw_str))
        is_primary_for_path = (kw_path not in claimed_head_paths) and not (is_comparison and kw_path == "/")
        if is_primary_for_path:
            claimed_head_paths.add(kw_path)

        vol_badge = f"{vol:,}/mo · {cpc_label}" if vol > 0 else f"Page Fit {score}/100"
        if is_unmeasured:
            title_txt = f'Audit & close content gap for "{kw_str}" ({vol_badge})'
            summary_lead = f'Target page `{kw_path}` has not been on-page checked yet for "{kw_str}". '
        elif not is_primary_for_path and is_comparison:
            title_txt = f'Create comparison coverage for "{kw_str}" ({vol_badge})'
            summary_lead = f'Target page `{kw_path}` scored {score}/100 for "{kw_str}".{missing_desc} '
        else:
            title_txt = f'Fix topical alignment for "{kw_str}" ({vol_badge})'
            summary_lead = f'Target page `{kw_path}` scored {score}/100 for "{kw_str}".{missing_desc} '

        if is_primary_for_path:
            first_step = (
                f'Include "{kw_str}" naturally in {", ".join(missing_parts) or "the <title>, <h1>, and opening copy"} on `{kw_path}`.'
            )
            fit_note = f"{score}/100 fit" if score is not None else f"{vol}/mo, {cpc_label}"
            ai_prompt_txt = (
                f'Improve on-page SEO/GEO copy on `{kw_path}` in {host} for target keyword "{kw_str}" ({fit_note}): '
                f"{missing_desc + ' ' if missing_desc else ''}Ensure `<title>`, `<h1>`, `<h2>`, proof bullets, and visible FAQ sections cover the intent cleanly."
            )
        elif is_comparison:
            first_step = f'Do NOT overwrite the primary `<title>`/`<h1>` on `{kw_path}`; add a dedicated `<h2>` comparison section + FAQ for "{kw_str}" (or publish a `/vs/` comparison page).'
            ai_prompt_txt = (
                f'Add comparison coverage on {host} (`{kw_path}` comparison `<h2>` + FAQ or dedicated `/vs/` page) for "{kw_str}" '
                "with an honest side-by-side table without replacing the homepage primary keyword."
            )
        else:
            first_step = f'Keep `<title>`/`<h1>` on `{kw_path}` focused on its primary term and cover "{kw_str}" in a dedicated `<h2>` section, FAQ, or sub-page.'
            fit_note = f"{score}/100 fit" if score is not None else f"{vol}/mo, {cpc_label}"
            ai_prompt_txt = (
                f'Expand SSR copy on `{kw_path}` in {host} with a dedicated `<h2>` section and FAQ answering "{kw_str}" ({fit_note}) cleanly.'
            )

        expected_imp = (
            f"Captures {vol:,}/mo high-intent search demand ({cpc_label})"
            if vol > 0
            else f"Fixes {score}/100 topical alignment gap to lift Google CTR & AI indexing"
        )

        tasks.append({
            "fingerprint": _fp("content_gap", f"kw:{kw_path}:{kw_str.lower()}"),
            "category": "content_gap",
            "priority": "P2" if is_unmeasured else ("P0" if (score is not None and int(score) <= 25 and vol >= 50) else "P1"),
            "status": "open",
            "target_path": kw_path,
            "title": title_txt,
            "summary": (
                summary_lead
                + (f"Top ranking competitors include {', '.join(comps)}." if comps else "Strengthen SSR structure, headings, and FAQ coverage.")
            ),
            "expected_impact": expected_imp,
            "evidence": {
                "keyword": kw_str,
                "search_volume": vol,
                "cpc_usd": cpc,
                "google_rank": kw.get("google_rank"),
                "match_score": score,
                "missing_signals": missing_parts,
                "competitors": comps,
                "is_primary_for_path": is_primary_for_path,
            },
            "action_steps": [
                first_step,
                "Compare top-ranking SERP pages for structure, comparison tables, and clear proof points in SSR HTML.",
                "Run One-Click Free Refresh in Search & AI to verify alignment improves cleanly.",
            ],
            "ai_prompt": ai_prompt_txt,
            "code_snippet": "",
        })

    # Aggregate domain-relevant People Also Ask questions into 1 high-impact FAQ work order
    relevant_paa_pairs = _extract_relevant_paa_pairs(site, keywords, geo_audit=latest_audit)
    if len(relevant_paa_pairs) >= 2:
        paa_snippet, paa_pairs = _build_faq_jsonld(site, keywords, geo_audit=latest_audit)
        tasks.append({
            "fingerprint": _fp("content_gap", "paa_faq_bundle"),
            "category": "content_gap",
            "priority": "P1",
            "status": "open",
            "target_path": keywords[0].get("target_path") or "/",
            "title": f"Turn {len(paa_pairs)} real Google 'People Also Ask' questions into visible FAQ + Schema",
            "summary": "Serper SERP data extracted domain-relevant questions searchers ask around your tracked keywords. Answering them in HTML + FAQPage JSON-LD helps Google featured snippets and AI answers cite your site.",
            "expected_impact": "Boosts AI citations & long-tail search clicks",
            "evidence": {"questions": [q["question"] for q in paa_pairs]},
            "action_steps": [
                "Render these Q&A items cleanly in a visible FAQ accordion/list on the target landing page.",
                "Paste the generated `FAQPage` JSON-LD script into `<head>` so search crawlers parse the exact Q&A pairs.",
            ],
            "ai_prompt": (
                f"Add a visible FAQ section plus the matching FAQPage JSON-LD script below onto `{host}{keywords[0].get('target_path') or '/'}`."
            ),
            "code_snippet": paa_snippet,
        })

    # 5. Open JS Runtime Errors
    open_errs = [e for e in errors if (e.get("status") or "open") == "open"]
    open_errs.sort(key=lambda e: int(e.get("occurrences") or 0), reverse=True)
    for err in open_errs[:3]:
        occ = int(err.get("occurrences") or 1)
        epath = str(err.get("path") or "/")
        emsg = str(err.get("message") or "Unknown JS error")
        rel = str(err.get("release_tag") or "unknown")
        tasks.append({
            "fingerprint": _fp("technical_error", f"{epath}:{err.get('fingerprint') or emsg[:80]}"),
            "category": "technical_error",
            "priority": "P0" if occ >= 5 else "P1",
            "status": "open",
            "target_path": epath,
            "title": f"Fix {occ}x JS crash on {epath}: {emsg[:72]}",
            "summary": f"Observed `{emsg}` ({occ} occurrences, release `{rel}`, browser `{err.get('browser') or 'unknown'}`). Client crashes destroy tool completion & conversion rate.",
            "expected_impact": "Recovers broken tool sessions & conversion rate",
            "evidence": {
                "error_id": err.get("id"),
                "occurrences": occ,
                "release_tag": rel,
                "filename": err.get("filename"),
                "lineno": err.get("lineno"),
            },
            "action_steps": [
                f"Reproduce and guard against `{emsg[:120]}` inside code handling `{epath}`.",
                "Deploy a new release tag and mark the JS error resolved in Errors & Vitals.",
            ],
            "ai_prompt": (
                f"Investigate and fix client JS error `{emsg}` on route `{epath}` (release `{rel}`, "
                f"file `{err.get('filename') or 'unknown'}:{err.get('lineno') or 0}`), add defensive error handling & a regression test."
            ),
            "code_snippet": "",
        })

    # 6. AdGuard IVT Shield upgrade when heavy bot/suspect IVT is detected in shadow/off
    raw_pv = int(overview.get("raw_pv") or 0)
    bot_pv = int(overview.get("bot_pv") or 0)
    suspect_pv = int(overview.get("suspect_pv") or 0)
    ivt_pv = bot_pv + suspect_pv
    ivt_pct = round((ivt_pv / raw_pv) * 100.0, 1) if raw_pv > 0 else 0.0
    purity = float(overview.get("purity_pct") or 100.0)
    if raw_pv >= 20 and ivt_pv >= 5 and ivt_pct >= 15.0 and (site.get("adguard_mode") in ("off", "shadow")):
        tasks.append({
            "fingerprint": _fp("adguard_ivt", "enable_balanced_shield"),
            "category": "adguard_ivt",
            "priority": "P1",
            "status": "open",
            "target_path": "/",
            "title": f"Raise AdGuard from '{site.get('adguard_mode')}' to 'balanced' ({ivt_pct:.1f}% IVT)",
            "summary": (
                f"Detected {ivt_pct:.1f}% IVT ({bot_pv} bot, {suspect_pv} suspect) across {raw_pv} raw hits over 30d "
                f"(Optical Purity {purity:.1f}%). Switching AdGuard from `{site.get('adguard_mode')}` to `balanced` "
                "suppresses ads on confirmed bot sessions while staying Fail-Open."
            ),
            "expected_impact": "Protects AdSense RPM & account standing against IVT",
            "evidence": {
                "ivt_pct": ivt_pct,
                "bot_pv": bot_pv,
                "suspect_pv": suspect_pv,
                "purity_pct": purity,
                "raw_pv": raw_pv,
                "adguard_mode": site.get("adguard_mode"),
            },
            "action_steps": [
                "Open AdGuard & IVT and preview the Balanced vs Strict simulation.",
                "Apply Balanced policy on confirmed automated sessions before enabling high-density AdSense slots.",
            ],
            "ai_prompt": f"Review `/v1/sites/{site_id}/adguard/simulate` on {host} and switch AdGuard policy to `balanced` when ready.",
            "code_snippet": "",
        })

    # 7. High-traffic, low-conversion page funnel leak
    # Directory homepages (`/`) naturally route users to sub-pages before `tool_run_success`,
    # so suppress root `0% conv` false positives whenever site-wide or sub-page conversions occur.
    site_conv = float(overview.get("conversion_rate") or 0.0)
    has_subpage_conv = any(
        str(pg.get("path") or "/") != "/" and float(pg.get("conversion_rate") or 0.0) > 0.0
        for pg in pages
    )
    for p in pages[:10]:
        uv = int(p.get("clean_uv") or 0)
        conv = float(p.get("conversion_rate") or 0.0)
        ppath = str(p.get("path") or "/")
        if ppath == "/" and (site_conv >= 15.0 or has_subpage_conv):
            continue
        if uv >= 10 and conv < 15.0:
            tasks.append({
                "fingerprint": _fp("content_gap", f"conv_leak:{ppath}"),
                "category": "content_gap",
                "priority": "P2",
                "status": "open",
                "target_path": ppath,
                "title": f"Improve primary CTA & sample flow on {ppath} ({uv} UV · {conv}% conv)",
                "summary": f"`{ppath}` attracted {uv} verified humans over 30d, but only {conv}% completed `{site.get('primary_goal_event') or 'primary goal'}`.",
                "expected_impact": "Turns existing human visits into goal completions",
                "evidence": {"clean_uv": uv, "conversion_rate": conv, "avg_duration_ms": p.get("avg_duration_ms")},
                "action_steps": [
                    f"Add a 1-click sample file or clearer above-the-fold CTA on `{ppath}`.",
                    "Confirm `window.prismuv?.('event', ...)` fires reliably on tool completion.",
                ],
                "ai_prompt": f"Audit UX conversion friction on `{host}{ppath}` (currently {conv}% conversion across {uv} clean humans): tighten above-the-fold CTA and ensure conversion event fires on success.",
                "code_snippet": "",
            })
            break

    # 8. Site-Wide Sitemap Batch GEO Defects (Missing Schema / Thin SSR / Duplicate Meta or Titles)
    if sitemap_run and int(sitemap_run.get("pages_audited") or 0) > 0:
        miss_schema = int(sitemap_run.get("missing_schema_count") or 0)
        thin_ssr = int(sitemap_run.get("thin_ssr_count") or 0)
        dup_t = int(sitemap_run.get("duplicate_titles_count") or 0)
        dup_m = int(sitemap_run.get("duplicate_metas_count") or 0)
        sm_avg = int(sitemap_run.get("avg_score") or 0)
        if miss_schema > 0 or thin_ssr > 0 or dup_t > 0 or dup_m > 0:
            offenders = [
                pg for pg in (sitemap_run.get("pages") or [])
                if pg.get("issues") and int(pg.get("score") or 100) < 90
            ][:5]
            offender_paths = [f"{pg.get('path') or '/'} ({pg.get('score')}/100)" for pg in offenders]
            tasks.append({
                "fingerprint": _fp("sitemap_geo", "site_wide_sitemap_audit"),
                "category": "sitemap_geo",
                "priority": "P0" if sm_avg < 55 else "P1",
                "status": "open",
                "target_path": offenders[0].get("path") or "/" if offenders else "/sitemap.xml",
                "title": f"Fix site-wide GEO gaps across {sitemap_run['pages_audited']} sitemap pages (avg {sm_avg}/100)",
                "summary": (
                    f"Sitemap batch scan found {miss_schema} page(s) missing JSON-LD, {thin_ssr} thin SSR (<150w), "
                    f"{dup_t} duplicate title(s), and {dup_m} duplicate meta description(s)."
                    + (f" Worst pages: {', '.join(offender_paths)}." if offender_paths else "")
                ),
                "expected_impact": "Lifts entire site's Google & LLM indexing surface instead of just the homepage",
                "evidence": {
                    "avg_score": sm_avg,
                    "pages_audited": sitemap_run.get("pages_audited"),
                    "missing_schema_count": miss_schema,
                    "thin_ssr_count": thin_ssr,
                    "duplicate_titles_count": dup_t,
                    "duplicate_metas_count": dup_m,
                    "worst_pages": offender_paths,
                },
                "action_steps": [
                    "Add unique `<title>` (20–70 chars) and `<meta name=\"description\">` (50–170 chars) per dynamic route.",
                    "Inject page-level JSON-LD (`SoftwareApplication` / `FAQPage` / `HowTo`) and 150+ SSR guide words on worst offending routes.",
                    "Re-run Site-Wide Sitemap GEO Scan and publish updated `public/llms-full.txt`.",
                ],
                "ai_prompt": (
                    f"Fix site-wide SSR SEO/GEO defects on {host} across these lowest-scoring sitemap routes: "
                    f"{', '.join(offender_paths) or '/sitemap.xml'} "
                    f"({miss_schema} missing JSON-LD, {thin_ssr} thin SSR <150w, {dup_t} duplicate titles, {dup_m} duplicate metas). "
                    "Ensure unique titles/descriptions, SSR structured data, and semantic H2/FAQ sections."
                ),
                "code_snippet": "",
            })

    # 9. AI Answer Citation Gaps & Third-Party Authority Opportunities
    if ai_visibility and int(ai_visibility.get("checked_prompts") or 0) >= 1:
        uncited_prompts = [
            p for p in (ai_visibility.get("prompts") or [])
            if p.get("last_checked_at") and not p.get("last_cited")
        ]
        if uncited_prompts:
            sample_prompts = [p["prompt"] for p in uncited_prompts[:4]]
            top_comps = [c["domain"] for c in (ai_visibility.get("top_competitors") or [])[:4]]
            top_tp = [t["domain"] for t in (ai_visibility.get("top_third_party_sources") or [])[:4]]
            cit_rate = float(ai_visibility.get("citation_rate_pct") or 0.0)
            tasks.append({
                "fingerprint": _fp("ai_citation_gap", "uncited_buyer_prompts"),
                "category": "ai_citation_gap",
                "priority": "P1",
                "status": "open",
                "target_path": "/",
                "title": f"Win AI citations for {len(uncited_prompts)} un-cited buyer prompt(s) ({cit_rate:.0f}% citation rate)",
                "summary": (
                    f"Google AI Overview / Answer probes show {host} is not yet cited on: {'; '.join(sample_prompts)}. "
                    + (f"Cited competitors: {', '.join(top_comps)}. " if top_comps else "")
                    + (f"3rd-party authority sources cited: {', '.join(top_tp)}." if top_tp else "")
                ),
                "expected_impact": "Captures zero-click Google AI Overview & ChatGPT/Perplexity citations",
                "evidence": {
                    "citation_rate_pct": cit_rate,
                    "mention_rate_pct": ai_visibility.get("mention_rate_pct"),
                    "uncited_prompts": sample_prompts,
                    "top_competitors": top_comps,
                    "top_third_party_sources": top_tp,
                },
                "action_steps": [
                    "Publish dedicated comparison / vs pages and structured FAQ answers targeting the exact un-cited prompts.",
                    "Mirror comparison facts in `public/llms-full.txt` and `FAQPage` JSON-LD.",
                    "Participate in cited third-party communities (Reddit, GitHub, Product Hunt, G2) where AI engines pull consensus.",
                ],
                "ai_prompt": (
                    f"Create SSR comparison + FAQ landing sections on {host} targeting these un-cited buyer prompts: "
                    f"{'; '.join(sample_prompts)}. Highlight clear factual benchmarks vs {', '.join(top_comps) or 'incumbents'} "
                    "using HTML comparison tables and FAQPage JSON-LD."
                ),
                "code_snippet": "",
            })

    return tasks


def evaluate_site_keywords_on_page(
    repo: Any,
    site: dict[str, Any],
    *,
    max_paths: int = 12,
    timeout: float = 5.0,
) -> int:
    """Refresh on-page topical fit scores for a site's tracked keywords with path-level deduplication ($0 SERP cost)."""
    host = _primary_host(site)
    site_id = site["site_id"]
    kw_rows = repo.list_site_keywords(site_id, period="30d")
    if not kw_rows:
        return 0

    # Prioritize unchecked and lowest-fit paths first so interactive refreshes stay fast and high-impact.
    ordered_rows = sorted(
        kw_rows,
        key=lambda r: (
            0 if r.get("last_match_score") is None else 1,
            int(r.get("last_match_score") if r.get("last_match_score") is not None else 0),
        ),
    )
    unique_paths: list[str] = []
    for row in ordered_rows:
        p = str(row.get("target_path") or "/")
        if not p.startswith("/"):
            p = f"/{p}"
        if p not in unique_paths:
            unique_paths.append(p)
        if len(unique_paths) >= max_paths:
            break

    parsed_cache: dict[str, dict[str, Any] | None] = {}
    for p in unique_paths:
        try:
            url = validate_public_http_url(f"https://{host}{p}")
            resp = safe_http_request(
                "GET",
                url,
                headers={"User-Agent": "PrismUV-GEO-Auditor/2.0 (+https://prismuv.com)"},
                timeout=timeout,
            )
            parsed_cache[p] = parse_html_for_geo(resp.text) if resp.status_code < 400 else None
        except Exception:
            parsed_cache[p] = None

    checked = 0
    for row in kw_rows:
        p = str(row.get("target_path") or "/")
        if not p.startswith("/"):
            p = f"/{p}"
        parsed = parsed_cache.get(p)
        if not parsed:
            continue
        ev = evaluate_keyword_on_page(row["keyword"], parsed)
        repo.save_keyword_snapshot(
            row["id"],
            site_id,
            match_score=ev["match_score"],
            signals=ev,
            metrics=row,
        )
        checked += 1
    return checked
