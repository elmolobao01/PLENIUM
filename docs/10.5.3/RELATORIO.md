# PLENIUM Hotelaria 10.5.3 | Duplicação de cadastros ECO

Base PLENIUM-main(20261223-031346).zip, idêntica ao anexo 031505 por SHA-256 (8aa5d293597df78be5fd90d9a7d582da0d61fac8580192072ad456b9775a32aa). Pacote incremental sobre 10.5.2. Sem publicação automática.

## Diagnóstico e correções

1. **Editar acomodação.** O clique atualizava o estado do formulário de topo. A janela de acomodação era exclusiva da duplicação e o controle de abertura comum atendia aos hóspedes. A edição podia ficar fora da área visível. O registro com ID agora abre o editor compartilhado em janela própria com itens e quantidades. O PATCH mantém a identificação e o escopo da unidade. Após salvar, a tela solicita nova leitura e chama a invalidação existente dos caches de cadastro e mapa. A criação e a cópia mantêm fluxos separados.
2. **Pavimentos.** A criação com itens recebe p_floor, a edição grava floor e a cópia usa a classificação de origem. O mapa dependia do texto entregue pela consulta operacional, comparava valores literalmente e podia ocultar o título quando havia um só pavimento. A API agora cruza os IDs da lista e dos detalhes com o cadastro da organização e da unidade. Aplica normalização de espaços, Unicode e variantes de Térreo e consulta o catálogo para perfis de gestão. O filtro e os grupos usam a mesma ordenação com Térreo primeiro. Nenhuma atualização em massa. Não há inferência de que zero seja Térreo. Correspondências ambíguas ficam para revisão. O conteúdo real da acomodação 16 e a causa específica nesse banco não foram verificados.
3. **Diárias.** A ação anterior encaminhava o preço ao formulário genérico que exigia novo nome e recusava célula ocupada. A ação de linha e o botão Duplicar diárias agora usam uma janela própria. A seleção de origem permite restringir categoria e ocupação e cada linha permite escolher suas correspondentes no destino. Só participam preços selecionados. O limite adotado é de 100 células por operação. A substituição exige marcação e confirmação. Ausência de preço não vira zero. Duplicidade, origem como destino, alteração de preço desde a leitura e cadastros inativos bloqueiam a operação. Após o sucesso a matriz recarrega com os filtros de visualização mantidos.
4. **Períodos.** Cada período permanece sob a tarifa principal. A descrição e os avisos ficam à esquerda e a ação à direita, com quebra em telas menores. A janela do período preserva a indicação da tarifa.

## Banco e limites

A nova RPC nexus_hotel_copy_matrix verifica ator, organização, unidade, função e plano. Usa a visão da 10.5.1, bloqueio por unidade e chave de pedido, conferência de valores anteriores e uma chamada à função existente nexus_hotel_save_matrix. A contagem divergente provoca reversão. O pedido e o resultado ficam em nexus_hotel_copy_requests na mesma transação. A execução direta é restrita ao service_role. A migração mantém as tabelas, RLS e a função de duplicação geral. O CORE conserva a edição normal. Nenhum recurso exclusivo do INTEGRA, fluxo comercial, reserva ou regra de cálculo foi desenvolvido ou ampliado.

A operação transfere preços. Os períodos são os da tarifa de destino. A gravação de valores existentes segue o contrato de edição da matriz. Uma célula nova começa sem serviços adicionais. Não há cópia de estrutura, períodos ou histórico. As proteções contra concorrência com gravações externas ao novo fluxo também dependem do controle de versão e unicidade da função de matriz instalada.

## Testes

