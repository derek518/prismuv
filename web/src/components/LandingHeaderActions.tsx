'use client';

import React from 'react';
import Link from 'next/link';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from './ThemeProvider';

export function LandingHeaderActions() {
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="flex items-center gap-2.5 shrink-0">
      <button
        type="button"
        onClick={toggleTheme}
        aria-label="Toggle Daylight or Darkroom theme"
        className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
      >
        {theme === 'daylight' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
      </button>
      <Link href="/login" className="btn-secondary !py-2">
        Sign in
      </Link>
    </div>
  );
}
