import { resolveWhatsAppToken } from './human-transport.mjs';
import { createTransactionalLiveAdapters } from './transactional-live-adapters.js';

// Resolve the verified credential before claiming any job or reserving credit.
async function resolveInstitutionalToken(organizationId, phoneNumberId) {
  if (organizationId !== '11de735a-4dfb-4b8d-b817-bda83d6df03a' ||
      phoneNumberId !== '1453993444467017') throw new Error('scope');
  return resolveWhatsAppToken(organizationId, phoneNumberId, {
    id:'2c05f573-edd5-48a6-8813-05dcbfbcd9f9', waba:'1494371125908048',
  });
}

export async function runInstitutionalExecution() {
  // Independent, explicit operational approvals required. No default true values.
  if (process.env.CHATBOT_PILOT_EXECUTION_ENABLED !== 'true' ||
      process.env.CHATBOT_PILOT_FINANCIAL_MUTATIONS_APPROVED !== 'true' ||
      process.env.CHATBOT_PILOT_META_SENDS_APPROVED !== 'true')
    return {body:{mode:'pilot_locked',execution_enabled:false},status:423};
  const organizationId = process.env.CHATBOT_PILOT_ORGANIZATION_ID;
  const phoneNumberId = process.env.CHATBOT_PILOT_PHONE_NUMBER_ID;
  if (!organizationId || !phoneNumberId ||
      process.env.CHATBOT_INBOUND_QUEUE_ADMISSION_ENABLED !== 'true' ||
      !process.env.CHATBOT_INBOUND_ADMISSION_ALLOWED_PHONE_IDS?.split(',').map(x=>x.trim()).includes(phoneNumberId))
    return {body:{error:'pilot_scope_or_admission_not_configured'},status:423};
  let metaAccessToken;
  try {
    metaAccessToken = await resolveInstitutionalToken(organizationId, phoneNumberId);
  } catch {
    return {body:{error:'pilot_verified_credential_unavailable',execution_started:false},status:503};
  }
  try {
    const adapter = createTransactionalLiveAdapters({
      authorization:{approved:true,pilot:true,financial_mutations:true,meta_sends:true},
      organizationId, phoneNumberId, allowedPhoneNumberIds:[phoneNumberId],
      supabaseUrl:process.env.NEXT_PUBLIC_SUPABASE_URL,
      serviceRoleKey:process.env.SUPABASE_SERVICE_ROLE_KEY,
      metaAccessToken,
      serializeSend:true,
      metaApiVersion:process.env.META_GRAPH_API_VERSION || 'v26.0',
    });
    const result = await adapter.runPilotBatch({limit:1});
    return {body:{mode:'controlled_pilot',...result},status:200};
  } catch {
    return {body:{error:'pilot_execution_failed_requires_operator_review',automatic_retry_enabled:false},status:500};
  }
}
