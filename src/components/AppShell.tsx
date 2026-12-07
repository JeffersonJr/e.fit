import {
  CalendarDays,
  Dumbbell,
  History,
  Home,
  Info,
  Mail,
  MessageSquareText,
  PlusCircle,
  Ruler,
  UserRound,
  Users,
  TrendingUp,
  Utensils,
  Stethoscope,
  ShieldCheck,
} from 'lucide-react';
import type { MouseEvent, ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import { useAuth } from '@/hooks/useAuth';
import { BrandLogo } from './BrandLogo';
import { ThemeToggle } from './ThemeToggle';
import { StreakCelebration } from './StreakCelebration';
import { useRoleView, type RoleView } from '@/hooks/useRoleView';

const PRIMARY_NAV = [
  { to: '/app', label: 'Início', icon: Home, end: true },
  { to: '/workouts', label: 'Treinos', icon: Dumbbell, end: false },
  { to: '/create', label: 'Criar', icon: PlusCircle, end: false },
  { to: '/diet', label: 'Dieta', icon: Utensils, end: false },
  { to: '/progress', label: 'Evolução', icon: TrendingUp, end: false },
  { to: '/social', label: 'Social', icon: Users, end: false },
];

const SECONDARY_NAV = [
  { to: '/profile', label: 'Perfil e conta', icon: UserRound },
  { to: '/professionals', label: 'Vitrine profissional', icon: Stethoscope },
  { to: '/professional', label: 'Portal profissional', icon: Users },
  { to: '/weekly-routine', label: 'Rotina Semanal', icon: CalendarDays },
  { to: '/history', label: 'Histórico', icon: History },
  { to: '/body-metrics', label: 'Métricas Corporais', icon: Ruler },
  { to: '/about', label: 'Sobre', icon: Info },
  { to: '/contact', label: 'Contato', icon: Mail },
  { to: '/feedback', label: 'Feedback', icon: MessageSquareText },
];

const ROLE_LABELS: Record<RoleView, string> = { admin: 'Admin', personal: 'Personal', student: 'Aluno', user: 'Usuário padrão' };

const INSTITUTIONAL_SITE_URL = 'https://efit.evolves.site';

export function AppShell({ children }: { children: ReactNode }) {
  const { supabaseUser, isLocalFallback, profile } = useAuth();
  const location = useLocation();
  const isAdmin = supabaseUser?.email?.toLowerCase() === 'contato@jeffersonjunior.com.br';
  const [visibleRole, changeRoleView] = useRoleView(isAdmin, profile?.account_type ?? 'user');
  const canEditPlans = visibleRole !== 'student';
  const canUseProfessionalPortal = visibleRole === 'admin' || visibleRole === 'personal' || visibleRole === 'student';
  const portalLabel = visibleRole === 'student' ? 'Meu acompanhamento' : 'Alunos e anúncios';
  const roleShortcuts = visibleRole === 'personal'
    ? [{ to: '/professional/students', label: 'Meus Alunos', icon: Users }, { to: '/professional/showcase', label: 'Minha Vitrine & Anúncios', icon: Stethoscope }]
    : visibleRole === 'student'
      ? [{ to: '/student', label: 'Meu Acompanhamento', icon: Stethoscope }]
      : [];

  function roleSelector(className: string) {
    return <select aria-label="Alternador de Visão" value={visibleRole} onChange={(event) => changeRoleView(event.target.value as RoleView)} className={className}>
      <option value="admin">Admin</option><option value="personal">Personal</option><option value="student">Aluno</option><option value="user">Usuário</option>
    </select>;
  }

  async function openInstitutionalSite(event: MouseEvent<HTMLAnchorElement>) {
    if (!Capacitor.isNativePlatform()) return;
    event.preventDefault();
    try {
      await Browser.open({ url: INSTITUTIONAL_SITE_URL });
    } catch {
      window.open(INSTITUTIONAL_SITE_URL, '_system');
    }
  }

  return (
    <div className="min-h-dvh bg-[var(--bg-primary)] text-[var(--text-primary)]">
      <StreakCelebration />
      {/* Sidebar Desktop (>= 768px) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] md:flex">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
          <Link to="/app" aria-label="Ir para o início do e.fit">
            <BrandLogo size="sm" />
          </Link>
        </div>

        <nav aria-label="Navegação principal" className="flex-1 overflow-y-auto px-3 py-4">
          <div className="space-y-1">
            {PRIMARY_NAV.filter((item) => item.to !== '/create' || canEditPlans).map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `touch-target flex items-center gap-3 rounded-xl px-3.5 text-sm font-semibold transition-all ${
                      isActive
                        ? 'efit-gradient text-zinc-950 shadow-sm'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
                    }`
                  }
                >
                  <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </div>

          <div className="mt-6 border-t border-[var(--border-subtle)] pt-4">
            <p className="px-3.5 text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
              Acompanhamento & App
            </p>
            <div className="mt-2 space-y-1">
              {(visibleRole === 'admin' ? [{ to: '/dashboardefit', label: 'Painel Admin', icon: ShieldCheck }, ...SECONDARY_NAV] : SECONDARY_NAV).filter((item) => item.to !== '/professional' || canUseProfessionalPortal).map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    state={{ sourceRoute: location.pathname }}
                    className={({ isActive }) =>
                      `touch-target flex items-center gap-3 rounded-xl px-3.5 text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-[var(--bg-elevated)] font-semibold text-emerald-500'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
                      }`
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{item.to === '/professional' ? portalLabel : item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          </div>
        </nav>

        <div className="border-t border-[var(--border-subtle)] p-3 space-y-2">
          {isAdmin && visibleRole !== 'admin' && <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-2 text-[11px] text-[var(--text-primary)]"><p>Modo Visualização: <strong>{ROLE_LABELS[visibleRole]}</strong></p><button type="button" onClick={() => changeRoleView('admin')} className="touch-target mt-1 font-bold text-amber-700 underline dark:text-amber-300">Voltar ao Admin</button></div>}
          {isAdmin && <label className="block px-1 text-[11px] font-semibold text-[var(--text-secondary)]">Alternador de Visão{roleSelector('touch-target mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 text-xs text-[var(--text-primary)]')}<span className="mt-1 block text-[10px] text-[var(--text-muted)]">Prévia visual; permissões administrativas permanecem ativas.</span></label>}
          <a href={INSTITUTIONAL_SITE_URL} target="_blank" rel="noopener noreferrer" onClick={openInstitutionalSite} className="touch-target flex items-center gap-2 rounded-xl px-2 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-emerald-600 dark:hover:text-emerald-400">
            <Info className="h-4 w-4" aria-hidden="true" /> Site institucional
          </a>
          <div className="flex items-center justify-between gap-2">
            <ThemeToggle className="flex-1 justify-start" />
          </div>
          <p className="px-1 text-[11px] text-[var(--text-muted)]">
            {isLocalFallback
              ? 'Modo local ativo (dados isolados no dispositivo)'
              : supabaseUser?.email ?? 'Conectado via Supabase'}
          </p>
        </div>
      </aside>

      {/* Header Mobile (< 768px) com respiro e safe-area-insets */}
      <header className="pt-safe px-safe sticky top-0 z-20 flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/92 pb-3 backdrop-blur-md md:hidden">
        <Link to="/app" aria-label="e.fit início">
          <BrandLogo size="sm" />
        </Link>
        <div className="flex items-center gap-2">
          {isAdmin && roleSelector('touch-target max-w-20 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1 text-[10px] text-[var(--text-primary)]')}
          <Link
            to="/feedback"
            state={{ sourceRoute: location.pathname }}
            aria-label="Enviar feedback"
            title="Feedback"
            className="touch-target flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 text-xs font-semibold text-[var(--text-secondary)] hover:text-emerald-500"
          >
            <MessageSquareText className="h-4 w-4" aria-hidden="true" /><span className="hidden sm:inline">Feedback</span>
          </Link>
          <Link
            to="/profile"
            aria-label="Abrir perfil e configurações da conta"
            title="Perfil e conta"
            className="touch-target flex items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-emerald-500"
          >
            <UserRound className="h-4 w-4" aria-hidden="true" />
          </Link>
          <ThemeToggle compact />
        </div>
        {isAdmin && visibleRole !== 'admin' && <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-[var(--text-primary)]"><span>Modo Visualização: <strong>{ROLE_LABELS[visibleRole]}</strong></span><button type="button" onClick={() => changeRoleView('admin')} className="touch-target shrink-0 rounded-lg px-2 font-bold text-amber-700 underline dark:text-amber-300">Voltar ao Admin</button></div>}
        {roleShortcuts.length > 0 && <nav aria-label="Atalhos de perfil" className={`mt-2 grid gap-2 pb-1 ${roleShortcuts.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>{roleShortcuts.map(({ to, label, icon: Icon }) => <Link key={to} to={to} className="touch-target inline-flex min-w-0 items-center justify-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/5 px-2 text-center text-xs font-bold text-[var(--text-primary)]"><Icon className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true"/><span>{label}</span></Link>)}</nav>}
      </header>

      {/* Área de conteúdo principal com margens laterais confortáveis */}
      <main className="px-safe pb-mobile-nav min-h-[calc(100dvh-7.5rem)] w-full pt-6 md:ml-64 md:w-auto md:px-10 md:py-8 md:pb-12">
        <div className="mx-auto w-full max-w-4xl">{children}</div>

        {/* Rodapé institucional com Sobre e Contato */}
        <footer className="mx-auto mt-14 w-full max-w-4xl border-t border-[var(--border-subtle)] pt-6 text-xs text-[var(--text-muted)]">
          <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
            <span>
              <strong className="text-[var(--text-primary)]">e.fit</strong> · powered by{' '}
              <a href="https://evolves.site" target="_blank" rel="noopener noreferrer" className="font-semibold text-[var(--text-secondary)] underline decoration-[var(--border-strong)] underline-offset-2 hover:text-emerald-600 dark:hover:text-emerald-400">
                evolves.site
              </a>
            </span>
            <div className="flex flex-wrap items-center gap-4">
              <Link to="/about" className="hover:text-[var(--text-primary)]">
                Sobre
              </Link>
              <Link to="/contact" className="hover:text-[var(--text-primary)]">
                Contato
              </Link>
              <Link to="/feedback" state={{ sourceRoute: location.pathname }} className="hover:text-[var(--text-primary)]">
                Feedback
              </Link>
              <Link to="/profile" className="hover:text-[var(--text-primary)]">
                Perfil
              </Link>
              <a href={INSTITUTIONAL_SITE_URL} target="_blank" rel="noopener noreferrer" onClick={openInstitutionalSite} className="font-semibold hover:text-[var(--text-primary)]">
                Site institucional
              </a>
            </div>
          </div>
        </footer>
      </main>

      {/* Barra inferior fixa em Mobile (< 768px) com 5 abas e safe-area-insets */}
      <nav
        aria-label="Navegação inferior"
        className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pt-2 backdrop-blur-md md:hidden"
      >
        <ul className="mx-auto grid max-w-lg grid-cols-6 gap-1">
          {PRIMARY_NAV.filter((item) => item.to !== '/create' || canEditPlans).map((item) => {
            const Icon = item.icon;
            return (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `touch-target flex flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-[11px] font-semibold transition-colors ${
                      isActive
                        ? 'text-emerald-500'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span
                        className={`flex h-7 w-11 items-center justify-center rounded-full transition-all ${
                          isActive ? 'efit-gradient text-zinc-950 shadow-sm' : ''
                        }`}
                      >
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="truncate">{item.label}</span>
                    </>
                  )}
                </NavLink>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
