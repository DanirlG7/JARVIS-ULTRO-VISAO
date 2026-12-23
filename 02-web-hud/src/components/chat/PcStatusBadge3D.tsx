import React, { useEffect, useId, useRef, useState } from "react";
import { PanelLeft, RefreshCw, Wifi, WifiOff, Zap } from "lucide-react";
import type { NodeStatus } from "@/api/client";
import type { CoreStatus } from "@/context/AuthContext";

interface PcStatusBadge3DProps {
  coreStatus: CoreStatus;
  localOnline: boolean | null;
  node?: NodeStatus;
  checkingHealth: boolean;
  onRefreshStatus: () => void;
  onReconnect: () => void;
  onOpenSidebar: () => void;
  embedded?: boolean;
}

type ConnectionMode = "online" | "paused" | "standby" | "offline";

function resolveMode(
  coreStatus: CoreStatus,
  localOnline: boolean | null,
  node?: NodeStatus
): {
  mode: ConnectionMode;
  label: string;
  badge: string;
  title: string;
  detail: string;
  rgb: string;
} {
  const rawState = (node?.state || "").toUpperCase();
  if (coreStatus === "offline") {
    return {
      mode: "offline",
      label: "NÚCLEO OFF",
      badge: "OFFLINE",
      title: "Núcleo inacessível",
      detail: "Sem resposta de 127.0.0.1:8080. Verifique o Docker/B1 ou tente reconectar.",
      rgb: "248, 113, 113",
    };
  }
  if (localOnline) {
    if (rawState === "GAMING" || rawState === "ECO") {
      return {
        mode: "paused",
        label: `PC ${rawState}`,
        badge: rawState,
        title: `PC em modo ${rawState}`,
        detail: "Núcleo online. Worker local pausado para economizar GPU/RAM (modo Local retorna 503).",
        rgb: "251, 191, 36",
      };
    }
    return {
      mode: "online",
      label: `PC ${rawState || "ONLINE"}`,
      badge: "ONLINE",
      title: "PC local conectado",
      detail: "Núcleo e worker/Ollama local respondendo normalmente (Local e RAG disponíveis).",
      rgb: "52, 211, 153",
    };
  }
  return {
    mode: "standby",
    label: "PC OFFLINE",
    badge: "STANDBY",
    title: "Núcleo online · PC desconectado",
    detail: "A API respondeu, mas o worker local está offline. Requisições sensíveis (Local/RAG) retornarão 503.",
    rgb: "129, 140, 248",
  };
}

function formatLastSeen(iso?: string): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

