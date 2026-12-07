# Bloco 2 · Perfil, academias e Social

## O que foi implementado

- O Perfil agora edita cidade/região, focos de treino e visibilidade na descoberta. Mostra contadores e listas de seguidores/seguindo e academias vinculadas.
- O handle de Instagram é validado e consultado pela Edge Function `instagram-gym-lookup`. Nome e logo vêm de um provedor configurado; sem provedor, o perfil usa `@handle` e ícone neutro. Imagens quebradas também voltam ao ícone neutro.
- Academias podem ser associadas a treinos gerados por IA, templates rápidos, treinos criados/editados e marcadas em publicações.
- A aba Social oferece feed com fotos de treino/dieta, curtidas, comentários, seguir pessoas, descoberta por academia/foco/objetivo e denúncias de posts/comentários.
- O bucket `social-media` é privado. Imagens só podem ser enviadas para a pasta do usuário; a leitura assinada é liberada para conteúdo publicado.
- Posts/comentários passam por filtro local e validação no servidor antes de serem publicados. Um webhook de moderação pode aprovar, rejeitar ou manter o conteúdo em revisão; se estiver configurado e ficar indisponível, o conteúdo aguarda revisão.
- Denúncias são gravadas com RLS e encaminhadas ao webhook de moderação quando configurado.

## Banco e políticas

Aplique `supabase/migrations/20261208000000_social_gyms_feed.sql` antes de publicar as funções. Ela acrescenta campos sociais ao perfil, associações academia/usuário/treino e as tabelas `social_follows`, `social_posts`, `social_post_likes`, `social_comments` e `social_reports`. Os RPCs `social_feed`, `social_discover_people`, `social_my_connections`, `social_profile_counts` e `social_post_comments` retornam somente os campos públicos necessários. E-mail e medidas corporais não entram nas consultas sociais.

As gravações moderadas passam pelas Edge Functions com autenticação e chave de serviço no servidor. RLS limita conexões e academias ao usuário, impede novos follows a perfis ocultos, restringe fotos ao próprio armazenamento e mantém as denúncias privadas para quem as registrou. As funções de feed/descoberta só retornam perfis com visibilidade social ativa; cada pessoa ainda pode ver seu próprio conteúdo publicado.

## Configuração e publicação

1. Aplique a migration em desenvolvimento/homologação e confira que o bucket `social-media` foi criado como privado.
2. Publique as funções:

   ```sh
   supabase functions deploy instagram-gym-lookup
   supabase functions deploy social-content
   ```

3. Para resolver nome e logo do Instagram, configure no ambiente da Edge Function um provedor autorizado. O Instagram não permite busca pública irrestrita por handle; sem integração/credencial, a aplicação preserva o handle como fallback.

   ```sh
   supabase secrets set INSTAGRAM_PROFILE_LOOKUP_URL=https://seu-provedor.example/profile INSTAGRAM_PROFILE_LOOKUP_SECRET=...
   ```

   O endpoint recebe `?username=handle` e deve responder JSON com `display_name` (ou `full_name`/`name`) e opcionalmente `profile_picture_url` (ou `avatar_url`/`logo_url`). Somente URLs HTTPS são exibidas.

4. Para integrar moderação externa antes da publicação e para receber denúncias, configure um endpoint que responda JSON com `decision: approved`, `rejected` ou `review`:

   ```sh
   supabase secrets set CONTENT_MODERATION_WEBHOOK_URL=https://seu-provedor.example/moderate CONTENT_MODERATION_WEBHOOK_SECRET=...
   ```

   O webhook recebe `event: efit.content.pre_publish` com texto e URL temporária assinada da imagem; denúncias usam `event: efit.content.report`. Sem provedor, apenas o filtro local de termos é aplicado. Esse filtro não substitui moderação automatizada ou humana abrangente.

5. Sincronize nomes/logos das academias já cadastradas em um ambiente administrativo seguro:

   ```sh
   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... INSTAGRAM_PROFILE_LOOKUP_URL=... INSTAGRAM_PROFILE_LOOKUP_SECRET=... node scripts/sync-instagram-gyms.mjs
   ```

   O script lê as academias existentes e atualiza metadados do provedor. A chave `SUPABASE_SERVICE_ROLE_KEY` é privilegiada: mantenha-a somente no ambiente seguro e nunca em `VITE_*`, navegador ou repositório.

## Validação manual

1. Abra Perfil, atualize cidade e focos, alterne visibilidade social e salve. Com duas contas de teste, confirme que a conta privada deixa de aparecer na descoberta.
2. Vincule um handle de academia, confira o fallback quando o provedor não estiver configurado e valide o fallback de imagem desativando/bloqueando a imagem do perfil.
3. Gere um treino de IA ou salve/edite um template e confirme que o cartão do treino exibe a academia selecionada.
4. Abra Social, publique uma foto de treino e uma de dieta, curta, siga uma pessoa, comente e denuncie publicação/comentário. Confira os dados no Supabase e as permissões usando também uma conta diferente.
5. Teste uma legenda/comentário com termo bloqueado: o frontend deve impedir o envio; chamadas diretas à Edge Function também são validadas no servidor.
6. Com o webhook de moderação ligado, teste aprovar, rejeitar, revisão e indisponibilidade. Verifique `moderation_status`, `moderation_payload` e o status privado de denúncias.
7. Rode `npm run build`. O repositório ainda não declara scripts de lint ou testes automatizados.

## Limites

- A busca de perfil/logo do Instagram depende de um provedor autorizado que não está configurado no repositório; o handle e fallback visual funcionam sem ele.
- O webhook de moderação não escolhe um fornecedor. A fila de revisão fica registrada no banco; um painel de moderação administrativa dedicado ainda não faz parte deste bloco.
- A integração social exige sessão Supabase e migrations/funções publicadas; o fallback local isolado do app não armazena feed social.
