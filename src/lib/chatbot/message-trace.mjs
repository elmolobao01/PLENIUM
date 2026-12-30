const reasons = {
  commercial_memory_unavailable:
    "Histórico comercial indisponível. A proposta foi preservada.",
  revalidation_unavailable: "Não foi possível validar os dados da mensagem.",
  connection_inactive: "Conexão inativa ou sem credencial vinculada.",
  contract_inactive: "Contrato sem confirmação de vigência.",
  wallet_missing: "Carteira não localizada.",
  wallet_unavailable: "Confira o saldo e a vigência do ciclo.",
  chatbot_inactive: "Chatbot desativado.",
  media_cooldown: "Orientação de mídia recente; resposta repetida evitada.",
  media_gate_unavailable: "Controle de repetição de mídia indisponível.",
  unsupported_message_type: "Formato não atendido pela automação.",
  human_pause_blocked: "Atendimento humano ou pausa manual.",
  human_pause_30m: "Intervenção humana recente.",
  commercial_human_handoff: "Negociação em atendimento comercial.",
  human_attendance_or_send_in_progress: "Conversa ocupada.",
  window_expired: "Janela de resposta encerrada.",
  outbound_operation_exists: "Já existe uma operação para esta mensagem.",
  reservation_not_new: "Sem nova reserva autorizada.",
  pause_guard_db_error: "Consulta de pausa indisponível.",
  source_message_ambiguous: "Mensagem não identificada de forma única.",
  admission_disabled: "Admissão de mensagens desligada.",
  channel_disabled: "Canal fora da lista autorizada.",
  production_disabled: "Execução automática sem autorização.",
  ready: "Execução habilitada.",
  credential_unavailable: "Credencial não pôde ser validada.",
};
export function describe(row) {
  const route = {
    internal: "Encaminhada para atendimento humano",
    external: "Encaminhada para WhatsApp externo",
    closed_hours: "Aviso fora de horário",
  }[row.route_kind];
  const reason = Object.hasOwn(reasons, row.reason_code)
    ? reasons[row.reason_code]
    : null;
  let stage = "Recebida",
    detail = "Sem registro de admissão na fila.";
  if (row.delivery === "accepted") {
    stage = "Resposta enviada";
    detail = "Aceita pela Meta. Entrega ao aparelho não confirmada.";
  } else if (
    ["uncertain", "reserved"].includes(row.delivery) ||
    row.reason_code === "meta_uncertain"
  ) {
    stage = "Conciliação necessária";
    detail = "Resultado pendente ou incerto. Não reenvie.";
  } else if (["rejected", "failed", "blocked"].includes(row.delivery)) {
    stage = "Falha de envio";
    detail = reason || "Envio bloqueado ou rejeitado.";
  } else if (row.delivery === "pending") {
    stage = "Aguardando envio";
    detail = "Confirmação pendente.";
  } else if (row.phase === "completed") {
    stage = "Processada";
    detail = "Etapa de processamento concluída.";
  } else if (row.reason_code === "commercial_human_handoff") {
    stage = "Bloqueio comercial anterior";
    detail = "Na época, a negociação impediu a resposta. Hoje a negociação por si só não pausa o chatbot.";
  } else if (
    [
      "human_pause_blocked",
      "human_pause_30m",
    ].includes(row.reason_code)
  ) {
    stage = "Pausa na ocasião";
    detail = reason;
  } else if (row.phase === "blocked" || row.phase === "failed") {
    stage = row.phase === "failed" ? "Falha de processamento" : "Ignorada";
    detail = reason || "Processamento interrompido. Confira a operação.";
  } else if (row.phase === "processing") {
    stage = "Em processamento";
    detail = "Tarefa assumida pelo executor.";
  } else if (row.phase === "pending") {
    stage = "Aguardando processamento";
    detail =
      reason ||
      (row.paused
        ? "Pausa registrada."
        : "Sem conclusão registrada.");
  }
  return {
    stage,
    detail,
    route,
    received: row.received,
    changed: row.changed,
    attempts: row.attempts,
    code: reason ? row.reason_code : undefined,
  };
}
export async function trace({
  base,
  headers,
  organizationId,
  actor,
  channel = null,
  contact = null,
}) {
  const res = await fetch(base + "/rest/v1/rpc/nexus_chatbot_message_trace", {
    method: "POST",
    cache: "no-store",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({
      o: organizationId,
      a: actor,
      c: channel,
      p: contact,
    }),
    signal: AbortSignal.timeout(4000),
  });
  if (!res.ok) throw Error("trace_unavailable");
  const rows = await res.json();
  if (!Array.isArray(rows)) throw Error("trace_invalid");
  return rows;
}
export const dispatchLabel = (key) => reasons[key] || "Não verificada";
