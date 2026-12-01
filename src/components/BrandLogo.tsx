import { useId } from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showPoweredBy?: boolean;
  className?: string;
}

const sizeConfig = {
  sm: {
    icon: 28,
    title: 'text-lg',
    sub: 'text-[10px]',
    gap: 'gap-2',
  },
  md: {
    icon: 36,
    title: 'text-xl',
    sub: 'text-[11px]',
    gap: 'gap-2.5',
  },
  lg: {
    icon: 48,
    title: 'text-3xl',
    sub: 'text-xs',
    gap: 'gap-3',
  },
};

/**
 * Marca gráfica e.fit ("powered by evolves") com hexágono vazado em gradiente esmeralda-ciano.
 */
export function BrandLogo({
  size = 'md',
  showPoweredBy = true,
  className = '',
}: BrandLogoProps) {
  const gradientId = useId();
  const cfg = sizeConfig[size];

  return (
    <div className={`inline-flex items-center ${cfg.gap} select-none ${className}`}>
      <svg
        width={cfg.icon}
        height={cfg.icon}
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient
            id={gradientId}
            x1="6"
            y1="4"
            x2="42"
            y2="44"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#10B981" />
            <stop offset="50%" stopColor="#34D399" />
            <stop offset="100%" stopColor="#0EA5E9" />
          </linearGradient>
        </defs>
        {/* Hexágono externo vazado */}
        <path
          d="M24 3.5L41.75 13.75V34.25L24 44.5L6.25 34.25V13.75L24 3.5Z"
          stroke={`url(#${gradientId})`}
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
        {/* Hexágono interno sutil para profundidade técnica */}
        <path
          d="M24 12.5L33.96 18.25V29.75L24 35.5L14.04 29.75V18.25L24 12.5Z"
          stroke={`url(#${gradientId})`}
          strokeWidth="1.75"
          strokeOpacity="0.45"
          strokeLinejoin="round"
        />
      </svg>

      <div className="flex flex-col leading-none">
        <span className={`${cfg.title} font-extrabold tracking-tight text-[var(--text-primary)]`}>
          e<span className="efit-gradient-text">.fit</span>
        </span>
        {showPoweredBy && (
          <span
            className={`${cfg.sub} font-medium tracking-wide text-[var(--text-muted)] mt-0.5`}
          >
            powered by <strong className="font-semibold text-[var(--text-secondary)]">evolves</strong>
          </span>
        )}
      </div>
    </div>
  );
}
