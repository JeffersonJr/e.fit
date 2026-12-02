import {
  ArrowLeft,
  Award,
  Check,
  CheckCircle2,
  Clock,
  Flame,
  History,
  ImageDown,
  Minus,
  Pause,
  Play,
  Plus,
  SkipForward,
  Share2,
  Timer,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { SET_TYPE_OPTIONS } from '@/components/ExerciseSetRow';
import { ErrorState, LoadingState } from '@/components/StateViews';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import {
  calculateSessionVolume,
  cancelWorkoutSession,
  completeWorkoutSession,
  saveSessionDraft,
  startWorkoutSession,
  updateCompletedSessionNotes,
  type PersonalRecord,
} from '@/services/sessionService';
import {
  getPreviousExerciseLoads,
  getWorkoutById,
  type PreviousExerciseLoad,
} from '@/services/workoutService';
import type { SessionSet, WorkoutSession } from '@/types';

function formatTimer(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

function createSummaryImage(session: WorkoutSession, prs: PersonalRecord[]): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1350;
    const context = canvas.getContext('2d');
    if (!context) {
      reject(new Error('Não foi possível gerar a imagem neste dispositivo.'));
      return;
    }

    const roundedRect = (x: number, y: number, width: number, height: number, radius: number) => {
      context.beginPath();
      if (typeof context.roundRect === 'function') {
        context.roundRect(x, y, width, height, radius);
      } else {
        context.moveTo(x + radius, y);
        context.lineTo(x + width - radius, y);
        context.quadraticCurveTo(x + width, y, x + width, y + radius);
        context.lineTo(x + width, y + height - radius);
        context.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
        context.lineTo(x + radius, y + height);
        context.quadraticCurveTo(x, y + height, x, y + height - radius);
        context.lineTo(x, y + radius);
        context.quadraticCurveTo(x, y, x + radius, y);
        context.closePath();
      }
    };
    const background = context.createLinearGradient(0, 0, 1080, 1350);
    background.addColorStop(0, '#0b1220');
    background.addColorStop(1, '#111827');
    context.fillStyle = background;
    context.fillRect(0, 0, canvas.width, canvas.height);

    const accent = context.createLinearGradient(100, 0, 980, 0);
    accent.addColorStop(0, '#a3e635');
    accent.addColorStop(1, '#34d399');
    roundedRect(72, 72, 936, 1206, 42);
    context.fillStyle = '#111a28';
    context.fill();
    context.strokeStyle = '#263448';
    context.lineWidth = 3;
    context.stroke();
    roundedRect(118, 118, 12, 82, 6);
    context.fillStyle = accent;
    context.fill();

    context.textAlign = 'left';
    context.fillStyle = '#f8fafc';
    context.font = '800 54px system-ui, sans-serif';
    context.fillText('e.fit', 158, 174);
    context.fillStyle = '#9ca3af';
    context.font = '500 23px system-ui, sans-serif';
    context.fillText('powered by evolves', 160, 211);

    context.fillStyle = '#d1fae5';
    context.font = '700 25px system-ui, sans-serif';
    context.fillText('TREINO CONCLUÍDO', 118, 326);
    context.fillStyle = '#f8fafc';
    context.font = '800 52px system-ui, sans-serif';
    const title = session.workout_name.length > 25 ? `${session.workout_name.slice(0, 24)}…` : session.workout_name;
    context.fillText(title, 118, 400);
    context.fillStyle = '#aab5c4';
    context.font = '500 24px system-ui, sans-serif';
    const completedAt = session.completed_at ?? session.started_at;
    context.fillText(new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long' }).format(new Date(completedAt)), 118, 450);

    const doneSets = session.sets.filter((set) => set.completed).length;
    const doneExercises = new Set(session.sets.filter((set) => set.completed).map((set) => set.exercise_name)).size;
    const stats = [
      { label: 'DURAÇÃO', value: formatTimer(session.duration_seconds) },
      { label: 'VOLUME', value: `${Math.round(session.total_volume_kg).toLocaleString('pt-BR')} kg` },
      { label: 'EXERCÍCIOS', value: String(doneExercises) },
      { label: 'SÉRIES', value: `${doneSets}/${session.sets.length}` },
    ];
    stats.forEach((stat, index) => {
      const column = index % 2;
      const row = Math.floor(index / 2);
      const x = 118 + column * 440;
      const y = 520 + row * 190;
      roundedRect(x, y, 410, 150, 24);
      context.fillStyle = '#1b2738';
      context.fill();
      context.fillStyle = '#93a4b8';
      context.font = '700 20px system-ui, sans-serif';
      context.fillText(stat.label, x + 28, y + 48);
      context.fillStyle = index === 1 ? '#a3e635' : '#f8fafc';
      context.font = '800 43px system-ui, sans-serif';
      context.fillText(stat.value, x + 28, y + 108);
    });

    if (prs.length > 0) {
      roundedRect(118, 930, 850, 130, 24);
      context.fillStyle = '#27351e';
      context.fill();
      context.fillStyle = '#bef264';
      context.font = '800 24px system-ui, sans-serif';
      context.fillText(`🏆 ${prs.length} ${prs.length === 1 ? 'recorde pessoal' : 'recordes pessoais'}`, 148, 982);
      context.fillStyle = '#f8fafc';
      context.font = '600 21px system-ui, sans-serif';
      const prName = prs[0].exercise_name.length > 34 ? `${prs[0].exercise_name.slice(0, 33)}…` : prs[0].exercise_name;
      context.fillText(`${prName} · ${prs[0].weight_kg} kg × ${prs[0].reps}`, 148, 1025);
    }

    context.fillStyle = '#8492a6';
    context.font = '500 20px system-ui, sans-serif';
    context.textAlign = 'center';
    context.fillText('Consistência se constrói treino a treino.', 540, 1190);
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Não foi possível exportar o resumo.')), 'image/png');
  });
}

