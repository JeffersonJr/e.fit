import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, Clipboard, Download, FileJson, LoaderCircle, Upload } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { createWorkout, type CreateWorkoutInput } from '@/services/workoutService';
import { saveDiet, type SaveDietInput } from '@/services/dietService';
import { matchNutritionFood, scaleNutrition } from '@/data/nutritionLibrary';

type PlanKind = 'workout' | 'diet' | 'both';
type ImportedPlan = { type: PlanKind; workout?: CreateWorkoutInput; diet?: SaveDietInput };
type DietVariant = SaveDietInput['meals'][number]['ingredients'][number]['variants'][number];
function selectedDietVariants(diet: SaveDietInput) {
  const chosen = new Map<string, { meal: SaveDietInput['meals'][number]; rank: number }>();
  diet.meals.forEach((meal) => {
    const match = meal.name.match(/^(.+?)\s*-\s*Opção\s+([a-z]|\d+)$/i);
    const key = match ? match[1].trim().toLocaleLowerCase('pt-BR') : `${meal.name}:${meal.time}`;
    const rank = match ? (/^\d+$/.test(match[2]) ? Number(match[2]) : match[2].toUpperCase().charCodeAt(0) - 64) : 0;
    const current = chosen.get(key);
    if (!current || rank < current.rank) chosen.set(key, { meal, rank });
  });
  return [...chosen.values()].map(({ meal }) => meal);
}
function variantMacros(variant: DietVariant) { return { calories: variant.calories, protein: variant.protein_g, carbs: variant.carbs_g, fat: variant.fat_g }; }
function sumDietMacros(diet: SaveDietInput, meals = selectedDietVariants(diet)) {
  return meals.reduce((sum, meal) => meal.ingredients.reduce((mealSum, ingredient) => {
    const variant = ingredient.variants.find((item) => item.is_default) ?? ingredient.variants[0];
    if (!variant) return mealSum;
    const macros = variantMacros(variant);
    return { calories: mealSum.calories + macros.calories, protein: mealSum.protein + macros.protein, carbs: mealSum.carbs + macros.carbs, fat: mealSum.fat + macros.fat };
  }, sum), { calories: 0, protein: 0, carbs: 0, fat: 0 });
}
function missingMacroItems(diet: SaveDietInput) {
  return diet.meals.flatMap((meal) => meal.ingredients.flatMap((ingredient) => ingredient.variants.filter((variant) => variant.calories === 0 && variant.protein_g === 0 && variant.carbs_g === 0 && variant.fat_g === 0 && !matchNutritionFood(variant.name, variant.unit)).map((variant) => `${meal.name}: ${variant.name}`)));
}
function unresolvedImportedMacros(raw: string) {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isObj(parsed) || !isObj(parsed.diet) || !Array.isArray(parsed.diet.meals)) return [];
    return parsed.diet.meals.flatMap((meal, mealIndex) => {
      if (!isObj(meal) || !Array.isArray(meal.ingredients)) return [];
      return meal.ingredients.flatMap((ingredient) => {
        if (!isObj(ingredient) || !Array.isArray(ingredient.variants)) return [];
        return ingredient.variants.flatMap((variant) => {
          if (!isObj(variant) || typeof variant.name !== 'string') return [];
          const missing = ['calories', 'protein_g', 'carbs_g', 'fat_g'].some((key) => variant[key] == null);
          return missing && !matchNutritionFood(variant.name, variant.unit as 'g' | 'ml' | 'un' | 'col')
            ? [`${typeof meal.name === 'string' ? meal.name : `Refeição ${mealIndex + 1}`}: ${variant.name}`]
            : [];
        });
      });
    });
  } catch { return []; }
}
const SAMPLE = {
  type: 'both' as const,
  workout: { name: 'Treino exemplo', description: 'Plano de demonstração', estimated_duration_min: 45, tags: ['Peito'], exercises: [{ exercise_name: 'Supino reto', muscle_group: 'Peito', sets: [{ set_type: 'work', target_reps: 8, target_reps_min: 6, target_reps_max: 8, target_weight_kg: 40, rest_seconds: 90, rpe_target: 7 }] }] },
  diet: { name: 'Dieta exemplo', description: 'Plano de demonstração', meals: [{ name: 'Almoço - Opção A', time: '12:00', icon: 'utensils', notes: null, training_days_only: false, ingredients: [{ category: 'Proteínas', variants: [{ name: 'Frango grelhado', quantity: 150, unit: 'g', is_default: true }] }] }] },
};
const isObj = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const str = (v: unknown, label: string, max = 120): string => { if (typeof v !== 'string' || !v.trim() || v.trim().length > max) throw new Error(`${label}: informe um texto de 1 a ${max} caracteres.`); return v.trim(); };
const num = (v: unknown, label: string, min = 0, max = 100000): number => { const n = Number(v); if (!Number.isFinite(n) || n < min || n > max) throw new Error(`${label}: informe um número entre ${min} e ${max}.`); return n; };
function parsePlan(raw: string, kind: PlanKind): ImportedPlan {
  if (raw.length > 1_000_000) throw new Error('O arquivo ultrapassa o limite de 1 MB.');
  let parsed: unknown; try { parsed = JSON.parse(raw); } catch { throw new Error('O conteúdo não é um JSON válido. Confira as vírgulas e aspas.'); }
  if (!isObj(parsed)) throw new Error('O arquivo deve conter um objeto JSON.');
  const type = parsed.type;
  if (type !== kind) throw new Error(`O tipo no arquivo deve ser "${kind}" para corresponder à opção escolhida.`);
  const result: ImportedPlan = { type: kind };
  if (kind !== 'diet') {
    const w = parsed.workout;
    if (!isObj(w) || !Array.isArray(w.exercises) || !w.exercises.length || w.exercises.length > 50) throw new Error('Treino: inclua de 1 a 50 exercícios.');
    result.workout = { name: str(w.name, 'Nome do treino', 80), description: typeof w.description === 'string' ? w.description.slice(0, 500) : null, estimated_duration_min: num(w.estimated_duration_min, 'Duração', 1, 600), source: 'custom', tags: Array.isArray(w.tags) ? w.tags.slice(0, 20).map((x) => str(x, 'Grupo muscular', 40)) : [], exercises: w.exercises.map((entry, i) => {
      if (!isObj(entry) || !Array.isArray(entry.sets) || !entry.sets.length || entry.sets.length > 30) throw new Error(`Exercício ${i + 1}: inclua de 1 a 30 séries.`);
      return { exercise_name: str(entry.exercise_name, `Exercício ${i + 1}`, 100), muscle_group: str(entry.muscle_group, `Grupo do exercício ${i + 1}`, 50), notes: typeof entry.notes === 'string' ? entry.notes.slice(0, 500) : null, sets: entry.sets.map((s, j) => {
        if (!isObj(s)) throw new Error(`Série ${j + 1} do exercício ${i + 1} inválida.`);
        const reps = num(s.target_reps, 'Repetições', 1, 100); const min = s.target_reps_min == null ? null : num(s.target_reps_min, 'Repetições mínimas', 1, 100); const max = s.target_reps_max == null ? null : num(s.target_reps_max, 'Repetições máximas', 1, 100);
        if ((min != null || max != null) && (min == null || max == null || min > max)) throw new Error(`Faixa de repetições inválida no exercício ${i + 1}.`);
        const setType = s.set_type ?? 'work'; if (!['warmup', 'feeder', 'work', 'top'].includes(String(setType))) throw new Error('Tipo de série inválido. Use warmup, feeder, work ou top.');
        return { set_type: setType as 'warmup' | 'feeder' | 'work' | 'top', target_reps: reps, target_reps_min: min, target_reps_max: max, target_weight_kg: num(s.target_weight_kg ?? 0, 'Carga'), rest_seconds: num(s.rest_seconds ?? 90, 'Descanso', 0, 3600), rpe_target: s.rpe_target == null ? null : num(s.rpe_target, 'RPE', 1, 10), rir_target: null, tempo_under_tension: null, notes: typeof s.notes === 'string' ? s.notes.slice(0, 300) : null };
      }) };
    }) };
  }
  if (kind !== 'workout') {
    const d = parsed.diet;
    if (!isObj(d) || !Array.isArray(d.meals) || !d.meals.length || d.meals.length > 20) throw new Error('Dieta: inclua de 1 a 20 refeições.');
    result.diet = { name: str(d.name, 'Nome da dieta', 80), description: typeof d.description === 'string' ? d.description.slice(0, 500) : null, meals: d.meals.map((m, mi) => {
      if (!isObj(m) || !Array.isArray(m.ingredients) || !m.ingredients.length || m.ingredients.length > 30) throw new Error(`Refeição ${mi + 1}: inclua ingredientes válidos.`);
      const time = str(m.time, `Horário da refeição ${mi + 1}`, 5); if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error(`Use o horário HH:MM na refeição ${mi + 1}.`);
      return { name: str(m.name, `Refeição ${mi + 1}`, 100), time, icon: typeof m.icon === 'string' ? m.icon.slice(0, 40) : 'utensils', notes: typeof m.notes === 'string' ? m.notes.slice(0, 500) : null, training_days_only: Boolean(m.training_days_only), ingredients: m.ingredients.map((ing, ii) => {
        if (!isObj(ing) || !Array.isArray(ing.variants) || !ing.variants.length || ing.variants.length > 10) throw new Error(`Ingrediente ${ii + 1} da refeição ${mi + 1}: inclua variantes.`);
        return { category: str(ing.category, 'Categoria do ingrediente', 60), variants: ing.variants.map((v, vi) => {
          if (!isObj(v)) throw new Error('Variante de ingrediente inválida.'); const unit = v.unit;
          if (!['g', 'ml', 'un', 'col'].includes(String(unit))) throw new Error('Unidade inválida. Use g, ml, un ou col.');
          const name = str(v.name, `Ingrediente ${ii + 1}`, 100);
          const quantity = num(v.quantity, 'Quantidade', 0.01);
          const reference = matchNutritionFood(name, unit as 'g' | 'ml' | 'un' | 'col');
          const calculated = reference ? scaleNutrition(reference, quantity, unit as 'g' | 'ml' | 'un' | 'col') : null;
          const macro = (key: 'calories' | 'protein_g' | 'carbs_g' | 'fat_g', label: string) => {
            const value = v[key];
            return value == null && calculated ? calculated[key] : num(value ?? 0, label);
          };
          return { name, quantity, unit: unit as 'g' | 'ml' | 'un' | 'col', calories: macro('calories', 'Calorias'), protein_g: macro('protein_g', 'Proteínas'), carbs_g: macro('carbs_g', 'Carboidratos'), fat_g: macro('fat_g', 'Gorduras'), is_default: Boolean(v.is_default) || vi === 0 };
        }) };
      }) };
    }) };
  }
  return result;
}

