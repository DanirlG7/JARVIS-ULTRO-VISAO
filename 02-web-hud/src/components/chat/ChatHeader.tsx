import React from "react";
import { Eye, EyeOff, FileText, Minimize2, PanelLeft } from "lucide-react";
import { PersonaOrb } from "@/components/ui/PersonaOrb";
import type { CoreStatus } from "@/context/AuthContext";
import { type PersonaMode, type PersonaTheme } from "@/context/PersonaThemeContext";

const PERSONAS: PersonaMode[] = ["JARVIS", "ULTRON", "VISAO"];

interface ChatHeaderProps {
  persona: PersonaMode;
  allThemes: Record<PersonaMode, PersonaTheme>;
  hideChat: boolean;
  activeConversationId: number | null;
  compressing: boolean;
  coreStatus: CoreStatus;
  localOnline: boolean | null;
  pcState?: string;
  onToggleSidebar: () => void;
  onOpenSidebar: () => void;
  onNewConversation: () => void;
  onToggleHideChat: () => void;
  onSelectPersona: (mode: PersonaMode) => void;
  onCompressMemory: () => void;
}

export const ChatHeader: React.FC<ChatHeaderProps> = ({
  persona,
  allThemes,
  hideChat,
  activeConversationId,
  compressing,
  coreStatus,
  localOnline,
  pcState,
  onToggleSidebar,
  onOpenSidebar,
  onNewConversation,
  onToggleHideChat,
  onSelectPersona,
  onCompressMemory,
}) => (
  <header className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:grid sm:grid-cols-[1fr_auto_1fr] sm:px-4 sm:py-3">
    <div className="order-1 inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/10 bg-neutral-950/70 p-1 backdrop-blur-md sm:h-9 sm:justify-self-start">
      <button
        type="button"
        onClick={onToggleSidebar}
        aria-label="Alternar barra lateral"
        title="Conversas e Status"
        className="inline-flex h-[30px] w-[30px] items-center justify-center rounded-lg text-neutral-300 transition hover:bg-white/10 hover:text-white sm:h-[26px] sm:w-[26px]"
      >
        <PanelLeft className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={onNewConversation}
        aria-label="Nova conversa"
        title="Nova conversa"
        className="inline-flex h-[30px] w-[30px] items-center justify-center rounded-lg text-neutral-300 transition hover:bg-white/10 hover:text-white sm:h-[26px] sm:w-[26px]"
      >
        <FileText className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={onToggleHideChat}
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
            onClick={() => onSelectPersona(mode)}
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
          onClick={onCompressMemory}
          disabled={compressing}
          className="inline-flex h-10 items-center gap-1.5 rounded-full border border-white/10 bg-neutral-950/75 px-3 text-xs leading-none text-neutral-300 backdrop-blur-md transition hover:border-white/25 hover:text-white disabled:opacity-45 sm:h-9"
        >
          <Minimize2 className="h-3.5 w-3.5 shrink-0" />
          <span>{compressing ? "Comprimindo..." : "Comprimir"}</span>
        </button>
      )}
      <button
        type="button"
        onClick={onOpenSidebar}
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
            ? `PC ${pcState || "ONLINE"}`
            : "Núcleo online"}
        </span>
      </button>
    </div>
  </header>
);
