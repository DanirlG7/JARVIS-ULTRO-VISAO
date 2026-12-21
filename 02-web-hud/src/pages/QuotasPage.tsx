import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  FolderOpen,
  Play,
  RefreshCw,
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
import { StatusPill, type StatusTone } from "../components/StatusPill";
import { useAuth } from "../context/AuthContext";
import { usePersona } from "../context/PersonaThemeContext";

interface QuotasPageProps {
  quotasData: QuotasResponse | null;
  onQuotasUpdated: (data: QuotasResponse) => void;
}

function stateTone(state: string, online: boolean): StatusTone {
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

function statusTone(status: QuotaSummary["status"]): StatusTone {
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
  const primaryNode = nodes.find((n) => n.online) || nodes[0] || null;
  const activeProvidersCount = providers.filter((p) => p.status === "ACTIVE").length;
  const burnAlertsCount = providers.filter((p) => p.burnRateAlert).length;
  const peakProvider = providers.reduce<QuotaSummary | null>((best, curr) => {
    if (!best || (curr.utilizationRatio || 0) > (best.utilizationRatio || 0)) {
      return curr;
    }
    return best;
  }, null);
  const peakPct = Math.min(100, Math.round((peakProvider?.utilizationRatio || 0) * 100));
  const maxArc = 226.19;
  const gaugeArcLength = ((peakPct / 100) * maxArc).toFixed(2);
  const ledger = quotasData?.ledger24h;
  const totalTokens24h = ledger ? ledger.totalTokensIn + ledger.totalTokensOut : 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
        <div>
          <h2 className="hud-card-title">Governanca FinOps &amp; Telemetria do No Local</h2>
          <p className="mt-1 font-mono text-[11px] text-[var(--muted-foreground)]">
            Monitoramento de `ai_providers_pool`, `node_heartbeat` (TTL 90s) e teto de alerta em 80%.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void refresh()}
          disabled={loading}
          className="font-hud inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--content)] px-3 py-1.5 text-xs font-semibold text-[var(--foreground)] hover:border-[var(--primary)] disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Atualizar Painel
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-[var(--error)]/45 bg-[var(--card)] p-3 text-xs text-[var(--error)]"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* KPI Strip no padrao organizador */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="tilt-surface rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
          <div className="font-hud text-[11px] font-bold uppercase tracking-[0.09em] text-[var(--muted-foreground)]">
            PC Local (RX 6600)
          </div>
          <div
            className={`font-display mt-1.5 text-2xl font-extrabold tracking-tight ${
              quotasData?.localOnline ? "text-[var(--success)]" : "text-[var(--warning)]"
            }`}
          >
            {primaryNode ? primaryNode.state : "OFFLINE"}
          </div>
          <div className="mt-1 truncate font-mono text-[11px] text-[var(--muted-foreground)]">
            {primaryNode ? primaryNode.nodeName : "Sem heartbeat ativo"}
          </div>
        </div>

        <div className="tilt-surface rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
          <div className="font-hud text-[11px] font-bold uppercase tracking-[0.09em] text-[var(--muted-foreground)]">
            Pool de Modelos
          </div>
          <div className="font-display mt-1.5 text-2xl font-extrabold tracking-tight text-[var(--primary)] tabular-nums">
            {activeProvidersCount}/{providers.length}
          </div>
          <div className="mt-1 font-mono text-[11px] text-[var(--muted-foreground)]">
            {burnAlertsCount > 0 ? `${burnAlertsCount} alerta(s) >= 80%` : "Dentro do limite"}
          </div>
        </div>

        <div className="tilt-surface rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
          <div className="font-hud text-[11px] font-bold uppercase tracking-[0.09em] text-[var(--muted-foreground)]">
            Chamadas 24h
          </div>
          <div className="font-display mt-1.5 text-2xl font-extrabold tracking-tight tabular-nums">
            {ledger?.totalCalls ?? 0}
          </div>
          <div className="mt-1 font-mono text-[11px] text-[var(--muted-foreground)]">
            {ledger ? `${ledger.total429}x rate-limit 429` : "Aguardando chamadas"}
          </div>
        </div>

        <div className="tilt-surface rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
          <div className="font-hud text-[11px] font-bold uppercase tracking-[0.09em] text-[var(--muted-foreground)]">
            Tokens 24h
          </div>
          <div className="font-display mt-1.5 text-2xl font-extrabold tracking-tight text-[var(--success)] tabular-nums">
            {totalTokens24h.toLocaleString("pt-BR")}
          </div>
          <div className="mt-1 font-mono text-[11px] text-[var(--muted-foreground)]">
            {ledger ? `${ledger.totalTokensIn} in + ${ledger.totalTokensOut} out` : "Ledger FinOps"}
          </div>
        </div>
      </div>

      {/* Live Cockpit Quota Gauge + PC/Telegram Modules */}
      <div className="tilt-surface rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--card-border)] pb-3">
          <div className="flex items-center gap-2.5">
            <h3 className="hud-card-title">Telemetria de Cotas &amp; Teto Seguro (80%)</h3>
            <span
              className={`pulse-dot inline-block h-2 w-2 rounded-full ${
                burnAlertsCount > 0
                  ? "bg-[var(--warning)] text-[var(--warning)]"
                  : "bg-[var(--success)] text-[var(--success)]"
              }`}
            />
          </div>
          <StatusPill
            label={burnAlertsCount > 0 ? `BURN RATE ALERTA · ${peakPct}%` : `FOLGA OPERACIONAL · ${peakPct}%`}
            tone={burnAlertsCount > 0 ? "amber" : "emerald"}
          />
        </div>

        <div className="mt-3.5 grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-center">
          <div className="flex flex-col items-center justify-center rounded-xl border border-[var(--card-border)] bg-[var(--content)] p-3 lg:col-span-3">
            <div className="relative h-32 w-40">
              <svg viewBox="0 0 160 132" className="h-full w-full overflow-visible">
                <defs>
                  <linearGradient id="quotaGaugeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="var(--success)" />
                    <stop offset="75%" stopColor="var(--primary)" />
                    <stop offset="100%" stopColor="var(--warning)" />
                  </linearGradient>
                </defs>
                <circle
                  cx="80"
                  cy="78"
                  r="64"
                  fill="none"
                  stroke="color-mix(in srgb, var(--primary) 22%, transparent)"
                  strokeWidth="1"
                  strokeDasharray="4 6"
                />
                <circle
                  cx="80"
                  cy="78"
                  r="54"
                  fill="none"
                  stroke="var(--border)"
                  strokeWidth="11"
                  strokeLinecap="round"
                  strokeDasharray="226.19 339.29"
                  transform="rotate(150 80 78)"
                />
                <circle
                  cx="80"
                  cy="78"
                  r="54"
                  fill="none"
                  stroke="url(#quotaGaugeGrad)"
                  strokeWidth="11"
                  strokeLinecap="round"
                  strokeDasharray={`${gaugeArcLength} 339.29`}
                  transform="rotate(150 80 78)"
                  className="gauge-arc"
                />
                <line
                  x1="130"
                  y1="62"
                  x2="142"
                  y2="58"
                  stroke="var(--primary)"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                <text x="145" y="61" fill="var(--primary)" fontSize="9" fontFamily="Oxanium, sans-serif" fontWeight="700">
                  80%
                </text>
              </svg>
              <div className="pointer-events-none absolute inset-x-0 bottom-2 flex flex-col items-center">
                <span className="font-display text-2xl font-extrabold tabular-nums">{peakPct}%</span>
                <span className="max-w-[130px] truncate font-mono text-[10px] text-[var(--muted-foreground)]">
                  {peakProvider ? peakProvider.providerName : "Sem pico registrado"}
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-3 lg:col-span-9">
            <div className="relative pt-5">
              <div className="pointer-events-none absolute bottom-0 left-[80%] top-0 z-10 flex -translate-x-1/2 flex-col items-center">
                <span className="whitespace-nowrap rounded-md border border-[var(--primary)]/50 bg-[var(--card)] px-2 py-0.5 font-hud text-[9.5px] font-bold uppercase tracking-wider text-[var(--primary)]">
                  TETO BURN RATE 80%
                </span>
                <span className="marker-live w-0.5 flex-1 bg-[var(--primary)]" />
              </div>
              <div className="h-3.5 w-full overflow-hidden rounded-full border border-[var(--border)] bg-[var(--content)]">
                <div
                  className="storage-beam h-full rounded-full transition-all duration-700"
                  style={{
                    width: `${peakPct}%`,
                    background:
                      peakPct >= 80
                        ? "linear-gradient(90deg, var(--warning), var(--error))"
                        : "linear-gradient(90deg, var(--success), var(--primary))",
                  }}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
              <div className="flow-card rounded-xl border border-[var(--card-border)] border-t-2 border-t-[var(--primary)] bg-[var(--content)] p-3">
                <div className="font-hud text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
                  Inferencia Local
                </div>
                <div className="mt-1.5">
                  <StatusPill
                    label={quotasData?.localOnline ? "Inferencia local habilitada" : "Inferencia local indisponivel"}
                    tone={quotasData?.localOnline ? "emerald" : "red"}
                  />
                </div>
              </div>

              <div className="flow-card rounded-xl border border-[var(--card-border)] border-t-2 border-t-[var(--success)] bg-[var(--content)] p-3">
                <div className="font-hud text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
                  Canal Telegram (ADR-015)
                </div>
                {telegramStatus ? (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    <StatusPill
                      label={telegramStatus.configured ? "Configurado" : "Desativado / Sem token"}
                      tone={telegramStatus.configured ? "emerald" : "neutral"}
                    />
                    <StatusPill
                      label={telegramStatus.pollingActive ? "Polling ativo" : "Polling parado"}
                      tone={telegramStatus.pollingActive ? "cyan" : "neutral"}
                    />
                  </div>
                ) : (
                  <p className="mt-1.5 text-xs text-[var(--muted-foreground)]">Status indisponivel</p>
                )}
              </div>

              <div className="flow-card rounded-xl border border-[var(--card-border)] border-t-2 border-t-[var(--warning)] bg-[var(--content)] p-3">
                <div className="font-hud text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
                  Hora Cuiaba
                </div>
                <div className="font-mono mt-1.5 truncate text-xs font-semibold text-[var(--foreground)]">
                  {quotasData?.serverTimeCuiaba || "--"}
                </div>
              </div>

              <div className="flow-card rounded-xl border border-[var(--card-border)] border-t-2 border-t-[var(--foreground)]/50 bg-[var(--content)] p-3">
                <div className="font-hud text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
                  Fila do Worker
                </div>
                <div className="font-display mt-1 text-lg font-extrabold tabular-nums">
                  {workerTasks.length} <span className="font-mono text-[11px] font-normal text-[var(--muted-foreground)]">regs</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Estado detalhado dos nos */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--card-border)] pb-2.5">
          <h3 className="hud-card-title">Nos Operarios (`node_heartbeat`)</h3>
          <span className="font-mono text-[11px] text-[var(--muted-foreground)]">{nodes.length} no(s)</span>
        </div>

        {nodes.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[var(--card-border)] bg-[var(--content)] p-4 text-xs text-[var(--muted-foreground)]">
            Nenhum heartbeat recebido ainda (`03-local-worker` desligado ou ainda nao reportou).
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {nodes.map((node) => (
              <div
                key={node.nodeName}
                className="flow-card rounded-xl border border-[var(--card-border)] bg-[var(--content)] p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-sm font-semibold text-[var(--foreground)]">
                    {node.nodeName}
                  </span>
                  <StatusPill
                    label={`${node.state} · ${node.online ? "ONLINE" : "OFFLINE"}`}
                    tone={stateTone(node.state, node.online)}
                  />
                </div>
                <p className="mt-2 font-mono text-[11px] text-[var(--muted-foreground)]">
                  Ultimo heartbeat: {new Date(node.lastSeen).toLocaleString("pt-BR")}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Pool de Modelos ADR-011 */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--card-border)] pb-2.5">
          <h3 className="hud-card-title">Pool de Modelos (`ai_providers_pool`)</h3>
          <span className="font-mono text-[11px] text-[var(--muted-foreground)]">
            Hora Cuiaba: {quotasData?.serverTimeCuiaba || "--"}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {providers.map((p) => {
            const pct = Math.min(100, Math.round((p.utilizationRatio || 0) * 100));
            return (
              <div
                key={p.providerName}
                className={`tilt-surface rounded-xl border p-3.5 ${
                  p.burnRateAlert
                    ? "border-[var(--warning)]/55 bg-[var(--content)]"
                    : "border-[var(--card-border)] bg-[var(--content)]"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-mono text-xs font-bold text-[var(--foreground)]">
                      {p.providerName}
                    </p>
                    <p className="font-hud text-[10px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                      Tier: {p.tier}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <StatusPill label={p.status} tone={statusTone(p.status)} />
                    {p.burnRateAlert && <StatusPill label="Burn >= 80%" tone="amber" />}
                  </div>
                </div>

                <div className="mt-3 space-y-1.5 font-mono text-[11px] text-[var(--foreground)]/90">
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--muted-foreground)]">Requisicoes (RPD):</span>
                    <span>
                      {p.requestsUsedToday} / {p.dailyRequestLimit ?? "N/A"}
                    </span>
                  </div>

                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--muted-foreground)]">Tokens (TPD):</span>
                    <span className="text-right">
                      {p.tier === "LOCAL"
                        ? `${p.tokensUsedToday} (local)`
                        : p.dailyTokenLimitInformed
                        ? `${p.tokensUsedToday} / ${p.dailyTokenLimit}`
                        : "Nao informado (controle RPD/TPM)"}
                    </span>
                  </div>

                  <div className="flex justify-between gap-2 text-[var(--muted-foreground)]">
                    <span>RPM / TPM:</span>
                    <span>
                      {p.rpmLimit ?? "--"} RPM · {p.tpmLimit ?? "--"} TPM
                    </span>
                  </div>
                </div>

                <div className="mt-3">
                  <div className="mb-1 flex justify-between font-mono text-[10px] text-[var(--muted-foreground)]">
                    <span>Uso mais restritivo</span>
                    <span className={pct >= 80 ? "font-bold text-[var(--warning)]" : "text-[var(--primary)]"}>
                      {pct}%
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full border border-[var(--border)] bg-[var(--card)]">
                    <div
                      className="storage-beam h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: pct >= 80 ? "var(--warning)" : "var(--primary)",
                      }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {ledger && (
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--card-border)] pb-2.5">
            <h3 className="hud-card-title">FinOps Real (`ai_token_ledger`: 24h)</h3>
            <span className="font-mono text-[11px] text-[var(--muted-foreground)]">
              24h: {ledger.totalCalls} calls · {totalTokens24h} tok · {ledger.total429}x 429
            </span>
          </div>
          {ledger.byProvider.length === 0 ? (
            <p className="text-xs text-[var(--muted-foreground)]">Sem chamadas registradas nas ultimas 24h.</p>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
              {ledger.byProvider.map((item) => (
                <div
                  key={item.providerName}
                  className="flow-card rounded-xl border border-[var(--card-border)] bg-[var(--content)] p-3 font-mono text-[11px]"
                >
                  <p className="truncate font-bold text-[var(--foreground)]">{item.providerName}</p>
                  <p className="mt-1 text-[var(--muted-foreground)]">
                    {item.calls} calls · {item.tokensIn}+{item.tokensOut} tok · {item.avgLatencyMs}ms
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Fila Autonoma + Pastas Autorizadas */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
          <h3 className="hud-card-title">Fila Autonoma do PC &amp; Projetos</h3>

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
            className="space-y-2.5 rounded-xl border border-[var(--card-border)] bg-[var(--content)] p-3"
          >
            <div className="flex flex-wrap gap-2">
              <select
                aria-label="Tipo de tarefa local"
                value={taskType}
                onChange={(e) => setTaskType(e.target.value as "FILE_JANITOR" | "CODE_FACTORY" | "RAG_INDEX")}
                className={`rounded-xl border border-[var(--border)] bg-[var(--card)] px-2.5 py-1.5 font-mono text-xs text-[var(--foreground)] focus:outline-none focus:ring-2 ${theme.ring}`}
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
                className={`flex-1 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 font-mono text-xs text-[var(--foreground)] placeholder-[var(--muted-foreground)]/60 focus:outline-none focus:ring-2 ${theme.ring}`}
              />
            </div>
            {taskType === "CODE_FACTORY" && (
              <div className="space-y-2">
                <input
                  type="text"
                  placeholder="Nome do projeto (para ULTRON_REPORT.md)"
                  value={taskProjectName}
                  onChange={(e) => setTaskProjectName(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 text-xs text-[var(--foreground)] placeholder-[var(--muted-foreground)]/60"
                />
                <input
                  type="text"
                  placeholder="Escopo / prompt do projeto (opcional)"
                  value={taskProjectPrompt}
                  onChange={(e) => setTaskProjectPrompt(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 text-xs text-[var(--foreground)] placeholder-[var(--muted-foreground)]/60"
                />
              </div>
            )}
            <button
              type="submit"
              className={`font-hud inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${theme.buttonBg}`}
            >
              <Play className="h-3.5 w-3.5" />
              Enfileirar Tarefa Local
            </button>
          </form>

          {workerNotice && (
            <p className="font-mono text-[11px] text-[var(--success)]">{workerNotice}</p>
          )}

          {workerTasks.length > 0 && (
            <ul className="space-y-1.5 text-xs">
              {workerTasks.slice(0, 6).map((t) => (
                <li
                  key={t.id}
                  className="flow-card flex items-center justify-between rounded-xl border border-[var(--card-border)] bg-[var(--content)] px-3 py-2 font-mono text-[11px]"
                >
                  <span className="text-[var(--foreground)]">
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
            <div className="space-y-1.5 border-t border-[var(--card-border)] pt-2.5">
              <p className="font-hud text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
                Relatorios de Software (`project_reports`)
              </p>
              {projectReports.slice(0, 3).map((r) => (
                <div
                  key={r.id}
                  className="rounded-xl border border-[var(--card-border)] bg-[var(--content)] p-2.5 text-xs"
                >
                  <p className="font-mono font-bold text-[var(--foreground)]">{r.projectName}</p>
                  <p className="mt-0.5 text-[11px] text-[var(--muted-foreground)]">
                    {r.architectureSummary}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="hud-card-title">Pastas Autorizadas &amp; Atalhos Seguros</h3>
            <FolderOpen className="h-4 w-4 text-[var(--warning)]" />
          </div>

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
              className={`flex-1 rounded-xl border border-[var(--border)] bg-[var(--content)] px-3 py-1.5 font-mono text-xs text-[var(--foreground)] placeholder-[var(--muted-foreground)]/60 focus:outline-none focus:ring-2 ${theme.ring}`}
            />
            <button
              type="submit"
              className="font-hud rounded-xl border border-[var(--border)] bg-[var(--content)] px-3 py-1.5 text-xs font-semibold text-[var(--foreground)] hover:border-[var(--warning)]"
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
              className="rounded-xl border border-[var(--border)] bg-[var(--content)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--foreground)]"
            >
              <option value="OPEN_ALLOWED_DIR">OPEN_ALLOWED_DIR</option>
              <option value="OPEN_ALLOWED_FILE">OPEN_ALLOWED_FILE</option>
              <option value="OPEN_OBSIDIAN_NOTE">OPEN_OBSIDIAN_NOTE</option>
              <option value="OPEN_ALLOWED_URL">OPEN_ALLOWED_URL</option>
              <option value="LAUNCH_ALLOWED_APP">LAUNCH_ALLOWED_APP</option>
            </select>
            <input
              type="text"
              aria-label="Alvo do atalho seguro"
              placeholder="C:\pasta ou https://..."
              value={shortcutTarget}
              onChange={(e) => setShortcutTarget(e.target.value)}
              className="flex-1 rounded-xl border border-[var(--border)] bg-[var(--content)] px-3 py-1.5 font-mono text-xs text-[var(--foreground)] placeholder-[var(--muted-foreground)]/60"
            />
            <button
              type="submit"
              className="font-hud rounded-xl border border-[var(--warning)]/45 bg-[var(--warning)]/12 px-3 py-1.5 text-[11px] font-semibold text-[var(--warning)] hover:bg-[var(--warning)]/20"
            >
              Executar Atalho
            </button>
          </form>

          {browseEntries.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[var(--card-border)] bg-[var(--content)] p-4 text-xs text-[var(--muted-foreground)]">
              Informe um caminho dentro de `WORKER_ALLOWED_ROOTS` (modo IDLE/WORK).
            </p>
          ) : (
            <ul className="max-h-56 space-y-1.5 overflow-y-auto text-xs">
              {browseEntries.map((entry) => (
                <li
                  key={entry.path}
                  className="flow-card flex items-center justify-between rounded-xl border border-[var(--card-border)] bg-[var(--content)] px-3 py-1.5 font-mono text-[11px] text-[var(--foreground)]"
                >
                  <span className="truncate">
                    {entry.isDir ? "[DIR] " : ""}
                    {entry.name}
                  </span>
                  <span className="text-[var(--muted-foreground)]">{entry.sizeBytes} B</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
};
