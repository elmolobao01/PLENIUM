# PLENIUM Hotelaria | Matriz funcional 10.5.1

21 de dezembro de 2026 · Base PLENIUM-main(20261221-140949).zip

| Plano | Mensalidade | Posicionamento | Unidades | Quartos | Usuários |
|---|---:|---|---:|---:|---:|
| CORE | R$ 89,90 | Controle operacional essencial | 1 | 15 | 3 |
| ECO | R$ 179,90 | Otimização e automação operacional | 1 | 40 | 10 |
| INTEGRA | R$ 329,90 | Inteligência, conectividade e escalabilidade | 3 | 100 | A confirmar |

O escopo CORE é herdado pelos níveis superiores. Os recursos adicionais da seção 10.5.1 têm as permissões indicadas abaixo. Os limites continuam específicos de cada contrato. A proposta futura de INTEGRA acumula a de ECO. Nenhum recurso planejado constitui autorização, oferta funcional ou compromisso de data.

## Como interpretar

- **H** — implementado e homologado no histórico informado, sem nova certificação de produção. **V** — implementado com validação pendente. **P** — parcialmente implementado. **F** — planejado. **N** — não localizado.
- **L** — consulta conforme vínculo, inclusive VIEWER quando a ação aceita leitura. **O** — operador, supervisor, gestor ou administrador. **S** — supervisor ou superior. **G** — CLIENT_ADMIN ou MANAGER. **A** — CLIENT_ADMIN. Restrições de titularidade, situação, unidade, contrato e RPC continuam aplicáveis. Indicar uma consulta não autoriza edição.
- A coluna de tela aponta para arquivos em `src/app/portal/`. O nome identifica onde a ação começa. Em servidor, o nome de uma ação ou RPC indica que existe chamada no código. O ponto principal é `src/app/api/portal/hotelaria/route.js`, com sessão, contrato e unidade verificados. RPCs usam o prefixo `nexus_hotel_`. Outras rotas aparecem com barra inicial relativa a `src/app/api/portal/`. “Local” identifica cálculo ou geração no navegador sobre dados autorizados.
- A evidência combina componentes, rotas, modelos, testes e as definições SQL recebidas na etapa anterior. Instalação atual de cada RPC não foi reconfirmada. A classificação H não se estende automaticamente a dados legados ou a cada combinação de dispositivo e perfil.


## 10.5.1 — Duplicação e modelos

Todas as linhas abaixo usam o perfil G, estado V e revalidação no servidor. O CORE mantém os cadastros individuais manuais. Não foram adicionados outros módulos.

| Cadastro | ECO | INTEGRA | Vínculos e restrições |
|---|---|---|---|
| Acomodação | Individual | Individual, lote, modelos e entre unidades | Classificações, capacidade e itens. Numeração automática exclusiva do INTEGRA. |
| Tarifa | Individual | Individual, lote, modelos e entre unidades | Períodos vinculados e prioridades. |
| Período | Individual | Individual, lote, modelos e entre unidades | Nova vigência ou prioridade na tarifa selecionada. |
| Diária | Individual | Individual, lote, modelos e entre unidades | Uma categoria distinta por nome dentro da modalidade, ocupação e tarifa escolhidas. |
| Pacote e regra | Individual | Individual, lote, modelos e entre unidades | Serviços, pacotes e períodos exigem equivalência no destino na cópia simples. |
| Estrutura tarifária completa | Indisponível | Seleção, lote, modelos e entre unidades | Recria vínculos internos. Exige modalidades e classificações válidas. |
| Produto e serviço | Individual | Individual, lote, modelos e entre unidades | Mantém tipo, valor e base de cobrança. Sem consumos ou vendas. |
| Equipamento | Individual | Individual, lote, modelos e entre unidades | Categoria e acomodação opcional correspondentes. |
| Checklist de limpeza | Individual | Individual, lote, modelos e entre unidades | Integra o tipo de limpeza. Copia a definição sem respostas. |
| Checklist de inspeção | Individual | Individual, lote, modelos e entre unidades | A lista completa integra o tipo de limpeza. Os critérios também podem ser copiados isoladamente. Não existe um segundo formulário independente. |
| Procedimentos, materiais e enxoval | Individual | Individual, lote, modelos e entre unidades | Reutiliza o catálogo de Governança. |
| Tipo de manutenção | Individual | Individual, lote, modelos e entre unidades | Cópia inativa para revisão. |
| Programação preventiva | Individual | Individual, lote, modelos e entre unidades | Nova data local obrigatória. Cópia inativa, sem transportar responsável ou ordens. |
| Ciclo de vida dos modelos | Indisponível | Salvar, substituir, renomear, ativar, desativar e excluir | Acesso compartilhado por organização e unidade autorizada. |

## 1. Dashboard

| Função | Tela ou componente | Servidor e dependência | Perfil | Estado | Plano |
|---|---|---|---|---|---|
| Visão geral | hotel-dashboard.jsx | operations + hotel-dashboard-model.mjs, reservas e quartos | L | V | CORE |
| Resumo operacional | hotel-dashboard.jsx | operations + hotel-dashboard-model.mjs, reservas e quartos | L | V | CORE |
| Situação dos quartos | hotel-dashboard.jsx | operations + hotel-dashboard-model.mjs, reservas e quartos | L | V | CORE |
| Chegadas | hotel-dashboard.jsx | operations + hotel-dashboard-model.mjs, reservas e quartos | L | V | CORE |
| Saídas | hotel-dashboard.jsx | operations + hotel-dashboard-model.mjs, reservas e quartos | L | V | CORE |
| Projeção de ocupação em sete dias | hotel-dashboard.jsx | operations + hotel-dashboard-model.mjs, reservas e quartos | L | V | CORE |
| Resumo financeiro mensal | hotel-dashboard.jsx | reports, resumo financeiro condicionado ao perfil | G | V | CORE |
| Orientação de primeiro acesso | hotel-dashboard.jsx | Local, depende dos dados da unidade e permissões | G | V | CORE |
| Atalhos de implantação | hotel-dashboard.jsx | Local, depende dos dados da unidade e permissões | G | V | CORE |

