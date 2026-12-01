import {
  Activity,
  CheckCircle2,
  Mail,
  MessageSquare,
  Phone,
  Send,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { BrandLogo } from '@/components/BrandLogo';
import { SITE_CONFIG } from '@/config/siteConfig';
import { useToast } from '@/hooks/useToast';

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
  const { showToast } = useToast();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [sentSuccess, setSentSuccess] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (sending) return;

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const trimmedMessage = message.trim();

    if (trimmedName.length < 2) {
      const msg = 'Informe seu nome completo.';
      setFormError(msg);
      showToast({ type: 'error', title: msg });
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      const msg = 'Informe um endereço de e-mail válido.';
      setFormError(msg);
      showToast({ type: 'error', title: msg });
      return;
    }

    if (trimmedMessage.length < 10) {
      const msg = 'Escreva uma mensagem com pelo menos 10 caracteres.';
      setFormError(msg);
      showToast({ type: 'error', title: msg });
      return;
    }

    setFormError(null);
    setSending(true);
    try {
      await new Promise((resolve) => setTimeout(resolve, 450));
      setSentSuccess(true);
      showToast({
        type: 'success',
        title: 'Mensagem enviada!',
        description: `Obrigado pelo contato com a ${SITE_CONFIG.developerCompany}.`,
      });
      setName('');
      setEmail('');
      setMessage('');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Não foi possível enviar sua mensagem. Tente novamente.';
      setFormError(msg);
      showToast({ type: 'error', title: 'Erro ao enviar', description: msg });
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-6 pb-8">
      <div>
        <h1 className="text-2xl font-extrabold text-[var(--text-primary)]">Contato</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Fale com a {SITE_CONFIG.developerCompany} sobre suporte, sugestões ou
          parcerias do {SITE_CONFIG.brandName}.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="efit-surface space-y-3.5 rounded-3xl border p-5 text-sm">
          <h2 className="text-base font-extrabold text-[var(--text-primary)]">
            Canais de atendimento
          </h2>

          <a
            href={`mailto:${SITE_CONFIG.contact.email}`}
            className="touch-target flex items-center gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-[var(--text-primary)] transition-colors hover:border-emerald-500/40"
          >
            <Mail className="h-4 w-4 shrink-0 text-emerald-500" aria-hidden="true" />
            <div>
              <span className="block text-[11px] font-semibold text-[var(--text-muted)]">
                E-mail
              </span>
              <span className="font-semibold">{SITE_CONFIG.contact.email}</span>
            </div>
          </a>

          <a
            href={SITE_CONFIG.contact.instagramUrl}
            target="_blank"
            rel="noreferrer"
            className="touch-target flex items-center gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-[var(--text-primary)] transition-colors hover:border-sky-500/40"
          >
            <MessageSquare className="h-4 w-4 shrink-0 text-sky-500" aria-hidden="true" />
            <div>
              <span className="block text-[11px] font-semibold text-[var(--text-muted)]">
                Instagram
              </span>
              <span className="font-semibold">
                {SITE_CONFIG.contact.instagramHandle}
              </span>
            </div>
          </a>

          <a
            href={SITE_CONFIG.contact.whatsappUrl}
            target="_blank"
            rel="noreferrer"
            className="touch-target flex items-center gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-[var(--text-primary)] transition-colors hover:border-lime-500/40"
          >
            <Phone className="h-4 w-4 shrink-0 text-lime-500" aria-hidden="true" />
            <div>
              <span className="block text-[11px] font-semibold text-[var(--text-muted)]">
                WhatsApp
              </span>
              <span className="tabular-nums font-semibold">
                {SITE_CONFIG.contact.whatsappDisplay}
              </span>
            </div>
          </a>
        </div>

        <form
          noValidate
          onSubmit={(e) => void handleSubmit(e)}
          className="efit-surface space-y-3.5 rounded-3xl border p-5"
        >
          <h2 className="text-base font-extrabold text-[var(--text-primary)]">
            Envie uma mensagem
          </h2>

          {formError && (
            <div
              role="alert"
              className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-500"
            >
              {formError}
            </div>
          )}

          {sentSuccess && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-500"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              Mensagem enviada com sucesso! Responderemos em breve.
            </div>
          )}

          <div>
            <label
              htmlFor="contact-name"
              className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
            >
              Nome *
            </label>
            <input
              id="contact-name"
              type="text"
              required
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setSentSuccess(false);
              }}
              placeholder="Seu nome"
              className="touch-target w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="contact-email"
              className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
            >
              E-mail *
            </label>
            <input
              id="contact-email"
              type="email"
              required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setSentSuccess(false);
              }}
              placeholder="voce@exemplo.com"
              className="touch-target w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="contact-msg"
              className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
            >
              Mensagem *
            </label>
            <textarea
              id="contact-msg"
              rows={4}
              required
              value={message}
              onChange={(e) => {
                setMessage(e.target.value);
                setSentSuccess(false);
              }}
              placeholder="Como podemos ajudar?"
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={sending}
            className="touch-target efit-gradient inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold text-zinc-950 disabled:opacity-50"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            {sending ? 'Enviando...' : 'Enviar Mensagem'}
          </button>
        </form>
      </div>
    </div>
  );
}
