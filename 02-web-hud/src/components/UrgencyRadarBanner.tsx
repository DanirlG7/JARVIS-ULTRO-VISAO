import React, { useState } from "react";
import { AlertTriangle, ChevronDown, ChevronUp, Flame, Radio } from "lucide-react";
import type { RadarSnapshot } from "../api/client";
import type { HudTab } from "./HudLayout";

interface UrgencyRadarBannerProps {
  radar: RadarSnapshot | null;
  onNavigateTab: (tab: HudTab) => void;
}

function mapRouteToTab(route: string): HudTab {
  switch (route) {
    case "/inbox":
      return "briefings";
    case "/quotas":
      return "quotas";
    case "/profile":
      return "jarvis";
    default:
      return "chat";
  }
}

export const UrgencyRadarBanner: React.FC<UrgencyRadarBannerProps> = ({
  radar,
  onNavigateTab,
}) => {
  const [expanded, setExpanded] = useState(false);

  if (!radar || radar.alerts.length === 0) {
    return null;
  }

  const topAlert = radar.alerts[0];
  const hasCritical = radar.criticalCount > 0;

  return (
    <div
      role="region"
      aria-label="Radar Automatico de Urgencia"
      className={`rounded-2xl border bg-[var(--card)] px-4 py-2.5 text-xs shadow-sm ${
        hasCritical
          ? "border-[var(--error)]/45 border-l-4 border-l-[var(--error)]"
          : "border-[var(--warning)]/45 border-l-4 border-l-[var(--warning)]"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 font-hud text-[11px] font-bold uppercase tracking-wider text-[var(--foreground)]">
            {hasCritical ? (
              <Flame className="h-3.5 w-3.5 text-[var(--error)]" />
            ) : (
              <Radio className="h-3.5 w-3.5 text-[var(--warning)]" />
            )}
            Radar de Urgencia
          </span>

          {radar.criticalCount > 0 && (
            <span className="rounded-md border border-[var(--error)]/40 bg-[var(--error)]/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--error)]">
              {radar.criticalCount} CRITICO
            </span>
          )}
          {radar.highCount > 0 && (
            <span className="rounded-md border border-[var(--warning)]/40 bg-[var(--warning)]/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--warning)]">
              {radar.highCount} ALTO
            </span>
          )}
          {radar.warningCount > 0 && (
            <span className="rounded-md border border-[var(--border)] bg-[var(--content)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--muted-foreground)]">
              {radar.warningCount} AVISO
            </span>
          )}

          <button
            type="button"
            onClick={() => onNavigateTab(mapRouteToTab(topAlert.targetRoute))}
            className="text-left font-medium text-[var(--foreground)] underline decoration-[var(--muted-foreground)] decoration-dotted underline-offset-2 hover:text-[var(--primary)]"
          >
            {topAlert.title}
          </button>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--content)] px-2.5 py-1 font-hud text-[11px] font-semibold text-[var(--muted-foreground)] hover:border-[var(--primary)] hover:text-[var(--foreground)]"
        >
          <span>{expanded ? "Ocultar" : `Ver ${radar.alerts.length}`}</span>
          {expanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
        </button>
      </div>

      {expanded && (
        <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {radar.alerts.map((alert) => (
            <button
              key={alert.id}
              type="button"
              onClick={() => onNavigateTab(mapRouteToTab(alert.targetRoute))}
              className="flow-card flex flex-col items-start rounded-xl border border-[var(--card-border)] bg-[var(--content)] p-3 text-left"
            >
              <div className="flex w-full items-center justify-between gap-2 font-mono text-[10px]">
                <span
                  className={
                    alert.severity === "CRITICAL"
                      ? "font-bold text-[var(--error)]"
                      : alert.severity === "HIGH"
                      ? "font-semibold text-[var(--warning)]"
                      : "text-[var(--muted-foreground)]"
                  }
                >
                  [{alert.severity}] {alert.category}
                </span>
                <AlertTriangle className="h-3 w-3 text-[var(--muted-foreground)]" />
              </div>
              <p className="mt-1 font-medium text-[var(--foreground)]">{alert.title}</p>
              {alert.summary && (
                <p className="mt-0.5 line-clamp-2 text-[11px] text-[var(--muted-foreground)]">
                  {alert.summary}
                </p>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