## 2. Configurações e administração

| Função | Tela ou componente | Servidor e dependência | Perfil | Estado | Plano |
|---|---|---|---|---|---|
| Dados da organização | organization-settings.jsx, page.jsx | /context e /units, organização ativa | G | V | CORE |
| Unidades | organization-settings.jsx, page.jsx | /context e /units, organização ativa | G | V | CORE |
| Convite de usuário | users-management.jsx | /users, Auth e vínculo, restrições por perfil | G | V | CORE |
| Perfil de acesso | users-management.jsx | /users, Auth e vínculo, restrições por perfil | G | V | CORE |
| Ativação e suspensão de usuário | users-management.jsx | /users, Auth e vínculo, restrições por perfil | G | V | CORE |
| Horário de entrada | hotel-policy.jsx | policy_manage, configuração da unidade | G | V | CORE |
| Horário de saída | hotel-policy.jsx | policy_manage, configuração da unidade | G | V | CORE |
| Fuso horário | hotel-policy.jsx | policy_manage, configuração da unidade | G | V | CORE |
| Intervalo de preparação | hotel-policy.jsx | policy_manage, configuração da unidade | G | V | CORE |
| Antecedência de alertas | hotel-policy.jsx | policy_manage, configuração da unidade | G | V | CORE |
| Entrada antecipada | hotel-policy.jsx | policy_manage, configuração da unidade | G | V | CORE |
| Saída tardia | hotel-policy.jsx | policy_manage, configuração da unidade | G | V | CORE |
| Exceções de horário | hotel-policy.jsx | policy_manage, configuração da unidade | G | V | CORE |
| Exigência de autorização | hotel-policy.jsx | policy_manage, configuração da unidade | G | V | CORE |
| Menu recolhível | page.jsx | Local, preferências e produtos autorizados | L | H | CORE |
| Tela cheia | page.jsx | Local, preferências e produtos autorizados | L | H | CORE |
| Navegação entre ambientes | page.jsx | Local, preferências e produtos autorizados | L | H | CORE |
| Consulta da contratação | page.jsx | /subscription, contrato vigente | A | V | CORE |

## 3. Cadastros

| Função | Tela ou componente | Servidor e dependência | Perfil | Estado | Plano |
|---|---|---|---|---|---|
| Hóspede por nome | hotel-guest-quick.jsx | guests e guest_search, escopo da unidade | O | H | CORE |
| Busca por documento | hotel-guest-quick.jsx | guests e guest_search, escopo da unidade | O | H | CORE |
| Cadastro rápido de hóspede | hotel-guest-quick.jsx | guests e guest_search, escopo da unidade | O | H | CORE |
| Lista de hóspedes | hotelaria.jsx | guests, validações cadastrais | G | V | CORE |
| Edição cadastral | hotelaria.jsx | guests, validações cadastrais | G | V | CORE |
| Cadastro de acomodação | hotelaria.jsx, hotel-room-features.jsx | rooms, room_create_with_features, catalog e limites | G | H | CORE |
| Categoria | hotelaria.jsx, hotel-room-features.jsx | rooms, room_create_with_features, catalog e limites | G | H | CORE |
| Tipo | hotelaria.jsx, hotel-room-features.jsx | rooms, room_create_with_features, catalog e limites | G | H | CORE |
| Ocupação e capacidade | hotelaria.jsx, hotel-room-features.jsx | rooms, room_create_with_features, catalog e limites | G | H | CORE |
| Pavimento | hotelaria.jsx, hotel-room-features.jsx | rooms, room_create_with_features, catalog e limites | G | H | CORE |
| Características do quarto | hotelaria.jsx, hotel-room-features.jsx | rooms, room_create_with_features, catalog e limites | G | H | CORE |
| Produtos | hotel-catalog.jsx | catalog, itens ativos | G | V | CORE |
| Serviços | hotel-catalog.jsx | catalog, itens ativos | G | V | CORE |
| Classificações auxiliares | hotel-catalog.jsx | catalog, itens ativos | G | V | CORE |

## 4. Mapas operacionais

| Função | Tela ou componente | Servidor e dependência | Perfil | Estado | Plano |
|---|---|---|---|---|---|
| Mapa de Hospedagem | hotel-map.jsx, hotel-map-board.jsx | operate, room_detail e estados da unidade | O | H | CORE |
| Detalhes por acomodação | hotel-map.jsx, hotel-map-board.jsx | operate, room_detail e estados da unidade | O | H | CORE |
| Estado visual do quarto | hotel-map.jsx, hotel-map-board.jsx | operate, room_detail e estados da unidade | O | H | CORE |
| Ações da reserva selecionada | hotel-map.jsx, hotel-map-board.jsx | operate, room_detail e estados da unidade | O | H | CORE |
| Mapa de disponibilidade | hotel-calendar.jsx | operations, hotel-availability.mjs e revalidação no banco | O | H | CORE |
| Seleção de período livre | hotel-calendar.jsx | operations, hotel-availability.mjs e revalidação no banco | O | H | CORE |
| Abertura de reserva existente | hotel-calendar.jsx | operations, hotel-availability.mjs e revalidação no banco | O | H | CORE |
| Bloqueio de período indisponível | hotel-calendar.jsx | operations, hotel-availability.mjs e revalidação no banco | O | H | CORE |

## 5. Reservas e hospedagem

