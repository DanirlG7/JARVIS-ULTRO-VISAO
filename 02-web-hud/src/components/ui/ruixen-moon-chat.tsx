import React, { useCallback, useEffect, useRef, useState } from "react";
import { ShieldAlert } from "lucide-react";
import {
  ApiError,
  type ComplexityLevel,
  type ConversationSummary,
  type ExecutedAction,
  hudApi,
  type MessageSummary,
  type QuotasResponse,
} from "@/api/client";
import { ChatHeader } from "@/components/chat/ChatHeader";
import { CoreStatusBanners } from "@/components/chat/CoreStatusBanners";
import { executeConfirmedAction } from "@/components/chat/executeConfirmedAction";
import { PromptComposer } from "@/components/chat/PromptComposer";
import type { PromptAttachment, PromptCommand } from "@/components/chat/PromptExtras";
import { type ChatBubble, MessageList } from "@/components/MessageList";
import { ModuleRouter } from "@/components/modules/ModuleRouter";
import {
  getModuleMeta,
  isModuleForPersona,
  type ModuleId,
  PERSONA_MODULES,
} from "@/components/modules/moduleRegistry";
import { SidebarPanel } from "@/components/SidebarPanel";
import { MoonHorizon } from "@/components/ui/moon-horizon";
import { ParticleTitle } from "@/components/ui/ParticleTitle";
import { useAuth } from "@/context/AuthContext";
import { type PersonaMode, usePersona } from "@/context/PersonaThemeContext";

