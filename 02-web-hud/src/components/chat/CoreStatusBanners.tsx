import React from "react";
import { Lock, RefreshCw, WifiOff } from "lucide-react";
import type { CoreStatus } from "@/context/AuthContext";

interface CoreStatusBannersProps {
  coreStatus: CoreStatus;
  authBlocked: boolean;
  checkingHealth: boolean;
  onReconnect: () => void;
}

export const CoreStatusBanners: React.FC<CoreStatusBannersProps> = ({
  coreStatus,
  authBlocked,
  checkingHealth,
  onReconnect,
}) => (
  <>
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
            onClick={onReconnect}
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
            onClick={onReconnect}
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
  </>
);
