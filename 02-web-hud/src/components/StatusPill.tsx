import React from "react";

type Tone = "neutral" | "cyan" | "emerald" | "amber" | "red";

const TONE_CLASSES: Record<Tone, string> = {
  neutral: "bg-slate-800/80 text-slate-300 border-slate-700",
  cyan: "bg-cyan-500/15 text-cyan-300 border-cyan-500/40",
  emerald: "bg-emerald-500/15 text-emerald-300 border-emerald-500/40",
  amber: "bg-amber-500/15 text-amber-300 border-amber-500/40",
  red: "bg-red-500/15 text-red-300 border-red-500/40",
};

const DOT_CLASSES: Record<Tone, string> = {
  neutral: "bg-slate-400",
  cyan: "bg-cyan-400",
  emerald: "bg-emerald-400",
  amber: "bg-amber-400",
  red: "bg-red-400",
};

interface StatusPillProps {
  label: string;
  tone?: Tone;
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
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-xs font-medium ${TONE_CLASSES[tone]}`}
    >
      {icon ? (
        icon
      ) : (
        <span
          className={`h-1.5 w-1.5 rounded-full ${DOT_CLASSES[tone]} ${pulse ? "animate-pulse" : ""}`}
        />
      )}
      <span>{label}</span>
    </span>
  );
};
