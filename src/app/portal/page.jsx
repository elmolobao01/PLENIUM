"use client";
import "../reservas/online.css";
import Notifications1153 from "./chatbot-notifications";

const Sales=dynamic(()=>import("./hotel-sales.jsx"),{loading:HotelLoading});
function HotelLoading(){return <section role="status" className="client-panel">Carregando Hotelaria…</section>}
const CatalogWorkspace=dynamic(()=>import('./hotel-work-catalog').then(m=>m.CatalogWorkspace),{loading:HotelLoading});
const HotelWork=dynamic(()=>import('./hotel-work'),{loading:HotelLoading});
import { useEffect, useLayoutEffect, useState, useRef } from "react";
import dynamic from "next/dynamic";
import {usePortalSession} from "./single-tab";
const UsersManagement = dynamic(() => import("./users-management"), { loading: () => <section className="client-panel">Carregando…</section> });
const OrganizationSettings = dynamic(() => import("./organization-settings"), { loading: () => <section className="client-panel">Carregando…</section> });
import { ChatDock, themes, usePreferences } from "./operational-workspace";
import "./operational.css";
import {useChatbotQueue} from "../components/use-chatbot-queue";
import ChatbotWallet from "../components/chatbot-wallet";
import PortalConversationCenter from "../components/chatbot-conversation-center";
import Business from './hotel-business.jsx';
import ChatbotSettings from "./chatbot-settings";
const Financeiro = dynamic(() => import("./financeiro"), { loading: () => <section className="client-panel">Carregando…</section> });
const Hotelaria=dynamic(()=>import('./hotelaria'),{loading:HotelLoading});
const HotelCatalog=dynamic(()=>import('./hotel-catalog'),{loading:HotelLoading});
const RoomFeatureCatalog=dynamic(()=>import('./hotel-room-features'),{loading:HotelLoading});
const accommodationTabs = ["Acomodações","Tipos de acomodações","Tipos de ocupação","Categorias de acomodações","Itens do quarto","Pavimentos"];
function AccommodationWorkspace({onSaved,readCache}) {
 const [tab,setTab]=useState(accommodationTabs[0]);
 return <div className="hotel-accommodation-workspace"><nav className="hotel-inner-tabs" aria-label="Cadastros de acomodações">{accommodationTabs.map(t=><button type="button" key={t} aria-pressed={tab===t} onClick={()=>{setTab(t);window.scrollTo(0,0);}}>{t}</button>)}</nav>{tab===accommodationTabs[0]?<Hotelaria kind="rooms" onSaved={onSaved} readCache={readCache}/>:tab==="Itens do quarto"?<RoomFeatureCatalog onSaved={onSaved} readCache={readCache}/>:<HotelCatalog mode={tab} onSaved={onSaved} readCache={readCache}/>}</div>;
}
function GuestWorkspace({onSaved,readCache}) { return <Hotelaria kind="guests" onSaved={onSaved} readCache={readCache}/>; }
const HotelRates=dynamic(()=>import('./hotel-rates'),{loading:HotelLoading});
const HotelMap=dynamic(()=>import('./hotel-map'),{loading:HotelLoading});
import {reportGroups} from "./hotel-report-presentation.mjs";
const HotelReports=dynamic(()=>import('./hotel-reports'),{loading:HotelLoading});
const HotelIndicators=dynamic(()=>import('./hotel-indicators'),{loading:HotelLoading});
const HotelDashboard=dynamic(()=>import('./hotel-dashboard'),{loading:HotelLoading});
const HotelOnline=dynamic(()=>import('./hotel-online'),{loading:HotelLoading});
const HotelPolicy=dynamic(()=>import('./hotel-policy'),{loading:HotelLoading});
const HotelIncidents=dynamic(()=>import('./hotel-incidents'),{loading:HotelLoading});
const HotelFinancialReview=dynamic(()=>import('./hotel-financial-review'),{loading:HotelLoading});
const HotelCash=dynamic(()=>import('./hotel-finance').then(m=>m.HotelCash),{loading:HotelLoading});
import {createHotelReadCache} from "./hotel-read-cache.mjs";
const OperationalProducts = dynamic(() => import("./operational-products"), { loading: () => <section className="client-panel">Carregando…</section> });

const isIndicator = f => /indicador|ocupação|rentabilidade|revpar|ticket médio/i.test(f);
const isReport = f => /relatório/i.test(f);
const guideOptions = {
  "Dashboard": [], "Meus Produtos": ["Produtos contratados"],
  "Usuários": ["Gerenciar usuários"], "Configurações": ["Organização e unidades", "Preferências e notificações"],
  "Meu Chatbot": ["Conversas","Fila de atendimento"], "Central do Cliente": ["Minha assinatura", "Meus Produtos", "Meu Financeiro", "Suporte"],
  "Meu Financeiro": ["Cobranças e histórico"]
};

const money = (value) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value || 0);

