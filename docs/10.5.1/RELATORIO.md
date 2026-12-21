# Relatório técnico — PLENIUM 10.5.1 consolidada

## Implementação

O portal envia escolhas e identificações para a API autenticada. O servidor lê os registros autorizados, monta os comandos e calcula a identificação da prévia. Antes de confirmar, reconstrói os comandos e confere a prévia. A autorização vem da sessão, do perfil, da organização, das unidades e do contrato. O navegador não fornece o lote SQL. A operação de escrita é uma única chamada a nexus_hotel_copy. A função bloqueia as unidades em ordem estável, serializa as cópias no destino, confere o contexto contratado e as visões de origem e destino e chama as rotinas cadastrais usuais. Erros propagam para a transação. Não há exclusões compensatórias. Comandos independentes, em solicitações diferentes, são operações distintas.

A tabela nexus_hotel_copy_requests vincula identidade da solicitação, intenção e resultado a organização e autor. Repetir a mesma solicitação retorna o resultado gravado. Alterar o conteúdo com a mesma chave é recusado. Se a conexão cair após confirmação, reutilizar a mesma solicitação antes de iniciar outra. O comprovante é gravado na mesma transação que os registros. Não há política automática de expurgo nesta entrega.

A tabela nexus_hotel_copy_models mantém configuração própria, nome, versão, unidade de origem, organização, autor da última alteração e estado. Modelos ficam disponíveis aos gestores e administradores autorizados na unidade de origem, inclusive para uso em outro destino da organização. A edição permite renomear ou substituir a configuração com outro cadastro. Não depende da existência posterior do original. Referências necessárias são revalidadas no uso. O modelo guarda campos permitidos e vínculos cadastrais. Não inclui histórico, pessoas hospedadas, resultados de checklist ou ordens. As duas tabelas têm RLS e acesso direto de anon e authenticated revogado. A chave de serviço permanece no servidor.

No INTEGRA, a opção Estrutura tarifária gera uma tarifa, identifica serviços selecionados, recria períodos, pacotes, diárias e regras e substitui referências temporárias por novos IDs dentro da transação. Seleções incompletas com dependências obrigatórias são recusadas. Classificações, modalidades e categorias de equipamento devem ter correspondência ativa e inequívoca no destino. A estrutura respeita o limite existente de 50 períodos por tarifa. Cada nova identificação deve caber em 100 caracteres, incluindo prefixos das estruturas. O lote tem até 100 nomes por operação, sempre sujeito à capacidade contratual. As cópias simples de tarifa preservam o comportamento de incluir apenas seus períodos. Copiar um período individual cria um novo vínculo, sem reeditar os demais.

## Chatbot e configuração institucional

O erro genérico foi reproduzido com necessidade anterior ainda planejada. A extração também ignorava o termo acomodações, e Consultar ofertas seguia um caminho próprio que levava ao e-mail. O pacote inclui os ajustes anteriores de extração, atualização do perfil, separação de requisitos futuros e consulta ao catálogo ativo, sem limpar negociações. O texto do plano foi atualizado para modelos compartilhados. Nenhuma alteração em transferência humana, horários, distribuição, sessões ou retomada.

O leitor institucional verifica organização institucional, Phone Number ID 1453993444467017, CHATBOT_AI, configuração ativa, contrato, janela, carteira e pausa. O perfil persistente exige CHATBOT_COMMERCIAL_MEMORY_ENABLED=true no processo que trata as mensagens, acesso à memória e à rotina nexus_save_commercial_profile, além dos produtos com preços vigentes em nexus_products. Não é preciso habilitar Gemini para as regras validadas. O código é suficiente com esses requisitos. Não foi possível confirmar o valor implantado da variável nem o estado atual do banco, da Meta ou do executor pelos ZIPs. Não foram enviados WhatsApps.

| Cenário | Resultado dos testes controlados |
|---|---|
| A | Hotelaria CORE por R$ 89,90 ao mês, caixa, recebimentos, estornos e líquido. Sem Gestão automática ou promessa de painel dedicado. |
| B | Pré-check-in digital planejado para ECO e INTEGRA. Alternativa na recepção. Pergunta apenas os usuários. |
| C | Consulta com negociação anterior mostra opções e preços sem regravar a proposta. Pausa humana respeitada. |
| D | 16 acomodações e três usuários levam ao ECO por R$ 179,90 ao mês. Painel dedicado permanece planejado. |
| E | Necessidades empresariais separadas do caixa da Hotelaria. Controles do Gestão indicados como planejados. |

## Evidências e limites

- Estrutura validada. Node 24.24.0 com 180 testes aprovados, incluindo os 173 anteriores. Build de produção Next.js 15.5.31 concluído com 50 páginas. Aviso local do npm sobre http-proxy.
- PostgreSQL 19 local, migração aplicada duas vezes. Chamadas com papel service_role, conferência de privilégios, falha deliberada após a primeira inserção e falha na regra final sem resíduos. Duas conexões concorrentes, uma vaga e apenas uma confirmação. Recusa de CORE, de outra organização e de unidade externa. Testes de versões, exclusão da origem, outra sessão, numeração, modelos, vínculos tarifários e cadastros complementares.
- Chromium em dois contextos isolados, um usuário por sessão. O primeiro salvou um modelo. Após remover a origem de teste, o segundo gerou UH 01, UH 02 e UH 03 em outra unidade. A prévia manteve a contagem em zero. A requisição foi interceptada para executar a lógica da API e a migração no PostgreSQL local.
- As transações, bloqueios e a migração foram executados em PostgreSQL real. As dependências legadas foram representadas por funções de teste. Foram consultadas definições disponíveis das rotinas de acesso e Governança e referências anteriores de tarifas, sem conexão administrativa à produção. Faltam validar as assinaturas, gatilhos, limites e dados legados do Supabase de destino. Os testes de navegador não equivalem a dois dispositivos físicos nem a uma requisição de produção pela Vercel.
- Para repetir as integrações, usar dois bancos PostgreSQL locais descartáveis vazios, um por execução, com PGHOST=127.0.0.1, PGPORT, PGUSER e PGDATABASE definidos, permissão de criar papéis e dependências de teste pg, esbuild, playwright-core e @sparticuz/chromium fora da implantação. Na raiz, executar node tests/postgres/copy.cjs e node tests/postgres/browser.cjs em ambientes isolados. O arquivo schema.fixture cria objetos simulados exclusivamente para os testes. Nunca aplicar no banco do sistema.