async function writeSummaryImageToCache(blob: Blob, fileName: string): Promise<string> {
  const base64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Não foi possível preparar o arquivo para compartilhar.'));
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.readAsDataURL(blob);
  });
  const saved = await Filesystem.writeFile({ path: fileName, data: base64, directory: Directory.Cache });
  return saved.uri;
}

export function ActiveWorkoutPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { userId } = useAuth();
  const { showToast } = useToast();

  const [session, setSession] = useState<WorkoutSession | null>(null);
  const [previousLoads, setPreviousLoads] = useState<
    Record<string, PreviousExerciseLoad>
  >({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Timer de descanso automático
  const [restSecondsLeft, setRestSecondsLeft] = useState(0);
  const [restTotalSeconds, setRestTotalSeconds] = useState(0);
  const [restRunning, setRestRunning] = useState(false);

  // Diálogos e resumo final
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [finishConfirmOpen, setFinishConfirmOpen] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const [summaryData, setSummaryData] = useState<{
    session: WorkoutSession;
    prs: PersonalRecord[];
  } | null>(null);
  const [summaryNotes, setSummaryNotes] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);
  const [summaryImageAction, setSummaryImageAction] = useState<'download' | 'share' | null>(null);

  const initSession = useCallback(async () => {
    if (!userId || !id) return;
    setLoading(true);
    setError(null);
    try {
      const [workout, prevLoads] = await Promise.all([
        getWorkoutById(userId, id),
        getPreviousExerciseLoads(userId),
      ]);
      if (!workout) {
        setError('Treino não encontrado para iniciar execução.');
        return;
      }
      setPreviousLoads(prevLoads);
      const started = await startWorkoutSession(userId, workout);
      setSession(started);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao iniciar sessão de treino.'
      );
    } finally {
      setLoading(false);
    }
  }, [id, userId]);

  useEffect(() => {
    void initSession();
  }, [initSession]);

  // Cronômetro geral da sessão
  useEffect(() => {
    if (!session || session.status !== 'active' || summaryData) return;

    const timer = window.setInterval(() => {
      setSession((prev) => {
        if (!prev || prev.status !== 'active') return prev;
        const nextDuration = prev.duration_seconds + 1;
        const updated = { ...prev, duration_seconds: nextDuration };
        if (userId && nextDuration % 5 === 0) {
          void saveSessionDraft(userId, updated);
        }
        return updated;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [session?.status, summaryData, userId]);

  // Timer de descanso automático
  useEffect(() => {
    if (!restRunning || restSecondsLeft <= 0) return;

    const timer = window.setInterval(() => {
      setRestSecondsLeft((prev) => {
        if (prev <= 1) {
          setRestRunning(false);
          showToast({
            type: 'info',
            title: 'Descanso finalizado!',
            description: 'Hora da próxima série.',
          });
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [restRunning, restSecondsLeft, showToast]);

  const groupedExercises = useMemo(() => {
    if (!session) return [];
    const groups: Array<{
      exercise_name: string;
      muscle_group: string;
      sets: SessionSet[];
    }> = [];

    for (const set of session.sets) {
      const last = groups[groups.length - 1];
      if (last && last.exercise_name === set.exercise_name) {
        last.sets.push(set);
      } else {
        groups.push({
          exercise_name: set.exercise_name,
          muscle_group: set.muscle_group,
          sets: [set],
        });
      }
    }
    return groups;
  }, [session]);

  const totalSets = session?.sets.length ?? 0;
  const completedCount = useMemo(
    () => session?.sets.filter((s) => s.completed).length ?? 0,
    [session]
  );
  const progressPct =
    totalSets > 0 ? Math.round((completedCount / totalSets) * 100) : 0;

  const liveVolume = useMemo(
    () => (session ? calculateSessionVolume(session.sets) : 0),
    [session]
  );

  function persistDraft(nextSession: WorkoutSession) {
    setSession(nextSession);
    if (userId) {
      void saveSessionDraft(userId, nextSession).catch((err) => showToast({
        type: 'error',
        title: 'Não foi possível salvar a sessão',
        description: err instanceof Error ? err.message : 'Tente novamente.',
      }));
    }
  }

  function handleUpdateSet(
    setId: string,
    patch: Partial<Pick<SessionSet, 'actual_reps' | 'actual_weight_kg' | 'completed' | 'notes'>>,
    persist = true
  ) {
    if (!session) return;
    const targetBefore = session.sets.find((s) => s.id === setId);
    const nextSets = session.sets.map((s) =>
      s.id === setId ? { ...s, ...patch } : s
    );
    const nextSession: WorkoutSession = {
      ...session,
      sets: nextSets,
      total_volume_kg: calculateSessionVolume(nextSets),
    };
    if (persist) persistDraft(nextSession);
    else setSession(nextSession);

    // Dispara timer de descanso automático ao concluir uma série
    if (
      patch.completed === true &&
      targetBefore &&
      !targetBefore.completed &&
      targetBefore.rest_seconds > 0
    ) {
      setRestTotalSeconds(targetBefore.rest_seconds);
      setRestSecondsLeft(targetBefore.rest_seconds);
      setRestRunning(true);
    }
  }

  function handleTogglePauseSession() {
    if (!session) return;
    const nextStatus = session.status === 'active' ? 'paused' : 'active';
    persistDraft({ ...session, status: nextStatus });
    showToast({
      type: 'info',
      title: nextStatus === 'paused' ? 'Treino pausado' : 'Treino retomado',
    });
  }

  async function handleConfirmCancel() {
    if (!userId || !session || cancelling) return;
    setCancelling(true);
    try {
      await cancelWorkoutSession(userId, session.id, session.workout_id);
      showToast({ type: 'info', title: 'Sessão cancelada.' });
      navigate(session.workout_id ? `/workout/${session.workout_id}` : '/workouts', {
        replace: true,
      });
    } finally {
      setCancelling(false);
    }
  }

  function handleRequestFinish() {
    if (!session) return;
    if (completedCount < totalSets) {
      setFinishConfirmOpen(true);
    } else {
      void handleFinishSession();
    }
  }

  async function handleFinishSession() {
    if (!userId || !session || finishing) return;
    setFinishing(true);
    setFinishConfirmOpen(false);
    setRestRunning(false);
    try {
      const result = await completeWorkoutSession(userId, session, summaryNotes || null);
      setSummaryData(result);
      setSummaryNotes(result.session.notes ?? '');
      showToast({
        type: 'success',
        title: 'Treino concluído!',
        description: `Volume total: ${Math.round(result.session.total_volume_kg)} kg.`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Erro ao finalizar treino',
        description: err instanceof Error ? err.message : 'Tente novamente.',
      });
    } finally {
      setFinishing(false);
    }
  }

  async function handleSaveSummaryNotes() {
    if (!userId || !summaryData || savingNotes) return;
    setSavingNotes(true);
    try {
      await updateCompletedSessionNotes(
        userId,
        summaryData.session.id,
        summaryNotes.trim() || null
      );
      setSummaryData((prev) =>
        prev
          ? {
              ...prev,
              session: { ...prev.session, notes: summaryNotes.trim() || null },
            }
          : null
      );
      showToast({ type: 'success', title: 'Observação salva na sessão!' });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Erro ao salvar observação',
        description: err instanceof Error ? err.message : 'Tente novamente.',
      });
    } finally {
      setSavingNotes(false);
    }
  }

  function getSummaryFileName(data: NonNullable<typeof summaryData>) {
    const date = new Date(data.session.completed_at ?? data.session.started_at).toISOString().slice(0, 10);
    const workout = data.session.workout_name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    return `e-fit-resumo-${workout}-${date}.png`;
  }

  async function handleSummaryImage(action: 'download' | 'share') {
    if (!summaryData || summaryImageAction) return;
    setSummaryImageAction(action);
    try {
      const blob = await createSummaryImage(summaryData.session, summaryData.prs);
      const fileName = getSummaryFileName(summaryData);
      if (Capacitor.isNativePlatform()) {
        const fileUri = await writeSummaryImageToCache(blob, fileName);
        await Share.share({
          title: `Resumo do treino: ${summaryData.session.workout_name}`,
          text: `${summaryData.session.workout_name} · ${Math.round(summaryData.session.total_volume_kg)} kg de volume no e.fit`,
          files: [fileUri],
          dialogTitle: action === 'download' ? 'Salvar ou enviar imagem' : 'Compartilhar treino',
        });
        showToast({
          type: 'success',
          title: action === 'download' ? 'Imagem pronta para salvar' : 'Resumo compartilhado',
          description: action === 'download' ? 'Escolha Salvar Imagem ou Arquivos no menu do dispositivo.' : undefined,
        });
        return;
      }

      const file = new File([blob], fileName, { type: 'image/png' });
      if (action === 'share' && navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          title: `Resumo do treino: ${summaryData.session.workout_name}`,
          text: 'Meu treino no e.fit',
          files: [file],
        });
        showToast({ type: 'success', title: 'Resumo compartilhado' });
        return;
      }

      if (action === 'share' && navigator.share) {
        await navigator.share({
          title: `Resumo do treino: ${summaryData.session.workout_name}`,
          text: `${summaryData.session.workout_name} · ${Math.round(summaryData.session.total_volume_kg)} kg de volume no e.fit`,
        });
        showToast({
          type: 'success',
          title: 'Resumo compartilhado',
          description: 'Este navegador compartilhou o texto; use Baixar imagem para enviar o card visual.',
        });
        return;
      }

      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast({
        type: 'success',
        title: action === 'download' ? 'Imagem baixada' : 'Imagem pronta para compartilhar',
        description: action === 'share' ? 'O navegador não oferece compartilhamento de arquivos; a imagem foi baixada para você anexar.' : undefined,
      });
    } catch (err) {
      if (
        (err instanceof Error && /cancel|dismiss/i.test(err.message)) ||
        (err instanceof DOMException && err.name === 'AbortError')
      ) return;
      showToast({
        type: 'error',
        title: action === 'download' ? 'Não foi possível salvar a imagem' : 'Não foi possível compartilhar',
        description: err instanceof Error ? err.message : 'Tente novamente.',
      });
    } finally {
      setSummaryImageAction(null);
    }
  }

  if (loading) return <LoadingState message="Preparando sessão de treino..." />;
  if (error || !session) {
    return (
      <ErrorState
        message={error ?? 'Sessão indisponível.'}
        onRetry={() => void initSession()}
      />
    );
  }

  // Tela de resumo final após conclusão
  if (summaryData) {
    const doneSetsCount = summaryData.session.sets.filter((s) => s.completed).length;
    const doneExercisesCount = new Set(summaryData.session.sets.filter((s) => s.completed).map((s) => s.exercise_name)).size;
    const completedDate = new Date(summaryData.session.completed_at ?? summaryData.session.started_at);
    return (
      <div className="mx-auto max-w-2xl space-y-5 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
        <section className="efit-surface rounded-3xl border p-4 text-center shadow-lg sm:p-6">
          <div className="efit-gradient mx-auto flex h-14 w-14 items-center justify-center rounded-2xl text-zinc-950 shadow-md">
            <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-2xl font-extrabold text-[var(--text-primary)]">
            Treino Concluído!
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {summaryData.session.workout_name}
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            {new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long', timeStyle: 'short' }).format(completedDate)}
          </p>

          <div className="mt-6 grid grid-cols-2 gap-2.5 text-left sm:grid-cols-4 sm:gap-3">
            <div className="rounded-2xl bg-[var(--bg-elevated)] p-3.5">
              <p className="text-[11px] font-medium text-[var(--text-muted)]">Duração</p>
              <p className="tabular-nums mt-1 text-lg font-extrabold text-[var(--text-primary)]">
                {formatTimer(summaryData.session.duration_seconds)}
              </p>
            </div>
            <div className="rounded-2xl bg-[var(--bg-elevated)] p-3.5">
              <p className="text-[11px] font-medium text-[var(--text-muted)]">Volume</p>
              <p className="tabular-nums mt-1 text-lg font-extrabold text-emerald-500">
                {Math.round(summaryData.session.total_volume_kg)} kg
              </p>
            </div>
            <div className="rounded-2xl bg-[var(--bg-elevated)] p-3.5">
              <p className="text-[11px] font-medium text-[var(--text-muted)]">Exercícios</p>
              <p className="tabular-nums mt-1 text-lg font-extrabold text-[var(--text-primary)]">
                {doneExercisesCount}
              </p>
            </div>
            <div className="rounded-2xl bg-[var(--bg-elevated)] p-3.5">
              <p className="text-[11px] font-medium text-[var(--text-muted)]">Séries</p>
              <p className="tabular-nums mt-1 text-lg font-extrabold text-[var(--text-primary)]">
                {doneSetsCount}/{summaryData.session.sets.length}
              </p>
            </div>
          </div>

          <div className="mt-5 grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              disabled={summaryImageAction !== null}
              onClick={() => void handleSummaryImage('download')}
              className="touch-target inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 text-sm font-bold text-[var(--text-primary)] hover:border-emerald-500/40 disabled:opacity-60"
            >
              <ImageDown className="h-4 w-4" aria-hidden="true" />
              {summaryImageAction === 'download' ? 'Preparando imagem…' : 'Salvar imagem'}
            </button>
            <button
              type="button"
              disabled={summaryImageAction !== null}
              onClick={() => void handleSummaryImage('share')}
              className="touch-target efit-gradient inline-flex items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold text-zinc-950 disabled:opacity-60"
            >
              <Share2 className="h-4 w-4" aria-hidden="true" />
              {summaryImageAction === 'share' ? 'Preparando compartilhamento…' : 'Compartilhar resumo'}
            </button>
          </div>

          {summaryData.prs.length > 0 && (
            <div className="mt-5 rounded-2xl border border-lime-500/30 bg-lime-500/10 p-4 text-left">
              <div className="flex items-center gap-2 text-xs font-extrabold text-lime-500 uppercase">
                <Award className="h-4 w-4" aria-hidden="true" />
                Recordes Pessoais (PRs)
              </div>
              <ul className="mt-2 space-y-1 text-xs text-[var(--text-primary)]">
                {summaryData.prs.map((pr) => (
                  <li key={pr.exercise_name} className="tabular-nums font-semibold">
                    {pr.exercise_name}: {pr.weight_kg} kg × {pr.reps} reps
                    {pr.previous_best_kg > 0
                      ? ` (anterior: ${pr.previous_best_kg} kg)`
                      : ' (novo marco!)'}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-5 text-left">
            <label
              htmlFor="summary-notes"
              className="mb-1.5 block text-xs font-bold text-[var(--text-secondary)]"
            >
              Observações da sessão (como se sentiu, ajustes para a próxima)
            </label>
            <textarea
              id="summary-notes"
              rows={3}
              value={summaryNotes}
              onChange={(e) => setSummaryNotes(e.target.value)}
              placeholder="Ex: Carga boa no supino, aumentar 2 kg na próxima semana."
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-sm text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
            />
            <button
              type="button"
              disabled={savingNotes}
              onClick={() => void handleSaveSummaryNotes()}
              className="touch-target mt-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 text-xs font-bold text-[var(--text-primary)] hover:border-emerald-500/40"
            >
              {savingNotes ? 'Salvando...' : 'Salvar observação'}
            </button>
          </div>

          <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Link
              to="/history"
              className="touch-target efit-gradient inline-flex items-center justify-center rounded-xl px-5 text-sm font-bold text-zinc-950"
            >
              Ver no Histórico
            </Link>
            <Link
              to="/app"
              className="touch-target inline-flex items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-5 text-sm font-semibold text-[var(--text-primary)]"
            >
              Ir para o Início
            </Link>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Cabeçalho fixo / de controle da sessão */}
      <section className="efit-surface rounded-3xl border p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setCancelDialogOpen(true)}
            className="touch-target inline-flex items-center gap-1.5 rounded-xl px-2 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Cancelar
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleTogglePauseSession}
              className={`touch-target inline-flex items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold ${
                session.status === 'paused'
                  ? 'border-amber-500/40 bg-amber-500/15 text-amber-500'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)]'
              }`}
            >
              {session.status === 'paused' ? (
                <>
                  <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  Retomar
                </>
              ) : (
                <>
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  Pausar
                </>
              )}
            </button>
            <button
              type="button"
              disabled={finishing}
              onClick={handleRequestFinish}
              className="touch-target efit-gradient inline-flex items-center gap-1.5 rounded-xl px-4 text-xs font-bold text-zinc-950 shadow-sm disabled:opacity-50"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              {finishing ? 'Finalizando...' : 'Finalizar Treino'}
            </button>
          </div>
        </div>

        <div className="mt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-xl font-extrabold text-[var(--text-primary)]">
              {session.workout_name}
            </h1>
            {session.status === 'paused' && (
              <span className="rounded-lg bg-amber-500/15 px-2.5 py-0.5 text-xs font-bold text-amber-500">
                Pausado
              </span>
            )}
          </div>

          <div className="tabular-nums mt-3 grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-[var(--bg-elevated)] px-3 py-2">
              <span className="flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                <Clock className="h-3 w-3 text-sky-500" aria-hidden="true" />
                Tempo
              </span>
              <p className="text-base font-extrabold text-[var(--text-primary)]">
                {formatTimer(session.duration_seconds)}
              </p>
            </div>
            <div className="rounded-xl bg-[var(--bg-elevated)] px-3 py-2">
              <span className="flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                <CheckCircle2 className="h-3 w-3 text-emerald-500" aria-hidden="true" />
                Progresso
              </span>
              <p className="text-base font-extrabold text-[var(--text-primary)]">
                {completedCount}/{totalSets}
              </p>
            </div>
            <div className="rounded-xl bg-[var(--bg-elevated)] px-3 py-2">
              <span className="flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                <Flame className="h-3 w-3 text-lime-500" aria-hidden="true" />
                Volume
              </span>
              <p className="text-base font-extrabold text-emerald-500">
                {Math.round(liveVolume)} kg
              </p>
            </div>
          </div>

          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
            <div
              style={{ width: `${progressPct}%` }}
              className="efit-gradient h-full rounded-full transition-all duration-300"
            />
          </div>
        </div>
      </section>

      {/* Timer automático de descanso */}
      {(restSecondsLeft > 0 || restRunning) && (
        <section
          aria-label="Timer de descanso"
          className="rounded-2xl border border-sky-500/35 bg-sky-500/10 p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/20 text-sky-500">
                <Timer className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-xs font-semibold text-sky-500 uppercase">
                  Descanso automático
                </p>
                <p className="tabular-nums text-2xl font-extrabold text-[var(--text-primary)]">
                  {formatTimer(restSecondsLeft)}
                  <span className="ml-1.5 text-xs font-medium text-[var(--text-muted)]">
                    / {formatTimer(restTotalSeconds)}
                  </span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setRestSecondsLeft((s) => Math.max(0, s - 15))}
                className="touch-target inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-bold"
              >
                <Minus className="h-3 w-3" aria-hidden="true" />
                15s
              </button>
              <button
                type="button"
                onClick={() => setRestSecondsLeft((s) => s + 15)}
                className="touch-target inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-bold"
              >
                <Plus className="h-3 w-3" aria-hidden="true" />
                15s
              </button>
              <button
                type="button"
                onClick={() => setRestRunning((r) => !r)}
                className="touch-target rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-bold"
              >
                {restRunning ? 'Pausar' : 'Retomar'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setRestRunning(false);
                  setRestSecondsLeft(0);
                }}
                className="touch-target inline-flex items-center gap-1 rounded-xl bg-sky-500 px-3 text-xs font-bold text-zinc-950"
              >
                <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                Pular
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Cards de exercícios */}
      <div className="space-y-4">
        {groupedExercises.map((group, gIdx) => {
          const prev =
            previousLoads[group.exercise_name.trim().toLowerCase()] ?? null;
          return (
            <section
              key={`${group.exercise_name}-${gIdx}`}
              className="efit-surface rounded-2xl border p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-subtle)]">
                <div>
                  <h2 className="text-base font-bold text-[var(--text-primary)]">
                    {gIdx + 1}. {group.exercise_name}
                  </h2>
                  {prev && (
                    <p className="tabular-nums mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-sky-500">
                      <History className="h-3 w-3" aria-hidden="true" />
                      Anterior: {prev.weight_kg} kg × {prev.reps} reps
                    </p>
                  )}
                </div>
                <span className="rounded-lg bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-500">
                  {group.muscle_group}
                </span>
              </div>

              <div className="mt-3 space-y-2">
                {group.sets.map((s, sIdx) => {
                  const typeMeta =
                    SET_TYPE_OPTIONS.find((opt) => opt.value === s.set_type) ??
                    SET_TYPE_OPTIONS[2];
                  return (
                    <div
                      key={s.id}
                      className={`grid grid-cols-[auto_1fr_1fr_auto] items-center gap-2 rounded-xl border p-2.5 transition-colors ${
                        s.completed
                          ? 'border-emerald-500/35 bg-emerald-500/10'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]'
                      }`}
                    >
                      <div className="min-w-[82px]">
                        <span className="tabular-nums block text-xs font-extrabold text-[var(--text-primary)]">
                          Série {sIdx + 1}
                        </span>
                        <span
                          className={`mt-0.5 inline-block rounded border px-1.5 py-0.5 text-[10px] font-bold ${typeMeta.badgeClass}`}
                        >
                          {typeMeta.label}
                        </span>
                        <span className="mt-1 block whitespace-nowrap text-[10px] font-semibold text-[var(--text-muted)]">
                          Meta: {s.target_reps_min != null && s.target_reps_max != null
                            ? `${s.target_reps_min}–${s.target_reps_max}`
                          : s.target_reps_target ?? s.actual_reps} reps
                        </span>
                      </div>

                      <div>
                        <label className="mb-0.5 block text-[10px] font-semibold text-[var(--text-muted)]">
                          Reps
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={s.actual_reps}
                          onChange={(e) =>
                            handleUpdateSet(s.id, {
                              actual_reps: Math.max(0, Number(e.target.value) || 0),
                            }, false)
                          }
                          onBlur={() => handleUpdateSet(s.id, { actual_reps: s.actual_reps })}
                          className="tabular-nums h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-sm font-bold text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="mb-0.5 block text-[10px] font-semibold text-[var(--text-muted)]">
                          Carga (kg)
                        </label>
                        <input
                          type="number"
                          min={0}
                          step="0.5"
                          value={s.actual_weight_kg}
                          onChange={(e) =>
                            handleUpdateSet(s.id, {
                              actual_weight_kg: Math.max(
                                0,
                                Number(e.target.value) || 0
                              ),
                            }, false)
                          }
                          onBlur={() => handleUpdateSet(s.id, { actual_weight_kg: s.actual_weight_kg })}
                          className="tabular-nums h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-sm font-bold text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
                        />
                      </div>

                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={s.completed}
                        aria-label={`Marcar série ${sIdx + 1} de ${group.exercise_name} como concluída`}
                        onClick={() =>
                          handleUpdateSet(s.id, { completed: !s.completed })
                        }
                        className={`touch-target flex h-11 w-11 items-center justify-center rounded-xl border transition-all ${
                          s.completed
                            ? 'efit-gradient border-transparent text-zinc-950 shadow-sm'
                            : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-transparent hover:border-emerald-500'
                        }`}
                      >
                        <Check className="h-5 w-5 stroke-[3]" aria-hidden="true" />
                      </button>
                      <div className="col-span-full border-t border-[var(--border-subtle)] pt-2">
                        <label htmlFor={`set-note-${s.id}`} className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                          Observação rápida <span className="font-normal">(opcional)</span>
                        </label>
                        <textarea
                          id={`set-note-${s.id}`}
                          value={s.notes ?? ''}
                          rows={1}
                          maxLength={500}
                          placeholder="Ex.: ajuste do banco, sensação ou desconforto"
                          onChange={(event) => handleUpdateSet(s.id, { notes: event.target.value }, false)}
                          onBlur={() => handleUpdateSet(s.id, { notes: s.notes ?? null })}
                          className="min-h-11 w-full resize-y scroll-mb-24 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-emerald-500 focus:outline-none"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      {/* Confirmação de cancelamento */}
      <ConfirmDialog
        open={cancelDialogOpen}
        title="Cancelar treino?"
        description="Cancelar treino? O progresso atual será perdido."
        confirmLabel="Cancelar Treino"
        cancelLabel="Continuar Treino"
        variant="danger"
        loading={cancelling}
        onCancel={() => setCancelDialogOpen(false)}
        onConfirm={() => void handleConfirmCancel()}
      />

      {/* Confirmação de finalização com séries pendentes */}
      <ConfirmDialog
        open={finishConfirmOpen}
        title="Finalizar com séries pendentes?"
        description={`Você concluiu ${completedCount} de ${totalSets} séries. Deseja encerrar o treino agora e registrar apenas as séries marcadas?`}
        confirmLabel="Finalizar Agora"
        cancelLabel="Continuar Treino"
        variant="warning"
        loading={finishing}
        onCancel={() => setFinishConfirmOpen(false)}
        onConfirm={() => void handleFinishSession()}
      />
    </div>
  );
}