function revokeAttachmentUrls(list: PromptAttachment[]) {
  list.forEach((a) => {
    if (a.previewUrl) URL.revokeObjectURL(a.previewUrl);
  });
}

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
  const [activeCommand, setActiveCommand] = useState<PromptCommand | null>(null);
  const [attachments, setAttachments] = useState<PromptAttachment[]>([]);
  const [hideChat, setHideChat] = useState(false);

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
  const lastSentRef = useRef("");
  const abortSendRef = useRef<AbortController | null>(null);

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

  function toggleModule(id: ModuleId) {
    setError(null);
    setActiveModule((prev) => (prev === id ? null : id));
  }

  function handleSendPromptToChat(text: string, opts?: { forceSensitive?: boolean }) {
    setError(null);
    setActiveModule(null);
    if (opts?.forceSensitive) {
      setSensitive(true);
      setNotice("Modo Local (Ollama) ativado automaticamente para proteger dados financeiros (ADR-011).");
    }
    setInput(text);
    window.setTimeout(() => textareaRef.current?.focus(), 0);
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
          allowPersonaHandoff: false,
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

    setError(null);
    setConfirmingActionKey(actionKey);
    try {
      const updated = await executeConfirmedAction(action, mode);
      updateMessageAction(msgId, idx, updated);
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

  function handleToggleSensitive() {
    const next = !sensitive;
    setSensitive(next);
    if (!next && useRag) {
      setUseRag(false);
      setNotice("RAG Obsidian desativado ao sair do modo Local (ADR-011).");
    }
  }

  function handleToggleRag() {
    const next = !useRag;
    setUseRag(next);
    if (next && !sensitive) {
      setSensitive(true);
      setNotice("RAG Obsidian ativado: modo Local (Ollama) ligado pela ADR-011.");
    }
  }

  const totalTokensUsed = messages.reduce(
    (acc, m) => acc + (m.tokensIn || 0) + (m.tokensOut || 0),
    0
  );
  const canSend =
    (Boolean(input.trim()) || attachments.length > 0 || activeCommand !== null) && !sending;

  const promptCard = (
    <PromptComposer
      persona={persona}
      allThemes={allThemes}
      onSelectPersona={handleSelectPersona}
      hideChat={hideChat}
      coreStatus={coreStatus}
      localOnline={localOnline}
      primaryNode={quotas?.nodes?.[0]}
      checkingHealth={checkingHealth}
      onToggleSidebar={() => setSidebarOpen((v) => !v)}
      onOpenSidebar={() => setSidebarOpen(true)}
      onNewConversation={startNewConversation}
      onToggleHideChat={() => setHideChat((v) => !v)}
      onRefreshStatus={() => void loadQuotas()}
      onReconnect={() => void handleReconnect()}
      theme={theme}
      input={input}
      onInputChange={setInput}
      textareaRef={textareaRef}
      fileInputRef={fileInputRef}
      lastSentRef={lastSentRef}
      isCompactRows={!isHeroView || activeModule !== null}
      activeCommand={activeCommand}
      onSelectCommand={setActiveCommand}
      attachments={attachments}
      onAppendAttachments={appendAttachments}
      onRemoveAttachment={removeAttachment}
      complexity={complexity}
      onComplexityChange={setComplexity}
      sensitive={sensitive}
      useRag={useRag}
      onToggleSensitive={handleToggleSensitive}
      onToggleRag={handleToggleRag}
      sending={sending}
      recording={recording}
      transcribing={transcribing}
      canSend={canSend}
      totalTokensUsed={totalTokensUsed}
      canCompress={activeConversationId !== null}
      compressing={compressing}
      onSend={(e) => void handleSend(e)}
      onStopSend={handleStopSend}
      onAudioToggle={() => void handleAudioToggle()}
      onCompressMemory={() => void handleCompressMemory()}
    />
  );

  const statusAlerts = (
    <>
      {notice && (
        <div className="mx-auto mb-2 w-full max-w-[736px] rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-200 backdrop-blur-md">
          {notice}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mx-auto mb-2 flex w-full max-w-[736px] items-start gap-2 rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200 backdrop-blur-md"
        >
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
          <span>{error}</span>
        </div>
      )}
    </>
  );

  const personaModules = PERSONA_MODULES[persona];
  const isFullscreenModule =
    activeModule !== null && Boolean(getModuleMeta(activeModule).fullscreen);
  const isCompactBackdrop = !hideChat && (!isHeroView || (activeModule !== null && !isFullscreenModule));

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

      <div className="relative z-10 flex min-h-0 min-w-0 flex-1 flex-col">
        <ChatHeader
          hideChat={hideChat}
          onToggleHideChat={() => setHideChat((v) => !v)}
        />

        <div className="flex min-h-0 min-w-0 flex-1 flex-col px-4 pb-3">
          <CoreStatusBanners
            coreStatus={coreStatus}
            authBlocked={authBlocked}
            checkingHealth={checkingHealth}
            onReconnect={() => void handleReconnect()}
          />

          {hideChat ? (
            <div className="pointer-events-none fixed left-1/2 top-[38%] -translate-x-1/2 -translate-y-1/2 text-center">
              <ParticleTitle
                key={heroSessionKey}
                text={theme.title}
                className="text-4xl font-semibold tracking-tight text-white sm:text-5xl"
              />
            </div>
          ) : activeModule !== null && !isFullscreenModule ? (
            <div className="flex min-h-0 min-w-0 flex-1 flex-col items-center justify-between pt-1 pb-1">
              <div className="flex min-h-0 min-w-0 w-full flex-1 items-center justify-center py-2">
                <ModuleRouter
                  moduleId={activeModule}
                  onClose={() => setActiveModule(null)}
                  onQuotasRefresh={() => void loadQuotas()}
                  onSendPromptToChat={handleSendPromptToChat}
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
              <div className="flex w-full flex-1 flex-col items-center justify-center text-center">
                <ParticleTitle
                  key={heroSessionKey}
                  text={theme.title}
                  className="text-4xl font-semibold tracking-tight text-white sm:text-5xl"
                />
              </div>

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

      {isFullscreenModule && activeModule !== null && (
        <ModuleRouter
          moduleId={activeModule}
          onClose={() => setActiveModule(null)}
          onQuotasRefresh={() => void loadQuotas()}
          onSendPromptToChat={handleSendPromptToChat}
        />
      )}
    </div>
  );
}
