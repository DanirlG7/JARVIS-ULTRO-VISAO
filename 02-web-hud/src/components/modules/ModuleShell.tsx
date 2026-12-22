import React from "react";
import { RefreshCw, ShieldAlert, X } from "lucide-react";
import { HoloCube } from "@/components/cockpit/HoloCube";
import { ParticleTitle } from "@/components/ui/ParticleTitle";
import { usePersona } from "@/context/PersonaThemeContext";

interface ModuleShellProps {
  title: string;
  subtitle: string;
  eyebrow?: string;
  customBadgeIcon?: React.ReactNode;
  badge?: React.ReactNode;
  loading?: boolean;
  error?: string | null;
  notice?: string | null;
  onRefresh?: () => void;
  onClose: () => void;
  headerExtra?: React.ReactNode;
  gridBackdrop?: boolean;
  children: React.ReactNode;
}

export const ModuleShell: React.FC<ModuleShellProps> = ({
  title,
  subtitle,
  eyebrow,
  customBadgeIcon,
  badge,
  loading = false,
  error,
  notice,
  onRefresh,
  onClose,
  headerExtra,
  gridBackdrop = false,
  children,
}) => {
  const { theme } = usePersona();

  return (
    <section
      aria-label={title}
      className={`flex max-h-full w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--background)]/92 shadow-2xl backdrop-blur-xl ${
        gridBackdrop ? "hud-grid-bg" : ""
      }`}
    >
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--card)]/90 px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-3">
          {customBadgeIcon ?? <HoloCube />}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="hud-eyebrow">{eyebrow || `${theme.shortName} // COCKPIT`}</span>
              {badge}
            </div>
            <ParticleTitle
              as="h2"
              compact
              text={title}
              className="hud-heading text-sm font-bold sm:text-base"
            />
            <p className="truncate font-mono text-[11px] text-[var(--muted-foreground)]">{subtitle}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {headerExtra}
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              aria-label={`Atualizar ${title}`}
              title="Atualizar dados"
              className="font-hud inline-flex h-8 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--content)] px-3 text-xs font-semibold text-[var(--foreground)] transition hover:border-[var(--primary)] disabled:opacity-50"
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
            className="font-hud inline-flex h-8 items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--content)] px-3 text-xs font-semibold text-[var(--muted-foreground)] transition hover:border-[var(--error)]/60 hover:text-[var(--foreground)]"
          >
            <X className="h-3.5 w-3.5" />
            <span>Fechar</span>
          </button>
        </div>
      </header>

      <div className="tab-panel-anim flex-1 min-h-0 space-y-4 overflow-y-auto p-4 text-xs text-[var(--foreground)]">
        {notice && (
          <div
            role="status"
            className="rounded-xl border border-[var(--success)]/45 bg-[var(--card)] px-3.5 py-2.5 font-mono text-xs text-[var(--success)]"
          >
            {notice}
          </div>
        )}
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-[var(--error)]/45 bg-[var(--card)] px-3.5 py-2.5 text-xs text-[var(--error)]"
          >
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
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
