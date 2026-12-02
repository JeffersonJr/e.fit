import {
  Activity,
  Mail,
  MessageSquare,
  Phone,
} from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import { SITE_CONFIG } from '@/config/siteConfig';

export function AboutPage() {
  return (
    <div className="space-y-6 pb-8">
      <section className="efit-surface relative overflow-hidden rounded-3xl border p-6 sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -right-16 h-52 w-52 rounded-full bg-emerald-500/15 blur-3xl"
        />

        <div className="relative">
          <BrandLogo size="lg" />
          <h1 className="mt-5 text-2xl font-extrabold text-[var(--text-primary)]">
            Sobre o {SITE_CONFIG.brandName}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
            {SITE_CONFIG.aboutDescription}
          </p>

          <div className="mt-5 rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-4">
            <h2 className="text-xs font-extrabold tracking-wide text-emerald-500 uppercase">
              Nossa Missão
            </h2>
            <p className="mt-1 text-sm font-medium text-[var(--text-primary)]">
              {SITE_CONFIG.mission}
            </p>
          </div>
        </div>
      </section>

      <section aria-labelledby="about-benefits-heading" className="space-y-3">
        <h2
          id="about-benefits-heading"
          className="text-lg font-extrabold text-[var(--text-primary)]"
        >
          Por que treinar com o {SITE_CONFIG.brandName}
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {SITE_CONFIG.benefits.map((item) => (
            <article key={item.title} className="efit-surface rounded-2xl border p-4">
              <div className="flex items-center gap-2 text-emerald-500">
                <Activity className="h-4 w-4" aria-hidden="true" />
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  {item.title}
                </h3>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                {item.description}
              </p>
            </article>
          ))}
        </div>
      </section>

      <section className="efit-surface rounded-2xl border p-4 text-xs text-[var(--text-muted)]">
        Desenvolvido por{' '}
        <strong className="text-[var(--text-primary)]">
          {SITE_CONFIG.developerCompany}
        </strong>{' '}
        · {SITE_CONFIG.brandName} powered by {SITE_CONFIG.poweredBy}.
      </section>
    </div>
  );
}

export function ContactPage() {
  return (
    <div className="space-y-6 pb-8">
      <div>
        <h1 className="text-2xl font-extrabold text-[var(--text-primary)]">Contato</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Fale com a {SITE_CONFIG.developerCompany} pelos canais abaixo.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <a
          href={`mailto:${SITE_CONFIG.contact.email}`}
          className="efit-surface touch-target flex items-center gap-3 rounded-2xl border p-4 text-[var(--text-primary)] transition-colors hover:border-emerald-500/40"
        >
          <Mail className="h-5 w-5 shrink-0 text-emerald-500" aria-hidden="true" />
          <div>
            <span className="block text-[11px] font-semibold text-[var(--text-muted)]">E-mail</span>
            <span className="font-semibold">{SITE_CONFIG.contact.email}</span>
          </div>
        </a>

        <a
          href={SITE_CONFIG.contact.instagramUrl}
          target="_blank"
          rel="noreferrer"
          className="efit-surface touch-target flex items-center gap-3 rounded-2xl border p-4 text-[var(--text-primary)] transition-colors hover:border-sky-500/40"
        >
          <MessageSquare className="h-5 w-5 shrink-0 text-sky-500" aria-hidden="true" />
          <div>
            <span className="block text-[11px] font-semibold text-[var(--text-muted)]">Instagram</span>
            <span className="font-semibold">{SITE_CONFIG.contact.instagramHandle}</span>
          </div>
        </a>

        <a
          href={SITE_CONFIG.contact.whatsappUrl}
          target="_blank"
          rel="noreferrer"
          className="efit-surface touch-target flex items-center gap-3 rounded-2xl border p-4 text-[var(--text-primary)] transition-colors hover:border-lime-500/40"
        >
          <Phone className="h-5 w-5 shrink-0 text-lime-500" aria-hidden="true" />
          <div>
            <span className="block text-[11px] font-semibold text-[var(--text-muted)]">WhatsApp</span>
            <span className="tabular-nums font-semibold">{SITE_CONFIG.contact.whatsappDisplay}</span>
          </div>
        </a>
      </div>
    </div>
  );
}
