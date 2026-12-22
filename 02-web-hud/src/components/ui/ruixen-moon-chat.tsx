import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  BookOpen,
  Code2,
  Cpu,
  Database,
  FileText,
  Layers,
  Lock,
  Mic,
  Minimize2,
  PanelLeft,
  Paperclip,
  Radar,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Square,
  Terminal,
  WifiOff,
} from "lucide-react";
import {
  ApiError,
  type ComplexityLevel,
  type ConversationSummary,
  type ExecutedAction,
  hudApi,
  type MessageSummary,
  type QuotasResponse,
} from "@/api/client";
import { type ChatBubble, MessageList } from "@/components/MessageList";
import { SidebarPanel } from "@/components/SidebarPanel";
import { MoonHorizon } from "@/components/ui/moon-horizon";
import { ParticleTitle } from "@/components/ui/ParticleTitle";
import { useAuth } from "@/context/AuthContext";
import { type PersonaMode, usePersona } from "@/context/PersonaThemeContext";

const PERSONAS: PersonaMode[] = ["JARVIS", "ULTRON", "VISAO"];

const COMPLEXITIES: Array<{ value: ComplexityLevel; label: string }> = [
  { value: "LOW", label: "Low (Local)" },
  { value: "NORMAL", label: "Normal" },
  { value: "MEDIUM", label: "Medium" },
  { value: "CRITICAL", label: "Critical (Dossiê)" },
];

type QuickActionItem = {
  label: string;
  prompt: string;
  persona?: PersonaMode;
  sensitive?: boolean;
  useRag?: boolean;
  icon: React.ReactNode;
};

const QUICK_ACTION_ROWS: QuickActionItem[][] = [
  [
    {
      label: "Analisar Código",
      prompt: "Revise e sugira melhorias arquiteturais para ",
      icon: <Code2 className="h-3.5 w-3.5 text-neutral-400" />,
    },
    {
      label: "Resumo do Dia",
      prompt: "Me dê um resumo das prioridades, prazos e pendências de hoje.",
      persona: "JARVIS",
      icon: <Sparkles className="h-3.5 w-3.5 text-neutral-400" />,
    },
    {
      label: "Auditar FinOps",
      prompt: "Audite o uso recente de tokens, cotas e eficiência dos modelos.",
      persona: "ULTRON",
      icon: <Cpu className="h-3.5 w-3.5 text-neutral-400" />,
    },
    {
      label: "Notas Obsidian",
      prompt: "Busque nas minhas notas do Obsidian sobre ",
      sensitive: true,
      useRag: true,
      icon: <BookOpen className="h-3.5 w-3.5 text-neutral-400" />,
    },
    {
      label: "Radar de Urgências",
      prompt: "Quais alertas, faturas ou falhas exigem atenção imediata?",
      persona: "JARVIS",
      icon: <Radar className="h-3.5 w-3.5 text-neutral-400" />,
    },
  ],
  [
    {
      label: "Síntese e Consenso",
      prompt: "Compare os dois caminhos mais práticos e enxutos para ",
      persona: "VISAO",
      icon: <Layers className="h-3.5 w-3.5 text-neutral-400" />,
    },
    {
      label: "Modo Local Seguro",
      prompt: "Analise este conteúdo privado estritamente no modelo local: ",
      sensitive: true,
      icon: <Lock className="h-3.5 w-3.5 text-neutral-400" />,
    },
    {
      label: "Automação PC",
      prompt: "Verifique ou organize tarefas locais seguras para ",
      icon: <Terminal className="h-3.5 w-3.5 text-neutral-400" />,
    },
  ],
];

