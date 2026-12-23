import React from "react";
import { AlertTriangle, Copy, Lock } from "lucide-react";
import type { ExecutedAction } from "@/api/client";
import { AgentExecutionCard, LiveThinkingPlan } from "@/components/chat/AgentExecutionCard";
import { CircuitLoader } from "@/components/ui/CircuitLoader";
import { type PersonaMode, usePersona } from "@/context/PersonaThemeContext";

export type ChatBubble = {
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
  actionsExecuted?: ExecutedAction[];
};

interface MessageListProps {
  messages: ChatBubble[];
  loadingMessages: boolean;
  sending?: boolean;
  copiedId: string | null;
  confirmingActionKey: string | null;
  onCopy: (id: string, content: string) => void;
  onConfirmAction: (
    msgId: string,
    idx: number,
    action: ExecutedAction,
    mode: "execute" | "dry_run" | "cancel"
  ) => void;
}

export const MessageList: React.FC<MessageListProps> = ({
  messages,
  loadingMessages,
  sending = false,
  copiedId,
  confirmingActionKey,
  onCopy,
  onConfirmAction,
}) => {
  const { allThemes, theme } = usePersona();

  if (loadingMessages) {
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-1 items-center justify-center py-6">
        <CircuitLoader label="Carregando mensagens..." />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 py-4">
      {messages.map((msg) => {
        const msgTheme = allThemes[msg.persona] || theme;
        const isUser = msg.role === "user";
        return (
          <div
            key={msg.id}
            className={`rounded-2xl border p-4 backdrop-blur-md ${
              isUser
                ? "ml-auto max-w-[88%] border-white/10 bg-neutral-900/85 text-neutral-100"
                : "mr-auto max-w-[94%] border-white/10 bg-neutral-950/80 text-neutral-100"
            }`}
          >
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                {!isUser && <span className={`h-2 w-2 rounded-full ${msgTheme.dotColor}`} />}
                <span className={`font-medium ${isUser ? "text-neutral-300" : msgTheme.accentText}`}>
                  {isUser ? "Você" : msgTheme.shortName}
                </span>
                {msg.sensitive && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] text-emerald-300">
                    <Lock className="h-2.5 w-2.5" />
                    Local
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] text-neutral-500">
                {msg.provider && (
                  <span className="rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-neutral-300">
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

            <div className="whitespace-pre-wrap text-[15px] leading-relaxed text-neutral-100">
              {msg.content}
            </div>

            {msg.provider === "manual-handoff" && (
              <div className="mt-3 flex justify-end">
                <button
                  type="button"
                  onClick={() => onCopy(msg.id, msg.content)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-200 transition hover:bg-amber-500/20"
                >
                  <Copy className="h-3.5 w-3.5" />
                  {copiedId === msg.id ? "Copiado" : "Copiar dossiê"}
                </button>
              </div>
            )}

            {msg.burnRateAlert && msg.warning && (
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                <span>{msg.warning}</span>
              </div>
            )}

            {msg.actionsExecuted && msg.actionsExecuted.length > 0 && (
              <AgentExecutionCard
                msgId={msg.id}
                actions={msg.actionsExecuted}
                confirmingActionKey={confirmingActionKey}
                onConfirmAction={onConfirmAction}
              />
            )}
          </div>
        );
      })}
      {sending && <LiveThinkingPlan />}
    </div>
  );
};
