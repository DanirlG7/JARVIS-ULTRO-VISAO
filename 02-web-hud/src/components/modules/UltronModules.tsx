import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Check, Play, Plus, Send } from "lucide-react";
import {
  type ComplexityLevel,
  type DebateResponse,
  hudApi,
  type OverrideItem,
  type ProjectReportView,
  type QuotasResponse,
  type WorkerTaskView,
} from "@/api/client";
import { extractErrorMessage, MetricTile, ModuleShell } from "@/components/modules/ModuleShell";
import { getModuleMeta } from "@/components/modules/moduleRegistry";
import { useAuth } from "@/context/AuthContext";

interface UltronModuleProps {
  onClose: () => void;
  onQuotasRefresh?: () => void;
}

export const UltronFinOpsModule: React.FC<UltronModuleProps> = ({ onClose, onQuotasRefresh }) => {
  const meta = getModuleMeta("ultron:finops");
  const { handleApiError } = useAuth();
  const [quotas, setQuotas] = useState<QuotasResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await hudApi.getQuotas();
      setQuotas(data);
      onQuotasRefresh?.();
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Erro ao carregar auditoria FinOps e cotas."));
    } finally {
      setLoading(false);
    }
  }, [handleApiError, onQuotasRefresh]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <ModuleShell
      title={meta.title}
      subtitle={meta.subtitle}
      icon={meta.icon}
      loading={loading}
      error={error}
      onRefresh={() => void load()}
      onClose={onClose}
    >
      {quotas && (
        <>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <MetricTile
              label="PC Local"
              value={quotas.localOnline ? quotas.nodes[0]?.state || "ONLINE" : "OFFLINE"}
              tone={quotas.localOnline ? "good" : "warn"}
            />
            <MetricTile
              label="Chamadas (24h)"
              value={String(quotas.ledger24h?.totalCalls ?? 0)}
              detail={`429: ${quotas.ledger24h?.total429 ?? 0}`}
            />
            <MetricTile
              label="Tokens (24h)"
              value={String((quotas.ledger24h?.totalTokensIn ?? 0) + (quotas.ledger24h?.totalTokensOut ?? 0))}
              detail={`In: ${quotas.ledger24h?.totalTokensIn ?? 0} · Out: ${quotas.ledger24h?.totalTokensOut ?? 0}`}
            />
            <MetricTile
              label="Chamadas (7d)"
              value={String(quotas.ledger7d?.totalCalls ?? 0)}
              detail={`429: ${quotas.ledger7d?.total429 ?? 0}`}
            />
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {quotas.providers.map((p) => {
              const pct = p.utilizationRatio * 100;
              return (
                <MetricTile
                  key={p.providerName}
                  label={`${p.providerName} · ${p.tier}`}
                  value={`${p.tokensUsedToday.toLocaleString("pt-BR")} tokens`}
                  detail={`${p.status} · ${p.requestsUsedToday} reqs${p.burnRateAlert ? " · BURN ALERT" : ""}`}
                  tone={p.burnRateAlert || p.status !== "ACTIVE" ? "warn" : "default"}
                  progressPct={p.dailyTokenLimit ? pct : null}
                />
              );
            })}
          </div>
        </>
      )}
    </ModuleShell>
  );
};

