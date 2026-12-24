# PLENIUM Hotelaria 11.2

Entrega incremental para homologação, sem publicação. Base PLENIUM-main(20261224-031628).zip. Todos os arquivos do pacote 11.1.3 foram encontrados com o mesmo conteúdo na base. A inspeção foi local. Não houve acesso ao banco de produção.

## Auditoria estrutural

- A política única era lida por nexus_hotel_policy_value e validada por nexus_hotel_policy_manage. As telas de política e tarifas não compartilhavam um seletor. A nova tabela nexus_hotel_profiles registra os metadados do padrão e os parâmetros das políticas adicionais. A configuração do padrão continua em nexus_hotel_unit_policy. A migração preserva as configurações gravadas e usa o nome da unidade para identificar inicialmente o padrão. Onde não havia gravação, continuam os parâmetros operacionais de compatibilidade. A primeira gravação da política continua necessária para emissão comercial. Nenhum horário ausente foi atribuído retroativamente.
- O fuso permanece na unidade. Só o editor da política padrão permite mudá-lo. A revisão e as condições de entrada e saída ficam congeladas nas cotações e nas reservas, incluindo o fuso usado no cálculo. A descrição da política é visível ao hóspede. Não inserir anotações internas nesse campo.
- A rota de Hotelaria e a função nexus_hotel_profiles_manage validam escopo e licença. CORE permanece com um padrão. ECO e INTEGRA podem cadastrar políticas adicionais. A nova tabela usa RLS e acesso pelo serviço. A referência à política considera organização e unidade. O perfil padrão precisa de substituto antes de ser desativado ou excluído. Vínculos tarifários impedem desativação e exclusão. Referências em reservas e propostas impedem exclusão. Duplicar abre edição e exige novo nome.
- nexus_hotel_tariff_plan e nexus_hotel_tariff_settings_manage gravam os vínculos dentro da mesma transação do cadastro. A opção padrão acompanha a política padrão futura. Uma escolha por nome acompanha a política específica, mesmo quando ela deixa de ser padrão. Sem vínculo de pacote, vale primeiro o período aplicável e depois a tarifa. Um pacote com política explícita governa a estadia. Tarifas existentes mantêm a herança. Não há alteração de preço, prioridade, limite de plano ou criação de uma segunda matriz.
- nexus_hotel_operate usa os identificadores plan, period e package retornados em nights pelo calculador existente. nexus_hotel_resolve e nexus_hotel_edge selecionam os parâmetros da primeira e da última diária. A origem, identificação e revisão são registradas por extremidade. Os controles de antecipação pertencem à entrada. Prorrogação, serviço de saída e preparo pertencem à saída. Em edição, a mesma composição no mesmo período preserva a política. Mudanças recalculam a cotação, sujeita à confirmação e à validação da assinatura da cotação. Uma extensão mantém o início e acrescenta apenas as novas diárias. As autorizações excepcionais gravadas continuam determinando os horários planejados.
- nexus_hotel_schedule_guard conserva a verificação de intervalos, integra retenções por horário, considera saída realizada e consulta a manutenção. A transação de reserva continua bloqueando a acomodação. O mapa mantém os estados anteriores e sinaliza horários, riscos e intervalos. A limpeza pós-saída usa o maior tempo entre a estimativa da ordem e a preparação da política. A ordem existente, os checklists e a inspeção continuam responsáveis pela liberação.
- nexus_hotel_sales usa a cotação de cada opção. A validade comum é limitada pela entrada mais cedo. Na aprovação, só a alternativa escolhida define a conversão e o prazo de sinal, sem ultrapassar o vencimento. Alterações posteriores de política não substituem as condições emitidas. Se o preço mudar, permanece a conferência comercial da 11.1.3. A atualização explícita do rascunho recalcula condições e solicita revisão se houver divergência financeira. Para documentos legados são mantidas as informações disponíveis e as verificações de compatibilidade.
- O orçamento e o voucher usam o mesmo gerador de PDF existente. Os horários do voucher seguem o registro confirmado. A confirmação financeira continua no caixa da 11.1.3, com parcelas, estornos e chave de repetição. Não há cobrança automática por mudança de política.
- Os demais componentes de relatórios, indicadores e painel diário mantêm as fontes existentes. A atualização não cria novos recursos exclusivos do INTEGRA, nem uma rotina de replicação de políticas entre unidades.

## Evidências e limites