export function ImportPlanPage() {
  const { userId } = useAuth(); const navigate = useNavigate();
  const [kind, setKind] = useState<PlanKind>('workout'); const [raw, setRaw] = useState(''); const [fileName, setFileName] = useState(''); const [error, setError] = useState<string | null>(null); const [saving, setSaving] = useState(false); const [saved, setSaved] = useState(false); const [partialSave, setPartialSave] = useState(false); const [macroReviewWarnings, setMacroReviewWarnings] = useState<string[]>([]);
  const preview = useMemo(() => { if (!raw.trim()) return null; try { return parsePlan(raw, kind); } catch { return null; } }, [raw, kind]);
  function validate() { try { const warnings = unresolvedImportedMacros(raw); const plan = parsePlan(raw, kind); setMacroReviewWarnings(warnings); setRaw(JSON.stringify(plan, null, 2)); setError(null); setSaved(false); setPartialSave(false); } catch (e) { setError(e instanceof Error ? e.message : 'Não foi possível validar o arquivo.'); } }
  function downloadTemplate() { const template = { ...SAMPLE, type: kind, ...(kind === 'workout' ? { diet: undefined } : {}), ...(kind === 'diet' ? { workout: undefined } : {}) }; const blob = new Blob([JSON.stringify(template, null, 2)], { type: 'application/json' }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = `template-efit-${kind}.json`; a.click(); URL.revokeObjectURL(url); }
  async function save() {
    if (!userId || saving || partialSave) return;
    let plan: ImportedPlan; try { plan = parsePlan(raw, kind); } catch (e) { setError(e instanceof Error ? e.message : 'Revise os dados.'); return; }
    setSaving(true); setError(null);
    try {
      if (plan.type === 'workout') { const workout = await createWorkout(userId, plan.workout!); navigate(`/workout/${workout.id}`); return; }
      if (plan.type === 'diet') { await saveDiet(userId, plan.diet!); setSaved(true); return; }
      // Ambos são gravados somente após a confirmação explícita nesta tela.
      const workout = await createWorkout(userId, plan.workout!);
      try { await saveDiet(userId, plan.diet!); } catch (cause) { setPartialSave(true); setError(`O treino "${workout.name}" foi salvo, mas a dieta não foi concluída. Evite confirmar novamente para não duplicar o treino; revise a dieta manualmente em Dieta. ${cause instanceof Error ? cause.message : ''}`); return; }
      setSaved(true);
    } catch (e) { setError(e instanceof Error ? e.message : 'Não foi possível salvar o plano.'); }
    finally { setSaving(false); }
  }
  return <main className="mx-auto w-full max-w-4xl space-y-5 pb-8">
    <header><p className="text-xs font-bold uppercase tracking-wider text-emerald-600">Importação de plano</p><h1 className="mt-1 text-2xl font-extrabold text-[var(--text-primary)]">Importar Treino, Dieta ou Ambos</h1><p className="mt-1 text-sm text-[var(--text-secondary)]">Use um arquivo JSON ou cole o conteúdo. Nada será salvo até você confirmar.</p></header>
    <section className="efit-surface space-y-4 rounded-3xl border p-4 sm:p-5">
      <div className="grid grid-cols-3 gap-2">{(['workout', 'diet', 'both'] as const).map((v) => <button key={v} type="button" onClick={() => { setKind(v); setError(null); setSaved(false); }} aria-pressed={kind === v} className={`touch-target rounded-xl border px-2 text-xs font-bold ${kind === v ? 'efit-gradient border-transparent text-zinc-950' : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'}`}>{v === 'workout' ? 'Treino' : v === 'diet' ? 'Dieta' : 'Ambos'}</button>)}</div>
      <div className="flex flex-wrap gap-2"><button type="button" onClick={downloadTemplate} className="touch-target inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] px-3 text-xs font-bold text-[var(--text-primary)]"><Download className="h-4 w-4"/>Baixar template</button><label className="touch-target inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-subtle)] px-3 text-xs font-bold text-[var(--text-primary)]"><Upload className="h-4 w-4"/>Escolher JSON<input type="file" accept=".json,application/json" className="sr-only" onChange={async (e) => { const file = e.target.files?.[0]; e.target.value=''; if (!file) return; if (file.size > 1_000_000) { setError('O arquivo ultrapassa o limite de 1 MB.'); return; } setFileName(file.name); setRaw(await file.text()); setError(null); setSaved(false); setPartialSave(false); }}/></label>{fileName && <span className="self-center text-xs text-[var(--text-muted)]">{fileName}</span>}</div>
      <p className="text-xs leading-relaxed text-[var(--text-secondary)]">Formato esperado: JSON com <code>type</code> e os blocos <code>workout</code> e/ou <code>diet</code>. O template inclui um exemplo completo de cada estrutura; as unidades de ingredientes aceitas são g, ml, un e col. Após validar, os macros encontrados são preenchidos no JSON acima e podem ser ajustados antes de confirmar.</p>
      <label htmlFor="plan-json" className="block text-xs font-semibold text-[var(--text-secondary)]">Conteúdo JSON</label><textarea id="plan-json" rows={14} value={raw} onChange={(e) => { setRaw(e.target.value); setError(null); setSaved(false); setPartialSave(false); }} placeholder="Cole aqui o JSON do seu plano" className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 font-mono text-xs text-[var(--text-primary)]" />
      <button type="button" onClick={validate} disabled={!raw.trim()} className="touch-target inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] px-4 text-xs font-bold text-[var(--text-primary)] disabled:opacity-50"><Clipboard className="h-4 w-4"/>Validar e ver prévia</button>
      {error && <p role="alert" className="rounded-xl bg-red-500/10 p-3 text-sm text-red-600 dark:text-red-300">{error}</p>}
      {preview && <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-4"><h2 className="flex items-center gap-2 font-extrabold text-[var(--text-primary)]"><FileJson className="h-4 w-4 text-emerald-500"/>Prévia validada</h2><div className="mt-3 space-y-3 text-sm text-[var(--text-secondary)]">{preview.workout && <div><p>Treino: <strong className="text-[var(--text-primary)]">{preview.workout.name}</strong> · {preview.workout.exercises.length} exercícios · {preview.workout.exercises.reduce((sum, x) => sum + x.sets.length, 0)} séries</p><ul className="mt-1 list-inside list-disc text-xs">{preview.workout.exercises.map((ex, i)=><li key={`${ex.exercise_name}-${i}`}>{ex.exercise_name} ({ex.muscle_group}) · {ex.sets.map((set)=>`${set.target_reps_min != null ? `${set.target_reps_min}–${set.target_reps_max}` : set.target_reps} reps${set.target_weight_kg ? ` · ${set.target_weight_kg} kg` : ''}`).join(' / ')}</li>)}</ul></div>}{preview.diet && <div><p>Dieta: <strong className="text-[var(--text-primary)]">{preview.diet.name}</strong> · {preview.diet.meals.length} refeições</p><div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">{Object.entries({ Calorias: `${Math.round(sumDietMacros(preview.diet).calories)} kcal`, Proteínas: `${Math.round(sumDietMacros(preview.diet).protein * 10) / 10}g`, Carboidratos: `${Math.round(sumDietMacros(preview.diet).carbs * 10) / 10}g`, Gorduras: `${Math.round(sumDietMacros(preview.diet).fat * 10) / 10}g` }).map(([label,value])=><div key={label} className="rounded-lg bg-[var(--bg-elevated)] p-2 text-xs"><span className="text-[var(--text-muted)]">{label}</span><strong className="block text-[var(--text-primary)]">{value}</strong></div>)}</div><ul className="mt-2 list-inside list-disc text-xs">{selectedDietVariants(preview.diet).map((meal,i)=>{ const totals = sumDietMacros(preview.diet!, [meal]); return <li key={`${meal.name}-${i}`}>{meal.time} · {meal.name} — {Math.round(totals.calories)} kcal · P {Math.round(totals.protein * 10) / 10}g · C {Math.round(totals.carbs * 10) / 10}g · G {Math.round(totals.fat * 10) / 10}g</li>; })}</ul>{[...new Set([...missingMacroItems(preview.diet), ...macroReviewWarnings, ...unresolvedImportedMacros(raw)])].length > 0 && <p className="mt-2 rounded-lg border border-amber-500/25 bg-amber-500/10 p-2 text-xs text-amber-700 dark:text-amber-300"><strong>Revisar macros:</strong> não há correspondência segura na biblioteca para {[...new Set([...missingMacroItems(preview.diet), ...macroReviewWarnings, ...unresolvedImportedMacros(raw)])].join(', ')}. Os valores ausentes permanecem em zero até você informar manualmente.</p>}</div>}</div><button type="button" onClick={() => void save()} disabled={saving || saved || partialSave} className="touch-target efit-gradient mt-4 inline-flex items-center gap-2 rounded-xl px-4 text-sm font-bold text-zinc-950 disabled:opacity-50">{saving ? <LoaderCircle className="h-4 w-4 animate-spin"/> : saved ? <CheckCircle2 className="h-4 w-4"/> : null}{saving ? 'Salvando…' : saved ? 'Plano salvo' : partialSave ? 'Revisar plano parcialmente salvo' : 'Confirmar e salvar'}</button></div>}
      {!raw.trim() && <p className="rounded-xl bg-[var(--bg-elevated)] p-3 text-xs text-[var(--text-secondary)]">Escolha um template para começar. Um arquivo inválido não será enviado ao Supabase.</p>}
    </section>
  </main>;
}
