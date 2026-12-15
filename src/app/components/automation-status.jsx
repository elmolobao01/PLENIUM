export default function AutomationStatus({ state, compact = false }) {
  if (!state) return <small>Estado não confirmado</small>;
  const date = (value) => new Date(value).toLocaleString("pt-BR");
  return (
    <small>
      {!compact && <>Agora · {state.label}</>}
      {state.code !== "available" && (
        <>
          {" "}
          · {state.source}
          {state.since && " · Desde " + date(state.since)}
          {state.until && " · Até " + date(state.until)}
          {state.responsible && " · " + state.responsible}
          {" · " + state.action}
        </>
      )}
    </small>
  );
}
