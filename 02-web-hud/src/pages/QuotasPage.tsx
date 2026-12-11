import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Coins,
  Cpu,
  FolderOpen,
  HardDrive,
  Play,
  RefreshCw,
  Send,
} from "lucide-react";
import {
  hudApi,
  type ProjectReportView,
  type QuotaSummary,
  type QuotasResponse,
  type TelegramStatusSnapshot,
  type WorkerFileEntry,
  type WorkerTaskView,
} from "../api/client";
import { StatusPill } from "../components/StatusPill";
import { useAuth } from "../context/AuthContext";
import { usePersona } from "../context/PersonaThemeContext";

interface QuotasPageProps {
  quotasData: QuotasResponse | null;
  onQuotasUpdated: (data: QuotasResponse) => void;
}

function stateTone(state: string, online: boolean): "emerald" | "amber" | "red" | "cyan" | "neutral" {
  if (!online) return "red";
  switch (state.toUpperCase()) {
    case "IDLE":
    case "ACTIVE":
      return "emerald";
    case "WORK":
      return "cyan";
    case "GAMING":
    case "ECO":
      return "amber";
    default:
      return "neutral";
  }
}

function statusTone(status: QuotaSummary["status"]): "emerald" | "amber" | "neutral" {
  switch (status) {
    case "ACTIVE":
      return "emerald";
    case "COOLDOWN":
      return "amber";
    default:
      return "neutral";
  }
}

