'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BellRing, Check, Copy, CreditCard, KeyRound, Mail, Plus, Send, ShieldCheck } from 'lucide-react';
import { ConfirmActionButton } from '@/components/ConfirmActionButton';
import { AppShell } from '@/components/AppShell';
import { useI18n } from '@/components/I18nProvider';
import { apiFetch, formatCompact, formatRelativeTime } from '@/lib/api';
import type {
  ApiTokenRow,
  BillingStatusResponse,
  SiteConfig,
  UserProfile,
  WebhookConfig,
  WeeklyDigestPreviewResponse,
} from '@/lib/types';

export default function WorkspaceSettingsPage() {
  const router = useRouter();
  const { lang, tr } = useI18n();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [sites, setSites] = useState<SiteConfig[]>([]);
  const [tokens, setTokens] = useState<ApiTokenRow[]>([]);
  const [webhooks, setWebhooks] = useState<WebhookConfig[]>([]);
  const [billing, setBilling] = useState<BillingStatusResponse | null>(null);
  const [billingProvider, setBillingProvider] = useState<'auto' | 'creem' | 'stripe'>('auto');
  const [billingNotice, setBillingNotice] = useState('');
  const [billingBusy, setBillingBusy] = useState('');
  const [requestedPlan, setRequestedPlan] = useState<'pro' | 'enterprise' | null>(null);
  const [loading, setLoading] = useState(true);
  const [billingErr, setBillingErr] = useState('');
  const [sitesErr, setSitesErr] = useState('');
  const [tokensErr, setTokensErr] = useState('');
  const [webhooksErr, setWebhooksErr] = useState('');
  const [origin, setOrigin] = useState('https://prismuv.com');

  const [tokName, setTokName] = useState('');
  const [tokScope, setTokScope] = useState<'read' | 'write'>('read');
  const [tokSite, setTokSite] = useState('');
  const [newPlaintext, setNewPlaintext] = useState('');

  const [whName, setWhName] = useState('');
  const [whUrl, setWhUrl] = useState('');
  const [whChannel, setWhChannel] = useState<'generic' | 'slack' | 'discord' | 'feishu'>('discord');
  const [whSite, setWhSite] = useState('');
  const [whEvents, setWhEvents] = useState<string[]>([
    'ivt_spike',
    'js_error_new',
    'sdk_fail_open',
    'daily_digest',
    'weekly_digest',
  ]);
  const [whSecret, setWhSecret] = useState('');
  const [tokNotice, setTokNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [whNotice, setWhNotice] = useState('');
  const [digestPreview, setDigestPreview] = useState<WeeklyDigestPreviewResponse | null>(null);
  const [digestErr, setDigestErr] = useState('');
  const [digestBusy, setDigestBusy] = useState('');
  const [digestNotice, setDigestNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [copied, setCopied] = useState('');

  const loadAll = async () => {
    try {
      const [meRes, sitesRes, tokRes, whRes, bilRes, digRes] = await Promise.allSettled([
        apiFetch<{ user: UserProfile }>('/auth/me'),
        apiFetch<{ sites: SiteConfig[] }>('/v1/sites'),
        apiFetch<{ tokens: ApiTokenRow[] }>('/v1/tokens'),
        apiFetch<{ webhooks: WebhookConfig[] }>('/v1/webhooks'),
        apiFetch<BillingStatusResponse>('/v1/billing/status'),
        apiFetch<WeeklyDigestPreviewResponse>('/v1/digest/weekly/preview'),
      ]);

      if (meRes.status === 'rejected') {
        if (meRes.reason instanceof Error && meRes.reason.message === 'UNAUTHORIZED') {
          router.replace('/login');
          return;
        }
      } else {
        setUser(meRes.value.user);
      }

      if (sitesRes.status === 'fulfilled') {
        setSites(sitesRes.value.sites);
        setSitesErr('');
      } else {
        setSitesErr(sitesRes.reason instanceof Error ? sitesRes.reason.message : tr('Failed to load sites', '加载站点列表失败'));
      }

      if (tokRes.status === 'fulfilled') {
        setTokens(tokRes.value.tokens);
        setTokensErr('');
      } else {
        setTokensErr(tokRes.reason instanceof Error ? tokRes.reason.message : tr('Failed to load API tokens', '加载 API 密钥列表失败'));
      }

      if (whRes.status === 'fulfilled') {
        setWebhooks(whRes.value.webhooks);
        setWebhooksErr('');
      } else {
        setWebhooksErr(whRes.reason instanceof Error ? whRes.reason.message : tr('Failed to load webhooks', '加载 Webhook 列表失败'));
      }

      if (bilRes.status === 'fulfilled') {
        setBilling(bilRes.value);
        setBillingErr('');
      } else {
        setBillingErr(bilRes.reason instanceof Error ? bilRes.reason.message : tr('Failed to load billing status', '加载套餐账单状态失败'));
      }

      if (digRes.status === 'fulfilled') {
        setDigestPreview(digRes.value);
        setDigestErr('');
      } else {
        setDigestErr(
          digRes.reason instanceof Error
            ? digRes.reason.message
            : tr('Failed to load weekly ROI digest preview', '加载每周 ROI 简报预览失败')
        );
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    try {
      setOrigin(window.location.origin);
      const sp = new URLSearchParams(window.location.search);
      const q = sp.get('billing');
      const p = sp.get('plan');
      if (p === 'pro' || p === 'enterprise') setRequestedPlan(p);
      if (q === 'success') setBillingNotice(tr('Subscription checkout completed. Updating plan...', '订阅付款已完成，套餐正在刷新生效。'));
      if (q === 'cancelled') setBillingNotice(tr('Checkout cancelled.', '已取消支付跳转。'));
    } catch {}
    void loadAll();
  }, [router]);

  const startCheckout = async (planId: 'pro' | 'enterprise') => {
    setBillingBusy(planId);
    setBillingNotice('');
    try {
      const res = await apiFetch<{ url?: string }>('/v1/billing/checkout', {
        method: 'POST',
        body: JSON.stringify({ plan: planId, provider: billingProvider }),
      });
      if (res.url) window.location.href = res.url;
    } catch (err: unknown) {
      setBillingNotice(err instanceof Error ? err.message : tr('Checkout unavailable', '无法创建支付会话'));
    } finally {
      setBillingBusy('');
    }
  };

  const openPortal = async () => {
    setBillingBusy('portal');
    setBillingNotice('');
    try {
      const res = await apiFetch<{ url?: string }>('/v1/billing/portal', { method: 'POST' });
      if (res.url) window.location.href = res.url;
    } catch (err: unknown) {
      setBillingNotice(err instanceof Error ? err.message : tr('Portal unavailable', '无法打开账单中心'));
    } finally {
      setBillingBusy('');
    }
  };

  const createToken = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tokName.trim()) return;
    setTokNotice(null);
    try {
      const res = await apiFetch<{ token: ApiTokenRow; plaintext: string }>('/v1/tokens', {
        method: 'POST',
        body: JSON.stringify({
          name: tokName.trim(),
          scope: tokScope,
          site_id: tokSite || null,
        }),
      });
      setTokens((prev) => [res.token, ...prev]);
      setNewPlaintext(res.plaintext);
      setTokName('');
      setTokNotice({ kind: 'ok', text: tr('API token issued.', '新 API 密钥已签发。') });
    } catch (err: unknown) {
      setTokNotice({ kind: 'err', text: err instanceof Error ? err.message : tr('Token creation failed', '密钥签发失败') });
    }
  };

  const revokeToken = async (id: string) => {
    setTokNotice(null);
    try {
      await apiFetch(`/v1/tokens/${id}`, { method: 'DELETE' });
      setTokens((prev) => prev.filter((t) => t.id !== id));
      setTokNotice({ kind: 'ok', text: tr('Token revoked.', '密钥已吊销失效。') });
    } catch (err: unknown) {
      setTokNotice({ kind: 'err', text: err instanceof Error ? err.message : tr('Revoke failed', '吊销失败') });
    }
  };

  const toggleWebhookEvent = (evKey: string) => {
    setWhEvents((prev) => (prev.includes(evKey) ? prev.filter((k) => k !== evKey) : [...prev, evKey]));
  };

  const createWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    setWhNotice('');
    try {
      const res = await apiFetch<{ webhook: WebhookConfig }>('/v1/webhooks', {
        method: 'POST',
        body: JSON.stringify({
          name: whName.trim(),
          url: whUrl.trim(),
          channel_type: whChannel,
          site_id: whSite || null,
          events:
            whEvents.length > 0
              ? whEvents
              : ['ivt_spike', 'js_error_new', 'sdk_fail_open', 'daily_digest', 'weekly_digest'],
          secret: whSecret.trim(),
        }),
      });
      setWebhooks((prev) => [res.webhook, ...prev]);
      setWhName('');
      setWhUrl('');
      setWhSecret('');
      setWhNotice(tr('Webhook channel created.', 'Webhook 告警通道已添加。'));
    } catch (err: unknown) {
      setWhNotice(err instanceof Error ? err.message : tr('Create failed', '添加失败'));
    }
  };

  const toggleDigestEnabled = async () => {
    const nextVal = !(digestPreview?.weekly_digest_enabled ?? user?.weekly_digest_enabled ?? true);
    setDigestBusy('toggle');
    setDigestNotice(null);
    try {
      const res = await apiFetch<{ weekly_digest_enabled: boolean }>('/v1/account/preferences', {
        method: 'PATCH',
        body: JSON.stringify({ weekly_digest_enabled: nextVal }),
      });
      setDigestPreview((prev) =>
        prev ? { ...prev, weekly_digest_enabled: res.weekly_digest_enabled } : prev
      );
      setUser((prev) => (prev ? { ...prev, weekly_digest_enabled: res.weekly_digest_enabled } : prev));
      setDigestNotice({
        kind: 'ok',
        text: res.weekly_digest_enabled
          ? tr('Weekly Monday ROI Digest enabled.', '每周一 ROI 简报推送已开启。')
          : tr('Weekly Monday ROI Digest paused.', '每周一 ROI 简报推送已暂停。'),
      });
    } catch (err: unknown) {
      setDigestNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : tr('Failed to update digest preference', '更新简报偏好失败'),
      });
    } finally {
      setDigestBusy('');
    }
  };

  const sendDigestTest = async (channel: 'email' | 'webhook') => {
    setDigestBusy(channel);
    setDigestNotice(null);
    try {
      const res = await apiFetch<{
        ok: boolean;
        email?: { sent?: boolean; provider?: string; error?: string } | null;
        webhooks?: { attempted?: number; delivered?: number; error?: string } | null;
      }>('/v1/digest/weekly/send-test', {
        method: 'POST',
        body: JSON.stringify({ period: '7d', channel }),
      });
      if (channel === 'email') {
        if (res.email?.sent) {
          setDigestNotice({
            kind: 'ok',
            text: tr(`Test ROI email sent via ${res.email.provider}.`, `测试邮件已通过 ${res.email.provider} 发送至您的邮箱。`),
          });
        } else if (res.email?.error === 'email_not_configured') {
          setDigestNotice({
            kind: 'err',
            text: tr(
              'RESEND_API_KEY or SMTP_* is not configured on the server yet — configure it in .env or use Push to Webhook below.',
              '服务端尚未配置 RESEND_API_KEY 或 SMTP_* 邮件网关；请在环境变量中启用，或先使用右侧「推送到 Webhook」。'
            ),
          });
        } else {
          setDigestNotice({
            kind: 'err',
            text: res.email?.error || tr('Email delivery failed', '邮件发送失败'),
          });
        }
      } else {
        const attempted = res.webhooks?.attempted ?? 0;
        const delivered = res.webhooks?.delivered ?? 0;
        if (attempted === 0) {
          setDigestNotice({
            kind: 'err',
            text: tr('No enabled webhooks found yet — add Slack / Discord / Feishu below first.', '暂无启用的 Webhook 通道，请先在下方添加飞书/Discord/Slack 接收地址。'),
          });
        } else if (delivered > 0) {
          setDigestNotice({
            kind: 'ok',
            text: tr(`Weekly ROI digest delivered to ${delivered}/${attempted} webhook channel(s).`, `已成功将 7 日 ROI 简报推送至 ${delivered}/${attempted} 个告警通道。`),
          });
        } else {
          setDigestNotice({
            kind: 'err',
            text: res.webhooks?.error || tr('Webhook push returned non-2xx status', 'Webhook 推送失败'),
          });
        }
      }
    } catch (err: unknown) {
      setDigestNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : tr('Test dispatch failed', '测试推送失败'),
      });
    } finally {
      setDigestBusy('');
    }
  };

  const toggleWebhook = async (w: WebhookConfig) => {
    try {
      const res = await apiFetch<{ webhook: WebhookConfig }>(`/v1/webhooks/${w.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ enabled: !w.enabled }),
      });
      setWebhooks((prev) => prev.map((x) => (x.id === w.id ? { ...x, enabled: res.webhook.enabled } : x)));
    } catch (err: unknown) {
      setWhNotice(err instanceof Error ? err.message : tr('Update failed', '状态切换失败'));
    }
  };

  const testWebhook = async (id: string) => {
    setWhNotice(tr('Sending test payload...', '正在发送测试告警通知...'));
    try {
      const res = await apiFetch<{ delivered: boolean; status_code: number; error: string }>(
        `/v1/webhooks/${id}/test`,
        { method: 'POST' }
      );
      setWhNotice(
        res.delivered
          ? tr(`Delivered (HTTP ${res.status_code})`, `投递成功 (HTTP ${res.status_code})`)
          : tr(`Delivery status ${res.status_code}: ${res.error}`, `投递未确认: HTTP ${res.status_code} ${res.error}`)
      );
      loadAll().catch((e: unknown) => {
        setWhNotice(e instanceof Error ? e.message : tr('Failed to refresh webhook status', '刷新告警通道状态失败'));
      });
    } catch (err: unknown) {
      setWhNotice(err instanceof Error ? err.message : 'Test failed');
    }
  };

  const deleteWebhook = async (id: string) => {
    try {
      await apiFetch(`/v1/webhooks/${id}`, { method: 'DELETE' });
      setWebhooks((prev) => prev.filter((w) => w.id !== id));
    } catch (err: unknown) {
      setWhNotice(err instanceof Error ? err.message : tr('Delete failed', '删除失败'));
    }
  };

  const copy = (id: string, val: string) => {
    navigator.clipboard?.writeText(val);
    setCopied(id);
    setTimeout(() => setCopied(''), 1800);
  };

  const mcpSnippet = JSON.stringify(
    {
      mcpServers: {
        prismuv: {
          command: 'npx',
          args: ['-y', 'prismuv-mcp'],
          env: {
            PRISMUV_API_URL: origin,
            PRISMUV_TOKEN: newPlaintext || 'prism_live_YOUR_TOKEN',
          },
        },
      },
    },
    null,
    2
  );

  return (
    <AppShell
      user={user}
      sites={sites}
      title={tr('Billing, Plan Quotas & Settings', '套餐订阅、密钥与工作区设置')}
      subtitle={tr(
        'Manage your Pro/Enterprise subscription, real-time quotas, scoped REST/MCP tokens, and webhook alerts.',
        '管理 Pro / Enterprise 订阅方案与配额用量，以及 API 密钥和实时告警通道。'
      )}
    >
      {loading ? (
        <div key="settings-loading" className="animate-pulse space-y-6" aria-busy="true" aria-label={tr('Loading plan and settings', '加载订阅套餐与设置')}>
          <section className="panel space-y-5 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
              <div className="space-y-2">
                <div className="h-5 w-64 rounded bg-[var(--bg-inset)]" />
                <div className="h-3.5 w-80 max-w-full rounded bg-[var(--bg-inset)]" />
              </div>
              <div className="h-7 w-44 rounded-full bg-[var(--bg-inset)]" />
            </div>
            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-[var(--border-hairline)] bg-[var(--border-hairline)] sm:grid-cols-4">
              {Array.from({ length: 8 }).map((_, idx) => (
                <div key={idx} className="space-y-2 bg-[var(--bg-surface)] p-3.5">
                  <div className="h-3 w-20 rounded bg-[var(--bg-inset)]" />
                  <div className="h-4 w-24 rounded bg-[var(--bg-inset)]" />
                  <div className="h-1.5 w-full rounded-full bg-[var(--bg-inset)]" />
                </div>
              ))}
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              {Array.from({ length: 3 }).map((_, idx) => (
                <div key={idx} className="flex min-h-[210px] flex-col justify-between rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
                  <div className="space-y-2.5">
                    <div className="h-5 w-36 rounded bg-[var(--bg-inset)]" />
                    <div className="h-3.5 w-44 rounded bg-[var(--bg-inset)]" />
                    <div className="h-3.5 w-40 rounded bg-[var(--bg-inset)]" />
                    <div className="h-3.5 w-48 rounded bg-[var(--bg-inset)]" />
                  </div>
                  <div className="mt-4 h-9 w-full rounded bg-[var(--bg-inset)]" />
                </div>
              ))}
            </div>
          </section>
          <section className="panel space-y-4 p-5 sm:p-6">
            <div className="h-5 w-52 rounded bg-[var(--bg-inset)]" />
            <div className="h-10 w-full rounded bg-[var(--bg-inset)]" />
          </section>
        </div>
      ) : (
      <div key="settings-loaded" className="space-y-6">
        {/* 0. Plan, Quotas & Billing */}
        <section id="billing" className="panel space-y-5 p-5 sm:p-6">
          {!billing ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[15px] font-semibold text-[var(--ink-primary)]">
                  {tr('Billing & Plan Quotas Unavailable', '套餐与账单信息暂未就绪')}
                </div>
                <p className="mt-1 text-[12.5px] text-[var(--spec-bot)]">
                  {billingErr || tr('Unable to load subscription and quota status.', '无法读取当前套餐与配额用量。')}
                </p>
              </div>
              <button type="button" onClick={() => void loadAll()} className="btn-secondary text-[12px]">
                {tr('Retry', '重试加载')}
              </button>
            </div>
          ) : (
            <>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
              <div className="flex items-center gap-2.5">
                <CreditCard className="h-5 w-5 text-[var(--spec-human)]" />
                <div>
                  <h2 className="text-[16px] font-semibold">
                    {tr('Plan, Usage Quotas & Billing', '订阅套餐、配额用量与收款账单 (Creem / Stripe)')}
                  </h2>
                  <p className="text-[12.5px] text-[var(--ink-secondary)]">
                    {tr(
                      'Real-time resource usage and Creem (Alipay/Global MoR) or Stripe subscription checkout.',
                      '当前工作区各模块资源用量，支持 Creem（国内支付宝提现首选）与 Stripe 在线订阅结账。'
                    )}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-[var(--spec-human-soft)] px-3 py-1 font-mono text-[12px] font-bold uppercase text-[var(--spec-human)]">
                  {billing.limits.label} ({billing.plan})
                </span>
                {billing.limits.badge_quota_bonus_active && (
                  <span className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1 font-mono text-[11px] font-semibold text-[#10F5A0]">
                    {tr('3× Badge Bonus Active (300k/mo)', '认证徽章 3 倍额度生效中 (30万/月)')}
                  </span>
                )}
                {billing.subscription_status && billing.subscription_status !== 'inactive' && (
                  <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2.5 py-1 font-mono text-[11px] font-medium text-[var(--ink-secondary)]">
                    {billing.subscription_status}
                  </span>
                )}
                {billing.plan_period_end && (
                  <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                    {tr('Period ends', '周期截止')}: {new Date(billing.plan_period_end).toLocaleDateString(lang === 'zh' ? 'zh-CN' : 'en-US')}
                  </span>
                )}
                {billing.role === 'admin' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--spec-crawler-soft)] px-2.5 py-1 font-mono text-[11px] font-semibold text-[var(--spec-crawler)]">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Admin Override
                  </span>
                )}
                {billing.creem_enabled && billing.stripe_enabled && (
                  <div className="inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-0.5 text-[11.5px]">
                    {(['auto', 'creem', 'stripe'] as const).map((prov) => (
                      <button
                        key={prov}
                        type="button"
                        onClick={() => setBillingProvider(prov)}
                        className={`rounded px-2 py-0.5 font-medium capitalize ${
                          billingProvider === prov
                            ? 'bg-[var(--accent-ink)] text-[var(--accent-ink-fg)]'
                            : 'text-[var(--ink-secondary)]'
                        }`}
                      >
                        {prov === 'auto' ? tr('Auto', '自动') : prov}
                      </button>
                    ))}
                  </div>
                )}
                {(billing.has_billing_portal ?? (billing.has_stripe_customer && billing.stripe_enabled)) && (
                  <button
                    type="button"
                    disabled={billingBusy === 'portal'}
                    onClick={openPortal}
                    className="btn-secondary text-[12px]"
                  >
                    {tr('Manage Billing', '管理订阅账单')}
                  </button>
                )}
              </div>
            </div>

            {billingNotice && (
              <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3.5 py-2 text-[12.5px] font-medium text-[var(--spec-crawler)]">
                {billingNotice}
              </div>
            )}

            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-[var(--border-hairline)] bg-[var(--border-hairline)] sm:grid-cols-4">
              {(
                [
                  [tr('Tracked Sites', '站点数'), billing.usage.sites, billing.limits.max_sites],
                  [tr('Monthly Events', '本月事件数'), billing.usage.monthly_events, billing.limits.monthly_events],
                  [tr('Keywords / Site', '追踪关键词'), billing.usage.keywords, billing.limits.max_keywords_per_site],
                  [tr('GEO Audits / Day', '今日 GEO 体检'), billing.usage.geo_audits_today, billing.limits.daily_geo_audits],
                  [tr('SERP Checks / Day', '今日排名查词'), billing.usage.serp_checks_today || 0, billing.limits.daily_serp_checks || 10],
                  [
                    tr('AI Overview / Mo', '本月 Google AIO'),
                    billing.usage.ai_overview_checks_month || 0,
                    billing.limits.monthly_ai_overview_checks ?? 5,
                  ],
                  [
                    tr('ChatGPT Web / Mo', '本月 ChatGPT 引用'),
                    billing.usage.chatgpt_checks_month || 0,
                    billing.limits.monthly_chatgpt_checks ?? 0,
                  ],
                  [tr('Webhooks', '告警通道'), billing.usage.webhooks, billing.limits.max_webhooks],
                ] as const
              ).map(([label, used, limit]) => {
                const pct = Math.min(100, limit > 0 ? Math.round((used / limit) * 100) : 0);
                return (
                  <div key={label} className="space-y-1.5 bg-[var(--bg-surface)] p-3.5">
                    <div className="text-[11.5px] text-[var(--ink-muted)]">{label}</div>
                    <div className="tabular font-mono text-[13px] font-semibold text-[var(--ink-primary)]">
                      {formatCompact(used)} / {formatCompact(limit)}
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-[var(--bg-inset)]">
                      <div
                        className="h-full rounded-full bg-[var(--spec-human)]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              {billing.plans.map((tier) => {
                const isCurrent = billing.plan === tier.id;
                const isRequested = requestedPlan === tier.id && !isCurrent;
                const planKey = tier.id === 'enterprise' ? 'enterprise' : 'pro';
                const tierAvailable = billing.available_plans
                  ? billing.available_plans[planKey]
                  : Boolean(billing.billing_enabled ?? billing.stripe_enabled);
                return (
                  <div
                    key={tier.id}
                    className={`flex flex-col justify-between rounded-md border p-4 ${
                      isCurrent
                        ? 'border-[var(--spec-human)] bg-[var(--bg-inset)]'
                        : isRequested
                          ? 'border-[var(--spec-crawler)] bg-[var(--spec-crawler-soft)]/25'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-surface)]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-[var(--ink-primary)]">{tier.label}</span>
                          {isRequested && (
                            <span className="rounded bg-[var(--spec-crawler-soft)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--spec-crawler)]">
                              {tr('Selected', '预选')}
                            </span>
                          )}
                        </div>
                        <span className="font-display tabular text-[1.1rem] font-bold">
                          ${tier.price_usd}
                          {tier.price_usd > 0 && <span className="text-[11.5px] font-normal text-[var(--ink-muted)]">/mo</span>}
                        </span>
                      </div>
                      <ul className="mt-2.5 space-y-1 font-mono text-[11.5px] text-[var(--ink-secondary)]">
                        <li>{tier.max_sites} sites · {formatCompact(tier.monthly_events)} events/mo</li>
                        <li>{tier.max_keywords_per_site} keywords/site · {tier.daily_serp_checks} SERP/day</li>
                        <li>
                          {(tier.monthly_chatgpt_checks ?? 0) > 0
                            ? `${tier.monthly_ai_overview_checks ?? 0} Google AIO/mo · ${tier.monthly_chatgpt_checks ?? 0} ChatGPT Web/mo`
                            : `SERP pool + ${tier.monthly_ai_overview_checks ?? 5} Google AIO/mo`}
                        </li>
                        <li>{tier.daily_geo_audits} GEO audits/day · {tier.retention_days}d retention</li>
                      </ul>
                    </div>
                    <div className="mt-4">
                      {isCurrent ? (
                        <div className="rounded border border-[var(--spec-human)] bg-[var(--spec-human-soft)] py-1.5 text-center text-[12px] font-semibold text-[var(--spec-human)]">
                          {tr('Current Plan', '当前方案')}
                        </div>
                      ) : tier.id === 'free' ? (
                        <div className="py-1.5 text-center text-[12px] text-[var(--ink-muted)]">
                          {tr('Core Free Tier', '基础免费档位')}
                        </div>
                      ) : billing.has_active_subscription ? (
                        billing.has_billing_portal ? (
                          <button
                            type="button"
                            disabled={billingBusy === 'portal'}
                            onClick={openPortal}
                            className="btn-secondary w-full justify-center text-[12px]"
                          >
                            {tr('Switch Plan in Billing Portal', '前往账单中心变更套餐')}
                          </button>
                        ) : (
                          <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2.5 py-1.5 text-center text-[11px] text-[var(--ink-muted)]">
                            {tr(
                              'Active subscription in progress — manage or cancel before switching',
                              '当前已有生效订阅，请先在账单门户管理或退订后再切换档位'
                            )}
                          </div>
                        )
                      ) : tierAvailable ? (
                        <button
                          type="button"
                          disabled={billingBusy === tier.id}
                          onClick={() => startCheckout(planKey)}
                          className="btn-primary w-full justify-center text-[12px]"
                        >
                          {billingBusy === tier.id
                            ? tr('Redirecting...', '正在跳转收银台...')
                            : (() => {
                                const resolvedProv =
                                  billingProvider === 'auto'
                                    ? billing.creem_enabled
                                      ? 'Creem'
                                      : 'Stripe'
                                    : billingProvider === 'creem'
                                    ? 'Creem'
                                    : 'Stripe';
                                const isDowngrade = billing.plan === 'enterprise' && tier.id === 'pro';
                                return tr(
                                  `${isDowngrade ? 'Switch to' : 'Upgrade to'} ${tier.id.toUpperCase()} (${resolvedProv})`,
                                  `${isDowngrade ? '切换至' : '升级至'} ${tier.id.toUpperCase()} (${resolvedProv})`
                                );
                              })()}
                        </button>
                      ) : (
                        <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2.5 py-1.5 text-center text-[11px] text-[var(--ink-muted)]">
                          {tr(
                            'Set CREEM_API_KEY + CREEM_PRODUCT_* (or STRIPE_*) env to activate',
                            '在服务端配置对应档位的 Creem / Stripe 商品环境变量后即可开通'
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            </>
          )}
        </section>

        {/* Weekly ROI Executive Digest */}
        <section id="digest" className="panel space-y-4 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-3">
            <div className="flex items-center gap-2">
              <Mail className="h-5 w-5 text-[var(--spec-human)]" />
              <div>
                <h2 className="text-[16px] font-semibold">
                  {tr('Weekly ROI Executive Digest (Mondays 08:00 UTC)', '每周一 ROI 站长高管简报（UTC 每周一 08:00 自动推）')}
                </h2>
                <p className="text-[12.5px] text-[var(--ink-secondary)]">
                  {tr(
                    '7-day proof of IVT bots blocked, AI edge crawls, verified human UV, and top Copilot deep link.',
                    '汇总过去 7 天拦截刷量数、AI 爬虫抓频、真实人类 UV 与优先级最高的一键修复直达链接。'
                  )}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full px-2.5 py-1 font-mono text-[11px] font-semibold ${
                  digestErr && !digestPreview
                    ? 'bg-rose-500/15 text-[var(--spec-bot)]'
                    : !digestPreview
                    ? 'bg-white/10 text-[var(--ink-secondary)]'
                    : digestPreview.email_enabled
                    ? 'bg-emerald-500/15 text-[var(--spec-human)]'
                    : 'bg-amber-500/15 text-amber-300'
                }`}
              >
                {digestErr && !digestPreview
                  ? tr('Preview Unavailable', '简报预览加载失败')
                  : !digestPreview
                  ? tr('Checking Mailer...', '检查邮件网关状态...')
                  : digestPreview.email_enabled
                  ? digestPreview.email_provider === 'resend'
                    ? tr('Resend Email Active', 'Resend 邮件已就绪')
                    : tr('SMTP Email Active', 'SMTP 邮件已就绪')
                  : tr('Email Pending Config · Webhook Active', '邮件待配环境变量 · Webhook 已可用')}
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={digestPreview?.weekly_digest_enabled ?? user?.weekly_digest_enabled ?? true}
                disabled={digestBusy === 'toggle'}
                onClick={toggleDigestEnabled}
                className={`inline-flex min-h-[36px] items-center gap-2 rounded-lg border px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${
                  (digestPreview?.weekly_digest_enabled ?? user?.weekly_digest_enabled ?? true)
                    ? 'border-[var(--spec-human)] bg-[var(--spec-human-soft)] text-[var(--spec-human)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[var(--ink-muted)]'
                }`}
              >
                {(digestPreview?.weekly_digest_enabled ?? user?.weekly_digest_enabled ?? true)
                  ? tr('Auto Monday Send: ON', '自动周报：已开启')
                  : tr('Auto Monday Send: OFF', '自动周报：已关闭')}
              </button>
            </div>
          </div>

          {digestErr && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-rose-500/40 bg-[var(--spec-bot-soft)] px-3.5 py-2 text-[12.5px] text-[var(--spec-bot)]">
              <span>{digestErr}</span>
              <button type="button" onClick={() => void loadAll()} className="underline">
                {tr('Retry', '重试')}
              </button>
            </div>
          )}

          {digestNotice && (
            <div
              className={`rounded-md border px-3.5 py-2.5 text-[12.5px] ${
                digestNotice.kind === 'ok'
                  ? 'border-emerald-500/40 bg-[var(--spec-human-soft)] text-[var(--spec-human)]'
                  : 'border-amber-500/40 bg-amber-500/10 text-amber-200'
              }`}
            >
              {digestNotice.text}
            </div>
          )}

          {digestPreview && (
            <div className="space-y-3">
              <div className="grid gap-px overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--border-hairline)] sm:grid-cols-4">
                {[
                  [tr('IVT Blocked (7d)', '7日拦截刷量'), formatCompact(digestPreview.digest.totals.blocked_bots), 'text-[var(--spec-bot)]'],
                  [tr('AI Edge Crawls (7d)', '7日 AI 抓频'), formatCompact(digestPreview.digest.totals.edge_ai_crawls), 'text-[var(--spec-crawler)]'],
                  [tr('Clean Human UV', '7日人类 UV'), formatCompact(digestPreview.digest.totals.clean_uv), 'text-[var(--spec-human)]'],
                  [tr('Verified Net Revenue', '7日实付净营收'), `$${digestPreview.digest.totals.verified_revenue_usd.toFixed(2)}`, 'text-[var(--ink-primary)]'],
                ].map(([lbl, val, cls]) => (
                  <div key={String(lbl)} className="bg-[var(--bg-surface)] p-3.5">
                    <div className="text-[11.5px] text-[var(--ink-muted)]">{lbl}</div>
                    <div className={`font-display tabular mt-1 text-[1.25rem] font-bold ${cls}`}>{val}</div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-4 py-3 text-[12.5px]">
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="font-semibold text-[var(--ink-primary)]">{digestPreview.subject}</div>
                  <div className="truncate font-mono text-[11.5px] text-[var(--ink-muted)]">
                    {digestPreview.digest.sites[0]?.top_task?.title ||
                      tr('Recipient:', '接收邮箱:') + ` ${digestPreview.recipient || user?.email || ''}`}
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={digestBusy === 'email'}
                    onClick={() => void sendDigestTest('email')}
                    className="btn-secondary min-h-[36px] text-[12px]"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    {digestBusy === 'email' ? tr('Sending...', '发送中...') : tr('Send Preview Now', '立即发预览邮件')}
                  </button>
                  <button
                    type="button"
                    disabled={digestBusy === 'webhook'}
                    onClick={() => void sendDigestTest('webhook')}
                    className="btn-primary min-h-[36px] text-[12px]"
                  >
                    <Send className="h-3.5 w-3.5" />
                    {digestBusy === 'webhook' ? tr('Pushing...', '推送中...') : tr('Push to Webhook', '推送到 Webhook')}
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* 1. Scoped API Tokens */}
        <section className="panel space-y-4 p-5 sm:p-6">
          {(tokensErr || sitesErr) && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-rose-500/40 bg-[var(--spec-bot-soft)] px-3.5 py-2 text-[12.5px] text-[var(--spec-bot)]">
              <span>{tokensErr || sitesErr}</span>
              <button type="button" onClick={() => void loadAll()} className="underline">
                {tr('Retry', '重试')}
              </button>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
            <div className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-[var(--spec-human)]" />
              <h2 className="text-[16px] font-semibold">
                {tr('Scoped API Tokens (REST & MCP)', 'API 密钥管理 (REST 与 MCP)')}
              </h2>
            </div>
            {tokNotice && (
              <span className={`text-[12.5px] font-medium ${tokNotice.kind === 'err' ? 'text-[var(--spec-bot)]' : 'text-[var(--spec-human)]'}`}>
                {tokNotice.text}
              </span>
            )}
          </div>

          <form onSubmit={createToken} className="grid gap-3 sm:grid-cols-12">
            <input
              required
              aria-label={tr('Token label', '密钥备注名称')}
              value={tokName}
              onChange={(e) => setTokName(e.target.value)}
              placeholder={tr('Token label e.g. Cursor MCP', '密钥备注，如 Cursor MCP')}
              className="min-h-[42px] rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 text-[13px] outline-none sm:col-span-5"
            />
            <select
              aria-label={tr('Token scope', '密钥权限范围')}
              value={tokScope}
              onChange={(e) => setTokScope(e.target.value as 'read' | 'write')}
              className="min-h-[42px] rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 text-[13px] sm:col-span-2"
            >
              <option value="read">read</option>
              <option value="write">write</option>
            </select>
            <select
              aria-label={tr('Token target site', '密钥所属站点')}
              value={tokSite}
              onChange={(e) => setTokSite(e.target.value)}
              className="min-h-[42px] rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 text-[13px] sm:col-span-3"
            >
              <option value="">{tr('All Sites', '全部站点')}</option>
              {sites.map((s) => (
                <option key={s.site_id} value={s.site_id}>
                  {s.name}
                </option>
              ))}
            </select>
            <button type="submit" className="btn-primary sm:col-span-2">
              <Plus className="h-3.5 w-3.5" />
              {tr('Create', '生成密钥')}
            </button>
          </form>

          {newPlaintext && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-500/40 bg-[var(--spec-human-soft)] p-3.5 text-[13px]">
              <div className="min-w-0">
                <div className="font-semibold text-[var(--spec-human)]">
                  {tr('Copy plaintext token now — it will not be shown again:', '请立即复制明文密钥（刷新后不再完整显示）：')}
                </div>
                <div className="truncate font-mono text-[12.5px] text-[var(--ink-primary)]">{newPlaintext}</div>
              </div>
              <button
                type="button"
                onClick={() => copy('new-tok', newPlaintext)}
                className="btn-secondary shrink-0 text-[12px]"
              >
                {copied === 'new-tok' ? <Check className="h-3.5 w-3.5 text-[var(--spec-human)]" /> : <Copy className="h-3.5 w-3.5" />}
                {copied === 'new-tok' ? tr('Copied', '已复制') : tr('Copy', '复制')}
              </button>
            </div>
          )}

          <div className="divide-y divide-[var(--border-hairline)]">
            {tokens.length === 0 ? (
              <div className="py-4 text-[13px] text-[var(--ink-muted)]">
                {tr('No API tokens issued yet.', '尚未签发任何 API 密钥。')}
              </div>
            ) : (
              tokens.map((t) => (
                <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-[13px]">
                  <div>
                    <div className="font-semibold text-[var(--ink-primary)]">
                      {t.name}{' '}
                      <span className="ml-1.5 rounded bg-[var(--bg-inset)] px-2 py-0.5 font-mono text-[11px] uppercase">
                        {t.scope}
                      </span>
                    </div>
                    <div className="font-mono text-[12px] text-[var(--ink-muted)]">
                      {t.token_prefix}... · {t.site_id || tr('All sites', '全站')} ·{' '}
                      {tr('Last used:', '最近使用:')} {formatRelativeTime(t.last_used_at, lang)}
                    </div>
                  </div>
                  <ConfirmActionButton
                    compact
                    label={tr('Revoke', '吊销')}
                    confirmLabel={tr('Confirm Revoke?', '确认吊销?')}
                    ariaLabel={tr(`Revoke token ${t.name}`, `吊销密钥 ${t.name}`)}
                    onConfirm={() => revokeToken(t.id)}
                  />
                </div>
              ))
            )}
          </div>
        </section>

        {/* 2. Webhook Alert Channels */}
        <section className="panel space-y-4 p-5 sm:p-6">
          {webhooksErr && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-rose-500/40 bg-[var(--spec-bot-soft)] px-3.5 py-2 text-[12.5px] text-[var(--spec-bot)]">
              <span>{webhooksErr}</span>
              <button type="button" onClick={() => void loadAll()} className="underline">
                {tr('Retry', '重试')}
              </button>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
            <div className="flex items-center gap-2">
              <BellRing className="h-5 w-5 text-[var(--spec-crawler)]" />
              <h2 className="text-[16px] font-semibold">
                {tr('Webhook Alert Channels (Discord / Slack / Feishu / HTTP)', '实时 Webhook 告警通知')}
              </h2>
            </div>
            {whNotice && <span className="text-[12.5px] font-medium text-[var(--spec-human)]">{whNotice}</span>}
          </div>

          <form onSubmit={createWebhook} className="grid gap-3 sm:grid-cols-12">
            <input
              required
              aria-label={tr('Webhook channel name', 'Webhook 告警名称')}
              value={whName}
              onChange={(e) => setWhName(e.target.value)}
              placeholder={tr('Channel name e.g. Ops Feishu', '告警名称，如 运营飞书群')}
              className="min-h-[42px] rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 text-[13px] outline-none sm:col-span-3"
            />
            <select
              aria-label={tr('Webhook platform type', '告警通道类型')}
              value={whChannel}
              onChange={(e) => setWhChannel(e.target.value as 'generic' | 'slack' | 'discord' | 'feishu')}
              className="min-h-[42px] rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 text-[13px] sm:col-span-2"
            >
              <option value="discord">Discord</option>
              <option value="slack">Slack</option>
              <option value="feishu">Feishu / Lark</option>
              <option value="generic">Generic JSON</option>
            </select>
            <input
              required
              aria-label={tr('Webhook target URL', 'Webhook 接收地址')}
              value={whUrl}
              onChange={(e) => setWhUrl(e.target.value)}
              placeholder="https://discord.com/api/webhooks/..."
              className="min-h-[42px] rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 font-mono text-[12.5px] outline-none sm:col-span-5"
            />
            <select
              aria-label={tr('Webhook target site', '告警所属站点')}
              value={whSite}
              onChange={(e) => setWhSite(e.target.value)}
              className="min-h-[42px] rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 text-[13px] sm:col-span-2"
            >
              <option value="">{tr('All Sites', '全部站点')}</option>
              {sites.map((s) => (
                <option key={s.site_id} value={s.site_id}>
                  {s.name}
                </option>
              ))}
            </select>
            <div className="flex flex-wrap items-center gap-3 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2.5 text-[12px] sm:col-span-8">
              <span className="font-semibold text-[var(--ink-secondary)]">
                {tr('Alert Events:', '订阅事件:')}
              </span>
              {(
                [
                  ['ivt_spike', tr('IVT Bot Spike', '机房刷量突增')],
                  ['js_error_new', tr('New JS Crash', '新前端报错')],
                  ['sdk_fail_open', tr('SDK Fail-Open', '探针降级告警')],
                  ['daily_digest', tr('Daily Digest', '每日简报')],
                  ['weekly_digest', tr('Weekly ROI Digest', '每周 ROI 简报')],
                ] as const
              ).map(([evKey, lbl]) => (
                <label key={evKey} className="inline-flex cursor-pointer items-center gap-1.5 text-[var(--ink-primary)]">
                  <input
                    type="checkbox"
                    checked={whEvents.includes(evKey)}
                    onChange={() => toggleWebhookEvent(evKey)}
                    className="h-3.5 w-3.5 accent-[var(--spec-human)]"
                  />
                  <span>{lbl}</span>
                </label>
              ))}
            </div>
            <input
              type="password"
              aria-label={tr('Optional Webhook HMAC secret', '可选 Webhook HMAC 签名密钥')}
              value={whSecret}
              onChange={(e) => setWhSecret(e.target.value)}
              placeholder={tr('HMAC Secret (optional)', 'HMAC 签名密钥（可选）')}
              className="min-h-[42px] rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 font-mono text-[12px] outline-none sm:col-span-4"
            />
            <button type="submit" className="btn-primary sm:col-span-12 sm:w-fit">
              <Plus className="h-3.5 w-3.5" />
              {tr('Add Webhook Channel', '添加告警通道')}
            </button>
          </form>

          <div className="divide-y divide-[var(--border-hairline)]">
            {webhooks.length === 0 ? (
              <div className="py-4 text-[13px] text-[var(--ink-muted)]">
                {tr('No webhook channels configured yet.', '暂未配置 Webhook 告警通道。')}
              </div>
            ) : (
              webhooks.map((w) => (
                <div key={w.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-[13px]">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 font-semibold text-[var(--ink-primary)]">
                      <span>{w.name}</span>
                      <span className="rounded bg-[var(--bg-inset)] px-2 py-0.5 font-mono text-[11px] uppercase">
                        {w.channel_type}
                      </span>
                      <span
                        className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                          w.enabled
                            ? 'bg-[var(--spec-human-soft)] text-[var(--spec-human)]'
                            : 'bg-[var(--bg-inset)] text-[var(--ink-muted)]'
                        }`}
                      >
                        {w.enabled ? tr('Enabled', '已启用') : tr('Paused', '已暂停')}
                      </span>
                    </div>
                    <div className="truncate font-mono text-[12px] text-[var(--ink-muted)]">
                      {w.url}
                      {w.last_status != null && ` · Last HTTP ${w.last_status}`}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => testWebhook(w.id)} className="btn-secondary text-[12px]">
                      <Send className="h-3.5 w-3.5" />
                      {tr('Test Ping', '发送测试')}
                    </button>
                    <button type="button" onClick={() => toggleWebhook(w)} className="btn-secondary text-[12px]">
                      {w.enabled ? tr('Pause', '暂停') : tr('Enable', '启用')}
                    </button>
                    <ConfirmActionButton
                      compact
                      label={tr('Delete', '删除')}
                      confirmLabel={tr('Confirm?', '确认?')}
                      ariaLabel={tr(`Delete webhook ${w.name}`, `删除告警 ${w.name}`)}
                      onConfirm={() => deleteWebhook(w.id)}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* 3. Ready MCP Snippet */}
        <section className="panel overflow-hidden">
          <div className="flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-inset)] px-5 py-3">
            <span className="text-[14px] font-semibold">
              {tr('MCP Server Quick Config (Claude Code / Cursor / Codex)', 'MCP 配置文件模板')}
            </span>
            <button
              type="button"
              onClick={() => copy('mcp-cfg', mcpSnippet)}
              className="btn-secondary text-[12px]"
            >
              {copied === 'mcp-cfg' ? <Check className="h-3.5 w-3.5 text-[var(--spec-human)]" /> : <Copy className="h-3.5 w-3.5" />}
              {copied === 'mcp-cfg' ? tr('Copied', '已复制') : tr('Copy JSON', '复制 JSON')}
            </button>
          </div>
          <pre className="overflow-x-auto bg-[#040A14] p-4 font-mono text-[12px] text-[#D8EAE7]">
            {mcpSnippet}
          </pre>
        </section>
      </div>
      )}
    </AppShell>
  );
}
