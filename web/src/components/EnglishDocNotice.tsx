'use client';

import React from 'react';
import { Globe } from 'lucide-react';
import { useI18n } from '@/components/I18nProvider';

export function EnglishDocNotice() {
  const { lang, setLang } = useI18n();
  if (lang !== 'zh') return null;

  return (
    <div
      role="note"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cyan-400/25 bg-[#081729] px-4 py-3 text-[13px] text-[#B8D2DA]"
    >
      <div className="flex items-center gap-2">
        <Globe className="h-4 w-4 shrink-0 text-[#22D3EE]" />
        <span>
          当前技术文档 / 法律条款页面以英文原文为准；PrismUV 控制台与公域诊断工具支持中英双语切换。
        </span>
      </div>
      <button
        type="button"
        onClick={() => setLang('en')}
        className="inline-flex min-h-[28px] shrink-0 items-center rounded-md border border-white/15 bg-white/5 px-2.5 py-1 text-[12px] font-semibold text-white transition-colors hover:bg-white/10"
      >
        Switch to EN
      </button>
    </div>
  );
}
