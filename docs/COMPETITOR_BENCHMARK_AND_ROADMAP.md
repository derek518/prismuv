# PrismUV 竞品全景对标与 Phase 4–5 护城河升级路线图

> **更新日期**：2026-12-03（PrismUV v3.2.0 已上线：`30` 项 MCP 工具 + DataForSEO / Serper / GSC 搜索情报 + Growth Copilot 闭环 + 每日 `fail_open` SDK 守护）

---

## 一、竞品全景对标矩阵：为什么市场被割裂成了 3 个互不连通的孤岛？

目前海外出海开发者 / SaaS / 工具站运营者想要完整掌控「**真实流量 → 广告防护 → SEO/AI 搜索可见度 → 营收归因**」，被迫购买并拼接 3 套完全割裂的产品（月支出通常在 `$200–$600+`）：

### 1. GEO / AI 搜索可见度赛道（有监测，但无网站内转化闭环）
| 竞品 | 起步定价 | 核心杀手锏 | 主要短板（PrismUV 切入点） |
| :--- | :--- | :--- | :--- |
| **Profound** | 企业定制（已取消低价自助档） | 真实用户 **Prompt Volumes**、接入 Cloudflare/Vercel CDN 的 **Agent Analytics**、FactCheck 纠偏、**AI Marketer** 直连 CMS 发稿 | 极贵（仅企业级）；只看品牌层，不解决独立站/工具站 AdSense 保护与单脚本轻量化 |
| **AthenaHQ** | `$295+/月`（带有限免费体验） | 覆盖 11+ AI 引擎、**ACE 引用预测模型**、Action Center + 智能 `llms.txt` / `robots.txt` 管理 | 定价过高；缺少站内真实人类转化漏斗、RPV 和防作弊风控 |
| **Scrunch AI** | `$250–$300/月` | **AXP (Agent Experience Platform) / Agent Pages**：专门为 AI 爬虫吐出高可读机器版页面 | 同样昂贵；不采集站内真人行为与 JS 崩溃 |
| **Ahrefs Brand Radar** | `$50` 基础包 / `$199–$699/月` | 依托海量搜索词库监测 AI 提及率、引用来源（Citations）与品牌声量（SoV） | 作为重型 SEO 套件附加项，对中小独立站太重且无站内遥测 |
| **Semrush AI Visibility** | `$99+/月`（25 个 Prompt 起，扩容另加约 `$60/月`） | 深度绑定 Semrush 原生词库与内容工作流，每日/周定期追踪指定品牌 Prompt | 按 Prompt 阶梯加价陡峭；无法把 `chatgpt.com` 引流精确归因到单页成交 |
| **Peec AI** | 约 `$95–$495/月` | UI 最干净、竞品对比与实体情感分析极强，适合成长型 SaaS 与代运营团队 | 纯站外“问答探测”，看不到哪篇被 AI 抓、也看不到 AI 带来的人类是否转化 |
| **Otterly.ai** | `$29–$189/月` | 门槛最低的轻量信用点监控，覆盖 ChatGPT / AIO / Perplexity / Copilot | 只有“被提到没有”的结果展示，缺乏可执行的站点修复工单与代码生成 |

### 2. 现代网站统计与增长分析赛道（有流量/收入，但缺少 AI 引用与风控）
| 竞品 | 核心定位 | 行业标杆亮点 | 明显短板 |
| :--- | :--- | :--- | :--- |
| **DataFast** | 独立开发者/SaaS **营收优先分析** | **Stripe / Lemon Squeezy / Paddle / Polar / Shopify 原生归因**、每访客收入（**RPV**）、实时地图上的**访客转化意图评分（Cold→Hot）**、AI 对话问数 + MCP | 无 Edge AI 爬虫监控、无 SEO/GSC/PAA 词库与 GEO 体检、无 AdGuard IVT 拦截 |
| **Rybbit** | 开源轻量版 PostHog | ClickHouse 高并发 + 开箱即用 **Session Replay（会话回放）**、Web Vitals、Error Tracking、`rybbit.identify()` 用户全生命周期旅程 | 不做 GEO/SERP/GSC 搜索情报，也不解决 AdSense 无效流量防护 |
| **Umami** | 成熟开源全能统计 | 无 Cookie 隐私合规、支持 Campaigns、Funnels、Journeys、Retention Cohorts（留存队列）与 Custom Boards | 偏通用数据统计，缺少主动式 Growth Copilot 工单与 MCP AI 编程闭环 |
| **Plausible / Fathom** | 极简隐私统计标杆 | 脚本极轻、绕过主流广告拦截器、Fathom 不限团队成员席位 | 几乎不做收入级归因、不做报错/IVT 拦截、也无 AI 搜索情报 |
| **Cloudflare Web Analytics & AI Crawl Control** | 边缘基础设施级遥测 | 零 JS 边缘真实请求、原生拦截或向 AI 爬虫收费/限流 | 只有带宽/请求面层数据，没有营销漏斗、关键词和收入归因 |

