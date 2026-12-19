"use client";

import type { ReactNode } from "react";

export function Panel({
  title,
  subtitle,
  actions,
  children,
  className = "",
}: {
  title?: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-lg border border-zinc-300/40 bg-zinc-900/30 ${className}`}>
      {(title || actions) && (
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-300/40 px-5 py-4">
          <div>
            {title && <h2 className="text-sm font-medium text-zinc-100">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-xs text-zinc-500">{subtitle}</p>}
          </div>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

export function KpiCard({
  label,
  value,
  hint,
  accent = "indigo",
  icon,
}: {
  label: string;
  value: string;
  hint?: string;
  accent?: string;
  icon?: ReactNode;
}) {
  return (
    <div className="rounded-lg border border-zinc-300/40 bg-zinc-900/30 p-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-zinc-500">{label}</p>
        {icon && <span className="text-zinc-600">{icon}</span>}
      </div>
      <p className="mt-2 text-2xl font-semibold tabular-nums tracking-tight text-white">{value}</p>
      {hint && <p className="mt-1 text-xs text-zinc-600">{hint}</p>}
    </div>
  );
}

const BADGE_STYLES: Record<string, string> = {
  Core: "border-zinc-300/50 bg-white/[0.03] text-zinc-100",
  Adjacent: "border-zinc-300/50 bg-zinc-300/10 text-zinc-300",
  Unverified: "border-amber-500/20 bg-amber-500/5 text-amber-300",
  "Established / Public / Acquired": "border-zinc-300/50 bg-zinc-300/10 text-zinc-400",
  High: "border-emerald-500/20 bg-emerald-500/5 text-emerald-300",
  Medium: "border-zinc-300/50 bg-zinc-300/10 text-zinc-300",
  Low: "border-rose-500/20 bg-rose-500/5 text-rose-300",
};

export function Badge({ label, className = "" }: { label: string; className?: string }) {
  const style = BADGE_STYLES[label] ?? "border-white/10 bg-white/5 text-zinc-300";
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-medium ${style} ${className}`}
    >
      {label}
    </span>
  );
}

export function EmptyState({ title, hint, icon }: { title: string; hint?: string; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-zinc-300/40 px-6 py-12 text-center">
      {icon && <div className="text-zinc-600">{icon}</div>}
      <p className="text-sm font-medium text-zinc-300">{title}</p>
      {hint && <p className="max-w-md text-xs text-zinc-500">{hint}</p>}
    </div>
  );
}

export function Spinner({ label = "Loading" }: { label?: string }) {
  return (
    <div className="flex items-center gap-3 text-sm text-zinc-500">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-zinc-400 border-t-transparent" />
      {label}
    </div>
  );
}

export function LocalDataNotice({ children }: { children?: ReactNode }) {
  return (
    <div className="rounded-lg border border-zinc-300/40 bg-zinc-900/30 px-4 py-3 text-xs leading-relaxed text-zinc-400">
      <strong className="font-medium text-zinc-200">Browser-local data.</strong> Watchlists, notes
      and preferences are stored only in this browser on this device. They never sync across users
      or devices automatically — use export/import to move them manually. {children}
    </div>
  );
}
