'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BookOpen, CreditCard, Globe, Languages, LayoutGrid, Moon, Plus, Search, Settings, Sun } from 'lucide-react';
import type { SiteConfig } from '@/lib/types';
import { useTheme } from '@/components/ThemeProvider';
import { useI18n } from '@/components/I18nProvider';
import { useDialogFocus } from '@/lib/useDialogFocus';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  sites: SiteConfig[];
}

export function CommandPalette({ open, onClose, sites }: CommandPaletteProps) {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const { tr, toggleLang } = useI18n();
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useDialogFocus(open, dialogRef, onClose, false);

  const items = useMemo(() => {
    const base = [
      { id: 'fleet', label: tr('Fleet Command Matrix', '站点矩阵总览'), hint: '/app', icon: LayoutGrid, run: () => router.push('/app') },
      { id: 'new', label: tr('Add & Instrument Site', '新增接入站点'), hint: '/app/sites/new', icon: Plus, run: () => router.push('/app/sites/new') },
      { id: 'docs', label: tr('Docs, SDK & AI Integration Hub', '文档与 AI/MCP 集成中心'), hint: '/docs', icon: BookOpen, run: () => router.push('/docs') },
      { id: 'billing', label: tr('Billing, VIP Plan & Upgrade (Creem)', '套餐订阅、升级 VIP 与用量配额'), hint: '/app/settings#billing', icon: CreditCard, run: () => router.push('/app/settings#billing') },
      { id: 'settings', label: tr('Settings, Billing, API Keys & Webhooks', '套餐设置、API 密钥与 Webhook 告警'), hint: '/app/settings', icon: Settings, run: () => router.push('/app/settings') },
      {
        id: 'theme',
        label: theme === 'daylight' ? tr('Switch to Darkroom Observatory', '切换为暗房模式') : tr('Switch to Daylight Lab', '切换为白昼实验室模式'),
        hint: 'Theme',
        icon: theme === 'daylight' ? Moon : Sun,
        run: () => toggleTheme(),
      },
      {
        id: 'lang',
        label: tr('Switch Interface Language (EN / 中文)', '切换界面语言 (中文 / EN)'),
        hint: 'Language',
        icon: Languages,
        run: () => toggleLang(),
      },
      ...sites.map((s) => ({
        id: `site-${s.site_id}`,
        label: `${s.name} (${s.domains[0] || s.site_id})`,
        hint: `/app/sites/${s.site_id}`,
        icon: Globe,
        run: () => router.push(`/app/sites/${s.site_id}`),
      })),
    ];

    const q = query.trim().toLowerCase();
    if (!q) return base;
    return base.filter((i) => i.label.toLowerCase().includes(q) || i.hint.toLowerCase().includes(q));
  }, [query, sites, theme, router, toggleTheme, toggleLang, tr]);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setSelectedIndex(0);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (items.length ? (prev + 1) % items.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) => (items.length ? (prev - 1 + items.length) % items.length : 0));
      } else if (e.key === 'Enter' && items[selectedIndex]) {
        e.preventDefault();
        items[selectedIndex].run();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, items, selectedIndex, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 px-4 pt-24 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={tr('Command palette', '快捷命令面板')}
        className="w-full max-w-lg overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]"
        style={{ boxShadow: 'var(--shadow-hud)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b border-[var(--border-hairline)] px-4 py-3">
          <Search className="h-4 w-4 text-[var(--ink-muted)]" />
          <input
            autoFocus
            aria-label={tr('Search sites, docs, webhook settings, theme', '搜索站点、文档、Webhook 与主题')}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder={tr('Jump to site, docs, webhook settings, theme...', '搜索站点、文档、Webhook、切换主题...')}
            className="w-full bg-transparent text-[14px] text-[var(--ink-primary)] outline-none placeholder:text-[var(--ink-muted)]"
          />
          <kbd className="rounded border border-[var(--border-hairline)] px-1.5 py-0.5 text-[11px] text-[var(--ink-muted)]">
            ESC
          </kbd>
        </div>
        <div className="max-h-80 overflow-y-auto p-1.5">
          {items.length === 0 ? (
            <div className="px-3 py-6 text-center text-[13px] text-[var(--ink-muted)]">
              {tr('No matching observatory target.', '没有匹配的目标。')}
            </div>
          ) : (
            items.map((item, idx) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => {
                    item.run();
                    onClose();
                  }}
                  className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-[13px] transition-colors ${
                    idx === selectedIndex
                      ? 'bg-[var(--bg-inset)] text-[var(--ink-primary)]'
                      : 'text-[var(--ink-secondary)]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon className="h-4 w-4 shrink-0 text-[var(--spec-human)]" />
                    <span className="truncate font-medium">{item.label}</span>
                  </span>
                  <span className="font-mono text-[11px] text-[var(--ink-muted)]">{item.hint}</span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
