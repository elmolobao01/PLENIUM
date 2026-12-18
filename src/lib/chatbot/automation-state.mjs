import {dispatchState} from "./meta-commercial.mjs";


const labels = {
  available: ["Automatizado", "Central", "Nenhuma ação necessária"],
  waiting: [
    "Aguardando atendente",
    "Fila humana",
    "Assumir ou encaminhar pela Central",
  ],
  human: [
    "Atendimento humano ativo",
    "Central",
    "Encerrar e retomar pela Central",
  ],
  manual: ["Pausa manual", "Central", "Retomar chatbot pela Central"],
  recent: [
    "Intervenção humana recente",
    "WhatsApp",
    "Aguardar o fim da pausa ou solicitar retomada na Central",
  ],
  invalid_pause: [
    "Pausa inconsistente",
    "Controle de intervenções",
    "Solicitar revisão técnica",
  ],
  busy: [
    "Envio em andamento",
    "Proteção contra simultaneidade",
    "Aguardar e atualizar",
  ],
  inactive: ["Chatbot inativo", "Configuração", "Conferir ativação"],
  connection: [
    "Conexão indisponível",
    "Meta",
    "Verificar conexão e credencial",
  ],
  contract: [
    "Contrato sem vigência confirmada",
    "Contrato",
    "Verificar contratação",
  ],
  wallet: ["Saldo ou ciclo indisponível", "Franquia", "Conferir saldo e ciclo"],
  disabled: [
    "Execução não habilitada",
    "Canal",
    "Verificar autorização do canal",
  ],
  unknown: [
    "Estado não confirmado",
    "Serviço de atendimento",
    "Atualizar ou solicitar revisão",
  ],
};
export function presentState(row, enabled = true) {
  let code = Object.hasOwn(labels, row?.code) ? row.code : "unknown";
  if (code === "available" && !enabled) code = "disabled";
  const [label, source, action] = labels[code];
  return {
    code,
    label,
    source,
    action,
    since: row?.since,
    until: row?.until,
    responsible: row?.responsible,
  };
}
export async function readStates({
  base,
  headers,
  organizationId,
  items,
  fetchImpl = fetch,
  checkPlan = true,
}) {
  if (!items.length) return [];
  const r = await fetchImpl(
    base + "/rest/v1/rpc/nexus_chatbot_automation_state",
    {
      method: "POST",
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(4500),
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ o: organizationId, items, check_plan: checkPlan }),
    },
  );
  if (!r.ok) throw Error("automation_unavailable");
  const rows = await r.json();
  if (!Array.isArray(rows) || rows.length !== items.length)
    throw Error("automation_invalid");
  const channels=new Map();
  if(checkPlan)await Promise.all([...new Set(items.map(x=>x.channel))].map(async phone=>channels.set(phone,await dispatchState(organizationId,phone))));
  return rows.map((row, i) =>
    presentState(
      row,
      !checkPlan || channels.get(items[i].channel) === "ready",
    ),
  );
}
export async function displayStates(ctx, items) {
  try {
    return await readStates({ ...ctx, items });
  } catch {
    return items.map(() => presentState(null));
  }
}
export async function operationalGate({
  organizationId,
  phoneNumberId,
  contactPhone,
  supabaseUrl,
  serviceRoleKey,
  fetchImpl,
}) {
  if (
    !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(organizationId) ||
    !/^\d{5,30}$/.test(phoneNumberId) ||
    !/^\d{7,20}$/.test(contactPhone) ||
    !supabaseUrl ||
    !serviceRoleKey
  )
    return { allow: false, reason: "pause_guard_unavailable" };
  try {
    const [state] = await readStates({
      base: supabaseUrl,
      organizationId,
      headers: {
        apikey: serviceRoleKey,
        Authorization: "Bearer " + serviceRoleKey,
      },
      items: [{ channel: phoneNumberId, contact: contactPhone }],
      checkPlan: false,
      fetchImpl,
    });
    if (state.code === "available") return { allow: true };
    return {
      allow: false,
      reason:
        {
          recent: "human_pause_30m",
          manual: "human_pause_blocked",
          waiting: "human_pause_blocked",
          human: "human_pause_blocked",
          busy: "human_attendance_or_send_in_progress",
        }[state.code] || "pause_guard_db_error",
    };
  } catch {
    return { allow: false, reason: "pause_guard_db_error" };
  }
}