function CentralCliente({ central }) {
  if (!central) return <section className="client-panel">Dados contratuais indisponíveis ou em carregamento.</section>;
  return <>
    <section className="client-hero"><div><span className="hero-badge">CENTRAL DO CLIENTE</span><h2>Seu ecossistema PLENIUM</h2><p>Consulte sua contratação atual, benefícios, limites e amplie sua estrutura com novos produtos, módulos e Facilities.</p></div><div className="client-hero-mark"><img src="/branding/plenium-symbol.png" alt="" /></div></section>
    <section className="client-metrics">
      <article><span>Plano vigente</span><strong>{central.produtos.length} produto(s)</strong><small>{central.modalidade}</small></article>
      <article><span>Mensalidade atual</span><strong>{money(central.valorMensal)}</strong><small>Condição contratual vigente</small></article>
      <article><span>Benefício atual</span><strong>{central.economiaMensal == null ? "—" : money(central.economiaMensal)}</strong><small>Economia mensal estimada</small></article>
      <article><span>Renovação</span><strong>{central.renovacaoEm ? new Date(`${central.renovacaoEm}T12:00:00`).toLocaleDateString("pt-BR") : "—"}</strong><small>Status: {central.status}</small></article>
    </section>
    <section className="client-content-grid">
      <article className="client-panel"><div className="panel-heading"><div><span className="eyebrow">CONTRATAÇÃO</span><h3>Produtos ativos</h3></div><span className="tag">VIGENTE</span></div><div className="activity-list">{central.produtos.map((produto) => <div key={produto.id}><span className="activity-index">✓</span><div><strong>{produto.nome}</strong><small>Produto contratado e disponível para sua organização</small></div><span className="activity-status">Ativo</span></div>)}</div></article>
      <article className="client-panel"><div className="panel-heading"><div><span className="eyebrow">BENEFÍCIO ECOSSISTEMA</span><h3>Amplie seu PLENIUM</h3></div></div><p>Produtos contratados em conjunto podem receber condições diferenciadas. O prazo contratual também pode gerar desconto progressivo.</p><a className="primary-button" style={{display:"inline-flex",textDecoration:"none",marginTop:12}} href="/contratar?origem=cliente">Ver produtos e condições</a></article>
    </section>
    <section className="client-content-grid" style={{marginTop:16}}>
      <article className="client-panel"><div className="panel-heading"><div><span className="eyebrow">MÓDULOS</span><h3>Escopo comercial dos planos</h3></div></div><ul className="licensed-list">{central.modulos.map(item => <li key={item.family}><div><strong>{item.name} · {item.plan}</strong><small>Recursos previstos no catálogo; disponibilidade operacional depende da implantação.</small><p>{item.features.join(" · ")}</p></div></li>)}{!central.modulos.length&&<li>Nenhum produto setorial identificado.</li>}</ul></article>
      <article className="client-panel"><div className="panel-heading"><div><span className="eyebrow">FACILITIES</span><h3>Facilidades ativas</h3></div></div><ul className="licensed-list">{central.facilities.map((item) => <li key={item.id}><span>✓</span>{item.nome}</li>)}</ul><a className="ghost-button" style={{display:"inline-flex",textDecoration:"none",marginTop:12}} href="/contratar?origem=cliente">Adicionar Facility</a></article>
    </section>
    <section className="client-panel" style={{marginTop:16}}><h3>Capacidade de referência por plano</h3><p>Valores do catálogo comercial atual, não limites contratuais personalizados nem cotas aplicadas pelo sistema.</p>{central.modulos.map(item=><article key={item.family}><h4>{item.name} · {item.plan}</h4>{Object.keys(item.limits).length?<div className="client-metrics">{Object.entries(item.limits).map(([key,value])=><article key={key}><span>{({usuarios:'Usuários',unidades:'Unidades',quartos:'Quartos',profissionais:'Profissionais',alunos:'Alunos',contratos:'Contratos',pdvs:'PDVs',pets:'Pets'})[key]||key}</span><strong>{value??'Não informado'}</strong></article>)}</div>:<p>Capacidade não definida no catálogo.</p>}</article>)}<p>Armazenamento: não informado no catálogo.</p></section>
  </>;
}

