import { Copy, Trash2 } from 'lucide-react';
import { useId } from 'react';
import { InfoTooltip } from '@/components/InfoTooltip';
import type { SetType } from '@/types';

export const SET_TYPE_OPTIONS: Array<{
  value: SetType;
  label: string;
  badgeClass: string;
}> = [
  {
    value: 'warmup',
    label: 'Warm Up',
    badgeClass: 'bg-sky-500/15 text-sky-500 border-sky-500/30',
  },
  {
    value: 'feeder',
    label: 'Feeder',
    badgeClass: 'bg-amber-500/15 text-amber-500 border-amber-500/30',
  },
  {
    value: 'work',
    label: 'Work Set',
    badgeClass: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30',
  },
  {
    value: 'top',
    label: 'Top Set',
    badgeClass: 'bg-lime-500/15 text-lime-500 border-lime-500/30',
  },
];

export interface EditableSetValue {
  localId: string;
  set_type: SetType;
  target_reps: number;
  target_reps_min: number | null;
  target_reps_max: number | null;
  target_weight_kg: number;
  rest_seconds: number;
  rpe_target: number | null;
  rir_target: number | null;
  tempo_under_tension: string;
  notes: string;
}

interface ExerciseSetRowReadonlyProps {
  mode: 'view';
  index: number;
  set: {
    set_type: SetType;
    target_reps: number;
    target_reps_min?: number | null;
    target_reps_max?: number | null;
    target_weight_kg: number;
    rest_seconds: number;
    rpe_target?: number | null;
    rir_target?: number | null;
    tempo_under_tension?: string | null;
    notes?: string | null;
  };
  isDurationReps?: boolean;
}

interface ExerciseSetRowEditProps {
  mode: 'edit';
  index: number;
  set: EditableSetValue;
  canDelete: boolean;
  onChange: (updated: EditableSetValue) => void;
  onCopy: () => void;
  onRemove: () => void;
}

type ExerciseSetRowProps = ExerciseSetRowReadonlyProps | ExerciseSetRowEditProps;

