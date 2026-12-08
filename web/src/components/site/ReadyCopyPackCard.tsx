'use client';

import React, { useState } from 'react';
import { Check, Copy, Sparkles, Wand2 } from 'lucide-react';
import { useI18n } from '@/components/I18nProvider';
import type { ReadyCopyPack } from '@/lib/localize-ui';

interface ReadyCopyPackCardProps {
  pack: ReadyCopyPack;
  aiPrompt?: string;
  defaultMode?: 'copy' | 'ai';
}

export function ReadyCopyPackCard({
  pack,
  aiPrompt,
  defaultMode = 'copy',
}: ReadyCopyPackCardProps) {
  const { tr } = useI18n();
  const [mode, setMode] = useState<'copy' | 'ai'>(defaultMode);
  const [copiedField, setCopiedField] = useState('');

  const copyValue = (key: string, val: string) => {
    navigator.clipboard?.writeText(val);
    setCopiedField(key);
    setTimeout(() => setCopiedField(''), 1600);
  };

  const faqPlainText = pack.faqs.map((f) => `Q: ${f.q}\nA: ${f.a}`).join('\n\n');

  return (
    <div className="space-y-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)]/70 p-3.5 text-[12.5px]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5 text-[11.5px]">
          <button
            type="button"
            onClick={() => setMode('copy')}
            className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 font-medium transition-colors ${
              mode === 'copy' ? 'bg-[var(--accent-ink)] text-[var(--accent-ink-fg)]' : 'text-[var(--ink-secondary)]'
            }`}
          >
            <Wand2 className="h-3 w-3" />
            {tr('No-Code Copy Pack', '免代码 · 直接贴进后台')}
          </button>
          {aiPrompt && (
            <button
              type="button"
              onClick={() => setMode('ai')}
              className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 font-medium transition-colors ${
                mode === 'ai' ? 'bg-[var(--accent-ink)] text-[var(--accent-ink-fg)]' : 'text-[var(--ink-secondary)]'
              }`}
            >
              <Sparkles className="h-3 w-3" />
              {tr('Developer AI Prompt', '开发者 AI 改码指令')}
            </button>
          )}
        </div>

        {mode === 'copy' && (
          <button
            type="button"
            onClick={() => copyValue('all', pack.fullBundleText)}
            className="btn-primary px-2.5 py-1 text-[11.5px]"
          >
            {copiedField === 'all' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
            {copiedField === 'all' ? tr('Copied Pack ✓', '已复制整套 ✓') : tr('Copy All Copy', '一键复制全套文案')}
          </button>
        )}
      </div>

      {mode === 'copy' ? (
        <div className="space-y-3">
          <ol className="list-decimal space-y-1 pl-4 text-[12px] leading-relaxed text-[var(--ink-secondary)]">
            {pack.cmsSteps.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>

          <div className="space-y-2">
            {(
              [
                ['title', tr('Recommended SEO Title', '建议页面标题 (SEO Title)'), pack.title],
                ['meta', tr('Recommended Meta Description', '建议页面摘要 (Meta Description)'), pack.metaDescription],
                ['h1', tr('Recommended H1 Headline', '建议主大字标题 (H1)'), pack.h1],
              ] as const
            ).map(([k, label, value]) => (
              <div
                key={k}
                className="flex flex-wrap items-start justify-between gap-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-medium text-[var(--ink-muted)]">{label}</div>
                  <div className="mt-0.5 break-words font-medium text-[var(--ink-primary)]">{value}</div>
                </div>
                <button
                  type="button"
                  onClick={() => copyValue(k, value)}
                  className="btn-secondary shrink-0 px-2 py-1 text-[11px]"
                >
                  {copiedField === k ? <Check className="h-3 w-3 text-[var(--spec-human)]" /> : <Copy className="h-3 w-3" />}
                  {copiedField === k ? tr('Copied', '已复制') : tr('Copy', '复制')}
                </button>
              </div>
            ))}

            <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2.5">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-[var(--ink-muted)]">
                  {tr('Ready-to-Paste FAQ Block (2 Q&As)', '建议补充 FAQ 问答（直接复制贴正文底部）')}
                </span>
                <button
                  type="button"
                  onClick={() => copyValue('faqs', faqPlainText)}
                  className="btn-secondary shrink-0 px-2 py-1 text-[11px]"
                >
                  {copiedField === 'faqs' ? <Check className="h-3 w-3 text-[var(--spec-human)]" /> : <Copy className="h-3 w-3" />}
                  {copiedField === 'faqs' ? tr('Copied', '已复制') : tr('Copy FAQs', '复制问答')}
                </button>
              </div>
              <div className="space-y-2 text-[12px]">
                {pack.faqs.map((faq, idx) => (
                  <div key={idx} className="rounded bg-[var(--bg-inset)] px-2.5 py-2">
                    <div className="font-semibold text-[var(--ink-primary)]">Q: {faq.q}</div>
                    <div className="mt-0.5 leading-relaxed text-[var(--ink-secondary)]">A: {faq.a}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : (
        aiPrompt && (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[12px] text-[var(--ink-secondary)]">
                {tr(
                  'Paste this into Cursor, Claude Code, or Antigravity to auto-edit your codebase.',
                  '适合开发者：将下方指令贴入 Cursor / Claude Code / Antigravity，让 AI 直接改代码并生成 Schema。'
                )}
              </span>
              <button
                type="button"
                onClick={() => copyValue('ai', aiPrompt)}
                className="btn-primary shrink-0 px-2.5 py-1 text-[11.5px]"
              >
                {copiedField === 'ai' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                {copiedField === 'ai' ? tr('Copied Prompt ✓', '已复制指令 ✓') : tr('Copy AI Fix Prompt', '复制给 AI 自动修')}
              </button>
            </div>
            <pre className="max-h-[220px] overflow-auto whitespace-pre-wrap break-words rounded border border-[var(--border-hairline)] bg-[#040A14] p-3 font-mono text-[11.5px] leading-relaxed text-[#D8EAE7]">
              {aiPrompt}
            </pre>
          </div>
        )
      )}
    </div>
  );
}
