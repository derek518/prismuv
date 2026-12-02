'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, Copy } from 'lucide-react';
import { AppHeader } from '@/components/AppHeader';
import { LiveHandshakeRadar } from '@/components/LiveHandshakeRadar';
import { apiFetch } from '@/lib/api';
import type { PeriodKey, SiteConfig, UserProfile } from '@/lib/types';

export default function NewSitePage() {
  const router = useRouter();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [sites, setSites] = useState<SiteConfig[]>([]);
  const [period, setPeriod] = useState<PeriodKey>('7d');

  const [domain, setDomain] = useState('');
  const [name, setName] = useState('');
  const [groupTag, setGroupTag] = useState('Tools Matrix');
  const [timezone, setTimezone] = useState('UTC');
  const [primaryGoal, setPrimaryGoal] = useState('tool_run_success');
  const [adguardMode, setAdguardMode] = useState<'shadow' | 'loose' | 'balanced' | 'strict' | 'off'>('shadow');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [createdSite, setCreatedSite] = useState<SiteConfig | null>(null);
  const [copied, setCopied] = useState('');

  useEffect(() => {
    Promise.all([
      apiFetch<{ user: UserProfile }>('/auth/me'),
      apiFetch<{ sites: SiteConfig[] }>('/v1/sites'),
    ])
      .then(([uRes, sRes]) => {
        setUser(uRes.user);
        setSites(sRes.sites || []);
      })
      .catch((err) => {
        if (err?.message === 'UNAUTHORIZED') router.push('/login');
      });
  }, [router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const cleanDom = domain.trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0];
      const payload = {
        name: name.trim() || cleanDom,
        domains: [cleanDom],
        timezone: timezone.trim() || 'UTC',
        group_tag: groupTag.trim() || 'Default',
        adguard_mode: adguardMode,
        primary_goal_event: primaryGoal.trim() || 'tool_run_success',
        public_share_enabled: true,
        autosite_sync_enabled: true,
      };
      const res = await apiFetch<{ site: SiteConfig }>('/v1/sites', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setCreatedSite(res.site);
      setSites((prev) => [...prev, res.site]);
    } catch (err: any) {
      setError(err?.message || 'Failed to create site');
    } finally {
      setSubmitting(false);
    }
  };

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://prismuv.com';
  const scriptSnippet = createdSite
    ? `<script>(function(q){window.__eq=q;addEventListener('error',function(e){if(!e.target||e.target===window)q.push(['e',e.message,e.filename,e.lineno,e.colno,e.error&&e.error.stack])});addEventListener('unhandledrejection',function(e){q.push(['r',e.reason])})})([]);window.pvuv=window.pvuv||function(){(window.pvuv.q=window.pvuv.q||[]).push(arguments)}</script>\n<script defer src="/_t/f.js" data-site="${createdSite.site_id}" data-api="/_t" data-adguard="${createdSite.adguard_mode}"></script>`
    : '';

  const copyText = (key: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(key);
    setTimeout(() => setCopied(''), 2000);
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <AppHeader user={user} sites={sites} period={period} onPeriodChange={setPeriod} />

      <main className="mx-auto max-w-[820px] px-4 py-8 sm:px-6">
        <div className="mb-6 flex items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-[1.75rem] font-bold tracking-[-0.03em]">
              {createdSite ? `Connect ${createdSite.name}` : 'Add a site to PrismUV'}
            </h1>
            <p className="mt-1 text-[14px] text-[var(--ink-secondary)]">
              {createdSite
                ? 'Install the optical beacon tag or first-party proxy. Live events appear within seconds.'
                : 'Generate your site ID, first-party snippet, and AdGuard policy in 30 seconds.'}
            </p>
          </div>
          <Link href="/app" className="btn-secondary">Back to Fleet</Link>
        </div>

        {!createdSite ? (
          <form onSubmit={handleSubmit} className="panel space-y-5 p-6">
            {error && (
              <div className="rounded-md border border-[var(--spec-bot)] bg-[var(--spec-bot-soft)] px-4 py-2.5 text-[14px]">
                {error}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-[13px] font-medium text-[var(--ink-secondary)]">Primary Domain</label>
                <input
                  type="text"
                  required
                  value={domain}
                  onChange={(e) => {
                    setDomain(e.target.value);
                    if (!name) setName(e.target.value.replace(/^https?:\/\//, '').split('/')[0]);
                  }}
                  placeholder="lokadrop.com"
                  className="mt-1 w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 text-[14px] outline-none focus:border-[var(--border-strong)]"
                />
              </div>

              <div>
                <label className="block text-[13px] font-medium text-[var(--ink-secondary)]">Display Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="LokaDrop Matrix"
                  className="mt-1 w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 text-[14px] outline-none focus:border-[var(--border-strong)]"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-[13px] font-medium text-[var(--ink-secondary)]">Fleet Group</label>
                <input
                  type="text"
                  value={groupTag}
                  onChange={(e) => setGroupTag(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 text-[14px] outline-none"
                />
              </div>

              <div>
                <label className="block text-[13px] font-medium text-[var(--ink-secondary)]">Primary Goal Event</label>
                <input
                  type="text"
                  value={primaryGoal}
                  onChange={(e) => setPrimaryGoal(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 text-[14px] outline-none"
                />
              </div>

              <div>
                <label className="block text-[13px] font-medium text-[var(--ink-secondary)]">Timezone</label>
                <input
                  type="text"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 text-[14px] outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-[13px] font-medium text-[var(--ink-secondary)]">Initial AdGuard Policy</label>
              <div className="mt-2 inline-flex flex-wrap rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-0.5 text-[13px]">
                {(['shadow', 'loose', 'balanced', 'strict', 'off'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setAdguardMode(m)}
                    className={`rounded px-3 py-1.5 font-medium capitalize ${
                      adguardMode === m
                        ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs'
                        : 'text-[var(--ink-secondary)]'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className="border-t border-[var(--border-hairline)] pt-4 flex justify-end">
              <button type="submit" disabled={submitting} className="btn-primary">
                {submitting ? 'Creating Site...' : 'Create Site & Generate Snippet'}
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-5">
            <LiveHandshakeRadar siteId={createdSite.site_id} />

            <div className="panel p-6">
              <div className="flex items-center justify-between gap-4">
                <h2 className="text-[16px] font-semibold">1. Paste Tracking Snippet inside &lt;head&gt;</h2>
                <button
                  type="button"
                  onClick={() => copyText('snippet', scriptSnippet)}
                  className="btn-secondary !py-1.5"
                >
                  {copied === 'snippet' ? <Check className="h-3.5 w-3.5 text-[var(--spec-human)]" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied === 'snippet' ? 'Copied' : 'Copy snippet'}
                </button>
              </div>
              <pre className="mt-3 overflow-x-auto rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-4 text-[13px] leading-relaxed text-[var(--ink-primary)]">
                <code>{scriptSnippet}</code>
              </pre>
              <p className="mt-3 text-[13px] text-[var(--ink-secondary)]">
                For sites without a <code>/_t</code> Cloudflare Worker proxy, set <code>src=&quot;{origin}/f.js&quot;</code> and <code>data-api=&quot;{origin}/t&quot;</code>.
              </p>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
