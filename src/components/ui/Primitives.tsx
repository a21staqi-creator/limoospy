import React from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, CheckCircle2, Info, AlertTriangle, XCircle } from 'lucide-react';
import type { ToastItem } from '../../types/game';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  action?: React.ReactNode;
}

export const PageHeader: React.FC<PageHeaderProps> = ({ title, subtitle, onBack, action }) => (
  <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
    <div className="flex items-center gap-3 min-w-0">
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          aria-label="بازگشت"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#101622] text-[#F5F7FA] border border-white/10 hover:border-[#C6F432]/45 hover:text-[#C6F432] transition-colors cursor-pointer"
        >
          <ArrowRight className="h-5 w-5" />
        </button>
      )}
      <div className="min-w-0">
        <h1 className="text-xl sm:text-2xl font-bold text-[#F5F7FA] tracking-tight truncate">{title}</h1>
        {subtitle && <p className="text-xs sm:text-sm text-[#8993A4] mt-0.5 truncate">{subtitle}</p>}
      </div>
    </div>
    {action && <div className="shrink-0">{action}</div>}
  </div>
);

interface SwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
  id: string;
}

export const TacticalSwitch: React.FC<SwitchProps> = ({ checked, onChange, label, description, id }) => (
  <div className="flex items-center justify-between gap-4 py-4 border-b border-white/[0.06] last:border-b-0">
    <label htmlFor={id} className="cursor-pointer min-w-0 flex-1">
      <div className="text-sm font-semibold text-[#F5F7FA]">{label}</div>
      {description && <div className="text-xs text-[#8993A4] mt-1 leading-relaxed">{description}</div>}
    </label>
    <button
      id={id}
      type="button"
      dir="ltr"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
        checked
          ? 'bg-[#C6F432] border-[#C6F432]'
          : 'bg-[#0C111B] border-white/15 hover:border-white/30'
      }`}
    >
      <span
        className={`inline-block h-5 w-5 rounded-full transition-transform duration-150 ${
          checked
            ? 'bg-[#080B12] translate-x-6'
            : 'bg-[#8993A4] translate-x-1'
        }`}
      />
    </button>
  </div>
);

interface ToastStackProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export const ToastStack: React.FC<ToastStackProps> = ({ toasts, onDismiss }) => (
  <div
    className="fixed top-4 left-1/2 -translate-x-1/2 z-[100] flex flex-col gap-2 w-[calc(100%-2rem)] max-w-md pointer-events-none"
    aria-live="polite"
  >
    {toasts.map((toast) => {
      const Icon =
        toast.tone === 'success'
          ? CheckCircle2
          : toast.tone === 'warning'
            ? AlertTriangle
            : toast.tone === 'danger'
              ? XCircle
              : Info;
      const accentClass =
        toast.tone === 'success'
          ? 'text-[#C6F432] border-[#C6F432]/30'
          : toast.tone === 'warning'
            ? 'text-amber-300 border-amber-400/30'
            : toast.tone === 'danger'
              ? 'text-rose-400 border-rose-500/30'
              : 'text-[#E8FF8A] border-white/15';

      return (
        <motion.button
          key={toast.id}
          type="button"
          onClick={() => onDismiss(toast.id)}
          initial={{ opacity: 0, y: -12, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -10 }}
          className={`pointer-events-auto w-full text-right glass-panel rounded-xl px-4 py-3 flex items-start gap-3 shadow-2xl border cursor-pointer ${accentClass}`}
        >
          <Icon className="h-5 w-5 shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-[#F5F7FA]">{toast.title}</div>
            {toast.description && <div className="text-xs text-[#8993A4] mt-0.5">{toast.description}</div>}
          </div>
        </motion.button>
      );
    })}
  </div>
);

interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = 'انصراف',
  danger = false,
  onConfirm,
  onCancel,
}) => {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="glass-panel-accent rounded-2xl p-6 w-full max-w-md shadow-2xl"
      >
        <h2 id="modal-title" className="text-lg font-bold text-[#F5F7FA]">
          {title}
        </h2>
        <p className="text-sm text-[#8993A4] mt-2 leading-relaxed">{description}</p>
        <div className="flex items-center justify-end gap-3 mt-6">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2.5 rounded-xl text-sm font-medium text-[#F5F7FA] bg-white/5 hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`px-5 py-2.5 rounded-xl text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
              danger
                ? 'bg-rose-500 text-white hover:bg-rose-400'
                : 'bg-[#C6F432] text-[#080B12] hover:bg-[#E8FF8A]'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </motion.div>
    </div>
  );
};

interface AgentAvatarProps {
  src: string;
  name: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  highlight?: boolean;
}

export const AgentAvatar: React.FC<AgentAvatarProps> = ({ src, name, size = 'md', highlight = false }) => {
  const sizeClass =
    size === 'sm'
      ? 'h-9 w-9 rounded-xl'
      : size === 'lg'
        ? 'h-16 w-16 rounded-2xl'
        : size === 'xl'
          ? 'h-24 w-24 rounded-2xl'
          : 'h-11 w-11 rounded-xl';

  return (
    <div
      className={`relative shrink-0 overflow-hidden bg-gradient-to-br from-[#162133] to-[#080B12] ${sizeClass} ${
        highlight ? 'ring-2 ring-[#C6F432]' : 'ring-1 ring-white/10'
      }`}
    >
      <img
        src={src}
        alt={`آواتار ${name}`}
        referrerPolicy="no-referrer"
        className="h-full w-full object-cover"
        onError={(e) => {
          (e.currentTarget as HTMLImageElement).style.display = 'none';
        }}
      />
    </div>
  );
};

export const SkeletonLine: React.FC<{ className?: string }> = ({ className = 'h-4 w-full' }) => (
  <div className={`animate-pulse rounded-lg bg-white/[0.06] ${className}`} aria-hidden="true" />
);
