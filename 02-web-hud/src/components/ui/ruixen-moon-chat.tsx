import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  Database,
  Eye,
  EyeOff,
  FileText,
  Lock,
  Mic,
  Minimize2,
  PanelLeft,
  Paperclip,
  RefreshCw,
  ShieldAlert,
  Square,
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
import {
  AttachmentChip,
  CommandPill,
  ComplexitySelect,
  ContextMeterPill,
  PROMPT_COMMANDS,
  type PromptAttachment,
  type PromptCommand,
  SlashCommandMenu,
} from "@/components/chat/PromptExtras";
import { ModuleRouter } from "@/components/modules/ModuleRouter";
import {
  isModuleForPersona,
  type ModuleId,
  PERSONA_MODULES,
} from "@/components/modules/moduleRegistry";
import { SidebarPanel } from "@/components/SidebarPanel";
import { MoonHorizon } from "@/components/ui/moon-horizon";
import { ParticleTitle } from "@/components/ui/ParticleTitle";
import { PersonaOrb } from "@/components/ui/PersonaOrb";
import { useAuth } from "@/context/AuthContext";
import { type PersonaMode, usePersona } from "@/context/PersonaThemeContext";

const PERSONAS: PersonaMode[] = ["JARVIS", "ULTRON", "VISAO"];

const COMPLEXITIES: Array<{ value: ComplexityLevel; label: string }> = [
  { value: "LOW", label: "Low (Local)" },
  { value: "NORMAL", label: "Normal" },
  { value: "MEDIUM", label: "Medium" },
  { value: "CRITICAL", label: "Critical (Dossiê)" },
];

