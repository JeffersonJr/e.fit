import { ArrowRight, Check, ChevronLeft, Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BrandLogo } from '@/components/BrandLogo';
import { ThemeToggle } from '@/components/ThemeToggle';
import { ONBOARDING_LEVELS } from '@/data/onboardingSeed';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import { completeOnboarding } from '@/services/onboardingService';
import type { AccountType, DailyActivityLevel, ProfileSex, TrainingLevel } from '@/types';

const ACTIVITY_OPTIONS: Array<{
  value: DailyActivityLevel;
  title: string;
  description: string;
  multiplier: number;
}> = [
  { value: 'light', title: 'Leve', description: 'Rotina mais sentada e atividade leve ou caminhada ocasional.', multiplier: 1.35 },
  { value: 'moderate', title: 'Moderada', description: 'Você se movimenta no dia a dia e treina algumas vezes por semana.', multiplier: 1.55 },
  { value: 'heavy', title: 'Pesada', description: 'Trabalho fisicamente ativo ou treinos intensos e frequentes.', multiplier: 1.725 },
];

const STEP_TITLES = ['Como podemos chamar você?', 'Conte um pouco sobre seu corpo', 'Qual perfil corporal usar?', 'Como é sua rotina diária?', 'Como está seu condicionamento hoje?', 'Seu ponto de partida estimado'];

function calculateEstimate(age: number, weight: number, height: number, sex: ProfileSex, activity: DailyActivityLevel) {
  const bmi = weight / ((height / 100) ** 2);
  const bmr = 10 * weight + 6.25 * height - 5 * age + (sex === 'male' ? 5 : -161);
  const factor = ACTIVITY_OPTIONS.find((item) => item.value === activity)?.multiplier ?? 1.55;
  const calories = Math.round(bmr * factor / 50) * 50;
  const bmiLabel = bmi < 18.5 ? 'abaixo da faixa de referência' : bmi < 25 ? 'na faixa de referência' : bmi < 30 ? 'acima da faixa de referência' : 'bem acima da faixa de referência';
  return { bmi: Math.round(bmi * 10) / 10, bmiLabel, calories };
}

