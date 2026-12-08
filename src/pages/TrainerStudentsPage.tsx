import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { ArrowLeft, CalendarDays, Check, ClipboardList, Dumbbell, LoaderCircle, Pencil, Plus, Trash2, Utensils, Users, X } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { EmptyState, ErrorState } from '@/components/StateViews';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import { friendlyRequestError } from '@/lib/requestErrors';
import { deleteDiet, getActiveDiet, listDiets } from '@/services/dietService';
import { getTrainerStudentOverview, listTrainerLinks, trainerInvite, updateTrainerLink, updateTrainerLinkDetails, type TrainerStudentLink } from '@/services/professionalService';
import { deleteWorkout, listWorkouts } from '@/services/workoutService';
import type { Diet, Workout } from '@/types';

type HubTab = 'workouts' | 'diets' | 'progress';
type DeleteTarget = { type: 'workout'; item: Workout } | { type: 'diet'; item: Diet };

export function TrainerStudentsPage() {
  const { userId } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedStudentId = searchParams.get('student');
  const [links, setLinks] = useState<TrainerStudentLink[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<HubTab>('workouts');
  const [studentName, setStudentName] = useState<string | null>(null);
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [diets, setDiets] = useState<Diet[]>([]);
  const [overview, setOverview] = useState<Awaited<ReturnType<typeof getTrainerStudentOverview>> | null>(null);
  const [loadingHub, setLoadingHub] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteGoal, setInviteGoal] = useState('');
  const [inviteNote, setInviteNote] = useState('');
  const [inviteBusy, setInviteBusy] = useState(false);
  const [editingInviteId, setEditingInviteId] = useState<string | null>(null);
  const [editingInviteStatus, setEditingInviteStatus] = useState<TrainerStudentLink['status'] | null>(null);
  const [editingOriginalEmail, setEditingOriginalEmail] = useState('');

  const acceptedStudents = useMemo(
    () => links.filter((link) => link.status === 'accepted' && link.trainer_id === userId && link.student_id),
    [links, userId],
  );
  const pendingInvites = useMemo(
    () => links.filter((link) => link.status === 'pending' && link.trainer_id === userId),
    [links, userId],
  );

  const loadLinks = useCallback(async () => {
    if (!userId) return;
    setBusy(true);
    setError(null);
    try {
      setLinks(await listTrainerLinks());
    } catch (cause) {
      setError(friendlyRequestError(cause, 'Não foi possível carregar sua carteira de alunos.'));
    } finally {
      setBusy(false);
    }
  }, [userId]);

  useEffect(() => { void loadLinks(); }, [loadLinks]);

  const loadHub = useCallback(async (studentId: string) => {
    setLoadingHub(true);
    try {
      const [training, plans, activeDiet, report] = await Promise.all([
        listWorkouts(studentId), listDiets(studentId), getActiveDiet(studentId), getTrainerStudentOverview(studentId),
      ]);
      setWorkouts(training.filter((workout) => !workout.is_archived));
      setDiets(plans);
      setOverview(report);
      setStudentName(report.profile?.name ?? null);
      if (activeDiet && !plans.some((diet) => diet.id === activeDiet.id)) setDiets([activeDiet, ...plans]);
    } catch (cause) {
      showToast({ type: 'error', title: 'Não foi possível abrir o Hub do aluno', description: friendlyRequestError(cause, 'Confira o vínculo e tente novamente.') });
      setWorkouts([]); setDiets([]); setOverview(null);
    } finally {
      setLoadingHub(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (selectedStudentId && acceptedStudents.some((link) => link.student_id === selectedStudentId)) void loadHub(selectedStudentId);
  }, [acceptedStudents, loadHub, selectedStudentId]);

  async function confirmDelete() {
    if (!selectedStudentId || !deleteTarget || deleting) return;
    setDeleting(true);
    try {
      if (deleteTarget.type === 'workout') {
        await deleteWorkout(selectedStudentId, deleteTarget.item.id);
        setWorkouts((current) => current.filter((item) => item.id !== deleteTarget.item.id));
      } else {
        await deleteDiet(selectedStudentId, deleteTarget.item.id);
        setDiets((current) => current.filter((item) => item.id !== deleteTarget.item.id));
      }
      showToast({ type: 'success', title: deleteTarget.type === 'workout' ? 'Treino excluído' : 'Dieta excluída' });
      setDeleteTarget(null);
    } catch (cause) {
      showToast({ type: 'error', title: 'Não foi possível excluir', description: friendlyRequestError(cause, 'Confira sua conexão e tente novamente.') });
    } finally {
      setDeleting(false);
    }
  }

  async function submitInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inviteBusy) return;
    setInviteBusy(true);
    try {
      const isEditing = Boolean(editingInviteId);
      const details = {
        email: inviteEmail.trim(),
        studentName: inviteName.trim(),
        studentGoal: inviteGoal || null,
        initialNote: inviteNote.trim() || null,
      };
      let result: Awaited<ReturnType<typeof trainerInvite>> | null = null;
      if (!isEditing) result = await trainerInvite(details);
      else if (editingInviteStatus === 'pending' && editingInviteId) {
        result = await trainerInvite(details);
        if (details.email.toLowerCase() !== editingOriginalEmail.toLowerCase()) await updateTrainerLink(editingInviteId, 'revoke');
      } else if (editingInviteId) await updateTrainerLinkDetails(editingInviteId, details);
      await loadLinks();
      setInviteOpen(false);
      setEditingInviteId(null);
      setEditingInviteStatus(null); setEditingOriginalEmail('');
      setInviteName(''); setInviteEmail(''); setInviteGoal(''); setInviteNote('');
      if (isEditing) showToast({ type: 'success', title: 'Dados do aluno atualizados' });
      else if (result) showToast({
        type: 'success',
        title: result.accountExists ? 'Convite registrado' : 'Pré-cadastro salvo',
        description: result.accountExists
          ? 'A pessoa poderá aceitar o convite ao entrar na conta vinculada a esse e-mail.'
          : 'Esse e-mail ainda não tem uma conta ativa. O convite foi salvo para aceite quando a pessoa criar uma conta com esse e-mail.',
      });
    } catch (cause) {
      showToast({ type: 'error', title: 'Não foi possível cadastrar o aluno', description: friendlyRequestError(cause, 'Confira o nome e o e-mail e tente novamente.') });
    } finally { setInviteBusy(false); }
  }

  function openEdit(link: TrainerStudentLink) {
    setEditingInviteId(link.id); setEditingInviteStatus(link.status); setEditingOriginalEmail(link.student_email); setInviteName(link.student_name ?? ''); setInviteEmail(link.student_email);
    setInviteGoal(link.student_goal ?? ''); setInviteNote(link.initial_note ?? ''); setInviteOpen(true);
  }

  if (busy) return <div role="status" aria-label="Carregando carteira de alunos" className="efit-surface h-56 animate-pulse rounded-3xl border" />;
  if (error) return <ErrorState message={error} onRetry={() => void loadLinks()} />;

  if (selectedStudentId) {
    const student = acceptedStudents.find((link) => link.student_id === selectedStudentId);
    if (!student) return <ErrorState message="Este aluno não está mais vinculado à sua carteira." onRetry={() => navigate('/professional/students')} />;
    const selectedTab = (value: HubTab) => { setTab(value); };
    return <div className="space-y-5 pb-8">
      <button type="button" onClick={() => setSearchParams({})} className="touch-target inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] px-3 text-sm font-bold"><ArrowLeft className="h-4 w-4"/>Voltar à carteira</button>
      <header><p className="text-xs font-bold uppercase tracking-wider text-emerald-600">Hub do Aluno</p><h1 className="mt-1 break-all text-2xl font-extrabold">{studentName || student.student_email}</h1><p className="mt-1 text-sm text-[var(--text-secondary)]">Acompanhe planos, frequência e check-ins em um só lugar.</p></header>
      <nav aria-label="Seções do aluno" className="grid grid-cols-3 gap-2 rounded-2xl bg-[var(--bg-elevated)] p-1">
        <button type="button" aria-pressed={tab === 'workouts'} onClick={() => selectedTab('workouts')} className={`touch-target rounded-xl px-2 text-xs font-bold sm:text-sm ${tab === 'workouts' ? 'efit-gradient text-zinc-950' : 'text-[var(--text-secondary)]'}`}><Dumbbell className="mr-1 inline h-4 w-4"/>Treinos</button>
        <button type="button" aria-pressed={tab === 'diets'} onClick={() => selectedTab('diets')} className={`touch-target rounded-xl px-2 text-xs font-bold sm:text-sm ${tab === 'diets' ? 'efit-gradient text-zinc-950' : 'text-[var(--text-secondary)]'}`}><Utensils className="mr-1 inline h-4 w-4"/>Dietas</button>
        <button type="button" aria-pressed={tab === 'progress'} onClick={() => selectedTab('progress')} className={`touch-target rounded-xl px-1 text-[11px] font-bold sm:text-sm ${tab === 'progress' ? 'efit-gradient text-zinc-950' : 'text-[var(--text-secondary)]'}`}><CalendarDays className="mr-1 inline h-4 w-4"/><span className="sm:hidden">Evolução</span><span className="hidden sm:inline">Evolução & Check-ins</span></button>
      </nav>
      {loadingHub ? <div role="status" aria-label="Carregando Hub do aluno" className="efit-surface h-52 animate-pulse rounded-2xl border"/> : <>
        {tab === 'workouts' && <section aria-label="Treinos do aluno" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-extrabold">Treinos prescritos</h2><Link to={`/edit-workout/new?student=${selectedStudentId}`} className="touch-target inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-3 text-sm font-bold text-white"><Plus className="h-4 w-4"/>Criar novo</Link></div>
          {workouts.length === 0 ? <EmptyState icon={<Dumbbell className="h-5 w-5"/>} title="Nenhum treino cadastrado" description="Crie o primeiro treino para este aluno."/> : <div className="grid gap-3 sm:grid-cols-2">{workouts.map((workout) => <article key={workout.id} className="efit-surface space-y-3 rounded-2xl border p-4"><div><h3 className="font-extrabold">{workout.name}</h3><p className="mt-1 text-xs text-[var(--text-secondary)]">{workout.exercises.length} exercícios · {workout.estimated_duration_min} min</p></div><div className="flex flex-wrap gap-2"><Link to={`/edit-workout/${workout.id}?student=${selectedStudentId}`} className="touch-target rounded-lg border px-3 text-xs font-bold">Editar</Link><button type="button" onClick={() => setDeleteTarget({ type: 'workout', item: workout })} className="touch-target inline-flex items-center gap-1 rounded-lg border border-red-500/30 px-3 text-xs font-bold text-red-600"><Trash2 className="h-3.5 w-3.5"/>Excluir</button></div></article>)}</div>}
        </section>}
        {tab === 'diets' && <section aria-label="Dietas do aluno" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-extrabold">Planos alimentares</h2><Link to={`/diet?student=${selectedStudentId}&new_diet=1`} className="touch-target inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-3 text-sm font-bold text-white"><Plus className="h-4 w-4"/>Criar novo</Link></div>
          {diets.length === 0 ? <EmptyState icon={<Utensils className="h-5 w-5"/>} title="Nenhuma dieta cadastrada" description="Crie o primeiro plano alimentar para este aluno."/> : <div className="grid gap-3 sm:grid-cols-2">{diets.map((diet) => <article key={diet.id} className="efit-surface space-y-3 rounded-2xl border p-4"><div className="flex items-start justify-between gap-2"><div><h3 className="font-extrabold">{diet.name}</h3><p className="mt-1 text-xs text-[var(--text-secondary)]">{diet.meals.length} refeições</p></div>{diet.is_active && <span className="rounded-full bg-emerald-500/10 px-2 py-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">Ativa</span>}</div><div className="flex flex-wrap gap-2"><Link to={`/diet?student=${selectedStudentId}&edit_diet=${diet.id}`} className="touch-target rounded-lg border px-3 text-xs font-bold">Editar</Link><button type="button" onClick={() => setDeleteTarget({ type: 'diet', item: diet })} className="touch-target inline-flex items-center gap-1 rounded-lg border border-red-500/30 px-3 text-xs font-bold text-red-600"><Trash2 className="h-3.5 w-3.5"/>Excluir</button></div></article>)}</div>}
        </section>}
        {tab === 'progress' && <section aria-label="Evolução e check-ins" className="space-y-4">
          <h2 className="text-lg font-extrabold">Evolução & Check-ins</h2>
          {!overview ? <EmptyState icon={<CalendarDays className="h-5 w-5"/>} title="Ainda sem registros" description="A frequência e os check-ins aparecerão aqui conforme o aluno usar os planos."/> : <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3"><div className="efit-surface rounded-2xl border p-4"><p className="text-xs text-[var(--text-secondary)]">Aderência recente</p><strong className="mt-1 block text-2xl">{Math.round(overview.adherence)}%</strong></div><div className="efit-surface rounded-2xl border p-4"><p className="text-xs text-[var(--text-secondary)]">Último peso</p><strong className="mt-1 block text-2xl">{overview.weights.at(-1)?.weight_kg ?? '—'} <small className="text-xs">kg</small></strong></div><div className="efit-surface col-span-2 rounded-2xl border p-4 sm:col-span-1"><p className="text-xs text-[var(--text-secondary)]">Treinos registrados</p><strong className="mt-1 block text-2xl">{overview.days.reduce((sum, day) => sum + day.workouts.length, 0)}</strong></div></div>
            <div className="efit-surface rounded-2xl border p-4"><h3 className="font-bold">Frequência · últimos dias</h3><div className="mt-3 space-y-2">{overview.days.slice(0, 14).map((day) => <div key={day.date} className="flex items-center gap-3 text-xs"><span className="w-24 shrink-0">{new Date(`${day.date}T12:00:00`).toLocaleDateString('pt-BR',{weekday:'short',day:'2-digit',month:'2-digit'})}</span><span className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--bg-elevated)]"><span className="block h-full rounded-full bg-emerald-500" style={{ width: `${day.workouts.length ? 100 : 0}%` }}/></span><span className="w-20 text-right text-[var(--text-secondary)]">{day.workouts.length} treino(s)</span></div>)}</div></div>
            <div className="efit-surface rounded-2xl border p-4"><h3 className="flex items-center gap-2 font-bold"><ClipboardList className="h-4 w-4"/>Histórico de check-ins</h3>{overview.checkins.length === 0 ? <p className="mt-2 text-sm text-[var(--text-secondary)]">Nenhum check-in enviado ainda.</p> : <ul className="mt-3 space-y-2">{overview.checkins.map((checkin) => <li key={checkin.id} className="rounded-xl bg-[var(--bg-elevated)] p-3 text-sm"><p className="font-bold">{new Date(`${checkin.period_start}T12:00:00`).toLocaleDateString('pt-BR')} · {checkin.period === 'daily' ? 'Diário' : checkin.period === 'weekly' ? 'Semanal' : 'Mensal'}</p><p className="mt-1 text-xs text-[var(--text-secondary)]">Aderência {checkin.adherence ?? '—'}/5 · Bem-estar {checkin.mood ?? '—'}/5</p>{checkin.note && <p className="mt-2 text-xs">{checkin.note}</p>}</li>)}</ul>}</div>
          </>}
        </section>}
      </>}
      <ConfirmDialog open={Boolean(deleteTarget)} title={deleteTarget?.type === 'workout' ? 'Excluir treino?' : 'Excluir dieta?'} description={`Esta ação remove “${deleteTarget?.item.name ?? ''}” do plano deste aluno.`} loading={deleting} onCancel={() => setDeleteTarget(null)} onConfirm={() => void confirmDelete()}/>
    </div>;
  }

  return <div className="space-y-5 pb-8">
    <header className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wider text-emerald-600">Área do Personal</p><h1 className="mt-1 text-2xl font-extrabold">Meus Alunos</h1><p className="mt-1 text-sm text-[var(--text-secondary)]">Selecione um aluno para gerenciar planos e acompanhar sua evolução.</p></div><button type="button" onClick={() => setInviteOpen(true)} className="touch-target inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white shadow-sm"><Plus className="h-5 w-5" aria-hidden="true"/>Cadastrar aluno</button></header>
    {acceptedStudents.length === 0 && pendingInvites.length === 0 ? <EmptyState icon={<Users className="h-5 w-5"/>} title="Sua carteira está vazia" description="Cadastre um aluno para iniciar o vínculo e acompanhar seus planos." action={<button type="button" onClick={() => setInviteOpen(true)} className="touch-target inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white"><Plus className="h-4 w-4"/>Cadastrar aluno</button>}/> : <div data-testid="trainer-student-cards" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {acceptedStudents.map((student) => <article key={student.id} className="efit-surface flex min-h-28 items-center gap-3 rounded-2xl border p-4"><span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"><Check className="h-5 w-5"/></span><span className="min-w-0 flex-1"><button type="button" onClick={() => { setTab('workouts'); setStudentName(null); setSearchParams({ student: student.student_id! }); }} className="text-left"><strong className="block truncate text-sm">{student.student_name || student.student_email}</strong><span className="mt-1 block truncate text-xs text-[var(--text-secondary)]">{student.student_email} · abrir acompanhamento</span>{student.student_goal && <span className="mt-1 block text-xs text-[var(--text-muted)]">Objetivo: {student.student_goal}</span>}</button></span><span className="flex shrink-0 flex-col gap-1"><button type="button" onClick={() => openEdit(student)} aria-label={`Editar ${student.student_name || student.student_email}`} className="touch-target rounded-lg border p-2"><Pencil className="h-4 w-4"/></button><button type="button" onClick={() => void updateTrainerLink(student.id,'revoke').then(loadLinks).catch(()=>showToast({type:'error',title:'Não foi possível remover o aluno'}))} aria-label={`Remover ${student.student_name || student.student_email}`} className="touch-target rounded-lg border border-rose-500/30 p-2 text-rose-600"><Trash2 className="h-4 w-4"/></button></span></article>)}
      {pendingInvites.map((invite) => <article key={invite.id} className="efit-surface flex min-h-28 items-center gap-3 rounded-2xl border border-dashed border-amber-500/40 p-4"><span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-700 dark:text-amber-300"><Users className="h-5 w-5"/></span><span className="min-w-0 flex-1"><strong className="block truncate text-sm">{invite.student_name || invite.student_email}</strong><span className="mt-1 block truncate text-xs text-[var(--text-secondary)]">{invite.student_email}</span><span className="mt-1 block text-xs font-semibold text-amber-700 dark:text-amber-300">Aguardando aceite</span>{invite.student_goal && <span className="mt-1 block text-xs text-[var(--text-muted)]">Objetivo: {invite.student_goal}</span>}</span><span className="flex shrink-0 flex-col gap-1"><button type="button" onClick={() => openEdit(invite)} aria-label={`Editar convite para ${invite.student_email}`} className="touch-target rounded-lg border p-2"><Pencil className="h-4 w-4"/></button><button type="button" onClick={() => void updateTrainerLink(invite.id,'revoke').then(loadLinks).catch(()=>showToast({type:'error',title:'Não foi possível cancelar o convite'}))} aria-label={`Excluir convite para ${invite.student_email}`} className="touch-target rounded-lg border border-rose-500/30 p-2 text-rose-600"><Trash2 className="h-4 w-4"/></button></span></article>)}
    </div>}
    {inviteOpen && <div role="presentation" className="px-safe fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget && !inviteBusy) setInviteOpen(false); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="student-invite-title" className="efit-surface w-full max-w-lg rounded-3xl border p-5 shadow-2xl sm:p-6">
        <div className="flex items-start justify-between gap-3"><div><h2 id="student-invite-title" className="text-lg font-extrabold">{editingInviteId ? 'Editar aluno ou convite' : 'Cadastrar aluno'}</h2><p className="mt-1 text-xs text-[var(--text-secondary)]">O vínculo será ativado quando o aluno aceitar com este e-mail.</p></div><button type="button" aria-label="Fechar cadastro" disabled={inviteBusy} onClick={() => { setInviteOpen(false); setEditingInviteId(null); setEditingInviteStatus(null); }} className="touch-target rounded-xl border p-2"><X className="h-4 w-4"/></button></div>
        <form onSubmit={(event) => void submitInvite(event)} className="mt-4 space-y-3">
          <label className="block text-xs font-semibold text-[var(--text-secondary)]">Nome completo<input autoFocus required maxLength={100} value={inviteName} onChange={(event) => setInviteName(event.target.value)} autoComplete="name" placeholder="Nome e sobrenome" className="touch-target mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"/></label>
          <label className="block text-xs font-semibold text-[var(--text-secondary)]">E-mail<input required type="email" maxLength={254} disabled={Boolean(editingInviteId && acceptedStudents.some((link) => link.id === editingInviteId))} value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} autoComplete="email" placeholder="aluno@exemplo.com" className="touch-target mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)] disabled:opacity-60"/></label>
          <label className="block text-xs font-semibold text-[var(--text-secondary)]">Objetivo principal<select value={inviteGoal} onChange={(event) => setInviteGoal(event.target.value)} className="touch-target mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"><option value="">Selecionar depois</option><option value="hypertrophy">Hipertrofia</option><option value="fat_loss">Emagrecimento</option><option value="general_fitness">Condicionamento</option><option value="maintenance">Manutenção</option></select></label>
          <label className="block text-xs font-semibold text-[var(--text-secondary)]">Observação inicial <span className="font-normal">(opcional)</span><textarea maxLength={1000} rows={3} value={inviteNote} onChange={(event) => setInviteNote(event.target.value)} placeholder="Informações importantes para o primeiro contato" className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-sm text-[var(--text-primary)]"/></label>
          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end"><button type="button" disabled={inviteBusy} onClick={() => { setInviteOpen(false); setEditingInviteId(null); }} className="touch-target rounded-xl border border-[var(--border-subtle)] px-4 text-sm font-bold">Cancelar</button><button type="submit" disabled={inviteBusy} className="touch-target inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white disabled:opacity-60">{inviteBusy && <LoaderCircle className="h-4 w-4 animate-spin"/>}{editingInviteId ? 'Salvar alterações' : 'Salvar e convidar'}</button></div>
        </form>
      </section>
    </div>}
  </div>;
}
