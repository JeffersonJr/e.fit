import {
  ArrowLeft,
  Award,
  Check,
  CheckCircle2,
  Clock,
  Flame,
  History,
  ImageDown,
  ImagePlus,
  Minus,
  Pause,
  Play,
  Plus,
  SkipForward,
  Share2,
  Timer,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { SET_TYPE_OPTIONS } from '@/components/ExerciseSetRow';
import { ErrorState, LoadingState } from '@/components/StateViews';
import { useAuth } from '@/hooks/useAuth';
import { useTheme, type ResolvedTheme } from '@/hooks/useTheme';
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
  updateWorkout,
  type CreateWorkoutInput,
  type PreviousExerciseLoad,
} from '@/services/workoutService';
import type { SessionSet, WorkoutSession } from '@/types';
import { recordStreakAction } from '@/services/streakService';

function formatTimer(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

type SummaryShareMode = 'card' | 'photo';
type SummaryImageAction = 'download' | 'share' | 'overlay' | 'background';
interface StoryOverlayPosition { x: number; y: number }

function isLocalDevelopmentHost(): boolean {
  // Vite's LAN URL must also expose development-only workout previews on phones/tablets.
  return import.meta.env.DEV;
}

function createMockCompletedSummary(userId: string): { session: WorkoutSession; prs: PersonalRecord[] } {
  const completedAt = new Date().toISOString();
  const startedAt = new Date(Date.now() - 55 * 60 * 1000 - 24_000).toISOString();
  const sessionId = 'dev-summary-session';
  const exerciseData = [
    { name: 'Supino reto', muscle: 'Peitoral', loads: [[60, 10], [70, 8], [80, 6]] },
    { name: 'Agachamento livre', muscle: 'Quadríceps', loads: [[80, 10], [100, 8], [110, 6]] },
    { name: 'Remada baixa', muscle: 'Costas', loads: [[55, 12], [60, 10], [65, 8]] },
  ];
  const sets: SessionSet[] = exerciseData.flatMap((exercise, exerciseIndex) => exercise.loads.map(([weight, reps], setIndex) => ({
    id: `dev-summary-set-${exerciseIndex}-${setIndex}`,
    session_id: sessionId,
    workout_set_id: null,
    workout_exercise_id: `dev-summary-exercise-${exerciseIndex}`,
    exercise_name: exercise.name,
    muscle_group: exercise.muscle,
    set_type: 'work',
    order_index: exerciseIndex * 3 + setIndex,
    actual_reps: reps,
    target_reps_target: reps,
    target_reps_min: null,
    target_reps_max: null,
    actual_weight_kg: weight,
    completed: true,
    rest_seconds: 90,
    notes: null,
  })));
  const totalVolume = sets.reduce((sum, set) => sum + set.actual_reps * set.actual_weight_kg, 0);
  return {
    session: {
      id: sessionId,
      user_id: userId,
      workout_id: null,
      workout_name: 'Força · Full Body',
      started_at: startedAt,
      completed_at: completedAt,
      duration_seconds: 55 * 60 + 24,
      status: 'completed',
      total_volume_kg: totalVolume,
      rpe_overall: 8,
      notes: null,
      sets,
      created_at: completedAt,
    },
    prs: [
      { exercise_name: 'Supino reto', weight_kg: 80, reps: 6, previous_best_kg: 77.5 },
      { exercise_name: 'Agachamento livre', weight_kg: 110, reps: 6, previous_best_kg: 105 },
    ],
  };
}

function loadImageSource(source: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Não foi possível abrir a foto selecionada.'));
    image.src = source;
  });
}

