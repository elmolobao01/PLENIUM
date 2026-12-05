import { sessionHash, leaseRpc, recoverLease, claims } from "@/lib/auth/portal-lease";
import { NextResponse } from "next/server";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const ROUTES = {
  NEXUS_ROOT: "/admin",
  NEXUS_ADMIN: "/admin",
  CLIENT_ADMIN: "/portal",
  MANAGER: "/portal",
  SUPERVISOR: "/portal",
  OPERATOR: "/portal",
  VIEWER: "/portal",
};

function cookieOptions(maxAge) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge,
  };
}

export async function POST(request) {
  try {
    if (!URL || !KEY) {
      return NextResponse.json(
        { message: "As variáveis do Supabase não estão configuradas." },
        { status: 503 }
      );
    }

    const { email, senha, manterConectado } = await request.json();
    const normalizedEmail = String(email || "").trim().toLowerCase();
    const password = String(senha || "");

    if (!normalizedEmail.includes("@")) {
      return NextResponse.json({ message: "Informe um e-mail válido." }, { status: 400 });
    }

    if (password.length < 6) {
      return NextResponse.json(
        { message: "A senha deve possuir pelo menos 6 caracteres." },
        { status: 400 }
      );
    }

    const authResponse = await fetch(`${URL}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: {
        apikey: KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email: normalizedEmail, password }),
      cache: "no-store",
    });

    const authData = await authResponse.json();

    if (!authResponse.ok || !authData?.access_token || !authData?.user?.id) {
      return NextResponse.json(
        { message: "E-mail ou senha inválidos." },
        { status: 401 }
      );
    }

    const profileResponse = await fetch(
      `${URL}/rest/v1/nexus_user_profiles?user_id=eq.${authData.user.id}&select=profile,organization_id,active&limit=1`,
      {
        headers: {
          apikey: KEY,
          Authorization: `Bearer ${authData.access_token}`,
        },
        cache: "no-store",
      }
    );

    const rows = await profileResponse.json();
    const profile = Array.isArray(rows) ? rows[0] : null;

    if (!profileResponse.ok || !profile) {
      return NextResponse.json(
        { message: "Usuário autenticado, mas sem perfil no PLENIUM." },
        { status: 403 }
      );
    }

    if (!profile.active) {
      return NextResponse.json({ message: "Este acesso está desativado." }, { status: 403 });
    }

    const maxAge = 60 * 60 * 24 * 30;
    const response = NextResponse.json({
      ok: true,
      redirectTo: ROUTES[profile.profile] || "/portal",
      profile: profile.profile,
    });

    const scope = ["NEXUS_ROOT", "NEXUS_ADMIN"].includes(profile.profile) ? "admin" : "portal";
    const hash = scope === "portal" ? await sessionHash(authData.access_token) : null;
    if (scope === "portal" && !hash) return NextResponse.json({message:"Sessão Supabase inválida."},{status:503});
    if (scope === "portal" && !await leaseRpc("claim", {p_user:authData.user.id,p_hash:hash})) {
      const previous = request.cookies.get("nexus_portal_access_token")?.value;
      const oldHash = previous && claims(previous).sub === authData.user.id ? await sessionHash(previous) : null;
      if (!oldHash || !await recoverLease(authData.user.id, oldHash, hash)) return NextResponse.json({message:"Sua conta já possui uma sessão ativa. Encerre o acesso anterior para continuar."},{status:409});
    }
    if(scope === "portal") response.cookies.set("nexus_portal_remember", manterConectado?"1":"0", cookieOptions(2592000));
    response.cookies.set(`nexus_${scope}_access_token`, authData.access_token, cookieOptions(maxAge));
    response.cookies.set(`nexus_${scope}_refresh_token`, authData.refresh_token || "", cookieOptions(60 * 60 * 24 * 30));
    response.cookies.set(`nexus_${scope}_profile`, profile.profile, cookieOptions(maxAge));
    response.cookies.set(`nexus_${scope}_organization`, profile.organization_id || "", cookieOptions(maxAge));

    for (const legacy of ["nexus_access_token", "nexus_refresh_token", "nexus_profile", "nexus_organization"]) response.cookies.set(legacy, "", cookieOptions(0));
    return response;
  } catch (error) {
    console.error("PLENIUM login failed", error?.name, error?.message === "Session service unavailable" ? "Session service unavailable" : "Unexpected login error");
    return NextResponse.json(
      { message: "Falha inesperada durante a autenticação." },
      { status: 500 }
    );
  }
}
