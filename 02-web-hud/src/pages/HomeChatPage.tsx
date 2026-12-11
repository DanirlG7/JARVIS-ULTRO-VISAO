import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Copy,
  Database,
  History,
  Lock,
  Mic,
  Minimize2,
  Plus,
  Send,
  ShieldAlert,
  Sparkles,
  Square,
  Wrench,
} from "lucide-react";
import {
  ApiError,
  type AskResponse,
  type ComplexityLevel,
  type ConversationSummary,
  type ExecutedAction,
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
  actionsExecuted?: ExecutedAction[];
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
  const [useRag, setUseRag] = useState(false);
  const [loadingList, setLoadingList] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [compressing, setCompressing] = useState(false);
  const [memoryNotice, setMemoryNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaChunksRef = useRef<BlobPart[]>([]);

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
    if (conv.containsSensitive) {
      setSensitive(true);
      setMemoryNotice("Conversa sensivel detectada: modo local (Ollama) ativado automaticamente (ADR-011).");
    } else {
      setMemoryNotice(null);
    }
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
        useRag,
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
          actionsExecuted: res.actionsExecuted,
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

  async function handleCompressMemory() {
    if (!activeConversationId || compressing) return;
    setError(null);
    setMemoryNotice(null);
    setCompressing(true);
    try {
      const res = await hudApi.compressConversation(activeConversationId);
      setMemoryNotice(
        `Memoria comprimida (${res.compressedMessagesCount} msg -> ${res.mode}): ${res.compressedSummary.slice(0, 140)}`
      );
      void loadConversations();
    } catch (err) {
      handleApiError(err);
      setError(err instanceof Error ? err.message : "Falha ao comprimir memoria.");
    } finally {
      setCompressing(false);
    }
  }

  async function handleAudioToggle() {
    if (sensitive) {
      setError("STT via Groq Whisper bloqueado com Dado sensivel ativo (ADR-011).");
      return;
    }
    if (recording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecording(false);
      return;
    }
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError("Gravacao de microfone indisponivel neste navegador.");
      return;
    }
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      mediaChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          mediaChunksRef.current.push(ev.data);
        }
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(mediaChunksRef.current, { type: recorder.mimeType || "audio/webm" });
        if (blob.size === 0) return;
        setTranscribing(true);
        try {
          const stt = await hudApi.transcribeAudio(blob, { language: "pt", sensitive: false });
          if (stt.text) {
            setInput((prev) => (prev ? `${prev.trimEnd()} ${stt.text}` : stt.text));
          }
          if (stt.burnRateAlert && stt.warning) {
            setMemoryNotice(stt.warning);
          }
          onRefreshTelemetry();
        } catch (err) {
          handleApiError(err);
          setError(err instanceof Error ? err.message : "Falha ao transcrever audio no Whisper.");
        } finally {
          setTranscribing(false);
        }
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setError("Permissao de microfone negada ou dispositivo ausente.");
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
          <div className="flex flex-wrap items-center gap-2">
            {activeConversationId !== null && (
              <button
                type="button"
                onClick={() => void handleCompressMemory()}
                disabled={compressing}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 font-mono text-[11px] text-slate-300 hover:border-amber-400/50 hover:text-amber-200 disabled:opacity-50"
              >
                <Minimize2 className="h-3 w-3" />
                <span>{compressing ? "Comprimindo..." : "Comprimir Memoria"}</span>
              </button>
            )}
            {sensitive && (
              <StatusPill
                label="Modo Sensivel (Estritamente Local)"
                tone={localOnline ? "emerald" : "red"}
                icon={<Lock className="h-3 w-3" />}
              />
            )}
          </div>
        </div>

        {memoryNotice && (
          <div className="mb-2 rounded-xl border border-amber-500/35 bg-amber-950/30 px-3 py-2 font-mono text-[11px] text-amber-200">
            {memoryNotice}
          </div>
        )}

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

                {msg.actionsExecuted && msg.actionsExecuted.length > 0 && (
                  <div className="mt-2 space-y-1 border-t border-slate-800/80 pt-2">
                    {msg.actionsExecuted.map((action, idx) => (
                      <div
                        key={`${msg.id}-act-${idx}`}
                        className="flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-950/75 px-2.5 py-1 font-mono text-[11px] text-slate-300"
                      >
                        <Wrench className="h-3 w-3 shrink-0 text-cyan-400" />
                        <span className={action.status === "OK" ? "text-emerald-300" : "text-amber-300"}>
                          [{action.status}]
                        </span>
                        <span className="font-semibold text-slate-200">{action.tool}:</span>
                        <span className="text-slate-300">{action.detail}</span>
                      </div>
                    ))}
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

            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/80 px-3 py-1.5 text-xs">
                <input
                  type="checkbox"
                  checked={useRag}
                  onChange={(e) => {
                    const enabled = e.target.checked;
                    setUseRag(enabled);
                    if (enabled && !sensitive) {
                      setSensitive(true);
                      setMemoryNotice("RAG Knowledge Base ativado: modo Dado sensivel (Ollama local) ligado pela ADR-011.");
                    }
                  }}
                  aria-label="Usar RAG na pergunta"
                  className="h-4 w-4 rounded border-slate-600 bg-slate-900 text-amber-500 focus:ring-amber-500"
                />
                <Database className={`h-3.5 w-3.5 ${useRag ? "text-amber-400" : "text-slate-400"}`} />
                <span className="font-medium text-slate-200">RAG Knowledge Base</span>
              </label>

              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/80 px-3 py-1.5 text-xs">
                <input
                  type="checkbox"
                  checked={sensitive}
                  onChange={(e) => {
                    const nextSensitive = e.target.checked;
                    setSensitive(nextSensitive);
                    if (!nextSensitive && useRag) {
                      setUseRag(false);
                      setMemoryNotice("RAG Knowledge Base desativado ao sair do modo Dado sensivel (ADR-011).");
                    }
                  }}
                  className="h-4 w-4 rounded border-slate-600 bg-slate-900 text-cyan-500 focus:ring-cyan-500"
                />
                <Lock className={`h-3.5 w-3.5 ${sensitive ? "text-emerald-400" : "text-slate-400"}`} />
                <span className="font-medium text-slate-200">Dado sensivel (somente local)</span>
              </label>
            </div>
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
              type="button"
              onClick={() => void handleAudioToggle()}
              disabled={transcribing || sensitive}
              aria-label="Gravar audio Whisper STT"
              title={
                sensitive
                  ? "Audio Whisper desabilitado com Dado sensivel ativo (ADR-011)"
                  : recording
                  ? "Parar gravacao e transcrever"
                  : "Ditar comando por voz (Groq Whisper)"
              }
              className={`inline-flex items-center justify-center gap-1.5 self-end rounded-xl border px-3 py-3 font-mono text-xs transition disabled:cursor-not-allowed disabled:opacity-45 ${
                recording
                  ? "border-red-400 bg-red-600 text-white"
                  : "border-slate-700 bg-slate-950 text-slate-200 hover:border-cyan-400"
              }`}
            >
              {recording ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              <span>{transcribing ? "STT..." : recording ? "Parar" : "Voz"}</span>
            </button>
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
