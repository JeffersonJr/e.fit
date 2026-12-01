import type { ReactNode } from 'react';

export function ProgressStat({
  label,
  value,
  unit,
  hint,
  icon,
}: {
  label: string;
  value: string | number;
  unit?: string;
  hint?: string;
  icon?: ReactNode;
}) {
  return (
    <div className="efit-surface rounded-2xl border p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-[var(--text-muted)]">{label}</p>
        {icon && <span className="text-emerald-500">{icon}</span>}
      </div>
      <p className="tabular-nums mt-1.5 text-2xl font-extrabold text-[var(--text-primary)]">
        {value}
        {unit && (
          <span className="ml-1 text-xs font-semibold text-[var(--text-muted)]">
            {unit}
          </span>
        )}
      </p>
      {hint && <p className="mt-1 text-[11px] text-[var(--text-secondary)]">{hint}</p>}
    </div>
  );
}

export function MetricCard({
  label,
  value,
  unit,
  delta,
}: {
  label: string;
  value: number | null;
  unit: string;
  delta?: number | null;
}) {
  const deltaText =
    delta != null && delta !== 0
      ? `${delta > 0 ? '+' : ''}${delta.toFixed(1)} ${unit}`
      : null;

  return (
    <div className="efit-surface rounded-2xl border p-3.5">
      <p className="text-xs font-medium text-[var(--text-muted)]">{label}</p>
      <p className="tabular-nums mt-1 text-xl font-extrabold text-[var(--text-primary)]">
        {value != null ? value : '—'}
        {value != null && (
          <span className="ml-1 text-xs font-semibold text-[var(--text-muted)]">
            {unit}
          </span>
        )}
      </p>
      {deltaText && (
        <p
          className={`tabular-nums mt-1 text-[11px] font-semibold ${
            (delta ?? 0) > 0 ? 'text-sky-500' : 'text-emerald-500'
          }`}
        >
          {deltaText} desde a 1ª medição
        </p>
      )}
    </div>
  );
}