- npm run validate aprovado. node --test tests/*.mjs com 196 aprovados, 188 anteriores e 8 novos. npm run build aprovado no Next.js 15.5.31, com 50 páginas estáticas.
- Testes da API com Supabase simulado verificaram PATCH do original e da cópia, itens, leitura do pavimento, licença e unidade. Testes de seleção cobriram valores em branco, zero, conflitos, correspondências e substituição.
- Chromium com CSS do build e HTTP simulado em tests/postgres/portal53.cjs verificou edição no CORE e ECO, alteração de quantidade, erro e nova tentativa, fechamento e filtro da matriz. A regressão tests/postgres/eco.cjs também passou.
- PostgreSQL local descartável em tests/postgres/matrix53.cjs verificou migração repetida, CORE, organização e unidade, falha no segundo preço com reversão total, concorrência, idempotência, substituição, auditoria, origem e total de reserva simulado.
- Para repetir os testes extras, disponibilizar pg, esbuild, playwright-core e @sparticuz/chromium. Executar node tests/postgres/portal53.cjs após o build. Para cada teste PostgreSQL, usar uma base local vazia e descartável separada com PGHOST=127.0.0.1 e PLENIUM_1051_SQL apontando para a migração consolidada anterior. Nunca executar fixtures no Supabase.
- Limite da evidência. O projeto traz chamadas à RPC de matriz, sem sua definição instalada. O ensaio PostgreSQL executou a nova RPC e a migração anterior com dependências simuladas, inclusive o gravador legado. A preservação de reservas reais e dos vínculos deve ser conferida em homologação. Não houve acesso ao banco de produção.

## Ordem de publicação

1. Guardar o commit e o deployment atuais. Em homologação, confirmar 10.5.1 e 10.5.2 instaladas. Verificar que nexus_hotel_save_matrix(uuid,uuid,uuid,jsonb) aceita p_org, p_unit, p_actor e p_data, confere record_id e previous_value e devolve updated. Se divergir, interromper antes da publicação.
2. Executar somente supabase/migrations/PLENIUM-10.5.3.sql no editor SQL. Verificar conclusão da transação. Não reaplicar migrações antigas.
3. Sobrepor os arquivos na raiz do projeto. Preparar primeiro hotel-floor.mjs, hotel-matrix-copy.mjs e hotel-matrix-copy.jsx, depois os demais arquivos de src, os testes e a documentação. Enviar tudo no mesmo commit. Não publicar cada arquivo separadamente.
4. Conferir build e testar em homologação. Depois de aprovados os itens abaixo, repetir a mesma ordem em produção.

## Conferência dirigida

- Editar uma acomodação original e uma duplicada, salvar item e quantidade e reabrir. Conferir acesso de edição no CORE sem duplicação.
- Filtrar Térreo e conferir 01 e 16 no mapa, no detalhe e no cadastro. Verificar que um registro ambíguo não foi reclassificado.
- Copiar uma célula e depois duas selecionadas. Conferir uma sem preço, uma preservada e outra com substituição confirmada. Verificar vínculos de períodos, serviços e total contratado de uma reserva preexistente. Consultar o pedido pelo request_id no diário.
- Conferir legibilidade e alertas dos períodos em tela estreita e ampla.

## Reversão

Restaurar o deployment anterior, reverter o commit e aguardar o término das chamadas em andamento. Se a RPC foi criada exclusivamente por esta entrega e não há versão posterior dependente, executar o trecho abaixo. Se já existia antes da instalação, restaurar sua definição anterior.

~~~sql
begin;
drop function if exists public.nexus_hotel_copy_matrix(uuid,uuid,uuid,jsonb);
notify pgrst, 'reload schema';
commit;
~~~

A reversão técnica preserva as gravações confirmadas e a auditoria. Eventuais correções de preços já confirmados exigem revisão individual a partir do diário.

## Arquivos do pacote

- docs/10.5.3/RELATORIO.md
- src/app/api/portal/hotelaria/route.js
- src/app/portal/hotel-duplicate.css
- src/app/portal/hotel-floor.mjs
- src/app/portal/hotel-map-board.jsx
- src/app/portal/hotel-matrix-copy.jsx
- src/app/portal/hotel-matrix-copy.mjs
- src/app/portal/hotel-price-matrix.jsx
- src/app/portal/hotel-rates.jsx
- src/app/portal/hotelaria.jsx
- tests/hotel-eco1053.test.mjs
- tests/postgres/matrix53.cjs
- tests/postgres/portal53.cjs
- supabase/migrations/PLENIUM-10.5.3.sql