function createSummaryImage(session: WorkoutSession, prs: PersonalRecord[], theme: ResolvedTheme): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    const footerLineY = Math.max(1588, 1210 + Math.max(0, prs.length - 1) * 38 + 64);
    canvas.height = Math.max(1920, footerLineY + 332);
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
    const dark = theme === 'dark';
    const colors = dark
      ? { bgStart: '#09090b', bgEnd: '#111827', surface: '#111a28', border: '#263448', text: '#f8fafc', muted: '#aab5c4', label: '#93a4b8', tile: '#1b2738', record: '#27351e', recordText: '#bef264', footer: '#8492a6' }
      : { bgStart: '#f8fafc', bgEnd: '#e2e8f0', surface: '#ffffff', border: '#dbe4ee', text: '#0f172a', muted: '#475569', label: '#64748b', tile: '#f1f5f9', record: '#ecfccb', recordText: '#4d7c0f', footer: '#64748b' };
    const background = context.createLinearGradient(0, 0, 1080, canvas.height);
    background.addColorStop(0, colors.bgStart);
    background.addColorStop(1, colors.bgEnd);
    context.fillStyle = background;
    context.fillRect(0, 0, canvas.width, canvas.height);

    const accent = context.createLinearGradient(100, 0, 980, 0);
    accent.addColorStop(0, '#a3e635');
    accent.addColorStop(0.55, '#34d399');
    accent.addColorStop(1, '#22d3ee');
    roundedRect(56, 72, 968, canvas.height - 144, 48);
    context.shadowColor = dark ? 'rgba(0,0,0,.28)' : 'rgba(15,23,42,.12)';
    context.shadowBlur = dark ? 24 : 34;
    context.shadowOffsetY = 14;
    context.fillStyle = colors.surface;
    context.fill();
    context.shadowColor = 'transparent';
    context.shadowBlur = 0;
    context.shadowOffsetY = 0;
    context.strokeStyle = colors.border;
    context.lineWidth = 3;
    context.stroke();
    roundedRect(112, 148, 12, 92, 6);
    context.fillStyle = accent;
    context.fill();

    context.textAlign = 'left';
    context.fillStyle = colors.border;
    context.fillRect(112, 286, 856, 2);

    roundedRect(112, 334, 370, 58, 29);
    context.fillStyle = dark ? '#064e3b' : '#d1fae5';
    context.fill();
    context.fillStyle = dark ? '#a7f3d0' : '#047857';
    context.font = '800 22px system-ui, sans-serif';
    context.fillText('TREINO CONCLUÍDO', 138, 371);
    context.fillStyle = colors.text;
    context.font = '800 57px system-ui, sans-serif';
    let title = session.workout_name;
    while (context.measureText(title).width > 840 && title.length > 8) title = `${title.slice(0, -2)}…`;
    context.fillText(title, 112, 474);
    context.fillStyle = colors.muted;
    context.font = '500 25px system-ui, sans-serif';
    const completedAt = session.completed_at ?? session.started_at;
    context.fillText(new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long' }).format(new Date(completedAt)), 112, 568);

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
      const x = 112 + column * 440;
      const y = 640 + row * 214;
      roundedRect(x, y, 416, 178, 26);
      context.fillStyle = colors.tile;
      context.fill();
      context.fillStyle = colors.label;
      context.font = '700 21px system-ui, sans-serif';
      context.fillText(stat.label, x + 30, y + 56);
      context.fillStyle = index === 1 ? '#059669' : colors.text;
      context.font = '800 48px ui-monospace, SFMono-Regular, Menlo, monospace';
      let statValue = stat.value;
      while (context.measureText(statValue).width > 356 && statValue.length > 5) statValue = `${statValue.slice(0, -2)}…`;
      context.fillText(statValue, x + 30, y + 124);
    });

    if (prs.length > 0) {
      const recordBoxHeight = Math.max(352, 1210 + Math.max(0, prs.length - 1) * 38 + 36 - 1092);
      roundedRect(112, 1092, 856, recordBoxHeight, 28);
      context.fillStyle = colors.record;
      context.fill();
      context.fillStyle = colors.recordText;
      context.font = '800 27px system-ui, sans-serif';
      context.fillText(`RECORDES PESSOAIS · ${prs.length}`, 148, 1148);
      context.fillStyle = colors.text;
      context.font = '600 19px system-ui, sans-serif';
      prs.forEach((pr, index) => context.fillText(`${pr.exercise_name} · ${pr.weight_kg} kg × ${pr.reps}`, 148, 1200 + index * 38));
    } else {
      roundedRect(112, 1092, 856, 226, 28);
      context.fillStyle = colors.tile;
      context.fill();
      context.fillStyle = '#059669';
      context.font = '800 27px system-ui, sans-serif';
      context.fillText('CADA SÉRIE CONTA', 148, 1152);
      context.fillStyle = colors.muted;
      context.font = '500 23px system-ui, sans-serif';
      context.fillText('Seu próximo recorde começa com', 148, 1210);
      context.fillText('a consistência de hoje.', 148, 1248);
    }

    context.fillStyle = colors.border;
    context.fillRect(112, footerLineY, 856, 2);
    context.fillStyle = colors.footer;
    context.font = '600 26px system-ui, sans-serif';
    context.textAlign = 'center';
    context.fillText('Consistência se constrói treino a treino.', 540, footerLineY + 84);
    const logo = new Image();
    logo.onload = () => {
      context.drawImage(logo, 150, 132, 390, 133);
      canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Não foi possível exportar o resumo.')), 'image/png');
    };
    logo.onerror = () => reject(new Error('Não foi possível carregar a logo do e.fit para a imagem.'));
    logo.src = theme === 'dark' ? '/logos/efit white.svg' : '/logos/efit oficial.svg';
  });
}

