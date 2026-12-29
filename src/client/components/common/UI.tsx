import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { IconClose } from './Icons';

export const LiveDot = ({ label }: { label?: string }) => (
  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
    <span className="relative flex h-2 w-2">
      <span className="animate-vc-pulse-ring absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
      <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
    </span>
    {label ?? 'LIVE'}
  </span>
);

export const SkeletonCard = ({ className = 'h-32' }: { className?: string }) => (
  <div className={`vc-skeleton w-full rounded-2xl border border-white/5 ${className}`} />
);

export const EmptyState = ({
  emoji,
  title,
  subtitle,
  action,
}: {
  emoji: string;
  title: string;
  subtitle: string;
  action?: ReactNode;
}) => (
  <div className="vc-glass flex flex-col items-center justify-center rounded-3xl px-6 py-10 text-center">
    <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-500/15 text-3xl">
      {emoji}
    </div>
    <h3 className="text-base font-bold text-white">{title}</h3>
    <p className="mt-1 max-w-xs text-xs leading-relaxed text-slate-400">
      {subtitle}
    </p>
    {action ? <div className="mt-4">{action}</div> : null}
  </div>
);

export const Modal = ({
  open,
  title,
  subtitle,
  onClose,
  size = 'md',
  children,
}: {
  open: boolean;
  title: string;
  subtitle?: string | undefined;
  onClose: () => void;
  size?: 'md' | 'lg';
  children: ReactNode;
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  const widthClass = size === 'lg' ? 'max-w-xl' : 'max-w-lg';

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-5"
    >
      <div
        className="animate-vc-fade fixed inset-0 bg-black/75 backdrop-blur-md"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        className={`animate-vc-modal relative z-10 flex max-h-[88dvh] w-full ${widthClass} flex-col overflow-hidden rounded-3xl border border-violet-400/25 bg-[#110f20]/95 shadow-[0_24px_80px_-16px_rgba(139,92,246,0.55)] backdrop-blur-2xl`}
      >
        {/* Top shimmer accent line */}
        <div className="h-[2px] w-full shrink-0 bg-gradient-to-r from-violet-500 via-fuchsia-500 to-cyan-400" />
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 px-5 py-3.5">
          <div className="min-w-0">
            <h2 className="truncate text-base font-extrabold tracking-tight text-white">
              {title}
            </h2>
            {subtitle ? (
              <p className="truncate text-[11px] text-slate-400">{subtitle}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white/10 text-slate-200 transition hover:rotate-90 hover:bg-white/20 hover:text-white"
            aria-label="Close"
          >
            <IconClose className="h-4 w-4" />
          </button>
        </div>
        <div className="vc-scrollbar flex-1 overflow-y-auto px-5 py-4">
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
};

export const RolePill = ({ role }: { role: string }) => {
  if (role === 'HOST') {
    return (
      <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-300">
        Host
      </span>
    );
  }
  if (role === 'CO_HOST') {
    return (
      <span className="rounded-full bg-pink-500/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-pink-300">
        Co-host
      </span>
    );
  }
  if (role === 'MODERATOR') {
    return (
      <span className="rounded-full bg-cyan-500/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-cyan-300">
        Mod
      </span>
    );
  }
  if (role === 'RESTRICTED') {
    return (
      <span className="rounded-full bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-rose-300">
        Read-only
      </span>
    );
  }
  return null;
};