export const UltronDebateModule: React.FC<UltronModuleProps> = ({ onClose, onQuotasRefresh }) => {
  const meta = getModuleMeta("ultron:debate");
  const { handleApiError } = useAuth();

  const [idea, setIdea] = useState("");
  const [pastOverrides, setPastOverrides] = useState("");
  const [complexity, setComplexity] = useState<ComplexityLevel>("MEDIUM");
  const [sensitive, setSensitive] = useState(false);
  const [result, setResult] = useState<DebateResponse | null>(null);

  const [running, setRunning] = useState(false);
  const [savingOverride, setSavingOverride] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function handleRunDebate(e: React.FormEvent) {
    e.preventDefault();
    if (!idea.trim() || running) return;
    setRunning(true);
    setError(null);
    setNotice(null);
    try {
      const res = await hudApi.debate({
        idea: idea.trim(),
        pastOverrides: pastOverrides.trim() || null,
        complexity,
        sensitive,
      });
      setResult(res);
      onQuotasRefresh?.();
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Falha ao executar debate multi-agente."));
    } finally {
      setRunning(false);
    }
  }

  async function handleSaveChoice(choice: string) {
    if (!idea.trim() || !result) return;
    setSavingOverride(true);
    try {
      await hudApi.createOverride({
        topic: idea.trim().slice(0, 120),
        jarvisAdvice: result.optionA.slice(0, 400),
        ultronWarning: result.optionB.slice(0, 400),
        userChoice: choice,
      });
      setNotice("Decisão registrada em Overrides para auditoria futura.");
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Falha ao registrar override."));
    } finally {
      setSavingOverride(false);
    }
  }

  return (
    <ModuleShell
      title={meta.title}
      subtitle={meta.subtitle}
      icon={meta.icon}
      loading={running}
      error={error}
      notice={notice}
      onClose={onClose}
    >
      <form onSubmit={handleRunDebate} className="space-y-2">
        <textarea
          rows={2}
          value={idea}
          onChange={(e) => setIdea(e.target.value)}
          placeholder="Descreva a decisão técnica ou estratégica para o confronto A vs B..."
          className="w-full rounded-xl border border-white/10 bg-black/50 px-3 py-2 text-xs text-white placeholder-neutral-500 focus:border-red-400/50 focus:outline-none"
        />
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={pastOverrides}
            onChange={(e) => setPastOverrides(e.target.value)}
            placeholder="Contexto / overrides anteriores (opcional)"
            className="min-w-[200px] flex-1 rounded-lg border border-white/10 bg-black/50 px-2.5 py-1.5 text-xs text-white placeholder-neutral-500"
          />
          <select
            value={complexity}
            onChange={(e) => setComplexity(e.target.value as ComplexityLevel)}
            className="rounded-lg border border-white/10 bg-black/50 px-2.5 py-1.5 text-xs text-white"
          >
            <option value="LOW">LOW (Local)</option>
            <option value="NORMAL">NORMAL</option>
            <option value="MEDIUM">MEDIUM</option>
            <option value="CRITICAL">CRITICAL</option>
          </select>
          <label className="inline-flex items-center gap-1.5 text-[11px] text-neutral-300">
            <input
              type="checkbox"
              checked={sensitive}
              onChange={(e) => setSensitive(e.target.checked)}
              className="rounded border-white/20 bg-black"
            />
            Local (ADR-011)
          </label>
          <button
            type="submit"
            disabled={running || !idea.trim()}
            className="inline-flex items-center gap-1 rounded-lg border border-red-500/40 bg-red-500/20 px-3 py-1.5 text-xs font-medium text-red-100 hover:bg-red-500/30 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            {running ? "Debatendo..." : "Iniciar Debate"}
          </button>
        </div>
      </form>

      {result && (
        <div className="space-y-2.5">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="rounded-xl border border-cyan-500/25 bg-cyan-950/10 p-3">
              <div className="font-semibold text-cyan-200">Opção A · Prática / J.A.R.V.I.S.</div>
              <p className="mt-1 whitespace-pre-wrap text-[11px] leading-relaxed text-neutral-200">{result.optionA}</p>
            </div>
            <div className="rounded-xl border border-red-500/25 bg-red-950/10 p-3">
              <div className="font-semibold text-red-200">Opção B · Crítica / U.L.T.R.O.N.</div>
              <p className="mt-1 whitespace-pre-wrap text-[11px] leading-relaxed text-neutral-200">{result.optionB}</p>
            </div>
          </div>

          <div className="rounded-xl border border-amber-500/30 bg-amber-950/10 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-amber-200">Síntese · V.I.S.Ã.O.</span>
              <span className="font-mono text-[10px] text-neutral-400">
                {result.callsCount} chamadas · {result.providersUsed.join(", ")} · {result.totalTokensIn + result.totalTokensOut} tokens
              </span>
            </div>
            <p className="mt-1 whitespace-pre-wrap text-[11px] leading-relaxed text-neutral-100">{result.synthesis}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <button
                type="button"
                disabled={savingOverride}
                onClick={() => void handleSaveChoice("Seguir Opção A (J.A.R.V.I.S.)")}
                className="rounded-md border border-white/15 bg-black/40 px-2 py-1 text-[10px] text-neutral-200 hover:bg-white/10"
              >
                Registrar Opção A
              </button>
              <button
                type="button"
                disabled={savingOverride}
                onClick={() => void handleSaveChoice("Seguir Opção B / Crítica (U.L.T.R.O.N.)")}
                className="rounded-md border border-white/15 bg-black/40 px-2 py-1 text-[10px] text-neutral-200 hover:bg-white/10"
              >
                Registrar Opção B
              </button>
            </div>
          </div>
        </div>
      )}
    </ModuleShell>
  );
};

