import React, { useId, useState } from "react";
import { ArrowUp, Database, Eye, EyeOff, FileText, Lock, Mic, PanelLeft, Paperclip, Square } from "lucide-react";
import type { ComplexityLevel, NodeStatus } from "@/api/client";
import { PcStatusBadge3D } from "@/components/chat/PcStatusBadge3D";
import { PersonaSwitcher } from "@/components/chat/PersonaSwitcher";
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
import type { CoreStatus } from "@/context/AuthContext";
import type { PersonaMode, PersonaTheme } from "@/context/PersonaThemeContext";

const COMPLEXITIES: Array<{ value: ComplexityLevel; label: string }> = [
  { value: "LOW", label: "Low (Local)" },
  { value: "NORMAL", label: "Normal" },
  { value: "MEDIUM", label: "Medium" },
  { value: "CRITICAL", label: "Critical (Dossiê)" },
];

interface PromptComposerProps {
  persona: PersonaMode;
  allThemes: Record<PersonaMode, PersonaTheme>;
  onSelectPersona: (mode: PersonaMode) => void;
  hideChat: boolean;
  coreStatus: CoreStatus;
  localOnline: boolean | null;
  primaryNode?: NodeStatus;
  checkingHealth: boolean;
  onToggleSidebar: () => void;
  onOpenSidebar: () => void;
  onNewConversation: () => void;
  onToggleHideChat: () => void;
  onRefreshStatus: () => void;
  onReconnect: () => void;
  theme: PersonaTheme;
  input: string;
  onInputChange: (value: string) => void;
  textareaRef: React.RefObject<HTMLTextAreaElement>;
  fileInputRef: React.RefObject<HTMLInputElement>;
  lastSentRef: React.MutableRefObject<string>;
  isCompactRows: boolean;
  activeCommand: PromptCommand | null;
  onSelectCommand: (cmd: PromptCommand | null) => void;
  attachments: PromptAttachment[];
  onAppendAttachments: (files: FileList | File[]) => Promise<void>;
  onRemoveAttachment: (id: string) => void;
  complexity: ComplexityLevel;
  onComplexityChange: (next: ComplexityLevel) => void;
  sensitive: boolean;
  useRag: boolean;
  onToggleSensitive: () => void;
  onToggleRag: () => void;
  sending: boolean;
  recording: boolean;
  transcribing: boolean;
  canSend: boolean;
  totalTokensUsed: number;
  canCompress: boolean;
  compressing: boolean;
  onSend: (e?: React.FormEvent) => void;
  onStopSend: () => void;
  onAudioToggle: () => void;
  onCompressMemory: () => void;
}

