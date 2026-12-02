import { ArrowLeft, Activity, Dumbbell, Utensils } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AppShell } from '@/components/AppShell';

const quickLinks = [
  { to: '/workouts', label: 'Treinos', Icon: Dumbbell },
  { to: '/diet', label: 'Dieta', Icon: Utensils },
  { to: '/progress', label: 'Evolução', Icon: Activity },
];

export function NotFoundPage() {
  return (
    <AppShell>
      <section className="efit-surface mx-auto max-w-xl rounded-3xl border p-6 text-center sm:p-10">
        <p className="efit-gradient mx-auto grid h-16 w-16 place-items-center rounded-2xl text-2xl font-black text-zinc-950">
          404
        </p>
        <h1 className="mt-5 text-2xl font-extrabold text-[var(--text-primary)]">
          Página não encontrada
        </h1>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">
          O endereço pode estar incorreto ou a página não está mais disponível.
        </p>
        <Link
          to="/app"
          className="touch-target efit-gradient mt-5 inline-flex items-center gap-2 rounded-xl px-4 text-sm font-bold text-zinc-950"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Voltar ao início
        </Link>
        <nav aria-label="Áreas principais" className="mt-6 grid grid-cols-3 gap-2">
          {quickLinks.map(({ to, label, Icon }) => (
            <Link
              key={to}
              to={to}
              className="touch-target rounded-xl border border-[var(--border-subtle)] p-3 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:border-emerald-500/40 hover:text-[var(--text-primary)]"
            >
              <Icon className="mx-auto mb-1 h-4 w-4 text-emerald-500" aria-hidden="true" />
              {label}
            </Link>
          ))}
        </nav>
        <p className="mt-7 text-[10px] font-bold text-[var(--text-muted)]">
          e.fit <span className="font-normal">powered by evolves</span>
        </p>
      </section>
    </AppShell>
  );
}
