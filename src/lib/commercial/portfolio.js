// Commercial matrix: proposed scope, not a claim of deployed functionality.
const make=(id,name,color,prices,core,eco,integra,limits={})=>({id,name,color,prices,levels:['CORE','ECO','INTEGRA'],features:[core.split('|'),eco.split('|'),integra.split('|')].map(list=>id==='HOTELARIA'?list.filter(Boolean):list),limits});
export const portfolio=[
make('RESERVAS','Reservas','#18554c',[89.9,179.9,329.9],'Agenda online|Disponibilidade|Pré-reservas|Pix direto','Link de cartão|Histórico por canal','Múltiplas unidades',{unidades:[1,1,10],quartos:[15,40,100],usuarios:[3,10,null]}),
make('GESTAO','Gestão','#17334b',[119.9,199.9,349.9],'Contas a pagar e receber|Fluxo de caixa|Receitas e despesas|Cadastro de colaboradores|Documentação funcional|Fornecedores|Contratos|Gestão documental|Inventário patrimonial|Licenças e alvarás|Agenda de obrigações|Relatórios administrativos','Centros de custos|Conciliação financeira|Orçamento|DRE gerencial|Jornada e benefícios|Compras e cotações|Ordens de serviço|Manutenção preventiva|Alertas regulatórios|Metas e indicadores','Projeções financeiras|Rentabilidade por unidade|Governança e auditoria|Gestão de riscos|Planejamento estratégico|Consolidação multiunidade|Painéis executivos'),
// A lista operacional é cumulativa. A capacidade contratual continua por nível.
{
 ...make('HOTELARIA','Hotelaria','#b45309',[89.9,179.9,329.9],
 'Cadastro de hóspedes|Acomodações|Reservas|Mapa de disponibilidade|Mapa de Hospedagem|Check-in e check-out|Dashboard operacional|Status das acomodações|Diárias|Tarifas|Tarifas sazonais|Pacotes promocionais|Regras tarifárias|Prorrogação de hospedagem|Consumos|Serviços adicionais|Conta da hospedagem|Divisão de conta entre hóspedes|Recebimentos e estornos|Caixa da recepção|Histórico de operadores|Conferência financeira|Fluxo do período por forma de pagamento|Controle de limpeza|Distribuição de tarefas|Inspeção de acomodações|Manutenção e bloqueios|Manutenção preventiva recorrente|Planos periódicos por equipamento|Ocorrências|Inventário histórico|Ocupação|Disponibilidade comercial|ADR|RevPAR|TRevPAR|No-show com registro explícito|Recorrência|Relatórios de hospedagem|Relatórios financeiros|Exportações em PDF, Excel e CSV','Duplicação individual de cadastros|Orçamentos de hospedagem|Conversão de orçamento em reserva|Voucher de hospedagem|Painel comercial hoteleiro','Duplicação em lote|Modelos reutilizáveis|Cópia entre unidades|Numeração automática de acomodações|Replicação de estrutura tarifária',{unidades:[1,1,3],quartos:[15,40,100],usuarios:[3,10,null]}),
 positioning:['Controle operacional essencial','Otimização e automação operacional','Inteligência, conectividade e escalabilidade'],
 // Exclusivo para identificar demandas ainda sem oferta funcional.
 planned:{
  "ECO": [
    "Prazo limite de confirmação",
    "Reservas coletivas",
    "Reservas corporativas",
    "Lista de espera",
    "Agentes de viagem",
    "Tarifas corporativas",
    "Comissões",
    "Recuperação de reservas não confirmadas",
    "Pré-check-in digital",
    "Portal do hóspede",
    "Gestão operacional de transfer",
    "Pesquisa de satisfação",
    "Divisão avançada de contas",
    "Agendamento de serviços",
    "Painel dedicado de fluxo de caixa operacional",
    "Gestão avançada de adiantamentos",
    "Cobranças programadas",
    "Previsão de recebimentos",
    "Comparação entre previsto e realizado",
    "Auditoria avançada de caixa",
    "Alertas de inconsistências",
    "Aprovação de movimentações excepcionais",
    "Controle de enxoval",
    "Gestão operacional de lavanderia",
    "Achados e perdidos",
    "Planejamento de escalas operacionais",
    "Aplicativo operacional",
    "Automação ampliada da manutenção preventiva",
    "Planos avançados por equipamento",
    "Controle de garantias",
    "Alertas de vencimento",
    "Gestão avançada de custos",
    "Desempenho comercial",
    "Satisfação",
    "Comparativos avançados",
    "Indicadores por canal",
    "Relatórios comerciais",
    "Agendamento de relatórios"
  ],
  "INTEGRA": [
    "Revenue Management",
    "Channel Manager",
    "Integração com OTAs",
    "Previsão de demanda",
    "Previsão de ocupação",
    "Inteligência tarifária",
    "Tarifas dinâmicas",
    "Simulação de cenários",
    "Gestão de allotments",
    "Gestão comercial de eventos",
    "Contratos corporativos de hospedagem",
    "Faturamento corporativo",
    "Conciliação de recebimentos de OTAs",
    "Gestão consolidada multiunidades",
    "Consolidação financeira e de caixas",
    "Distribuição inteligente de atividades",
    "Dimensionamento de equipes por demanda",
    "Manutenção preditiva",
    "Gestão do ciclo de vida dos equipamentos",
    "Indicadores estratégicos",
    "Relatórios personalizados",
    "Integrações avançadas por API"
  ]
}
},
make('SAUDE','Saúde','#16866d',[129.9,229.9,399.9],'Pacientes|Agenda clínica|Prontuário|Anamnese|Histórico de atendimentos|Procedimentos|Documentos clínicos|Profissionais|Retornos','Protocolos de atendimento|Formulários personalizados|Acompanhamento de tratamentos|Lista de espera|Gestão de salas|Pacotes de procedimentos|Indicadores de absenteísmo','Atendimento multidisciplinar|Integração de especialidades|Indicadores clínicos avançados|Gestão multiunidade',{unidades:[1,1,3],profissionais:[2,5,10]}),
make('RESTAURANTE','Restaurante','#292524',[79.9,159.9,289.9],'Mesas|Comandas|Cardápio digital|Pedidos|PDV|Pagamentos|Divisão de contas|Pedidos da cozinha|Ingredientes|Relatórios de vendas','Pedidos por QR Code|Reservas de mesas|Fichas técnicas|Controle de produção|Desperdício|CMV|Engenharia de cardápio','Autoatendimento integrado|Planejamento de produção|Rentabilidade por prato|Gestão multiunidade'),
make('DELIVERY','Delivery','#c2410c',[89.9,169.9,289.9],'Catálogo digital|Clientes|Pedidos|Status de pedidos|Pagamentos|Entregadores|Taxas de entrega|Regiões atendidas|Relatórios','Cupons|Agendamento de pedidos|Distribuição de entregas|Acompanhamento de entregas|Tempo médio|Desempenho por entregador','Integração multicanal|Otimização de rotas|Central de distribuição|Rentabilidade por região'),
make('EDUCACAO','Educação','#315b96',[149.9,299.9,499.9],'Alunos|Matrículas|Responsáveis|Turmas|Documentação escolar|Declarações|Frequência|Notas|Boletins|Calendário|Comunicados','Históricos escolares|Transferências|Diário de classe|Planejamento pedagógico|Conselho de classe|Portal do responsável|Portal do aluno|Ocorrências','Acervo acadêmico|Acompanhamento de aprendizagem|Indicadores acadêmicos|Gestão multiunidade',{unidades:[1,1,3],alunos:[100,300,800]}),
make('JURIDICO','Jurídico','#18334f',[149.9,299.9,549.9],'Clientes|Processos|Agenda jurídica|Prazos|Documentação processual|Audiências|Atendimentos|Honorários','Diligências|Modelos documentais|Fluxos processuais|Tarefas jurídicas|Distribuição de processos|Produtividade','Monitoramento processual integrado|Carteiras jurídicas|Indicadores processuais'),
make('IMOBILIARIO','Imobiliário','#94713d',[149.9,299.9,549.9],'Imóveis|Proprietários|Locatários|Interessados|Agenda de visitas|Contratos de locação|Vencimentos|Aluguéis|Relatórios','Captação|Vistorias digitais|Reajustes|Garantias|Repasses|Ocupação|Vacância','Carteiras imobiliárias|Portal do proprietário|Portal do locatário|Rentabilidade por carteira|Gestão multiunidade',{unidades:[1,1,3],usuarios:[3,10,30],contratos:[10,100,300]}),
make('VAREJO','Varejo','#1d65b7',[69.9,149.9,299.9],'PDV|Produtos|Clientes|Vendas|Abertura e fechamento de caixa|Trocas e devoluções|Entradas e saídas|Inventário|Estoque mínimo|Fornecedores|Relatórios','Orçamentos|Promoções|Fidelidade|Lotes|Validade|Curva ABC|Ticket médio|Margem por produto|Metas','Vendas multicanal|Transferências entre unidades|Previsão de reposição|Rentabilidade por loja|Consolidação multiunidade',{unidades:[1,1,3],usuarios:[3,10,20],pdvs:[1,3,5]}),
make('PET','Pet','#0d9488',[89.9,189.9,349.9],'Pets e tutores|Agendamento|Serviços|Histórico|Banho e tosa|Retornos|Ocorrências|Relatórios','Pacotes de serviços|Assinaturas|Agenda integrada|Hospedagem pet|Creche pet|Acompanhamento de serviços|Recorrência|Produtividade','Gestão multiunidade|Rentabilidade por serviço',{unidades:[1,1,3],usuarios:[3,10,Infinity],pets:[500,2000,5000]}),
make('PROFISSAO','Profissão','#64748b',[49.9,89.9,149.9],'Clientes|Agenda|Serviços|Histórico|Recebimentos|Orçamentos|Relatórios|Retornos','Agendamento compartilhado|Pacotes de serviços|Lembretes|Produtividade','Gestão de equipe|Distribuição de atendimentos|Indicadores por profissional',{profissionais:[1,2,5]}),
make('ECOMMERCE','E-commerce','#7c3aed',[99.9,199.9,349.9],'Vitrine virtual|Catálogo|Categorias|Carrinho|Clientes|Pedidos|Pagamentos|Estoque|Relatórios','Cupons|Variações|Recuperação de carrinho|Fretes|Rastreamento|Campanhas|Conversão','Marketplaces|Operação multiloja|Sincronização de estoque|Comportamento de compra|Rentabilidade por canal'),
make('IA','Inteligência & IA','#4338ca',[99.9,199.9,349.9],'Assistente empresarial|Geração de textos|Resumos|Modelos de comunicação|Automações essenciais|Consultas assistidas','Assistentes especializados|Análise documental|Bases de conhecimento|Fluxos personalizados|Integração entre módulos|Relatórios inteligentes|Indicadores','Múltiplos assistentes|Automações condicionais|Orquestração|Análise preditiva|Recomendações estratégicas|Inteligência multiunidade'),
{...make('WEBSITE','Website','#0369a1',[79.9,199.9],'Identidade visual|Design responsivo|Apresentação institucional|Produtos e serviços|WhatsApp|Formulário de contato|Localização|SEO básico','Painel de conteúdo|Blog|Catálogo dinâmico|Landing pages|Captação de leads|Indicadores|Integrações',''),levels:['Básico','Profissional']},
{...make('CHATBOT','Chatbot','#15803d',[49.9,99.9],'Integração oficial com WhatsApp Business|Mensagem de boas-vindas personalizada|Respostas automáticas|Respostas às perguntas frequentes|Configuração do assistente|Pausa da automação para atendimento humano|Controle de créditos|Histórico operacional|Recarga de créditos adicionais','IA generativa|Interpretação contextual avançada|Base de conhecimento|Recomendação inteligente',''),levels:['Básico','Standard'],limits:{mensagens:[1000,2000]}}
];
export const codeFor=(p,i)=>p.id==='CHATBOT'?['CHATBOT_BASIC','CHATBOT_AI'][i]:p.id+'_'+(p.id==='WEBSITE'?['BASIC','PRO'][i]:p.levels[i]);
export const offers=portfolio.flatMap(p=>p.levels.map((level,i)=>({code:codeFor(p,i),family:p.id,name:`PLENIUM ${p.name} ${level}`,level,price:p.prices[i],index:i,standalone:true}))).concat([{code:'WEBSITE_INTEGRADO',family:'WEBSITE',name:'PLENIUM Website Integrado',level:'Integrado',price:49.9,index:null,standalone:false,requires:'GESTAO'}],['DELIVERY','ECOMMERCE','IA'].flatMap((id,j)=>['CORE','ECO','INTEGRA'].map((level,i)=>({code:id+'_AGREGADO_'+level,family:id,name:`PLENIUM ${portfolio.find(p=>p.id===id).name} ${level} Agregado`,level,index:i,price:[[49.9,99.9,149.9],[49.9,99.9,179.9],[49.9,99.9,179.9]][j][i],standalone:false,requires:['RESTAURANTE','VAREJO','GESTAO'][j]}))));
export const money=n=>Number(n).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
export const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
export function recommend(p,quantities,needs){return p.levels.findIndex((_,i)=>Object.entries(p.limits).every(([k,limits])=>{const v=Number(quantities[k]);return Number.isInteger(v)&&v>=1&&limits[i]!=null&&v<=limits[i]})&&needs.every(n=>p.features.slice(0,i+1).flat().includes(n)));}
export function liveOffers(rows){return offers.flatMap(o=>{const matches=rows.filter(r=>r.code===o.code&&r.active===true&&r.standalone===o.standalone&&Number(r.monthly_price)>0);return matches.length===1?[{...o,price:Number(matches[0].monthly_price)}]:[]});}
export function eligible(o,selected){if(o.code==='WEBSITE_INTEGRADO')return false;return !o.requires||selected.some(x=>x.family===o.requires&&x.standalone);}
export function proposalText(segment,selected,profile=''){return `Olá! Vim pelo site PLENIUM. PROPOSTA PLENIUM\nSegmento: ${segment}\n${profile?profile+'\n':''}Produtos: ${selected.map(o=>o.code).join(', ')}\n${selected.map(o=>`${o.name}: ${money(o.price)}/mês`).join('\n')}\nTotal estimado: ${money(selected.reduce((s,o)=>s+o.price,0))}/mês\nGostaria de consultar ofertas e condições comerciais especiais.`;}