export default function RuixenMoonChat() {
  const { coreStatus, username, authBlocked, refreshHealth, handleApiError } = useAuth();
  const { persona, setPersona, theme, allThemes } = usePersona();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<number | null>(null);
  const [heroSessionKey, setHeroSessionKey] = useState(0);
  const [messages, setMessages] = useState<ChatBubble[]>([]);
  const [quotas, setQuotas] = useState<QuotasResponse | null>(null);

  const [input, setInput] = useState("");
  const [complexity, setComplexity] = useState<ComplexityLevel>("NORMAL");
  const [sensitive, setSensitive] = useState(false);
  const [useRag, setUseRag] = useState(false);

  const [loadingConversations, setLoadingConversations] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadingQuotas, setLoadingQuotas] = useState(false);
  const [checkingHealth, setCheckingHealth] = useState(false);
  const [sending, setSending] = useState(false);
  const [compressing, setCompressing] = useState(false);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [confirmingActionKey, setConfirmingActionKey] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaChunksRef = useRef<BlobPart[]>([]);

  const isHeroView = messages.length === 0 && !loadingMessages;
  const localOnline = quotas?.localOnline ?? null;

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [input]);

  const loadConversations = useCallback(async () => {
    setLoadingConversations(true);
    try {
      const data = await hudApi.listConversations();
      setConversations(data);
    } catch (err) {
      handleApiError(err);
    } finally {
      setLoadingConversations(false);
    }
  }, [handleApiError]);

  const loadQuotas = useCallback(async () => {
    setLoadingQuotas(true);
    try {
      const data = await hudApi.getQuotas();
      setQuotas(data);
    } catch (err) {
      handleApiError(err);
    } finally {
      setLoadingQuotas(false);
    }
  }, [handleApiError]);

  useEffect(() => {
    if (coreStatus !== "online" || authBlocked) {
      return;
    }
    void loadConversations();
    void loadQuotas();
  }, [coreStatus, authBlocked, loadConversations, loadQuotas]);

  async function handleReconnect() {
    setCheckingHealth(true);
    await refreshHealth();
    setCheckingHealth(false);
  }

  async function selectConversation(conv: ConversationSummary) {
    setError(null);
    setActiveConversationId(conv.id);
    setPersona(conv.persona);
    if (conv.containsSensitive) {
      setSensitive(true);
      setNotice("Conversa sensível: modo Local (Ollama) ativado automaticamente (ADR-011).");
    } else {
      setNotice(null);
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
        }))
      );
      if (window.innerWidth < 1024) {
        setSidebarOpen(false);
      }
    } catch (err) {
      handleApiError(err);
      setError(err instanceof Error ? err.message : "Falha ao carregar mensagens.");
    } finally {
      setLoadingMessages(false);
    }
  }

  function startNewConversation() {
    setActiveConversationId(null);
    setHeroSessionKey((prev) => prev + 1);
    setMessages([]);
    setError(null);
    setNotice(null);
    textareaRef.current?.focus();
  }

  async function handleSend(e?: React.FormEvent) {
    e?.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || sending) return;

    setError(null);
    setSending(true);
    const optimistic: ChatBubble = {
      id: `local-u-${Date.now()}`,
      role: "user",
      persona,
      content: trimmed,
      sensitive,
    };
    setMessages((prev) => [...prev, optimistic]);
    setInput("");

    try {
      const res = await hudApi.ask({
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
      void loadQuotas();
    } catch (err) {
      handleApiError(err);
      setMessages((prev) => prev.filter((m) => m.id !== optimistic.id));
      setInput(trimmed);
      if (err instanceof ApiError && err.status === 503 && sensitive) {
        setError(
          "Bloqueio fail-closed (503): dado sensível exige worker/Ollama local ativo (IDLE/WORK/ACTIVE). Nada foi enviado para nuvem externa."
        );
      } else {
        setError(err instanceof Error ? err.message : "Erro ao enviar solicitação.");
      }
    } finally {
      setSending(false);
    }
  }

  function applyQuickAction(action: QuickActionItem) {
    if (action.persona) {
      setPersona(action.persona);
    }
    if (action.useRag) {
      setUseRag(true);
      setSensitive(true);
      setNotice("RAG Obsidian ativado junto ao modo Local (ADR-011).");
    } else if (action.sensitive) {
      setSensitive(true);
    }
    setInput(action.prompt);
    textareaRef.current?.focus();
  }

  async function handleAttachFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 128_000) {
      setError("Arquivo acima de 128 KB. Cole apenas o trecho relevante ou use o worker local.");
      return;
    }
    try {
      const text = await file.text();
      const snippet = text.slice(0, 12000);
      const header = `[Arquivo: ${file.name}]\n`;
      setInput((prev) => (prev ? `${prev.trimEnd()}\n\n${header}${snippet}` : `${header}${snippet}`));
      textareaRef.current?.focus();
    } catch {
      setError("Não foi possível ler o arquivo selecionado como texto.");
    }
  }

  async function handleAudioToggle() {
    if (sensitive) {
      setError("Transcrição via Groq Whisper desabilitada com modo Local (Dado sensível) ativo (ADR-011).");
      return;
    }
    if (recording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecording(false);
      return;
    }
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError("Gravação de microfone indisponível neste navegador.");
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
            setNotice(stt.warning);
          }
          void loadQuotas();
        } catch (err) {
          handleApiError(err);
          setError(err instanceof Error ? err.message : "Falha ao transcrever áudio.");
        } finally {
          setTranscribing(false);
        }
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setError("Permissão de microfone negada ou dispositivo ausente.");
    }
  }

  async function handleCompressMemory() {
    if (!activeConversationId || compressing) return;
    setError(null);
    setCompressing(true);
    try {
      const res = await hudApi.compressConversation(activeConversationId);
      setNotice(
        `Memória comprimida (${res.compressedMessagesCount} msgs · ${res.mode}): ${res.compressedSummary.slice(0, 140)}`
      );
      void loadConversations();
    } catch (err) {
      handleApiError(err);
      setError(err instanceof Error ? err.message : "Falha ao comprimir memória.");
    } finally {
      setCompressing(false);
    }
  }

  async function handleCopy(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // clipboard opcional
    }
  }

  function updateMessageAction(msgId: string, actionIndex: number, updated: ExecutedAction) {
    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== msgId || !m.actionsExecuted) return m;
        return {
          ...m,
          actionsExecuted: m.actionsExecuted.map((item, idx) => (idx === actionIndex ? updated : item)),
        };
      })
    );
  }

  async function handleConfirmAction(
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
        detail: "Ação recusada pelo operador antes da execução.",
      });
      return;
    }

    const data = action.data || {};
    const confirmType = String(data.confirmType || "");
    setError(null);
    setConfirmingActionKey(actionKey);

    try {
      if (confirmType === "WORKER_SHORTCUT") {
        const res = await hudApi.runWorkerShortcut(
          String(data.action || ""),
          String(data.target || "")
        );
        updateMessageAction(msgId, idx, {
          ...action,
          status: res.ok ? "OK" : "FAILED",
          detail: `${res.detail} (PC: ${res.state})`,
        });
      } else if (confirmType === "WORKER_TASK") {
        const taskType = String(data.taskType || "FILE_JANITOR") as
          | "FILE_JANITOR"
          | "CODE_FACTORY"
          | "RAG_INDEX";
        const basePayload =
          data.payload && typeof data.payload === "object"
            ? { ...(data.payload as Record<string, unknown>) }
            : {};
        basePayload.dry_run = mode === "dry_run";
        const task = await hudApi.enqueueWorkerTask(taskType, basePayload);
        const modeLabel = mode === "dry_run" ? "Simulação (dry_run=true)" : "Limpeza real";
        updateMessageAction(msgId, idx, {
          ...action,
          status: "OK",
          detail: `${modeLabel} enfileirada (#${task.id} · ${task.status}).`,
        });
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
          detail: `Adicionado à Nota Diária (${res.relativePath})`,
        });
      }
      void loadQuotas();
    } catch (err) {
      handleApiError(err);
      const errMsg = err instanceof Error ? err.message : "Falha ao confirmar ação.";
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

  const promptCard = (
    <form
      onSubmit={handleSend}
      className={`w-full max-w-2xl rounded-2xl border border-white/10 bg-[#0b0b12]/85 p-3 shadow-2xl backdrop-blur-xl transition ${theme.ringFocus} focus-within:ring-2`}
    >
      <textarea
        ref={textareaRef}
        rows={isHeroView ? 2 : 1}
        maxLength={16000}
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            void handleSend();
          }
        }}
        placeholder={`Digite sua solicitação para ${theme.shortName}...`}
        className="w-full resize-none bg-transparent px-2 py-1.5 text-sm leading-relaxed text-neutral-100 placeholder-neutral-500 focus:outline-none"
      />

      <input
        ref={fileInputRef}
        type="file"
        accept=".txt,.md,.json,.csv,.log,.yml,.yaml,.ts,.tsx,.py,.java"
        onChange={(e) => void handleAttachFile(e)}
        className="hidden"
        aria-label="Anexar arquivo de texto"
      />

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            aria-label="Anexar texto ao prompt"
            title="Anexar arquivo de texto (.txt, .md, código)"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-neutral-400 transition hover:bg-white/10 hover:text-white"
          >
            <Paperclip className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => void handleAudioToggle()}
            disabled={transcribing || sensitive}
            aria-label="Ditar comando por voz"
            title={
              sensitive
                ? "Voz Whisper bloqueada em modo Local (ADR-011)"
                : recording
                ? "Parar gravação"
                : "Ditar por voz (Whisper)"
            }
            className={`inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs transition disabled:cursor-not-allowed disabled:opacity-40 ${
              recording
                ? "bg-red-500 text-white"
                : "text-neutral-400 hover:bg-white/10 hover:text-white"
            }`}
          >
            {recording ? <Square className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
            {transcribing && <span className="font-mono text-[10px]">STT...</span>}
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !sensitive;
              setSensitive(next);
              if (!next && useRag) {
                setUseRag(false);
                setNotice("RAG Obsidian desativado ao sair do modo Local (ADR-011).");
              }
            }}
            aria-pressed={sensitive}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition ${
              sensitive
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                : "border-white/10 bg-white/[0.03] text-neutral-400 hover:text-neutral-200"
            }`}
          >
            <Lock className="h-3 w-3" />
            <span>Local</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !useRag;
              setUseRag(next);
              if (next && !sensitive) {
                setSensitive(true);
                setNotice("RAG Obsidian ativado: modo Local (Ollama) ligado pela ADR-011.");
              }
            }}
            aria-pressed={useRag}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition ${
              useRag
                ? "border-amber-500/40 bg-amber-500/15 text-amber-200"
                : "border-white/10 bg-white/[0.03] text-neutral-400 hover:text-neutral-200"
            }`}
          >
            <Database className="h-3 w-3" />
            <span>RAG</span>
          </button>

          <select
            aria-label="Nível de complexidade"
            value={complexity}
            onChange={(e) => setComplexity(e.target.value as ComplexityLevel)}
            className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] text-neutral-300 focus:border-white/25 focus:outline-none"
          >
            {COMPLEXITIES.map((opt) => (
              <option key={opt.value} value={opt.value} className="bg-neutral-950 text-white">
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <button
          type="submit"
          aria-label="Enviar mensagem"
          disabled={sending || !input.trim()}
          className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition disabled:cursor-not-allowed disabled:bg-neutral-800 disabled:text-neutral-500 ${theme.activeButton}`}
        >
          <ArrowUp className="h-4 w-4" />
        </button>
      </div>
    </form>
  );

  const statusAlerts = (
    <>
      {notice && (
        <div className="mx-auto mb-2 w-full max-w-2xl rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-200 backdrop-blur-md">
          {notice}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mx-auto mb-2 flex w-full max-w-2xl items-start gap-2 rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200 backdrop-blur-md"
        >
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
          <span>{error}</span>
        </div>
      )}
    </>
  );

  return (
    <div className="relative flex w-full flex-1 overflow-hidden bg-black text-white">
      <MoonHorizon compact={!isHeroView} />

      <SidebarPanel
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        conversations={conversations}
        activeConversationId={activeConversationId}
        loadingConversations={loadingConversations}
        onNewConversation={startNewConversation}
        onSelectConversation={(conv) => void selectConversation(conv)}
        quotas={quotas}
        loadingQuotas={loadingQuotas}
        onRefreshQuotas={() => void loadQuotas()}
        username={username}
      />

      <div className="relative z-10 flex flex-1 flex-col">
        {/* Barra superior mínima */}
        <header className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <div className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-neutral-950/70 p-1 backdrop-blur-md">
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              aria-label="Alternar barra lateral"
              title="Conversas e Status"
              className="rounded-lg p-1.5 text-neutral-300 transition hover:bg-white/10 hover:text-white"
            >
              <PanelLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={startNewConversation}
              aria-label="Nova conversa"
              title="Nova conversa"
              className="rounded-lg p-1.5 text-neutral-300 transition hover:bg-white/10 hover:text-white"
            >
              <FileText className="h-4 w-4" />
            </button>
          </div>

          <div
            role="group"
            aria-label="Selecionar persona"
            className="flex items-center gap-1 rounded-full border border-white/10 bg-neutral-950/75 p-1 backdrop-blur-md"
          >
            {PERSONAS.map((mode) => {
              const active = persona === mode;
              const pTheme = allThemes[mode];
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setPersona(mode)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition ${
                    active
                      ? `${pTheme.accentPill} border`
                      : "border border-transparent text-neutral-400 hover:text-white"
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${pTheme.dotColor}`} />
                  {pTheme.shortName}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            {activeConversationId !== null && (
              <button
                type="button"
                onClick={() => void handleCompressMemory()}
                disabled={compressing}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-neutral-950/75 px-3 py-1 text-xs text-neutral-300 backdrop-blur-md transition hover:border-white/25 hover:text-white disabled:opacity-45"
              >
                <Minimize2 className="h-3.5 w-3.5" />
                <span>{compressing ? "Comprimindo..." : "Comprimir"}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-neutral-950/75 px-3 py-1 text-xs text-neutral-300 backdrop-blur-md transition hover:border-white/25"
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  coreStatus === "online"
                    ? localOnline
                      ? "bg-emerald-400"
                      : "bg-indigo-400"
                    : "bg-red-400"
                }`}
              />
              <span>
                {coreStatus === "offline"
                  ? "Núcleo offline"
                  : localOnline
                  ? `PC ${quotas?.nodes?.[0]?.state || "ONLINE"}`
                  : "Núcleo online"}
              </span>
            </button>
          </div>
        </header>

        {/* Área central */}
        <div className="flex flex-1 flex-col px-4 pb-4">
          {coreStatus === "offline" && (
            <div
              role="status"
              className="mx-auto mb-3 w-full max-w-2xl rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200 backdrop-blur-md"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-medium">
                  <WifiOff className="h-4 w-4 shrink-0 text-red-400" />
                  <span>Núcleo inacessível</span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleReconnect()}
                  disabled={checkingHealth}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-400/30 bg-black/40 px-2.5 py-1 text-[11px] text-red-200 transition hover:bg-black/70 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3 w-3 ${checkingHealth ? "animate-spin" : ""}`} />
                  Reconectar
                </button>
              </div>
              <p className="mt-1 text-neutral-300">
                O backend 01-cloud-core não respondeu em /api/health. Inicie o Docker local para conversar.
              </p>
            </div>
          )}

          {coreStatus === "online" && authBlocked && (
            <div
              role="alert"
              className="mx-auto mb-3 w-full max-w-2xl rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-200 backdrop-blur-md"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-medium">
                  <Lock className="h-4 w-4 shrink-0 text-amber-400" />
                  <span>Núcleo exigiu autenticação (401)</span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleReconnect()}
                  disabled={checkingHealth}
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-400/30 bg-black/40 px-2.5 py-1 text-[11px] text-amber-200 transition hover:bg-black/70 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3 w-3 ${checkingHealth ? "animate-spin" : ""}`} />
                  Reconectar
                </button>
              </div>
              <p className="mt-1 text-neutral-300">
                Rode <code className="font-mono text-amber-100">.\scripts\modo-jogo.ps1 -Mode Trabalho</code> para
                atualizar o container com acesso direto sem login (HUD_AUTH_ENABLED=false).
              </p>
            </div>
          )}

          {isHeroView ? (
            <div className="flex flex-1 flex-col items-center justify-between pt-4 pb-2">
              {/* Título e esfera de células centralizados no meio da tela */}
              <div className="flex w-full flex-1 flex-col items-center justify-center text-center">
                <ParticleTitle
                  key={heroSessionKey}
                  text={theme.title}
                  className="text-4xl font-semibold tracking-tight text-white sm:text-5xl"
                />
              </div>

              {/* Chat e atalhos posicionados mais embaixo */}
              <div className="flex w-full flex-col items-center pt-2">
                {statusAlerts}
                {promptCard}

                {sensitive && localOnline === false && (
                  <p className="mt-2.5 text-xs text-amber-300">
                    Aviso fail-closed (ADR-011): PC local offline ou em GAMING/ECO — requisições sensíveis retornarão 503.
                  </p>
                )}

                {/* 2 fileiras de atalhos rápidos no mesmo ritmo visual da referência */}
                <div className="mt-4 flex max-w-3xl flex-col items-center gap-2">
                  {QUICK_ACTION_ROWS.map((row, rowIdx) => (
                    <div key={rowIdx} className="flex flex-wrap items-center justify-center gap-2">
                      {row.map((item) => (
                        <button
                          key={item.label}
                          type="button"
                          onClick={() => applyQuickAction(item)}
                          className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/75 px-3.5 py-1.5 text-xs text-neutral-300 backdrop-blur-md transition hover:border-white/25 hover:bg-neutral-900 hover:text-white"
                        >
                          {item.icon}
                          <span>{item.label}</span>
                        </button>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-1 flex-col">
              {statusAlerts}

              <div className="flex-1 overflow-y-auto px-1">
                <MessageList
                  messages={messages}
                  loadingMessages={loadingMessages}
                  copiedId={copiedId}
                  confirmingActionKey={confirmingActionKey}
                  onCopy={(id, content) => void handleCopy(id, content)}
                  onConfirmAction={(msgId, idx, action, mode) =>
                    void handleConfirmAction(msgId, idx, action, mode)
                  }
                />
              </div>

              <div className="sticky bottom-0 flex flex-col items-center pt-3">
                {promptCard}
                {sensitive && localOnline === false && (
                  <p className="mt-2 text-[11px] text-amber-300">
                    Modo Local ativo com PC offline/ocupado (retornará 503).
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