async function createStoryOverlayImage(
  session: WorkoutSession,
  prs: PersonalRecord[],
  photoUrl: string | null,
  position: StoryOverlayPosition,
  scale: number
): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1920;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Não foi possível gerar a camada Stories neste dispositivo.');

  if (photoUrl) {
    const photo = await loadImageSource(photoUrl);
    const scale = Math.max(canvas.width / photo.width, canvas.height / photo.height);
    const width = photo.width * scale;
    const height = photo.height * scale;
    context.drawImage(photo, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
  }

  const cardWidth = 840;
  const cardHeight = prs.length <= 2 ? 840 : 840 + (prs.length - 2) * 44;
  const scaledWidth = cardWidth * scale;
  const scaledHeight = cardHeight * scale;
  const left = Math.min(canvas.width - scaledWidth - 48, Math.max(48, position.x * canvas.width - scaledWidth / 2));
  const top = Math.min(canvas.height - scaledHeight - 100, Math.max(48, position.y * canvas.height));
  context.translate(left, top);
  context.scale(scale, scale);
  context.translate(-left, -top);
  const roundedRect = (x: number, y: number, width: number, height: number, radius: number) => {
    context.beginPath();
    if (typeof context.roundRect === 'function') context.roundRect(x, y, width, height, radius);
    else {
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
  roundedRect(left, top, cardWidth, cardHeight, 44);
  context.fillStyle = 'rgba(3, 10, 22, 0.6)';
  context.fill();
  context.strokeStyle = 'rgba(255,255,255,0.24)';
  context.lineWidth = 2;
  context.stroke();

  const accent = context.createLinearGradient(left + 40, top, left + cardWidth - 40, top);
  accent.addColorStop(0, '#a3e635');
  accent.addColorStop(0.55, '#34d399');
  accent.addColorStop(1, '#22d3ee');
  roundedRect(left + 44, top + 42, 12, 80, 6);
  context.fillStyle = accent;
  context.fill();

  context.textAlign = 'left';
  const logo = await loadImageSource('/logos/efit white.svg');
  context.drawImage(logo, left + 82, top + 30, 300, 102);

  roundedRect(left + 44, top + 152, 340, 50, 25);
  context.fillStyle = 'rgba(16,185,129,.24)';
  context.fill();
  context.fillStyle = '#a7f3d0';
  context.font = '800 18px system-ui, sans-serif';
  context.fillText('TREINO CONCLUÍDO', left + 68, top + 184);

  context.fillStyle = '#ffffff';
  context.font = '800 44px system-ui, sans-serif';
  let workoutTitle = session.workout_name;
  while (context.measureText(workoutTitle).width > cardWidth - 100 && workoutTitle.length > 8) workoutTitle = `${workoutTitle.slice(0, -2)}…`;
  context.fillText(workoutTitle, left + 44, top + 268);
  context.fillStyle = '#cbd5e1';
  context.font = '500 20px system-ui, sans-serif';
  context.fillText(new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium' }).format(new Date(session.completed_at ?? session.started_at)), left + 44, top + 310);

  const completedSets = session.sets.filter((set) => set.completed);
  const exerciseCount = new Set(completedSets.map((set) => set.exercise_name)).size;
  const metrics = [
    { label: 'DURAÇÃO', value: formatTimer(session.duration_seconds) },
    { label: 'VOLUME', value: `${Math.round(session.total_volume_kg).toLocaleString('pt-BR')} kg` },
    { label: 'EXERCÍCIOS', value: String(exerciseCount) },
    { label: 'SÉRIES', value: `${completedSets.length}/${session.sets.length}` },
  ];
  metrics.forEach((metric, index) => {
    const x = left + 44 + (index % 2) * 370;
    const y = top + 360 + Math.floor(index / 2) * 132;
    roundedRect(x, y, 320, 112, 20);
    context.fillStyle = 'rgba(255,255,255,.10)';
    context.fill();
    context.fillStyle = '#a7f3d0';
    context.font = '700 16px system-ui, sans-serif';
    context.fillText(metric.label, x + 22, y + 36);
    context.fillStyle = index === 1 ? '#a3e635' : '#ffffff';
    context.font = '800 34px ui-monospace, SFMono-Regular, Menlo, monospace';
    context.fillText(metric.value, x + 22, y + 80);
  });

  if (prs.length > 0) {
    context.fillStyle = '#bef264';
    context.font = '800 18px system-ui, sans-serif';
    context.fillText(`RECORDES PESSOAIS · ${prs.length}`, left + 44, top + 672);
    context.fillStyle = '#f8fafc';
    context.font = '600 17px system-ui, sans-serif';
    prs.forEach((pr, index) => {
      const prName = pr.exercise_name.length > 54 ? `${pr.exercise_name.slice(0, 53)}…` : pr.exercise_name;
      context.fillText(`${prName} · ${pr.weight_kg} kg × ${pr.reps} reps`, left + 44, top + 714 + index * 40);
    });
  } else {
    context.fillStyle = '#a7f3d0';
    context.font = '700 18px system-ui, sans-serif';
    context.fillText('Consistência se constrói treino a treino.', left + 44, top + 690);
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Não foi possível exportar o Story.')), 'image/png');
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
  const { theme, resolvedTheme } = useTheme();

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
  const [progressionUndo, setProgressionUndo] = useState<{ workoutId: string; workoutName: string; before: CreateWorkoutInput; changedCount: number; saving: boolean } | null>(null);
  const [summaryImageAction, setSummaryImageAction] = useState<SummaryImageAction | null>(null);
  const [summaryShareMode, setSummaryShareMode] = useState<SummaryShareMode>('photo');
  const [storyPhotoUrl, setStoryPhotoUrl] = useState<string | null>(null);
  const [storyPhotoFile, setStoryPhotoFile] = useState<File | null>(null);
  const [storyOverlayPosition, setStoryOverlayPosition] = useState<StoryOverlayPosition>({ x: 0.5, y: 0.28 });
  const [storyOverlayScale, setStoryOverlayScale] = useState(1);
  const storyPreviewRef = useRef<HTMLDivElement>(null);
  const draggingOverlay = useRef(false);
  const dragOffset = useRef<StoryOverlayPosition | null>(null);

  const isDevSummaryRoute = import.meta.env.DEV && isLocalDevelopmentHost() && id === 'dev-summary';

  useEffect(() => () => {
    if (storyPhotoUrl) URL.revokeObjectURL(storyPhotoUrl);
  }, [storyPhotoUrl]);

  const initSession = useCallback(async () => {
    if (!userId || !id) return;
    setLoading(true);
    setError(null);
    if (id === 'dev-summary' && isLocalDevelopmentHost()) {
      const mock = createMockCompletedSummary(userId);
      setPreviousLoads({});
      setSession(mock.session);
      setSummaryData(mock);
      setSummaryNotes('Ótima sessão. Aumentar a carga no próximo treino.');
      setLoading(false);
      return;
    }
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
      if (!isDevSummaryRoute) {
        void recordStreakAction(userId, 'workout').catch((streakError) => {
          showToast({ type: 'error', title: 'Treino salvo; não foi possível atualizar a ofensiva.', description: streakError instanceof Error ? streakError.message : 'Tente novamente mais tarde.' });
        });
        if (session.workout_id) {
          try {
            const workout = await getWorkoutById(userId, session.workout_id);
            if (workout) {
              const before: CreateWorkoutInput = {
                name: workout.name, description: workout.description,
                estimated_duration_min: workout.estimated_duration_min,
                source: workout.source, tags: workout.tags,
                exercises: workout.exercises.map((ex) => ({
                  exercise_id: ex.exercise_id, exercise_name: ex.exercise_name,
                  muscle_group: ex.muscle_group, notes: ex.notes,
                  sets: ex.sets.map((set) => ({
                    set_type: set.set_type, target_reps: set.target_reps,
                    target_reps_min: set.target_reps_min ?? null,
                    target_reps_max: set.target_reps_max ?? null,
                    target_weight_kg: set.target_weight_kg, rest_seconds: set.rest_seconds,
                    rpe_target: set.rpe_target, rir_target: set.rir_target ?? null,
                    tempo_under_tension: set.tempo_under_tension ?? null, notes: set.notes,
                  })),
                })),
              };
              let changedCount = 0;
              const exercises = before.exercises.map((exercise, exerciseIndex) => ({
                ...exercise,
                sets: exercise.sets.map((prescription, setIndex) => {
                  const setId = workout.exercises[exerciseIndex]?.sets[setIndex]?.id;
                  const actual = result.session.sets.find((set) => set.completed && set.workout_set_id === setId);
                  if (!actual) return prescription;
                  const min = actual.target_reps_min ?? actual.target_reps_target ?? prescription.target_reps;
                  const max = actual.target_reps_max ?? actual.target_reps_target ?? prescription.target_reps;
                  if (actual.actual_reps > max) {
                    changedCount += 1;
                    return { ...prescription, target_reps: max, target_reps_min: max, target_reps_max: Math.max(max + 1, actual.actual_reps), target_weight_kg: Math.max(prescription.target_weight_kg, actual.actual_weight_kg) };
                  }
                  if (actual.actual_reps < min && actual.actual_weight_kg > 0 && prescription.target_weight_kg > 0) {
                    changedCount += 1;
                    const reduced = Math.round((prescription.target_weight_kg * 0.95) * 2) / 2;
                    return { ...prescription, target_weight_kg: Math.max(0, reduced) };
                  }
                  if (actual.actual_weight_kg > prescription.target_weight_kg + 0.01 && actual.actual_reps >= min) {
                    changedCount += 1;
                    return { ...prescription, target_weight_kg: actual.actual_weight_kg };
                  }
                  return prescription;
                }),
              }));
              if (changedCount > 0) {
                await updateWorkout(userId, workout.id, { ...before, exercises });
                setProgressionUndo({ workoutId: workout.id, workoutName: workout.name, before, changedCount, saving: false });
              }
            }
          } catch (progressError) {
            showToast({ type: 'error', title: 'Treino salvo; ajuste automático não aplicado.', description: progressError instanceof Error ? progressError.message : 'Você pode ajustar a prescrição manualmente.' });
          }
        }
      }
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

  async function undoProgression() {
    if (!userId || !progressionUndo || progressionUndo.saving) return;
    const snapshot = progressionUndo; setProgressionUndo({ ...snapshot, saving: true });
    try {
      await updateWorkout(userId, snapshot.workoutId, snapshot.before);
      setProgressionUndo(null);
      showToast({ type: 'success', title: 'Prescrição anterior restaurada.' });
    } catch (cause) {
      setProgressionUndo({ ...snapshot, saving: false });
      showToast({ type: 'error', title: 'Não foi possível desfazer o ajuste.', description: cause instanceof Error ? cause.message : 'Tente novamente.' });
    }
  }

  async function handleSaveSummaryNotes() {
    if (!userId || !summaryData || savingNotes) return;
    if (isDevSummaryRoute) {
      setSummaryData((previous) => previous ? {
        ...previous,
        session: { ...previous.session, notes: summaryNotes.trim() || null },
      } : null);
      showToast({ type: 'info', title: 'Observação atualizada nesta prévia local.' });
      return;
    }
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

  function moveStoryOverlay(event: ReactPointerEvent<HTMLDivElement>) {
    if (!draggingOverlay.current || !storyPreviewRef.current) return;
    const bounds = storyPreviewRef.current.getBoundingClientRect();
    const prCount = summaryData?.prs.length ?? 0;
    const cardHeightRatio = prCount <= 2 ? 1 : (840 + (prCount - 2) * 44) / 840;
    const widthRatio = 0.78 * storyOverlayScale;
    const heightRatio = (bounds.width / bounds.height) * widthRatio * cardHeightRatio;
    const maxTop = Math.max(0.025, 1 - heightRatio - 0.02);
    const pointerX = (event.clientX - bounds.left) / bounds.width;
    const pointerY = (event.clientY - bounds.top) / bounds.height;
    const offset = dragOffset.current ?? { x: 0, y: 0 };
    setStoryOverlayPosition({
      x: Math.min(1 - widthRatio / 2, Math.max(widthRatio / 2, pointerX - offset.x)),
      y: Math.min(maxTop, Math.max(0.025, pointerY - offset.y)),
    });
  }

  function startStoryOverlayDrag(event: ReactPointerEvent<HTMLDivElement>) {
    if (!(event.target as HTMLElement).closest('[data-story-overlay]')) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    draggingOverlay.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragOffset.current = {
      x: (event.clientX - bounds.left) / bounds.width - storyOverlayPosition.x,
      y: (event.clientY - bounds.top) / bounds.height - storyOverlayPosition.y,
    };
  }

  function stopStoryOverlayDrag() {
    draggingOverlay.current = false;
    dragOffset.current = null;
  }

  function handleStoryPhotoSelected(event: React.ChangeEvent<HTMLInputElement>) {
    const photo = event.target.files?.[0];
    if (!photo) return;
    if (!photo.type.startsWith('image/')) {
      showToast({ type: 'error', title: 'Selecione um arquivo de imagem.' });
      return;
    }
    setStoryPhotoUrl(URL.createObjectURL(photo));
    setStoryPhotoFile(photo);
    setSummaryShareMode('photo');
    setStoryOverlayPosition({ x: 0.5, y: 0.28 });
  }

  function getSummaryFileName(data: NonNullable<typeof summaryData>, suffix: 'card' | 'story' | 'photo' | 'composite', extension = 'png') {
    const date = new Date(data.session.completed_at ?? data.session.started_at).toISOString().slice(0, 10);
    const workout = data.session.workout_name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    return `e-fit-resumo-${workout}-${date}-${suffix}.${extension}`;
  }

  async function handleSummaryImage(action: SummaryImageAction) {
    if (!summaryData || summaryImageAction) return;
    setSummaryImageAction(action);
    try {
      const imageTheme = theme === 'system'
        ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
        : resolvedTheme;
      const isPhotoMode = summaryShareMode === 'photo';
      const photoExtension = storyPhotoFile?.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
      const assets: Array<{ blob: Blob; fileName: string }> = [];

      if (action === 'background') {
        if (!storyPhotoFile) throw new Error('Escolha uma imagem de fundo primeiro.');
        assets.push({ blob: storyPhotoFile, fileName: getSummaryFileName(summaryData, 'photo', photoExtension) });
      } else if (action === 'overlay') {
        const overlay = await createStoryOverlayImage(
          summaryData.session,
          summaryData.prs,
          null,
          storyOverlayPosition,
          storyOverlayScale
        );
        assets.push({ blob: overlay, fileName: getSummaryFileName(summaryData, 'story') });
      } else if (isPhotoMode) {
        if (!storyPhotoUrl) throw new Error('Escolha uma imagem de fundo para compor o Story.');
        const composite = await createStoryOverlayImage(
          summaryData.session,
          summaryData.prs,
          storyPhotoUrl,
          storyOverlayPosition,
          storyOverlayScale
        );
        assets.push({ blob: composite, fileName: getSummaryFileName(summaryData, 'composite') });
      } else {
        assets.push({
          blob: await createSummaryImage(summaryData.session, summaryData.prs, imageTheme),
          fileName: getSummaryFileName(summaryData, 'card'),
        });
      }

      if (Capacitor.isNativePlatform()) {
        const fileUris = await Promise.all(assets.map((asset) => writeSummaryImageToCache(asset.blob, asset.fileName)));
        await Share.share({
          title: `Resumo do treino: ${summaryData.session.workout_name}`,
          text: `Treino concluído no e.fit · ${summaryData.session.workout_name} · ${Math.round(summaryData.session.total_volume_kg)} kg. Compartilhe no Instagram Stories, WhatsApp ou outro app.`,
          files: fileUris,
          dialogTitle: action === 'share' ? 'Compartilhar Story' : action === 'background' ? 'Salvar imagem de fundo' : action === 'overlay' ? 'Salvar card PNG transparente' : isPhotoMode ? 'Salvar imagem composta' : 'Salvar card e.fit',
        });
        showToast({
          type: 'success',
          title: action === 'share' ? 'Story pronto para compartilhar' : action === 'background' ? 'Imagem de fundo pronta' : action === 'overlay' ? 'Card PNG pronto' : isPhotoMode ? 'Imagem composta pronta' : 'Imagem pronta para salvar',
          description: action === 'share' ? 'Escolha Instagram Stories, WhatsApp ou outro app disponível.' : action === 'background' ? 'A imagem original foi aberta no menu para salvar ou enviar.' : action === 'overlay' ? 'O card transparente foi aberto no menu para salvar.' : 'A foto e o card foram unidos em uma imagem Stories.',
        });
        return;
      }

      const files = assets.map((asset) => new File([asset.blob], asset.fileName, { type: asset.blob.type || 'image/png' }));
      if (action === 'share') {
        if (!navigator.share || !navigator.canShare?.({ files })) {
          showToast({
            type: 'error',
            title: 'Compartilhamento não disponível neste navegador',
            description: 'Abra o e.fit em um navegador ou app que permita compartilhar imagens para enviar ao Instagram Stories ou WhatsApp.',
          });
          return;
        }
        await navigator.share({
          title: `Resumo do treino: ${summaryData.session.workout_name}`,
          text: isPhotoMode
            ? 'Meu treino concluído no e.fit. Compartilhe este Story no Instagram ou WhatsApp.'
            : 'Treino concluído no e.fit. Compartilhe no Instagram Stories, WhatsApp ou outro app.',
          files,
        });
        showToast({ type: 'success', title: 'Story compartilhado' });
        return;
      }

      for (const asset of assets) {
        const url = URL.createObjectURL(asset.blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = asset.fileName;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      }
      showToast({
        type: 'success',
        title: action === 'background' ? 'Imagem de fundo baixada' : action === 'overlay' ? 'Card PNG baixado' : 'Imagem baixada',
        description: action === 'download' && isPhotoMode ? 'A foto de fundo e o card foram unidos em uma única imagem.' : undefined,
      });
    } catch (err) {
      if (
        (err instanceof Error && /cancel|dismiss/i.test(err.message)) ||
        (err instanceof DOMException && err.name === 'AbortError')
      ) return;
      showToast({
        type: 'error',
        title: action === 'share' ? 'Não foi possível compartilhar' : 'Não foi possível salvar a imagem',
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
    const photoOverlayIsSquare = summaryData.prs.length <= 2;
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
          {isDevSummaryRoute && (
            <span className="mt-2 inline-flex rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-[10px] font-bold text-amber-600 dark:text-amber-300">
              Prévia local de desenvolvimento · não grava sessão
            </span>
          )}
          {progressionUndo && <div className="mt-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-4 text-left"><p className="text-sm font-bold text-[var(--text-primary)]">Prescrição ajustada para a próxima vez</p><p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">{progressionUndo.changedCount} série(s) de “{progressionUndo.workoutName}” ajustadas conforme o resultado. Repetições acima da faixa elevam a meta; carga maior executada pode virar a nova referência; desempenho abaixo do mínimo reduz a carga em 5%.</p><button type="button" disabled={progressionUndo.saving} onClick={() => void undoProgression()} className="touch-target mt-3 rounded-xl border border-[var(--border-subtle)] px-3 text-xs font-bold text-[var(--text-primary)] disabled:opacity-50">{progressionUndo.saving ? 'Restaurando…' : 'Desfazer ajuste'}</button></div>}

          <div className="mt-5 text-left">
            {summaryShareMode === 'photo' && (
              <div className="mt-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[var(--text-primary)]">Sua foto de fundo</p>
                    <p className="mt-0.5 text-[10px] leading-relaxed text-[var(--text-muted)]">A foto e o card PNG serão arquivos separados para você usar a foto como fundo e mover somente a camada no Story.</p>
                  </div>
                  <label className="touch-target inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-bold text-[var(--text-primary)]">
                    <ImagePlus className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                    {storyPhotoUrl ? 'Trocar foto' : 'Escolher foto'}
                    <input type="file" accept="image/*" className="sr-only" onChange={handleStoryPhotoSelected} />
                  </label>
                  {storyPhotoUrl && (
                    <button type="button" onClick={() => { setStoryPhotoUrl(null); setStoryPhotoFile(null); }} className="touch-target rounded-lg px-2 text-xs font-semibold text-[var(--text-muted)] hover:text-red-500">Remover foto</button>
                  )}
                </div>

                <label className="mt-3 block">
                  <span className="flex items-center justify-between gap-2 text-[10px] font-semibold text-[var(--text-secondary)]">
                    <span>Tamanho do card de dados</span>
                    <span className="tabular-nums">{Math.round(storyOverlayScale * 100)}%</span>
                  </span>
                  <input
                    type="range"
                    min="60"
                    max="100"
                    step="5"
                    value={Math.round(storyOverlayScale * 100)}
                    onChange={(event) => setStoryOverlayScale(Number(event.target.value) / 100)}
                    className="mt-1.5 h-5 w-full accent-emerald-500"
                    aria-label="Tamanho do card de dados sobre a foto"
                  />
                </label>

                <div
                  ref={storyPreviewRef}
                  className="relative mx-auto mt-3 aspect-[9/16] w-full max-w-[15rem] touch-none overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-gradient-to-br from-slate-700 via-slate-900 to-emerald-950"
                  style={storyPhotoUrl ? { backgroundImage: `url(${storyPhotoUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' } : undefined}
                  onPointerDown={(event) => {
                    startStoryOverlayDrag(event);
                  }}
                  onPointerMove={moveStoryOverlay}
                  onPointerUp={stopStoryOverlayDrag}
                  onPointerCancel={stopStoryOverlayDrag}
                  aria-label="Prévia do Story; arraste o bloco para reposicionar"
                >
                  <div
                    className={`absolute w-[78%] rounded-2xl border border-white/20 bg-slate-950/60 p-2.5 text-left text-white shadow-2xl backdrop-blur-md ${photoOverlayIsSquare ? 'aspect-square' : ''}`}
                    style={{ left: `${storyOverlayPosition.x * 100}%`, top: `${storyOverlayPosition.y * 100}%`, transform: `translateX(-50%) scale(${storyOverlayScale})`, transformOrigin: 'top center' }}
                    data-story-overlay="true"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <img src="/logos/efit white.svg" alt="e.fit, powered by evolves" className="h-6 w-auto max-w-[58%] object-contain object-left" />
                      <span className="rounded-full bg-emerald-400/20 px-1.5 py-1 text-[7px] font-extrabold text-emerald-200">CONCLUÍDO</span>
                    </div>
                    <p className="mt-2 truncate text-[10px] font-extrabold">{summaryData.session.workout_name}</p>
                    <p className="text-[7px] text-slate-300">{new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium' }).format(completedDate)}</p>
                    <div className="mt-1.5 grid grid-cols-2 gap-1 text-[7px]">
                      <span className="rounded-md bg-white/10 p-1">Duração <b className="block tabular-nums text-[9px]">{formatTimer(summaryData.session.duration_seconds)}</b></span>
                      <span className="rounded-md bg-white/10 p-1">Volume <b className="block tabular-nums text-[9px] text-lime-300">{Math.round(summaryData.session.total_volume_kg)} kg</b></span>
                      <span className="rounded-md bg-white/10 p-1">Exercícios <b className="block tabular-nums text-[9px]">{doneExercisesCount}</b></span>
                      <span className="rounded-md bg-white/10 p-1">Séries <b className="block tabular-nums text-[9px]">{doneSetsCount}/{summaryData.session.sets.length}</b></span>
                    </div>
                    {summaryData.prs.length > 0 ? (
                      <div className="mt-1.5 min-h-0 flex-1 overflow-y-auto">
                        <p className="text-[7px] font-extrabold text-lime-200">RECORDES PESSOAIS · {summaryData.prs.length}</p>
                        {summaryData.prs.map((pr) => <p key={pr.exercise_name} className="mt-0.5 truncate text-[7px] font-semibold">{pr.exercise_name} · {pr.weight_kg} kg × {pr.reps}</p>)}
                      </div>
                    ) : <p className="mt-1.5 text-[7px] font-bold text-emerald-200">Consistência se constrói treino a treino.</p>}
                  </div>
                </div>
                <p className="mt-2 text-center text-[10px] leading-relaxed text-[var(--text-muted)]">
                  {storyPhotoUrl ? `A foto será exportada em Stories 9:16; o card de dados fica ${photoOverlayIsSquare ? 'quadrado porque todas as informações cabem' : 'retangular para acomodar todos os recordes'}. Arraste para posicionar.` : `A camada PNG transparente fica ${photoOverlayIsSquare ? 'quadrada' : 'retangular para incluir todos os recordes'}. Arraste para posicionar.`}
                </p>
              </div>
            )}
          </div>

          {summaryShareMode === 'card' ? (
            <div className="mt-5 grid gap-2 sm:grid-cols-2">
              <button type="button" disabled={summaryImageAction !== null} onClick={() => void handleSummaryImage('download')} className="touch-target inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 text-sm font-bold text-[var(--text-primary)] hover:border-emerald-500/40 disabled:opacity-60">
                <ImageDown className="h-4 w-4" aria-hidden="true" />
                {summaryImageAction === 'download' ? 'Preparando card…' : 'Baixar card'}
              </button>
              <button type="button" disabled={summaryImageAction !== null} onClick={() => void handleSummaryImage('share')} className="touch-target efit-gradient inline-flex items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold text-zinc-950 disabled:opacity-60">
                <Share2 className="h-4 w-4" aria-hidden="true" />
                {summaryImageAction === 'share' ? 'Preparando compartilhamento…' : 'Compartilhar card'}
              </button>
              <p className="text-center text-[10px] leading-relaxed text-[var(--text-muted)] sm:col-span-2">Baixa ou compartilha o resumo vertical completo do treino.</p>
            </div>
          ) : (
            <div className="mt-5 space-y-3">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
                <button type="button" disabled={summaryImageAction !== null || !storyPhotoFile} onClick={() => void handleSummaryImage('background')} className="touch-target inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-sm font-bold text-[var(--text-primary)] disabled:opacity-50">
                  <ImageDown className="h-4 w-4" aria-hidden="true" />
                  {summaryImageAction === 'background' ? 'Preparando imagem…' : 'Baixar imagem de fundo'}
                </button>
                <p className="mt-1.5 text-center text-[10px] leading-relaxed text-[var(--text-muted)]">Baixa somente a foto original, sem os dados do treino.</p>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
                <button type="button" disabled={summaryImageAction !== null} onClick={() => void handleSummaryImage('overlay')} className="touch-target inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-sm font-bold text-[var(--text-primary)] disabled:opacity-60">
                  <ImageDown className="h-4 w-4" aria-hidden="true" />
                  {summaryImageAction === 'overlay' ? 'Preparando PNG…' : 'Baixar card PNG'}
                </button>
                <p className="mt-1.5 text-center text-[10px] leading-relaxed text-[var(--text-muted)]">Baixa somente os dados e a logo com fundo transparente, para sobrepor no Story.</p>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
                <button type="button" disabled={summaryImageAction !== null || !storyPhotoFile} onClick={() => void handleSummaryImage('download')} className="touch-target inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-sm font-bold text-[var(--text-primary)] disabled:opacity-50">
                  <ImageDown className="h-4 w-4" aria-hidden="true" />
                  {summaryImageAction === 'download' ? 'Compondo imagem…' : 'Baixar ambos'}
                </button>
                <p className="mt-1.5 text-center text-[10px] leading-relaxed text-[var(--text-muted)]">Combina a foto e o card em uma única imagem vertical 9:16.</p>
              </div>
              <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3">
                <button type="button" disabled={summaryImageAction !== null || !storyPhotoFile} onClick={() => void handleSummaryImage('share')} className="touch-target efit-gradient inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold text-zinc-950 disabled:opacity-50">
                  <Share2 className="h-4 w-4" aria-hidden="true" />
                  {summaryImageAction === 'share' ? 'Abrindo redes sociais…' : 'Compartilhar Story'}
                </button>
                <p className="mt-1.5 text-center text-[10px] leading-relaxed text-[var(--text-muted)]">Abre o menu de compartilhamento com a imagem composta para escolher Instagram Stories, WhatsApp ou outro app.</p>
              </div>
              {!storyPhotoFile && <p className="text-center text-[10px] text-[var(--text-muted)]">Escolha uma foto acima para baixar a foto ou a composição, e para compartilhar o Story.</p>}
            </div>
          )}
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
