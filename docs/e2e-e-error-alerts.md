# Testes E2E e alertas de erro

## E2E local

1. Instale as dependências com `npm install`.
2. Instale Chromium para Playwright uma vez: `npx playwright install chromium`.
3. Execute o smoke público: `npm run test:e2e`.
4. Para incluir as rotas autenticadas gerais, exporte `E2E_EMAIL` e `E2E_PASSWORD` com uma conta de QA do Supabase. As suítes por papel aceitam `E2E_USER_EMAIL/PASSWORD`, `E2E_PERSONAL_EMAIL/PASSWORD`, `E2E_STUDENT_EMAIL/PASSWORD` e `E2E_ADMIN_EMAIL/PASSWORD`; variáveis específicas têm precedência sobre a conta geral. Admin deve ser `contato@jeffersonjunior.com.br`. Não use credenciais de produção nem as coloque no repositório.
5. O onboarding exige uma conta recém-criada e ainda não configurada via `E2E_ONBOARDING_EMAIL/PASSWORD`. O teste verifica a escolha dos três tipos; para submeter e persistir `complete_user_onboarding`, defina também `E2E_MUTATING_TESTS=1` e `E2E_ONBOARDING_ACCOUNT_TYPE=user|personal|student`. Isso altera o cadastro e consome a conta: use uma identidade descartável nova por papel. Para o teste de feedback do aluno, prepare convite de Personal aceito e defina `E2E_STUDENT_LINKED=1`.
6. `E2E_BASE_URL` pode apontar para um servidor já iniciado; sem ela, Playwright sobe Vite em `127.0.0.1:4173`.

Os testes protegem valores secretos via ambiente, mantêm traces/vídeos/screenshots apenas em falha e verificam a página pública, onboarding, permissões por papel, núcleo de IA, skeletons, layout nos temas claro/escuro, filtro social e encaminhamento de erro crítico. Os testes de operações ou conteúdo que precisam de usuário/relacionamento real são pulados com mensagem explícita quando credenciais ou dados QA não foram fornecidos. Um teste E2E simula a chamada da Edge Function; ele não prova envio real de email ou WhatsApp.

## Registro e alertas

Erros de requisição tratados por `friendlyRequestError` passam por `reportAppError`. A camada de frontend encaminha somente severidade crítica para a função `error-alert`; falhas de servidor HTTP (500+) são classificadas como críticas nos fluxos integrados. Erros críticos são limitados por usuário e janela de tempo na Edge Function, registrados em `public.error_logs` usando service role e consultáveis pelo RPC administrativo `admin_error_logs`. RLS nega acesso direto à tabela; somente a função de serviço grava e o RPC autorizado pelo controle administrativo lê.

Implante a migration Supabase antes da função. `error-alert` exige `SUPABASE_URL`, `SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY` no ambiente gerenciado pelo Supabase. Para e-mail, configure `RESEND_API_KEY`; o destino está fixado como `contato@jeffersonjunior.com.br`. Configure `ERROR_ALERT_FROM` se o domínio remetente estiver validado no Resend. Para preparar WhatsApp, defina `WHATSAPP_ALERT_WEBHOOK_URL` e, recomendado, `WHATSAPP_ALERT_WEBHOOK_SECRET`. A ausência dessas variáveis não impede o registro em `error_logs`, mas a respectiva notificação não será enviada. Nunca exponha a service role ou segredos no frontend.

## iOS e Android

Os testes Playwright rodam contra a versão web local. Para validar os wrappers nativos: rode `npm run cap:sync`; abra o iOS com `npm run cap:ios` no Xcode e inicie um Simulator; para Android, abra `npm run cap:android` no Android Studio, escolha um emulador e execute. Use uma conta de QA e confirme login, safe areas, navegação, uploads e permissões nos dispositivos. E-mail/WhatsApp exigem Edge Function implantada e variáveis configuradas no projeto Supabase; o teste local de UI não prova entrega externa.
