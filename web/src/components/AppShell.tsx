'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  BookOpen,
  CreditCard,
  Globe,
  Languages,
  LayoutGrid,
  LogOut,
  Menu,
  Moon,
  Plus,
  Search,
  Settings,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { PrismMark } from '@/components/PrismMark';
import { CommandPalette } from '@/components/CommandPalette';
import { useTheme } from '@/components/ThemeProvider';
import { useI18n } from '@/components/I18nProvider';
import { apiFetch } from '@/lib/api';
import { useDialogFocus } from '@/lib/useDialogFocus';
import type { SiteConfig, UserProfile } from '@/lib/types';

export type SiteNavGroup = 'analytics' | 'geo' | 'ops';

export interface SiteSubNavItem {
  key: string;
  label: string;
  active: boolean;
  onClick: () => void;
  badge?: string | number;
  group?: SiteNavGroup;
  groupLabel?: string;
}

export interface SiteQuickAction {
  id: string;
  label: string;
  hint: string;
  run: () => void;
}

interface AppShellProps {
  user: UserProfile | null;
  sites: SiteConfig[];
  activeSiteId?: string;
  siteSubNav?: SiteSubNavItem[];
  quickActions?: SiteQuickAction[];
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}

const GROUP_ORDER: { id: SiteNavGroup; en: string; zh: string }[] = [
  { id: 'analytics', en: 'Analytics & Revenue', zh: '流量与营收归因' },
  { id: 'geo', en: 'Search, AI & GEO', zh: '搜索词、AI 引用与 GEO' },
  { id: 'ops', en: 'Defense & Ops', zh: '广告防护、性能与配置' },
];

