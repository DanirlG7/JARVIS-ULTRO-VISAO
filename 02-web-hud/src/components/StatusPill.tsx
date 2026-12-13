import React from "react";

export type StatusTone = "neutral" | "cyan" | "emerald" | "amber" | "red";

const TONE_CLASSES: Record<StatusTone, string> = {
  neutral: "border-[var(--border)] bg-[var(--content)] text-[var(--muted-foreground)]",
  cyan: "border-[var(--primary)]/45 bg-[var(--primary)]/12 text-[var(--primary)]",
  emerald: "border-[var(--success)]/45 bg-[var(--success)]/12 text-[var(--success)]",
  amber: "border-[var(--warning)]/45 bg-[var(--warning)]/12 text-[var(--warning)]",
  red: "border-[var(--error)]/45 bg-[var(--error)]/12 text-[var(--error)]",
};

const DOT_CLASSES: Record<StatusTone, string> = {
  neutral: "text-[var(--muted-foreground)] bg-[var(--muted-foreground)]",
  cyan: "text-[var(--primary)] bg-[var(--primary)]",
  emerald: "text-[var(--success)] bg-[var(--success)]",
  amber: "text-[var(--warning)] bg-[var(--warning)]",
  red: "text-[var(--error)] bg-[var(--error)]",
};

interface StatusPillProps {
  label: string;
  tone?: StatusTone;
  pulse?: boolean;
  icon?: React.ReactNode;
}

export const StatusPill: React.FC<StatusPillProps> = ({
  label,
  tone = "neutral",
  pulse = false,
  icon,
}) => {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-[11px] font-semibold ${TONE_CLASSES[tone]}`}
    >
      {icon ? (
        icon
      ) : (
        <span
          className={`h-2 w-2 rounded-full ${DOT_CLASSES[tone]} ${pulse ? "pulse-dot" : ""}`}
        />
      )}
      <span>{label}</span>
    </span>
  );
};
