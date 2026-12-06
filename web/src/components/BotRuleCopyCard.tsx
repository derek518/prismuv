'use client';

import React, { useState } from 'react';
import { Check, Copy, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useI18n } from '@/components/I18nProvider';
import { trackPublicEvent } from '@/components/PublicDarkShell';

export function BotRuleCopyCard({
  botSlug,
  botName,
  allowSnippet,
  blockSnippet,
  wafSnippet,
}: {
  botSlug: string;
  botName: string;
  allowSnippet: string;
  blockSnippet: string;
  wafSnippet: string;
}) {
  const { tr } = useI18n();
  const [tab, setTab] = useState<'allow' | 'block' | 'waf'>('allow');
  const [copied, setCopied] = useState(false);

  const code = tab === 'allow' ? allowSnippet : tab === 'block' ? blockSnippet : wafSnippet;

  const handleCopy = () => {
    navigator.clipboard?.writeText(code);
    setCopied(true);
    trackPublicEvent('copy_bot_rule', { bot: botSlug, mode: tab });
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="panel overflow-hidden border border-[#1B3552] bg-[#06101E]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#162C46] bg-[#081629] px-4 py-3">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setTab('allow')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[12.5px] font-semibold ${
              tab === 'allow'
                ? 'bg-[#10F5A0] text-[#031510]'
                : 'border border-[#1E3A58] bg-[#06101E] text-[#B4CAD1] hover:text-white'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            {tr(`Allow ${botName}`, `放行 ${botName}`)}
          </button>
          <button
            type="button"
            onClick={() => setTab('block')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[12.5px] font-semibold ${
              tab === 'block'
                ? 'bg-[#FBBF24] text-[#031510]'
                : 'border border-[#1E3A58] bg-[#06101E] text-[#B4CAD1] hover:text-white'
            }`}
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            {tr(`Block in robots.txt`, `robots.txt 屏蔽`)}
          </button>
          <button
            type="button"
            onClick={() => setTab('waf')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[12.5px] font-semibold ${
              tab === 'waf'
                ? 'bg-[#22D3EE] text-[#031510]'
                : 'border border-[#1E3A58] bg-[#06101E] text-[#B4CAD1] hover:text-white'
            }`}
          >
            Cloudflare WAF Rule
          </button>
        </div>

        <button
          type="button"
          onClick={handleCopy}
          className="btn-secondary shrink-0 px-3 py-1.5 text-[12px]"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-[#10F5A0]" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? tr('Copied ✓', '已复制 ✓') : tr('Copy Rule', '复制规则')}
        </button>
      </div>
      <pre className="overflow-x-auto p-4 font-mono text-[12.5px] leading-relaxed text-[#D8EAE7]">
        {code}
      </pre>
    </div>
  );
}
