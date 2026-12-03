import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { LoaderCircle, X } from 'lucide-react';

type Props = { src: string; busy?: boolean; onCancel: () => void; onConfirm: (file: File) => void };

export function AvatarCropDialog({ src, busy = false, onCancel, onConfirm }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const dragRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [ready, setReady] = useState(false);

  useEffect(() => { setReady(false); setZoom(1); setOffset({ x: 0, y: 0 }); }, [src]);
  const draw = () => {
    const canvas = canvasRef.current, image = imageRef.current;
    if (!canvas || !image || !image.naturalWidth) return;
    const ctx = canvas.getContext('2d'); if (!ctx) return;
    const size = 320; canvas.width = size; canvas.height = size;
    const scale = Math.max(size / image.naturalWidth, size / image.naturalHeight) * zoom;
    const w = image.naturalWidth * scale, h = image.naturalHeight * scale;
    ctx.clearRect(0, 0, size, size); ctx.save(); ctx.beginPath(); ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2); ctx.clip();
    ctx.drawImage(image, (size - w) / 2 + offset.x, (size - h) / 2 + offset.y, w, h); ctx.restore();
  };
  useEffect(() => { if (ready) draw(); }, [ready, zoom, offset]);
  function pointerDown(event: PointerEvent<HTMLCanvasElement>) {
    dragRef.current = { x: event.clientX, y: event.clientY, ox: offset.x, oy: offset.y };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function pointerMove(event: PointerEvent<HTMLCanvasElement>) {
    const start = dragRef.current; if (!start) return;
    setOffset({ x: start.ox + event.clientX - start.x, y: start.oy + event.clientY - start.y });
  }
  function confirm() {
    const canvas = canvasRef.current; if (!canvas) return;
    canvas.toBlob((blob) => { if (!blob) return; onConfirm(new File([blob], 'profile-avatar.jpg', { type: 'image/jpeg' })); }, 'image/jpeg', 0.88);
  }
  return <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-4" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onCancel(); }}>
    <section role="dialog" aria-modal="true" aria-labelledby="avatar-crop-title" className="w-full max-w-md rounded-t-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-[var(--text-primary)] sm:rounded-3xl">
      <div className="flex items-center justify-between"><h2 id="avatar-crop-title" className="font-extrabold">Ajustar foto</h2><button type="button" onClick={onCancel} disabled={busy} aria-label="Cancelar" className="touch-target rounded-xl p-2"><X className="h-5 w-5" /></button></div>
      <p className="mt-1 text-sm text-[var(--text-secondary)]">Arraste para enquadrar e ajuste o zoom. A imagem será otimizada antes do envio.</p>
      <div className="mt-5 flex justify-center"><canvas ref={canvasRef} width={320} height={320} onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={() => { dragRef.current = null; }} onPointerCancel={() => { dragRef.current = null; }} className="h-64 w-64 touch-none rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] object-cover" aria-label="Prévia arrastável da foto" /></div>
      <img ref={imageRef} src={src} alt="" className="hidden" onLoad={() => setReady(true)} />
      <label className="mt-4 block text-xs font-semibold text-[var(--text-secondary)]">Zoom <input type="range" min="1" max="3" step="0.01" value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="mt-2 w-full accent-emerald-500" /></label>
      <div className="mt-5 grid grid-cols-2 gap-3"><button type="button" onClick={onCancel} disabled={busy} className="touch-target rounded-xl border border-[var(--border-subtle)] px-3 text-sm font-bold">Cancelar</button><button type="button" onClick={confirm} disabled={!ready || busy} className="touch-target efit-gradient inline-flex items-center justify-center gap-2 rounded-xl px-3 text-sm font-bold text-zinc-950 disabled:opacity-50">{busy && <LoaderCircle className="h-4 w-4 animate-spin"/>}{busy ? 'Enviando…' : 'Usar esta foto'}</button></div>
    </section>
  </div>;
}
