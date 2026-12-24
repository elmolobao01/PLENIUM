# PLENIUM Hotelaria 11.1.3

Base PLENIUM-main(20261224-022238).zip. Os fontes da entrega incremental 11.1.2 conferem com a base. Atualização local para homologação. Sem publicação e sem consulta à base de produção.

## Diagnóstico e operação

- O fluxo anterior gravava o sinal nas condições comerciais e o exibia no documento. A chamada de reserva após a aprovação não exigia recebimento. A função nexus_hotel_sales consulta agora a versão emitida e a alternativa aprovada, calcula o sinal com arredondamento em centavos e confere o líquido de pagamentos menos estornos. O percentual não é fixo. Sem sinal, continua a confirmação direta.
- A aprovação não movimenta o caixa. Vincule um hóspede ativo e use Converter alternativa aprovada em reserva. Com sinal, a janela informa condições e saldo. Aguardar pagamento ou registrar a primeira parcela inicia a pré-reserva. Cada parcela efetivamente recebida exige confirmação do operador com caixa aberto. Para complementar ou concluir, reabra a efetivação. Cancelar operação fecha a janela e preserva lançamentos anteriores. O sistema não consulta banco, adquirente ou Asaas para validar liquidação. Confira o recebimento externamente antes de registrar.
- A versão aprovada com prazo de pagamento representa a pré-reserva. A retenção é opcional e vem desmarcada para condições legadas. O prazo em horas começa ao aguardar ou receber e fica limitado pela validade e entrada. Sem prazo específico vale o menor desses dois limites. O vencimento libera a retenção por consulta ao relógio do banco. O lançamento permanece até regularização. O gestor pode registrar devoluções integrais por lançamento, com caixa aberto e justificativa. Após a conversão, use o fluxo financeiro da própria reserva.
- O caixa existente recebe a referência offer_number. A vinculação à reserva ocorre por gatilho na mesma transação da conversão. O cálculo da conta continua lendo pagamentos e estornos da reserva. Não existe segundo lançamento na conversão. Cada recebimento confirmado é uma transação independente e sobrevive à falha de conversão. A chave da requisição, a revisão, o bloqueio da acomodação e a verificação do período protegem a operação. O usuário ainda pode fazer reservas diretas pelo fluxo homologado.
- Pré-reservas com retenção aparecem nos mapas, inclusive na matriz de disponibilidade. Sem retenção, acompanhe a proposta no Comercial. Ao mudar de dispositivo, atualize a consulta para ver novos bloqueios. A confirmação é validada no servidor. O documento pendente fica identificado como não confirmado. O voucher consulta reserva e pagamentos.
- Antes, o cadastro podia resolver uma identidade diferente para a unidade única e o cabeçalho usava apenas a organização. CORE e ECO agora utilizam Dados do negócio. O INTEGRA mantém a identificação própria e a herança por referência. Os campos contratuais seguem protegidos. Nenhuma licença ou contrato foi alterado. Máscaras, validação de website e consulta de CEP com alternativa manual foram integradas ao cadastro. Apenas o CEP é enviado ao ViaCEP.
- A subtração linear de horários não tratava a virada do dia. O intervalo agora usa um ciclo de 24 horas. Horários iguais representam zero minutos. Na base recebida a comparação já era estrita e a falha específica de igualdade relatada em produção não foi reproduzida. Os testes locais aceitaram 120 minutos de preparo entre 12h e 14h. Exceções continuam no fluxo operacional existente.
- Matriz, tarifas, pavimentos, ordenação, duplicação estrutural e chatbot permaneceram sem alterações de fonte. A inspeção não encontrou a ação individual de duplicar diárias na matriz. Não houve nova homologação completa desses módulos.

## Verificações locais

