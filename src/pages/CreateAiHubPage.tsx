import { ArrowRight, Dumbbell, Salad, Sparkles, Utensils } from 'lucide-react';
import { Link } from 'react-router-dom';

const options = [
  {
    to: '/create/ai/workout',
    title: 'Treino',
    description: 'Monte uma sessão conforme objetivo, nível, foco muscular, tempo e equipamentos.',
    icon: Dumbbell,
    label: 'Criar treino',
  },
  {
    to: '/create/ai/diet',
    title: 'Dieta',
    description: 'Organize refeições e alternativas considerando rotina, preferências e restrições.',
    icon: Salad,
    label: 'Criar dieta',
  },
  {
    to: '/create/ai/combined',
    title: 'Dieta + Treino',
    description: 'Gere os dois planos juntos, alinhando frequência de treino e refeições em dias ativos.',
    icon: Utensils,
    label: 'Criar plano completo',
  },
];

export function CreateAiHubPage() {
  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 pb-8">
      <header className="space-y-2">
        <Link to="/create" className="text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]">← Voltar para criação</Link>
        <div className="flex items-center gap-2 text-emerald-500"><Sparkles className="h-5 w-5" /><span className="text-xs font-bold uppercase tracking-wide">Criação assistida</span></div>
        <h1 className="text-2xl font-extrabold text-[var(--text-primary)] sm:text-3xl">O que você quer criar?</h1>
        <p className="max-w-2xl text-sm text-[var(--text-secondary)]">Escolha um caminho. Você poderá revisar e ajustar o resultado antes de salvar.</p>
      </header>
      <div className="grid gap-3 md:grid-cols-3">
        {options.map(({ to, title, description, icon: Icon, label }) => (
          <Link key={to} to={to} className="efit-surface group flex min-h-64 flex-col rounded-3xl border p-5 transition hover:-translate-y-0.5 hover:border-emerald-500/50">
            <span className="efit-gradient flex h-12 w-12 items-center justify-center rounded-2xl text-zinc-950"><Icon className="h-6 w-6" /></span>
            <h2 className="mt-5 text-lg font-extrabold text-[var(--text-primary)]">{title}</h2>
            <p className="mt-2 flex-1 text-sm leading-relaxed text-[var(--text-secondary)]">{description}</p>
            <span className="mt-5 inline-flex items-center gap-2 text-sm font-bold text-emerald-500">{label}<ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" /></span>
          </Link>
        ))}
      </div>
      <aside className="rounded-2xl border border-sky-500/20 bg-sky-500/5 p-4 text-sm text-[var(--text-secondary)]">
        <strong className="text-[var(--text-primary)]">Como funciona:</strong> no momento, as sugestões são montadas localmente com regras do app e referências nutricionais embutidas. Não há envio dos seus dados a um modelo externo.
      </aside>
    </main>
  );
}