export const PcStatusBadge3D: React.FC<PcStatusBadge3DProps> = ({
  coreStatus,
  localOnline,
  node,
  checkingHealth,
  onRefreshStatus,
  onReconnect,
  onOpenSidebar,
  embedded = false,
}) => {
  const [open, setOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const info = resolveMode(coreStatus, localOnline, node);
  const lastSeenLabel = formatLastSeen(node?.lastSeen);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        btnRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function handlePointerMove(e: React.PointerEvent<HTMLButtonElement>) {
    const el = e.currentTarget;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / Math.max(rect.width, 1);
    const py = (e.clientY - rect.top) / Math.max(rect.height, 1);
    el.style.setProperty("--mx", `${(px * 100).toFixed(1)}%`);
    el.style.setProperty("--my", `${(py * 100).toFixed(1)}%`);
    el.style.setProperty("--rx", `${((0.5 - py) * 10).toFixed(2)}deg`);
    el.style.setProperty("--ry", `${((px - 0.5) * 12).toFixed(2)}deg`);
  }

  function handlePointerLeave(e: React.PointerEvent<HTMLButtonElement>) {
    setHovered(false);
    const el = e.currentTarget;
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
  }

  return (
    <div ref={rootRef} className="relative w-full">
      <button
        ref={btnRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={`Status do PC: ${info.title}`}
        data-node-mode={info.mode}
        data-testid="pc-status-badge"
        onClick={() => setOpen((v) => !v)}
        onPointerEnter={() => setHovered(true)}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        style={{ "--node-rgb": info.rgb } as React.CSSProperties}
        className={`node-status-3d node-status-3d--${info.mode} ${
          embedded
            ? "node-status-3d--embedded flex h-[26px] w-full items-center justify-center gap-1.5 rounded-xl border px-[9px] text-[10.5px] font-medium leading-none tracking-[0.02em] sm:justify-start sm:text-[11px]"
            : "flex h-8 w-full items-center justify-center gap-1.5 rounded-full border px-2.5 text-[10.5px] font-medium leading-none tracking-[0.03em] backdrop-blur-md sm:rounded-xl sm:text-[10.5px]"
        } group focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/40`}
      >
        <span aria-hidden="true" className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center">
          <span className="node-gyro-3d">
            <span className="node-gyro-ring node-gyro-ring--outer" />
            <span className="node-gyro-ring node-gyro-ring--inner" />
            <span className="node-gyro-core" />
            {hovered && info.mode === "offline" && (
              <span className="node-signal-slash" />
            )}
          </span>
        </span>
        <span className="relative z-10 whitespace-nowrap">{info.label}</span>
      </button>

      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label="Detalhes de conexão do PC"
          className="node-popover-enter absolute bottom-full right-0 z-30 mb-2 w-64 rounded-2xl border border-white/15 bg-[#0e0e14]/95 p-3 text-xs shadow-2xl backdrop-blur-xl"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                aria-hidden="true"
                style={{ "--node-rgb": info.rgb } as React.CSSProperties}
                className={`node-gyro-3d node-gyro-3d--lg node-status-3d--${info.mode} shrink-0`}
              >
                <span className="node-gyro-ring node-gyro-ring--outer" />
                <span className="node-gyro-ring node-gyro-ring--inner" />
                <span className="node-gyro-core" />
              </span>
              <div className="min-w-0">
                <p className="font-hud text-[11px] font-bold uppercase tracking-wider text-neutral-100">
                  {info.title}
                </p>
                <p className="mt-0.5 flex items-center gap-1 font-mono text-[10px] text-neutral-400">
                  {info.mode === "online" ? (
                    <Wifi className="h-3 w-3 text-emerald-400" />
                  ) : info.mode === "paused" ? (
                    <Zap className="h-3 w-3 text-amber-400" />
                  ) : (
                    <WifiOff
                      className={`h-3 w-3 ${
                        info.mode === "offline" ? "text-red-400" : "text-indigo-300"
                      }`}
                    />
                  )}
                  <span>{info.badge}</span>
                </p>
              </div>
            </div>
          </div>

          <p className="mt-2 text-[11px] leading-relaxed text-neutral-400">{info.detail}</p>

          {(node?.nodeName || lastSeenLabel) && (
            <div className="mt-2 flex items-center justify-between rounded-xl border border-white/[0.06] bg-white/[0.03] px-2.5 py-1.5 font-mono text-[10px] text-neutral-300">
              <span className="truncate">{node?.nodeName || "worker-local"}</span>
              {lastSeenLabel && <span className="text-neutral-400 tabular-nums">{lastSeenLabel}</span>}
            </div>
          )}

          <div className="mt-2.5 flex items-center gap-1.5">
            {info.mode === "offline" ? (
              <button
                type="button"
                disabled={checkingHealth}
                onClick={() => {
                  onReconnect();
                  setOpen(false);
                }}
                className="inline-flex h-7 flex-1 items-center justify-center gap-1.5 rounded-xl border border-red-400/35 bg-red-500/15 font-hud text-[11px] font-semibold text-red-200 transition hover:bg-red-500/25 disabled:opacity-50"
              >
                <RefreshCw className={`h-3 w-3 ${checkingHealth ? "animate-spin" : ""}`} />
                <span>{checkingHealth ? "Testando..." : "Reconectar"}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onRefreshStatus();
                  setOpen(false);
                }}
                className="inline-flex h-7 flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 font-hud text-[11px] font-semibold text-neutral-200 transition hover:border-white/30 hover:bg-white/10"
              >
                <RefreshCw className="h-3 w-3" />
                <span>Atualizar</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenSidebar();
              }}
              className="inline-flex h-7 flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 font-hud text-[11px] font-semibold text-neutral-200 transition hover:border-white/30 hover:bg-white/10"
            >
              <PanelLeft className="h-3 w-3" />
              <span>Cotas &amp; PC</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
