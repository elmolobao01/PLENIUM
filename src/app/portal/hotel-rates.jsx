"use client";
import {Duplicate,Origin,useDuplicate,confirmLabel} from './hotel-duplicate';
import HotelActionDialog from './hotel-action-dialog';
import HotelCopy from './hotel-copy.jsx';
import {useEffect,useState,useRef} from 'react';
import {binding,policyText} from './hotel-stay-policy.mjs';
import {Priority,WindowFields,possibleConflict,priorityLabel,serviceTemplates} from './hotel-tariff-fields';
import HotelCatalog from './hotel-catalog';
import HotelPriceMatrix from './hotel-price-matrix';
const money=n=>Number(n).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
export default function HotelRates({mode,onSaved,readCache}){
 const dirtyRate=useRef(false);
 function closeRate(){
  if(busy||dirtyRate.current&&!window.confirm('Descartar alterações da tarifa?'))return;
  if(source)cancelCopy();else O(false);
 }
 const [baseOpen,showBase]=useState(false);
 const [source,Z]=useState(null),duplicate=useDuplicate();
 function cancelCopy(){Z(null);O(false);M('');E('');SC({});SPER([]);F('');H('');SP('')}
 function copyRecord(i){duplicate.reset();openRecord(i);Z(i);E('');setCustomName(true)}
 function confirmCopy(kind,draft){
  return duplicate.submit({unit,area:'rates',kind,row:source,draft,busy:B,error:M,
   success:msg=>{cancelCopy();M(msg);onSaved?.('rates');V(v=>v+1)}});
 }
 const [units,U]=useState([]),[unit,S]=useState(''),[items,I]=useState([]),[write,W]=useState(false),[category,C]=useState(''),[nightly,N]=useState(''),[busy,B]=useState(false),[message,M]=useState(''),[revision,V]=useState(0),[arrival,A]=useState(''),[departure,D]=useState('');
 const [classes,Q]=useState([]),[manage,G]=useState(false);
 const [refPolicy,selectPolicy]=useState('');
 function policySelect(value,change,inherit){
  if(!bundle?.copyTier||source)return null;
  const options=bundle.profiles||[];
  const parent=plans.find(x=>x.id===pid);
  const target=value||(inherit==='period'?refPolicy:inherit==='package'?binding(parent):'');
  const chosen=options.find(p=>target&&target!=='default'?p.id===target:p.standard);
  return <label>Política de Hospedagem<select value={value||''} onChange={e=>change(e.target.value)}>
   <option value="">{inherit?'Herdar da tarifa':'Padrão da unidade'}</option>
   {inherit&&<option value="default">Padrão da unidade</option>}
   {options.map(p=><option value={p.id} key={p.id}>{p.name}</option>)}</select>
   <small>{inherit==='package'&&!value?'Considera período, tarifa e padrão conforme cada diária.':chosen?policyText(chosen.config):'Confira Configurações → Política de Hospedagem'}</small></label>
 }
 const [plans,P]=useState([]),[canDelete,CD]=useState(false),[edit,E]=useState(''),[name,F]=useState(''),[description,H]=useState('');
 const [tab,T]=useState(mode==='Serviços'?'Serviços':'Diárias'),[modal,O]=useState(false),[search,X]=useState(""),[status,Y]=useState("all");
 const [services,SV]=useState([]),[periods,SPER]=useState([]);
 const defaultPeriod={recurrence:'daily',priority:'standard',active:true};

 const [settings,SS]=useState([]),[cfg,SC]=useState({}),[pid,SP]=useState('');
 const kinds={'Modalidades':'modality','Formas de pagamento':'payment_method','Pacotes':'package','Regras tarifárias':'rule','Diárias':'price','Serviços':'service'};
 const sk=kinds[tab];
 const singular={modality:'modalidade',payment_method:'forma de pagamento',package:'pacote',rule:'regra tarifária',price:'diária',service:'serviço',Tarifas:'tarifa'}[sk||tab];
 const guidance={modality:'Modelos e modalidades comerciais da unidade.',payment_method:'Formas adicionais para registro de pagamentos na recepção.',package:'Define condições para uma quantidade exata de noites. Para uma estadia semanal, informe 7 diárias e escolha valor fechado ou desconto.',rule:'Define acréscimos, descontos e restrições de hospedagem.',price:'Cadastre modalidades de diária e seus serviços inclusos.',service:'Cadastre os serviços disponíveis para diárias e pacotes.',Tarifas:'Defina a vigência e a prioridade de cada período da tarifa.'}[sk||tab];
 const planName=id=>plans.find(p=>p.id===id)?.name||(id?'Tarifa indisponível':'Todas as tarifas');
 const dateLabel=v=>v?String(v).split('-').reverse().join('/'):'Não definida';
 const details=i=>{const c=i.config||{};if(pending(i))return '';const base=`Tarifa: ${planName(i.plan_id)} · Prioridade: ${priorityLabel(c.priority)}`;if(sk==='package')return `${base} · ${c.nights??'—'} diárias · ${c.mode==='fixed'?money(c.value):c.mode==='discount'?`${c.value}% de desconto`:'Somente serviços'}`;if(sk==='price')return `${base} · ${modalities.find(m=>m.id===c.modality_id)?.name||'Diária legada'} · ${c.category||'—'} / ${c.occupancy||'—'} · ${money(c.value)} · ${(c.service_ids||[]).map(id=>services.find(s=>s.id===id)?.name||'Serviço indisponível').join(', ')||'Sem serviços'}`;if(sk==='service')return `${c.value==null?'Sem preço avulso':money(c.value)} · ${({guest:'Por hóspede',room:'Por acomodação',night:'Por diária',stay:'Por estadia',use:'Por utilização',guest_night:'Por hóspede/dia',room_night:'Por acomodação/dia'})[c.basis]||''}`;if(sk==='rule')return `${base} · ${({lodging:'Hospedagem',services:'Serviços',both:'Hospedagem e serviços',packages:'Pacotes'})[c.target||'lodging']}`;return '';};
 const templates={modality:['Somente hospedagem','Com café da manhã','Meia pensão','Pensão completa','All inclusive'],Tarifas:['Padrão','Alta temporada','Baixa temporada','Fim de semana','Feriados','Corporativa','Promocional','Balcão'],package:['Fim de semana','Romântico','Lua de mel','Feriado prolongado','Estadia prolongada'],rule:['Reserva antecipada','Última hora','Longa permanência','Alta demanda','Permanência mínima']};
 const modalities=settings.filter(item=>item.kind==='modality'&&item.active);
 const periodTemplates=settings.filter(i=>i.kind==='period'&&!i.plan_id&&i.config?.template_pending);
 const periodsFor=id=>settings.filter(i=>i.kind==='period'&&i.plan_id===id&&!i.config?.template_pending);
 const activePeriods=settings.filter(i=>i.kind==='period'&&plans.some(p=>p.id===i.plan_id&&p.active&&!p.template_pending));
 const recurrenceText=c=>{
 const names=['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'];
 const recurrence={daily:'Diária',weekly:'Semanal',annual:'Anual',once:'Específica'}[c.recurrence||'once'];
 return c.weekdays?.length?`${recurrence} · ${[...c.weekdays].sort((a,b)=>a-b).map(day=>names[day-1]).join(', ')}`:recurrence;
 };
 const periodText=c=>c.start?`${dateLabel(c.start)} a ${dateLabel(c.end)}`:'Permanente';
 const [customName,setCustomName]=useState(false);
 const suggestedName=[modalities.find(item=>item.id===cfg.modality_id)?.name||cfg.new_modality,
  plans.find(p=>p.id===pid)?.name,cfg.category,cfg.occupancy].filter(Boolean).join(' · ').slice(0,100);
 useEffect(()=>{if(modal&&sk==='price'&&!edit&&!customName)F(suggestedName);},[modal,sk,edit,customName,suggestedName]);
 const field=(key,value)=>SC(old=>({...old,[key]:value}));
 function openRecord(i={}){dirtyRate.current=false;selectPolicy(binding(i));Z(null);setCustomName(false);E(i.id||'');F(i.name||'');H(i.description||'');SP(i.plan_id||'');SC(Object.fromEntries(Object.entries(i.config||{}).filter(([k])=>k!=='template_pending')));const linked=periodsFor(i.id);
 if(!sk)SPER(linked.length?linked.map(row=>({...row.config,id:row.id,active:row.active,...(bundle?.copyTier?{policyRef:binding(row)}:{})})): [{...defaultPeriod}]);
 M('');O(true);}
 const dialog=useRef(null);
 useEffect(()=>{const d=dialog.current;if(modal&&d&&!d.open)d.showModal();return()=>{if(d?.open)d.close()}},[modal]);
 const [catalogMode,setCatalogMode]=useState(null);
 const catalogDialog=useRef(null);
 useEffect(()=>{
  const node=catalogDialog.current;
  if(node&&!node.open)node.showModal();
  return()=>{if(node?.open)node.close();};
 },[catalogMode]);
 const [bundle,setBundle]=useState(null);
 const autoLoaded=useRef(null);
 const url=`/api/portal/hotelaria?kind=rates&unit=${encodeURIComponent(unit)}`;
 useEffect(()=>{if(autoLoaded.current?.url===url&&autoLoaded.current?.rev===revision){autoLoaded.current=null;B(false);return;}autoLoaded.current=null;let live=true;setBundle(null);B(true);I([]);P([]);SS([]);SV([]);G(false);W(false);(readCache?readCache.read(url):fetch(url,{cache:'no-store'}).then(async r=>{const d=await r.json();if(!r.ok)throw Error(d.message);return d;})).then(d=>{if(!live)return;setBundle(d);U(d.units||[]);I(d.items||[]);P(d.plans||[]);SS(d.settings||[]);SV(d.services||[]);CD(!!d.canDelete);Q(d.classifications||[]);G(!!d.manageCatalog);W(!!d.writable);if(!unit&&d.units?.length===1){const id=d.units[0].id;if(Array.isArray(d.items)){autoLoaded.current={url:url.replace("unit=","unit="+encodeURIComponent(id)),rev:revision};}S(id);}}).catch(e=>{if(live)M(e.message);}).finally(()=>{if(live)B(false);});return()=>{live=false};},[url,revision]);
 async function save(e){e.preventDefault();if(busy||!unit||!write)return;B(true);M('');try{const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({category,nightly})});const d=await r.json();if(!r.ok)throw Error(d.message);showBase(false);onSaved?.('rates');C('');N('');M('Tarifa salva. Reservas anteriores permanecem inalteradas.');V(v=>v+1);}catch(e){M(e.message);B(false);}}
 async function lifecycle(i){if(!window.confirm(i.active?'Desativar tarifa?':'Reativar tarifa?'))return;B(true);try{const r=await fetch(url,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:i.id,action:i.active?'disable':'enable'})});const d=await r.json();if(!r.ok)throw Error(d.message);onSaved?.('rates');V(v=>v+1);}catch(e){M(e.message);B(false);}}
 async function savePlan(action,id){if(busy||!unit||!manage)return;
 if(source)return confirmCopy(sk==='service'?source.config?.item_kind||'service':sk||'plan',{name,description,plan_id:pid,config:cfg,periods:periods.map(({policyRef,...p})=>p)});
 if(['delete','disable','enable'].includes(action)&&!window.confirm('Confirmar alteração da tarifa?'))return;B(true);M('');try{const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({tariffAction:action,id,name,description,policyRef:bundle?.copyTier&&(!sk||sk==='package')?refPolicy:undefined,settingKind:sk,plan_id:pid,config:cfg,
 periods:!sk&&['create','edit'].includes(action)?periods.map(({dated,...period})=>period):undefined})});const d=await r.json();if(!r.ok)throw Error(d.message);E('');F('');H('');O(false);onSaved?.('rates');M('Política tarifária atualizada.');V(v=>v+1);}catch(e){M(e.message);B(false);}}
 const nights=Math.max(0,(Date.parse(departure)-Date.parse(arrival))/86400000||0);
 const visible=i=>(status==='all'||(status==='active')===!!i.active)&&String(i.name||i.category||'').toLowerCase().includes(search.toLowerCase());
 const records=sk==='service'?services:sk?settings.filter(i=>i.kind===sk):plans;
 const pending=i=>sk?i.config?.template_pending===true:i.template_pending===true;
 return <section className="client-panel hotel-cadastro"><h2>{mode==='Serviços'?'Produtos e serviços':mode==='Diárias'?'Diárias':'Tarifas'}</h2><label>Unidade <select disabled={busy} value={unit} onChange={e=>{S(e.target.value);O(false);M('')}}><option value="">Selecione</option>{units.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select></label>{message&&<p role="status">{message}</p>}{busy&&<p>Carregando…</p>}
 {unit&&<><nav className="hotel-inner-tabs" aria-label="Cadastros tarifários">{(mode==='Serviços'?['Serviços']:['Diárias','Tarifas','Modalidades','Pacotes','Regras tarifárias','Serviços','Formas de pagamento']).map(t=><button key={t} aria-pressed={tab===t} onClick={()=>{T(t);X('');Y('all');O(false)}}>{t}</button>)}</nav>{!busy&&sk!=='price'&&bundle?.copyTier==='INTEGRA'&&<HotelCopy servicesOnly={mode==='Serviços'} key={unit+mode} area="rates" unit={unit} data={bundle} done={msg=>{M(msg);onSaved?.('rates');V(v=>v+1)}}/>}{<>{sk==='price'&&<HotelPriceMatrix key={unit} url={url} classes={classes} settings={settings} plans={plans} services={services}
 editable={manage} onEditPrice={openRecord} onManageOccupancy={()=>setCatalogMode('Tipos de ocupação')}
 onManageCategories={()=>setCatalogMode('Categorias de acomodações')}
 onSaved={()=>{onSaved?.('rates');V(v=>v+1)}}/>}
 {sk!=='price'&&<><div className="hotel-guest-toolbar"><label>Pesquisar registro<input value={search} onChange={e=>X(e.target.value)}/></label><label>Situação<select value={status} onChange={e=>Y(e.target.value)}><option value="active">Ativas</option><option value="inactive">Inativas</option><option value="all">Todas</option></select></label>{manage&&<button className="primary-button" disabled={busy} onClick={()=>openRecord()}>+ {`Novo ${singular}`.replace("Novo tarifa","Nova tarifa").replace("Novo regra","Nova regra").replace("Novo diária","Nova diária").replace("Novo modalidade","Nova modalidade").replace("Novo forma","Nova forma")}</button>}</div><p>{guidance}</p><h3>{tab} — registros cadastrados</h3><div className="activity-list hotel-records">{records.filter(visible).map(i=><div key={i.id} className="rate-entry">
 <header><strong>{i.name} · {i.active?'Ativa':pending(i)?'A configurar':'Inativa'}</strong>{manage&&<div className="hotel-record-actions"><button className="ghost-button" disabled={busy} onClick={()=>openRecord(i)}>{pending(i)?"Configurar":"Editar"}</button>{bundle?.copyTier&&i.active&&!pending(i)&&['Tarifas','Modalidades','Pacotes','Regras tarifárias','Serviços'].includes(tab)&&<Duplicate text={sk?'Duplicar':'Duplicar tarifa'} label={sk?i.name:'tarifa '+i.name} disabled={busy} onClick={()=>copyRecord(i)}/>}{!pending(i)&&<button className="ghost-button" disabled={busy} onClick={()=>savePlan(i.active?'disable':'enable',i.id)}>{i.active?'Desativar':'Reativar'}</button>}{canDelete&&<button className="ghost-button" disabled={busy} onClick={()=>savePlan('delete',i.id)}>Excluir</button>}</div>}</header>
 {i.description&&<small>{i.description}</small>}
 {!sk&&periodsFor(i.id).filter(row=>row.active).map(row=><section key={row.id} className="rate-window">
 <div><strong>{row.config.label||'Período'}</strong><div>{periodText(row.config)} · {recurrenceText(row.config)} · {priorityLabel(row.config.priority)}</div>
 {i.active&&activePeriods.some(other=>possibleConflict(row,other))&&<p role="status">Possível conflito de mesma prioridade</p>}</div>
 {manage&&bundle?.copyTier&&i.active&&<Duplicate text="Duplicar período" label={'período '+(row.config.label||i.name)} disabled={busy} onClick={()=>{duplicate.reset();Z(row);SC(row.config);M('')}}/>}
 </section>)}
 {details(i)&&<small>{details(i)}</small>}</div>)}{!busy&&!records.filter(visible).length&&<p>Nenhum registro encontrado.</p>}</div></>}</>}</>}
 {catalogMode&&<dialog ref={catalogDialog} className="hotel-guest-modal" aria-label={catalogMode==='Tipos de ocupação'?'Gerenciar ocupações':'Editar categorias'}
  onCancel={event=>{event.preventDefault();setCatalogMode(null);}}>
  <div className="hotel-modal-heading">
   <button type="button" className="ghost-button" onClick={()=>setCatalogMode(null)}>Fechar</button>
  </div>
  <HotelCatalog mode={catalogMode} editOnly={catalogMode==='Categorias de acomodações'} initialUnit={unit} readCache={readCache}
   onSaved={()=>{onSaved?.('catalog');V(value=>value+1);}}/>
 </dialog>}
 {source?.kind==='period'&&<HotelActionDialog title="Duplicar período tarifário" onClose={cancelCopy} busy={busy} wide>
 <Origin row={source}/><p>Tarifa · {planName(source.plan_id)}</p>
 <form onSubmit={e=>{e.preventDefault();confirmCopy('period',{name:cfg.label,config:cfg})}}>
 <div className="hotel-guest-fields"><label>Nome do período<input required maxLength={100} value={cfg.label||''} onChange={e=>field('label',e.target.value)}/></label>
 <WindowFields value={cfg} onChange={SC}/><Priority value={cfg.priority} onChange={next=>field('priority',next)}/></div>
 {message&&<p role="alert">{message}</p>}
 <div className="hotel-action-footer"><button type="button" disabled={busy} onClick={cancelCopy}>Cancelar</button><button className="primary-button" disabled={busy}>{confirmLabel(busy)}</button></div>
 </form></HotelActionDialog>}
 {modal&&<dialog onChangeCapture={()=>dirtyRate.current=true} ref={dialog} className="hotel-guest-modal" onCancel={e=>{e.preventDefault();closeRate()}}><div className="hotel-modal-heading"><h2>{source?'Duplicar '+(source.config?.item_kind==='product'?'produto':singular):edit?`Editar ${singular}`:`${['tarifa','regra tarifária','diária','modalidade','forma de pagamento'].includes(singular)?'Nova':'Novo'} ${singular}`}</h2><button className="ghost-button" disabled={busy} onClick={closeRate}>×</button></div>{source&&<Origin row={source}/>}{message&&<p role="alert">{message}</p>}{!source&&<p>{guidance}</p>}<form onSubmit={e=>{e.preventDefault();if(!sk&&periods.some(row=>row.recurrence==='weekly'&&!row.weekdays?.length)){M('Selecione pelo menos um dia da semana.');return;}savePlan(edit?'edit':'create',edit||undefined)}}><div className="hotel-guest-fields"><label>{source?'Nome '+(source.config?.item_kind==='product'?'do produto':sk==='package'?'do pacote':sk==='service'?'do serviço':'da '+singular):'Nome'}<input required maxLength={100} value={name} onChange={e=>{setCustomName(true);F(e.target.value)}}/></label>{!edit&&!source&&(sk==='service'||templates[sk||tab])&&<label>Modelo predefinido<select value="" onChange={e=>F(e.target.value)}><option value="">Selecione um modelo</option>{(sk==='service'?serviceTemplates:templates[sk||tab]).map(t=><option key={t}>{t}</option>)}</select></label>}{(!sk||sk==='package')&&policySelect(refPolicy,selectPolicy,sk)}<label>Descrição<input maxLength={500} value={description} onChange={e=>H(e.target.value)}/></label> {sk==='price'&&<>
  <label>Modalidade de diária<select required={!edit} value={cfg.modality_id||(cfg.new_modality!==undefined?'new':'')} onChange={e=>SC(old=>({...old,
    modality_id:e.target.value&&e.target.value!=='new'?e.target.value:undefined,
    new_modality:e.target.value==='new'?'':undefined}))}>
   <option value="">{edit?'Manter diária legada':'Selecione'}</option>
   {modalities.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
   {!source&&<option value="new">Cadastrar modalidade</option>}
  </select></label>
  {cfg.new_modality!==undefined&&<label>Nome da modalidade<input required maxLength={100} value={cfg.new_modality} onChange={e=>field('new_modality',e.target.value)}/></label>}
 </>}
{['price','rule','package'].includes(sk)&&<label>Tarifa vinculada<select required={sk==='price'} value={pid} onChange={e=>{SP(e.target.value);if(sk==='rule')SC(c=>({...c,period_id:undefined,
 restriction_scope:e.target.value?c.restriction_scope:undefined}));}}><option value="">{sk==='price'?"Selecione":"Todas as tarifas"}</option>{plans.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
 {(['package','rule'].includes(sk)||(sk==='price'&&edit&&!cfg.modality_id))&&<Priority value={cfg.priority} onChange={next=>field('priority',next)}/>}
 {!sk&&<fieldset style={{gridColumn:'1 / -1'}}><legend>Períodos de aplicação</legend>
  {periods.map((period,index)=>{
   const change=next=>SPER(rows=>rows.map((row,i)=>i===index?next:row));
   return <fieldset key={period.id||index} className="hotel-guest-fields"><legend>Período {index+1}</legend>
    {policySelect(period.policyRef,v=>change({...period,policyRef:v}),'period')}<label>Nome do período<input maxLength={100} value={period.label||''}
     onChange={e=>change({...period,label:e.target.value})}/></label>
    <WindowFields value={period} onChange={change}/>
    <Priority value={period.priority} onChange={next=>change({...period,priority:next})}/>
    <label><input className="hotel-small-check" type="checkbox" checked={period.active!==false} onChange={e=>change({...period,active:e.target.checked})}/> Aplicar período</label>
    {(!period.id||periodTemplates.some(item=>item.id===period.id))&&periods.length>1&&<button type="button" onClick={()=>SPER(rows=>rows.filter((_,i)=>i!==index))}>Remover período</button>}
   </fieldset>;
  })}
  {periodTemplates.some(item=>!periods.some(period=>period.id===item.id))&&<label>Adicionar modelo de período
   <select value="" disabled={periods.length>=50} onChange={e=>{
    const item=periodTemplates.find(template=>template.id===e.target.value);
    if(item)SPER(rows=>[...rows,{...defaultPeriod,id:item.id,label:item.name,recurrence:'once',dated:true}]);
   }}><option value="">Selecione</option>{periodTemplates.filter(item=>!periods.some(period=>period.id===item.id))
    .map(item=><option value={item.id} key={item.id}>{item.name}</option>)}</select></label>}
  <button type="button" className="ghost-button" disabled={periods.length>=50} onClick={()=>SPER(rows=>[...rows,{...defaultPeriod}])}>Adicionar período</button>
 </fieldset>}
 {sk==='package'&&<><label>Modalidade<select value={cfg.mode||''} onChange={e=>SC(c=>{const n={...c};if(e.target.value)n.mode=e.target.value;else{delete n.mode;delete n.value;}return n;})}><option value="">Somente serviços</option><option value="fixed">Valor fechado</option><option value="discount">Desconto (%)</option></select></label>{cfg.mode&&<label>Valor<input required type="number" min={cfg.mode==='discount'?'0.01':'0'} max={cfg.mode==='discount'?100:99999999.99} step="0.01" value={cfg.value??''} onChange={e=>field('value',e.target.value)}/></label>}<label>Quantidade de diárias<input required type="number" min="1" max="365" value={cfg.nights||''} onChange={e=>field('nights',e.target.value)}/></label></>}
 {['price','package'].includes(sk)&&<fieldset style={{gridColumn:'1 / -1'}}><legend>Serviços inclusos</legend>{services.filter(s=>s.active).map(s=><label key={s.id} style={{display:'flex',flexDirection:'row',alignItems:'center',gap:8}}><input type="checkbox" style={{width:18,height:18,minHeight:0}} checked={(cfg.service_ids||[]).includes(s.id)} onChange={e=>field('service_ids',e.target.checked?[...(cfg.service_ids||[]),s.id]:(cfg.service_ids||[]).filter(id=>id!==s.id))}/>{s.name}</label>)}{!services.some(s=>s.active)&&<p>Nenhum serviço ativo. Cadastre na aba Serviços.</p>}{cfg.services&&<p>Descrição anterior: {cfg.services}</p>}</fieldset>}
 {sk==='service'&&<><label>Tipo de item<select disabled={!!source} value={cfg.item_kind||'service'}
  onChange={e=>field('item_kind',e.target.value)}><option value="service">Serviço</option><option value="product">Produto</option></select></label><label>Valor avulso (R$)<input type="number" min="0" step="0.01" value={cfg.value??''} onChange={e=>field('value',e.target.value||undefined)}/></label><label>Unidade de cobrança<select required value={cfg.basis||''} onChange={e=>field('basis',e.target.value)}><option value="">Selecione</option><option value="guest">Por hóspede</option><option value="room">Por acomodação</option><option value="night">Por diária</option><option value="stay">Por estadia</option><option value="use">Por utilização</option><option value="guest_night">Por hóspede/dia</option><option value="room_night">Por acomodação/dia</option></select></label></>}
 {sk==='rule'&&<label>Tipo de regra<select required value={cfg.type||''} onChange={e=>field('type',e.target.value)}><option value="">Selecione</option><option value="discount">Desconto</option><option value="surcharge">Acréscimo</option><option value="minimum">Permanência mínima (noites)</option><option value="maximum">Permanência máxima (noites)</option><option value="closed">Venda bloqueada</option></select></label>}
 {sk==='rule'&&<>
  {['discount','surcharge'].includes(cfg.type)?<>
   <label>Cálculo<select value={cfg.basis||'percent'} onChange={e=>field('basis',e.target.value)}><option value="percent">Percentual (%)</option><option value="fixed">Valor fixo (R$)</option></select></label>
   <label>Aplicar sobre<select value={cfg.target||'lodging'} onChange={e=>SC(c=>({...c,target:e.target.value,
    charge_scope:undefined,service_ids:undefined,package_ids:undefined}))}>
    <option value="lodging">Hospedagem</option><option value="services">Serviços</option>
    <option value="both">Hospedagem e serviços</option><option value="packages">Pacotes</option>
   </select></label>
   {(!cfg.target||['lodging','both'].includes(cfg.target))&&<label>Aplicação na hospedagem<select
    value={cfg.scope||'night'} onChange={e=>field('scope',e.target.value)}>
    <option value="night">Por diária</option><option value="stay">Uma vez por hospedagem</option></select></label>}
   {cfg.target&&cfg.target!=='lodging'&&<label>Aplicação {cfg.target==='packages'?'no pacote':'nos serviços'}<select
    value={cfg.charge_scope||'stay'} onChange={e=>field('charge_scope',e.target.value)}>
    <option value="stay">Por hospedagem</option><option value="night">Por diária</option>
    {cfg.target!=='packages'&&<><option value="person">Por pessoa</option><option value="person_night">Por pessoa e diária</option>
     <option value="unit">Por unidade de consumo</option></>}
   </select></label>}
   {cfg.target&&cfg.target!=='lodging'&&(()=>{
    const packageTarget=cfg.target==='packages';
    const key=packageTarget?'package_ids':'service_ids';
    const records=packageTarget?settings.filter(item=>item.kind==='package'):services;
    return <fieldset className="hotel-compact-options"><legend>{packageTarget?'Pacotes elegíveis':'Serviços elegíveis'}</legend>
      {records.filter(item=>item.active).map(item=><label key={item.id}><input type="checkbox" checked={(cfg[key]||[]).includes(item.id)}
       onChange={e=>field(key,e.target.checked?[...(cfg[key]||[]),item.id]:(cfg[key]||[]).filter(id=>id!==item.id))}/>{item.name}</label>)}
     </fieldset>;
   })()}
   <label>Acumulação<select value={cfg.cumulative===false?'no':'yes'} onChange={e=>field('cumulative',e.target.value==='yes')}><option value="yes">Cumulativa</option><option value="no">Não cumulativa</option></select></label>
   {['min_nights','max_nights'].map((key,index)=><label key={key}>{index?'Até quantas noites':'A partir de quantas noites'}<input type="number" min="1" max="365" step="1" value={cfg[key]||''} onChange={e=>field(key,e.target.value||undefined)}/></label>)}
  </>:['minimum','maximum'].includes(cfg.type)&&<label>Noites consideradas<select value={cfg.restriction_scope||'stay'} onChange={e=>SC(c=>({...c,restriction_scope:e.target.value,period_id:undefined}))}>
   <option value="stay">Toda a hospedagem</option><option value="period" disabled={!pid}>Somente as noites da tarifa vinculada</option>
  </select></label>}
  {cfg.restriction_scope==='period'&&pid&&['minimum','maximum'].includes(cfg.type)&&<label>Período vinculado<select
   value={cfg.period_id||''} onChange={e=>field('period_id',e.target.value||undefined)}>
   <option value="">Todos os períodos da tarifa</option>
   {periodsFor(pid).map(row=><option key={row.id} value={row.id}>{row.config.label||periodText(row.config)} · {priorityLabel(row.config.priority)}</option>)}
  </select></label>}
  <WindowFields rule value={cfg} onChange={SC}/>
 </>}
 {sk==='price'&&<>{['category','occupancy'].map(k=><label key={k}>{k==='category'?'Categoria':'Ocupação'}<select required value={cfg[k+'_id']||classes.find(c=>c.kind===k&&c.name===cfg[k])?.id||''} onChange={e=>{
   const selected=classes.find(c=>c.id===e.target.value);
   SC(current=>({...current,[k]:selected?.name||'',[k+'_id']:selected?.id}));
  }}><option value="">Selecione</option>{classes.filter(c=>c.kind===k&&c.active).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>)}</>}
 {(sk==='price'||(sk==='rule'&&cfg.type!=='closed'))&&<label>Valor<input required type="number" min={sk==='price'?0:['minimum','maximum'].includes(cfg.type)?1:0.01} step={['minimum','maximum'].includes(cfg.type)?1:0.01} value={cfg.value??''} onChange={e=>field('value',e.target.value)}/></label>}
 </div><div className="hotel-modal-footer"><button className="primary-button" disabled={busy}>{source?confirmLabel(busy):'Salvar'}</button><button type="button" className="ghost-button" disabled={busy} onClick={closeRate}>Cancelar</button></div></form></dialog>}
 {unit&&tab==='Diárias'&&items.length>0&&<><h3>Valores padrão por categoria</h3>{write&&<button className="primary-button" onClick={()=>{C('');N('');M('');showBase(true)}}>Nova diária padrão</button>}{baseOpen&&<HotelActionDialog guard busy={busy} title="Diária padrão" error={message} onClose={()=>showBase(false)} footer={<button form="base-rate" className="primary-button" disabled={busy}>Salvar diária</button>}><form id="base-rate" onSubmit={save} className="inline-unit-form"><label>Categoria<select required value={category} onChange={e=>C(e.target.value)}><option value="">Selecione</option>{classes.filter(c=>c.kind==='category'&&c.active).map(c=><option key={c.id} value={c.name}>{c.name}</option>)}</select></label><label>Diária (R$)<input required type="number" min="0" max="99999999.99" step="0.01" value={nightly} onChange={e=>N(e.target.value)}/></label></form></HotelActionDialog>}<div><label>Entrada <input type="date" value={arrival} onChange={e=>A(e.target.value)}/></label><label>Saída <input type="date" value={departure} onChange={e=>D(e.target.value)}/></label><p>{nights} diária(s)</p></div><div className="activity-list hotel-records">{items.map(i=><div key={i.id}><div><strong>{i.category} · {i.active?'Ativa':'Inativa'}</strong><small>{money(i.nightly)} / noite {i.active&&nights>0?` · Referência padrão: ${money(nights*Number(i.nightly))}`:''}</small></div><div className="hotel-record-actions">{write&&<button className="ghost-button" disabled={busy} onClick={()=>{showBase(true);M('');C(i.category);N(String(i.nightly))}}>Editar</button>}{manage&&<button className="ghost-button" disabled={busy} onClick={()=>lifecycle(i)}>{i.active?'Desativar':'Reativar'}</button>}</div></div>)}</div></> }</section>;
}
