import { useEffect, useState, type FormEvent } from 'react';
import { Building2, Check, LoaderCircle, MapPin, Search, Trash2, Users, UserRound } from 'lucide-react';
import type { Profile } from '@/types';
import { useToast } from '@/hooks/useToast';
import { discoverTrainingPartners, linkInstagramGym, listMyGyms, loadMyConnections, loadSocialCounts, previewInstagramGym, saveSocialProfile, unlinkGym, type PartnerGym, type SocialPerson } from '@/services/socialService';
import type { InstagramGymPreview } from '@/services/instagramGymLookup';

const FOCUS_OPTIONS = ['Hipertrofia','Força','Resistência','Emagrecimento','Condicionamento','Mobilidade','Corrida','Iniciante'];

function GymBadge({ gym, onRemove }: { gym: PartnerGym; onRemove: () => void }) {
  const [imageFailed, setImageFailed] = useState(false);
  return <article className="flex min-w-0 items-center gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
    <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[var(--bg-surface)] text-emerald-600">
      {gym.logo_url && !imageFailed ? <img src={gym.logo_url} alt={`Logo de ${gym.display_name}`} className="h-full w-full object-cover" onError={() => setImageFailed(true)} /> : <Building2 className="h-6 w-6" aria-hidden="true" />}
    </span>
    <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{gym.display_name}</p><p className="truncate text-xs text-[var(--text-muted)]">@{gym.instagram_handle}{gym.metadata_source === 'fallback' ? ' · perfil não verificado' : ''}</p></div>
    <button type="button" onClick={onRemove} className="touch-target flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-500" aria-label={`Remover ${gym.display_name}`}><Trash2 className="h-4 w-4"/></button>
  </article>;
}

function ConnectionAvatar({ person }: { person: SocialPerson }) {
  const [failed, setFailed] = useState(false);
  return <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--bg-elevated)] text-[var(--text-muted)]">
    {person.avatar_url && !failed ? <img src={person.avatar_url} alt="" className="h-full w-full object-cover" onError={() => setFailed(true)} /> : <UserRound className="h-5 w-5" aria-hidden="true"/>}
  </span>;
}

