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
  const [confirmingActionKey, setConfirmingActionKey] = useState<string | null>(null);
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

  function updateMessageAction(msgId: string, actionIndex: number, updated: ExecutedAction) {
    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== msgId || !m.actionsExecuted) return m;
        const nextActions = m.actionsExecuted.map((item, idx) => (idx === actionIndex ? updated : item));
        return { ...m, actionsExecuted: nextActions };
      })
    );
  }

  async function handleConfirmPendingAction(
    msgId: string,
    idx: number,
    action: ExecutedAction,
    mode: "execute" | "dry_run" | "cancel"
  ) {
    const actionKey = `${msgId}-${idx}`;
    if (confirmingActionKey) return;

    if (mode === "cancel") {
      updateMessageAction(msgId, idx, {
        ...action,
        status: "CANCELLED",
        detail: "Acao recusada pelo operador antes de executar no PC.",
      });
      return;
    }

    const data = action.data || {};
    const confirmType = String(data.confirmType || "");
    setError(null);
    setConfirmingActionKey(actionKey);

    try {
      if (confirmType === "WORKER_SHORTCUT") {
        const shortcutAction = String(data.action || "");
        const target = String(data.target || "");
        const res = await hudApi.runWorkerShortcut(shortcutAction, target);
        updateMessageAction(msgId, idx, {
          ...action,
          status: res.ok ? "OK" : "FAILED",
          detail: `${res.detail} (PC: ${res.state})`,
        });
        onRefreshTelemetry();
      } else if (confirmType === "WORKER_TASK") {
        const taskType = String(data.taskType || "FILE_JANITOR") as "FILE_JANITOR" | "CODE_FACTORY" | "RAG_INDEX";
        const basePayload =
          data.payload && typeof data.payload === "object"
            ? { ...(data.payload as Record<string, unknown>) }
            : {};
        basePayload.dry_run = mode === "dry_run";
        const task = await hudApi.enqueueWorkerTask(taskType, basePayload);
        const modeLabel = mode === "dry_run" ? "Simulacao (dry_run=true)" : "Limpeza real (dry_run=false)";
        updateMessageAction(msgId, idx, {
          ...action,
          status: "OK",
          detail: `${modeLabel} confirmada e enfileirada (#${task.id} · ${task.status}).`,
        });
        onRefreshTelemetry();
      } else if (confirmType === "OBSIDIAN_NOTE") {
        const res = await hudApi.writeObsidianNote({
          folder: String(data.folder || "06-Projetos"),
          filename: String(data.filename || "Nota.md"),
          title: typeof data.title === "string" ? data.title : undefined,
          content: String(data.content || ""),
          tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
          wikilinks: Array.isArray(data.wikilinks) ? data.wikilinks.map(String) : [],
          mode: typeof data.mode === "string" ? data.mode : "append",
          sectionHeading: typeof data.sectionHeading === "string" ? data.sectionHeading : undefined,
          source: typeof data.source === "string" ? data.source : "jarvis-chat",
        });
        updateMessageAction(msgId, idx, {
          ...action,
          status: res.ok ? "OK" : "FAILED",
          detail: `Nota salva no Obsidian (${res.action}): ${res.relativePath}`,
        });
        onRefreshTelemetry();
      } else if (confirmType === "OBSIDIAN_DAILY") {
        const res = await hudApi.appendObsidianDaily({
          heading: String(data.heading || "Captura via Chat"),
          content: String(data.content || ""),
          tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
          source: typeof data.source === "string" ? data.source : "jarvis-chat",
        });
        updateMessageAction(msgId, idx, {
          ...action,
          status: res.ok ? "OK" : "FAILED",
          detail: `Adicionado a Nota Diaria (${res.relativePath})`,
        });
        onRefreshTelemetry();
      }
    } catch (err) {
      handleApiError(err);
      const errMsg = err instanceof Error ? err.message : "Falha ao confirmar acao no worker local.";
      setError(errMsg);
      updateMessageAction(msgId, idx, {
        ...action,
        status: "FAILED",
        detail: errMsg,
      });
    } finally {
      setConfirmingActionKey(null);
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
    <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12">
      <aside className="flex flex-col rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 lg:col-span-4 xl:col-span-3">
        <div className="mb-3 flex items-center justify-between gap-2 border-b border-[var(--card-border)] pb-3">
          <div className="flex items-center gap-2">
            <h2 className="hud-card-title">Conversas</h2>
            <span className="font-mono text-[10px] text-[var(--muted-foreground)]">
              {conversations.length}
            </span>
          </div>
          <button
            type="button"
            onClick={startNewConversation}
            className={`font-hud inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${theme.buttonBg}`}
          >
            <Plus className="h-3.5 w-3.5" />
            Nova
          </button>
        </div>

        {loadingList ? (
          <p className="py-6 text-center font-mono text-xs text-[var(--muted-foreground)]">
            Carregando historico...
          </p>
        ) : conversations.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-[var(--card-border)] bg-[var(--content)] p-5 text-center">
            <History className="mb-1.5 h-5 w-5 text-[var(--muted-foreground)]" />
            <p className="text-xs text-[var(--muted-foreground)]">
              Nenhuma conversa registrada ainda.
            </p>
          </div>
        ) : (
          <ul className="max-h-[260px] space-y-1.5 overflow-y-auto pr-1 lg:max-h-[540px]">
            {conversations.map((conv) => {
              const selected = activeConversationId === conv.id;
              return (
                <li key={conv.id}>
                  <button
                    type="button"
                    onClick={() => void selectConversation(conv)}
                    className={`flow-card w-full rounded-xl border px-3 py-2 text-left ${
                      selected
                        ? "border-[var(--primary)] border-l-2 bg-[var(--primary)]/10"
                        : "border-[var(--card-border)] bg-[var(--content)] hover:border-[var(--border)]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`font-hud text-[10px] font-bold uppercase tracking-wider ${
                          selected ? "text-[var(--primary)]" : "text-[var(--muted-foreground)]"
                        }`}
                      >
                        {conv.persona} · #{conv.id}
                      </span>
                      {conv.containsSensitive && (
                        <Lock className="h-3 w-3 text-[var(--success)]" />
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-xs font-medium text-[var(--foreground)]">
                      {conv.title || "Conversa sem titulo"}
                    </p>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </aside>

      <section className="flex min-h-[560px] flex-col rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 lg:col-span-8 xl:col-span-9">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--card-border)] pb-3">
          <div>
            <h2 className="hud-card-title">Canal Direto // {persona}</h2>
            <p className="mt-1 font-mono text-[11px] text-[var(--muted-foreground)]">
              {activeConversationId
                ? `Sessao #${activeConversationId} ativa`
                : "Nova sessao (1 chamada por turno)"}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {activeConversationId !== null && (
              <button
                type="button"
                onClick={() => void handleCompressMemory()}
                disabled={compressing}
                className="font-hud inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--content)] px-2.5 py-1 text-[11px] font-semibold text-[var(--muted-foreground)] hover:border-[var(--warning)] hover:text-[var(--warning)] disabled:opacity-50"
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
          <div className="mb-3 rounded-xl border border-[var(--warning)]/40 bg-[var(--content)] px-3 py-2 font-mono text-[11px] text-[var(--warning)]">
            {memoryNotice}
          </div>
        )}

        <div className="flex-1 space-y-3 overflow-y-auto rounded-xl border border-[var(--card-border)] bg-[var(--content)]/60 p-3">
          {loadingMessages ? (
            <p className="py-10 text-center font-mono text-xs text-[var(--muted-foreground)]">
              Carregando mensagens...
            </p>
          ) : messages.length === 0 ? (
            <div className="flex h-full min-h-[260px] flex-col items-center justify-center rounded-xl border border-dashed border-[var(--card-border)] bg-[var(--content)] p-6 text-center">
              <div className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--primary)]/40 bg-[var(--primary)]/12">
                <Sparkles className={`h-5 w-5 ${theme.accent}`} />
              </div>
              <p className="font-hud text-sm font-bold text-[var(--foreground)]">
                Pronto para receber ordens, Daniel.
              </p>
              <p className="mt-1 max-w-md text-xs text-[var(--muted-foreground)]">
                Escolha a persona no topo (`JARVIS`, `ULTRON` ou `VISAO`) e ative &quot;Dado sensivel&quot; sempre que tratar faturas, e-mails ou segredos locais.
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const msgTheme = allThemes[msg.persona] || theme;
              return (
                <div
                  key={msg.id}
                  className={`reveal-row rounded-xl border p-3.5 ${
                    msg.role === "user"
                      ? "ml-auto max-w-[90%] border-[var(--border)] bg-[var(--card)]"
                      : `mr-auto max-w-[95%] ${msgTheme.softBg}`
                  }`}
                >
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-[var(--muted-foreground)]">
                    <span
                      className={`font-hud font-bold uppercase tracking-wider ${
                        msg.role === "assistant" ? msgTheme.accent : "text-[var(--foreground)]"
                      }`}
                    >
                      {msg.role === "user" ? "DANIEL" : msg.persona}
                      {msg.sensitive && msg.role === "user" ? " · SENSIVEL" : ""}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                      {msg.provider && (
                        <span className="rounded-md border border-[var(--border)] bg-[var(--background)] px-1.5 py-0.5 text-[var(--foreground)]">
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

                  <div className="whitespace-pre-wrap text-sm leading-relaxed text-[var(--foreground)]">
                    {msg.content}
                  </div>

                  {msg.provider === "manual-handoff" && (
                    <div className="mt-2.5 flex items-center justify-end">
                      <button
                        type="button"
                        onClick={() => void handleCopy(msg.id, msg.content)}
                        className="font-hud inline-flex items-center gap-1.5 rounded-lg border border-[var(--warning)]/45 bg-[var(--warning)]/12 px-2.5 py-1 text-[11px] font-semibold text-[var(--warning)] hover:bg-[var(--warning)]/20"
                      >
                        <Copy className="h-3 w-3" />
                        {copiedId === msg.id ? "Copiado!" : "Copiar dossie"}
                      </button>
                    </div>
                  )}

                  {msg.burnRateAlert && msg.warning && (
                    <div className="mt-2 flex items-center gap-1.5 rounded-lg border border-[var(--warning)]/45 bg-[var(--background)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--warning)]">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      <span>{msg.warning}</span>
                    </div>
                  )}

                  {msg.actionsExecuted && msg.actionsExecuted.length > 0 && (
                    <div className="mt-2.5 space-y-1.5 border-t border-[var(--card-border)] pt-2">
                      {msg.actionsExecuted.map((action, idx) => {
                        const needsConfirm =
                          action.status === "CONFIRMATION_REQUIRED" && Boolean(action.data?.confirmType);
                        const actionKey = `${msg.id}-${idx}`;
                        const busy = confirmingActionKey === actionKey;
                        const confirmType = String(action.data?.confirmType || "");
                        return (
                          <div
                            key={actionKey}
                            className={`rounded-xl border px-3 py-2 font-mono text-[11px] ${
                              needsConfirm
                                ? "border-[var(--warning)]/50 bg-[var(--background)] text-[var(--foreground)]"
                                : "border-[var(--card-border)] bg-[var(--background)]/75 text-[var(--muted-foreground)]"
                            }`}
                          >
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Wrench className="h-3 w-3 shrink-0 text-[var(--primary)]" />
                              <span
                                className={
                                  action.status === "OK"
                                    ? "font-semibold text-[var(--success)]"
                                    : needsConfirm
                                    ? "font-semibold text-[var(--warning)]"
                                    : action.status === "CANCELLED"
                                    ? "text-[var(--muted-foreground)]"
                                    : "text-[var(--warning)]"
                                }
                              >
                                [{action.status}]
                              </span>
                              <span className="font-semibold text-[var(--foreground)]">{action.tool}:</span>
                              <span>{action.detail}</span>
                            </div>
                            {needsConfirm && (
                              <div className="mt-2 space-y-2">
                                {(confirmType === "OBSIDIAN_NOTE" || confirmType === "OBSIDIAN_DAILY") &&
                                  typeof action.data?.content === "string" && (
                                    <pre className="max-h-32 overflow-y-auto whitespace-pre-wrap rounded-lg border border-[var(--card-border)] bg-[var(--card)] p-2 text-[11px] text-[var(--foreground)]">
                                      {action.data.content}
                                    </pre>
                                  )}
                                <div className="flex flex-wrap items-center gap-2">
                                  {confirmType === "WORKER_TASK" && (
                                    <button
                                      type="button"
                                      disabled={Boolean(confirmingActionKey)}
                                      onClick={() => void handleConfirmPendingAction(msg.id, idx, action, "dry_run")}
                                      className="font-hud rounded-lg border border-[var(--primary)]/50 bg-[var(--primary)]/15 px-2.5 py-1 text-[11px] font-semibold text-[var(--primary)] hover:bg-[var(--primary)]/25 disabled:opacity-50"
                                    >
                                      {busy ? "Processando..." : "Simular (dry_run)"}
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    disabled={Boolean(confirmingActionKey)}
                                    onClick={() => void handleConfirmPendingAction(msg.id, idx, action, "execute")}
                                    className="font-hud rounded-lg border border-[var(--warning)]/55 bg-[var(--warning)]/15 px-2.5 py-1 text-[11px] font-semibold text-[var(--warning)] hover:bg-[var(--warning)]/25 disabled:opacity-50"
                                  >
                                    {busy
                                      ? "Confirmando..."
                                      : confirmType === "WORKER_TASK"
                                      ? "Confirmar Execucao Real"
                                      : confirmType === "OBSIDIAN_NOTE"
                                      ? "Salvar no Obsidian"
                                      : confirmType === "OBSIDIAN_DAILY"
                                      ? "Salvar na Nota Diaria"
                                      : "Confirmar e Executar"}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={Boolean(confirmingActionKey)}
                                    onClick={() => void handleConfirmPendingAction(msg.id, idx, action, "cancel")}
                                    className="font-hud rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 py-1 text-[11px] text-[var(--muted-foreground)] hover:border-[var(--muted-foreground)] hover:text-[var(--foreground)] disabled:opacity-50"
                                  >
                                    Recusar
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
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
            className="mt-3 flex items-start gap-2 rounded-xl border border-[var(--error)]/45 bg-[var(--content)] p-3 text-xs text-[var(--error)]"
          >
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form
          onSubmit={handleSend}
          className="mt-3 space-y-2.5 rounded-2xl border border-[var(--card-border)] bg-[var(--content)] p-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <label
                htmlFor="chat-complexity"
                className="font-hud text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]"
              >
                Complexidade
              </label>
              <select
                id="chat-complexity"
                value={complexity}
                onChange={(e) => setComplexity(e.target.value as ComplexityLevel)}
                className={`rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 py-1 font-mono text-[11px] text-[var(--foreground)] focus:outline-none focus:ring-2 ${theme.ring}`}
              >
                {COMPLEXITY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label} — {opt.hint}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1 border-l border-[var(--border)] pl-2 font-mono text-[11px]">
                <button
                  type="button"
                  onClick={() =>
                    setInput((prev) => (prev.startsWith("@ultron") ? prev : `@ultron ${prev}`.trimStart()))
                  }
                  className="rounded-md border border-[var(--error)]/40 bg-[var(--error)]/12 px-2 py-0.5 text-[var(--error)] hover:bg-[var(--error)]/20"
                >
                  @ultron
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setInput((prev) => (prev.startsWith("@visao") ? prev : `@visao ${prev}`.trimStart()))
                  }
                  className="rounded-md border border-[var(--warning)]/40 bg-[var(--warning)]/12 px-2 py-0.5 text-[var(--warning)] hover:bg-[var(--warning)]/20"
                >
                  @visao
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 py-1 text-[11px] text-[var(--foreground)] hover:border-[var(--primary)]/50">
                <input
                  type="checkbox"
                  checked={useRag}
                  onChange={(e) => {
                    const enabled = e.target.checked;
                    setUseRag(enabled);
                    if (enabled && !sensitive) {
                      setSensitive(true);
                      setMemoryNotice(
                        "RAG Knowledge Base ativado: modo Dado sensivel (Ollama local) ligado pela ADR-011."
                      );
                    }
                  }}
                  aria-label="Usar RAG na pergunta"
                  className="h-3.5 w-3.5 accent-[var(--warning)]"
                />
                <Database
                  className={`h-3.5 w-3.5 ${useRag ? "text-[var(--warning)]" : "text-[var(--muted-foreground)]"}`}
                />
                <span>Cerebro Obsidian (RAG)</span>
              </label>

              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 py-1 text-[11px] text-[var(--foreground)] hover:border-[var(--success)]/50">
                <input
                  type="checkbox"
                  checked={sensitive}
                  onChange={(e) => {
                    const nextSensitive = e.target.checked;
                    setSensitive(nextSensitive);
                    if (!nextSensitive && useRag) {
                      setUseRag(false);
                      setMemoryNotice(
                        "RAG Knowledge Base desativado ao sair do modo Dado sensivel (ADR-011)."
                      );
                    }
                  }}
                  className="h-3.5 w-3.5 accent-[var(--success)]"
                />
                <Lock
                  className={`h-3.5 w-3.5 ${
                    sensitive ? "text-[var(--success)]" : "text-[var(--muted-foreground)]"
                  }`}
                />
                <span>Dado sensivel (somente local)</span>
              </label>
            </div>
          </div>

          {sensitive && localOnline === false && (
            <p className="font-mono text-[11px] text-[var(--warning)]">
              Aviso fail-closed (ADR-011): PC local esta offline ou em GAMING/ECO; o nucleo recusara envio externo (HTTP 503).
            </p>
          )}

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
              className={`flex-1 resize-none rounded-xl border border-[var(--border)] bg-[var(--card)] px-3.5 py-2.5 text-sm text-[var(--foreground)] placeholder-[var(--muted-foreground)]/60 focus:outline-none focus:ring-2 ${theme.ring}`}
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
              className={`font-hud inline-flex items-center justify-center gap-1.5 self-end rounded-xl border px-3 py-3 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-45 ${
                recording
                  ? "border-[var(--error)] bg-[var(--error)] text-white"
                  : "border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)] hover:border-[var(--primary)] hover:text-[var(--foreground)]"
              }`}
            >
              {recording ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              <span>{transcribing ? "STT..." : recording ? "Parar" : "Voz"}</span>
            </button>
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className={`font-hud inline-flex items-center justify-center gap-2 self-end rounded-xl px-4 py-3 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-50 ${theme.buttonBg}`}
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
