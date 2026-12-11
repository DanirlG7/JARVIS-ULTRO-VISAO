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
      className={`border-b px-4 py-2 text-xs ${
        hasCritical
          ? "border-red-500/40 bg-red-950/55 text-red-100"
          : "border-amber-500/35 bg-amber-950/35 text-amber-100"
      }`}
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider">
            {hasCritical ? (
              <Flame className="h-3.5 w-3.5 text-red-400" />
            ) : (
              <Radio className="h-3.5 w-3.5 text-amber-400" />
            )}
            Radar de Urgencia
          </span>

          {radar.criticalCount > 0 && (
            <span className="rounded bg-red-500/25 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-red-200">
              {radar.criticalCount} CRITICO
            </span>
          )}
          {radar.highCount > 0 && (
            <span className="rounded bg-amber-500/25 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-200">
              {radar.highCount} ALTO
            </span>
          )}
          {radar.warningCount > 0 && (
            <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
              {radar.warningCount} AVISO
            </span>
          )}

          <button
            type="button"
            onClick={() => onNavigateTab(mapRouteToTab(topAlert.targetRoute))}
            className="underline decoration-dotted underline-offset-2 hover:text-white"
          >
            {topAlert.title}
          </button>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex items-center gap-1 rounded-md border border-slate-700/80 bg-slate-950/60 px-2 py-0.5 font-mono text-[10px] text-slate-200 hover:bg-slate-900"
        >
          <span>{expanded ? "Ocultar" : `Ver ${radar.alerts.length}`}</span>
          {expanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
        </button>
      </div>

      {expanded && (
        <div className="mx-auto mt-2 grid max-w-7xl grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {radar.alerts.map((alert) => (
            <button
              key={alert.id}
              type="button"
              onClick={() => onNavigateTab(mapRouteToTab(alert.targetRoute))}
              className="flex flex-col items-start rounded-xl border border-slate-700/80 bg-slate-950/80 p-2.5 text-left hover:border-slate-500"
            >
              <div className="flex w-full items-center justify-between gap-2 font-mono text-[10px]">
                <span
                  className={
                    alert.severity === "CRITICAL"
                      ? "font-bold text-red-300"
                      : alert.severity === "HIGH"
                      ? "font-semibold text-amber-300"
                      : "text-slate-300"
                  }
                >
                  [{alert.severity}] {alert.category}
                </span>
                <AlertTriangle className="h-3 w-3 opacity-70" />
              </div>
              <p className="mt-1 font-medium text-slate-100">{alert.title}</p>
              {alert.summary && (
                <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-400">{alert.summary}</p>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
