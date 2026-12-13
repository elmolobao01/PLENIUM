"use client";
import { useEffect, useState } from "react";
import Guide, { Messages } from "./chatbot-guide";
import styles from "./chatbot-conversation-center.module.css";

export const availabilityLabels = {
  available: "Disponível",
  busy: "Ocupado",
  away: "Ausente",
  offline: "Offline",
};
const methods = {
  manual: "Manual",
  sequential: "Automática sequencial",
  least: "Automática por menor carga",
};
const empty = { teams: [], agents: [] };

export function useChatbotTeams(endpoint, organizationId) {
  const [directory, setDirectory] = useState(empty);
  const [error, setError] = useState("");
  const url =
    endpoint +
    "?" +
    new URLSearchParams({
      view: "teams",
      ...(organizationId ? { organization_id: organizationId } : {}),
    });
  async function call(cmd, data, signal) {
    const response = await fetch(url, {
      cache: "no-store",
      signal,
      ...(cmd
        ? {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ cmd, data }),
          }
        : {}),
    });
    const json = await response.json();
    if (!response.ok)
      throw Error(json.error || "Gestão de atendimento indisponível.");
    return json;
  }
  async function refresh(signal) {
    try {
      const info = await call(null, null, signal);
      if (!signal?.aborted) {
        setDirectory({ ...info, scope: url });
        setError("");
      }
    } catch (e) {
      if (!signal?.aborted) setError(e.message);
    }
  }
  useEffect(() => {
    const controller = new AbortController();
    let running = false;
    async function poll() {
      if (document.hidden || running) return;
      running = true;
      try {
        await call("presence", {}, controller.signal);
      } catch {}
      await refresh(controller.signal);
      running = false;
    }
    poll();
    const timer = setInterval(poll, 30000);
    return () => {
      clearInterval(timer);
      controller.abort();
    };
  }, [url]);
  return {
    directory: directory.scope === url ? directory : empty,
    scope: url,
    error,
    call,
    refresh,
  };
}