export function AppShell({
  user,
  sites,
  activeSiteId,
  siteSubNav,
  quickActions,
  title,
  subtitle,
  actions,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const { lang, toggleLang, tr } = useI18n();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const mobileDrawerRef = useRef<HTMLDivElement>(null);

  useDialogFocus(mobileOpen, mobileDrawerRef, () => setMobileOpen(false), true);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const handleLogout = async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } catch {}
    router.push('/login');
  };

  const navItems = [
    { href: '/app', label: tr('Fleet Command', '站点矩阵总览'), icon: LayoutGrid, active: pathname === '/app' },
    { href: '/app/sites/new', label: tr('Add & Instrument', '新增与接码向导'), icon: Plus, active: pathname === '/app/sites/new' },
    { href: '/app/settings', label: tr('Billing & Settings', '套餐订阅与设置'), icon: Settings, active: pathname === '/app/settings' },
    { href: '/docs', label: tr('Docs & AI / MCP', '用户文档与 AI 集成'), icon: BookOpen, active: pathname === '/docs' },
  ];

  const groupedSubNav = useMemo(() => {
    if (!siteSubNav || siteSubNav.length === 0) return [];
    const hasExplicitGroups = siteSubNav.some((i) => i.group);
    if (!hasExplicitGroups) {
      return [{ id: 'analytics' as SiteNavGroup, heading: tr('Observatory Views', '站点工作台'), items: siteSubNav }];
    }
    return GROUP_ORDER.map((g) => ({
      id: g.id,
      heading: tr(g.en, g.zh),
      items: siteSubNav.filter((item) => (item.group || 'analytics') === g.id),
    })).filter((g) => g.items.length > 0);
  }, [siteSubNav, tr]);

  const planKey = (user?.plan || 'free').toLowerCase();
  const isFree = planKey === 'free';
  const planBadgeCls =
    planKey === 'enterprise'
      ? 'bg-[#22D3EE]/15 text-[#22D3EE] border-[#22D3EE]/30'
      : planKey === 'pro'
      ? 'bg-[#10F5A0]/15 text-[#34D399] border-[#10F5A0]/30'
      : 'bg-white/10 text-[var(--rail-muted)] border-white/15';

  const renderRailContent = (isDrawer: boolean) => (
    <div className="flex h-full min-h-0 flex-col bg-[var(--rail-bg)] text-[var(--rail-ink)]">
      {/* Top Bar */}
      <div className="shrink-0 space-y-3 border-b border-[var(--rail-border)] p-3.5">
        <div className="flex items-center justify-between gap-2 px-1">
          <Link href="/" className="hover:opacity-90">
            <PrismMark size={24} variant="dark" />
          </Link>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                setPaletteOpen(true);
              }}
              aria-label={tr('Open command palette', '打开快捷命令面板')}
              title={tr('Command Palette (⌘K)', '快捷命令 (⌘K)')}
              className="inline-flex min-h-[32px] items-center gap-1 rounded border border-[var(--rail-border)] bg-white/5 px-2 py-1 text-[11px] text-[var(--rail-muted)] hover:text-white"
            >
              <Search className="h-3 w-3" />
              <span>⌘K</span>
            </button>
            {isDrawer && (
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label={tr('Close navigation menu', '关闭导航菜单')}
                className="inline-flex h-8 w-8 items-center justify-center rounded border border-[var(--rail-border)] bg-white/5 text-white/80 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        <nav aria-label={tr('Workspace navigation', '工作区导航')} className="space-y-0.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-2.5 rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors ${
                  item.active
                    ? 'bg-[var(--rail-active)] text-[#34D399]'
                    : 'text-[var(--rail-muted)] hover:bg-white/5 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Scrollable Middle Area: Scales from 1 to 200+ sites without nested scroll trapping */}
      <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto p-3.5">
        {activeSiteId && siteSubNav && siteSubNav.length > 0 ? (
          <>
            <div className="space-y-1.5">
              <label
                htmlFor={isDrawer ? 'rail-site-switch-mobile' : 'rail-site-switch-desktop'}
                className="flex items-center justify-between px-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--rail-muted)]"
              >
                <span>{tr('Active Observatory', '当前观测站点')}</span>
                <span className="tabular font-mono">{sites.length}</span>
              </label>
              <select
                id={isDrawer ? 'rail-site-switch-mobile' : 'rail-site-switch-desktop'}
                value={activeSiteId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  if (nextId && nextId !== activeSiteId) {
                    setMobileOpen(false);
                    router.push(`/app/sites/${encodeURIComponent(nextId)}`);
                  }
                }}
                className="min-h-[38px] w-full rounded-lg border border-[var(--rail-border)] bg-black/25 px-2.5 py-1.5 text-[12.5px] font-semibold text-white outline-none focus:border-[#10F5A0]"
              >
                {sites.length === 0 ? (
                  <option value={activeSiteId}>{activeSiteId}</option>
                ) : (
                  sites.map((s) => (
                    <option key={s.site_id} value={s.site_id} className="bg-[#071A21] text-white">
                      {s.name} ({s.domains[0] || s.site_id})
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="space-y-3">
              {groupedSubNav.map((group) => (
                <div key={group.id} className="space-y-0.5">
                  <div className="px-2 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--rail-muted)]/85">
                    {group.heading}
                  </div>
                  <div className="space-y-0.5">
                    {group.items.map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => {
                          item.onClick();
                          setMobileOpen(false);
                        }}
                        className={`flex min-h-[36px] w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-[13px] transition-colors ${
                          item.active
                            ? 'bg-[var(--rail-active)] font-semibold text-[#34D399]'
                            : 'text-[var(--rail-muted)] hover:bg-white/5 hover:text-white'
                        }`}
                      >
                        <span className="truncate">{item.label}</span>
                        {item.badge !== undefined && item.badge !== '' && Number(item.badge) !== 0 && (
                          <span className="ml-1.5 shrink-0 rounded-full bg-rose-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#FB7185]">
                            {item.badge}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </>
        ) : (
          <div>
            <div className="mb-2 flex items-center justify-between px-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--rail-muted)]">
              <span>{tr('Observatories', '监控站点列表')}</span>
              <span className="tabular font-mono">{sites.length}</span>
            </div>
            {sites.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[var(--rail-border)] p-3 text-[12px] text-[var(--rail-muted)]">
                {tr('No sites added yet.', '暂无接入站点。')}
              </div>
            ) : (
              <div className="space-y-1">
                {sites.map((s) => (
                  <Link
                    key={s.site_id}
                    href={`/app/sites/${s.site_id}`}
                    className="flex items-center justify-between rounded-lg px-2.5 py-1.5 text-[12.5px] text-[var(--rail-muted)] transition-colors hover:bg-white/5 hover:text-white"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#4E6D76]" />
                      <span className="truncate">{s.name}</span>
                    </span>
                    <Globe className="h-3 w-3 shrink-0 opacity-60" />
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Controls + Account */}
      <div className="shrink-0 space-y-2.5 border-t border-[var(--rail-border)] p-3.5">
        {user && isFree && (
          <Link
            href="/app/settings#billing"
            className="flex items-center justify-between gap-2 rounded-lg border border-[#10F5A0]/35 bg-[#10F5A0]/10 px-3 py-2 text-[12px] font-semibold text-[#34D399] transition-colors hover:bg-[#10F5A0]/20"
          >
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              <span>{tr('Upgrade to Pro · $19/mo', '升级 Pro 套餐 · $19/月')}</span>
            </span>
            <CreditCard className="h-3.5 w-3.5 shrink-0 opacity-80" />
          </Link>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={toggleLang}
            className="inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-md border border-[var(--rail-border)] bg-white/5 px-2.5 py-1.5 text-[12px] font-medium text-[var(--rail-ink)] hover:bg-white/10"
          >
            <Languages className="h-3.5 w-3.5 text-emerald-400" />
            <span>{lang === 'en' ? '中文' : 'EN'}</span>
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-md border border-[var(--rail-border)] bg-white/5 px-2.5 py-1.5 text-[12px] font-medium text-[var(--rail-ink)] hover:bg-white/10"
          >
            {theme === 'daylight' ? (
              <Moon className="h-3.5 w-3.5 text-sky-400" />
            ) : (
              <Sun className="h-3.5 w-3.5 text-amber-400" />
            )}
            <span>{theme === 'daylight' ? tr('Darkroom', '暗房') : tr('Daylight', '白昼')}</span>
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--rail-border)] bg-black/20 px-3 py-2">
          <Link href="/app/settings#billing" className="min-w-0 flex-1 hover:opacity-90">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-[12px] font-semibold text-white">
                {user?.name || 'Operator'}
              </span>
              {user && (
                <span className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-bold uppercase leading-none ${planBadgeCls}`}>
                  {planKey}
                </span>
              )}
            </div>
            <div className="mt-0.5 min-h-[16px] truncate text-[11px] text-[var(--rail-muted)]">
              {user?.email || '\u00A0'}
            </div>
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            aria-label={tr('Sign out', '退出登录')}
            title={tr('Sign out', '退出登录')}
            className="rounded p-1.5 text-[var(--rail-muted)] hover:bg-white/10 hover:text-white"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-[#050914] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[#10F5A0] focus:ring-2 focus:ring-[#10F5A0]"
      >
        {tr('Skip to main content', '跳到主要内容')}
      </a>
      {/* Desktop Left Marine Rail */}
      <aside className="hidden w-64 shrink-0 border-r border-[var(--rail-border)] lg:sticky lg:top-0 lg:block lg:h-screen">
        {renderRailContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          ref={mobileDrawerRef}
          role="dialog"
          aria-modal="true"
          aria-label={tr('Navigation menu', '导航菜单')}
          className="fixed inset-0 z-50 flex bg-black/60 lg:hidden"
          onClick={() => setMobileOpen(false)}
        >
          <div className="relative h-full w-72" onClick={(e) => e.stopPropagation()}>
            {renderRailContent(true)}
          </div>
        </div>
      )}

      {/* Main Observatory Surface */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 backdrop-blur">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label={tr('Open navigation menu', '打开导航菜单')}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)] lg:hidden"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="min-w-0">
                <h1 className="font-display truncate text-[1.25rem] font-bold text-[var(--ink-primary)] sm:text-[1.4rem]">
                  {title}
                </h1>
                {subtitle && (
                  <p className="truncate text-[12.5px] text-[var(--ink-secondary)]">
                    {subtitle}
                  </p>
                )}
              </div>
            </div>

            {actions && <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">{actions}</div>}
          </div>
          {siteSubNav && siteSubNav.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto border-t border-[var(--border-hairline)] px-4 py-2 lg:hidden">
              {siteSubNav.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={item.onClick}
                  className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-md px-3 py-1 text-[12px] font-semibold transition-colors ${
                    item.active
                      ? 'bg-[var(--accent-ink)] text-[var(--accent-ink-fg)]'
                      : 'border border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[var(--ink-secondary)]'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.badge !== undefined && item.badge !== '' && Number(item.badge) !== 0 && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                        item.active
                          ? 'bg-[#04110B]/20 text-[#04110B]'
                          : 'bg-rose-500/20 text-[#FB7185]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
          <div className="prism-hairline opacity-65" />
        </header>

        <main id="main-content" className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">{children}</main>
      </div>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        sites={sites}
        siteSubNav={siteSubNav}
        quickActions={quickActions}
      />
    </div>
  );
}
