"use client";
import { useState } from "react";
import css from "./chatbot-conversation-center.module.css";

const modes = {
  general: "Fila geral",
  internal: "Equipe interna",
  external: "WhatsApp externo",
  hybrid: "Híbrido",
};
const reasons = {
  hours: "Fora do horário",
  away: "Sem atendente elegível",
  capacity: "Capacidade esgotada",
  choice: "Pedido explícito “WhatsApp externo”",
  open: "Dentro do horário e com vagas",
  external: "Contato externo configurado",
};
const defaults = {
  handoff: "Sua solicitação foi registrada. Aguarde um atendente por aqui.",
  waiting: "Sua solicitação está na fila. Aguarde um momento.",
  unavailable: "Nossa equipe está ocupada. Sua solicitação foi registrada.",
  after_hours: "Estamos fora do horário de atendimento.",
  closing:
    "Seu atendimento foi concluído.\n\nAgradecemos pelo contato! Sempre que precisar, nosso assistente virtual estará disponível para ajudar.\n\nConte conosco!",
};
export function Messages({ config, field, external = false }) {
  return (
    <details>
      <summary>Mensagens personalizadas</summary>
      {Object.entries({
        handoff: "Encaminhamento",
        waiting: "Espera",
        unavailable: "Indisponibilidade",
        after_hours: "Fora do horário",
        closing: "Encerramento",
      })
        .filter(([k]) => !external || k === "after_hours")
        .map(([k, label]) => (
          <div key={k}>
            {k === "closing" && (
              <label>
                <input
                  type="checkbox"
                  checked={!!config.sendClose}
                  onChange={(e) => {
                    field("sendClose", e.target.checked);
                    if (!config.closing) field("closing", defaults.closing);
                  }}
                />{" "}
                Enviar ao encerrar
              </label>
            )}
            <label>
              {label}
              <textarea
                maxLength={1024}
                value={config[k] || ""}
                placeholder={defaults[k]}
                onChange={(e) => field(k, e.target.value)}
              />
            </label>
            <small>{config[k]?.length || 0}/1024 </small>
            <button type="button" onClick={() => field(k, defaults[k])}>
              Usar modelo
            </button>
            {config[k] && (
              <blockquote style={{ whiteSpace: "pre-wrap" }}>
                {config[k]}
              </blockquote>
            )}
          </div>
        ))}
    </details>
  );
}
export default function Guide({ tools, section, children }) {
  const { directory: d, call, refresh } = tools;
  const key = "plenium.v3." + tools.scope + "." + d.actor;
  const [draft, set] = useState(() => ({
    step: section === "Direcionamento" ? 3 : 0,
    expected: d.policy ?? null,
    s: {
      method: "manual",
      timezone: "America/Sao_Paulo",
      mode: "internal",
      ...d.policy,
    },
  }));
  const { step, s, expected } = draft;
  const [info, notify] = useState(""),
    [busy, lock] = useState(false),
    [test, type] = useState(""),
    [option, pick] = useState("");
  const patch = (values) => {
    notify("");
    set((old) => ({ ...old, s: { ...old.s, ...values } }));
  };
  const go = (step) => {
    notify("");
    set({ ...draft, step });
  };
  const rules = s.rules || [],
    ext = s.external || {},
    options = d.options || [];
  const external = [s, ...rules].some((r) =>
    ["external", "hybrid"].includes(r.mode),
  );
  const hybrid = [s, ...rules].some((r) => r.mode === "hybrid");
  const update = (i, v) =>
    patch({ rules: rules.map((r, j) => (i === j ? { ...r, ...v } : r)) });
  const teamName = (id) =>
    d.teams.find((t) => t.id === id)?.name || "Fila geral";
  const choice = (row, change, main = false) => (
    <>
      <label>
        Destino
        <select
          value={row.mode || "internal"}
          onChange={(e) => change({ mode: e.target.value, team: "" })}
        >
          {Object.entries(modes)
            .filter(([k]) => !main || k !== "general")
            .map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
        </select>
      </label>
      {!["general", "external"].includes(row.mode) && (
        <label>
          Equipe
          <select
            value={row.team || ""}
            onChange={(e) => change({ team: e.target.value })}
          >
            <option value="">Fila geral</option>
            {d.teams.map((t) => (
              <option
                key={t.id}
                disabled={t.settings.active === false}
                value={t.id}
              >
                {t.name}
              </option>
            ))}
          </select>
        </label>
      )}
    </>
  );
  function saveDraft() {
    try {
      localStorage.setItem(key, JSON.stringify(draft));
      notify("Rascunho salvo neste navegador.");
    } catch {
      notify("Não foi possível salvar neste navegador.");
    }
  }
  async function confirm() {
    lock(true);
    try {
      await call("policy", { settings: s, expected });
      await refresh();
      set({ ...draft, expected: s });
      localStorage.removeItem(key);
      notify("Configuração confirmada.");
    } catch (e) {
      notify(e.message);
    } finally {
      lock(false);
    }
  }
  async function simulate() {
    const o = options.find((x) => x.id === option);
    try {
      const r = await call("simulate", {
        context: {
          subject: test,
          intent: test
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase(),
          ...(o ? { [o.field]: o.id } : {}),
        },
      });
      notify(
        [
          r.rule?.value || "Regra padrão",
          r.outside
            ? "WhatsApp externo"
            : r.mode === "external"
              ? "Aviso fora do horário"
              : teamName(r.team),
          reasons[r.reason],
        ].join(" · "),
      );
    } catch (e) {
      notify(e.message);
    }
  }
  const steps = [
    "Modalidade",
    "Minha equipe",
    "Horários e distribuição",
    "Direcionamento",
    "Revisão",
  ];
  const next = step === 0 && s.mode === "external" ? 2 : step + 1;
  return (
    <div>
      <div className={css.controls}>
        {steps.map((name, i) =>
          i === 1 && s.mode === "external" ? null : (
            <button key={name} aria-pressed={step === i} onClick={() => go(i)}>
              {name}
            </button>
          ),
        )}
      </div>
      <h3>{steps[step]}</h3>
      {step === 0 && (
        <>
          <p>Como você deseja atender quem pedir ajuda humana?</p>
          <div className={css.teamFields}>{choice(s, patch, true)}</div>
          <p>
            O chatbot continua respondendo até o pedido de atendimento ou uma
            intervenção autorizada.
          </p>
        </>
      )}
      {step === 1 && (
        <>
          <p>Cadastros e vínculos salvos aqui entram em vigor imediatamente.</p>
          {children}
        </>
      )}
      {step === 2 && (
        <>
          {s.mode !== "external" && (
            <label>
              Distribuição na fila geral
              <select
                value={s.method}
                onChange={(e) => patch({ method: e.target.value })}
              >
                <option value="manual">Manual · Minha equipe escolhe</option>
                <option value="sequential">
                  Automática sequencial · Alternar atendentes
                </option>
                <option value="least">
                  Automática por menor carga · Priorizar quem tem menos
                  atendimentos
                </option>
              </select>
            </label>
          )}
          <p>
            Horários da fila geral e do destino externo. Para equipes
            específicas, use Minha equipe.
          </p>
          <label>
            Fuso
            <select
              value={s.timezone}
              onChange={(e) => patch({ timezone: e.target.value })}
            >
              {[
                ...new Set([s.timezone, ...Intl.supportedValuesOf("timeZone")]),
              ].map((z) => (
                <option key={z}>{z}</option>
              ))}
            </select>
          </label>
          <button
            onClick={() =>
              patch({
                hours: Array.from({ length: 5 }, (_, i) => ({
                  day: i + 1,
                  start: "08:00",
                  end: "18:00",
                })),
              })
            }
          >
            Sugerir segunda a sexta, 8h às 18h
          </button>
          <button onClick={() => patch({ hours: undefined })}>
            Todos os horários
          </button>
          {(s.hours || []).map((h, i) => (
            <div key={i} className={css.teamFields}>
              {["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"][h.day % 7]}
              {["start", "end"].map((k) => (
                <input
                  aria-label={k === "start" ? "Início" : "Fim"}
                  type="time"
                  key={k}
                  value={h[k]}
                  onChange={(e) =>
                    patch({
                      hours: s.hours.map((v, j) =>
                        i === j ? { ...v, [k]: e.target.value } : v,
                      ),
                    })
                  }
                />
              ))}
              <button
                onClick={() =>
                  patch({ hours: s.hours.filter((_, j) => i !== j) })
                }
              >
                Remover
              </button>
            </div>
          ))}
          <Messages
            config={s}
            external={s.mode === "external"}
            field={(k, v) => patch({ [k]: v })}
          />
        </>
      )}
      {step === 3 && (
        <>
          <h4>
            Quem deverá atender seus clientes quando solicitarem atendimento
            humano?
          </h4>
          <div className={css.teamFields}>{choice(s, patch, true)}</div>
          {options.map((o, j) => {
            const i = rules.findIndex(
              (r) => r.field === o.field && r.value === o.id,
            );
            return (
              <fieldset key={j}>
                <legend>{o.title}</legend>
                {i < 0 ? (
                  <button
                    onClick={() =>
                      patch({
                        rules: [
                          ...rules,
                          {
                            field: o.field,
                            value: o.id,
                            mode: s.mode,
                            team: s.team || "",
                          },
                        ],
                      })
                    }
                  >
                    Personalizar destino
                  </button>
                ) : (
                  <div className={css.teamFields}>
                    {choice(rules[i], (v) => update(i, v))}
                  </div>
                )}
              </fieldset>
            );
          })}
          <details>
            <summary>Regras avançadas · menor número primeiro</summary>
            {rules.map((r, i) => (
              <fieldset key={i} className={css.teamFields}>
                <label>
                  Critério
                  <select
                    value={r.field}
                    onChange={(e) =>
                      update(i, { field: e.target.value, value: "" })
                    }
                  >
                    <option value="subject">Assunto</option>
                    <option value="intent">Intenção</option>
                    <option value="option">Opção do menu</option>
                  </select>
                </label>
                <label>
                  Correspondência
                  {r.field === "option" ? (
                    <select
                      value={r.value}
                      onChange={(e) => update(i, { value: e.target.value })}
                    >
                      <option value="">Escolha</option>
                      {options
                        .filter((o) => o.field === "option")
                        .map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.title}
                          </option>
                        ))}
                      {r.value && !options.some((o) => o.id === r.value) && (
                        <option value={r.value}>Opção anterior</option>
                      )}
                    </select>
                  ) : (
                    <input
                      maxLength={250}
                      value={r.value}
                      onChange={(e) => update(i, { value: e.target.value })}
                    />
                  )}
                </label>
                {choice(r, (v) => update(i, v))}
                <label>
                  Prioridade
                  <input
                    type="number"
                    min="1"
                    max="999"
                    value={r.priority ?? 100}
                    onChange={(e) =>
                      update(i, { priority: Number(e.target.value) })
                    }
                  />
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={r.active !== false}
                    onChange={(e) => update(i, { active: e.target.checked })}
                  />{" "}
                  Ativa
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={!!r.human}
                    onChange={(e) => update(i, { human: e.target.checked })}
                  />{" "}
                  Acionar humano imediatamente
                </label>
                <button
                  onClick={() =>
                    patch({ rules: rules.filter((_, j) => j !== i) })
                  }
                >
                  Excluir
                </button>
              </fieldset>
            ))}
            <button
              onClick={() =>
                patch({
                  rules: [
                    ...rules,
                    { field: "subject", value: "", mode: "general" },
                  ],
                })
              }
            >
              Adicionar regra
            </button>
          </details>
          {external && (
            <fieldset>
              <legend>Contato externo</legend>
              {[
                ["name", "Nome do setor", 80],
                ["phone", "WhatsApp com DDI e DDD", 20],
                ["message", "Mensagem sem dados pessoais ou links", 650],
              ].map(([k, l, n]) => (
                <label key={k}>
                  {l}
                  <input
                    maxLength={n}
                    value={ext[k] || ""}
                    placeholder={
                      k === "message"
                        ? "Inicie uma nova conversa pelo link abaixo."
                        : ""
                    }
                    onChange={(e) =>
                      patch({
                        external: {
                          ...ext,
                          [k]:
                            k === "phone"
                              ? e.target.value.replace(/[^0-9]/g, "")
                              : e.target.value,
                        },
                      })
                    }
                  />
                </label>
              ))}
              <blockquote>
                {ext.message || "Inicie uma nova conversa pelo link abaixo."} ·{" "}
                {ext.name} · https://wa.me/{ext.phone}
              </blockquote>
              <small>
                {ext.message?.length || 0}/650 · Texto inicial sugerido ao
                consumidor “Olá, gostaria de atendimento.”
              </small>
              {hybrid &&
                Object.entries(reasons)
                  .slice(0, 4)
                  .map(([k, l]) => (
                    <label key={k}>
                      <input
                        type="checkbox"
                        checked={s.fallback?.includes(k) || false}
                        onChange={(e) =>
                          patch({
                            fallback: e.target.checked
                              ? [...(s.fallback || []), k]
                              : s.fallback.filter((v) => v !== k),
                          })
                        }
                      />{" "}
                      {l}
                    </label>
                  ))}
            </fieldset>
          )}
          <fieldset className={css.teamFields}>
            <legend>Simular pedido humano com as regras já salvas</legend>
            <label>
              Assunto
              <input value={test} onChange={(e) => type(e.target.value)} />
            </label>
            <label>
              Opção
              <select value={option} onChange={(e) => pick(e.target.value)}>
                <option value="">Nenhuma</option>
                {options.map((o, i) => (
                  <option key={i} value={o.id}>
                    {o.title}
                  </option>
                ))}
              </select>
            </label>
            <button onClick={simulate}>Simular</button>
          </fieldset>
        </>
      )}
      {step === 4 && (
        <>
          <p>
            {modes[s.mode]} · {s.mode !== "external" && teamName(s.team)} ·{" "}
            {s.timezone} ·{" "}
            {s.hours ? s.hours.length + " faixas" : "Sem restrição de horário"}{" "}
            ·{" "}
            {s.mode !== "external" &&
              {
                manual: "Manual",
                least: "Menor carga",
                sequential: "Sequencial",
              }[s.method]}{" "}
            · {rules.length} regras
          </p>
          {external && (
            <p>
              {ext.name} · +{ext.phone} ·{" "}
              {s.fallback?.map((k) => reasons[k]).join(", ")}
            </p>
          )}
          {rules.map((r, i) => (
            <p key={i}>
              {options.find((o) => o.id === r.value)?.title || r.value} →{" "}
              {modes[r.mode || "internal"]} {r.team && teamName(r.team)}{" "}
              {r.human && "· imediato"} {r.active === false && "· inativa"}
            </p>
          ))}
        </>
      )}
      <p role="status">{info}</p>
      <div className={css.controls}>
        <button onClick={saveDraft}>Salvar rascunho</button>
        <button
          onClick={() => {
            try {
              const v = JSON.parse(localStorage.getItem(key));
              if (v) set(v);
              notify(v ? "Rascunho recuperado." : "Nenhum rascunho salvo.");
            } catch {
              notify("Rascunho indisponível.");
            }
          }}
        >
          Retomar
        </button>
        {step < 4 ? (
          <button onClick={() => go(next)}>Avançar</button>
        ) : (
          <button disabled={busy} onClick={confirm}>
            Confirmar configuração
          </button>
        )}
      </div>
    </div>
  );
}