| Função | Tela ou componente | Servidor e dependência | Perfil | Estado | Plano |
|---|---|---|---|---|---|
| Recepção | hotel-map.jsx | operate, reserva válida, disponibilidade e tarifa | O | H | CORE |
| Criar reserva | hotel-map.jsx | operate, reserva válida, disponibilidade e tarifa | O | H | CORE |
| Editar reserva | hotel-map.jsx | operate, reserva válida, disponibilidade e tarifa | O | H | CORE |
| Cancelar com justificativa | hotel-map.jsx | operate, reserva válida, disponibilidade e tarifa | O | H | CORE |
| Realizar check-in | hotel-map.jsx | operate, reserva válida, disponibilidade e tarifa | O | H | CORE |
| Registrar check-out | hotel-map.jsx | operate, reserva válida, disponibilidade e tarifa | O | H | CORE |
| Prorrogar permanência | hotel-map.jsx | operate, reserva válida, disponibilidade e tarifa | O | H | CORE |
| Trocar acomodação | hotel-map.jsx | transfer_room, adjust_schedule e roomHistory, restrições por ação | O | V | CORE |
| Ajustar horários | hotel-map.jsx | transfer_room, adjust_schedule e roomHistory, restrições por ação | O | V | CORE |
| Consultar histórico do quarto | hotel-map.jsx | transfer_room, adjust_schedule e roomHistory, restrições por ação | O | V | CORE |
| Ocupantes | hotel-finance.jsx | finance, occupants e split, conta aberta | O | V | CORE |
| Pagador | hotel-finance.jsx | finance, occupants e split, conta aberta | O | V | CORE |
| Divisão simples por hóspede | hotel-finance.jsx | finance, occupants e split, conta aberta | O | V | CORE |

## 6. Motor tarifário

| Função | Tela ou componente | Servidor e dependência | Perfil | Estado | Plano |
|---|---|---|---|---|---|
| Diárias básicas | hotel-rates.jsx, hotel-price-matrix.jsx | rates_bundle, tariff_plan, save_matrix e tariff_settings_manage | G | H | CORE |
| Tarifas | hotel-rates.jsx, hotel-price-matrix.jsx | rates_bundle, tariff_plan, save_matrix e tariff_settings_manage | G | H | CORE |
| Períodos sazonais | hotel-rates.jsx, hotel-price-matrix.jsx | rates_bundle, tariff_plan, save_matrix e tariff_settings_manage | G | H | CORE |
| Prioridade de período | hotel-rates.jsx, hotel-price-matrix.jsx | rates_bundle, tariff_plan, save_matrix e tariff_settings_manage | G | H | CORE |
| Pacotes com valor fechado | hotel-rates.jsx, hotel-price-matrix.jsx | rates_bundle, tariff_plan, save_matrix e tariff_settings_manage | G | H | CORE |
| Regras percentuais | hotel-rates.jsx, hotel-price-matrix.jsx | rates_bundle, tariff_plan, save_matrix e tariff_settings_manage | G | H | CORE |
| Regras em valor fixo | hotel-rates.jsx, hotel-price-matrix.jsx | rates_bundle, tariff_plan, save_matrix e tariff_settings_manage | G | H | CORE |
| Permanência mínima | hotel-rates.jsx, hotel-price-matrix.jsx | rates_bundle, tariff_plan, save_matrix e tariff_settings_manage | G | H | CORE |
| Preços por categoria e ocupação | hotel-rates.jsx, hotel-price-matrix.jsx | rates_bundle, tariff_plan, save_matrix e tariff_settings_manage | G | H | CORE |
| Cotação para reserva | hotel-map.jsx | operate, quote_options, quote e quote_extension | O | H | CORE |
| Composição por noite | hotel-map.jsx | operate, quote_options, quote e quote_extension | O | H | CORE |
| Cotação da prorrogação | hotel-map.jsx | operate, quote_options, quote e quote_extension | O | H | CORE |
| Diária manual com justificativa | hotel-map.jsx | operations, rate_override autorizado | G | V | CORE |

## 7. Comercial hoteleiro

| Função | Tela ou componente | Servidor e dependência | Perfil | Estado | Plano |
|---|---|---|---|---|---|
| Consulta de preço antes da reserva | hotel-map.jsx | quote, sem proposta comercial persistida | O | H | CORE |
| Ticket médio comercial | Sem painel confirmado | Sem cálculo próprio confirmado na Hotelaria | — | N | Não ofertado |

## 8. Financeiro operacional

| Função | Tela ou componente | Servidor e dependência | Perfil | Estado | Plano |
|---|---|---|---|---|---|
| Conta da hospedagem | hotel-finance.jsx | finance, account e payment, pagamento depende de caixa aberto | O | H | CORE |
| Diárias contratadas | hotel-finance.jsx | finance, account e payment, pagamento depende de caixa aberto | O | H | CORE |
| Consumos lançados | hotel-finance.jsx | finance, account e payment, pagamento depende de caixa aberto | O | H | CORE |
| Serviços prestados | hotel-finance.jsx | finance, account e payment, pagamento depende de caixa aberto | O | H | CORE |
| Descontos sobre serviços | hotel-finance.jsx | finance, account e payment, pagamento depende de caixa aberto | O | H | CORE |
| Acréscimos sobre serviços | hotel-finance.jsx | finance, account e payment, pagamento depende de caixa aberto | O | H | CORE |
| Recebimentos | hotel-finance.jsx | finance, account e payment, pagamento depende de caixa aberto | O | H | CORE |
| Saldo devedor | hotel-finance.jsx | finance, account e payment, pagamento depende de caixa aberto | O | H | CORE |
| Estorno de pagamento | hotel-finance.jsx | reverse_payment, justificativa e transação original | G | V | CORE |
| Conferência do fechamento | hotel-financial-review.jsx, hotel-payment-references.jsx | financial_conference e payment_reference, gravação restrita | G | V | CORE |
| Registro de conferência | hotel-financial-review.jsx, hotel-payment-references.jsx | financial_conference e payment_reference, gravação restrita | G | V | CORE |
| Identificação de pagamento | hotel-financial-review.jsx, hotel-payment-references.jsx | financial_conference e payment_reference, gravação restrita | G | V | CORE |

