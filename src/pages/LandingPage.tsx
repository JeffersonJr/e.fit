import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Dumbbell,
  LineChart,
  Mail,
  MessageCircle,
  Phone,
  Instagram,
  ShoppingBasket,
  Sparkles,
  Utensils,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { BrandLogo } from '@/components/BrandLogo';
import { ThemeToggle } from '@/components/ThemeToggle';
import { useAuth } from '@/hooks/useAuth';
import { SITE_CONFIG } from '@/config/siteConfig';

const productFeatures = [
  {
    id: 'treinos',
    icon: Dumbbell,
    eyebrow: 'Treino com intenção',
    title: 'Da primeira série ao resumo final.',
    description:
      'Monte treinos do seu jeito, acompanhe carga, repetições e descanso durante a sessão e termine com um resumo claro do que realizou.',
    detail: 'Planejamento · execução · histórico',
    accent: 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10',
  },
  {
    id: 'dieta',
    icon: Utensils,
    eyebrow: 'Nutrição que acompanha a rotina',
    title: 'Planeje refeições e compre com mais clareza.',
    description:
      'Organize opções de refeições, confira os ingredientes e transforme sua dieta em uma lista de compras prática, com quantidades e unidades de mercado.',
    detail: 'Refeições · estoque em casa · checklist',
    accent: 'text-sky-600 dark:text-sky-400 bg-sky-500/10',
  },
  {
    id: 'evolucao',
    icon: LineChart,
    eyebrow: 'Consistência visível',
    title: 'Perceba a evolução ao longo do tempo.',
    description:
      'Reúna sessões, medidas e registros em um só lugar. Use o histórico para entender seu ritmo e ajustar seus próximos passos.',
    detail: 'Histórico · medidas · acompanhamento',
    accent: 'text-lime-700 dark:text-lime-400 bg-lime-500/10',
  },
];

