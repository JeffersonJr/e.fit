import { CircleHelp } from 'lucide-react';
import { useId, useRef, useState } from 'react';

export function InfoTooltip({ label, description }: { label: string; description: string }) {
  const id = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ left: number; top?: number; bottom?: number }>({ left: 16, top: 16 });

  function placeTooltip() {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.min(224, window.innerWidth - 32);
    const left = Math.max(16, Math.min(rect.left, window.innerWidth - width - 16));
    if (rect.top > 210) setPosition({ left, bottom: window.innerHeight - rect.top + 8 });
    else setPosition({ left, top: Math.max(16, Math.min(rect.bottom + 8, window.innerHeight - 176)) });
  }

  return (
    <span className="group relative inline-flex shrink-0" onPointerEnter={(event) => { if (event.pointerType === 'mouse') { placeTooltip(); setOpen(true); } }} onPointerLeave={(event) => { if (event.pointerType === 'mouse' && document.activeElement !== buttonRef.current) setOpen(false); }}>
      <button
        ref={buttonRef}
        type="button"
        aria-label={`Ajuda: ${label}`}
        aria-expanded={open}
        aria-describedby={id}
        onClick={() => { placeTooltip(); setOpen(true); }}
        onFocus={() => { placeTooltip(); setOpen(true); }}
        onBlur={() => setOpen(false)}
        onKeyDown={(event) => { if (event.key === 'Escape') { setOpen(false); event.currentTarget.blur(); } }}
        className="touch-target -my-2 -mr-2 inline-flex items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-emerald-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
      >
        <CircleHelp className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      <span id={id} role="tooltip" style={{ ...position, width: 'min(14rem, calc(100vw - 2rem))' }} className={`fixed z-50 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 text-left text-xs leading-relaxed font-normal text-[var(--text-secondary)] shadow-xl ${open ? 'block' : 'hidden group-hover:block group-focus-within:block'}`}>
        <strong className="mb-1 block text-[var(--text-primary)]">{label}</strong>{description}
      </span>
    </span>
  );
}
