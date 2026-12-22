import React, { useEffect, useRef } from "react";
import { type RgbTuple, usePersona } from "@/context/PersonaThemeContext";

interface ParticleSphereProps {
  compact?: boolean;
}

interface SphereParticle {
  theta: number;
  phi: number;
  radius: number;
  speedTheta: number;
  speedPhi: number;
  swirlPhase: number;
  size: number;
  toneMix: number;
  highlightBias: number;
  offsetX: number;
  offsetY: number;
}

const PARTICLE_COUNT = 1150;

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function createParticles(): SphereParticle[] {
  const rand = seededRandom(20261221);
  const items: SphereParticle[] = [];

  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const isOuterShell = i < PARTICLE_COUNT * 0.82;
    const u = rand() * 2 - 1;
    const phi = Math.acos(u);
    const theta = rand() * Math.PI * 2;
    const radius = isOuterShell ? 0.88 + rand() * 0.16 : 0.35 + rand() * 0.53;

    items.push({
      theta,
      phi,
      radius,
      speedTheta: (rand() - 0.5) * 0.0045 + 0.0014,
      speedPhi: (rand() - 0.5) * 0.0022,
      swirlPhase: rand() * Math.PI * 2,
      size: isOuterShell ? 0.75 + rand() * 1.15 : 0.55 + rand() * 0.9,
      toneMix: rand(),
      highlightBias: rand() > 0.86 ? 0.55 + rand() * 0.45 : 0,
      offsetX: 0,
      offsetY: 0,
    });
  }

  return items;
}

function lerpChannel(from: number, to: number, factor: number): number {
  return from + (to - from) * factor;
}

function lerpRgb(current: [number, number, number], target: RgbTuple, factor: number): void {
  current[0] = lerpChannel(current[0], target[0], factor);
  current[1] = lerpChannel(current[1], target[1], factor);
  current[2] = lerpChannel(current[2], target[2], factor);
}

