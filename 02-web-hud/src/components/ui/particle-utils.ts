import type { RgbTuple } from "@/context/PersonaThemeContext";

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

export function lerpRgb(current: [number, number, number], target: RgbTuple, factor: number): void {
  current[0] = lerpChannel(current[0], target[0], factor);
  current[1] = lerpChannel(current[1], target[1], factor);
  current[2] = lerpChannel(current[2], target[2], factor);
}