### 3. IVT / 广告无效点击防护赛道（只护投放端，不护 SEO/GEO 与站内增长）
| 竞品 | 核心机制 | 行业痛点（同行真实弱点） |
| :--- | :--- | :--- |
| **CHEQ** | 2,000+ 行为与安全信号 | 纯企业级定价，面向广告主防伪表单（Lead Shield），非独立站/内容站架构 |
| **ClickCease** | Google/Meta Ads IP 自动加黑 + **Pixel Guard（像素防污染）** | **核心痛点**：误杀正常公司网/VPN 访客（可能导致转化下降 10–20%）；与 Google 后台已过滤数据口径打架；**只保护花钱买流量的广告主，几乎不管 Google AdSense 发布商被刷爆封号的风险** |
| **TrafficGuard** | 多渠道 Performance Max 实时拦截 | 低价档功能受限，切入 PMax/Meta 立刻跳转按广告消耗抽成的企业报价 |

---

## 二、PrismUV 现有的真实差异化护城河（v3.2 现状）

与其在「纯粹统计表盘」上和 Plausible/Umami 拼价格，或和 Ahrefs 拼 10 亿历史词库，**PrismUV 真正的不可替代性在于：只靠一行 `<4KB` 的 `/s/{site_id}/prismuv.js` + 可选 20 行 Edge Worker，把上面 3 个割裂赛道穿成同一条因果链路**：

1. **三层风控 + 反事实模拟器，解决 ClickCease 最被诟病的「误杀痛点」**：
   - 先用 `shadow` 观察模式对比 `Loose / Balanced / Strict` 的历史误伤率，再一键生效；
   - 已修复把 `HeadlessChrome`/`curl` 误算作 `crawler` 的缺陷，并保护“纯代理/VPN 但有真实鼠标交互”的人类访客（`bot_score=25 -> clean`）；
   - `<300ms` 严格 Fail-Open，保障 AdSense 收入绝不因风控接口波动而丢单。
2. **「边缘 AI 抓取 → 站内 AI 引流转化」双端闭环**：
   - 既在边缘捕捉 `OAI-SearchBot`、`GPTBot`、`ClaudeBot`、`PerplexityBot`（过滤掉 `curl` 等虚假采集噪音），又在同一套漏斗与美元目标里归因 `chatgpt.com` / `perplexity.ai` / `claude.ai` 带来的真实人类转化。
3. **搜索情报 + Growth Copilot 直接产出可执行工单与资产**：
   - 客户无需额外授权，直接拉出 **DataForSEO 月搜索量/CPC** + **Serper 实时 Google 排名与 PAA 问答** + **严格域名防污染的 GSC Quick Wins（#4–#20 抢排位词）**；
   - 通过 **Growth Copilot** 合成 P0–P2 工单，并一键生成可复制/可写入仓库的 `llms.txt`、`FAQPage` 与 `SoftwareApplication` JSON-LD，配合 **30 个 MCP 工具** 直接让 Cursor / Claude Code / Antigravity 闭环改代码验证。

---

## 三、如何做得比同行更优？Phase 4–5 六大核心升级路线

按照 **「最能拉开竞品身位 × 商业变现 ROI × 复用现有基建成本」** 从高到低排序：

---

### Upgrade 1（P0 最高优先级）：真实 AI 回答引用与品牌声量追踪（AI Citation & Share-of-Voice Tracker）

- **对标竞品**：`Peec AI ($95/mo)`、`Otterly.ai ($29–$189/mo)`、`Semrush AI Visibility ($99+/mo)`、`Profound`。
- **解决的痛点**：现在 PrismUV 能看见 `OAI-SearchBot` 来抓取了，但站长不知道：**当用户真实向 ChatGPT / Perplexity / Google AI Overview 提问时，AI 到底有没有推荐我的品牌？如果没有，它推荐了哪个竞品、引用了哪篇第三方评测/Reddit 帖子？**
- **为什么 PrismUV 能低成本碾压同行**：
  1. **直接复用现有 Serper API**：Serper 返回的搜索 JSON 原生携带 `answerBox` / `aiOverview`（Google AI Overview 摘要及引用链接），零额外供应商即可拿下 Google AIO 监测；
  2. **轻量多引擎探针（Perplexity Sonar / OpenAI Web Search / Gemini Grounding）**：围绕 `site_keywords` 中的核心词自动派生自然语言 Prompt（如 `"best free private pdf merger online"`），每站点每周/按需探测；
  3. **把「回答引用率」和 PrismUV 独有的 `ai_ref_source` 真实转化打通**：同行只能看“提及率”，PrismUV 能同时展示 **“AI 引用率 → AI 爬虫抓取频次 → ChatGPT 真实进站 UV → 工具转化率”**。
