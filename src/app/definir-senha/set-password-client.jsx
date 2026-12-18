"use client";

import { useEffect, useState } from "react";

export default function SetPasswordClient() {
  const [accessToken, setAccessToken] = useState("");
  const [visible, setVisible] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const token = hash.get("access_token") || "";
    const error = hash.get("error_description") || hash.get("error");
    const type = hash.get("type") || "";
    setAccessToken(token);
    if (!token) setMessage(error ? decodeURIComponent(error.replace(/\+/g, " ")) : "O link é inválido ou expirou. Solicite um novo convite ou utilize a recuperação de senha.");
    else if (type && !["invite", "recovery", "signup"].includes(type)) setMessage("Este link não pode ser usado para definir uma senha.");
    setReady(true);
  }, []);

  async function submit(event) {
    event.preventDefault(); setMessage("");
    if (password.length < 8) { setMessage("A senha deve possuir pelo menos 8 caracteres."); return; }
    if (password !== confirm) { setMessage("As senhas informadas não coincidem."); return; }
    setSaving(true);
    try {
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
      if (!url || !key || !accessToken) throw new Error("Não foi possível validar o convite.");
      const response = await fetch(`${url}/auth/v1/user`, {
        method: "PUT",
        headers: { apikey: key, Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data?.msg || data?.message || "Não foi possível definir a senha.");
      await fetch(`${url}/auth/v1/logout`, { method: "POST", headers: { apikey: key, Authorization: `Bearer ${accessToken}` } }).catch(() => {});
      setVisible(false); setMessage("Senha definida com sucesso. Redirecionando para o login…");
      window.setTimeout(() => { window.location.href = "/login"; }, 900);
    } catch (e) { setMessage(e instanceof Error ? e.message : "Falha ao definir a senha."); }
    finally { setSaving(false); }
  }

  return <main className="nexus-activation-page"><section className="nexus-activation-card"><div className="nexus-activation-mark"><img src="/branding/plenium-symbol.png" alt="PLENIUM" /></div><span className="eyebrow">ATIVAÇÃO DE ACESSO</span><h1>Defina sua senha PLENIUM</h1><p>Digite a nova senha e repita para confirmar. Use pelo menos 8 caracteres.</p>{ready && accessToken ? <form onSubmit={submit}><label><span>Nova senha</span><input type={visible ? "text" : "password"} minLength="8" required value={password} onChange={(e)=>setPassword(e.target.value)} autoComplete="new-password"/></label><label><span>Confirmar senha</span><input type={visible ? "text" : "password"} minLength="8" required value={confirm} onChange={(e)=>setConfirm(e.target.value)} autoComplete="new-password"/></label><button type="button" className="ghost-button" aria-pressed={visible} onClick={()=>setVisible(v=>!v)}>{visible ? "Ocultar senhas" : "Mostrar senhas"}</button><button className="primary-button" disabled={saving}>{saving ? "Salvando…" : "Salvar senha"}</button></form> : null}{message ? <div className="client-feedback">{message}</div> : null}<small>O PLENIUM identificará automaticamente seu ambiente após o login.</small></section></main>;
}
