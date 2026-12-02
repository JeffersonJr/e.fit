type LogoVariant = 'oficial' | 'white' | 'green' | 'blue' | 'gray';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  variant?: LogoVariant;
  className?: string;
}

const sizeConfig = {
  sm: {
    imgHeight: 'h-9',
  },
  md: {
    imgHeight: 'h-10',
  },
  lg: {
    imgHeight: 'h-14',
  },
};

const LOGO_SRC: Record<LogoVariant, string> = {
  oficial: '/logos/efit%20oficial.svg',
  white: '/logos/efit%20white.svg',
  green: '/logos/efit%20green.svg',
  blue: '/logos/efit%20blue.svg',
  gray: '/logos/efit%20gray.svg',
};

/**
 * Logo principal e.fit ("powered by evolves") usando os arquivos SVG oficiais de public/logos
 * com ajuste visual para temas claro e escuro.
 */
export function BrandLogo({
  size = 'md',
  variant = 'oficial',
  className = '',
}: BrandLogoProps) {
  const cfg = sizeConfig[size];
  const src = LOGO_SRC[variant];

  return (
    <div className={`inline-flex items-center select-none ${className}`}>
      {variant === 'oficial' ? (
        <>
          <img
            src={LOGO_SRC.oficial}
            alt="e.fit — powered by evolves"
            className={`${cfg.imgHeight} w-auto object-contain dark:hidden`}
          />
          <img
            src={LOGO_SRC.white}
            alt="e.fit — powered by evolves"
            className={`${cfg.imgHeight} hidden w-auto object-contain dark:block`}
          />
        </>
      ) : (
        <img
          src={src}
          alt="e.fit — powered by evolves"
          className={`${cfg.imgHeight} w-auto object-contain`}
        />
      )}
    </div>
  );
}
