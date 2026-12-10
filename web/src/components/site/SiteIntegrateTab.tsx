'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  PlayCircle,
  Radar,
  RefreshCw,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import { apiFetch, csvExportUrl, ivtEvidenceExportUrl } from '@/lib/api';
import { buildAiIntegrationPrompt, buildFrameworkSnippet, type FrameworkTab } from '@/lib/snippets';
import type { InstallVerifyResponse, PeriodKey, SelfTestReport, SiteConfig } from '@/lib/types';
import { useI18n } from '@/components/I18nProvider';

interface SiteIntegrateTabProps {
  site: SiteConfig;
  onSiteUpdated: (site: SiteConfig) => void;
}

export function SiteIntegrateTab({ site, onSiteUpdated }: SiteIntegrateTabProps) {
  const router = useRouter();
  const { lang, tr } = useI18n();
  const [origin, setOrigin] = useState('https://prismuv.com');
  const [fwTab, setFwTab] = useState<FrameworkTab>('html');
  const [copied, setCopied] = useState('');

  const [selfTest, setSelfTest] = useState<SelfTestReport | null>(null);
  const [runningTest, setRunningTest] = useState(false);

  const [verifyUrl, setVerifyUrl] = useState(`https://${site.domains[0] || 'example.com'}/`);
  const [verifying, setVerifying] = useState(false);
  const [verifyRes, setVerifyRes] = useState<InstallVerifyResponse | null>(null);
  const [diagErr, setDiagErr] = useState('');

  const [siteName, setSiteName] = useState(site.name);
  const [domainsInput, setDomainsInput] = useState((site.domains || []).join(', '));
  const [groupTagInput, setGroupTagInput] = useState(site.group_tag || 'Default');
  const [timezoneInput, setTimezoneInput] = useState(site.timezone || 'UTC');
  const [adclientInput, setAdclientInput] = useState(site.adclient || '');
  const [shareSlugInput, setShareSlugInput] = useState(site.public_share_slug || site.site_id);
  const [goalInput, setGoalInput] = useState(site.primary_goal_event);
  const [publicEnabled, setPublicEnabled] = useState(site.public_share_enabled);
  const [autositeEnabled, setAutositeEnabled] = useState(site.autosite_sync_enabled);
  const [syncNotice, setSyncNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [savingConfig, setSavingConfig] = useState(false);
  const [csvPeriod, setCsvPeriod] = useState<PeriodKey>('7d');
  const [confirmDeleteId, setConfirmDeleteId] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteErr, setDeleteErr] = useState('');
  const [showEdgeSecret, setShowEdgeSecret] = useState(false);
  const [rotatingSecret, setRotatingSecret] = useState(false);
  const [secretNotice, setSecretNotice] = useState('');
  const [verifyingBadge, setVerifyingBadge] = useState(false);
  const [badgeNotice, setBadgeNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setSiteName(site.name);
    setDomainsInput((site.domains || []).join(', '));
    setGroupTagInput(site.group_tag || 'Default');
    setTimezoneInput(site.timezone || 'UTC');
    setAdclientInput(site.adclient || '');
    setShareSlugInput(site.public_share_slug || site.site_id);
    setGoalInput(site.primary_goal_event);
    setPublicEnabled(site.public_share_enabled);
    setAutositeEnabled(site.autosite_sync_enabled);
    setVerifyUrl(`https://${site.domains[0] || 'example.com'}/`);
  }, [site]);

  useEffect(() => {
    try {
      setOrigin(window.location.origin);
    } catch {}
  }, []);

  const copy = (id: string, text: string) => {
    navigator.clipboard?.writeText(text);
    setCopied(id);
    setTimeout(() => setCopied(''), 1800);
  };

  const runSelfTest = async () => {
    setRunningTest(true);
    setDiagErr('');
    try {
      const res = await apiFetch<SelfTestReport>(`/v1/sites/${site.site_id}/self-test`, {
        method: 'POST',
      });
      setSelfTest(res);
    } catch (e: unknown) {
      setDiagErr(e instanceof Error ? e.message : tr('Self-test failed', '基础设施体检请求失败'));
    } finally {
      setRunningTest(false);
    }
  };

  const runVerifyInstall = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifying(true);
    setDiagErr('');
    try {
      const res = await apiFetch<InstallVerifyResponse>(`/v1/sites/${site.site_id}/verify-install`, {
        method: 'POST',
        body: JSON.stringify({ url: verifyUrl.trim() }),
      });
      setVerifyRes(res);
    } catch (e: unknown) {
      setDiagErr(e instanceof Error ? e.message : tr('Install verification failed', '线上探针扫描失败'));
    } finally {
      setVerifying(false);
    }
  };

  const saveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    setSyncNotice(null);
    const parsedDomains = domainsInput
      .split(',')
      .map((d) => d.trim())
      .filter(Boolean);
    if (!siteName.trim() || parsedDomains.length === 0) {
      setSavingConfig(false);
      setSyncNotice({
        kind: 'err',
        text: tr('Site name and at least one domain are required.', '站点名称与绑定域名不能为空。'),
      });
      return;
    }
    try {
      const res = await apiFetch<{ site: SiteConfig }>(`/v1/sites/${site.site_id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: siteName.trim(),
          domains: parsedDomains,
          group_tag: groupTagInput.trim() || 'Default',
          timezone: timezoneInput.trim() || 'UTC',
          adclient: adclientInput.trim(),
          public_share_slug: shareSlugInput.trim() || site.site_id,
          primary_goal_event: goalInput.trim() || 'tool_run_success',
          public_share_enabled: publicEnabled,
          autosite_sync_enabled: autositeEnabled,
        }),
      });
      onSiteUpdated(res.site);
      setSyncNotice({ kind: 'ok', text: tr('Site profile & settings saved.', '站点基本信息与监测配置已更新保存。') });
    } catch (err: unknown) {
      setSyncNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : tr('Failed to update site settings', '保存站点配置失败'),
      });
    } finally {
      setSavingConfig(false);
    }
  };

  const triggerSync = async () => {
    setSyncNotice({
      kind: 'ok',
      text: tr('Syncing daily aggregates to AutoSite Cloud Hub...', '正在推送汇总数据至 AutoSite 决策中枢...'),
    });
    try {
      const res = await apiFetch<{ synced_rows: number }>(`/v1/sites/${site.site_id}/sync-autosite`, {
        method: 'POST',
      });
      setSyncNotice({ kind: 'ok', text: tr(`Synced ${res.synced_rows} telemetry rows.`, `已同步 ${res.synced_rows} 条站点指标记录。`) });
    } catch (e: unknown) {
      setSyncNotice({ kind: 'err', text: e instanceof Error ? e.message : tr('Sync failed', '同步失败') });
    }
  };

  const handleDeleteSite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (confirmDeleteId.trim() !== site.site_id) return;
    setDeleting(true);
    setDeleteErr('');
    try {
      await apiFetch(`/v1/sites/${encodeURIComponent(site.site_id)}`, { method: 'DELETE' });
      router.push('/app');
    } catch (err: unknown) {
      setDeleteErr(err instanceof Error ? err.message : tr('Delete failed', '删除失败'));
      setDeleting(false);
    }
  };

  const handleRotateEdgeSecret = async () => {
    setRotatingSecret(true);
    setSecretNotice('');
    try {
      const res = await apiFetch<{ site: SiteConfig; edge_secret: string }>(
        `/v1/sites/${encodeURIComponent(site.site_id)}/edge-secret/rotate`,
        { method: 'POST' }
      );
      if (res.site) onSiteUpdated(res.site);
      setShowEdgeSecret(true);
      setSecretNotice(tr('Edge ingest secret rotated.', '已轮换并生成新的 Edge Secret。'));
    } catch (e: unknown) {
      setSecretNotice(e instanceof Error ? e.message : tr('Rotate failed', '轮换失败'));
    } finally {
      setRotatingSecret(false);
    }
  };

  const handleVerifyBadge = async () => {
    setVerifyingBadge(true);
    setBadgeNotice(null);
    try {
      const res = await apiFetch<{
        verified: boolean;
        checked_url?: string;
        user_plan?: string;
        bonus_applied?: boolean;
        bonus_monthly_events?: number;
        effective_free_monthly_events?: number;
        reason?: string;
        site?: SiteConfig;
      }>(`/v1/sites/${encodeURIComponent(site.site_id)}/verify-badge`, { method: 'POST' });
      if (res.verified) {
        if (res.site) onSiteUpdated(res.site);
        setBadgeNotice({
          kind: 'ok',
          text:
            res.bonus_applied === false
              ? tr(
                  `Badge verified cleanly on ${res.checked_url || 'homepage'}! Your ${res.user_plan || 'paid'} plan already includes full quota.`,
                  `已在 ${res.checked_url || '网站首页'} 核验通过认证徽章！当前订阅档位已包含更高事件额度，随时可切回 Free 档也保留权益。`
                )
              : tr(
                  `Badge verified on ${res.checked_url || 'homepage'}! Free monthly quota unlocked: 300,000 events/mo.`,
                  `已在 ${res.checked_url || '网站首页'} 检测到认证徽章！免费版每月事件额度已自动解锁为 300,000 条。`
                ),
        });
      } else {
        setBadgeNotice({
          kind: 'err',
          text: res.reason || tr('Badge snippet not detected on homepage yet.', '暂未在首页检测到徽章链接，请先部署后再核验。'),
        });
      }
    } catch (e: unknown) {
      setBadgeNotice({
        kind: 'err',
        text: e instanceof Error ? e.message : tr('Badge verification failed', '徽章核验失败'),
      });
    } finally {
      setVerifyingBadge(false);
    }
  };

  const snippet = buildFrameworkSnippet(fwTab, {
    siteId: site.site_id,
    origin,
    adguardMode: site.adguard_mode,
  });
  const aiPrompt = buildAiIntegrationPrompt({ siteId: site.site_id, origin, lang });

  const edgeSecretVal = site.edge_secret || '';
  const maskedEdgeSecret = edgeSecretVal
    ? `${edgeSecretVal.slice(0, 8)}${'•'.repeat(Math.max(8, edgeSecretVal.length - 8))}`
    : tr('Generated on create (write-scope required)', '创建站点时自动生成（需写权限查看）');
  const envSnippet = `PUBLIC_PRISMUV_SITE_ID=${site.site_id}\nPRISMUV_EDGE_SECRET=${edgeSecretVal}`;

  return (
    <div className="space-y-6">
      {/* 0. Site Credentials & Server .env */}
      <div className="panel space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
          <div className="flex items-start gap-2.5">
            <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-[var(--spec-human)]" />
            <div>
              <h3 className="text-[15.5px] font-semibold">
                {tr('Site Credentials & Server .env', '站点凭证与服务端环境变量 (.env)')}
              </h3>
              <p className="text-[12.5px] text-[var(--ink-secondary)]">
                {tr(
                  'Per-site credentials scoped strictly to this site ID for Worker / Next.js / Nginx /_t/edge forwarding. Keep PRISMUV_EDGE_SECRET server-side only.',
                  '每个站点独立隔离的接入凭证。将 PUBLIC_PRISMUV_SITE_ID 与 PRISMUV_EDGE_SECRET 配入服务端或 Cloudflare Worker（切勿暴露在前端浏览器代码中）。'
                )}
              </p>
            </div>
          </div>
          <button type="button" onClick={() => copy('site-env', envSnippet)} className="btn-secondary shrink-0 text-[12px]">
            {copied === 'site-env' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied === 'site-env' ? tr('Copied .env', '已复制 .env') : tr('Copy .env', '一键复制 .env')}
          </button>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3.5">
            <div className="text-[11.5px] font-medium text-[var(--ink-muted)]">
              Site ID (<code className="font-mono">PUBLIC_PRISMUV_SITE_ID</code>)
            </div>
            <div className="mt-2 flex items-center justify-between gap-2">
              <code className="min-w-0 truncate font-mono text-[13px] font-semibold text-[var(--ink-primary)]">
                {site.site_id}
              </code>
              <button type="button" onClick={() => copy('cred-id', site.site_id)} className="btn-secondary shrink-0 px-2.5 py-1 text-[11.5px]">
                {copied === 'cred-id' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied === 'cred-id' ? tr('Copied', '已复制') : tr('Copy', '复制')}
              </button>
            </div>
          </div>

          <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3.5">
            <div className="text-[11.5px] font-medium text-[var(--ink-muted)]">
              Edge Ingest Secret (<code className="font-mono">PRISMUV_EDGE_SECRET</code>)
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <code className="min-w-0 flex-1 truncate font-mono text-[12.5px] text-[var(--ink-primary)]">
                {showEdgeSecret && edgeSecretVal ? edgeSecretVal : maskedEdgeSecret}
              </code>
              <div className="flex shrink-0 items-center gap-1.5">
                {edgeSecretVal && (
                  <>
                    <button
                      type="button"
                      onClick={() => setShowEdgeSecret((v) => !v)}
                      aria-label={showEdgeSecret ? tr('Hide secret', '隐藏密钥') : tr('Show secret', '显示密钥')}
                      className="btn-secondary px-2.5 py-1 text-[11.5px]"
                    >
                      {showEdgeSecret ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      {showEdgeSecret ? tr('Hide', '隐藏') : tr('Show', '显示')}
                    </button>
                    <button type="button" onClick={() => copy('cred-edge', edgeSecretVal)} className="btn-secondary px-2.5 py-1 text-[11.5px]">
                      {copied === 'cred-edge' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copied === 'cred-edge' ? tr('Copied', '已复制') : tr('Copy', '复制')}
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={handleRotateEdgeSecret}
                  disabled={rotatingSecret}
                  className="btn-secondary px-2.5 py-1 text-[11.5px]"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${rotatingSecret ? 'animate-spin' : ''}`} />
                  {rotatingSecret ? tr('Rotating...', '轮换中...') : tr('Rotate', '轮换密钥')}
                </button>
              </div>
            </div>
            {secretNotice && <div className="mt-1.5 text-[11.5px] font-medium text-[var(--spec-human)]">{secretNotice}</div>}
          </div>
        </div>
      </div>

      {/* 1. Live Production Tag Scanner + Collapsible Advanced Infra Self-Test */}
      <div className="panel space-y-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-hairline)] pb-3">
          <div>
            <h3 className="text-[15.5px] font-semibold">{tr('Live Production Tag & SDK Verifier', '线上源码与真实 SDK 探针验真')}</h3>
            <p className="text-[12.5px] text-[var(--ink-secondary)]">
              {tr('Fetches any live URL server-side, checks script/data-site attributes, and validates the delivered SDK bundle (catches Worker fail_open stubs).', '贴入任意已上线页面 URL 一键检查安装代码是否正确生效（可自动识别缓存空桩或拦截）。')}
            </p>
          </div>
          <span className="rounded-full bg-[var(--spec-human-soft)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--spec-human)]">
            {tr('Step 3 · Verify Live', '第 3 步 · 装好后点此验真')}
          </span>
        </div>

        <form onSubmit={runVerifyInstall} className="flex flex-wrap gap-2">
          <input
            value={verifyUrl}
            onChange={(e) => setVerifyUrl(e.target.value)}
            aria-label={tr('Page URL to verify SDK installation', '要校验接入状态的页面网址')}
            className="min-w-[240px] flex-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 font-mono text-[12.5px] outline-none"
          />
          <button type="submit" disabled={verifying} className="btn-primary shrink-0 text-[12px]">
            <Radar className="h-3.5 w-3.5" />
            {verifying ? tr('Scanning...', '扫描中...') : tr('Verify Tag', '扫描检测')}
          </button>
        </form>

        {verifyRes && (
          <div className="space-y-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3.5 text-[12.5px]">
            <div className="font-semibold text-[var(--ink-primary)]">{verifyRes.message}</div>
            <div className="grid grid-cols-2 gap-1.5 pt-1 font-mono text-[11.5px] text-[var(--ink-secondary)] sm:grid-cols-5">
              <span>HTTP: {verifyRes.status_code}</span>
              <span>SDK Tag: {verifyRes.has_script ? 'FOUND' : 'MISSING'}</span>
              <span>data-site: {verifyRes.has_site_attr ? 'MATCHED' : 'MISSING'}</span>
              <span>
                Bundle:{' '}
                {verifyRes.sdk_fail_open
                  ? 'FAIL_OPEN STUB'
                  : verifyRes.sdk_live
                    ? `LIVE (${verifyRes.sdk_status_code || 200})`
                    : `UNAVAILABLE (${verifyRes.sdk_status_code || 0})`}
              </span>
              <span>Error Queue: {verifyRes.has_error_queue ? 'READY' : 'OPTIONAL'}</span>
            </div>
          </div>
        )}

        <details className="group rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)]/50">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-2.5 text-[12.5px] font-semibold text-[var(--ink-secondary)] [&::-webkit-details-marker]:hidden">
            <span>{tr('Advanced Developer Self-Diagnostic (DB / Partitions / IVT)', '高级开发者六维系统自检（数据库 / 分区 / 风控链路）')}</span>
            <ChevronDown className="h-4 w-4 text-[var(--ink-muted)] transition-transform group-open:rotate-180" />
          </summary>
          <div className="space-y-3 border-t border-[var(--border-hairline)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[12px] text-[var(--ink-muted)]">
                {tr('Verifies DB, monthly partition, IVT scoring, GEO classifier, <4KB SDK & handshake.', '校验数据库、月度分区、三层风控、GEO 识别、探针体积及回传握手状态。')}
              </p>
              <button type="button" onClick={runSelfTest} disabled={runningTest} className="btn-secondary text-[12px]">
                <PlayCircle className="h-3.5 w-3.5" />
                {runningTest ? tr('Running...', '检查中...') : tr('Run Self-Test', '运行一键体检')}
              </button>
            </div>
            {diagErr && (
              <div className="rounded-md border border-rose-500/40 bg-[var(--spec-bot-soft)] px-3 py-2 text-[12px] text-[var(--spec-bot)]">
                {diagErr}
              </div>
            )}
            {selfTest && (
              <div className="space-y-2">
                {selfTest.checks.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-[12.5px]"
                  >
                    <span className="flex items-center gap-2 font-medium">
                      {c.passed ? (
                        <CheckCircle2 className="h-4 w-4 text-[var(--spec-human)]" />
                      ) : (
                        <XCircle className="h-4 w-4 text-[var(--spec-bot)]" />
                      )}
                      {c.label}
                    </span>
                    <span className="font-mono text-[11.5px] text-[var(--ink-muted)]">{c.detail}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </details>
      </div>

      {/* 3-Step Non-Technical Quick Install Guide */}
      <div className="panel grid gap-3 p-4 text-[12.5px] sm:grid-cols-3">
        <div>
          <div className="font-mono text-[11px] font-bold text-[var(--spec-human)]">STEP 1</div>
          <div className="mt-0.5 font-semibold text-[var(--ink-primary)]">{tr('Pick Your Website Stack', '1. 选择你的建站平台')}</div>
          <div className="text-[12px] text-[var(--ink-muted)]">{tr('Standard HTML / WordPress works in 1 click without touching servers.', '常规建站选 1-LINE JS 或 WordPress，无需碰服务器配置。')}</div>
        </div>
        <div>
          <div className="font-mono text-[11px] font-bold text-[var(--spec-crawler)]">STEP 2</div>
          <div className="mt-0.5 font-semibold text-[var(--ink-primary)]">{tr('Paste Once Into Site Header', '2. 粘贴 1 行脚本到网站页头')}</div>
          <div className="text-[12px] text-[var(--ink-muted)]">{tr('Zero cookies required; automatically enables analytics, bot guard, and crash alerts.', '免 Cookie 不弹窗，装好即自动开启统计、反爬护盾与报错收集。')}</div>
        </div>
        <div>
          <div className="font-mono text-[11px] font-bold text-[var(--spec-human)]">STEP 3</div>
          <div className="mt-0.5 font-semibold text-[var(--ink-primary)]">{tr('Click Scan Above to Confirm', '3. 保存发布后点击上方「扫描检测」')}</div>
          <div className="text-[12px] text-[var(--ink-muted)]">{tr('Takes 2 seconds to verify live delivery on your production URL.', '2 秒即可自动核验线上页面是否已成功上报真实数据。')}</div>
        </div>
      </div>

      {/* 2. Framework Snippet Generator + AI Prompt */}
      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        <div className="panel overflow-hidden lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-inset)] px-4 py-2.5">
            <div className="flex flex-wrap gap-1">
              {(['html', 'nextjs', 'worker', 'vite', 'astro', 'wordpress'] as FrameworkTab[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setFwTab(t)}
                  className={`min-h-[34px] rounded px-2.5 py-1 text-[12px] font-semibold uppercase ${
                    fwTab === t ? 'bg-[var(--accent-ink)] text-[var(--accent-ink-fg)]' : 'text-[var(--ink-secondary)]'
                  }`}
                >
                  {t === 'html' ? '1-LINE JS' : t}
                </button>
              ))}
            </div>
            <button type="button" onClick={() => copy('site-snip', snippet)} className="btn-primary text-[12px]">
              {copied === 'site-snip' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied === 'site-snip' ? tr('Copied', '已复制') : tr('Copy Snippet', '复制代码')}
            </button>
          </div>
          <pre tabIndex={0} className="max-h-[460px] overflow-x-auto whitespace-pre-wrap break-words [overflow-wrap:anywhere] bg-[#040A14] p-4 font-mono text-[12px] leading-relaxed text-[#D8EAE7]">
            {snippet}
          </pre>
        </div>

        <div className="panel space-y-4 p-5 lg:col-span-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-semibold text-[var(--ink-primary)]">
              <Sparkles className="h-4 w-4 text-[var(--spec-human)]" />
              <span>{tr('One-Shot AI Coding Prompt', 'AI 编程助手一键接码指令')}</span>
            </div>
            <button type="button" onClick={() => copy('site-ai', aiPrompt)} className="btn-secondary text-[12px]">
              {copied === 'site-ai' ? tr('Copied', '已复制') : tr('Copy', '复制')}
            </button>
          </div>
          <pre className="whitespace-pre-wrap break-words [overflow-wrap:anywhere] rounded-md bg-[var(--bg-inset)] p-3 font-mono text-[12px] text-[var(--ink-secondary)]">
            {aiPrompt}
          </pre>

          <form onSubmit={saveConfig} className="space-y-3 border-t border-[var(--border-hairline)] pt-4 text-[13px]">
            <h4 className="font-semibold text-[var(--ink-primary)]">
              {tr('Site Profile & Telemetry Settings', '站点基本信息与监测设置')}
            </h4>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="edit-site-name" className="mb-1 block text-[12px] font-semibold text-[var(--ink-secondary)]">
                  {tr('Display Name', '站点显示名称')}
                </label>
                <input
                  id="edit-site-name"
                  required
                  value={siteName}
                  onChange={(e) => setSiteName(e.target.value)}
                  className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-1.5 text-[12.5px]"
                />
              </div>
              <div>
                <label htmlFor="edit-site-group" className="mb-1 block text-[12px] font-semibold text-[var(--ink-secondary)]">
                  {tr('Group Tag', '业务分组标签')}
                </label>
                <input
                  id="edit-site-group"
                  value={groupTagInput}
                  onChange={(e) => setGroupTagInput(e.target.value)}
                  placeholder="Default"
                  className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-1.5 text-[12.5px]"
                />
              </div>
            </div>
            <div>
              <label htmlFor="edit-site-domains" className="mb-1 block text-[12px] font-semibold text-[var(--ink-secondary)]">
                {tr('Allowed Hostnames (comma-separated)', '绑定白名单域名（英文逗号分隔）')}
              </label>
              <input
                id="edit-site-domains"
                required
                value={domainsInput}
                onChange={(e) => setDomainsInput(e.target.value)}
                className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-1.5 font-mono text-[12.5px]"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="edit-site-adclient" className="mb-1 block text-[12px] font-semibold text-[var(--ink-secondary)]">
                  {tr('Google AdSense Publisher ID', 'AdSense 发布商 ID（可选）')}
                </label>
                <input
                  id="edit-site-adclient"
                  value={adclientInput}
                  onChange={(e) => setAdclientInput(e.target.value)}
                  placeholder="ca-pub-0000000000000000"
                  className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-1.5 font-mono text-[12px]"
                />
              </div>
              <div>
                <label htmlFor="edit-site-slug" className="mb-1 block text-[12px] font-semibold text-[var(--ink-secondary)]">
                  {tr('Public Board Slug (/live/<slug>)', '公开看板路径 (/live/<slug>)')}
                </label>
                <input
                  id="edit-site-slug"
                  value={shareSlugInput}
                  onChange={(e) => setShareSlugInput(e.target.value)}
                  className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-1.5 font-mono text-[12px]"
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="edit-site-goal" className="mb-1 block text-[12px] font-semibold text-[var(--ink-secondary)]">
                  {tr('Primary Conversion Event', '默认核心转化事件名')}
                </label>
                <input
                  id="edit-site-goal"
                  value={goalInput}
                  onChange={(e) => setGoalInput(e.target.value)}
                  className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-1.5 font-mono text-[12.5px]"
                />
              </div>
              <div>
                <label htmlFor="edit-site-tz" className="mb-1 block text-[12px] font-semibold text-[var(--ink-secondary)]">
                  {tr('Timezone', '统计时区')}
                </label>
                <input
                  id="edit-site-tz"
                  value={timezoneInput}
                  onChange={(e) => setTimezoneInput(e.target.value)}
                  placeholder="UTC"
                  className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-1.5 font-mono text-[12px]"
                />
              </div>
            </div>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={publicEnabled}
                onChange={(e) => setPublicEnabled(e.target.checked)}
                className="accent-[var(--spec-human)]"
              />
              <span>{tr('Public Share Board (/live)', '启用公开审计看板 (/live)')}</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={autositeEnabled}
                onChange={(e) => setAutositeEnabled(e.target.checked)}
                className="accent-[var(--spec-human)]"
              />
              <span>{tr('AutoSite Cloud Hub Daily Bridge', '自动回传指标至 AutoSite 决策中枢')}</span>
            </label>
            <div className="flex flex-wrap gap-2 pt-1">
              <button type="submit" disabled={savingConfig} className="btn-primary text-[12px]">
                {savingConfig ? tr('Saving...', '保存中...') : tr('Save Settings', '保存设置')}
              </button>
              <button type="button" onClick={triggerSync} className="btn-secondary text-[12px]">
                <RefreshCw className="h-3.5 w-3.5" />
                {tr('Sync AutoSite Now', '立即同步数据')}
              </button>
            </div>
            {syncNotice && (
              <div
                className={`text-[12px] font-medium ${
                  syncNotice.kind === 'err' ? 'text-[var(--spec-bot)]' : 'text-[var(--spec-human)]'
                }`}
              >
                {syncNotice.text}
              </div>
            )}
          </form>
        </div>
      </div>

      {/* 2.5 Verified Human Certificate & 3x Quota PLG Flywheel */}
      <div className="panel space-y-4 border border-emerald-500/30 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-3">
          <div>
            <h3 className="text-[15.5px] font-semibold">
              {tr(
                'Verified Human Traffic Badge · Unlock 3× Free Monthly Events (100K → 300K)',
                '挂载「真实人类流量核验徽章」· 免费版月额度立升 3 倍（10 万 → 30 万条）'
              )}
            </h3>
            <p className="text-[12.5px] text-[var(--ink-secondary)]">
              {tr(
                'Enable Public Share Board above, embed the live SVG badge on your footer or README, and click Verify to claim +200K/mo events automatically.',
                '上方开启公开看板 (/live) 并把认证徽章嵌入网站页脚或 GitHub README 后点击一键核验，立即自动赠送每月 +20 万事件额度。'
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {site.badge_verified_at ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--spec-human-soft)] px-3 py-1 font-mono text-[11.5px] font-semibold text-[var(--spec-human)]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {tr('Badge Verified (+200K/mo)', '已核验解锁 (+20万/月)')}
              </span>
            ) : (
              <span className="rounded-full bg-[var(--bg-inset)] px-3 py-1 font-mono text-[11.5px] text-[var(--ink-muted)]">
                {tr('Not Verified Yet', '尚未核验徽章')}
              </span>
            )}
            <button
              type="button"
              disabled={verifyingBadge || !site.public_share_enabled}
              onClick={handleVerifyBadge}
              className="btn-primary text-[12px]"
            >
              {verifyingBadge ? tr('Checking Homepage...', '核验首页中...') : tr('Verify Badge on Homepage', '一键核验并扩容')}
            </button>
          </div>
        </div>

        {badgeNotice && (
          <div
            className={`rounded-md border px-3 py-2 text-[12.5px] ${
              badgeNotice.kind === 'ok'
                ? 'border-emerald-500/40 bg-[var(--spec-human-soft)] text-[var(--spec-human)]'
                : 'border-amber-500/40 bg-amber-500/10 text-amber-200'
            }`}
          >
            {badgeNotice.text}
          </div>
        )}

        {(() => {
          const slugSafe = (shareSlugInput || site.public_share_slug || site.site_id).trim();
          const badgeImgUrl = `${origin}/v1/public/verified-badge.svg?slug=${encodeURIComponent(slugSafe)}`;
          const badgePageUrl = `${origin}/live/${encodeURIComponent(slugSafe)}`;
          const htmlSnippet = `<a href="${badgePageUrl}" target="_blank" rel="noopener"><img src="${badgeImgUrl}" alt="PrismUV Verified Human Traffic" height="24" /></a>`;
          const mdSnippet = `[![PrismUV Verified Human Traffic](${badgeImgUrl})](${badgePageUrl})`;
          return (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-3 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3.5 py-2.5 text-[12px]">
                <span className="font-semibold text-[var(--ink-secondary)]">{tr('Live SVG Preview:', '实时徽章预览：')}</span>
                <img
                  src={`/v1/public/verified-badge.svg?slug=${encodeURIComponent(slugSafe)}`}
                  alt="PrismUV Verified Badge Preview"
                  width={236}
                  height={24}
                  className="h-6 w-auto"
                />
                {!site.public_share_enabled && (
                  <span className="text-amber-300">
                    {tr('Enable & save Public Share Board above first.', '请先在上方勾选「启用公开审计看板 (/live)」并保存。')}
                  </span>
                )}
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                {(
                  [
                    ['badge-html', tr('Footer HTML Embed', '网站页脚 HTML 代码'), htmlSnippet],
                    ['badge-md', tr('GitHub README Markdown', 'GitHub README Markdown'), mdSnippet],
                  ] as const
                ).map(([key, title, code]) => (
                  <div key={key} className="min-w-0 space-y-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-semibold text-[var(--ink-secondary)]">{title}</span>
                      <button
                        type="button"
                        onClick={() => copy(key, code)}
                        className="inline-flex items-center gap-1 rounded border border-[var(--border-hairline)] px-2 py-0.5 text-[11px] font-semibold"
                      >
                        {copied === key ? <Check className="h-3 w-3 text-[var(--spec-human)]" /> : <Copy className="h-3 w-3" />}
                        {copied === key ? tr('Copied', '已复制') : tr('Copy', '复制')}
                      </button>
                    </div>
                    <pre tabIndex={0} className="max-w-full overflow-x-auto font-mono text-[11px] text-[var(--ink-primary)]">
                      {code}
                    </pre>
                  </div>
                ))}
              </div>
            </div>
          );
        })()}
      </div>

      {/* 3. CSV Exports & Danger Zone */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="panel space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
            <div>
              <h3 className="text-[15.5px] font-semibold">{tr('CSV Telemetry Exports', '原始指标 CSV 一键导出')}</h3>
              <p className="text-[12.5px] text-[var(--ink-secondary)]">
                {tr('Download clean human metrics, sources, AI crawlers, and errors.', '导出干净访客页面、来源渠道、AI 爬虫与 JS 报错报表。')}
              </p>
            </div>
            <div className="inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-0.5 text-[12px]">
              {(['24h', '7d', '30d'] as PeriodKey[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setCsvPeriod(p)}
                  className={`rounded px-2 py-1 font-medium ${
                    csvPeriod === p ? 'bg-[var(--accent-ink)] text-[var(--accent-ink-fg)]' : 'text-[var(--ink-secondary)]'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {(
              [
                ['pages', tr('Pages CSV', '页面明细')],
                ['sources', tr('Sources CSV', '来源渠道')],
                ['crawlers', tr('Crawlers CSV', 'AI 爬虫')],
                ['errors', tr('Errors CSV', 'JS 报错')],
              ] as const
            ).map(([kind, label]) => (
              <a
                key={kind}
                href={csvExportUrl(site.site_id, kind, csvPeriod)}
                download
                className="btn-secondary min-h-[40px] justify-center text-[12px]"
              >
                <Download className="h-3.5 w-3.5" />
                {label}
              </a>
            ))}
            <a
              href={ivtEvidenceExportUrl(site.site_id, csvPeriod, 'md')}
              download
              className="btn-secondary min-h-[40px] justify-center border-emerald-500/35 text-[12px] text-[var(--spec-human)]"
            >
              <Download className="h-3.5 w-3.5" />
              {tr('IVT Evidence (.md)', 'AdSense 取证包')}
            </a>
          </div>
        </div>

        <div className="panel space-y-4 p-5">
          <div className="border-b border-[var(--border-hairline)] pb-3">
            <h3 className="text-[15.5px] font-semibold text-[var(--spec-bot)]">
              {tr('Danger Zone · Delete Site', '危险操作 · 删除观测站点')}
            </h3>
            <p className="text-[12.5px] text-[var(--ink-secondary)]">
              {tr(
                `Type "${site.site_id}" to permanently delete this site, its funnels, and goals.`,
                `输入站点标识 "${site.site_id}" 以永久移除该站点及其漏斗、转化目标配置。`
              )}
            </p>
          </div>
          <form onSubmit={handleDeleteSite} className="flex flex-wrap items-center gap-2.5">
            <input
              value={confirmDeleteId}
              onChange={(e) => setConfirmDeleteId(e.target.value)}
              placeholder={site.site_id}
              aria-label={tr('Confirm site ID to delete', '确认要删除的站点标识')}
              className="min-h-[40px] min-w-[180px] flex-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-1.5 font-mono text-[12.5px] outline-none focus:border-rose-400"
            />
            <button
              type="submit"
              disabled={deleting || confirmDeleteId.trim() !== site.site_id}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-rose-500/40 bg-rose-500/15 px-3.5 py-2 text-[12.5px] font-semibold text-[var(--spec-bot)] transition-colors hover:bg-rose-500/25 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {deleting ? tr('Deleting...', '删除中...') : tr('Delete Site', '确认删除站点')}
            </button>
          </form>
          {deleteErr && <div className="text-[12px] text-[var(--spec-bot)]">{deleteErr}</div>}
        </div>
      </div>
    </div>
  );
}
