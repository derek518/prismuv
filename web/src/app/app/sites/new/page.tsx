'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, CheckCircle2, ChevronDown, Copy, Eye, EyeOff, KeyRound, PlayCircle, Radar, Sparkles, XCircle } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { LiveHandshakeRadar } from '@/components/LiveHandshakeRadar';
import { useI18n } from '@/components/I18nProvider';
import { apiFetch } from '@/lib/api';
import { buildAiIntegrationPrompt, buildFrameworkSnippet, type FrameworkTab } from '@/lib/snippets';
import type {
  AdGuardMode,
  InstallVerifyResponse,
  SelfTestReport,
  SiteConfig,
  UserProfile,
} from '@/lib/types';

export default function NewSiteWizardPage() {
  const router = useRouter();
  const { lang, tr } = useI18n();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [sites, setSites] = useState<SiteConfig[]>([]);

  const [name, setName] = useState('');
  const [domainsRaw, setDomainsRaw] = useState('');
  const [customSiteId, setCustomSiteId] = useState('');
  const [groupTag, setGroupTag] = useState('Default');
  const [adclient, setAdclient] = useState('');
  const [adguardMode, setAdguardMode] = useState<AdGuardMode>('shadow');
  const [goalEvent, setGoalEvent] = useState('tool_run_success');
  const [publicShare, setPublicShare] = useState(false);
  const [showEdgeSecret, setShowEdgeSecret] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState('');
  const [createdSite, setCreatedSite] = useState<SiteConfig | null>(null);

  const [origin, setOrigin] = useState('https://prismuv.com');
  const [fwTab, setFwTab] = useState<FrameworkTab>('html');
  const [copied, setCopied] = useState('');
  const [verifyRes, setVerifyRes] = useState<InstallVerifyResponse | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [selfTest, setSelfTest] = useState<SelfTestReport | null>(null);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    try {
      setOrigin(window.location.origin);
    } catch {}
    Promise.all([
      apiFetch<{ user: UserProfile }>('/auth/me'),
      apiFetch<{ sites: SiteConfig[] }>('/v1/sites'),
    ])
      .then(([meRes, sitesRes]) => {
        setUser(meRes.user);
        setSites(sitesRes.sites);
      })
      .catch((e: Error) => {
        if (e.message === 'UNAUTHORIZED') router.replace('/login');
      });
  }, [router]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErr('');
    const domains = domainsRaw
      .split(',')
      .map((d) => d.trim())
      .filter(Boolean);
    try {
      const res = await apiFetch<{ site: SiteConfig }>('/v1/sites', {
        method: 'POST',
        body: JSON.stringify({
          site_id: customSiteId.trim() || undefined,
          name: name.trim(),
          domains,
          group_tag: groupTag.trim() || 'Default',
          adclient: adclient.trim(),
          adguard_mode: adguardMode,
          primary_goal_event: goalEvent.trim() || 'tool_run_success',
          public_share_enabled: publicShare,
          autosite_sync_enabled: true,
        }),
      });
      setCreatedSite(res.site);
      setSites((prev) => [...prev, res.site]);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : tr('Could not create site', '创建站点失败'));
    } finally {
      setSubmitting(false);
    }
  };

  const copy = (id: string, val: string) => {
    navigator.clipboard?.writeText(val);
    setCopied(id);
    setTimeout(() => setCopied(''), 1800);
  };

  const runVerifyInstall = async () => {
    if (!createdSite) return;
    setVerifying(true);
    setErr('');
    try {
      const res = await apiFetch<InstallVerifyResponse>(`/v1/sites/${createdSite.site_id}/verify-install`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setVerifyRes(res);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : tr('Verify install failed', '线上探针扫描失败'));
    }
    setVerifying(false);
  };

  const runSelfTest = async () => {
    if (!createdSite) return;
    setTesting(true);
    setErr('');
    try {
      const res = await apiFetch<SelfTestReport>(`/v1/sites/${createdSite.site_id}/self-test`, {
        method: 'POST',
      });
      setSelfTest(res);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : tr('Self-test failed', '基础设施体检失败'));
    }
    setTesting(false);
  };

  return (
    <AppShell
      user={user}
      sites={sites}
      title={tr('Add & Instrument Site', '新增接入站点向导')}
      subtitle={tr(
        'Foolproof 2-step setup: register your domain, paste 1 snippet or run AI prompt, and verify live ingestion.',
        '傻瓜式两步接码：登记域名 -> 复制任意框架代码或 AI 一键指令 -> 自动连通性与源码扫描验真。'
      )}
    >
      {!createdSite ? (
        <div className="mx-auto max-w-2xl">
          <form onSubmit={handleCreate} className="panel space-y-5 p-6 sm:p-8">
            <h2 className="font-display text-[1.35rem] font-bold">
              {tr('Step 1 · Register Site Identity', '第一步 · 登记监控站点信息')}
            </h2>

            {err && (
              <div className="rounded-md border border-rose-500/40 bg-[var(--spec-bot-soft)] px-3.5 py-2.5 text-[13px] text-[var(--spec-bot)]">
                {err}
              </div>
            )}

            <div>
              <label htmlFor="site-name" className="mb-1.5 block text-[13px] font-medium text-[var(--ink-secondary)]">
                {tr('Site Display Name', '站点名称')}
              </label>
              <input
                id="site-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="PDF Wizard Studio"
                className="min-h-[42px] w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3.5 py-2 text-[14px] outline-none focus:border-[var(--spec-human)]"
              />
            </div>

            <div>
              <label htmlFor="site-domains" className="mb-1.5 block text-[13px] font-medium text-[var(--ink-secondary)]">
                {tr('Allowed Hostnames (comma-separated)', '绑定域名（多个可用英文逗号分隔）')}
              </label>
              <input
                id="site-domains"
                required
                value={domainsRaw}
                onChange={(e) => setDomainsRaw(e.target.value)}
                placeholder="pdfwizard.app, www.pdfwizard.app"
                className="min-h-[42px] w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3.5 py-2 font-mono text-[13.5px] outline-none focus:border-[var(--spec-human)]"
              />
            </div>

            <div>
              <label htmlFor="site-custom-id" className="mb-1.5 block text-[13px] font-medium text-[var(--ink-secondary)]">
                {tr('Custom Site ID (optional)', '自定义站点 ID（可选）')}
              </label>
              <input
                id="site-custom-id"
                value={customSiteId}
                onChange={(e) => setCustomSiteId(e.target.value)}
                placeholder={tr('Leave blank to auto-generate e.g. aisignal-k7m4x9', '留空将自动生成唯一标识，如 aisignal-k7m4x9')}
                className="min-h-[42px] w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3.5 py-2 font-mono text-[13.5px] outline-none focus:border-[var(--spec-human)]"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="site-adguard" className="mb-1.5 block text-[13px] font-medium text-[var(--ink-secondary)]">
                  {tr('Initial AdGuard Policy', '初始广告保护策略')}
                </label>
                <select
                  id="site-adguard"
                  value={adguardMode}
                  onChange={(e) => setAdguardMode(e.target.value as AdGuardMode)}
                  className="min-h-[42px] w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 text-[14px] outline-none"
                >
                  <option value="shadow">shadow ({tr('Observe · Recommended', '仅审计 · 推荐')})</option>
                  <option value="loose">loose</option>
                  <option value="balanced">balanced</option>
                  <option value="strict">strict</option>
                  <option value="off">off</option>
                </select>
              </div>

              <div>
                <label htmlFor="site-goal-event" className="mb-1.5 block text-[13px] font-medium text-[var(--ink-secondary)]">
                  {tr('Primary Conversion Event', '核心转化事件名')}
                </label>
                <input
                  id="site-goal-event"
                  value={goalEvent}
                  onChange={(e) => setGoalEvent(e.target.value)}
                  className="min-h-[42px] w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3.5 py-2 font-mono text-[13.5px] outline-none"
                />
              </div>
            </div>

            <details className="group rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)]/40">
              <summary className="flex cursor-pointer list-none items-center justify-between px-3.5 py-2.5 text-[12.5px] font-semibold text-[var(--ink-secondary)] [&::-webkit-details-marker]:hidden">
                <span>{tr('Advanced Options (Group Tag & AdSense ID)', '高级选项（站点分组标签与 Google AdSense ID）')}</span>
                <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" />
              </summary>
              <div className="grid gap-4 border-t border-[var(--border-hairline)] p-3.5 sm:grid-cols-2">
                <div>
                  <label htmlFor="site-group-tag" className="mb-1 block text-[12px] font-medium text-[var(--ink-secondary)]">
                    {tr('Portfolio Group Tag', '业务分组标签')}
                  </label>
                  <input
                    id="site-group-tag"
                    value={groupTag}
                    onChange={(e) => setGroupTag(e.target.value)}
                    placeholder="Default"
                    className="min-h-[38px] w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-[13px] outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="site-adclient" className="mb-1 block text-[12px] font-medium text-[var(--ink-secondary)]">
                    {tr('Google AdSense Client ID (optional)', 'AdSense 发布商 ID（可选）')}
                  </label>
                  <input
                    id="site-adclient"
                    value={adclient}
                    onChange={(e) => setAdclient(e.target.value)}
                    placeholder="ca-pub-0000000000000000"
                    className="min-h-[38px] w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono text-[12.5px] outline-none"
                  />
                </div>
              </div>
            </details>

            <label className="flex items-start gap-2.5 text-[13.5px] text-[var(--ink-secondary)]">
              <input
                type="checkbox"
                checked={publicShare}
                onChange={(e) => setPublicShare(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[var(--spec-human)]"
              />
              <span>
                {tr(
                  'Enable public verifiable proof board (/live/<slug>) — off by default; when enabled, exposes sanitized traffic & crawler metrics publicly without revenue or error details',
                  '启用公开可验证增长看板 (/live/<slug>) — 默认关闭；开启后将对外展示脱敏后的流量与爬虫统计，不含收入与报错明细'
                )}
              </span>
            </label>

            <div className="flex items-center justify-between pt-2">
              <Link href="/app" className="btn-secondary">
                {tr('Cancel', '取消')}
              </Link>
              <button type="submit" disabled={submitting} className="btn-primary">
                {submitting ? tr('Registering...', '正在登记...') : tr('Create & Generate Snippets', '创建站点并生成接入代码')}
              </button>
            </div>
          </form>
        </div>
      ) : (
        <div className="space-y-6">
          {err && (
            <div className="rounded-lg border border-[var(--spec-error)]/40 bg-[var(--spec-error)]/10 px-4 py-3 text-[13px] text-[var(--spec-error)]">
              {err}
            </div>
          )}
          <LiveHandshakeRadar siteId={createdSite.site_id} />

          {/* Site Credentials */}
          <div className="panel space-y-3 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
              <div className="flex items-center gap-2 font-semibold">
                <KeyRound className="h-4 w-4 text-[var(--spec-human)]" />
                <span>{tr('Site Credentials & Server .env', '站点凭证与服务端环境变量 (.env)')}</span>
              </div>
              <button
                type="button"
                onClick={() =>
                  copy(
                    'wizard-env',
                    `PUBLIC_PRISMUV_SITE_ID=${createdSite.site_id}\nPRISMUV_EDGE_SECRET=${createdSite.edge_secret || ''}`
                  )
                }
                className="btn-secondary text-[12px]"
              >
                {copied === 'wizard-env' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied === 'wizard-env' ? tr('Copied .env', '已复制 .env') : tr('Copy .env', '一键复制 .env')}
              </button>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <div className="flex items-center justify-between gap-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2">
                <div className="min-w-0">
                  <div className="text-[11px] text-[var(--ink-muted)]">PUBLIC_PRISMUV_SITE_ID</div>
                  <code className="block truncate font-mono text-[12.5px] font-semibold">{createdSite.site_id}</code>
                </div>
                <button type="button" onClick={() => copy('wiz-id', createdSite.site_id)} className="btn-secondary shrink-0 px-2.5 py-1 text-[11.5px]">
                  {copied === 'wiz-id' ? tr('Copied', '已复制') : tr('Copy', '复制')}
                </button>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2">
                <div className="min-w-0">
                  <div className="text-[11px] text-[var(--ink-muted)]">PRISMUV_EDGE_SECRET</div>
                  <code className="block truncate font-mono text-[12.5px]">
                    {showEdgeSecret && createdSite.edge_secret
                      ? createdSite.edge_secret
                      : `${(createdSite.edge_secret || 'pve_').slice(0, 8)}••••••••••••••••`}
                  </code>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowEdgeSecret((v) => !v)}
                    className="btn-secondary px-2 py-1 text-[11.5px]"
                  >
                    {showEdgeSecret ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                  {createdSite.edge_secret && (
                    <button type="button" onClick={() => copy('wiz-sec', createdSite.edge_secret || '')} className="btn-secondary px-2.5 py-1 text-[11.5px]">
                      {copied === 'wiz-sec' ? tr('Copied', '已复制') : tr('Copy', '复制')}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Framework Snippets */}
          <div className="panel overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-inset)] px-4 py-3">
              <div className="flex flex-wrap gap-1.5">
                {(['html', 'nextjs', 'worker', 'vite', 'astro', 'wordpress'] as FrameworkTab[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setFwTab(t)}
                    className={`rounded-md px-3 py-1 text-[12px] font-semibold uppercase ${
                      fwTab === t
                        ? 'bg-[var(--accent-ink)] text-[var(--accent-ink-fg)]'
                        : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {t === 'html' ? '1-LINE JS' : t}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() =>
                  copy(
                    'wizard-snip',
                    buildFrameworkSnippet(fwTab, {
                      siteId: createdSite.site_id,
                      origin,
                      adguardMode: createdSite.adguard_mode,
                    })
                  )
                }
                className="btn-primary text-[12px]"
              >
                {copied === 'wizard-snip' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied === 'wizard-snip' ? tr('Copied', '已复制') : tr('Copy Snippet', '复制代码')}
              </button>
            </div>
            <pre className="overflow-x-auto bg-[#040A14] p-4 font-mono text-[12px] leading-relaxed text-[#D8EAE7]">
              {buildFrameworkSnippet(fwTab, {
                siteId: createdSite.site_id,
                origin,
                adguardMode: createdSite.adguard_mode,
              })}
            </pre>
          </div>

          {/* 1-Click AI Prompt + Self Diagnostics */}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="panel space-y-3 p-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-semibold">
                  <Sparkles className="h-4 w-4 text-[var(--spec-human)]" />
                  <span>{tr('Or Let AI Wire This Site Automatically', '也可复制一键指令让 Cursor / Claude 自动集成')}</span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    copy('wizard-ai', buildAiIntegrationPrompt({ siteId: createdSite.site_id, origin, lang }))
                  }
                  className="btn-secondary text-[12px]"
                >
                  {copied === 'wizard-ai' ? tr('Copied', '已复制') : tr('Copy AI Prompt', '复制 AI 指令')}
                </button>
              </div>
              <pre className="whitespace-pre-wrap rounded-md bg-[var(--bg-inset)] p-3 font-mono text-[11.5px] text-[var(--ink-secondary)]">
                {buildAiIntegrationPrompt({ siteId: createdSite.site_id, origin, lang })}
              </pre>
            </div>

            <div className="panel space-y-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">{tr('Instant Self-Test & Tag Scanner', '一键体检与线上代码扫描')}</span>
                <div className="flex gap-2">
                  <button type="button" onClick={runVerifyInstall} disabled={verifying} className="btn-secondary text-[12px]">
                    <Radar className="h-3.5 w-3.5" />
                    {verifying ? tr('Scanning...', '扫描中...') : tr('Verify Live HTML', '扫描线上源码')}
                  </button>
                  <button type="button" onClick={runSelfTest} disabled={testing} className="btn-primary text-[12px]">
                    <PlayCircle className="h-3.5 w-3.5" />
                    {testing ? tr('Running...', '检查中...') : tr('Run 6-Point Self-Test', '运行一键体检')}
                  </button>
                </div>
              </div>

              {verifyRes && (
                <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3 text-[12.5px]">
                  <div className="font-semibold text-[var(--ink-primary)]">
                    {verifyRes.verified ? tr('SDK Verified Live', '已在线上检测到真实探针') : verifyRes.message}
                  </div>
                  <div className="mt-1 font-mono text-[11.5px] text-[var(--ink-secondary)]">
                    URL: {verifyRes.url} · HTTP {verifyRes.status_code} · tag={String(verifyRes.has_script)} · site={String(verifyRes.has_site_attr)} · sdk_live={String(Boolean(verifyRes.sdk_live))} · fail_open={String(Boolean(verifyRes.sdk_fail_open))}
                  </div>
                </div>
              )}

              {selfTest && (
                <div className="space-y-1.5">
                  {selfTest.checks.map((c) => (
                    <div key={c.id} className="flex items-center justify-between rounded bg-[var(--bg-inset)] px-3 py-1.5 text-[12px]">
                      <span className="flex items-center gap-2 font-medium">
                        {c.passed ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-[var(--spec-human)]" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5 text-[var(--spec-bot)]" />
                        )}
                        {c.label}
                      </span>
                      <span className="font-mono text-[11px] text-[var(--ink-muted)]">{c.detail}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
