import { ArrowRight, Check, ChevronLeft, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BrandLogo } from '@/components/BrandLogo';
import { ThemeToggle } from '@/components/ThemeToggle';
import { ONBOARDING_LEVELS } from '@/data/onboardingSeed';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import { completeOnboarding } from '@/services/onboardingService';
import type { TrainingLevel } from '@/types';

export function OnboardingPage() {
  const navigate = useNavigate();
  const { userId, profile, refreshProfile } = useAuth();
  const { showToast } = useToast();

  const [step, setStep] = useState<'welcome' | 'level'>('welcome');
  const [selectedLevel, setSelectedLevel] = useState<TrainingLevel | null>(
    profile?.level ?? null
  );
  const [saving, setSaving] = useState(false);

  async function handleFinishOnboarding() {
    if (!selectedLevel || saving || !userId) return;

    setSaving(true);
    try {
      const result = await completeOnboarding(userId, selectedLevel);
      await refreshProfile();

      if (result.warnings.length > 0) {
        showToast({
          type: 'warning',
          title: 'Perfil salvo com avisos',
          description: result.warnings[0],
        });
      } else {
        showToast({
          type: 'success',
          title: 'Tudo pronto no e.fit!',
          description: 'Treino e dieta de exemplo configurados para você.',
        });
      }

      navigate('/', { replace: true });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Não foi possível salvar seu perfil agora.';
      showToast({
        type: 'error',
        title: 'Erro ao finalizar onboarding',
        description: msg,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--bg-primary)] text-[var(--text-primary)]">
      {/* Barra superior minimalista com respiro para iOS */}
      <header className="pt-safe px-safe mx-auto flex w-full max-w-xl items-center justify-between pb-3">
        <BrandLogo size="sm" />
        <ThemeToggle compact />
      </header>

      <main className="px-safe pb-safe mx-auto flex w-full max-w-xl flex-1 flex-col justify-center py-6">
        {step === 'welcome' ? (
          <section
            aria-labelledby="onboarding-welcome-title"
            className="efit-surface relative overflow-hidden rounded-3xl border p-6 shadow-xl sm:p-10"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-emerald-500/15 blur-3xl"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-24 -left-24 h-64 w-64 rounded-full bg-sky-500/15 blur-3xl"
            />

            <div className="relative flex flex-col items-start">
              <div className="mb-6">
                <BrandLogo size="lg" />
              </div>

              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-500">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Personalização inteligente
              </span>

              <h1
                id="onboarding-welcome-title"
                className="mt-4 text-3xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-4xl"
              >
                Bem-vindo ao e.fit!
              </h1>

              <p className="mt-3 max-w-lg text-base leading-relaxed text-[var(--text-secondary)]">
                Seu app de treino com IA. Vamos configurar seu perfil para
                personalizar cada treino, carga inicial e metas semanais.
              </p>

              <button
                type="button"
                onClick={() => setStep('level')}
                className="touch-target efit-gradient mt-8 inline-flex w-full items-center justify-center gap-2 rounded-2xl px-6 py-3.5 text-base font-bold text-zinc-950 shadow-lg transition-transform active:scale-[0.99] sm:w-auto"
              >
                <span>Começar</span>
                <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          </section>
        ) : (
          <section
            aria-labelledby="onboarding-step-title"
            className="efit-surface rounded-3xl border p-5 shadow-xl sm:p-8"
          >
            {/* Indicador Etapa 1 de 1 */}
            <div className="flex items-center justify-between gap-4">
              <button
                type="button"
                onClick={() => setStep('welcome')}
                disabled={saving}
                className="touch-target inline-flex items-center gap-1 rounded-xl px-2 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-50"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                Voltar
              </button>

              <span className="tabular-nums text-xs font-semibold tracking-wide text-emerald-500 uppercase">
                Etapa 1 de 1
              </span>
            </div>

            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
              <div className="efit-gradient h-full w-full rounded-full" />
            </div>

            <div className="mt-6">
              <h1
                id="onboarding-step-title"
                className="text-2xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-3xl"
              >
                Qual é seu nível?
              </h1>
              <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
                Isso ajuda a personalizar seus treinos e metas.
              </p>
            </div>

            <div
              role="radiogroup"
              aria-label="Nível de treinamento"
              className="mt-6 space-y-3.5"
            >
              {ONBOARDING_LEVELS.map((option) => {
                const isSelected = selectedLevel === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    disabled={saving}
                    onClick={() => setSelectedLevel(option.value)}
                    className={`touch-target w-full rounded-2xl border p-4 text-left transition-all ${
                      isSelected
                        ? 'border-emerald-500 bg-emerald-500/10 ring-2 ring-emerald-500/30'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)]'
                    } disabled:opacity-60`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h2 className="text-base font-bold text-[var(--text-primary)]">
                          {option.title}
                        </h2>
                        <p className="mt-1 text-sm text-[var(--text-secondary)]">
                          {option.description}
                        </p>
                      </div>

                      <span
                        aria-hidden="true"
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors ${
                          isSelected
                            ? 'efit-gradient border-transparent text-zinc-950'
                            : 'border-[var(--border-strong)] bg-transparent'
                        }`}
                      >
                        {isSelected && <Check className="h-4 w-4 stroke-[3]" />}
                      </span>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {option.tags.map((tag) => (
                        <span
                          key={tag}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-medium ${
                            isSelected
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-[var(--bg-surface)] text-[var(--text-muted)]'
                          }`}
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="mt-7">
              <button
                type="button"
                disabled={!selectedLevel || saving}
                onClick={() => void handleFinishOnboarding()}
                className="touch-target efit-gradient w-full rounded-2xl px-6 py-3.5 text-base font-bold text-zinc-950 shadow-lg transition-all hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {saving ? 'Salvando...' : 'Começar a Treinar 💪'}
              </button>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
