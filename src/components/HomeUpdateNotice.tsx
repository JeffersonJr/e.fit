import { useEffect, useState } from 'react';
import { ArrowUpRight, X } from 'lucide-react';
import { APP_VERSION } from '@/lib/appVersion';
import { getAppPlatform, getLatestRelease, isVersionNewer, type AppRelease } from '@/services/releaseService';

// Reative este sinalizador para voltar a exibir e consultar atualizações na Home.
const HOME_UPDATE_NOTICE_ENABLED = false;

export function HomeUpdateNotice() {
  const [release, setRelease] = useState<AppRelease | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const platform = getAppPlatform();

  useEffect(() => {
    if (!HOME_UPDATE_NOTICE_ENABLED) return;
    let active = true;
    void getLatestRelease(platform)
      .then((latest) => {
        if (!active || !latest || !isVersionNewer(latest.latest_version, APP_VERSION)) return;
        setRelease(latest);
        setDismissed(localStorage.getItem(`efit-update-dismissed:${platform}:${latest.latest_version}`) === 'true');
      })
      .catch(() => {
        // A atualização remota é opcional; a Home continua normal sem rede ou configuração.
      });
    return () => { active = false; };
  }, [platform]);

  if (!HOME_UPDATE_NOTICE_ENABLED) return null;
  if (!release || dismissed) return null;
  const dismiss = () => {
    try {
      localStorage.setItem(`efit-update-dismissed:${platform}:${release.latest_version}`, 'true');
    } catch {
      // Dismissal remains available for this render if storage is unavailable.
    }
    setDismissed(true);
  };

  return (
    <aside className="efit-surface flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-500/25 bg-sky-500/5 p-3 sm:p-4" role="status" aria-label="Atualização disponível">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-[var(--text-primary)]">Há uma versão nova do e.fit</p>
        <p className="mt-0.5 text-xs text-[var(--text-secondary)]">Versão {release.latest_version} disponível para {platform === 'ios' ? 'iOS' : platform === 'android' ? 'Android' : 'web'}.</p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {release.store_url && <a href={release.store_url} target="_blank" rel="noopener noreferrer" className="touch-target inline-flex items-center gap-1 rounded-xl bg-sky-600 px-3 text-xs font-bold text-white hover:bg-sky-700">Ver atualização<ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" /></a>}
        <button type="button" onClick={dismiss} aria-label="Dispensar aviso de atualização" className="touch-target inline-flex items-center justify-center rounded-xl border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"><X className="h-4 w-4" aria-hidden="true" /></button>
      </div>
    </aside>
  );
}
