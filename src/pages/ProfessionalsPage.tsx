import { useEffect, useState } from 'react';
import { BadgeCheck, MapPin, Search, Sparkles, Stethoscope } from 'lucide-react';
import { getProfessionalDirectory, type DirectoryProfessional } from '@/services/professionalService';
import { useToast } from '@/hooks/useToast';
import { ProfessionalShowcaseSkeleton } from '@/components/PageSkeletons';
import { friendlyRequestError } from '@/lib/requestErrors';

function safeContact(value:string|null){ if(!value) return null; try { const url=new URL(value); return ['https:','http:'].includes(url.protocol)?url.toString():null; } catch { return null; } }

export function ProfessionalsPage(){
  const [query,setQuery]=useState(''); const [rows,setRows]=useState<DirectoryProfessional[]>([]); const [loading,setLoading]=useState(true); const {showToast}=useToast();
  useEffect(()=>{ let active=true; setLoading(true); void getProfessionalDirectory(query).then((data)=>{if(active)setRows(data);}).catch((error)=>showToast({type:'error',title:'Vitrine indisponível',description:friendlyRequestError(error,'Não foi possível carregar os profissionais agora.','professionals.directory')})).finally(()=>{if(active)setLoading(false);}); return ()=>{active=false;}; },[query,showToast]);
  return <div className="space-y-5 pb-8"><header><p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-600"><Stethoscope className="h-4 w-4"/>Vitrine de profissionais</p><h1 className="mt-1 text-2xl font-extrabold text-[var(--text-primary)]">Encontre seu profissional de saúde</h1><p className="mt-1 text-sm text-[var(--text-secondary)]">Personais e nutricionistas para acompanhar seus objetivos.</p></header>
    <label className="flex items-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3"><Search className="h-4 w-4 text-[var(--text-muted)]"/><span className="sr-only">Buscar por nome, especialidade ou cidade</span><input value={query} onChange={(e)=>setQuery(e.target.value)} placeholder="Nome, especialidade ou cidade" className="touch-target min-w-0 flex-1 bg-transparent text-sm text-[var(--text-primary)] outline-none"/></label>
    {loading?<ProfessionalShowcaseSkeleton />:rows.length===0?<div className="efit-surface rounded-2xl border p-8 text-center text-sm text-[var(--text-secondary)]">Ainda não há profissionais publicados com esses dados.</div>:<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{rows.map((p)=><article key={p.user_id} className={`efit-surface relative flex flex-col rounded-2xl border p-5 ${p.is_featured?'border-amber-400/60 ring-1 ring-amber-400/20':''}`}>
      {p.is_featured&&<span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-amber-400/15 px-2.5 py-1 text-[10px] font-extrabold text-amber-700 dark:text-amber-300"><Sparkles className="h-3 w-3"/>Destaque</span>}
      <div className="flex items-start gap-3"><span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-600"><Stethoscope className="h-6 w-6"/></span><div className="min-w-0 pr-12"><h2 className="font-extrabold text-[var(--text-primary)]">{p.display_name}</h2><p className="mt-0.5 text-xs font-semibold text-emerald-600">{p.profession==='both'?'Personal e Nutricionista':p.profession==='nutritionist'?'Nutricionista':'Personal Trainer'}</p></div></div>
      <p className="mt-3 text-sm font-bold text-[var(--text-primary)]">{p.headline}</p><p className="mt-1 line-clamp-3 flex-1 text-xs leading-relaxed text-[var(--text-secondary)]">{p.bio}</p>
      <div className="mt-3 flex flex-wrap gap-1.5">{p.specialties.slice(0,4).map((tag)=><span key={tag} className="rounded-full bg-[var(--bg-elevated)] px-2.5 py-1 text-[10px] font-semibold text-[var(--text-secondary)]">{tag}</span>)}</div>
      <div className="mt-3 flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]"><span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5"/>{p.city||'Atendimento remoto'}</span><span>{p.price_from!=null?`A partir de R$ ${Number(p.price_from).toFixed(2).replace('.',',')}`:'Consulte valores'}</span></div>
      {safeContact(p.public_contact_url)?<a href={safeContact(p.public_contact_url)!} target="_blank" rel="noreferrer" className="touch-target mt-4 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white"><BadgeCheck className="h-4 w-4"/>Entrar em contato</a>:<p className="mt-4 rounded-xl bg-[var(--bg-elevated)] p-2 text-center text-xs text-[var(--text-muted)]">Contato ainda não informado</p>}
    </article>)}</div>}
  </div>;
}
