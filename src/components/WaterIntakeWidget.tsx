import { useEffect, useState } from 'react';
import { Droplets, LoaderCircle, Plus } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { friendlyRequestError } from '@/lib/requestErrors';
import { updateProfileWaterGoal } from '@/services/profileService';
import { addWaterIntake, getWaterIntakeToday } from '@/services/waterService';

export function WaterIntakeWidget() {
  const { userId, profile, refreshProfile } = useAuth();
  const suggested = profile?.weight_kg ? Math.round((profile.weight_kg * 30) / 250) * 250 : 2000;
  const [amount, setAmount] = useState(0); const [goal, setGoal] = useState(profile?.water_goal_ml ?? suggested);
  const [goalDraft, setGoalDraft] = useState(String(profile?.water_goal_ml ?? suggested));
  const [loading, setLoading] = useState(true); const [saving, setSaving] = useState(false); const [error, setError] = useState<string | null>(null);
  useEffect(() => { setGoal(profile?.water_goal_ml ?? suggested); setGoalDraft(String(profile?.water_goal_ml ?? suggested)); }, [profile?.water_goal_ml, suggested]);
  useEffect(() => {
    let active = true;
    if (!userId) { setLoading(false); return; }
    setLoading(true); setError(null);
    void getWaterIntakeToday(userId).then((row) => { if (active) setAmount(row.amountMl); }).catch((e) => { if (active) setError(friendlyRequestError(e, 'Não foi possível carregar o consumo de água.')); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [userId]);
  async function add(ml: number) {
    if (!userId || saving) return; setSaving(true); setError(null);
    try { const next = await addWaterIntake(userId, ml); setAmount(next.amountMl); }
    catch (e) { setError(friendlyRequestError(e, 'Não foi possível registrar a água.')); }
    finally { setSaving(false); }
  }
  async function saveGoal() {
    if (!userId || saving) return; const value = Number(goalDraft);
    if (!Number.isInteger(value) || value < 250 || value > 10000) { setError('Escolha uma meta entre 250 ml e 10.000 ml.'); return; }
    setSaving(true); setError(null);
    try { await updateProfileWaterGoal(userId, value); await refreshProfile(); setGoal(value); }
    catch (e) { setError(friendlyRequestError(e, 'Não foi possível salvar sua meta.')); }
    finally { setSaving(false); }
  }
  const percent = Math.min(100, Math.round((amount / Math.max(goal, 1)) * 100));
  return <section className="efit-surface space-y-3 rounded-3xl border p-4 sm:p-5" aria-labelledby="water-widget-title">
    <div className="flex items-start gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-sky-500/10 text-sky-600"><Droplets className="h-5 w-5"/></span><div className="min-w-0 flex-1"><h2 id="water-widget-title" className="text-sm font-extrabold text-[var(--text-primary)]">Água de hoje</h2><p className="text-xs text-[var(--text-secondary)]">{loading ? 'Carregando consumo…' : `${(amount / 1000).toFixed(2).replace('.', ',')} L de ${(goal / 1000).toFixed(2).replace('.', ',')} L`}</p></div><strong className="tabular-nums text-sm text-sky-600">{percent}%</strong></div>
    <div className="h-2 overflow-hidden rounded-full bg-[var(--bg-elevated)]"><div className="h-full rounded-full bg-gradient-to-r from-sky-500 to-cyan-400 transition-all" style={{ width: `${percent}%` }}/></div>
    <div className="flex flex-wrap gap-2"><button type="button" disabled={saving || loading} onClick={() => void add(250)} className="touch-target inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] px-3 text-xs font-bold text-[var(--text-primary)] disabled:opacity-50"><Plus className="h-3.5 w-3.5"/>250 ml</button><button type="button" disabled={saving || loading} onClick={() => void add(500)} className="touch-target inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] px-3 text-xs font-bold text-[var(--text-primary)] disabled:opacity-50"><Plus className="h-3.5 w-3.5"/>500 ml</button><label className="ml-auto flex items-center gap-1 text-[11px] text-[var(--text-muted)]">Meta <input aria-label="Meta diária de água em mililitros" type="number" min={250} max={10000} step={250} value={goalDraft} onChange={(e) => setGoalDraft(e.target.value)} className="h-9 w-20 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 text-xs text-[var(--text-primary)]"/> ml</label><button type="button" disabled={saving || Number(goalDraft) === goal} onClick={() => void saveGoal()} className="touch-target rounded-lg bg-sky-500/10 px-3 text-xs font-bold text-sky-700 disabled:opacity-50 dark:text-sky-300">{saving ? <LoaderCircle className="h-4 w-4 animate-spin"/> : 'Salvar meta'}</button></div>
    {!profile?.water_goal_ml && <p className="text-[11px] text-[var(--text-muted)]">Sugestão inicial estimada em 30 ml/kg, ou 2 L sem peso cadastrado. Ajuste conforme sua rotina e orientação profissional.</p>}
    {error && <p role="alert" className="rounded-lg bg-red-500/10 p-2 text-xs text-red-600 dark:text-red-300">{error}</p>}
  </section>;
}
