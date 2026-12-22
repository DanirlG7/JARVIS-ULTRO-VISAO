import React from "react";
import { RefreshCw, ShieldAlert, X } from "lucide-react";
import { usePersona } from "@/context/PersonaThemeContext";

interface ModuleShellProps {
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  badge?: React.ReactNode;
  loading?: boolean;
  error?: string | null;
  notice?: string | null;
  onRefresh?: () => void;
  onClose: () => void;
  headerExtra?: React.ReactNode;
  children: React.ReactNode;
}

export const ModuleShell: React.FC<ModuleShellProps> = ({
  title,
  subtitle,
  icon,
  badge,
  loading = false,
  error,
  notice,
  onRefresh,
  onClose,
  headerExtra,
  children,
}) => {
  const { theme } = usePersona();

  return (
    <section
      aria-label={title}
      className="flex max-h-full w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#07080f]/92 shadow-2xl backdrop-blur-xl"
    >
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${theme.accentPill}`}
          >
            {icon}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-sm font-semibold text-white">{title}</h2>
              {badge}
            </div>
            <p className="truncate text-[11px] text-neutral-400">{subtitle}</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {headerExtra}
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              aria-label={`Atualizar ${title}`}
              title="Atualizar dados"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 text-xs text-neutral-300 transition hover:bg-white/10 hover:text-white disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">Atualizar</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar módulo"
            title="Voltar ao centro"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 text-xs text-neutral-300 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
            <span>Fechar</span>
          </button>
        </div>
      </header>

      <div className="flex-1 min-h-0 space-y-3 overflow-y-auto px-4 py-3 text-xs text-neutral-200">
        {notice && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
            {notice}
          </div>
        )}
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs text-red-200"
          >
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <span>{error}</span>
          </div>
        )}
        {children}
      </div>
    </section>
  );
};

export function extractErrorMessage(err: unknown, fallback = "Falha ao executar operação."): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const val = bytes / Math.pow(1024, idx);
  return `${val >= 10 || idx === 0 ? val.toFixed(0) : val.toFixed(1)} ${units[idx]}`;
}

export const MetricTile: React.FC<{
  label: string;
  value: string;
  detail?: string;
  tone?: "default" | "good" | "warn" | "danger";
  progressPct?: number | null;
}> = ({ label, value, detail, tone = "default", progressPct }) => {
  const toneClass =
    tone === "danger"
      ? "border-red-500/35 bg-red-950/20"
      : tone === "warn"
      ? "border-amber-500/35 bg-amber-950/15"
      : tone === "good"
      ? "border-emerald-500/30 bg-emerald-950/15"
      : "border-white/10 bg-white/[0.03]";

  const barClass =
    tone === "danger"
      ? "bg-red-400"
      : tone === "warn"
      ? "bg-amber-400"
      : tone === "good"
      ? "bg-emerald-400"
      : "bg-sky-400";

  return (
    <div className={`rounded-xl border p-2.5 ${toneClass}`}>
      <div className="text-[11px] text-neutral-400">{label}</div>
      <div className="mt-0.5 font-mono text-sm font-semibold text-white">{value}</div>
      {detail && <div className="mt-0.5 truncate text-[11px] text-neutral-400">{detail}</div>}
      {typeof progressPct === "number" && Number.isFinite(progressPct) && (
        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
          <div
            className={`h-full rounded-full transition-all ${barClass}`}
            style={{ width: `${Math.max(0, Math.min(100, progressPct))}%` }}
          />
        </div>
      )}
    </div>
  );
};