export function ProfileSocialSettings({ userId, profile, onSaved, accountType = 'user' }: { userId: string; profile: Profile | null; onSaved: () => Promise<void>; accountType?: 'user' | 'personal' | 'student' | 'admin' }) {
  const { showToast } = useToast();
  const [city, setCity] = useState(profile?.region_city ?? '');
  const [focus, setFocus] = useState<string[]>(profile?.training_focus ?? []);
  const [visible, setVisible] = useState(profile?.social_visibility ?? true);
  const [saving, setSaving] = useState(false);
  const [handle, setHandle] = useState('');
  const [linking, setLinking] = useState(false);
  const [searchingGym, setSearchingGym] = useState(false);
  const [gymPreview, setGymPreview] = useState<InstagramGymPreview | null>(null);
  const [previewImageFailed, setPreviewImageFailed] = useState(false);
  const [gyms, setGyms] = useState<PartnerGym[]>([]);
  const [counts, setCounts] = useState({ followers: 0, following: 0 });
  const [connectionKind, setConnectionKind] = useState<'followers' | 'following' | null>(null);
  const [connections, setConnections] = useState<SocialPerson[]>([]);

  useEffect(() => { setCity(profile?.region_city ?? ''); setFocus(profile?.training_focus ?? []); setVisible(profile?.social_visibility ?? true); }, [profile?.region_city, profile?.training_focus, profile?.social_visibility]);
  useEffect(() => {
    let active = true;
    void Promise.all([listMyGyms(userId), loadSocialCounts(userId)]).then(([linked, values]) => { if (active) { setGyms(linked); setCounts(values); } }).catch(() => undefined);
    return () => { active = false; };
  }, [userId]);

  async function savePreferences(event: FormEvent) {
    event.preventDefault(); setSaving(true);
    try {
      await saveSocialProfile(userId, { region_city: city.trim() || null, training_focus: focus, social_visibility: visible });
      await onSaved();
      showToast({ type: 'success', title: 'Preferências sociais atualizadas.' });
    } catch (error) { showToast({ type: 'error', title: 'Não foi possível salvar as preferências', description: error instanceof Error ? error.message : 'Tente novamente.' }); }
    finally { setSaving(false); }
  }

  function toggleFocus(value: string) { setFocus((current) => current.includes(value) ? current.filter((item) => item !== value) : [...current, value]); }

  async function searchGym(event: FormEvent) {
    event.preventDefault(); if (!handle.trim() || searchingGym || linking) return;
    setSearchingGym(true); setGymPreview(null); setPreviewImageFailed(false);
    try {
      const preview = await previewInstagramGym(handle);
      setGymPreview(preview);
    } catch (error) { showToast({ type: 'error', title: 'Não foi possível buscar este perfil', description: error instanceof Error ? error.message : 'Confira o @handle e tente novamente.' }); }
    finally { setSearchingGym(false); }
  }

  async function confirmGymLink() {
    if (!gymPreview || linking) return;
    setLinking(true);
    try {
      const gym = await linkInstagramGym(gymPreview.instagram_handle);
      setGyms((current) => [gym, ...current.filter((item) => item.id !== gym.id)]);
      setHandle(''); setGymPreview(null);
      showToast({ type: 'success', title: 'Academia vinculada ao perfil.', description: gym.metadata_source === 'fallback' ? 'A identificação ficou salva pelo @handle; nome e logo podem sincronizar depois.' : gym.display_name });
    } catch (error) { showToast({ type: 'error', title: 'Não foi possível vincular a academia', description: error instanceof Error ? error.message : 'Confira o @handle e tente novamente.' }); }
    finally { setLinking(false); }
  }

  async function removeGym(gym: PartnerGym) {
    try { await unlinkGym(userId, gym.id); setGyms((current) => current.filter((item) => item.id !== gym.id)); }
    catch (error) { showToast({ type: 'error', title: 'Não foi possível remover a academia', description: error instanceof Error ? error.message : 'Tente novamente.' }); }
  }

  async function showConnections(kind: 'followers' | 'following') {
    const next = connectionKind === kind ? null : kind;
    setConnectionKind(next);
    if (!next) return;
    try { setConnections(await loadMyConnections(next)); }
    catch { setConnections([]); }
  }

  async function discover() {
    try {
      const people = await discoverTrainingPartners();
      showToast({ type: 'info', title: 'Parceiros parecidos', description: people.length ? `${people.length} pessoas encontradas na aba Social.` : 'Abra a aba Social para ver sugestões.' });
    } catch { showToast({ type: 'error', title: 'Não foi possível buscar parceiros agora.' }); }
  }

  return <section className="efit-surface space-y-5 rounded-3xl border p-4 sm:p-5">
    <header><div className="flex items-center gap-2 text-emerald-600"><Users className="h-4 w-4"/><h2 className="text-sm font-extrabold text-[var(--text-primary)]">Comunidade e preferências</h2></div><p className="mt-1 text-xs text-[var(--text-secondary)]">Use sua cidade, academias e focos para encontrar parceiros de treino.</p></header>
    <form onSubmit={(event) => void savePreferences(event)} className="space-y-4">
      <label className="block text-xs font-semibold text-[var(--text-secondary)]"><span className="inline-flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5"/> Cidade ou região</span><input value={city} maxLength={120} onChange={(event) => setCity(event.target.value)} placeholder="Ex.: Pinheiros, São Paulo" className="touch-target mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)]"/></label>
      {accountType !== 'personal' && <fieldset><legend className="text-xs font-semibold text-[var(--text-secondary)]">Seus focos de treino</legend><div className="mt-2 flex flex-wrap gap-2">{FOCUS_OPTIONS.map((item) => <button key={item} type="button" aria-pressed={focus.includes(item)} onClick={() => toggleFocus(item)} className={`rounded-full border px-3 py-2 text-xs font-semibold ${focus.includes(item) ? 'efit-gradient border-transparent text-zinc-950' : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'}`}>{item}</button>)}</div></fieldset>}
      <label className="flex items-start gap-3 rounded-2xl bg-[var(--bg-elevated)] p-3"><input type="checkbox" checked={visible} onChange={(event) => setVisible(event.target.checked)} className="mt-1 h-4 w-4 accent-emerald-500"/><span><span className="block text-sm font-bold">Aparecer na descoberta</span><span className="block text-xs text-[var(--text-secondary)]">Mostra nome, foto, cidade, objetivo, nível e focos a outras pessoas. Seus dados corporais e e-mail nunca são compartilhados.</span></span></label>
      <button disabled={saving} className="touch-target efit-gradient inline-flex items-center gap-2 rounded-xl px-4 text-sm font-bold text-zinc-950 disabled:opacity-60">{saving ? 'Salvando…' : <><Check className="h-4 w-4"/>Salvar preferências</>}</button>
    </form>

    <div className="border-t border-[var(--border-subtle)] pt-4">
      <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-xs font-extrabold uppercase tracking-wide text-[var(--text-secondary)]">Conexões</h3><div className="flex gap-2"><button type="button" onClick={() => void showConnections('followers')} className="rounded-xl border border-[var(--border-subtle)] px-3 py-2 text-xs font-semibold">{counts.followers} seguidores</button><button type="button" onClick={() => void showConnections('following')} className="rounded-xl border border-[var(--border-subtle)] px-3 py-2 text-xs font-semibold">{counts.following} seguindo</button></div></div>
      {connectionKind && <div className="mt-3 space-y-2">{connections.length ? connections.map((person) => <div key={person.user_id} className="flex items-center gap-3 rounded-xl border border-[var(--border-subtle)] p-2.5"><ConnectionAvatar person={person}/><div className="min-w-0"><p className="truncate text-sm font-bold">{person.name || 'Atleta e.fit'}</p><p className="truncate text-xs text-[var(--text-muted)]">{person.region_city || 'Região não informada'}{person.goal ? ` · ${person.goal.replace('_',' ')}` : ''}</p></div></div>) : <p className="py-3 text-xs text-[var(--text-muted)]">Ainda não há pessoas nesta lista.</p>}</div>}
    </div>

    <div className="border-t border-[var(--border-subtle)] pt-4">
      <div className="flex items-center justify-between gap-2"><div><h3 className="text-xs font-extrabold uppercase tracking-wide text-[var(--text-secondary)]">{accountType === 'personal' ? 'Academias onde dou aula' : 'Academias onde você treina'}</h3><p className="mt-1 text-xs text-[var(--text-muted)]">Adicione o @handle público da academia.</p></div><button type="button" onClick={() => void discover()} className="rounded-xl border border-[var(--border-subtle)] px-3 py-2 text-xs font-semibold">Ver parceiros</button></div>
      <form onSubmit={(event) => void searchGym(event)} className="mt-3 flex gap-2"><input value={handle} onChange={(event) => { setHandle(event.target.value); setGymPreview(null); }} maxLength={31} placeholder="@academia" aria-label="Handle do Instagram da academia" className="touch-target min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm"/><button disabled={searchingGym || linking || !handle.trim()} className="touch-target efit-gradient inline-flex shrink-0 items-center gap-2 rounded-xl px-4 text-sm font-bold text-zinc-950 disabled:opacity-50">{searchingGym ? <><LoaderCircle className="h-4 w-4 animate-spin"/>Buscando…</> : <><Search className="h-4 w-4"/>Buscar</>}</button></form>
      {gymPreview && <div className="mt-3 space-y-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-3" aria-label="Prévia da academia encontrada"><div className="flex items-center gap-3"><span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[var(--bg-elevated)] text-emerald-600">{gymPreview.logo_url && !previewImageFailed ? <img src={gymPreview.logo_url} alt={`Logo de ${gymPreview.display_name}`} className="h-full w-full object-cover" onError={() => setPreviewImageFailed(true)}/> : <Building2 className="h-7 w-7" aria-hidden="true"/>}</span><div className="min-w-0"><p className="truncate text-sm font-bold">{gymPreview.display_name}</p><p className="truncate text-xs text-[var(--text-muted)]">@{gymPreview.instagram_handle}{gymPreview.metadata_source === 'fallback' ? ' · perfil não verificado' : ''}</p></div></div><button type="button" disabled={linking} onClick={() => void confirmGymLink()} className="touch-target inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white disabled:opacity-60">{linking ? <><LoaderCircle className="h-4 w-4 animate-spin"/>Vinculando…</> : <><Check className="h-4 w-4"/>Confirmar e Vincular</>}</button></div>}
      <div className="mt-3 space-y-2">{gyms.map((gym) => <GymBadge key={gym.id} gym={gym} onRemove={() => void removeGym(gym)}/>)}{gyms.length === 0 && <p className="rounded-xl border border-dashed border-[var(--border-subtle)] p-4 text-center text-xs text-[var(--text-muted)]">Nenhuma academia vinculada ainda.</p>}</div>
    </div>
  </section>;
}