export default function RuixenMoonChat() {
  const { coreStatus, username, authBlocked, refreshHealth, handleApiError } = useAuth();
  const { persona, setPersona, theme, allThemes } = usePersona();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<number | null>(null);
  const [activeModule, setActiveModule] = useState<ModuleId | null>(null);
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
  const selectConvAbortRef = useRef<AbortController | null>(null);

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
    selectConvAbortRef.current?.abort();
    const controller = new AbortController();
    selectConvAbortRef.current = controller;

    setError(null);
    setActiveModule(null);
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
      const history: MessageSummary[] = await hudApi.listMessages(conv.id, controller.signal);
      if (controller.signal.aborted) return;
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
      if (controller.signal.aborted) return;
      handleApiError(err);
      setError(err instanceof Error ? err.message : "Falha ao carregar mensagens.");
    } finally {
      if (selectConvAbortRef.current === controller) {
        selectConvAbortRef.current = null;
        setLoadingMessages(false);
      }
    }
  }

  function startNewConversation() {
    selectConvAbortRef.current?.abort();
    selectConvAbortRef.current = null;
    setLoadingMessages(false);
    setActiveModule(null);
    setActiveConversationId(null);
    setHeroSessionKey((prev) => prev + 1);
    setMessages([]);
    setError(null);
    setNotice(null);
    textareaRef.current?.focus();
  }

  function handleSelectPersona(mode: PersonaMode) {
    setPersona(mode);
    setActiveModule((prev) => (prev && !isModuleForPersona(prev, mode) ? null : prev));
  }

  const [activeCommand, setActiveCommand] = useState<PromptCommand | null>(null);
  const [slashIndex, setSlashIndex] = useState(0);
  const [slashDismissed, setSlashDismissed] = useState(false);
  const [attachments, setAttachments] = useState<PromptAttachment[]>([]);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [hideChat, setHideChat] = useState(false);
  const lastSentRef = useRef("");
  const abortSendRef = useRef<AbortController | null>(null);
  const slashMenuId = React.useId();

  function toggleModule(id: ModuleId) {
    setError(null);
    setActiveModule((prev) => (prev === id ? null : id));
  }

  async function appendAttachments(files: FileList | File[]) {
    const list = Array.from(files);
    if (list.length === 0) return;
    const next: PromptAttachment[] = [];
    for (const file of list) {
      if (file.size > 256_000) {
        setError("Arquivo acima de 256 KB. Cole apenas o trecho relevante ou use o worker local.");
        continue;
      }
      const isImage = file.type.startsWith("image/");
      let textContent: string | undefined;
      let previewUrl: string | undefined;
      if (isImage) {
        previewUrl = URL.createObjectURL(file);
      } else {
        try {
          textContent = (await file.text()).slice(0, 12000);
        } catch {
          textContent = undefined;
        }
      }
      next.push({
        id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: file.name,
        size: file.size,
        isImage,
        previewUrl,
        textContent,
      });
    }
    if (next.length > 0) {
      setAttachments((prev) => [...prev, ...next]);
      textareaRef.current?.focus();
    }
  }

  function removeAttachment(id: string) {
    setAttachments((prev) => {
      const target = prev.find((a) => a.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((a) => a.id !== id);
    });
  }

  function revokeAttachmentUrls(list: PromptAttachment[]) {
    list.forEach((a) => {
      if (a.previewUrl) URL.revokeObjectURL(a.previewUrl);
    });
  }

  async function handleSend(e?: React.FormEvent) {
    e?.preventDefault();
    const trimmed = input.trim();
    if ((!trimmed && attachments.length === 0 && !activeCommand) || sending) return;

    const sentCommand = activeCommand;
    const sentAttachments = attachments;

    const attachmentBlock = sentAttachments
      .map((a) =>
        a.textContent ? `[Arquivo: ${a.name}]\n${a.textContent}` : `[Anexo: ${a.name} (${a.size} B)]`
      )
      .join("\n\n");
    const cmdPrefix = sentCommand ? `${sentCommand.prefix}\n` : "";
    const finalMessage = [cmdPrefix + trimmed, attachmentBlock].filter(Boolean).join("\n\n").trim();

    lastSentRef.current = trimmed;
    selectConvAbortRef.current?.abort();
    selectConvAbortRef.current = null;
    const controller = new AbortController();
    abortSendRef.current = controller;

    setActiveModule(null);
    setError(null);
    setSending(true);
    const optimistic: ChatBubble = {
      id: `local-u-${Date.now()}`,
      role: "user",
      persona,
      content: finalMessage,
      sensitive,
    };
    setMessages((prev) => [...prev, optimistic]);
    setInput("");
    setActiveCommand(null);
    setAttachments([]);

    try {
      const res = await hudApi.ask(
        {
          persona,
          message: finalMessage,
          complexity,
          sensitive,
          conversationId: activeConversationId,
          allowPersonaHandoff: true,
          useRag,
        },
        controller.signal
      );
      revokeAttachmentUrls(sentAttachments);
      if (controller.signal.aborted) return;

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
      if (controller.signal.aborted) {
        revokeAttachmentUrls(sentAttachments);
        return;
      }
      handleApiError(err);
      setMessages((prev) => prev.filter((m) => m.id !== optimistic.id));
      setInput((prev) => (prev.trim() ? prev : trimmed));
      if (sentCommand) {
        setActiveCommand((prev) => prev ?? sentCommand);
      }
      if (sentAttachments.length > 0) {
        setAttachments((prev) =>
          prev.length > 0 ? [...sentAttachments, ...prev] : sentAttachments
        );
      }
      if (err instanceof ApiError && err.status === 503 && sensitive) {
        setError(
          "Bloqueio fail-closed (503): dado sensível exige worker/Ollama local ativo (IDLE/WORK/ACTIVE). Nada foi enviado para nuvem externa."
        );
      } else {
        setError(err instanceof Error ? err.message : "Erro ao enviar solicitação.");
      }
    } finally {
      if (abortSendRef.current === controller) {
        abortSendRef.current = null;
        setSending(false);
      }
    }
  }

  function handleStopSend() {
    abortSendRef.current?.abort();
    abortSendRef.current = null;
    setSending(false);
    textareaRef.current?.focus();
  }

  async function handleAttachFile(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (files && files.length > 0) {
      await appendAttachments(files);
    }
    e.target.value = "";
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

  const slashQuery =
    !activeCommand && input.startsWith("/") && !/\s/.test(input)
      ? input.slice(1).toLowerCase()
      : null;
  const slashMatches =
    slashQuery === null
      ? []
      : PROMPT_COMMANDS.filter((c) => c.label.toLowerCase().includes(slashQuery));
  const slashOpen = slashMatches.length > 0 && !slashDismissed;
  const activeSlashIdx = Math.min(slashIndex, Math.max(0, slashMatches.length - 1));

  function pickSlashCommand(cmd: PromptCommand) {
    setActiveCommand(cmd);
    setInput("");
    setSlashIndex(0);
    textareaRef.current?.focus();
  }

  const totalTokensUsed = messages.reduce(
    (acc, m) => acc + (m.tokensIn || 0) + (m.tokensOut || 0),
    0
  );
  const canSend = (Boolean(input.trim()) || attachments.length > 0 || activeCommand !== null) && !sending;

  const promptCard = (
    <form
      onSubmit={handleSend}
      onDragOver={(e) => {
        if (Array.from(e.dataTransfer.types).includes("Files")) {
          e.preventDefault();
          setIsDraggingFiles(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setIsDraggingFiles(false);
        }
      }}
      onDrop={(e) => {
        if (Array.from(e.dataTransfer.types).includes("Files")) {
          e.preventDefault();
          setIsDraggingFiles(false);
          void appendAttachments(e.dataTransfer.files);
        }
      }}
      className={`relative w-full max-w-2xl rounded-2xl border bg-[#0b0b12]/85 p-3 shadow-2xl backdrop-blur-xl transition ${theme.ringFocus} focus-within:ring-2 ${
        isDraggingFiles ? "border-blue-400/70" : "border-white/10"
      }`}
    >
      {slashOpen && (
        <SlashCommandMenu
          id={slashMenuId}
          commands={slashMatches}
          query={slashQuery ?? ""}
          activeIndex={activeSlashIdx}
          onHover={setSlashIndex}
          onSelect={pickSlashCommand}
        />
      )}

      {(activeCommand || attachments.length > 0) && (
        <ul aria-label="Anexos e comandos" className="mb-2 flex flex-wrap gap-1.5 px-1">
          {activeCommand && (
            <CommandPill
              command={activeCommand}
              onRemove={() => {
                setActiveCommand(null);
                textareaRef.current?.focus();
              }}
            />
          )}
          {attachments.map((att) => (
            <AttachmentChip
              key={att.id}
              attachment={att}
              onRemove={() => removeAttachment(att.id)}
            />
          ))}
        </ul>
      )}

      <textarea
        ref={textareaRef}
        rows={isHeroView && activeModule === null ? 2 : 1}
        maxLength={16000}
        value={input}
        aria-controls={slashOpen ? slashMenuId : undefined}
        aria-activedescendant={
          slashOpen ? `${slashMenuId}-${slashMatches[activeSlashIdx].id}` : undefined
        }
        onBlur={() => setSlashDismissed(true)}
        onFocus={() => setSlashDismissed(false)}
        onChange={(e) => {
          setInput(e.target.value);
          setSlashDismissed(false);
          setSlashIndex(0);
        }}
        onPaste={(e) => {
          if (e.clipboardData.files.length > 0) {
            e.preventDefault();
            void appendAttachments(e.clipboardData.files);
          }
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (slashOpen) {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setSlashIndex((activeSlashIdx + 1) % slashMatches.length);
              return;
            }
            if (e.key === "ArrowUp") {
              e.preventDefault();
              setSlashIndex((activeSlashIdx - 1 + slashMatches.length) % slashMatches.length);
              return;
            }
            if (e.key === "Enter" || e.key === "Tab") {
              e.preventDefault();
              pickSlashCommand(slashMatches[activeSlashIdx]);
              return;
            }
            if (e.key === "Escape") {
              e.preventDefault();
              setSlashDismissed(true);
              return;
            }
          }
          if (input === "" && e.key === "ArrowUp" && lastSentRef.current) {
            e.preventDefault();
            setInput(lastSentRef.current);
            return;
          }
          if (input === "" && e.key === "Backspace" && activeCommand) {
            e.preventDefault();
            setActiveCommand(null);
            return;
          }
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            void handleSend();
          } else if (e.key === "Escape" && sending) {
            e.preventDefault();
            handleStopSend();
          }
        }}
        placeholder={
          sending
            ? "Processando resposta... Esc para parar"
            : `Digite sua solicitação para ${theme.shortName} (ou / para comandos)...`
        }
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

      <div className="mt-2 flex flex-wrap items-center gap-1.5 pt-1 sm:gap-2">
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          aria-label="Anexar texto ao prompt"
          title="Anexar arquivo de texto (.txt, .md, código)"
          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-neutral-400 transition hover:bg-white/10 hover:text-white"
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
          className={`inline-flex h-8 min-w-[32px] items-center justify-center gap-1 rounded-full px-2 text-xs leading-none transition disabled:cursor-not-allowed disabled:opacity-40 ${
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
          className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-[11.5px] leading-none transition sm:px-3 ${
            sensitive
              ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
              : "border-white/10 bg-white/[0.03] text-neutral-400 hover:border-white/20 hover:text-neutral-200"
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
          className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-[11.5px] leading-none transition sm:px-3 ${
            useRag
              ? "border-amber-500/40 bg-amber-500/15 text-amber-200"
              : "border-white/10 bg-white/[0.03] text-neutral-400 hover:border-white/20 hover:text-neutral-200"
          }`}
        >
          <Database className="h-3 w-3" />
          <span>RAG</span>
        </button>

        <ComplexitySelect
          value={complexity}
          options={COMPLEXITIES}
          onChange={setComplexity}
        />

        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          <ContextMeterPill
            tokensUsed={totalTokensUsed}
            canCompress={activeConversationId !== null}
            compressing={compressing}
            onCompress={() => void handleCompressMemory()}
          />
          {sending ? (
            <button
              type="button"
              onClick={handleStopSend}
              aria-label="Parar resposta"
              className={`inline-flex h-8 w-8 items-center justify-center rounded-full transition ${theme.activeButton}`}
            >
              <Square className="h-3 w-3 fill-current" />
            </button>
          ) : (
            <button
              type="submit"
              aria-label="Enviar mensagem"
              disabled={!canSend}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-full transition disabled:cursor-not-allowed disabled:bg-neutral-800 disabled:text-neutral-500 ${theme.activeButton}`}
            >
              <ArrowUp className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {isDraggingFiles && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-2xl border border-dashed border-blue-400/60 bg-[#0b0b12]/90 font-mono text-xs text-blue-300"
        >
          Solte os arquivos para anexar ao prompt
        </div>
      )}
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

  const personaModules = PERSONA_MODULES[persona];
  const isCompactBackdrop = !hideChat && (!isHeroView || activeModule !== null);

  const moduleChips = (
    <nav
      aria-label={`Módulos de ${theme.shortName}`}
      className="mt-3 flex max-w-4xl flex-wrap items-center justify-center gap-2"
    >
      {personaModules.map((mod) => {
        const isActive = activeModule === mod.id;
        return (
          <button
            key={mod.id}
            type="button"
            aria-pressed={isActive}
            onClick={() => toggleModule(mod.id)}
            title={mod.subtitle}
            className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs backdrop-blur-md transition ${
              isActive
                ? `${theme.accentPill} font-medium shadow-md`
                : "border-white/10 bg-black/75 text-neutral-300 hover:border-white/25 hover:bg-neutral-900 hover:text-white"
            }`}
          >
            {mod.icon}
            <span>{mod.label}</span>
          </button>
        );
      })}
    </nav>
  );

  return (
    <div className="relative flex min-h-0 w-full flex-1 overflow-hidden bg-black text-white">
      <MoonHorizon compact={isCompactBackdrop} />

      <SidebarPanel
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        conversations={conversations}
        activeConversationId={activeConversationId}
        loadingConversations={loadingConversations}
        onRefreshConversations={() => void loadConversations()}
        onNewConversation={startNewConversation}
        onSelectConversation={(conv) => void selectConversation(conv)}
        onCompressConversation={() => void handleCompressMemory()}
        compressing={compressing}
        quotas={quotas}
        loadingQuotas={loadingQuotas}
        onRefreshQuotas={() => void loadQuotas()}
        username={username}
      />

      <div className="relative z-10 flex min-h-0 flex-1 flex-col">
        {/* Barra superior mínima */}
        <header className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:grid sm:grid-cols-[1fr_auto_1fr] sm:px-4 sm:py-3">
          <div className="order-1 inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/10 bg-neutral-950/70 p-1 backdrop-blur-md sm:h-9 sm:justify-self-start">
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              aria-label="Alternar barra lateral"
              title="Conversas e Status"
              className="inline-flex h-[30px] w-[30px] items-center justify-center rounded-lg text-neutral-300 transition hover:bg-white/10 hover:text-white sm:h-[26px] sm:w-[26px]"
            >
              <PanelLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={startNewConversation}
              aria-label="Nova conversa"
              title="Nova conversa"
              className="inline-flex h-[30px] w-[30px] items-center justify-center rounded-lg text-neutral-300 transition hover:bg-white/10 hover:text-white sm:h-[26px] sm:w-[26px]"
            >
              <FileText className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setHideChat((v) => !v)}
              aria-pressed={hideChat}
              aria-label={hideChat ? "Mostrar chat" : "Ocultar chat para observar células"}
              title={hideChat ? "Mostrar chat" : "Ocultar chat (observar células)"}
              className={`inline-flex h-[30px] w-[30px] items-center justify-center rounded-lg transition sm:h-[26px] sm:w-[26px] ${
                hideChat
                  ? "bg-white/15 text-white"
                  : "text-neutral-300 hover:bg-white/10 hover:text-white"
              }`}
            >
              {hideChat ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
            </button>
          </div>

          <div
            role="group"
            aria-label="Selecionar persona"
            className="order-3 flex h-10 w-full items-center justify-center gap-1 rounded-full border border-white/10 bg-neutral-950/75 p-1 backdrop-blur-md sm:order-2 sm:h-9 sm:w-auto sm:justify-self-center"
          >
            {PERSONAS.map((mode) => {
              const active = persona === mode;
              const pTheme = allThemes[mode];
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => handleSelectPersona(mode)}
                  className={`group inline-flex h-[30px] flex-1 items-center justify-center gap-1.5 rounded-full px-2.5 text-[11.5px] font-medium leading-none transition sm:h-[26px] sm:flex-none sm:px-3 sm:text-xs ${
                    active
                      ? `${pTheme.accentPill} border`
                      : "border border-transparent text-neutral-400 hover:text-white"
                  }`}
                >
                  <PersonaOrb
                    persona={mode}
                    active={active}
                    seed={PERSONAS.indexOf(mode) + 10}
                    size={active ? "sm" : "xs"}
                  />
                  {pTheme.shortName}
                </button>
              );
            })}
          </div>

          <div className="order-2 flex items-center gap-2 sm:order-3 sm:justify-self-end">
            {activeConversationId !== null && (
              <button
                type="button"
                onClick={() => void handleCompressMemory()}
                disabled={compressing}
                className="inline-flex h-10 items-center gap-1.5 rounded-full border border-white/10 bg-neutral-950/75 px-3 text-xs leading-none text-neutral-300 backdrop-blur-md transition hover:border-white/25 hover:text-white disabled:opacity-45 sm:h-9"
              >
                <Minimize2 className="h-3.5 w-3.5 shrink-0" />
                <span>{compressing ? "Comprimindo..." : "Comprimir"}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="inline-flex h-10 items-center gap-2 rounded-full border border-white/10 bg-neutral-950/75 px-3.5 text-xs leading-none text-neutral-300 backdrop-blur-md transition hover:border-white/25 sm:h-9"
            >
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  coreStatus === "online"
                    ? localOnline
                      ? "bg-emerald-400"
                      : "bg-indigo-400"
                    : "bg-red-400"
                }`}
              />
              <span className="whitespace-nowrap">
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
        <div className="flex min-h-0 flex-1 flex-col px-4 pb-3">
          {coreStatus === "offline" && (
            <div
              role="status"
              className="pointer-events-auto fixed left-1/2 top-16 z-30 w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 rounded-xl border border-red-500/30 bg-[#0b0b12]/90 p-3 text-xs text-red-200 shadow-xl backdrop-blur-md"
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
              className="pointer-events-auto fixed left-1/2 top-16 z-30 w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 rounded-xl border border-amber-500/35 bg-[#0b0b12]/90 p-3 text-xs text-amber-200 shadow-xl backdrop-blur-md"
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

          {hideChat ? (
            <div className="pointer-events-none fixed left-1/2 top-[38%] -translate-x-1/2 -translate-y-1/2 text-center">
              <ParticleTitle
                key={heroSessionKey}
                text={theme.title}
                className="text-4xl font-semibold tracking-tight text-white sm:text-5xl"
              />
            </div>
          ) : activeModule !== null ? (
            <div className="flex min-h-0 flex-1 flex-col items-center justify-between pt-1 pb-1">
              <div className="flex min-h-0 w-full flex-1 items-center justify-center py-2">
                <ModuleRouter
                  moduleId={activeModule}
                  onClose={() => setActiveModule(null)}
                  onQuotasRefresh={() => void loadQuotas()}
                />
              </div>

              <div className="flex w-full shrink-0 flex-col items-center pt-1">
                {statusAlerts}
                {promptCard}
                {sensitive && localOnline === false && (
                  <p className="mt-2 text-xs text-amber-300">
                    Aviso fail-closed (ADR-011): PC local offline ou em GAMING/ECO — requisições sensíveis retornarão 503.
                  </p>
                )}
                {moduleChips}
              </div>
            </div>
          ) : isHeroView ? (
            <div className="flex min-h-0 flex-1 flex-col items-center justify-between pt-4 pb-2">
              {/* Título e esfera de células centralizados no meio da tela */}
              <div className="flex w-full flex-1 flex-col items-center justify-center text-center">
                <ParticleTitle
                  key={heroSessionKey}
                  text={theme.title}
                  className="text-4xl font-semibold tracking-tight text-white sm:text-5xl"
                />
              </div>

              {/* Chat e módulos do agente posicionados embaixo */}
              <div className="flex w-full shrink-0 flex-col items-center pt-2">
                {statusAlerts}
                {promptCard}

                {sensitive && localOnline === false && (
                  <p className="mt-2.5 text-xs text-amber-300">
                    Aviso fail-closed (ADR-011): PC local offline ou em GAMING/ECO — requisições sensíveis retornarão 503.
                  </p>
                )}

                {moduleChips}
              </div>
            </div>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col">
              {statusAlerts}

              <div className="min-h-0 flex-1 overflow-y-auto px-1">
                <MessageList
                  messages={messages}
                  loadingMessages={loadingMessages}
                  sending={sending}
                  copiedId={copiedId}
                  confirmingActionKey={confirmingActionKey}
                  onCopy={(id, content) => void handleCopy(id, content)}
                  onConfirmAction={(msgId, idx, action, mode) =>
                    void handleConfirmAction(msgId, idx, action, mode)
                  }
                />
              </div>

              <div className="sticky bottom-0 flex shrink-0 flex-col items-center pt-2">
                {promptCard}
                {sensitive && localOnline === false && (
                  <p className="mt-2 text-[11px] text-amber-300">
                    Modo Local ativo com PC offline/ocupado (retornará 503).
                  </p>
                )}
                {moduleChips}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
