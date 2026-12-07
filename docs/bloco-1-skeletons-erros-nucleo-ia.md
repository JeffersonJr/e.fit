# Bloco 1 · Skeletons, erros e Núcleo de I.A.

## Implementação

- `src/components/PageSkeletons.tsx` contém skeletons responsivos e compatíveis com os temas claro/escuro para Dieta, Treino, Perfil, Lista de Compras, Feed Social e Vitrine de Profissionais. Os skeletons de Feed Social e Vitrine estão prontos para uso quando essas páginas forem adicionadas; elas ainda não existem nem têm rotas no app.
- As telas existentes de Dieta, Treinos e Lista de Compras usam skeletons no carregamento. O Perfil usa skeleton no bloco de atividade; a tela não tem estado de carregamento global próprio.
- `src/lib/requestErrors.ts` converte erros comuns em mensagens voltadas ao usuário, sem expor respostas técnicas do provedor.
- `src/components/AppErrorBoundary.tsx` oferece recuperação para falhas de renderização e reporta erros críticos autenticados pela Edge Function `error-alert`.
- A migration cria `public.error_logs`, bloqueia acesso direto pelo cliente e disponibiliza a leitura apenas pelo RPC `admin_error_logs`, que verifica a conta administradora. O painel `/dashboardefit` mostra os registros recentes.
- `supabase/functions/error-alert` verifica o JWT do usuário, aplica limite de 10 eventos/minuto por usuário, grava o evento e tenta enviar alerta por e-mail e pelo webhook opcional.
- `src/components/AiCore.tsx` implementa o icosaedro translúcido com estados `idle`, `thinking`, `success` e `error`. Ele aparece na Home e nos fluxos de geração de dieta/treino. Respeita `prefers-reduced-motion`.

## Configurar o Supabase

1. Aplique a migration em um projeto de desenvolvimento ou homologação: `supabase db push` (ou aplique `supabase/migrations/20261207000000_error_logs.sql` pelo mecanismo de migrations já usado no projeto).
2. Configure os secrets da função no projeto Supabase. Nunca coloque esses valores em `VITE_*` ou no código do frontend:

   ```sh
   supabase secrets set RESEND_API_KEY=... ERROR_ALERT_FROM="e.fit alertas <alertas@seu-dominio-verificado.com>"
   ```

   `ERROR_ALERT_FROM` deve usar um domínio verificado no Resend. O destinatário é fixo em `contato@jeffersonjunior.com.br`. Sem `RESEND_API_KEY`, os registros continuam sendo salvos e o alerta de e-mail fica desativado.

3. Para preparar o encaminhamento ao WhatsApp, configure um endpoint seu que receba o evento e o encaminhe pelo provedor WhatsApp escolhido:

   ```sh
   supabase secrets set WHATSAPP_ALERT_WEBHOOK_URL=https://seu-endpoint-seguro.example/efit WHATSAPP_ALERT_WEBHOOK_SECRET=...
   ```

   O POST usa `event: "efit.critical_error"`, os metadados do erro e `Authorization: Bearer <secret>` quando o secret foi definido. Sem URL, nenhum webhook é chamado. O projeto ainda não escolhe um provedor de WhatsApp.

4. Publique a função: `supabase functions deploy error-alert`. Ela usa `SUPABASE_URL`, `SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY` fornecidos pelo ambiente de Edge Functions. A chave de serviço nunca é enviada ao navegador.

## Verificações passo a passo

1. Execute `npm run build` e confirme que a compilação termina sem erros.
2. Inicie o app e abra `/diet`, `/workouts`, `/shopping` e `/profile`. Em uma conexão lenta, confira a forma dos skeletons; alterne Claro/Escuro e valide contraste e bordas.
3. Abra a Home e os fluxos `/create/ai/diet` e `/create/ai/workout`. Gere uma sugestão e confira os estados de repouso, pensando e sucesso. A falha de geração deve apresentar o núcleo em estado de atenção.
4. Para validar o alerta crítico em homologação, lance temporariamente um erro de renderização em uma tela, acesse-a com uma sessão Supabase válida e confirme o fallback amigável. Remova a falha de teste depois.
5. Confira `error_logs` pelo painel `/dashboardefit` da conta administradora. Confirme também que uma conta comum não consegue consultar o RPC `admin_error_logs`.
6. Se configurados, confirme a entrega no Resend e no receptor do webhook. Sem os secrets, a resposta da função informa `emailSent: false` e/ou `whatsappWebhookSent: false`, enquanto o registro continua disponível ao administrador.

## Limites atuais

- Não há páginas ou rotas de Feed Social e Vitrine de Profissionais no repositório; seus skeletons são componentes prontos para integrar quando essas telas forem criadas.
- O Perfil não possui carregamento geral; o skeleton é aplicado ao bloco assíncrono de atividade. `ProfileSkeleton` completo está disponível caso a página passe a ter estado de carregamento global.
- O WhatsApp é um gancho webhook genérico. É necessário hospedar/configurar o receptor e vinculá-lo à API/provedor de WhatsApp adotado.
- O envio de e-mail depende de `RESEND_API_KEY` e de remetente autorizado no Resend; a integração não envia alertas até esses secrets estarem ativos.
- O projeto não declara scripts de lint ou teste automatizado no `package.json`; a compilação de produção é a verificação executável disponível.