export const QuotasPage: React.FC<QuotasPageProps> = ({ quotasData, onQuotasUpdated }) => {
  const { handleApiError } = useAuth();
  const { theme } = usePersona();

  const [loading, setLoading] = useState(false);
  const [telegramStatus, setTelegramStatus] = useState<TelegramStatusSnapshot | null>(null);
  const [workerTasks, setWorkerTasks] = useState<WorkerTaskView[]>([]);
  const [projectReports, setProjectReports] = useState<ProjectReportView[]>([]);
  const [taskType, setTaskType] = useState<"FILE_JANITOR" | "CODE_FACTORY" | "RAG_INDEX">("FILE_JANITOR");
  const [taskTargetPath, setTaskTargetPath] = useState("");
  const [taskProjectName, setTaskProjectName] = useState("");
  const [taskProjectPrompt, setTaskProjectPrompt] = useState("");
  const [browsePath, setBrowsePath] = useState("");
  const [browseEntries, setBrowseEntries] = useState<WorkerFileEntry[]>([]);
  const [shortcutAction, setShortcutAction] = useState("OPEN_ALLOWED_DIR");
  const [shortcutTarget, setShortcutTarget] = useState("");
  const [workerNotice, setWorkerNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [quotas, tg, tasks, reports] = await Promise.all([
        hudApi.getQuotas(),
        hudApi.getTelegramStatus().catch(() => null),
        hudApi.listWorkerTasks().catch(() => []),
        hudApi.listProjectReports().catch(() => []),
      ]);
      onQuotasUpdated(quotas);
      setTelegramStatus(tg);
      setWorkerTasks(tasks);
      setProjectReports(reports);
    } catch (err) {
      handleApiError(err);
      setError(err instanceof Error ? err.message : "Erro ao carregar cotas.");
    } finally {
      setLoading(false);
    }
  }, [handleApiError, onQuotasUpdated]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const providers = quotasData?.providers || [];
  const nodes = quotasData?.nodes || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-mono text-base font-bold text-slate-100">
            <Activity className={`h-5 w-5 ${theme.accent}`} />
            <span>Governanca FinOps & Telemetria do No Local</span>
          </h2>
          <p className="text-xs text-slate-400">
            Monitoramento de `ai_providers_pool`, `node_heartbeat` (TTL 90s) e alerta aos 80% do limite mais restritivo.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void refresh()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 font-mono text-xs text-slate-200 hover:border-slate-500 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Atualizar Painel
        </button>
      </div>

      {error && (
        <div role="alert" className="flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-950/40 p-3 text-xs text-red-200">
          <AlertTriangle className="h-4 w-4 text-red-400" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <section className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4 lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider text-slate-300">
              <Cpu className="h-4 w-4 text-cyan-400" />
              <span>Estado do PC Local (RX 6600 / Worker)</span>
            </h3>
            <StatusPill
              label={quotasData?.localOnline ? "Inferencia local habilitada" : "Inferencia local indisponivel"}
              tone={quotasData?.localOnline ? "emerald" : "red"}
            />
          </div>

          {nodes.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-800 p-4 text-xs text-slate-500">
              Nenhum heartbeat recebido ainda (`03-local-worker` desligado ou ainda nao reportou).
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {nodes.map((node) => (
                <div
                  key={node.nodeName}
                  className="rounded-xl border border-slate-800 bg-slate-950/75 p-3.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-sm font-semibold text-slate-100">{node.nodeName}</span>
                    <StatusPill
                      label={`${node.state} · ${node.online ? "ONLINE" : "OFFLINE"}`}
                      tone={stateTone(node.state, node.online)}
                    />
                  </div>
                  <p className="mt-2 font-mono text-[11px] text-slate-400">
                    Ultimo heartbeat: {new Date(node.lastSeen).toLocaleString("pt-BR")}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4">
          <h3 className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider text-slate-300">
            <Send className="h-4 w-4 text-sky-400" />
            <span>Canal Telegram (ADR-015)</span>
          </h3>
          {telegramStatus ? (
            <div className="mt-3 space-y-2 text-xs text-slate-300">
              <div className="flex flex-wrap gap-2">
                <StatusPill
                  label={telegramStatus.configured ? "Configurado" : "Desativado / Sem token"}
                  tone={telegramStatus.configured ? "emerald" : "neutral"}
                />
                <StatusPill
                  label={telegramStatus.pollingActive ? "Polling ativo" : "Polling parado"}
                  tone={telegramStatus.pollingActive ? "cyan" : "neutral"}
                />
              </div>
              {telegramStatus.lastPollSuccessAt && (
                <p className="font-mono text-[11px] text-slate-400">
                  Ultimo poll OK: {new Date(telegramStatus.lastPollSuccessAt).toLocaleString("pt-BR")}
                </p>
              )}
              {telegramStatus.lastError && (
                <p className="font-mono text-[11px] text-amber-300">
                  Ultimo erro: {telegramStatus.lastError}
                </p>
              )}
            </div>
          ) : (
            <p className="mt-3 text-xs text-slate-500">Status do Telegram indisponivel.</p>
          )}
        </section>
      </div>

      <section className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-slate-300">
            Pool de Modelos (`ai_providers_pool`)
          </h3>
          <span className="font-mono text-[11px] text-slate-400">
            Hora Cuiaba: {quotasData?.serverTimeCuiaba || "--"}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {providers.map((p) => {
            const pct = Math.min(100, Math.round((p.utilizationRatio || 0) * 100));
            return (
              <div
                key={p.providerName}
                className={`rounded-xl border p-3.5 ${
                  p.burnRateAlert
                    ? "border-amber-500/50 bg-amber-950/20"
                    : "border-slate-800 bg-slate-950/70"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-xs font-bold text-slate-100">{p.providerName}</p>
                    <p className="font-mono text-[10px] text-slate-400">Tier: {p.tier}</p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <StatusPill label={p.status} tone={statusTone(p.status)} />
                    {p.burnRateAlert && <StatusPill label="Burn >= 80%" tone="amber" />}
                  </div>
                </div>

                <div className="mt-3 space-y-1.5 font-mono text-[11px] text-slate-300">
                  <div className="flex justify-between">
                    <span>Requisicoes (RPD):</span>
                    <span>
                      {p.requestsUsedToday} / {p.dailyRequestLimit ?? "N/A"}
                    </span>
                  </div>

                  <div className="flex justify-between">
                    <span>Tokens (TPD):</span>
                    <span>
                      {p.tier === "LOCAL"
                        ? `${p.tokensUsedToday} (local)`
                        : p.dailyTokenLimitInformed
                        ? `${p.tokensUsedToday} / ${p.dailyTokenLimit}`
                        : "Nao informado (controle RPD/TPM)"}
                    </span>
                  </div>

                  <div className="flex justify-between text-slate-400">
                    <span>RPM / TPM:</span>
                    <span>
                      {p.rpmLimit ?? "--"} RPM · {p.tpmLimit ?? "--"} TPM
                    </span>
                  </div>
                </div>

                <div className="mt-3">
                  <div className="mb-1 flex justify-between font-mono text-[10px] text-slate-400">
                    <span>Uso mais restritivo</span>
                    <span>{pct}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={`h-full transition-all ${
                        pct >= 80 ? "bg-amber-400" : "bg-cyan-400"
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {quotasData?.ledger24h && (
        <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider text-slate-300">
              <Coins className="h-4 w-4 text-emerald-400" />
              <span>FinOps Real (`ai_token_ledger`: 24h / 7 dias)</span>
            </h3>
            <span className="font-mono text-[11px] text-slate-400">
              24h: {quotasData.ledger24h.totalCalls} calls ·{" "}
              {quotasData.ledger24h.totalTokensIn + quotasData.ledger24h.totalTokensOut} tok ·{" "}
              {quotasData.ledger24h.total429}x 429
            </span>
          </div>
          {quotasData.ledger24h.byProvider.length === 0 ? (
            <p className="text-xs text-slate-500">Sem chamadas registradas nas ultimas 24h.</p>
          ) : (
            <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
              {quotasData.ledger24h.byProvider.map((item) => (
                <div
                  key={item.providerName}
                  className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5 font-mono text-[11px] text-slate-300"
                >
                  <p className="font-bold text-slate-100">{item.providerName}</p>
                  <p className="text-slate-400">
                    {item.calls} calls · {item.tokensIn}+{item.tokensOut} tok · {item.avgLatencyMs}ms
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <h3 className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider text-slate-300">
            <HardDrive className="h-4 w-4 text-cyan-400" />
            <span>Fila Autonoma do PC &amp; Projetos</span>
          </h3>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setError(null);
              setWorkerNotice(null);
              try {
                const payload: Record<string, unknown> = {};
                if (taskType === "CODE_FACTORY") {
                  if (taskTargetPath.trim()) payload.project_dir = taskTargetPath.trim();
                  if (taskProjectName.trim()) payload.project_name = taskProjectName.trim();
                  if (taskProjectPrompt.trim()) payload.prompt = taskProjectPrompt.trim();
                } else {
                  if (taskTargetPath.trim()) payload.target_dir = taskTargetPath.trim();
                  if (taskProjectName.trim()) payload.project_name = taskProjectName.trim();
                }
                const created = await hudApi.enqueueWorkerTask(taskType, payload);
                setWorkerNotice(`Tarefa #${created.id} (${created.taskType}) enfileirada.`);
                setTaskTargetPath("");
                setTaskProjectName("");
                setTaskProjectPrompt("");
                await refresh();
              } catch (err) {
                handleApiError(err);
                setError(err instanceof Error ? err.message : "Erro ao enfileirar tarefa local.");
              }
            }}
            className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/60 p-3"
          >
            <div className="flex flex-wrap gap-2">
              <select
                aria-label="Tipo de tarefa local"
                value={taskType}
                onChange={(e) => setTaskType(e.target.value as "FILE_JANITOR" | "CODE_FACTORY" | "RAG_INDEX")}
                className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-slate-100"
              >
                <option value="FILE_JANITOR">FILE_JANITOR</option>
                <option value="CODE_FACTORY">CODE_FACTORY</option>
                <option value="RAG_INDEX">RAG_INDEX</option>
              </select>
              <input
                type="text"
                aria-label="Pasta autorizada"
                placeholder="C:\pasta_em_WORKER_ALLOWED_ROOTS"
                value={taskTargetPath}
                onChange={(e) => setTaskTargetPath(e.target.value)}
                className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-slate-100"
              />
            </div>
            {taskType === "CODE_FACTORY" && (
              <div className="space-y-2">
                <input
                  type="text"
                  placeholder="Nome do projeto (para ULTRON_REPORT.md)"
                  value={taskProjectName}
                  onChange={(e) => setTaskProjectName(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100"
                />
                <input
                  type="text"
                  placeholder="Escopo / prompt do projeto (opcional)"
                  value={taskProjectPrompt}
                  onChange={(e) => setTaskProjectPrompt(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100"
                />
              </div>
            )}
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-1.5 font-mono text-[11px] font-semibold text-slate-950 hover:bg-cyan-400"
            >
              <Play className="h-3.5 w-3.5" />
              Enfileirar Tarefa Local
            </button>
          </form>

          {workerNotice && (
            <p className="font-mono text-[11px] text-emerald-300">{workerNotice}</p>
          )}

          {workerTasks.length > 0 && (
            <ul className="space-y-1.5 text-xs">
              {workerTasks.slice(0, 6).map((t) => (
                <li
                  key={t.id}
                  className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/75 px-2.5 py-1.5 font-mono text-[11px]"
                >
                  <span className="text-slate-200">
                    #{t.id} {t.taskType}
                  </span>
                  <StatusPill
                    label={t.status}
                    tone={t.status === "DONE" ? "emerald" : t.status === "FAILED" ? "red" : "amber"}
                  />
                </li>
              ))}
            </ul>
          )}

          {projectReports.length > 0 && (
            <div className="space-y-1.5 border-t border-slate-800 pt-2">
              <p className="font-mono text-[10px] uppercase text-slate-400">Relatorios de Software (`project_reports`)</p>
              {projectReports.slice(0, 3).map((r) => (
                <div key={r.id} className="rounded-lg border border-slate-800 bg-slate-950/75 p-2 text-xs">
                  <p className="font-mono font-bold text-slate-100">{r.projectName}</p>
                  <p className="text-[11px] text-slate-400">{r.architectureSummary}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <h3 className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider text-slate-300">
            <FolderOpen className="h-4 w-4 text-amber-400" />
            <span>Pastas Autorizadas &amp; Atalhos Seguros</span>
          </h3>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!browsePath.trim()) return;
              setError(null);
              try {
                const listed = await hudApi.listWorkerFiles(browsePath.trim(), 30);
                setBrowseEntries(listed.entries);
              } catch (err) {
                handleApiError(err);
                setError(err instanceof Error ? err.message : "Acesso recusado ou worker indisponivel.");
              }
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              aria-label="Caminho permitido no PC"
              placeholder="C:\Users\danie\Documents\Recibos"
              value={browsePath}
              onChange={(e) => setBrowsePath(e.target.value)}
              className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-slate-100"
            />
            <button
              type="submit"
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 font-mono text-xs text-slate-200 hover:border-amber-400"
            >
              Listar
            </button>
          </form>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!shortcutTarget.trim()) return;
              setError(null);
              setWorkerNotice(null);
              try {
                const res = await hudApi.runWorkerShortcut(shortcutAction, shortcutTarget.trim());
                setWorkerNotice(`Atalho ${res.action}: ${res.detail}`);
              } catch (err) {
                handleApiError(err);
                setError(err instanceof Error ? err.message : "Atalho recusado ou worker em GAMING/ECO.");
              }
            }}
            className="flex flex-wrap gap-2"
          >
            <select
              aria-label="Acao de atalho seguro"
              value={shortcutAction}
              onChange={(e) => setShortcutAction(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-[11px] text-slate-200"
            >
              <option value="OPEN_ALLOWED_DIR">OPEN_ALLOWED_DIR</option>
              <option value="OPEN_ALLOWED_FILE">OPEN_ALLOWED_FILE</option>
              <option value="OPEN_ALLOWED_URL">OPEN_ALLOWED_URL</option>
              <option value="LAUNCH_ALLOWED_APP">LAUNCH_ALLOWED_APP</option>
            </select>
            <input
              type="text"
              aria-label="Alvo do atalho seguro"
              placeholder="C:\pasta ou https://..."
              value={shortcutTarget}
              onChange={(e) => setShortcutTarget(e.target.value)}
              className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 font-mono text-xs text-slate-100"
            />
            <button
              type="submit"
              className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 font-mono text-[11px] text-amber-300 hover:border-amber-400"
            >
              Executar Atalho
            </button>
          </form>

          {browseEntries.length === 0 ? (
            <p className="text-xs text-slate-500">
              Informe um caminho dentro de `WORKER_ALLOWED_ROOTS` (modo IDLE/WORK).
            </p>
          ) : (
            <ul className="max-h-48 space-y-1 overflow-y-auto text-xs">
              {browseEntries.map((entry) => (
                <li
                  key={entry.path}
                  className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/75 px-2.5 py-1 font-mono text-[11px] text-slate-300"
                >
                  <span className="truncate">
                    {entry.isDir ? "[DIR] " : ""}
                    {entry.name}
                  </span>
                  <span className="text-slate-500">{entry.sizeBytes} B</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
};
