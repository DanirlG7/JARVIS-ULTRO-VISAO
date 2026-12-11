import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Copy,
  History,
  Lock,
  Plus,
  Send,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import {
  ApiError,
  type AskResponse,
  type ComplexityLevel,
  type ConversationSummary,
  hudApi,
  type MessageSummary,
} from "../api/client";
import { StatusPill } from "../components/StatusPill";
import { useAuth } from "../context/AuthContext";
import { type PersonaMode, usePersona } from "../context/PersonaThemeContext";

interface HomeChatPageProps {
  localOnline: boolean | null;
  onRefreshTelemetry: () => void;
}

type LocalBubble = {
  id: string;
  role: "user" | "assistant";
  persona: PersonaMode;
  content: string;
  provider?: string;
  tokensIn?: number | null;
  tokensOut?: number | null;
  latencyMs?: number;
  burnRateAlert?: boolean;
  warning?: string | null;
  sensitive?: boolean;
  createdAt?: string;
};

const COMPLEXITY_OPTIONS: Array<{ value: ComplexityLevel; label: string; hint: string }> = [
  { value: "LOW", label: "LOW", hint: "Local Ollama se online" },
  { value: "NORMAL", label: "NORMAL", hint: "Pool gratuito (padrao)" },
  { value: "MEDIUM", label: "MEDIUM", hint: "Pool gratuito" },
  { value: "CRITICAL", label: "CRITICAL", hint: "Manual handoff" },
];

