'use client';

import React, { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useI18n } from '@/components/I18nProvider';

interface ConfirmActionButtonProps {
  onConfirm: () => Promise<void> | void;
  label?: string;
  confirmLabel?: string;
  ariaLabel?: string;
  title?: string;
  disabled?: boolean;
  icon?: React.ReactNode;
  compact?: boolean;
  className?: string;
}

/**
 * Two-step inline confirmation button that guards destructive actions
 * without spawning blocking browser confirm() dialogs.
 */
export function ConfirmActionButton({
  onConfirm,
  label,
  confirmLabel,
  ariaLabel,
  title,
  disabled = false,
  icon,
  compact = false,
  className = '',
}: ConfirmActionButtonProps) {
  const { tr } = useI18n();
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 3500);
    return () => clearTimeout(t);
  }, [armed]);

  const handleClick = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (disabled || busy) return;
    if (!armed) {
      setArmed(true);
      return;
    }
    setBusy(true);
    try {
      await onConfirm();
    } finally {
      setBusy(false);
      setArmed(false);
    }
  };

  const resolvedConfirm = confirmLabel || tr('Confirm?', '确认删除?');

  return (
    <button
      type="button"
      disabled={disabled || busy}
      onClick={handleClick}
      aria-label={armed ? resolvedConfirm : ariaLabel || label || title}
      title={title || ariaLabel}
      className={`inline-flex items-center justify-center gap-1 rounded border font-medium transition-colors ${
        compact ? 'min-h-[32px] px-2 py-1 text-[11px]' : 'min-h-[36px] px-2.5 py-1.5 text-[12px]'
      } ${
        armed
          ? 'border-rose-500 bg-rose-600 text-white hover:bg-rose-500'
          : 'border-rose-500/30 text-[var(--spec-bot)] hover:bg-[var(--spec-bot-soft)]'
      } disabled:cursor-not-allowed disabled:opacity-45 ${className}`}
    >
      {icon ?? <Trash2 className={compact ? 'h-3 w-3 shrink-0' : 'h-3.5 w-3.5 shrink-0'} />}
      {armed ? (
        <span className="whitespace-nowrap font-semibold">{busy ? '...' : resolvedConfirm}</span>
      ) : label ? (
        <span className="whitespace-nowrap">{label}</span>
      ) : null}
    </button>
  );
}
