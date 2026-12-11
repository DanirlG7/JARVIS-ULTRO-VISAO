import React from "react";
import {
  Activity,
  Cpu,
  Inbox,
  LogOut,
  MessageSquare,
  RefreshCw,
  SlidersHorizontal,
  Swords,
  WifiOff,
} from "lucide-react";
import type { NodeStatus, RadarSnapshot } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { type PersonaMode, usePersona } from "../context/PersonaThemeContext";
import { StatusPill } from "./StatusPill";
import { UrgencyRadarBanner } from "./UrgencyRadarBanner";

export type HudTab = "chat" | "debate" | "quotas" | "briefings" | "jarvis";

interface HudLayoutProps {
  activeTab: HudTab;
  onSelectTab: (tab: HudTab) => void;
  localOnline: boolean | null;
  nodes: NodeStatus[];
  serverTimeCuiaba: string | null;
  pendingCount: number;
  radar?: RadarSnapshot | null;
  children: React.ReactNode;
}

const TABS: Array<{ id: HudTab; label: string; shortLabel: string; icon: React.ReactNode }> = [
  { id: "chat", label: "Chat Personas", shortLabel: "Chat", icon: <MessageSquare className="h-4 w-4" /> },
  { id: "debate", label: "Arena Debate", shortLabel: "Arena", icon: <Swords className="h-4 w-4" /> },
  { id: "quotas", label: "Cotas & PC", shortLabel: "Cotas", icon: <Activity className="h-4 w-4" /> },
  { id: "briefings", label: "Briefings & Inbox", shortLabel: "Briefings", icon: <Inbox className="h-4 w-4" /> },
  { id: "jarvis", label: "Perfil J.A.R.V.I.S.", shortLabel: "Perfil", icon: <SlidersHorizontal className="h-4 w-4" /> },
];

const PERSONAS: PersonaMode[] = ["JARVIS", "ULTRON", "VISAO"];

function formatCuiabaTime(iso: string | null): string {
  if (!iso) return "--:-- Cuiaba";
  const match = iso.match(/T(\d{2}:\d{2})/);
  return match ? `${match[1]} Cuiaba` : iso;
}

export const HudLayout: React.FC<HudLayoutProps> = ({
  activeTab,
  onSelectTab,
  localOnline,
  nodes,
  serverTimeCuiaba,
  pendingCount,
  radar = null,
  children,
}) => {
  const { session, coreStatus, logout, refreshHealth } = useAuth();
  const { persona, setPersona, theme } = usePersona();

  const primaryNode = nodes.find((n) => n.online) || nodes[0] || null;
  const pcLabel =
    localOnline === null
      ? "PC: --"
      : localOnline
      ? `PC: ${primaryNode?.state || "ONLINE"}`
      : primaryNode?.online
      ? `PC: ${primaryNode.state}`
      : "PC: OFFLINE";

  const pcTone =
    localOnline === null
      ? "neutral"
      : localOnline
      ? "emerald"
      : primaryNode?.state === "GAMING" || primaryNode?.state === "ECO"
      ? "amber"
      : "red";

  return (
    <div className="hud-grid-bg flex min-h-screen flex-col pb-16 md:pb-0">
      <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-slate-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div>
              <div className={`font-mono text-sm font-bold tracking-wider ${theme.accent}`}>
                {theme.label}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                <span className="font-mono">{formatCuiabaTime(serverTimeCuiaba)}</span>
                <span>·</span>
                <span className="font-mono">op:{session?.username}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center rounded-xl border border-slate-800 bg-slate-900/90 p-0.5">
              {PERSONAS.map((mode) => {
                const active = persona === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setPersona(mode)}
                    className={`rounded-lg px-2.5 py-1 font-mono text-xs font-semibold transition ${
                      active ? theme.buttonBg : "text-slate-400 hover:text-slate-100"
                    }`}
                  >
                    {mode}
                  </button>
                );
              })}
            </div>

            <StatusPill
              label={
                coreStatus === "online"
                  ? "Nucleo online"
                  : coreStatus === "offline"
                  ? "Nucleo offline"
                  : "Checando"
              }
              tone={coreStatus === "online" ? "emerald" : coreStatus === "offline" ? "red" : "amber"}
            />

            <StatusPill
              label={pcLabel}
              tone={pcTone}
              icon={<Cpu className="h-3 w-3" />}
            />

            <button
              type="button"
              onClick={logout}
              title="Sair do HUD"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1 font-mono text-xs text-slate-300 transition hover:border-slate-700 hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sair</span>
            </button>
          </div>
        </div>

        <nav className="mx-auto hidden max-w-7xl items-center gap-1 px-4 pb-2 md:flex" aria-label="Navegacao principal">
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? theme.badgeBg
                    : "border-transparent text-slate-400 hover:bg-slate-900 hover:text-slate-200"
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {tab.id === "briefings" && pendingCount > 0 && (
                  <span className="rounded-full bg-amber-500/20 px-1.5 py-0.5 font-mono text-[10px] text-amber-300">
                    {pendingCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </header>

      <UrgencyRadarBanner radar={radar} onNavigateTab={onSelectTab} />

      {coreStatus === "offline" && (
        <div
          role="status"
          className="border-b border-red-500/30 bg-red-950/50 px-4 py-2 text-xs text-red-200"
        >
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <WifiOff className="h-4 w-4 text-red-400" />
              <span>
                <strong>Nucleo offline:</strong> nao foi possivel alcancar o `01-cloud-core` (`127.0.0.1:8080`).
              </span>
            </div>
            <button
              type="button"
              onClick={() => void refreshHealth()}
              className="inline-flex items-center gap-1 rounded-md border border-red-400/40 bg-red-900/40 px-2.5 py-1 font-mono text-[11px] hover:bg-red-800/50"
            >
              <RefreshCw className="h-3 w-3" />
              Tentar reconectar
            </button>
          </div>
        </div>
      )}

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5">{children}</main>

      <nav
        className="fixed bottom-0 left-0 right-0 z-30 grid grid-cols-5 border-t border-slate-800 bg-slate-950/95 backdrop-blur md:hidden"
        aria-label="Navegacao mobile"
      >
        {TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              className={`relative flex flex-col items-center justify-center gap-1 py-2 text-[11px] font-medium ${
                active ? theme.accent : "text-slate-400"
              }`}
            >
              {tab.icon}
              <span>{tab.shortLabel}</span>
              {tab.id === "briefings" && pendingCount > 0 && (
                <span className="absolute right-3 top-1.5 rounded-full bg-amber-500 px-1.5 text-[10px] font-bold text-slate-950">
                  {pendingCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
};
