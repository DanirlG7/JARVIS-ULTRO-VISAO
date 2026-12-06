import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Inbox,
  Play,
  Plus,
  RefreshCw,
} from "lucide-react";
import {
  type BriefingView,
  hudApi,
  type InboxItem,
} from "../api/client";
import { StatusPill } from "../components/StatusPill";
import { useAuth } from "../context/AuthContext";
import { usePersona } from "../context/PersonaThemeContext";

interface BriefingsInboxPageProps {
  onPendingCountChange: (count: number) => void;
}

const SAFE_CATEGORY_REGEX = /^[A-Za-z0-9_-]{1,32}$/;

export const BriefingsInboxPage: React.FC<BriefingsInboxPageProps> = ({
  onPendingCountChange,
}) => {
  const { handleApiError } = useAuth();
  const { theme } = usePersona();

  const [briefings, setBriefings] = useState<BriefingView[]>([]);
  const [latest, setLatest] = useState<BriefingView | null>(null);
  const [serverTime, setServerTime] = useState<string>("");
  const [inbox, setInbox] = useState<InboxItem[]>([]);

  const [loading, setLoading] = useState(false);
  const [runningType, setRunningType] = useState<"MORNING" | "CLOSING" | null>(null);
  const [forceRun, setForceRun] = useState(false);

  const [category, setCategory] = useState("GERAL");
  const [priority, setPriority] = useState<"LOW" | "NORMAL" | "HIGH">("NORMAL");
  const [summary, setSummary] = useState("");
  const [creatingInbox, setCreatingInbox] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [bData, iData] = await Promise.all([hudApi.getBriefings(), hudApi.listInbox()]);
      setBriefings(bData.briefings);
      setLatest(bData.latest);
      setServerTime(bData.serverTimeCuiaba);
      setInbox(iData);
      onPendingCountChange(iData.filter((i) => !i.acknowledged).length);
    } catch (err) {
      handleApiError(err);
      setError(err instanceof Error ? err.message : "Erro ao carregar briefings e inbox.");
    } finally {
      setLoading(false);
    }
  }, [handleApiError, onPendingCountChange]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleRun(type: "MORNING" | "CLOSING") {
    setError(null);
    setRunningType(type);
    try {
      await hudApi.runBriefing(type, forceRun);
      await loadAll();
    } catch (err) {
      handleApiError(err);
      setError(err instanceof Error ? err.message : "Erro ao gerar briefing.");
    } finally {
      setRunningType(null);
    }
  }

  async function handleAckBriefing(id: number) {
    setError(null);
    try {
      await hudApi.ackBriefing(id);
      await loadAll();
    } catch (err) {
      handleApiError(err);
      setError(err instanceof Error ? err.message : "Erro ao confirmar briefing.");
    }
  }

  async function handleCreateInbox(e: React.FormEvent) {
    e.preventDefault();
    const cleanCat = category.trim().toUpperCase();
    const cleanSummary = summary.trim();
    if (!SAFE_CATEGORY_REGEX.test(cleanCat)) {
      setError("Categoria invalida: use 1 a 32 caracteres alfanumericos, '_' ou '-'.");
      return;
    }
    if (!cleanSummary) return;

    setError(null);
    setCreatingInbox(true);
    try {
      await hudApi.createInboxItem({
        category: cleanCat,
        summary: cleanSummary,
        priority,
      });
      setSummary("");
      await loadAll();
    } catch (err) {
      handleApiError(err);
      setError(err instanceof Error ? err.message : "Erro ao adicionar item na inbox.");
    } finally {
      setCreatingInbox(false);
    }
  }

  async function handleAckInbox(id: number) {
    setError(null);
    try {
      await hudApi.ackInboxItem(id);
      await loadAll();
    } catch (err) {
      handleApiError(err);
      setError(err instanceof Error ? err.message : "Erro ao dar ACK no item.");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-mono text-base font-bold text-slate-100">
            <CalendarClock className={`h-5 w-5 ${theme.accent}`} />
            <span>Briefings (06:30 / 22:30 Cuiaba) & Inbox</span>
          </h2>
          <p className="font-mono text-xs text-slate-400">
            Horario servidor Cuiaba: {serverTime || "--"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-slate-300">
            <input
              type="checkbox"
              checked={forceRun}
              onChange={(e) => setForceRun(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-950"
            />
            <span>force</span>
          </label>
          <button
            type="button"
            onClick={() => void handleRun("MORNING")}
            disabled={runningType !== null}
            className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500 px-3 py-1.5 font-mono text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            {runningType === "MORNING" ? "Gerando..." : "Briefing 06:30"}
          </button>
          <button
            type="button"
            onClick={() => void handleRun("CLOSING")}
            disabled={runningType !== null}
            className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3 py-1.5 font-mono text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            {runningType === "CLOSING" ? "Gerando..." : "Fechamento 22:30"}
          </button>
          <button
            type="button"
            onClick={() => void loadAll()}
            disabled={loading}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-slate-300 hover:border-slate-500"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-950/40 p-3 text-xs text-red-200">
          <AlertTriangle className="h-4 w-4 text-red-400" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="space-y-4 lg:col-span-7">
          {latest ? (
            <article className="rounded-2xl border border-slate-700 bg-slate-900/85 p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusPill
                    label={latest.type === "CLOSING" ? "FECHAMENTO 22:30" : "BRIEFING 06:30"}
                    tone={latest.type === "CLOSING" ? "red" : "cyan"}
                  />
                  {latest.catchUp && <StatusPill label="CATCH-UP / ATRASADO" tone="amber" />}
                  {latest.acknowledged && <StatusPill label="Confirmado" tone="emerald" />}
                </div>
                <span className="font-mono text-xs text-slate-400">{latest.briefingDate}</span>
              </div>

              <div className="whitespace-pre-wrap text-sm leading-relaxed text-slate-100">
                {latest.summary}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3">
                <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-400">
                  <Clock className="h-3.5 w-3.5" />
                  {new Date(latest.generatedAt).toLocaleString("pt-BR")}
                </span>

                {!latest.acknowledged && (
                  <button
                    type="button"
                    onClick={() => void handleAckBriefing(latest.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-950/40 px-3 py-1.5 font-mono text-xs text-emerald-200 hover:bg-emerald-900/50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Confirmar leitura
                  </button>
                )}
              </div>
            </article>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-800 p-8 text-center text-xs text-slate-500">
              Nenhum briefing gerado ainda. Clique em &quot;Briefing 06:30&quot; ou &quot;Fechamento 22:30&quot;.
            </div>
          )}

          {briefings.length > 1 && (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
              <h3 className="mb-3 font-mono text-xs font-bold uppercase tracking-wider text-slate-400">
                Historico recente ({briefings.length})
              </h3>
              <div className="space-y-2">
                {briefings.slice(1).map((b) => (
                  <div
                    key={b.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/60 p-3"
                  >
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusPill
                          label={`${b.type} · ${b.briefingDate}`}
                          tone={b.type === "CLOSING" ? "red" : "cyan"}
                        />
                        {b.catchUp && <StatusPill label="CATCH-UP" tone="amber" />}
                        {b.acknowledged && <StatusPill label="ACK" tone="emerald" />}
                      </div>
                      <p className="line-clamp-2 text-xs text-slate-300">{b.summary}</p>
                    </div>
                    {!b.acknowledged && (
                      <button
                        type="button"
                        onClick={() => void handleAckBriefing(b.id)}
                        className="rounded-lg border border-emerald-500/40 px-2.5 py-1 font-mono text-[11px] text-emerald-300 hover:bg-emerald-950/50"
                      >
                        ACK
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        <section className="space-y-4 lg:col-span-5">
          <form onSubmit={handleCreateInbox} className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 space-y-3">
            <h3 className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider text-slate-300">
              <Inbox className="h-4 w-4 text-amber-400" />
              <span>Novo Evento na Inbox</span>
            </h3>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="inbox-category" className="mb-1 block font-mono text-[11px] uppercase text-slate-400">
                  Categoria
                </label>
                <input
                  id="inbox-category"
                  type="text"
                  required
                  maxLength={32}
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="TRAEL"
                  className={`w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:outline-none focus:ring-2 ${theme.ring}`}
                />
              </div>

              <div>
                <label htmlFor="inbox-priority" className="mb-1 block font-mono text-[11px] uppercase text-slate-400">
                  Prioridade
                </label>
                <select
                  id="inbox-priority"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as "LOW" | "NORMAL" | "HIGH")}
                  className={`w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:outline-none focus:ring-2 ${theme.ring}`}
                >
                  <option value="LOW">LOW</option>
                  <option value="NORMAL">NORMAL</option>
                  <option value="HIGH">HIGH</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="inbox-summary" className="mb-1 block font-mono text-[11px] uppercase text-slate-400">
                Descricao (restrita ao banco local)
              </label>
              <textarea
                id="inbox-summary"
                rows={2}
                required
                maxLength={4000}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Ex.: Fatura de energia vence amanha"
                className={`w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 ${theme.ring}`}
              />
            </div>

            <button
              type="submit"
              disabled={creatingInbox || !summary.trim()}
              className={`inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 font-mono text-xs font-semibold transition disabled:opacity-50 ${theme.buttonBg}`}
            >
              <Plus className="h-3.5 w-3.5" />
              {creatingInbox ? "Salvando..." : "Adicionar na Inbox"}
            </button>
          </form>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
            <h3 className="mb-3 font-mono text-xs font-bold uppercase tracking-wider text-slate-400">
              Itens da Inbox ({inbox.length})
            </h3>
            {inbox.length === 0 ? (
              <p className="text-center text-xs text-slate-500">Inbox vazia.</p>
            ) : (
              <ul className="space-y-2">
                {inbox.map((item) => (
                  <li
                    key={item.id}
                    className={`rounded-xl border p-3 ${
                      item.acknowledged
                        ? "border-slate-800/60 bg-slate-950/40 opacity-65"
                        : "border-slate-700 bg-slate-950/80"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusPill label={item.category} tone="neutral" />
                          <StatusPill
                            label={item.priority}
                            tone={item.priority === "HIGH" ? "red" : item.priority === "LOW" ? "neutral" : "amber"}
                          />
                        </div>
                        <p className="text-xs text-slate-200">{item.summary}</p>
                      </div>

                      {!item.acknowledged ? (
                        <button
                          type="button"
                          onClick={() => void handleAckInbox(item.id)}
                          className="shrink-0 rounded-lg border border-emerald-500/40 bg-emerald-950/30 px-2.5 py-1 font-mono text-[11px] text-emerald-300 hover:bg-emerald-900/50"
                        >
                          ACK
                        </button>
                      ) : (
                        <StatusPill label="ACK" tone="emerald" />
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
