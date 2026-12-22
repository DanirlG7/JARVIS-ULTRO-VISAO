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

export const GyroReactor: React.FC = () => {
  return (
    <div
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--content)]"
      aria-hidden="true"
    >
      <div className="gyro-3d">
        <div className="gyro-ring ring-x" />
        <div className="gyro-ring ring-y" />
        <div className="gyro-ring ring-z" />
        <div className="holo-cube sm-gyro">
          <div className="holo-face hf" />
          <div className="holo-face hb" />
          <div className="holo-face hr" />
          <div className="holo-face hl" />
          <div className="holo-face ht" />
          <div className="holo-face hbt" />
        </div>
      </div>
    </div>
  );
};