## 9. Caixa

| Função | Tela ou componente | Servidor e dependência | Perfil | Estado | Plano |
|---|---|---|---|---|---|
| Abrir caixa | hotel-finance.jsx | finance, cash_open, cash_list, cash_detail e cash_close, titular ou consulta autorizada | O | H | CORE |
| Saldo inicial | hotel-finance.jsx | finance, cash_open, cash_list, cash_detail e cash_close, titular ou consulta autorizada | O | H | CORE |
| Suprimento | hotel-finance.jsx | finance, cash_open, cash_list, cash_detail e cash_close, titular ou consulta autorizada | O | H | CORE |
| Sangria | hotel-finance.jsx | finance, cash_open, cash_list, cash_detail e cash_close, titular ou consulta autorizada | O | H | CORE |
| Dinheiro esperado | hotel-finance.jsx | finance, cash_open, cash_list, cash_detail e cash_close, titular ou consulta autorizada | O | H | CORE |
| Dinheiro contado | hotel-finance.jsx | finance, cash_open, cash_list, cash_detail e cash_close, titular ou consulta autorizada | O | H | CORE |
| Diferença de caixa | hotel-finance.jsx | finance, cash_open, cash_list, cash_detail e cash_close, titular ou consulta autorizada | O | H | CORE |
| Encerrar caixa | hotel-finance.jsx | finance, cash_open, cash_list, cash_detail e cash_close, titular ou consulta autorizada | O | H | CORE |
| Histórico paginado | hotel-finance.jsx | finance, cash_open, cash_list, cash_detail e cash_close, titular ou consulta autorizada | O | H | CORE |
| Ver movimentos | hotel-finance.jsx | finance, cash_open, cash_list, cash_detail e cash_close, titular ou consulta autorizada | O | H | CORE |
| Conferência por meio de pagamento | hotel-finance.jsx | finance, cash_open, cash_list, cash_detail e cash_close, titular ou consulta autorizada | O | H | CORE |
| Nome da abertura | hotel-finance.jsx | finance, 99_capture e hotel-identity.mjs, depende da migração 10.4 e vínculo nominal | O | V | CORE |
| Executor da movimentação | hotel-finance.jsx | finance, 99_capture e hotel-identity.mjs, depende da migração 10.4 e vínculo nominal | O | V | CORE |
| Nome do encerramento | hotel-finance.jsx | finance, 99_capture e hotel-identity.mjs, depende da migração 10.4 e vínculo nominal | O | V | CORE |
| Nomes históricos sem captura | hotel-reports.jsx | Somente vínculo atual sinalizado quando inequívoco. Sem reconstrução de autoria | G | P | CORE |

## 10. Fluxo de caixa operacional

| Função | Tela ou componente | Servidor e dependência | Perfil | Estado | Plano |
|---|---|---|---|---|---|
| Recebido por período | hotel-reports.jsx | reports, Financeiro, aba Fluxo do período | G | V | CORE |
| Estornado por período | hotel-reports.jsx | reports, Financeiro, aba Fluxo do período | G | V | CORE |
| Líquido por forma de pagamento | hotel-reports.jsx | reports, Financeiro, aba Fluxo do período | G | V | CORE |
| Consolidação de todas as entradas e saídas físicas em uma linha temporal | Caixa e Financeiro separados | Movimentos por sessão e totais por período. Sem painel dedicado | G | P | CORE |
| Receitas da Hotelaria no ambiente Gestão | hotel-finance.jsx | finance, ação report exige Gestão e Hotelaria | G | V | Contratação dupla |

## 11. Consumos e serviços

| Função | Tela ou componente | Servidor e dependência | Perfil | Estado | Plano |
|---|---|---|---|---|---|
| Incluir consumo | hotel-services.jsx, hotel-map.jsx | consume e service_history, reserva e catálogo | O | H | CORE |
| Incluir serviço | hotel-services.jsx, hotel-map.jsx | consume e service_history, reserva e catálogo | O | H | CORE |
| Histórico de itens | hotel-services.jsx, hotel-map.jsx | consume e service_history, reserva e catálogo | O | H | CORE |
| Estornar lançamento de serviço | hotel-services.jsx | reverse_service, lançamento original | S | V | CORE |

## 12. Governança e limpeza

| Função | Tela ou componente | Servidor e dependência | Perfil | Estado | Plano |
|---|---|---|---|---|---|
| Tipos de limpeza | hotel-work-catalog.jsx, hotel-work.jsx | work_catalog_manage e work_manage, sem estoque empresarial | G | V | CORE |
| Procedimentos | hotel-work-catalog.jsx, hotel-work.jsx | work_catalog_manage e work_manage, sem estoque empresarial | G | V | CORE |
| Critérios de inspeção | hotel-work-catalog.jsx, hotel-work.jsx | work_catalog_manage e work_manage, sem estoque empresarial | G | V | CORE |
| Cadastro de materiais | hotel-work-catalog.jsx, hotel-work.jsx | work_catalog_manage e work_manage, sem estoque empresarial | G | V | CORE |
| Itens de enxoval | hotel-work-catalog.jsx, hotel-work.jsx | work_catalog_manage e work_manage, sem estoque empresarial | G | V | CORE |
| Checklist de execução | hotel-work-catalog.jsx, hotel-work.jsx | work_catalog_manage e work_manage, sem estoque empresarial | G | V | CORE |
| Limpeza após check-out | hotel-work.jsx | work_after_checkout e generate_cleaning, configuração da unidade | Automático ou G | H | CORE |
| Geração de limpeza prevista | hotel-work.jsx | work_after_checkout e generate_cleaning, configuração da unidade | Automático ou G | H | CORE |
| Atribuir responsável | hotel-work.jsx | work_manage, estado da ordem | S | H | CORE |
| Inspecionar | hotel-work.jsx | work_manage, estado da ordem | S | H | CORE |
| Aprovar | hotel-work.jsx | work_manage, estado da ordem | S | H | CORE |
| Rejeitar para retrabalho | hotel-work.jsx | work_manage, estado da ordem | S | H | CORE |
| Reabrir ordem | hotel-work.jsx | work_manage, estado da ordem | S | H | CORE |
| Iniciar limpeza | hotel-work.jsx | work_manage, atribuição e estado | O | H | CORE |
| Pausar | hotel-work.jsx | work_manage, atribuição e estado | O | H | CORE |
| Registrar andamento | hotel-work.jsx | work_manage, atribuição e estado | O | H | CORE |
| Concluir execução | hotel-work.jsx | work_manage, atribuição e estado | O | H | CORE |
| Tempo de espera | hotel-reports.jsx | hotel-audit.mjs e eventos consistentes | G | V | CORE |
| Tempo em execução | hotel-reports.jsx | hotel-audit.mjs e eventos consistentes | G | V | CORE |
| Suspensões | hotel-reports.jsx | hotel-audit.mjs e eventos consistentes | G | V | CORE |
| Inspeção | hotel-reports.jsx | hotel-audit.mjs e eventos consistentes | G | V | CORE |
| Retrabalho | hotel-reports.jsx | hotel-audit.mjs e eventos consistentes | G | V | CORE |

