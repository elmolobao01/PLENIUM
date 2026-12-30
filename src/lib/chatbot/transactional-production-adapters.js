import {tenantText} from './tenant-context.mjs';
import {tenantMedia} from './tenant-multimodal.mjs';
import {resolveWhatsAppToken} from './human-transport.mjs';
import {mediaReply} from './media-messages.mjs';
import { commercialGuidance, guidanceKind } from './gemini-guidance.js';
import { operationalGemini } from './gemini-operational.js';
import { commercialMemory } from './commercial-memory.js';
import { norm } from '../commercial/portfolio.js';
import { INSTITUTIONAL_ORG, institutionalCatalogReply, commercialContinuation, humanEntry, resumeEntry } from './institutional-catalog.js';
// Production-bound Supabase reader for the transactional chatbot.
// Deliberately excludes claim, reserve, finalize, finish and Meta sending.
// The executor remains locked until explicit approval for financial/send actions.
import {menuReply} from './service-menu.mjs';
import { selectChatbotReply } from './plan-response-router.js';
import { operationalGate } from './automation-state.mjs';
import { checkHumanPauseBeforeMetaSend } from './human-pause-send-guard.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DIGITS = /^\d{5,30}$/;
const PHONE = /^\d{7,20}$/;
const valid = j => UUID.test(j?.id || '') && UUID.test(j?.organization_id || '') &&
  UUID.test(j?.source_event_id || '') && DIGITS.test(j?.phone_number_id || '') &&
  PHONE.test(j?.contact_phone || '') && typeof j?.message_id === 'string' && j.message_id.length > 0;

