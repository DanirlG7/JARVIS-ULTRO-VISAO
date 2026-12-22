import React, { useCallback, useEffect, useState } from "react";
import { AlertOctagon, Ban, CheckCircle2, Lock, Play, Plus, Swords } from "lucide-react";
import {
  ApiError,
  type ComplexityLevel,
  type DebateResponse,
  hudApi,
  type OverrideItem,
  type ProjectReportView,
  type QuotaSummary,
  type QuotasResponse,
  type TelegramStatusSnapshot,
  type WorkerTaskView,
} from "@/api/client";
import { StatusPill, type StatusTone } from "@/components/cockpit/StatusPill";
import { extractErrorMessage, ModuleShell } from "@/components/modules/ModuleShell";
import { getModuleMeta } from "@/components/modules/moduleRegistry";
import { useAuth } from "@/context/AuthContext";
import { usePersona } from "@/context/PersonaThemeContext";

interface UltronModuleProps {
  onClose: () => void;
  onQuotasRefresh?: () => void;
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

function quotaStatusTone(status: QuotaSummary["status"]): StatusTone {
  if (status === "ACTIVE") return "emerald";
  if (status === "COOLDOWN") return "amber";
  return "neutral";
}

export const UltronFinOpsModule: React.FC<UltronModuleProps> = ({ onClose, onQuotasRefresh }) => {
  const meta = getModuleMeta("ultron:finops");
  const { handleApiError } = useAuth();

  const [quotasData, setQuotasData] = useState<QuotasResponse | null>(null);
  const [telegramStatus, setTelegramStatus] = useState<TelegramStatusSnapshot | null>(null);
  const [workerTasks, setWorkerTasks] = useState<WorkerTaskView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [quotas, tg, tasks] = await Promise.all([
        hudApi.getQuotas(),
        hudApi.getTelegramStatus().catch(() => null),
        hudApi.listWorkerTasks().catch(() => []),
      ]);
      setQuotasData(quotas);
      setTelegramStatus(tg);
      setWorkerTasks(tasks);
      onQuotasRefresh?.();
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Erro ao carregar cotas e ledger FinOps."));
    } finally {
      setLoading(false);
    }
  }, [handleApiError, onQuotasRefresh]);

  useEffect(() => {
    void load();
  }, [load]);

  const providers = quotasData?.providers || [];
  const nodes = quotasData?.nodes || [];
  const primaryNode = nodes.find((n) => n.online) || nodes[0] || null;
  const activeProvidersCount = providers.filter((p) => p.status === "ACTIVE").length;
  const burnAlertsCount = providers.filter((p) => p.burnRateAlert).length;
  const peakProvider = providers.reduce<QuotaSummary | null>((best, curr) => {
    if (!best || (curr.utilizationRatio || 0) > (best.utilizationRatio || 0)) return curr;
    return best;
  }, null);
  const peakPct = Math.min(100, Math.round((peakProvider?.utilizationRatio || 0) * 100));
  const maxArc = 226.19;
  const gaugeArcLength = ((peakPct / 100) * maxArc).toFixed(2);
  const ledger = quotasData?.ledger24h;
  const totalTokens24h = ledger ? ledger.totalTokensIn + ledger.totalTokensOut : 0;

  return (
    <ModuleShell
      title="Governança FinOps & Telemetria do Nó Local"
      subtitle="Monitoramento de `ai_providers_pool`, `node_heartbeat` (TTL 90s) e teto de alerta em 80%."
      eyebrow="U.L.T.R.O.N. // FINOPS REAL"
      loading={loading}
      error={error}
      onRefresh={() => void load()}
      onClose={onClose}
      badge={
        <StatusPill
          label={burnAlertsCount > 0 ? `BURN RATE ALERTA · ${peakPct}%` : `FOLGA OPERACIONAL · ${peakPct}%`}
          tone={burnAlertsCount > 0 ? "amber" : "emerald"}
          pulse={burnAlertsCount > 0}
        />
      }
    >
      {/* KPI Strip no padrão Sprint 6 */}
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
            {ledger ? `${ledger.totalTokensIn} in + ${ledger.totalTokensOut} out` : meta.title}
          </div>
        </div>
      </div>

      {/* Gauge Cockpit 80% Burn-Rate + Status Cards */}
      <div className="tilt-surface rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--card-border)] pb-3">
          <div className="flex items-center gap-2.5">
            <h3 className="hud-card-title">Telemetria de Cotas &amp; Teto Seguro (80%)</h3>
            <span
              className={`pulse-dot inline-block h-2 w-2 rounded-full ${
                burnAlertsCount > 0 ? "bg-[var(--warning)] text-[var(--warning)]" : "bg-[var(--success)] text-[var(--success)]"
              }`}
            />
          </div>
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
                <line x1="130" y1="62" x2="142" y2="58" stroke="var(--primary)" strokeWidth="2.5" strokeLinecap="round" />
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
                  Inferência Local
                </div>
                <div className="mt-1.5">
                  <StatusPill
                    label={quotasData?.localOnline ? "Inferência local habilitada" : "Inferência local indisponível"}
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
                      label={telegramStatus.configured ? "Configurado" : "Desativado"}
                      tone={telegramStatus.configured ? "emerald" : "neutral"}
                    />
                  </div>
                ) : (
                  <p className="mt-1.5 text-xs text-[var(--muted-foreground)]">Status indisponível</p>
                )}
              </div>

              <div className="flow-card rounded-xl border border-[var(--card-border)] border-t-2 border-t-[var(--warning)] bg-[var(--content)] p-3">
                <div className="font-hud text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
                  Hora Cuiabá
                </div>
                <div className="mt-1.5 truncate font-mono text-xs font-semibold text-[var(--foreground)]">
                  {quotasData?.serverTimeCuiaba || "--"}
                </div>
              </div>

              <div className="flow-card rounded-xl border border-[var(--card-border)] border-t-2 border-t-[var(--foreground)]/50 bg-[var(--content)] p-3">
                <div className="font-hud text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
                  Fila do Worker
                </div>
                <div className="font-display mt-1 text-lg font-extrabold tabular-nums">
                  {workerTasks.length}{" "}
                  <span className="font-mono text-[11px] font-normal text-[var(--muted-foreground)]">regs</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Nós Operários */}
      {nodes.length > 0 && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {nodes.map((node) => (
            <div key={node.nodeName} className="flow-card rounded-xl border border-[var(--card-border)] bg-[var(--card)] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-sm font-semibold text-[var(--foreground)]">{node.nodeName}</span>
                <StatusPill label={`${node.state} · ${node.online ? "ONLINE" : "OFFLINE"}`} tone={stateTone(node.state, node.online)} />
              </div>
              <p className="mt-2 font-mono text-[11px] text-[var(--muted-foreground)]">
                Último heartbeat: {new Date(node.lastSeen).toLocaleString("pt-BR")}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Pool de Modelos ADR-011 */}
      <section className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--card-border)] pb-2.5">
          <h3 className="hud-card-title">Pool de Modelos (`ai_providers_pool`)</h3>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {providers.map((p) => {
            const pct = Math.min(100, Math.round((p.utilizationRatio || 0) * 100));
            return (
              <div
                key={p.providerName}
                className={`tilt-surface rounded-xl border bg-[var(--content)] p-3.5 ${
                  p.burnRateAlert ? "border-[var(--warning)]/55" : "border-[var(--card-border)]"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-mono text-xs font-bold text-[var(--foreground)]">{p.providerName}</p>
                    <p className="font-hud text-[10px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                      Tier: {p.tier}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <StatusPill label={p.status} tone={quotaStatusTone(p.status)} />
                    {p.burnRateAlert && <StatusPill label="Burn >= 80%" tone="amber" />}
                  </div>
                </div>
                <div className="mt-3 space-y-1 font-mono text-[11px]">
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--muted-foreground)]">Requisições (RPD):</span>
                    <span>
                      {p.requestsUsedToday} / {p.dailyRequestLimit ?? "N/A"}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--muted-foreground)]">Tokens (TPD):</span>
                    <span>
                      {p.tier === "LOCAL"
                        ? `${p.tokensUsedToday} (local)`
                        : p.dailyTokenLimitInformed
                        ? `${p.tokensUsedToday} / ${p.dailyTokenLimit}`
                        : `${p.tokensUsedToday} usado`}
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
                    <span className={pct >= 80 ? "font-bold text-[var(--warning)]" : "text-[var(--primary)]"}>{pct}%</span>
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
    </ModuleShell>
  );
};

export const UltronDebateModule: React.FC<UltronModuleProps> = ({ onClose, onQuotasRefresh }) => {
  const { handleApiError } = useAuth();
  const { theme } = usePersona();

  const [idea, setIdea] = useState("");
  const [pastOverridesNote, setPastOverridesNote] = useState("");
  const [complexity, setComplexity] = useState<ComplexityLevel>("NORMAL");
  const [sensitive, setSensitive] = useState(false);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<DebateResponse | null>(null);
  const [lastIdea, setLastIdea] = useState("");
  const [customChoice, setCustomChoice] = useState("");
  const [savingOverride, setSavingOverride] = useState(false);
  const [overrideSavedMsg, setOverrideSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleRunDebate(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = idea.trim();
    if (!trimmed || running) return;
    setError(null);
    setOverrideSavedMsg(null);
    setRunning(true);
    try {
      const res = await hudApi.debate({
        idea: trimmed,
        pastOverrides: pastOverridesNote.trim() || null,
        complexity,
        sensitive,
      });
      setResult(res);
      setLastIdea(trimmed);
      onQuotasRefresh?.();
    } catch (err) {
      handleApiError(err);
      if (err instanceof ApiError && err.status === 503 && sensitive) {
        setError("Bloqueio fail-closed (503): debate sensível exige worker/Ollama local ativo (IDLE/WORK/ACTIVE).");
      } else {
        setError(extractErrorMessage(err, "Erro ao executar debate."));
      }
    } finally {
      setRunning(false);
    }
  }

  async function handleIgnoreAndRecord() {
    if (!result || savingOverride) return;
    setSavingOverride(true);
    setError(null);
    try {
      await hudApi.createOverride({
        topic: (lastIdea || idea.trim() || "Decisão debatida na Arena").slice(0, 200),
        jarvisAdvice: result.optionA,
        ultronWarning: result.optionB,
        userChoice: customChoice.trim() || "IGNORED - Decisão própria do operador",
      });
      setCustomChoice("");
      setOverrideSavedMsg("Decisão ignorada registrada em `user_overrides`. U.L.T.R.O.N. cobrará na próxima auditoria.");
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Erro ao salvar override."));
    } finally {
      setSavingOverride(false);
    }
  }

  return (
    <ModuleShell
      title="Arena de Debate (Opção A × Opção B × Síntese)"
      subtitle="Executa J.A.R.V.I.S. (Opção A), U.L.T.R.O.N. (Opção B) e V.I.S.Ã.O. (2 caminhos + Ignorar)."
      eyebrow="U.L.T.R.O.N. // ARENA MULTI-AGENTE"
      loading={running}
      error={error}
      notice={overrideSavedMsg}
      onClose={onClose}
      badge={<StatusPill label="Consome 3 chamadas no RPD/Circuit Breaker" tone="amber" />}
    >
      <form onSubmit={handleRunDebate} className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
        <div>
          <label className="mb-1.5 block font-hud text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
            Ideia, arquitetura ou decisão para debater
          </label>
          <textarea
            rows={2}
            required
            maxLength={8000}
            value={idea}
            onChange={(e) => setIdea(e.target.value)}
            placeholder="Ex.: Migrar backup para rclone crypt antes de ligar o Tailscale Serve?"
            className={`w-full rounded-xl border border-[var(--border)] bg-[var(--content)] px-3.5 py-2 text-sm text-[var(--foreground)] focus:outline-none focus:ring-2 ${theme.ring}`}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <input
            type="text"
            maxLength={8000}
            value={pastOverridesNote}
            onChange={(e) => setPastOverridesNote(e.target.value)}
            placeholder="Overrides anteriores (vazio = carrega do banco)"
            className={`w-full rounded-xl border border-[var(--border)] bg-[var(--content)] px-3 py-2 text-xs text-[var(--foreground)] focus:outline-none focus:ring-2 ${theme.ring}`}
          />
          <select
            value={complexity}
            onChange={(e) => setComplexity(e.target.value as ComplexityLevel)}
            className={`w-full rounded-xl border border-[var(--border)] bg-[var(--content)] px-3 py-2 font-mono text-xs text-[var(--foreground)] focus:outline-none focus:ring-2 ${theme.ring}`}
          >
            <option value="LOW">LOW (Ollama local se online)</option>
            <option value="NORMAL">NORMAL (Pool gratuito)</option>
            <option value="MEDIUM">MEDIUM (Pool gratuito)</option>
            <option value="CRITICAL">CRITICAL (Manual handoff)</option>
          </select>
          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--content)] px-3 py-2 text-xs text-[var(--foreground)]">
            <input
              type="checkbox"
              checked={sensitive}
              onChange={(e) => setSensitive(e.target.checked)}
              className="h-4 w-4 accent-[var(--success)]"
            />
            <Lock className={`h-3.5 w-3.5 ${sensitive ? "text-[var(--success)]" : "text-[var(--muted-foreground)]"}`} />
            <span>Dado sensível (somente local)</span>
          </label>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={running || !idea.trim()}
            className={`font-hud inline-flex items-center gap-2 rounded-xl px-5 py-2 text-xs font-bold transition disabled:opacity-50 ${theme.buttonBg}`}
          >
            <Swords className="h-4 w-4" />
            <span>{running ? "Executando 3 chamadas..." : "Iniciar Debate"}</span>
          </button>
        </div>
      </form>

      {result && (
        <div className="space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--content)] px-4 py-2 font-mono text-[11px] text-[var(--muted-foreground)]">
            <span>
              Chamadas: <strong className="text-[var(--foreground)]">{result.callsCount}</strong> · Tokens:{" "}
              <strong className="text-[var(--foreground)]">
                {result.totalTokensIn}+{result.totalTokensOut}
              </strong>
            </span>
            <span>Provedores: {result.providersUsed.join(", ")}</span>
          </div>

          {/* 3 colunas exatas Opção A / Opção B / Síntese */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <article className="tilt-surface rounded-2xl border border-[var(--border)] border-t-2 border-t-[#3b82f6] bg-[var(--card)] p-4">
              <h3 className="hud-card-title text-blue-400" style={{ borderLeftColor: "#3b82f6" }}>
                Opção A // J.A.R.V.I.S. (Segura &amp; Prática)
              </h3>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-[var(--foreground)]">{result.optionA}</p>
            </article>

            <article className="tilt-surface rounded-2xl border border-[var(--border)] border-t-2 border-t-[#ef4444] bg-[var(--card)] p-4">
              <h3 className="hud-card-title text-red-400" style={{ borderLeftColor: "#ef4444" }}>
                Opção B // U.L.T.R.O.N. (Enxuta &amp; Evolutiva)
              </h3>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-[var(--foreground)]">{result.optionB}</p>
            </article>

            <article className="tilt-surface rounded-2xl border border-[var(--border)] border-t-2 border-t-[#f59e0b] bg-[var(--card)] p-4">
              <h3 className="hud-card-title text-amber-400" style={{ borderLeftColor: "#f59e0b" }}>
                Síntese // V.I.S.Ã.O. (2 Caminhos)
              </h3>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-[var(--foreground)]">{result.synthesis}</p>
            </article>
          </div>

          <div className="flex flex-col gap-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 sm:flex-row sm:items-center">
            <input
              type="text"
              value={customChoice}
              onChange={(e) => setCustomChoice(e.target.value)}
              placeholder="Justificativa opcional ao ignorar (ex.: Vou seguir abordagem manual)"
              className="flex-1 rounded-xl border border-[var(--border)] bg-[var(--content)] px-3.5 py-2 text-xs text-[var(--foreground)]"
            />
            <button
              type="button"
              onClick={() => void handleIgnoreAndRecord()}
              disabled={savingOverride}
              className="font-hud inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--error)]/50 bg-[var(--error)]/15 px-4 py-2 text-xs font-semibold text-[var(--error)] hover:bg-[var(--error)]/25 disabled:opacity-50"
            >
              <Ban className="h-4 w-4" />
              <span>{savingOverride ? "Registrando..." : "Ignorar"}</span>
            </button>
          </div>
        </div>
      )}
    </ModuleShell>
  );
};

export const UltronOverridesModule: React.FC<UltronModuleProps> = ({ onClose }) => {
  const { handleApiError } = useAuth();
  const { theme } = usePersona();

  const [overrides, setOverrides] = useState<OverrideItem[]>([]);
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
      setOverrides(await hudApi.listOverrides());
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Erro ao carregar histórico de overrides."));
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
      setError(extractErrorMessage(err, "Erro ao atualizar override."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ModuleShell
      title="Histórico de Decisões Ignoradas (`user_overrides`)"
      subtitle="Rastreamento implacável de decisões contrárias à recomendação dos agentes."
      eyebrow="U.L.T.R.O.N. // COBRANÇA TÉCNICA"
      loading={loading}
      error={error}
      onRefresh={() => void load()}
      onClose={onClose}
    >
      <form onSubmit={handleAdd} className="grid grid-cols-1 gap-2 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 sm:grid-cols-4">
        <input
          type="text"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="Tema / decisão"
          className="rounded-xl border border-[var(--border)] bg-[var(--content)] px-3 py-1.5 text-xs text-[var(--foreground)]"
        />
        <input
          type="text"
          value={userChoice}
          onChange={(e) => setUserChoice(e.target.value)}
          placeholder="Escolha do operador"
          className="rounded-xl border border-[var(--border)] bg-[var(--content)] px-3 py-1.5 text-xs text-[var(--foreground)]"
        />
        <input
          type="text"
          value={ultronWarning}
          onChange={(e) => setUltronWarning(e.target.value)}
          placeholder="Alerta do U.L.T.R.O.N. (opcional)"
          className="rounded-xl border border-[var(--border)] bg-[var(--content)] px-3 py-1.5 text-xs text-[var(--foreground)]"
        />
        <button
          type="submit"
          disabled={busy || !topic.trim() || !userChoice.trim()}
          className={`font-hud inline-flex items-center justify-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold disabled:opacity-50 ${theme.buttonBg}`}
        >
          <Plus className="h-3.5 w-3.5" />
          Registrar
        </button>
      </form>

      {overrides.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-[var(--card-border)] bg-[var(--card)] p-6 text-center text-xs text-[var(--muted-foreground)]">
          Nenhum override registrado até o momento.
        </p>
      ) : (
        <div className="space-y-2">
          {overrides.map((ov) => (
            <div
              key={ov.id}
              className="flow-card reveal-row flex flex-col justify-between gap-3 rounded-xl border border-[var(--card-border)] bg-[var(--card)] p-3.5 sm:flex-row sm:items-center"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-[var(--foreground)]">{ov.topic}</span>
                  {ov.failedLater ? (
                    <StatusPill label="Falhou depois" tone="red" icon={<AlertOctagon className="h-3 w-3" />} />
                  ) : (
                    <StatusPill label="Registrado" tone="neutral" icon={<CheckCircle2 className="h-3 w-3" />} />
                  )}
                </div>
                <p className="text-xs text-[var(--muted-foreground)]">Escolha: {ov.userChoice}</p>
                {ov.ultronWarning && <p className="font-mono text-[11px] text-[var(--error)]">Alerta: {ov.ultronWarning}</p>}
              </div>

              {!ov.failedLater && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleMarkFailed(ov.id)}
                  className="font-hud shrink-0 rounded-lg border border-[var(--warning)]/45 bg-[var(--warning)]/12 px-3 py-1.5 text-[11px] font-semibold text-[var(--warning)] hover:bg-[var(--warning)]/20"
                >
                  Marcar falha posterior
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </ModuleShell>
  );
};

export const UltronFactoryModule: React.FC<UltronModuleProps> = ({ onClose }) => {
  const { handleApiError } = useAuth();
  const { theme } = usePersona();

  const [taskType, setTaskType] = useState<"CODE_FACTORY" | "FILE_JANITOR" | "RAG_INDEX">("CODE_FACTORY");
  const [targetPath, setTargetPath] = useState("C:\\JARVIS-ULTRO-VISAO");
  const [projectName, setProjectName] = useState("JARVIS-ULTRO-VISAO");
  const [projectPrompt, setProjectPrompt] = useState("");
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
      const [t, r, obs] = await Promise.all([
        hudApi.listWorkerTasks(),
        hudApi.listProjectReports(),
        hudApi.getObsidianStatus().catch(() => null),
      ]);
      setTasks(t);
      setReports(r);
      if (obs?.vaults?.[0]?.path) {
        setTargetPath(obs.vaults[0].path);
      }
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Erro ao consultar fila local e relatórios."));
    } finally {
      setLoading(false);
    }
  }, [handleApiError]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleEnqueue(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const payload: Record<string, unknown> = {};
      if (taskType === "CODE_FACTORY") {
        if (targetPath.trim()) payload.project_dir = targetPath.trim();
        if (projectName.trim()) payload.project_name = projectName.trim();
        if (projectPrompt.trim()) payload.prompt = projectPrompt.trim();
        payload.use_ollama = true;
      } else {
        if (targetPath.trim()) payload.target_dir = targetPath.trim();
        if (projectName.trim()) payload.project_name = projectName.trim();
        if (taskType === "FILE_JANITOR") payload.dry_run = true;
      }
      const created = await hudApi.enqueueWorkerTask(taskType, payload);
      setNotice(`Tarefa #${created.id} (${created.taskType}) enfileirada (${created.status}).`);
      setProjectPrompt("");
      await load();
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Erro ao enfileirar tarefa local."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ModuleShell
      title="Fila Autônoma do PC & Projetos (`CODE_FACTORY`)"
      subtitle="Execução isolada em `03-local-worker` sobre diretórios em `WORKER_ALLOWED_ROOTS`."
      eyebrow="U.L.T.R.O.N. // FÁBRICA DE CÓDIGO"
      loading={loading}
      error={error}
      notice={notice}
      onRefresh={() => void load()}
      onClose={onClose}
    >
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
          <h3 className="hud-card-title">Enfileirar Tarefa Local</h3>
          <form onSubmit={handleEnqueue} className="space-y-2.5 rounded-xl border border-[var(--card-border)] bg-[var(--content)] p-3">
            <div className="flex flex-wrap gap-2">
              <select
                value={taskType}
                onChange={(e) => setTaskType(e.target.value as typeof taskType)}
                className={`rounded-xl border border-[var(--border)] bg-[var(--card)] px-2.5 py-1.5 font-mono text-xs text-[var(--foreground)] focus:outline-none focus:ring-2 ${theme.ring}`}
              >
                <option value="CODE_FACTORY">CODE_FACTORY</option>
                <option value="FILE_JANITOR">FILE_JANITOR</option>
                <option value="RAG_INDEX">RAG_INDEX</option>
              </select>
              <input
                type="text"
                value={targetPath}
                onChange={(e) => setTargetPath(e.target.value)}
                placeholder="C:\pasta_em_WORKER_ALLOWED_ROOTS"
                className={`flex-1 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 font-mono text-xs text-[var(--foreground)] focus:outline-none focus:ring-2 ${theme.ring}`}
              />
            </div>

            {taskType === "CODE_FACTORY" && (
              <div className="space-y-2">
                <input
                  type="text"
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  placeholder="Nome do projeto (para ULTRON_REPORT.md)"
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 text-xs text-[var(--foreground)]"
                />
                <input
                  type="text"
                  value={projectPrompt}
                  onChange={(e) => setProjectPrompt(e.target.value)}
                  placeholder="Escopo / prompt do projeto (opcional)"
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 text-xs text-[var(--foreground)]"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className={`font-hud inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${theme.buttonBg}`}
            >
              <Play className="h-3.5 w-3.5" />
              Enfileirar Tarefa Local
            </button>
          </form>

          {tasks.length > 0 && (
            <ul className="max-h-48 space-y-1.5 overflow-y-auto text-xs">
              {tasks.slice(0, 8).map((t) => (
                <li
                  key={t.id}
                  className="flow-card flex items-center justify-between rounded-xl border border-[var(--card-border)] bg-[var(--content)] px-3 py-2 font-mono text-[11px]"
                >
                  <span>
                    #{t.id} {t.taskType}
                  </span>
                  <StatusPill label={t.status} tone={t.status === "DONE" ? "emerald" : t.status === "FAILED" ? "red" : "amber"} />
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
          <h3 className="hud-card-title">Relatórios de Software (`project_reports`)</h3>
          {reports.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[var(--card-border)] bg-[var(--content)] p-5 text-center text-xs text-[var(--muted-foreground)]">
              Nenhum relatório `CODE_FACTORY` registrado ainda.
            </p>
          ) : (
            <div className="max-h-64 space-y-2 overflow-y-auto">
              {reports.map((r) => (
                <div key={r.id} className="flow-card rounded-xl border border-[var(--card-border)] bg-[var(--content)] p-3 text-xs">
                  <p className="font-mono font-bold text-[var(--foreground)]">{r.projectName}</p>
                  <p className="mt-1 whitespace-pre-wrap text-[11px] text-[var(--muted-foreground)]">
                    {r.architectureSummary || r.originalPrompt}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </ModuleShell>
  );
};
