import {attachOrigins,attachOnline,validContact} from '../../../../lib/hotel-cycle.mjs';
import {documentKey} from '../../../../lib/hotel-document.mjs';
import {newToken,tokenHash} from '../../../../lib/precheckin.mjs';
import {pix,validLink} from '../../../../lib/direct-payment.mjs';
import {businessInput} from './business.mjs';
import {withFloors} from '../../../portal/hotel-floor.mjs';
import {naturalRooms} from './individual.mjs';
import {copyOperation} from './copy.mjs';
import {coverageStart} from "../../../portal/hotel-coverage.mjs";
import {profileNames,operatorLabel,resolveScheduleOperators} from "../../../portal/hotel-identity.mjs";
import { workAudit,elapsed,localBoundary } from "../../../portal/hotel-audit.mjs";
import { accountReport } from "../../../portal/hotel-report-model.mjs";
import { indicators, previousPeriod, validDate } from "../../../portal/hotel-indicators-model.mjs";
import { validLease } from "@/lib/auth/portal-lease";
import { commercialScope } from "@/lib/operational/scope.mjs";
export const dynamic = "force-dynamic";
const reply = (data,status=200)=>Response.json(Array.isArray(data?.rooms)?{...data,rooms:naturalRooms(data.rooms)}:data,{status,headers:{"Cache-Control":"no-store"}});
async function execute(request, mark) {
  const base=process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const service=process.env.SUPABASE_SERVICE_ROLE_KEY;
  const token=request.cookies.get("nexus_portal_access_token")?.value;
  if(!base||!key||!service) return reply({message:"Configuração indisponível."},503);
  if(!token) return reply({message:"Sessão inválida."},401);
  try {
    const [lease,auth]=await Promise.all([validLease(token).catch(()=>false),fetch(`${base}/auth/v1/user`,{headers:{apikey:key,Authorization:`Bearer ${token}`},cache:"no-store"})]);
    if(!lease||!auth.ok) return reply({message:"Sessão inválida."},401);
    mark("auth");
    const user=await auth.json();
    if(!user.id) return reply({message:"Sessão inválida."},401);
    const headers={apikey:service,Authorization:`Bearer ${service}`};
    async function rows(path){const r=await fetch(`${base}/rest/v1/${path}`,{headers,cache:"no-store"}); if(!r.ok) throw Error("Consulta indisponível"); const d=await r.json(); if(!Array.isArray(d)||d.length>=501) throw Error("Consulta incompleta"); return d;}
    const contextResponse=await fetch(`${base}/rest/v1/rpc/nexus_hotel_access_context`,{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({p_user:user.id}),cache:'no-store'});
    if(!contextResponse.ok) return reply({message:'Não foi possível consultar a contratação.'},503);
    const context=await contextResponse.json();
    mark('context');
    if(!context?.organization_id||!['CLIENT_ADMIN','MANAGER','SUPERVISOR','OPERATOR','VIEWER'].includes(context.role)) return reply({message:'Acesso não autorizado.'},403);
    const profiles=[{organization_id:context.organization_id}];
    const org=encodeURIComponent(context.organization_id),role=context.role;
    const canComplete=['CLIENT_ADMIN','MANAGER'].includes(role)||(['OPERATOR','SUPERVISOR'].includes(role)&&Array.isArray(context.permissions)&&context.permissions.includes('hotel.guest.complete'));
    async function decorate(list,field){
      const ids=[...new Set(list.map(x=>x[field]).filter(v=>/^[a-f0-9-]{36}$/i.test(v)))];
      const states=new Map();
      for(let i=0;i<ids.length;i+=60){
       const group=await rows('nexus_hotel_guests?organization_id=eq.'+org+'&unit_id=eq.'+encodeURIComponent(unit)+'&id=in.('+ids.slice(i,i+60).join(',')+')&select=id,registration_state');
       for(const g of group)states.set(g.id,g.registration_state);
      }
      for(const x of list)if(states.has(x[field]))x.registration_state=states.get(x[field]);
    }
    const products=commercialScope(context.products);
    const hotel=products.find(p=>p.family==='HOTELARIA'),online=products.find(p=>p.family==='RESERVAS');
    const license=hotel||online;
    if(!license) return reply({message:'Hotelaria não contratada.'},403);
    const units=context.units;
    const q=new URL(request.url).searchParams;
    const kind=q.get('kind'); let unit=q.get('unit');
    if(request.method==='GET' && !unit && units.length===1) unit=units[0].id;
    if(kind==='online'&&!online)return reply({message:'Reservas não contratado.'},403);
    if(!hotel&&(!['online','business','guests','rooms','catalog','policy','rates','operations'].includes(kind)||q.has('copy')||q.has('duplicate')||q.has('incidents')||q.has('roomHistory')))return reply({message:'Disponível na Hotelaria.'},403);
    const table={guests:'nexus_hotel_guests',rooms:'nexus_hotel_rooms'}[kind];
    if(!['online','guests','rooms','operations','business','sales','rates','catalog','finance','policy','work','indicators','reports','precheckin'].includes(kind)) return reply({message:'Cadastro inválido.'},400);
    const writable=['CLIENT_ADMIN','MANAGER','SUPERVISOR','OPERATOR'].includes(role);
    const manageCatalog=['CLIENT_ADMIN','MANAGER'].includes(role);
    const copyTier=hotel&&manageCatalog&&['ECO','INTEGRA'].includes(license.plan)?license.plan:null;
    const copyScope=copyTier==='INTEGRA'?org+'.'+user.id:null;
    if(kind==='sales'&&(!writable||!['ECO','INTEGRA'].includes(license.plan)))return reply({message:'Comercial indisponível.'},403);
    if(q.has('copy'))return reply({message:'Atualize a página para duplicar pela transação atual.'},403);
    if(kind==='business'){
      if(request.method==='GET'&&q.has('header')&&units.some(u=>u.id===unit)){
        const response=await fetch(base+'/rest/v1/rpc/nexus_hotel_identity',{method:'POST',cache:'no-store',headers:{...headers,'Content-Type':'application/json'},
          body:JSON.stringify({p_org:context.organization_id,p_unit:unit,p_actor:user.id,p_data:{op:'resolve'}})});
        if(!response.ok)return reply({message:'Identidade indisponível.'},409);
        const {name,logo}=await response.json();return reply({name,logo});
      }
      if(!manageCatalog)return reply({message:'Cadastro restrito à gestão.'},403);
      if(request.method!=='POST'||request.headers.get('origin')!==new URL(request.url).origin)return reply({message:'Origem inválida.'},403);
      if(unit&&!units.some(u=>u.id===unit))return reply({message:'Unidade não autorizada.'},403);
      if(Number(request.headers.get('content-length'))>1450000)return reply({message:'Arquivo muito grande.'},413);
      let input;
      try{input=await businessInput(await request.json())}catch(e){return reply({message:e.message},400)}
      const r=await fetch(base+'/rest/v1/rpc/nexus_hotel_identity',{method:'POST',cache:'no-store',headers:{...headers,'Content-Type':'application/json'},
        body:JSON.stringify({p_org:context.organization_id,p_unit:unit||null,p_actor:user.id,p_data:input})});
      const d=await r.json();
      return r.ok?reply({...d,units,limit:license.limits.unidades}):reply({message:d.code==='P0001'?d.message:'Não foi possível consultar ou salvar os dados do negócio.'},409);
    }
    if(['online','rooms','rates','catalog','policy','indicators','reports'].includes(kind)&&!manageCatalog)
      return reply({message:'Cadastros disponíveis somente para Administrador ou Gestor.'},403);
    if(kind==='finance'&&request.method==='GET'&&q.get('unitsOnly')==='1') return reply({units});
    if(request.method==='GET'&&!unit) return reply({units,writable,limit:license.limits.quartos});
    if(!units.some(u=>u.id===unit)) return reply({message:'Unidade não autorizada.'},403);
    if(request.method!=='GET'&&request.headers.get('origin')!==new URL(request.url).origin)
      return reply({message:'Origem inválida.'},403);
    if(request.method==='GET'&&!q.get('unit')&&q.get('resolveOnly')==='1'&&['reports','indicators'].includes(kind))return reply({units,unit});
    if(kind==='online'){
      if(!manageCatalog||!['GET','POST'].includes(request.method))return reply({message:'Gestão restrita.'},403);
      if(request.method==='GET'&&q.has('alerts')){
        const counts=[];
        for(let i=0;i<units.length;i+=40){
          const scope=units.slice(i,i+40).map(u=>u.id).join(',');
          const totals=new Map();
          for(let start=0;;start+=400){
            const pending=await rows('nexus_hotel_online_requests?org=eq.'+org+'&unit=in.('+scope+')&state=eq.pending&expires=gt.'+encodeURIComponent(new Date().toISOString())+'&select=unit,due,reported,method,link&order=id&limit=400&offset='+start);
            for(const x of pending){
              const a=totals.get(x.unit)||{unit:x.unit,review:0,payment:0,link:0,waiting:0};
              if(x.reported)a.payment++;
              else if(!x.due)a.review++;
              else if(x.method==='card'&&!x.link)a.link++;
              else a.payment++;
              totals.set(x.unit,a);
            }
            if(pending.length<400)break;
          }
          counts.push(...totals.values());
        }
        return reply({counts});
      }
      const data=request.method==='GET'?{op:'admin',offset:Math.max(0,Number(q.get('offset'))||0)}:await request.json();
      if(data.op==='stop_notices'){
        if(!/^[a-f0-9-]{36}$/i.test(data.id))return reply({message:'Solicitação inválida.'},400);
        const stopped=await fetch(base+'/rest/v1/rpc/plenium_booking_stop',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({o:context.organization_id,u:unit,ref:data.id,actor_id:user.id}),cache:'no-store'});
        return stopped.ok&&await stopped.json()===true?reply({ok:true}):reply({message:'Confira o consentimento e a instalação 11.6.1.'},409);
      }
      if(data.op==='link'&&!validLink(data.link))return reply({message:'Use um link HTTPS individual de operadora permitida.'},400);
      if(data.op==='save'&&data.config?.direct){
       try{pix(data.config,1,'TESTE')}catch(e){return reply({message:e.message},400)}
       if(data.config.card&&online.plan==='CORE')return reply({message:'Cartão disponível a partir do Reservas ECO.'},403);
       Object.assign(data.config,{auto:false,manualHold:true});
      }
      if(JSON.stringify(data).length>2000000||data.op==='save'&&(!Array.isArray(data.config?.categories)||data.config.categories.some(x=>x.gallery&&(!Array.isArray(x.gallery)||x.gallery.length>3||x.gallery.some(v=>typeof v!=='string'||!/^data:image\/webp;base64,UklGR[a-zA-Z0-9+/]+=*$/.test(v)))||x.photo&&!/^https:\/\/[^\s]+$/i.test(x.photo))))return reply({message:'Confira tamanho e fotos HTTPS.'},400);
      const res=await fetch(base+'/rest/v1/rpc/nexus_hotel_online',{method:'POST',cache:'no-store',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({p_actor:user.id,p_unit:unit,p_slug:null,p_data:data,p_client:null})});
      const x=await res.json();
      if(res.ok&&data.op==='admin'&&x.history?.length&&units.some(u=>u.id===unit)){
        const quotes=await rows('nexus_hotel_online_requests?org=eq.'+org+'&unit=eq.'+unit+'&id=in.('+x.history.map(r=>r.id).join(',')+')&select=id,linked_guest,identity_review,variant:terms->>label,nights:quote->nights,occupancy:quote->occupancy');
        await decorate(quotes,'linked_guest');
        for(const item of x.history){
          const saved=quotes.find(v=>v.id===item.id);
          if(saved&&item.person){item.person.registrationState=saved.registration_state;item.identityReview=saved.identity_review}
          if(saved)item.rate={variant:saved.variant,adults:saved.occupancy?.adults,children:saved.occupancy?.children,nights:(saved.nights||[]).map(n=>({date:n.date,name:n.tariff_name||n.daily_name,amount:n.amount}))};
        }
      }
      if(['approve','reject'].includes(data.op)&&(!res.ok||x.error)){
        const code=/^[A-Z0-9]{5}$/.test(x.code||'')?x.code:'';
        const message=x.error==='changed'?'A oferta mudou ou o prazo terminou. Atualize a solicitação e confira a disponibilidade.':
         x.error==='missing'?'Solicitação não encontrada nesta unidade.':
         code==='P0001'?x.message:code==='23505'?'Conflito com um registro existente. Confira a reserva e o caixa antes de continuar.':
         'Não foi possível confirmar. Confira o cadastro, a disponibilidade e o caixa.';
        return reply({message:message+(code?' ('+code+')':'')},409);
      }
      return res.ok&&!x.error?reply({...x,units,unit}):reply({message:x.code==='23505'?'Endereço em uso.':x.code==='P0001'?x.message:'Confira disponibilidade, configuração e prazo da solicitação.'},409);
    }
    if(q.get('duplicate')==='1'){
      if(request.method!=='POST'||!copyTier||!['rooms','rates','work'].includes(kind))return reply({message:'Cópia não autorizada.'},403);
      const b=await request.json();
      if(!b||b.draft&&b.dest!==unit||!units.some(x=>x.id===b.dest)||copyTier!=='INTEGRA'&&b.dest!==unit||
         (['maintenance','cleaning'].includes(b.area)?'work':b.area)!==kind)return reply({message:'Destino inválido.'},403);
      try{
        const result=await copyOperation(b,copyTier,license.limits.quartos,async p_data=>{
          const r=await fetch(base+'/rest/v1/rpc/nexus_hotel_copy',{method:'POST',cache:'no-store',
            headers:{...headers,'Content-Type':'application/json'},
            body:JSON.stringify({p_org:context.organization_id,p_actor:user.id,p_source:unit,p_unit:b.dest,p_data})});
          const value=await r.json();
          if(!r.ok)throw Error(value.code==='23505'?'Registro duplicado.':value.code==='P0001'?value.message:'Falha transacional. Atualize a prévia e confira a instalação SQL.');
          return value;
        });
        return reply(result);
      }catch(e){return reply({message:e.message},400)}
    }
    const filter=`organization_id=eq.${org}&unit_id=eq.${encodeURIComponent(unit)}`;
    const uuid=id=>typeof id==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id);
    if(kind==='precheckin'){
      if(!hotel||!['ECO','INTEGRA'].includes(hotel.plan)||!writable)return reply({message:'Pré-check-in indisponível.'},403);
      const b=request.method==='GET'?{op:'status',reservation:q.get('reservation')}:await request.json();
      if(!uuid(b.reservation)||!['status','issue','review','revoke','apply_guest','link_people','consent','withdraw'].includes(b.op))return reply({message:'Ação inválida.'},400);
      if(b.op==='apply_guest'&&!manageCatalog)return reply({message:'Atualização cadastral restrita à gestão.'},403);
      const secret=b.op==='issue'?newToken():null;
      const r=await fetch(base+'/rest/v1/rpc/plenium_precheckin_action',{method:'POST',cache:'no-store',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({p_actor:user.id,p_unit:unit,p_reservation:b.reservation,p_hash:tokenHash(secret),p_op:b.op,p_data:b.op==='link_people'?{ids:b.ids,stamp:b.stamp}:['apply_guest','consent'].includes(b.op)?{expected:b.expected}:{}})});
      const d=await r.json();return r.ok?reply({...d,...(secret?{link:new URL('/pre-checkin#'+secret,request.url).href}:{})}):reply({message:d.code==='P0001'?d.message:'Pré-check-in indisponível. Confira a migração.'},409);
    }
    async function directory(values){
      const ids=[...new Set(values.filter(uuid))],people=[];
      for(let i=0;i<ids.length;i+=40)
        people.push(...await rows(`nexus_user_profiles?organization_id=eq.${org}&user_id=in.(${ids.slice(i,i+40).join(',')})&select=user_id,full_name,active`));
      const names=profileNames(people);
      // Nunca substituir um nome divergente nem usar o responsável de outra conta.
      const missing=people.filter(p=>p.active===true&&!p.full_name?.trim()&&
        people.filter(x=>x.user_id===p.user_id).length===1).map(p=>p.user_id);
      for(let i=0;i<missing.length;i+=40){
        const batch=missing.slice(i,i+40);
        const links=await rows(`nexus_client_access?organization_id=eq.${org}&auth_user_id=in.(${batch.join(',')})&enabled=eq.true&provision_status=in.(ACTIVE,INVITED)&select=auth_user_id,display_name`);
        for(const id of batch){
          const matched=links.filter(link=>link.auth_user_id===id);
          if(matched.length===1&&matched[0].display_name?.trim())names.set(id,matched[0].display_name.trim());
        }
      }
      return names;
    }
    function closingName(row){
      if(!row.closed_at)return null;
      return operatorLabel(row.closure?.closed_by,row.closure?.closed_by?row.closure.closed_by_snapshot:null,new Map());
    }
    async function operators(list){
      const names=await directory(list.filter(x=>!x.operator_snapshot?.trim()).map(x=>x.actor));
      return list.map(x=>({...x,actor_name:operatorLabel(x.actor,x.operator_snapshot,names)}));
    }
    async function responsible(list){
      const names=await directory(list.flatMap(x=>[x.assignee,x.details?.executed_by,x.details?.inspected_by]));
      return list.map(x=>({...x,responsible:operatorLabel(x.assignee,x.responsible_names?.assignee,names,true),
        executor:operatorLabel(x.details?.executed_by,x.responsible_names?.executed_by,names),
        inspector:operatorLabel(x.details?.inspected_by,x.responsible_names?.inspected_by,names)}));
    }
    if(kind==='reports'){
      if(request.method!=='GET')return reply({message:'Consulta somente para leitura.'},405);
      const from=q.get('from'),to=q.get('to'),group=q.get('group');
      if(!validDate(from)||!validDate(to)||from>to||(Date.parse(to)-Date.parse(from))/86400000>365)return reply({message:'Informe um período válido de até 366 dias.'},400);
      const summary=group==='Financeiro'&&q.get('summary')==='1';
      const policy=summary?{}:await rpc('nexus_hotel_policy_manage',{p_data:{}});
      const zone=policy.config?.timezone||'America/Bahia';
      const start=localBoundary(from,zone),end=localBoundary(new Date(Date.parse(to)+86400000).toISOString().slice(0,10),zone);
      async function all(table,select,extra={}){
        const result=[];for(let offset=0;offset<50000;offset+=500){
          const params=new URLSearchParams({select,order:'id.asc',limit:'500',offset:String(offset),...extra});
          const r=await fetch(`${base}/rest/v1/${table}?${filter}&${params}`,{headers,cache:'no-store'});
          if(!r.ok)throw Error('Consulta de relatórios indisponível.');const page=await r.json();if(!Array.isArray(page))throw Error('Consulta inválida.');result.push(...page);if(page.length<500)return result;
        }throw Error('Volume excedido; reduza o período.');
      }
      async function rpc(name,args){const r=await fetch(`${base}/rest/v1/rpc/${name}`,{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({p_org:context.organization_id,p_unit:unit,p_actor:user.id,...args}),cache:'no-store'});if(!r.ok)throw Error('Consulta de relatório indisponível.');return r.json();}
      let items=[],note='',details={};
      if(['Hospedagem','Reservas'].includes(group)){
        const mode=group==='Reservas'?'arrival':q.get('basis')||'contract';
        const filters={
         contract:{arrival:`lte.${to}`,departure:`gt.${from}`},
         arrival:{arrival:`gte.${from}`,and:`(arrival.lte.${to})`},
         departure:{departure:`gte.${from}`,and:`(departure.lte.${to})`},
         checkin:{actual_checkin_at:`gte.${start}`,and:`(actual_checkin_at.lt.${end})`},
         checkout:{actual_checkout_at:`gte.${start}`,and:`(actual_checkout_at.lt.${end})`},
         actual:{actual_checkin_at:`lt.${end}`,or:Date.parse(start)>Date.now()?`(actual_checkout_at.gt.${start})`:`(actual_checkout_at.gt.${start},and(actual_checkout_at.is.null,status.eq.occupied))`}
        };
        if(!Object.hasOwn(filters,mode))return reply({message:'Filtro inválido.'},400);
        const [rs,rooms,guests]=await Promise.all([all('nexus_hotel_reservations','id,room_id,guest_id,arrival,departure,actual_checkin_at,actual_checkout_at,status,tariff_total',filters[mode]),all('nexus_hotel_rooms','id,name,category'),all('nexus_hotel_guests','id,name')]);
        const rm=new Map(rooms.map(x=>[x.id,x])),gm=new Map(guests.map(x=>[x.id,x.name]));
        items=rs.filter(x=>group==='Reservas'?x.arrival>=from: ['occupied','checkout'].includes(x.status)).map(x=>({id:x.id,guest:gm.get(x.guest_id),room:rm.get(x.room_id)?.name,category:rm.get(x.room_id)?.category,arrival:x.arrival,departure:x.departure,actual_checkin_at:x.actual_checkin_at,actual_checkout_at:x.actual_checkout_at,status:x.status,total:x.tariff_total,nights:(Date.parse(x.departure)-Date.parse(x.arrival))/86400000,hours:x.actual_checkout_at&&elapsed(x.actual_checkin_at,x.actual_checkout_at)!=null?elapsed(x.actual_checkin_at,x.actual_checkout_at)/60:null}));
        note=group==='Reservas'?'Reservas por chegada prevista.':'Noites contratadas e horas efetivas entre registros de entrada e saída. Datas efetivas no fuso da unidade.';
      }else if(group==='Hóspedes'){
        const [guests,rs]=await Promise.all([all('nexus_hotel_guests','id,name'),all('nexus_hotel_reservations','id,guest_id,arrival,departure,status,occupancy_snapshot',{arrival:`gte.${from}`,and:`(arrival.lte.${to})`})]);
        const people=new Map(),names=new Map(guests.map(g=>[g.id,g.name]));
        for(const r of rs.filter(r=>['occupied','checkout'].includes(r.status))){
          const roster=new Map([[r.guest_id,{id:r.guest_id,role:'Titular'}]]);
          for(const c of r.occupancy_snapshot?.companions||[])if(c.id&&!roster.has(c.id))roster.set(c.id,{...c,role:'Acompanhante'});
          for(const c of roster.values()){if(!c.id)continue;const g=people.get(c.id)||{id:c.id,name:names.get(c.id)||c.name||'Não identificado',visits:0,last_arrival:r.arrival,roles:new Set()};g.visits++;g.roles.add(c.role);if(r.arrival>g.last_arrival)g.last_arrival=r.arrival;people.set(c.id,g);}
        }
        items=[...people.values()].map(({roles,...g})=>({...g,role:[...roles].join(' / ')})).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));note='Titulares e acompanhantes identificados no registro da hospedagem, por chegada prevista no período.';
      }else if(group==='Acomodações'){
        items=await all('nexus_hotel_rooms','id,name,category,accommodation_type,occupancy_type,floor,capacity');items.sort((a,b)=>String(a.name).localeCompare(String(b.name),'pt-BR',{numeric:true}));note='Inventário cadastral atual; não representa disponibilidade histórica.';
      }else if(group==='Financeiro'){
        const accounts=[],methods=new Map();let overview=null;
        // A conferência já existente aceita até 93 dias por consulta.
        for(let cursor=Date.parse(from);cursor<=Date.parse(to);cursor+=93*86400000){
          const d=await rpc('nexus_hotel_financial_conference',{p_action:'overview',p_data:{
           from:new Date(cursor).toISOString().slice(0,10),to:new Date(Math.min(Date.parse(to),cursor+92*86400000)).toISOString().slice(0,10)}});
          if(!Array.isArray(d.accounts))throw Error('Contas indisponíveis');
          accounts.push(...d.accounts);
          if(summary){
            if(Date.parse(to)-Date.parse(from)<=92*86400000)
              overview={from,to,receipts:{net:d.receipts?.net},totals:{lodging:d.totals?.lodging,services:d.totals?.services,balance:d.totals?.balance}};
            continue;
          }
          for(const m of d.methods||[]){
            const row=methods.get(m.method)||{method:m.method,label:m.label,received:0,reversed:0,net:0};
            for(const k of ['received','reversed','net']){
              row[k]=row[k]!=null&&String(m[k]??'').trim()&&Number.isFinite(+m[k])?(Math.round(row[k]*100)+Math.round(m[k]*100))/100:null;
            }
            methods.set(m.method,row);
          }
        }
        if(new Set(accounts.map(x=>x.id)).size!==accounts.length) return reply({message:'Contas repetidas na conferência. Revise o período antes de exportar.'},409);
        accounts.sort((a,b)=>b.exit_day.localeCompare(a.exit_day));
        // Mesma precedência de nexus_hotel_account. Sem fotografia, consultar a RPC original.
        const reports=[];
        for(let i=0;i<accounts.length;i+=40){
          const batch=accounts.slice(i,i+40),ids=batch.map(x=>x.id).filter(uuid);
          const snapshots=new Map();
          if(ids.length){
            const rows=await all('nexus_hotel_reservations','id,account_snapshot',{id:'in.('+ids.join(',')+')'});
            for(const r of rows)if(r.account_snapshot)snapshots.set(r.id,r.account_snapshot);
          }
          for(let j=0;j<batch.length;j+=6){
            reports.push(...await Promise.all(batch.slice(j,j+6).map(async row=>{
              const account=snapshots.get(row.id)??await rpc('nexus_hotel_finance',{p_action:'account',p_data:{reservation:row.id}});
              const report=accountReport(row,account);
              return summary?{products:report.row.products,services:report.row.services}:report;
            })));
          }
        }
        if(summary)return reply({unit,items:reports,overview});
        items=reports.map(r=>r.row);details={entries:reports.flatMap(r=>r.entries),payments:reports.flatMap(r=>r.payments),methods:[...methods.values()]};note='Contas com saída no período; consumos e serviços líquidos, sem duplicar inclusões. Recebimentos das contas não equivalem ao fluxo de caixa do período.';
      }else if(group==='Caixa'){
        const sessions=[],seen=new Set();
        for(let page=0;;page++){
          const d=await rpc('nexus_hotel_finance',{p_action:'cash_list',p_data:{page}});
          if(!Array.isArray(d.sessions)||typeof d.has_more!=='boolean')throw Error('Confira a versão da função de caixa.');
          for(const x of d.sessions){
            if(seen.has(x.id))throw Error('Atualize a consulta de caixa.');
            seen.add(x.id);
            if(Date.parse(x.created_at)>=Date.parse(start)&&Date.parse(x.created_at)<Date.parse(end))sessions.push(x);
          }
          if(!d.has_more||Date.parse(d.sessions.at(-1)?.created_at)<Date.parse(start))break;
          if(!d.sessions.length)throw Error('Página inválida');
        }
        items=(await operators(sessions)).map(x=>({id:x.id,actor_name:x.actor_name,closing_name:closingName(x),opening:x.opening,counted:x.counted,created_at:x.created_at,closed_at:x.closed_at,status:x.closed_at?'Fechado':'Aberto',expected_cash:x.expected_cash,difference:x.difference,...Object.fromEntries(['cash','pix','debit','credit','transfer'].map(k=>[k,x.methods?x.methods[k]??0:null]))}));
        note='Por abertura. Operador do registro ou perfil identificado na organização.';
      }else if(['Limpeza e Governança','Manutenção'].includes(group)){
        items=await all('nexus_hotel_work_orders','id,title,room_id,status,created_at,started_at,finished_at,assignee,responsible_names,priority,inspection_required,order_number,block_from,block_until,details,numbered_at_983',{area:`eq.${group==='Manutenção'?'maintenance':'cleaning'}`,created_at:`gte.${start}`,and:`(created_at.lt.${end})`});const rooms=await all('nexus_hotel_rooms','id,name');const rm=new Map(rooms.map(x=>[x.id,x.name]));items=await responsible(items);const histories=new Map();
        for(let i=0;i<items.length;i+=40){
          const ids=items.slice(i,i+40).map(x=>x.id).join(',');
          for(let offset=0;;offset+=500){
            const batch=await rows(`nexus_hotel_work_events?order_id=in.(${ids})&select=id,order_id,action,detail,created_at&order=created_at.asc,id.asc&limit=500&offset=${offset}`);
            for(const e of batch){if(!histories.has(e.order_id))histories.set(e.order_id,[]); histories.get(e.order_id).push(e)}
            if(batch.length<500)break;
          }
        }
        items=items.map(({details:info,assignee,...x})=>({...x,...workAudit(x,histories.get(x.id)||[]),provider:info?.provider,room:rm.get(x.room_id),duration:elapsed(x.created_at,x.finished_at)}));note=group==='Manutenção'?'Por criação. Custos declarados por lançamento. Bloqueio até encerramento da ordem, sem somar períodos sobrepostos de ordens distintas.':'Por criação. Tempos por etapa somente para sequências completas. Inspeção mede o intervalo até a decisão.';
      }else if(group==='Ocorrências'){
        const rooms=await all('nexus_hotel_rooms','id,name'); const rm=new Map(rooms.map(r=>[r.id,r.name])); const events=[]; for(let i=0;i<rooms.length;i+=40){const ids=rooms.slice(i,i+40).map(r=>r.id).join(','); for(let offset=0;;offset+=500){const params=new URLSearchParams({select:'id,room_id,action,created_at,operation_detail,actor,operator_snapshot',room_id:`in.(${ids})`,action:'in.(room_incident,maintenance_progress,resolve_incident)',created_at:`gte.${start}`,and:`(created_at.lt.${end})`,order:'created_at.desc,id.desc',limit:'500',offset:String(offset)});const batch=await rows(`nexus_hotel_room_events?${params}`);events.push(...batch);if(batch.length<500)break;if(offset>=49500)throw Error('Volume excedido; reduza o período.');}} const linked=new Map();
        for(let i=0;i<events.length;i+=40){
          const ids=events.slice(i,i+40).map(e=>e.id).join(',');
          const refs=await rows(`nexus_hotel_work_orders?${filter}&select=id,order_number,incident_id,room_id,area,title&incident_id=in.(${ids})`);
          for(const ref of refs){const key=ref.incident_id+':'+ref.room_id;if(!linked.has(key))linked.set(key,[]);linked.get(key).push(ref)}
        }
        items=(await operators(events)).map(x=>{
          const orders=linked.get(x.id+':'+x.room_id)||[];
          return {id:x.id,created_at:x.created_at,room:rm.get(x.room_id),actor_name:x.actor_name,status:x.action,reason:x.operation_detail?.reason,orders,links:orders.map(o=>o.order_number?'#'+o.order_number:o.title).join(', ')||null}
        }).sort((a,b)=>b.created_at.localeCompare(a.created_at));note='Histórico de ocorrências no período selecionado.';
      }else return reply({message:'Relatório inválido.'},400);
      return reply({units,unit,items,note,zone,...details});
    }
    if(kind==='indicators'){
      if(request.method!=='GET')return reply({message:'Consulta somente para leitura.'},405);
      const from=q.get('from'),to=q.get('to'),category=q.get('category')||'';
      if(!validDate(from)||!validDate(to)||from>to||to>new Intl.DateTimeFormat("en-CA",{timeZone:"America/Bahia",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date())||(Date.parse(to)-Date.parse(from))/86400000>365)return reply({message:'Informe um período válido de até 366 dias.'},400);
      const previous=previousPeriod(from,to);
      async function all(table,select,extra=''){
        const result=[];for(let offset=0;offset<50000;offset+=500){
          const r=await fetch(`${base}/rest/v1/${table}?${filter}&select=${select}&order=id.asc&limit=500&offset=${offset}${extra}`,{headers,cache:'no-store'});
          if(!r.ok)throw Error('Consulta de indicadores indisponível');const page=await r.json();if(!Array.isArray(page))throw Error('Consulta inválida');result.push(...page);if(page.length<500)return result;
        }throw Error('Volume excedido; reduza o período.');
      }
      async function inventoryPeriod(start,end,scope){
        const audit=await fetch(base+'/rest/v1/rpc/nexus_hotel_983_inventory',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({p_org:context.organization_id,p_unit:unit,p_actor:user.id,p_from:start,p_to:end,p_category:scope}),cache:'no-store'});
        if(!audit.ok)throw Error('Inventário indisponível');
        return audit.json();
      }
      const result=await inventoryPeriod(previous.from,to,category).catch(()=>null);
      if(!result)return reply({message:'Confira a migração do inventário 10.1.'},503);
      const {days,timezone:zone,version}=result;
      const inventory=days.map(d=>({...d,complete:version==='10.1'&&d.complete===true}));
      const coverage=version!=='10.1'?null:rows(`nexus_hotel_inventory_observations?${filter}&maintenance_windows=not.is.null&select=observed_at&order=observed_at.asc,id.asc&limit=1`)
        .then(([first])=>coverageStart({stamp:first?.observed_at,zone,from:previous.from,to,category,days:inventory,
          read:async(a,b)=>{
            const d=await inventoryPeriod(a,b,'');
            if(d.version!=='10.1')throw Error('Versão de inventário incompatível');
            return d.days;
          }})).catch(()=>null);
      const [rooms,reservations,orders]=await Promise.all([
        all('nexus_hotel_rooms','id,category'),
        all('nexus_hotel_reservations','id,room_id,guest_id,arrival,departure,status,created_at,tariff_nights',`&arrival=lte.${to}&departure=gte.${previous.from}`),
        all('nexus_hotel_work_orders','id,room_id,area,status,created_at,started_at,finished_at,inspection_required',`&finished_at=gte.${new Date(Date.parse(previous.from)-86400000).toISOString()}&finished_at=lt.${new Date(Date.parse(to)+172800000).toISOString()}`)
      ]);
      const extras=[];
      const stays=reservations.filter(x=>['occupied','checkout'].includes(x.status));
      if(!category&&inventory.length)for(let i=0;i<stays.length;i+=50){
        extras.push(...await all('nexus_hotel_service_entries','id,snapshot,cancellation',`&reservation_id=in.(${stays.slice(i,i+50).map(x=>x.id).join(',')})`));
      }
      const events=[];
      for(let i=0;i<orders.length;i+=40){
        const ids=orders.slice(i,i+40).map(w=>encodeURIComponent(w.id)).join(',');
        for(let offset=0;;offset+=500){
          if(offset>=50000)throw Error('Volume de histórico excedido.');
          const r=await fetch(`${base}/rest/v1/nexus_hotel_work_events?order_id=in.(${ids})&select=id,order_id,action,created_at,detail&order=created_at.asc,id.asc&limit=500&offset=${offset}`,{headers,cache:'no-store'});
          if(!r.ok)throw Error('Histórico operacional indisponível');const batch=await r.json();if(!Array.isArray(batch))throw Error('Histórico inválido');events.push(...batch);if(batch.length<500)break;
        }
      }
      const categories=[...new Set(rooms.map(r=>r.category).filter(Boolean))].sort();
      if(category&&!categories.includes(category))return reply({message:'Categoria inválida.'},400);
      return reply({units,unit,zone,categories,coverageStart:await coverage,current:indicators({inventory,zone,extras,rooms,reservations,orders,events,from,to,category}),previous:indicators({inventory,zone,extras,rooms,reservations,orders,events,...previous,category}),previousPeriod:previous});
    }
    async function catalog(action,data={}) {
      const editCategory=action==='edit'&&data.kind==='category';
      const roomFeatures=data.kind==='room_feature';
      const rpc=editCategory?'nexus_hotel_edit_category':roomFeatures?'nexus_hotel_room_features_manage':'nexus_hotel_catalog';
      const args={p_org:profiles[0].organization_id,p_unit:unit,p_actor:user.id,p_data:data};
      if(!editCategory)args.p_action=action;
      const r=await fetch(`${base}/rest/v1/rpc/${rpc}`,{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(args),cache:'no-store'});
      const d=await r.json(); if(!r.ok) throw Error(d.code==='23505'?'Registro duplicado.':d.code==='P0001'?d.message:'Operação cadastral não concluída.'); return d;
    }
    if(kind==='guests'&&request.method==='POST'&&q.has('identify')){
      if(!writable)return reply({message:'Acesso restrito.'},403);
      const k=documentKey(await request.json());
      if(!k)return reply({message:'Confira o documento.'},400);
      const [g]=await rows('nexus_hotel_guests?organization_id=eq.'+org+'&identity_key=eq.'+encodeURIComponent(k)+'&active=eq.true&select=id,unit_id,name,registration_state');
      if(!g)return reply({items:[]});
      const local=g.unit_id===unit?g:(await rows('nexus_hotel_guests?'+filter+'&identity_root=eq.'+g.id+'&active=eq.true&select=id,name,registration_state'))[0];
      return reply({items:local?[{id:local.id,name:local.name,registration_state:local.registration_state}]:[]});
    }
    if(kind==='guests'&&request.method==='GET'&&q.has('lookup')){
      const r=await fetch(`${base}/rest/v1/rpc/nexus_hotel_guest_search`,{
        method:'POST',headers:{...headers,'Content-Type':'application/json'},cache:'no-store',
        body:JSON.stringify({p_org:context.organization_id,p_unit:unit,p_actor:user.id,p_query:q.get('lookup').slice(0,120)})
      });
      if(!r.ok)return reply({message:'Não foi possível pesquisar hóspedes.'},503);
      return reply({items:await r.json()});
    }
    if(kind==='guests'&&request.method==='GET'&&q.has('guestId')){
      const id=q.get('guestId');
      if(!writable)return reply({message:'Perfil sem permissão de edição.'},403);
      if(!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id))return reply({message:'Hóspede inválido.'},400);
      const [guest]=await rows(`${table}?${filter}&id=eq.${encodeURIComponent(id)}&select=id,name,cpf,rg,phone,email,birth_date,passport,nationality,street,address_number,city,uf,country,registration_state,issuer,doc_kind,identity_root&limit=1`);
      if(guest&&guest.identity_root&&(manageCatalog||q.has('stay')&&canComplete)){
        const [root]=await rows('nexus_hotel_guests?organization_id=eq.'+org+'&id=eq.'+guest.identity_root+'&select=birth_date,nationality,country,city,street,address_number,uf');
        if(root)Object.assign(guest,root);
      }
      if(guest&&q.has('stay')){
        if(!canComplete||!uuid(q.get('stay')))return reply({message:'Regularização restrita à gestão.'},403);
        const [stay]=await rows('nexus_hotel_reservations?'+filter+'&status=eq.reserved&guest_id=eq.'+id+'&id=eq.'+q.get('stay')+'&select=id');
        if(!stay)return reply({message:'Atualize a reserva.'},409);
        if(hotel&&['ECO','INTEGRA'].includes(hotel.plan)){
         const pre=await fetch(base+'/rest/v1/rpc/plenium_precheckin_action',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({p_actor:user.id,p_unit:unit,p_reservation:stay.id,p_hash:null,p_op:'status',p_data:{}})}).catch(()=>null);
         if(pre?.ok){const data=await pre.json();for(const k of ['phone','email','name'])if(!guest[k]&&data.submission?.[k])guest.suggested={...guest.suggested,[k]:data.submission[k]}}
        }
      }
      return guest?reply({guest}):reply({message:'Hóspede não encontrado.'},404);
    }
    if(kind==='policy'){
      if(request.method!=='GET'&&request.headers.get('origin')!==new URL(request.url).origin)
        return reply({message:'Operação não autorizada.'},403);
      const r=await fetch(`${base}/rest/v1/rpc/nexus_hotel_profiles_manage`,{
        method:'POST',headers:{...headers,'Content-Type':'application/json'},cache:'no-store',
        body:JSON.stringify({p_org:context.organization_id,p_unit:unit,p_actor:user.id,
          p_data:request.method==='GET'?{}:await request.json()})
      });
      const d=await r.json();
      if(!r.ok)return reply({message:d.code==='P0001'?d.message:'Não foi possível consultar ou salvar a política.'},400);
      const saved=await rows('nexus_hotel_unit_policy?organization_id=eq.'+org+'&unit_id=eq.'+encodeURIComponent(unit)+'&select=config');
      return reply({...d,units,persisted:['checkin','checkout','timezone'].every(k=>!!saved[0]?.config?.[k])});
    }
    if(kind==='finance'){
      if(request.method!=='POST'||request.headers.get('origin')!==new URL(request.url).origin)
        return reply({message:'Operação não autorizada.'},403);
      const b=await request.json();
      if(['payment_references','identify_payment'].includes(b.action)){
        const identifying=b.action==='identify_payment';
        if(identifying&&!manageCatalog)return reply({message:'Identificação disponível para administrador ou gestor.'},403);
        const response=await fetch(`${base}/rest/v1/rpc/nexus_hotel_payment_reference`,{
          method:'POST',headers:{...headers,'Content-Type':'application/json'},cache:'no-store',
          body:JSON.stringify({p_org:context.organization_id,p_unit:unit,p_actor:user.id,p_action:identifying?'identify':'list',
            p_data:identifying?{payment:b.payment,reference:b.reference,actor_name:(await directory([user.id])).get(user.id)??null}:{from:b.from,to:b.to}})
        });
        const result=await response.json();
        if(!response.ok)return reply({message:result.code==='P0001'?result.message:
          'Não foi possível consultar ou registrar a identificação.'},response.status>=500?503:400);
        return reply(result);
      }
      if(['financial_review','financial_conference'].includes(b.action)){
        const recording=b.action==='financial_conference';
        if(recording&&manageCatalog&&!uuid(b.request_id))return reply({message:'Identificador obrigatório.'},400);
        if(recording&&!manageCatalog)return reply({message:'Conferência disponível para administrador ou gestor.'},403);
        const optionalDate=value=>value==null||validDate(value);
        if(!optionalDate(b.from)||!optionalDate(b.to)||(b.from&&b.to&&b.from>b.to))return reply({message:'Informe datas válidas.'},400);
        const r=await fetch(`${base}/rest/v1/rpc/nexus_hotel_financial_conference`,{
          method:'POST',headers:{...headers,'Content-Type':'application/json'},cache:'no-store',
          body:JSON.stringify({p_org:context.organization_id,p_unit:unit,p_actor:user.id,p_action:recording?'record':'overview',
            p_data:{from:b.from??null,to:b.to??null,...(recording?{
              notes:b.notes,request_id:b.request_id,fingerprint:b.fingerprint,actor_name:(await directory([user.id])).get(user.id)??null
            }:{})}})
        });
        const d=await r.json();
        if(!r.ok)return reply({message:d.code==='P0001'?d.message:
          ['22007','22008'].includes(d.code)?'Informe datas válidas.':recording?'Não foi possível registrar a conferência.':'Não foi possível consultar o fechamento financeiro.'},r.status>=500?503:400);
        return reply(d);
      }
      if(['cash_list','cash_detail'].includes(b.action)&&[b.page,b.movement_page].some(n=>n!=null&&(!Number.isSafeInteger(n)||n<0||n>1000000)))return reply({message:'Página inválida.'},400);
      const actions=['account','cash_list','cash_detail','cash_open','cash_close','payment','reverse_payment','supply','withdrawal','split','occupants','report'];
      if(!actions.includes(b.action)||(!writable&&!['account','cash_list'].includes(b.action))||
        (b.action==='report'&&(!manageCatalog||!products.some(p=>p.family==='GESTAO'))))
        return reply({message:'Operação não autorizada.'},403);
      if(b.action==='reverse_payment'&&!manageCatalog)return reply({message:'Estorno restrito à gestão.'},403);
      if(['payment','reverse_payment','supply','withdrawal','cash_open','cash_close'].includes(b.action)&&!uuid(b.request_id))
        return reply({message:'Identificador da operação obrigatório.'},400);
      if(['supply','withdrawal','reverse_payment'].includes(b.action)&&(typeof b.notes!=='string'||!b.notes.trim()))
        return reply({message:'Justificativa obrigatória.'},400);
      if(b.action==='cash_detail'&&!uuid(b.session))return reply({message:'Sessão inválida.'},400);
      // O executor é exclusivamente o titular da sessão autenticada.
      const financeData=Object.fromEntries(Object.entries(b).filter(([key])=>
        !/^(?:p_)?(?:actor|actor_id|actor_name|operator|operator_id|operator_snapshot|user_id|profile_id|opened_by|closed_by|created_by|organization_id|unit_id)$/i.test(key)));
      const response=await fetch(`${base}/rest/v1/rpc/nexus_hotel_finance`,{
        method:'POST',headers:{...headers,'Content-Type':'application/json'},
        body:JSON.stringify({p_org:context.organization_id,p_unit:unit,p_actor:user.id,p_action:b.action,p_data:financeData}),
        cache:'no-store'
      });
      const result=await response.json();
      if(!response.ok){console.error('hotel finance RPC',b.action,result.code);return reply({message:result.code==='P0001'?result.message:
        result.code==='23505'?'Operação já registrada. Atualize a conta.':
        result.code==='22P02'?'Informe um valor monetário válido.':
        result.code==='42P10'&&b.action==='cash_open'?'A abertura do caixa está indisponível por uma inconsistência na configuração do banco.':
        'Operação financeira indisponível.'},400);}
      if(result.entries?.length&&b.action==='cash_detail'){
        const [session]=await rows(`nexus_hotel_cash_sessions?${filter}&id=eq.${encodeURIComponent(b.session)}&select=id`);
        if(!session)return reply({message:'Sessão indisponível.'},404);
        const snapshots=await rows(`nexus_hotel_cash_entries?${filter}&session_id=eq.${b.session}&select=id,actor,operator_snapshot&id=in.(${result.entries.map(e=>encodeURIComponent(e.id)).join(',')})`);
        const byId=new Map(snapshots.map(row=>[row.id,row]));
        if(result.entries.some(e=>!byId.has(e.id)))return reply({message:'Movimentação indisponível nesta unidade.'},409);
        result.entries=await operators(result.entries.map(e=>({...e,...byId.get(e.id)})));
      }
      if(result.sessions){
        const sessions=await operators(result.current_session?[...result.sessions,result.current_session]:result.sessions);
        if(result.current_session)result.current_session=sessions.pop();
        result.sessions=sessions.map(row=>({...row,closing_name:closingName(row)}));
      }
      return reply({...result,writable,manage:manageCatalog, ...(result.sessions?{operatorId:user.id}:{})});
    }
    if(kind==='catalog') {
      try {
        if(request.method==='GET') return reply({...await catalog('list',q.get('featureItems')==='1'?{kind:'room_feature'}:{}),units,writable:manageCatalog,canDelete:manageCatalog});
        const b=await request.json();
        if(!manageCatalog||request.headers.get('origin')!==new URL(request.url).origin||!['create','edit','disable','enable','delete'].includes(b.action)||['guests','rooms','rates'].includes(b.kind)) return reply({message:'Operação não autorizada.'},403);
        return reply(await catalog(b.action,b));
      } catch(e){return reply({message:e.message},400);}
    }
    if(request.method==='PATCH' && ['guests','rooms','rates'].includes(kind)) {
      const b=await request.clone().json();
      if(['disable','enable','delete'].includes(b.action)) {
        if(!manageCatalog||request.headers.get('origin')!==new URL(request.url).origin)return reply({message:'Operação não autorizada.'},403);
        try{return reply(await catalog(b.action,{kind,id:b.id}));}catch(e){return reply({message:e.message},400);}
      }
    }
    if(kind==='sales'){
      if(request.method!=='POST')return reply({units,unit,manageCatalog});
      const input=await request.json();
      if(!input||JSON.stringify(input).length>80000)return reply({message:'Confira o tamanho e os dados da proposta.'},400);
      if(['settings','configure'].includes(input.op)&&!manageCatalog)return reply({message:'Configuração comercial restrita à gestão.'},403);
      delete input._operator;
      if(['list','save','transition','configure','refresh','convert','wait','receive','refund'].includes(input.op))input._operator=(await directory([user.id])).get(user.id)||null;
      const response=await fetch(base+'/rest/v1/rpc/nexus_hotel_sales',{method:'POST',cache:'no-store',
        headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({p_org:context.organization_id,p_unit:unit,p_actor:user.id,p_data:input})});
      const data=await response.json();
      if(!response.ok&&data?.code==='P125B')return reply({preparation:JSON.parse(data.details),message:data.message},409);
      if(!response.ok){
        const errors={'23P01':'Período indisponível.','22P02':'Confira os valores e as identificações dos cadastros.',
          '22007':'Informe datas válidas.','22008':'Data fora do intervalo permitido.',
          '55P03':'Outra operação está em andamento. Repita sem alterar os dados.',
          '23505':'Conflito de versão. Consulte a Central antes de tentar novamente.',
          'PGRST202':'Confira a migração do Comercial no Supabase.'};
        return reply({message:data.code==='P0001'?data.message:errors[data.code]||'Não foi possível concluir a operação comercial. Código '+(data.code||response.status)},409);
      }
      return reply(data);
    }
    if(kind==='rates') {
      async function plans(action,data={}) {
        const r=await fetch(`${base}/rest/v1/rpc/${data.settingKind?'nexus_hotel_tariff_settings_manage':'nexus_hotel_tariff_plan'}`,{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({p_org:context.organization_id,p_unit:unit,p_actor:user.id,p_action:action,p_data:data.settingKind?{...data,kind:data.settingKind}:data}),cache:'no-store'});
        const d=await r.json(); if(!r.ok) throw Error(d.code==='23505'?'Já existe uma tarifa com esse nome.':d.code==='P0001'?d.message:'Não foi possível acessar as políticas tarifárias.'); return d;
      }
      if(request.method==='POST') {
        const b=await request.clone().json();
        if(b.tariffAction==='copy_matrix')return reply({message:'Licença insuficiente.'},403);
        if(b.tariffAction==='save_matrix'){
          if(!manageCatalog||request.headers.get('origin')!==new URL(request.url).origin)
            return reply({message:'Operação não autorizada.'},403);
          const r=await fetch(`${base}/rest/v1/rpc/nexus_hotel_save_matrix`,{
            method:'POST',headers:{...headers,'Content-Type':'application/json'},cache:'no-store',
            body:JSON.stringify({p_org:context.organization_id,p_unit:unit,p_actor:user.id,p_data:b})
          });
          const result=await r.json();
          return r.ok?reply(result):reply({message:result.code==='P0001'?result.message:'Não foi possível salvar a matriz.'},400);
        }
        if(b.tariffAction){
          if(!manageCatalog||request.headers.get('origin')!==new URL(request.url).origin||!['create','edit','enable','disable','delete'].includes(b.tariffAction))return reply({message:'Operação não autorizada.'},403);
          try{return reply(await plans(b.tariffAction,b));}catch(e){return reply({message:e.message},400);}
        }
      }
      const manage=manageCatalog;
      if(request.method==='GET') {
        const r=await fetch(`${base}/rest/v1/rpc/nexus_hotel_rates_bundle`,{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({p_org:context.organization_id,p_unit:unit,p_actor:user.id}),cache:'no-store'});
        const d=await r.json(); if(!r.ok)return reply({message:'Consulta tarifária indisponível.'},503);
        if(copyTier){
          const response=await fetch(base+'/rest/v1/rpc/nexus_hotel_profiles_manage',{method:'POST',headers:{...headers,'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({p_org:org,p_unit:unit,p_actor:user.id,p_data:{}})});
          if(!response.ok)return reply({message:'Confira a migração das políticas 11.2.'},409);
          d.profiles=(await response.json()).profiles.filter(p=>p.active);
        }
        return reply({...d,units,copyTier,copyScope,writable:manage,manageCatalog,canDelete:manageCatalog});
      }
      if(request.method!=='POST'||!manage||request.headers.get('origin')!==new URL(request.url).origin) return reply({message:'Operação não autorizada.'},403);
      const b=await request.json();
      const category=typeof b.category==='string'?b.category.trim():'';
      const nightly=String(b.nightly??'');
      if(!(await catalog('list')).items.some(c=>c.kind==='category'&&c.active&&c.name===category))return reply({message:'Selecione uma categoria ativa.'},400);
      if(!category||category.length>100||!/^\d{1,8}(\.\d{1,2})?$/.test(nightly)) return reply({message:'Categoria ou diária inválida.'},400);
      const r=await fetch(`${base}/rest/v1/nexus_hotel_rates?on_conflict=organization_id,unit_id,category`,{method:'POST',headers:{...headers,'Content-Type':'application/json',Prefer:'resolution=merge-duplicates,return=representation'},body:JSON.stringify({organization_id:profiles[0].organization_id,unit_id:unit,category,nightly:Number(nightly)}),cache:'no-store'});
      if(!r.ok)return reply({message:'Não foi possível salvar a tarifa.'},400);
      return reply({ok:true});
    }
    if(kind==='work'&&q.get('catalog')==='1'){
      const reading=request.method==='GET';
      if(!reading&&(!manageCatalog||request.headers.get('origin')!==new URL(request.url).origin))
        return reply({message:'Configuração restrita a administradores e gestores.'},403);
      const b=reading?{}:await request.json();
      const action=reading?'list':b.action;
      if(!['list','save','delete','activate','deactivate','seed'].includes(action))return reply({message:'Ação inválida.'},400);
      const r=await fetch(`${base}/rest/v1/rpc/nexus_hotel_work_catalog_manage`,{
        method:'POST',headers:{...headers,'Content-Type':'application/json'},cache:'no-store',
        body:JSON.stringify({p_org:context.organization_id,p_unit:unit,p_actor:user.id,p_action:action,p_data:b})
      });
      const d=await r.json();
      if(!r.ok)return reply({message:d.code==='P0001'?d.message:d.code==='23505'?'Já existe um registro com esse nome.':
        d.code==='23503'?'Cadastro vinculado. Desative-o para preservar os vínculos.':'Não foi possível concluir a operação de catálogo.'},400);
      if(reading&&manageCatalog){
        const seedResponse=await fetch(`${base}/rest/v1/nexus_hotel_work_catalog_seed?${filter}&select=unit_id&limit=1`,{headers,cache:'no-store'});
        if(!seedResponse.ok)return reply({message:'Não foi possível verificar a inicialização do catálogo.'},503);
        const seeded=(await seedResponse.json()).length>0;
        return reply({items:d,units,unit,manageCatalog,copyTier,seeded});
      }
      return reply(reading?{items:d,units,unit,manageCatalog}:d);
    }
    if(kind==='work'){
      const reading=request.method==='GET';
      if(!reading&&request.headers.get('origin')!==new URL(request.url).origin)
        return reply({message:'Origem inválida.'},403);
      const b=reading?Object.fromEntries(q):await request.json();
      const action=reading?(b.id?'history':'list'):b.action;
      if(!reading&&!writable) return reply({message:'Operação não autorizada.'},403);
      if(reading&&action==='history'&&!uuid(b.id))return reply({message:'Ordem inválida.'},400);
      if(!reading&&['save_type','delete_type','save_schedule','generate_cleaning','generate_preventive'].includes(action)&&!manageCatalog)return reply({message:'Configuração restrita à gestão.'},403);
      if(!reading&&['assign','approve','reject','cancel','reopen','release'].includes(action)&&!['CLIENT_ADMIN','MANAGER','SUPERVISOR'].includes(role))
        return reply({message:'Perfil sem autorização para esta ação.'},403);
      if(!reading&&action==='open_cleaning'){
        if(!['CLIENT_ADMIN','MANAGER','SUPERVISOR'].includes(role))return reply({message:'Perfil sem autorização para abrir limpeza.'},403);
        if(b.area!=='cleaning'||!uuid(b.room)||!uuid(b.type)||(b.assignee&&!uuid(b.assignee))||!['1','2','3','4'].includes(b.priority)||typeof b.description!=='string'||b.description.length>500)
          return reply({message:'Confira acomodação, tipo, prioridade e responsável.'},400);
        const res=await fetch(base+'/rest/v1/rpc/plenium_open_cleaning',{method:'POST',headers:{...headers,'Content-Type':'application/json'},cache:'no-store',
          body:JSON.stringify({p_org:context.organization_id,p_unit:unit,p_actor:user.id,p_data:b})});
        const out=await res.json();
        return res.ok&&out?.ok?reply(out):reply({message:out.code==='P0001'?out.message:out.code==='PGRST202'?'Aplique o SQL 11.5.8 de limpeza.':'Não foi possível abrir a limpeza. Atualize a fila.'},409);
      }
      if(!reading&&!['create','start','pause','finish','progress','approve','reject','cancel','assign','release','reopen','materials','provider','preview','save_type','delete_type','save_schedule','generate_cleaning','generate_preventive'].includes(action))
        return reply({message:'Operação de ordem não autorizada.'},403);
      if(!reading&&['start','pause','finish','progress','approve','reject','cancel','assign','release','reopen','materials','provider'].includes(action)){
        if(!uuid(b.id)||!['maintenance','cleaning'].includes(b.area))return reply({message:'Ordem inválida.'},400);
        const [order]=await rows(`nexus_hotel_work_orders?${filter}&area=eq.${b.area}&id=eq.${b.id}&select=room_id,assignee,checklist,status`);
        if(!order)return reply({message:'Ordem indisponível nesta unidade.'},404);
        if(role==='OPERATOR'&&order.assignee&&order.assignee!==user.id)return reply({message:'Ordem atribuída a outro usuário.'},403);
        if(action==='finish'&&(order.checklist||[]).some((step,i)=>step.required&&b.checks?.[i]!=='done'&&!(step.allow_na&&b.checks?.[i]==='na')))
          return reply({message:'Conclua os itens obrigatórios do checklist.'},409);
        if(action==='release'&&order.status!=='done')return reply({message:'Conclua a ordem antes da liberação.'},409);
      }

      if(!reading&&['create','preview'].includes(action)&&b.room&&uuid(b.room)){
        const [target]=await rows(`nexus_hotel_rooms?${filter}&id=eq.${b.room}&select=id`);
        if(!target)return reply({message:'Acomodação indisponível nesta unidade.'},404);
      }
      if(!reading&&b.room&&!uuid(b.room))return reply({message:'Acomodação inválida.'},400);
      if(!reading&&action==='create'){
        b.blocking=Boolean(b.room);
        delete b.schedule_id;
        if(b.area!=='maintenance')return reply({message:'Atividades de limpeza são originadas pelo fluxo operacional.'},400);
        if(!['CLIENT_ADMIN','MANAGER','SUPERVISOR'].includes(role))return reply({message:'Perfil sem autorização para abrir ordens.'},403);
        if(b.room&&(!Number.isFinite(Date.parse(b.block_from))||!Number.isFinite(Date.parse(b.block_until))||Date.parse(b.block_until)<=Date.parse(b.block_from)))return reply({message:'Informe o período de bloqueio da acomodação.'},400);
      }
      if(!reading&&action==='save_schedule'&&b.room)b.blocking=true;
      const response=await fetch(`${base}/rest/v1/rpc/nexus_hotel_work_manage`,{
        method:'POST',headers:{...headers,'Content-Type':'application/json'},cache:'no-store',
        body:JSON.stringify({p_org:context.organization_id,p_unit:unit,p_actor:user.id,p_action:action,p_data:b})
      });
      const result=await response.json();
      if(!response.ok) return reply({message:result.code==='P0001'?result.message:
        result.code==='23505'?'Já existe um registro para este vínculo.':
        ['23502','23514','22P02','22007'].includes(result.code)?'Confira os campos informados.':
        'Não foi possível concluir a operação.'},response.status>=500?503:400);
      if(reading&&action==='list'&&b.focus){
        if(!/^[a-f0-9-]{36}$/i.test(b.focus)||!['cleaning','maintenance'].includes(b.area))return reply({message:'Ordem inválida.'},400);
        const [record]=await rows(`nexus_hotel_work_orders?${filter}&area=eq.${b.area}&id=eq.${b.focus}&select=id,area,room_id,title,order_number,priority,assignee,responsible_names,location,planned_at,started_at,finished_at,block_from,block_until,details,checklist,status,inspection_required`);
        if(!record)return reply({message:'Ordem indisponível nesta unidade.'},404);
        const [room]=record.room_id?await rows(`nexus_hotel_rooms?${filter}&id=eq.${record.room_id}&select=name`):[];
        return reply({unit,people:result.people||[],timezone:result.timezone,writable:false,focused:{...(await responsible([record]))[0],room_name:room?.name}});
      }
      if(reading&&action==='list'&&b.area==='cleaning'){
        const priority=await fetch(base+'/rest/v1/rpc/nexus_hotel_preparation_priorities',{
          method:'POST',headers:{...headers,'Content-Type':'application/json'},cache:'no-store',
          body:JSON.stringify({o:context.organization_id,u:unit})
        }).catch(()=>null);
        result.preparation=priority?.ok?await priority.json():null;
      }
      if(reading&&action==='list'&&result.orders?.length){
        const ids=result.orders.map(x=>x.id).filter(uuid);
        const records=ids.length?await rows(`nexus_hotel_work_orders?${filter}&id=in.(${ids.join(',')})&select=id,responsible_names,block_from,block_until`):[];
        const byId=new Map(records.map(record=>[record.id,record]));
        result.orders=await responsible(result.orders.map(x=>({...x,...byId.get(x.id)})));
      }
      const history=Array.isArray(result)?result:result.history;
      if(reading&&action==='history'&&history?.length){
        const ids=history.map(x=>encodeURIComponent(x.id)).join(',');
        const records=await rows(`nexus_hotel_work_events?order_id=eq.${b.id}&id=in.(${ids})&select=id,actor,operator_snapshot,nexus_hotel_work_orders!inner(organization_id,unit_id)&nexus_hotel_work_orders.organization_id=eq.${org}&nexus_hotel_work_orders.unit_id=eq.${unit}`);
        const labels=await operators(records);
        for(const e of history)e.actor_name=labels.find(x=>String(x.id)===String(e.id))?.actor_name||'Operador histórico não identificado';
      }
      return reply({...(Array.isArray(result)?{history:result}:result),units,unit,writable,manageCatalog,copyTier,
        supervisor:['CLIENT_ADMIN','MANAGER','SUPERVISOR'].includes(role)});
    }
    if(kind==='operations'&&request.method==='GET'&&q.get('incidents')==='1'){
      const response=await fetch(`${base}/rest/v1/rpc/nexus_hotel_incidents_list`,{
        method:'POST',headers:{...headers,'Content-Type':'application/json'},cache:'no-store',
        body:JSON.stringify({p_org:context.organization_id,p_unit:unit,p_actor:user.id})
      });
      const result=await response.json();
      if(!response.ok)return reply({message:'Não foi possível consultar as ocorrências.'},response.status>=500?503:400);
      const page=Number(q.get('page')||0),room=q.get('incidentRoom');
      if(!Number.isSafeInteger(page)||page<0||page>1000000||room&&!/^[a-f0-9-]{36}$/i.test(room))return reply({message:'Filtro inválido.'},400);
      const choices=[];
      for(let offset=0;;offset+=500){
        const batch=await rows(`nexus_hotel_rooms?${filter}&select=id,name&order=name,id&limit=500&offset=${offset}`);
        choices.push(...batch);if(batch.length<500)break;
      }
      if(room&&!choices.some(r=>r.id===room))return reply({message:'Acomodação indisponível.'},404);
      const history=await rows(`nexus_hotel_room_events?select=id,room_id,action,created_at,operation_detail,actor,operator_snapshot,nexus_hotel_rooms!inner(name,organization_id,unit_id)&nexus_hotel_rooms.organization_id=eq.${org}&nexus_hotel_rooms.unit_id=eq.${unit}&action=in.(room_incident,maintenance_progress,resolve_incident)&order=created_at.desc,id.desc&limit=31&offset=${page*30}${room?'&room_id=eq.'+room:''}`);
      const ids=history.slice(0,30).map(e=>e.id);
      const links=ids.length?await rows(`nexus_hotel_work_orders?${filter}&select=id,incident_id,order_number,title,area,status,room_id,block_from,block_until&incident_id=in.(${ids.join(',')})`):[];
      const events=(await operators(history.slice(0,30))).map(({nexus_hotel_rooms,...e})=>({...e,room_name:nexus_hotel_rooms.name,orders:links.filter(x=>x.incident_id===e.id&&x.room_id===e.room_id)}));
      return reply({...result,events,choices:naturalRooms(choices),more:history.length>30,units,unit,writable});
    }
    if(kind==='operations'&&request.method==='GET'&&q.get('roomHistory')){
      const room=q.get('roomHistory');
      if(!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(room))return reply({message:'Acomodação inválida.'},400);
      const page=Number(q.get('page')||0);
      if(!Number.isSafeInteger(page)||page<0||page>10000)return reply({message:'Página inválida.'},400);
      const scoped=await rows(`nexus_hotel_rooms?${filter}&id=eq.${room}&select=id&limit=1`);
      if(!scoped.length)return reply({message:'Acomodação não localizada.'},404);
      const entries=await rows(`nexus_hotel_work_events?select=id,action,detail,created_at,actor,operator_snapshot,nexus_hotel_work_orders!inner(id,title,area,room_id,organization_id,unit_id)&nexus_hotel_work_orders.organization_id=eq.${org}&nexus_hotel_work_orders.unit_id=eq.${encodeURIComponent(unit)}&nexus_hotel_work_orders.room_id=eq.${room}&order=created_at.desc,id.desc&limit=31&offset=${page*30}`);
      return reply({events:(await operators(entries.slice(0,30))).map(e=>({id:e.id,action:e.action,detail:e.detail,created_at:e.created_at,actor_name:e.actor_name,order_title:e.nexus_hotel_work_orders?.title,area:e.nexus_hotel_work_orders?.area})),more:entries.length>30});
    }
    if(kind==='operations') {
      if(request.method!=='GET' && (request.headers.get('origin')!==new URL(request.url).origin)) return reply({message:'Operação não autorizada.'},403);
      const b=request.method==='GET'?{include_checkout:q.get('history')==='1',compact_guests:q.get('compactGuests')==='1'}:await request.json();
      if(!hotel&&request.method!=='GET'&&(!['quote','quote_options','reserve','cancel','room_detail'].includes(b.action)||b.immediate))return reply({message:'Ação exclusiva de Hotelaria.'},403);
      if(request.method!=='GET'&&!writable&&!['service_history','room_detail'].includes(b.action))
        return reply({message:'Operação não autorizada.'},403);
      if(request.method!=='GET'){
        const actions=['room_detail','quote_options','quote','reserve','cancel','checkin','checkout','quote_extension','extend','transfer_room','adjust_schedule','initialize','cleaning','release','service_history','consume','reverse_service','room_incident','maintenance_progress','resolve_incident'];
        if(!actions.includes(b.action))return reply({message:'Ação indisponível no portal.'},403);
        if(['quote_options','quote','reserve'].includes(b.action)&&['offer','offer_number','offer_id','offerId','budget_id','proposal_id','approved_policy','commercial_id'].some(k=>b[k]!=null))
          return reply({message:'Utilize a conversão de orçamento no Comercial.'},400);
        if(b.action==='cancel'&&(b.confirmed!==true||typeof b.reason!=='string'||!b.reason.trim()||b.reason.length>500))
          return reply({message:'Confirme e justifique o cancelamento.'},400);
        if(['room','reservation','edit_reservation','destination','entry','guest'].some(k=>b[k]!=null&&b[k]!==''&&!uuid(b[k])))
          return reply({message:'Identificação inválida.'},400);
        if(b.rate_override===true&&!manageCatalog)return reply({message:'Diária manual não autorizada.'},403);
        if(['reserve','quote','quote_options'].includes(b.action)&&(!validDate(b.arrival)||!validDate(b.departure)||b.arrival>=b.departure))
          return reply({message:'Período inválido.'},400);
      }
      if(b.action==='reverse_service'&&!['CLIENT_ADMIN','MANAGER','SUPERVISOR'].includes(role))return reply({message:'Estorno não autorizado.'},403);
      if(['checkin','checkout','cancel','extend','quote_extension','transfer_room','consume','reverse_service','adjust_schedule','service_history'].includes(b.action)){
        if(!uuid(b.reservation))return reply({message:'Reserva inválida.'},400);
        const [stay]=await rows(`nexus_hotel_reservations?${filter}&id=eq.${b.reservation}&select=room_id,status,departure,guest_id`);
        if(!stay||b.room&&b.room!==stay.room_id)return reply({message:'Reserva indisponível nesta acomodação.'},404);
        b.room=stay.room_id;
        if(b.action==='checkin'){
          const [g]=await rows(`nexus_hotel_guests?${filter}&id=eq.${stay.guest_id}&select=id,registration_state`);
          if(g?.registration_state!=='complete')return reply({message:'Complete o cadastro do hóspede antes do check-in.',guestId:g?.id},409);
        }
        if(['quote_extension','extend'].includes(b.action)&&(!validDate(b.departure)||b.departure<=stay.departure))return reply({message:'A prorrogação exige saída posterior.'},400);
      }
      if(b.action==='reserve'&&b.immediate===true&&uuid(b.guest)){
        const [g]=await rows('nexus_hotel_guests?'+filter+'&id=eq.'+b.guest+'&select=id,registration_state');
        if(g?.registration_state!=='complete')return reply({message:'Complete o cadastro antes da entrada imediata.',guestId:g?.id},409);
      }
      if(b.action==='consume'&&!uuid(b.request_id))return reply({message:'Identificador da operação obrigatório.'},400);
      if(['reserve','quote'].includes(b.action)){
        b.rate_override=b.rate_override===true;
        if(!b.rate_override){delete b.nightly;delete b.override_reason;}
        else if(typeof b.override_reason!=='string'||!b.override_reason.trim()||!String(b.nightly??'').trim()||!Number.isFinite(Number(b.nightly))||Number(b.nightly)<0)
          return reply({message:'Informe o valor da diária manual e a justificativa.'},400);
        if(b.daily_variant!=null&&(typeof b.daily_variant!=='string'||b.daily_variant.length>100))
          return reply({message:'Modalidade de diária inválida.'},400);
      }
      if(b.action==='checkout'){
        if(!uuid(b.reservation))return reply({message:'Reserva inválida.'},400);
        const account=await fetch(base+'/rest/v1/rpc/nexus_hotel_finance',{method:'POST',headers:{...headers,'Content-Type':'application/json'},cache:'no-store',
          body:JSON.stringify({p_org:context.organization_id,p_unit:unit,p_actor:user.id,p_action:'account',p_data:{reservation:b.reservation}})});
        if(!account.ok)return reply({message:'Não foi possível validar o saldo.'},409);
        const {balance}=await account.json();
        if(!/^[0]+([.]0+)?$/.test(String(balance)))return reply({message:'Confira o saldo devedor antes do check-out.'},409);
      }
      delete b._operator;
      if(b.action==='reserve'&&b.immediate===true)b._operator=(await directory([user.id])).get(user.id)||null;
      if(b.action==='adjust_schedule'){
        if(!['early','late'].includes(b.kind)||typeof b.reason!=='string'||!b.reason.trim()||b.reason.length>500||
          !/^([01]\d|2[0-3]):[0-5]\d$/.test(b.time)||b.preview!==true&&!/^[a-f0-9]{32}$/.test(b.confirmation))
          return reply({message:'Informe horário e justificativa e confira o valor antes de confirmar.'},400);
        b._operator=(await directory([user.id])).get(user.id)||null;
      }
      const transfer=b.action==='transfer_room';
      const rpc=transfer?'nexus_hotel_transfer_room':'nexus_hotel_operate';
      const args={p_org:profiles[0].organization_id,p_unit:unit,p_actor:user.id,p_data:b};
      if(!transfer)args.p_action=request.method==='GET'?'list':b.action;
      const r=await fetch(`${base}/rest/v1/rpc/${rpc}`,{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(args),cache:'no-store'});
      const d=await r.json();
      if(!r.ok&&d?.code==='P125B')return reply({preparation:JSON.parse(d.details),message:d.message},409);
      if(!r.ok)return reply({message:d.code==='23P01'?'Período indisponível.':d.code==='P0001'?d.message:['22P02','22007','22008','22003'].includes(d.code)?'Informe datas e valores válidos.':'Falha ao consultar o servidor de hospedagem.'},r.status>=500?503:400);
      if((!b.action&&d.rooms?.length)||(b.action==='room_detail'&&d.room)){
        const list=b.action?[d.room]:d.rooms;
        const ids=[...new Set(list.map(r=>r.id).filter(uuid))],stored=[];
        for(let i=0;i<ids.length;i+=50)
          stored.push(...await rows('nexus_hotel_rooms?'+filter+'&select=id,floor&id=in.('+ids.slice(i,i+50).join(',')+')'));
        const floors=manageCatalog?(await catalog('list').catch(()=>null))?.items||[]:[];
        const adjusted=withFloors(list,stored,floors);
        if(b.action)d.room=adjusted[0];else{
          d.rooms=adjusted;
        }
      }
      // A cotação devolve room como UUID. Somente os objetos do mapa recebem retenções.
      const roomRecords=[d.room,...(Array.isArray(d.rooms)?d.rooms:[])].filter(room=>room&&typeof room==='object'&&uuid(room.id));
      if(roomRecords.length&&hotel&&['ECO','INTEGRA'].includes(hotel.plan)&&units.some(u=>u.id===unit)){
        const res=await fetch(base+'/rest/v1/rpc/nexus_hotel_hold_windows',{method:'POST',cache:'no-store',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({o:context.organization_id,u:unit})});
        if(res.ok){
          const holds=await res.json();
          for(const room of roomRecords)room.holds=holds.filter(h=>h.room===room.id);
        }else if(!b.action||b.action==='room_detail')return reply({message:'Falha ao consultar pré-reservas. Confira a migração 11.2.3.'},409);
      }
      if(online&&units.some(u=>u.id===unit)&&roomRecords.some(r=>r.holds?.length)){
        try{
        const active=await rows('nexus_hotel_online_requests?org=eq.'+org+'&unit=eq.'+unit+'&state=in.(holding,pending)&expires=gt.'+encodeURIComponent(new Date().toISOString())+'&select=state,manual:terms->>manualHold,linked_guest,room,arrival,departure,expires,variant:terms->>label'+(writable?',guest:person->>name':''));
        await decorate(active,"linked_guest");
        attachOnline(roomRecords,active);
        }catch{d.identityUnavailable=true}
      }
      if(b.action==='room_detail'&&hotel&&writable&&uuid(b.room)&&d.room?.id===b.room&&Array.isArray(d.reservations)){
        try{
          const pending=await rows('nexus_hotel_reservations?'+filter+'&room_id=eq.'+b.room+'&status=eq.reserved&actual_checkin_at=is.null&order=departure.asc&select=id,room_id,guest_id,arrival,departure,status,tariff_total,occupancy_snapshot');
          const known=new Set(d.reservations.map(x=>x.id));
          d.room.unresolvedBookings=pending.filter(x=>!known.has(x.id));
        }catch{d.room.unresolvedBookings=null;}
      }
      if(Array.isArray(d.reservations)){
        try{await decorate([...d.reservations,...(d.room?.unresolvedBookings||[])],'guest_id')}catch{d.identityUnavailable=true}
        if(!b.action||b.action==='room_detail'){
          const bookings=[...d.reservations,...(d.room?.unresolvedBookings||[])].filter(x=>uuid(x.id));
          try{
            for(let i=0;i<bookings.length;i+=60){
              const batch=bookings.slice(i,i+60);
              const scope='?org=eq.'+org+'&unit=eq.'+encodeURIComponent(unit)+'&reservation=in.('+batch.map(x=>x.id).join(',')+')&select=reservation';
              const [web,sales]=await Promise.all([rows('nexus_hotel_online_requests'+scope),rows('nexus_hotel_offers'+scope+'&state=eq.converted')]);
              attachOrigins(batch,web,sales);
            }
          }catch{d.originUnavailable=true}
        }
        // Falha de consulta de nomes não deve converter uma gravação confirmada em erro.
        await resolveScheduleOperators(d.reservations,ids=>directory(ids).catch(()=>new Map()));
        if(hotel&&writable&&['ECO','INTEGRA'].includes(hotel.plan)){
          try{
            const ids=[...new Set(d.reservations.filter(r=>r.status==='reserved'&&uuid(r.id)).map(r=>r.id))], states=new Map();
            for(let i=0;i<ids.length;i+=40){
              const entries=await rows('plenium_precheckin_map?org=eq.'+org+'&unit=eq.'+unit+'&reservation=in.('+ids.slice(i,i+40).join(',')+')&select=reservation,state');
              for(const entry of entries)states.set(entry.reservation,entry.state);
            }
            for(const r of d.reservations)if(r.status==='reserved')r.precheckin_state=states.get(r.id)||'none';
          }catch{/* Não interromper a operação caso a migração ainda não esteja instalada. */}
        }
      }
      return reply({...d,units,writable,unit,canComplete,rateOverride:manageCatalog,canPrecheckin:!!hotel&&writable&&['ECO','INTEGRA'].includes(hotel.plan),canOpenWork:!!hotel&&['CLIENT_ADMIN','MANAGER','SUPERVISOR'].includes(role),canReverseService:['CLIENT_ADMIN','MANAGER','SUPERVISOR'].includes(role)});
    }
    if(kind==='guests'&&request.method==='GET'&&q.get('formOnly')==='1'){
      if(!writable)return reply({message:'Perfil sem permissão de cadastro.'},403);
      const classification=manageCatalog?await catalog('list'):null;
      return reply({units,writable,manageCatalog,classifications:classification?.items||[]});
    }
    if(request.method==='GET') {
      const page=Number(q.get('page')||0); if(!Number.isSafeInteger(page)||page<0||page>100000) return reply({message:'Página inválida.'},400);
      const term=(q.get('search')||'').trim().slice(0,160).replace(/[*,()%"\\]/g,' '); const doc=term.replace(/[^a-zA-Z0-9]/g,'');
      const search=kind==='guests'&&term?`&or=(name.ilike.*${encodeURIComponent(term)}*${doc?`,cpf.ilike.*${doc}*,rg.ilike.*${doc}*,document.ilike.*${doc}*`:''})`:'';
      const state=kind==='guests'&&q.get('status')!=='all'?`&active=eq.${q.get('status')!=='inactive'}`:'';
      async function roomPage(){
        const rooms=[];
        for(let offset=0;;offset+=500){
          const block=await rows('nexus_hotel_rooms?'+filter+'&select=*&order=id&limit=500&offset='+offset);
          rooms.push(...block);
          if(block.length<500)break;
        }
        return naturalRooms(rooms).slice(page*100,page*100+101);
      }
      const [data,classification,features]=await Promise.all([kind==='rooms'?roomPage():rows(`${table}?${filter}${state}${search}&select=*&order=name.asc,id.asc&limit=101&offset=${page*100}`),catalog('list'),kind==='rooms'?catalog('list',{kind:'room_feature'}):null]);
      return reply({items:kind==="rooms"?withFloors(data.slice(0,100),[],classification.items):data.slice(0,100),more:data.length>100,units,copyTier,copyScope,writable,manageCatalog,canDelete:manageCatalog,classifications:classification.items,...(features?{featureItems:features.items}:{}),limit:license.limits.quartos});
    }
    if(!writable) return reply({message:'Perfil sem permissão de edição.'},403);
    if(request.headers.get('origin')!==new URL(request.url).origin) return reply({message:'Origem inválida.'},403);
    const b=await request.json();
    const clean=(v,max)=>typeof v==='string'?v.trim().slice(0,max):'';
    const name=clean(b.name,160); if(!name) return reply({message:'Informe o nome.'},400);
    let payload={name};
    if(kind==='guests') {const email=clean(b.email,254); if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return reply({message:'E-mail inválido.'},400); const cpf=clean(b.cpf,30).replace(/\D/g,'');if(cpf&&(!/^\d{11}$/.test(cpf)||/^(\d)\1{10}$/.test(cpf)||[9,10].some(n=>{let sum=0;for(let i=0;i<n;i++)sum+=Number(cpf[i])*(n+1-i);return ((sum*10)%11)%10!==Number(cpf[n])})))return reply({message:'CPF inválido.'},400);
      payload={...payload,email:email||null,phone:clean(b.phone,40)||null,cpf:cpf||null,rg:clean(b.rg,60).replace(/[.\s/-]/g,'').toUpperCase()||null,document:cpf||clean(b.document,60)||null,birth_date:b.birth_date||null,capture_channel_id:b.capture_channel_id||null};for(const k of ['cep','street','address_number','complement','district','city','uf','country','nationality','passport'])payload[k]=clean(b[k],160)||null;}
    else {const capacity=Number(b.capacity),category=clean(b.category,100); if(!category||!Number.isInteger(capacity)||capacity<1||capacity>100) return reply({message:'Informe categoria e capacidade válida.'},400);payload={...payload,category,capacity,accommodation_type:clean(b.accommodation_type,100),occupancy_type:clean(b.occupancy_type,100),floor:clean(b.floor,100)}; if(!payload.accommodation_type||!payload.occupancy_type||!payload.floor)return reply({message:"Selecione todas as classificações."},400);}
    if(kind==='guests'&&request.method==='PATCH'){
      for(const field of Object.keys(payload))if(field!=='name'&&!(field in b)&&!(field==='document'&&'cpf' in b))delete payload[field];
    }
    if(kind==='rooms'&&'room_features' in b){
      if(!Array.isArray(b.room_features)||b.room_features.length>30||b.room_features.some(item=>
        !item||typeof item.id!=='string'||!/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.test(item.id)||
        !Number.isInteger(item.quantity)||item.quantity<1||item.quantity>100))
        return reply({message:'Selecione até 30 tipos de item e informe quantidades de 1 a 100.'},400);
      payload.room_features=b.room_features.map(({id,quantity})=>({id,quantity}));
    }
    if(kind==='guests'){
      const finish=b.complete_registration===true;
      if(!manageCatalog&&!(canComplete&&finish&&uuid(b.stay)))return reply({message:'Cadastro restrito à gestão.'},403);
      if(!['POST','PATCH'].includes(request.method)||request.method==='PATCH'&&!uuid(b.id))return reply({message:'Cadastro inválido.'},400);
      if((request.method==='POST'||Object.hasOwn(b,'phone'))&&!validContact(name,b.phone))return reply({message:'Informe o nome e telefone com DDD.'},400);
      if(b.cpf&&!documentKey({cpf:b.cpf}))return reply({message:'CPF inválido.'},400);
      if(b.issuer){if(!/^[a-zA-Z]{2}$/.test(b.issuer))return reply({message:'Use duas letras para o emissor.'},400);payload.issuer=b.issuer.toUpperCase()}
      if(b.doc_kind){
        if(!['passport','foreign'].includes(b.doc_kind))return reply({message:'Tipo de documento inválido.'},400);
        payload.doc_kind=b.doc_kind;
      }
      const r=await fetch(base+'/rest/v1/rpc/p21_save',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({a:user.id,o:context.organization_id,u:unit,gid:request.method==='PATCH'?b.id:null,d:payload,stay:b.stay||null,finish})});
      const guest=await r.json();
      return r.ok?reply({ok:true,guest}):reply({message:guest.code==='P0001'?guest.message:'Confira o documento e os vínculos da unidade.'},409);
    }
    let path=table, method=request.method;
    if(method==='PATCH'){if(!/^[0-9a-f-]{36}$/i.test(b.id||''))return reply({message:'Registro inválido.'},400);path+=`?${filter}&id=eq.${encodeURIComponent(b.id)}`;payload.updated_at=new Date().toISOString();}
    else if(kind==='rooms'){path='rpc/nexus_hotel_room_create_with_features';payload={p_org:profiles[0].organization_id,p_unit:unit,p_actor:user.id,p_name:name,p_category:payload.category,p_capacity:payload.capacity,p_limit:license.limits.quartos,p_type:payload.accommodation_type,p_occupancy:payload.occupancy_type,p_floor:payload.floor,p_features:payload.room_features||[]};}
    else payload={...payload,organization_id:profiles[0].organization_id,unit_id:unit};
    const r=await fetch(`${base}/rest/v1/${path}`,{method,headers:{...headers,'Content-Type':'application/json',Prefer:'return=representation'},body:JSON.stringify(payload),cache:'no-store'});
    const data=await r.json();
    if(!r.ok)return reply({message:data.code==='23505'?'Registro duplicado nesta unidade.':data.code==='P0001'&&kind==='rooms'?data.message:'Não foi possível salvar o cadastro.'},r.status===409?409:400);
    if(method==='PATCH'&&(!Array.isArray(data)||data.length!==1))return reply({message:'Registro não encontrado.'},404);
    return reply({ok:true,...(kind==='guests'?{guest:Array.isArray(data)?data[0]:data}: {})});
  } catch {return reply({message:"Não foi possível consultar a contratação."},503);}
}

async function handle(request){
  const start=performance.now(); let last=start; const timings=[];
  const mark=name=>{const now=performance.now();timings.push(`${name};dur=${(now-last).toFixed(1)}`);last=now;};
  const response=await execute(request,mark);
  mark('operation'); timings.push(`total;dur=${(performance.now()-start).toFixed(1)}`);
  response.headers.set('Server-Timing',timings.join(', '));
  return response;
}
export const GET=handle;
export const POST=handle;
export const PATCH=handle;
