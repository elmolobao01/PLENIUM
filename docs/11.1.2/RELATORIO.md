# PLENIUM Hotelaria 11.1.2

## Publicação

1. Confirmar a base publicada 11.1.1. Fazer backup do banco, exportar a definição atual de public.nexus_hotel_sales(uuid,uuid,uuid,jsonb) e guardar o commit anterior. Ensaiar em homologação. Evitar edições comerciais durante a troca.
2. No Supabase SQL Editor, executar integralmente apenas supabase/migrations/PLENIUM-11.1.2.sql. A migração é transacional e pressupõe as tabelas e RPCs existentes de clientes, política, usuários, unidades, financeiro e Hotelaria. Se houver falha, interromper e conferir a mensagem. Não executar testes ou Markdown no banco.
3. Extrair o ZIP na raiz preservando caminhos. Publicar em um único commit. Se o carregamento for manual, montar uma branch primeiro. Carregar package.json e package-lock.json juntos, depois business.mjs, hotel-profile.css, hotel-business.jsx, hotel-sales.mjs e hotel-pdf.mjs. Em seguida carregar as duas rotas, organization-settings.jsx, hotel-policy.jsx, hotel-sales-controls.jsx e hotel-sales.jsx. Por último carregar page.jsx, testes, migração e relatório. Integrar a branch somente quando completa.
4. Conferir o deploy Node 24, recarregar o portal e validar os passos abaixo. Não há nova variável de ambiente ou bucket. Sharp 0.35.6 já constava do lock como dependência opcional do Next e passa a ser dependência direta para validar imagens no servidor.
5. Para reverter, pausar edições, restaurar o commit anterior e a definição anterior da RPC comercial com seus privilégios. Manter os campos, códigos e snapshots já gravados. Não apagar históricos nem restaurar uma cópia antiga do banco sobre reservas posteriores. Se necessário, restaurar apenas dados operacionais afetados com base no backup.

## Diagnóstico e correção

A versão recebida PLENIUM-main(20261224-012458).zip contém os 11 arquivos da entrega 11.1.1 sem divergências. A validação anterior combinava contatos vazios e entrada ausente em uma única mensagem. A função de política retorna valores padrão mesmo sem linha gravada. Além disso, o Comercial consultava contatos da fotografia do rascunho, que podiam estar desatualizados. A captura e o código não permitem determinar qual condição estava presente no banco de produção. Nenhum registro real foi consultado ou alterado.

A emissão diferencia cadastro, condições comerciais, política persistida e operador. A fonte continua sendo a Política de Hospedagem. Horários equivalentes HH:MM e HH:MM:00 são normalizados. O horário limite usa o fuso da unidade. A política ganhou agrupamento por finalidade e indicação da origem dos dados. O botão de atualização registra outra versão do mesmo rascunho sem recalcular a composição. A emissão revalida os valores pelo motor existente. Se as condições comerciais tiverem mudado, conferir e salvar pela edição antes de emitir.

O portal exibia o segmento da organização. O segmento do cliente contratante, o cadastro da organização e os produtos licenciados são independentes. Os dados contratuais são recuperados da organização e da ficha de cliente vinculada aos contratos. Os produtos vêm do contexto autorizado. Não se usa o nome do contrato para preencher o documento. O nome fantasia operacional é independente do nome interno. Razão social, documento, segmento e contratos não são editáveis por esta operação.

Dados do negócio, Unidades e Política estão disponíveis à gestão no CORE, ECO e INTEGRA. O Comercial permanece exclusivo do ECO e INTEGRA. Os dados próprios ficam nos cadastros existentes. A unidade pode herdar a organização ou definir exceções. Ao confirmar a herança integral, as exceções da unidade são removidas. A criação de unidade verifica o limite do portfólio sob bloqueio da organização. As logomarcas passam por validação de assinatura e decodificação, limite de 1 MB e 12 megapixels, redução a até 320 px, remoção de metadados e recodificação JPEG sobre branco. A imagem fica incorporada aos dados e às novas fotografias, sem publicação em repositório externo.

A API usa o diretório existente de perfis e acessos vinculados. Apenas o nome resolvido no servidor é aceito. Uma autoria ausente exige regularização para novas gravações. Versões anteriores não são reatribuídas. Atualizar um rascunho registra quem executou a nova versão. O atalho de retorno ao rascunho é temporário durante a navegação. O registro continua na Central após recarregar.

