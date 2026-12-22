import React, { useEffect, useRef } from "react";
import { lerpChannel, seededRandom } from "@/components/ui/particle-utils";
import { usePersona } from "@/context/PersonaThemeContext";

interface CellParticle {
  theta: number;
  phi: number;
  radius: number;
  speedTheta: number;
  speedPhi: number;
  phase: number;
  size: number;
  toneMix: number;
  isNucleus: boolean;
  glintBias: number;
}

function createMiniCellParticles(): CellParticle[] {
  const rand = seededRandom(20261222);
  const clusters = Array.from({ length: 10 }, () => ({
    theta: rand() * Math.PI * 2,
    phi: Math.acos(rand() * 2 - 1),
    speedTheta: (rand() - 0.5) * 0.45 + 0.55,
  }));

  const items: CellParticle[] = [];

  // 72 partículas da membrana celular orgânica em enxames
  for (let i = 0; i < 72; i += 1) {
    const c = clusters[Math.floor(rand() * clusters.length)];
    const inSwarm = rand() < 0.7;
    const theta = inSwarm ? c.theta + (rand() - 0.5) * 0.75 : rand() * Math.PI * 2;
    const phi = inSwarm
      ? Math.min(Math.PI - 0.12, Math.max(0.12, c.phi + (rand() - 0.5) * 0.5))
      : Math.acos(rand() * 2 - 1);

    items.push({
      theta,
      phi,
      radius: 0.78 + rand() * 0.24,
      speedTheta: c.speedTheta + (rand() - 0.5) * 0.25,
      speedPhi: inSwarm ? 0 : (rand() - 0.5) * 0.2,
      phase: rand() * Math.PI * 2,
      size: 0.65 + rand() * 0.75,
      toneMix: rand(),
      isNucleus: false,
      glintBias: rand() > 0.84 ? 0.7 + rand() * 0.3 : 0,
    });
  }

  // 16 partículas densas no núcleo celular
  for (let i = 0; i < 16; i += 1) {
    items.push({
      theta: rand() * Math.PI * 2,
      phi: Math.acos(rand() * 2 - 1),
      radius: 0.12 + rand() * 0.26,
      speedTheta: -0.7 + rand() * 0.3,
      speedPhi: (rand() - 0.5) * 0.4,
      phase: rand() * Math.PI * 2,
      size: 0.85 + rand() * 0.65,
      toneMix: 0.85,
      isNucleus: true,
      glintBias: rand() > 0.6 ? 0.85 : 0,
    });
  }

  return items;
}

const MINI_CELL_PARTICLES = createMiniCellParticles();

export const HoloCube: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { persona, theme } = usePersona();
  const colorsRef = useRef(theme.particleColors);
  colorsRef.current = theme.particleColors;

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext?.("2d");
    if (!canvas || !ctx) return;

    const sizePx = 36;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = sizePx * dpr;
    canvas.height = sizePx * dpr;
    canvas.style.width = `${sizePx}px`;
    canvas.style.height = `${sizePx}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const reducedMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let raf = 0;
    const cx = sizePx / 2;
    const cy = sizePx / 2;
    const cellRadius = 11.8;

    const drawFrame = (now: number) => {
      const t = reducedMotion ? 1.2 : now / 1000;
      const { primary, secondary, highlight } = colorsRef.current;

      ctx.globalCompositeOperation = "source-over";
      ctx.clearRect(0, 0, sizePx, sizePx);

      // Brilho suave de fundo da célula + núcleo
      const aura = ctx.createRadialGradient(cx, cy, 1, cx, cy, cellRadius * 1.25);
      aura.addColorStop(0, `rgba(${highlight[0]}, ${highlight[1]}, ${highlight[2]}, 0.34)`);
      aura.addColorStop(0.45, `rgba(${primary[0]}, ${primary[1]}, ${primary[2]}, 0.16)`);
      aura.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(cx, cy, cellRadius * 1.25, 0, Math.PI * 2);
      ctx.fill();

      // Membrana fina translúcida
      ctx.strokeStyle = `rgba(${primary[0]}, ${primary[1]}, ${primary[2]}, 0.28)`;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.arc(cx, cy, cellRadius * 0.98, 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalCompositeOperation = "lighter";

      const projected = MINI_CELL_PARTICLES.map((p) => {
        const theta = p.theta + t * p.speedTheta;
        const phi = p.phi + Math.sin(t * 0.9 + p.phase) * 0.08 + t * p.speedPhi * 0.2;
        const wave = p.isNucleus
          ? Math.sin(t * 3.2 + p.phase) * 0.04
          : Math.sin(phi * 4 + t * 2.0 + Math.sin(theta * 3 - t * 1.1) * 1.7) * 0.11;
        const r = cellRadius * (p.radius + wave);

        const x3d = r * Math.sin(phi) * Math.cos(theta);
        const y3d = r * Math.cos(phi);
        const z3d = r * Math.sin(phi) * Math.sin(theta);

        const persp = 42 / (42 - z3d);
        return {
          p,
          sx: cx + x3d * persp,
          sy: cy + y3d * persp,
          depth: z3d,
          persp,
        };
      }).sort((a, b) => a.depth - b.depth);

      for (const item of projected) {
        const { p, sx, sy, depth, persp } = item;
        const depthNorm = Math.max(0, Math.min(1, (depth + cellRadius) / (cellRadius * 2)));

        let rCol = lerpChannel(primary[0], secondary[0], p.toneMix);
        let gCol = lerpChannel(primary[1], secondary[1], p.toneMix);
        let bCol = lerpChannel(primary[2], secondary[2], p.toneMix);

        if (p.isNucleus || p.glintBias > 0) {
          const hiMix = p.isNucleus ? 0.72 : 0.48;
          rCol = lerpChannel(rCol, highlight[0], hiMix);
          gCol = lerpChannel(gCol, highlight[1], hiMix);
          bCol = lerpChannel(bCol, highlight[2], hiMix);
        }

        const alpha = p.isNucleus
          ? 0.72 + depthNorm * 0.26
          : 0.3 + depthNorm * 0.68;

        const rad = Math.max(0.55, p.size * persp * (0.42 + depthNorm * 0.32));

        ctx.fillStyle = `rgba(${Math.round(rCol)}, ${Math.round(gCol)}, ${Math.round(bCol)}, ${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, rad, 0, Math.PI * 2);
        ctx.fill();

        if (!reducedMotion && p.glintBias > 0 && Math.sin(t * 4.2 + p.phase * 7) > 0.88) {
          ctx.fillRect(sx - rad * 2.2, sy - 0.3, rad * 4.4, 0.6);
          ctx.fillRect(sx - 0.3, sy - rad * 2.2, 0.6, rad * 4.4);
        }
      }

      if (!reducedMotion) {
        raf = requestAnimationFrame(drawFrame);
      }
    };

    if (reducedMotion) {
      drawFrame(0);
    } else {
      raf = requestAnimationFrame(drawFrame);
    }

    return () => {
      cancelAnimationFrame(raf);
    };
  }, [persona]);

  return (
    <div
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--primary)]/60 bg-[var(--primary)]/10 text-[var(--primary)] shadow-[0_0_16px_color-mix(in_srgb,var(--primary)_24%,transparent)]"
      aria-hidden="true"
    >
      <canvas ref={canvasRef} className="h-9 w-9" />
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