- npm run validate passou. node --test tests/*.mjs passou com 218 testes, nenhuma falha ou omissão. npm run build concluiu com Next.js 15.5.31 e 50 páginas. Nenhuma dependência de aplicação adicional.
- Em PostgreSQL isolado, a migração executou duas vezes. Foram exercitados sinal ausente, 20%, 30%, 50%, 100%, valor fixo, alteração da configuração, insuficiência, estorno, caixa fechado, dinheiro e Pix, repetição concorrente, conflito, expiração, liberação, vínculo, voucher, política com 119/120/121 minutos de preparo, identidade e isolamento. A rota CORE recusou os comandos comerciais com transporte de teste. A tentativa de burlar o valor foi testada diretamente na função SQL.
- Chromium local com transporte interceptado e função comercial em PostgreSQL. Cadastro com logomarca, configurações, rascunho, emissão, aprovação, PDFs, largura de 390 px, cancelamento da janela, recebimento Pix de teste e conversão com 30% passaram.
- Limites dos testes. As tabelas de caixa e o resumo de numerário usaram o SQL de referência da etapa 8, e a política usou a etapa 8.2. Autenticação, escopo, transporte HTTP, motor operacional e resposta da função financeira foram simulados. A conta real de hospedagem, os gatilhos completos instalados, RLS de produção, ViaCEP externo, cabeçalho após novo login, mapas em múltiplos dispositivos e recebimentos reais dependem de homologação. A auditoria histórica de produção ainda não foi executada.
- Para repetir a integração, em banco local descartável vazio, configure PGHOST=127.0.0.1, PGPORT, PGUSER, PGDATABASE, CASH_SQL e POLICY_SQL com os caminhos dos SQL históricos PLENIUM-etapa8.sql e PLENIUM-etapa8.2.sql. Com pg, esbuild, playwright-core e @sparticuz/chromium disponíveis no ambiente de testes, rode TEST_BROWSER=1 node tests/postgres/sales112.cjs após a compilação. Nunca execute a fixture em produção.

## Publicação em ordem

1. Conferir a base 11.1.2, salvar o commit vigente, fazer backup do banco e guardar as definições das funções comerciais, de identidade e política. Testar primeiro em homologação. Interromper temporariamente a operação comercial durante a troca.
2. No Supabase SQL Editor executar somente PLENIUM-11.1.3.sql uma vez. A cópia em supabase/migrations é idêntica. Não executar o Markdown. Se ocorrer Política divergente, a migração exige conferir a definição instalada de nexus_hotel_policy_manage. Interromper a publicação e compatibilizar a função antes de prosseguir. A consulta após COMMIT lista conversões com sinal insuficiente na data ou condição desconhecida. Guardar o resultado em local restrito e verificar cada caso antes de qualquer ação. Nenhum pagamento retroativo é criado.
3. Extrair os caminhos do ZIP na raiz da base e publicar todos os fontes juntos em um único commit. Se preparar manualmente, adicionar primeiro hotel-profile.mjs e hotel-payment.jsx, depois os modelos, componentes, API e page.jsx. Incluir testes e documentação. Não publicar commits incompletos nem reaplicar a migração por outro mecanismo.
4. Conferir o build, executar o checklist e liberar o uso. Configurar a retenção e o prazo apenas para as unidades que desejarem. Condições novas requerem nova emissão.

## Reversão

Suspender as operações e conferir caixa, pré-reservas e reservas vinculadas antes de reverter. Sem movimentações novas, restaurar o commit anterior e as definições salvas em manutenção, removendo apenas os gatilhos nexus_guard_hold e nexus_attach_advances da atualização se for restaurar todo o fluxo anterior. Com adiantamentos, manter a proteção SQL e bloquear conversões até conciliar e corrigir. Não apagar a coluna, históricos, pagamentos ou restaurar backup sobre movimentações posteriores.

## Homologação dirigida

- CORE e ECO. Salvar nome, logo, telefone e endereço com e sem número. Validar CEP incorreto, edição manual e novo acesso. Confirmar bloqueio comercial no CORE e separação de unidades no INTEGRA.
- Salvar 12h e 14h com 120 minutos sem justificativa. Repetir com 121 e conferir a exigência.
- Emitir com um percentual escolhido e alterar a configuração depois. Validar o valor original na janela. Conferir também sem sinal e valor fixo.
- Em ambiente controlado, testar duas parcelas, numerário físico, Pix, caixa fechado, estorno autorizado e reenvio. Confirmar uma única reserva, saldo da conta, fechamento e voucher.
- Conferir mapa, bloqueio concorrente, documento pendente, expiração, liberação e restituição sem estorno automático. Revisar a consulta histórica separadamente.

## Arquivos do pacote

- `docs/11.1.3/RELATORIO.md`
- `src/app/api/portal/hotelaria/business.mjs`
- `src/app/api/portal/hotelaria/route.js`
- `src/app/portal/hotel-business.jsx`
- `src/app/portal/hotel-calendar-model.mjs`
- `src/app/portal/hotel-calendar.jsx`
- `src/app/portal/hotel-map-board.jsx`
- `src/app/portal/hotel-payment.jsx`
- `src/app/portal/hotel-policy.jsx`
- `src/app/portal/hotel-profile.mjs`
- `src/app/portal/hotel-sales-controls.jsx`
- `src/app/portal/hotel-sales.jsx`
- `src/app/portal/hotel-sales.mjs`
- `src/app/portal/page.jsx`
- `supabase/migrations/PLENIUM-11.1.3.sql`
- `tests/hotel-api101.test.mjs`
- `tests/hotel113.test.mjs`
- `tests/postgres/advances113.cjs`
- `tests/postgres/browser112.cjs`
- `tests/postgres/sales112.cjs`
