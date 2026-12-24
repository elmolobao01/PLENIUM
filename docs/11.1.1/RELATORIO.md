# PLENIUM Hotelaria 11.1.1

Base comparada byte a byte com PLENIUM-main(20261223-140256).zip. Nenhuma publicação ou alteração no Supabase do cliente foi executada.

## Diagnóstico

O formulário anterior exigia validade manual, contatos e condições. A validação nativa podia interromper o envio antes da API. A RPC exigia intervalo de criação para listar e aplicava vencimento inclusive a rascunhos. A tela compartilhava com o painel um período inicial de 30 dias, usava o fuso da Bahia para as datas iniciais e dependia da leitura do histórico após salvar. A chave de repetição era descartada antes de confirmar a leitura. Uma falha de leitura podia deixar o operador sem confirmação de um registro já gravado.

O intervalo explica ausências fora do período. Sozinho, não explica a ausência de um registro recém-criado no período correto. Sem a resposta HTTP da tentativa original, logs ou consulta à unidade de produção, não é possível determinar se aquele rascunho foi gravado. Antes de repetir um cadastro anterior, pesquise em Todos na unidade correta. A migração não recria propostas ausentes.

## Entrega e decisões

- A Central abre em Ativos, sem datas. Pesquisa, contadores, ordenação e paginação de 20 registros usam o resumo completo da unidade no navegador. Grandes volumes podem exigir paginação na API futuramente. As datas do painel usam o fuso da unidade. Potencial usa a menor alternativa ou a aprovada. Reservas originadas representam valor contratado, sem indicar recebimento.
- Após salvar, o portal verifica o identificador na consulta, encerra o formulário e destaca o orçamento no início de Ativos. A repetição do mesmo pedido conserva a chave enquanto o formulário permanece aberto. Abrir outro formulário gera uma nova operação. A emissão é explícita e separada do envio. Uma revisão retorna a rascunho e requer emissão e aprovação novas.
- Configurações → Comercial para Administrador e Gestor no ECO e INTEGRA. A configuração tem versões por unidade e usa as formas do financeiro. Apenas esses perfis personalizam cancelamento e diária manual justificada. As condições de sinal são informativas. Nenhuma cobrança automática.
- O estabelecimento escolhe horas ou dias de 24 horas. A previsão é recalculada pelo servidor durante a edição. A validade efetiva começa na emissão e termina no máximo na entrada local. Não há prazo universal. Rascunhos antigos podem ser consultados sem vencimento e devem ser revisados antes da emissão. A data original de propostas já emitidas é preservada. A situação vencida é calculada na leitura e na transição, sem agendador.
- A RPC mantém verificações de escopo e plano, número interno, histórico e vínculos. Numeração ORC por organização e ano de criação, com bloqueio transacional e índice único. As versões do mesmo orçamento compartilham o código. O SQL só preenche o novo código nos registros antigos. Os dados da organização e da unidade alimentam os documentos conforme os campos disponíveis. Conferir contatos ausentes com a administração.
- Motor de tarifas, lançamentos de caixa, mecanismo de reservas e chatbot mantidos. A lista sinaliza impedimentos conhecidos e a consulta do motor confirma a disponibilidade. A cotação é revalidada na emissão e na conversão.

## Testes locais

