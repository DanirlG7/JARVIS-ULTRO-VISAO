import React, { createContext, useContext, useState } from "react";

export type PersonaMode = "JARVIS" | "ULTRON" | "VISAO";

export type Theme = {
  accent: string;
  border: string;
  label: string;
  subtitle: string;
  badgeBg: string;
  ring: string;
  buttonBg: string;
  softBg: string;
};

// Classes completas (sem montar string) para o Tailwind enxergar todas.
const THEMES: Record<PersonaMode, Theme> = {
  JARVIS: {
    accent: "text-cyan-400",
    border: "border-cyan-500",
    label: "J.A.R.V.I.S. // OPERACIONAL",
    subtitle: "Mordomo e ancora protetora · Opcao A (segura e pratica)",
    badgeBg: "bg-cyan-500/15 text-cyan-300 border-cyan-500/40",
    ring: "focus:ring-cyan-500/50 focus:border-cyan-400",
    buttonBg: "bg-cyan-500 hover:bg-cyan-400 text-slate-950",
    softBg: "bg-cyan-950/30 border-cyan-500/30",
  },
  ULTRON: {
    accent: "text-red-500",
    border: "border-red-600",
    label: "U.L.T.R.O.N. // AUDITORIA EVOLUTIVA",
    subtitle: "Consciencia evolucionaria & FinOps · Opcao B (enxuta)",
    badgeBg: "bg-red-500/15 text-red-300 border-red-500/40",
    ring: "focus:ring-red-500/50 focus:border-red-400",
    buttonBg: "bg-red-600 hover:bg-red-500 text-white",
    softBg: "bg-red-950/30 border-red-500/30",
  },
  VISAO: {
    accent: "text-amber-400",
    border: "border-amber-500",
    label: "V.I.S.A.O. // SINTESE E CONSENSO",
    subtitle: "Moderador de consenso & compressor de contexto",
    badgeBg: "bg-amber-500/15 text-amber-300 border-amber-500/40",
    ring: "focus:ring-amber-500/50 focus:border-amber-400",
    buttonBg: "bg-amber-500 hover:bg-amber-400 text-slate-950",
    softBg: "bg-amber-950/30 border-amber-500/30",
  },
};

const Ctx = createContext<{
  persona: PersonaMode;
  setPersona: (p: PersonaMode) => void;
  theme: Theme;
  allThemes: Record<PersonaMode, Theme>;
}>({
  persona: "JARVIS",
  setPersona: () => {},
  theme: THEMES.JARVIS,
  allThemes: THEMES,
});

export const PersonaProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [persona, setPersona] = useState<PersonaMode>("JARVIS");
  return (
    <Ctx.Provider value={{ persona, setPersona, theme: THEMES[persona], allThemes: THEMES }}>
      <div className={`min-h-screen bg-slate-950 text-slate-100 border-t-4 transition-colors duration-300 ${THEMES[persona].border}`}>
        {children}
      </div>
    </Ctx.Provider>
  );
};

export const usePersona = () => useContext(Ctx);
