import { useState } from 'react';

interface ExerciseIllustrationProps {
  imageUrl?: string | null;
  muscleGroup?: string | null;
  alt?: string | null;
  className?: string;
}

export function ExerciseIllustration({ imageUrl, muscleGroup, alt, className = '' }: ExerciseIllustrationProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showImage = Boolean(imageUrl && failedUrl !== imageUrl);
  const lower = (muscleGroup ?? '').toLocaleLowerCase('pt-BR');
  const accent = /perna|quadr|posterior|glúteo|panturrilha/.test(lower) ? '#8b5cf6' : /abdômen|core/.test(lower) ? '#f59e0b' : '#14b8a6';
  return <div role="img" aria-label={alt || `Ilustração demonstrativa de ${muscleGroup || 'exercício'}`} className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-gradient-to-br from-emerald-500/10 via-[var(--bg-elevated)] to-sky-500/10 ${className}`}>
    {showImage ? <img src={imageUrl!} alt={alt || `Execução: ${muscleGroup || 'exercício'}`} loading="lazy" onError={() => setFailedUrl(imageUrl!)} className="h-full w-full object-cover" /> : <svg viewBox="0 0 120 120" aria-hidden="true" className="h-[72%] w-[72%] text-[var(--text-muted)]">
      <circle cx="60" cy="23" r="10" fill="currentColor" opacity=".55" />
      <path d="M48 39 Q60 33 72 39 L78 66 Q70 73 63 66 L60 53 L57 66 Q50 73 42 66Z" fill="currentColor" opacity=".3" stroke="currentColor" strokeWidth="3" />
      <path d="M47 43 31 60M73 43 89 60M51 68 43 96M69 68 77 96" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="7" />
      <path d="M52 43 Q60 37 68 43 L65 59 Q60 64 55 59Z" fill={accent} opacity=".75" />
      <circle cx="30" cy="61" r="4" fill={accent} opacity=".7"/><circle cx="90" cy="61" r="4" fill={accent} opacity=".7"/>
    </svg>}
    {!showImage && <span className="absolute bottom-1.5 text-[9px] font-semibold text-[var(--text-muted)]">{muscleGroup || 'Exercício'}</span>}
  </div>;
}
