# PLENIUM Hotelaria 11.1 | Comercial

Base PLENIUM-main(20261223-034115).zip, idêntica ao anexo 034555 por SHA-256 (55bed82e922179a85c42e3134fe1d5526ce148b911933ec92aabb78cd4c2d60d). Incremento sobre 10.5.3. A lista completa está em ARQUIVOS.txt. Nenhuma publicação ou alteração de produção.

## Auditoria e decisões

O portal já tinha escolha de diárias, consulta de preços, reserva transacional, pesquisa e cadastro rápido de hóspedes, conta da hospedagem, PDF e permissões por organização e unidade. O painel comercial institucional do PLENIUM atende à venda de assinaturas e não é uma carteira de orçamentos de hóspedes. A nova área em Hospedagem → Comercial usa as operações hoteleiras existentes. Foram examinados o código do portal e as definições anteriores de nexus_hotel_operate, nexus_hotel_finance e nexus_hotel_account do diagnóstico fornecido. Não houve consulta ao banco de produção.

A matriz tinha acesso à duplicação pela barra, pela célula e pelo painel avançado. Os acessos específicos e a janela saíram da aplicação. A migração remove apenas nexus_hotel_copy_matrix. A operação antiga recebe 403. A gravação save_matrix, os preços e os vínculos permanecem. A replicação de estrutura do INTEGRA mantém suas funções compartilhadas. O código para testes históricos da matriz ficou isolado em tests/fixtures, sem importação na aplicação.

Nas tarifas havia ações com o mesmo rótulo para a tarifa e os períodos. Cada tarifa agora tem cabeçalho com ações autorizadas. Os períodos aparecem abaixo com uma ação identificada, vigência, recorrência, prioridade e alerta separado. Preservadas as condições de ativação, edição, exclusão e conflito.

## Funcionalidades entregues

- Painel, listagem com filtros, histórico, elaboração, revisão, aprovação de uma alternativa, conversão e vouchers. Disponíveis em ECO e INTEGRA para administrador do cliente, gestor, supervisor e operador. O CORE mantém seu fluxo. A rota e a RPC verificam licenciamento e escopo.
- O potencial cliente pode ser apenas um contato na proposta. A pesquisa e o cadastro rápido existentes são reutilizados. Na conversão, selecionar o hóspede cadastrado ou completar seu cadastro. O sistema avisa sobre homônimo antes do cadastro rápido. A prevenção de duplicidades depende também da identificação e das regras do cadastro existente.
- Até 12 alternativas por versão, uma acomodação por alternativa. O quarto identifica tipo, categoria e ocupação. A seleção de modalidade consulta quote_options. O motor escolhe as tarifas aplicáveis às datas. Somente quote fornece a composição e o total gravados. Conferir o rascunho com serviços antes de apresentar. A elaboração e a aprovação não reservam, não cobram e não geram caixa.
- As condições incluem pagamento, validade, observações, política de cancelamento e contatos. O ajuste autorizado de preço usa a diária manual do motor, com justificativa de administrador ou gestor. Não há fórmula adicional de desconto. As condições especiais de cada alternativa são registradas em texto.
- Cada ação grava versão, horário e responsável na tabela nexus_hotel_offers. A expiração decorre da validade no fuso da unidade e aparece como evento do sistema no histórico, sem depender de agendador. A revisão cria um novo rascunho, que requer nova aprovação. A recusa e o cancelamento exigem motivo.
- A conversão exige aprovação vigente. A função bloqueia a proposta e o quarto, revê a capacidade e a classificação, solicita nova cotação, verifica condições e envia o identificador da cotação ao reserve. Havendo diferença, exibe os dois valores e exige revisão. Para manter o preço anterior, o gestor deve justificar a diária manual em nova versão quando o motor permitir, conferir o resultado e obter nova aprovação. Sem substituição silenciosa. A reserva e o vínculo comercial são gravados na mesma transação, com chave de idempotência e referência única à reserva.
- O painel considera a data original de elaboração na unidade, até 367 dias por consulta. O potencial inclui rascunhos e propostas abertas válidas, com o menor valor de cada proposta ou a alternativa aprovada. O número de convertidos dividido pelo total elaborado fornece a taxa de conversão. Os valores convertidos são históricos, mesmo após alterações da reserva. Não constituem receita recebida. O alerta de vencimento considera 48 horas.
- Documento visual, PDF pesquisável, abertura do PDF para impressão, texto pré-preenchido para WhatsApp e e-mail. O usuário confirma o envio no aplicativo e pode anexar o PDF baixado. Nenhum envio é registrado automaticamente. Mensagens longas podem ultrapassar o limite do aplicativo. Sem dependência do chatbot.
- Voucher de reservas diretas ou convertidas em situação reservada ou ocupada. A cada emissão ou compartilhamento a aplicação reconfirma a situação e consulta a conta, incluindo pagamentos, estornos, saldo e crédito. PDF salvo é uma posição na data da emissão. Não é documento fiscal. Para reservas diretas sem dados de contato ou política cadastrada, o operador pode complementar esses campos para o documento. Essa complementação não grava alterações contratuais. O PDF usa a logomarca da organização quando acessível ao navegador e a marca PLENIUM como alternativa.
- Catálogo preservado em R$ 89,90, R$ 179,90 e R$ 329,90 mensais. Os recursos comerciais implementados começam no ECO. Mantidos os recursos futuros e os fluxos de atendimento do chatbot.

## Evidências e limites

| Validação | Resultado |
|---|---|
| npm run validate | Aprovada |
| node --test tests/*.mjs | 202 aprovados, zero falhas. Inclui 196 casos anteriores, com expectativas atualizadas para a retirada da cópia, e seis novos casos |
| npm run build | Next.js 15.5.31, 50 páginas estáticas, sem erro de compilação. O npm avisa sobre a configuração local http-proxy |
| PostgreSQL local | Migração aplicada duas vezes, versão e aprovação, expiração, negativa sem motivo, divergência, indisponibilidade, capacidade, bloqueio de ajuste sem permissão, CORE, isolamento, concorrência, repetição e falha após inserir a reserva com reversão completa |
| Voucher local | Reserva direta, conversão, saldo após pagamento e recusa de reserva cancelada |
| Chromium | Criação, aprovação, download PDF com nome do cliente, largura de 390 px, edição de quartos CORE e ECO, matriz sem cópia, ações distintas de tarifa e período e regressão da duplicação de acomodação |
| Pacote | Sobreposição testada em cópia limpa da base, dupla execução da limpeza e comparação dos arquivos finais |

O teste executou a nova RPC no PostgreSQL com funções operacionais e financeiras simuladas. Os contratos das chamadas foram confrontados com o diagnóstico anterior. A suíte não comprova o cálculo com tarifas reais da unidade nem a resposta da versão que está hoje no Supabase. Não foram enviados WhatsApp ou e-mail. Confirmar em homologação as funções instaladas, regras, serviços, pagamentos, isolamento e logomarca externa antes de liberar a oferta.

Para repetir os ensaios extras, usar Node 24, pg, esbuild, playwright-core e @sparticuz/chromium acessíveis. Após o build executar tests/postgres/sales11.cjs com TEST_BROWSER=1 e PGHOST=127.0.0.1 em PostgreSQL novo, local e descartável. Usar outra base vazia para tests/postgres/eco.cjs com PLENIUM_1051_SQL apontando para a migração anterior. O ensaio tests/postgres/portal53.cjs verifica as telas atualizadas. Não executar fixtures no Supabase. O ensaio antigo matrix53.cjs só se aplica ao estado histórico 10.5.3.
