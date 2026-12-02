import { CircleHelp } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';

export function InfoTooltip({ label, description }: { label: string; description: string }) {
  const id = useId();
  const rootRef = useRef<HTMLSpanElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const tooltipRef = useRef<HTMLSpanElement>(null);
  const pointerActivation = useRef(false);
  const keyboardFocus = useRef(false);
  const hovered = useRef(false);
  const closeTimer = useRef<number | null>(null);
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

  function clearCloseTimer() {
    if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
    closeTimer.current = null;
  }

  function scheduleMouseLeaveClose() {
    clearCloseTimer();
    closeTimer.current = window.setTimeout(() => {
      if (!hovered.current && !keyboardFocus.current) setOpen(false);
    }, 120);
  }

  function toggleFromTrigger() {
    clearCloseTimer();
    setOpen((current) => {
      const next = !current;
      if (next) placeTooltip();
      return next;
    });
  }

  useEffect(() => {
    if (!open) return;
    const closeIfOutside = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (rootRef.current?.contains(target) || tooltipRef.current?.contains(target)) return;
      hovered.current = false;
      keyboardFocus.current = false;
      setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      hovered.current = false;
      keyboardFocus.current = false;
      setOpen(false);
      buttonRef.current?.blur();
    };
    document.addEventListener('pointerdown', closeIfOutside, true);
    document.addEventListener('keydown', closeOnEscape, true);
    return () => {
      document.removeEventListener('pointerdown', closeIfOutside, true);
      document.removeEventListener('keydown', closeOnEscape, true);
    };
  }, [open]);

  useEffect(() => () => clearCloseTimer(), []);

  return (
    <span ref={rootRef} className="relative inline-flex shrink-0">
      <button
        ref={buttonRef}
        type="button"
        aria-label={`Ajuda: ${label}`}
        aria-expanded={open}
        aria-describedby={id}
        onPointerDown={() => { pointerActivation.current = true; }}
        onPointerEnter={(event) => {
          if (event.pointerType !== 'mouse') return;
          hovered.current = true;
          keyboardFocus.current = false;
          clearCloseTimer();
          placeTooltip();
          setOpen(true);
        }}
        onPointerLeave={(event) => {
          if (event.pointerType !== 'mouse') return;
          hovered.current = false;
          scheduleMouseLeaveClose();
        }}
        onClick={() => {
          pointerActivation.current = false;
          toggleFromTrigger();
        }}
        onFocus={() => {
          if (pointerActivation.current) return;
          keyboardFocus.current = true;
          placeTooltip();
          setOpen(true);
        }}
        onBlur={() => {
          keyboardFocus.current = false;
          if (!hovered.current) setOpen(false);
        }}
        className="touch-target -my-2 -mr-2 inline-flex items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-emerald-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
      >
        <CircleHelp className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      <span
        ref={tooltipRef}
        id={id}
        role="tooltip"
        aria-hidden={!open}
        onPointerEnter={(event) => {
          if (event.pointerType !== 'mouse') return;
          hovered.current = true;
          clearCloseTimer();
        }}
        onPointerLeave={(event) => {
          if (event.pointerType !== 'mouse') return;
          hovered.current = false;
          scheduleMouseLeaveClose();
        }}
        style={{ ...position, width: 'min(14rem, calc(100vw - 2rem))' }}
        className={`fixed z-50 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 text-left text-xs leading-relaxed font-normal text-[var(--text-secondary)] shadow-xl ${open ? 'block' : 'hidden'}`}
      >
        <strong className="mb-1 block text-[var(--text-primary)]">{label}</strong>
        {description}
      </span>
    </span>
  );
}