const templates = {
  Hotelaria: "Reservas,Recepção,Financeiro",
  Restaurante: "Pedidos,Delivery,Reservas",
  Saúde: "Agendamentos,Recepção,Financeiro",
  Educação: "Matrículas,Secretaria,Financeiro",
  Jurídico: "Atendimento,Consultas,Financeiro",
  Imobiliário: "Vendas,Locação,Administração",
  Varejo: "Vendas,Pós-venda,Financeiro",
  Pet: "Agendamentos,Atendimento,Vendas",
  PLENIUM: "Comercial,Financeiro,Suporte",
};
function period(value, zone) {
  if (value === "custom") return {};
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: zone || "America/Sao_Paulo",
  }).format(new Date());
  const date = new Date(today);
  if (value === "month") date.setUTCDate(1);
  else date.setUTCDate(date.getUTCDate() - Number(value) + 1);
  return { from: date.toISOString().slice(0, 10), to: today };
}
export default function ChatbotTeamWorkspace({ tab, tools }) {
  const [part, choose] = useState("Atendentes");
  const [advanced, toggle] = useState(false);
  const { role } = tools.directory;
  if (tab === "Minha equipe")
    return (
      <section className={styles.teamPanel}>
        <div className={styles.controls}>
          {["Atendentes", "Equipes"].map((x) => (
            <button key={x} aria-pressed={part === x} onClick={() => choose(x)}>
              {x}
            </button>
          ))}
        </div>
        <p>
          Presença indica sessão recente na Central. A disponibilidade é
          declarada pelo atendente. Para incluir membros, edite o vínculo em
          Atendentes.
        </p>
        <Panel key={part} tab={part} tools={tools} />
      </section>
    );
  if (tab === "Desempenho")
    return role !== "agent" ? <Panel tab={tab} tools={tools} /> : null;
  if (role !== "admin") return null;
  return (
    <section className={styles.teamPanel}>
      <Guide section={tab} tools={tools}>
        <ChatbotTeamWorkspace tab="Minha equipe" tools={tools} />
      </Guide>
      {tab === "Configurações" && (
        <details>
          <summary>Auditoria · últimas alterações</summary>
          {tools.directory.changes?.map((e, i) => (
            <p key={i}>
              {new Date(e.changed_at).toLocaleString("pt-BR")} ·{" "}
              {tools.directory.agents.find((a) => a.id === e.actor)?.name ||
                "Nome pendente"}{" "}
              ·{" "}
              {
                {
                  agent_saved: "Atendente",
                  team_saved: "Equipe",
                  policy_saved: "Configuração",
                }[e.operation]
              }
            </p>
          )) || "Sem alterações registradas na V3"}
        </details>
      )}
      {tab === "Configurações" && (
        <details onToggle={(e) => toggle(e.currentTarget.open)}>
          <summary>
            Configurações avançadas · capacidade, intervalos e feriados
          </summary>
          {advanced && <Panel tab="Distribuição" tools={tools} />}
        </details>
      )}
    </section>
  );
}
function Panel({ tab, tools }) {
  const [segment, select] = useState("");
  const [range, setRange] = useState("7");
  const { directory, call, refresh, error } = tools;
  const { teams, agents, role } = directory;
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [edit, setEdit] = useState(null);
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(false);
  const [metrics, setMetrics] = useState(null);
  const [filters, setFilters] = useState(() =>
    period("7", directory.policy?.timezone),
  );
  useEffect(() => {
    if (tab === "Desempenho") report();
  }, [tab]);
  const [acting, setActing] = useState("");
  useEffect(() => {
    setEdit(null);
    setFailure("");
    setSearch("");
    setStatus("");
  }, [tab]);
  const shown = (row) =>
    row.name?.toLowerCase().includes(search.toLowerCase()) &&
    (!status ||
      Boolean(row.settings && row.settings.active !== false) ===
        (status === "active"));
  const byAgent = (id) =>
    agents.find((a) => a.id === id)?.name || "Sem atendente";
  const byTeam = (id) => teams.find((t) => t.id === id)?.name || "Fila geral";
  const tabCmd =
    tab === "Atendentes" ? "agent" : tab === "Equipes" ? "team" : "policy";
  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setFailure("");
    try {
      const settings = { ...edit.settings };
      await call(tabCmd, {
        expected: edit.expected,
        id: edit.id,
        name: edit.name,
        settings,
      });
      setEdit(null);
      await refresh();
    } catch (err) {
      setFailure(err.message);
    } finally {
      setBusy(false);
    }
  }
  async function report(e) {
    e?.preventDefault();
    setFailure("");
    setBusy(true);
    setMetrics(null);
    try {
      setMetrics(await call("metrics", filters));
    } catch (err) {
      setFailure(err.message);
    } finally {
      setBusy(false);
    }
  }
  function field(key, value) {
    setEdit((row) => ({ ...row, settings: { ...row.settings, [key]: value } }));
  }
  const config = edit?.settings || {};
  function changeRow(key, index, patch) {
    field(
      key,
      (config[key] || []).map((row, i) =>
        i === index ? { ...row, ...patch } : row,
      ),
    );
  }
  const days = [
    "Segunda",
    "Terça",
    "Quarta",
    "Quinta",
    "Sexta",
    "Sábado",
    "Domingo",
  ];
  const [exceptionDate, setExceptionDate] = useState("");
  return (
    <section className={styles.teamPanel} aria-label={tab}>
      {(failure || error) && <p role="alert">{failure || error}</p>}
      {tab === "Desempenho" ? (
        <form onSubmit={report} className={styles.teamFields}>
          <label>
            Período
            <select
              value={range}
              onChange={(e) => {
                setRange(e.target.value);
                setFilters({
                  ...filters,
                  from: null,
                  to: null,
                  ...period(e.target.value, directory.policy?.timezone),
                });
              }}
            >
              <option value="1">Hoje</option>
              <option value="7">Últimos 7 dias</option>
              <option value="30">Últimos 30 dias</option>
              <option value="month">Este mês</option>
              <option value="custom">Personalizado</option>
            </select>
          </label>
          <label>
            Modalidade
            <select
              onChange={(e) => setFilters({ ...filters, mode: e.target.value })}
            >
              <option value="">Todas</option>
              <option value="internal">Interna</option>
              <option value="external">Externa</option>
            </select>
          </label>
          {range === "custom" && (
            <>
              <label>
                De
                <input
                  required
                  type="date"
                  onChange={(e) =>
                    setFilters({ ...filters, from: e.target.value || null })
                  }
                />
              </label>
              <label>
                Até
                <input
                  required
                  type="date"
                  onChange={(e) =>
                    setFilters({ ...filters, to: e.target.value || null })
                  }
                />
              </label>
            </>
          )}
          <label>
            Equipe
            <select
              onChange={(e) => setFilters({ ...filters, team: e.target.value })}
            >
              <option value="">Todas</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Atendente
            <select
              value={filters.agent || ""}
              onChange={(e) =>
                setFilters({ ...filters, agent: e.target.value })
              }
            >
              <option value="">Todos</option>
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
          <button disabled={busy}>Consultar</button>
        </form>
      ) : tab === "Distribuição" ? (
        <button
          type="button"
          onClick={() =>
            setEdit({
              settings: directory.policy || {},
              expected: directory.policy ?? null,
            })
          }
        >
          Configurar distribuição
        </button>
      ) : (
        <>
          <div className={styles.teamFields}>
            <label>
              Pesquisar
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
            <label>
              Situação
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                <option value="">Todas</option>
                <option value="active">Ativos</option>
                <option value="inactive">Inativos ou sem vínculo</option>
              </select>
            </label>
            {role === "admin" && tab === "Equipes" && (
              <button
                type="button"
                onClick={() =>
                  setEdit({
                    name: "",
                    settings: { active: true, method: "manual" },
                  })
                }
              >
                Nova equipe
              </button>
            )}
          </div>
          {role === "admin" && tab === "Equipes" && (
            <details>
              <summary>Sugerir equipes por segmento</summary>
              <select value={segment} onChange={(e) => select(e.target.value)}>
                <option value="">Sem modelo</option>
                {Object.keys(templates).map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
              {templates[segment]?.split(",").map((name) => (
                <button
                  key={name}
                  onClick={() =>
                    setEdit({
                      name,
                      settings: { active: true, method: "manual" },
                    })
                  }
                >
                  {name}
                </button>
              ))}
            </details>
          )}
          {tab === "Atendentes" && (
            <button
              onClick={async () => {
                const name = prompt("Nome completo do seu perfil");
                if (name)
                  try {
                    await call("profile", { name });
                    await refresh();
                    alert(
                      "Perfil atualizado. Recarregue a página para atualizar o cabeçalho.",
                    );
                  } catch (e) {
                    setFailure(e.message);
                  }
              }}
            >
              Atualizar meu nome
            </button>
          )}
          <ul>
            {(tab === "Equipes"
              ? teams.map((t) => {
                  const members = agents.filter(
                    (a) =>
                      a.settings?.teams?.includes(t.id) &&
                      a.settings.active !== false,
                  );
                  return {
                    ...t,
                    count: members.length,
                    available:
                      t.available ??
                      members.filter(
                        (a) =>
                          a.present &&
                          a.settings.availability === "available" &&
                          a.active_count < (a.settings.capacity || 5),
                      ).length,
                    load: t.load ?? "—",
                    limit:
                      t.settings.capacity ||
                      members.reduce(
                        (n, a) => n + (a.settings.capacity || 5),
                        0,
                      ),
                  };
                })
              : agents
            )
              .filter(shown)
              .map((row) => (
                <li key={row.id}>
                  {tab === "Atendentes" ? (
                    <>
                      <span
                        style={{
                          color:
                            {
                              available: "#15803d",
                              busy: "#b99700",
                              away: "#ea580c",
                            }[row.settings?.availability] || "#64748b",
                        }}
                      >
                        ●{" "}
                      </span>
                      {{
                        admin: "Administrador",
                        agent: "Operador",
                        supervisor: "Supervisor",
                      }[row.role] || "Sem acesso"}{" "}
                      · {row.settings?.teams?.map(byTeam).join(", ")}{" "}
                      <progress
                        value={row.active_count}
                        max={row.settings?.capacity || 5}
                      />
                      <br />
                    </>
                  ) : (
                    <p>
                      {row.settings.description} · Supervisor{" "}
                      {byAgent(row.settings.supervisor)} ·{" "}
                      {
                        methods[
                          row.settings.method ||
                            directory.policy?.method ||
                            "manual"
                        ]
                      }{" "}
                      · {row.count} membros · {row.available} disponíveis ·{" "}
                      {row.load}/{row.limit} ativos
                    </p>
                  )}
                  <strong>{row.name}</strong>
                  {" · "}
                  {tab === "Equipes"
                    ? (row.settings.active === false ? "Inativa" : "Ativa") +
                      " · " +
                      agents
                        .filter((a) => a.settings?.teams?.includes(row.id))
                        .map((a) => a.name)
                        .join(", ")
                    : !row.settings
                      ? "Sem vínculo"
                      : `${row.settings.active === false ? "Inativo" : availabilityLabels[row.settings.availability] || "Offline"} · ${row.present ? "Presente" : "Sem presença recente"} · ${row.active_count}/${row.settings.capacity || 5} ativos · ${Math.max(0, (row.settings.capacity || 5) - row.active_count)} vagas`}
                  {role === "admin" && (
                    <button
                      type="button"
                      onClick={() =>
                        setEdit({
                          ...row,
                          expected: row.settings ?? null,
                          settings: row.settings || {
                            active: true,
                            availability: "offline",
                            capacity: 5,
                          },
                        })
                      }
                    >
                      {row.settings ? "Editar" : "Vincular"}
                    </button>
                  )}
                  {role !== "agent" && tab === "Atendentes" && (
                    <button
                      type="button"
                      onClick={async () => {
                        setFailure("");
                        setActing(row.id);
                        setMetrics(null);
                        try {
                          setMetrics(await call("metrics", { agent: row.id }));
                        } catch (e) {
                          setFailure(e.message);
                        }
                      }}
                    >
                      Histórico
                    </button>
                  )}
                </li>
              ))}
          </ul>
        </>
      )}
      {metrics && (
        <div aria-label="Resultado dos indicadores">
          {acting && <h4>{byAgent(acting)}</h4>}
          <div className={styles.indicators}>
            {Object.entries({
              "Conversas recebidas": metrics.received,
              "Solicitações internas": metrics.volume
                .filter((v) => v.action === "queue_human")
                .reduce((n, v) => n + v.n, 0),
              "Aguardando agora": metrics.waiting,
              Concluídos: metrics.volume
                .filter((v) => v.action === "close")
                .reduce((n, v) => n + v.n, 0),
              Transferências: metrics.volume
                .filter((v) => v.action === "transfer")
                .reduce((n, v) => n + v.n, 0),
              "Externos registrados": metrics.external,
            }).map(([k, v]) => (
              <span key={k}>
                {k} <b>{v ?? "—"}</b>
              </span>
            ))}
          </div>
          <p>
            Solicitações por dia ·{" "}
            {metrics.daily
              ?.map(([day, n]) => day + " (" + n + ")")
              .join(" · ") || "Sem registros"}
          </p>
          <p>
            Ocupação atual ·{" "}
            {teams
              .map(
                (t) =>
                  t.name +
                  " " +
                  (t.load ?? "—") +
                  "/" +
                  (t.settings.capacity || "sem limite definido"),
              )
              .join(" · ") || "Sem equipes"}
          </p>
          <p>
            Em andamento: {metrics.active} · Espera média:{" "}
            {metrics.waiting_seconds == null
              ? "—"
              : Math.round(metrics.waiting_seconds) + " s"}{" "}
            · Primeira resposta:{" "}
            {metrics.first_response_seconds == null
              ? "—"
              : Math.round(metrics.first_response_seconds) + " s"}{" "}
            · Duração média:{" "}
            {metrics.duration_seconds == null
              ? "—"
              : Math.round(metrics.duration_seconds) + " s"}
          </p>
          <table>
            <thead>
              <tr>
                <th>Equipe</th>
                <th>Atendente</th>
                <th>Operação</th>
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              {metrics.volume.map((v, i) => (
                <tr key={i}>
                  <td>{byTeam(v.team_id)}</td>
                  <td>{byAgent(v.agent)}</td>
                  <td>
                    {{
                      queue_human: "Recebidos",
                      assume: "Assumidos",
                      auto_assign: "Distribuídos",
                      close: "Concluídos",
                      transfer: "Transferidos",
                      accepted: "Mensagens enviadas",
                    }[v.action] || v.action}
                  </td>
                  <td>{v.n}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {edit && (
        <form
          onSubmit={save}
          className={styles.teamFields}
          aria-label="Editar configuração operacional"
        >
          {tabCmd === "team" && (
            <label>
              Nome
              <input
                required
                maxLength={100}
                value={edit.name}
                onChange={(e) => setEdit({ ...edit, name: e.target.value })}
              />
            </label>
          )}
          {tabCmd !== "policy" && (
            <label>
              <input
                type="checkbox"
                checked={config.active !== false}
                onChange={(e) => field("active", e.target.checked)}
              />{" "}
              Ativo
            </label>
          )}
          {tabCmd === "team" && (
            <>
              <label>
                Descrição
                <input
                  value={config.description || ""}
                  onChange={(e) => field("description", e.target.value)}
                />
              </label>
              <label>
                Supervisor
                <select
                  value={config.supervisor || ""}
                  onChange={(e) => field("supervisor", e.target.value)}
                >
                  <option value="">Sem supervisor</option>
                  {agents
                    .filter(
                      (a) => a.role === "admin" || a.role === "supervisor",
                    )
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                </select>
              </label>
            </>
          )}
          {tabCmd === "agent" ? (
            <>
              <label>
                Equipes
                <select
                  multiple
                  value={config.teams || []}
                  onChange={(e) =>
                    field(
                      "teams",
                      Array.from(e.target.selectedOptions, (o) => o.value),
                    )
                  }
                >
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>
              <details>
                <summary>Permissões individuais</summary>
                {Object.entries({
                  assume: "Assumir",
                  reopen: "Reabrir",
                  transfer: "Transferir",
                  send: "Enviar",
                  close: "Encerrar",
                  pause: "Pausar",
                  resume: "Retomar",
                }).map(([key, label]) => (
                  <label key={key}>
                    <input
                      type="checkbox"
                      checked={config[key] !== false}
                      onChange={(e) => field(key, e.target.checked)}
                    />{" "}
                    {label}
                  </label>
                ))}
              </details>
            </>
          ) : (
            <>
              <label>
                Método
                <select
                  value={config.method || "manual"}
                  onChange={(e) => field("method", e.target.value)}
                >
                  {Object.entries(methods).map(([id, label]) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <Messages config={config} field={field} />
            </>
          )}
          <label>
            Capacidade
            <input
              type="number"
              min={1}
              max={10000}
              value={config.capacity ?? (tabCmd === "agent" ? 5 : "")}
              onChange={(e) => {
                const value = e.target.value;
                setEdit((row) => {
                  const settings = { ...row.settings };
                  if (value) settings.capacity = Number(value);
                  else delete settings.capacity;
                  return { ...row, settings };
                });
              }}
            />
          </label>
          <label>
            Fuso horário
            <select
              value={config.timezone || "America/Sao_Paulo"}
              onChange={(e) => field("timezone", e.target.value)}
            >
              {[
                ...new Set([
                  config.timezone || "America/Sao_Paulo",
                  ...Intl.supportedValuesOf("timeZone"),
                ]),
              ].map((z) => (
                <option key={z}>{z}</option>
              ))}
            </select>
          </label>
          <fieldset>
            <legend>Horários de funcionamento</legend>
            <label>
              <input
                type="checkbox"
                checked={Array.isArray(config.hours)}
                onChange={(e) =>
                  setEdit((row) => {
                    const settings = { ...row.settings };
                    if (e.target.checked)
                      settings.hours = [
                        { day: 1, start: "08:00", end: "18:00" },
                      ];
                    else delete settings.hours;
                    return { ...row, settings };
                  })
                }
              />{" "}
              Limitar por dias e faixas de horário
            </label>
            {Array.isArray(config.hours) && (
              <>
                {config.hours.map((row, i) => (
                  <div key={i} className={styles.teamFields}>
                    <label>
                      Dia
                      <select
                        value={row.day}
                        onChange={(e) =>
                          changeRow("hours", i, { day: Number(e.target.value) })
                        }
                      >
                        {days.map((day, index) => (
                          <option key={day} value={index + 1}>
                            {day}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Início
                      <input
                        type="time"
                        required
                        value={row.start}
                        onChange={(e) =>
                          changeRow("hours", i, { start: e.target.value })
                        }
                      />
                    </label>
                    <label>
                      Fim
                      <input
                        type="time"
                        required
                        value={row.end}
                        onChange={(e) =>
                          changeRow("hours", i, { end: e.target.value })
                        }
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        field(
                          "hours",
                          config.hours.filter((_, index) => i !== index),
                        )
                      }
                    >
                      Remover faixa
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    field("hours", [
                      ...config.hours,
                      { day: 1, start: "08:00", end: "12:00" },
                    ])
                  }
                >
                  Adicionar faixa
                </button>
              </>
            )}
          </fieldset>
          <fieldset>
            <legend>Feriados e exceções</legend>
            <label>
              Data
              <input
                type="date"
                value={exceptionDate}
                onChange={(e) => setExceptionDate(e.target.value)}
              />
            </label>
            <button
              type="button"
              disabled={!exceptionDate}
              onClick={() =>
                field("exceptions", {
                  ...config.exceptions,
                  [exceptionDate]: false,
                })
              }
            >
              Adicionar exceção
            </button>
            {Object.entries(config.exceptions || {})
              .sort()
              .map(([date, ranges]) => (
                <div key={date}>
                  <strong>{date.split("-").reverse().join("/")}</strong>{" "}
                  <button
                    type="button"
                    onClick={() =>
                      field("exceptions", {
                        ...config.exceptions,
                        [date]:
                          ranges === false
                            ? [{ start: "08:00", end: "12:00" }]
                            : false,
                      })
                    }
                  >
                    {ranges === false
                      ? "Fechado · Definir horário excepcional"
                      : "Fechar nesta data"}
                  </button>
                  {Array.isArray(ranges) && (
                    <>
                      {ranges.map((row, i) => (
                        <div key={i} className={styles.teamFields}>
                          {["start", "end"].map((key) => (
                            <label key={key}>
                              {key === "start" ? "Início" : "Fim"}
                              <input
                                type="time"
                                required
                                value={row[key]}
                                onChange={(e) =>
                                  field("exceptions", {
                                    ...config.exceptions,
                                    [date]: ranges.map((item, index) =>
                                      index === i
                                        ? { ...item, [key]: e.target.value }
                                        : item,
                                    ),
                                  })
                                }
                              />
                            </label>
                          ))}
                          <button
                            type="button"
                            onClick={() =>
                              field("exceptions", {
                                ...config.exceptions,
                                [date]: ranges.filter(
                                  (_, index) => i !== index,
                                ),
                              })
                            }
                          >
                            Remover faixa
                          </button>
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() =>
                          field("exceptions", {
                            ...config.exceptions,
                            [date]: [
                              ...ranges,
                              { start: "08:00", end: "12:00" },
                            ],
                          })
                        }
                      >
                        Adicionar faixa
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const next = { ...config.exceptions };
                      delete next[date];
                      field("exceptions", next);
                    }}
                  >
                    Remover exceção
                  </button>
                </div>
              ))}
          </fieldset>
          <button disabled={busy}>Salvar</button>
          <button type="button" onClick={() => setEdit(null)}>
            Cancelar
          </button>
        </form>
      )}
    </section>
  );
}
