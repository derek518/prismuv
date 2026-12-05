'use client';

import React, { useRef, useState } from 'react';
import { GitCommitHorizontal, X } from 'lucide-react';
import { useI18n } from '@/components/I18nProvider';
import { apiFetch } from '@/lib/api';
import { useDialogFocus } from '@/lib/useDialogFocus';
import type { ReleasePin } from '@/lib/types';

interface ReleasePinModalProps {
  open: boolean;
  siteId: string;
  onClose: () => void;
  onCreated: (release: ReleasePin) => void;
}

export function ReleasePinModal({ open, siteId, onClose, onCreated }: ReleasePinModalProps) {
  const { tr } = useI18n();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const defaultTag = `v${new Date().toISOString().slice(0, 10).replace(/-/g, '.')}`;
  const [tag, setTag] = useState(defaultTag);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState('');

  useDialogFocus(open, dialogRef, onClose, false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTag = tag.trim();
    if (!cleanTag) return;
    setSubmitting(true);
    setErr('');
    try {
      const res = await apiFetch<{ release: ReleasePin }>(`/v1/sites/${encodeURIComponent(siteId)}/releases`, {
        method: 'POST',
        body: JSON.stringify({
          release_tag: cleanTag,
          note: note.trim() || null,
        }),
      });
      onCreated(res.release);
      setNote('');
      onClose();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : tr('Failed to pin release', '发版标记失败'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 px-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="release-pin-title"
        className="w-full max-w-md overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)]"
        style={{ boxShadow: 'var(--shadow-hud)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-4">
          <div className="flex items-center gap-2">
            <GitCommitHorizontal className="h-4 w-4 text-[var(--spec-crawler)]" />
            <h2 id="release-pin-title" className="text-[15px] font-semibold">
              {tr('Pin Production Release Tag', '标注生产环境发版版本')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tr('Close modal', '关闭弹窗')}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--ink-muted)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <p className="text-[12.5px] leading-relaxed text-[var(--ink-secondary)]">
            {tr(
              'Pins appear directly on timeseries traffic curves, 90d GEO/rank charts, and Core Web Vitals release comparisons.',
              '标注后的版本号会直接显示在流量时序图、90 天 SEO/GEO 趋势图及性能版本对照表中。'
            )}
          </p>

          {err && (
            <div className="rounded-md border border-rose-500/40 bg-[var(--spec-bot-soft)] px-3 py-2 text-[12.5px] text-[var(--spec-bot)]">
              {err}
            </div>
          )}

          <div>
            <label htmlFor="pin-release-tag" className="mb-1.5 block text-[12px] font-semibold text-[var(--ink-secondary)]">
              {tr('Release Tag', '发布版本号')}
            </label>
            <input
              id="pin-release-tag"
              required
              autoFocus
              value={tag}
              onChange={(e) => setTag(e.target.value)}
              placeholder="v2026.12.05"
              className="min-h-[40px] w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 font-mono text-[13px] outline-none focus:border-[var(--spec-crawler)]"
            />
          </div>

          <div>
            <label htmlFor="pin-release-note" className="mb-1.5 block text-[12px] font-semibold text-[var(--ink-secondary)]">
              {tr('Change Note (optional)', '变更说明（可选）')}
            </label>
            <input
              id="pin-release-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={tr('e.g. Shipped JSON-LD schema & SSR guide depth', '如：补充 JSON-LD 结构化数据与核心工具页 SSR 指南')}
              className="min-h-[40px] w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 text-[13px] outline-none focus:border-[var(--spec-crawler)]"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button type="button" onClick={onClose} className="btn-secondary text-[12.5px]">
              {tr('Cancel', '取消')}
            </button>
            <button type="submit" disabled={submitting || !tag.trim()} className="btn-primary text-[12.5px]">
              <GitCommitHorizontal className="h-3.5 w-3.5" />
              {submitting ? tr('Pinning...', '提交中...') : tr('Pin Release', '确认标注发版')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
