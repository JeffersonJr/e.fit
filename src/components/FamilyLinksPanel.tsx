import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Check, HeartHandshake, LoaderCircle, Mail, UserMinus, X } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import { listFamilyLinks, inviteFamilyMember, respondFamilyInvite, type FamilyLink } from '@/services/familyService';

export function FamilyLinksPanel() {
  const { userId, supabaseUser } = useAuth();
  const { showToast } = useToast();
  const [links, setLinks] = useState<FamilyLink[]>([]);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const reload = useCallback(async () => setLinks(await listFamilyLinks()), []);
  useEffect(() => { void reload().catch(() => undefined); }, [userId, reload]);

  async function onInvite(event: FormEvent) {
    event.preventDefault();
    if (!email.trim()) return;
    setBusy(true);
    try { await inviteFamilyMember(email); setEmail(''); await reload(); showToast({ type: 'success', title: 'Convite enviado', description: 'Quando a pessoa aceitar, a dieta dela poderá entrar na lista familiar.' }); }
    catch { showToast({ type: 'error', title: 'Não foi possível enviar o convite', description: 'Confira o e-mail e tente novamente.' }); }
    finally { setBusy(false); }
  }
  async function act(link: FamilyLink, action: 'accept' | 'decline' | 'revoke' | 'leave') {
    setBusy(true);
    try { await respondFamilyInvite(link.id, action); await reload(); }
    catch { showToast({ type: 'error', title: 'Não foi possível atualizar o vínculo', description: 'Tente novamente em instantes.' }); }
    finally { setBusy(false); }
  }
  const incoming = links.filter((link) => link.status === 'pending' && link.inviter_id !== userId && link.invite_email.toLowerCase() === supabaseUser?.email?.toLowerCase());
  const outgoing = links.filter((link) => link.status === 'pending' && link.inviter_id === userId);
  const accepted = links.filter((link) => link.status === 'accepted');

  return <section className="efit-surface space-y-4 rounded-2xl border p-5">
    <header className="flex items-center gap-3"><span className="rounded-xl bg-emerald-500/10 p-2 text-emerald-600"><HeartHandshake className="h-5 w-5" /></span><div><h2 className="font-bold text-[var(--text-primary)]">Lista de compras familiar</h2><p className="text-sm text-[var(--text-secondary)]">Convide até 10 pessoas para somar as dietas ativas.</p></div></header>
    <form onSubmit={(event) => void onInvite(event)} className="flex gap-2"><label className="sr-only" htmlFor="family-invite-email">E-mail do familiar</label><input id="family-invite-email" type="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="E-mail da pessoa" className="min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--text-primary)]" /><button disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white disabled:opacity-50"><Mail className="h-4 w-4" />Convidar</button></form>
    {incoming.map((link) => <div key={link.id} className="flex items-center justify-between gap-2 rounded-xl bg-[var(--bg-elevated)] p-3 text-sm"><span>Convite recebido de {link.inviter_email}</span><span className="flex gap-1"><button disabled={busy} onClick={() => void act(link,'accept')} aria-label="Aceitar convite" className="rounded-lg p-2 text-emerald-600"><Check className="h-4 w-4" /></button><button disabled={busy} onClick={() => void act(link,'decline')} aria-label="Recusar convite" className="rounded-lg p-2 text-rose-600"><X className="h-4 w-4" /></button></span></div>)}
    {outgoing.map((link) => <div key={link.id} className="flex items-center justify-between text-sm text-[var(--text-secondary)]"><span>Convite pendente · {link.invite_email}</span><button disabled={busy} onClick={() => void act(link,'revoke')} className="text-xs underline">Cancelar</button></div>)}
    {accepted.map((link) => <div key={link.id} className="flex items-center justify-between rounded-xl bg-[var(--bg-elevated)] p-3 text-sm"><span className="inline-flex items-center gap-2 text-[var(--text-primary)]"><HeartHandshake className="h-4 w-4 text-emerald-600" />{link.inviter_id === userId ? link.invite_email : link.inviter_email}</span><button disabled={busy} onClick={() => void act(link,link.inviter_id === userId ? 'revoke' : 'leave')} aria-label="Desvincular familiar" className="rounded-lg p-2 text-[var(--text-secondary)]"><UserMinus className="h-4 w-4" /></button></div>)}
    {busy && <LoaderCircle className="h-4 w-4 animate-spin text-emerald-600" aria-label="Salvando" />}
    <p className="text-xs leading-relaxed text-[var(--text-muted)]">A lista soma ingredientes das dietas ativas de quem aceitou o vínculo. Cada pessoa controla suas opções e variantes.</p>
  </section>;
}
