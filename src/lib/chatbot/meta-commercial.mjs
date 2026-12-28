import {channelState} from './channel-state.mjs';

export async function db(path,body,method='POST',env=process.env) {
  const key=env.SUPABASE_SERVICE_ROLE_KEY;
  if(!key || !env.NEXT_PUBLIC_SUPABASE_URL?.startsWith('https://')) throw Error('configuration');
  const r=await fetch(env.NEXT_PUBLIC_SUPABASE_URL+'/rest/v1/'+path,{
    method,headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json',Prefer:'return=representation'},
    cache:'no-store',redirect:'error',signal:AbortSignal.timeout(6000),body:JSON.stringify(body)
  });
  if(!r.ok) throw Error('database');
  return r.json();
}
export function operational(org,phone,data,env=process.env){
  if(!data || data.block!=='ready') return data?.block || 'configuration';
  if(!data.mode) return channelState(org,phone,env);
  if(env.CHATBOT_COMMERCIAL_CHANNELS_ENABLED!=='true'||data.review!=='approved'||!data.webhook||data.credential!=='verified')return 'channel_disabled';
  if(!/^\d{5,30}$/.test(phone))return 'channel_disabled';
  return channelState(org,phone,{...env,CHATBOT_PRODUCTION_AUTO_ENABLED:env.CHATBOT_PRODUCTION_AUTO_ENABLED??'false',CHATBOT_INBOUND_ADMISSION_ALLOWED_PHONE_IDS:phone});
}
export async function diagnosis(org,phone,env=process.env,reviewOnly=false){
  try{
    const d=await db('rpc/nexus_meta_readiness',{p_org:org,p_phone:phone},'POST',env);
    if(!reviewOnly&&d?.id&&org!=="11de735a-4dfb-4b8d-b817-bda83d6df03a"){
      const [entry]=await db("nexus_meta_whatsapp_connections?select=portal_mode&organization_id=eq."+encodeURIComponent(org)+"&id=eq."+encodeURIComponent(d.id),undefined,"GET",env);
      if(!entry?.portal_mode)throw Error('connection');
      if(entry.portal_mode!=="normal")return {...d,block:entry.portal_mode,state:entry.portal_mode,sending_enabled:false};
    }
    const state=operational(org,phone,d,env);
    return {...d,state,sending_enabled:state==='ready'};
  }catch{return {state:'configuration',sending_enabled:false}}
}
export async function dispatchState(org,phone,env=process.env){
  if(env.CHATBOT_COMMERCIAL_CHANNELS_ENABLED!=='true'||org==='11de735a-4dfb-4b8d-b817-bda83d6df03a')return channelState(org,phone,env);
  const d=await diagnosis(org,phone,env);
  if(["paused","detached"].includes(d.state))return d.state;
  return d.mode ? d.state : d.id ? channelState(org,phone,env) : 'channel_disabled';
}
export async function graph(path,token,body){
  const version=process.env.META_GRAPH_API_VERSION||'v26.0';
  if(!/^v\d+\.\d+$/.test(version))throw Error('version');
  const r=await fetch('https://graph.facebook.com/'+version+'/'+path,{
    method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify(body),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(6500)
  });
  const data=await r.json();
  if(!r.ok||data.error)throw Error(data.error?.code===190?'invalid':'graph');
  return data;
}
export async function verify(token,waba,phone,mode,call=graph){
  if(![waba,phone].every(v=>typeof v==='string'&&/^\d{5,30}$/.test(v))||!['standard','coexistence'].includes(mode))throw Error('asset');
  const app=process.env.META_APP_ID;
  if(!app||!process.env.META_APP_SECRET)throw Error('configuration');
  const {data:t}=await call('debug_token?input_token='+encodeURIComponent(token),app+'|'+process.env.META_APP_SECRET);
  if(t?.is_valid!==true||String(t.app_id)!==app||t.type!=='SYSTEM_USER'||(t.expires_at>0&&t.expires_at*1000<=Date.now()))throw Error('invalid');
  for(const scope of ['whatsapp_business_management','whatsapp_business_messaging']){
    const grants=t.granular_scopes?.filter(x=>x.scope===scope);
    if(!t.scopes?.includes(scope)||(grants?.length&&!grants.some(x=>!x.target_ids||x.target_ids.includes(waba))))throw Error('permissions');
  }
  const [list,p]=await Promise.all([call(waba+'/phone_numbers?fields=id&limit=100',token),
    call(phone+'?fields=id,display_phone_number,is_on_biz_app,platform_type,status',token)]);
  if(!list.data?.some(x=>x.id===phone)||p.id!==phone||!p.display_phone_number)throw Error('asset');
  if(p.is_on_biz_app!==(mode==='coexistence')||p.platform_type!=='CLOUD_API')throw Error('mode');
  return p;
}
export async function subscribed(waba,token,install=false,call=graph){
  const path=waba+'/subscribed_apps';
  if(install&&(await call(path,token,{})).success!==true)throw Error('subscription');
  const list=await call(path,token);
  if(!list.data?.some(x=>String(x.whatsapp_business_api_data?.id||x.id)===process.env.META_APP_ID))throw Error('subscription');
}
export async function synchronize(phone,token,call=graph){
  const result={};
  await Promise.all(['smb_app_state_sync','history'].map(async sync_type=>{
    try{
      const r=await call(phone+'/smb_app_data',token,{messaging_product:'whatsapp',sync_type});
      result[sync_type]=r.request_id?'requested':'review';
    }catch{result[sync_type]='review'}
  }));
  return result;
}