- npm run validate passou. node --test tests/*.mjs passou com 223 testes, zero falhas e zero omitidos. npm run build concluiu no Next.js 15.5.31 com 50 páginas estáticas. Sem dependências novas de execução.
- PostgreSQL local descartável. A migração foi executada duas vezes. Testados migração, gravação, revisão obsoleta, ativação, desativação, exclusão, padrão, unidade indevida, CORE, tarifa, período, pacote, duas políticas na mesma estadia, evento, entrada convencional, conflito de manutenção e intervalo após saída às 11h com 180 minutos. Às 14h passou e às 12h houve bloqueio.
- No mesmo banco foram testados reserva direta, rejeição de cotação inválida, orçamento com alternativas às 09h e 14h, edição da política após emissão, bloqueio sem sinal, parcelas de 10 e 32 sobre 140 com sinal de 30%, sobreposição de horário com pré-reserva, conversão preservando 09h, voucher, autorização e limites de antecipação, saída tardia, extensão com preservação de diárias e criação de ordem de limpeza. A suíte anterior de sinal e caixa também passou.
- Chromium local com HTTP interceptado. Duplicação e gravação, seletores na tarifa e no período e resumo da política foram exercitados. Regressão de rascunho, aprovação, PDFs, Pix de teste e conversão também passou. A geração de linhas documentais com horários distintos foi testada separadamente. O PDF real de evento com a logomarca de cada estabelecimento requer conferência visual.
- As funções operacionais, de política, de cadastro tarifário, de propostas e o gatilho de limpeza foram carregados das referências SQL disponíveis em banco reduzido. Autenticação, escopo, transporte, classificação, composição de hóspedes, validação da janela tarifária, cálculo de preços, serviços e retorno financeiro tiveram dependências simuladas. O teste de extensão preparou o estado ocupado diretamente. Não comprova o check-in completo, cobranças reais, permissões reais do Supabase ou homologação em produção.
- Para repetir a integração, usar exclusivamente PostgreSQL local vazio com PGHOST=127.0.0.1. Definir PROFILE_REF como diretório das referências PLENIUM-etapa8.sql, PLENIUM-etapa8.1.sql, PLENIUM-etapa8.2.sql e PLENIUM-etapa-8.3-consolidada.sql. Definir CASH_SQL e POLICY_SQL como caminhos dos arquivos das etapas 8 e 8.2. Após o build, executar TEST_BROWSER=1 node tests/postgres/sales112.cjs com pg, esbuild, playwright-core e @sparticuz/chromium no ambiente de testes. Os arquivos antigos e dependências de teste não integram o incremental. Nunca executar fixtures no Supabase de produção.

## Ordem de publicação

1. Guardar o commit da 11.1.3, fazer backup consistente do banco e exportar as definições das funções listadas na auditoria. Repetir a implantação em homologação. Conferir que a migração de caixa 11.1.3 está instalada. Suspender gravações durante a troca.
2. Executar somente PLENIUM-11.2.sql no SQL Editor. A cópia em supabase/migrations é idêntica. A migração lê as definições instaladas e exige os trechos de integração esperados. Se uma função faltar ou aparecer incompatibilidade, não prosseguir com o aplicativo. Desfazer a transação se permanecer aberta e conferir a definição instalada. Não substituir funções inteiras por versões anteriores.
3. Extrair o ZIP na raiz do projeto. Preparar primeiro hotel-stay-policy.mjs, em seguida a rota da API, os componentes e page.jsx. Incluir testes e documentação. Fazer um único commit de todos os caminhos. Não executar a migração novamente por outro mecanismo.
4. Conferir o build da Vercel e testar os perfis autorizados antes de liberar a operação.

## Reversão

Suspender gravações. Antes de qualquer uso, restaurar a versão do aplicativo e as definições SQL anteriores a partir do backup, em janela de manutenção. Se já houver propostas, vínculos ou reservas da 11.2, preservar as tabelas, as colunas e os registros de auditoria. Manter a validação de horários e suspender novas reservas enquanto se compatibilizam as funções. Não remover a migração, apagar históricos ou restaurar um backup sobre novas movimentações sem conciliação.

## Checklist de homologação

- CORE vê somente o padrão. ECO cria, duplica e troca o padrão. INTEGRA não vê políticas de outra unidade.
- Confirmar horários e fuso migrados. Testar intervalo igual, menor e maior que o preparo.
- Criar tarifa convencional, período de evento e pacote. Verificar herança, padrão explícito, primeira e última noites e resumo antes de reservar.
- Emitir duas alternativas, alterar a política e conferir documento emitido, validade, sinal parcial, pré-reserva, vencimento, conversão e voucher.
- Testar concorrência em duas sessões, manutenção, edição, check-in, antecipação, saída tardia com serviço autorizado e extensão. Conferir caixa e ausência de cobranças duplicadas.
- Conferir os dois mapas, ordem de limpeza, inspeção, liberação e alertas. Comparar reservas e documentos anteriores à atualização.

## Arquivos incrementais

- `docs/11.2/RELATORIO.md`
- `src/app/api/portal/hotelaria/route.js`
- `src/app/portal/hotel-calendar.jsx`
- `src/app/portal/hotel-map-board.jsx`
- `src/app/portal/hotel-map.jsx`
- `src/app/portal/hotel-payment.jsx`
- `src/app/portal/hotel-policy.jsx`
- `src/app/portal/hotel-rates.jsx`
- `src/app/portal/hotel-sales.jsx`
- `src/app/portal/hotel-sales.mjs`
- `src/app/portal/hotel-stay-policy.mjs`
- `src/app/portal/page.jsx`
- `supabase/migrations/PLENIUM-11.2.sql`
- `tests/hotel-policy112.test.mjs`
- `tests/postgres/browser-policy112.cjs`
- `tests/postgres/profiles112.cjs`
- `tests/postgres/sales112.cjs`
