import React from "react";
import { usePersona, type PersonaMode } from "../context/PersonaThemeContext";

const PERSONAS: { id: PersonaMode; title: string; subtitle: string; activeClass: string }[] = [
  {
    id: "JARVIS",
    title: "J.A.R.V.I.S.",
    subtitle: "Operacional",
    activeClass: "border-cyan-400 bg-cyan-500/20 text-cyan-200",
  },
  {
    id: "ULTRON",
    title: "U.L.T.R.O.N.",
    subtitle: "Auditoria",
    activeClass: "border-red-500 bg-red-500/20 text-red-200",
  },
  {
    id: "VISAO",
    title: "V.I.S.A.O.",
    subtitle: "Sintese",
    activeClass: "border-amber-400 bg-amber-500/20 text-amber-200",
  },
];

export const PersonaSwitcher: React.FC = () => {
  const { persona, setPersona } = usePersona();

  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Selecionar persona">
      {PERSONAS.map((item) => {
        const selected = persona === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => setPersona(item.id)}
            className={`rounded-lg border px-3 py-1.5 text-left transition ${
              selected
                ? item.activeClass
                : "border-slate-800 bg-slate-900/70 text-slate-400 hover:border-slate-700 hover:text-slate-200"
            }`}
          >
            <div className="text-xs font-bold tracking-wide">{item.title}</div>
            <div className="text-[10px] opacity-80">{item.subtitle}</div>
          </button>
        );
      })}
    </div>
  );
};