export function ExerciseSetRow(props: ExerciseSetRowProps) {
  const inputId = useId();
  const typeInfo =
    SET_TYPE_OPTIONS.find((opt) => opt.value === props.set.set_type) ??
    SET_TYPE_OPTIONS[2];

  if (props.mode === 'view') {
    const { set, index, isDurationReps } = props;
    return (
      <div className="tabular-nums flex flex-col gap-1.5 rounded-xl bg-[var(--bg-elevated)] px-3.5 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-bold text-[var(--text-muted)]">#{index + 1}</span>
          <span
            className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${typeInfo.badgeClass}`}
          >
            {typeInfo.label}
          </span>
          {set.notes && (
            <span className="text-[var(--text-muted)]">· {set.notes}</span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 font-semibold text-[var(--text-primary)]">
          <span>
            {set.target_reps_min != null && set.target_reps_max != null
              ? `${set.target_reps_min}–${set.target_reps_max}`
              : set.target_reps} {isDurationReps ? 'seg' : 'reps'}
          </span>
          <span className="text-[var(--text-secondary)]">
            {set.target_weight_kg} kg
          </span>
          <span className="text-[var(--text-muted)]">{set.rest_seconds} s</span>
          {set.rpe_target != null && (
            <span className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5 text-[11px] text-emerald-500">
              RPE {set.rpe_target}
            </span>
          )}
          {set.rir_target != null && (
            <span className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5 text-[11px] text-sky-500">
              RIR {set.rir_target}
            </span>
          )}
          {set.tempo_under_tension && (
            <span className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5 text-[11px] text-[var(--text-secondary)]">
              TUT {set.tempo_under_tension}
            </span>
          )}
        </div>
      </div>
    );
  }

  const { set, index, canDelete, onChange, onCopy, onRemove } = props;

  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="tabular-nums text-xs font-extrabold text-[var(--text-muted)]">
            Série {index + 1}
          </span>
          <select
            aria-label={`Tipo da série ${index + 1}`}
            value={set.set_type}
            onChange={(e) =>
              onChange({ ...set, set_type: e.target.value as SetType })
            }
            className="h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-semibold text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
          >
            {SET_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onCopy}
            title="Copiar série"
            aria-label={`Copiar série ${index + 1}`}
            className="touch-target inline-flex items-center gap-1 rounded-lg px-2 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-emerald-500"
          >
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Copiar</span>
          </button>
          <button
            type="button"
            disabled={!canDelete}
            onClick={onRemove}
            title="Remover série"
            aria-label={`Remover série ${index + 1}`}
            className="touch-target flex items-center justify-center rounded-lg px-2 text-[var(--text-muted)] hover:bg-red-500/10 hover:text-red-500 disabled:opacity-35"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Campos numéricos principais (tabular-nums) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-[var(--text-muted)]">Meta de repetições</span>
        <button
          type="button"
          aria-pressed={set.target_reps_min != null && set.target_reps_max != null}
          onClick={() => onChange(set.target_reps_min != null && set.target_reps_max != null
            ? { ...set, target_reps_min: null, target_reps_max: null }
            : { ...set, target_reps_min: set.target_reps || 1, target_reps_max: Math.max(1, set.target_reps || 1) + 2 })}
          className={`touch-target rounded-full border px-3 text-xs font-bold ${set.target_reps_min != null && set.target_reps_max != null ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'}`}
        >
          {set.target_reps_min != null && set.target_reps_max != null ? 'Faixa ativada' : 'Usar faixa'}
        </button>
      </div>
      {set.target_reps_min != null && set.target_reps_max != null ? (
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">Mínimo (reps)</label>
            <input type="number" min={1} value={set.target_reps_min} onChange={(e) => {
              const min = Number(e.target.value) || 0;
              onChange({ ...set, target_reps_min: min, target_reps: min });
            }} className="tabular-nums h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm font-semibold text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none" />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">Máximo (reps)</label>
            <input type="number" min={1} value={set.target_reps_max} onChange={(e) => onChange({ ...set, target_reps_max: Number(e.target.value) || 0 })} className="tabular-nums h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm font-semibold text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none" />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">Carga (kg)</label>
            <input type="number" min={0} step="0.5" value={set.target_weight_kg} onChange={(e) => onChange({ ...set, target_weight_kg: Math.max(0, Number(e.target.value) || 0) })} className="tabular-nums h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm font-semibold text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none" />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">Descanso (s)</label>
            <input type="number" min={0} step={5} value={set.rest_seconds} onChange={(e) => onChange({ ...set, rest_seconds: Math.max(0, Number(e.target.value) || 0) })} className="tabular-nums h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm font-semibold text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none" />
          </div>
        </div>
      ) : (
      <div className="grid grid-cols-3 gap-2">
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
            Reps alvo
          </label>
          <input
            type="number"
            min={0}
            value={set.target_reps}
            onChange={(e) =>
              onChange({
                ...set,
                target_reps: Math.max(0, Number(e.target.value) || 0),
              })
            }
            className="tabular-nums h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm font-semibold text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
            Carga (kg)
          </label>
          <input
            type="number"
            min={0}
            step="0.5"
            value={set.target_weight_kg}
            onChange={(e) =>
              onChange({
                ...set,
                target_weight_kg: Math.max(0, Number(e.target.value) || 0),
              })
            }
            className="tabular-nums h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm font-semibold text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
            Descanso (s)
          </label>
          <input
            type="number"
            min={0}
            step={5}
            value={set.rest_seconds}
            onChange={(e) =>
              onChange({
                ...set,
                rest_seconds: Math.max(0, Number(e.target.value) || 0),
              })
            }
            className="tabular-nums h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm font-semibold text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
          />
        </div>
      </div>
      )}

      {/* Campos de progressão: RPE, RIR, Tempo sob tensão e observação */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div>
          <div className="mb-1 flex items-center gap-1">
            <label htmlFor={`${inputId}-rpe`} className="text-[11px] font-medium text-[var(--text-muted)]">RPE (1–10)</label>
            <InfoTooltip label="RPE" description="Escala de esforço percebido de 1 a 10. RPE 10 representa esforço máximo; RPE 8 costuma indicar que ainda caberiam cerca de duas repetições." />
          </div>
          <input
            id={`${inputId}-rpe`}
            type="number"
            min={1}
            max={10}
            step="0.5"
            placeholder="Ex: 8"
            value={set.rpe_target ?? ''}
            onChange={(e) =>
              onChange({
                ...set,
                rpe_target: e.target.value === '' ? null : Number(e.target.value),
              })
            }
            className="tabular-nums h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
          />
        </div>
        <div>
          <div className="mb-1 flex items-center gap-1">
            <label htmlFor={`${inputId}-rir`} className="text-[11px] font-medium text-[var(--text-muted)]">RIR</label>
            <InfoTooltip label="RIR" description="Repetições em reserva: quantas repetições você estima que ainda conseguiria fazer ao terminar a série. RIR 0 significa que não sobrariam repetições." />
          </div>
          <input
            id={`${inputId}-rir`}
            type="number"
            min={0}
            max={10}
            step="0.5"
            placeholder="Ex: 2"
            value={set.rir_target ?? ''}
            onChange={(e) =>
              onChange({
                ...set,
                rir_target: e.target.value === '' ? null : Number(e.target.value),
              })
            }
            className="tabular-nums h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
          />
        </div>
        <div>
          <div className="mb-1 flex items-center gap-1">
            <label htmlFor={`${inputId}-tut`} className="text-[11px] font-medium text-[var(--text-muted)]">Tempo sob tensão</label>
            <InfoTooltip label="Tempo sob tensão" description="Quatro tempos em segundos: descida, pausa na posição alongada, subida e pausa contraída. Exemplo 3-1-1-0: desça em 3 s, pause 1 s, suba em 1 s e não pause no final." />
          </div>
          <input
            id={`${inputId}-tut`}
            type="text"
            placeholder="Ex: 3-1-1-0"
            value={set.tempo_under_tension}
            onChange={(e) =>
              onChange({ ...set, tempo_under_tension: e.target.value })
            }
            className="tabular-nums h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
            Observação
          </label>
          <input
            type="text"
            placeholder="Opcional"
            value={set.notes}
            onChange={(e) => onChange({ ...set, notes: e.target.value })}
            className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
          />
        </div>
      </div>
    </div>
  );
}
