import React, { useEffect, useRef } from "react";
import { lerpChannel } from "@/components/ui/particle-utils";
import { usePersona } from "@/context/PersonaThemeContext";

interface CubeNode {
  x: number;
  y: number;
  z: number;
  kind: "vertex" | "edge" | "core" | "orbit";
  phase: number;
  size: number;
  toneMix: number;
}

const CUBE_VERTICES: ReadonlyArray<[number, number, number]> = [
  [-1, -1, -1],
  [1, -1, -1],
  [1, 1, -1],
  [-1, 1, -1],
  [-1, -1, 1],
  [1, -1, 1],
  [1, 1, 1],
  [-1, 1, 1],
];

const CUBE_EDGES: ReadonlyArray<[number, number]> = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 0],
  [4, 5],
  [5, 6],
  [6, 7],
  [7, 4],
  [0, 4],
  [1, 5],
  [2, 6],
  [3, 7],
];

function buildMolecularCubeNodes(): CubeNode[] {
  const nodes: CubeNode[] = [];

  // 8 vértices atômicos principais
  CUBE_VERTICES.forEach(([x, y, z], idx) => {
    nodes.push({
      x,
      y,
      z,
      kind: "vertex",
      phase: idx * 0.78,
      size: 2.15,
      toneMix: idx % 2 === 0 ? 0.15 : 0.85,
    });
  });

  // Núcleo central
  nodes.push({
    x: 0,
    y: 0,
    z: 0,
    kind: "core",
    phase: 0,
    size: 2.4,
    toneMix: 0.5,
  });

  // Moléculas definidas ao longo das 12 arestas do cubo
  CUBE_EDGES.forEach(([aIdx, bIdx], edgeIdx) => {
    const a = CUBE_VERTICES[aIdx];
    const b = CUBE_VERTICES[bIdx];
    const steps = 4;
    for (let s = 1; s < steps; s += 1) {
      const t = s / steps;
      nodes.push({
        x: a[0] + (b[0] - a[0]) * t,
        y: a[1] + (b[1] - a[1]) * t,
        z: a[2] + (b[2] - a[2]) * t,
        kind: "edge",
        phase: edgeIdx * 0.5 + s * 0.9,
        size: 1.25,
        toneMix: t,
      });
    }
  });

  // 8 micro-moléculas orbitando nas faces
  for (let i = 0; i < 8; i += 1) {
    const theta = (i / 8) * Math.PI * 2;
    const phi = (i % 2 === 0 ? 1 : -1) * 0.55;
    nodes.push({
      x: Math.cos(theta) * 1.32,
      y: phi,
      z: Math.sin(theta) * 1.32,
      kind: "orbit",
      phase: theta,
      size: 1.1,
      toneMix: i / 8,
    });
  }

  return nodes;
}

const MOLECULAR_NODES = buildMolecularCubeNodes();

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
    const cubeScale = 8.4;

    const project = (x: number, y: number, z: number, ax: number, ay: number) => {
      const cosY = Math.cos(ay);
      const sinY = Math.sin(ay);
      const x1 = x * cosY - z * sinY;
      const z1 = x * sinY + z * cosY;

      const cosX = Math.cos(ax);
      const sinX = Math.sin(ax);
      const y2 = y * cosX - z1 * sinX;
      const z2 = y * sinX + z1 * cosX;

      const persp = 3.6 / (3.6 - z2 * 0.65);
      return {
        sx: cx + x1 * cubeScale * persp,
        sy: cy + y2 * cubeScale * persp,
        depth: z2,
        persp,
      };
    };

    const drawFrame = (now: number) => {
      const t = reducedMotion ? 0.65 : now / 1000;
      const ay = t * 0.85;
      const ax = 0.48 + Math.sin(t * 0.6) * 0.22;

      const { primary, secondary, highlight } = colorsRef.current;

      ctx.clearRect(0, 0, sizePx, sizePx);

      // Ligações moleculares sutis entre os 8 vértices
      const projectedVerts = CUBE_VERTICES.map(([vx, vy, vz]) => project(vx, vy, vz, ax, ay));
      ctx.lineWidth = 0.75;
      for (const [aIdx, bIdx] of CUBE_EDGES) {
        const va = projectedVerts[aIdx];
        const vb = projectedVerts[bIdx];
        const avgDepth = (va.depth + vb.depth) * 0.5;
        const lineAlpha = Math.max(0.16, Math.min(0.55, 0.34 + avgDepth * 0.12));
        ctx.strokeStyle = `rgba(${primary[0]}, ${primary[1]}, ${primary[2]}, ${lineAlpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.moveTo(va.sx, va.sy);
        ctx.lineTo(vb.sx, vb.sy);
        ctx.stroke();
      }

      // Ordenar nós do fundo para a frente para nitidez 3D real
      const projectedNodes = MOLECULAR_NODES.map((n) => {
        let nx = n.x;
        let ny = n.y;
        let nz = n.z;
        if (n.kind === "orbit" && !reducedMotion) {
          const orbitAng = t * 1.4 + n.phase;
          nx = Math.cos(orbitAng) * 1.28;
          nz = Math.sin(orbitAng) * 1.28;
          ny = Math.sin(orbitAng * 2 + n.phase) * 0.55;
        }
        return {
          node: n,
          ...project(nx, ny, nz, ax, ay),
        };
      }).sort((a, b) => a.depth - b.depth);

      for (const item of projectedNodes) {
        const { node, sx, sy, depth, persp } = item;
        const depthNorm = Math.max(0, Math.min(1, (depth + 1.5) / 3));

        let r = lerpChannel(primary[0], secondary[0], node.toneMix);
        let g = lerpChannel(primary[1], secondary[1], node.toneMix);
        let b = lerpChannel(primary[2], secondary[2], node.toneMix);

        if (node.kind === "vertex" || node.kind === "core") {
          r = lerpChannel(r, highlight[0], 0.65);
          g = lerpChannel(g, highlight[1], 0.65);
          b = lerpChannel(b, highlight[2], 0.65);
        }

        const alpha =
          node.kind === "vertex" || node.kind === "core"
            ? 0.65 + depthNorm * 0.35
            : 0.42 + depthNorm * 0.48;

        const radius = node.size * (0.72 + persp * 0.25) * 0.55;

        // Halo sutil nos átomos principais (vértices e núcleo)
        if (node.kind === "vertex" || node.kind === "core") {
          ctx.fillStyle = `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${(alpha * 0.28).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(sx, sy, radius * 2.1, 0, Math.PI * 2);
          ctx.fill();
        }

        // Partícula / molécula bem definida
        ctx.fillStyle = `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, radius, 0, Math.PI * 2);
        ctx.fill();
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
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--primary)]/70 bg-[var(--primary)]/12 text-[var(--primary)] shadow-[0_0_14px_color-mix(in_srgb,var(--primary)_22%,transparent)]"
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