export const HomeChatPage: React.FC<HomeChatPageProps> = ({ localOnline, onRefreshTelemetry }) => {
  const { handleApiError } = useAuth();
  const { persona, setPersona, theme, allThemes } = usePersona();

  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<number | null>(null);
  const [messages, setMessages] = useState<LocalBubble[]>([]);
  const [input, setInput] = useState("");
  const [complexity, setComplexity] = useState<ComplexityLevel>("NORMAL");
  const [sensitive, setSensitive] = useState(false);
  const [loadingList, setLoadingList] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadConversations = useCallback(async () => {
    setLoadingList(true);
    try {
      const list = await hudApi.listConversations();
      setConversations(list);
    } catch (err) {
      handleApiError(err);
    } finally {
      setLoadingList(false);
    }
  }, [handleApiError]);

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  async function selectConversation(conv: ConversationSummary) {
    setError(null);
    setActiveConversationId(conv.id);
    setPersona(conv.persona);
    setLoadingMessages(true);
    try {
      const history: MessageSummary[] = await hudApi.listMessages(conv.id);
      setMessages(
        history.map((m) => ({
          id: `db-${m.id}`,
          role: m.role,
          persona: (m.persona as PersonaMode) || conv.persona,
          content: m.content,
          tokensIn: m.tokensIn,
          tokensOut: m.tokensOut,
          createdAt: m.createdAt,
        }))
      );
    } catch (err) {
      handleApiError(err);
      setError(err instanceof Error ? err.message : "Erro ao carregar conversa.");
    } finally {
      setLoadingMessages(false);
    }
  }

  function startNewConversation() {
    setActiveConversationId(null);
    setMessages([]);
    setError(null);
  }

  async function handleSend(e?: React.FormEvent) {
    e?.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || sending) return;

    setError(null);
    setSending(true);
    const optimisticUser: LocalBubble = {
      id: `local-u-${Date.now()}`,
      role: "user",
      persona,
      content: trimmed,
      sensitive,
    };
    setMessages((prev) => [...prev, optimisticUser]);
    setInput("");

    try {
      const res: AskResponse = await hudApi.ask({
        persona,
        message: trimmed,
        complexity,
        sensitive,
        conversationId: activeConversationId,
        allowPersonaHandoff: true,
      });

      setActiveConversationId(res.conversationId);
      setMessages((prev) => [
        ...prev,
        {
          id: `local-a-${Date.now()}`,
          role: "assistant",
          persona: res.persona,
          content: res.reply,
          provider: res.provider,
          tokensIn: res.tokensIn,
          tokensOut: res.tokensOut,
          latencyMs: res.latencyMs,
          burnRateAlert: res.burnRateAlert,
          warning: res.warning,
          sensitive,
        },
      ]);
      void loadConversations();
      onRefreshTelemetry();
    } catch (err) {
      handleApiError(err);
      setMessages((prev) => prev.filter((m) => m.id !== optimisticUser.id));
      setInput(trimmed);
      if (err instanceof ApiError && err.status === 503 && sensitive) {
        setError(
          "Bloqueio fail-closed (503): dado sensivel exige o worker/Ollama local ativo (IDLE/WORK/ACTIVE). Nenhum dado foi enviado para nuvem externa."
        );
      } else {
        setError(err instanceof Error ? err.message : "Falha ao enviar pergunta.");
      }
    } finally {
      setSending(false);
    }
  }

  async function handleCopy(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // clipboard opcional em ambientes restritos
    }
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <aside className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 lg:col-span-4 xl:col-span-3">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-slate-400">
            <History className="h-4 w-4" />
            <span>Conversas</span>
          </div>
          <button
            type="button"
            onClick={startNewConversation}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-mono text-xs font-semibold ${theme.buttonBg}`}
          >
            <Plus className="h-3.5 w-3.5" />
            Nova
          </button>
        </div>

        {loadingList ? (
          <p className="py-4 text-center font-mono text-xs text-slate-500">Carregando historico...</p>
        ) : conversations.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-800 p-4 text-center text-xs text-slate-500">
            Nenhuma conversa registrada ainda.
          </p>
        ) : (
          <ul className="max-h-[260px] space-y-1.5 overflow-y-auto pr-1 lg:max-h-[540px]">
            {conversations.map((conv) => {
              const selected = activeConversationId === conv.id;
              return (
                <li key={conv.id}>
                  <button
                    type="button"
                    onClick={() => void selectConversation(conv)}
                    className={`w-full rounded-xl border px-3 py-2 text-left transition ${
                      selected
                        ? theme.softBg
                        : "border-slate-800/80 bg-slate-950/50 hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] font-semibold text-slate-400">
                        {conv.persona} · #{conv.id}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-200">
                      {conv.title || "Conversa sem titulo"}
                    </p>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </aside>

      <section className="flex min-h-[540px] flex-col rounded-2xl border border-slate-800 bg-slate-900/70 p-4 lg:col-span-8 xl:col-span-9">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div>
            <h2 className={`font-mono text-sm font-bold ${theme.accent}`}>
              Canal Direto // {persona}
            </h2>
            <p className="text-xs text-slate-400">
              {activeConversationId ? `Conversa #${activeConversationId}` : "Nova sessao (1 chamada por turno)"}
            </p>
          </div>
          {sensitive && (
            <StatusPill
              label="Modo Sensivel (Estritamente Local)"
              tone={localOnline ? "emerald" : "red"}
              icon={<Lock className="h-3 w-3" />}
            />
          )}
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto pr-1">
          {loadingMessages ? (
            <p className="py-8 text-center font-mono text-xs text-slate-500">Carregando mensagens...</p>
          ) : messages.length === 0 ? (
            <div className="flex h-full min-h-[240px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 p-6 text-center">
              <Sparkles className={`mb-2 h-6 w-6 ${theme.accent}`} />
              <p className="text-sm font-medium text-slate-200">Pronto para receber ordens, Daniel.</p>
              <p className="mt-1 max-w-md text-xs text-slate-400">
                Escolha a persona no topo (`JARVIS`, `ULTRON` ou `VISAO`) e ative &quot;Dado sensivel&quot; sempre que tratar faturas, e-mails ou segredos locais.
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const msgTheme = allThemes[msg.persona] || theme;
              return (
              <div
                key={msg.id}
                className={`rounded-xl border p-3.5 ${
                  msg.role === "user"
                    ? "ml-auto max-w-[90%] border-slate-700 bg-slate-950/90"
                    : `mr-auto max-w-[95%] ${msgTheme.softBg}`
                }`}
              >
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-slate-400">
                  <span className={msg.role === "assistant" ? msgTheme.accent : undefined}>
                    {msg.role === "user" ? "DANIEL" : msg.persona}
                    {msg.sensitive && msg.role === "user" ? " · SENSIVEL" : ""}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {msg.provider && (
                      <span className="rounded bg-slate-950/80 px-1.5 py-0.5 text-[10px] text-slate-300">
                        {msg.provider}
                      </span>
                    )}
                    {typeof msg.tokensIn === "number" && typeof msg.tokensOut === "number" && (
                      <span>
                        {msg.tokensIn}+{msg.tokensOut} tok
                      </span>
                    )}
                    {typeof msg.latencyMs === "number" && <span>{msg.latencyMs}ms</span>}
                  </div>
                </div>

                <div className="whitespace-pre-wrap text-sm leading-relaxed text-slate-100">
                  {msg.content}
                </div>

                {msg.provider === "manual-handoff" && (
                  <div className="mt-2.5 flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() => void handleCopy(msg.id, msg.content)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-950/40 px-2.5 py-1 font-mono text-[11px] text-amber-200 hover:bg-amber-900/50"
                    >
                      <Copy className="h-3 w-3" />
                      {copiedId === msg.id ? "Copiado!" : "Copiar dossie"}
                    </button>
                  </div>
                )}

                {msg.burnRateAlert && msg.warning && (
                  <div className="mt-2 flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-950/40 px-2.5 py-1.5 font-mono text-[11px] text-amber-200">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                    <span>{msg.warning}</span>
                  </div>
                )}
              </div>
              );
            })
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-xl border border-red-500/40 bg-red-950/40 p-3 text-xs text-red-200"
          >
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSend} className="mt-4 space-y-3 border-t border-slate-800 pt-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="chat-complexity" className="font-mono text-[11px] uppercase text-slate-400">
                Complexidade:
              </label>
              <select
                id="chat-complexity"
                value={complexity}
                onChange={(e) => setComplexity(e.target.value as ComplexityLevel)}
                className={`rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 font-mono text-xs text-slate-200 focus:outline-none focus:ring-2 ${theme.ring}`}
              >
                {COMPLEXITY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label} — {opt.hint}
                  </option>
                ))}
              </select>
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/80 px-3 py-1.5 text-xs">
              <input
                type="checkbox"
                checked={sensitive}
                onChange={(e) => setSensitive(e.target.checked)}
                className="h-4 w-4 rounded border-slate-600 bg-slate-900 text-cyan-500 focus:ring-cyan-500"
              />
              <Lock className={`h-3.5 w-3.5 ${sensitive ? "text-emerald-400" : "text-slate-400"}`} />
              <span className="font-medium text-slate-200">Dado sensivel (somente local)</span>
            </label>
          </div>

          {sensitive && localOnline === false && (
            <p className="font-mono text-[11px] text-amber-300">
              Aviso fail-closed (ADR-011): PC local esta offline ou em GAMING/ECO; o nucleo recusara envio externo (HTTP 503).
            </p>
          )}

          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-slate-400">
            <span>Chamar no mesmo fio:</span>
            <button
              type="button"
              onClick={() => setInput((prev) => (prev.startsWith("@ultron") ? prev : `@ultron ${prev}`.trimStart()))}
              className="rounded border border-red-500/40 bg-red-950/30 px-2 py-0.5 text-red-300 hover:bg-red-900/40"
            >
              @ultron
            </button>
            <button
              type="button"
              onClick={() => setInput((prev) => (prev.startsWith("@visao") ? prev : `@visao ${prev}`.trimStart()))}
              className="rounded border border-amber-500/40 bg-amber-950/30 px-2 py-0.5 text-amber-300 hover:bg-amber-900/40"
            >
              @visao
            </button>
          </div>

          <div className="flex gap-2">
            <textarea
              rows={2}
              maxLength={16000}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                  void handleSend();
                }
              }}
              placeholder={`Enviar comando para ${persona}... (Ctrl+Enter)`}
              className={`flex-1 resize-none rounded-xl border border-slate-700 bg-slate-950/90 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 ${theme.ring}`}
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className={`inline-flex items-center justify-center gap-2 self-end rounded-xl px-4 py-3 font-mono text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${theme.buttonBg}`}
            >
              <Send className="h-4 w-4" />
              <span>{sending ? "..." : "Enviar"}</span>
            </button>
          </div>
        </form>
      </section>
    </div>
  );
};
