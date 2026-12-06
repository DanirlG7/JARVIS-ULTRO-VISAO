import React, { useCallback, useEffect, useState } from "react";
import {
  createOverride,
  fetchOverrides,
  HudApiError,
  markOverrideFailed,
  runDebate,
  type ComplexityLevel,
  type DebateResponse,
  type OverrideRecord,
} from "../api/client";

interface ArenaDebatePageProps {
  onNetworkStatus: (offline: boolean) => void;
  onUnauthorized: () => void;
}

export const ArenaDebatePage: React.FC<ArenaDebatePageProps> = ({
  onNetworkStatus,
  onUnauthorized,
}) => {
  const [idea, setIdea] = useState("");
  const [pastOverridesText, setPastOverridesText] = useState("");
  const [complexity, setComplexity] = useState<ComplexityLevel>("NORMAL");
  const [sensitive, setSensitive] = useState(false);

  const [debate, setDebate] = useState<DebateResponse | null>(null);
  const [debating, setDebating] = useState(false);
  const [savingDecision, setSavingDecision] = useState(false);
  const [decisionStatus, setDecisionStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [overrides, setOverrides] = useState<OverrideRecord[]>([]);

  const handleApiError = useCallback(
    (err: unknown) => {
      if (err instanceof HudApiError) {
        if (err.status === 401) {
          onUnauthorized();
          return;
        }
        onNetworkStatus(err.offline);
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : "Erro ao processar Arena");
      }
    },
    [onNetworkStatus, onUnauthorized],
  );

  const loadOverrides = useCallback(async () => {
    try {
      const list = await fetchOverrides();
      setOverrides(list);
      onNetworkStatus(false);
    } catch (err) {
      handleApiError(err);
    }
  }, [handleApiError, onNetworkStatus]);

  useEffect(() => {
    void loadOverrides();
  }, [loadOverrides]);

  const handleRunDebate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!idea.trim()) {
      return;
    }
    setError(null);
    setDecisionStatus(null);
    setDebating(true);
    try {
      const result = await runDebate({
        idea: idea.trim(),
        pastOverrides: pastOverridesText.trim() || undefined,
        complexity,
        sensitive,
      });
      setDebate(result);
      onNetworkStatus(false);
    } catch (err) {
      handleApiError(err);
    } finally {
      setDebating(false);
    }
  };

  const handleRegisterDecision = async (choice: "OPTION_A" | "OPTION_B" | "IGNORED") => {
    if (!debate) {
      return;
    }
    setSavingDecision(true);
    setError(null);
    try {
      if (choice === "IGNORED") {
        await createOverride({
          topic: idea.trim().slice(0, 200),
          jarvisAdvice: debate.optionA,
          ultronWarning: debate.optionB,
          userChoice: "IGNORED",
          failedLater: false,
        });
        setDecisionStatus("Registrado em user_overrides: U.L.T.R.O.N. lembrara que voce ignorou o debate.");
        await loadOverrides();
      } else {
        setDecisionStatus(
          choice === "OPTION_A"
            ? "Opcao A (J.A.R.V.I.S.) selecionada como plano de acao."
            : "Opcao B (U.L.T.R.O.N.) selecionada como plano de acao.",
        );
      }
    } catch (err) {
      handleApiError(err);
    } finally {
      setSavingDecision(false);
    }
  };

  const handleMarkFailed = async (id: number) => {
    try {
      await markOverrideFailed(id);
      await loadOverrides();
    } catch (err) {
      handleApiError(err);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-white">Arena de Debate (Triade)</h2>
            <p className="text-xs text-slate-400">
              Executa 3 chamadas no nucleo: Opcao A (J.A.R.V.I.S.), Opcao B (U.L.T.R.O.N.) e Sintese (V.I.S.A.O.).
            </p>
          </div>
          <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-300">
            Consome 3 chamadas de cota/RPD
          </span>
        </div>

        <form onSubmit={handleRunDebate} className="mt-4 space-y-3">
          <textarea
            rows={3}
            required
            placeholder="Descreva a ideia, decisao tecnica ou plano que deseja colocar em debate..."
            value={idea}
            onChange={(e) => setIdea(e.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-amber-400"
          />

          <div className="grid gap-3 md:grid-cols-3">
            <input
              type="text"
              placeholder="Overrides anteriores (opcional; vazio usa o banco)"
              value={pastOverridesText}
              onChange={(e) => setPastOverridesText(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200 md:col-span-2"
            />
            <div className="flex items-center justify-between gap-2">
              <select
                value={complexity}
                onChange={(e) => setComplexity(e.target.value as ComplexityLevel)}
                className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-slate-200"
              >
                <option value="NORMAL">NORMAL</option>
                <option value="LOW">LOW</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="CRITICAL">CRITICAL</option>
              </select>
              <label className="flex items-center gap-1.5 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={sensitive}
                  onChange={(e) => setSensitive(e.target.checked)}
                />
                Sensivel
              </label>
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-red-500/40 bg-red-950/50 px-3 py-2 text-xs text-red-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={debating}
            className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
          >
            {debating ? "Debatendo (3 chamadas)..." : "Iniciar Debate Completo"}
          </button>
        </form>
      </section>

      {debate && (
        <section className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-3">
            <article className="rounded-xl border border-cyan-500/50 bg-slate-900/80 p-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-cyan-400">
                Opcao A // J.A.R.V.I.S. (Segura e Pratica)
              </h3>
              <pre className="mt-2 whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-200">
                {debate.optionA}
              </pre>
            </article>

            <article className="rounded-xl border border-red-500/50 bg-slate-900/80 p-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-red-400">
                Opcao B // U.L.T.R.O.N. (Enxuta e Evolucionaria)
              </h3>
              <pre className="mt-2 whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-200">
                {debate.optionB}
              </pre>
            </article>

            <article className="rounded-xl border border-amber-500/50 bg-slate-900/80 p-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-amber-400">
                Sintese // V.I.S.A.O. (2 Caminhos)
              </h3>
              <pre className="mt-2 whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-200">
                {debate.synthesis}
              </pre>
            </article>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="text-xs text-slate-400">
              Provedores: {debate.providersUsed.join(", ")} • Tokens: {debate.totalTokensIn} in / {debate.totalTokensOut} out
              {debate.warnings.length > 0 && (
                <span className="ml-2 text-amber-300">({debate.warnings.join(" | ")})</span>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={savingDecision}
                onClick={() => handleRegisterDecision("OPTION_A")}
                className="rounded-lg border border-cyan-500/50 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25"
              >
                Escolher Opcao A
              </button>
              <button
                type="button"
                disabled={savingDecision}
                onClick={() => handleRegisterDecision("OPTION_B")}
                className="rounded-lg border border-red-500/50 bg-red-500/15 px-3 py-1.5 text-xs font-semibold text-red-200 hover:bg-red-500/25"
              >
                Escolher Opcao B
              </button>
              <button
                type="button"
                disabled={savingDecision}
                onClick={() => void handleRegisterDecision("IGNORED")}
                className="rounded-lg border border-amber-500/60 bg-amber-500/20 px-3 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-500/30"
              >
                Ignorar (salvar override)
              </button>
            </div>
          </div>

          {decisionStatus && (
            <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/40 px-3 py-2 text-xs text-emerald-200">
              {decisionStatus}
            </div>
          )}
        </section>
      )}

      <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
        <h3 className="text-sm font-bold uppercase tracking-wider text-slate-200">
          Historico de user_overrides ({overrides.length})
        </h3>
        <div className="mt-3 space-y-2">
          {overrides.length === 0 ? (
            <p className="text-xs text-slate-500">Nenhuma decisao ignorada registrada ainda.</p>
          ) : (
            overrides.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950 p-3 text-xs"
              >
                <div>
                  <div className="font-semibold text-slate-200">{item.topic}</div>
                  <div className="mt-0.5 text-[11px] text-slate-400">
                    Escolha: {item.userChoice} • Falhou depois:{" "}
                    <span className={item.failedLater ? "text-red-400" : "text-slate-300"}>
                      {item.failedLater ? "SIM" : "NAO"}
                    </span>
                  </div>
                </div>
                {!item.failedLater && (
                  <button
                    type="button"
                    onClick={() => void handleMarkFailed(item.id)}
                    className="rounded border border-red-500/40 px-2.5 py-1 text-[11px] text-red-300 hover:bg-red-500/15"
                  >
                    Marcar que falhou
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
};
