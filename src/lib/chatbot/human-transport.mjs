import { createDecipheriv } from 'node:crypto';

export async function resolveWhatsAppToken(organizationId, phoneNumberId, expected) {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, '');
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const key = process.env.META_CREDENTIAL_ENCRYPTION_KEY;
  if (!base?.startsWith('https://') || !service || !/^[a-f0-9]{64}$/i.test(key || '')) throw new Error('configuration');
  const headers = {apikey:service, Authorization:`Bearer ${service}`};
  const lookup = async (table, params) => {
    const r = await fetch(`${base}/rest/v1/${table}?${new URLSearchParams(params)}`, {
      headers, cache:'no-store', redirect:'error', signal:AbortSignal.timeout(10000),
    });
    if (!r.ok) throw new Error('lookup');
    const rows = await r.json();
    if (!Array.isArray(rows) || rows.length !== 1) throw new Error('cardinality');
    return rows[0];
  };
  const c = await lookup('nexus_meta_whatsapp_connections', {
    select:'id,organization_id,phone_number_id,waba_id,portal_mode,connection_status,credential_reference',
    organization_id:`eq.${organizationId}`, phone_number_id:`eq.${phoneNumberId}`,
    connection_status:'eq.active', limit:'2',
  });
  if (c.portal_mode==="detached" || (expected && (c.id !== expected.id || c.waba_id !== expected.waba)) || c.organization_id !== organizationId ||
      c.phone_number_id !== phoneNumberId ||
      c.connection_status !== 'active' || !/^[a-f0-9-]{36}$/i.test(c.credential_reference || '')) throw new Error('connection');
  const cred = await lookup('nexus_meta_oauth_credentials', {
    select:'id,organization_id,status,encrypted_token', id:`eq.${c.credential_reference}`,
    organization_id:`eq.${organizationId}`, status:'eq.verified', limit:'2',
  });
  if (cred.id !== c.credential_reference || cred.organization_id !== organizationId || cred.status !== 'verified') throw new Error('credential');
  const e = cred.encrypted_token;
  if (e?.algorithm !== 'aes-256-gcm' || !['iv','tag','ciphertext'].every(k=>typeof e[k] === 'string')) throw new Error('envelope');
  const iv = Buffer.from(e.iv,'base64'), tag = Buffer.from(e.tag,'base64');
  if (iv.length !== 12 || tag.length !== 16) throw new Error('envelope');
  const decipher = createDecipheriv('aes-256-gcm', Buffer.from(key,'hex'), iv);
  decipher.setAuthTag(tag);
  const token = Buffer.concat([decipher.update(Buffer.from(e.ciphertext,'base64')),decipher.final()]).toString('utf8');
  if (!token || token.length > 16384 || /\s/.test(token)) throw new Error('token');
  return token;
}
