# PLENIUM Hotelaria 10.5.2 | Duplicação individual

Base comparada com PLENIUM-main(20261223-023417).zip. O arquivo SQL anterior estava fora do projeto. A validação local utilizou a migração PLENIUM-10.5.1.sql da entrega consolidada. Nenhuma publicação ou operação em produção.

## O que mudou

O ECO passa a abrir a cópia pela linha do cadastro. O painel avançado permanece reservado ao INTEGRA. A janela identifica a origem e reutiliza os editores e campos existentes. A identificação deve ser diferente, com até 100 caracteres. A prévia interna reconsulta a origem e monta o comando no servidor. Confirmar bloqueia novos envios em paralelo. O reenvio do mesmo conteúdo mantém a chave da tentativa. O sucesso fecha a janela e solicita nova leitura no contexto atual. Filtros ou paginação podem deixar o novo registro fora da página. Cancelar descarta o rascunho e uma rejeição permite corrigir os campos.

A antiga ação de editar como novo podia passar pelo cadastro comum. Agora a ação de duplicação usa a RPC nexus_hotel_copy. A API recusa a rota legada com parâmetro copy e exige plano elegível, permissão de gestão e unidade autorizada. O rascunho individual só aceita a própria unidade. Os identificadores de criação, os campos operacionais e os comandos de escrita são definidos pelo servidor. Permanecem as verificações de limite, vínculos, conflitos e idempotência da 10.5.1. A criação manual comum continua disponível conforme o perfil.

## Matriz e conferência dirigida

| Área | Abrangência e verificação em homologação |
|---|---|
| Acomodações | Duplicar, mudar Número ou identificação e revisar capacidade, itens vinculados e quantidades. Conferir a origem e testar o limite. Os itens usam o catálogo existente. A lista é ordenada antes da paginação, incluindo UH 2 antes de UH 10. Verificar também seletores e ocorrências. |
| Diárias | Duplicar ao lado do preço editável na matriz. Salvar alterações pendentes primeiro. Selecionar uma combinação livre de tarifa, modalidade, categoria e ocupação. Conferir recusa de célula ocupada. |
| Tarifas e períodos | Tarifa leva períodos sem seus IDs. Período individual tem ação na linha interna e fica na tarifa original. Alterar rótulo e vigência, recorrência ou prioridade para evitar conflito. |
| Modalidades, pacotes e regras | Conferir dados e vínculos aplicáveis, inclusive serviços e restrições. Os modelos ainda pendentes de configuração permanecem no fluxo Configurar. |
| Produtos e serviços | Usar o cadastro compartilhado de serviços e produtos de consumo. Conferir tipo preservado, valor e forma de cobrança. |
| Limpeza e Governança | Tipos, procedimentos e checklists, materiais e produtos, enxoval e critérios de inspeção. Conferir vínculos e itens obrigatórios. O checklist integra o tipo e os procedimentos, sem histórico de execução. |
| Manutenção | Tipos, categorias, equipamentos e programações preventivas. Conferir categoria, acomodação e próxima execução. Tipos e programações são criados inativos para revisão. Conferir ausência de ordens copiadas. |
| Licença | CORE sem ação. No ECO verificar cancelamento, nome repetido, correção, duplo clique e atualização na mesma aba. Lote, modelos, sequência, cópia entre unidades e estrutura tarifária do INTEGRA com homologação adiada. |

## Validação executada

- npm run validate aprovado.
- node --test tests/*.mjs com 188 aprovados e zero falhas. Mantidos os 180 casos anteriores, com atualização da expectativa da rota obsoleta em hotel-implantacao103 e oito novos casos.
- npm run build aprovado em Next.js 15.5.31, 50 páginas estáticas geradas.
- Chromium e PostgreSQL locais com tests/postgres/eco.cjs. Migração repetida, criação de categoria, preenchimento de acomodação, largura da janela em 390 e 1280 px, cancelar sem POST, erro com preservação, botão ocupado, duas submissões com uma gravação, mensagem, nova linha, modalidade com aba preservada e CORE sem ação. O teste usa interceptação HTTP com copyOperation e RPC real sobre schema.fixture, que simula as funções operacionais dependentes. Para repetir, usar somente banco local vazio e descartável, PGHOST=127.0.0.1, credenciais de teste e PLENIUM_1051_SQL apontando para a migração anterior. Executar node tests/postgres/eco.cjs após o build com pg, esbuild, playwright-core e @sparticuz/chromium disponíveis.
- Não houve validação contra o Supabase de produção nem ensaio visual de cada cadastro ou tema. A matriz acima delimita a conferência restante. Chatbot sem alterações. WhatsApp institucional pendente de homologação separada.

## Ordem obrigatória de publicação

1. Registrar commit e deployment atuais. Conferir que a migração 10.5.1 está instalada. Salvar a definição retornada pela consulta abaixo como arquivo SQL de reversão, com ponto e vírgula final.
2. Executar apenas supabase/migrations/PLENIUM-10.5.2.sql no editor SQL. O ajuste inclui maintenance_category no encaminhamento da RPC ao catálogo existente. Não cria tabelas e não muda as permissões. Se a função divergir ou a verificação de acesso falhar, interromper e comparar a definição. Não executar o relatório como SQL.
3. Sobrepor o pacote na raiz do projeto e enviar em um único commit. Ao preparar manualmente, carregar primeiro individual.mjs e hotel-duplicate.css / hotel-duplicate.jsx, depois copy.mjs e route.js, depois as demais telas, testes e documentação. Manter os caminhos completos. Evitar deploy intermediário.
4. Confirmar o build e realizar a conferência dirigida acima em unidade de teste.

~~~sql
select pg_get_functiondef('public.nexus_hotel_copy(uuid,uuid,uuid,uuid,jsonb)'::regprocedure) || ';' as reversao;
~~~

## Reversão

Restaurar o deployment anterior e reverter o commit. Para desfazer a extensão de catálogo, confirmar que não houve alteração posterior na função e executar a definição salva no passo 1 dentro de uma transação, seguida de NOTIFY pgrst, 'reload schema' e COMMIT. Verificar os privilégios de execução da 10.5.1. Não remover tabelas, modelos ou registros já criados. Reverter a versão preserva as cópias confirmadas.
