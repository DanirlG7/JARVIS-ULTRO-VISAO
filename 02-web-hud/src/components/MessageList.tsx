import React from "react";
import { AlertTriangle, Copy, Lock } from "lucide-react";
import type { ExecutedAction } from "@/api/client";
import { AgentExecutionCard } from "@/components/chat/AgentExecutionCard";
import { CircuitLoader } from "@/components/ui/CircuitLoader";
import { ParticleLoading } from "@/components/ui/ParticleLoading";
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

function renderInlineSegments(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={i} className="font-semibold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={i}
          className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[13px] text-sky-200"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

function FormattedProse({ content }: { content: string }) {
  const lines = content.split("\n");
  return (
    <div className="space-y-1.5 text-[15px] leading-relaxed text-neutral-100">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return <div key={idx} className="h-1" />;
        }
        if (/^[-*]\s+/.test(trimmed)) {
          const itemText = trimmed.replace(/^[-*]\s+/, "");
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-white/40" />
              <div className="min-w-0 flex-1">{renderInlineSegments(itemText)}</div>
            </div>
          );
        }
        return (
          <p key={idx} className="whitespace-pre-wrap">
            {renderInlineSegments(line)}
          </p>
        );
      })}
    </div>
  );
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
        const isFreshAssistant = !isUser && msg.id.startsWith("local-a-");
        return (
          <div
            key={msg.id}
            className={
              isUser
                ? "ml-auto w-fit min-w-[112px] max-w-[78%] rounded-[22px] border border-white/25 bg-gradient-to-b from-white/[0.14] via-white/[0.07] to-white/[0.04] px-4 py-2 text-neutral-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.32),0_12px_32px_-10px_rgba(0,0,0,0.65)] backdrop-blur-2xl backdrop-saturate-150"
                : `mr-auto max-w-[94%] py-2 text-neutral-100 ${isFreshAssistant ? "msg-materialize" : ""}`
            }
          >
            <div className={`${isUser ? "mb-1" : "mb-1.5"} flex flex-wrap items-center justify-between gap-2 text-xs`}>
              <div className="flex items-center gap-2">
                {!isUser && <span className={`h-2 w-2 rounded-full ${msgTheme.dotColor}`} />}
                {isUser ? (
                  <span className="font-medium text-neutral-300">Você</span>
                ) : (
                  <ParticleLoading text={msgTheme.shortName} compact />
                )}
                {msg.sensitive && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] text-emerald-300">
                    <Lock className="h-2.5 w-2.5" />
                    Local
                  </span>
                )}
              </div>

              {!isUser && (
                <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] text-neutral-500">
                  {msg.provider && (
                    <span className="text-neutral-400">{msg.provider}</span>
                  )}
                  {typeof msg.tokensIn === "number" && typeof msg.tokensOut === "number" && (
                    <span>
                      · {msg.tokensIn}+{msg.tokensOut} tok
                    </span>
                  )}
                  {typeof msg.latencyMs === "number" && <span>· {msg.latencyMs}ms</span>}
                </div>
              )}
            </div>

            {isUser ? (
              <div className="whitespace-pre-wrap text-[15px] leading-relaxed text-neutral-100">
                {msg.content}
              </div>
            ) : (
              <FormattedProse content={msg.content} />
            )}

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
      {sending && <ParticleLoading text="Loading..." />}
    </div>
  );
};
