import {commercialScope} from '@/lib/operational/scope.mjs';
import { validLease, claims } from "@/lib/auth/portal-lease";
import { NextResponse } from "next/server";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

function token(request) { return request.cookies.get("nexus_portal_access_token")?.value || ""; }
function h(accessToken, extra = {}) { return { apikey: KEY, Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json", ...extra }; }
function json(message, status, extra = {}) { return NextResponse.json({ message, ...extra }, { status }); }

async function requester(accessToken) {
  const r = await fetch(`${URL}/rest/v1/nexus_user_profiles?user_id=eq.${encodeURIComponent(claims(accessToken).sub)}&select=organization_id,profile,active&limit=2`, { headers: h(accessToken), cache: "no-store" });
  const rows = r.ok ? await r.json() : [];
  return Array.isArray(rows)&&rows.length===1 ? rows[0] : null;
}

export async function GET(request) {
  try {
    const accessToken = token(request); const p = await validLease(accessToken).catch(()=>false) ? await requester(accessToken) : null;
    if (!p?.active) return json("Acesso não autorizado.", 403);
    const org = request.nextUrl.searchParams.get("organizationId") || p.organization_id;
    if(!["NEXUS_ADMIN","NEXUS_ROOT"].includes(p.profile)&&org!==p.organization_id)return json("Organização não autorizada.",403);
    const r = await fetch(`${URL}/rest/v1/nexus_organization_units?organization_id=eq.${encodeURIComponent(org)}&select=id,organization_id,name,code,is_main,active,created_at&order=is_main.desc,name.asc`, { headers: h(accessToken), cache: "no-store" });
    const data = await r.json();
    if (!r.ok) return json("Não foi possível carregar as unidades.", r.status);
    return NextResponse.json({ ok: true, units: data });
  } catch { return json("Falha inesperada ao carregar unidades.", 500); }
}

export async function POST(request) {
  if(request.headers.get("origin")!==new globalThis.URL(request.url).origin)return json("Origem inválida.",403);
  try {
    const accessToken = token(request); const p = await validLease(accessToken).catch(()=>false) ? await requester(accessToken) : null;
    if (!p?.active || !["NEXUS_ROOT","NEXUS_ADMIN","CLIENT_ADMIN","MANAGER"].includes(p.profile)) return json("Acesso não autorizado.", 403);
    const body = await request.json();
    const organizationId = body.organizationId || p.organization_id;
    if(!["NEXUS_ADMIN","NEXUS_ROOT"].includes(p.profile)&&organizationId!==p.organization_id)return json("Organização não autorizada.",403);
    const name = String(body.name || "").trim();
    if (!name) return json("Informe o nome da unidade.", 400);
    if(['CLIENT_ADMIN','MANAGER'].includes(p.profile)){
      const headers={apikey:process.env.SUPABASE_SERVICE_ROLE_KEY,Authorization:'Bearer '+process.env.SUPABASE_SERVICE_ROLE_KEY,'Content-Type':'application/json'};
      const actor=claims(accessToken).sub;
      const r=await fetch(URL+'/rest/v1/rpc/nexus_hotel_access_context',{method:'POST',headers,body:JSON.stringify({p_user:actor})});
      if(!r.ok)return json('Não foi possível validar os limites.',409);
      const ctx=await r.json(),hotel=commercialScope(ctx.products||[]).find(x=>['HOTELARIA','RESERVAS'].includes(x.family));
      if(hotel){
        const result=await fetch(URL+'/rest/v1/rpc/nexus_hotel_identity',{method:'POST',headers,body:JSON.stringify({p_org:organizationId,p_unit:null,p_actor:actor,p_data:{op:'create',name,code:body.code,isMain:!!body.isMain,limit:hotel.limits.unidades}})});
        const value=await result.json();
        return result.ok?NextResponse.json({ok:true,unit:value},{status:201}):json(value.code==='P0001'?value.message:'Confira o nome e o código da unidade.',409);
      }
    }
    const payload = { organization_id: organizationId, name, code: String(body.code || "").trim() || null, is_main: Boolean(body.isMain), active: true };
    const r = await fetch(`${URL}/rest/v1/nexus_organization_units`, { method: "POST", headers: h(accessToken, { Prefer: "return=representation" }), body: JSON.stringify(payload), cache: "no-store" });
    const data = await r.json();
    if (!r.ok) return json("Não foi possível cadastrar a unidade.", r.status);
    return NextResponse.json({ ok: true, unit: Array.isArray(data) ? data[0] : data }, { status: 201 });
  } catch { return json("Falha inesperada ao cadastrar unidade.", 500); }
}

export async function PATCH(request) {
  if(request.headers.get("origin")!==new globalThis.URL(request.url).origin)return json("Origem inválida.",403);
  try {
    const accessToken = token(request); const p = await validLease(accessToken).catch(()=>false) ? await requester(accessToken) : null;
    if (!p?.active || !["NEXUS_ROOT","NEXUS_ADMIN","CLIENT_ADMIN","MANAGER"].includes(p.profile)) return json("Acesso não autorizado.", 403);
    const body = await request.json();
    if (!body.unitId) return json("Unidade obrigatória.", 400);
    if(['CLIENT_ADMIN','MANAGER'].includes(p.profile)){
      const headers={apikey:process.env.SUPABASE_SERVICE_ROLE_KEY,Authorization:'Bearer '+process.env.SUPABASE_SERVICE_ROLE_KEY,'Content-Type':'application/json'};
      const context=await fetch(URL+'/rest/v1/rpc/nexus_hotel_access_context',{method:'POST',headers,body:JSON.stringify({p_user:claims(accessToken).sub})});
      if(!context.ok)return json('Não foi possível conferir a unidade.',409);
      const scope=await context.json();
      if(commercialScope(scope.products||[]).some(x=>['HOTELARIA','RESERVAS'].includes(x.family))&&
        (scope.organization_id!==p.organization_id||!scope.units?.some(u=>u.id===body.unitId)))
        return json('Unidade fora do acesso ativo. Solicite a regularização à administração.',403);
    }
    const payload = { name: String(body.name || "").trim(), code: String(body.code || "").trim() || null, active: body.active !== false, updated_at: new Date().toISOString() };
    const r = await fetch(`${URL}/rest/v1/nexus_organization_units?id=eq.${encodeURIComponent(body.unitId)}${["NEXUS_ADMIN","NEXUS_ROOT"].includes(p.profile)?"":"&organization_id=eq."+encodeURIComponent(p.organization_id)}`, { method: "PATCH", headers: h(accessToken, { Prefer: "return=representation" }), body: JSON.stringify(payload), cache: "no-store" });
    const data = await r.json();
    if(r.ok&&(!Array.isArray(data)||data.length!==1))return json("Unidade indisponível.",404);
    if (!r.ok) return json("Não foi possível atualizar a unidade.", r.status);
    return NextResponse.json({ ok: true, unit: Array.isArray(data) ? data[0] : data });
  } catch { return json("Falha inesperada ao atualizar unidade.", 500); }
}
