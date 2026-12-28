import { db, diagnosis } from "./meta-commercial.mjs";

export function productionBlocks(env = process.env) {
  return [
    [env.CHATBOT_COMMERCIAL_CHANNELS_ENABLED,
      "Canais comerciais desabilitados"],
    [env.CHATBOT_INBOUND_QUEUE_ADMISSION_ENABLED,
      "Fila de recebimento desabilitada"],
    [env.CHATBOT_PRODUCTION_AUTO_ENABLED,
      "Automação desabilitada"],
    [env.CHATBOT_PRODUCTION_FINANCIAL_MUTATIONS_APPROVED,
      "Débitos de franquia sem autorização"],
    [env.CHATBOT_PRODUCTION_META_SENDS_APPROVED,
      "Envios pela Meta sem autorização"],
  ].filter(([flag]) => flag !== "true")
   .map(([, label]) => label);
}

export async function reviewDiagnostics(
  org, phone, read = db, inspect = (o,p)=>diagnosis(o,p,process.env,true)
) {
  const d = await inspect(org, phone);

  if (!d.mode ||
      !["pending", "suspended"].includes(d.review))
    return d;

  const issues = productionBlocks();

  if (!d.revision || !d.id)
    issues.push("Atualize a solicitação");

  if (d.block === "inactive")
    issues.push("Organização inativa");

  if (!["verified", "pending_verification"]
      .includes(d.credential))
    issues.push("Credencial inválida ou expirada");

  if (!d.webhook)
    issues.push("Valide a inscrição na Meta");

  const plan = ["CHATBOT_BASIC", "CHATBOT_AI"]
    .includes(d.plan);

  if (!plan)
    issues.push("Carteira sem plano reconhecido");

  if (!Number.isInteger(d.balance) || d.balance <= 0)
    issues.push("Saldo insuficiente ou indisponível");

  try {
    const filter = "&organization_id=eq." +
      encodeURIComponent(org) + "&limit=2";

    const [contract, wallets, configs] =
      await Promise.all([
        plan ? read(
          "rpc/nexus_chatbot_has_active_contract",
          {
            p_organization_id: org,
            p_plan_code: d.plan
          }
        ) : null,

        read(
          "nexus_chatbot_message_wallets?select=plan_code,cycle_start,cycle_end"
          + filter, undefined, "GET"
        ),

        read(
          "nexus_chatbot_configs?select=active"
          + filter, undefined, "GET"
        ),
      ]);

    if (plan && contract !== true)
      issues.push("Contrato ativo não confirmado");

    const today = new Date().toISOString().slice(0, 10);

    if (
      wallets.length !== 1 ||
      wallets[0].plan_code !== d.plan ||
      !(wallets[0].cycle_start <= today &&
        today < wallets[0].cycle_end)
    )
      issues.push("Confira o ciclo da franquia");

    if (configs.length !== 1 ||
        configs[0].active !== true)
      issues.push("Habilite o chatbot no Portal do Cliente");

  } catch {
    issues.push(
      "Não foi possível consultar os requisitos. Atualize a lista."
    );
  }

  return { ...d, issues };
}
