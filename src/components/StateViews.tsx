import { AlertCircle, Loader2, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';

export function LoadingState({ message = 'Carregando dados...' }: { message?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="efit-surface flex flex-col items-center justify-center gap-3 rounded-2xl border p-8 text-center"
    >
      <Loader2 className="h-7 w-7 animate-spin text-emerald-500" aria-hidden="true" />
      <p className="text-sm font-medium text-[var(--text-secondary)]">{message}</p>
    </div>
  );
}

export { DietSkeleton, ProfileActivitySkeleton, ProfilePreferencesSkeleton, ProfileSkeleton, ProfessionalShowcaseSkeleton, ShoppingSkeleton, SocialFeedSkeleton, WorkoutCardsSkeleton, WorkoutSkeleton } from '@/components/PageSkeletons';

export function ErrorState({
  title = 'Não foi possível carregar',
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-red-500/25 bg-red-500/5 p-8 text-center"
    >
      <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-red-500/15 text-red-500">
        <AlertCircle className="h-6 w-6" aria-hidden="true" />
      </div>
      <div>
        <h3 className="text-base font-bold text-[var(--text-primary)]">{title}</h3>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">{message}</p>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="touch-target mt-1 inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)]"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Tentar novamente
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="efit-surface flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed p-8 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-500">
        {icon}
      </div>
      <div className="max-w-sm">
        <h3 className="text-base font-bold text-[var(--text-primary)]">{title}</h3>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">{description}</p>
      </div>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
