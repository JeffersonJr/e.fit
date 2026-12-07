# Bloco 4 — Ecossistema de Personal e Nutricionistas

## Modelo relacional

- `professional_profiles`: cadastro profissional, tipo de atuação, apresentação, especialidades, localidade, preço e publicação na vitrine.
- `trainer_student_links`: convite por e-mail e vínculo aceito entre profissional e aluno.
- `professional_billing_config`: configuração global administrada pelo painel (`max_trainer_paid_students`, custo mensal por conta, preço semanal do destaque e moeda).
- `professional_billing_allocations`: responsabilidade de cobrança por vínculo. Até X alunos ativos, o responsável é o profissional; quando a carteira ultrapassa X, os alunos passam a responder pelo custo e o profissional fica isento. Revogação e alteração de X recalculam as alocações.
- `professional_boosts`: solicitações de impulsionamento e referência do pagamento; a vitrine destaca o perfil somente após status `paid` confirmado administrativamente.
- `student_checkin_feedback`: feedback diário, semanal ou mensal, com uma resposta por período e aluno.

Treinos, dietas, sessões, medidas, refeições registradas e check-ins continuam nas tabelas existentes. A migration acrescenta políticas específicas para leitura/edição de profissionais com vínculo aceito; o escopo do próprio usuário permanece. O RPC `trainer_student_overview` expõe o resumo permitido do aluno ligado: peso, aderência calculada a partir de registros de refeição, check-ins e detalhe diário. Dados de medidas e sessões são agregados por esse RPC em vez de conceder leitura direta de todas as colunas.

## Aplicação e uso

1. Aplique `supabase/migrations/20261210000000_professional_ecosystem.sql` no Supabase conectado, após as migrations anteriores do app.
2. No painel administrativo, defina X e o custo mensal em **Planos do ecossistema profissional**.
3. Em **Portal profissional**, Personal Trainer ou Nutricionista cria seu perfil, publica na vitrine e envia convites aos alunos.
4. O aluno entra no mesmo portal para aceitar/recusar; com o vínculo aceito, o profissional pode acompanhar evolução, prescrever pelo portal e abrir os editores completos de treino e dieta do aluno.
5. Alunos vinculados enviam feedback diário, semanal e mensal pelo portal. A tela também aponta os fluxos existentes para executar treinos e seguir dieta.
6. Em **Vitrine profissional**, filtre por nome, localidade ou especialidade. Links de contato são abertos apenas se usam HTTP/HTTPS.

## Segurança

- As tabelas sensíveis ficam com RLS habilitado e sem grants de escrita direta quando a escrita é feita por RPC. Convites só podem ser enviados por um perfil profissional e aceitos pela conta com o e-mail destinatário.
- O vínculo aceito é a condição das políticas adicionais sobre treinos, dietas, medidas, sessões, fotos de refeições e check-ins. Ao revogar, o acesso termina imediatamente.
- O perfil público só aparece na vitrine se `is_published = true`. `is_featured` não pode ser alterado pelo profissional; a confirmação de destaque é privilegiada.
- A configuração X só pode ser alterada por administrador via RPC; a execução reavalia as carteiras ativas.

## Integrações externas e limites

Não há provedor de pagamentos configurado no projeto. O modelo registra quem deve pagar, atualiza alocações quando o limite muda e oferece RPC administrativo para confirmar pagamentos de destaque (`admin_set_professional_boost`), mas não captura cartão nem cria assinaturas. Conecte um gateway e atualize `professional_billing_allocations.status/provider_subscription_id` a partir de webhooks autenticados antes de cobrar usuários. Solicitações de destaque permanecem pendentes até confirmação.

A aderência é uma estimativa baseada em refeições registradas com foto divididas pelas refeições planejadas da dieta ativa no período. Ela não afirma que as refeições não registradas foram descumpridas. O detalhamento atual inclui datas, peso, nome/horário das refeições registradas, sessões de treino e feedbacks; não calcula macros consumidos a partir da foto.
