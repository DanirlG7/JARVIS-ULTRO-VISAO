import type { RgbTuple } from "@/context/PersonaThemeContext";

type Rgb = [number, number, number];

export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function lerpChannel(from: number, to: number, factor: number): number {
  return from + (to - from) * factor;
}

/** Aproxima a cor atual da cor alvo (altera o próprio array). */
export function lerpRgb(current: Rgb, target: RgbTuple, factor: number): void {
  for (let i = 0; i < 3; i++) current[i] = lerpChannel(current[i], target[i], factor);
}

/** Mistura duas cores e devolve uma nova. */
export function mixRgb(from: RgbTuple, to: RgbTuple, factor: number): Rgb {
  return [
    lerpChannel(from[0], to[0], factor),
    lerpChannel(from[1], to[1], factor),
    lerpChannel(from[2], to[2], factor),
  ];
}

export function toRgba([r, g, b]: RgbTuple, alpha = 1): string {
  return `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${alpha.toFixed(3)})`;
}

export function prefersReducedMotion(): boolean {
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}
