import {db,verify,subscribed,synchronize} from "../../../../../lib/chatbot/meta-commercial.mjs";
import { validLease } from "../../../../../lib/auth/portal-lease.js";
import { createHmac, createHash, timingSafeEqual, randomBytes, createCipheriv } from "node:crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const redirectUri = "https://portal.pleniumgestao.com.br/api/integrations/meta/callback";
const reply = (message, status) => new Response(message, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
function validState(state, secret) {
  if (!secret || !state || state.length > 2048) return false;
  const parts = state.split(".");
  if (parts.length !== 3) return false;
  const [issuedAt, nonce, signature] = parts;
  if (!/^\d{10}$/.test(issuedAt) || !/^[a-zA-Z0-9_-]{16,128}$/.test(nonce) || !/^[a-f0-9]{64}$/.test(signature)) return false;
  const ts = Number(issuedAt) * 1000;
  if (!Number.isSafeInteger(ts) || ts > Date.now() + 60000 || Date.now() - ts > 600000) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(`${issuedAt}.${nonce}`).digest("hex"), "hex");
  const supplied = Buffer.from(signature, "hex");
  return expected.length === supplied.length && timingSafeEqual(expected, supplied);
}
function encryptionKey() {
  const encoded = process.env.META_CREDENTIAL_ENCRYPTION_KEY;
  if (!encoded || !/^[a-fA-F0-9]{64}$/.test(encoded)) return null;
  return Buffer.from(encoded, "hex");
}
function encrypt(value, key) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return { iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64"), ciphertext: ciphertext.toString("base64"), algorithm: "aes-256-gcm" };
}
export async function GET(request) { return complete(request, new URL(request.url).searchParams, false); }
export async function POST(request) {
  if (process.env.META_OAUTH_CONTROLLED_TEST_ENABLED !== "true" && process.env.META_COMMERCIAL_SIGNUP_ENABLED !== "true") return reply("Autorização desabilitada.", 403);
  if (request.headers.get("origin") !== new URL(request.url).origin) return reply("Origem inválida.", 403);
  let body; try { body = await request.json(); } catch { return reply("Solicitação inválida.", 400); }
  if(body?.cancel===true && typeof body.state==="string")return complete(request,new URLSearchParams({state:body.state,error:"cancelled"}),true);
  if (typeof body?.state !== "string" || typeof body?.code !== "string") return reply("Solicitação inválida.", 400);
  return complete(request, new URLSearchParams({ state: body.state, code: body.code }), true, body.signup);
}
async function complete(request, params, sdk, signup) {
  if (process.env.META_OAUTH_CONTROLLED_TEST_ENABLED !== "true" && process.env.META_COMMERCIAL_SIGNUP_ENABLED !== "true") return reply("Autorização desabilitada.", 403);
  const state = params.get("state");
  if (!validState(state, process.env.META_OAUTH_STATE_SECRET)) return reply("Solicitação inválida ou expirada.", 400);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const appId = process.env.META_APP_ID;
  const appSecret = process.env.META_APP_SECRET;
  const vaultKey = encryptionKey();
  // Do not consume OAuth state unless durable, encrypted storage is configured.
  // Report only configuration *names*, never their values, and only after a
  // correctly signed, unexpired OAuth state has been presented.
  const missing = [
    !url && "NEXT_PUBLIC_SUPABASE_URL",
    !key && "SUPABASE_SERVICE_ROLE_KEY",
    !appId && "META_APP_ID",
    !appSecret && "META_APP_SECRET",
    !vaultKey && "META_CREDENTIAL_ENCRYPTION_KEY (64 caracteres hexadecimais)",
  ].filter(Boolean);
  if (missing.length) {
    return reply(`Configuração OAuth incompleta ou inválida: ${missing.join(", ")}. Verifique o ambiente Production na Vercel.`, 503);
  }
  let userFilter = "";
  if (sdk) {
    const bearer = request.cookies.get("nexus_portal_access_token")?.value;
    const anon = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!bearer || !anon || !await validLease(bearer).catch(()=>false)) return reply("Sessão inválida.", 401);
    try {
      const auth = await fetch(`${url}/auth/v1/user`, { headers: { apikey: anon, Authorization: `Bearer ${bearer}` }, cache: "no-store" });
      if (!auth.ok) return reply("Sessão inválida.", 401);
      const user = await auth.json();
      if (!user.id) return reply("Sessão inválida.", 401);
      userFilter = `&initiated_by=eq.${encodeURIComponent(user.id)}`;
    } catch { return reply("Falha ao validar sessão.", 503); }
  }
  const digest = createHash("sha256").update(state).digest("hex");
  const headers = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", Prefer: "return=representation" };
  try {
    const commercial=process.env.META_COMMERCIAL_SIGNUP_ENABLED==="true";
    const modeFilter=commercial?(sdk?"&signup_mode=not.is.null":"&signup_mode=is.null"):"&signup_mode=is.null";
    // Conditional PATCH claims this one-time state before any exchange.
    const update = await fetch(`${url}/rest/v1/nexus_meta_oauth_sessions?state_digest=eq.${digest}${userFilter}${modeFilter}&status=eq.pending&expires_at=gt.${encodeURIComponent(new Date().toISOString())}&select=id,organization_id,initiated_by,signup_mode`, {
      method: "PATCH", headers, body: JSON.stringify({ status: params.has("error") ? "cancelled" : "consumed", consumed_at: new Date().toISOString() }), cache: "no-store"
    });
    if (!update.ok) return reply("Falha ao validar sessão de autorização.", 503);
    const rows = await update.json();
    if (!Array.isArray(rows) || rows.length !== 1) return reply("Autorização já utilizada, inexistente ou expirada.", 400);
    if (params.has("error")) return reply("Autorização cancelada. Retorne à PLENIUM.", sdk?200:400);
    const code = params.get("code");
    if (!code || code.length > 4096) return reply("Código de autorização ausente ou inválido.", 400);
    const tokenUrl = new URL("https://graph.facebook.com/v26.0/oauth/access_token");
    tokenUrl.searchParams.set("client_id", appId);
    tokenUrl.searchParams.set("client_secret", appSecret);
    if (!sdk) tokenUrl.searchParams.set("redirect_uri", redirectUri);
    tokenUrl.searchParams.set("code", code);
    const exchange = await fetch(tokenUrl, { method: "GET", cache: "no-store", signal: AbortSignal.timeout(12000) });
    if (!exchange.ok) {
      // Do not log the request URL, OAuth code, state, access tokens or Meta error messages.
      // Meta messages may contain identifiers; only numeric codes and a bounded type are safe.
      let details = {};
      try {
        const body = await exchange.json();
        const err = body && typeof body === "object" ? body.error : null;
        if (err && typeof err === "object") {
          if (Number.isSafeInteger(err.code)) details.code = err.code;
          if (Number.isSafeInteger(err.error_subcode)) details.subcode = err.error_subcode;
          if (typeof err.type === "string" && /^[A-Za-z_]{1,64}$/.test(err.type)) details.type = err.type;
        }
      } catch { /* Response may not be JSON. */ }
      console.error("meta_oauth_exchange_failed", { http_status: exchange.status, ...details });
      return reply("A Meta recusou a troca do código OAuth. Consulte o evento meta_oauth_exchange_failed nos logs da Vercel. Não reutilize esta autorização.", 502);
    }
    const token = await exchange.json();
    if (typeof token?.access_token !== "string" || !token.access_token || token.access_token.length > 16384) return reply("A Meta não retornou uma credencial válida.", 502);
    // Store encrypted credential as PENDING: WABA, phone ownership and embedded signup
    // completion still need independent validation before activation.
    const encrypted = encrypt(token.access_token, vaultKey);
    if(sdk && commercial){
      const {id,organization_id,initiated_by,signup_mode:mode}=rows[0];
      const {phone_number_id:phone,waba_id:waba}=signup||{};
      let asset;
      try { asset=await verify(token.access_token,waba,phone,mode); }
      catch{return reply("Não foi possível confirmar a conta, o número e a modalidade na Meta. Confira as permissões e reinicie.",422)}
      let revision;
      try{
        revision=await db("rpc/nexus_meta_request",{p_session:id,p_org:organization_id,p_actor:initiated_by,p_phone:phone,p_waba:waba,p_display:asset.display_phone_number,p_token:encrypted,p_ttl:Number.isInteger(token.expires_in)?token.expires_in:null,p_mode:mode});
      }catch{return reply("Não foi possível vincular o número. Confira o contrato e solicite a revisão do vínculo à PLENIUM.",409)}
      let ok=false, sync=null;
      try{
        await subscribed(waba,token.access_token,true); ok=true;
        if(mode==="coexistence")sync=await synchronize(phone,token.access_token);
      }catch{}
      await db("nexus_meta_whatsapp_connections?revision=eq."+revision+"&organization_id=eq."+organization_id+"&select=id",{webhook_verified_at:ok?new Date().toISOString():null,sync_result:sync},"PATCH");
      return reply(!ok?"Solicitação registrada. A inscrição na Meta requer revisão pela PLENIUM.":Object.values(sync||{}).includes("review")?"Solicitação registrada. A sincronização precisa de revisão.":"Autorização recebida. Aguarde a validação administrativa.",200);
    }
    const stored = await fetch(`${url}/rest/v1/nexus_meta_oauth_credentials`, {
      method: "POST", headers: { ...headers, Prefer: "return=minimal" }, cache: "no-store",
      body: JSON.stringify({ oauth_session_id: rows[0].id, organization_id: rows[0].organization_id, initiated_by: rows[0].initiated_by, encrypted_token: encrypted, token_type: typeof token.token_type === "string" ? token.token_type.slice(0, 50) : null, expires_in_seconds: Number.isSafeInteger(token.expires_in) && token.expires_in >= 0 ? token.expires_in : null, status: "pending_verification" })
    });
    if (!stored.ok) return reply("Autorização recebida, mas não foi possível armazenar a credencial com segurança. Reinicie o processo.", 503);
    if (sdk && signup && /^\d{1,30}$/.test(signup.waba_id) && /^\d{1,30}$/.test(signup.phone_number_id)) {
      const graph = await fetch(`https://graph.facebook.com/v26.0/${signup.waba_id}/phone_numbers?fields=id&limit=100`, { headers: { Authorization: `Bearer ${token.access_token}` }, cache: "no-store", signal: AbortSignal.timeout(12000) }).catch(() => null);
      const data = await graph?.json().catch(() => null);
      if (graph?.ok && Array.isArray(data?.data) && data.data.some(item => String(item.id) === signup.phone_number_id)) {
        return reply("Credencial armazenada e número confirmado na conta WhatsApp pela Meta. Vínculo e ativação ainda dependem de validação administrativa; nenhum envio ativado.", 200);
      }
      return reply("Credencial armazenada, mas não foi possível confirmar o número na conta WhatsApp. Nenhum envio ativado.", 200);
    }
    return reply("Autorização recebida com segurança. Conexão ainda pendente de validação da conta WhatsApp.", 200);
  } catch {
    return reply("Não foi possível concluir a autorização. Reinicie o processo.", 503);
  }
}
