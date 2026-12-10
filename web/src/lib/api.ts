import type { PeriodKey } from '@/lib/types';

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    credentials: 'include',
    headers: {
      'content-type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  if (res.status === 401) {
    throw new Error('UNAUTHORIZED');
  }
  const text = await res.text();
  let data: Record<string, unknown> | null = null;
  try {
    data = text ? (JSON.parse(text) as Record<string, unknown>) : null;
  } catch {
    data = null;
  }
  if (!res.ok) {
    const msg =
      (typeof data?.detail === 'string' && data.detail) ||
      (typeof data?.error === 'string' && data.error) ||
      `HTTP ${res.status}`;
    throw new Error(msg);
  }
  return data as T;
}

export function formatCompact(n: number): string {
  if (!Number.isFinite(n)) return '0';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(1)}K`;
  return Math.round(n).toLocaleString('en-US');
}

export function formatDuration(ms: number): string {
  if (!ms || ms <= 0) return '0s';
  const sec = Math.round(ms / 1000);
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${s}s`;
}

export function formatRelativeTime(iso: string | null | undefined, lang: 'en' | 'zh' = 'en'): string {
  if (!iso) return lang === 'zh' ? '暂无数据' : 'never';
  const diffSec = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return lang === 'zh' ? `${diffSec}秒前` : `${diffSec}s ago`;
  const min = Math.floor(diffSec / 60);
  if (min < 60) return lang === 'zh' ? `${min}分钟前` : `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return lang === 'zh' ? `${hr}小时前` : `${hr}h ago`;
  const day = Math.floor(hr / 24);
  return lang === 'zh' ? `${day}天前` : `${day}d ago`;
}

export function csvExportUrl(
  siteId: string,
  kind: 'pages' | 'sources' | 'crawlers' | 'errors',
  period: PeriodKey,
  dim?: string
): string {
  const q = new URLSearchParams({ kind, period });
  if (kind === 'sources' && dim) q.set('dim', dim);
  return `/v1/sites/${encodeURIComponent(siteId)}/export.csv?${q.toString()}`;
}

export function ivtEvidenceExportUrl(
  siteId: string,
  period: PeriodKey,
  format: 'md' | 'csv' | 'json'
): string {
  const safePeriod = period === 'today' ? '24h' : period;
  const q = new URLSearchParams({ period: safePeriod, format });
  return `/v1/sites/${encodeURIComponent(siteId)}/ivt-evidence?${q.toString()}`;
}
