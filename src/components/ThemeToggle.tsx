import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from '@/hooks/useTheme';

interface ThemeToggleProps {
  compact?: boolean;
  className?: string;
}

export function ThemeToggle({ compact = false, className = '' }: ThemeToggleProps) {
  const { theme, toggleTheme } = useTheme();
  const nextTheme = theme === 'system' ? 'claro' : theme === 'light' ? 'escuro' : 'sistema';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={`Alternar para tema ${nextTheme}`}
      title={`Tema atual: ${theme === 'system' ? 'Sistema' : theme === 'light' ? 'Claro' : 'Escuro'}. Próximo: ${nextTheme}.`}
      className={`touch-target inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] ${className}`}
    >
      {theme === 'system' ? <Monitor className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" /> : theme === 'light' ? <Sun className="h-4 w-4 text-amber-500" aria-hidden="true" /> : <Moon className="h-4 w-4 text-sky-400" aria-hidden="true" />}
      {!compact && <span>{theme === 'system' ? 'Sistema' : theme === 'light' ? 'Claro' : 'Escuro'}</span>}
    </button>
  );
}
