import React, { createContext, useContext, useState } from "react";

export type PersonaMode = "JARVIS" | "ULTRON" | "VISAO";

type Theme = {
  accent: string;
  border: string;
  label: string;
  badge: string;
  button: string;
  ring: string;
};

// Classes completas (sem montar string) para o Tailwind enxergar todas.
const THEMES: Record<PersonaMode, Theme> = {
  JARVIS: {
    accent: "text-cyan-400",
    border: "border-cyan-500",
    label: "J.A.R.V.I.S. // OPERACIONAL",
    badge: "bg-cyan-500/15 text-cyan-300 border-cyan-500/40",
    button: "bg-cyan-500 hover:bg-cyan-400 text-slate-950",
    ring: "focus:ring-cyan-500",
  },
  ULTRON: {
    accent: "text-red-500",
    border: "border-red-600",
    label: "U.L.T.R.O.N. // AUDITORIA EVOLUTIVA",
    badge: "bg-red-500/15 text-red-300 border-red-500/40",
    button: "bg-red-600 hover:bg-red-500 text-white",
    ring: "focus:ring-red-500",
  },
  VISAO: {
    accent: "text-amber-400",
    border: "border-amber-500",
    label: "V.I.S.A.O. // SINTESE E CONSENSO",
    badge: "bg-amber-500/15 text-amber-300 border-amber-500/40",
    button: "bg-amber-500 hover:bg-amber-400 text-slate-950",
    ring: "focus:ring-amber-500",
  },
};

const Ctx = createContext<{
  persona: PersonaMode;
  setPersona: (p: PersonaMode) => void;
  theme: Theme;
}>({
  persona: "JARVIS",
  setPersona: () => {},
  theme: THEMES.JARVIS,
});

export const PersonaProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [persona, setPersona] = useState<PersonaMode>("JARVIS");
  return (
    <Ctx.Provider value={{ persona, setPersona, theme: THEMES[persona] }}>
      <div className={`min-h-screen bg-slate-950 text-slate-100 border-t-4 ${THEMES[persona].border}`}>
        {children}
      </div>
    </Ctx.Provider>
  );
};

export const usePersona = () => useContext(Ctx);