Orçamento e voucher compartilham o gerador de PDF. Há marca d'água para rascunhos, tabela diária, totais e sinal previsto por alternativa. A tabela de códigos do voucher associa uma referência estável à reserva, sem duplicar a reserva. Em reservas diretas o código é atribuído na primeira consulta ao voucher. O voucher usa o financeiro atualizado a cada exportação e não presume que todo pagamento seja sinal. O financeiro de referência não discrimina o sinal recebido em campo próprio. São exibidos pagamentos líquidos e saldo real separadamente da previsão. Dados ausentes em documentos antigos não foram reconstruídos. A apresentação é regenerada a partir dos snapshots preservados, sem garantia de reprodução binária do PDF anterior.

## Homologação dirigida

- [ ] Na mesma unidade do ORC-2026-000001, conferir Configurações → Dados do negócio, nome público, contatos, endereço e logomarca. Salvar, reabrir e testar substituição. Verificar que os campos contratuais permanecem protegidos.
- [ ] Em Unidades escolher herança ou preencher os dados próprios. Conferir segmento cadastral e produto em uso sem alterar o contrato.
- [ ] Em Política de Hospedagem conferir entrada, saída e fuso. Se aparecerem como padrão, salvar a política e reabrir. Conferir também prazo, sinal, pagamento e cancelamento em Comercial.
- [ ] Hospedagem → Comercial → Orçamentos → Todos. Buscar ORC-2026-000001. Se estiver em rascunho, abrir e clicar em Atualizar dados do rascunho. Conferir número, histórico, autoria, alternativas e valores. Se já emitido, preservar a versão enviada.
- [ ] Baixar o rascunho e conferir a marca d'água. Emitir somente com autorização comercial, conferir validade e PDF sem marca. Confirmar que não há bloqueio de acomodação ou cobrança pela emissão.
- [ ] Em ambiente de teste, aprovar e converter uma vez. Conferir indicadores e voucher com saldo parcial, estorno e cancelamento. Testar reserva direta, acesso de operador, restrição de unidade e bloqueio do Comercial no CORE.

## Validação local

- npm run validate aprovado. node --test tests/*.mjs com 213 aprovações e zero falhas. O teste de implantação foi adaptado ao contrato da RPC de criação de unidade com asserções de organização, ator, unidade principal e limite calculado pelo servidor.
- npm run build aprovado com 50 páginas no Next.js 15.5.31. npm ci --offline --dry-run --ignore-scripts conferiu os manifestos. O build usou dependências locais existentes, sem reinstalação limpa pela Vercel.
- PostgreSQL 19 descartável com duas sessões, migração aplicada duas vezes, cadastro, herança, limites simultâneos, leitura de horários padrão e gravação, emissão, revisão, aprovação, concorrência, reversão, voucher, isolamento e recusa do CORE. Foram usadas as funções de política do arquivo de referência PLENIUM-etapa8.2.sql e as novas RPCs locais. O registro original de produção não foi usado.
- Chromium com HTTP interceptado, componentes React reais, cadastro, logomarca, rascunho, perda de resposta, recuperação, emissão e PDFs de rascunho, proposta e voucher. Os testes verificaram o conteúdo dos PDFs, não uma impressão física.
- Dependências simuladas incluem autenticação, papéis, escopo, tabelas de ensaio, tarifas, disponibilidade, reservas e financeiro. As conexões usaram um banco isolado com privilégios de teste, sem comprovação de RLS efetiva da instalação do cliente. Verificar permissões e acessos na homologação. Nenhuma publicação automática.
- Para repetir o ensaio extra usar uma base local vazia e descartável com PGHOST=127.0.0.1, PGPORT, PGUSER e PGDATABASE definidos. Após o build, disponibilizar pg, esbuild, playwright-core e @sparticuz/chromium no ambiente de testes e executar TEST_BROWSER=1 node tests/postgres/sales112.cjs. POLICY_SQL pode apontar para a referência 8.2 revisada localmente. Sem ela o ensaio usa uma política simulada. Não executar fixtures no Supabase.

## Arquivos novos ou alterados
- docs/11.1.2/RELATORIO.md
- package-lock.json
- package.json
- src/app/api/portal/hotelaria/business.mjs
- src/app/api/portal/hotelaria/route.js
- src/app/api/portal/units/route.js
- src/app/portal/hotel-business.jsx
- src/app/portal/hotel-pdf.mjs
- src/app/portal/hotel-policy.jsx
- src/app/portal/hotel-profile.css
- src/app/portal/hotel-sales-controls.jsx
- src/app/portal/hotel-sales.jsx
- src/app/portal/hotel-sales.mjs
- src/app/portal/organization-settings.jsx
- src/app/portal/page.jsx
- supabase/migrations/PLENIUM-11.1.2.sql
- tests/hotel-implantacao103.test.mjs
- tests/hotel112.test.mjs
- tests/postgres/browser112.cjs
- tests/postgres/sales112.cjs
