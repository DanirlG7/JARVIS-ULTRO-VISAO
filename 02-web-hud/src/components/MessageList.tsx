import React, { useMemo, useState } from "react";
import { AlertTriangle, Check, Copy, Download, Lock, Printer } from "lucide-react";
import type { ExecutedAction } from "@/api/client";
import { AgentExecutionCard } from "@/components/chat/AgentExecutionCard";
import { isStructuredReport, parseMarkdownBlocks } from "@/components/chat/markdownParser";
import { downloadMarkdownReport, printReportSheet } from "@/components/chat/reportExport";
import { ReportMarkdown } from "@/components/chat/ReportMarkdown";
import { CircuitLoader } from "@/components/ui/CircuitLoader";
import { ParticleLoading } from "@/components/ui/ParticleLoading";
import { type PersonaMode, type PersonaTheme, usePersona } from "@/context/PersonaThemeContext";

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

const AssistantMessageCard: React.FC<{
  msg: ChatBubble;
  msgTheme: PersonaTheme;
  isFresh: boolean;
  copiedId: string | null;
  confirmingActionKey: string | null;
  onCopy: (id: string, content: string) => void;
  onConfirmAction: MessageListProps["onConfirmAction"];
}> = ({ msg, msgTheme, isFresh, copiedId, confirmingActionKey, onCopy, onConfirmAction }) => {
  const [printBlocked, setPrintBlocked] = useState(false);
  const blocks = useMemo(() => parseMarkdownBlocks(msg.content), [msg.content]);
  const isReport = useMemo(() => isStructuredReport(blocks, msg.content), [blocks, msg.content]);
  const [r, g, b] = msgTheme.particleColors.primary;
  const isCopied = copiedId === msg.id;

  function handlePrint() {
    const ok = printReportSheet(msg.content, msgTheme, msg.provider);
    if (!ok) {
      setPrintBlocked(true);
      window.setTimeout(() => setPrintBlocked(false), 3000);
    }
  }

  return (
    <article
      className={`group/msg mr-auto w-full max-w-[95%] sm:max-w-[92%] ${
        isFresh ? "msg-materialize" : ""
      }`}
    >
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 px-1 text-xs">
        <div className="flex items-center gap-2">
          <span className={`h-2 w-2 rounded-full ${msgTheme.dotColor}`} />
          <ParticleLoading text={msgTheme.shortName} compact />
          {isReport && (
            <span className="rounded-full border border-white/[0.08] bg-white/[0.03] px-2 py-[1px] text-[10px] font-medium text-zinc-400">
              Relatório
            </span>
          )}
          {msg.sensitive && (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] text-emerald-300">
              <Lock className="h-2.5 w-2.5" />
              Local
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-zinc-500 tabular-nums">
          {msg.provider && <span className="text-zinc-400">{msg.provider}</span>}
          {typeof msg.tokensIn === "number" && typeof msg.tokensOut === "number" && (
            <span>
              {msg.provider ? "· " : ""}
              {msg.tokensIn}+{msg.tokensOut} tok
            </span>
          )}
          {typeof msg.latencyMs === "number" && (
            <span>
              {msg.provider || (typeof msg.tokensIn === "number" && typeof msg.tokensOut === "number")
                ? "· "
                : ""}
              {msg.latencyMs}ms
            </span>
          )}
        </div>
      </div>

      <div
        className={`relative overflow-hidden rounded-2xl border backdrop-blur-xl ${
          isFresh ? "msg-sheet-arrive" : ""
        } ${
          isReport
            ? "border-white/[0.09] bg-[#090a10]/[0.78] px-4 py-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.045),0_14px_34px_-18px_rgba(0,0,0,0.85)] sm:px-5 sm:py-4"
            : "border-white/[0.06] bg-[#090a10]/[0.66] px-4 py-3"
        }`}
      >
        {isFresh && (
          <span
            aria-hidden="true"
            className="msg-edge-glint pointer-events-none absolute inset-x-0 top-0 h-[1.5px]"
            style={{
              background: `linear-gradient(90deg, transparent, rgba(${r}, ${g}, ${b}, 0.9), transparent)`,
            }}
          />
        )}
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-y-3 left-0 w-[2px] rounded-full ${
            isFresh ? "msg-rail-draw" : ""
          }`}
          style={{
            background: `linear-gradient(180deg, rgba(${r}, ${g}, ${b}, 0.85), rgba(${r}, ${g}, ${b}, 0.15))`,
          }}
        />

        <ReportMarkdown blocks={blocks} theme={msgTheme} animate={isFresh} />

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

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onCopy(msg.id, msg.content)}
              className={`inline-flex h-7 items-center gap-1.5 rounded-lg border px-2 text-[11px] transition active:scale-[0.96] ${
                isCopied
                  ? "border-emerald-400/35 bg-emerald-500/[0.12] text-emerald-200"
                  : "border-transparent text-zinc-400 hover:border-white/10 hover:bg-white/[0.04] hover:text-zinc-100"
              }`}
            >
              <span className={isCopied ? "report-check-pop inline-flex" : "inline-flex"}>
                {isCopied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              </span>
              <span>{isCopied ? "Copiado" : "Copiar"}</span>
            </button>

            {isReport && (
              <>
                <button
                  type="button"
                  onClick={() => downloadMarkdownReport(msg.content, msgTheme.shortName, msg.id)}
                  className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-transparent px-2 text-[11px] text-zinc-400 transition hover:border-white/10 hover:bg-white/[0.04] hover:text-zinc-100 active:scale-[0.96]"
                >
                  <Download className="h-3 w-3" />
                  <span>Baixar .md</span>
                </button>
                <button
                  type="button"
                  onClick={handlePrint}
                  className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-transparent px-2 text-[11px] text-zinc-400 transition hover:border-white/10 hover:bg-white/[0.04] hover:text-zinc-100 active:scale-[0.96]"
                >
                  <Printer className="h-3 w-3" />
                  <span>{printBlocked ? "Libere pop-up" : "Imprimir / PDF"}</span>
                </button>
              </>
            )}
          </div>

          {msg.provider === "manual-handoff" && (
            <button
              type="button"
              onClick={() => onCopy(msg.id, msg.content)}
              className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 text-[11px] font-medium text-amber-200 transition hover:bg-amber-500/20"
            >
              <Copy className="h-3.5 w-3.5" />
              {isCopied ? "Copiado" : "Copiar dossiê"}
            </button>
          )}
        </div>
      </div>
    </article>
  );
};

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
      <div className="mx-auto flex w-full max-w-[736px] flex-1 items-center justify-center py-6">
        <CircuitLoader label="Carregando mensagens..." />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[736px] space-y-5 px-0.5 py-4">
      {messages.map((msg) => {
        const msgTheme = allThemes[msg.persona] || theme;
        const isUser = msg.role === "user";
        if (isUser) {
          return (
            <div
              key={msg.id}
              className="ml-auto w-fit min-w-[112px] max-w-[78%] rounded-[20px] border border-white/15 bg-gradient-to-b from-white/[0.11] via-white/[0.06] to-white/[0.03] px-4 py-2.5 text-zinc-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_10px_28px_-12px_rgba(0,0,0,0.65)] backdrop-blur-2xl"
            >
              <div className="mb-0.5 flex items-center gap-2 text-[11px]">
                <span className="font-medium text-zinc-300">Você</span>
                {msg.sensitive && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-[1px] text-[10px] text-emerald-300">
                    <Lock className="h-2.5 w-2.5" />
                    Local
                  </span>
                )}
              </div>
              <div className="whitespace-pre-wrap text-[14.5px] leading-relaxed text-zinc-100">
                {msg.content}
              </div>
            </div>
          );
        }

        return (
          <AssistantMessageCard
            key={msg.id}
            msg={msg}
            msgTheme={msgTheme}
            isFresh={msg.id.startsWith("local-a-")}
            copiedId={copiedId}
            confirmingActionKey={confirmingActionKey}
            onCopy={onCopy}
            onConfirmAction={onConfirmAction}
          />
        );
      })}
      {sending && <ParticleLoading text="Loading..." />}
    </div>
  );
};