import TeamWorkspace,{useChatbotTeams} from "../components/chatbot-team-workspace";
function ChatbotAdministration(){
  const tools=useChatbotTeams("/api/portal/chatbot/inbox",undefined,false);
  const [tab,choose]=useState("Minha equipe");
  if(tools.error)return <p role="alert">{tools.error}</p>;
  if(!tools.directory.role)return <p role="status">Carregando equipe…</p>;
  if(tools.directory.role!=="admin")return <p>Gestão da equipe indisponível para este perfil.</p>;
  return <section className="client-panel">
    <nav className="plenium-tabs plenium-subtabs" aria-label="Gestão do atendimento">
      {["Minha equipe","Direcionamento","Configurações"].map(name=><button key={name} type="button" aria-pressed={tab===name} onClick={()=>choose(name)}>{name==="Configurações"?"Regras e auditoria":name}</button>)}
    </nav>
    <TeamWorkspace key={tab} tab={tab} tools={tools}/>
  </section>
}
function ChatbotPreferences({canManageSubscription,onFinance,company,segment}) {
  const [plan,setPlan]=useState(false);
  const [registration,openRegistration]=useState(false);
  const [connectionVersion,refreshConnection]=useState(0);
  function closeRegistration(){
    openRegistration(false);
    refreshConnection(n=>n+1);
  }
  const showPlan=canManageSubscription && plan===true;
  return <>
    <nav className="plenium-tabs plenium-subtabs" aria-label="Opções do chatbot">
      <button type="button" aria-pressed={plan===false} onClick={()=>setPlan(false)}>Personalização</button>
      <button type="button" aria-haspopup="dialog" aria-expanded={registration} onClick={()=>openRegistration(true)}>Configurar WhatsApp</button>
      <button type="button" aria-pressed={plan==="notifications"} onClick={()=>setPlan("notifications")}>Notificações automáticas</button>
      <button type="button" aria-pressed={plan==="team"} onClick={()=>setPlan("team")}>Equipe e direcionamento</button>
      {canManageSubscription&&<button type="button" aria-pressed={showPlan} onClick={()=>setPlan(true)}>Plano e consumo</button>}
    </nav>
    {plan==="notifications"?<Notifications1153 segment={segment}/>:plan==="team"?<ChatbotAdministration/>:showPlan ? <ChatbotWallet onFinance={onFinance} connectionVersion={connectionVersion} onSettings={()=>openRegistration(true)}/> : <ChatbotSettings canEdit company={company} segment={segment} connectionVersion={connectionVersion}/>}
    {registration&&<ChatbotSettings canEdit company={company} onCloseWhatsApp={closeRegistration}/>}
  </>;
}

