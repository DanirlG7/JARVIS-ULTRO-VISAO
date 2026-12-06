import React, { useCallback, useEffect, useState } from "react";
import { usePersona } from "../context/PersonaThemeContext";
import {
  acknowledgeBriefing,
  acknowledgeInboxItem,
  askPersona,
  CACHE_KEYS,
  createInboxItem,
  fetchBriefings,
  fetchConversationMessages,
  fetchConversations,
  fetchInbox,
  HudApiError,
  readCachedSnapshot,
  triggerBriefing,
  type BriefingsResponse,
  type BriefingView,
  type ComplexityLevel,
  type ConversationSummary,
  type InboxItem,
  type MessageSummary,
} from "../api/client";

interface HomePageProps {
  onNetworkStatus: (offline: boolean) => void;
  onUnauthorized: () => void;
}

export const HomePage: React.FC<HomePageProps> = ({ onNetworkStatus, onUnauthorized }) => {
  const { persona, setPersona, theme } = usePersona();

  const [briefingsData, setBriefingsData] = useState<BriefingsResponse | null>(() =>
    readCachedSnapshot<BriefingsResponse>(CACHE_KEYS.briefings),
  );
  const [inboxItems, setInboxItems] = useState<InboxItem[]>([]);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeConvId, setActiveConvId] = useState<number | null>(null);
  const [messages, setMessages] = useState<MessageSummary[]>([]);

  const [chatInput, setChatInput] = useState("");
  const [complexity, setComplexity] = useState<ComplexityLevel>("NORMAL");
  const [sensitive, setSensitive] = useState(false);
  const [sendingChat, setSendingChat] = useState(false);
  const [lastMeta, setLastMeta] = useState<string | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);

  const [newCategory, setNewCategory] = useState("TRAEL");
  const [newPriority, setNewPriority] = useState<"LOW" | "NORMAL" | "HIGH">("NORMAL");
  const [newSummary, setNewSummary] = useState("");
  const [runningBriefing, setRunningBriefing] = useState(false);
  const [showBriefingHistory, setShowBriefingHistory] = useState(false);

  const handleApiError = useCallback(
    (err: unknown, setter?: (msg: string) => void) => {
      if (err instanceof HudApiError) {
        if (err.status === 401) {
          onUnauthorized();
          return;
        }
        onNetworkStatus(err.offline);
        setter?.(err.message);
      } else {
        setter?.(err instanceof Error ? err.message : "Erro inesperado");
      }
    },
    [onNetworkStatus, onUnauthorized],
  );

  const loadWorkspace = useCallback(async () => {
    try {
      const [briefingsRes, inboxRes, convRes] = await Promise.all([
        fetchBriefings(),
        fetchInbox(),
        fetchConversations(),
      ]);
      setBriefingsData(briefingsRes);
      setInboxItems(inboxRes);
      setConversations(convRes);
      onNetworkStatus(false);
    } catch (err) {
      handleApiError(err);
    }
  }, [handleApiError, onNetworkStatus]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const openConversation = async (conv: ConversationSummary) => {
    setActiveConvId(conv.id);
    setPersona(conv.persona);
    setChatError(null);
    try {
      const msgs = await fetchConversationMessages(conv.id);
      setMessages(msgs);
      onNetworkStatus(false);
    } catch (err) {
      handleApiError(err, setChatError);
    }
  };

  const handleSendChat = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed) {
      return;
    }
    setSendingChat(true);
    setChatError(null);
    try {
      const res = await askPersona({
        persona,
        message: trimmed,
        complexity,
        sensitive,
        conversationId: activeConvId,
      });
      setChatInput("");
      setActiveConvId(res.conversationId);
      setLastMeta(
        `${res.provider} | ${res.tokensIn} in / ${res.tokensOut} out | ${res.latencyMs} ms${
          res.warning ? ` | ALERTA: ${res.warning}` : ""
        }`,
      );
      const [msgs, convs] = await Promise.all([
        fetchConversationMessages(res.conversationId),
        fetchConversations(),
      ]);
      setMessages(msgs);
      setConversations(convs);
      onNetworkStatus(false);
    } catch (err) {
      handleApiError(err, setChatError);
    } finally {
      setSendingChat(false);
    }
  };

  const handleRunBriefing = async (type: "MORNING" | "CLOSING") => {
    setRunningBriefing(true);
    try {
      await triggerBriefing(type);
      await loadWorkspace();
    } catch (err) {
      handleApiError(err, setChatError);
    } finally {
      setRunningBriefing(false);
    }
  };

  const handleAckBriefing = async (briefing: BriefingView) => {
    try {
      await acknowledgeBriefing(briefing.id);
      await loadWorkspace();
    } catch (err) {
      handleApiError(err, setChatError);
    }
  };

  const handleCreateInbox = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!newSummary.trim()) {
      return;
    }
    try {
      await createInboxItem({
        category: newCategory,
        priority: newPriority,
        summary: newSummary.trim(),
      });
      setNewSummary("");
      await loadWorkspace();
    } catch (err) {
      handleApiError(err, setChatError);
    }
  };

  const handleAckInbox = async (id: number) => {
    try {
      await acknowledgeInboxItem(id);
      await loadWorkspace();
    } catch (err) {
      handleApiError(err, setChatError);
    }
  };

  const latestBriefing = briefingsData?.latest ?? null;
  const openInboxCount = inboxItems.filter((item) => !item.acknowledged).length;

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Coluna esquerda: Briefing Diario & Inbox */}
      <section className="space-y-4 lg:col-span-5">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-200">
                Briefing &amp; Fechamento (Cuiaba)
              </h2>
              <p className="text-[11px] text-slate-400">
                06:30 J.A.R.V.I.S. • 22:30 U.L.T.R.O.N. • Catch-up automatico
              </p>
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                disabled={runningBriefing}
                onClick={() => handleRunBriefing("MORNING")}
                className="rounded-md border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-medium text-cyan-200 hover:bg-cyan-500/20 disabled:opacity-50"
              >
                {runningBriefing ? "Gerando..." : "Rodar 06:30"}
              </button>
              <button
                type="button"
                disabled={runningBriefing}
                onClick={() => handleRunBriefing("CLOSING")}
                className="rounded-md border border-red-500/40 bg-red-500/10 px-2.5 py-1 text-[11px] font-medium text-red-200 hover:bg-red-500/20 disabled:opacity-50"
              >
                Rodar 22:30
              </button>
            </div>
          </div>

          {latestBriefing ? (
            <div className="mt-3 rounded-lg border border-slate-800 bg-slate-950/80 p-3">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <span
                  className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                    latestBriefing.type === "MORNING"
                      ? "bg-cyan-500/20 text-cyan-300"
                      : "bg-red-500/20 text-red-300"
                  }`}
                >
                  {latestBriefing.type === "MORNING" ? "06:30 MATINAL" : "22:30 FECHAMENTO"}
                </span>
                <span className="text-[11px] text-slate-400">{latestBriefing.briefingDate}</span>
                {latestBriefing.catchUp && (
                  <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                    Catch-up (atrasado)
                  </span>
                )}
                {!latestBriefing.acknowledged && (
                  <button
                    type="button"
                    onClick={() => handleAckBriefing(latestBriefing)}
                    className="ml-auto rounded border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-[10px] text-emerald-300 hover:bg-emerald-500/20"
                  >
                    Marcar lido
                  </button>
                )}
              </div>
              <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-200">
                {latestBriefing.summary}
              </pre>
            </div>
          ) : (
            <p className="mt-3 text-xs text-slate-400">
              Nenhum briefing gerado ainda hoje. Use os botoes acima para gerar sob demanda.
            </p>
          )}

          {briefingsData && briefingsData.briefings.length > 1 && (
            <div className="mt-3">
              <button
                type="button"
                onClick={() => setShowBriefingHistory((prev) => !prev)}
                className="text-xs text-slate-400 underline hover:text-slate-200"
              >
                {showBriefingHistory
                  ? "Ocultar historico"
                  : `Ver historico (${briefingsData.briefings.length})`}
              </button>
              {showBriefingHistory && (
                <div className="mt-2 max-h-48 space-y-2 overflow-y-auto pr-1">
                  {briefingsData.briefings.slice(1).map((item) => (
                    <div key={item.id} className="rounded border border-slate-800 bg-slate-950 p-2 text-xs">
                      <div className="flex items-center justify-between text-[11px] text-slate-400">
                        <span>
                          {item.type} • {item.briefingDate} {item.catchUp ? "(Catch-up)" : ""}
                        </span>
                        <span>{item.acknowledged ? "Lido" : "Nao lido"}</span>
                      </div>
                      <p className="mt-1 line-clamp-3 text-slate-300">{item.summary}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Inbox de eventos */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-200">
              Inbox Diaria ({openInboxCount} pendentes)
            </h3>
          </div>

          <form onSubmit={handleCreateInbox} className="mt-3 space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                className="rounded-md border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-200"
              >
                <option value="TRAEL">TRAEL</option>
                <option value="UNIC">UNIC</option>
                <option value="FATURA">FATURA</option>
                <option value="TAREFA">TAREFA</option>
                <option value="GERAL">GERAL</option>
              </select>
              <select
                value={newPriority}
                onChange={(e) => setNewPriority(e.target.value as "LOW" | "NORMAL" | "HIGH")}
                className="rounded-md border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-200"
              >
                <option value="NORMAL">Prioridade Normal</option>
                <option value="HIGH">Alta Prioridade</option>
                <option value="LOW">Baixa Prioridade</option>
              </select>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Adicionar lembrete ou evento para o briefing..."
                value={newSummary}
                onChange={(e) => setNewSummary(e.target.value)}
                className="flex-1 rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 outline-none focus:border-cyan-500"
              />
              <button
                type="submit"
                className={`rounded-md px-3 py-1.5 text-xs font-semibold ${theme.button}`}
              >
                Incluir
              </button>
            </div>
          </form>

          <div className="mt-3 max-h-60 space-y-2 overflow-y-auto pr-1">
            {inboxItems.length === 0 ? (
              <p className="text-xs text-slate-500">Inbox vazia.</p>
            ) : (
              inboxItems.map((item) => (
                <div
                  key={item.id}
                  className={`flex items-start justify-between gap-2 rounded-lg border p-2.5 text-xs ${
                    item.acknowledged
                      ? "border-slate-800/60 bg-slate-950/40 text-slate-500"
                      : "border-slate-800 bg-slate-950 text-slate-200"
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-1.5 text-[10px] font-semibold">
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-300">
                        {item.category}
                      </span>
                      {item.priority === "HIGH" && (
                        <span className="rounded bg-red-500/20 px-1.5 py-0.5 text-red-300">
                          HIGH
                        </span>
                      )}
                    </div>
                    <p className={`mt-1 ${item.acknowledged ? "line-through" : ""}`}>{item.summary}</p>
                  </div>
                  {!item.acknowledged && (
                    <button
                      type="button"
                      onClick={() => handleAckInbox(item.id)}
                      className="shrink-0 rounded border border-slate-700 px-2 py-1 text-[10px] text-slate-300 hover:border-emerald-500 hover:text-emerald-300"
                    >
                      Concluir
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Coluna direita: Chat rapido com as personas */}
      <section className="flex flex-col rounded-xl border border-slate-800 bg-slate-900/70 p-4 lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-200">
              Canal Direto // <span className={theme.accent}>{persona}</span>
            </h2>
            <p className="text-[11px] text-slate-400">
              1 chamada por pergunta • Uso controlado pelo ResourceQuotaGovernor
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setActiveConvId(null);
              setMessages([]);
              setLastMeta(null);
            }}
            className="rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-slate-300 hover:border-slate-500"
          >
            Nova conversa
          </button>
        </div>

        {conversations.length > 0 && (
          <div className="mt-2 flex gap-1.5 overflow-x-auto pb-1">
            {conversations.slice(0, 8).map((conv) => (
              <button
                key={conv.id}
                type="button"
                onClick={() => void openConversation(conv)}
                className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] ${
                  activeConvId === conv.id
                    ? theme.badge
                    : "border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200"
                }`}
              >
                [{conv.persona}] {(conv.title ?? "Conversa").slice(0, 26)}
              </button>
            ))}
          </div>
        )}

        <div className="my-3 min-h-[260px] flex-1 space-y-3 overflow-y-auto rounded-lg border border-slate-800 bg-slate-950/70 p-3">
          {messages.length === 0 ? (
            <div className="flex h-full min-h-[220px] items-center justify-center text-center text-xs text-slate-500">
              Envie um comando ou pergunta para {persona}. Use Arena de Debate quando quiser confronto completo entre Opcao A e Opcao B.
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`rounded-lg p-3 text-xs leading-relaxed ${
                  msg.role === "user"
                    ? "ml-8 border border-slate-800 bg-slate-900 text-slate-200"
                    : "mr-4 border border-slate-800/80 bg-slate-900/40 text-slate-100"
                }`}
              >
                <div className="mb-1 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  <span>{msg.role === "user" ? "Daniel" : msg.persona ?? persona}</span>
                  {(msg.tokensIn || msg.tokensOut) ? (
                    <span>
                      tokens: {msg.tokensIn ?? 0}/{msg.tokensOut ?? 0}
                    </span>
                  ) : null}
                </div>
                <pre className="whitespace-pre-wrap font-sans">{msg.content}</pre>
              </div>
            ))
          )}
        </div>

        {lastMeta && <p className="mb-2 text-[11px] text-slate-400">{lastMeta}</p>}
        {chatError && (
          <div className="mb-2 rounded-lg border border-red-500/40 bg-red-950/50 px-3 py-2 text-xs text-red-200">
            {chatError}
          </div>
        )}

        <form onSubmit={handleSendChat} className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
            <label className="flex items-center gap-1.5">
              <span>Complexidade:</span>
              <select
                value={complexity}
                onChange={(e) => setComplexity(e.target.value as ComplexityLevel)}
                className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs"
              >
                <option value="NORMAL">NORMAL (Free Pool)</option>
                <option value="LOW">LOW</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="CRITICAL">CRITICAL (Manual Handoff)</option>
              </select>
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={sensitive}
                onChange={(e) => setSensitive(e.target.checked)}
                className="rounded border-slate-700 bg-slate-950"
              />
              <span>Dado sensivel (somente Ollama local)</span>
            </label>
          </div>

          <div className="flex gap-2">
            <textarea
              rows={2}
              placeholder={`Pergunte algo para ${persona}...`}
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              className={`flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:ring-2 ${theme.ring}`}
            />
            <button
              type="submit"
              disabled={sendingChat}
              className={`self-end rounded-lg px-4 py-2.5 text-sm font-semibold transition disabled:opacity-50 ${theme.button}`}
            >
              {sendingChat ? "Enviando..." : "Enviar"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
};
