'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Check, Copy, Languages, Lock, ShieldCheck } from 'lucide-react';
import { PrismMark } from '@/components/PrismMark';
import { useI18n } from '@/components/I18nProvider';
import { apiFetch } from '@/lib/api';

interface ProvidersResponse {
  google_oauth: boolean;
  admin_login: boolean;
  email_signup?: boolean;
  email_reset_enabled?: boolean;
  email_provider?: string;
  google_redirect_uri?: string;
}

type AuthMode = 'signin' | 'signup' | 'forgot';

function GoogleLogoIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

export default function LoginPage() {
  const router = useRouter();
  const { lang, toggleLang, tr } = useI18n();
  const [providers, setProviders] = useState<ProvidersResponse>({
    google_oauth: false,
    admin_login: true,
    email_signup: true,
  });
  const [authMode, setAuthMode] = useState<AuthMode>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [resetNotice, setResetNotice] = useState('');
  const [showGoogleGuide, setShowGoogleGuide] = useState(false);
  const [copiedCallback, setCopiedCallback] = useState(false);
  const [nextPath, setNextPath] = useState('/app');

  useEffect(() => {
    apiFetch<ProvidersResponse>('/auth/providers')
      .then((res) => setProviders(res))
      .catch(() => {});

    try {
      const qs = new URLSearchParams(window.location.search);
      if (qs.get('mode') === 'signup') {
        setAuthMode('signup');
        setEmail('');
      } else if (qs.get('mode') === 'forgot') {
        setAuthMode('forgot');
      }
      const nextQ = (qs.get('next') || '').trim();
      if (nextQ.startsWith('/app') && !nextQ.includes('//')) {
        setNextPath(nextQ);
      }
      const qErr = qs.get('error');
      if (qErr === 'google_oauth_not_configured') {
        setShowGoogleGuide(true);
        setErr(
          lang === 'zh'
            ? 'Google OAuth 尚未配置完成，请绑定域名后补充 Client ID/Secret。'
            : 'Google OAuth requires domain Client ID & Secret configuration below.'
        );
      } else if (qErr) {
        setErr(
          lang === 'zh'
            ? `Google 登录回调异常 (${qErr})，请重试。`
            : `Google sign-in returned an error (${qErr}). Please try again.`
        );
      }
    } catch {}
  }, [lang]);

  const switchMode = (nextMode: AuthMode) => {
    setAuthMode(nextMode);
    setErr('');
    setResetNotice('');
  };

  const callbackUri = providers.google_redirect_uri || 'https://YOUR_DOMAIN/auth/google/callback';

  const copyCallback = () => {
    navigator.clipboard?.writeText(callbackUri);
    setCopiedCallback(true);
    setTimeout(() => setCopiedCallback(false), 1800);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setResetNotice('');
    if (authMode === 'signup' && password.length < 8) {
      setErr(tr('Password must be at least 8 characters.', '注册密码长度至少需要 8 位字符。'));
      return;
    }

    setLoading(true);
    try {
      if (authMode === 'forgot') {
        const res = await apiFetch<{ ok: boolean; email_enabled?: boolean; message: string }>(
          '/auth/password-reset/request',
          {
            method: 'POST',
            body: JSON.stringify({ email }),
          }
        );
        setResetNotice(res.message);
        return;
      }
      if (authMode === 'signup') {
        await apiFetch('/auth/register', {
          method: 'POST',
          body: JSON.stringify({ email, password, name }),
        });
        try {
          (window as unknown as { pvuv?: (...a: unknown[]) => void }).pvuv?.('event', 'signup_completed', {
            method: 'email',
          });
        } catch {}
      } else {
        await apiFetch('/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
      }
      router.push(nextPath);
    } catch (e: unknown) {
      setErr(
        e instanceof Error
          ? e.message
          : authMode === 'forgot'
          ? tr('Could not send reset link', '重置链接发送失败')
          : authMode === 'signup'
          ? tr('Sign up failed', '注册失败')
          : tr('Sign in failed', '登录失败')
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div data-theme="darkroom" className="grid min-h-screen bg-[#060E1B] text-[var(--ink-primary)] lg:grid-cols-12">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-[#070F1E] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[#10F5A0] focus:ring-2 focus:ring-[#10F5A0]"
      >
        {tr('Skip to main content', '跳到主要内容')}
      </a>
      {/* Left Marine Optical Brand Chamber */}
      <div className="abyssal-chamber hidden flex-col justify-between border-r border-[#12243A] p-10 lg:col-span-5 lg:flex">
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

        <div className="flex flex-wrap items-center gap-5 text-[13px] text-[#8DB2BA]">
          <Link href="/docs" className="inline-flex min-h-[36px] items-center hover:text-white">{tr('Docs Portal', '接入文档')}</Link>
          <Link href="/live/lokadrop" className="inline-flex min-h-[36px] items-center hover:text-white">{tr('Public Verified Board', '公开可审计看板')}</Link>
          <Link href="/privacy" className="inline-flex min-h-[36px] items-center hover:text-white">{tr('Privacy', '隐私政策')}</Link>
          <Link href="/terms" className="inline-flex min-h-[36px] items-center hover:text-white">{tr('Terms', '服务条款')}</Link>
        </div>
      </div>

      {/* Right Auth Form Canvas */}
      <main id="main-content" className="flex flex-col justify-center bg-[#060E1B] px-4 py-12 sm:px-8 lg:col-span-7">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 flex items-center justify-between">
            <Link href="/" className="lg:hidden">
              <PrismMark size={24} variant="dark" />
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

          <div className="panel border border-[#1B2F48] bg-[#0B1526] p-6 sm:p-8">
            <h1 className="font-display text-[1.6rem] font-bold text-white">
              {authMode === 'signup'
                ? tr('Create your PrismUV Account', '免费创建 PrismUV 观测台账户')
                : authMode === 'forgot'
                ? tr('Reset your password', '找回并重置密码')
                : tr('Sign in to PrismUV', '登录 PrismUV 观测台')}
            </h1>
            <p className="mt-1.5 text-[13.5px] text-[var(--ink-secondary)]">
              {authMode === 'signup'
                ? tr('Launch your own site telemetry & Fail-Open AdGuard workspace.', '立即开通个人或矩阵站点监测与 Fail-Open AdSense 护盾。')
                : authMode === 'forgot'
                ? tr('Enter your account email and we will send a 30-minute single-use password reset link.', '输入账号邮箱后，我们将发送 30 分钟内有效的单次安全重置链接。')
                : tr('Use Google OAuth or your email credentials to access the Observatory.', '使用 Google 账号一键登录或邮箱密码进入控制台。')}
            </p>

            {/* Always-Visible Primary Google OAuth Entry */}
            <div className="mt-6">
              {providers.google_oauth ? (
                <a
                  href={`/auth/google/start?next=${encodeURIComponent(nextPath)}`}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-lg border border-white/15 bg-white px-4 py-2.5 text-[13.5px] font-semibold text-[#0F172A] shadow-sm transition-colors hover:bg-slate-100"
                >
                  <GoogleLogoIcon />
                  <span>{tr('Continue with Google', '使用 Google 账号一键登录 / 注册')}</span>
                </a>
              ) : (
                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() => setShowGoogleGuide((v) => !v)}
                    aria-expanded={showGoogleGuide}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-lg border border-white/20 bg-white px-4 py-2.5 text-[13.5px] font-semibold text-[#0F172A] shadow-sm transition-colors hover:bg-slate-100"
                  >
                    <GoogleLogoIcon />
                    <span>{tr('Continue with Google', '使用 Google 账号一键登录 / 注册')}</span>
                    <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700">
                      {tr('Callback Setup', '待绑域名')}
                    </span>
                  </button>

                  {showGoogleGuide && (
                    <div className="rounded-lg border border-cyan-400/30 bg-[#071120] p-3.5 text-[12.5px] leading-relaxed text-[#C8DDE0]">
                      <div className="font-semibold text-[#22D3EE]">
                        {tr('Google OAuth Ready After Domain Binding', '域名绑定后 1 分钟即可激活 Google 登录')}
                      </div>
                      <p className="mt-1 text-[var(--ink-secondary)]">
                        {tr(
                          'Once your custom domain points to this server, add its Authorized Redirect URI in Google Cloud Console and set GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET in .env.',
                          '绑定正式域名并配置 HTTPS 后，只需在 Google Cloud 控制台填入回调地址并在 .env 设置 GOOGLE_CLIENT_ID 与 GOOGLE_CLIENT_SECRET 即可启用：'
                        )}
                      </p>
                      <div className="mt-2 flex items-center justify-between gap-2 rounded border border-[#1B314C] bg-[#040812] px-2.5 py-1.5 font-mono text-[11.5px] text-emerald-300">
                        <span className="truncate">{callbackUri}</span>
                        <button
                          type="button"
                          onClick={copyCallback}
                          aria-label={tr('Copy OAuth callback URL', '复制回调地址')}
                          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded border border-white/15 bg-white/5 text-white hover:bg-white/10"
                        >
                          {copiedCallback ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="my-5 flex items-center gap-3 text-[12px] text-[var(--ink-muted)]">
                <div className="h-px flex-1 bg-[var(--border-hairline)]" />
                <span>{tr('or continue with email', '或使用邮箱账号')}</span>
                <div className="h-px flex-1 bg-[var(--border-hairline)]" />
              </div>
            </div>

            {/* Sign In / Create Account Mode Switcher */}
            <div
              role="tablist"
              aria-label={tr('Authentication mode', '认证方式切换')}
              className="grid grid-cols-2 rounded-lg border border-[var(--border-hairline)] bg-[#060E1B] p-1 text-[13px]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={authMode === 'signin'}
                onClick={() => switchMode('signin')}
                className={`min-h-[38px] rounded-md font-semibold transition-colors ${
                  authMode === 'signin'
                    ? 'bg-[#10F5A0] text-[#041310]'
                    : 'text-[var(--ink-secondary)] hover:text-white'
                }`}
              >
                {tr('Sign In', '账号登录')}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={authMode === 'signup'}
                onClick={() => switchMode('signup')}
                className={`min-h-[38px] rounded-md font-semibold transition-colors ${
                  authMode === 'signup'
                    ? 'bg-[#10F5A0] text-[#041310]'
                    : 'text-[var(--ink-secondary)] hover:text-white'
                }`}
              >
                {tr('Create Account', '免费注册')}
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {err && (
                <div className="rounded-md border border-rose-500/40 bg-[var(--spec-bot-soft)] px-3.5 py-2.5 text-[13px] text-[var(--spec-bot)]">
                  {err}
                </div>
              )}

              {resetNotice && (
                <div className="rounded-md border border-emerald-500/40 bg-[var(--spec-human-soft)] px-3.5 py-2.5 text-[13px] text-[var(--spec-human)]">
                  {resetNotice}
                </div>
              )}

              {authMode === 'signup' && (
                <div>
                  <label htmlFor="signup-name" className="mb-1.5 block text-[13px] font-medium text-[var(--ink-secondary)]">
                    {tr('Display Name / Workspace', '称呼或工作区名称')}
                  </label>
                  <input
                    id="signup-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={tr('e.g. Derek / SaaS Fleet', '例如：Derek / 工具站矩阵')}
                    className="min-h-[44px] w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3.5 py-2 text-[14px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] outline-none focus:border-[var(--spec-human)]"
                  />
                </div>
              )}

              <div>
                <label htmlFor="login-email" className="mb-1.5 block text-[13px] font-medium text-[var(--ink-secondary)]">
                  {authMode === 'signup' ? tr('Work Email', '常用邮箱') : tr('Workspace Email', '管理员或账户邮箱')}
                </label>
                <input
                  id="login-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@domain.com"
                  className="min-h-[44px] w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3.5 py-2 text-[14px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] outline-none focus:border-[var(--spec-human)]"
                />
              </div>

              {authMode !== 'forgot' && (
                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label htmlFor="login-password" className="block text-[13px] font-medium text-[var(--ink-secondary)]">
                      {tr('Password', '密码')}
                    </label>
                    {authMode === 'signin' && (
                      <button
                        type="button"
                        onClick={() => switchMode('forgot')}
                        className="text-[12px] font-medium text-[#38BDF8] hover:underline"
                      >
                        {tr('Forgot password?', '忘记密码？')}
                      </button>
                    )}
                  </div>
                  <input
                    id="login-password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={authMode === 'signup' ? tr('At least 8 characters', '至少 8 位密码字符') : '••••••••••••'}
                    className="min-h-[44px] w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3.5 py-2 text-[14px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] outline-none focus:border-[var(--spec-human)]"
                  />
                </div>
              )}

              <button type="submit" disabled={loading} className="btn-primary min-h-[44px] w-full py-2.5">
                {authMode === 'forgot'
                  ? loading
                    ? tr('Sending Reset Link...', '发送重置邮件中...')
                    : tr('Send Password Reset Link', '发送安全重置链接')
                  : authMode === 'signup'
                  ? loading
                    ? tr('Creating Account...', '创建账号中...')
                    : tr('Create Free Account', '免费创建账户')
                  : loading
                  ? tr('Authenticating...', '验证中...')
                  : tr('Enter Observatory', '进入观测台')}
                <ArrowRight className="h-4 w-4" />
              </button>

              {authMode === 'forgot' && (
                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => switchMode('signin')}
                    className="text-[13px] font-medium text-[#A9C3CA] hover:text-white hover:underline"
                  >
                    {tr('← Back to Sign In', '← 返回账号登录')}
                  </button>
                </div>
              )}

              <p className="pt-1 text-center text-[12px] text-[var(--ink-muted)]">
                {tr('By continuing, you agree to our ', '继续登录或注册即表示同意 ')}
                <Link href="/terms" className="inline-flex min-h-[28px] items-center text-[#C8DDE0] underline hover:text-white">
                  {tr('Terms of Service', '服务条款')}
                </Link>
                {tr(' and ', ' 与 ')}
                <Link href="/privacy" className="inline-flex min-h-[28px] items-center text-[#C8DDE0] underline hover:text-white">
                  {tr('Privacy Policy', '隐私政策')}
                </Link>
                {tr('.', '。')}
              </p>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}
