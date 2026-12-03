'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Languages, Lock, ShieldCheck } from 'lucide-react';
import { PrismMark } from '@/components/PrismMark';
import { useI18n } from '@/components/I18nProvider';
import { apiFetch } from '@/lib/api';

interface ProvidersResponse {
  google_oauth: boolean;
  admin_login: boolean;
}

export default function LoginPage() {
  const router = useRouter();
  const { lang, toggleLang, tr } = useI18n();
  const [providers, setProviders] = useState<ProvidersResponse>({ google_oauth: false, admin_login: true });
  const [email, setEmail] = useState('owner@prismuv.com');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    apiFetch<ProvidersResponse>('/auth/providers')
      .then((res) => setProviders(res))
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErr('');
    try {
      await apiFetch('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      router.push('/app');
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : tr('Sign in failed', '登录失败'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-12">
      {/* Left Marine Optical Brand Chamber */}
      <div className="abyssal-chamber hidden flex-col justify-between p-10 lg:col-span-5 lg:flex">
        <div className="flex items-center justify-between">
          <Link href="/" className="hover:opacity-90">
            <PrismMark size={28} variant="dark" />
          </Link>
        </div>

        <div className="space-y-6">
          <h2 className="font-display text-[2.2rem] font-bold leading-tight text-white">
            {tr(
              'Enter your Deep Marine Optical Observatory.',
              '进入您的深海光学流量观测中心。'
            )}
          </h2>
          <p className="max-w-md text-[15px] leading-relaxed text-[#9DB5BC]">
            {tr(
              'Audit live human traffic purity across every site in your portfolio, simulate Fail-Open AdGuard thresholds, and inspect AI search citations.',
              '实时监控全矩阵网站真实人类流量纯度、反事实调整 AdSense 拦截门槛并追踪大模型搜索引流转化。'
            )}
          </p>

          <div className="space-y-3 border-t border-white/10 pt-5 text-[13px] text-[#C8DDE0]">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              <span>{tr('30-day HttpOnly HMAC session cookie + scoped Bearer tokens', 'HttpOnly 安全会话 + 只读/读写隔离 API 密钥')}</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Lock className="h-4 w-4 text-sky-400" />
              <span>{tr('Zero plaintext visitor IPs stored in PostgreSQL', '日常加盐哈希去标识化处理，绝不持久化明文访客 IP')}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-5 text-[13px] text-[#8DB2BA]">
          <Link href="/docs" className="inline-flex min-h-[36px] items-center hover:text-white">{tr('Docs Portal', '接入文档')}</Link>
          <Link href="/live/lokadrop" className="inline-flex min-h-[36px] items-center hover:text-white">{tr('Public Verified Board', '公开可审计看板')}</Link>
        </div>
      </div>

      {/* Right Auth Form Canvas */}
      <main className="flex flex-col justify-center bg-[var(--bg-canvas)] px-4 py-12 sm:px-8 lg:col-span-7">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 flex items-center justify-between">
            <Link href="/" className="lg:hidden">
              <PrismMark size={24} />
            </Link>
            <button
              type="button"
              onClick={toggleLang}
              className="btn-secondary ml-auto text-[12px]"
            >
              <Languages className="h-3.5 w-3.5 text-[var(--spec-human)]" />
              {lang === 'en' ? '中文' : 'EN'}
            </button>
          </div>

          <div className="panel p-6 sm:p-8">
            <h1 className="font-display text-[1.65rem] font-bold text-[var(--ink-primary)]">
              {tr('Sign in to PrismUV', '登录 PrismUV 观测台')}
            </h1>
            <p className="mt-1.5 text-[13.5px] text-[var(--ink-secondary)]">
              {tr('Use Google SSO or your administrator workspace credentials.', '使用 Google 账号或管理员邮箱密钥进入控制台。')}
            </p>

            {providers.google_oauth && (
              <div className="mt-6">
                <a
                  href="/auth/google/start"
                  className="btn-secondary flex w-full justify-center py-2.5 text-[13.5px] font-semibold"
                >
                  {tr('Continue with Google OAuth', '使用 Google 账号一键登录')}
                </a>
                <div className="my-5 flex items-center gap-3 text-[12px] text-[var(--ink-muted)]">
                  <div className="h-px flex-1 bg-[var(--border-hairline)]" />
                  <span>{tr('or email', '或邮箱登录')}</span>
                  <div className="h-px flex-1 bg-[var(--border-hairline)]" />
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              {err && (
                <div className="rounded-md border border-rose-500/40 bg-[var(--spec-bot-soft)] px-3.5 py-2.5 text-[13px] text-[var(--spec-bot)]">
                  {err}
                </div>
              )}

              <div>
                <label htmlFor="login-email" className="mb-1.5 block text-[13px] font-medium text-[var(--ink-secondary)]">
                  {tr('Workspace Email', '管理员邮箱')}
                </label>
                <input
                  id="login-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="min-h-[44px] w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3.5 py-2 text-[14px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] outline-none focus:border-[var(--spec-human)]"
                />
              </div>

              <div>
                <label htmlFor="login-password" className="mb-1.5 block text-[13px] font-medium text-[var(--ink-secondary)]">
                  {tr('Password', '密码')}
                </label>
                <input
                  id="login-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="min-h-[44px] w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3.5 py-2 text-[14px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] outline-none focus:border-[var(--spec-human)]"
                />
              </div>

              <button type="submit" disabled={loading} className="btn-primary min-h-[44px] w-full py-2.5">
                {loading ? tr('Authenticating...', '验证中...') : tr('Enter Observatory', '进入观测台')}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}
