export async function digest(token) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2,"0")).join("");
}
export async function leaseRpc(name, body) {
  const base=process.env.NEXT_PUBLIC_SUPABASE_URL, key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base || !key) throw Error("Session service unavailable");
  const r=await fetch(`${base}/rest/v1/rpc/nexus_portal_${name === "claim" || name === "touch" ? name + "_v2" : name}`,{method:"POST",headers:{apikey:key,Authorization:`Bearer ${key}`,"Content-Type":"application/json"},body:JSON.stringify(body),cache:"no-store"});
  if (!r.ok) { console.error("Portal lease RPC failed", name, r.status); throw Error("Session service unavailable"); }
  return await r.json() === true;
}
export async function validLease(token) {
  if (!token) return false;
  const base=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base || !key) throw Error("Session service unavailable");
  const hash=await sessionHash(token);
  if (!hash) return false;
  const r=await fetch(`${base}/rest/v1/nexus_portal_sessions?select=expires_at&token_hash=eq.${hash}&limit=1`,{headers:{apikey:key,Authorization:`Bearer ${key}`},cache:"no-store"});
  if (!r.ok) throw Error("Session service unavailable");
  return Date.parse((await r.json())?.[0]?.expires_at)>Date.now();
}

export function claims(token) {
  try { const part=token.split('.')[1]; return JSON.parse(atob(part.replace(/-/g,'+').replace(/_/g,'/'))); } catch { return {}; }
}
export async function sessionHash(token) {
  const {session_id,sub}=claims(token);
  if (!/^[0-9a-f-]{36}$/i.test(session_id||'') || !/^[0-9a-f-]{36}$/i.test(sub||'')) return null;
  return digest(`portal:${sub}:${session_id}`);
}
export function needsRefresh(token) { return !(claims(token).exp > Date.now()/1000+120); }
export async function refreshPortal(token,refresh) {
  if (!refresh || !await validLease(token)) return {status:401};
  const base=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const r=await fetch(`${base}/auth/v1/token?grant_type=refresh_token`,{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({refresh_token:refresh}),cache:'no-store'});
  if (!r.ok) return {status:r.status===400||r.status===401?401:503};
  const data=await r.json();
  if (!data.access_token||!data.refresh_token||await sessionHash(data.access_token)!==await sessionHash(token)||!await validLease(data.access_token)) return {status:401};
  return {status:200,data};
}
export function setPortalTokens(response,data,remember) {
  const opts={httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/',maxAge:2592000};
  response.cookies.set('nexus_portal_access_token',data.access_token,opts);
  response.cookies.set('nexus_portal_refresh_token',data.refresh_token,{...opts,maxAge:2592000});
  for(const name of ['profile','organization']) if(data[name]) response.cookies.set(`nexus_portal_${name === "claim" || name === "touch" ? name + "_v2" : name}`,data[name],opts);
}

// Atomically replace only the lease belonging to the previous browser session.
export async function recoverLease(user, oldHash, newHash) {
  if (!/^[0-9a-f-]{36}$/i.test(user || '') || ![oldHash,newHash].every(h => /^[0-9a-f]{64}$/.test(h || ''))) return false;
  const base=process.env.NEXT_PUBLIC_SUPABASE_URL, key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base || !key) throw Error("Session service unavailable");
  const query=new URLSearchParams({user_id:`eq.${user}`,token_hash:`eq.${oldHash}`,expires_at:`gt.${new Date().toISOString()}`,select:'user_id'});
  const r=await fetch(`${base}/rest/v1/nexus_portal_sessions?${query}`,{method:'PATCH',headers:{apikey:key,Authorization:`Bearer ${key}`,'Content-Type':'application/json',Prefer:'return=representation'},body:JSON.stringify({token_hash:newHash,started_at:new Date().toISOString(),expires_at:new Date(Date.now()+2592000000).toISOString()}),cache:'no-store'});
  if (!r.ok) { console.error('Portal lease recovery failed',r.status); throw Error('Session service unavailable'); }
  const rows=await r.json();
  return Array.isArray(rows) && rows.length===1;
}
