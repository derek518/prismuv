'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BellRing, Check, Copy, KeyRound, Plus, Send, Trash2 } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { useI18n } from '@/components/I18nProvider';
import { apiFetch, formatRelativeTime } from '@/lib/api';
import type { ApiTokenRow, SiteConfig, UserProfile, WebhookConfig } from '@/lib/types';

export default function WorkspaceSettingsPage() {
  const router = useRouter();
  const { lang, tr } = useI18n();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [sites, setSites] = useState<SiteConfig[]>([]);
  const [tokens, setTokens] = useState<ApiTokenRow[]>([]);
  const [webhooks, setWebhooks] = useState<WebhookConfig[]>([]);
  const [origin, setOrigin] = useState('https://prismuv.example.com');

  const [tokName, setTokName] = useState('');
  const [tokScope, setTokScope] = useState<'read' | 'write'>('read');
  const [tokSite, setTokSite] = useState('');
  const [newPlaintext, setNewPlaintext] = useState('');

  const [whName, setWhName] = useState('');
  const [whUrl, setWhUrl] = useState('');
  const [whChannel, setWhChannel] = useState<'generic' | 'slack' | 'discord' | 'feishu'>('discord');
  const [whSite, setWhSite] = useState('');
  const [whNotice, setWhNotice] = useState('');
  const [copied, setCopied] = useState('');

  const loadAll = async () => {
    const [meRes, sitesRes, tokRes, whRes] = await Promise.all([
      apiFetch<{ user: UserProfile }>('/auth/me'),
      apiFetch<{ sites: SiteConfig[] }>('/v1/sites'),
      apiFetch<{ tokens: ApiTokenRow[] }>('/v1/tokens'),
      apiFetch<{ webhooks: WebhookConfig[] }>('/v1/webhooks'),
    ]);
    setUser(meRes.user);
    setSites(sitesRes.sites);
    setTokens(tokRes.tokens);
    setWebhooks(whRes.webhooks);
  };

  useEffect(() => {
    try {
      setOrigin(window.location.origin);
    } catch {}
    loadAll().catch((e: Error) => {
      if (e.message === 'UNAUTHORIZED') router.replace('/login');
    });
  }, [router]);

  const createToken = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tokName.trim()) return;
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
  };

  const revokeToken = async (id: string) => {
    await apiFetch(`/v1/tokens/${id}`, { method: 'DELETE' });
    setTokens((prev) => prev.filter((t) => t.id !== id));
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
          events: ['ivt_spike', 'js_error_new', 'daily_digest'],
        }),
      });
      setWebhooks((prev) => [res.webhook, ...prev]);
      setWhName('');
      setWhUrl('');
      setWhNotice(tr('Webhook channel created.', 'Webhook 告警通道已添加。'));
    } catch (err: unknown) {
      setWhNotice(err instanceof Error ? err.message : tr('Create failed', '添加失败'));
    }
  };

  const toggleWebhook = async (w: WebhookConfig) => {
    const res = await apiFetch<{ webhook: WebhookConfig }>(`/v1/webhooks/${w.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ enabled: !w.enabled }),
    });
    setWebhooks((prev) => prev.map((x) => (x.id === w.id ? { ...x, enabled: res.webhook.enabled } : x)));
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
      loadAll().catch(() => {});
    } catch (err: unknown) {
      setWhNotice(err instanceof Error ? err.message : 'Test failed');
    }
  };

  const deleteWebhook = async (id: string) => {
    await apiFetch(`/v1/webhooks/${id}`, { method: 'DELETE' });
    setWebhooks((prev) => prev.filter((w) => w.id !== id));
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
          command: 'node',
          args: ['/ABS/PATH/TO/prismuv/mcp/index.mjs'],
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
      title={tr('Workspace Settings, API Keys & Alerts', '工作区密钥、Webhook 告警与 AI 接入设置')}
      subtitle={tr(
        'Manage scoped Bearer tokens for REST/MCP clients and real-time webhook notifications.',
        '创建用于 MCP/脚本的只读或读写 API 密钥，以及配置 Discord / Slack / 飞书实时异常推送。'
      )}
    >
      <div className="space-y-6">
        {/* 1. Scoped API Tokens */}
        <section className="panel space-y-4 p-5 sm:p-6">
          <div className="flex items-center gap-2 border-b border-[var(--border-hairline)] pb-3">
            <KeyRound className="h-5 w-5 text-[var(--spec-human)]" />
            <h2 className="text-[16px] font-semibold">
              {tr('Scoped API Tokens (REST & MCP)', 'API 密钥管理 (REST 与 MCP)')}
            </h2>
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
                  <button
                    type="button"
                    onClick={() => revokeToken(t.id)}
                    className="inline-flex items-center gap-1 rounded border border-rose-500/30 px-2.5 py-1 text-[12px] text-[var(--spec-bot)] hover:bg-[var(--spec-bot-soft)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {tr('Revoke', '吊销')}
                  </button>
                </div>
              ))
            )}
          </div>
        </section>

        {/* 2. Webhook Alert Channels */}
        <section className="panel space-y-4 p-5 sm:p-6">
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
                    <button
                      type="button"
                      onClick={() => deleteWebhook(w.id)}
                      className="rounded border border-rose-500/30 px-2.5 py-1.5 text-[12px] text-[var(--spec-bot)] hover:bg-[var(--spec-bot-soft)]"
                    >
                      {tr('Delete', '删除')}
                    </button>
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
    </AppShell>
  );
}
