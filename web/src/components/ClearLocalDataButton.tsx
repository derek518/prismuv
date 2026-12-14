'use client';

import React, { useState } from 'react';
import { Check, Trash2 } from 'lucide-react';

const KNOWN_KEYS = ['prismuv_theme', 'prismuv_lang', '_pr_vid', '_pr_sid'];

export function ClearLocalDataButton() {
  const [statusMsg, setStatusMsg] = useState('');

  const handleClear = () => {
    let removed = 0;
    try {
      for (const store of [window.localStorage, window.sessionStorage]) {
        const toDelete: string[] = [];
        for (let i = 0; i < store.length; i += 1) {
          const k = store.key(i);
          if (k && (KNOWN_KEYS.includes(k) || k.startsWith('prismuv_') || k.startsWith('_pr_'))) {
            toDelete.push(k);
          }
        }
        for (const k of toDelete) {
          store.removeItem(k);
          removed += 1;
        }
      }
      document.documentElement.setAttribute('data-theme', 'darkroom');
      document.documentElement.setAttribute('lang', 'en');
    } catch {
      // Ignore storage access restriction errors in sandboxed frames
    }
    setStatusMsg(
      removed > 0
        ? `Cleared ${removed} local storage item(s) (_pr_vid, _pr_sid, prismuv_theme, prismuv_lang) and reset preferences.`
        : 'All PrismUV localStorage and sessionStorage keys are already clear.'
    );
  };

  return (
    <div className="mt-4 space-y-2">
      <button
        type="button"
        onClick={handleClear}
        className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-emerald-400/35 bg-emerald-500/10 px-4 py-2 text-[13px] font-semibold text-[#10F5A0] transition-colors hover:bg-emerald-500/20"
      >
        <Trash2 className="h-4 w-4" />
        <span>Clear All Local Storage Data</span>
      </button>
      {statusMsg && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg border border-emerald-400/25 bg-[#071822] px-3.5 py-2 text-[13px] text-[#DCEAEB]"
        >
          <Check className="h-4 w-4 shrink-0 text-[#10F5A0]" />
          <span>{statusMsg}</span>
        </div>
      )}
    </div>
  );
}
