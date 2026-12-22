import React from "react";
import {
  AlertTriangle,
  Cpu,
  History,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  X,
} from "lucide-react";
import type { ConversationSummary, QuotasResponse } from "@/api/client";
import { type PersonaMode, usePersona } from "@/context/PersonaThemeContext";

interface SidebarPanelProps {
  open: boolean;
  onClose: () => void;
  conversations: ConversationSummary[];
  activeConversationId: number | null;
  loadingConversations: boolean;
  onNewConversation: () => void;
  onSelectConversation: (conv: ConversationSummary) => void;
  quotas: QuotasResponse | null;
  loadingQuotas: boolean;
  onRefreshQuotas: () => void;
  username: string;
  onLogout: () => void;
}

export const SidebarPanel: React.FC<SidebarPanelProps> = ({
  open,
  onClose,
  conversations,
  activeConversationId,
  loadingConversations,
  onNewConversation,
  onSelectConversation,
  quotas,
  loadingQuotas,
  onRefreshQuotas,
  username,
  onLogout,
}) => {
  const { allThemes } = usePersona();
  const primaryNode = quotas?.nodes?.[0];
  const localOnline = quotas?.localOnline ?? false;
  const visibleProviders = (quotas?.providers ?? []).filter((p) => p.status !== "DISABLED");
  const burnAlerts = visibleProviders.filter((p) => p.burnRateAlert);

  if (!open) {
    return null;
  }

  return (
    <>
      {/* Backdrop em telas menores */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 z-30 bg-black/70 backdrop-blur-sm lg:hidden"
      />

      <aside
        aria-label="Barra lateral de conversas e status"
        className="fixed inset-y-0 left-0 z-40 flex w-72 shrink-0 flex-col border-r border-white/10 bg-[#06060b]/95 backdrop-blur-xl lg:static lg:z-20"
      >
        <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-3.5">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-neutral-400" />
            <span className="text-sm font-medium text-neutral-100">Conversas</span>
            <span className="rounded-full bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-neutral-400">
              {conversations.length}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onNewConversation}
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs font-medium text-neutral-100 transition hover:bg-white/10"
            >
              <Plus className="h-3.5 w-3.5" />
              Nova
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar barra lateral"
              className="rounded-lg p-1 text-neutral-400 transition hover:bg-white/5 hover:text-white lg:hidden"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-2.5 py-3">
          {loadingConversations ? (
            <p className="py-8 text-center font-mono text-xs text-neutral-500">
              Carregando histórico...
            </p>
          ) : conversations.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/10 bg-white/[0.02] p-4 text-center">
              <p className="text-xs text-neutral-400">Nenhuma conversa salva ainda.</p>
              <p className="mt-1 text-[11px] text-neutral-500">
                Envie uma mensagem para iniciar a primeira sessão.
              </p>
            </div>
          ) : (
            <ul className="space-y-1">
              {conversations.map((conv) => {
                const isSelected = conv.id === activeConversationId;
                const personaInfo = allThemes[conv.persona as PersonaMode] || allThemes.JARVIS;
                return (
                  <li key={conv.id}>
                    <button
                      type="button"
                      onClick={() => onSelectConversation(conv)}
                      className={`w-full rounded-xl border px-3 py-2 text-left transition ${
                        isSelected
                          ? "border-white/20 bg-white/10 text-white"
                          : "border-transparent bg-transparent text-neutral-300 hover:border-white/10 hover:bg-white/[0.04]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-neutral-400">
                          <span className={`h-1.5 w-1.5 rounded-full ${personaInfo.dotColor}`} />
                          {personaInfo.shortName} · #{conv.id}
                        </span>
                        {conv.containsSensitive && (
                          <Lock
                            aria-label="Conversa local sensível"
                            className="h-3 w-3 text-emerald-400"
                          />
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-xs font-medium text-neutral-100">
                        {conv.title || "Conversa sem título"}
                      </p>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Status do PC e Cotas FinOps */}
        <div className="border-t border-white/10 p-3.5 space-y-3 bg-black/40">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-medium text-neutral-200">
              <Cpu className="h-3.5 w-3.5 text-neutral-400" />
              <span>PC &amp; Cotas</span>
            </div>
            <button
              type="button"
              onClick={onRefreshQuotas}
              disabled={loadingQuotas}
              aria-label="Atualizar status e cotas"
              className="rounded-md p-1 text-neutral-400 transition hover:bg-white/5 hover:text-white disabled:opacity-40"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingQuotas ? "animate-spin" : ""}`} />
            </button>
          </div>

          <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-neutral-400">{primaryNode?.nodeName || "pc-local"}</span>
              <span
                className={`inline-flex items-center gap-1.5 font-mono text-[11px] font-medium ${
                  localOnline ? "text-emerald-400" : "text-neutral-400"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    localOnline ? "bg-emerald-400" : "bg-neutral-500"
                  }`}
                />
                {localOnline ? primaryNode?.state || "ONLINE" : "OFFLINE"}
              </span>
            </div>
            {quotas?.ledger24h && (
              <p className="mt-1 font-mono text-[10px] text-neutral-500">
                24h: {quotas.ledger24h.totalCalls} chamadas ·{" "}
                {quotas.ledger24h.totalTokensIn + quotas.ledger24h.totalTokensOut} tok
                {quotas.ledger24h.total429 > 0 ? ` · ${quotas.ledger24h.total429}x 429` : ""}
              </p>
            )}
          </div>

          {burnAlerts.length > 0 && (
            <div className="flex items-start gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-2.5 py-2 text-[11px] text-amber-200">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
              <span>Alerta de consumo (&ge;80%): {burnAlerts.map((b) => b.providerName).join(", ")}</span>
            </div>
          )}

          {visibleProviders.length > 0 && (
            <div className="space-y-1.5 max-h-36 overflow-y-auto pr-0.5">
              {visibleProviders.slice(0, 5).map((p) => {
                const pct = Math.min(100, Math.round((p.utilizationRatio || 0) * 100));
                const isCooling = p.status === "COOLDOWN";
                return (
                  <div key={p.providerName} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                      <span className="truncate text-neutral-300" title={p.providerName}>
                        {p.providerName}
                      </span>
                      <span
                        className={
                          isCooling
                            ? "text-red-400"
                            : p.burnRateAlert
                            ? "text-amber-300"
                            : "text-neutral-500"
                        }
                      >
                        {isCooling
                          ? "COOLDOWN"
                          : p.dailyRequestLimit
                          ? `${p.requestsUsedToday}/${p.dailyRequestLimit}`
                          : `${p.requestsUsedToday} req`}
                      </span>
                    </div>
                    <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className={`h-full rounded-full transition-all ${
                          isCooling
                            ? "bg-red-500"
                            : p.burnRateAlert
                            ? "bg-amber-400"
                            : "bg-indigo-400/80"
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex items-center justify-between border-t border-white/10 pt-2.5 text-xs">
            <span className="truncate font-mono text-[11px] text-neutral-400">{username}</span>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-neutral-400 transition hover:bg-white/5 hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sair
            </button>
          </div>
        </div>
      </aside>
    </>
  );
};
