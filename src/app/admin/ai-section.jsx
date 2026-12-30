"use client";

import ChatbotAIPanel from "./chatbot-ai-panel";
import { useEffect, useMemo, useState } from "react";

const levels = [
  { id: 0, name: "L0", label: "Local / Free" },
  { id: 1, name: "L1", label: "Ultra Economy" },
  { id: 2, name: "L2", label: "Economy" },
  { id: 3, name: "L3", label: "Advanced" },
  { id: 4, name: "L4", label: "Critical" },
];

function usd(value, digits = 4) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "USD", minimumFractionDigits: digits, maximumFractionDigits: digits }).format(Number(value || 0));
}
function pct(value) { return `${Number(value || 0).toFixed(1).replace(".", ",")}%`; }
function levelName(value) { return levels.find((item) => item.id === Number(value))?.name || `L${value}`; }

function Metric({ label, value, hint }) {
  return (
    <article>
      <span>{label}</span>
      <strong>{value}</strong>
      {hint ? <small>{hint}</small> : null}
    </article>
  );
}



function BenchmarkPanel({ onError }) {
  const [bench, setBench] = useState({ cases: [], runs: [], models: [], ranking: [], capabilityMatrix: [] });
  const [loadingBench, setLoadingBench] = useState(true);
  const [selectedId, setSelectedId] = useState("");
  const [prompt, setPrompt] = useState("");
  const [level, setLevel] = useState(1);
  const [executing, setExecuting] = useState(false);
  const [comparing, setComparing] = useState(false);
  const [batchRunning, setBatchRunning] = useState(false);
  const [batchProgress, setBatchProgress] = useState({ done: 0, total: 0, current: "" });
  const [batchResults, setBatchResults] = useState([]);
  const [result, setResult] = useState(null);
  const [comparison, setComparison] = useState([]);
  const [scores, setScores] = useState({ accuracy: 0, adherence: 0, quality: 0, structureScore: 0, stability: 0, notes: "" });

  async function loadBenchmark() {
    setLoadingBench(true);
    try {
      const response = await fetch("/api/admin/ai/benchmark", { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.message || "Falha ao carregar benchmark.");
      setBench(payload);
      if (!selectedId && payload.cases?.[0]) {
        setSelectedId(payload.cases[0].id);
        setPrompt(payload.cases[0].prompt);
        setLevel(Number(payload.cases[0].level || 1));
      }
    } catch (err) { onError(err.message); }
    finally { setLoadingBench(false); }
  }

  useEffect(() => { loadBenchmark(); }, []);

  const selectedCase = bench.cases.find((item) => item.id === selectedId) || null;
  const eligibleModels = bench.models.filter((item) => Number(item.level) === Number(level) && item.active && item.provider?.active);
  const eligibleCases = bench.cases.filter((item) => Number(item.level || 1) === Number(level));

  function selectCase(id) {
    const item = bench.cases.find((x) => x.id === id);
    setSelectedId(id);
    setResult(null);
    setComparison([]);
    setScores({ accuracy: 0, adherence: 0, quality: 0, structureScore: 0, stability: 0, notes: "" });
    if (item) { setPrompt(item.prompt); setLevel(Number(item.level || 1)); }
  }

  function sleep(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }

  function isRateLimit(response, payload) {
    const blob = JSON.stringify(payload || {});
    return response?.status === 429 || payload?.rateLimited === true || payload?.errorCode === "RATE_LIMITED" || /RATE_LIMIT|TOO LARGE|TPM|RPM|RPD|TPD/i.test(blob);
  }

  async function runCaseModel(testCase, casePrompt, caseLevel, targetModelCode = null, options = {}) {
    if (!testCase || !String(casePrompt || "").trim()) return null;
    const expectsJson = /json/i.test(testCase.expected_format || "");
    const maxRateLimitRetries = Number(options.maxRateLimitRetries ?? 3);
    const retryDelays = [5000, 10000, 20000];
    let response = null;
    let payload = null;
    let rateLimitAttempts = 0;
    for (let attempt = 0; attempt <= maxRateLimitRetries; attempt += 1) {
      response = await fetch("/api/ai/execute", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          operationType: testCase.operation_type,
          level: caseLevel,
          input: casePrompt,
          metadata: {
            benchmark: true,
            benchmarkCaseId: testCase.id,
            benchmarkCode: testCase.code,
            targetModelCode: targetModelCode || undefined,
            responseFormat: expectsJson ? "json" : "text",
          }
        }),
      });
      payload = await response.json();
      if (response.ok || !isRateLimit(response, payload) || attempt >= maxRateLimitRetries) break;
      // Permanent/oversized quota errors do not improve by retrying.
      if (payload?.retryable === false) break;
      rateLimitAttempts += 1;
      const retryAfter = Number(response.headers.get("retry-after"));
      await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : retryDelays[Math.min(attempt, retryDelays.length - 1)]);
    }
    if (!response.ok) {
      // HTTP 429 is capacity exhaustion, not a quality failure. Do not persist it as FAILED.
      if (isRateLimit(response, payload)) {
        const err = new Error(payload.error || "Limite temporário do provider atingido.");
        err.diagnostics = { ...payload, httpStatus: response.status, rateLimited: true, rateLimitAttempts, persisted: false };
        throw err;
      }
      let persisted = null;
      try {
        const failureRecord = await fetch("/api/admin/ai/benchmark", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            caseId: testCase.id,
            operationId: payload?.operationId || null,
            prompt: casePrompt,
            level: caseLevel,
            failed: true,
            errorCode: payload.error || "AI_EXECUTION_FAILED",
            errorMessage: payload.error || "Falha ao executar o AI Router.",
            httpStatus: response.status,
            provider: payload.provider || null,
            model: payload.model || targetModelCode || null,
            requestedModel: targetModelCode || payload.requestedModel || null,
            latencyMs: payload.latencyMs,
            stage: payload.stage || null,
          }),
        });
        const savedFailure = await failureRecord.json();
        if (failureRecord.ok) persisted = savedFailure;
      } catch {}
      const err = new Error(payload.error || "Falha ao executar o AI Router.");
      err.diagnostics = { ...payload, httpStatus: response.status, runId: persisted?.run?.id || null, persisted: Boolean(persisted?.run?.id) };
      throw err;
    }
    const record = await fetch("/api/admin/ai/benchmark", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ caseId: testCase.id, operationId: payload.operationId, prompt: casePrompt, output: payload.output, provider: payload.provider, model: payload.model, level: caseLevel }),
    });
    const saved = await record.json();
    if (!record.ok) throw new Error(saved.message || "A resposta foi gerada, mas o benchmark não foi registrado.");
    return { ...payload, runId: saved.run?.id, auto: saved.auto };
  }

  async function runModel(targetModelCode = null) {
    return runCaseModel(selectedCase, prompt, level, targetModelCode);
  }

  async function executeBenchmark() {
    if (!selectedCase || !prompt.trim()) return;
    setExecuting(true); setResult(null); setComparison([]); onError("");
    try {
      const payload = await runModel();
      setResult(payload);
      if (payload?.auto) {
        setScores((v) => ({ ...v,
          accuracy: Math.round(payload.auto.accuracy || 0),
          adherence: Math.round(payload.auto.adherence || 0),
          structureScore: Math.round(payload.auto.structure || 0),
        }));
      }
      await loadBenchmark();
    } catch (err) { onError(err.message); }
    finally { setExecuting(false); }
  }

  async function testControlledFallback() {
    if (!selectedCase || !prompt.trim()) return;
    setExecuting(true); setResult(null); setComparison([]); onError("");
    try {
      const response = await fetch("/api/ai/execute", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ operationType: selectedCase.operation_type, level, input: prompt,
          metadata: { rootFallbackTest: true, responseFormat: /json/i.test(selectedCase.expected_format || "") ? "json" : "text" } })
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || payload.message || "Falha no teste controlado");
      setResult(payload);
    } catch (err) { onError(err.message); }
    finally { setExecuting(false); }
  }

  async function compareModels() {
    if (!selectedCase || !prompt.trim() || !eligibleModels.length) return;
    setComparing(true); setResult(null); setComparison([]); onError("");
    const rows = [];
    try {
      for (const model of eligibleModels) {
        try {
          const payload = await runModel(model.code);
          rows.push({ ...payload, requestedModel: model.code, ok: true });
        } catch (err) {
          const d = err?.diagnostics || {};
          rows.push({
            requestedModel: model.code,
            model: d.model || model.code,
            provider: d.provider || model.provider?.code || "—",
            operationId: d.operationId || null,
            runId: d.runId || null,
            latencyMs: d.latencyMs || null,
            httpStatus: d.httpStatus || null,
            persisted: Boolean(d.persisted),
            ok: false,
            error: err.message,
          });
        }
      }
      setComparison(rows);
      await loadBenchmark();
    } catch (err) { onError(err.message); }
    finally { setComparing(false); }
  }

  async function executeFullBatch() {
    if (!eligibleCases.length || !eligibleModels.length) return;
    const total = eligibleCases.length * eligibleModels.length;
    setBatchRunning(true);
    setBatchResults([]);
    setComparison([]);
    setResult(null);
    setBatchProgress({ done: 0, total, current: "Preparando bateria…" });
    onError("");
    const rows = [];
    let done = 0;
    try {
      for (const testCase of eligibleCases) {
        const caseLevel = Number(testCase.level || level);
        for (const model of eligibleModels) {
          setBatchProgress({ done, total, current: `${testCase.category} · ${testCase.title} → ${model.provider?.code}/${model.code}` });
          try {
            // Pace the Groq free tier to reduce TPM/RPM bursts during the full battery.
            if (model.provider?.code === "groq" && done > 0) await sleep(3500);
            const payload = await runCaseModel(testCase, testCase.prompt, caseLevel, model.code, { maxRateLimitRetries: 3 });
            rows.push({ caseId: testCase.id, caseTitle: testCase.title, category: testCase.category, model: model.code, provider: model.provider?.code, ok: true, auto: payload?.auto, latencyMs: payload?.latencyMs, costUsd: payload?.usage?.costUsd });
          } catch (err) {
            const d = err?.diagnostics || {};
            rows.push({ caseId: testCase.id, caseTitle: testCase.title, category: testCase.category, model: d.model || model.code, provider: d.provider || model.provider?.code, ok: false, rateLimited: Boolean(d.rateLimited), error: err.message, errorCode: d.rateLimited ? "RATE_LIMITED" : (d.error || d.errorCode || "AI_EXECUTION_FAILED"), stage: d.stage || null, httpStatus: d.httpStatus || null, latencyMs: d.latencyMs || null, runId: d.runId || null, persisted: Boolean(d.persisted) });
          }
          done += 1;
          setBatchProgress({ done, total, current: `${done}/${total} execuções concluídas` });
        }
      }
      setBatchResults(rows);
      await loadBenchmark();
    } catch (err) {
      onError(err.message);
    } finally {
      setBatchRunning(false);
      setBatchProgress((p) => ({ ...p, current: p.total ? `Bateria concluída: ${p.done}/${p.total}` : "" }));
    }
  }

  async function saveEvaluation() {
    if (!result?.runId || !result?.operationId) return;
    try {
      const response = await fetch("/api/admin/ai/benchmark", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ runId: result.runId, operationId: result.operationId, ...scores }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.message || "Falha ao salvar avaliação.");
      setResult((r) => ({ ...r, score: payload.score }));
      await loadBenchmark();
    } catch (err) { onError(err.message); }
  }

  const batchDiagnostics = useMemo(() => {
    if (!batchResults.length) return { total: 0, success: 0, failed: 0, rateLimited: 0, evaluated: 0, byModel: [], byCapability: [], failures: [], rateLimits: [] };
    const summarize = (keyFn) => {
      const map = new Map();
      for (const row of batchResults) {
        const key = keyFn(row) || "—";
        const item = map.get(key) || { key, total: 0, success: 0, failed: 0 };
        item.total += 1;
        if (row.rateLimited) item.rateLimited = (item.rateLimited || 0) + 1;
        else if (row.ok) item.success += 1; else item.failed += 1;
        map.set(key, item);
      }
      return [...map.values()].map((x) => ({ ...x, successRate: x.total ? (x.success / x.total) * 100 : 0 }));
    };
    return {
      total: batchResults.length,
      success: batchResults.filter((x) => x.ok).length,
      failed: batchResults.filter((x) => !x.ok && !x.rateLimited).length,
      rateLimited: batchResults.filter((x) => x.rateLimited).length,
      evaluated: batchResults.filter((x) => !x.rateLimited).length,
      byModel: summarize((x) => `${x.provider || "—"}/${x.model || "—"}`),
      byCapability: summarize((x) => x.category || "Outros"),
      failures: batchResults.filter((x) => !x.ok && !x.rateLimited),
      rateLimits: batchResults.filter((x) => x.rateLimited),
    };
  }, [batchResults]);

  function renderOutput(output) {
    return typeof output === "string" ? output : JSON.stringify(output, null, 2);
  }

  if (loadingBench) return <section className="ai2-panel"><div className="ai2-empty">Carregando Benchmark PLENIUM AI…</div></section>;

  return <section className="ai2-benchmark-grid">
    <article className="ai2-panel ai2-benchmark-runner">
      <header><div><span>BENCHMARK COMPETITIVO · v0.9.1</span><h3>Qualidade × custo × latência por capacidade</h3></div></header>
      <div className="ai2-benchmark-controls">
        <label>Caso de teste<select value={selectedId} onChange={(e) => selectCase(e.target.value)}>{bench.cases.map((item) => <option key={item.id} value={item.id}>{item.category} · {item.title}</option>)}</select></label>
        <label>Nível<select value={level} onChange={(e) => { setLevel(Number(e.target.value)); setComparison([]); }}>{levels.map((x) => <option key={x.id} value={x.id}>{x.name} — {x.label}</option>)}</select></label>
      </div>
      {selectedCase && <div className="ai2-benchmark-info"><strong>{selectedCase.description}</strong><small>Esperado: {selectedCase.expected_format || "—"}</small><small>Critério: {selectedCase.evaluation_notes || "—"}</small><small>IAs competitivas neste nível: {eligibleModels.length} · {eligibleModels.map((m) => `${m.provider?.code || "provider"}/${m.code}`).join(" · ")}</small></div>}
      <label className="ai2-benchmark-prompt">Prompt<textarea rows="10" value={prompt} onChange={(e) => setPrompt(e.target.value)} /></label>
      <div className="ai2-benchmark-actions">
        <button className="root2-button primary" disabled={executing || comparing || batchRunning || !selectedCase} onClick={executeBenchmark}>{executing ? "Executando…" : "▶ Executar pelo Router"}</button>
        <button className="root2-button" disabled={executing || comparing || batchRunning || !selectedCase} onClick={testControlledFallback}>Testar fallback ROOT (429 simulado)</button>
        <button className="root2-button" disabled={executing || comparing || batchRunning || !eligibleModels.length} onClick={compareModels}>{comparing ? "Comparando…" : `Comparar IAs (${eligibleModels.length})`}</button>
        <button className="root2-button" disabled={executing || comparing || batchRunning || !eligibleModels.length || !eligibleCases.length} onClick={executeFullBatch}>{batchRunning ? `Bateria ${batchProgress.done}/${batchProgress.total}` : `Executar bateria completa (${eligibleCases.length * eligibleModels.length})`}</button>
      </div>
      {(batchRunning || batchResults.length) && <div className="ai2-benchmark-info"><strong>{batchRunning ? "Bateria competitiva em execução" : "Bateria competitiva concluída"}</strong><small>{batchProgress.current}</small><small>{batchResults.length ? `${batchResults.filter((x) => x.ok).length} sucesso(s) · ${batchResults.filter((x) => !x.ok && !x.rateLimited).length} falha(s) · ${batchResults.filter((x) => x.rateLimited).length} rate limited` : `0/${batchProgress.total} concluídas`}</small></div>}

      {!!batchResults.length && <div className="ai2-comparison-block">
        <h4>Diagnóstico da bateria</h4>
        <div className="ai2-benchmark-result-meta">
          <span><b>Execuções</b>{batchDiagnostics.total}</span><span><b>SUCCESS</b>{batchDiagnostics.success}</span><span><b>FAILED</b>{batchDiagnostics.failed}</span><span><b>RATE LIMITED</b>{batchDiagnostics.rateLimited}</span><span><b>Taxa avaliada</b>{pct(batchDiagnostics.evaluated ? (batchDiagnostics.success / batchDiagnostics.evaluated) * 100 : 0)}</span>
        </div>
        <h4>Taxa de sucesso por modelo</h4>
        <div className="ai2-table-wrap"><table><thead><tr><th>Modelo</th><th>Execuções</th><th>SUCCESS</th><th>FAILED</th><th>RATE LIMITED</th><th>Taxa avaliada</th></tr></thead><tbody>
          {batchDiagnostics.byModel.map((x) => <tr key={x.key}><td><strong>{x.key}</strong></td><td>{x.total}</td><td>{x.success}</td><td>{x.failed}</td><td>{x.rateLimited || 0}</td><td>{pct(x.successRate)}</td></tr>)}
        </tbody></table></div>
        <h4>Taxa de sucesso por capacidade</h4>
        <div className="ai2-table-wrap"><table><thead><tr><th>Capacidade</th><th>Execuções</th><th>SUCCESS</th><th>FAILED</th><th>RATE LIMITED</th><th>Taxa avaliada</th></tr></thead><tbody>
          {batchDiagnostics.byCapability.map((x) => <tr key={x.key}><td><strong>{x.key}</strong></td><td>{x.total}</td><td>{x.success}</td><td>{x.failed}</td><td>{x.rateLimited || 0}</td><td>{pct(x.successRate)}</td></tr>)}
        </tbody></table></div>
        {batchDiagnostics.rateLimits.length ? <><h4>Limites de capacidade (neutros)</h4><div className="ai2-benchmark-alert"><strong>{batchDiagnostics.rateLimits.length} execução(ões) não avaliada(s)</strong><span>HTTP 429 não reduz a qualidade nem a taxa de sucesso do modelo. O Benchmark tentou novamente com backoff antes de marcar RATE LIMITED.</span></div><div className="ai2-table-wrap"><table><thead><tr><th>Caso</th><th>Capacidade</th><th>Modelo</th><th>HTTP</th><th>Status</th></tr></thead><tbody>{batchDiagnostics.rateLimits.map((row, index) => <tr key={`rl-${row.caseId}-${row.model}-${index}`}><td><strong>{row.caseTitle || row.caseId}</strong></td><td>{row.category || "—"}</td><td><strong>{row.model || "—"}</strong><small>{row.provider || "—"}</small></td><td>{row.httpStatus || 429}</td><td><code className="ai2-error-code">RATE LIMITED · NEUTRO</code></td></tr>)}</tbody></table></div></> : null}
        {batchDiagnostics.failures.length ? <><h4>Falhas técnicas da bateria</h4><div className="ai2-table-wrap"><table><thead><tr><th>Caso</th><th>Capacidade</th><th>Modelo</th><th>HTTP</th><th>Código / estágio</th><th>Motivo</th></tr></thead><tbody>
          {batchDiagnostics.failures.map((row, index) => <tr key={`${row.caseId}-${row.model}-${index}`} className="ai2-row-error"><td><strong>{row.caseTitle || row.caseId}</strong>{row.runId ? <small>run: {row.runId}</small> : null}</td><td>{row.category || "—"}</td><td><strong>{row.model || "—"}</strong><small>{row.provider || "—"}</small></td><td>{row.httpStatus || "—"}</td><td><code className="ai2-error-code">{row.errorCode || "—"}{row.stage ? ` · ${row.stage}` : ""}</code></td><td><code className="ai2-error-code">{row.error || "Falha de execução"}</code>{row.persisted ? <small>Registrada no histórico</small> : null}</td></tr>)}
        </tbody></table></div></> : <div className="ai2-benchmark-alert"><strong>Nenhuma falha técnica</strong><span>Todas as execuções da bateria foram concluídas com sucesso.</span></div>}
      </div>}

      {result && <div className="ai2-benchmark-result">
        <div className="ai2-benchmark-result-meta">
          <span><b>Provider</b>{result.provider}</span><span><b>Modelo</b>{result.model}</span><span><b>Latência</b>{Number(result.latencyMs || 0).toLocaleString("pt-BR")} ms</span><span><b>Tokens</b>{Number(result.usage?.inputTokens || 0) + Number(result.usage?.outputTokens || 0)}</span><span><b>Custo</b>{usd(result.usage?.costUsd, 8)}</span><span><b>Fallback</b>{result.fallbackUsed ? "Sim" : "Não"}</span>{result.controlledFallbackTest ? <span><b>Teste controlado</b>HTTP 429 simulado · {result.routerDecision} · {result.fallbackReason}</span> : null}
        </div>
        <div className="ai2-benchmark-alert" style={{marginTop:12}}>
          <strong>Decisão do Router: {result.routerDecision || "NÃO INFORMADA"}</strong>
          <span>Capacidade: {result.selectedCapability || "Não identificada"} · Modelo utilizado: {result.provider}/{result.model}</span>
          {result.routerDiagnostics?.reason ? <span>{result.routerDiagnostics.reason}</span> : null}
          {Array.isArray(result.routerDiagnostics?.candidates) && result.routerDiagnostics.candidates.length ? <div className="ai2-table-wrap" style={{marginTop:8}}><table><thead><tr><th>Modelo considerado</th><th>Qualidade</th><th>Pontuação</th><th>Amostras</th><th>Custo ref. / 1M (entrada + saída)</th><th>Elegível</th></tr></thead><tbody>{result.routerDiagnostics.candidates.map((candidate,index)=><tr key={`${candidate.model}-${index}`}><td>{candidate.provider}/{candidate.model}</td><td>{candidate.quality == null ? "—" : Number(candidate.quality).toFixed(1)}</td><td>{candidate.score == null ? "—" : Number(candidate.score).toFixed(1)}</td><td>{candidate.samples ?? "—"}</td><td>{candidate.referencePricePerMillionCombined == null ? "—" : usd(candidate.referencePricePerMillionCombined,4)}</td><td>{candidate.eligible ? "Sim" : "Não avaliado"}</td></tr>)}</tbody></table></div> : null}
          {result.fallbackUsed ? <span>Fallback: {result.fallbackReason || "Alternativa executada"}</span> : null}
        </div>
        {result.auto && <div className={`ai2-auto-score ${result.auto.passed ? "pass" : "fail"}`}><strong>Avaliação automática: {Number(result.auto.score || 0).toFixed(1)}</strong><span>{result.auto.passed ? "APROVADO" : "REVISAR"}</span><small>{(result.auto.details || []).join(" · ")}</small></div>}
        <div className="ai2-benchmark-output"><span>RESPOSTA NORMALIZADA</span><pre>{renderOutput(result.output)}</pre></div>
        <div className="ai2-score-grid">
          {[["accuracy","Precisão"],["adherence","Aderência"],["quality","Qualidade"],["structureScore","Estrutura"],["stability","Estabilidade"]].map(([key,label]) => <label key={key}>{label}<input type="number" min="0" max="100" value={scores[key]} onChange={(e) => setScores((v) => ({ ...v, [key]: Number(e.target.value) }))} /></label>)}
        </div>
        <label className="ai2-benchmark-prompt">Observações<textarea rows="3" value={scores.notes} onChange={(e) => setScores((v) => ({ ...v, notes: e.target.value }))} /></label>
        <div className="ai2-benchmark-actions"><button onClick={saveEvaluation}>Salvar avaliação humana</button>{result.score && <strong>Nota qualitativa: {Number(result.score.final_score || 0).toFixed(1)}</strong>}</div>
      </div>}

      {!!comparison.length && <div className="ai2-comparison-block">
        <h4>Comparação deste caso</h4>
        <div className="ai2-table-wrap"><table><thead><tr><th>Modelo</th><th>Status</th><th>Nota auto</th><th>Latência</th><th>Custo</th><th>Tokens / diagnóstico</th></tr></thead><tbody>
          {comparison.map((row, index) => <tr key={`${row.requestedModel}-${index}`} className={row.ok ? "" : "ai2-row-error"}><td><strong>{row.model || row.requestedModel}</strong><small>{row.provider || "—"}</small>{row.operationId ? <small>op: {row.operationId}</small> : null}</td><td><span className={`ai2-status ${row.ok ? "on" : "off"}`}>{row.ok ? (row.auto?.passed ? "Aprovado" : "Revisar") : "Erro"}</span></td><td>{row.ok ? Number(row.auto?.score || 0).toFixed(1) : "—"}</td><td>{row.latencyMs ? `${Number(row.latencyMs).toLocaleString("pt-BR")} ms` : "—"}</td><td>{row.ok ? usd(row.usage?.costUsd, 8) : "—"}</td><td>{row.ok ? Number(row.usage?.inputTokens || 0)+Number(row.usage?.outputTokens || 0) : <div><code className="ai2-error-code">{row.error}</code>{row.httpStatus ? <small>HTTP {row.httpStatus}</small> : null}{row.persisted ? <small>Falha registrada no histórico</small> : <small>Falha sem persistência</small>}</div>}</td></tr>)}
        </tbody></table></div>
        {comparison.some((row) => !row.ok) ? <div className="ai2-benchmark-alert"><strong>Diagnóstico de execução</strong><span>O modelo com erro não entra no ranking até concluir uma execução válida. A rota produtiva permanece inalterada.</span></div> : null}
      </div>}
    </article>

    <article className="ai2-panel">
      <header><div><span>RANKING</span><h3>Eficiência por modelo</h3></div></header>
      <div className="ai2-ranking-note">Ranking: qualidade efetiva 70% + custo 20% + latência 10%. A nota automática é usada por padrão; quando existir avaliação humana, ela passa a ser a qualidade efetiva daquela execução.</div>
      <div className="ai2-table-wrap"><table><thead><tr><th>#</th><th>Modelo</th><th>Ranking</th><th>Auto</th><th>Humana</th><th>Efetiva</th><th>Aprovação auto</th><th>Custo médio</th><th>Latência média</th></tr></thead><tbody>
        {bench.ranking.map((row, index) => <tr key={row.model}><td>{index + 1}</td><td><strong>{row.model}</strong><small>{row.provider}</small></td><td><strong>{Number(row.rankingScore || 0).toFixed(1)}</strong></td><td>{Number(row.avgAutoQuality || 0).toFixed(1)}</td><td>{row.avgHumanQuality == null ? "—" : Number(row.avgHumanQuality).toFixed(1)}</td><td><strong>{Number(row.avgQuality || 0).toFixed(1)}</strong></td><td>{pct(row.passRate)}</td><td>{usd(row.avgCost, 8)}</td><td>{Math.round(row.avgLatency || 0).toLocaleString("pt-BR")} ms</td></tr>)}
        {!bench.ranking.length && <tr><td colSpan="9" className="ai2-empty">Execute benchmarks para formar o ranking.</td></tr>}
      </tbody></table></div>

      <header className="ai2-history-header"><div><span>MATRIZ DE CAPACIDADE</span><h3>Melhor IA por tipo de tarefa</h3></div></header>
      <div className="ai2-ranking-note">A matriz usa a execução válida mais recente de cada caso por modelo. O vencedor combina qualidade 70% + custo 20% + latência 10%, excluindo o Mock da competição.</div>
      <div className="ai2-table-wrap"><table><thead><tr><th>Capacidade</th><th>Vencedor</th><th>Score</th><th>Qualidade</th><th>Aprovação</th><th>Latência</th><th>Custo</th><th>Concorrentes</th></tr></thead><tbody>
        {(bench.capabilityMatrix || []).map((item) => <tr key={item.capability}><td><strong>{item.capability}</strong></td><td><strong>{item.winner?.model || "—"}</strong><small>{item.winner?.provider || "—"}</small></td><td>{item.winner ? Number(item.winner.rankingScore || 0).toFixed(1) : "—"}</td><td>{item.winner ? Number(item.winner.avgQuality || 0).toFixed(1) : "—"}</td><td>{item.winner ? pct(item.winner.passRate) : "—"}</td><td>{item.winner ? `${Math.round(item.winner.avgLatency || 0).toLocaleString("pt-BR")} ms` : "—"}</td><td>{item.winner ? usd(item.winner.avgCost, 8) : "—"}</td><td>{(item.models || []).map((m) => `${m.model} (${Number(m.rankingScore || 0).toFixed(1)})`).join(" · ") || "—"}</td></tr>)}
        {!(bench.capabilityMatrix || []).length && <tr><td colSpan="8" className="ai2-empty">Execute a bateria completa para formar a matriz de capacidade.</td></tr>}
      </tbody></table></div>

      <header className="ai2-history-header"><div><span>HISTÓRICO</span><h3>Últimos testes</h3></div></header>
      <div className="ai2-table-wrap"><table><thead><tr><th>Data</th><th>Teste</th><th>Modelo</th><th>Status</th><th>Auto</th><th>Latência</th><th>Custo</th><th>Humana / erro</th></tr></thead><tbody>
        {bench.runs.map((run) => { const failed = run.run_status === "FAILED"; return <tr key={run.id} className={failed ? "ai2-row-error" : ""}><td>{new Date(run.created_at).toLocaleString("pt-BR")}</td><td><strong>{run.case?.title || "Teste livre"}</strong><small>{run.case?.category || "—"}</small></td><td>{run.model_code || "—"}<small>{run.provider_code || "—"}</small></td><td><span className={`ai2-status ${failed ? "off" : "on"}`}>{failed ? "FAILED" : "SUCCESS"}</span></td><td>{run.auto_score == null ? "—" : Number(run.auto_score).toFixed(1)}</td><td>{run.latency_ms == null ? "—" : `${Number(run.latency_ms).toLocaleString("pt-BR")} ms`}</td><td>{usd(run.cost_usd, 8)}</td><td>{failed ? <code className="ai2-error-code">{run.error_message || run.error_code || "Falha de execução"}{run.http_status ? ` · HTTP ${run.http_status}` : ""}</code> : (run.score?.final_score == null ? "Pendente" : Number(run.score.final_score).toFixed(1))}</td></tr>})}
        {!bench.runs.length && <tr><td colSpan="8" className="ai2-empty">Nenhum benchmark executado ainda.</td></tr>}
      </tbody></table></div>
    </article>
  </section>;
}

