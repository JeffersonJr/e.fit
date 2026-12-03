# Push do e.fit: configuração de produção

## O que já está no app

- Preferências pessoais em `public.push_preferences`: lembrete diário, horário local, avisos de inatividade e fuso IANA. RLS permite que cada conta leia e edite somente a própria linha.
- Os tokens ficam em `public.push_devices`. Não há política nem privilégio para `anon`/`authenticated`; o app só registra/remove o token por RPC autenticada. O serviço agendado usa a chave `service_role` em ambiente de servidor.
- `push-dispatch` calcula o horário e os dias no fuso salvo e usa `push_delivery_log` para deduplicar. A inatividade usa o último `last_seen_at` autenticado, último login, início de conta e atualização da ofensiva; dispara o marco vigente de 4, 8 ou 14 dias uma vez por período sem atividade.
- Android usa o token FCM do plugin Capacitor; iOS usa token APNs; navegador usa Web Push/VAPID e `public/push-sw.js`.

## Ativar o envio

1. Aplique a migration `20261204000000_push_preferences_and_dispatch.sql` no Supabase.
2. Configure Firebase Cloud Messaging: adicione o `google-services.json` do app Android em `android/app/` e mantenha a configuração Firebase de FCM HTTP v1 disponível. Para iOS, configure a chave APNs no Firebase/Apple Developer e habilite Push Notifications e Background Modes → Remote notifications no target do Xcode. O token de APNs também é enviado diretamente pelo Edge Function.
3. Gere um par de chaves VAPID para a web. Coloque a chave pública em `VITE_WEB_PUSH_VAPID_PUBLIC_KEY` antes do build; não exponha a chave privada no frontend.
4. Faça deploy do Edge Function `push-dispatch` e guarde os segredos apenas no Supabase:

```sh
supabase functions deploy push-dispatch
supabase secrets set FCM_SERVICE_ACCOUNT_JSON='...JSON da conta de serviço Firebase...'
supabase secrets set APNS_AUTH_KEY_P8='...conteúdo .p8...' APNS_KEY_ID='...' APNS_TEAM_ID='...' APNS_BUNDLE_ID='com.evolves.efit' APNS_HOST='api.sandbox.push.apple.com'
supabase secrets set WEB_PUSH_VAPID_PUBLIC_KEY='...' WEB_PUSH_VAPID_PRIVATE_KEY='...' WEB_PUSH_VAPID_SUBJECT='mailto:contato@evolves.site'
```

Use `APNS_HOST='api.push.apple.com'` na distribuição de produção. A conta Firebase usada para FCM precisa ter permissão para enviar mensagens ao projeto Firebase do app.

5. Agende a função a cada 15 minutos. No SQL Editor do Supabase, habilite `pg_cron`, `pg_net` e `vault`, guarde a URL e a chave de serviço no Vault (não cole a chave no job):

```sql
create extension if not exists pg_cron with schema extensions;
create extension if not exists pg_net with schema extensions;
create extension if not exists supabase_vault with schema vault;

select vault.create_secret('https://SEU-PROJETO.supabase.co/functions/v1/push-dispatch', 'efit_push_url');
select vault.create_secret('SUA_SERVICE_ROLE_KEY', 'efit_push_service_role');

select cron.schedule('efit-push-dispatch', '*/15 * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'efit_push_url'),
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'efit_push_service_role'),
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb
  );
$$);
```

Se o job já existir, remova-o antes de recriar com `select cron.unschedule('efit-push-dispatch');`. Nunca use a `service_role` no app, `.env` de frontend, repositório ou SQL público.

## Teste

- Perfil → Notificações: permita as notificações, escolha horário e salve. O navegador só permite Web Push em HTTPS ou `localhost`; endereços `http://192.168.x.x` usados no teste em rede não são contexto seguro para notificações.
- No simulador iOS, Push remoto depende de assinatura/capacidade e APNs; para validar o envio real, use um dispositivo com configuração de desenvolvimento. Android precisa de `google-services.json` e dispositivo/emulador com Google Play Services.
- Para validar os marcos sem esperar, teste a função SQL em ambiente de desenvolvimento ajustando datas de atividade de uma conta de teste; depois restaure os dados. `push_delivery_log` evita repetição para o mesmo marco e ciclo.

## Widget de ofensiva

O widget Android de tela inicial está em `StreakAppWidgetProvider`; o plugin Capacitor grava o payload no armazenamento privado do app e atualiza os widgets. O widget recalcula o estado diário com a data local e toca para abrir o e.fit. O contrato multiplataforma é `StreakWidgetPayload` (`currentStreak`, `bestStreak`, `lastActionDate`, `todayCounted`, `timezone`, `updatedAt`), pronto para um target WidgetKit com App Group no iOS. O projeto atual ainda não contém um target de extensão iOS; a tela Perfil/Home continua mostrando a mesma informação dentro do app.
