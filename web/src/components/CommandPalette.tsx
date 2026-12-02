'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Globe, LayoutGrid, Plus, Search, SunMoon } from 'lucide-react';
import type { SiteConfig } from '@/lib/types';
import { useTheme } from './ThemeProvider';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  sites: SiteConfig[];
}

export function CommandPalette({ open, onClose, sites }: CommandPaletteProps) {
  const router = useRouter();
  const { toggleTheme } = useTheme();
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (open) onClose();
      } else if (e.key === 'Escape' && open) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const filteredSites = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sites;
    return sites.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.site_id.toLowerCase().includes(q) ||
        s.domains.some((d) => d.toLowerCase().includes(q))
    );
  }, [sites, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 pt-20 px-4"
      onClick={onClose}
    >
      <div
        className="panel w-full max-w-xl overflow-hidden shadow-[var(--shadow-hud)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-[var(--border-hairline)] px-4 py-3">
          <Search className="h-4 w-4 text-[var(--ink-muted)]" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to site, domain, or action..."
            className="w-full bg-transparent text-[15px] text-[var(--ink-primary)] outline-none placeholder:text-[var(--ink-muted)]"
          />
        </div>

        <div className="max-h-80 overflow-y-auto p-2">
          <button
            type="button"
            onClick={() => {
              router.push('/app');
              onClose();
            }}
            className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-[14px] hover:bg-[var(--bg-inset)]"
          >
            <LayoutGrid className="h-4 w-4 text-[var(--ink-secondary)]" />
            <span>Fleet Matrix Command Center</span>
          </button>

          <button
            type="button"
            onClick={() => {
              router.push('/app/sites/new');
              onClose();
            }}
            className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-[14px] hover:bg-[var(--bg-inset)]"
          >
            <Plus className="h-4 w-4 text-[var(--ink-secondary)]" />
            <span>Add new site & get snippet</span>
          </button>

          <button
            type="button"
            onClick={() => {
              toggleTheme();
              onClose();
            }}
            className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-[14px] hover:bg-[var(--bg-inset)]"
          >
            <SunMoon className="h-4 w-4 text-[var(--ink-secondary)]" />
            <span>Toggle Daylight Lab / Darkroom Observatory theme</span>
          </button>

          {filteredSites.length > 0 && (
            <div className="mt-2 border-t border-[var(--border-hairline)] pt-2">
              {filteredSites.map((s) => (
                <button
                  key={s.site_id}
                  type="button"
                  onClick={() => {
                    router.push(`/app/sites/${s.site_id}`);
                    onClose();
                  }}
                  className="flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-[14px] hover:bg-[var(--bg-inset)]"
                >
                  <span className="inline-flex items-center gap-2.5 font-medium">
                    <Globe className="h-4 w-4 text-[var(--spec-human)]" />
                    {s.name}
                  </span>
                  <span className="text-[13px] text-[var(--ink-muted)]">{s.domains[0] || s.site_id}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