export default function AISection() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("Visão geral");
  const [busy, setBusy] = useState("");
  const [groqSmoke, setGroqSmoke] = useState(null);
  const [routeForm, setRouteForm] = useState({ operationType: "*", level: 1, modelId: "", fallbackModelId: "", minQualityScore: 0 });
  const [limitForm, setLimitForm] = useState({ organizationId: "", operationType: "*", monthlyOperations: "500", monthlyCostUsd: "", hardLimit: true });

  async function load() {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/admin/ai", { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.message || "Falha ao carregar PLENIUM AI.");
      setData(payload);
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(); }, []);

  async function patch(entity, id, changes) {
    setBusy(`${entity}:${id}`); setError("");
    try {
      const response = await fetch("/api/admin/ai", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ entity, id, ...changes }) });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.message || "Não foi possível salvar.");
      await load();
    } catch (err) { setError(err.message); }
    finally { setBusy(""); }
  }

  async function post(body) {
    setBusy("create"); setError("");
    try {
      const response = await fetch("/api/admin/ai", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.message || "Não foi possível salvar.");
      await load();
      return true;
    } catch (err) { setError(err.message); return false; }
    finally { setBusy(""); }
  }

  async function testGroqConnection() {
    setBusy("groq-smoke"); setError(""); setGroqSmoke(null);
    try {
      const response = await fetch("/api/admin/ai", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "groq_smoke" }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.message || "Não foi possível executar o teste Groq.");
      setGroqSmoke(payload);
    } catch (err) { setError(err.message); }
    finally { setBusy(""); }
  }

  const providerMap = useMemo(() => Object.fromEntries((data?.providers || []).map((item) => [item.id, item])), [data]);
  const modelMap = useMemo(() => Object.fromEntries((data?.models || []).map((item) => [item.id, item])), [data]);
  const organizationMap = useMemo(() => Object.fromEntries((data?.organizations || []).map((item) => [item.id, item])), [data]);

  if (loading) return <section className="ai2-loading">Carregando PLENIUM AI Engine…</section>;

  return (
    <div className="ai2-shell">
      <section className="ai2-hero">
        <div>
          <span>PLENIUM AI ENGINE · v0.8.2</span>
          <h2>Controle a inteligência e preserve a margem.</h2>
          <p>Administre providers, modelos, níveis L0–L4, rotas, consumo, limites e custo real sem expor fornecedores aos clientes.</p>
        </div>
        <div className="ai2-engine-state">
          <span className="ai2-live-dot" />
          <div><strong>AI Router operacional</strong><small>{(data?.providers || []).filter((item) => item.active).length} provider(s) ativo(s)</small></div>
        </div>
      </section>

      {error && <div className="ai2-error">{error}</div>}
      {!data?.serviceRoleConfigured && <div className="ai2-warning">Leitura liberada. Para ativar/desativar providers e editar custos, configure <strong>SUPABASE_SERVICE_ROLE_KEY</strong> na Vercel.</div>}

      <section className="ai2-metrics">
        <article><span>Operações observadas</span><strong>{data?.metrics?.operations || 0}</strong><small>últimas 250 operações</small></article>
        <article><span>Taxa de sucesso</span><strong>{pct(data?.metrics?.successRate)}</strong><small>execuções concluídas</small></article>
        <article><span>Custo de IA</span><strong>{usd(data?.metrics?.totalCostUsd)}</strong><small>custo bruto registrado</small></article>
        <article><span>Margem de IA</span><strong>{pct(data?.metrics?.marginRate)}</strong><small>{usd(data?.metrics?.marginUsd)} acumulados</small></article>
        <article><span>Fallback</span><strong>{pct(data?.metrics?.fallbackRate)}</strong><small>troca automática de modelo</small></article>
      </section>

      <div className="ai2-tabs">
        {["Visão geral", "Benchmark", "Providers", "Modelos", "Rotas", "Consumo", "Limites", "Chatbot Standard"].map((item) => <button key={item} className={tab === item ? "active" : ""} onClick={() => setTab(item)}>{item}</button>)}
      </div>

      {tab === "Visão geral" && (
        <section className="ai2-grid">
          <article className="ai2-panel">
            <header><div><span>ROTEAMENTO</span><h3>Níveis de inteligência</h3></div></header>
            <div className="ai2-levels">{levels.map((item) => {
              const models = (data?.models || []).filter((model) => Number(model.level) === item.id && model.active);
              return <div key={item.id}><strong>{item.name}</strong><span>{item.label}</span><small>{models.length} modelo(s) ativo(s)</small></div>;
            })}</div>
          </article>
          <article className="ai2-panel">
            <header><div><span>ESTRATÉGIA</span><h3>Princípios do Engine</h3></div></header>
            <ul className="ai2-principles"><li>✓ O cliente compra capacidade PLENIUM AI, não fornecedor.</li><li>✓ Toda chamada passa pelo AI Router central.</li><li>✓ O menor custo só vence quando atinge a qualidade mínima.</li><li>✓ L4 pode exigir validação ou fallback antes da entrega.</li><li>✓ Consumo e margem são registrados por organização.</li></ul>
          </article>
        </section>
      )}

      {tab === "Chatbot Standard" && <ChatbotAIPanel />}
      {tab === "Benchmark" && <BenchmarkPanel onError={setError} />}

      {tab === "Providers" && <section className="ai2-panel"><header><div><span>FORNECEDORES</span><h3>Providers conectáveis</h3><p>Ativação do catálogo, credencial e prontidão são estados independentes. Um provider sem credencial não participa do Benchmark nem do Router produtivo.</p></div></header><div className="ai2-table-wrap"><table><thead><tr><th>Provider</th><th>Código</th><th>Prioridade</th><th>Credencial</th><th>Benchmark</th><th>Produção</th><th>Catálogo</th><th>Ação</th></tr></thead><tbody>{(data?.providers || []).map((item) => { const r=item.readiness||{}; return <tr key={item.id}><td><strong>{item.name}</strong></td><td>{item.code}</td><td>{item.priority}</td><td><span className={`ai2-status ${r.configured ? "on" : "off"}`}>{r.configured ? "Configurado" : "Sem credencial"}</span>{!r.configured && r.credentialEnv ? <small>{r.credentialEnv}</small> : null}</td><td><span className={`ai2-status ${r.benchmarkEnabled ? "on" : "off"}`}>{r.benchmarkEnabled ? "Habilitado" : "Bloqueado"}</span></td><td><span className={`ai2-status ${r.productionEnabled ? "on" : "off"}`}>{r.productionEnabled ? "Habilitada" : "Bloqueada"}</span></td><td><span className={`ai2-status ${item.active ? "on" : "off"}`}>{item.active ? "Ativo" : "Inativo"}</span></td><td><div className="ai2-actions"><button disabled={busy === `provider:${item.id}` || (!item.active && !r.configured)} title={!item.active && !r.configured ? `Configure ${r.credentialEnv || "a credencial"} antes de ativar` : ""} onClick={() => patch("provider", item.id, { active: !item.active })}>{item.active ? "Desativar" : "Ativar"}</button>{item.code === "groq" ? <button disabled={busy === "groq-smoke" || !r.configured} onClick={testGroqConnection}>{busy === "groq-smoke" ? "Testando…" : "Testar conexão"}</button> : null}</div></td></tr>})}</tbody></table></div>{groqSmoke ? <div className={groqSmoke.ok ? "ai2-warning" : "ai2-error"} style={{ marginTop: 16 }}><strong>{groqSmoke.ok ? "Groq conectado" : "Falha no teste Groq"}</strong><div style={{ marginTop: 8 }}>Etapa: <code>{groqSmoke.stage}</code> · Código: <code>{groqSmoke.code}</code> · Modelo: <code>{groqSmoke.model || "—"}</code></div><div style={{ marginTop: 6 }}>{groqSmoke.message}</div>{groqSmoke.groqHttpStatus ? <div style={{ marginTop: 6 }}>HTTP Groq: <strong>{groqSmoke.groqHttpStatus}</strong></div> : null}{groqSmoke.completionLatencyMs != null ? <div style={{ marginTop: 6 }}>Latência Chat Completion: <strong>{Number(groqSmoke.completionLatencyMs).toLocaleString("pt-BR")} ms</strong></div> : null}{Array.isArray(groqSmoke.nearbyModels) && groqSmoke.nearbyModels.length ? <div style={{ marginTop: 6 }}>Modelos Qwen disponíveis: <code>{groqSmoke.nearbyModels.join(", ")}</code></div> : null}{groqSmoke.output ? <pre style={{ whiteSpace: "pre-wrap", marginTop: 10 }}>{groqSmoke.output}</pre> : null}</div> : null}</section>}

      {tab === "Modelos" && <section className="ai2-panel"><header><div><span>CATÁLOGO</span><h3>Modelos e custo de inferência</h3></div></header><div className="ai2-table-wrap"><table><thead><tr><th>Modelo</th><th>Provider</th><th>Nível</th><th>Input / 1M</th><th>Output / 1M</th><th>Referência / 1M</th><th>Modo</th><th>Status</th></tr></thead><tbody>{(data?.models || []).map((item) => <tr key={item.id}><td><strong>{item.name}</strong><small>{item.code}</small></td><td>{item.provider?.name || providerMap[item.provider_id]?.name || "—"}</td><td><span className="ai2-level-pill">{levelName(item.level)}</span></td><td>{usd(item.input_cost_per_million, 3)}</td><td>{usd(item.output_cost_per_million, 3)}</td><td>{usd(item.reference_input_cost_per_million ?? item.input_cost_per_million,3)} / {usd(item.reference_output_cost_per_million ?? item.output_cost_per_million,3)}</td><td>{item.billing_mode || "PAID"}</td><td><div className="ai2-actions"><button onClick={() => { const input = window.prompt("Custo de entrada por 1M tokens (USD)", item.input_cost_per_million); if (input === null) return; const output = window.prompt("Custo de saída por 1M tokens (USD)", item.output_cost_per_million); if (output === null) return; patch("model", item.id, { input_cost_per_million: Number(input), output_cost_per_million: Number(output) }); }}>Editar custos</button><button onClick={() => { const ri=window.prompt("Custo de REFERÊNCIA de entrada por 1M tokens (USD)", item.reference_input_cost_per_million ?? item.input_cost_per_million); if(ri===null)return; const ro=window.prompt("Custo de REFERÊNCIA de saída por 1M tokens (USD)", item.reference_output_cost_per_million ?? item.output_cost_per_million); if(ro===null)return; const mode=window.prompt("Modo: FREE_TIER, PAID, RESERVED ou INTERNAL", item.billing_mode || "PAID"); if(mode===null)return; patch("model",item.id,{reference_input_cost_per_million:Number(ri),reference_output_cost_per_million:Number(ro),billing_mode:String(mode).toUpperCase()}); }}>Referência</button><button className={item.active ? "ai2-toggle on" : "ai2-toggle"} disabled={busy === `model:${item.id}`} onClick={() => patch("model", item.id, { active: !item.active })}>{item.active ? "Ativo" : "Inativo"}</button></div></td></tr>)}</tbody></table></div></section>}

      {tab === "Rotas" && <section className="ai2-panel"><header><div><span>AI ROUTER</span><h3>Rotas e fallback</h3></div></header><form className="ai2-form" onSubmit={async (e) => { e.preventDefault(); if (await post({ entity: "route", ...routeForm })) setRouteForm({ operationType: "*", level: 1, modelId: "", fallbackModelId: "", minQualityScore: 0 }); }}><label>Operação<input value={routeForm.operationType} onChange={(e) => setRouteForm((v) => ({ ...v, operationType: e.target.value }))} /></label><label>Nível<select value={routeForm.level} onChange={(e) => setRouteForm((v) => ({ ...v, level: Number(e.target.value) }))}>{levels.map((x) => <option key={x.id} value={x.id}>{x.name} — {x.label}</option>)}</select></label><label>Modelo principal<select value={routeForm.modelId} onChange={(e) => setRouteForm((v) => ({ ...v, modelId: e.target.value }))}><option value="">Automático</option>{(data?.models || []).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label><label>Fallback<select value={routeForm.fallbackModelId} onChange={(e) => setRouteForm((v) => ({ ...v, fallbackModelId: e.target.value }))}><option value="">Sem fallback fixo</option>{(data?.models || []).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label><label>Qualidade mínima<input type="number" min="0" max="100" value={routeForm.minQualityScore} onChange={(e) => setRouteForm((v) => ({ ...v, minQualityScore: Number(e.target.value) }))} /></label><button className="root2-button primary" disabled={busy === "create"}>+ Criar rota</button></form><div className="ai2-table-wrap"><table><thead><tr><th>Operação</th><th>Nível</th><th>Principal</th><th>Fallback</th><th>Qualidade mín.</th><th>Status</th></tr></thead><tbody>{(data?.routes || []).map((item) => <tr key={item.id}><td><strong>{item.operation_type}</strong></td><td>{levelName(item.level)}</td><td>{item.model?.name || modelMap[item.model_id]?.name || "Automático"}</td><td>{item.fallback?.name || modelMap[item.fallback_model_id]?.name || "—"}</td><td>{item.min_quality_score}</td><td><button className={item.active ? "ai2-toggle on" : "ai2-toggle"} onClick={() => patch("route", item.id, { active: !item.active })}>{item.active ? "Ativa" : "Inativa"}</button></td></tr>)}</tbody></table></div></section>}

      {tab === "Consumo" && <section className="ai2-panel"><header><div><span>PLENIUM AI · v0.9.3</span><h3>Centro de Custos e Rentabilidade</h3><p>Separa custo faturado do custo econômico de referência para medir o benefício real de Free Tier e preparar a escala.</p></div></header>
        <div className="ai2-metrics">
          <article><span>Operações no mês</span><strong>{data?.economics?.monthOperations || 0}</strong><small>execuções SUCCESS</small></article>
          <article><span>Custo faturado</span><strong>{usd(data?.economics?.billedMonthUsd, 6)}</strong><small>valor efetivamente cobrado</small></article>
          <article><span>Custo de referência</span><strong>{usd(data?.economics?.referenceMonthUsd, 6)}</strong><small>valor econômico sem subsídio</small></article>
          <article><span>Economia Free Tier</span><strong>{usd(data?.economics?.savingsMonthUsd, 6)}</strong><small>{pct(data?.economics?.savingsRate)} do custo de referência</small></article>
          <article><span>Média / operação</span><strong>{usd(data?.economics?.avgBilledPerOperation, 6)}</strong><small>custo faturado médio</small></article>
          <article><span>Projeção mensal</span><strong>{usd(data?.economics?.projectedBilledMonthUsd, 4)}</strong><small>ritmo atual de consumo</small></article>
        </div>
        <h4>Atribuição econômica do consumo</h4><div className="ai2-grid ai2-grid-3" style={{display:"grid",gridTemplateColumns:"repeat(auto-fit, minmax(220px, 1fr))",gap:16,marginTop:16,marginBottom:24}}><Metric label="Interno PLENIUM" value={`${data?.economics?.attributionSummary?.internal?.operations||0} operações`} hint="ROOT, benchmark e desenvolvimento"/><Metric label="Clientes" value={`${data?.economics?.attributionSummary?.clients?.operations||0} operações`} hint="consumo ligado a cliente/contrato"/><Metric label="Não atribuído" value={`${data?.economics?.attributionSummary?.unassigned?.operations||0} operações`} hint="deve tender a zero em produção"/></div><h4>Rentabilidade por cliente e plano</h4>
        <p className="ai2-help">Receita mensal vem dos contratos ativos. Custos de IA em USD são convertidos pela taxa operacional de {Number(data?.economics?.usdBrlRate||0).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2})} BRL/USD.</p>
        <div className="ai2-table-wrap"><table><thead><tr><th>Cliente</th><th>Receita/mês</th><th>Operações IA</th><th>IA faturada</th><th>IA referência</th><th>% receita IA</th><th>Margem após IA</th></tr></thead><tbody>{(data?.economics?.clientEconomics||[]).map((item)=><tr key={item.organizationId}><td><strong>{item.clientName}</strong></td><td>{item.monthlyRevenueBrl>0?new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(item.monthlyRevenueBrl):"Sem contrato ativo"}</td><td>{item.operations}</td><td>{new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL",minimumFractionDigits:4}).format(item.billedBrl||0)}</td><td>{new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL",minimumFractionDigits:4}).format(item.referenceBrl||0)}</td><td>{item.aiRevenueShareReference==null?"—":pct(item.aiRevenueShareReference)}</td><td>{item.aiMarginReferenceBrl==null?"—":new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(item.aiMarginReferenceBrl)}</td></tr>)}{!(data?.economics?.clientEconomics||[]).length&&<tr><td colSpan="7" className="ai2-empty">Sem consumo atribuído a clientes neste mês.</td></tr>}</tbody></table></div>
        <h4>Simulação de escala</h4>
        <div className="ai2-table-wrap"><table><thead><tr><th>Operações/mês</th><th>Custo faturado estimado</th><th>Custo econômico estimado</th><th>Referência em BRL</th></tr></thead><tbody>{(data?.economics?.simulations||[]).map((item)=><tr key={item.operations}><td><strong>{Number(item.operations).toLocaleString("pt-BR")}</strong></td><td>{usd(item.billedUsd,4)}</td><td>{usd(item.referenceUsd,4)}</td><td>{new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL",minimumFractionDigits:2,maximumFractionDigits:4}).format(item.referenceBrl||0)}</td></tr>)}</tbody></table></div>
        <h4>Economia por modelo</h4><div className="ai2-table-wrap"><table><thead><tr><th>Modelo</th><th>Provider</th><th>Operações</th><th>Tokens entrada</th><th>Tokens saída</th><th>Faturado</th><th>Referência</th><th>Economia</th></tr></thead><tbody>{(data?.economics?.byModel || []).map((item)=><tr key={item.model}><td><strong>{item.model}</strong></td><td>{item.provider}</td><td>{item.operations}</td><td>{Number(item.inputTokens||0).toLocaleString("pt-BR")}</td><td>{Number(item.outputTokens||0).toLocaleString("pt-BR")}</td><td>{usd(item.billedCostUsd,6)}</td><td>{usd(item.referenceCostUsd,6)}</td><td>{usd(Math.max(0,Number(item.referenceCostUsd||0)-Number(item.billedCostUsd||0)),6)}</td></tr>)}{!(data?.economics?.byModel||[]).length&&<tr><td colSpan="8" className="ai2-empty">Sem consumo no mês.</td></tr>}</tbody></table></div>
        <h4>Operações recentes</h4><div className="ai2-table-wrap"><table><thead><tr><th>Data</th><th>Operação</th><th>Nível</th><th>Modelo</th><th>Tokens</th><th>Custo</th><th>Status</th></tr></thead><tbody>{(data?.operations || []).slice(0,250).map((item) => <tr key={item.id}><td>{new Date(item.created_at).toLocaleString("pt-BR")}</td><td>{item.operation_type}</td><td>{levelName(item.requested_level)}</td><td>{modelMap[item.model_id]?.name || "—"}</td><td>{Number(item.input_tokens || 0) + Number(item.output_tokens || 0)}</td><td>{usd(item.cost_usd, 6)}</td><td><span className={`ai2-status ${item.status === "SUCCESS" ? "on" : "off"}`}>{item.status}</span></td></tr>)}{!(data?.operations || []).length && <tr><td colSpan="7" className="ai2-empty">Nenhuma operação real registrada ainda.</td></tr>}</tbody></table></div></section>}

      {tab === "Limites" && <section className="ai2-panel"><header><div><span>PROTEÇÃO DE MARGEM</span><h3>Franquias por cliente</h3></div></header><form className="ai2-form ai2-limit-form" onSubmit={async (e) => { e.preventDefault(); await post({ entity: "limit", ...limitForm }); }}><label>Cliente<select required value={limitForm.organizationId} onChange={(e) => setLimitForm((v) => ({ ...v, organizationId: e.target.value }))}><option value="">Selecione</option>{(data?.organizations || []).map((o) => <option key={o.id} value={o.id}>{o.name || o.legal_name || o.id}</option>)}</select></label><label>Operação<input value={limitForm.operationType} onChange={(e) => setLimitForm((v) => ({ ...v, operationType: e.target.value }))} /></label><label>Operações/mês<input type="number" min="0" value={limitForm.monthlyOperations} onChange={(e) => setLimitForm((v) => ({ ...v, monthlyOperations: e.target.value }))} /></label><label>Teto de custo USD<input type="number" min="0" step="0.01" value={limitForm.monthlyCostUsd} onChange={(e) => setLimitForm((v) => ({ ...v, monthlyCostUsd: e.target.value }))} /></label><label className="ai2-check"><input type="checkbox" checked={limitForm.hardLimit} onChange={(e) => setLimitForm((v) => ({ ...v, hardLimit: e.target.checked }))} /> Bloqueio rígido</label><button className="root2-button primary" disabled={busy === "create"}>Salvar limite</button></form><div className="ai2-table-wrap"><table><thead><tr><th>Cliente</th><th>Operação</th><th>Operações/mês</th><th>Custo/mês</th><th>Regra</th><th>Status</th></tr></thead><tbody>{(data?.limits || []).map((item) => <tr key={item.id}><td>{organizationMap[item.organization_id]?.name || organizationMap[item.organization_id]?.legal_name || item.organization_id}</td><td>{item.operation_type}</td><td>{item.monthly_operations ?? "Ilimitado"}</td><td>{item.monthly_cost_usd == null ? "—" : usd(item.monthly_cost_usd, 2)}</td><td>{item.hard_limit ? "Bloquear" : "Alertar"}</td><td><span className={`ai2-status ${item.active ? "on" : "off"}`}>{item.active ? "Ativo" : "Inativo"}</span></td></tr>)}{!(data?.limits || []).length && <tr><td colSpan="6" className="ai2-empty">Nenhum limite personalizado cadastrado.</td></tr>}</tbody></table></div></section>}
    </div>
  );
}
