import type { ReactNode } from 'react';

function Bone({ className = '' }: { className?: string }) {
  return <span aria-hidden="true" className={`block animate-pulse rounded-xl bg-[var(--bg-elevated)] ${className}`} />;
}

function SkeletonPage({ label, children }: { label: string; children: ReactNode }) {
  return <div role="status" aria-label={`Carregando ${label}`} className="space-y-5" aria-busy="true">{children}<span className="sr-only">Carregando {label}…</span></div>;
}

export function DietSkeleton() {
  return <SkeletonPage label="sua dieta"><div className="space-y-2"><Bone className="h-3 w-24"/><Bone className="h-8 w-52 max-w-full"/><Bone className="h-4 w-72 max-w-full"/></div><div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{Array.from({length:4},(_,i)=><div key={i} className="efit-surface space-y-3 rounded-2xl border p-4"><Bone className="h-3 w-20"/><Bone className="h-7 w-16"/></div>)}</div><div className="efit-surface space-y-4 rounded-3xl border p-4 sm:p-5"><div className="flex items-center justify-between"><Bone className="h-5 w-36"/><Bone className="h-10 w-28"/></div><div className="grid gap-3 sm:grid-cols-2">{[0,1].map((i)=><div key={i} className="rounded-2xl border border-[var(--border-subtle)] p-4"><Bone className="h-4 w-28"/><Bone className="mt-3 h-3 w-full"/><Bone className="mt-2 h-3 w-4/5"/><Bone className="mt-4 h-10 w-full"/></div>)}</div></div></SkeletonPage>;
}

export function WorkoutSkeleton() {
  return <SkeletonPage label="seus treinos"><div className="grid gap-3 sm:grid-cols-2">{[0,1,2,3].map((i)=><div key={i} className="efit-surface space-y-3 rounded-2xl border p-4"><div className="flex justify-between"><Bone className="h-5 w-32"/><Bone className="h-8 w-8"/></div><Bone className="h-3 w-4/5"/><Bone className="h-3 w-2/3"/><div className="flex gap-2 pt-2"><Bone className="h-9 flex-1"/><Bone className="h-9 w-10"/></div></div>)}</div></SkeletonPage>;
}

export function WorkoutCardsSkeleton() {
  return <div role="status" aria-label="Carregando treinos" aria-busy="true" className="grid gap-3 sm:grid-cols-2"><span className="sr-only">Carregando treinos…</span>{[0,1].map((i)=><div key={i} className="efit-surface space-y-3 rounded-2xl border p-4"><div className="flex justify-between"><Bone className="h-5 w-32"/><Bone className="h-8 w-8"/></div><Bone className="h-3 w-4/5"/><Bone className="h-3 w-2/3"/><div className="flex gap-2 pt-2"><Bone className="h-9 flex-1"/><Bone className="h-9 w-10"/></div></div>)}</div>;
}

export function ShoppingSkeleton() {
  return <SkeletonPage label="sua lista de compras"><div className="efit-surface space-y-3 rounded-2xl border p-4"><div className="flex justify-between"><Bone className="h-5 w-40"/><Bone className="h-6 w-12"/></div><Bone className="h-2.5 w-full rounded-full"/></div><div className="space-y-2">{Array.from({length:5},(_,i)=><div key={i} className="efit-surface flex min-h-[4.5rem] items-center gap-3 rounded-2xl border p-4"><Bone className="h-7 w-7"/><div className="flex-1 space-y-2"><Bone className="h-4 w-2/3"/><Bone className="h-3 w-1/3"/></div></div>)}</div></SkeletonPage>;
}

export function ProfileSkeleton() {
  return <SkeletonPage label="seu perfil"><div className="space-y-2"><Bone className="h-8 w-40"/><Bone className="h-4 w-64"/></div><div className="efit-surface flex items-center gap-4 rounded-3xl border p-5"><Bone className="h-20 w-20 rounded-full"/><div className="flex-1 space-y-3"><Bone className="h-5 w-40"/><Bone className="h-4 w-56 max-w-full"/><Bone className="h-9 w-28"/></div></div>{[0,1,2].map((i)=><div key={i} className="efit-surface space-y-4 rounded-2xl border p-5"><Bone className="h-5 w-44"/><Bone className="h-11 w-full"/><Bone className="h-11 w-full"/></div>)}</SkeletonPage>;
}

export function ProfileActivitySkeleton() {
  return <div role="status" aria-label="Carregando atividade do perfil" aria-busy="true" className="mt-2 space-y-2"><span className="sr-only">Carregando atividade…</span><Bone className="h-4 w-36"/><Bone className="h-3 w-48 max-w-full"/></div>;
}

export function ProfilePreferencesSkeleton() {
  return <div role="status" aria-label="Carregando preferências" aria-busy="true" className="space-y-3"><span className="sr-only">Carregando preferências…</span>{[0,1].map((i)=><div key={i} className="flex min-h-16 items-center gap-3 rounded-2xl bg-[var(--bg-elevated)] p-3"><Bone className="h-4 w-4 rounded"/><div className="flex-1 space-y-2"><Bone className="h-4 w-32"/><Bone className="h-3 w-52 max-w-full"/></div>{i === 0 && <Bone className="h-10 w-24"/>}</div>)}<Bone className="h-11 w-36"/></div>;
}

export function SocialFeedSkeleton() {
  return <SkeletonPage label="feed social"><div className="space-y-2"><Bone className="h-8 w-44"/><Bone className="h-4 w-64"/></div><Bone className="h-24 w-full rounded-2xl"/>{[0,1,2].map((i)=><article key={i} className="efit-surface space-y-4 rounded-3xl border p-4"><div className="flex items-center gap-3"><Bone className="h-11 w-11 rounded-full"/><div className="space-y-2"><Bone className="h-4 w-32"/><Bone className="h-3 w-24"/></div></div><Bone className="h-4 w-4/5"/><Bone className="h-48 w-full rounded-2xl"/><div className="flex gap-4"><Bone className="h-9 w-20"/><Bone className="h-9 w-20"/></div></article>)}</SkeletonPage>;
}

export function ProfessionalShowcaseSkeleton() {
  return <SkeletonPage label="vitrine de profissionais"><div className="space-y-2"><Bone className="h-8 w-60 max-w-full"/><Bone className="h-4 w-72 max-w-full"/></div><div className="efit-surface flex gap-3 rounded-2xl border p-3"><Bone className="h-11 flex-1"/><Bone className="h-11 w-28"/></div><div className="grid gap-3 sm:grid-cols-2">{[0,1,2,3].map((i)=><article key={i} className="efit-surface overflow-hidden rounded-3xl border"><Bone className="h-32 w-full rounded-none"/><div className="space-y-3 p-4"><div className="flex items-center gap-3"><Bone className="-mt-10 h-16 w-16 rounded-full"/><Bone className="h-5 w-32"/></div><Bone className="h-3 w-full"/><Bone className="h-3 w-4/5"/><div className="flex gap-2"><Bone className="h-7 w-20 rounded-full"/><Bone className="h-7 w-24 rounded-full"/></div><Bone className="h-10 w-full"/></div></article>)}</div></SkeletonPage>;
}

