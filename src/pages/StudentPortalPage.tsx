import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { CalendarCheck, Check, Clock3, Dumbbell, HeartPulse, LoaderCircle, Utensils } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState, ErrorState } from '@/components/StateViews';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import { friendlyRequestError } from '@/lib/requestErrors';
import { getActiveDiet } from '@/services/dietService';
import { listTrainerLinks, saveStudentCheckin, type TrainerStudentLink } from '@/services/professionalService';
import { completeWorkoutSession, listSessions, startWorkoutSession } from '@/services/sessionService';
import { recordStreakAction } from '@/services/streakService';
import { listWorkouts } from '@/services/workoutService';
import { getTodayWeekdayIndex, getWeeklyRoutine } from '@/services/routineService';
import type { Diet, Workout, WorkoutSession } from '@/types';
import { getScheduledWorkoutIdForDay } from '@/lib/studentWorkoutAccess';

type CheckinPeriod = 'daily' | 'weekly' | 'monthly';
function periodStart(period: CheckinPeriod) {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  if (period === 'weekly') date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  if (period === 'monthly') date.setDate(1);
  return date.toISOString().slice(0, 10);
}

export function StudentPortalPage() {
  const { userId } = useAuth();
  const { showToast } = useToast();
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [todayWorkoutId, setTodayWorkoutId] = useState<string | null>(null);
  const [restDay, setRestDay] = useState(true);
  const [diet, setDiet] = useState<Diet | null>(null);
  const [links, setLinks] = useState<TrainerStudentLink[]>([]);
  const [sessions, setSessions] = useState<WorkoutSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [completingId, setCompletingId] = useState<string | null>(null);
  const [period, setPeriod] = useState<CheckinPeriod>('daily');
  const [mood, setMood] = useState(3);
  const [adherence, setAdherence] = useState(3);
  const [note, setNote] = useState('');
  const [savingCheckin, setSavingCheckin] = useState(false);

  const load = useCallback(async () => {
    if (!userId) return;
    setLoading(true); setError(null);
    try {
      const [training, activeDiet, trainerLinks, history, routine] = await Promise.all([
        listWorkouts(userId), getActiveDiet(userId), listTrainerLinks(), listSessions(userId), getWeeklyRoutine(userId),
      ]);
      setWorkouts(training.filter((workout) => !workout.is_archived));
      const todayEntries = routine.filter((entry) => entry.weekday === getTodayWeekdayIndex());
      setTodayWorkoutId(getScheduledWorkoutIdForDay(routine, getTodayWeekdayIndex()));
      setRestDay(todayEntries.length === 0 || todayEntries.every((entry) => entry.routine_type === 'rest'));
      setDiet(activeDiet);
      setLinks(trainerLinks.filter((link) => link.status === 'accepted' && link.student_id === userId));
      setSessions(history);
    } catch (cause) {
      setError(friendlyRequestError(cause, 'Não foi possível carregar seu acompanhamento.'));
    } finally { setLoading(false); }
  }, [userId]);

  useEffect(() => { void load(); }, [load]);

  const completedToday = useMemo(() => new Set(sessions.filter((session) => session.status === 'completed' && session.completed_at?.slice(0, 10) === new Date().toISOString().slice(0, 10)).map((session) => session.workout_id)), [sessions]);
  const todayWorkout = !restDay && todayWorkoutId ? workouts.find((workout) => workout.id === todayWorkoutId) ?? null : null;

  async function finishWorkout(workout: Workout) {
    if (!userId || completingId) return;
    setCompletingId(workout.id);
    try {
      const active = await startWorkoutSession(userId, workout);
      const finished: WorkoutSession = {
        ...active,
        duration_seconds: Math.max(active.duration_seconds, workout.estimated_duration_min * 60),
        sets: active.sets.map((set) => ({ ...set, completed: true })),
      };
      await completeWorkoutSession(userId, finished, 'Treino concluído pelo acompanhamento do aluno.');
      await recordStreakAction(userId, 'workout');
      setSessions(await listSessions(userId));
      showToast({ type: 'success', title: 'Treino concluído', description: 'Sua frequência foi registrada para o profissional.' });
    } catch (cause) {
      showToast({ type: 'error', title: 'Não foi possível registrar o treino', description: friendlyRequestError(cause, 'Abra o treino e tente novamente.') });
    } finally { setCompletingId(null); }
  }

  async function sendCheckin(event: FormEvent) {
    event.preventDefault();
    if (!userId || savingCheckin) return;
    setSavingCheckin(true);
    try {
      await saveStudentCheckin(userId, period, periodStart(period), mood, adherence, note.trim());
      setNote('');
      showToast({ type: 'success', title: 'Check-in enviado', description: 'Seu profissional já pode acompanhar sua atualização.' });
      await load();
    } catch (cause) {
      showToast({ type: 'error', title: 'Não foi possível enviar o check-in', description: friendlyRequestError(cause, 'Tente novamente em instantes.') });
    } finally { setSavingCheckin(false); }
  }

  if (loading) return <div role="status" aria-label="Carregando seu acompanhamento" className="efit-surface h-72 animate-pulse rounded-3xl border"/>;
  if (error) return <ErrorState message={error} onRetry={() => void load()}/>;

  return <div className="space-y-5 pb-8" data-testid="student-consumption-view">
    <header><p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-600"><HeartPulse className="h-4 w-4"/>Seu plano</p><h1 className="mt-1 text-2xl font-extrabold">Meu Acompanhamento</h1><p className="mt-1 text-sm text-[var(--text-secondary)]">Treino, alimentação e check-ins para você seguir sua rotina.</p>{links.length > 0 && <p className="mt-2 text-xs text-[var(--text-muted)]">Acompanhado por {links.map((link) => link.trainer_label).join(', ')}</p>}</header>

    <section aria-labelledby="student-today-title" className="space-y-3"><h2 id="student-today-title" className="flex items-center gap-2 text-lg font-extrabold"><Dumbbell className="h-5 w-5 text-emerald-600"/>Treino de hoje</h2>
      {todayWorkout ? <article className="efit-surface space-y-3 rounded-2xl border p-4 sm:p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><h3 className="break-words font-extrabold">{todayWorkout.name}</h3><p className="mt-1 flex items-center gap-1 text-xs text-[var(--text-secondary)]"><Clock3 className="h-3.5 w-3.5"/>{todayWorkout.estimated_duration_min} min · {todayWorkout.exercises.length} exercícios</p></div>{completedToday.has(todayWorkout.id) && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-300"><Check className="h-3.5 w-3.5"/>Concluído hoje</span>}</div>
        <ul className="space-y-1 text-sm text-[var(--text-secondary)]">{todayWorkout.exercises.slice(0, 4).map((exercise) => <li key={exercise.id}>{exercise.exercise_name} · {exercise.sets.length} séries</li>)}</ul>
        <div className="flex flex-wrap gap-2"><Link to={`/active-workout/${todayWorkout.id}`} className="touch-target inline-flex items-center justify-center rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white">Iniciar treino de hoje</Link><button type="button" disabled={completingId !== null || completedToday.has(todayWorkout.id)} onClick={() => void finishWorkout(todayWorkout)} className="touch-target inline-flex items-center justify-center gap-2 rounded-xl border px-4 text-sm font-bold disabled:opacity-50">{completingId === todayWorkout.id ? <LoaderCircle className="h-4 w-4 animate-spin"/> : <CalendarCheck className="h-4 w-4"/>} {completedToday.has(todayWorkout.id) ? 'Check-in registrado' : 'Registrar conclusão'}</button></div>
      </article> : <EmptyState icon={<Dumbbell className="h-5 w-5"/>} title={restDay ? 'Hoje é dia de descanso' : 'Nenhum treino definido para hoje'} description={restDay ? 'Seu Personal reservou este dia para recuperação.' : 'Seu profissional ainda não definiu um treino para hoje. Consulte a aba Treinos para ver sua rotina.'} action={<Link to="/workouts" className="touch-target rounded-xl border px-4 text-sm font-bold">Abrir Treinos</Link>}/>}
    </section>

    <section aria-labelledby="student-diet-title" className="space-y-3"><h2 id="student-diet-title" className="flex items-center gap-2 text-lg font-extrabold"><Utensils className="h-5 w-5 text-rose-500"/>Plano alimentar</h2>
      {diet ? <article className="efit-surface space-y-3 rounded-2xl border p-4 sm:p-5"><div><h3 className="font-extrabold">{diet.name}</h3>{diet.description && <p className="mt-1 text-sm text-[var(--text-secondary)]">{diet.description}</p>}</div>{diet.meals.map((meal) => <div key={meal.id} className="rounded-xl bg-[var(--bg-elevated)] p-3"><div className="flex flex-wrap items-center justify-between gap-2"><h4 className="font-bold">{meal.name}</h4><span className="text-xs text-[var(--text-secondary)]">{meal.time}</span></div><ul className="mt-2 space-y-1 text-sm text-[var(--text-secondary)]">{meal.ingredients.flatMap((ingredient) => ingredient.variants.filter((variant) => variant.is_default).map((variant) => <li key={variant.id}>{variant.name} · {variant.quantity} {variant.unit}</li>))}</ul>{meal.notes && <p className="mt-2 text-xs text-[var(--text-muted)]">{meal.notes}</p>}</div>)}</article> : <EmptyState icon={<Utensils className="h-5 w-5"/>} title="Nenhuma dieta ativa" description="Seu plano alimentar aparecerá aqui quando estiver pronto."/>}
    </section>

    <section aria-labelledby="student-checkin-title" className="efit-surface space-y-3 rounded-2xl border p-4 sm:p-5"><h2 id="student-checkin-title" className="flex items-center gap-2 text-lg font-extrabold"><ClipboardListIcon/>Check-in para seu profissional</h2><p className="text-sm text-[var(--text-secondary)]">Registre como foi sua rotina hoje ou no período.</p><form onSubmit={(event) => void sendCheckin(event)} className="grid gap-3 sm:grid-cols-2"><label className="text-xs font-semibold">Periodicidade<select aria-label="Periodicidade do check-in" value={period} onChange={(event) => setPeriod(event.target.value as CheckinPeriod)} className="touch-target mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm"><option value="daily">Diário</option><option value="weekly">Semanal</option><option value="monthly">Mensal</option></select></label><label className="text-xs font-semibold">Bem-estar · {mood}/5<input type="range" min="1" max="5" value={mood} onChange={(event) => setMood(Number(event.target.value))} className="mt-3 block w-full accent-emerald-600"/></label><label className="text-xs font-semibold sm:col-span-2">Aderência · {adherence}/5<input type="range" min="1" max="5" value={adherence} onChange={(event) => setAdherence(Number(event.target.value))} className="mt-3 block w-full accent-emerald-600"/></label><label className="text-xs font-semibold sm:col-span-2">Comentário opcional<textarea maxLength={1500} rows={3} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Como foi seguir seu plano?" className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-sm"/></label><button type="submit" disabled={savingCheckin} className="touch-target inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white disabled:opacity-50 sm:col-span-2">{savingCheckin ? <LoaderCircle className="h-4 w-4 animate-spin"/> : <Check className="h-4 w-4"/>}Enviar check-in</button></form></section>
  </div>;
}

function ClipboardListIcon() { return <CalendarCheck className="h-5 w-5 text-sky-600" aria-hidden="true"/>; }
