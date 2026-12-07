import {
  ChevronDown,
  ChevronUp,
  Clock,
  Dumbbell,
  Edit3,
  FileInput,
  Plus,
  Save,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ExerciseSetRow } from '@/components/ExerciseSetRow';
import { WORKOUT_TEMPLATES, type WorkoutTemplate } from '@/data/workoutTemplates';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import { createWorkout } from '@/services/workoutService';
import { listMyGyms, type PartnerGym } from '@/services/socialService';

export function CreateWorkoutPage() {
  const { userId } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [savingId, setSavingId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [gyms, setGyms] = useState<PartnerGym[]>([]);
  const [gymId, setGymId] = useState('');

  useEffect(() => {
    if (!userId) return;
    let active = true;
    void listMyGyms(userId).then((values) => { if (active) setGyms(values); }).catch(() => undefined);
    return () => { active = false; };
  }, [userId]);

  async function handleSaveTemplate(template: WorkoutTemplate) {
    if (!userId || savingId) return;
    setSavingId(template.id);
    try {
      const created = await createWorkout(userId, {
        name: template.name,
        description: template.description,
        estimated_duration_min: template.estimated_duration_min,
        source: 'template',
        tags: template.tags,
        gym_id: gymId || null,
        exercises: template.exercises.map((ex) => ({
          exercise_name: ex.exercise_name,
          muscle_group: ex.muscle_group,
          sets: ex.sets,
        })),
      });
      showToast({
        type: 'success',
        title: 'Template salvo!',
        description: `"${created.name}" foi adicionado aos seus treinos.`,
      });
      navigate(`/workout/${created.id}`);
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Erro ao salvar template',
        description: err instanceof Error ? err.message : 'Tente novamente.',
      });
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--text-primary)]">
            Criar Treino
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Escolha entre Templates Rápidos, Gerador com IA ou crie do zero.
          </p>
        </div>

        <Link
          to="/edit-workout/new"
          className="touch-target inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-xs font-bold text-[var(--text-primary)] hover:border-emerald-500/40"
        >
          <Plus className="h-4 w-4 text-emerald-500" aria-hidden="true" />
          Criar do zero
        </Link>
        <Link to="/create/import" className="touch-target inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-xs font-bold text-[var(--text-primary)] hover:border-emerald-500/40">
          <FileInput className="h-4 w-4 text-emerald-500" aria-hidden="true" /> Importar plano
        </Link>
      </div>

      {/* Opções principais: Templates Rápidos vs Gerar com IA */}
      <div className="grid gap-3 sm:grid-cols-2">
        <a
          href="#templates-rapidos"
          className="efit-surface flex items-center gap-4 rounded-3xl border p-5 transition-colors hover:border-emerald-500/50"
        >
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-500">
            <Dumbbell className="h-6 w-6" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-bold text-[var(--text-primary)]">
              Templates Rápidos
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              8 fichas estruturadas (Push, Pull, Legs, Full Body e mais).
            </p>
          </div>
        </a>

        <Link
          to="/create/ai"
          className="efit-surface group flex items-center justify-between gap-4 rounded-3xl border p-5 transition-colors hover:border-sky-500/50"
        >
          <div className="flex items-center gap-4">
            <span className="efit-gradient flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-zinc-950 shadow-md">
              <Wand2 className="h-6 w-6" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-bold text-[var(--text-primary)] group-hover:text-emerald-500">
                Gerar com IA
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
              Escolha criar treino, dieta ou um plano complementar dos dois.
              </p>
            </div>
          </div>
          <Sparkles className="h-5 w-5 shrink-0 text-emerald-500" aria-hidden="true" />
        </Link>
      </div>

      {/* Lista dos 8 Templates Rápidos */}
      <section
        id="templates-rapidos"
        aria-labelledby="templates-heading"
        className="space-y-3"
      >
        <div className="flex items-center justify-between">
          <h2
            id="templates-heading"
            className="text-lg font-extrabold text-[var(--text-primary)]"
          >
            Templates Rápidos ({WORKOUT_TEMPLATES.length})
          </h2>
        </div>

        <label htmlFor="template-gym" className="block max-w-xl text-xs font-semibold text-[var(--text-secondary)]">Academia para os templates <span className="font-normal">(opcional)</span>
          <select id="template-gym" value={gymId} onChange={(event) => setGymId(event.target.value)} className="touch-target mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"><option value="">Sem academia vinculada</option>{gyms.map((gym) => <option key={gym.id} value={gym.id}>{gym.display_name} · @{gym.instagram_handle}</option>)}</select>
        </label>

        <div className="grid gap-3 md:grid-cols-2">
          {WORKOUT_TEMPLATES.map((tpl) => {
            const totalSets = tpl.exercises.reduce(
              (acc, ex) => acc + ex.sets.length,
              0
            );
            const isExpanded = expandedId === tpl.id;

            return (
              <article
                key={tpl.id}
                className="efit-surface flex flex-col justify-between rounded-2xl border p-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-[var(--text-primary)]">
                        {tpl.name}
                      </h3>
                      <p className="mt-1 text-xs text-[var(--text-secondary)]">
                        {tpl.description}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {tpl.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-lg bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>

                  <div className="tabular-nums mt-3 flex flex-wrap items-center gap-3 text-xs text-[var(--text-muted)]">
                    <span className="inline-flex items-center gap-1 font-medium">
                      <Dumbbell className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                      {tpl.exercises.length} exercícios · {totalSets} séries
                    </span>
                    <span className="inline-flex items-center gap-1 font-medium">
                      <Clock className="h-3.5 w-3.5 text-sky-500" aria-hidden="true" />
                      ~{tpl.estimated_duration_min} min
                    </span>
                  </div>

                  {/* Prévia expansível dos exercícios do template */}
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedId((prev) => (prev === tpl.id ? null : tpl.id))
                    }
                    className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-emerald-500 hover:underline"
                  >
                    {isExpanded ? (
                      <>
                        Ocultar exercícios
                        <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                      </>
                    ) : (
                      <>
                        Ver exercícios e séries
                        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                      </>
                    )}
                  </button>

                  {isExpanded && (
                    <div className="mt-3 space-y-2.5 border-t border-[var(--border-subtle)] pt-3">
                      {tpl.exercises.map((ex, exIdx) => (
                        <div key={`${tpl.id}-${ex.exercise_name}-${exIdx}`} className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-[var(--text-primary)]">
                              {exIdx + 1}. {ex.exercise_name}
                            </span>
                            <span className="text-[11px] font-semibold text-emerald-500">
                              {ex.muscle_group}
                            </span>
                          </div>
                          <div className="space-y-1">
                            {ex.sets.map((s, sIdx) => (
                              <ExerciseSetRow
                                key={`${exIdx}-${sIdx}`}
                                mode="view"
                                index={sIdx}
                                set={s}
                                isDurationReps={ex.exercise_name
                                  .toLowerCase()
                                  .includes('prancha')}
                              />
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-end gap-2 border-t border-[var(--border-subtle)] pt-3">
                  <Link
                    to={`/edit-workout/new?template=${tpl.id}`}
                    className="touch-target inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                  >
                    <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                    Editar
                  </Link>
                  <button
                    type="button"
                    disabled={savingId !== null}
                    onClick={() => void handleSaveTemplate(tpl)}
                    className="touch-target efit-gradient inline-flex items-center gap-1.5 rounded-xl px-4 text-xs font-bold text-zinc-950 shadow-xs disabled:opacity-50"
                  >
                    <Save className="h-3.5 w-3.5" aria-hidden="true" />
                    {savingId === tpl.id ? 'Salvando...' : 'Salvar'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
