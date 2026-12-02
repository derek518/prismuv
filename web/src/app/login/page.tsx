'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ChevronDown, Lock, Moon, Sun } from 'lucide-react';
import { PrismMark } from '@/components/PrismMark';
import { useTheme } from '@/components/ThemeProvider';
import { apiFetch } from '@/lib/api';

function LoginSheet() {
  const router = useRouter();
  const params = useSearchParams();
  const { theme, toggleTheme } = useTheme();
  const errParam = params.get('error');

  const [providers, setProviders] = useState<{ google_oauth: boolean; admin_login: boolean; google_redirect_uri?: string } | null>(null);
  const [showAdmin, setShowAdmin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    apiFetch<{ google_oauth: boolean; admin_login: boolean; google_redirect_uri?: string }>('/auth/providers')
      .then((res) => setProviders(res))
      .catch(() => {});
  }, []);

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await apiFetch('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      router.push('/app');
    } catch (err: any) {
      setError(err?.message || 'Sign-in failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="optical-grid-bg flex min-h-screen flex-col justify-between bg-[var(--bg-canvas)] px-5 py-6">
      <div className="mx-auto flex w-full max-w-[1100px] items-center justify-between">
        <Link href="/">
          <PrismMark size={26} />
        </Link>
        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Toggle theme"
          className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]"
        >
          {theme === 'daylight' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
        </button>
      </div>

      <main className="mx-auto my-8 w-full max-w-[440px]">
        <div className="panel overflow-hidden">
          <div className="prism-hairline w-full" />
          <div className="p-7">
            <h1 className="font-display text-[1.75rem] font-bold tracking-[-0.03em] text-[var(--ink-primary)]">
              Sign in to PrismUV
            </h1>
            <p className="mt-1.5 text-[14px] text-[var(--ink-secondary)]">
              Access your fleet matrix, traffic purity analytics, and AdGuard controls.
            </p>

            {(errParam || error) && (
              <div className="mt-4 rounded-md border border-[var(--spec-suspect)] bg-[var(--spec-suspect-soft)] px-3.5 py-2.5 text-[13px] text-[var(--ink-primary)]">
                {error ||
                  (errParam === 'google_not_configured'
                    ? 'Google OAuth Client ID is not configured on this server yet. Use Admin Workspace Sign-In below.'
                    : `Sign-in notice: ${errParam}`)}
              </div>
            )}

            <div className="mt-6">
              <a
                href="/auth/google/start"
                className="flex w-full items-center justify-center gap-3 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2.5 text-[14px] font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-inset)]"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8Z" />
                  <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-3l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.8-5H1.2v3.1C3.2 21.3 7.3 24 12 24Z" />
                  <path fill="#FBBC05" d="M5.2 14.2c-.2-.7-.4-1.4-.4-2.2s.1-1.5.4-2.2V6.7H1.2C.4 8.3 0 10.1 0 12s.4 3.7 1.2 5.3l4-3.1Z" />
                  <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4C18 1.2 15.2 0 12 0 7.3 0 3.2 2.7 1.2 6.7l4 3.1c1-2.9 3.7-5 6.8-5Z" />
                </svg>
                <span>Continue with Google</span>
              </a>
              {providers && !providers.google_oauth && (
                <p className="mt-2 text-[12px] text-[var(--ink-muted)]">
                  OAuth callback ready: <code>{providers.google_redirect_uri}</code>
                </p>
              )}
            </div>

            <div className="my-5 flex items-center gap-3 text-[12px] text-[var(--ink-muted)]">
              <div className="h-[1px] flex-1 bg-[var(--border-hairline)]" />
              <button
                type="button"
                onClick={() => setShowAdmin((v) => !v)}
                className="inline-flex items-center gap-1 font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              >
                <Lock className="h-3.5 w-3.5" />
                Admin Workspace Sign-In
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
              <div className="h-[1px] flex-1 bg-[var(--border-hairline)]" />
            </div>

            {showAdmin && (
              <form onSubmit={handleAdminSubmit} className="space-y-3.5">
                <div>
                  <label htmlFor="login-email" className="block text-[13px] font-medium text-[var(--ink-secondary)]">
                    Admin Email
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@prismuv.com"
                    className="mt-1 w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 text-[14px] text-[var(--ink-primary)] outline-none focus:border-[var(--border-strong)]"
                  />
                </div>
                <div>
                  <label htmlFor="login-password" className="block text-[13px] font-medium text-[var(--ink-secondary)]">
                    Password
                  </label>
                  <input
                    id="login-password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter workspace password"
                    className="mt-1 w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 text-[14px] text-[var(--ink-primary)] outline-none focus:border-[var(--border-strong)]"
                  />
                </div>
                <button type="submit" disabled={loading} className="btn-primary w-full !py-2.5">
                  {loading ? 'Signing in...' : 'Sign in to Observatory'}
                </button>
              </form>
            )}
          </div>
        </div>
      </main>

      <div className="text-center text-[13px] text-[var(--ink-muted)]">
        Privacy-first analytics · Zero plaintext IP storage
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--bg-canvas)]" />}>
      <LoginSheet />
    </Suspense>
  );
}
