import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  LoaderCircle,
  RefreshCw,
  Save,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import {
  generateAiWorkoutRoutine,
  regenerateSingleExercise,
  type AiGeneratedWorkout,
  type AiGoal,
  type AiMuscleFocus,
  type AiWizardParams,
} from '@/services/aiWorkoutGenerator';
import { createWorkout } from '@/services/workoutService';
import type { TrainingLevel } from '@/types';
import { AiCore } from '@/components/AiCore';
import { listMyGyms, type PartnerGym } from '@/services/socialService';

const GOAL_OPTIONS: Array<{ value: AiGoal; label: string; desc: string }> = [
  { value: 'hypertrophy', label: 'Hipertrofia', desc: 'Ganho de massa muscular' },
  { value: 'strength', label: 'Força', desc: 'Cargas altas e baixas reps' },
  { value: 'endurance', label: 'Resistência', desc: 'Mais repetições e ritmo' },
  { value: 'fat_loss', label: 'Emagrecimento', desc: 'Alto gasto e intervalos curtos' },
  { value: 'beginner_basics', label: 'Iniciante / Básicos', desc: 'Aprendizado dos movimentos' },
];

const LEVEL_OPTIONS: Array<{ value: TrainingLevel; label: string }> = [
  { value: 'beginner', label: 'Iniciante' },
  { value: 'intermediate', label: 'Intermediário' },
  { value: 'advanced', label: 'Avançado' },
];

const FOCUS_OPTIONS: AiMuscleFocus[] = [
  'Peito',
  'Costas',
  'Ombros',
  'Braços',
  'Quadríceps',
  'Posterior',
  'Glúteos',
  'Full Body',
];

const DURATION_OPTIONS: Array<{ value: 30 | 45 | 60 | 75; label: string }> = [
  { value: 30, label: '30 min' },
  { value: 45, label: '45 min' },
  { value: 60, label: '60 min' },
  { value: 75, label: '75 min+' },
];

const EQUIPMENT_OPTIONS = [
  'Barra',
  'Halteres',
  'Máquina',
  'Polia',
  'Peso Corporal',
];

const RESTRICTION_OPTIONS = ['Nenhuma', 'Ombro', 'Joelho', 'Lombar', 'Punho'];