// Revisão administrativa das conexões comerciais

export function productionBlocks(env = process.env) {
  return [
    [env.CHATBOT_COMMERCIAL_CHANNELS_ENABLED, "Canais comerciais desabilitados"],
    [env.CHATBOT_INBOUND_QUEUE_ADMISSION_ENABLED, "Fila de recebimento desabilitada"],
    [env.CHATBOT_PRODUCTION_AUTO_ENABLED, "Automação desabilitada"],
    [env.CHATBOT_PRODUCTION_FINANCIAL_MUTATIONS_APPROVED, "Débitos de franquia sem autorização"],
    [env.CHATBOT_PRODUCTION_META_SENDS_APPROVED, "Envios pela Meta sem autorização"],
  ].filter(([flag]) => flag !== "true").map(([, label]) => label);
}

export async function reviewDiagnostics(org, phone, read = db, inspect = diagnosis) {
  const d = await inspect(org, phone);
  if (!d.mode || !["pending", "suspended"].includes(d.review)) return d;
  const issues = productionBlocks();
  if (!d.revision || !d.id) issues.push("Atualize a solicitação");
  if (d.block === "inactive") issues.push("Organização inativa");
  if (!["verified","pending_verification"].includes(d.credential)) issues.push("Credencial inválida ou expirada");
  if (!d.webhook) issues.push("Valide a inscrição na Meta");
  const plan = ["CHATBOT_BASIC","CHATBOT_AI"].includes(d.plan);
  if (!plan) issues.push("Carteira sem plano reconhecido");
  if (!Number.isInteger(d.balance) || d.balance <= 0) issues.push("Saldo insuficiente ou indisponível");
  try {
    const filter = "&organization_id=eq." + encodeURIComponent(org) + "&limit=2";
    const [contract, wallets, configs] = await Promise.all([
      plan ? read("rpc/nexus_chatbot_has_active_contract",{p_organization_id:org,p_plan_code:d.plan}) : null,
      read("nexus_chatbot_message_wallets?select=plan_code,cycle_start,cycle_end"+filter,undefined,"GET"),
      read("nexus_chatbot_configs?select=active"+filter,undefined,"GET"),
    ]);
    if (plan && contract !== true) issues.push("Contrato ativo não confirmado");
    const today = new Date().toISOString().slice(0,10);
    if (wallets.length!==1 || wallets[0].plan_code!==d.plan ||
        !(wallets[0].cycle_start<=today && today<wallets[0].cycle_end))
      issues.push("Confira o ciclo da franquia");
    if (configs.length!==1 || configs[0].active!==true) issues.push("Habilite o chatbot no Portal do Cliente");
  } catch {
    issues.push("Não foi possível consultar os requisitos. Atualize a lista.");
  }
  return {...d, issues};
}