export const PromptComposer: React.FC<PromptComposerProps> = ({
  persona,
  allThemes,
  onSelectPersona,
  hideChat,
  coreStatus,
  localOnline,
  primaryNode,
  checkingHealth,
  onToggleSidebar,
  onOpenSidebar,
  onNewConversation,
  onToggleHideChat,
  onRefreshStatus,
  onReconnect,
  theme,
  input,
  onInputChange,
  textareaRef,
  fileInputRef,
  lastSentRef,
  isCompactRows,
  activeCommand,
  onSelectCommand,
  attachments,
  onAppendAttachments,
  onRemoveAttachment,
  complexity,
  onComplexityChange,
  sensitive,
  useRag,
  onToggleSensitive,
  onToggleRag,
  sending,
  recording,
  transcribing,
  canSend,
  totalTokensUsed,
  canCompress,
  compressing,
  onSend,
  onStopSend,
  onAudioToggle,
  onCompressMemory,
}) => {
  const [slashIndex, setSlashIndex] = useState(0);
  const [slashDismissed, setSlashDismissed] = useState(false);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const slashMenuId = useId();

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
    onSelectCommand(cmd);
    onInputChange("");
    setSlashIndex(0);
    textareaRef.current?.focus();
  }

  async function handleAttachFile(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (files && files.length > 0) {
      await onAppendAttachments(files);
    }
    e.target.value = "";
  }

  return (
    <form
      onSubmit={onSend}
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
          void onAppendAttachments(e.dataTransfer.files);
        }
      }}
      className={`relative w-full max-w-[736px] rounded-2xl border bg-[#0b0b12]/85 p-3 shadow-2xl backdrop-blur-xl transition ${theme.ringFocus} focus-within:ring-2 ${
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

      <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch sm:gap-0">
        <div className="flex min-w-0 flex-1 flex-col justify-between sm:pr-3">
          <div className="flex flex-1 flex-col justify-center">
            {(activeCommand || attachments.length > 0) && (
              <ul aria-label="Anexos e comandos" className="mb-2 flex flex-wrap gap-1.5 px-1">
                {activeCommand && (
                  <CommandPill
                    command={activeCommand}
                    onRemove={() => {
                      onSelectCommand(null);
                      textareaRef.current?.focus();
                    }}
                  />
                )}
                {attachments.map((att) => (
                  <AttachmentChip
                    key={att.id}
                    attachment={att}
                    onRemove={() => onRemoveAttachment(att.id)}
                  />
                ))}
              </ul>
            )}

            <div className="group relative flex min-h-[54px] flex-1 items-center">
              {!input && (
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-0 flex items-center justify-center gap-1.5 px-2 text-center text-[13px] tracking-[0.01em] transition-opacity duration-200 ${
                    sending
                      ? "text-neutral-400"
                      : "text-neutral-500/90 group-focus-within:opacity-55"
                  }`}
                >
                  {sending ? (
                    <span className="truncate">Processando resposta... Esc para parar</span>
                  ) : (
                    <>
                      <span className="truncate">
                        Fale com{" "}
                        <span className={`font-medium ${theme.accentText} opacity-85`}>
                          {theme.shortName}
                        </span>
                      </span>
                      <span className="hidden items-center gap-1.5 text-neutral-500/75 sm:inline-flex">
                        <span className="text-neutral-600">·</span>
                        <kbd className="rounded border border-white/10 bg-white/[0.04] px-1.5 py-[1px] font-mono text-[10px] leading-tight text-neutral-400">
                          /
                        </kbd>
                        <span>comandos</span>
                      </span>
                    </>
                  )}
                </div>
              )}

              <textarea
                ref={textareaRef}
                rows={isCompactRows ? 1 : 2}
                maxLength={16000}
                value={input}
                aria-controls={slashOpen ? slashMenuId : undefined}
                aria-activedescendant={
                  slashOpen ? `${slashMenuId}-${slashMatches[activeSlashIdx].id}` : undefined
                }
                onBlur={() => setSlashDismissed(true)}
                onFocus={() => setSlashDismissed(false)}
                onChange={(e) => {
                  onInputChange(e.target.value);
                  setSlashDismissed(false);
                  setSlashIndex(0);
                }}
                onPaste={(e) => {
                  if (e.clipboardData.files.length > 0) {
                    e.preventDefault();
                    void onAppendAttachments(e.clipboardData.files);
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
                    onInputChange(lastSentRef.current);
                    return;
                  }
                  if (input === "" && e.key === "Backspace" && activeCommand) {
                    e.preventDefault();
                    onSelectCommand(null);
                    return;
                  }
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    onSend();
                  } else if (e.key === "Escape" && sending) {
                    e.preventDefault();
                    onStopSend();
                  }
                }}
                placeholder={
                  sending
                    ? "Processando resposta... Esc para parar"
                    : `Digite sua solicitação para ${theme.shortName} (ou / para comandos)...`
                }
                className="relative z-10 w-full resize-none bg-transparent px-2 py-1.5 text-sm leading-relaxed text-neutral-100 placeholder-transparent focus:outline-none"
              />
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.md,.json,.csv,.log,.yml,.yaml,.ts,.tsx,.py,.java"
              onChange={(e) => void handleAttachFile(e)}
              className="hidden"
              aria-label="Anexar arquivo de texto"
            />
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-1.5 pt-0.5 sm:justify-between sm:gap-2">
            <div className="flex items-center gap-1">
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
                onClick={onAudioToggle}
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
            </div>

            <span aria-hidden="true" className="hidden h-4 w-px bg-white/[0.08] sm:block" />

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onToggleSensitive}
                aria-pressed={sensitive}
                className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-[11.5px] leading-none transition ${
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
                onClick={onToggleRag}
                aria-pressed={useRag}
                className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-[11.5px] leading-none transition ${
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
                onChange={onComplexityChange}
              />
            </div>

            <span aria-hidden="true" className="hidden h-4 w-px bg-white/[0.08] sm:block" />

            <div className="flex w-full items-center justify-between gap-1.5 sm:w-auto sm:justify-end">
              <div
                role="group"
                aria-label="Controles da conversa"
                className="inline-flex h-8 items-center gap-0.5 rounded-full border border-white/10 bg-white/[0.03] px-1"
              >
                <button
                  type="button"
                  onClick={onToggleSidebar}
                  aria-label="Alternar barra lateral"
                  title="Conversas e Status"
                  className="inline-flex h-6 w-6 items-center justify-center rounded-full text-neutral-300 transition hover:bg-white/10 hover:text-white"
                >
                  <PanelLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onNewConversation}
                  aria-label="Nova conversa"
                  title="Nova conversa"
                  className="inline-flex h-6 w-6 items-center justify-center rounded-full text-neutral-300 transition hover:bg-white/10 hover:text-white"
                >
                  <FileText className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onToggleHideChat}
                  aria-pressed={hideChat}
                  aria-label={hideChat ? "Mostrar chat" : "Ocultar chat para observar células"}
                  title={hideChat ? "Mostrar chat" : "Ocultar chat (observar células)"}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-full text-neutral-300 transition hover:bg-white/10 hover:text-white"
                >
                  {hideChat ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <ContextMeterPill
                  tokensUsed={totalTokensUsed}
                  canCompress={canCompress}
                  compressing={compressing}
                  onCompress={onCompressMemory}
                />
                {sending ? (
                  <button
                    type="button"
                    onClick={onStopSend}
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
          </div>
        </div>

        <div className="flex flex-col sm:w-[140px] sm:shrink-0 sm:justify-center sm:border-l sm:border-white/[0.08] sm:pl-3">
          <div className="persona-dock-enter rounded-2xl border border-white/10 bg-black/55 p-[3px] shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] backdrop-blur-md">
            <PersonaSwitcher
              embedded
              persona={persona}
              allThemes={allThemes}
              onSelectPersona={onSelectPersona}
            />
            <div aria-hidden="true" className="mx-2 my-[3px] h-px bg-white/[0.08]" />
            <PcStatusBadge3D
              embedded
              coreStatus={coreStatus}
              localOnline={localOnline}
              node={primaryNode}
              checkingHealth={checkingHealth}
              onRefreshStatus={() => onRefreshStatus()}
              onReconnect={onReconnect}
              onOpenSidebar={onOpenSidebar}
            />
          </div>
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
};
