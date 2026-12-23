import React, { useEffect, useId, useState } from "react";
import { Check, ChevronRight, X } from "lucide-react";
import type { ExecutedAction } from "@/api/client";
import { usePersona } from "@/context/PersonaThemeContext";

interface AgentExecutionCardProps {
  msgId: string;
  actions: ExecutedAction[];
  confirmingActionKey: string | null;
  onConfirmAction: (
    msgId: string,
    idx: number,
    action: ExecutedAction,
    mode: "execute" | "dry_run" | "cancel"
  ) => void;
}

type StepVisualStatus = "pending" | "running" | "done" | "error";

function toStepStatus(status: string): StepVisualStatus {
  const s = status.toUpperCase();
  if (s === "OK" || s === "EXECUTED" || s === "DONE") return "done";
  if (s === "FAILED" || s === "ERROR" || s === "BLOCKED") return "error";
  if (s === "CONFIRMATION_REQUIRED" || s === "RUNNING") return "running";
  return "pending";
}

export const AgentExecutionCard: React.FC<AgentExecutionCardProps> = ({
  msgId,
  actions,
  confirmingActionKey,
  onConfirmAction,
}) => {
  const listId = useId();
  const { theme } = usePersona();
  const [pr, pg, pb] = theme.particleColors.primary;
  const [sr, sg, sb] = theme.particleColors.secondary;

  const doneCount = actions.filter((a) => toStepStatus(a.status) === "done").length;
  const hasError = actions.some((a) => toStepStatus(a.status) === "error");
  const hasPendingConfirm = actions.some((a) => a.status === "CONFIRMATION_REQUIRED");
  const finished = actions.length > 0 && doneCount === actions.length && !hasPendingConfirm;

  const [open, setOpen] = useState(true);

  const statusLabel = hasError
    ? "Interrompido"
    : finished
      ? `Concluído · ${actions.length} ${actions.length === 1 ? "etapa" : "etapas"}`
      : hasPendingConfirm
        ? `Aguardando confirmação (${doneCount}/${actions.length})`
        : `Etapa ${Math.min(doneCount + 1, actions.length)} de ${actions.length}`;

  return (
    <div className="mt-3 rounded-2xl border border-white/10 bg-[#09090d]/80 p-1">
      <div className="rounded-[14px] border border-white/10 bg-[#121217]/90">
        <button
          type="button"
          aria-controls={listId}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-wider text-neutral-400">
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: `rgb(${pr}, ${pg}, ${pb})` }}
              />
              <span>Plano de Execução</span>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 font-mono text-[11px] text-neutral-400 tabular-nums">
            <span className={hasError ? "text-rose-400" : ""}>{statusLabel}</span>
            <ChevronRight
              className={`h-3.5 w-3.5 transition-transform duration-200 ${open ? "rotate-90" : ""}`}
            />
          </div>
        </button>

        {/* Barra segmentada estilo AIPlan */}
        <div aria-hidden="true" className="flex gap-1 px-3.5 pb-2.5">
          {actions.map((action, idx) => {
            const st = toStepStatus(action.status);
            return (
              <span
                key={`${msgId}-seg-${idx}`}
                className="relative h-1 flex-1 overflow-hidden rounded-full bg-white/10"
              >
                <span
                  className="absolute inset-0 rounded-full transition-opacity duration-300"
                  style={{
                    opacity: st === "done" || st === "error" ? 1 : st === "running" ? 0.55 : 0.12,
                    background:
                      st === "error"
                        ? "#f43f5e"
                        : `linear-gradient(90deg, rgb(${pr}, ${pg}, ${pb}), rgb(${sr}, ${sg}, ${sb}))`,
                  }}
                />
              </span>
            );
          })}
        </div>

        {open && (
          <ol id={listId} className="space-y-1 border-t border-white/10 px-3 py-2.5">
            {actions.map((action, idx) => {
              const st = toStepStatus(action.status);
              const needsConfirm =
                action.status === "CONFIRMATION_REQUIRED" && Boolean(action.data?.confirmType);
              const actionKey = `${msgId}-${idx}`;
              const busy = confirmingActionKey === actionKey;
              const confirmType = String(action.data?.confirmType || "");

              return (
                <li
                  key={actionKey}
                  className="relative rounded-xl border border-white/5 bg-black/30 px-2.5 py-2 font-mono text-[11px]"
                >
                  <div className="flex items-start gap-2.5">
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                        st === "done"
                          ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40"
                          : st === "error"
                            ? "bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/40"
                            : st === "running"
                              ? "animate-pulse bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/50"
                              : "border border-dashed border-neutral-600 text-neutral-400"
                      }`}
                    >
                      {st === "done" ? (
                        <Check className="h-3 w-3" />
                      ) : st === "error" ? (
                        <X className="h-3 w-3" />
                      ) : (
                        idx + 1
                      )}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={
                            st === "done"
                              ? "font-semibold text-emerald-400"
                              : st === "error"
                                ? "font-semibold text-rose-400"
                                : needsConfirm
                                  ? "font-semibold text-amber-300"
                                  : "text-neutral-300"
                          }
                        >
                          [{action.status}]
                        </span>
                        <span className="font-semibold text-neutral-200">{action.tool}:</span>
                        <span className="text-neutral-300">{action.detail}</span>
                      </div>

                      {st === "error" && (
                        <div className="mt-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[10.5px] text-rose-200">
                          Falha em <code>{action.tool}</code>: {action.detail}
                        </div>
                      )}

                      {needsConfirm && (
                        <div className="mt-2.5 space-y-2">
                          {(confirmType === "OBSIDIAN_NOTE" || confirmType === "OBSIDIAN_DAILY") &&
                            typeof action.data?.content === "string" && (
                              <pre className="max-h-32 overflow-y-auto whitespace-pre-wrap rounded-lg border border-white/10 bg-black/60 p-2 text-[11px] text-neutral-200">
                                {action.data.content}
                              </pre>
                            )}
                          <div className="flex flex-wrap items-center gap-2">
                            {confirmType === "WORKER_TASK" && (
                              <button
                                type="button"
                                disabled={Boolean(confirmingActionKey)}
                                onClick={() => onConfirmAction(msgId, idx, action, "dry_run")}
                                className="rounded-lg border border-indigo-400/40 bg-indigo-500/15 px-2.5 py-1 text-[11px] font-medium text-indigo-200 transition hover:bg-indigo-500/25 disabled:opacity-50"
                              >
                                {busy ? "Processando..." : "Simular (dry_run)"}
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={Boolean(confirmingActionKey)}
                              onClick={() => onConfirmAction(msgId, idx, action, "execute")}
                              className="rounded-lg border border-amber-400/45 bg-amber-500/15 px-2.5 py-1 text-[11px] font-medium text-amber-200 transition hover:bg-amber-500/25 disabled:opacity-50"
                            >
                              {busy
                                ? "Confirmando..."
                                : confirmType === "WORKER_TASK"
                                  ? "Confirmar execução real"
                                  : confirmType === "OBSIDIAN_NOTE"
                                    ? "Salvar no Obsidian"
                                    : confirmType === "OBSIDIAN_DAILY"
                                      ? "Salvar na Nota Diária"
                                      : "Confirmar e executar"}
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(confirmingActionKey)}
                              onClick={() => onConfirmAction(msgId, idx, action, "cancel")}
                              className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-neutral-400 transition hover:text-white disabled:opacity-50"
                            >
                              Recusar
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </div>
  );
};

export const LiveThinkingPlan: React.FC = () => {
  const { theme } = usePersona();
  const [stepIdx, setStepIdx] = useState(0);
  const [pr, pg, pb] = theme.particleColors.primary;

  useEffect(() => {
    const t = window.setInterval(() => {
      setStepIdx((prev) => (prev < 2 ? prev + 1 : 2));
    }, 900);
    return () => window.clearInterval(t);
  }, []);

  const steps = [
    "Interpretando solicitação",
    `Consultando núcleo ${theme.shortName}`,
    "Preparando resposta",
  ];

  return (
    <div className="mx-auto w-full max-w-3xl pb-4">
      <div className="rounded-2xl border border-white/10 bg-[#121217]/85 p-3 backdrop-blur-md">
        <div className="mb-2 flex items-center justify-between font-mono text-[11px] text-neutral-400">
          <span className="flex items-center gap-2">
            <span
              className="h-2 w-2 animate-pulse rounded-full"
              style={{ backgroundColor: `rgb(${pr}, ${pg}, ${pb})` }}
            />
            <span>{theme.shortName} em execução...</span>
          </span>
          <span>Etapa {stepIdx + 1} de 3</span>
        </div>
        <div className="flex gap-1 pb-2.5">
          {steps.map((_, i) => (
            <span key={i} className="h-1 flex-1 overflow-hidden rounded-full bg-white/10">
              <span
                className="block h-full rounded-full transition-all duration-300"
                style={{
                  width: i <= stepIdx ? "100%" : "0%",
                  backgroundColor: `rgb(${pr}, ${pg}, ${pb})`,
                }}
              />
            </span>
          ))}
        </div>
        <div className="space-y-1 font-mono text-[11px]">
          {steps.map((label, i) => (
            <div
              key={label}
              className={`flex items-center gap-2 ${
                i < stepIdx
                  ? "text-emerald-400"
                  : i === stepIdx
                    ? "text-neutral-100"
                    : "text-neutral-500"
              }`}
            >
              <span>{i < stepIdx ? "✓" : i === stepIdx ? "●" : "○"}</span>
              <span>{label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