- npm run validate aprovado. node --test tests/*.mjs com 207 aprovações, nenhuma falha ou exclusão. npm run build concluído com Next.js 15.5.31 e 50 páginas. Verificados os imports relativos, incluindo a referência explícita a hotel-sales.jsx.
- PostgreSQL 19 local descartável com RPC comercial real, migração aplicada duas vezes, registro legado, duas conexões simultâneas, reenvio, configurações de unidades distintas, horas e dias, teto de entrada, histórico, vencimento, reemissão, divergência, conversão, reversão após falha, pagamento no voucher, perfil, CORE e isolamento.
- Chromium com componente real e rotas interceptadas. Edição das configurações, perda simulada da resposta após gravação, preservação dos campos, reenvio sem duplicar, consulta, edição, emissão, aprovação, PDF e apresentação do documento a 390 px.
- Dependências simuladas incluem autenticação, escopo, política, tarifas, disponibilidade, reserva e financeiro. O teste usa tabelas de ensaio e não comprova as permissões reais do Supabase, os preços ou o cadastro da unidade. Não houve envio de mensagens. Para reproduzir os extras, após o build, usar PostgreSQL vazio descartável em 127.0.0.1 com PGHOST, PGPORT, PGUSER e PGDATABASE definidos, pacotes pg, esbuild, playwright-core e @sparticuz/chromium disponíveis e executar TEST_BROWSER=1 node tests/postgres/sales111.cjs. Nunca executar fixtures em produção.

## Ordem obrigatória

1. Confirmar a migração 11.1 instalada. Guardar o commit atual, backup do banco e definição atual de nexus_hotel_sales. Suspender temporariamente gravações comerciais durante a troca. Ensaiar primeiro em homologação.
2. No editor SQL do Supabase executar somente supabase/migrations/PLENIUM-11.1.1.sql inteiro. Em caso de erro, interromper antes do deploy. Não executar Markdown, testes ou migrações anteriores.
3. Aplicar todos os arquivos do pacote preservando os caminhos em um único commit. Se carregar manualmente em uma branch, primeiro hotel-sales.mjs, hotel-sales-controls.jsx e hotel-sales.css, depois route.js, hotel-sales.jsx e page.jsx. Incluir testes, migração e documentação no repositório. Integrar a branch somente quando completa. Conferir o build da Vercel.
4. Recarregar o portal. Conferir Política de Hospedagem, contatos e Configurações → Comercial em cada unidade. Salvar prazo, política, formas aceitas e confirmação. Revisar rascunhos antigos. Validar o roteiro abaixo antes de liberar.

## Reversão

Suspender gravações comerciais e exportar as versões e configurações criadas após a atualização. Retornar ao commit anterior com a correção de carregamento 11.1. No banco, em uma transação administrativa, retirar a exigência NOT NULL somente da coluna nova code de nexus_hotel_offers e restaurar a definição anterior da RPC e seus privilégios a partir do backup. Manter as colunas, tabela de configurações e históricos adicionais. Não impor NOT NULL a expires enquanto existirem rascunhos sem validade. A interface anterior exige validade manual e não interpreta integralmente os novos rascunhos. Manter a emissão desses registros suspensa até revisão. Não reaplicar a migração 11.1 inteira nem restaurar o banco sobre reservas posteriores. Reconciliar eventuais códigos nulos antes de nova implantação.

## Homologação dirigida

- [ ] Testar duas unidades com prazos distintos e validar a lista de pagamentos existente. Confirmar bloqueio do CORE e de configuração por operador.
- [ ] Buscar em Todos pelo nome ou telefone da tentativa anterior. Criar proposta com duas alternativas e serviço, conferir valores com a recepção e salvar. Verificar uma linha em Ativos e reabrir após atualizar a página.
- [ ] Conferir número, edição, prazo limitado à entrada, PDF, política, contatos e formas de pagamento. Conferir que a revisão mantém a versão anterior.
- [ ] Conferir Vencidos, reemissão, Encerrados e filtros do painel sem afetar a Central. Verificar que rascunho e aprovação não movimentam o caixa.
- [ ] Em unidade de teste, aprovar uma alternativa, revalidar a disponibilidade, converter uma vez e conferir voucher, pagamentos e saldo.

## Arquivos novos e alterados

- docs/11.1.1/RELATORIO.md
- src/app/api/portal/hotelaria/route.js
- src/app/portal/hotel-sales-controls.jsx
- src/app/portal/hotel-sales.css
- src/app/portal/hotel-sales.jsx
- src/app/portal/hotel-sales.mjs
- src/app/portal/page.jsx
- supabase/migrations/PLENIUM-11.1.1.sql
- tests/hotel-sales111.test.mjs
- tests/postgres/browser111.cjs
- tests/postgres/sales111.cjs