## 13. Manutenção

| Função | Tela ou componente | Servidor e dependência | Perfil | Estado | Plano |
|---|---|---|---|---|---|
| Categorias de manutenção | hotel-work.jsx, hotel-work-catalog.jsx | work_manage, save_schedule e generate_preventive. Geração acionada pelo usuário | G | V | CORE |
| Equipamentos | hotel-work.jsx, hotel-work-catalog.jsx | work_manage, save_schedule e generate_preventive. Geração acionada pelo usuário | G | V | CORE |
| Tipos de manutenção | hotel-work.jsx, hotel-work-catalog.jsx | work_manage, save_schedule e generate_preventive. Geração acionada pelo usuário | G | V | CORE |
| Programação preventiva recorrente | hotel-work.jsx, hotel-work-catalog.jsx | work_manage, save_schedule e generate_preventive. Geração acionada pelo usuário | G | V | CORE |
| Programação por equipamento | hotel-work.jsx, hotel-work-catalog.jsx | work_manage, save_schedule e generate_preventive. Geração acionada pelo usuário | G | V | CORE |
| Geração de ordens previstas | hotel-work.jsx, hotel-work-catalog.jsx | work_manage, save_schedule e generate_preventive. Geração acionada pelo usuário | G | V | CORE |
| Ordem corretiva | hotel-work.jsx | work_manage, vínculo com quarto e eventos | O | V | CORE |
| Bloqueio comercial da acomodação | hotel-work.jsx | work_manage, vínculo com quarto e eventos | O | V | CORE |
| Período de indisponibilidade | hotel-work.jsx | work_manage, vínculo com quarto e eventos | O | V | CORE |
| Aguardar material | hotel-work.jsx | work_manage, vínculo com quarto e eventos | O | V | CORE |
| Aguardar prestador | hotel-work.jsx | work_manage, vínculo com quarto e eventos | O | V | CORE |
| Andamento de manutenção | hotel-work.jsx | work_manage, vínculo com quarto e eventos | O | V | CORE |
| Liberação do bloqueio | hotel-work.jsx | work_manage, release, reopen e cancel | S | V | CORE |
| Reabertura e cancelamento | hotel-work.jsx | work_manage, release, reopen e cancel | S | V | CORE |
| Materiais empregados | hotel-reports.jsx, hotel-work.jsx | reports e hotel-audit.mjs, somente dados documentados | G | V | CORE |
| Serviços executados | hotel-reports.jsx, hotel-work.jsx | reports e hotel-audit.mjs, somente dados documentados | G | V | CORE |
| Custos registrados | hotel-reports.jsx, hotel-work.jsx | reports e hotel-audit.mjs, somente dados documentados | G | V | CORE |
| Numeração de ordens legadas | hotel-reports.jsx, hotel-work.jsx | reports e hotel-audit.mjs, somente dados documentados | G | V | CORE |

## 14. Ocorrências e atendimento interno

| Função | Tela ou componente | Servidor e dependência | Perfil | Estado | Plano |
|---|---|---|---|---|---|
| Registrar ocorrência | hotel-incidents.jsx | operations, room_incident, maintenance_progress e resolve_incident | O | V | CORE |
| Registrar andamento | hotel-incidents.jsx | operations, room_incident, maintenance_progress e resolve_incident | O | V | CORE |
| Resolver ocorrência | hotel-incidents.jsx | operations, room_incident, maintenance_progress e resolve_incident | O | V | CORE |
| Histórico paginado de ocorrências | hotel-incidents.jsx | incidents_list e work_manage, ordem vinculada e acessível | L | V | CORE |
| Acesso à ordem vinculada | hotel-incidents.jsx | incidents_list e work_manage, ordem vinculada e acessível | L | V | CORE |

## 15. Indicadores hoteleiros

