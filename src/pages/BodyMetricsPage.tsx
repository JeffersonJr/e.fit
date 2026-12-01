import { Camera, Plus, Ruler, Save, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { LineTrendChart, type ChartPoint } from '@/components/MiniCharts';
import { MetricCard } from '@/components/StatCards';
import { EmptyState, ErrorState, LoadingState } from '@/components/StateViews';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import {
  createBodyMetric,
  deleteBodyMetric,
  listBodyMetrics,
  type CreateBodyMetricInput,
} from '@/services/bodyMetricsService';
import type { BodyMetric } from '@/types';

type FormTab = 'body' | 'trunk' | 'arms' | 'legs';

type ChartMetricKey =
  | 'weight_kg'
  | 'body_fat_pct'
  | 'abdomen_cm'
  | 'chest_cm'
  | 'biceps_right_cm'
  | 'thigh_right_cm';

const CHART_METRIC_OPTIONS: Array<{
  key: ChartMetricKey;
  label: string;
  unit: string;
}> = [
  { key: 'weight_kg', label: 'Peso', unit: 'kg' },
  { key: 'body_fat_pct', label: 'Gordura corporal', unit: '%' },
  { key: 'abdomen_cm', label: 'Abdômen', unit: 'cm' },
  { key: 'chest_cm', label: 'Peito', unit: 'cm' },
  { key: 'biceps_right_cm', label: 'Bíceps Dir.', unit: 'cm' },
  { key: 'thigh_right_cm', label: 'Coxa Dir.', unit: 'cm' },
];

function createEmptyForm(): CreateBodyMetricInput {
  return {
    date: new Date().toISOString().slice(0, 10),
    weight_kg: null,
    body_fat_pct: null,
    abdomen_cm: null,
    chest_cm: null,
    shoulders_cm: null,
    hip_cm: null,
    neck_cm: null,
    biceps_right_cm: null,
    biceps_left_cm: null,
    forearm_right_cm: null,
    forearm_left_cm: null,
    thigh_right_cm: null,
    thigh_left_cm: null,
    calf_right_cm: null,
    calf_left_cm: null,
    notes: null,
    photo_url: null,
  };
}

function parseOptionalNum(raw: string): number | null {
  if (!raw.trim()) return null;
  const val = Number(raw);
  return Number.isFinite(val) && val >= 0 ? val : null;
}

export function BodyMetricsPage() {
  const { userId } = useAuth();
  const { showToast } = useToast();

  const [metrics, setMetrics] = useState<BodyMetric[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<FormTab>('body');
  const [form, setForm] = useState<CreateBodyMetricInput>(createEmptyForm);
  const [saving, setSaving] = useState(false);

  const [chartKey, setChartKey] = useState<ChartMetricKey>('weight_kg');
  const [pendingDelete, setPendingDelete] = useState<BodyMetric | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadMetrics = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await listBodyMetrics(userId);
      setMetrics(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao carregar métricas.'
      );
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void loadMetrics();
  }, [loadMetrics]);

  const latest = metrics[0] ?? null;
  const oldest = metrics.length > 1 ? metrics[metrics.length - 1] : null;

  function calcDelta(field: keyof BodyMetric): number | null {
    if (!latest || !oldest) return null;
    const vLatest = latest[field];
    const vOldest = oldest[field];
    if (typeof vLatest !== 'number' || typeof vOldest !== 'number') return null;
    return vLatest - vOldest;
  }

  const chartMeta =
    CHART_METRIC_OPTIONS.find((o) => o.key === chartKey) ??
    CHART_METRIC_OPTIONS[0];

  const chartData = useMemo<ChartPoint[]>(() => {
    return [...metrics]
      .reverse()
      .filter((m) => typeof m[chartKey] === 'number')
      .map((m) => ({
        label: new Intl.DateTimeFormat('pt-BR', {
          day: '2-digit',
          month: '2-digit',
        }).format(new Date(`${m.date}T12:00:00`)),
        value: Number(m[chartKey]),
      }));
  }, [chartKey, metrics]);

  function handlePhotoUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      showToast({
        type: 'warning',
        title: 'Imagem muito grande',
        description: 'Escolha uma foto de até 2 MB.',
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setForm((prev) => ({ ...prev, photo_url: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!userId || saving) return;

    const hasAnyMeasure =
      form.weight_kg !== null ||
      form.body_fat_pct !== null ||
      form.abdomen_cm !== null ||
      form.chest_cm !== null ||
      form.biceps_right_cm !== null ||
      form.thigh_right_cm !== null;

    if (!hasAnyMeasure) {
      showToast({
        type: 'error',
        title: 'Informe ao menos uma medida',
        description: 'Preencha peso, gordura ou uma circunferência.',
      });
      return;
    }

    setSaving(true);
    try {
      const created = await createBodyMetric(userId, form);
      setMetrics((prev) =>
        [created, ...prev].sort((a, b) => b.date.localeCompare(a.date))
      );
      setForm(createEmptyForm());
      setFormOpen(false);
      showToast({ type: 'success', title: 'Medição registrada!' });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Erro ao salvar medição',
        description: err instanceof Error ? err.message : 'Tente novamente.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!userId || !pendingDelete || deleting) return;
    setDeleting(true);
    try {
      await deleteBodyMetric(userId, pendingDelete.id);
      setMetrics((prev) => prev.filter((m) => m.id !== pendingDelete.id));
      setPendingDelete(null);
      showToast({ type: 'success', title: 'Medição excluída.' });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Erro ao excluir medição',
        description: err instanceof Error ? err.message : 'Tente novamente.',
      });
    } finally {
      setDeleting(false);
    }
  }

  function renderNumberField(
    label: string,
    field: keyof CreateBodyMetricInput,
    step = '0.1'
  ) {
    const val = form[field];
    return (
      <div>
        <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
          {label}
        </label>
        <input
          type="number"
          min={0}
          step={step}
          value={typeof val === 'number' ? val : ''}
          onChange={(e) =>
            setForm((prev) => ({
              ...prev,
              [field]: parseOptionalNum(e.target.value),
            }))
          }
          className="tabular-nums touch-target w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm font-semibold text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
        />
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--text-primary)]">
            Métricas Corporais
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Acompanhe peso, percentual de gordura e medidas com gráficos.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setActiveTab('body');
            setFormOpen(true);
          }}
          className="touch-target efit-gradient inline-flex items-center gap-1.5 rounded-xl px-4 text-sm font-bold text-zinc-950 shadow-sm"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Nova
        </button>
      </div>

      {/* Formulário de medição */}
      {formOpen && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="efit-surface space-y-4 rounded-3xl border p-5 shadow-lg"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold text-[var(--text-primary)]">
              Registrar Medição
            </h2>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              aria-label="Fechar formulário"
              className="touch-target flex items-center justify-center rounded-xl text-[var(--text-muted)]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            {(
              [
                { id: 'body', label: 'Corpo' },
                { id: 'trunk', label: 'Tronco' },
                { id: 'arms', label: 'Braços' },
                { id: 'legs', label: 'Pernas' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`touch-target rounded-xl text-xs font-bold ${
                  activeTab === tab.id
                    ? 'efit-gradient text-zinc-950'
                    : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {activeTab === 'body' && (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                    Data
                  </label>
                  <input
                    type="date"
                    required
                    value={form.date}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, date: e.target.value }))
                    }
                    className="tabular-nums touch-target w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm"
                  />
                </div>
                {renderNumberField('Peso (kg)', 'weight_kg')}
                {renderNumberField('Gordura corporal (%)', 'body_fat_pct')}
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  Foto de progresso (opcional)
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="touch-target inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 text-xs font-bold text-[var(--text-primary)]">
                    <Camera className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                    Escolher foto
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                  </label>
                  {form.photo_url && (
                    <div className="flex items-center gap-2">
                      <img
                        src={form.photo_url}
                        alt="Prévia de progresso"
                        className="h-11 w-11 rounded-xl object-cover"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({ ...prev, photo_url: null }))
                        }
                        className="text-xs font-semibold text-red-500 hover:underline"
                      >
                        Remover
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  Observações
                </label>
                <textarea
                  rows={2}
                  value={form.notes ?? ''}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      notes: e.target.value || null,
                    }))
                  }
                  placeholder="Ex: medição em jejum pela manhã"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-sm"
                />
              </div>
            </div>
          )}

          {activeTab === 'trunk' && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {renderNumberField('Abdômen (cm)', 'abdomen_cm')}
              {renderNumberField('Peito (cm)', 'chest_cm')}
              {renderNumberField('Ombros (cm)', 'shoulders_cm')}
              {renderNumberField('Quadril (cm)', 'hip_cm')}
              {renderNumberField('Pescoço (cm)', 'neck_cm')}
            </div>
          )}

          {activeTab === 'arms' && (
            <div className="grid grid-cols-2 gap-3">
              {renderNumberField('Bíceps Direito (cm)', 'biceps_right_cm')}
              {renderNumberField('Bíceps Esquerdo (cm)', 'biceps_left_cm')}
              {renderNumberField('Antebraço Direito (cm)', 'forearm_right_cm')}
              {renderNumberField('Antebraço Esquerdo (cm)', 'forearm_left_cm')}
            </div>
          )}

          {activeTab === 'legs' && (
            <div className="grid grid-cols-2 gap-3">
              {renderNumberField('Coxa Direita (cm)', 'thigh_right_cm')}
              {renderNumberField('Coxa Esquerda (cm)', 'thigh_left_cm')}
              {renderNumberField('Panturrilha Direita (cm)', 'calf_right_cm')}
              {renderNumberField('Panturrilha Esquerda (cm)', 'calf_left_cm')}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="touch-target rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 text-xs font-bold"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="touch-target efit-gradient inline-flex items-center gap-1.5 rounded-xl px-5 text-xs font-bold text-zinc-950 disabled:opacity-50"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              {saving ? 'Salvando...' : 'Salvar Medição'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <LoadingState message="Carregando métricas corporais..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadMetrics()} />
      ) : metrics.length === 0 ? (
        <EmptyState
          icon={<Ruler className="h-6 w-6" />}
          title="Nenhuma medição registrada"
          description="Registre peso, percentual de gordura e circunferências para acompanhar sua evolução."
          action={
            <button
              type="button"
              onClick={() => {
                setActiveTab('body');
                setFormOpen(true);
              }}
              className="touch-target efit-gradient inline-flex items-center gap-2 rounded-xl px-5 text-sm font-bold text-zinc-950"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Primeira Medição
            </button>
          }
        />
      ) : (
        <>
          {/* Cards de variação desde a primeira medição */}
          {latest && (
            <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <MetricCard
                label="Peso atual"
                value={latest.weight_kg}
                unit="kg"
                delta={calcDelta('weight_kg')}
              />
              <MetricCard
                label="Gordura corporal"
                value={latest.body_fat_pct}
                unit="%"
                delta={calcDelta('body_fat_pct')}
              />
              <MetricCard
                label="Abdômen"
                value={latest.abdomen_cm}
                unit="cm"
                delta={calcDelta('abdomen_cm')}
              />
              <MetricCard
                label="Bíceps Dir."
                value={latest.biceps_right_cm}
                unit="cm"
                delta={calcDelta('biceps_right_cm')}
              />
            </section>
          )}

          {/* Gráfico de evolução da métrica */}
          <section className="efit-surface space-y-3 rounded-3xl border p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold text-[var(--text-primary)]">
                Gráfico de {chartMeta.label}
              </h2>
              <select
                aria-label="Selecionar métrica do gráfico"
                value={chartKey}
                onChange={(e) => setChartKey(e.target.value as ChartMetricKey)}
                className="h-9 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs font-bold"
              >
                {CHART_METRIC_OPTIONS.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.label} ({opt.unit})
                  </option>
                ))}
              </select>
            </div>

            <LineTrendChart data={chartData} unit={chartMeta.unit} />
          </section>

          {/* Histórico de medições */}
          <section className="space-y-3">
            <h2 className="text-base font-extrabold text-[var(--text-primary)]">
              Registros ({metrics.length})
            </h2>
            {metrics.map((m) => (
              <article
                key={m.id}
                className="efit-surface flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4"
              >
                <div className="flex items-center gap-3">
                  {m.photo_url && (
                    <img
                      src={m.photo_url}
                      alt={`Registro de ${m.date}`}
                      className="h-12 w-12 rounded-xl object-cover"
                    />
                  )}
                  <div>
                    <p className="tabular-nums text-sm font-bold text-[var(--text-primary)]">
                      {new Intl.DateTimeFormat('pt-BR').format(
                        new Date(`${m.date}T12:00:00`)
                      )}
                    </p>
                    <p className="tabular-nums mt-0.5 text-xs text-[var(--text-secondary)]">
                      {m.weight_kg != null ? `${m.weight_kg} kg` : '—'}
                      {m.body_fat_pct != null ? ` · ${m.body_fat_pct}% BF` : ''}
                      {m.abdomen_cm != null ? ` · Abd ${m.abdomen_cm} cm` : ''}
                    </p>
                    {m.notes && (
                      <p className="mt-1 text-xs text-[var(--text-muted)]">
                        {m.notes}
                      </p>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setPendingDelete(m)}
                  aria-label={`Excluir medição de ${m.date}`}
                  className="touch-target flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-red-500/10 hover:text-red-500"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </article>
            ))}
          </section>
        </>
      )}

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Excluir medição?"
        description="Esta medição corporal será removida permanentemente."
        loading={deleting}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
