import React from "react";

export const HoloCube: React.FC = () => {
  return (
    <div
      className="holo-stage flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--primary)] bg-[var(--primary)]/15 text-[var(--primary)]"
      aria-hidden="true"
    >
      <div className="holo-cube">
        <div className="holo-face holo-front" />
        <div className="holo-face holo-back" />
        <div className="holo-face holo-right" />
        <div className="holo-face holo-left" />
        <div className="holo-face holo-top" />
        <div className="holo-face holo-bottom" />
      </div>
    </div>
  );
};