| Função | Tela ou componente | Servidor e dependência | Perfil | Estado | Plano |
|---|---|---|---|---|---|
| Inventário histórico | hotel-indicators.jsx | indicators, 983_inventory, hotel-indicators-model.mjs e hotel-audit.mjs. Ver critérios na auditoria | G | V | CORE |
| Cobertura do período | hotel-indicators.jsx | indicators, 983_inventory, hotel-indicators-model.mjs e hotel-audit.mjs. Ver critérios na auditoria | G | V | CORE |
| Ocupação efetiva | hotel-indicators.jsx | indicators, 983_inventory, hotel-indicators-model.mjs e hotel-audit.mjs. Ver critérios na auditoria | G | V | CORE |
| Ocupação comercial | hotel-indicators.jsx | indicators, 983_inventory, hotel-indicators-model.mjs e hotel-audit.mjs. Ver critérios na auditoria | G | V | CORE |
| Disponibilidade | hotel-indicators.jsx | indicators, 983_inventory, hotel-indicators-model.mjs e hotel-audit.mjs. Ver critérios na auditoria | G | V | CORE |
| Noites de manutenção | hotel-indicators.jsx | indicators, 983_inventory, hotel-indicators-model.mjs e hotel-audit.mjs. Ver critérios na auditoria | G | V | CORE |
| ADR | hotel-indicators.jsx | indicators, 983_inventory, hotel-indicators-model.mjs e hotel-audit.mjs. Ver critérios na auditoria | G | V | CORE |
| RevPAR | hotel-indicators.jsx | indicators, 983_inventory, hotel-indicators-model.mjs e hotel-audit.mjs. Ver critérios na auditoria | G | V | CORE |
| TRevPAR | hotel-indicators.jsx | indicators, 983_inventory, hotel-indicators-model.mjs e hotel-audit.mjs. Ver critérios na auditoria | G | V | CORE |
| No-show explícito | hotel-indicators.jsx | indicators, 983_inventory, hotel-indicators-model.mjs e hotel-audit.mjs. Ver critérios na auditoria | G | V | CORE |
| Recorrência | hotel-indicators.jsx | indicators, 983_inventory, hotel-indicators-model.mjs e hotel-audit.mjs. Ver critérios na auditoria | G | V | CORE |
| Cancelamentos | hotel-indicators.jsx | indicators, 983_inventory, hotel-indicators-model.mjs e hotel-audit.mjs. Ver critérios na auditoria | G | V | CORE |
| Antecedência de reserva | hotel-indicators.jsx | indicators, 983_inventory, hotel-indicators-model.mjs e hotel-audit.mjs. Ver critérios na auditoria | G | V | CORE |
| Permanência média | hotel-indicators.jsx | indicators, 983_inventory, hotel-indicators-model.mjs e hotel-audit.mjs. Ver critérios na auditoria | G | V | CORE |
| Comparação com período anterior | hotel-indicators.jsx | indicators, 983_inventory, hotel-indicators-model.mjs e hotel-audit.mjs. Ver critérios na auditoria | G | V | CORE |
| Indicadores de limpeza | hotel-indicators.jsx | indicators, 983_inventory, hotel-indicators-model.mjs e hotel-audit.mjs. Ver critérios na auditoria | G | V | CORE |
| Indicadores de manutenção | hotel-indicators.jsx | indicators, 983_inventory, hotel-indicators-model.mjs e hotel-audit.mjs. Ver critérios na auditoria | G | V | CORE |

## 16. Relatórios e documentos

| Função | Tela ou componente | Servidor e dependência | Perfil | Estado | Plano |
|---|---|---|---|---|---|
| Hospedagem | hotel-reports.jsx | reports, unidade, período e filtros por grupo | G | V | CORE |
| Reservas | hotel-reports.jsx | reports, unidade, período e filtros por grupo | G | V | CORE |
| Financeiro | hotel-reports.jsx | reports, unidade, período e filtros por grupo | G | V | CORE |
| Caixa | hotel-reports.jsx | reports, unidade, período e filtros por grupo | G | V | CORE |
| Hóspedes | hotel-reports.jsx | reports, unidade, período e filtros por grupo | G | V | CORE |
| Acomodações | hotel-reports.jsx | reports, unidade, período e filtros por grupo | G | V | CORE |
| Limpeza e Governança | hotel-reports.jsx | reports, unidade, período e filtros por grupo | G | V | CORE |
| Manutenção | hotel-reports.jsx | reports, unidade, período e filtros por grupo | G | V | CORE |
| Ocorrências | hotel-reports.jsx | reports, unidade, período e filtros por grupo | G | V | CORE |
| Datas previstas | hotel-reports.jsx | reports, unidade, período e filtros por grupo | G | V | CORE |
| Datas efetivas | hotel-reports.jsx | reports, unidade, período e filtros por grupo | G | V | CORE |
| Busca textual | hotel-reports.jsx | reports, unidade, período e filtros por grupo | G | V | CORE |
| Ordenação | hotel-reports.jsx | reports, unidade, período e filtros por grupo | G | V | CORE |
| Paginação | hotel-reports.jsx | reports, unidade, período e filtros por grupo | G | V | CORE |
| PDF de relatório | hotel-reports.jsx | Local, hotel-pdf.mjs e hotel-report-export.mjs sobre registros autorizados | G | H | CORE |
| Planilha XLSX | hotel-reports.jsx | Local, hotel-pdf.mjs e hotel-report-export.mjs sobre registros autorizados | G | H | CORE |
| Arquivo CSV | hotel-reports.jsx | Local, hotel-pdf.mjs e hotel-report-export.mjs sobre registros autorizados | G | H | CORE |
| Documento da conta | hotel-finance.jsx | Local, hotel-pdf.mjs e dados da hospedagem | O | V | CORE |

## 17. Segurança e conformidade