export function createTransactionalProductionReader({
  supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL,
  serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY,
  fetchImpl = fetch, production=false,
  pauseCheck = production ? operationalGate : checkHumanPauseBeforeMetaSend,
} = {}) {
  if (!supabaseUrl || !serviceRoleKey || !supabaseUrl.startsWith('https://')) {
    throw new Error('supabase_reader_unavailable');
  }
  const base = supabaseUrl.replace(/\/$/, '');
  const headers = { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}` };
  const read = async (table, params) => {
    const url = new URL(`${base}/rest/v1/${table}`);
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
    const res = await fetchImpl(url.toString(), { method: 'GET', headers, cache: 'no-store' });
    if (!res.ok) throw new Error(`read_${table}_${res.status}`);
    const rows = await res.json();
    if (!Array.isArray(rows) || rows.length > 2) throw new Error(`invalid_${table}_rows`);
    return rows;
  };
  const one = async (table, params) => {
    const rows = await read(table, { ...params, limit: '2' });
    if (rows.length > 1) throw new Error(`ambiguous_${table}`);
    return rows[0] || null;
  };
  const contractActive = async (org, plan) => {
    const res = await fetchImpl(`${base}/rest/v1/rpc/nexus_chatbot_has_active_contract`, {
      method: 'POST', cache: 'no-store',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_organization_id: org, p_plan_code: plan }),
    });
    if (!res.ok) return false;
    return (await res.json()) === true;
  };
  const loadJob = async row => {
    if (!UUID.test(row?.job_id || '') || !UUID.test(row?.organization_id || '') ||
        !UUID.test(row?.source_event_id || '')) throw new Error('invalid_claim_identity');
    const job = await one('nexus_chatbot_inbound_jobs', {
      select: 'id,organization_id,phone_number_id,contact_phone,message_id,source_event_id,state',
      id: `eq.${row.job_id}`,
    });
    if (!job || !valid(job) || job.organization_id !== row.organization_id ||
        job.source_event_id !== row.source_event_id || job.state !== 'processing') {
      throw new Error('claimed_job_identity_mismatch');
    }
    return job;
  };
  const revalidate = async job => {
    if (!valid(job)) return { allow: false, reason: 'invalid_job_identity' };
    try {
      const org = `eq.${job.organization_id}`;
      if(production){
        const state=await pauseCheck({organizationId:job.organization_id,phoneNumberId:job.phone_number_id,contactPhone:job.contact_phone,fetchImpl,supabaseUrl:base,serviceRoleKey});
        if(state?.allow!==true)return {allow:false,reason:state?.reason||'pause_guard_db_error'};
      }
      const [event, connection, config, wallet, existing] = await Promise.all([
        one('nexus_whatsapp_webhook_events', {
          select: 'id,organization_id,phone_number_id,event_payload', id: `eq.${job.source_event_id}`,
        }),
        one('nexus_meta_whatsapp_connections', {
          select: 'organization_id,phone_number_id,portal_mode,connection_status,credential_reference',
          organization_id: org, phone_number_id: `eq.${job.phone_number_id}`,
        }),
        one('nexus_chatbot_configs', {
          select: 'active,assistant_name,welcome_message,closing_message,faq,service_menu,media_messages', organization_id: org,
        }),
        one('nexus_chatbot_message_wallets', {
          select: 'plan_code,cycle_start,cycle_end,included_remaining,prepaid_remaining', organization_id: org,
        }),
        one('nexus_chatbot_outbound_operations', {
          select: 'id,status', idempotency_key: `eq.chatbot:inbound:${job.organization_id}:${job.phone_number_id}:${job.message_id}`,
        }),
      ]);
      if (existing) return { allow: false, reason: 'outbound_operation_exists' };
      if (!event || event.organization_id !== job.organization_id ||
          event.phone_number_id !== job.phone_number_id) return { allow: false, reason: 'source_event_mismatch' };
      const messages = (event.event_payload?.entry || [])
        .flatMap(e => e.changes || [])
        .filter(c => c.field === 'messages' && c.value?.metadata?.phone_number_id === job.phone_number_id)
        .flatMap(c => c.value?.messages || [])
        .filter(m => m?.id === job.message_id && m?.from === job.contact_phone);
      if (messages.length !== 1) return { allow: false, reason: 'source_message_ambiguous' };
      if (!connection || ['paused','detached'].includes(connection.portal_mode) || connection.connection_status !== 'active' || !connection.credential_reference)
        return { allow: false, reason: 'connection_inactive' };
      if (!config?.active) return { allow: false, reason: 'chatbot_inactive' };
      if (!wallet || !['CHATBOT_BASIC', 'CHATBOT_AI'].includes(wallet.plan_code))
        return { allow: false, reason: 'wallet_missing' };
      if (!(await contractActive(job.organization_id, wallet.plan_code)))
        return { allow: false, reason: 'contract_inactive' };
      const today = new Date().toISOString().slice(0, 10);
      if (!(wallet.cycle_start <= today && today < wallet.cycle_end &&
        (wallet.included_remaining > 0 || wallet.prepaid_remaining > 0)))
        return { allow: false, reason: 'wallet_unavailable' };
      const message = messages[0];
      const expiresAt=Number(message.timestamp)*1000+86400000;
      if(production&&(!Number.isFinite(expiresAt)||expiresAt<=Date.now()||expiresAt>Date.now()+86400000))return {allow:false,reason:'window_expired'};
      const institutional = job.organization_id === INSTITUTIONAL_ORG && job.phone_number_id === '1453993444467017' && wallet.plan_code === 'CHATBOT_AI';
      const interactive=message.type === 'interactive';
      const option=interactive?(message.interactive?.list_reply?.id||message.interactive?.button_reply?.id):null;
      const body=message.type==='text'?message.text?.body:option;
      if(typeof body!=='string') {
        const reply=mediaReply(message.type,config.media_messages);
        if (!reply) return {allow:false,reason:'unsupported_message_type'};
        const pause = await pauseCheck({organizationId:job.organization_id,phoneNumberId:job.phone_number_id,contactPhone:job.contact_phone,fetchImpl,supabaseUrl:base,serviceRoleKey});
        if (!pause?.allow) return {allow:false,reason:pause?.reason || 'human_pause_unavailable'};
        if (production) {
          const res=await fetchImpl(`${base}/rest/v1/rpc/nexus_chatbot_media_gate`,{method:'POST',headers:{...headers,'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({p_job:job.id,p_org:job.organization_id,p_channel:job.phone_number_id,p_contact:job.contact_phone})});
          if(!res.ok) return {allow:false,reason:'media_gate_unavailable'};
          if(await res.json()!==true) return {allow:false,reason:'media_cooldown'};
        }
        const aiReply=production&&!institutional&&wallet.plan_code==='CHATBOT_AI'?await tenantMedia({job,message,config,base,headers,fetchImpl,resolveToken:resolveWhatsAppToken}):null;
        if(aiReply) return {allow:true,expiresAt,reply:aiReply,response_type:'ai',response_engine:'ai',humanRequested:false,routing:{subject:null,intent:'media_ai',option:null}};
        return {allow:true,expiresAt,reply,response_type:'media_fallback',response_engine:'rules',humanRequested:false,routing:{subject:null,intent:'media_fallback',option:null}};
      }
      const intent=body.startsWith('pl:')?body:norm(body);
      const selectedMenu=!institutional&&!interactive?menuReply(config,body):null;
      const routing={subject:selectedMenu?.subject||(message.type==='text'?body.slice(0,200):null),intent,option};
      // Opt-in routing uses a tenant-owned policy; the institutional menu keeps its original IDs.
      const policy=await read('nexus_chatbot_team_policy',{org:`eq.${job.organization_id}`,select:'settings',limit:'1'}).catch(err=>{if(production)throw err;return []});
      if(!institutional && (production||policy.length)){
        const routedEvent=await one("nexus_chatbot_routes_v3",{org,channel:"eq."+job.phone_number_id,source:"eq."+job.message_id,select:"kind"});
        if(routedEvent && routedEvent.kind!=="context")return {allow:false,reason:"handoff_already_registered"};
      }
      const rules=policy?.[0]?.settings?.rules;
      const match=Array.isArray(rules)&&rules.filter(rule=>rule.active!==false&&typeof routing[rule.field]==='string'&&routing[rule.field].trim().toLowerCase()===rule.value?.trim().toLowerCase()).sort((a,b)=>(a.priority??100)-(b.priority??100))[0];
      const routed=match?.human===true;
      const humanRequested=selectedMenu?.type==="human_requested"||intent==="atendente"||(intent==="whatsapp externo"&&policy?.[0]?.settings?.mode==="hybrid"&&policy[0].settings.fallback?.includes("choice"))||(institutional&&humanEntry(intent))||Boolean(routed)||(!institutional&&message.type==='text'&&humanEntry(intent));
      if(interactive&&!humanRequested&&(!institutional||!body.startsWith('pl:')))return {allow:false,reason:'unsupported_message_type'};
      let memory=null;
      if(!humanRequested && institutional && process.env.CHATBOT_COMMERCIAL_MEMORY_ENABLED==='true'){
        try { memory=await commercialMemory({job,message:body,base,headers,fetchImpl}); }
        catch {
          // Never overwrite a proposal that could not be read.
          if(!['oi','ola','menu principal','pl:home'].includes(intent))return {allow:false,reason:'commercial_memory_unavailable'};
        }
      }
      const catalog = humanRequested ? {type:'human_requested',reply:institutional?'Sua solicitação foi encaminhada à equipe de atendimento da PLENIUM. Aguarde um atendente por aqui.':'Sua solicitação de atendimento foi registrada. Aguarde um atendente por aqui.'} :
        selectedMenu || memory?.result || (institutional&&(resumeEntry(intent)||body==='pl:resume') ? commercialContinuation(memory?.state) : null) || (institutional ? await institutionalCatalogReply({ organizationId: job.organization_id, planCode: wallet.plan_code, config, message: body, base, headers, fetchImpl }) : null);
      let result = catalog ? { ...catalog, allow: true, engine: 'rules' } : await selectChatbotReply({
        planCode: wallet.plan_code, config, message: body,
      });
      // Only the official institutional number may use the bounded classifier.
      // Check human pause before spending provider quota; final guard remains intact.
      if (institutional && message.type === 'text' && result?.reason === 'ai_not_authorized_or_budget_exhausted' && process.env.CHATBOT_GEMINI_OPERATIONAL_ENABLED === 'true') {
        const prePause = await pauseCheck({organizationId:job.organization_id,phoneNumberId:job.phone_number_id,contactPhone:job.contact_phone,fetchImpl,supabaseUrl:base,serviceRoleKey});
        if (!prePause?.allow) return {allow:false,reason:prePause?.reason || 'human_pause_unavailable'};
        const ai = await operationalGemini({job,planCode:wallet.plan_code,config,message:body,base,headers,fetchImpl});
        if (ai) result = {...ai,options:commercialContinuation(memory?.state).options};
      }
      if (institutional && (result?.reason === 'ai_not_authorized_or_budget_exhausted' || result?.type === 'fallback')) {
        result = { ...commercialContinuation(memory?.state,true), allow:true, engine:'rules' };
      }
      if(production&&!institutional&&result?.reason==='ai_not_authorized_or_budget_exhausted'){
        const prePause=await pauseCheck({organizationId:job.organization_id,phoneNumberId:job.phone_number_id,contactPhone:job.contact_phone,fetchImpl,supabaseUrl:base,serviceRoleKey});
        if(!prePause?.allow)return {allow:false,reason:prePause?.reason||'human_pause_unavailable'};
        const reply=wallet.plan_code==='CHATBOT_AI'&&message.type==='text'&&!humanRequested?await tenantText({job,config,message:body,base,headers,fetchImpl}):null;
        result=reply?{allow:true,engine:'ai',type:'ai',reply}:await selectChatbotReply({planCode:'CHATBOT_BASIC',config,message:body});
      }
      if (result?.allow !== true) {
        return { allow: false, reason: result?.reason || 'response_unavailable' };
      }
      const pause = await pauseCheck({
        organizationId: job.organization_id,
        phoneNumberId: job.phone_number_id,
        contactPhone: job.contact_phone,
        fetchImpl, supabaseUrl: base, serviceRoleKey,
      });
      if (!pause?.allow) return { allow: false, reason: pause?.reason || 'human_pause_unavailable' };
      // Optional public-fixture guidance; never changes commercial state or prices.
      const kind = institutional && !humanRequested && message.type === 'text' ? guidanceKind(result) : null;
      if (kind) {
        const phrase = await commercialGuidance({job,planCode:wallet.plan_code,config,kind,base,headers,fetchImpl,audit:details=>console.info('gemini_commercial_guidance',details)});
        if (phrase && result.reply.length + phrase.length + 2 <= (result.options?.length ? 1024 : 4096)) {
          result = {...result, reply: phrase + '\n\n' + result.reply, engine:'ai'};
        }
      }
      if(institutional) console.info('gemini_commercial_response',{response_engine:result.engine,commercial_intent:kind||'other',gemini_enabled:process.env.CHATBOT_GEMINI_OPERATIONAL_ENABLED==='true'});
      return { allow: true, expiresAt, reply: result.reply, response_type: result.type, response_engine: result.engine, options: institutional ? result.options : undefined, commercialHandoff: institutional ? result.commercialHandoff : undefined, humanRequested, routing, commercialContext: !humanRequested && memory && Array.isArray(result.proposalCodes) ? {revision:memory.state.revision,codes:result.proposalCodes,profile:memory.profile} : undefined };
    } catch {
      return { allow: false, reason: 'revalidation_unavailable' };
    }
  };
  // No additional I/O. Uses the validated response, never invokes IA here.
  const selectReply = async (_job, validated) => {
    if (validated?.allow !== true || typeof validated.reply !== 'string' ||
        !validated.reply.trim() || !['rules', 'ai'].includes(validated.response_engine)) {
      return { allow: false, reason: 'validated_response_missing' };
    }
    return { allow: true, engine: validated.response_engine, reply: validated.reply };
  };
  return Object.freeze({ loadJob, revalidate, selectReply });
}

// No executable send/financial adapter is exported. Do not add write methods
// without an explicit activation decision and an end-to-end controlled pilot.
export const TRANSACTIONAL_PRODUCTION_EXECUTION_ENABLED = false;
