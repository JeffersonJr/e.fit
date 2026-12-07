import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { AlertTriangle, Building2, Camera, Heart, ImagePlus, LoaderCircle, MessageCircle, Plus, RefreshCw, Send, ShieldAlert, UserRound, Users } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import { SocialFeedSkeleton } from '@/components/PageSkeletons';
import { friendlyRequestError } from '@/lib/requestErrors';
import { addSocialComment, createSocialPost, discoverTrainingPartners, followUser, listMyGyms, loadPostComments, loadSocialFeed, reportSocialContent, togglePostLike, type PartnerGym, type SocialComment, type SocialFeedPost, type SocialPerson, validateSocialText } from '@/services/socialService';

function Avatar({ src, label, size = 'h-11 w-11' }: { src: string | null; label: string; size?: string }) {
  const [failed, setFailed] = useState(false);
  return <span className={`${size} flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--bg-elevated)] text-[var(--text-muted)]`}>
    {src && !failed ? <img src={src} alt={label} className="h-full w-full object-cover" onError={() => setFailed(true)} /> : <UserRound className="h-5 w-5" aria-hidden="true"/>}
  </span>;
}

function formatPostDate(value: string) {
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

function PartnerCard({ person, onFollow }: { person: SocialPerson; onFollow: () => void }) {
  return <article className="efit-surface flex min-w-[min(82vw,19rem)] snap-start items-center gap-3 rounded-2xl border p-3 sm:min-w-0">
    <Avatar src={person.avatar_url} label="Foto do perfil"/>
    <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{person.name || 'Atleta e.fit'}</p><p className="truncate text-xs text-[var(--text-muted)]">{person.region_city || 'Região não informada'}</p><p className="mt-1 text-[10px] font-semibold text-emerald-600">{person.shared_gyms ? `${person.shared_gyms} academia(s) em comum` : person.goal ? `Objetivo semelhante: ${person.goal.replace('_',' ')}` : 'Foco de treino parecido'}</p></div>
    <button type="button" onClick={onFollow} className={`touch-target inline-flex shrink-0 items-center gap-1 rounded-xl px-3 text-xs font-bold ${person.following ? 'border border-[var(--border-subtle)] text-[var(--text-secondary)]' : 'efit-gradient text-zinc-950'}`}>{person.following ? 'Seguindo' : <><Plus className="h-3.5 w-3.5"/>Seguir</>}</button>
  </article>;
}

export function SocialPage() {
  const { userId } = useAuth();
  const { showToast } = useToast();
  const [feed, setFeed] = useState<SocialFeedPost[]>([]);
  const [partners, setPartners] = useState<SocialPerson[]>([]);
  const [gyms, setGyms] = useState<PartnerGym[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [kind, setKind] = useState<'treino' | 'dieta'>('treino');
  const [caption, setCaption] = useState('');
  const [gymId, setGymId] = useState('');
  const [photo, setPhoto] = useState<File | null>(null);
  const [posting, setPosting] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState<string | null>(null);
  const [comments, setComments] = useState<Record<string, SocialComment[]>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const previewUrl = useMemo(() => photo ? URL.createObjectURL(photo) : null, [photo]);
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  const load = useCallback(async (quiet = false) => {
    if (!userId) return;
    if (quiet) setRefreshing(true); else setLoading(true);
    setError(null);
    try {
      const [posts, people, linkedGyms] = await Promise.all([loadSocialFeed(), discoverTrainingPartners(), listMyGyms(userId)]);
      setFeed(posts); setPartners(people); setGyms(linkedGyms);
    } catch (cause) {
      setError(friendlyRequestError(cause, 'Não foi possível carregar a comunidade.', 'social-feed.load'));
    } finally { setLoading(false); setRefreshing(false); }
  }, [userId]);
  useEffect(() => { void load(); }, [load]);

  async function publish(event: FormEvent) {
    event.preventDefault();
    if (!userId || !photo || posting) return;
    const issue = validateSocialText(caption, 1000);
    if (issue) { showToast({ type: 'error', title: 'Revise sua legenda', description: issue }); return; }
    setPosting(true);
    try {
      const result = await createSocialPost(userId, { kind, caption, photo, gymId: gymId || null });
      showToast({ type: result.post.status === 'published' ? 'success' : 'info', title: result.message });
      setCaption(''); setPhoto(null); if (fileRef.current) fileRef.current.value = '';
      await load(true);
    } catch (cause) { const safeMessage = cause instanceof Error ? cause.message : 'Tente novamente em instantes.'; friendlyRequestError(cause, safeMessage, 'social.action'); showToast({ type: 'error', title: 'Não foi possível publicar', description: safeMessage }); }
    finally { setPosting(false); }
  }

  async function handleFollow(targetId: string, currentlyFollowing: boolean) {
    if (!userId || busyAction) return;
    setBusyAction(`follow-${targetId}`);
    try { await followUser(userId, targetId, currentlyFollowing); await load(true); }
    catch (cause) { showToast({ type: 'error', title: 'Não foi possível atualizar a conexão', description: friendlyRequestError(cause, 'Tente novamente em instantes.', 'social.action') }); }
    finally { setBusyAction(null); }
  }

  async function handleLike(post: SocialFeedPost) {
    if (!userId || busyAction) return;
    setBusyAction(`like-${post.id}`);
    try { await togglePostLike(userId, post.id, post.liked_by_me); setFeed((current) => current.map((item) => item.id === post.id ? { ...item, liked_by_me: !item.liked_by_me, likes_count: item.likes_count + (item.liked_by_me ? -1 : 1) } : item)); }
    catch (cause) { showToast({ type: 'error', title: 'Não foi possível curtir agora', description: friendlyRequestError(cause, 'Tente novamente em instantes.', 'social.action') }); }
    finally { setBusyAction(null); }
  }

  async function toggleComments(postId: string) {
    if (commentsOpen === postId) { setCommentsOpen(null); return; }
    setCommentsOpen(postId);
    if (comments[postId]) return;
    try { const loaded = await loadPostComments(postId); setComments((current) => ({ ...current, [postId]: loaded })); }
    catch (cause) { showToast({ type: 'error', title: 'Não foi possível carregar os comentários.', description: friendlyRequestError(cause, 'Tente novamente em instantes.', 'social.comments.load') }); }
  }

  async function sendComment(event: FormEvent, postId: string) {
    event.preventDefault();
    const body = commentDrafts[postId]?.trim() ?? '';
    if (!body || busyAction) return;
    const issue = validateSocialText(body, 500);
    if (issue) { showToast({ type: 'error', title: 'Revise seu comentário', description: issue }); return; }
    setBusyAction(`comment-${postId}`);
    try {
      const result = await addSocialComment(postId, body);
      setCommentDrafts((current) => ({ ...current, [postId]: '' }));
      showToast({ type: result.comment.status === 'published' ? 'success' : 'info', title: result.message });
      if (result.comment.status === 'published') {
        const updated = await loadPostComments(postId);
        setComments((current) => ({ ...current, [postId]: updated }));
        setFeed((current) => current.map((item) => item.id === postId ? { ...item, comments_count: item.comments_count + 1 } : item));
      }
    } catch (cause) { showToast({ type: 'error', title: 'Não foi possível comentar', description: friendlyRequestError(cause, 'Tente novamente em instantes.', 'social.action') }); }
    finally { setBusyAction(null); }
  }

  async function report(target: { postId?: string; commentId?: string }) {
    if (!userId) return;
    try { await reportSocialContent(target, 'conteudo_inadequado'); showToast({ type: 'success', title: 'Denúncia enviada', description: 'Nossa equipe vai analisar o conteúdo.' }); }
    catch (cause) { showToast({ type: 'error', title: 'Não foi possível enviar a denúncia', description: friendlyRequestError(cause, 'Tente novamente em instantes.', 'social.action') }); }
  }

  function choosePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    if (file && !['image/jpeg','image/png','image/webp'].includes(file.type)) { showToast({ type: 'error', title: 'Use uma imagem JPG, PNG ou WebP.' }); event.target.value = ''; return; }
    if (file && file.size > 10 * 1024 * 1024) { showToast({ type: 'error', title: 'A imagem pode ter no máximo 10 MB.' }); event.target.value = ''; return; }
    setPhoto(file);
  }

  return <div className="mx-auto w-full max-w-4xl space-y-5 pb-10">
    <header className="flex items-start justify-between gap-3"><div><p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-600"><Users className="h-4 w-4"/>Comunidade</p><h1 className="mt-1 text-2xl font-extrabold">Social</h1><p className="mt-1 text-sm text-[var(--text-secondary)]">Compartilhe sua jornada e encontre parceiros para treinar.</p></div><button type="button" onClick={() => void load(true)} disabled={refreshing} aria-label="Atualizar feed" className="touch-target flex items-center justify-center rounded-xl border border-[var(--border-subtle)]"><RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`}/></button></header>

    <section className="space-y-3" aria-labelledby="partners-heading"><div className="flex items-center justify-between"><div><h2 id="partners-heading" className="text-sm font-extrabold">Parceiros de treino</h2><p className="text-xs text-[var(--text-muted)]">Academias e objetivos em comum</p></div><span className="text-xs text-[var(--text-muted)]">{partners.length} sugestões</span></div>{partners.length ? <div className="horizontal-chip-list -mx-4 flex snap-x snap-mandatory gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0">{partners.map((person) => <PartnerCard key={person.user_id} person={person} onFollow={() => void handleFollow(person.user_id, Boolean(person.following))}/>)}</div> : <div className="efit-surface rounded-2xl border border-dashed p-4 text-xs text-[var(--text-muted)]">Ainda não encontramos perfis semelhantes. Adicione sua cidade, foco e academias no Perfil.</div>}</section>

    <section className="efit-surface space-y-3 rounded-3xl border p-4 sm:p-5" aria-labelledby="compose-heading"><div className="flex items-center gap-2"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600"><ImagePlus className="h-4 w-4"/></span><div><h2 id="compose-heading" className="text-sm font-extrabold">Nova publicação</h2><p className="text-xs text-[var(--text-muted)]">Foto de treino ou refeição</p></div></div>
      <form onSubmit={(event) => void publish(event)} className="space-y-3"><div className="grid gap-3 sm:grid-cols-2"><label className="text-xs font-semibold text-[var(--text-secondary)]">Assunto<select value={kind} onChange={(event) => setKind(event.target.value as 'treino'|'dieta')} className="touch-target mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm"><option value="treino">Treino</option><option value="dieta">Dieta</option></select></label><label className="text-xs font-semibold text-[var(--text-secondary)]">Academia (opcional)<select value={gymId} onChange={(event) => setGymId(event.target.value)} className="touch-target mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm"><option value="">Sem academia marcada</option>{gyms.map((gym) => <option key={gym.id} value={gym.id}>{gym.display_name}</option>)}</select></label></div>
        <textarea value={caption} onChange={(event) => setCaption(event.target.value)} maxLength={1000} rows={3} placeholder="Conte como foi seu treino ou sua refeição…" className="w-full resize-y rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"/>
        <input ref={fileRef} className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" onChange={choosePhoto}/>
        {previewUrl && <div className="relative overflow-hidden rounded-2xl"><img src={previewUrl} alt="Prévia da foto selecionada" className="max-h-72 w-full object-cover"/><button type="button" onClick={() => { setPhoto(null); if (fileRef.current) fileRef.current.value = ''; }} className="absolute top-2 right-2 rounded-full bg-black/70 px-3 py-2 text-xs font-bold text-white">Remover foto</button></div>}
        <div className="flex flex-wrap items-center justify-between gap-3"><button type="button" onClick={() => fileRef.current?.click()} className="touch-target inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] px-3 text-xs font-bold"><Camera className="h-4 w-4 text-emerald-600"/>Escolher foto</button><span className="text-xs text-[var(--text-muted)]">{caption.length}/1000</span><button disabled={posting || !photo} className="efit-gradient touch-target inline-flex items-center gap-2 rounded-xl px-4 text-sm font-bold text-zinc-950 disabled:opacity-50">{posting ? <LoaderCircle className="h-4 w-4 animate-spin"/> : <Send className="h-4 w-4"/>}{posting ? 'Enviando…' : 'Publicar'}</button></div>
      </form><p className="flex items-start gap-2 text-[11px] text-[var(--text-muted)]"><ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0"/>O texto passa por filtro de termos e pode aguardar análise. Evite compartilhar informações pessoais ou sensíveis.</p>
    </section>

    {error && <div role="alert" className="flex items-center justify-between gap-3 rounded-2xl border border-red-500/25 bg-red-500/5 p-4 text-sm text-red-600"><span>{error}</span><button type="button" onClick={() => void load()} className="shrink-0 font-bold underline">Tentar de novo</button></div>}
    <section aria-labelledby="feed-heading" className="space-y-3"><div className="flex items-center justify-between"><h2 id="feed-heading" className="text-sm font-extrabold">Publicações recentes</h2>{!loading && <span className="text-xs text-[var(--text-muted)]">{feed.length}</span>}</div>
      {loading ? <SocialFeedSkeleton /> : feed.length === 0 ? <div className="efit-surface rounded-3xl border border-dashed p-8 text-center"><Users className="mx-auto h-7 w-7 text-[var(--text-muted)]"/><p className="mt-2 text-sm font-bold">Seu feed está começando</p><p className="mt-1 text-xs text-[var(--text-secondary)]">Siga pessoas sugeridas ou compartilhe a primeira foto.</p></div> : <div className="space-y-4">{feed.map((post) => <article key={post.id} className="efit-surface overflow-hidden rounded-3xl border">
        <header className="flex items-center gap-3 p-4"><Avatar src={post.author_avatar} label="Foto do autor"/><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{post.author_name || 'Atleta e.fit'}</p><p className="flex items-center gap-1 text-[11px] text-[var(--text-muted)]"><span>{formatPostDate(post.created_at)}</span>{post.gym_name && <><span>·</span><Building2 className="h-3 w-3"/><span className="truncate">{post.gym_name}</span></>}</p></div><span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">{post.kind}</span>{userId !== post.user_id && <button type="button" disabled={busyAction === `follow-${post.user_id}`} onClick={() => void handleFollow(post.user_id, post.following)} className="rounded-lg px-2 py-2 text-xs font-bold text-emerald-600">{post.following ? 'Seguindo' : 'Seguir'}</button>}</header>
        {post.media_url ? <img src={post.media_url} alt={`Foto de ${post.kind === 'dieta' ? 'refeição' : 'treino'} publicada por ${post.author_name || 'atleta'}`} className="max-h-[34rem] w-full bg-[var(--bg-elevated)] object-cover" loading="lazy"/> : <div className="flex aspect-[4/3] items-center justify-center bg-[var(--bg-elevated)] text-[var(--text-muted)]"><ImagePlus className="h-8 w-8"/></div>}
        <div className="space-y-3 p-4"><div className="flex items-center gap-4"><button type="button" aria-pressed={post.liked_by_me} disabled={busyAction === `like-${post.id}`} onClick={() => void handleLike(post)} className={`touch-target inline-flex items-center gap-2 rounded-xl px-2 text-sm font-bold ${post.liked_by_me ? 'text-rose-500' : 'text-[var(--text-secondary)]'}`}><Heart className={`h-5 w-5 ${post.liked_by_me ? 'fill-current' : ''}`}/>{post.likes_count}</button><button type="button" onClick={() => void toggleComments(post.id)} className="touch-target inline-flex items-center gap-2 rounded-xl px-2 text-sm font-bold text-[var(--text-secondary)]"><MessageCircle className="h-5 w-5"/>{post.comments_count} comentários</button><button type="button" onClick={() => void report({ postId: post.id })} className="ml-auto inline-flex items-center gap-1 rounded-lg px-2 py-2 text-xs font-semibold text-[var(--text-muted)] hover:text-rose-500"><AlertTriangle className="h-4 w-4"/>Denunciar</button></div>
          {post.caption && <p className="whitespace-pre-wrap break-words text-sm leading-relaxed"><strong>{post.author_name || 'Atleta e.fit'}</strong> {post.caption}</p>}
          {commentsOpen === post.id && <div className="space-y-3 border-t border-[var(--border-subtle)] pt-3">{(comments[post.id] ?? []).map((comment) => <div key={comment.id} className="flex items-start gap-2"><Avatar src={comment.author_avatar} label="Foto do autor do comentário" size="h-8 w-8"/><div className="min-w-0 flex-1 rounded-xl bg-[var(--bg-elevated)] px-3 py-2"><p className="text-xs"><strong>{comment.author_name || 'Atleta'}</strong> {comment.body}</p></div><button type="button" onClick={() => void report({ commentId: comment.id })} aria-label="Denunciar comentário" className="rounded-lg p-2 text-[var(--text-muted)] hover:text-rose-500"><AlertTriangle className="h-4 w-4"/></button></div>)}<form onSubmit={(event) => void sendComment(event, post.id)} className="flex gap-2"><input value={commentDrafts[post.id] ?? ''} onChange={(event) => setCommentDrafts((current) => ({ ...current, [post.id]: event.target.value }))} maxLength={500} placeholder="Escreva um comentário…" className="touch-target min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm"/><button disabled={!commentDrafts[post.id]?.trim() || busyAction === `comment-${post.id}`} className="touch-target efit-gradient flex items-center justify-center rounded-xl px-3 text-zinc-950" aria-label="Enviar comentário"><Send className="h-4 w-4"/></button></form></div>}
        </div>
      </article>)}</div>}
    </section>
  </div>;
}
