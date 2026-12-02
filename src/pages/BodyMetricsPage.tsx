import { Camera, Plus, Ruler, Save, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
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
type MeasurementField =
  | 'neck_cm'
  | 'chest_cm'
  | 'waist_cm'
  | 'abdomen_cm'
  | 'hip_cm'
  | 'biceps_right_cm'
  | 'thigh_right_cm'
  | 'calf_right_cm';

interface MeasurementRegion {
  id: MeasurementField;
  label: string;
  field: MeasurementField;
  tab: FormTab;
  point: [number, number];
  hint: string;
}

const MEASUREMENT_REGIONS: MeasurementRegion[] = [
  { id: 'neck_cm', label: 'Pescoço', field: 'neck_cm', tab: 'trunk', point: [100, 82], hint: 'Passe a fita ao redor da base do pescoço, sem apertar.' },
  { id: 'chest_cm', label: 'Peitoral / tórax', field: 'chest_cm', tab: 'trunk', point: [100, 133], hint: 'Meça ao redor do tórax na altura mais ampla, mantendo a fita nivelada.' },
  { id: 'waist_cm', label: 'Cintura', field: 'waist_cm', tab: 'trunk', point: [100, 185], hint: 'Meça a circunferência da cintura no ponto mais estreito do tronco.' },
  { id: 'abdomen_cm', label: 'Abdômen', field: 'abdomen_cm', tab: 'trunk', point: [100, 216], hint: 'Passe a fita na altura do umbigo, sem comprimir a pele.' },
  { id: 'hip_cm', label: 'Quadril', field: 'hip_cm', tab: 'trunk', point: [100, 249], hint: 'Meça a parte mais larga do quadril e dos glúteos.' },
  { id: 'biceps_right_cm', label: 'Braço / bíceps', field: 'biceps_right_cm', tab: 'arms', point: [47, 157], hint: 'Com o braço relaxado, meça a parte mais larga do bíceps. As medidas dos dois lados ficam nas abas de braços.' },
  { id: 'thigh_right_cm', label: 'Coxa', field: 'thigh_right_cm', tab: 'legs', point: [83, 326], hint: 'Meça a parte mais larga da coxa. As medidas de ambos os lados ficam na aba de pernas.' },
  { id: 'calf_right_cm', label: 'Panturrilha', field: 'calf_right_cm', tab: 'legs', point: [84, 404], hint: 'Meça a parte mais larga da panturrilha. As medidas de ambos os lados ficam na aba de pernas.' },
];

type ChartMetricKey =
  | 'weight_kg'
  | 'body_fat_pct'
  | 'abdomen_cm'
  | 'waist_cm'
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
  { key: 'waist_cm', label: 'Cintura', unit: 'cm' },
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
    waist_cm: null,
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
  const { userId, profile } = useAuth();
  const { showToast } = useToast();

  const [metrics, setMetrics] = useState<BodyMetric[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<FormTab>('body');
  const [activeRegion, setActiveRegion] = useState<MeasurementField | null>(null);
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
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      showToast({ type: 'warning', title: 'Formato de imagem não aceito', description: 'Use uma imagem JPEG, PNG ou WebP.' });
      e.target.value = '';
      return;
    }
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

    const hasAnyMeasure = [
      form.weight_kg,
      form.body_fat_pct,
      form.abdomen_cm,
      form.waist_cm,
      form.chest_cm,
      form.shoulders_cm,
      form.hip_cm,
      form.neck_cm,
      form.biceps_right_cm,
      form.biceps_left_cm,
      form.forearm_right_cm,
      form.forearm_left_cm,
      form.thigh_right_cm,
      form.thigh_left_cm,
      form.calf_right_cm,
      form.calf_left_cm,
    ].some((value) => typeof value === 'number');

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
      setActiveRegion(null);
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

  function selectMeasurementRegion(region: MeasurementRegion) {
    setActiveRegion(region.id);
    setActiveTab(region.tab);
    setFormOpen(true);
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
            setActiveRegion(null);
            setFormOpen(true);
          }}
          className="touch-target efit-gradient inline-flex items-center gap-1.5 rounded-xl px-4 text-sm font-bold text-zinc-950 shadow-sm"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Nova
        </button>
      </div>

      <section className="efit-surface rounded-3xl border p-4 sm:p-5">
        <div className="mb-4">
          <h2 className="text-base font-extrabold text-[var(--text-primary)]">Mapa de medidas</h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">Toque em um ponto ou região para ver a referência e registrar a medida.</p>
          {!profile?.sex && <p className="mt-2 rounded-xl bg-sky-500/10 px-3 py-2 text-xs text-[var(--text-secondary)]">Exibindo uma silhueta neutra. Defina seu perfil corporal para personalizar o vetor. <Link to="/profile" className="font-bold text-sky-600 underline dark:text-sky-400">Ir ao Perfil</Link></p>}
        </div>
        <div className="grid items-center gap-4 sm:grid-cols-[minmax(150px,0.75fr)_1.25fr]">
          <div className="mx-auto w-full max-w-[220px]">
            <svg viewBox="0 0 200 460" role="img" aria-label={`Silhueta ${profile?.sex === 'female' ? 'feminina' : profile?.sex === 'male' ? 'masculina' : 'neutra'} com pontos interativos para medidas corporais`} className="mx-auto h-[300px] w-full sm:h-[360px]">
              <g fill="var(--text-muted)" opacity="0.22" stroke="var(--text-secondary)" strokeWidth="2" strokeLinejoin="round">
                <circle cx="100" cy="48" r="25" />
                {profile?.sex === 'female' ? <path d="M89 74 L111 74 L115 97 Q132 102 140 117 L148 151 Q151 162 145 177 L136 207 Q132 221 137 233 Q141 243 150 250 Q156 256 148 263 L126 271 L130 302 L143 438 Q144 449 132 451 L113 451 L99 322 L85 451 L66 451 Q54 449 57 438 L71 302 L74 271 L52 263 Q44 256 50 250 Q59 243 63 233 Q68 221 64 207 L55 177 Q49 162 52 151 L60 117 Q68 102 85 97 Z" /> : <path d="M88 74 L112 74 L116 100 Q142 105 150 124 L138 228 Q135 248 122 260 L126 302 L142 438 Q144 449 132 451 L114 451 L98 323 L84 451 L65 451 Q54 449 58 438 L75 302 L78 260 Q65 248 62 228 L50 124 Q58 105 84 100 Z" />}
                <path d={profile?.sex === 'female' ? 'M59 119 Q41 124 36 150 L21 229 Q19 240 28 242 Q37 244 41 233 L61 166 M141 119 Q159 124 164 150 L179 229 Q181 240 172 242 Q163 244 159 233 L139 166' : 'M53 120 Q39 125 35 149 L20 229 Q18 240 27 242 Q36 244 40 233 L59 164 M147 120 Q161 125 165 149 L180 229 Q182 240 173 242 Q164 244 160 233 L141 164'} />
              </g>
              {[133, 185, 216, 249].map((y) => <line key={y} x1="67" x2="133" y1={y} y2={y} stroke="var(--border-strong)" strokeDasharray="3 4" opacity="0.85" />)}
              {MEASUREMENT_REGIONS.map((region) => {
                const active = activeRegion === region.id;
                return (
                  <g key={region.id} role="button" tabIndex={0} aria-label={`Selecionar medida: ${region.label}`} aria-pressed={active} onClick={() => selectMeasurementRegion(region)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); selectMeasurementRegion(region); } }} className="cursor-pointer outline-none">
                    {active && <circle cx={region.point[0]} cy={region.point[1]} r="13" fill="#10B981" opacity="0.22" />}
                    <circle cx={region.point[0]} cy={region.point[1]} r={active ? 7 : 5.5} fill={active ? '#10B981' : 'var(--bg-surface)'} stroke={active ? '#059669' : '#64748B'} strokeWidth="3" />
                  </g>
                );
              })}
            </svg>
          </div>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              {MEASUREMENT_REGIONS.map((region) => (
                <button key={region.id} type="button" aria-pressed={activeRegion === region.id} onClick={() => selectMeasurementRegion(region)} className={`touch-target rounded-xl border px-3 text-left text-xs font-semibold transition-colors ${activeRegion === region.id ? 'border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'}`}>
                  {region.label}
                </button>
              ))}
            </div>
            {activeRegion ? (() => {
              const region = MEASUREMENT_REGIONS.find((item) => item.id === activeRegion)!;
              const value = form[region.field];
              return (
                <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/5 p-3">
                  <p className="text-xs font-bold text-[var(--text-primary)]">Como medir {region.label.toLowerCase()}</p>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">{region.hint}</p>
                  <label className="mt-3 block text-[11px] font-semibold text-[var(--text-secondary)]" htmlFor={`quick-measure-${region.id}`}>Sua medida (cm)</label>
                  <input id={`quick-measure-${region.id}`} type="number" min="0" step="0.1" inputMode="decimal" value={typeof value === 'number' ? value : ''} onChange={(event) => setForm((prev) => ({ ...prev, [region.field]: parseOptionalNum(event.target.value) }))} className="tabular-nums touch-target mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm font-semibold text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none" />
                  <p className="mt-2 text-[10px] text-[var(--text-muted)]">A medida será registrada no histórico ao salvar o formulário abaixo.</p>
                </div>
              );
            })() : (
              <p className="rounded-2xl bg-[var(--bg-elevated)] p-3 text-xs text-[var(--text-secondary)]">Selecione uma região para destacar o ponto, ver como medir e preencher o valor em centímetros.</p>
            )}
          </div>
        </div>
      </section>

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
                      accept="image/jpeg,image/png,image/webp"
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
              {renderNumberField('Cintura (cm)', 'waist_cm')}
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
                      {m.waist_cm != null ? ` · Cint ${m.waist_cm} cm` : ''}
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