export default function PortalPage() {
  const initialSession=usePortalSession();
  const hotelCache=useRef(new Map());
  const readCache=useRef(null);
  if(!readCache.current)readCache.current=createHotelReadCache();
  const [central, setCentral] = useState(null);
  const [profile, setProfile] = useState(null);
  const [organization, setOrganization] = useState({ nomeFantasia: "Carregando organização" });
  const [units, setUnits] = useState([]);
  const [pendingOffer,rememberOffer]=useState(null);
  const [hotelUnit,setHotelUnit]=useState("");
  const [activeModule, setActiveModule] = useState("Dashboard");
  const [activeOption,setActiveOption]=useState(null);
  const [identity,setIdentity]=useState(null),[licenses,setLicenses]=useState(null),[licenseError,setLicenseError]=useState(false),[chatPlan,setChatPlan]=useState(null),[chatOpen,setChatOpen]=useState(false),[family,setFamily]=useState(null),[full,setFull]=useState(false),[alert,setAlert]=useState('');
  const [preferences,update]=usePreferences(identity);
  const canManageSubscription = profile === "CLIENT_ADMIN";
  const canEdit = ["CLIENT_ADMIN","MANAGER"].includes(profile);
  const products=licenses||[];
  const hasOnline=products.some(p=>p.family==='RESERVAS');
 const [notice,setNotice]=useState(null),[revision,refreshQueue]=useState(0),[reloadList,setReloadList]=useState(0);
 const alertsEnabled=!!(hasOnline&&canEdit&&identity);
 useEffect(()=>{
   if(!alertsEnabled)return;
   const controller=new AbortController();
   let running=false;
   async function check(){
     if(document.hidden||running)return;
     running=true;
     try{
       const res=await fetch('/api/portal/hotelaria?kind=online&alerts=1',{cache:'no-store',signal:controller.signal});
       if(!res.ok)throw Error();
       const {counts}=await res.json();
       if(!controller.signal.aborted)setNotice({identity,counts});
     }catch{if(!controller.signal.aborted)setNotice({identity,error:true})}
     finally{running=false}
   }
   check();
   const timer=setInterval(check,30000);
   document.addEventListener('visibilitychange',check);
   return ()=>{controller.abort();clearInterval(timer);document.removeEventListener('visibilitychange',check)};
 },[alertsEnabled,identity,revision]);
 const pendingUnits=alertsEnabled&&notice?.identity===identity?notice.counts||[]:[];
 const actionCount=pendingUnits.reduce((n,a)=>n+a.payment+a.link+a.review,0);
 const sectors=products.filter(p=>p.family!=="GESTAO"&&!(p.family==='RESERVAS'&&products.some(x=>x.family==='HOTELARIA')));
  const management=products.find(p=>p.family==="GESTAO");
  const environments=sectors.length?sectors:management?[management]:[];
  const current=environments.find(p=>p.family===family)||environments[0];
  useEffect(()=>{readCache.current.clear();hotelCache.current.clear();},[identity,profile]);
  const solo=current?.family==='RESERVAS',hotel=solo||current?.family==='HOTELARIA';
  const [brand,setBrand]=useState(null);
  const brandUnit=hotelUnit||units.find(u=>u.principal)?.id||units[0]?.id;
  useEffect(()=>{
    setBrand(null);
    if(!hotel||!brandUnit)return;
    const c=new AbortController();
    fetch('/api/portal/hotelaria?kind=business&header=1&unit='+encodeURIComponent(brandUnit),{cache:'no-store',signal:c.signal})
     .then(r=>r.ok?r.json():null).then(v=>{if(!c.signal.aborted)setBrand(v?{...v,scope:brandUnit}:null)}).catch(()=>{});
    return()=>c.abort();
  },[hotel,brandUnit,organization]);
  const display=hotel&&brand?.scope===brandUnit?brand:null;
  const unitLabel=units.find(u=>u.id===brandUnit)?.nome;
  const titleName=display?.name?.trim()||(hotel&&unitLabel)||organization?.nomeFantasia;
  const commercial=hotel&&!solo&&['ECO','INTEGRA'].includes(current.plan)&&['CLIENT_ADMIN','MANAGER','SUPERVISOR','OPERATOR'].includes(profile);
  const canUseChatbot = ["CLIENT_ADMIN","MANAGER","SUPERVISOR","OPERATOR"].includes(profile);
  const modules=["Dashboard",...(current?["Operação",...(!solo&&(!hotel||canEdit)?["Indicadores","Relatórios"]:[])]:[]),...(management&&current?.family!=="GESTAO"?["Gestão"]:[]),...(canUseChatbot&&["CHATBOT_BASIC","CHATBOT_AI"].includes(chatPlan)?["Meu Chatbot"]:[]),...(hotel&&canEdit?["Cadastros"]:[]),"Configurações",...(canManageSubscription?["Central do Cliente"]:[])];
  const selected=modules.includes(activeModule)?activeModule:"Dashboard";
  const guideLabel = item => item === "Operação" && hotel ? solo?"Reservas":"Hospedagem" : item;
  const featureProduct=selected==='Gestão'?management:current;
  const licensedChat=["CHATBOT_BASIC","CHATBOT_AI"].includes(chatPlan);
  const options=solo&&selected==='Operação'?['Mapa de disponibilidade',...(canEdit?['Pré-reservas']:[])]:solo&&selected==='Cadastros'?['Hóspedes','Acomodações','Tarifas','Produtos e serviços']:hotel&&selected==='Relatórios'?reportGroups:selected==="Meu Chatbot"?guideOptions[selected]:hotel&&canEdit&&selected==='Gestão'&&management?["Receitas da Hotelaria",...(management.features||[])]:selected==='Configurações'?[...(canEdit?["Dados do negócio",...(!hotel||current.plan==="INTEGRA"?["Unidades"]:[]),"Usuários e permissões",...(licensedChat&&canUseChatbot?["Chatbot"]:[]),...(commercial?["Comercial"]:[]),...(hotel?["Política de Hospedagem",...(hasOnline?["Reservas Online"]:[]),...(solo?[]:["Tipos de limpeza","Tipos de manutenção"])]:[])]:[]),"Preferências e notificações"]:hotel&&selected==='Cadastros'?["Hóspedes","Acomodações","Tarifas","Produtos e serviços",...(canEdit?["Limpeza e Governança","Manutenção"]:[])]:hotel&&selected==='Operação'?["Mapa de Hospedagem","Mapa de disponibilidade",...(hasOnline&&canEdit?["Pré-reservas"]:[]),"Recepção",...(commercial?["Comercial"]:[]),"Fechamento financeiro","Caixa","Limpeza e Governança","Manutenção","Ocorrências"]:guideOptions[selected]||[...new Set((featureProduct?.features||[]).filter(f=>selected==='Indicadores'?isIndicator(f):selected==='Relatórios'?isReport(f):selected==='Gestão'?true:!isReport(f)&&!isIndicator(f)))];
  const option=options.includes(activeOption)?activeOption:options[0];
  function invalidateHotel(kind){hotelCache.current.clear();readCache.current.invalidate(kind==='catalog'?['catalog','rooms','guests','rates']:[kind]);}
  const [reentry,restartView]=useState(0);
  function chooseGuide(item){if(hotel&&selected===item)restartView(n=>n+1);if(selected==="Configurações"){hotelCache.current.clear();readCache.current.clear();}setActiveModule(item);setActiveOption(null);}
  useLayoutEffect(()=>{
   if(!hotel)return;
   const previous=history.scrollRestoration;
   history.scrollRestoration='manual';
   return()=>{history.scrollRestoration=previous};
  },[hotel]);
  useLayoutEffect(()=>{
   const reset=()=>{
    if(hotel)document.querySelector(".client-workspace h1")?.focus({preventScroll:true});
    window.scrollTo(0,0);
    const workspace=document.querySelector('.plenium-work-area > .client-workspace');
    for(let el=workspace;el&&el!==document.body;el=el.parentElement)el.scrollTop=0;
    if(document.scrollingElement)document.scrollingElement.scrollTop=0;
    const nav=document.querySelector('.plenium-sidebar nav [aria-current="page"]');
    if(nav){const side=nav.closest('aside'),a=nav.getBoundingClientRect(),b=side.getBoundingClientRect();
     if(hotel&&nav.parentElement.scrollWidth>nav.parentElement.clientWidth)
       nav.parentElement.scrollLeft+=a.left-b.left-14;
     if(a.top<b.top||a.bottom>b.bottom)side.scrollTop+=a.top-b.top-60;}
   };
   if(hotel){reset();return}
   const frame=requestAnimationFrame(reset);
   return()=>cancelAnimationFrame(frame);
  },[selected,option,hotel,reentry]);

  const queue=useChatbotQueue("/api/portal/chatbot/inbox",licensedChat&&canUseChatbot);
  useEffect(()=>{const change=()=>setFull(Boolean(document.fullscreenElement));document.addEventListener('fullscreenchange',change);return()=>document.removeEventListener('fullscreenchange',change);},[]);
  useLayoutEffect(()=>{
    const header=document.querySelector('.plenium-fixed-navigation');
    const shell=header?.closest('.plenium-operational');
    if(!shell)return;
    const measure=()=>{
      const height=Math.ceil(header.getBoundingClientRect().height);
      shell.style.setProperty('--plenium-nav-height',height+'px');
      if(hotel)shell.dataset.compactNav=String(height>window.innerHeight*.4);
    };
    measure();
    const observer=new ResizeObserver(measure);
    observer.observe(header);
    window.addEventListener('resize',measure);
    return()=>{observer.disconnect();window.removeEventListener('resize',measure);delete shell.dataset.compactNav};
  },[profile,hotel,full]);
  async function toggleFull(){try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{setAlert('Tela cheia indisponível neste navegador.');}}
  useEffect(()=>{if(!identity)return;let alive=true,busy=false,lastAttempt=0;async function refresh(){if(busy||document.hidden||Date.now()-lastAttempt<300000)return;busy=true;lastAttempt=Date.now();try{const r=await fetch('/api/portal/products',{cache:'no-store'});const d=await r.json();if(!r.ok||!Array.isArray(d.products))throw Error();if(alive){setLicenses(d.products);setChatPlan(d.chatPlan||null);setLicenseError(false);}}catch{if(alive){setLicenses(null);setChatPlan(null);setLicenseError(true);}}finally{busy=false;}}refresh();const timer=setInterval(refresh,300000);document.addEventListener('visibilitychange',refresh);return()=>{alive=false;clearInterval(timer);document.removeEventListener('visibilitychange',refresh);};},[identity]);

  useEffect(() => {
    let active = true;
    const session=initialSession;
    if(session?.user?.id){
        setProfile(session.profile);
        setIdentity(`plenium:workspace:${session.organizationId}:${session.user.id}`);
        
        if (session.organizationId) {
          fetch("/api/portal/context", { cache: "no-store" })
            .then((r) => r.ok ? r.json() : null)
            .then((ctx) => {
              if (!active || !ctx?.organization) return;
              setOrganization({ id: ctx.organization.id, nomeFantasia: ctx.organization.settings?.hotel_name||ctx.organization.trade_name||ctx.organization.name, razaoSocial: ctx.organization.legal_name || ctx.organization.name, segmento: ctx.organization.segment, logoUrl: ctx.organization.logo_url || null, contatos: { email: ctx.organization.email, telefone: ctx.organization.phone }, configuracoes: ctx.organization.settings || {} });
              if (ctx.units) setUnits(ctx.units.map((u) => ({ id: u.id, nome: u.name, principal: u.is_main })));
            })
            .catch(() => {});
        }
        // O responsável contratual entra diretamente na Central; os demais
        // perfis entram na operação autorizada, sem escolha manual.
        setActiveModule("Dashboard");
    }
    return () => { active = false; };
  }, [initialSession]);

  useEffect(()=>{if(selected!=="Central do Cliente"||!canManageSubscription||option!=="Minha assinatura")return;let live=true;fetch("/api/portal/subscription",{cache:"no-store"}).then(r=>r.ok?r.json():null).then(d=>{if(live)setCentral(d)}).catch(()=>{});return()=>{live=false};},[selected,option,canManageSubscription]);
  async function logout() { const r=await fetch("/api/auth/logout?scope=portal", { method: "POST" }); if(r.ok){readCache.current.clear();hotelCache.current.clear();window.location.href = "/login";} else alert("Não foi possível encerrar a sessão. Tente novamente."); }
  if(!profile)return <main className="client-panel">Verificando ambiente autenticado…</main>;
  const hotelMapPage=hotel&&selected==='Operação'&&['Mapa de Hospedagem','Mapa de disponibilidade','Recepção'].includes(option);
  const hotelWarmPage=hotel&&selected==='Operação'&&!hotelMapPage;
  const pageAccent=themes[current?.family]||'#475569';
  const dock=licensedChat&&canUseChatbot&&<ChatDock key={`chat-dock:${identity}`} accent={pageAccent} preferences={preferences} update={update} open={chatOpen} setOpen={setChatOpen} onAlert={()=>setAlert('Nova mensagem recebida no WhatsApp.')}/> ;
  return <main className="client-shell plenium-operational" data-hotel={hotel||undefined} style={{'--accent':pageAccent,'--accent-strong':pageAccent,'--soft':'#f1f5f9','--surface':'#ffffff'}}>
  <div className="plenium-fixed-navigation"><header className="plenium-header"><div className="client-brand"><img src={display?.logo||organization.logoUrl||"/branding/plenium-symbol.png"} alt="PLENIUM"/><div><strong>{titleName}</strong><span>{unitLabel&&unitLabel!==titleName?unitLabel+' · ':''}{initialSession?.user?.displayName||profile}</span></div></div><div className="plenium-actions">{hotel&&dock}<button className="ghost-button" onClick={toggleFull}>{full?'Sair da tela cheia':'Tela cheia'}</button><button className="ghost-button" onClick={logout}>Sair</button></div></header>
  <nav className="plenium-tabs" aria-label="Ambientes contratados">{environments.map(p=><button key={p.family} aria-pressed={current?.family===p.family} onClick={()=>{setFamily(p.family);chooseGuide('Dashboard');}}>PLENIUM {p.name} · {p.plan}</button>)}{!environments.length&&<span>{licenseError?'Licenciamento indisponível':licenses?'Nenhum ambiente operacional contratado':'Verificando licenças…'}</span>}</nav>
  <nav className="plenium-tabs plenium-subtabs" aria-label="Áreas disponíveis">{modules.map(item=><button key={item} aria-pressed={selected===item} onClick={()=>{chooseGuide(item);if(item==="Meu Chatbot"&&queue?.waiting>0)setActiveOption("Fila de atendimento");}}>{guideLabel(item)}
   {hotel&&item==="Operação"&&actionCount>0&&<span className="plenium-queue-count" aria-label={actionCount+' pré-reservas aguardando ação'}>{actionCount}</span>}
   {item==="Meu Chatbot"&&queue?.waiting>0&&<span className="plenium-queue-count" aria-label={`${queue.waiting} aguardando atendente`}>{queue.waiting}</span>}</button>)}</nav>
  </div><div className={`plenium-work-area${hotelMapPage?' hotel-map-standard':hotelWarmPage?' hotel-warm':''}${(selected==='Dashboard'||hotel&&selected==='Indicadores')?' dashboard-only':preferences.sidebarCollapsed?' is-collapsed':''}`}>
  {selected!=='Dashboard'&&!(hotel&&selected==='Indicadores')&&<aside className="plenium-sidebar"><button className="ghost-button plenium-sidebar-toggle" aria-expanded={!preferences.sidebarCollapsed} aria-label={preferences.sidebarCollapsed?'Expandir menu lateral':'Recolher menu lateral'} onClick={()=>update({sidebarCollapsed:!preferences.sidebarCollapsed})}>{preferences.sidebarCollapsed?'☰':'‹ Recolher menu'}</button>
  {!preferences.sidebarCollapsed&&<nav aria-label={`Opções de ${guideLabel(selected)}`}><h2>{guideLabel(selected)}</h2>{options.map(item=><button key={item} aria-current={option===item?'page':undefined} onClick={()=>{if(hotel&&option===item)restartView(n=>n+1);setActiveOption(item)}}>{item}{item==="Pré-reservas"&&actionCount>0&&<span className="plenium-queue-count">{actionCount}</span>}{item==="Fila de atendimento"&&queue?.waiting>0&&<span className="plenium-queue-count">{queue.waiting}</span>}</button>)}{!options.length&&<p>Nenhuma opção prevista.</p>}</nav>}</aside>}
  <section className={`client-workspace${selected==="Meu Chatbot"?" plenium-inbox-workspace":""}`}><header className="client-topbar"><div><span className="eyebrow">AMBIENTE PLENIUM</span><h1 tabIndex={hotel?-1:undefined}>{hotel&&selected==='Indicadores'?'Indicadores Gerenciais':option||guideLabel(selected)}</h1><p>{current?`PLENIUM ${current.name} · ${current.plan}`:organization.nomeFantasia}</p></div></header>
  {alert&&<div role="status" className="client-panel">{alert} <button className="ghost-button" onClick={()=>setAlert('')}>Dispensar</button></div>}
  {hotel&&alertsEnabled&&notice?.identity===identity&&notice.error&&<small role="status">Não foi possível atualizar os alertas de pré-reservas.</small>}
  {hotel&&pendingUnits.map(a=>{
    const total=a.payment+a.link+a.review;
    return <div role="status" key={a.unit} style={{display:'flex',alignItems:'center',flexWrap:'wrap',gap:10,padding:'10px 14px',marginBottom:10,borderRadius:10,borderLeft:'5px solid '+(total?'#b54708':'#64748b'),background:total?'#fff4dc':'#eef2f6',color:'#342514'}}>
    <strong>{total?total===1?'1 pré-reserva aguardando ação':total+' pré-reservas aguardando ação':'Pré-reservas online'}</strong>
    {units.find(u=>u.id===a.unit)?.nome}
    <span>{[a.payment&&'Conferir pagamento ('+a.payment+')',a.link&&'Enviar link ('+a.link+')',a.review&&'Analisar ('+a.review+')',a.waiting&&'Aguardando hóspede ('+a.waiting+')'].filter(Boolean).join(' · ')}</span>
    <button type="button" className="ghost-button" onClick={()=>{setHotelUnit(a.unit);chooseGuide('Operação');setActiveOption('Pré-reservas');setReloadList(n=>n+1);refreshQueue(n=>n+1)}}>Ver pré-reservas</button></div>
  })}
  {commercial&&selected==='Configurações'&&pendingOffer?.org===organization.id&&<button className="ghost-button" onClick={()=>{setHotelUnit(pendingOffer.unit);chooseGuide('Operação');setActiveOption('Comercial')}}>Voltar ao rascunho</button>}
  {hotel&&hasOnline&&canEdit&&(selected==='Configurações'&&option==='Reservas Online'||selected==='Operação'&&option==='Pré-reservas')?
   <HotelOnline allowNotices={licensedChat&&canUseChatbot&&canEdit} queue={selected==='Operação'} key={selected+hotelUnit+reloadList} unit={hotelUnit} onUnitChange={setHotelUnit} onSaved={()=>{invalidateHotel('rates');refreshQueue(n=>n+1)}}/>:
   hotel&&canEdit&&selected==='Configurações'&&option==='Política de Hospedagem'?
   <HotelPolicy unit={hotelUnit} onUnitChange={setHotelUnit} onSaved={()=>invalidateHotel('rates')}/>:
   hotel&&selected==='Operação'&&option==='Fechamento financeiro'?
   <HotelFinancialReview key={hotelUnit} unit={hotelUnit} onUnitChange={setHotelUnit}/>:
   hotel&&selected==='Cadastros'&&['Limpeza e Governança','Manutenção'].includes(option)?
   <CatalogWorkspace key={option} area={option==='Manutenção'?'maintenance':'cleaning'} unit={hotelUnit} onUnitChange={setHotelUnit}>
    {(catalogItems,revision)=><HotelWork key={revision} area={option==='Manutenção'?'maintenance':'cleaning'} settings
     catalogItems={catalogItems} unit={hotelUnit} onUnitChange={setHotelUnit}/>}
   </CatalogWorkspace>:

   hotel&&((selected==='Operação'&&['Limpeza e Governança','Manutenção'].includes(option))||
     (selected==='Configurações'&&canEdit&&['Tipos de limpeza','Tipos de manutenção'].includes(option)))?
   <HotelWork key={option} area={['Manutenção','Tipos de manutenção'].includes(option)?'maintenance':'cleaning'}
     settings={selected==='Configurações'}
     roomPanel={selected==='Operação'?<HotelMap key={JSON.stringify([identity,option,hotelUnit])} mode={option} cache={hotelCache.current} unit={hotelUnit} onUnitChange={setHotelUnit}/>:null} unit={hotelUnit} onUnitChange={setHotelUnit} onSaved={()=>hotelCache.current.clear()}/>:
   hotel&&selected==='Operação'&&option==='Ocorrências'?
   <HotelIncidents key={hotelUnit} unit={hotelUnit} onUnitChange={setHotelUnit} onSaved={()=>hotelCache.current.clear()}/>:
   commercial&&(selected==='Operação'||(canEdit&&selected==='Configurações'))&&option==='Comercial'?<Sales resume={selected==='Operação'&&pendingOffer?.org===organization.id&&pendingOffer.unit===hotelUnit?pendingOffer.number:null} resumed={()=>rememberOffer(null)} onConfigure={canEdit?(target,number)=>{if(number)rememberOffer({number,org:organization.id,unit:hotelUnit});setActiveModule('Configurações');setActiveOption(target==='Unidades'&&current.plan!=='INTEGRA'?'Dados do negócio':target)}:null} key={selected} settings={selected==='Configurações'} organization={organization} unit={hotelUnit} onUnitChange={setHotelUnit} invalidate={invalidateHotel}/>:
   hotel&&((selected==='Operação'&&option==='Caixa')||(selected==='Gestão'&&option==='Receitas da Hotelaria'&&canEdit&&management))?
   <HotelCash key={option} unit={hotelUnit} onUnitChange={setHotelUnit} management={selected==='Gestão'}/>:
   selected==='Central do Cliente'&&canManageSubscription?(option==='Meu Financeiro'?<Financeiro/>:option==='Meus Produtos'?<OperationalProducts products={licenses} error={licenseError}/>:option==='Suporte'?<section className="client-panel"><h3>Suporte PLENIUM</h3><p>Entre em contato com nossa equipe.</p><a href="mailto:contato@pleniumgestao.com.br">contato@pleniumgestao.com.br</a><p>Central de chamados ainda não disponível.</p></section>:<CentralCliente central={central}/>):selected==='Meu Chatbot'&&canUseChatbot&&licensedChat?
     <section className="client-panel plenium-inbox-panel">
       <PortalConversationCenter operationalOnly key={JSON.stringify([identity,option])} queueOnly={option==="Fila de atendimento"} endpoint="/api/portal/chatbot/inbox"/>
     </section>
   :selected==='Configurações'?(option==="Chatbot"&&canEdit&&licensedChat&&canUseChatbot?
     <ChatbotPreferences company={titleName} segment={current?.family} key={`chatbot-settings:${identity}`} canManageSubscription={canManageSubscription} onFinance={()=>{setActiveModule("Central do Cliente");setActiveOption("Meu Financeiro")}}/>
   :option==='Usuários e permissões' &&canEdit?<UsersManagement organizationId={organization.id} canInvite={canManageSubscription}/>:hotel&&canEdit&&['Dados do negócio','Unidades'].includes(option)?<>
    <Business key={option} unitsMode={option==='Unidades'} product={current.name+' · '+current.plan} unit={hotelUnit} onUnitChange={setHotelUnit} onBusiness={v=>setOrganization(o=>({...o,nomeFantasia:v.name,logoUrl:v.logo}))}/>
    {(option==='Unidades'||(!units.length&&current.plan!=='INTEGRA'&&!hotelUnit))&&<OrganizationSettings organization={organization} organizationId={organization.id} mode="units" onCreated={setHotelUnit}/>}</>
   :canEdit&&['Dados do negócio','Unidades'].includes(option)?<OrganizationSettings organization={organization} organizationId={organization.id} mode={option==='Unidades'?'units':'business'}/>:<section className="client-panel"><h3>Preferências e notificações</h3>{licensedChat&&profile!=='VIEWER'&&<label><input type="checkbox" checked={!!preferences.alerts} onChange={e=>update({alerts:e.target.checked})}/> Alertas de novas mensagens</label>}</section>):selected==='Relatórios'&&hotel&&canEdit?<HotelReports company={organization.nomeFantasia} key="hotel-reports" group={option} unit={hotelUnit} onUnitChange={setHotelUnit} onNavigate={setActiveOption}/>:selected==='Indicadores'&&hotel&&canEdit?<HotelIndicators unit={hotelUnit} onUnitChange={setHotelUnit}/>:selected==='Dashboard'?(solo?<section className="client-panel"><h2>Central de Reservas</h2><p>Consulte o mapa para reservar um período livre ou acompanhar a ocupação.</p>{['Mapa de disponibilidade',...(canEdit?['Pré-reservas','Reservas Online']:[])].map(label=><button className="primary-button" key={label} onClick={()=>{chooseGuide(label==='Reservas Online'?'Configurações':'Operação');setActiveOption(label)}}>{label}</button>)}</section>:hotel?<HotelDashboard key={identity} unit={hotelUnit} onUnitChange={setHotelUnit} canFinance={canEdit} onNavigate={(target,area='Operação')=>{chooseGuide(area);setActiveOption(target);}}/>:<section className="client-panel"><h2>Dashboard do negócio</h2><p>Unidades cadastradas: {units.length}</p></section>):selected==='Cadastros'&&hotel&&option==='Acomodações'?<AccommodationWorkspace readCache={readCache.current} onSaved={invalidateHotel}/>:selected==='Cadastros'&&hotel&&['Tarifas','Diárias','Produtos e serviços'].includes(option)?<HotelRates key={option} readCache={readCache.current} mode={option==='Produtos e serviços'?'Serviços':option} onSaved={invalidateHotel}/>:selected==='Cadastros'&&hotel&&option==='Hóspedes'?<GuestWorkspace readCache={readCache.current} onSaved={invalidateHotel}/>:selected==='Operação'&&hotel&&['Mapa de Hospedagem','Mapa de disponibilidade','Recepção','Reservas','Check-in','Hospedagens em andamento','Consumos','Check-out','Fechamento financeiro','Limpeza e Governança','Manutenção'].includes(option)?<HotelMap reservationsOnly={solo} onGuestSaved={invalidateHotel} cache={['Consumos','Check-out','Fechamento financeiro'].includes(option)?undefined:hotelCache.current} key={`${option}:${hotelUnit}`} mode={option} unit={hotelUnit} onUnitChange={setHotelUnit}/>:featureProduct?<section className="client-panel"><h2>{option||guideLabel(selected)}</h2><p>{featureProduct.name} · {featureProduct.plan}</p><p>Funcionalidade ainda não disponível para operação.</p></section>:null}

  {!hotel&&dock}
  </section></div></main>;
}
