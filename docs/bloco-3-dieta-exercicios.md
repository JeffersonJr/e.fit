# Bloco 3 — Dieta, lista familiar e exercícios

## Estrutura entregue

- `family_links`: convites por e-mail, vínculo aceito e encerramento. Convites só podem ser criados/respondidos pelos RPCs protegidos.
- `diet_active_choices`: alternativa da refeição e variantes escolhidas pelo titular; a lista familiar consulta as mesmas escolhas.
- `family_shopping_diet_items()`: retorna somente ingredientes de dietas ativas de membros aceitos, incluindo categoria, unidade e frequência semanal de treino. A tela soma quantidades por ingrediente, categoria e unidade.
- `meal_compliance_logs`: registro da refeição, foto privada, refeição e timestamp; fotos ficam no bucket privado `meal-photos` dentro da pasta do próprio usuário.
- `workout_exercises.image_url` e `illustration_alt_text`: permitem substituir o fallback vetorial por uma ilustração própria; o catálogo também lê a imagem cadastrada em `exercises`.

## Aplicar no Supabase

1. Confira que o projeto Supabase está apontado para o ambiente correto e que o schema base já foi aplicado.
2. Execute a migration `supabase/migrations/20261209000000_diet_family_compliance_exercises.sql` usando `supabase db push` ou o fluxo de migrations adotado pelo projeto.
3. Atualize os tipos do Supabase gerados no projeto, se forem mantidos em arquivo separado.
4. Publique a aplicação. Não há segredo novo nem chave de serviço no frontend; as operações privilegiadas ficam em RPCs `SECURITY DEFINER` com `auth.uid()` e busca restrita aos vínculos aceitos.

## Verificação manual

1. Entre com duas contas Supabase, convide o e-mail da segunda conta no Perfil e aceite o convite nela. Confira que o vínculo aparece dos dois lados.
2. Deixe uma dieta ativa em cada conta. Selecione opções e variantes e abra Lista de Compras. Confira que os ingredientes do membro vinculado são somados com os seus e agrupados por categoria/unidade. Teste refeição marcada “apenas em dias de treino” com e sem rotina semanal.
3. Na tela Dieta, escolha “Registrar” em uma refeição, use a câmera ou selecione JPG/PNG/WebP até 10 MB. Confira a miniatura, badge e horário; recarregue a tela para conferir persistência. Um arquivo inválido deve exibir mensagem amigável.
4. Abra criar/editar treino. Confira a ilustração vetorial neutra no catálogo e na ficha; adicione uma URL de imagem válida e depois inválida para observar a imagem e o fallback. A mesma ilustração aparece no detalhe do treino.
5. Revogue um convite ou encerre um vínculo e confirme que os itens do familiar deixam de entrar na lista.

## Decisões e limites

- As imagens do catálogo não vêm de um banco de ilustrações de terceiros. O projeto aceita `image_url` cadastrada e mostra uma silhueta SVG neutra quando não há imagem ou ela falha.
- O convite fica disponível para a conta cujo e-mail corresponde ao convite, mas esta alteração não integra um provedor de e-mail para envio de convite. A pessoa precisa acessar o app para aceitar.
- A soma considera as variantes ativas que cada usuário salvou. Contas que ainda não selecionaram uma variante usam a variante padrão e, na ausência dela, a primeira variante cadastrada.
- As fotos e registros são privados por usuário; apagar ou substituir uma dieta encerra os registros vinculados à dieta. Cada upload tem limite de 10 MB e aceita JPG, PNG e WebP.
