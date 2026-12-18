import {buildWhatsAppAutomaticPayload} from './whatsapp-format.mjs';
import { randomUUID } from 'node:crypto';
import { registerCommercialHandoff } from './commercial-handoff.js';
import { saveCommercialMemory } from './commercial-memory.js';
// Real transport adapters, deliberately NOT connected to a route or scheduler.
// Caller must inject authorization and secrets. Importing this file has no side effects.
import { createTransactionalProductionReader } from './transactional-production-adapters.js';
import { processAlreadyClaimedBatch } from './transactional-batch-runner.js';
import { validateChatbotRpcPayload } from './transactional-rpc-contract.js';
import { createScopedClaimBatch } from './scoped-claim-adapter.js';
import {db,diagnosis} from "./meta-commercial.mjs";
import { operationalGate } from './automation-state.mjs';
import { checkHumanPauseBeforeMetaSend } from './human-pause-send-guard.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DIGITS = /^\d{7,20}$/;
const enabled = authorization => authorization?.approved === true && authorization?.pilot === true &&
  authorization?.financial_mutations === true && authorization?.meta_sends === true;

export function createTransactionalLiveAdapters({
  authorization, target, supabaseUrl, serviceRoleKey, fetchImpl = fetch,
  metaAccessToken, metaApiVersion = 'v23.0', allowedPhoneNumberIds = [], organizationId, phoneNumberId, pauseCheck, serializeSend = false,
} = {}) {
  // Fail closed at construction: no network or RPC call occurs here.
  const production=authorization?.production===true&&authorization.approved===true&&authorization.financial_mutations===true&&authorization.meta_sends===true&&serializeSend===true&&typeof target?.id==='string'&&target.id.length>0&&target.id.length<=255;
  if (!production && !enabled(authorization)) throw new Error('explicit_pilot_authorization_required');
  if (!supabaseUrl?.startsWith('https://') || !serviceRoleKey || !metaAccessToken ||
      !/^v\d+\.\d+$/.test(metaApiVersion) || !Array.isArray(allowedPhoneNumberIds) ||
      !allowedPhoneNumberIds.length || !allowedPhoneNumberIds.every(x => /^\d{5,30}$/.test(x)) ||
      !UUID.test(organizationId || '') || !/^\d{5,30}$/.test(phoneNumberId || '') ||
      allowedPhoneNumberIds.length !== 1 || allowedPhoneNumberIds[0] !== phoneNumberId) {
    throw new Error('live_adapter_configuration_invalid');
  }
  const base = supabaseUrl.replace(/\/$/, '');
  const checkPause = production ? operationalGate : (pauseCheck || checkHumanPauseBeforeMetaSend);
  const reader = createTransactionalProductionReader({ supabaseUrl, serviceRoleKey, fetchImpl, production, pauseCheck:checkPause });
  const headers = { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}`, 'Content-Type': 'application/json' };
  const rpc = async (operation, args) => {
    if (!validateChatbotRpcPayload(operation, args).valid) throw new Error(`invalid_${operation}_rpc_payload`);
    const names = { finish:'nexus_chatbot_inbound_finish',
      reserve:'nexus_chatbot_reserve_outbound', finalize:'nexus_chatbot_finalize_outbound' };
    const response = await fetchImpl(`${base}/rest/v1/rpc/${names[operation]}`, {
      method:'POST', headers, body:JSON.stringify(args), cache:'no-store',
    });
    if (!response.ok) throw new Error(`rpc_${operation}_${response.status}`);
    return response.json();
  };
  // Scoped RPC is the only claim path; the legacy global claim is never invoked.
  const scopedRpc = async (name, args) => {
    if (name !== 'nexus_chatbot_inbound_claim_scoped') throw new Error('unscoped_claim_forbidden');
    const response = await fetchImpl(`${base}/rest/v1/rpc/${name}`, {
      method:'POST', headers, body:JSON.stringify(args), cache:'no-store',
    });
    if (!response.ok) throw new Error(`rpc_scoped_claim_${response.status}`);
    return response.json();
  };
  const claimBatch = createScopedClaimBatch({ rpc:scopedRpc, organizationId, phoneNumberId });
  let commercialRevision;
  const humanPause = async job => {
    // Fresh validation immediately before reserve and send.
    if (job.organization_id !== organizationId || job.phone_number_id !== phoneNumberId)
      return { allow:false, reason:'pilot_scope_mismatch' };
    // Do NOT revalidate the wallet/outbound operation here: after reservation
    // the outbound operation necessarily exists, so that would block every send.
    if(production&&process.env.CHATBOT_COMMERCIAL_CHANNELS_ENABLED==="true"&&organizationId!=="11de735a-4dfb-4b8d-b817-bda83d6df03a"){
      const d=await diagnosis(organizationId,phoneNumberId);
      if(d.mode)commercialRevision={p_id:d.id,p_revision:d.revision};
      // A última unidade pode já estar reservada pela operação em curso.
      if(!d.id||(d.mode&&(!["ready","empty"].includes(d.block)||d.review!=="approved")))return {allow:false,reason:"connection_inactive"};
    }
    const checked = await checkPause({
      organizationId:job.organization_id, phoneNumberId:job.phone_number_id,
      contactPhone:job.contact_phone, fetchImpl, supabaseUrl:base, serviceRoleKey,
    });
    return checked?.allow === true ? { allow:true } : { allow:false, reason:checked?.reason || 'human_pause_unavailable' };
  };
  const transport = async (job, validated) => {
    if (job.organization_id !== organizationId || job.phone_number_id !== phoneNumberId ||
        !allowedPhoneNumberIds.includes(job.phone_number_id) || !DIGITS.test(job.contact_phone) ||
        typeof validated?.selected_reply !== 'string' || !validated.selected_reply.trim() ||
        validated.selected_reply.length > 4096) return { outcome:'rejected', error_code:'invalid_send_payload' };
    if(production && !(validated.expiresAt>Date.now()))return {outcome:"rejected",error_code:"window_expired"};
    const institutional=job.organization_id==='11de735a-4dfb-4b8d-b817-bda83d6df03a'&&job.phone_number_id==='1453993444467017';
    const payload=buildWhatsAppAutomaticPayload(validated.selected_reply,validated.options,institutional);
    // A timeout or malformed response is uncertain: NEVER retry automatically.
    const response = await fetchImpl(`https://graph.facebook.com/${metaApiVersion}/${job.phone_number_id}/messages`, {
      method:'POST', cache:'no-store', signal:AbortSignal.timeout(12000), headers:{ Authorization:`Bearer ${metaAccessToken}`, 'Content-Type':'application/json' },
      body:JSON.stringify({ messaging_product:'whatsapp', to:job.contact_phone, ...payload }),
    });
    const data = await response.json().catch(()=>null);
    const metaId = data?.messages?.[0]?.id;
    if (response.ok && typeof metaId === 'string' && metaId) return { outcome:'accepted', meta_message_id:metaId, sent:payload };
    if(data?.error?.code===190&&commercialRevision){
      await db("rpc/nexus_meta_review",{...commercialRevision,p_actor:null,p_action:"invalid",p_reason:null}).catch(()=>null);
    }
    // Meta HTTP errors are not assumed safe to retry or refund automatically.
    return { outcome:'uncertain', error_code:`meta_http_${response.status}` };
  };
  const send = async (job, validated) => {
    if (!serializeSend) return transport(job,validated);
    const lock=randomUUID();
    const gate=async action=>{
      const response=await fetchImpl(`${base}/rest/v1/rpc/nexus_chatbot_human_gate`,{
        method:'POST',headers,cache:'no-store',signal:AbortSignal.timeout(5000),
        body:JSON.stringify({p_org:organizationId,p_channel:phoneNumberId,p_contact:job.contact_phone,p_lock:lock,p_action:action}),
      });
      if(!response.ok)throw Error('automation_gate_unavailable');
      return await response.json()===true;
    };
    let acquired;
    try { acquired=await gate('automatic'); }
    catch {return {outcome:'rejected',error_code:'automation_gate_unavailable'};}
    if(!acquired)return {outcome:'rejected',error_code:'human_attendance_or_send_in_progress'};
    try {
      if(validated.humanRequested){
        const response=await fetchImpl(`${base}/rest/v1/rpc/nexus_chatbot_team_handoff`,{
          method:'POST',headers,cache:'no-store',signal:AbortSignal.timeout(5000),
          body:JSON.stringify({o:organizationId,c:phoneNumberId,p:job.contact_phone,l:lock,context:{...validated.routing,source:job.message_id}}),
        }).catch(()=>null);
        const queued=response?.ok?await response.json().catch(()=>null):null;
        if(!queued?.ok)return {outcome:'rejected',error_code:'human_queue_unavailable'};
        if(queued.message)validated={...validated,selected_reply:queued.message,options:undefined};
      }
      return await transport(job,validated);
    }
    finally {
      const released=await gate('release').catch(()=>false);
      if(released&&validated.humanRequested)await fetchImpl(`${base}/rest/v1/rpc/nexus_chatbot_dispatch`,{
        method:'POST',headers,cache:'no-store',signal:AbortSignal.timeout(5000),body:JSON.stringify({o:organizationId}),
      }).catch(()=>null);
    }
  };
  const jobAdapters = {
    revalidate: async job => {
      if (job.organization_id !== organizationId || job.phone_number_id !== phoneNumberId)
        return { allow:false, reason:'pilot_scope_mismatch' };
      return reader.revalidate(job);
    },
    selectReply: async (job,validated) => {
      const selected = await reader.selectReply(job,validated);
      if (!selected.allow || !validated.commercialHandoff) return selected;
      const guard=await humanPause(job);
      if(!guard.allow)return guard;
      return {...selected,reply:await registerCommercialHandoff({job,proposal:validated.commercialHandoff,base,headers,fetchImpl,originalReply:selected.reply})};
    }, humanPause,
    reserve: async (org,key) => rpc('reserve',{p_organization_id:org,p_idempotency_key:key}),
    finalize: async (id,outcome,metaId,errorCode,context) => {
      const args={p_operation_id:id,p_outcome:outcome,p_meta_message_id:metaId,p_error_code:errorCode};
      if(outcome!=='accepted'||!context?.sent)return rpc('finalize',args);
      if(!validateChatbotRpcPayload('finalize',args).valid)throw Error('invalid_finalize_rpc_payload');
      const response=await fetchImpl(`${base}/rest/v1/rpc/nexus_chatbot_finalize_automatic_history`,{
        method:'POST',headers,cache:'no-store',signal:AbortSignal.timeout(7000),
        body:JSON.stringify({p_operation_id:id,p_meta_id:metaId,p_job_id:context.jobId,p_payload:context.sent}),
      });
      if(!response.ok)throw Error('automatic_history_finalize_unavailable');
      return response.json();
    },
    finish: async (id,token,state,reason) => {
      const finished = await rpc('finish',{p_job_id:id,p_claim_token:token,p_state:state,p_reason:reason});
      if (finished !== true) throw new Error('inbound_finish_not_confirmed');
      return finished;
    },
    send,
    saveCommercialContext: (job,context) => saveCommercialMemory({job,context,base,headers,fetchImpl}),
  };
  const runPilotBatch = async ({ limit = 1 } = {}) => {
    if (!Number.isInteger(limit) || limit !== 1) throw new Error('pilot_limit_must_be_one');
    return processAlreadyClaimedBatch({ claimBatch: () => claimBatch(limit),
      loadJob:reader.loadJob, jobAdapters, limit });
  };
  if(production){
    const requestClaim=async()=>{
      const response=await fetchImpl(base+'/rest/v1/rpc/nexus_chatbot_claim_message',{
        method:'POST',headers,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(6000),
        body:JSON.stringify({o:organizationId,c:phoneNumberId,m:target.id,recover_id:target.recover||null})
      });
      if(!response.ok)throw Error('claim_message_unavailable');
      const rows=await response.json();
      if(!Array.isArray(rows)||rows.length>1||rows.some(r=>r.organization_id!==organizationId||(target.recover&&r.job_id!==target.recover)))throw Error('claim_mismatch');
      return rows;
    };
    const exactClaim=async()=>{
      for(const delay of [0,350,750,1500,2500]){
        if(delay)await new Promise(done=>setTimeout(done,delay));
        const rows=await requestClaim();
        if(rows.length!==1 || rows[0].job_id!==null || rows[0].claim_token!==null)return rows;
      }
      return [];
    };
    return Object.freeze({runMessage:()=>processAlreadyClaimedBatch({claimBatch:exactClaim,jobAdapters,limit:1,
      loadJob:async row=>{
        const job=await reader.loadJob(row);
        if(job.message_id!==target.id||job.phone_number_id!==phoneNumberId)throw Error('message_mismatch');
        return job;
      }})});
  }
  return Object.freeze({ runPilotBatch });
}
