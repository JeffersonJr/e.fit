import { AlertTriangle, CalendarDays, Plus, Save, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ErrorState, LoadingState } from '@/components/StateViews';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import { friendlyRequestError } from '@/lib/requestErrors';
import { createId } from '@/services/localStore';
import {
  getTodayWeekdayIndex,
  getWeeklyRoutine,
  saveWeeklyRoutine,
  WEEKDAY_NAMES,
  type RoutineEntryInput,
} from '@/services/routineService';
import { listWorkouts } from '@/services/workoutService';
import type { RoutineType, Workout } from '@/types';

interface EditableRoutineSlot {
  localId: string;
  weekday: number;
  routine_type: RoutineType;
  workout_id: string | null;
  label: string;
}

const ROUTINE_TYPE_OPTIONS: Array<{ value: RoutineType; label: string }> = [
  { value: 'rest', label: 'Descanso' },
  { value: 'workout', label: 'Treino' },
  { value: 'cardio', label: 'Cardio' },
  { value: 'mobility', label: 'Mobilidade' },
  { value: 'assessment', label: 'Avaliação' },
];

export function WeeklyRoutinePage() {
  const { userId } = useAuth();
  const { showToast } = useToast();

  const [slotsByDay, setSlotsByDay] = useState<Record<number, EditableRoutineSlot[]>>({});
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const todayWeekday = getTodayWeekdayIndex();

  const loadData = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setError(null);
    try {
      const [routineData, workoutData] = await Promise.all([
        getWeeklyRoutine(userId),
        listWorkouts(userId),
      ]);
      setWorkouts(workoutData);

      const grouped: Record<number, EditableRoutineSlot[]> = {};
      for (let d = 0; d < 7; d += 1) {
        const dayEntries = routineData.filter((r) => r.weekday === d);
        grouped[d] =
          dayEntries.length > 0
            ? dayEntries.map((r) => ({
                localId: r.id || createId(),
                weekday: d,
                routine_type: r.routine_type,
                workout_id: r.workout_id,
                label: r.label ?? '',
              }))
            : [
                {
                  localId: createId(),
                  weekday: d,
                  routine_type: 'rest',
                  workout_id: null,
                  label: '',
                },
              ];
      }
      setSlotsByDay(grouped);
    } catch (err) {
      setError(
        friendlyRequestError(err, 'Não foi possível carregar sua rotina semanal.', 'weekly-routine.load')
      );
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Alerta caso dois dias consecutivos tenham treinos para o mesmo grupo muscular
  const consecutiveMuscleWarning = useMemo(() => {
    for (let d = 0; d < 6; d += 1) {
      const todayMuscles = new Set<string>();
      const nextMuscles = new Set<string>();

      (slotsByDay[d] ?? []).forEach((s) => {
        if (s.routine_type === 'workout' && s.workout_id) {
          const w = workouts.find((wk) => wk.id === s.workout_id);
          w?.tags.forEach((t) => todayMuscles.add(t));
        }
      });

      (slotsByDay[d + 1] ?? []).forEach((s) => {
        if (s.routine_type === 'workout' && s.workout_id) {
          const w = workouts.find((wk) => wk.id === s.workout_id);
          w?.tags.forEach((t) => nextMuscles.add(t));
        }
      });

      const overlap = Array.from(todayMuscles).filter((m) => nextMuscles.has(m));
      if (overlap.length > 0) {
        return `Atenção: ${WEEKDAY_NAMES[d]} e ${WEEKDAY_NAMES[d + 1]} treinam ${overlap.join(', ')} em dias seguidos.`;
      }
    }
    return null;
  }, [slotsByDay, workouts]);

  function addSessionSlot(day: number) {
    setSlotsByDay((prev) => ({
      ...prev,
      [day]: [
        ...(prev[day] ?? []),
        {
          localId: createId(),
          weekday: day,
          routine_type: workouts.length > 0 ? 'workout' : 'cardio',
          workout_id: workouts[0]?.id ?? null,
          label: '',
        },
      ],
    }));
  }

  function updateSlot(
    day: number,
    localId: string,
    patch: Partial<EditableRoutineSlot>
  ) {
    setSlotsByDay((prev) => ({
      ...prev,
      [day]: (prev[day] ?? []).map((slot) =>
        slot.localId === localId ? { ...slot, ...patch } : slot
      ),
    }));
  }

  function removeSlot(day: number, localId: string) {
    setSlotsByDay((prev) => {
      const current = prev[day] ?? [];
      if (current.length <= 1) {
        return {
          ...prev,
          [day]: [
            {
              localId: createId(),
              weekday: day,
              routine_type: 'rest',
              workout_id: null,
              label: '',
            },
          ],
        };
      }
      return {
        ...prev,
        [day]: current.filter((s) => s.localId !== localId),
      };
    });
  }

  async function handleSave() {
    if (!userId || saving) return;
    setSaving(true);
    try {
      const payload: RoutineEntryInput[] = [];
      for (let d = 0; d < 7; d += 1) {
        const list = slotsByDay[d] ?? [];
        list.forEach((slot, idx) => {
          payload.push({
            weekday: d,
            routine_type: slot.routine_type,
            workout_id: slot.routine_type === 'workout' ? slot.workout_id : null,
            label: slot.label.trim() || null,
            order_index: idx,
          });
        });
      }
      await saveWeeklyRoutine(userId, payload);
      showToast({
        type: 'success',
        title: 'Rotina semanal salva!',
        description: 'Seu planejamento foi atualizado no dashboard.',
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Erro ao salvar rotina',
        description: err instanceof Error ? err.message : 'Tente novamente.',
      });
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingState message="Carregando rotina semanal..." />;
  if (error) return <ErrorState message={error} onRetry={() => void loadData()} />;

  return (
    <div className="space-y-5 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--text-primary)]">
            Rotina Semanal
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Defina qual treino, cardio ou descanso fazer em cada dia.
          </p>
        </div>

        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="touch-target efit-gradient inline-flex items-center gap-2 rounded-xl px-5 text-sm font-bold text-zinc-950 shadow-sm disabled:opacity-50"
        >
          <Save className="h-4 w-4" aria-hidden="true" />
          {saving ? 'Salvando...' : 'Salvar Rotina'}
        </button>
      </div>

      {consecutiveMuscleWarning && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-600 dark:text-amber-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>{consecutiveMuscleWarning}</p>
        </div>
      )}

      <div className="space-y-3">
        {WEEKDAY_NAMES.map((dayName, dayIdx) => {
          const isToday = dayIdx === todayWeekday;
          const slots = slotsByDay[dayIdx] ?? [];

          return (
            <section
              key={dayName}
              className={`efit-surface rounded-2xl border p-4 ${
                isToday ? 'border-emerald-500/50 ring-1 ring-emerald-500/20' : ''
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-subtle)]">
                <div className="flex items-center gap-2">
                  <CalendarDays
                    className={`h-4 w-4 ${
                      isToday ? 'text-emerald-500' : 'text-[var(--text-muted)]'
                    }`}
                    aria-hidden="true"
                  />
                  <h2 className="text-sm font-extrabold text-[var(--text-primary)]">
                    {dayName}
                  </h2>
                  {isToday && (
                    <span className="efit-gradient rounded-full px-2.5 py-0.5 text-[10px] font-extrabold text-zinc-950 uppercase">
                      Hoje
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => addSessionSlot(dayIdx)}
                  className="touch-target inline-flex items-center gap-1 rounded-xl px-2.5 text-xs font-bold text-emerald-500 hover:bg-emerald-500/10"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Adicionar sessão
                </button>
              </div>

              <div className="mt-3 space-y-2.5">
                {slots.map((slot) => (
                  <div
                    key={slot.localId}
                    className="grid gap-2 rounded-xl bg-[var(--bg-elevated)] p-2.5 sm:grid-cols-[150px_1fr_auto]"
                  >
                    <select
                      aria-label={`Tipo de atividade de ${dayName}`}
                      value={slot.routine_type}
                      onChange={(e) => {
                        const nextType = e.target.value as RoutineType;
                        updateSlot(dayIdx, slot.localId, {
                          routine_type: nextType,
                          workout_id:
                            nextType === 'workout'
                              ? slot.workout_id ?? workouts[0]?.id ?? null
                              : null,
                        });
                      }}
                      className="h-11 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-bold text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
                    >
                      {ROUTINE_TYPE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>

                    {slot.routine_type === 'workout' ? (
                      <select
                        aria-label={`Treino de ${dayName}`}
                        value={slot.workout_id ?? ''}
                        onChange={(e) =>
                          updateSlot(dayIdx, slot.localId, {
                            workout_id: e.target.value || null,
                          })
                        }
                        className="h-11 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
                      >
                        {workouts.length === 0 ? (
                          <option value="">Nenhum treino cadastrado</option>
                        ) : (
                          workouts.map((w) => (
                            <option key={w.id} value={w.id}>
                              {w.name}
                            </option>
                          ))
                        )}
                      </select>
                    ) : (
                      <input
                        type="text"
                        value={slot.label}
                        onChange={(e) =>
                          updateSlot(dayIdx, slot.localId, {
                            label: e.target.value,
                          })
                        }
                        placeholder={
                          slot.routine_type === 'rest'
                            ? 'Descanso / recuperação'
                            : 'Descrição opcional (ex: 30 min esteira)'
                        }
                        className="h-11 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
                      />
                    )}

                    <button
                      type="button"
                      onClick={() => removeSlot(dayIdx, slot.localId)}
                      aria-label={`Remover sessão de ${dayName}`}
                      className="touch-target flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-red-500/10 hover:text-red-500"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
