'use client';

import React, { useState } from 'react';
import { AlertTriangle, Check, CheckCircle2, Copy, FileCode2, X } from 'lucide-react';
import { useI18n } from '@/components/I18nProvider';
import { apiFetch } from '@/lib/api';
import type { CopilotAssetsResponse, SiteConfig } from '@/lib/types';

interface GeoAssetsStudioProps {
  site: SiteConfig;
  hasLlmsTxt?: boolean;
  hasJsonLd?: boolean;
}

type AssetTab = 'llms_txt' | 'llms_full_txt' | 'json_ld_faq' | 'json_ld_app' | 'ai_apply_prompt';

export function GeoAssetsStudio({ site, hasLlmsTxt = false, hasJsonLd = false }: GeoAssetsStudioProps) {
  const { tr } = useI18n();
  const [assets, setAssets] = useState<CopilotAssetsResponse | null>(null);
  const [assetTab, setAssetTab] = useState<AssetTab>('llms_txt');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedId, setCopiedId] = useState('');

  const bothConfigured = hasLlmsTxt && hasJsonLd;

  const handleGenerate = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await apiFetch<CopilotAssetsResponse>(`/v1/sites/${site.site_id}/copilot/generate-assets`, {
        method: 'POST',
      });
      setAssets(res);
      setAssetTab('llms_txt');
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : tr('Failed to generate GEO assets', '资产生成失败'));
    } finally {
      setLoading(false);
    }
  };

  const copyText = (id: string, value: string) => {
    navigator.clipboard?.writeText(value);
    setCopiedId(id);
    setTimeout(() => setCopiedId(''), 1800);
  };

  const existingWarning =
    bothConfigured || Boolean(assets?.existing_status?.has_llms_txt || assets?.existing_status?.has_json_ld);

  const placementGuide = (() => {
    if (assetTab === 'json_ld_faq' || assetTab === 'json_ld_app') {
      return tr(
        'Where to paste (No-Code): WordPress → WPCode / Yoast / RankMath Custom <head> · Shopify → theme.liquid right before </head> · Webflow → Site Settings → Custom Code <head>.',
        '免代码贴哪里：WordPress → WPCode / RankMath 自定义 <head> · Shopify → theme.liquid 的 </head> 前 · Webflow → Site Settings → Custom Code <head>。'
      );
    }
    if (assetTab === 'ai_apply_prompt') {
      return tr(
        'How to use: Copy this prompt into Cursor / Claude Code / Antigravity inside your site repository so AI writes and verifies every file automatically.',
        '如何使用：直接复制发给 Cursor / Claude Code / Antigravity，AI 会结合你的网站代码库补齐首页说明与路由清单并自动验证。'
      );
    }
    return tr(
      'Where to upload: Save as plain text at your domain root (/llms.txt & /llms-full.txt) or /public/. WordPress users can enable llms.txt via RankMath/Yoast; hosted builders without root file upload should prioritize JSON-LD tabs first.',
      '免代码放哪里：保存为纯文本传到域名根目录（WordPress 可用 Yoast/RankMath 一键开启；Wix/Webflow 等不支持传根目录的建站平台优先贴前两个 JSON-LD 即可；代码站放 public/ 目录）。'
    );
  })();

  return (
    <section className="panel min-w-0 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            {bothConfigured ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--spec-human)]" />
            ) : (
              <FileCode2 className="h-4 w-4 shrink-0 text-[var(--spec-crawler)]" />
            )}
            <h3 className="text-[14.5px] font-semibold text-[var(--ink-primary)]">
              {bothConfigured
                ? tr(
                    'Existing /llms.txt & JSON-LD detected (no overwrite needed)',
                    '已检测到站点已部署 /llms.txt 与 JSON-LD（无需重复覆盖）'
                  )
                : tr(
                    'Missing AI Discovery Files (llms.txt & JSON-LD Starter Generator)',
                    '补齐 AI 收录基建 · 一键生成 llms.txt 与 JSON-LD'
                  )}
            </h3>
          </div>
          <p className="text-[12px] text-[var(--ink-secondary)]">
            {bothConfigured
              ? tr(
                  'Your homepage already serves valid AI discovery assets. Keep your custom version as-is, or inspect our auto-draft below only for reference.',
                  '系统体检确认你的网站已经自带精编版 AI 索引文件与结构化数据，可直接保持现状；仅作参考对比时可展开模板。'
                )
              : tr(
                  'Generates copy-paste llms.txt, llms-full.txt, FAQPage & SoftwareApplication JSON-LD starter files for new sites or no-code CMS dashboards.',
                  '专为尚未配置 /llms.txt 或结构化数据的新站准备，点击一键生成可贴进网站后台或发给 AI 助手的现成代码包。'
                )}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {assets ? (
            <button
              type="button"
              onClick={() => setAssets(null)}
              className="btn-secondary text-[12px]"
            >
              <X className="h-3.5 w-3.5" />
              {tr('Collapse', '收起')}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleGenerate}
              disabled={loading}
              className={bothConfigured ? 'btn-secondary text-[12px]' : 'btn-primary text-[12px]'}
            >
              <FileCode2 className="h-3.5 w-3.5" />
              {loading
                ? tr('Generating...', '生成中...')
                : bothConfigured
                ? tr('Preview Reference Template', '查看/导出参考模板')
                : tr('Generate Missing llms.txt & JSON-LD', '一键生成 llms.txt 与 JSON-LD')}
            </button>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="mx-4 mb-3 rounded-md border border-rose-500/30 bg-[var(--spec-bot-soft)] px-3.5 py-2 text-[12.5px] font-medium text-[var(--spec-bot)] sm:mx-5">
          {errorMsg}
        </div>
      )}

      {assets && (
        <div className="border-t border-[var(--border-hairline)]">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-[var(--bg-inset)] px-4 py-3 sm:px-5">
            <p className="text-[12px] text-[var(--ink-muted)]">
              {tr(
                `Grounded in homepage metadata, ${assets.source_counts.keywords} keywords, ${assets.source_counts.paa_questions} FAQ items & ${assets.source_counts.pages} pages for ${assets.domain}.`,
                `基于 ${assets.domain} 的首页信息、${assets.source_counts.keywords} 个关键词、${assets.source_counts.paa_questions} 条问答与 ${assets.source_counts.pages} 个页面自动合成。`
              )}
            </p>
            <button
              type="button"
              onClick={() => copyText(`asset-${assetTab}`, assets[assetTab] || '')}
              className="btn-primary text-[12px]"
            >
              {copiedId === `asset-${assetTab}` ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedId === `asset-${assetTab}` ? tr('Copied', '已复制') : tr('Copy Asset', '复制当前文件')}
            </button>
          </div>

          {existingWarning && (
            <div className="flex items-start gap-2 border-t border-amber-500/25 bg-[var(--spec-suspect-soft)] px-4 py-2.5 text-[12px] text-[var(--spec-suspect)] sm:px-5">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                {tr(
                  'Heads up: your live site already has /llms.txt or JSON-LD detected. Treat this auto-generated draft as reference only—do not overwrite a custom file.',
                  '提示：你的站点已存在 /llms.txt 或结构化数据，以下为自动汇总草稿，请勿直接覆盖现有精编版本，仅作补充参考。'
                )}
              </span>
            </div>
          )}

          <div className="flex flex-wrap gap-1.5 border-t border-[var(--border-hairline)] px-4 py-2.5 sm:px-5">
            {(
              [
                ['llms_txt', 'public/llms.txt'],
                ['llms_full_txt', 'public/llms-full.txt'],
                ['json_ld_faq', 'FAQPage JSON-LD'],
                ['json_ld_app', 'SoftwareApplication JSON-LD'],
                ['ai_apply_prompt', tr('One-Shot AI Prompt', 'AI 自动应用提示词')],
              ] as [AssetTab, string][]
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setAssetTab(k)}
                className={`rounded-md px-3 py-1.5 text-[12px] font-semibold transition-colors ${
                  assetTab === k
                    ? 'bg-[var(--accent-ink)] text-[var(--accent-ink-fg)]'
                    : 'border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="border-t border-[var(--border-hairline)] bg-[var(--bg-inset)]/60 px-4 py-2 text-[12px] text-[var(--ink-secondary)] sm:px-5">
            {placementGuide}
          </div>

          <pre className="max-h-[340px] overflow-auto bg-[#040A14] p-4 font-mono text-[12px] leading-relaxed text-[#D8EAE7] sm:px-5">
            {assets[assetTab] || ''}
          </pre>
        </div>
      )}
    </section>
  );
}
