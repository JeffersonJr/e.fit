import { useCallback, useEffect, useRef, useState } from 'react';
import { Droplets } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { friendlyRequestError } from '@/lib/requestErrors';
import { getWaterIntakeToday, setWaterIntakeToday } from '@/services/waterService';

const SAVE_DEBOUNCE_MS = 450;

export function WaterIntakeWidget() {
  const { userId, profile } = useAuth();
  const suggested = profile?.weight_kg ? Math.round((profile.weight_kg * 30) / 250) * 250 : 2000;
  const [amount, setAmount] = useState(0);
  const [goal, setGoal] = useState(profile?.water_goal_ml ?? suggested);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState('');
  const latestAmount = useRef(0);
  const saveTimer = useRef<number | null>(null);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => { setGoal(profile?.water_goal_ml ?? suggested); }, [profile?.water_goal_ml, suggested]);

  useEffect(() => {
    let active = true;
    if (!userId) { setLoading(false); return () => { active = false; }; }
    setLoading(true); setError(null);
    void getWaterIntakeToday(userId)
      .then((row) => { if (active) { latestAmount.current = row.amountMl; setAmount(row.amountMl); } })
      .catch((cause) => { if (active) setError(friendlyRequestError(cause, 'Não foi possível carregar o consumo de água.')); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [userId]);

  useEffect(() => () => { if (saveTimer.current !== null) window.clearTimeout(saveTimer.current); }, []);

  const persistAmount = useCallback((value: number) => {
    if (!userId) return;
    setSaving(true); setError(null); setSaveMessage('Salvando consumo…');
    saveQueue.current = saveQueue.current.catch(() => undefined).then(async () => {
      try {
        const saved = await setWaterIntakeToday(userId, value);
        if (latestAmount.current === value) {
          latestAmount.current = saved.amountMl;
          setAmount(saved.amountMl);
          setSaveMessage('Consumo salvo');
        }
      } catch (cause) {
        if (latestAmount.current === value) {
          setError(friendlyRequestError(cause, 'Não foi possível salvar o consumo de água.'));
          setSaveMessage('');
        }
      } finally {
        if (latestAmount.current === value) setSaving(false);
      }
    });
  }, [userId]);

  function queueAmount(value: number, commit = false) {
    const normalized = Math.max(0, Math.min(goal, Math.round(value)));
    latestAmount.current = normalized;
    setAmount(normalized);
    setSaveMessage('');
    if (saveTimer.current !== null) window.clearTimeout(saveTimer.current);
    if (commit) persistAmount(normalized);
    else saveTimer.current = window.setTimeout(() => persistAmount(normalized), SAVE_DEBOUNCE_MS);
  }

  const percent = Math.min(100, Math.round((amount / Math.max(goal, 1)) * 100));
  return <section className="efit-surface space-y-3 rounded-3xl border p-4 sm:p-5" aria-labelledby="water-widget-title">
    <div className="flex items-start gap-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-sky-500/10 text-sky-600"><Droplets className="h-5 w-5" aria-hidden="true"/></span>
      <div className="min-w-0 flex-1">
        <h2 id="water-widget-title" className="text-sm font-extrabold text-[var(--text-primary)]">Água de hoje</h2>
        <p className="text-xs text-[var(--text-secondary)]">{loading ? 'Carregando consumo…' : `${amount} ml de ${goal} ml`}</p>
      </div>
      <strong className="tabular-nums text-sm text-sky-600">{percent}%</strong>
    </div>
    <label htmlFor="water-intake-slider" className="block text-xs font-semibold text-[var(--text-secondary)]">Ajuste quanto você bebeu hoje</label>
    <input
      id="water-intake-slider"
      aria-label="Consumo de água hoje"
      aria-valuetext={`${amount} mililitros de ${goal} mililitros`}
      type="range"
      min={0}
      max={goal}
      step={1}
      value={Math.min(amount, goal)}
      disabled={loading || !userId}
      onChange={(event) => queueAmount(Number(event.target.value))}
      onPointerUp={(event) => { if (saveTimer.current !== null) window.clearTimeout(saveTimer.current); queueAmount(Number(event.currentTarget.value), true); }}
      onKeyUp={(event) => { if (event.key.startsWith('Arrow') || event.key === 'Home' || event.key === 'End') queueAmount(Number(event.currentTarget.value), true); }}
      onBlur={(event) => { if (saveTimer.current !== null) window.clearTimeout(saveTimer.current); queueAmount(Number(event.currentTarget.value), true); }}
      style={{ background: `linear-gradient(to right, #00B2FF ${percent}%, var(--bg-elevated) ${percent}%)` }}
      className="h-2 w-full cursor-pointer appearance-none rounded-full accent-sky-500 disabled:cursor-wait disabled:opacity-60"
    />
    <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]"><span>0 ml</span><span>Meta {goal} ml · Ajuste no Perfil</span></div>
    {(saving || saveMessage) && <p role="status" className="text-[11px] text-[var(--text-muted)]">{saving ? 'Salvando consumo…' : saveMessage}</p>}
    {error && <p role="alert" className="rounded-lg bg-red-500/10 p-2 text-xs text-red-600 dark:text-red-300">{error}</p>}
  </section>;
}
