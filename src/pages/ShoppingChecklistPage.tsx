import { ArrowLeft, Check, CheckCircle2, ShoppingBasket } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { EmptyState, ErrorState, ShoppingSkeleton } from '@/components/StateViews';
import { friendlyRequestError } from '@/lib/requestErrors';
import { useAuth } from '@/hooks/useAuth';
import {
  loadShoppingChecklist,
  setShoppingChecklistItemChecked,
} from '@/services/shoppingService';
import type { LocalShoppingChecklist, ShoppingChecklistItem } from '@/services/localStore';

export function ShoppingChecklistPage() {
  const { userId } = useAuth();
  const [checklist, setChecklist] = useState<LocalShoppingChecklist>({ period_days: 7, items: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingItemId, setSavingItemId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setError(null);
    try {
      setChecklist(await loadShoppingChecklist(userId));
    } catch (cause) {
      setError(friendlyRequestError(cause, 'Não foi possível carregar sua lista de compras.', 'shopping-list.load'));
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => { void load(); }, [load]);

  async function toggleItem(item: ShoppingChecklistItem) {
    if (!userId || savingItemId) return;
    const checked = !item.checked;
    setSavingItemId(item.id);
    setError(null);
    setChecklist((current) => ({
      ...current,
      items: current.items.map((entry) => entry.id === item.id ? { ...entry, checked } : entry),
    }));
    try {
      await setShoppingChecklistItemChecked(userId, item.id, checked);
    } catch (cause) {
      setChecklist((current) => ({
        ...current,
        items: current.items.map((entry) => entry.id === item.id ? { ...entry, checked: item.checked } : entry),
      }));
      setError(friendlyRequestError(cause, 'Não foi possível atualizar este item. Tente novamente.', 'shopping-list.update'));
    } finally {
      setSavingItemId(null);
    }
  }

  const checkedCount = checklist.items.filter((item) => item.checked).length;
  const progress = checklist.items.length > 0 ? Math.round((checkedCount / checklist.items.length) * 100) : 0;
  const pluralizePackage = (unit: string, count: number) => {
    if (count === 1) return unit;
    if (unit.endsWith('ão')) return `${unit.slice(0, -2)}ões`;
    if (unit.endsWith('a')) return `${unit}s`;
    return `${unit}s`;
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5 pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
      <header className="flex items-center gap-3">
        <Link to="/diet" aria-label="Voltar à dieta e lista de compras" className="touch-target inline-flex shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        </Link>
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-wide text-emerald-600">No mercado</p>
          <h1 className="text-xl font-extrabold text-[var(--text-primary)] sm:text-2xl">Checklist de compras</h1>
        </div>
      </header>

      {loading ? <ShoppingSkeleton /> : error && checklist.items.length === 0 ? <ErrorState message={error} onRetry={() => void load()} /> : checklist.items.length === 0 ? (
        <EmptyState
          icon={<ShoppingBasket className="h-6 w-6" aria-hidden="true" />}
          title="Sua lista está vazia"
          description="Gere o checklist a partir da sua dieta na Lista de Compras."
          action={<Link to="/diet" className="touch-target efit-gradient inline-flex items-center justify-center rounded-xl px-4 text-sm font-bold text-zinc-950">Abrir Dieta</Link>}
        />
      ) : (
        <>
          <section className="efit-surface rounded-2xl border p-4 sm:p-5" aria-label="Progresso das compras">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-extrabold text-[var(--text-primary)]">Período de {checklist.period_days} dias</p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">{checkedCount} de {checklist.items.length} itens no carrinho</p>
              </div>
              <span className="text-lg font-extrabold tabular-nums text-emerald-600">{progress}%</span>
            </div>
            <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-[var(--bg-elevated)]">
              <div className="efit-gradient h-full rounded-full transition-[width]" style={{ width: `${progress}%` }} />
            </div>
          </section>

          {error && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-600">{error}</p>}

          <section className="space-y-2" aria-label="Itens para comprar">
            {checklist.items.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={item.checked}
                disabled={savingItemId !== null}
                onClick={() => void toggleItem(item)}
                className={`touch-target flex min-h-[4.5rem] w-full items-center gap-3 rounded-2xl border p-3 text-left transition-colors sm:p-4 ${item.checked ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'} disabled:opacity-60`}
              >
                <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${item.checked ? 'efit-gradient border-transparent text-zinc-950' : 'border-[var(--border-strong)] text-transparent'}`}>
                  <Check className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`block break-words text-sm font-bold ${item.checked ? 'text-[var(--text-muted)] line-through' : 'text-[var(--text-primary)]'}`}>{item.name}{item.raw_conversion_factor != null ? ' · cru estimado' : ''}</span>
                  {item.diet_quantity != null && item.raw_conversion_factor != null && (
                    <span className="mt-1 block text-xs leading-relaxed text-[var(--text-muted)]">
                      Dieta: {item.diet_quantity.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} {item.diet_unit ?? 'g'} × fator {item.raw_conversion_factor.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} = ~{(item.diet_quantity * item.raw_conversion_factor).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} {item.diet_unit ?? 'g'} cru · {item.conversion_note}
                    </span>
                  )}
                  {item.package_count != null && item.units_per_package != null ? (
                    <>
                      <span className="mt-0.5 block text-sm font-extrabold text-emerald-700 dark:text-emerald-300">{item.package_count} {pluralizePackage(item.purchase_unit, item.package_count)}</span>
                      <span className="mt-0.5 block text-xs text-[var(--text-secondary)]">{item.units_per_package} {item.unit_label ?? 'unidades'}/embalagem · total {item.package_count * item.units_per_package} {item.unit_label ?? 'unidades'}</span>
                    </>
                  ) : (
                    <span className="mt-0.5 block text-xs text-[var(--text-secondary)]">{item.purchase_quantity.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} {item.purchase_unit}</span>
                  )}
                </span>
                {item.checked && <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" aria-label="Item pego" />}
              </button>
            ))}
          </section>

          {checkedCount === checklist.items.length && (
            <p role="status" className="rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-4 text-center text-sm font-semibold text-emerald-700 dark:text-emerald-300">Tudo no carrinho. Boa compra!</p>
          )}
        </>
      )}
    </div>
  );
}