export function CreateAiWorkoutPage() {
  const { userId, profile } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [step, setStep] = useState<1 | 2 | 3 | 4 | 'preview'>(1);
  const [params, setParams] = useState<AiWizardParams>({
    goal: 'hypertrophy',
    focus: 'Full Body',
    durationMin: 45,
    level: profile?.level ?? 'intermediate',
    daysPerWeek: 4,
    equipment: ['Barra', 'Halteres', 'Máquina', 'Polia', 'Peso Corporal'],
    restrictions: ['Nenhuma'],
    preferences: '',
  });

  const [preview, setPreview] = useState<AiGeneratedWorkout | null>(null);
  const [previewPlans, setPreviewPlans] = useState<AiGeneratedWorkout[]>([]);
  const [activePlanIndex, setActivePlanIndex] = useState(0);
  const [scheduleMode, setScheduleMode] = useState<'single' | 'weekly'>('weekly');
  const [generating, setGenerating] = useState(false);
  const [generationFailed, setGenerationFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [gyms, setGyms] = useState<PartnerGym[]>([]);
  const [gymId, setGymId] = useState('');

  useEffect(() => {
    if (!userId) return;
    let active = true;
    void listMyGyms(userId).then((values) => { if (active) setGyms(values); }).catch(() => undefined);
    return () => { active = false; };
  }, [userId]);

  function toggleEquipment(item: string) {
    setParams((prev) => {
      const exists = prev.equipment.includes(item);
      const next = exists
        ? prev.equipment.filter((e) => e !== item)
        : [...prev.equipment, item];
      return { ...prev, equipment: next };
    });
  }

  function toggleRestriction(item: string) {
    setParams((prev) => {
      if (item === 'Nenhuma') {
        return { ...prev, restrictions: ['Nenhuma'] };
      }
      const withoutNone = prev.restrictions.filter((r) => r !== 'Nenhuma');
      const exists = withoutNone.includes(item);
      const next = exists
        ? withoutNone.filter((r) => r !== item)
        : [...withoutNone, item];
      return {
        ...prev,
        restrictions: next.length === 0 ? ['Nenhuma'] : next,
      };
    });
  }

  function handleGenerate() {
    if (generating) return;
    setGenerationFailed(false);
    setGenerating(true);
    window.setTimeout(() => {
      try {
        const generated = generateAiWorkoutRoutine(params, { mode: scheduleMode, daysPerWeek: params.daysPerWeek });
        setPreviewPlans(generated);
        setActivePlanIndex(0);
        setPreview(generated[0] ?? null);
        setStep('preview');
      } catch (error) {
        setGenerationFailed(true);
        showToast({ type: 'error', title: 'Não foi possível gerar a rotina', description: error instanceof Error ? error.message : 'Tente novamente.' });
      } finally {
        setGenerating(false);
      }
    }, 350);
  }

  function updatePreview(next: AiGeneratedWorkout) {
    setPreview(next);
    setPreviewPlans((current) => current.map((plan, index) => index === activePlanIndex ? next : plan));
  }

  function handleRegenerateExercise(idx: number) {
    if (!preview) return;
    const replacement = regenerateSingleExercise(params, preview.exercises, idx);
    const nextExercises = preview.exercises.map((ex, i) =>
      i === idx ? replacement : ex
    );
    updatePreview({
      ...preview,
      tags: Array.from(new Set(nextExercises.map((e) => e.muscle_group))),
      exercises: nextExercises,
    });
    showToast({ type: 'info', title: 'Exercício substituído!' });
  }

  function handleRegenerateAll() {
    const generated = generateAiWorkoutRoutine(params, { mode: scheduleMode, daysPerWeek: params.daysPerWeek, variationOffset: activePlanIndex + 1 });
    setPreviewPlans(generated);
    setPreview(generated[activePlanIndex] ?? generated[0] ?? null);
    showToast({ type: 'info', title: 'Rotina regenerada!' });
  }

  async function handleConfirmAndSave() {
    if (!userId || !preview || saving) return;
    if (previewPlans.some((plan) => !plan.name.trim())) {
      showToast({ type: 'error', title: 'Informe um nome para o treino.' });
      return;
    }
    for (const exercise of previewPlans.flatMap((plan) => plan.exercises)) {
      for (let index = 0; index < exercise.sets.length; index += 1) {
        const set = exercise.sets[index];
        const hasRange = set.target_reps_min != null || set.target_reps_max != null;
        if (hasRange && (!Number.isInteger(set.target_reps_min) || !Number.isInteger(set.target_reps_max) || set.target_reps_min! < 1 || set.target_reps_max! < set.target_reps_min!)) {
          showToast({ type: 'error', title: 'Revise a faixa de repetições', description: `Confira o mínimo e o máximo da série ${index + 1} de ${exercise.exercise_name}.` });
          return;
        }
      }
    }

    setSaving(true);
    let savedCount = 0;
    const savedIds: string[] = [];
    try {
      for (const plan of previewPlans) {
        const saved = await createWorkout(userId, {
          name: plan.name.trim(), description: plan.description.trim() || null,
          estimated_duration_min: plan.estimated_duration_min, source: 'ai', tags: plan.tags,
          gym_id: gymId || null,
          exercises: plan.exercises.map((ex) => ({
            exercise_name: ex.exercise_name, muscle_group: ex.muscle_group, notes: ex.rationale,
            sets: ex.sets.map((s) => ({ set_type: s.set_type, target_reps: s.target_reps_min ?? s.target_reps, target_reps_min: s.target_reps_min ?? null, target_reps_max: s.target_reps_max ?? null, target_weight_kg: s.target_weight_kg, rest_seconds: s.rest_seconds, rpe_target: s.rpe_target })),
          })),
        });
        savedIds.push(saved.id);
        savedCount += 1;
      }
      showToast({
        type: 'success',
        title: scheduleMode === 'single' ? 'Treino salvo!' : 'Rotina semanal salva!',
        description: `${savedCount} ${savedCount === 1 ? 'treino está' : 'treinos estão'} prontos para sua semana.`,
      });
      navigate(scheduleMode === 'single' ? `/workout/${savedIds[0]}` : '/workouts', { replace: true });
    } catch (err) {
      showToast({
        type: 'error',
        title: savedCount > 0 ? `${savedCount} de ${previewPlans.length} treinos salvos` : 'Erro ao salvar treino',
        description: err instanceof Error ? err.message : 'Tente novamente.',
      });
    } finally {
      setSaving(false);
    }
  }

  const numericStep = step === 'preview' ? 4 : step;
  const progressWidth = `${Math.round((numericStep / 4) * 100)}%`;

  return (
    <div className="space-y-5 pb-8">
      <div className="flex items-center justify-between gap-2">
        <Link
          to="/create/ai"
          className="touch-target inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Voltar
        </Link>
        <span className="tabular-nums text-xs font-bold text-emerald-500 uppercase">
          {step === 'preview' ? 'Prévia Editável' : `Etapa ${step} de 4`}
        </span>
      </div>

      {(generating || preview || generationFailed) && <div className="efit-surface flex items-center gap-3 rounded-2xl border px-4 py-2"><AiCore state={generationFailed ? 'error' : generating ? 'thinking' : 'success'} size={68}/><p className="text-sm font-semibold text-[var(--text-secondary)]">{generationFailed ? 'Não foi possível gerar desta vez. Revise os dados e tente novamente.' : generating ? 'Montando seu treino…' : 'Treino pronto para revisar'}</p></div>}
      <section className="efit-surface rounded-2xl border p-4"><label htmlFor="ai-workout-gym" className="block text-xs font-bold text-[var(--text-secondary)]">Onde você vai treinar? <span className="font-normal">(opcional)</span></label>{gyms.length ? <select id="ai-workout-gym" value={gymId} onChange={(event) => setGymId(event.target.value)} className="touch-target mt-2 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm"><option value="">Sem academia vinculada</option>{gyms.map((gym) => <option key={gym.id} value={gym.id}>{gym.display_name} · @{gym.instagram_handle}</option>)}</select> : <p className="mt-2 text-xs text-[var(--text-muted)]">Vincule uma academia no <Link to="/profile" className="font-bold text-emerald-600 underline">seu Perfil</Link> para associá-la ao treino.</p>}</section>
      {/* Aviso profissional obrigatório */}
      <div className="flex items-start gap-2.5 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-700 dark:text-amber-300">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <p>
          Aviso: as sugestões geradas por IA são apoio ao planejamento e{' '}
          <strong>não substituem avaliação profissional</strong> de Educação
          Física ou médica.
        </p>
      </div>

      {/* Barra de progresso */}
      <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
        <div
          style={{ width: progressWidth }}
          className="efit-gradient h-full rounded-full transition-all duration-300"
        />
      </div>

      {step === 1 && (
        <section className="efit-surface space-y-5 rounded-3xl border p-5 sm:p-6">
          <div>
            <h1 className="text-xl font-extrabold text-[var(--text-primary)]">
              1. Objetivo e Nível
            </h1>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Defina o objetivo principal e sua experiência atual.
            </p>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            {GOAL_OPTIONS.map((opt) => {
              const selected = params.goal === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setParams((p) => ({ ...p, goal: opt.value }))}
                  className={`touch-target rounded-2xl border p-3.5 text-left transition-all ${
                    selected
                      ? 'border-emerald-500 bg-emerald-500/10 ring-1 ring-emerald-500/30'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]'
                  }`}
                >
                  <p className="text-sm font-bold text-[var(--text-primary)]">
                    {opt.label}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    {opt.desc}
                  </p>
                </button>
              );
            })}
          </div>

          <div>
            <p className="mb-2 text-xs font-bold text-[var(--text-secondary)]">
              Nível de treinamento
            </p>
            <div className="grid grid-cols-3 gap-2">
              {LEVEL_OPTIONS.map((lvl) => {
                const selected = params.level === lvl.value;
                return (
                  <button
                    key={lvl.value}
                    type="button"
                    onClick={() => setParams((p) => ({ ...p, level: lvl.value }))}
                    className={`touch-target rounded-xl border px-3 text-xs font-bold ${
                      selected
                        ? 'efit-gradient border-transparent text-zinc-950'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {lvl.label}
                  </button>
                );
              })}
            </div>

          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="touch-target efit-gradient inline-flex items-center gap-2 rounded-xl px-5 text-sm font-bold text-zinc-950"
            >
              Próximo
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </section>
      )}

      {step === 2 && (
        <section className="efit-surface space-y-5 rounded-3xl border p-5 sm:p-6">
          <div>
            <h1 className="text-xl font-extrabold text-[var(--text-primary)]">
              2. Foco Muscular e Duração
            </h1>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Escolha os grupos priorizados e o tempo disponível na sessão.
            </p>
          </div>

          <div>
            <p className="mb-2 text-xs font-bold text-[var(--text-secondary)]">
              Foco muscular
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {FOCUS_OPTIONS.map((f) => {
                const selected = params.focus === f;
                return (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setParams((p) => ({ ...p, focus: f }))}
                    className={`touch-target rounded-xl border px-3 text-xs font-bold ${
                      selected
                        ? 'efit-gradient border-transparent text-zinc-950'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {f}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-bold text-[var(--text-secondary)]">
              Duração estimada
            </p>
            <div className="grid grid-cols-4 gap-2">
              {DURATION_OPTIONS.map((d) => {
                const selected = params.durationMin === d.value;
                return (
                  <button
                    key={d.value}
                    type="button"
                    onClick={() =>
                      setParams((p) => ({ ...p, durationMin: d.value }))
                    }
                    className={`tabular-nums touch-target rounded-xl border px-2 text-xs font-bold ${
                      selected
                        ? 'efit-gradient border-transparent text-zinc-950'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {d.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-between">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="touch-target rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 text-sm font-semibold"
            >
              Voltar
            </button>
            <button
              type="button"
              onClick={() => setStep(3)}
              className="touch-target efit-gradient inline-flex items-center gap-2 rounded-xl px-5 text-sm font-bold text-zinc-950"
            >
              Próximo
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </section>
      )}

      {step === 3 && (
        <section className="efit-surface space-y-5 rounded-3xl border p-5 sm:p-6">
          <div>
            <h1 className="text-xl font-extrabold text-[var(--text-primary)]">
              3. Frequência e Equipamentos
            </h1>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Ajuste seus dias de treino por semana e os recursos do seu local.
            </p>
          </div>

          <div>
            <p className="mb-2 text-xs font-bold text-[var(--text-secondary)]">Formato da criação</p>
            <div className="grid grid-cols-2 gap-2">
              {([['weekly', 'Rotina semanal'], ['single', 'Treino avulso']] as const).map(([value, label]) => (
                <button key={value} type="button" onClick={() => setScheduleMode(value)} className={`touch-target rounded-xl border px-3 text-sm font-bold ${scheduleMode === value ? 'efit-gradient border-transparent text-zinc-950' : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'}`}>{label}</button>
              ))}
            </div>
          </div>

          {scheduleMode === 'weekly' && <div>
            <p className="mb-2 text-xs font-bold text-[var(--text-secondary)]">
              Treinos por semana
            </p>
            <div className="grid grid-cols-5 gap-2">
              {[2, 3, 4, 5, 6].map((days) => {
                const selected = params.daysPerWeek === days;
                return (
                  <button
                    key={days}
                    type="button"
                    onClick={() => setParams((p) => ({ ...p, daysPerWeek: days }))}
                    className={`tabular-nums touch-target rounded-xl border text-xs font-bold ${
                      selected
                        ? 'efit-gradient border-transparent text-zinc-950'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {days}x
                  </button>
                );
              })}
            </div>
          </div>}

          <div>
            <p className="mb-2 text-xs font-bold text-[var(--text-secondary)]">
              Equipamentos disponíveis
            </p>
            <div className="flex flex-wrap gap-2">
              {EQUIPMENT_OPTIONS.map((eq) => {
                const active = params.equipment.includes(eq);
                return (
                  <button
                    key={eq}
                    type="button"
                    onClick={() => toggleEquipment(eq)}
                    className={`touch-target inline-flex items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold ${
                      active
                        ? 'border-emerald-500 bg-emerald-500/15 text-emerald-500'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {active && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                    {eq}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-between">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="touch-target rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 text-sm font-semibold"
            >
              Voltar
            </button>
            <button
              type="button"
              onClick={() => setStep(4)}
              className="touch-target efit-gradient inline-flex items-center gap-2 rounded-xl px-5 text-sm font-bold text-zinc-950"
            >
              Próximo
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </section>
      )}

      {step === 4 && (
        <section className="efit-surface space-y-5 rounded-3xl border p-5 sm:p-6">
          <div>
            <h1 className="text-xl font-extrabold text-[var(--text-primary)]">
              4. Restrições e Preferências
            </h1>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Informe lesões ou desconfortos para adaptarmos a seleção.
            </p>
          </div>

          <div>
            <p className="mb-2 text-xs font-bold text-[var(--text-secondary)]">
              Lesões / restrições
            </p>
            <div className="flex flex-wrap gap-2">
              {RESTRICTION_OPTIONS.map((res) => {
                const active = params.restrictions.includes(res);
                return (
                  <button
                    key={res}
                    type="button"
                    onClick={() => toggleRestriction(res)}
                    className={`touch-target rounded-xl border px-3.5 text-xs font-bold ${
                      active
                        ? 'border-amber-500 bg-amber-500/15 text-amber-500'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {res}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label
              htmlFor="ai-preferences"
              className="mb-1.5 block text-xs font-bold text-[var(--text-secondary)]"
            >
              Preferências opcionais
            </label>
            <textarea
              id="ai-preferences"
              rows={3}
              value={params.preferences}
              onChange={(e) =>
                setParams((p) => ({ ...p, preferences: e.target.value }))
              }
              placeholder="Ex: preferir halteres no peito, evitar exercícios unilaterais longos..."
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-sm text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="flex justify-between gap-2">
            <button
              type="button"
              onClick={() => setStep(3)}
              className="touch-target rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 text-sm font-semibold"
            >
              Voltar
            </button>
            <button
              type="button"
              onClick={handleGenerate}
              disabled={generating}
              className="touch-target efit-gradient inline-flex items-center gap-2 rounded-xl px-5 text-sm font-bold text-zinc-950 shadow-md disabled:opacity-60"
            >
              {generating ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Wand2 className="h-4 w-4" aria-hidden="true" />}
              {generating ? 'Gerando…' : scheduleMode === 'single' ? 'Gerar treino avulso' : `Gerar rotina de ${params.daysPerWeek} dias`}
            </button>
          </div>
        </section>
      )}

      {step === 'preview' && preview && (
        <section className="space-y-4">
          <div className="efit-surface space-y-3 rounded-3xl border p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-500">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Prévia gerada · edite antes de salvar
              </span>
              <button
                type="button"
                onClick={handleRegenerateAll}
                className="touch-target inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs font-bold text-[var(--text-primary)] hover:border-emerald-500/40"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                {previewPlans.length > 1 ? 'Regenerar rotina' : 'Regenerar sessão'}
              </button>
            </div>

            {previewPlans.length > 1 && <div className="space-y-2">
              <p className="text-xs font-bold text-[var(--text-secondary)]">Prévia dos {previewPlans.length} treinos da semana</p>
              <div className="flex gap-2 overflow-x-auto pb-1">{previewPlans.map((plan, index) => <button key={`${plan.name}-${index}`} type="button" onClick={() => { setActivePlanIndex(index); setPreview(plan); }} className={`touch-target shrink-0 whitespace-nowrap rounded-full border px-4 text-sm font-bold ${activePlanIndex === index ? 'efit-gradient border-transparent text-zinc-950' : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'}`}>Dia {index + 1}</button>)}</div>
              <p className="text-xs text-[var(--text-muted)]">Navegue pelos dias para conferir e editar cada sessão antes de salvar.</p>
            </div>}

            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--text-muted)]">
                Nome do treino
              </label>
              <input
                type="text"
                value={preview.name}
                onChange={(e) =>
                  updatePreview({ ...preview, name: e.target.value })
                }
                className="touch-target w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 text-sm font-bold text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--text-muted)]">
                Descrição
              </label>
              <input
                type="text"
                value={preview.description}
                onChange={(e) =>
                  updatePreview({ ...preview, description: e.target.value })
                }
                className="touch-target w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 text-xs text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-3">
            {preview.exercises.map((ex, idx) => (
              <article
                key={`${ex.exercise_name}-${idx}`}
                className="efit-surface rounded-2xl border p-4 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-bold text-[var(--text-primary)]">
                        {idx + 1}. {ex.exercise_name}
                      </h2>
                      <span className="rounded-lg bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-500">
                        {ex.muscle_group}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">
                      {ex.rationale}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleRegenerateExercise(idx)}
                    className="touch-target inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-emerald-500/40"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Trocar exercício
                  </button>
                </div>

                <div className="space-y-2">
                  {ex.sets.map((s, sIdx) => (
                    <div
                      key={sIdx}
                      className="tabular-nums grid grid-cols-2 items-center gap-2 rounded-xl bg-[var(--bg-elevated)] p-2.5 text-xs sm:grid-cols-4"
                    >
                      <span className="font-bold uppercase text-emerald-500">
                        {s.set_type}
                      </span>
                      <div className="min-w-0">
                        <button type="button" onClick={() => {
                          const nextEx = [...preview.exercises];
                          const set = nextEx[idx].sets[sIdx];
                          if (set.target_reps_min != null && set.target_reps_max != null) {
                            set.target_reps_min = null;
                            set.target_reps_max = null;
                          } else {
                            set.target_reps_min = set.target_reps;
                            set.target_reps_max = set.target_reps + 2;
                          }
                          updatePreview({ ...preview, exercises: nextEx });
                        }} className="mb-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                          {s.target_reps_min != null && s.target_reps_max != null ? 'Faixa ativada' : 'Usar faixa'}
                        </button>
                        {s.target_reps_min != null && s.target_reps_max != null ? (
                          <div className="grid grid-cols-2 gap-1">
                            <input type="number" min={1} aria-label={`Mínimo de repetições da série ${sIdx + 1}`} value={s.target_reps_min} onChange={(e) => {
                              const nextEx = [...preview.exercises];
                              nextEx[idx].sets[sIdx].target_reps_min = Number(e.target.value) || 0;
                              nextEx[idx].sets[sIdx].target_reps = Number(e.target.value) || 0;
                              updatePreview({ ...preview, exercises: nextEx });
                            }} className="h-8 min-w-0 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 font-bold" />
                            <input type="number" min={1} aria-label={`Máximo de repetições da série ${sIdx + 1}`} value={s.target_reps_max} onChange={(e) => {
                              const nextEx = [...preview.exercises];
                              nextEx[idx].sets[sIdx].target_reps_max = Number(e.target.value) || 0;
                              updatePreview({ ...preview, exercises: nextEx });
                            }} className="h-8 min-w-0 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 font-bold" />
                          </div>
                        ) : (
                          <label className="flex items-center gap-1">
                            <span className="text-[var(--text-muted)]">Reps</span>
                            <input type="number" min={1} value={s.target_reps} onChange={(e) => {
                              const nextEx = [...preview.exercises];
                              nextEx[idx].sets[sIdx].target_reps = Math.max(1, Number(e.target.value) || 1);
                              updatePreview({ ...preview, exercises: nextEx });
                            }} className="h-8 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 font-bold" />
                          </label>
                        )}
                      </div>
                      <label className="flex items-center gap-1">
                        <span className="text-[var(--text-muted)]">kg</span>
                        <input
                          type="number"
                          min={0}
                          step="0.5"
                          value={s.target_weight_kg}
                          onChange={(e) => {
                            const nextEx = [...preview.exercises];
                            nextEx[idx].sets[sIdx].target_weight_kg = Math.max(
                              0,
                              Number(e.target.value) || 0
                            );
                            updatePreview({ ...preview, exercises: nextEx });
                          }}
                          className="h-8 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 font-bold"
                        />
                      </label>
                      <span className="text-right text-[var(--text-muted)]">
                        {s.rest_seconds} s
                      </span>
                    </div>
                  ))}
                </div>
              </article>
            ))}
          </div>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
            <button
              type="button"
              onClick={() => setStep(4)}
              className="touch-target rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-sm font-semibold"
            >
              Ajustar parâmetros
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleConfirmAndSave()}
              className="touch-target efit-gradient inline-flex items-center justify-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-zinc-950 shadow-lg disabled:opacity-50"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              {saving ? 'Salvando...' : previewPlans.length > 1 ? `Salvar ${previewPlans.length} treinos` : 'Confirmar e Salvar Treino'}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
