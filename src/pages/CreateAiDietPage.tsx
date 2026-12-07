import { AlertTriangle, ArrowLeft, ArrowRight, Check, LoaderCircle, Sparkles } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import { generateAiDiet, type CombinedTrainingTriage, type DietTriage } from '@/services/aiDietGenerator';
import { generateAiWorkoutRoutine, type AiGeneratedWorkout, type AiWizardParams } from '@/services/aiWorkoutGenerator';
import { saveDiet } from '@/services/dietService';
import { createWorkout } from '@/services/workoutService';
import type { ProfileSex, TrainingLevel } from '@/types';
import { AiCore } from '@/components/AiCore';

type Props = { mode: 'diet' | 'combined' };
type Step = 1 | 2 | 3 | 'preview';
const DISCLAIMER = 'Sugestão automatizada e informativa para ajudar a organizar sua rotina. Não é prescrição nem substitui avaliação individual. Valide a alimentação com nutricionista e, para o treino, procure profissional de Educação Física; busque orientação médica quando necessário.';
const goals = [
  ['fat_loss', 'Redução de gordura'], ['maintain', 'Manutenção'],
  ['muscle_gain', 'Ganho de massa'], ['recomposition', 'Recomposição'],
] as const;
const routines = [['sedentary', 'Mais sedentária'], ['light', 'Leve'], ['moderate', 'Moderada'], ['high', 'Intensa']] as const;
const restrictions = ['Vegetariana', 'Vegana', 'Sem lactose', 'Sem glúten'];
const focusOptions = ['Peito', 'Costas', 'Ombros', 'Braços', 'Quadríceps', 'Posterior', 'Glúteos', 'Full Body'] as const;
const trainingGoals = [['hypertrophy', 'Hipertrofia'], ['strength', 'Força'], ['endurance', 'Resistência'], ['fat_loss', 'Emagrecimento'], ['beginner_basics', 'Fundamentos']] as const;
const equipmentOptions = ['Barra', 'Halteres', 'Máquina', 'Polia', 'Peso Corporal'];

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block space-y-1.5"><span className="text-xs font-semibold text-[var(--text-secondary)]">{label}</span>{children}</label>;
}
const inputClass = 'min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text-primary)] outline-none focus:border-emerald-500';