export const UltronOverridesModule: React.FC<UltronModuleProps> = ({ onClose }) => {
  const meta = getModuleMeta("ultron:overrides");
  const { handleApiError } = useAuth();

  const [items, setItems] = useState<OverrideItem[]>([]);
  const [topic, setTopic] = useState("");
  const [userChoice, setUserChoice] = useState("");
  const [ultronWarning, setUltronWarning] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setItems(await hudApi.listOverrides());
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Erro ao carregar overrides."));
    } finally {
      setLoading(false);
    }
  }, [handleApiError]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!topic.trim() || !userChoice.trim()) return;
    setBusy(true);
    try {
      await hudApi.createOverride({
        topic: topic.trim(),
        userChoice: userChoice.trim(),
        ultronWarning: ultronWarning.trim() || null,
      });
      setTopic("");
      setUserChoice("");
      setUltronWarning("");
      await load();
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Falha ao registrar override."));
    } finally {
      setBusy(false);
    }
  }

  async function handleMarkFailed(id: number) {
    setBusy(true);
    try {
      await hudApi.markOverrideFailed(id);
      await load();
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Falha ao marcar override."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ModuleShell
      title={meta.title}
      subtitle={meta.subtitle}
      icon={meta.icon}
      loading={loading}
      error={error}
      onRefresh={() => void load()}
      onClose={onClose}
    >
      <form onSubmit={handleAdd} className="grid grid-cols-1 gap-2 sm:grid-cols-4">
        <input
          type="text"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="Tema / decisão"
          className="rounded-lg border border-white/10 bg-black/50 px-2.5 py-1.5 text-xs text-white"
        />
        <input
          type="text"
          value={userChoice}
          onChange={(e) => setUserChoice(e.target.value)}
          placeholder="Escolha do operador"
          className="rounded-lg border border-white/10 bg-black/50 px-2.5 py-1.5 text-xs text-white"
        />
        <input
          type="text"
          value={ultronWarning}
          onChange={(e) => setUltronWarning(e.target.value)}
          placeholder="Alerta do U.L.T.R.O.N. (opcional)"
          className="rounded-lg border border-white/10 bg-black/50 px-2.5 py-1.5 text-xs text-white"
        />
        <button
          type="submit"
          disabled={busy || !topic.trim() || !userChoice.trim()}
          className="inline-flex items-center justify-center gap-1 rounded-lg border border-red-500/40 bg-red-500/20 px-3 py-1.5 text-xs text-red-100 disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" />
          Registrar
        </button>
      </form>

      <div className="space-y-1.5">
        {items.length === 0 ? (
          <p className="rounded-xl border border-white/10 bg-black/30 p-3 text-neutral-400">
            Nenhum override registrado.
          </p>
        ) : (
          items.map((item) => (
            <div key={item.id} className="rounded-xl border border-white/10 bg-black/40 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-white">{item.topic}</span>
                {item.failedLater ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-red-500/40 bg-red-500/15 px-2 py-0.5 text-[10px] text-red-200">
                    <AlertTriangle className="h-3 w-3" />
                    Falhou depois
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleMarkFailed(item.id)}
                    className="inline-flex items-center gap-1 rounded-md border border-white/15 px-2 py-0.5 text-[10px] text-neutral-300 hover:border-red-500/35 hover:text-red-200"
                  >
                    <Check className="h-3 w-3" />
                    Marcar falha posterior
                  </button>
                )}
              </div>
              <p className="mt-1 text-[11px] text-neutral-300">Escolha: {item.userChoice}</p>
              {item.ultronWarning && (
                <p className="mt-0.5 text-[11px] text-red-300/90">Alerta U.L.T.R.O.N.: {item.ultronWarning}</p>
              )}
            </div>
          ))
        )}
      </div>
    </ModuleShell>
  );
};