- **工程落地规格**：
  - 新增表 `ai_prompt_monitors`（Tracked Prompts）与 `ai_citation_runs`（`engine`, `prompt`, `brand_mentioned`, `citation_rank`, `cited_urls JSONB`, `competitor_brands JSONB`, `third_party_sources JSONB`, `sentiment`, `checked_at`），并复用到期额度表 `provider_usage_daily` 严格限流防超支。
  - 在 `Growth Copilot` 新增第 7 类工单 **`ai_citation_gap`**：当竞品被 AI 频繁引用而你没有被引用时，自动拆解「它被 Reddit / GitHub / Compare 榜单站引用了，你应补充对比页/评测外链」动作。
  - 新增 2 项 MCP 工具：`run_ai_citation_check`、`get_ai_visibility_report`。

---

### Upgrade 2（P0 商业变现必做）：原生支付归因 & 真实 RPV（对标 DataFast 并补齐 PrismUV 自收款）

- **对标竞品**：`DataFast`（独步独立开发者圈的 **Revenue per Visitor / 真实美元归因**）。
- **现状差距**：目前 PrismUV 只靠前端事件里的硬编码或传参估算 `revenue_usd`，一旦遇到订阅续费、退款、跨页结账或 Webhook 异步回调，真实营收就断了；同时 PrismUV 自身 `.env` 里的 `STRIPE_*` 尚未激活，且对中国出海开发者而言 Stripe 门槛高于 **Creem / LemonSqueezy / Polar**。
- **工程落地规格**：
  1. **双向升级支付基建**（改造 [billing.py](file:///Users/derek/Codes/%E5%87%BA%E6%B5%B7%E5%B7%A5%E5%85%B7%E7%AB%99/prismuv/backend/src/prismuv_api/routes/billing.py) 与新增 `/v1/sites/{site_id}/revenue/webhook/{provider}`）：
     - 第一阶段优先让 **PrismUV 自己接通 Creem + Stripe** 真实收款；
     - 第二阶段开放给所有接入站点：站点只要把前端 JS 自动暴露的 `window.pvuv.vid()` 放进结账 `metadata.prism_vid`，PrismUV 接收 **Stripe / Creem / LemonSqueezy / Paddle / Polar** Webhook 后，**自动在后端反查该访客的首访渠道、国家、进站词与 `ai_ref_source`，写入真实 `revenue_payments` 表**（自动扣除退款）。
  2. **全报表增加 RPV（每纯净人类访客平均收入）字段**：
     - 直观回答：**“虽然 Google 来了 1,000 人，但 RPV 是 `$0.04`；ChatGPT 只来了 80 人，但 RPV 高达 `$0.42`。”**

---

### Upgrade 3（P0 立竿见影）：30/90 天历史趋势曲线 + 全指标环比（激活已沉睡数据）

- **对标竞品**：`Plausible`、`Ahrefs`、`Peec AI` 的核心强视觉留存体验。
- **现状差距**：查看 [schema.sql](file:///Users/derek/Codes/%E5%87%BA%E6%B5%B7%E5%B7%A5%E5%85%B7%E7%AB%99/prismuv/db/schema.sql#L408-L443) 可知，`keyword_snapshots` 表每天已经在存 `match_score`、`google_rank`、`search_volume`、`clean_uv`、`ai_ref_uv`、`ai_crawl_hits`、`conversions`，但前端 [SiteGeoTab.tsx](file:///Users/derek/Codes/%E5%87%BA%E6%B5%B7%E5%B7%A5%E5%85%B7%E7%AB%99/prismuv/web/src/components/site/SiteGeoTab.tsx) 目前完全没有把历史时间序列画出来；`geo_audits` 每次体检也只看单点分数。
- **工程落地规格**：
  1. 后端补齐 `GET /v1/sites/{site_id}/keywords/{keyword_id}/history?days=30` 与 `/geo/audits` 趋势返回；
  2. 前端在 **Search & GEO** 增加「词排名 / GEO 分数 / AI 抓取量 30–90 天趋势图」，并叠加 **`releases` 版本发布竖线标记**（发版优化后 7 天内排名怎么涨，一图看懂）；
  3. 控制台 Overview 的 6 张核心 KPI 卡片补齐 **`vs 上周期 %` 环比徽章**（`db.py` `prev_ev` 查询已在部分拉数）。

---

### Upgrade 4（P1 技术深度）：全站 `/sitemap.xml` 批量 GEO 巡检 + Scrunch 风格 `llms-full.txt` 托管生成器

- **对标竞品**：`Scrunch AXP`、`Screaming Frog` 轻量化云端版。
- **解决的痛点**：像 `lokadrop.com` 有 160+ 个工具页和多语言路由，目前 `Live GEO Audit` 一次只能手动填 1 个 URL，漏掉大量长尾页面。
- **工程落地规格**：
  1. **Batch Sitemap Crawler（`POST /v1/sites/{site_id}/geo/audit-sitemap`）**：自动读取并解析站点 `/sitemap.xml`（支持 `<sitemapindex>` 递归），SSR-safe 限速扫描（单次上限 30–100 个 URL），按得分从低到高列出全站问题矩阵（**缺 JSON-LD / SSR 字数 < 150 / Meta 或 Title 重复 / 被 robots 拦截 / HTTP 非 200**）；
  2. **升级资产生成器为 `llms-full.txt` + 动态端点**：不仅生成首页 10 行导航的 `llms.txt`，还基于 Sitemap 批量摘要出全站工具清单与参数说明的完整 Markdown 版 `llms-full.txt`（大幅提升 ChatGPT / Claude Deep Research 对全站长尾工具的精准理解）。

---

### Upgrade 5（P1 超越 ClickCease 盲区）：AdGuard **Pixel Guard** + AdSense IVT 申诉取证导出

- **对标竞品**：`ClickCease Pixel Guard` + 企业级 AdSense 合规审计。
- **解决的痛点**：
  1. **发布商端缺口**：当 Google AdSense 突发「无效流量限制（Ad Serving Limit）」时，站长拿不出任何证据向 Google 说明自己已在屏蔽机房刷量；
  2. **投放端/像素污染**：独立站一旦开跑 Google Ads 或 Meta Ads，机器刷子会把 `Purchase` / `Lead` 转化像素全部刷歪。
- **工程落地规格**：
  1. **SDK 新增 `window.pvuv.guardPixel(fn)`**：只有在 `adguard` 判定为正常人类会话（或 Fail-Open 状态）时才放行第三方转化回传脚本（Google Ads `gtag` / Meta `fbq`），从源头保护广告出价算法不被脚本污染；
  2. **一键导出「AdSense IVT 合规与屏蔽证明包」（Markdown / CSV / JSON）**：汇总时间段内已拦截的机房 ASN 分布、高频 `/24` 网段脉冲、每小时 IVT 峰值以及 AdGuard 策略切换审计日志。

---

### Upgrade 6（P2 生态扩张）：代运营多成员协作、访客全链路旅程（Journey）与高管周报

- **对标竞品**：`Rybbit User Journeys`、`Fathom Unlimited Team`、`Umami Custom Boards`。
- **工程落地规格**：
  1. **团队成员与只读客户视图**：引入 `site_members`（`owner` / `editor` / `viewer`），同时允许 `/live/[slug]` 绑定自定义域名（`stats.client.com`）；
  2. **访客全路径旅程 & `pvuv.identify()`**：在现有 `sessions` 详情基础上，支持按 `visitor_id` / 外部用户 ID 串联跨天多会话路径（第 1 天 `perplexity.ai` 进来读文档 → 第 3 天直访完成付费）；
  3. **自动化每周增长简报（Weekly Digest）**：每周一通过已接通的 飞书 / Discord / Slack Webhook（或 Resend 邮件）推送上周 `Clean UV`、`RPV`、排名涨幅最大的词、新出现的 AI 引用与 Top P0 待办。

---

## 五、已上线交付记录（Phase 4A & 4B）

1. **Phase 4A（已上线）**：
   - 双引擎收费（**Creem 支付宝/全球 MoR + Stripe**）与站点独立签名支付 Webhook `/t/pay/{site_id}/creem|stripe`，打通 `window.pvuv.vid()` 与退款扣除后的真实 **RPV（每人类访客平均收入 USD）** 与渠道/来源归因。
   - **Overview 全量环比徽章** + **Search & GEO 30/90 天历史走势图与版本发版竖线标记**；MCP 扩充至 **33 项工具**。
2. **Phase 4B（本轮上线）**：
   - **全站 `/sitemap.xml` 批量 GEO 巡检与最差页面排行**（递归解析 `<sitemapindex>` / `<urlset>`，并发诊断 SSR 字数密度、JSON-LD、跨页重复 Title/Meta 与非 HTML 过滤），并一键生成全站级 **`public/llms-full.txt`**。
   - **Google AI Overview + ChatGPT Web Search 品牌引用率与声量占有率（Share-of-Voice）追踪**（直接复用已有 `DATAFORSEO_LOGIN/PASSWORD` 开启 `load_async_ai_overview` 与 ChatGPT `gpt-4o-mini` 联网检索，零额外第三方 Key；Serper 作为免费竞品池补充、Perplexity 作为可选扩展，识别竞品域名及 Reddit/G2/GitHub 等高权重信源，联动 30 天真实 AI 引流 UV 与 Growth Copilot 工单）；MCP 扩充至 **36 项工具**。

