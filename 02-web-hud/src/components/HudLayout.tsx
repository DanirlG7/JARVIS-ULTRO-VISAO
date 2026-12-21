import React from "react";
import {
  Activity,
  BookOpen,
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
import { HoloCube } from "./HoloCube";
import { StatusPill } from "./StatusPill";
import { UrgencyRadarBanner } from "./UrgencyRadarBanner";

export type HudTab = "chat" | "debate" | "quotas" | "briefings" | "obsidian" | "jarvis";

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
  { id: "chat", label: "Chat Personas", shortLabel: "Chat", icon: <MessageSquare className="h-3.5 w-3.5" /> },
  { id: "debate", label: "Arena Debate", shortLabel: "Arena", icon: <Swords className="h-3.5 w-3.5" /> },
  { id: "quotas", label: "Cotas & PC", shortLabel: "Cotas", icon: <Activity className="h-3.5 w-3.5" /> },
  { id: "briefings", label: "Briefings & Inbox", shortLabel: "Briefings", icon: <Inbox className="h-3.5 w-3.5" /> },
  { id: "obsidian", label: "Cerebro Obsidian", shortLabel: "Obsidian", icon: <BookOpen className="h-3.5 w-3.5" /> },
  { id: "jarvis", label: "Perfil J.A.R.V.I.S.", shortLabel: "Perfil", icon: <SlidersHorizontal className="h-3.5 w-3.5" /> },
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
    <div className="mx-auto flex min-h-screen max-w-6xl flex-col gap-2.5 px-4 py-3.5 pb-20 sm:px-6 md:pb-6">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] px-4 py-2.5 shadow-sm">
        <div className="flex min-w-0 items-center gap-3">
          <HoloCube />
          <div className="min-w-0">
            <div className="hud-eyebrow">
              <span className="font-display font-bold tracking-[0.12em] text-[var(--primary)]">
                CENTRAL OPERACIONAL
              </span>{" "}
              // {persona}
            </div>
            <h1 className="hud-heading truncate text-base font-bold sm:text-lg">{theme.label}</h1>
            <p className="truncate font-mono text-[11px] text-[var(--muted-foreground)]">
              {theme.subtitle} · {formatCuiabaTime(serverTimeCuiaba)} · op:{session?.username}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <StatusPill
            label={
              coreStatus === "online"
                ? "Nucleo online"
                : coreStatus === "offline"
                ? "Nucleo offline"
                : "Checando"
            }
            tone={coreStatus === "online" ? "emerald" : coreStatus === "offline" ? "red" : "amber"}
            pulse={coreStatus === "online"}
          />

          <StatusPill label={pcLabel} tone={pcTone} icon={<Cpu className="h-3 w-3" />} />

          <button
            type="button"
            onClick={logout}
            title="Sair do HUD"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--content)] px-2.5 py-1 font-mono text-[11px] text-[var(--muted-foreground)] transition hover:border-[var(--primary)] hover:text-[var(--foreground)]"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Sair</span>
          </button>
        </div>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)]/90 px-2.5 py-1.5">
        <nav
          className="hidden flex-wrap items-center gap-1 md:flex"
          aria-label="Navegacao principal"
        >
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11.5px] transition ${
                  active
                    ? "border-[var(--primary)] bg-[var(--primary)]/15 font-semibold text-[var(--primary)]"
                    : "border-transparent font-medium text-[var(--muted-foreground)] hover:bg-[var(--content)] hover:text-[var(--foreground)]"
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {tab.id === "briefings" && pendingCount > 0 && (
                  <span className="rounded bg-[var(--warning)]/15 px-1.5 font-mono text-[10px] text-[var(--warning)]">
                    {pendingCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex w-full items-center justify-between gap-2 md:w-auto md:justify-end">
          <span className="font-hud text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)] md:hidden">
            Persona Ativa
          </span>
          <div className="flex items-center gap-1 md:border-l md:border-[var(--border)] md:pl-2">
            {PERSONAS.map((mode) => {
              const active = persona === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setPersona(mode)}
                  className={`font-hud rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                    active
                      ? "border-[var(--primary)] bg-[var(--primary)]/15 text-[var(--primary)]"
                      : "border-transparent bg-[var(--content)]/70 text-[var(--muted-foreground)] hover:border-[var(--border)] hover:text-[var(--foreground)]"
                  }`}
                >
                  {mode}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <UrgencyRadarBanner radar={radar} onNavigateTab={onSelectTab} />

      {coreStatus === "offline" && (
        <div
          role="status"
          className="rounded-2xl border border-[var(--error)]/45 border-l-4 border-l-[var(--error)] bg-[var(--card)] px-4 py-2.5 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[var(--foreground)]">
              <WifiOff className="h-4 w-4 text-[var(--error)]" />
              <span>
                <strong>Nucleo offline:</strong> nao foi possivel alcancar o `01-cloud-core` (`127.0.0.1:8080`).
              </span>
            </div>
            <button
              type="button"
              onClick={() => void refreshHealth()}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--error)]/45 bg-[var(--error)]/12 px-2.5 py-1 font-mono text-[11px] text-[var(--error)] hover:bg-[var(--error)]/20"
            >
              <RefreshCw className="h-3 w-3" />
              Tentar reconectar
            </button>
          </div>
        </div>
      )}

      <main key={activeTab} className="tab-panel-anim min-w-0 flex-1 space-y-4">
        {children}
      </main>

      <nav
        className="fixed bottom-0 left-0 right-0 z-30 grid grid-cols-6 border-t border-[var(--border)] bg-[var(--card)]/95 backdrop-blur md:hidden"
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
                active ? "text-[var(--primary)]" : "text-[var(--muted-foreground)]"
              }`}
            >
              {tab.icon}
              <span>{tab.shortLabel}</span>
              {tab.id === "briefings" && pendingCount > 0 && (
                <span className="absolute right-3 top-1.5 rounded-full bg-[var(--warning)] px-1.5 text-[10px] font-bold text-zinc-950">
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