export const UltronFactoryModule: React.FC<UltronModuleProps> = ({ onClose }) => {
  const meta = getModuleMeta("ultron:factory");
  const { handleApiError } = useAuth();

  const [projectName, setProjectName] = useState("JARVIS-ULTRO-VISAO");
  const [projectDir, setProjectDir] = useState("C:\\JARVIS-ULTRO-VISAO");
  const [prompt, setPrompt] = useState("");
  const [useOllama, setUseOllama] = useState(true);
  const [tasks, setTasks] = useState<WorkerTaskView[]>([]);
  const [reports, setReports] = useState<ProjectReportView[]>([]);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [t, r] = await Promise.all([hudApi.listWorkerTasks(), hudApi.listProjectReports()]);
      setTasks(t.filter((x) => x.taskType === "CODE_FACTORY").slice(0, 6));
      setReports(r.slice(0, 6));
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Erro ao consultar fábrica de código e relatórios."));
    } finally {
      setLoading(false);
    }
  }, [handleApiError]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleEnqueue(e: React.FormEvent) {
    e.preventDefault();
    if (!projectName.trim() || !projectDir.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const task = await hudApi.enqueueWorkerTask("CODE_FACTORY", {
        project_name: projectName.trim(),
        project_dir: projectDir.trim(),
        prompt: prompt.trim() || `Auditoria técnica do projeto ${projectName.trim()}.`,
        use_ollama: useOllama,
      });
      setPrompt("");
      setNotice(`Tarefa CODE_FACTORY #${task.id} enfileirada (${task.status}).`);
      await load();
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Falha ao enfileirar CODE_FACTORY."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ModuleShell
      title={meta.title}
      subtitle={meta.subtitle}
      icon={meta.icon}
      loading={loading}
      error={error}
      notice={notice}
      onRefresh={() => void load()}
      onClose={onClose}
    >
      <form onSubmit={handleEnqueue} className="space-y-2 rounded-xl border border-white/10 bg-white/[0.02] p-3">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <input
            type="text"
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            placeholder="Nome do projeto"
            className="rounded-lg border border-white/10 bg-black/50 px-2.5 py-1.5 text-xs text-white"
          />
          <input
            type="text"
            value={projectDir}
            onChange={(e) => setProjectDir(e.target.value)}
            placeholder="Diretório permitido (WORKER_ALLOWED_ROOTS)"
            className="rounded-lg border border-white/10 bg-black/50 px-2.5 py-1.5 font-mono text-xs text-white"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Escopo da análise Mark I -> Mark II..."
            className="min-w-[200px] flex-1 rounded-lg border border-white/10 bg-black/50 px-2.5 py-1.5 text-xs text-white"
          />
          <label className="inline-flex items-center gap-1.5 text-[11px] text-neutral-300">
            <input
              type="checkbox"
              checked={useOllama}
              onChange={(e) => setUseOllama(e.target.checked)}
              className="rounded border-white/20 bg-black"
            />
            Usar Ollama local
          </label>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1 rounded-lg border border-red-500/40 bg-red-500/20 px-3 py-1.5 text-xs font-medium text-red-100 disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            Enfileirar
          </button>
        </div>
      </form>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div className="rounded-xl border border-white/10 bg-black/40 p-2.5">
          <div className="mb-1.5 font-medium text-neutral-200">Fila CODE_FACTORY</div>
          {tasks.length === 0 ? (
            <p className="text-[11px] text-neutral-500">Nenhuma execução recente.</p>
          ) : (
            <ul className="space-y-1">
              {tasks.map((t) => (
                <li key={t.id} className="rounded-lg bg-white/[0.03] px-2.5 py-1.5 text-[11px]">
                  <span className="font-mono text-white">#{t.id} · {t.status}</span>
                  <div className="truncate text-[10px] text-neutral-400">
                    {String(t.payload?.project_name || "")}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-xl border border-white/10 bg-black/40 p-2.5">
          <div className="mb-1.5 font-medium text-neutral-200">Relatórios gerados ({reports.length})</div>
          {reports.length === 0 ? (
            <p className="text-[11px] text-neutral-500">Nenhum relatório gerado ainda.</p>
          ) : (
            <ul className="max-h-44 space-y-1.5 overflow-y-auto">
              {reports.map((r) => (
                <li key={r.id} className="rounded-lg bg-white/[0.03] px-2.5 py-1.5 text-[11px]">
                  <div className="font-medium text-white">{r.projectName}</div>
                  <p className="line-clamp-2 text-[10px] text-neutral-400">
                    {r.architectureSummary || r.originalPrompt}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </ModuleShell>
  );
};