export function OnboardingPage() {
  const navigate = useNavigate();
  const { userId, profile, supabaseUser, refreshProfile } = useAuth();
  const { showToast } = useToast();
  const [step, setStep] = useState(0);
  const [name, setName] = useState(profile?.name ?? String(supabaseUser?.user_metadata?.name ?? ''));
  const [age, setAge] = useState(profile?.age_years ? String(profile.age_years) : '');
  const [weight, setWeight] = useState(profile?.weight_kg ? String(profile.weight_kg) : '');
  const [height, setHeight] = useState(profile?.height_cm ? String(profile.height_cm) : '');
  const [sex, setSex] = useState<ProfileSex | ''>(profile?.sex ?? '');
  const [activity, setActivity] = useState<DailyActivityLevel>(profile?.activity_level ?? 'moderate');
  const [selectedLevel, setSelectedLevel] = useState<TrainingLevel | null>(profile?.level ?? null);
  const [accountType, setAccountType] = useState<AccountType>(profile?.account_type ?? 'user');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const numericAge = Number(age);
  const numericWeight = Number(weight);
  const numericHeight = Number(height);
  const estimate = useMemo(() => sex && numericAge > 0 && numericWeight > 0 && numericHeight > 0
    ? calculateEstimate(numericAge, numericWeight, numericHeight, sex, activity)
    : null, [activity, numericAge, numericHeight, numericWeight, sex]);

  function validateStep(): string | null {
    if (step === 0 && name.trim().length < 2) return 'Informe como gostaria de ser chamado (mínimo de 2 caracteres).';
    if (step === 1) {
      if (!Number.isInteger(numericAge) || numericAge < 13 || numericAge > 100) return 'Informe uma idade entre 13 e 100 anos.';
      if (!Number.isFinite(numericWeight) || numericWeight < 25 || numericWeight > 400) return 'Informe um peso entre 25 e 400 kg.';
      if (!Number.isFinite(numericHeight) || numericHeight < 100 || numericHeight > 250) return 'Informe uma altura entre 100 e 250 cm.';
    }
    if (step === 2 && !sex) return 'Selecione um perfil corporal para calcular as estimativas.';
    if (step === 4 && !selectedLevel) return 'Selecione seu nível atual de condicionamento.';
    return null;
  }

  function nextStep() {
    const message = validateStep();
    if (message) { setError(message); return; }
    setError(null);
    setStep((current) => Math.min(current + 1, STEP_TITLES.length - 1));
  }

  async function handleFinishOnboarding() {
    if (saving || !userId || !selectedLevel || !sex || !estimate) return;
    const message = validateStep();
    if (message) { setError(message); return; }
    setSaving(true);
    setError(null);
    try {
      const result = await completeOnboarding(userId, selectedLevel, {
        name: name.trim(),
        age_years: numericAge,
        height_cm: numericHeight,
        weight_kg: numericWeight,
        sex,
        activity_level: activity,
      }, accountType);
      await refreshProfile();
      if (result.warnings.length > 0) {
        showToast({ type: 'warning', title: 'Perfil salvo com avisos', description: result.warnings[0] });
      } else {
        showToast({ type: 'success', title: 'Perfil configurado!', description: 'Suas estimativas iniciais estão prontas.' });
      }
      navigate('/app', { replace: true });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Não foi possível salvar seu perfil agora.';
      setError(message);
      showToast({ type: 'error', title: 'Erro ao finalizar onboarding', description: message });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--bg-primary)] text-[var(--text-primary)]">
      <header className="pt-safe px-safe mx-auto flex w-full max-w-xl items-center justify-between pb-3">
        <BrandLogo size="sm" />
        <ThemeToggle compact />
      </header>
      <main className="px-safe pb-safe mx-auto flex w-full max-w-xl flex-1 flex-col justify-center py-6">
        <section aria-labelledby="onboarding-step-title" className="efit-surface rounded-3xl border p-5 shadow-xl sm:p-8">
          <div className="flex items-center justify-between gap-4">
            <button type="button" onClick={() => { setError(null); setStep((current) => Math.max(0, current - 1)); }} disabled={step === 0 || saving} className="touch-target inline-flex items-center gap-1 rounded-xl px-2 text-xs font-semibold text-[var(--text-secondary)] disabled:opacity-40">
              <ChevronLeft className="h-4 w-4" aria-hidden="true" /> Voltar
            </button>
            <span className="tabular-nums text-xs font-semibold tracking-wide text-emerald-600 dark:text-emerald-400">Etapa {step + 1} de {STEP_TITLES.length}</span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]"><div className="efit-gradient h-full rounded-full transition-all" style={{ width: `${((step + 1) / STEP_TITLES.length) * 100}%` }} /></div>
          <div className="mt-6">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400"><Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Personalização e.fit</p>
            <h1 id="onboarding-step-title" className="mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">{STEP_TITLES[step]}</h1>
            <p className="mt-1.5 text-sm text-[var(--text-secondary)]">Essas informações ajudam a adaptar sua experiência. Você poderá revisar seu perfil depois.</p>
          </div>

          {step === 0 && <div className="mt-6 space-y-5"><div><label htmlFor="onboarding-name" className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">Nome ou apelido</label><input id="onboarding-name" autoComplete="given-name" maxLength={48} value={name} onChange={(event) => setName(event.target.value)} placeholder="Como prefere ser chamado?" className="touch-target w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 text-sm" /></div><fieldset><legend className="mb-2 text-xs font-semibold text-[var(--text-secondary)]">Como você quer usar o e.fit?</legend><div role="radiogroup" aria-label="Tipo de perfil inicial" className="grid gap-2">{([{value:'user',title:'Usuário',description:'Acesse treinos, dieta, evolução e recursos gerais.'},{value:'personal',title:'Personal',description:'Gerencie alunos e prescreva treinos e dietas.'},{value:'student',title:'Aluno',description:'Acompanhe seu plano e envie feedback ao profissional.'}] as const).map((option)=><button key={option.value} type="button" role="radio" aria-checked={accountType===option.value} onClick={()=>setAccountType(option.value)} className={`touch-target rounded-xl border p-3 text-left ${accountType===option.value?'border-emerald-500 bg-emerald-500/10':'border-[var(--border-subtle)] bg-[var(--bg-elevated)]'}`}><span className="block text-sm font-bold">{option.title}{option.value==='user'?' · padrão':''}</span><span className="mt-1 block text-xs text-[var(--text-secondary)]">{option.description}</span></button>)}</div></fieldset></div>}

          {step === 1 && <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <label className="text-xs font-semibold text-[var(--text-secondary)]">Idade (anos)<input type="number" min="13" max="100" inputMode="numeric" value={age} onChange={(event) => setAge(event.target.value)} className="touch-target mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm" /></label>
            <label className="text-xs font-semibold text-[var(--text-secondary)]">Peso (kg)<input type="number" min="25" max="400" step="0.1" inputMode="decimal" value={weight} onChange={(event) => setWeight(event.target.value)} className="touch-target mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm" /></label>
            <label className="col-span-2 text-xs font-semibold text-[var(--text-secondary)] sm:col-span-1">Altura (cm)<input type="number" min="100" max="250" step="0.1" inputMode="decimal" value={height} onChange={(event) => setHeight(event.target.value)} className="touch-target mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm" /></label>
            <p className="col-span-2 text-[11px] leading-relaxed text-[var(--text-muted)] sm:col-span-3">Peso e altura são usados no IMC e nas estimativas iniciais. O IMC é uma referência geral e não avalia composição corporal.</p>
          </div>}

          {step === 2 && <div role="radiogroup" aria-label="Perfil corporal" className="mt-6 grid gap-3 sm:grid-cols-2">{([{ value: 'male', title: 'Homem', description: 'Usado como referência para cálculo energético e silhueta.' }, { value: 'female', title: 'Mulher', description: 'Usado como referência para cálculo energético e silhueta.' }] as const).map((option) => <button key={option.value} type="button" role="radio" aria-checked={sex === option.value} onClick={() => setSex(option.value)} className={`touch-target rounded-2xl border p-4 text-left ${sex === option.value ? 'border-emerald-500 bg-emerald-500/10' : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]'}`}><span className="block font-bold">{option.title}</span><span className="mt-1 block text-xs leading-relaxed text-[var(--text-secondary)]">{option.description}</span></button>)}</div>}

          {step === 3 && <div role="radiogroup" aria-label="Rotina diária" className="mt-6 space-y-3">{ACTIVITY_OPTIONS.map((option) => <button key={option.value} type="button" role="radio" aria-checked={activity === option.value} onClick={() => setActivity(option.value)} className={`touch-target w-full rounded-2xl border p-4 text-left ${activity === option.value ? 'border-emerald-500 bg-emerald-500/10' : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]'}`}><span className="block font-bold">{option.title}</span><span className="mt-1 block text-xs leading-relaxed text-[var(--text-secondary)]">{option.description}</span></button>)}</div>}

          {step === 4 && <div role="radiogroup" aria-label="Nível atual de condicionamento" className="mt-6 space-y-3">{ONBOARDING_LEVELS.map((option) => <button key={option.value} type="button" role="radio" aria-checked={selectedLevel === option.value} onClick={() => setSelectedLevel(option.value)} className={`touch-target w-full rounded-2xl border p-4 text-left ${selectedLevel === option.value ? 'border-emerald-500 bg-emerald-500/10' : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]'}`}><span className="block font-bold">{option.title}</span><span className="mt-1 block text-xs leading-relaxed text-[var(--text-secondary)]">{option.description}</span><span className="mt-2 block text-[11px] text-[var(--text-muted)]">{option.tags.join(' · ')}</span></button>)}</div>}

          {step === 5 && <div className="mt-6 space-y-3">{estimate ? <><div className="grid grid-cols-2 gap-3"><div className="rounded-2xl bg-[var(--bg-elevated)] p-4"><p className="text-xs font-semibold text-[var(--text-muted)]">IMC estimado</p><p className="mt-1 text-2xl font-extrabold">{estimate.bmi.toLocaleString('pt-BR')}</p><p className="text-xs text-[var(--text-secondary)]">{estimate.bmiLabel}</p></div><div className="rounded-2xl bg-[var(--bg-elevated)] p-4"><p className="text-xs font-semibold text-[var(--text-muted)]">Energia diária estimada</p><p className="mt-1 text-2xl font-extrabold">{estimate.calories.toLocaleString('pt-BR')} <span className="text-sm">kcal</span></p><p className="text-xs text-[var(--text-secondary)]">estimativa de manutenção</p></div></div><div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs leading-relaxed text-[var(--text-secondary)]"><strong className="text-[var(--text-primary)]">ESTIMATIVA INICIAL.</strong> O IMC e o gasto energético são referências aproximadas, não diagnóstico nem prescrição. Ajuste metas com apoio de profissional de saúde.</div><p className="text-xs text-[var(--text-muted)]">Perfil: {name.trim()} · {numericAge} anos · {sex === 'male' ? 'Homem' : 'Mulher'} · rotina {ACTIVITY_OPTIONS.find((item) => item.value === activity)?.title.toLowerCase()} · nível {ONBOARDING_LEVELS.find((item) => item.value === selectedLevel)?.title.toLowerCase()}.</p></> : <p role="alert" className="text-sm text-red-600">Revise as informações anteriores para calcular o resumo.</p>}</div>}

          {error && <p role="alert" className="mt-4 rounded-xl bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-300">{error}</p>}
          <div className="mt-7">{step < STEP_TITLES.length - 1 ? <button type="button" disabled={saving} onClick={nextStep} className="touch-target efit-gradient inline-flex w-full items-center justify-center gap-2 rounded-2xl px-6 py-3.5 text-base font-bold text-zinc-950 disabled:opacity-50">Continuar <ArrowRight className="h-5 w-5" aria-hidden="true" /></button> : <button type="button" disabled={!estimate || !selectedLevel || saving} onClick={() => void handleFinishOnboarding()} className="touch-target efit-gradient inline-flex w-full items-center justify-center gap-2 rounded-2xl px-6 py-3.5 text-base font-bold text-zinc-950 disabled:opacity-50">{saving ? 'Salvando...' : <><Check className="h-5 w-5" aria-hidden="true" /> Salvar e começar</>}</button>}</div>
        </section>
      </main>
    </div>
  );
}
