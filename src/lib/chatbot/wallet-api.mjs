import {master,PLATFORM,OPERATION,sameOrigin} from '../auth/master-context.js';
import {validLease} from '../auth/portal-lease.js';
import {db,diagnosis} from './meta-commercial.mjs';
import {parameters,usage} from './wallet-orders.mjs';
const get=path=>db(path,undefined,'GET');
const out=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
const fail=(message,status=403)=>out({message},status);
async function portal(req){
 const token=req.cookies.get("nexus_portal_access_token")?.value;
 if(!token||!await validLease(token))return;
 const r=await fetch(process.env.NEXT_PUBLIC_SUPABASE_URL+'/auth/v1/user',{headers:{apikey:process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,Authorization:'Bearer '+token},cache:'no-store'});
 if(!r.ok)return;
 const user=await r.json();
 if(!/^[a-f0-9-]{36}$/i.test(user.id))return;
 const profiles=await get('nexus_user_profiles?active=eq.true&user_id=eq.'+user.id+'&select=profile,organization_id&limit=2');
 const org=profiles[0]?.organization_id;
 if(profiles.length!==1||profiles[0].profile!=='CLIENT_ADMIN'||!org||[PLATFORM,OPERATION].includes(org))return;
 if((await get('nexus_organizations?select=id&status=eq.active&id=eq.'+org)).length!==1)return;
 return {user,organizationId:org};
}
export async function walletApi(req,root){
 try{
 const ctx=root?await master(req.cookies):await portal(req);
 if(!ctx||(root&&ctx.organizationId!==PLATFORM))return fail('Acesso restrito ao administrador autorizado.');
 const org=ctx.organizationId;
 const enabled=process.env.CHATBOT_WALLET_ORDERS_ENABLED==='true';
 const billing=enabled&&process.env.FINANCE_ENVIRONMENT==='production'&&process.env.FINANCE_PRODUCTION_ENABLED==='true'&&process.env.FINANCE_PORTAL_ENABLED==='true';
 if(req.method==='POST'){
  if(!sameOrigin(req)||!req.headers.get('content-type')?.startsWith('application/json'))return fail('Origem inválida.');
  const args=parameters(await req.json(),ctx.user.id,org,root);
  if(!args)return fail('Confira os dados informados.',400);
  if(!enabled||args.p_action==='schedule'&&!billing)return fail('Operação indisponível neste ambiente.');
  try{
   if(args.p_action==='complete'&&!billing){
    const [order]=await get('nexus_chatbot_orders?select=quantity&id=eq.'+args.p_id);
    if(order?.quantity!==0)return fail('Liberação financeira desabilitada.');
   }
   if(args.p_action==='schedule'){
    const {validClient}=await import('../finance/service.mjs');
    const [o]=await get('nexus_chatbot_orders?select=client_id&id=eq.'+args.p_id);
    const [c]=await get('nexus_clients?select=legal_name,document_number,document_type&id=eq.'+o.client_id);
    if(!validClient(c))return fail('Regularize o cadastro financeiro do cliente.',409);
   }
   const status=await db('rpc/nexus_chatbot_process_order',args);
   return out({status});
  }catch{return fail('Atualize a lista. Confira o contrato, o ciclo, o pagamento e as solicitações em aberto antes de tentar novamente.',409)}
 }
 const page=Math.min(10000,Math.max(0,parseInt(new URL(req.url).searchParams.get('page'),10)||0));
 const filter=root?'':'&organization_id=eq.'+org;
 const cols='id,quantity,amount_cents,status,created_at,updated_at,reason,credit_cents,title_id'+(root?',organization_id,client_id':'');
 const raw=await get('nexus_chatbot_orders?select='+cols+filter+'&order=created_at.desc,id.desc&limit=21&offset='+page*20);
 const orders=raw.slice(0,20);
 const ids=orders.map(o=>o.title_id).filter(Boolean);
 const payments=ids.length?await get('nexus_finance_titles?select=id,status,client_id'+(root?'':',client:nexus_clients!inner(organization_id)&client.organization_id=eq.'+org)+'&environment=eq.production&id=in.('+ids.join(',')+')'):[];
 const clients=root&&orders.length?await get('nexus_clients?select=id,legal_name,organization_id&id=in.('+orders.map(o=>o.client_id).join(',')+')'):[];
 const data={enabled,billing,page,more:raw.length>20,orders:orders.map(({title_id,...o})=>({...o,
  client:clients.find(c=>c.id===o.client_id&&c.organization_id===o.organization_id)?.legal_name,
  payment:payments.find(t=>t.id===title_id&&(!root||t.client_id===o.client_id))?.status}))};
 if(root)return out(data);
 const [wallet,history,channels,open]=await Promise.all([
  get('nexus_chatbot_message_wallets?select=plan_code,monthly_allowance,included_remaining,prepaid_remaining,cycle_start,cycle_end'+filter),
  get('nexus_chatbot_message_ledger?select=created_at,event_kind,wallet_source,quantity'+filter+'&order=created_at.desc,id.desc&limit=21&offset='+page*20),
  get('nexus_meta_whatsapp_connections?select=phone_number_id,display_phone_number'+filter),
  get('nexus_chatbot_orders?select=id'+filter+'&status=in.(requested,scheduled)&limit=1')
 ]);
 const w=wallet.length===1?usage(wallet[0]):null;
 const active=w?.active&&await db('rpc/nexus_chatbot_has_active_contract',{p_organization_id:org,p_plan_code:w.plan_code})===true;
 const states=await Promise.all(channels.map(async c=>({number:c.display_phone_number,state:(await diagnosis(org,c.phone_number_id)).state})));
 return out({...data,w,active:!!active,open:!!open.length,states,history:history.slice(0,20),more:data.more||history.length>20});
 }catch{return fail('Não foi possível consultar a carteira. Verifique o acesso e a migração da carteira.',503)}
}
