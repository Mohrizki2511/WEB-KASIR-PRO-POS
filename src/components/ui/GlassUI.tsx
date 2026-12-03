import React, { useEffect, useMemo } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CloudOff,
  Info,
  Wifi,
  X,
  XCircle,
} from 'lucide-react';
import { ToastMessage, ToastType } from '../../types/models';
import { encodeCode128Modules } from '../../utils/barcodeGenerator';

export function GlassCard({
  children,
  className = '',
  highlighted = false,
  onClick,
}: {
  children: React.ReactNode;
  className?: string;
  highlighted?: boolean;
  onClick?: () => void;
}) {
  const baseClass = `rounded-[18px] border backdrop-blur-md transition-colors ${
    highlighted
      ? 'bg-gradient-to-b from-[#1C2433] to-[#151B26]/95 border-[#00FFAA]/40'
      : 'bg-gradient-to-b from-[#151B26]/95 to-[#151B26]/85 border-white/10'
  } p-3.5 ${onClick ? 'cursor-pointer hover:border-white/25' : ''} ${className}`;

  if (onClick) {
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={onClick}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onClick();
          }
        }}
        className={baseClass}
      >
        {children}
      </div>
    );
  }

  return <div className={baseClass}>{children}</div>;
}

export function NeonPrimaryButton({
  children,
  onClick,
  disabled = false,
  type = 'button',
  className = '',
  testId,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  type?: 'button' | 'submit';
  className?: string;
  testId?: string;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      data-testid={testId}
      className={`inline-flex items-center justify-center gap-2 rounded-xl bg-[#00FFAA] px-4 py-2.5 text-sm font-bold text-[#051B11] shadow-[0_0_20px_rgba(0,255,170,0.18)] transition hover:bg-[#19FFB5] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer ${className}`}
    >
      {children}
    </button>
  );
}

export function SecondaryOutlineButton({
  children,
  onClick,
  disabled = false,
  type = 'button',
  className = '',
  testId,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  type?: 'button' | 'submit';
  className?: string;
  testId?: string;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      data-testid={testId}
      className={`inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#101622] px-3.5 py-2 text-xs font-semibold text-[#F3F6FC] transition hover:border-white/30 hover:bg-[#1C2433] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer ${className}`}
    >
      {children}
    </button>
  );
}

export function DangerButton({
  children,
  onClick,
  disabled = false,
  type = 'button',
  className = '',
}: {
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  type?: 'button' | 'submit';
  className?: string;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 rounded-xl border border-[#FF4D6D]/40 bg-[#FF4D6D]/15 px-3.5 py-2 text-xs font-semibold text-[#FF4D6D] transition hover:bg-[#FF4D6D]/25 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer ${className}`}
    >
      {children}
    </button>
  );
}

export type ChipTone = 'green' | 'amber' | 'red' | 'blue' | 'purple' | 'muted';

const CHIP_STYLES: Record<ChipTone, string> = {
  green: 'bg-[#00FFAA]/12 text-[#00FFAA] border-[#00FFAA]/35',
  amber: 'bg-[#FFB020]/14 text-[#FFB020] border-[#FFB020]/40',
  red: 'bg-[#FF4D6D]/14 text-[#FF4D6D] border-[#FF4D6D]/40',
  blue: 'bg-[#38BDF8]/14 text-[#38BDF8] border-[#38BDF8]/40',
  purple: 'bg-[#A78BFA]/15 text-[#A78BFA] border-[#A78BFA]/40',
  muted: 'bg-[#101622] text-[#9AA5B8] border-white/15',
};

export function StatusChip({
  label,
  tone = 'muted',
  className = '',
}: {
  label: string;
  tone?: ChipTone;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-semibold tracking-tight ${CHIP_STYLES[tone]} ${className}`}
    >
      {label}
    </span>
  );
}

export function OnlineStatusBadge({ isOnline }: { isOnline: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
        isOnline
          ? 'border-[#00FFAA]/35 bg-[#00FFAA]/10 text-[#00FFAA]'
          : 'border-[#FFB020]/40 bg-[#FFB020]/15 text-[#FFB020]'
      }`}
    >
      {isOnline ? <Wifi className="h-3.5 w-3.5" /> : <CloudOff className="h-3.5 w-3.5" />}
      <span>{isOnline ? 'Online' : 'Offline Mode'}</span>
    </span>
  );
}

