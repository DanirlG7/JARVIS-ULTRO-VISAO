import React, { useCallback, useEffect, useState } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  Ban,
  CheckCircle2,
  Lock,
  RefreshCw,
  Swords,
} from "lucide-react";
import {
  ApiError,
  type ComplexityLevel,
  type DebateResponse,
  hudApi,
  type OverrideItem,
} from "../api/client";
import { StatusPill } from "../components/StatusPill";
import { useAuth } from "../context/AuthContext";
import { usePersona } from "../context/PersonaThemeContext";

interface ArenaDebatePageProps {
  localOnline: boolean | null;
  onRefreshTelemetry: () => void;
}

export const ArenaDebatePage: React.FC<ArenaDebatePageProps> = ({
  localOnline,
  onRefreshTelemetry,
}) => {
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

  const [overrides, setOverrides] = useState<OverrideItem[]>([]);
  const [loadingOverrides, setLoadingOverrides] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadOverrides = useCallback(async () => {
    setLoadingOverrides(true);
    try {
      const items = await hudApi.listOverrides();
      setOverrides(items);
    } catch (err) {
      handleApiError(err);
    } finally {
      setLoadingOverrides(false);
    }
  }, [handleApiError]);

  useEffect(() => {
    void loadOverrides();
  }, [loadOverrides]);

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
        pastOverrides: pastOverridesNote.trim() ? pastOverridesNote.trim() : null,
        complexity,
        sensitive,
      });
      setResult(res);
      setLastIdea(trimmed);
      onRefreshTelemetry();
    } catch (err) {
      handleApiError(err);
      if (err instanceof ApiError && err.status === 503 && sensitive) {
        setError(
          "Bloqueio fail-closed (503): debate sensivel exige worker/Ollama local ativo (IDLE/WORK/ACTIVE)."
        );
      } else {
        setError(err instanceof Error ? err.message : "Erro ao executar debate.");
      }
    } finally {
      setRunning(false);
    }
  }

  async function handleIgnoreAndRecord() {
    if (!result || savingOverride) return;
    setError(null);
    setSavingOverride(true);
    try {
      const topic = (lastIdea || idea.trim() || "Decisao debatida na Arena").slice(0, 200);
      const choice = customChoice.trim() || "IGNORED - Decisao propria do usuario";
      await hudApi.createOverride({
        topic,
        jarvisAdvice: result.optionA,
        ultronWarning: result.optionB,
        userChoice: choice,
      });
      setCustomChoice("");
      setOverrideSavedMsg("Decisao ignorada registrada em user_overrides. U.L.T.R.O.N. cobrara na proxima auditoria.");
      await loadOverrides();
    } catch (err) {
      handleApiError(err);
      setError(err instanceof Error ? err.message : "Erro ao salvar override.");
    } finally {
      setSavingOverride(false);
    }
  }

  async function handleMarkFailed(id: number) {
    setError(null);
    try {
      await hudApi.markOverrideFailed(id);
      await loadOverrides();
    } catch (err) {
      handleApiError(err);
      setError(err instanceof Error ? err.message : "Erro ao atualizar override.");
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 font-mono text-base font-bold text-slate-100">
              <Swords className={`h-5 w-5 ${theme.accent}`} />
              <span>Arena de Debate (Opcao A x Opcao B x Sintese)</span>
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Executa J.A.R.V.I.S. (Opcao A), U.L.T.R.O.N. (Opcao B) e V.I.S.A.O. (2 caminhos + Ignorar).
            </p>
          </div>
          <StatusPill label="Consome 3 chamadas no RPD/Circuit Breaker" tone="amber" />
        </div>

        <form onSubmit={handleRunDebate} className="space-y-3">
          <div>
            <label htmlFor="debate-idea" className="mb-1 block font-mono text-xs uppercase text-slate-400">
              Ideia, arquitetura ou decisao para debater
            </label>
            <textarea
              id="debate-idea"
              rows={3}
              required
              maxLength={8000}
              value={idea}
              onChange={(e) => setIdea(e.target.value)}
              placeholder="Ex.: Migrar backup para rclone crypt antes de ligar o Tailscale Serve?"
              className={`w-full rounded-xl border border-slate-700 bg-slate-950/90 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 ${theme.ring}`}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div>
              <label htmlFor="debate-overrides" className="mb-1 block font-mono text-[11px] uppercase text-slate-400">
                Contexto extra de overrides (opcional)
              </label>
              <input
                id="debate-overrides"
                type="text"
                maxLength={8000}
                value={pastOverridesNote}
                onChange={(e) => setPastOverridesNote(e.target.value)}
                placeholder="Se vazio, o nucleo carrega os ultimos 5 do banco"
                className={`w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 ${theme.ring}`}
              />
            </div>

            <div>
              <label htmlFor="debate-complexity" className="mb-1 block font-mono text-[11px] uppercase text-slate-400">
                Complexidade
              </label>
              <select
                id="debate-complexity"
                value={complexity}
                onChange={(e) => setComplexity(e.target.value as ComplexityLevel)}
                className={`w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-100 focus:outline-none focus:ring-2 ${theme.ring}`}
              >
                <option value="LOW">LOW (Ollama local se online)</option>
                <option value="NORMAL">NORMAL (Pool gratuito)</option>
                <option value="MEDIUM">MEDIUM (Pool gratuito)</option>
                <option value="CRITICAL">CRITICAL (Manual handoff)</option>
              </select>
            </div>

            <div className="flex items-end">
              <label className="flex w-full cursor-pointer items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/90 px-3 py-2 text-xs">
                <input
                  type="checkbox"
                  checked={sensitive}
                  onChange={(e) => setSensitive(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-600 bg-slate-900"
                />
                <Lock className={`h-3.5 w-3.5 ${sensitive ? "text-emerald-400" : "text-slate-400"}`} />
                <span>Dado sensivel (somente local)</span>
              </label>
            </div>
          </div>

          {sensitive && localOnline === false && (
            <p className="font-mono text-[11px] text-amber-300">
              Aviso fail-closed: PC local offline/GAMING/ECO. O debate sensivel sera bloqueado (503).
            </p>
          )}

          {error && (
            <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-500/40 bg-red-950/40 p-3 text-xs text-red-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={running || !idea.trim()}
              className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 font-mono text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${theme.buttonBg}`}
            >
              <Swords className="h-4 w-4" />
              <span>{running ? "Executando 3 chamadas..." : "Iniciar Debate Completo"}</span>
            </button>
          </div>
        </form>
      </section>

      {result && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-slate-400">
            <span>
              Chamadas: {result.callsCount} · Tokens: {result.totalTokensIn}+{result.totalTokensOut}
            </span>
            <span>Provedores: {result.providersUsed.join(", ")}</span>
          </div>

          {result.burnRateAlert && result.warnings.length > 0 && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-950/40 p-3 font-mono text-xs text-amber-200">
              {result.warnings.join(" | ")}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <article className="rounded-2xl border border-cyan-500/40 bg-cyan-950/20 p-4">
              <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-cyan-400">
                Opcao A // J.A.R.V.I.S. (Segura & Pratica)
              </h3>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-100">
                {result.optionA}
              </p>
            </article>

            <article className="rounded-2xl border border-red-500/40 bg-red-950/20 p-4">
              <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-red-400">
                Opcao B // U.L.T.R.O.N. (Enxuta & Evolutiva)
              </h3>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-100">
                {result.optionB}
              </p>
            </article>

            <article className="rounded-2xl border border-amber-500/40 bg-amber-950/20 p-4">
              <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-amber-400">
                Sintese // V.I.S.A.O. (2 Caminhos)
              </h3>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-100">
                {result.synthesis}
              </p>
            </article>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <input
                type="text"
                maxLength={4000}
                value={customChoice}
                onChange={(e) => setCustomChoice(e.target.value)}
                placeholder="Justificativa opcional ao ignorar (ex.: Vou seguir abordagem manual)"
                className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
              />
              <button
                type="button"
                onClick={() => void handleIgnoreAndRecord()}
                disabled={savingOverride}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-red-500/50 bg-red-600/20 px-4 py-2 font-mono text-xs font-semibold text-red-200 transition hover:bg-red-600/35 disabled:opacity-50"
              >
                <Ban className="h-4 w-4" />
                <span>{savingOverride ? "Registrando..." : "Ignorar"}</span>
              </button>
            </div>
            {overrideSavedMsg && (
              <p className="mt-2 flex items-center gap-1.5 font-mono text-xs text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
                <span>{overrideSavedMsg}</span>
              </p>
            )}
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-mono text-sm font-bold text-slate-200">
            Historico de Decisoes Ignoradas (`user_overrides`)
          </h3>
          <button
            type="button"
            onClick={() => void loadOverrides()}
            disabled={loadingOverrides}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1 font-mono text-xs text-slate-300 hover:border-slate-500"
          >
            <RefreshCw className={`h-3 w-3 ${loadingOverrides ? "animate-spin" : ""}`} />
            Atualizar
          </button>
        </div>

        {overrides.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-800 p-4 text-center text-xs text-slate-500">
            Nenhum override registrado ate o momento.
          </p>
        ) : (
          <div className="space-y-2.5">
            {overrides.map((ov) => (
              <div
                key={ov.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-slate-100">{ov.topic}</span>
                    {ov.failedLater ? (
                      <StatusPill label="Falhou depois" tone="red" icon={<AlertOctagon className="h-3 w-3" />} />
                    ) : (
                      <StatusPill label="Registrado" tone="neutral" />
                    )}
                  </div>
                  <p className="text-xs text-slate-300">Escolha: {ov.userChoice}</p>
                  <p className="font-mono text-[10px] text-slate-500">
                    #{ov.id} · {new Date(ov.createdAt).toLocaleString("pt-BR")}
                  </p>
                </div>

                {!ov.failedLater && (
                  <button
                    type="button"
                    onClick={() => void handleMarkFailed(ov.id)}
                    className="shrink-0 rounded-lg border border-amber-500/40 bg-amber-950/30 px-3 py-1.5 font-mono text-[11px] text-amber-200 hover:bg-amber-900/40"
                  >
                    Marcar falha posterior
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
