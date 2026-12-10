'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowRight, CheckCircle2, Languages, Lock } from 'lucide-react';
import { PrismMark } from '@/components/PrismMark';
import { useI18n } from '@/components/I18nProvider';
import { apiFetch } from '@/lib/api';

function ResetPasswordInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { lang, toggleLang, tr } = useI18n();
  const token = (searchParams.get('token') || '').trim();

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    if (!token) {
      setErr(tr('Missing password reset token in URL.', '链接中缺少有效的重置令牌，请重新发起找回密码。'));
      return;
    }
    if (newPassword.length < 8) {
      setErr(tr('New password must be at least 8 characters.', '新密码长度至少需要 8 位字符。'));
      return;
    }
    if (newPassword !== confirmPassword) {
      setErr(tr('Passwords do not match.', '两次输入的密码不一致。'));
      return;
    }

    setBusy(true);
    try {
      await apiFetch('/auth/password-reset/confirm', {
        method: 'POST',
        body: JSON.stringify({ token, new_password: newPassword }),
      });
      setDone(true);
      setTimeout(() => {
        router.push('/app');
      }, 1200);
    } catch (e: unknown) {
      setErr(
        e instanceof Error
          ? e.message
          : tr('Reset link is invalid or has expired.', '重置链接已过期或无效，请重新申请。')
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-theme="darkroom" className="flex min-h-screen flex-col justify-center bg-[#060E1B] px-4 py-12 text-[var(--ink-primary)] sm:px-6">
      <div className="mx-auto w-full max-w-md space-y-6">
        <div className="flex items-center justify-between">
          <Link href="/" className="hover:opacity-90">
            <PrismMark size={26} variant="dark" />
          </Link>
          <button type="button" onClick={toggleLang} className="btn-secondary text-[12px]">
            <Languages className="h-3.5 w-3.5 text-[var(--spec-human)]" />
            {lang === 'en' ? '中文' : 'EN'}
          </button>
        </div>

        <main className="panel border border-[#1B2F48] bg-[#0B1526] p-6 sm:p-8">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-sky-400/30 bg-sky-500/10 px-3 py-1 font-mono text-[11.5px] font-semibold text-[#38BDF8]">
            <Lock className="h-3.5 w-3.5" />
            <span>{tr('Single-Use Recovery Link', '单次安全找回凭证')}</span>
          </div>

          <h1 className="font-display text-[1.55rem] font-bold text-white">
            {tr('Set a New Password', '设置新的登录密码')}
          </h1>
          <p className="mt-1.5 text-[13.5px] text-[var(--ink-secondary)]">
            {tr(
              'Once updated, previous browser sessions are revoked and you will be signed straight into your Observatory.',
              '保存新密码后将自动吊销旧会话并直接进入工作台。'
            )}
          </p>

          {done ? (
            <div className="mt-6 space-y-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-[13.5px] text-[#10F5A0]">
              <div className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="h-5 w-5" />
                <span>{tr('Password updated! Redirecting to /app...', '密码修改成功，正在进入控制台...')}</span>
              </div>
              <Link href="/app" className="btn-primary inline-flex w-full justify-center">
                {tr('Open Observatory Now', '立即进入观测台')}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          ) : !token ? (
            <div className="mt-6 space-y-4">
              <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-[13px] text-amber-200">
                {tr(
                  'No recovery token was found in this URL. Open the reset link from your email or request a new one.',
                  '当前链接缺少重置 Token，请通过邮箱里的完整重置链接访问，或返回登录页重新发送。'
                )}
              </div>
              <Link href="/login?mode=forgot" className="btn-primary inline-flex w-full justify-center">
                {tr('Request New Reset Link', '重新申请重置密码邮件')}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {err && (
                <div className="rounded-md border border-rose-500/40 bg-[var(--spec-bot-soft)] px-3.5 py-2.5 text-[13px] text-[var(--spec-bot)]">
                  {err}
                </div>
              )}
              <div>
                <label htmlFor="new-password" className="mb-1.5 block text-[13px] font-medium text-[var(--ink-secondary)]">
                  {tr('New Password', '新密码（至少 8 位）')}
                </label>
                <input
                  id="new-password"
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder={tr('At least 8 characters', '至少 8 位密码字符')}
                  className="min-h-[44px] w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3.5 py-2 text-[14px] text-[var(--ink-primary)] outline-none focus:border-[var(--spec-human)]"
                />
              </div>
              <div>
                <label htmlFor="confirm-password" className="mb-1.5 block text-[13px] font-medium text-[var(--ink-secondary)]">
                  {tr('Confirm Password', '确认新密码')}
                </label>
                <input
                  id="confirm-password"
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="min-h-[44px] w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3.5 py-2 text-[14px] text-[var(--ink-primary)] outline-none focus:border-[var(--spec-human)]"
                />
              </div>
              <button type="submit" disabled={busy} className="btn-primary min-h-[44px] w-full">
                {busy ? tr('Updating Password...', '更新中...') : tr('Save New Password & Sign In', '保存新密码并登录')}
                <ArrowRight className="h-4 w-4" />
              </button>
              <div className="text-center">
                <Link href="/login" className="text-[13px] text-[#A9C3CA] hover:text-white hover:underline">
                  {tr('← Back to Sign In', '← 返回登录页')}
                </Link>
              </div>
            </form>
          )}
        </main>
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#060E1B]">
          <div className="h-48 w-full max-w-md animate-pulse rounded-xl border border-[#1B2F48] bg-[#0B1526]" />
        </div>
      }
    >
      <ResetPasswordInner />
    </Suspense>
  );
}