export function CreateAiDietPage({ mode }: Props) {
  const combined = mode === 'combined';
  const { userId } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>(1);
  const [generating, setGenerating] = useState(false);
  const [generationFailed, setGenerationFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dietName, setDietName] = useState('Plano alimentar sugerido');
  const [triage, setTriage] = useState<DietTriage>({
    goal: 'maintain', weightKg: null, heightCm: null, ageYears: null, sex: null,
    routine: 'moderate', mealsPerDay: 5, trainingDaysPerWeek: combined ? 4 : 0,
    restrictions: [], allergies: '', intolerances: '', preferences: '', avoidFoods: '',
  });
  const [training, setTraining] = useState<CombinedTrainingTriage>({
    goal: 'hypertrophy', focus: 'Full Body', secondaryFocus: 'Costas', level: 'intermediate', scheduleMode: 'weekly', daysPerWeek: 4,
    durationMin: 45, equipment: [...equipmentOptions], restrictions: [],
  });
  const [result, setResult] = useState<ReturnType<typeof generateAiDiet> | null>(null);
  const [workouts, setWorkouts] = useState<AiGeneratedWorkout[]>([]);
  const [activeWorkout, setActiveWorkout] = useState(0);

  const progress = step === 'preview' ? 100 : Math.round((Number(step) / (combined ? 3 : 2)) * 100);
  const updateDiet = <K extends keyof DietTriage>(key: K, value: DietTriage[K]) => setTriage((current) => ({ ...current, [key]: value }));
  const updateTraining = <K extends keyof CombinedTrainingTriage>(key: K, value: CombinedTrainingTriage[K]) => setTraining((current) => ({ ...current, [key]: value }));
  const macros = useMemo(() => result ? result.diet.meals.filter((m) => m.name.endsWith('Opção A') && !m.training_days_only).reduce((sum, meal) => {
    const values = meal.ingredients.reduce((acc, item) => ({ kcal: acc.kcal + (item.variants[0]?.calories ?? 0), protein: acc.protein + (item.variants[0]?.protein_g ?? 0), carbs: acc.carbs + (item.variants[0]?.carbs_g ?? 0), fat: acc.fat + (item.variants[0]?.fat_g ?? 0) }), { kcal: 0, protein: 0, carbs: 0, fat: 0 });
    return { kcal: sum.kcal + values.kcal, protein: sum.protein + values.protein, carbs: sum.carbs + values.carbs, fat: sum.fat + values.fat };
  }, { kcal: 0, protein: 0, carbs: 0, fat: 0 }) : null, [result]);

  function toggle(list: string[], item: string, onChange: (value: string[]) => void) {
    onChange(list.includes(item) ? list.filter((entry) => entry !== item) : [...list, item]);
  }
  function validateAndGenerate() {
    const safeName = dietName.trim();
    if (!safeName) { showToast({ type: 'error', title: 'Dê um nome ao plano alimentar.' }); return; }
    if (triage.weightKg != null && triage.weightKg <= 0) { showToast({ type: 'error', title: 'Informe um peso válido.' }); return; }
    if (triage.heightCm != null && triage.heightCm <= 0) { showToast({ type: 'error', title: 'Informe uma altura válida.' }); return; }
    if (triage.ageYears != null && (triage.ageYears < 13 || triage.ageYears > 110)) { showToast({ type: 'error', title: 'Confira a idade informada.' }); return; }
    setGenerationFailed(false);
    setGenerating(true);
    window.setTimeout(() => {
      try {
      const trainingDays = combined ? (training.scheduleMode === 'single' ? 1 : training.daysPerWeek) : triage.trainingDaysPerWeek;
      const normalizedTraining = combined ? { ...training, daysPerWeek: trainingDays } : null;
      const generated = generateAiDiet({ ...triage, trainingDaysPerWeek: trainingDays }, normalizedTraining, safeName);
      if (combined) {
        const workoutParams: AiWizardParams = {
          goal: training.goal, focus: training.focus, secondaryFocus: training.secondaryFocus,
          durationMin: training.durationMin, level: training.level,
          daysPerWeek: training.scheduleMode === 'single' ? 1 : training.daysPerWeek,
          equipment: training.equipment.length ? training.equipment : ['Peso Corporal'],
          restrictions: training.restrictions.length ? training.restrictions : ['Nenhuma'],
          preferences: '',
        };
        const generatedWorkouts = generateAiWorkoutRoutine(workoutParams, {
          mode: training.scheduleMode,
          daysPerWeek: training.daysPerWeek,
          secondaryFocus: training.secondaryFocus,
        });
        setWorkouts(generatedWorkouts);
        setActiveWorkout(0);
      }
      setResult(generated);
      setGenerating(false);
      setStep('preview');
      } catch (error) {
        setGenerationFailed(true);
        setGenerating(false);
        showToast({ type: 'error', title: 'Não foi possível gerar o plano', description: error instanceof Error ? error.message : 'Tente novamente.' });
      }
    }, 180);
  }
  async function savePlan() {
    if (!userId || !result || saving) return;
    setSaving(true);
    let savedDiet = false;
    let savedWorkouts = 0;
    try {
      await saveDiet(userId, result.diet);
      savedDiet = true;
      if (combined) {
        for (const workout of workouts) {
          await createWorkout(userId, {
            name: workout.name,
            description: workout.description,
            estimated_duration_min: workout.estimated_duration_min,
            source: 'ai', tags: workout.tags,
            exercises: workout.exercises.map((exercise) => ({
              exercise_name: exercise.exercise_name, muscle_group: exercise.muscle_group, notes: exercise.rationale,
              sets: exercise.sets.map((set) => ({ set_type: set.set_type, target_reps: set.target_reps_min ?? set.target_reps, target_reps_min: set.target_reps_min ?? null, target_reps_max: set.target_reps_max ?? null, target_weight_kg: set.target_weight_kg, rest_seconds: set.rest_seconds, rpe_target: set.rpe_target })),
            })),
          });
          savedWorkouts += 1;
        }
      }
      showToast({ type: 'success', title: combined ? 'Dieta e rotina salvas!' : 'Dieta salva!', description: combined ? `${savedWorkouts} treino(s) salvo(s) junto com a dieta.` : 'O plano e as alternativas já estão disponíveis na sua conta.' });
      navigate(combined ? '/workouts' : '/diet');
    } catch (error) {
      showToast({ type: 'error', title: savedDiet && combined ? `Dieta salva; ${savedWorkouts} de ${workouts.length} treinos salvos.` : 'Não foi possível salvar o plano', description: error instanceof Error ? error.message : 'Confira sua conexão e tente novamente.' });
    } finally { setSaving(false); }
  }

  return <div className="mx-auto w-full max-w-4xl space-y-5 pb-10">
    <div className="flex items-center justify-between gap-3">
      <Link to="/create/ai" className="touch-target inline-flex items-center gap-2 text-sm font-semibold text-[var(--text-secondary)]"><ArrowLeft className="h-4 w-4" /> Opções de criação</Link>
      <span className="text-xs font-bold uppercase tracking-wide text-emerald-500">{step === 'preview' ? 'Revisão' : `Etapa ${step} de ${combined ? 3 : 2}`}</span>
    </div>
    <header><div className="flex items-center gap-2 text-emerald-500"><Sparkles className="h-5 w-5" /><span className="text-xs font-bold uppercase">{combined ? 'Plano complementar' : 'Criação de dieta'}</span></div><h1 className="mt-1 text-2xl font-extrabold text-[var(--text-primary)]">{step === 'preview' ? 'Revise antes de salvar' : combined ? 'Dieta + Treino' : 'Dieta personalizada'}</h1><p className="mt-1 text-sm text-[var(--text-secondary)]">Sugestões locais ajustáveis; nada é salvo até você confirmar.</p></header>
    <div className="h-2 overflow-hidden rounded-full bg-[var(--bg-elevated)]"><div className="efit-gradient h-full rounded-full transition-all" style={{ width: `${progress}%` }} /></div>
    <aside className="flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm leading-relaxed text-amber-800 dark:text-amber-200"><AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" /><p><strong>Orientação importante:</strong> {DISCLAIMER}</p></aside>

    {(generating || result || generationFailed) && <div className="efit-surface flex items-center gap-3 rounded-2xl border px-4 py-2"><AiCore state={generationFailed ? 'error' : generating ? 'thinking' : 'success'} size={68}/><p className="text-sm font-semibold text-[var(--text-secondary)]">{generationFailed ? 'Não foi possível gerar desta vez. Revise os dados e tente novamente.' : generating ? 'Organizando suas sugestões…' : 'Sugestão pronta para revisar'}</p></div>}
    {step === 1 && <section className="efit-surface space-y-5 rounded-3xl border p-4 sm:p-6">
      <div><h2 className="text-lg font-extrabold text-[var(--text-primary)]">1. Seu contexto e rotina</h2><p className="text-sm text-[var(--text-secondary)]">Dados corporais são opcionais; ajudam apenas a estimar referências gerais.</p></div>
      <Field label="Nome do plano"><input className={inputClass} maxLength={80} value={dietName} onChange={(e) => setDietName(e.target.value)} /></Field>
      <Field label="Objetivo"><select className={inputClass} value={triage.goal} onChange={(e) => updateDiet('goal', e.target.value as DietTriage['goal'])}>{goals.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Field label="Peso (kg), opcional"><input className={inputClass} type="number" min="1" max="400" value={triage.weightKg ?? ''} onChange={(e) => updateDiet('weightKg', e.target.value ? Number(e.target.value) : null)} /></Field>
        <Field label="Altura (cm)"><input className={inputClass} type="number" min="50" max="250" value={triage.heightCm ?? ''} onChange={(e) => updateDiet('heightCm', e.target.value ? Number(e.target.value) : null)} /></Field>
        <Field label="Idade"><input className={inputClass} type="number" min="13" max="110" value={triage.ageYears ?? ''} onChange={(e) => updateDiet('ageYears', e.target.value ? Number(e.target.value) : null)} /></Field>
        <Field label="Sexo (se aplicável)"><select className={inputClass} value={triage.sex ?? ''} onChange={(e) => updateDiet('sex', (e.target.value || null) as ProfileSex | null)}><option value="">Prefiro não informar</option><option value="female">Feminino</option><option value="male">Masculino</option></select></Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Rotina / atividade"><select className={inputClass} value={triage.routine} onChange={(e) => updateDiet('routine', e.target.value as DietTriage['routine'])}>{routines.map(([v,l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
        <Field label="Refeições por dia"><select className={inputClass} value={triage.mealsPerDay} onChange={(e) => updateDiet('mealsPerDay', Number(e.target.value))}>{[3,4,5,6].map((n) => <option key={n} value={n}>{n} refeições</option>)}</select></Field>
      </div>
      {!combined && <Field label="Dias de treino previstos por semana (0 se não treina)"><select className={inputClass} value={triage.trainingDaysPerWeek} onChange={(e) => updateDiet('trainingDaysPerWeek', Number(e.target.value))}>{Array.from({length:8},(_,i)=><option key={i} value={i}>{i} {i === 1 ? 'dia' : 'dias'}</option>)}</select></Field>}
      <div className="flex justify-end"><button type="button" onClick={() => setStep(2)} className="efit-gradient touch-target inline-flex items-center gap-2 rounded-xl px-5 font-bold text-zinc-950">Continuar <ArrowRight className="h-4 w-4" /></button></div>
    </section>}

    {step === 2 && <section className="efit-surface space-y-5 rounded-3xl border p-4 sm:p-6">
      <div><h2 className="text-lg font-extrabold text-[var(--text-primary)]">2. Preferências e restrições</h2><p className="text-sm text-[var(--text-secondary)]">Use campos livres para alergias, intolerâncias e alimentos específicos.</p></div>
      <div><p className="mb-2 text-xs font-semibold text-[var(--text-secondary)]">Padrão alimentar</p><div className="flex flex-wrap gap-2">{restrictions.map((item) => <button type="button" key={item} onClick={() => toggle(triage.restrictions,item,(v)=>updateDiet('restrictions',v))} className={`touch-target rounded-full border px-4 text-sm font-semibold ${triage.restrictions.includes(item) ? 'border-emerald-500 bg-emerald-500/15 text-emerald-600' : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'}`}>{item}</button>)}</div></div>
      <div className="grid gap-3 sm:grid-cols-2"><Field label="Alergias"><textarea className={`${inputClass} min-h-20 py-2`} maxLength={300} placeholder="Ex.: amendoim, camarão" value={triage.allergies} onChange={(e)=>updateDiet('allergies',e.target.value)} /></Field><Field label="Intolerâncias"><textarea className={`${inputClass} min-h-20 py-2`} maxLength={300} placeholder="Ex.: lactose" value={triage.intolerances} onChange={(e)=>updateDiet('intolerances',e.target.value)} /></Field><Field label="Preferências / alimentos que gosta"><textarea className={`${inputClass} min-h-20 py-2`} maxLength={400} placeholder="Ex.: peixe, frutas, comida simples" value={triage.preferences} onChange={(e)=>updateDiet('preferences',e.target.value)} /></Field><Field label="Alimentos a evitar"><textarea className={`${inputClass} min-h-20 py-2`} maxLength={400} placeholder="Ex.: cebola, leite" value={triage.avoidFoods} onChange={(e)=>updateDiet('avoidFoods',e.target.value)} /></Field></div>
      <div className="flex flex-wrap justify-between gap-2"><button type="button" onClick={()=>setStep(1)} className="touch-target rounded-xl border px-4 font-semibold text-[var(--text-secondary)]">Voltar</button>{combined ? <button type="button" onClick={()=>setStep(3)} className="efit-gradient touch-target inline-flex items-center gap-2 rounded-xl px-5 font-bold text-zinc-950">Próximo: treino <ArrowRight className="h-4 w-4" /></button> : <button type="button" disabled={generating} onClick={validateAndGenerate} className="efit-gradient touch-target inline-flex items-center gap-2 rounded-xl px-5 font-bold text-zinc-950 disabled:opacity-60">{generating ? <LoaderCircle className="h-4 w-4 animate-spin"/> : <Sparkles className="h-4 w-4"/>} Gerar sugestão</button>}</div>
    </section>}

    {step === 3 && combined && <section className="efit-surface space-y-5 rounded-3xl border p-4 sm:p-6">
      <div><h2 className="text-lg font-extrabold text-[var(--text-primary)]">3. Treino que acompanha a dieta</h2><p className="text-sm text-[var(--text-secondary)]">A frequência também define quantos dias as refeições pré/pós-treino entram na lista de compras.</p></div>
      <div className="space-y-3">
        <p className="text-xs font-semibold text-[var(--text-secondary)]">Formato da rotina</p>
        <div className="grid grid-cols-2 gap-2">
          {([['weekly','Rotina semanal'],['single','Um treino avulso']] as const).map(([value,label])=><button type="button" key={value} onClick={()=>updateTraining('scheduleMode',value)} className={`touch-target rounded-xl border px-3 text-sm font-bold ${training.scheduleMode===value?'efit-gradient border-transparent text-zinc-950':'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'}`}>{label}</button>)}
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Objetivo do treino"><select className={inputClass} value={training.goal} onChange={(e)=>updateTraining('goal',e.target.value as CombinedTrainingTriage['goal'])}>{trainingGoals.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></Field>
        <Field label="Foco principal"><select className={inputClass} value={training.focus} onChange={(e)=>{const focus=e.target.value as CombinedTrainingTriage['focus'];setTraining(current=>({...current,focus,secondaryFocus:focus===current.secondaryFocus?focusOptions.find(item=>item!==focus)!:current.secondaryFocus}))}}>{focusOptions.map((v)=><option key={v}>{v}</option>)}</select></Field>
        <Field label="Foco secundário"><select className={inputClass} value={training.secondaryFocus} onChange={(e)=>updateTraining('secondaryFocus',e.target.value as CombinedTrainingTriage['secondaryFocus'])}>{focusOptions.filter((item)=>item!==training.focus).map((v)=><option key={v}>{v}</option>)}</select></Field>
        <Field label="Experiência"><select className={inputClass} value={training.level} onChange={(e)=>updateTraining('level',e.target.value as TrainingLevel)}><option value="beginner">Iniciante</option><option value="intermediate">Intermediário</option><option value="advanced">Avançado</option></select></Field>
        {training.scheduleMode==='weekly' && <Field label="Frequência semanal"><select className={inputClass} value={training.daysPerWeek} onChange={(e)=>{const days=Number(e.target.value);updateTraining('daysPerWeek',days);updateDiet('trainingDaysPerWeek',days)}}>{[2,3,4,5,6].map((n)=><option key={n} value={n}>{n} dias</option>)}</select></Field>}
        <Field label="Duração por sessão"><select className={inputClass} value={training.durationMin} onChange={(e)=>updateTraining('durationMin',Number(e.target.value) as CombinedTrainingTriage['durationMin'])}>{[30,45,60,75].map((n)=><option key={n} value={n}>{n} min</option>)}</select></Field>
      </div>
      <div><p className="mb-2 text-xs font-semibold text-[var(--text-secondary)]">Equipamentos disponíveis</p><div className="flex flex-wrap gap-2">{equipmentOptions.map((item)=><button type="button" key={item} onClick={()=>toggle(training.equipment,item,(v)=>updateTraining('equipment',v))} className={`touch-target rounded-full border px-3 text-sm ${training.equipment.includes(item)?'border-emerald-500 bg-emerald-500/15 text-emerald-600':'border-[var(--border-subtle)] text-[var(--text-secondary)]'}`}>{item}</button>)}</div></div>
      <div className="flex flex-wrap justify-between gap-2"><button type="button" onClick={()=>setStep(2)} className="touch-target rounded-xl border px-4 font-semibold text-[var(--text-secondary)]">Voltar</button><button type="button" disabled={generating} onClick={validateAndGenerate} className="efit-gradient touch-target inline-flex items-center gap-2 rounded-xl px-5 font-bold text-zinc-950 disabled:opacity-60">{generating ? <LoaderCircle className="h-4 w-4 animate-spin"/> : <Sparkles className="h-4 w-4"/>} Gerar plano combinado</button></div>
    </section>}

    {step === 'preview' && result && <section className="space-y-4">
      <div className="efit-surface space-y-3 rounded-3xl border p-4 sm:p-6"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-extrabold text-[var(--text-primary)]">Prévia do plano alimentar</h2><p className="text-sm text-[var(--text-secondary)]">A e B são alternativas; escolha uma por refeição. As refeições pré/pós-treino aparecem só nos dias de treino.</p></div><span className="rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-bold text-emerald-600">{result.diet.meals.length / 2} refeições</span></div>
        <Field label="Nome"><input className={inputClass} maxLength={80} value={result.diet.name} onChange={(e)=>setResult({...result,diet:{...result.diet,name:e.target.value}})} /></Field>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{[['Energia', `${macros?.kcal ?? '—'} kcal`], ['Proteína', `${Math.round((macros?.protein ?? 0) * 10) / 10} g`], ['Carboidrato', `${Math.round((macros?.carbs ?? 0) * 10) / 10} g`], ['Gordura', `${Math.round((macros?.fat ?? 0) * 10) / 10} g`]].map(([label,value])=><div key={label} className="rounded-2xl bg-[var(--bg-elevated)] p-3"><p className="text-xs text-[var(--text-secondary)]">Opção A · {label}</p><p className="font-extrabold text-[var(--text-primary)]">{value}/dia</p></div>)}</div>
        <div className="space-y-2">{result.diet.meals.map((meal)=> { const mealTotals = meal.ingredients.reduce((acc,item)=>({kcal:acc.kcal+(item.variants[0]?.calories??0),protein:acc.protein+(item.variants[0]?.protein_g??0),carbs:acc.carbs+(item.variants[0]?.carbs_g??0),fat:acc.fat+(item.variants[0]?.fat_g??0)}),{kcal:0,protein:0,carbs:0,fat:0}); return <article key={meal.name} className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold text-[var(--text-primary)]">{meal.name}</h3><span className="text-xs text-[var(--text-muted)]">{meal.time}{meal.training_days_only ? ` · ${combined ? training.daysPerWeek : triage.trainingDaysPerWeek} dias de treino/semana` : ''}</span></div><p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">{meal.ingredients.map((ing)=>`${ing.variants[0]?.name} ${ing.variants[0]?.quantity}${ing.variants[0]?.unit}`).join(' · ')}</p><p className="mt-2 text-[10px] font-semibold text-[var(--text-muted)]">Opção {mealTotals.kcal} kcal · P {Math.round(mealTotals.protein*10)/10}g · C {Math.round(mealTotals.carbs*10)/10}g · G {Math.round(mealTotals.fat*10)/10}g</p></article>; })}</div>
        <div className="space-y-1 text-xs text-[var(--text-secondary)]">{result.notes.map((note)=><p key={note}>• {note}</p>)}</div>
      </div>
      <aside className="flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm leading-relaxed text-amber-800 dark:text-amber-200"><AlertTriangle className="mt-0.5 h-5 w-5 shrink-0"/><p><strong>Validação profissional:</strong> {DISCLAIMER}</p></aside>
      {combined && <div className="efit-surface space-y-3 rounded-3xl border p-4 sm:p-6">
        <div><h2 className="text-lg font-extrabold text-[var(--text-primary)]">{workouts.length} {workouts.length===1?'treino':'treinos'} na prévia</h2><p className="text-sm text-[var(--text-secondary)]">{training.scheduleMode==='weekly' ? `A divisão alterna a ênfase em ${training.focus} e ${training.secondaryFocus} para distribuir estímulo e recuperação, considerando o objetivo ${training.goal.replace('_',' ')} e as refeições de dias de treino.` : `A sessão única combina os focos ${training.focus} e ${training.secondaryFocus} e considera o objetivo ${training.goal.replace('_',' ')}. As refeições de treino entram em um dia por semana.`}</p></div>
        {workouts.length>1 && <div className="flex gap-2 overflow-x-auto pb-1">{workouts.map((workout,index)=><button type="button" key={`${workout.name}-${index}`} onClick={()=>setActiveWorkout(index)} className={`touch-target shrink-0 whitespace-nowrap rounded-full border px-4 text-sm font-bold ${activeWorkout===index?'efit-gradient border-transparent text-zinc-950':'border-[var(--border-subtle)] text-[var(--text-secondary)]'}`}>Dia {index+1}</button>)}</div>}
        {workouts[activeWorkout] && <article className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4"><h3 className="font-extrabold text-[var(--text-primary)]">{workouts[activeWorkout].name}</h3><p className="mt-1 text-xs text-[var(--text-secondary)]">{workouts[activeWorkout].description}</p><ul className="mt-3 grid gap-2 sm:grid-cols-2">{workouts[activeWorkout].exercises.map((exercise,index)=><li key={`${exercise.exercise_name}-${index}`} className="rounded-xl bg-[var(--bg-surface)] p-3"><p className="text-sm font-bold text-[var(--text-primary)]">{exercise.exercise_name}</p><p className="text-xs text-[var(--text-muted)]">{exercise.muscle_group} · {exercise.sets.length} séries</p><p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">{exercise.sets.map((set)=>`${set.target_reps_min!=null&&set.target_reps_max!=null?`${set.target_reps_min}–${set.target_reps_max}`:set.target_reps} reps${set.target_weight_kg>0?` · ${set.target_weight_kg} kg`:''}`).join(' / ')}</p></li>)}</ul></article>}
      </div>}
      <div className="flex flex-wrap justify-between gap-2"><button type="button" onClick={()=>setStep(combined ? 3 : 2)} className="touch-target rounded-xl border px-4 font-semibold text-[var(--text-secondary)]">Voltar e ajustar</button><button type="button" onClick={savePlan} disabled={saving || !result.diet.name.trim()} className="efit-gradient touch-target inline-flex items-center gap-2 rounded-xl px-5 font-bold text-zinc-950 disabled:opacity-60">{saving ? <LoaderCircle className="h-4 w-4 animate-spin"/> : <Check className="h-4 w-4"/>}{saving ? 'Salvando…' : combined ? 'Salvar Dieta + Treino' : 'Salvar Dieta'}</button></div>
    </section>}
  </div>;
}
