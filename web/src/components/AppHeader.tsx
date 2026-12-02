'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LogOut, Moon, Plus, Search, Sun } from 'lucide-react';
import type { PeriodKey, SiteConfig, UserProfile } from '@/lib/types';
import { apiFetch } from '@/lib/api';
import { PrismMark } from './PrismMark';
import { useTheme } from './ThemeProvider';
import { CommandPalette } from './CommandPalette';

interface AppHeaderProps {
  user: UserProfile | null;
  sites: SiteConfig[];
  activeSiteId?: string;
  period: PeriodKey;
  onPeriodChange: (p: PeriodKey) => void;
}

const PERIOD_OPTIONS: { key: PeriodKey; label: string }[] = [
  { key: '24h', label: '24h' },
  { key: '7d', label: '7d' },
  { key: '30d', label: '30d' },
  { key: '90d', label: '90d' },
];

export function AppHeader({ user, sites, activeSiteId, period, onPeriodChange }: AppHeaderProps) {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleLogout = async () => {
    await apiFetch('/auth/logout', { method: 'POST' }).catch(() => {});
    router.push('/login');
  };

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        <div className="mx-auto flex max-w-[1380px] flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-2.5 sm:h-14 sm:flex-nowrap sm:py-0 sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link href="/app" className="shrink-0">
              <PrismMark size={24} />
            </Link>

            <span className="hidden h-4 w-[1px] bg-[var(--border-hairline)] sm:inline-block" />

            <select
              aria-label="Active workspace view"
              value={activeSiteId || '__fleet__'}
              onChange={(e) => {
                const v = e.target.value;
                if (v === '__fleet__') router.push('/app');
                else router.push(`/app/sites/${v}`);
              }}
              className="hidden sm:block max-w-[190px] truncate rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2.5 py-1.5 text-[13px] font-medium text-[var(--ink-primary)] outline-none"
            >
              <option value="__fleet__">Fleet Matrix ({sites.length})</option>
              {sites.map((s) => (
                <option key={s.site_id} value={s.site_id}>
                  {s.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="hidden items-center gap-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2.5 py-1.5 text-[13px] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] lg:inline-flex"
            >
              <Search className="h-3.5 w-3.5" />
              <span>Jump...</span>
              <kbd className="text-[11px] text-[var(--ink-muted)]">⌘K</kbd>
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Desktop Period segmented control */}
            <div
              role="group"
              aria-label="Time window"
              className="hidden sm:inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-0.5 text-[13px]"
            >
              {PERIOD_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => onPeriodChange(opt.key)}
                  className={`rounded px-2.5 py-1 font-medium transition-colors ${
                    period === opt.key
                      ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <Link
              href="/app/sites/new"
              className="btn-secondary hidden sm:inline-flex !py-1.5 !px-2.5"
              title="Add new site"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Add site</span>
            </Link>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle Daylight or Darkroom theme"
              title={theme === 'daylight' ? 'Switch to Darkroom Observatory' : 'Switch to Daylight Lab'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            >
              {theme === 'daylight' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>

            {user && (
              <button
                type="button"
                onClick={handleLogout}
                title={`Signed in as ${user.email} — Click to sign out`}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 text-[13px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              >
                <span className="hidden xl:inline max-w-[120px] truncate">{user.name || user.email}</span>
                <LogOut className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Mobile compact controls row (< 640px) */}
          <div className="flex w-full items-center justify-between gap-2 sm:hidden">
            <select
              aria-label="Mobile active workspace view"
              value={activeSiteId || '__fleet__'}
              onChange={(e) => {
                const v = e.target.value;
                if (v === '__fleet__') router.push('/app');
                else router.push(`/app/sites/${v}`);
              }}
              className="min-w-0 flex-1 truncate rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2 py-1 text-[13px] font-medium text-[var(--ink-primary)] outline-none"
            >
              <option value="__fleet__">Fleet ({sites.length})</option>
              {sites.map((s) => (
                <option key={s.site_id} value={s.site_id}>
                  {s.name}
                </option>
              ))}
            </select>

            <div
              role="group"
              aria-label="Mobile time window"
              className="inline-flex shrink-0 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-0.5 text-[12.5px]"
            >
              {PERIOD_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => onPeriodChange(opt.key)}
                  className={`rounded px-2 py-0.5 font-medium ${
                    period === opt.key
                      ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs'
                      : 'text-[var(--ink-secondary)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="prism-hairline w-full" />
      </header>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} sites={sites} />
    </>
  );
}