export function KasirModalDialog({
  title,
  subtitle,
  onDismiss,
  children,
  footer,
  maxWidth = 'max-w-2xl',
}: {
  title: string;
  subtitle?: string;
  onDismiss: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxWidth?: string;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDismiss();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onDismiss]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-5 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`flex max-h-[90vh] w-full ${maxWidth} flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#101622] shadow-2xl`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-white/10 bg-[#151B26] px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-[#F3F6FC] truncate">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-[#9AA5B8]">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Tutup dialog"
            className="rounded-lg border border-white/10 bg-[#101622] p-1.5 text-[#9AA5B8] hover:border-white/25 hover:text-[#F3F6FC] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3.5">{children}</div>

        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-white/10 bg-[#151B26] px-5 py-3.5">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export function KasirInput({
  label,
  value,
  onChange,
  placeholder = '',
  type = 'text',
  disabled = false,
  className = '',
  inputClassName = '',
  id,
  name,
  min,
  max,
  step,
  autoFocus = false,
  required = false,
  maxLength,
}: {
  label?: string;
  value: string | number;
  onChange: (val: string) => void;
  placeholder?: string;
  type?: string;
  disabled?: boolean;
  className?: string;
  inputClassName?: string;
  id?: string;
  name?: string;
  min?: number;
  max?: number;
  step?: string | number;
  autoFocus?: boolean;
  required?: boolean;
  maxLength?: number;
}) {
  const inputId = id || (label ? `inp-${label.toLowerCase().replace(/[^a-z0-9]/g, '-')}` : undefined);
  return (
    <div className={`space-y-1 ${className}`}>
      {label && (
        <label htmlFor={inputId} className="block text-xs font-semibold text-[#9AA5B8]">
          {label}
        </label>
      )}
      <input
        id={inputId}
        name={name}
        type={type}
        value={value}
        min={min}
        max={max}
        step={step}
        autoFocus={autoFocus}
        required={required}
        maxLength={maxLength}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        className={`w-full rounded-xl border border-white/15 bg-[#0B0F19] px-3 py-2 text-sm text-[#F3F6FC] placeholder-[#647085] outline-none transition focus:border-[#00FFAA]/70 focus:ring-1 focus:ring-[#00FFAA]/30 disabled:opacity-50 ${inputClassName}`}
      />
    </div>
  );
}

export function KasirTextArea({
  label,
  value,
  onChange,
  placeholder = '',
  rows = 3,
  disabled = false,
  required = false,
}: {
  label?: string;
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  rows?: number;
  disabled?: boolean;
  required?: boolean;
}) {
  return (
    <div className="space-y-1">
      {label && <label className="block text-xs font-semibold text-[#9AA5B8]">{label}</label>}
      <textarea
        rows={rows}
        value={value}
        required={required}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        className="w-full rounded-xl border border-white/15 bg-[#0B0F19] px-3 py-2 text-sm text-[#F3F6FC] placeholder-[#647085] outline-none transition focus:border-[#00FFAA]/70 disabled:opacity-50"
      />
    </div>
  );
}

export function KasirSelect({
  label,
  value,
  onChange,
  options,
  disabled = false,
  className = '',
}: {
  label?: string;
  value: string;
  onChange: (val: string) => void;
  options: { value: string; label: string }[];
  disabled?: boolean;
  className?: string;
}) {
  return (
    <div className={`space-y-1 ${className}`}>
      {label && <label className="block text-xs font-semibold text-[#9AA5B8]">{label}</label>}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        className="w-full rounded-xl border border-white/15 bg-[#0B0F19] px-3 py-2 text-sm text-[#F3F6FC] outline-none transition focus:border-[#00FFAA]/70 disabled:opacity-50"
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value} className="bg-[#101622] text-[#F3F6FC]">
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function ToastHost({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}) {
  if (!toasts.length) return null;
  return (
    <div className="fixed top-4 right-4 z-[70] flex w-full max-w-sm flex-col gap-2 pointer-events-none px-4 sm:px-0">
      {toasts.map((t) => {
        const tone =
          t.type === ToastType.SUCCESS
            ? 'border-[#00FFAA]/45 bg-[#0B1F1A] text-[#00FFAA]'
            : t.type === ToastType.ERROR
              ? 'border-[#FF4D6D]/50 bg-[#230E15] text-[#FF4D6D]'
              : t.type === ToastType.WARNING
                ? 'border-[#FFB020]/50 bg-[#23190B] text-[#FFB020]'
                : 'border-[#38BDF8]/45 bg-[#0E1A28] text-[#38BDF8]';
        const Icon =
          t.type === ToastType.SUCCESS
            ? CheckCircle2
            : t.type === ToastType.ERROR
              ? XCircle
              : t.type === ToastType.WARNING
                ? AlertTriangle
                : Info;
        return (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start gap-2.5 rounded-xl border px-3.5 py-3 shadow-xl backdrop-blur-md ${tone}`}
          >
            <Icon className="mt-0.5 h-4 w-4 shrink-0" />
            <p className="flex-1 text-xs font-medium text-[#F3F6FC]">{t.message}</p>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              aria-label="Tutup notifikasi"
              className="text-[#9AA5B8] hover:text-white cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

export function Code128BarcodeSvg({
  value,
  height = 56,
  showText = true,
}: {
  value: string;
  height?: number;
  showText?: boolean;
}) {
  const modules = useMemo(() => encodeCode128Modules(value || '0000'), [value]);
  const totalWidth = Math.max(1, modules.length * 2);

  return (
    <div className="inline-flex flex-col items-center rounded-xl bg-white px-4 py-3 text-black">
      <svg
        width="100%"
        height={height}
        viewBox={`0 0 ${totalWidth} ${height}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`Barcode ${value}`}
        className="max-w-[260px]"
      >
        <rect width={totalWidth} height={height} fill="#FFFFFF" />
        {modules.map((isBar, idx) =>
          isBar ? <rect key={idx} x={idx * 2} y={0} width={2} height={height} fill="#000000" /> : null
        )}
      </svg>
      {showText && (
        <span className="mt-1.5 font-mono text-xs font-bold tracking-widest text-black">{value}</span>
      )}
    </div>
  );
}

export function ConfirmDeleteModal({
  title,
  message,
  confirmLabel = 'Hapus Permanen',
  isSubmitting = false,
  onConfirm,
  onDismiss,
}: {
  title: string;
  message: string;
  confirmLabel?: string;
  isSubmitting?: boolean;
  onConfirm: () => void;
  onDismiss: () => void;
}) {
  return (
    <KasirModalDialog
      title={title}
      onDismiss={onDismiss}
      maxWidth="max-w-md"
      footer={
        <>
          <SecondaryOutlineButton onClick={onDismiss} disabled={isSubmitting}>
            Batal
          </SecondaryOutlineButton>
          <DangerButton onClick={onConfirm} disabled={isSubmitting}>
            {isSubmitting ? 'Memproses...' : confirmLabel}
          </DangerButton>
        </>
      }
    >
      <p className="text-sm text-[#9AA5B8]">{message}</p>
    </KasirModalDialog>
  );
}