| Função | Tela ou componente | Servidor e dependência | Perfil | Estado | Plano |
|---|---|---|---|---|---|
| Sessão única | auth-guard.js, single-tab.jsx | /products, portal-lease, access_context, require_scope e RLS | Servidor | V | Transversal |
| Validação de acesso | auth-guard.js, single-tab.jsx | /products, portal-lease, access_context, require_scope e RLS | Servidor | V | Transversal |
| Isolamento organizacional | auth-guard.js, single-tab.jsx | /products, portal-lease, access_context, require_scope e RLS | Servidor | V | Transversal |
| Escopo de unidade | auth-guard.js, single-tab.jsx | /products, portal-lease, access_context, require_scope e RLS | Servidor | V | Transversal |
| Autorização por perfil | auth-guard.js, single-tab.jsx | /products, portal-lease, access_context, require_scope e RLS | Servidor | V | Transversal |
| Validade contratual | auth-guard.js, single-tab.jsx | /products, portal-lease, access_context, require_scope e RLS | Servidor | V | Transversal |
| Prevenção de reserva concorrente | hotel-map.jsx, hotel-finance.jsx | operate, restrições SQL e finance. Conferir implantação real | Servidor | V | Transversal |
| Idempotência de pagamento | hotel-map.jsx, hotel-finance.jsx | operate, restrições SQL e finance. Conferir implantação real | Servidor | V | Transversal |
| Proteção contra segundo estorno | hotel-map.jsx, hotel-finance.jsx | operate, restrições SQL e finance. Conferir implantação real | Servidor | V | Transversal |
| Envio integrado da FNRH Digital | Sem interface localizada | Integração federal não localizada | — | N | Conformidade |
| Validação automática de Cadastur | Sem interface localizada | Integração federal não localizada | — | N | Conformidade |
| Atendimento integral de direitos dos titulares e retenção | Controles dispersos | Processo completo não demonstrado no pacote | Controlador | P | Conformidade |

## 18. Integrações e conectividade

| Função | Tela ou componente | Servidor e dependência | Perfil | Estado | Plano |
|---|---|---|---|---|---|
| Licenciamento de produtos | page.jsx | /products e /subscription, contratos ativos | L | V | Transversal |
| Ambientes contratados | page.jsx | /products e /subscription, contratos ativos | L | V | Transversal |
| Atendimento por chatbot | page.jsx | /chatbot e entitlement, plano e papel próprios | Conforme recurso | V | Chatbot |
| Conexão WhatsApp Business | page.jsx | /chatbot e entitlement, plano e papel próprios | Conforme recurso | V | Chatbot |
| Plano e consumo do chatbot | page.jsx | /chatbot e entitlement, plano e papel próprios | Conforme recurso | V | Chatbot |
| Website | Configurador comercial | Catálogo e condições por produto, sem concessão pela Hotelaria | Contrato próprio | V | Complementar |
| IA | Configurador comercial | Catálogo e condições por produto, sem concessão pela Hotelaria | Contrato próprio | V | Complementar |
| E-commerce | Configurador comercial | Catálogo e condições por produto, sem concessão pela Hotelaria | Contrato próprio | V | Complementar |
| Delivery | Configurador comercial | Catálogo e condições por produto, sem concessão pela Hotelaria | Contrato próprio | V | Complementar |

Total de 214 linhas auditadas, incluindo recursos transversais, ausências e dependências. Não representa quantidade de funcionalidades vendáveis.

## Planejamento por produto

As linhas F são escopo futuro, sem liberação de tela ou permissão pela 10.5.1. O registro de uma ideia no catálogo não evidencia servidor pronto. A localização de planejamento para Hotelaria é `src/lib/commercial/portfolio.js`, campo `planned`. Para Gestão, esta relação orienta o planejamento independente e não concede acesso. Definir papéis e limites antes da implementação.

### ECO

| Frente | Funcionalidade prevista | Dependência e fronteira com o CORE | Estado |
|---|---|---|---|
| Comercial hoteleiro | Orçamentos de hospedagem | Operação CORE e contrato ECO | F |
| Comercial hoteleiro | Conversão de orçamento em reserva | Operação CORE e contrato ECO | F |
| Comercial hoteleiro | Voucher comercial personalizado | Operação CORE e contrato ECO | F |
| Comercial hoteleiro | Prazo limite de confirmação | Operação CORE e contrato ECO | F |
| Comercial hoteleiro | Reservas coletivas | Operação CORE e contrato ECO | F |
| Comercial hoteleiro | Reservas corporativas | Operação CORE e contrato ECO | F |
| Comercial hoteleiro | Lista de espera | Operação CORE e contrato ECO | F |
| Comercial hoteleiro | Agentes de viagem | Operação CORE e contrato ECO | F |
| Comercial hoteleiro | Tarifas corporativas | Operação CORE e contrato ECO | F |
| Comercial hoteleiro | Comissões | Operação CORE e contrato ECO | F |
| Comercial hoteleiro | Recuperação de reservas não confirmadas | Operação CORE e contrato ECO | F |
| Hospedagem | Pré-check-in digital | Jornada comercial opcional. A obrigação federal de registro permanece transversal. | F |
| Hospedagem | Portal do hóspede | Separar da Central do Cliente contratante. | F |
| Hospedagem | Gestão operacional de transfer | Operação CORE e contrato ECO | F |
| Hospedagem | Pesquisa de satisfação | Operação CORE e contrato ECO | F |
| Hospedagem | Divisão avançada de contas | Divisão simples entre ocupantes permanece no CORE. | F |
| Hospedagem | Agendamento de serviços | Operação CORE e contrato ECO | F |
| Financeiro e caixa | Painel dedicado de fluxo de caixa operacional | O relatório por forma de pagamento permanece no CORE. | F |
| Financeiro e caixa | Gestão avançada de adiantamentos | Operação CORE e contrato ECO | F |
| Financeiro e caixa | Cobranças programadas | Operação CORE e contrato ECO | F |
| Financeiro e caixa | Previsão de recebimentos | Operação CORE e contrato ECO | F |
| Financeiro e caixa | Comparação entre previsto e realizado | Operação CORE e contrato ECO | F |
| Financeiro e caixa | Auditoria avançada de caixa | Operação CORE e contrato ECO | F |
| Financeiro e caixa | Alertas de inconsistências | Operação CORE e contrato ECO | F |
| Financeiro e caixa | Aprovação de movimentações excepcionais | Operação CORE e contrato ECO | F |
| Governança | Controle de enxoval | Itens e procedimentos atuais ficam no CORE. Planejar ciclo e controle de quantidades. | F |
| Governança | Gestão operacional de lavanderia | Operação CORE e contrato ECO | F |
| Governança | Achados e perdidos | Operação CORE e contrato ECO | F |
| Governança | Planejamento de escalas operacionais | Operação CORE e contrato ECO | F |
| Governança | Aplicativo operacional | Planejar uma base móvel comum para governança e manutenção. | F |
| Manutenção | Manutenção preventiva recorrente | No CORE já existe periodicidade e geração sob comando. Planejar apenas automação adicional. | F |
| Manutenção | Planos periódicos por equipamento | Programação atual no CORE. Futura evolução de planos sem remover vínculos ou frequências. | F |
| Manutenção | Controle de garantias | Operação CORE e contrato ECO | F |
| Manutenção | Alertas de vencimento | Operação CORE e contrato ECO | F |
| Manutenção | Gestão avançada de custos | Custos operacionais informados continuam no CORE. | F |
| Manutenção | Aplicativo operacional | Planejar uma base móvel comum para governança e manutenção. | F |
| Indicadores e relatórios | Conversão de orçamentos | Operação CORE e contrato ECO | F |
| Indicadores e relatórios | Desempenho comercial | Operação CORE e contrato ECO | F |
| Indicadores e relatórios | Satisfação | Operação CORE e contrato ECO | F |
| Indicadores e relatórios | Comparativos avançados | Operação CORE e contrato ECO | F |
| Indicadores e relatórios | Indicadores por canal | Manter campos de origem existentes. Ampliar análise comercial. | F |
| Indicadores e relatórios | Relatórios comerciais | Operação CORE e contrato ECO | F |
| Indicadores e relatórios | Agendamento de relatórios | Operação CORE e contrato ECO | F |