// Uma demanda futura não pode resultar em indicação de plano como se já a atendesse.
export function requestedFeatures(p,query){
 const q=norm(query);
 const available=p.features.flat().filter(f=>q.includes(norm(f)));
 if(p.id==='HOTELARIA'&&/\b(duplicar|duplicacao|copiar|copia)\b/.test(q)){
  if(/\bdiarias?\b/.test(q)&&!/estrutura tarifaria/.test(q))return [...available,'Duplicação de diárias indisponível'];
  available.push(/\b(lote|entre unidades|modelos)\b/.test(q)?p.features[2][0]:p.features[1][0]);
 }
 if(p.id==='HOTELARIA'){
  if(/\borcamentos? (de hospedagem|hoteleiros?)\b/.test(q))available.push('Orçamentos de hospedagem');
  if(/\bvouchers?\b/.test(q))available.push('Voucher de hospedagem');
  if(/conver(sao|ter).*orcamento/.test(q))available.push('Conversão de orçamento em reserva');
 }
 if(!p.planned)return available;
 const pending=[...Object.values(p.planned).flat(),'Reservas de grupos','Central de reservas multiunidade','Gestão de canais de venda','Comparativo entre unidades','Ticket médio'];
 return [...new Set([...available,...pending.filter(f=>q.includes(norm(f)))])];
}
export function hotelScopeNote(p,index){
 if(p.id!=='HOTELARIA')return '';
 return p.positioning[index]+(index===0?'. Indicadores sujeitos à cobertura dos registros.':'. Inclui o CORE, duplicação individual, orçamentos, conversão em reserva e vouchers.'+(index===2?' Inclui lote, modelos compartilhados, numeração automática e replicação tarifária entre unidades.':'')+' Outros recursos em planejamento, ainda indisponíveis.');
}

// Distingue a consulta operacional de um pedido pelo produto empresarial.
export function managementQuery(p,q){
 return p.id==='HOTELARIA'?q.replace(/\bfluxo de caixa (operacional|da recepcao|da hospedagem)\b/g,' '):q;
}
