import React from "react";

interface OfflineBannerProps {
  offline: boolean;
  checking: boolean;
  apiUrl: string;
  onRetry: () => void;
}

export const OfflineBanner: React.FC<OfflineBannerProps> = ({
  offline,
  checking,
  apiUrl,
  onRetry,
}) => {
  if (!offline) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="border-b border-amber-500/40 bg-amber-950/60 px-4 py-2.5 text-sm text-amber-200"
    >
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
        <div>
          <span className="font-semibold uppercase tracking-wider text-amber-300">
            Núcleo offline
          </span>
          <span className="ml-2 text-amber-100/90">
            Sem resposta de {apiUrl || "proxy local (/api)"}. No Plano B1 isso ocorre quando o PC está desligado ou fora da rede local.
          </span>
        </div>
        <button
          type="button"
          onClick={onRetry}
          disabled={checking}
          className="rounded-md border border-amber-400/50 bg-amber-500/20 px-3 py-1 text-xs font-medium text-amber-100 hover:bg-amber-500/30 disabled:opacity-50"
        >
          {checking ? "Verificando..." : "Tentar reconectar"}
        </button>
      </div>
    </div>
  );
};
