import { useEffect, useState } from 'react';
import { Flame, X } from 'lucide-react';
import { listenToStreakCelebrations } from '@/services/streakService';

interface Celebration { days: number; message: string }

export function StreakCelebration() {
  const [celebration, setCelebration] = useState<Celebration | null>(null);
  useEffect(() => listenToStreakCelebrations(setCelebration), []);
  useEffect(() => {
    if (!celebration) return;
    const timeout = window.setTimeout(() => setCelebration(null), 5200);
    return () => window.clearTimeout(timeout);
  }, [celebration]);
  if (!celebration) return null;
  return <div className="px-safe pt-safe fixed inset-0 z-[80] flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm" role="presentation" onClick={() => setCelebration(null)}>
    <section role="status" aria-live="polite" className="efit-surface relative w-full max-w-sm animate-in rounded-3xl border p-7 text-center shadow-2xl" onClick={(event) => event.stopPropagation()}>
      <button type="button" aria-label="Fechar celebração" onClick={() => setCelebration(null)} className="touch-target absolute right-3 top-3 rounded-xl text-[var(--text-muted)]"><X className="h-5 w-5" /></button>
      <div className="mx-auto flex h-20 w-20 animate-bounce items-center justify-center rounded-3xl bg-orange-500/15 text-orange-500"><Flame className="h-12 w-12 fill-orange-500/20" /></div>
      <p className="efit-gradient mx-auto mt-4 w-fit rounded-full px-4 py-1 text-xs font-extrabold uppercase text-zinc-950">Ofensiva avançada</p>
      <h2 className="mt-3 text-4xl font-black text-[var(--text-primary)]">+1 dia</h2>
      <p className="mt-1 text-lg font-bold text-orange-500">{celebration.days} {celebration.days === 1 ? 'dia' : 'dias'} seguidos</p>
      <p className="mt-3 text-sm text-[var(--text-secondary)]">{celebration.message}</p>
    </section>
  </div>;
}
