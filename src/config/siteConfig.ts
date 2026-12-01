export interface InstitutionalBenefit {
  title: string;
  description: string;
}

export const SITE_CONFIG = {
  brandName: 'e.fit',
  poweredBy: 'evolves',
  developerCompany: 'Evolves Tecnologia',
  mission:
    'Ajudar atletas, praticantes de musculação e entusiastas fitness a treinar com inteligência, acompanhar sua evolução real e manter consistência diária.',
  aboutDescription:
    'O e.fit (powered by evolves) reúne planejamento de treinos, execução com timer automático, rotina semanal, dieta com opções e variantes, métricas corporais e gráficos de evolução em uma experiência mobile-first rápida e segura.',
  benefits: [
    {
      title: 'Metas Inteligentes',
      description:
        'Ajuste de treinos e volumes alinhados ao seu nível atual e frequência semanal.',
    },
    {
      title: 'IA no Treino',
      description:
        'Wizard guiado com prévia editável, justificativa por exercício e respeito a restrições.',
    },
    {
      title: 'Métricas Precisas',
      description:
        'Acompanhamento de volume em kg, recordes pessoais (PRs), peso e medidas corporais.',
    },
    {
      title: 'Acompanhamento Contínuo',
      description:
        'Histórico comparativo, rotina semanal multi-sessão e plano alimentar flexível.',
    },
  ] as InstitutionalBenefit[],
  contact: {
    email: 'contato@evolves.site',
    instagramHandle: '@efit.evolves',
    instagramUrl: 'https://instagram.com/efit.evolves',
    whatsappDisplay: '+55 (13) 98132-6869',
    whatsappUrl: 'https://wa.me/5513981326869',
  },
} as const;
