import { useId, type CSSProperties } from 'react';

export type AiCoreState = 'idle' | 'thinking' | 'success' | 'error';

const stateLabel: Record<AiCoreState, string> = { idle: 'Núcleo de IA em repouso', thinking: 'IA pensando', success: 'IA concluiu com sucesso', error: 'A IA encontrou um problema' };

export function AiCore({ state = 'idle', size = 112, className = '' }: { state?: AiCoreState; size?: number; className?: string }) {
  const style = { '--core-size': `${size}px` } as CSSProperties;
  const maskId = `ai-core-mask-${useId().replace(/:/g, '')}`;
  return <span role="img" aria-label={stateLabel[state]} className={`ai-core ai-core--${state} ${className}`} style={style}>
    <span className="ai-core__glow" aria-hidden="true"/><span className="ai-core__orbit ai-core__orbit--one" aria-hidden="true"/><span className="ai-core__orbit ai-core__orbit--two" aria-hidden="true"/>
    <svg className="ai-core__geometry" viewBox="0 0 120 120" fill="none" aria-hidden="true">
      <defs><mask id={maskId}><rect width="120" height="120" fill="white"/><circle cx="60" cy="60" r="12" fill="black"/></mask></defs>
      <g mask={`url(#${maskId})`}>
      <path d="M60 7 91 19 111 47 102 81 75 108 43 111 15 89 7 56 27 25 60 7Z"/><path d="m60 7 15 41 36-1M60 7 43 49 7 56m53-49 15 41 27 33M60 7 43 49l17 38m15-39L43 49m32-1L60 87 27 25m16 24L15 89m28-40 17 38-17 24m17-24 27-4m-27 4-32 4m59-10-12 37M43 49 27 25m16 24-1 62"/>
      <circle cx="60" cy="7" r="2"/><circle cx="111" cy="47" r="2"/><circle cx="75" cy="108" r="2"/><circle cx="15" cy="89" r="2"/><circle cx="7" cy="56" r="2"/><circle cx="27" cy="25" r="2"/>
      </g>
    </svg>
    <span className="ai-core__particle ai-core__particle--a" aria-hidden="true"/><span className="ai-core__particle ai-core__particle--b" aria-hidden="true"/><span className="ai-core__particle ai-core__particle--c" aria-hidden="true"/>
  </span>;
}

