import { useEffect, useState, type FormEvent } from 'react';
import { Award, Copy, Gift, Link2, Share2, UserPlus } from 'lucide-react';
import { useToast } from '@/hooks/useToast';
import { buildReferralSignupUrl, createMemberReferral, getMemberReferralSummary } from '@/services/referralService';

export function ReferralInvitePanel() {
  const { showToast } = useToast();
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [accepted, setAccepted] = useState(0);
  const [pending, setPending] = useState(0);
  const [busy, setBusy] = useState(false);
  const inviteUrl = token ? buildReferralSignupUrl(window.location.origin, token) : '';

  async function refresh() {
    try { const summary = await getMemberReferralSummary(); setAccepted(summary.accepted); setPending(summary.pending); }
    catch { /* Invitation area remains usable if summary is temporarily unavailable. */ }
  }
  useEffect(() => { void refresh(); }, []);

  async function createInvite(event: FormEvent) {
    event.preventDefault(); if (busy || !email.trim()) return;
    setBusy(true);
    try { setToken(await createMemberReferral(email)); setEmail(''); await refresh(); showToast({ type: 'success', title: 'Convite pronto', description: 'Compartilhe o link para a pessoa criar a conta e ativar o vínculo.' }); }
    catch { showToast({ type: 'error', title: 'Não foi possível criar o convite', description: 'Confira o e-mail e tente novamente.' }); }
    finally { setBusy(false); }
  }

  async function copyLink() {
    try { await navigator.clipboard.writeText(inviteUrl); showToast({ type: 'success', title: 'Link copiado' }); }
    catch { showToast({ type: 'error', title: 'Não foi possível copiar o link', description: 'Selecione e copie o endereço exibido.' }); }
  }

  async function shareLink() {
    if (navigator.share) {
      try { await navigator.share({ title: 'Convite e.fit', text: 'Vamos cuidar da saúde juntos no e.fit?', url: inviteUrl }); return; }
      catch { /* fall through to the copy action */ }
    }
    await copyLink();
  }

  return <section className="efit-surface space-y-3 rounded-2xl border p-4 sm:p-5" aria-labelledby="member-invite-title">
    <header className="flex items-start gap-3"><span className="rounded-xl bg-violet-500/10 p-2 text-violet-600"><Gift className="h-5 w-5"/></span><div><h2 id="member-invite-title" className="text-sm font-extrabold">Convide alguém para o e.fit</h2><p className="mt-1 text-xs text-[var(--text-secondary)]">Convide novos membros por e-mail ou compartilhe um link pessoal.</p></div></header>
    <form onSubmit={(event) => void createInvite(event)} className="flex gap-2"><label className="sr-only" htmlFor="member-referral-email">E-mail de quem deseja convidar</label><input id="member-referral-email" type="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="E-mail de quem deseja convidar" className="touch-target min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm"/><button disabled={busy} className="touch-target inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 text-sm font-bold text-white disabled:opacity-50"><UserPlus className="h-4 w-4"/>Gerar convite</button></form>
    {inviteUrl && <div className="space-y-2 rounded-xl bg-[var(--bg-elevated)] p-3"><label htmlFor="member-referral-url" className="text-xs font-semibold text-[var(--text-secondary)]">Link do convite<input id="member-referral-url" readOnly value={inviteUrl} className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 text-xs"/></label><div className="flex gap-2"><button type="button" onClick={() => void copyLink()} className="touch-target inline-flex items-center gap-2 rounded-lg border px-3 text-xs font-bold"><Copy className="h-3.5 w-3.5"/>Copiar</button><button type="button" onClick={() => void shareLink()} className="touch-target inline-flex items-center gap-2 rounded-lg border px-3 text-xs font-bold"><Share2 className="h-3.5 w-3.5"/>Compartilhar</button></div></div>}
    <p className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]"><Link2 className="h-4 w-4"/>{pending} convite(s) aguardando cadastro · {accepted} aceito(s)</p>
    {accepted > 0 && <p className="inline-flex items-center gap-2 rounded-full bg-amber-500/10 px-3 py-2 text-xs font-bold text-amber-700 dark:text-amber-300"><Award className="h-4 w-4"/>Selo Conector e.fit desbloqueado por indicar membros ativos</p>}
  </section>;
}