### INTEGRA

| Frente | Funcionalidade prevista | Dependência e fronteira com o CORE | Estado |
|---|---|---|---|
| INTEGRA | Revenue Management | CORE, ECO e capacidade de integração | F |
| INTEGRA | Channel Manager | CORE, ECO e capacidade de integração | F |
| INTEGRA | Integração com OTAs | CORE, ECO e capacidade de integração | F |
| INTEGRA | Previsão de demanda | CORE, ECO e capacidade de integração | F |
| INTEGRA | Previsão de ocupação | Manter os sete dias derivados das reservas no CORE. Planejar modelagem preditiva. | F |
| INTEGRA | Inteligência tarifária | CORE, ECO e capacidade de integração | F |
| INTEGRA | Tarifas dinâmicas | CORE, ECO e capacidade de integração | F |
| INTEGRA | Simulação de cenários | CORE, ECO e capacidade de integração | F |
| INTEGRA | Gestão de allotments | CORE, ECO e capacidade de integração | F |
| INTEGRA | Gestão comercial de eventos | CORE, ECO e capacidade de integração | F |
| INTEGRA | Contratos corporativos de hospedagem | CORE, ECO e capacidade de integração | F |
| INTEGRA | Faturamento corporativo | Escopo de hospedagem corporativa. Integrar títulos ao Gestão quando contratado. | F |
| INTEGRA | Conciliação de recebimentos de OTAs | CORE, ECO e capacidade de integração | F |
| INTEGRA | Gestão consolidada multiunidades | CORE, ECO e capacidade de integração | F |
| INTEGRA | Consolidação financeira e de caixas | Consolidar unidades operacionais sem duplicar a contabilidade empresarial. | F |
| INTEGRA | Distribuição inteligente de atividades | CORE, ECO e capacidade de integração | F |
| INTEGRA | Dimensionamento de equipes por demanda | CORE, ECO e capacidade de integração | F |
| INTEGRA | Manutenção preditiva | CORE, ECO e capacidade de integração | F |
| INTEGRA | Gestão do ciclo de vida dos equipamentos | CORE, ECO e capacidade de integração | F |
| INTEGRA | Indicadores estratégicos | CORE, ECO e capacidade de integração | F |
| INTEGRA | Relatórios personalizados | CORE, ECO e capacidade de integração | F |
| INTEGRA | Integrações avançadas por API | CORE, ECO e capacidade de integração | F |

### Gestão

| Frente | Funcionalidade prevista | Dependência e fronteira com o CORE | Estado |
|---|---|---|---|
| Gestão | CRM empresarial | Produto próprio, governança de acessos e dados | F |
| Gestão | Funil comercial | Produto próprio, governança de acessos e dados | F |
| Gestão | Prospecção | Produto próprio, governança de acessos e dados | F |
| Gestão | Carteira de clientes | Produto próprio, governança de acessos e dados | F |
| Gestão | Campanhas comerciais | Produto próprio, governança de acessos e dados | F |
| Gestão | Fidelização empresarial | Produto próprio, governança de acessos e dados | F |
| Gestão | Contas a pagar e receber | Produto próprio, governança de acessos e dados | F |
| Gestão | Fluxo de caixa empresarial | Tesouraria e obrigações. Movimentos internos exigem conciliação própria. | F |
| Gestão | Tesouraria | Produto próprio, governança de acessos e dados | F |
| Gestão | Conciliação bancária empresarial | Produto próprio, governança de acessos e dados | F |
| Gestão | Estoque | Produto próprio, governança de acessos e dados | F |
| Gestão | Compras | Produto próprio, governança de acessos e dados | F |
| Gestão | Fornecedores | Produto próprio, governança de acessos e dados | F |
| Gestão | Centros de custos | Produto próprio, governança de acessos e dados | F |
| Gestão | Orçamento | Produto próprio, governança de acessos e dados | F |
| Gestão | DRE gerencial | Produto próprio, governança de acessos e dados | F |
| Gestão | Patrimônio | Produto próprio, governança de acessos e dados | F |
| Gestão | Gestão empresarial de pessoas | Produto próprio, governança de acessos e dados | F |
| Gestão | Contratos empresariais | Produto próprio, governança de acessos e dados | F |
| Gestão | Fiscal e conformidade empresarial | Obrigações mínimas de cada produto são transversais. | F |