export const ParticleSphere: React.FC<ParticleSphereProps> = ({ compact = false }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { persona, theme } = usePersona();
  const targetColorsRef = useRef(theme.particleColors);
  const compactRef = useRef(compact);

  useEffect(() => {
    targetColorsRef.current = theme.particleColors;
  }, [theme.particleColors]);

  useEffect(() => {
    compactRef.current = compact;
  }, [compact]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const particles = createParticles();
    const initial = targetColorsRef.current;
    const activePrimary: [number, number, number] = [...initial.primary];
    const activeSecondary: [number, number, number] = [...initial.secondary];
    const activeHighlight: [number, number, number] = [...initial.highlight];

    const pointer = {
      x: -9999,
      y: -9999,
      targetNormX: 0,
      targetNormY: 0,
      normX: 0,
      normY: 0,
      active: false,
    };

    let width = window.innerWidth;
    let height = window.innerHeight;
    let rafId = 0;
    let time = 0;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const handlePointerMove = (ev: PointerEvent) => {
      pointer.x = ev.clientX;
      pointer.y = ev.clientY;
      pointer.targetNormX = (ev.clientX / Math.max(1, width) - 0.5) * 2;
      pointer.targetNormY = (ev.clientY / Math.max(1, height) - 0.5) * 2;
      pointer.active = true;
    };

    const handlePointerLeave = () => {
      pointer.active = false;
      pointer.targetNormX = 0;
      pointer.targetNormY = 0;
    };

    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    window.addEventListener("pointerleave", handlePointerLeave);

    const reducedMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const renderFrame = (animate: boolean) => {
      const target = targetColorsRef.current;
      lerpRgb(activePrimary, target.primary, 0.08);
      lerpRgb(activeSecondary, target.secondary, 0.08);
      lerpRgb(activeHighlight, target.highlight, 0.08);

      pointer.normX += (pointer.targetNormX - pointer.normX) * 0.06;
      pointer.normY += (pointer.targetNormY - pointer.normY) * 0.06;

      ctx.clearRect(0, 0, width, height);

      const sphereRadius = Math.min(width, height) * (width < 640 ? 0.38 : 0.33);
      const centerX = width * 0.5 + pointer.normX * 18;
      const centerY = height * (compactRef.current ? 0.52 : 0.46) + pointer.normY * 14;
      const globalFade = compactRef.current ? 0.52 : 0.92;

      const rotY = time * 0.24 + pointer.normX * 0.45;
      const rotX = Math.sin(time * 0.17) * 0.18 + pointer.normY * 0.32;
      const cosY = Math.cos(rotY);
      const sinY = Math.sin(rotY);
      const cosX = Math.cos(rotX);
      const sinX = Math.sin(rotX);
      const repelRadius = Math.max(85, sphereRadius * 0.42);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];

        if (animate) {
          p.theta += p.speedTheta;
          p.phi += p.speedPhi;
          if (p.phi < 0.08 || p.phi > Math.PI - 0.08) {
            p.speedPhi = -p.speedPhi;
          }
        }

        // Onda filamentar estilo campo de partículas orgânico
        const swirl =
          Math.sin(p.theta * 3 + time * 0.9 + p.swirlPhase) * 0.055 +
          Math.cos(p.phi * 4 - time * 0.7 + p.swirlPhase) * 0.04;
        const r = sphereRadius * (p.radius + swirl);

        const sinPhi = Math.sin(p.phi);
        const rawX = r * sinPhi * Math.cos(p.theta);
        const rawY = r * Math.cos(p.phi);
        const rawZ = r * sinPhi * Math.sin(p.theta);

        // Rotação 3D suave
        const x1 = rawX * cosY - rawZ * sinY;
        const z1 = rawX * sinY + rawZ * cosY;
        const y2 = rawY * cosX - z1 * sinX;
        const z2 = rawY * sinX + z1 * cosX;

        const perspective = 920 / (920 - z2);
        let screenX = centerX + x1 * perspective;
        let screenY = centerY + y2 * perspective;

        if (animate && pointer.active) {
          const dx = screenX - pointer.x;
          const dy = screenY - pointer.y;
          const distSq = dx * dx + dy * dy;
          if (distSq > 0.5 && distSq < repelRadius * repelRadius) {
            const dist = Math.sqrt(distSq);
            const force = (1 - dist / repelRadius) * 24;
            p.offsetX += (dx / dist) * force * 0.28;
            p.offsetY += (dy / dist) * force * 0.28;
          }
        }

        p.offsetX *= 0.88;
        p.offsetY *= 0.88;
        screenX += p.offsetX;
        screenY += p.offsetY;

        const normalizedDepth = (z2 / Math.max(1, sphereRadius) + 1) * 0.5;
        const rimBoost = 1 - Math.min(1, Math.abs(z2) / (sphereRadius * 0.82));
        const alpha = Math.min(
          0.95,
          (0.16 + normalizedDepth * 0.44 + rimBoost * 0.34) * globalFade
        );

        let rCol = lerpChannel(activePrimary[0], activeSecondary[0], p.toneMix);
        let gCol = lerpChannel(activePrimary[1], activeSecondary[1], p.toneMix);
        let bCol = lerpChannel(activePrimary[2], activeSecondary[2], p.toneMix);

        if (p.highlightBias > 0 || rimBoost > 0.65) {
          const hiMix = Math.max(p.highlightBias, (rimBoost - 0.65) * 1.4) * 0.65;
          rCol = lerpChannel(rCol, activeHighlight[0], hiMix);
          gCol = lerpChannel(gCol, activeHighlight[1], hiMix);
          bCol = lerpChannel(bCol, activeHighlight[2], hiMix);
        }

        const radiusPx = Math.max(0.45, p.size * perspective * (0.65 + normalizedDepth * 0.5));
        ctx.fillStyle = `rgba(${Math.round(rCol)}, ${Math.round(gCol)}, ${Math.round(bCol)}, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(screenX, screenY, radiusPx, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    if (reducedMotion) {
      renderFrame(false);
    } else {
      const tick = () => {
        time += 0.014;
        renderFrame(true);
        rafId = window.requestAnimationFrame(tick);
      };
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerleave", handlePointerLeave);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      data-testid="persona-particles"
      data-persona-color={persona}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-[1] h-full w-full"
    />
  );
};
