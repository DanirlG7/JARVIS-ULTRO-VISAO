import React from "react";
import type { PersonaMode } from "@/context/PersonaThemeContext";

interface PersonaOrbProps {
  persona: PersonaMode;
  active?: boolean;
  seed?: number;
  size?: "xs" | "sm";
}

export const PersonaOrb: React.FC<PersonaOrbProps> = ({
  persona,
  active = false,
  seed = 0,
  size = "xs",
}) => {
  const phaseA = -((Math.abs(seed) * 1.37) % 5.4);
  const phaseB = -((Math.abs(seed) * 0.91) % 3.8);
  const dim = size === "sm" ? 13 : 11;

  return (
    <span
      aria-hidden="true"
      data-orb-persona={persona}
      data-orb-active={active ? "true" : "false"}
      style={
        {
          width: `${dim}px`,
          height: `${dim}px`,
          "--orb-delay-a": `${phaseA.toFixed(2)}s`,
          "--orb-delay-b": `${phaseB.toFixed(2)}s`,
        } as React.CSSProperties
      }
      className={`persona-orb persona-orb--${persona.toLowerCase()} ${
        active ? "persona-orb--active" : ""
      }`}
    >
      <span className="persona-orb-ring persona-orb-ring--a" />
      <span className="persona-orb-ring persona-orb-ring--b" />
      <span className="persona-orb-core" />
    </span>
  );
};