export function LandingPage() {
  const { userId, loading: authLoading } = useAuth();
  const isAuthenticated = Boolean(userId);
  const canOpenApp = isAuthenticated;
  return (
    <div className="pt-safe pb-safe min-h-dvh overflow-hidden bg-[var(--bg-primary)] text-[var(--text-primary)]">
      <header className="px-safe mx-auto flex w-full max-w-6xl items-center justify-between py-3">
        <Link to="/" aria-label="e.fit, página inicial"><BrandLogo size="md" /></Link>
        <nav aria-label="Navegação institucional" className="flex items-center gap-2 sm:gap-3">
          {!canOpenApp && <Link to="/login" className="touch-target hidden items-center rounded-xl px-3 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] sm:inline-flex">Entrar</Link>}
          <ThemeToggle compact />
          <Link to={canOpenApp ? '/app' : '/login'} className="touch-target efit-gradient inline-flex items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold text-zinc-950 sm:px-4 sm:text-sm">
            {canOpenApp ? 'Abrir o app' : authLoading ? 'Acessar o app' : 'Começar'} <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </nav>
      </header>

      <main className="px-safe mx-auto w-full max-w-6xl pb-12">
        <section aria-labelledby="landing-title" className="relative grid items-center gap-10 py-10 sm:py-16 lg:min-h-[590px] lg:grid-cols-[1.05fr_0.95fr] lg:gap-14 lg:py-20">
          <div aria-hidden="true" className="pointer-events-none absolute -left-32 top-12 h-72 w-72 rounded-full bg-emerald-500/10 blur-3xl" />
          <div className="relative min-w-0">
            <p className="inline-flex items-center gap-2 rounded-full border border-emerald-500/25 bg-emerald-500/5 px-3 py-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
              <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
              Treino, nutrição e evolução em um só lugar
            </p>
            <h1 id="landing-title" className="mt-5 max-w-2xl text-4xl leading-[1.08] font-extrabold tracking-tight text-[var(--text-primary)] sm:text-5xl lg:text-6xl">
              Sua rotina mais clara. <span className="bg-gradient-to-r from-lime-500 via-emerald-500 to-sky-500 bg-clip-text text-transparent">Sua evolução no seu ritmo.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-[var(--text-secondary)] sm:text-lg">
              O e.fit ajuda você a planejar treinos e refeições, registrar cada etapa e acompanhar o que está construindo — powered by evolves.
            </p>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <Link to={canOpenApp ? '/app' : '/login'} className="touch-target efit-gradient inline-flex items-center justify-center gap-2 rounded-xl px-5 text-sm font-extrabold text-zinc-950 shadow-sm">
                {isAuthenticated ? 'Abrir o app' : authLoading ? 'Acessar o app' : 'Criar minha conta'} <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <a href="#recursos" className="touch-target inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 text-sm font-bold text-[var(--text-primary)] hover:border-emerald-500/40">
                {isAuthenticated ? 'Continuar navegando no site' : 'Conhecer o site'}
              </a>
            </div>
            <a href="#recursos" className="mt-6 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--text-secondary)] hover:text-emerald-600 dark:hover:text-emerald-400">
              Continue pela apresentação <ArrowRight className="h-4 w-4 rotate-90" aria-hidden="true" />
            </a>
          </div>

          <div className="relative mx-auto w-full max-w-lg lg:max-w-none">
            <div aria-hidden="true" className="pointer-events-none absolute -inset-8 rounded-[3rem] bg-gradient-to-br from-emerald-500/15 via-sky-500/10 to-lime-500/15 blur-2xl" />
            <div className="efit-surface relative rounded-[2rem] border p-4 shadow-xl sm:p-6">
              <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
                <div>
                  <p className="text-xs font-semibold text-[var(--text-muted)]">Seu espaço e.fit</p>
                  <p className="mt-1 text-lg font-extrabold">Um passo de cada vez</p>
                </div>
                <span className="efit-gradient grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-zinc-950"><CheckCircle2 className="h-5 w-5" aria-hidden="true" /></span>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-[var(--bg-elevated)] p-4">
                  <Dumbbell className="h-5 w-5 text-emerald-500" aria-hidden="true" />
                  <p className="mt-4 text-xs font-semibold text-[var(--text-muted)]">Treinos</p>
                  <p className="mt-1 text-sm font-extrabold">Planeje e registre</p>
                </div>
                <div className="rounded-2xl bg-[var(--bg-elevated)] p-4">
                  <ShoppingBasket className="h-5 w-5 text-sky-500" aria-hidden="true" />
                  <p className="mt-4 text-xs font-semibold text-[var(--text-muted)]">Compras</p>
                  <p className="mt-1 text-sm font-extrabold">Leve sua checklist</p>
                </div>
              </div>
              <div className="mt-3 flex items-center gap-3 rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-4">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"><Sparkles className="h-5 w-5" aria-hidden="true" /></span>
                <div className="min-w-0"><p className="text-sm font-extrabold">Progresso construído com constância</p><p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">Seus registros ajudam a enxergar o caminho percorrido.</p></div>
              </div>
              <div className="mt-3 flex items-center gap-2 px-1 text-[11px] leading-relaxed text-[var(--text-muted)]"><ClipboardCheck className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" /> Organize sua rotina e consulte seus registros quando precisar.</div>
            </div>
          </div>
        </section>

        <section id="recursos" aria-labelledby="features-title" className="scroll-mt-6 border-t border-[var(--border-subtle)] py-12 sm:py-16">
          <div className="max-w-2xl">
            <p className="text-xs font-bold tracking-[0.16em] text-emerald-600 uppercase dark:text-emerald-400">Recursos para a sua rotina</p>
            <h2 id="features-title" className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">Ferramentas simples para seguir em frente.</h2>
            <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">Tenha um lugar para organizar o que você faz, observar seus avanços e decidir o próximo passo.</p>
          </div>
          <div className="mt-7 grid gap-4 lg:grid-cols-3">
            {productFeatures.map(({ id, icon: Icon, eyebrow, title, description, detail, accent }) => (
              <article key={id} className="efit-surface flex h-full flex-col rounded-3xl border p-5 sm:p-6">
                <span className={`grid h-12 w-12 place-items-center rounded-2xl ${accent}`}><Icon className="h-6 w-6" aria-hidden="true" /></span>
                <p className="mt-5 text-xs font-bold text-emerald-600 dark:text-emerald-400">{eyebrow}</p>
                <h3 className="mt-2 text-lg font-extrabold leading-snug">{title}</h3>
                <p className="mt-3 flex-1 text-sm leading-relaxed text-[var(--text-secondary)]">{description}</p>
                <p className="mt-5 border-t border-[var(--border-subtle)] pt-4 text-xs font-semibold text-[var(--text-muted)]">{detail}</p>
              </article>
            ))}
          </div>
        </section>

        <section aria-labelledby="market-title" className="efit-surface grid gap-7 rounded-3xl border p-5 sm:p-8 lg:grid-cols-[1fr_auto] lg:items-center">
          <div className="max-w-2xl">
            <p className="text-xs font-bold tracking-[0.16em] text-sky-600 uppercase dark:text-sky-400">Do planejamento ao mercado</p>
            <h2 id="market-title" className="mt-3 text-2xl font-extrabold tracking-tight">Uma lista que faz sentido na vida real.</h2>
            <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">A lista inteligente considera o período e o que você já tem em casa. Ajuste a forma de compra e marque cada item conforme coloca no carrinho.</p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:min-w-64">
            <div className="rounded-2xl bg-[var(--bg-elevated)] p-4"><ShoppingBasket className="h-5 w-5 text-sky-500" aria-hidden="true" /><p className="mt-3 text-xs font-semibold text-[var(--text-muted)]">Quantidade</p><p className="mt-1 text-sm font-extrabold">O que falta comprar</p></div>
            <div className="rounded-2xl bg-[var(--bg-elevated)] p-4"><ClipboardCheck className="h-5 w-5 text-emerald-500" aria-hidden="true" /><p className="mt-3 text-xs font-semibold text-[var(--text-muted)]">Checklist</p><p className="mt-1 text-sm font-extrabold">Acompanhe no mercado</p></div>
          </div>
        </section>

        <section aria-labelledby="feedback-title" className="grid gap-6 py-12 sm:py-16 lg:grid-cols-[1fr_auto] lg:items-center">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-2 text-xs font-bold tracking-[0.16em] text-emerald-600 uppercase dark:text-emerald-400"><MessageCircle className="h-4 w-4" aria-hidden="true" /> Evolução contínua</p>
            <h2 id="feedback-title" className="mt-3 text-2xl font-extrabold tracking-tight">Sua experiência também ajuda o e.fit a evoluir.</h2>
            <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">Acompanhe seus registros e compartilhe feedback para que o produto continue melhorando junto com quem usa.</p>
          </div>
          <Link to="/login" className="touch-target efit-gradient inline-flex items-center justify-center gap-2 self-start rounded-xl px-5 text-sm font-extrabold text-zinc-950 lg:self-center">Conhecer o e.fit <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
        </section>

        <section id="contato" aria-labelledby="contact-title" className="scroll-mt-6 border-t border-[var(--border-subtle)] py-12 sm:py-16">
          <div className="max-w-2xl">
            <p className="text-xs font-bold tracking-[0.16em] text-emerald-600 uppercase dark:text-emerald-400">Contato direto</p>
            <h2 id="contact-title" className="mt-3 text-2xl font-extrabold tracking-tight">Fale com a equipe e.fit.</h2>
            <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">Dúvidas, sugestões ou uma ideia para compartilhar? Escolha o canal que for melhor para você.</p>
          </div>
          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            <a href={`mailto:${SITE_CONFIG.contact.email}`} className="efit-surface touch-target flex min-w-0 items-center gap-3 rounded-2xl border p-4 transition-colors hover:border-emerald-500/40">
              <Mail className="h-5 w-5 shrink-0 text-emerald-500" aria-hidden="true" />
              <span className="min-w-0"><span className="block text-[11px] font-semibold text-[var(--text-muted)]">E-mail</span><span className="block break-all text-sm font-bold">{SITE_CONFIG.contact.email}</span></span>
            </a>
            <a href={SITE_CONFIG.contact.instagramUrl} target="_blank" rel="noopener noreferrer" className="efit-surface touch-target flex min-w-0 items-center gap-3 rounded-2xl border p-4 transition-colors hover:border-sky-500/40">
              <Instagram className="h-5 w-5 shrink-0 text-sky-500" aria-hidden="true" />
              <span className="min-w-0"><span className="block text-[11px] font-semibold text-[var(--text-muted)]">Instagram</span><span className="block truncate text-sm font-bold">{SITE_CONFIG.contact.instagramHandle}</span></span>
            </a>
            <a href={SITE_CONFIG.contact.whatsappUrl} target="_blank" rel="noopener noreferrer" className="efit-surface touch-target flex min-w-0 items-center gap-3 rounded-2xl border p-4 transition-colors hover:border-lime-500/40">
              <Phone className="h-5 w-5 shrink-0 text-lime-600 dark:text-lime-400" aria-hidden="true" />
              <span className="min-w-0"><span className="block text-[11px] font-semibold text-[var(--text-muted)]">WhatsApp</span><span className="block text-sm font-bold">{SITE_CONFIG.contact.whatsappDisplay}</span></span>
            </a>
          </div>
        </section>
      </main>

      <footer className="px-safe mx-auto flex w-full max-w-6xl flex-col gap-4 border-t border-[var(--border-subtle)] py-6 text-xs text-[var(--text-muted)] sm:flex-row sm:items-center sm:justify-between">
        <div><span><strong className="text-[var(--text-secondary)]">e.fit</strong> · powered by evolves</span><p className="mt-1">Uma rotina de movimento, cuidado e progresso.</p></div>
        <nav aria-label="Links institucionais" className="flex flex-wrap gap-x-5 gap-y-2">
          <Link to="/app" className="hover:text-[var(--text-primary)]">Aplicativo</Link>
          <a href="https://www.evolves.site/pt/sobre" target="_blank" rel="noopener noreferrer" className="hover:text-[var(--text-primary)]">Sobre a Evolves</a>
          <a href="#contato" className="hover:text-[var(--text-primary)]">Contato</a>
        </nav>
      </footer>
    </div>
  );
}
