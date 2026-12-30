# prismuv-mcp

[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-derek518-prismuv-0d0d5833/badge.svg)](https://www.tensorblock.co/mcp/servers/github-derek518-prismuv-0d0d5833)

Official 36-tool Model Context Protocol (MCP) server for **PrismUV** — privacy-first web analytics, 3-layer invalid-traffic (IVT) separation, Fail-Open AdGuard defense, AI crawler edge telemetry (`OAI-SearchBot`, `GPTBot`, `ClaudeBot`, `PerplexityBot`), Sitemap GEO audits, Google AI Overview & ChatGPT citation tracking, Growth Copilot work orders, and Creem/Stripe verified RPV attribution.

- Docs & API Reference: https://prismuv.com/docs
- Free Live GEO Audit Tool: https://prismuv.com/geo-audit
- Free Full-Site `llms.txt` Generator: https://prismuv.com/llms-txt-generator
- Glama MCP Directory & Inspector: https://glama.ai/mcp/servers/derek518/prismuv

## Quick Setup (Claude Code / Cursor / Windsurf / OpenAI Codex CLI)

Create a scoped API token in **PrismUV -> Settings -> API Tokens** (`prism_live_...`), then add:

```json
{
  "mcpServers": {
    "prismuv": {
      "command": "npx",
      "args": ["-y", "prismuv-mcp"],
      "env": {
        "PRISMUV_API_URL": "https://prismuv.com",
        "PRISMUV_TOKEN": "prism_live_YOUR_TOKEN"
      }
    }
  }
}
```

Or invoke locally from a cloned repository:

```json
{
  "mcpServers": {
    "prismuv": {
      "command": "node",
      "args": ["/ABS/PATH/TO/prismuv/mcp/index.mjs"],
      "env": {
        "PRISMUV_API_URL": "https://prismuv.com",
        "PRISMUV_TOKEN": "prism_live_YOUR_TOKEN"
      }
    }
  }
}
```

### Environment Variables

| Variable | Required | Default | Description |
|---|---|---|---|
| `PRISMUV_TOKEN` | Yes | — | Scoped API token (`read` or `write`) from Settings -> API Tokens |
| `PRISMUV_API_URL` | No | `https://prismuv.com` | Your Cloud or Self-Hosted PrismUV origin |

## Included 36 MCP Tools

| Category | Tools |
|---|---|
| **Fleet & Traffic** | `list_sites`, `create_site`, `get_fleet_overview`, `get_fleet_geo`, `get_site_overview`, `get_realtime`, `get_geo_map`, `get_timeseries`, `get_pages_funnel`, `get_breakdown`, `get_session_timeline`, `run_self_test` |
| **Funnels & Revenue** | `list_funnels`, `get_funnel_report`, `get_revenue_summary` |
| **IVT, AdGuard & Errors** | `get_traffic_quality`, `get_adguard_simulation`, `get_js_errors` |
| **GEO & AI Citations** | `get_ai_crawlers`, `run_geo_audit`, `get_geo_audits`, `run_sitemap_geo_audit`, `get_geo_trend`, `run_ai_citation_check`, `get_ai_visibility_report`, `generate_geo_assets` |
| **Keywords & Growth Copilot** | `list_keywords`, `add_keywords`, `check_keywords`, `pull_ranked_keywords`, `enrich_keywords_serp`, `get_gsc_queries`, `get_keyword_history`, `generate_growth_plan`, `list_growth_tasks`, `update_growth_task` |
