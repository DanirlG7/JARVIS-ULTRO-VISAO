import type { MonitorBriefing, MonitorDiskMetrics, MonitorTelemetrySnapshot, MonitorWatcherAlert } from "@/api/monitor";

export const CIRC = 276.46;

export type ScenarioId = "idle" | "gaming" | "stress" | "hot";

export interface MonitorRawProc {
  pid: number;
  name: string;
  ram_mb: number;
  vram_mb: number;
  vram_shared_mb: number;
  cpu_pct: number;
}

export interface MonitorAlertView {
  kind: "info" | "alert";
  title: string;
  msg: string;
}

export interface MonitorViewState {
  hwSubtitle: string;
  health: "saudavel" | "atencao" | "critico";
  cpuUtil: number;
  cpuMhz: number;
  cpuTemp: number | null;
  gpuUtil: number;
  gpuTemp: number;
  gpuHot: number;
  gpuFan: number;
  gpuFanPct: number;
  gpuCore: number;
  gpuMem: number;
  gpuWatts: number;
  gpuVolt: number;
  vramUsed: number;
  vramTotal: number;
  ramPct: number;
  ramUsed: number;
  ramTotal: number;
  disks: MonitorDiskMetrics[];
  plan: string;
  availablePlans: Array<{ guid: string; name: string }>;
  procs: MonitorRawProc[];
  alerts: MonitorAlertView[];
  recs: string[];
}

export const SCENARIOS: Record<ScenarioId, { label: string } & MonitorViewState> = {
  idle: {
    label: "Repouso",
    hwSubtitle: "AMD Ryzen 5 5600 · Radeon RX 6600",
    health: "saudavel",
    cpuUtil: 8.4,
    cpuMhz: 3501,
    cpuTemp: 44,
    gpuUtil: 2,
    gpuTemp: 41,
    gpuHot: 41,
    gpuFan: 1055,
    gpuFanPct: 30,
    gpuCore: 45,
    gpuMem: 1074,
    gpuWatts: 12,
    gpuVolt: 687,
    vramUsed: 1692,
    vramTotal: 8176,
    ramPct: 68.0,
    ramUsed: 10.8,
    ramTotal: 15.9,
    disks: [{ mount: "C:", total_gb: 480, used_gb: 372, percent: 77.5, free_gb: 107 }],
    plan: "Alto desempenho",
    availablePlans: [],
    procs: [
      { pid: 1848, name: "dwm.exe", ram_mb: 0.0, vram_mb: 489.9, vram_shared_mb: 125.1, cpu_pct: 1.4 },
      { pid: 14004, name: "Antigravity.exe", ram_mb: 1180.0, vram_mb: 179.7, vram_shared_mb: 13.7, cpu_pct: 2.3 },
      { pid: 13492, name: "Discord.exe", ram_mb: 751.1, vram_mb: 85.0, vram_shared_mb: 21.1, cpu_pct: 1.1 },
      { pid: 17020, name: "PhoneExperienceHost.exe", ram_mb: 320.0, vram_mb: 95.6, vram_shared_mb: 2.5, cpu_pct: 0.2 },
      { pid: 21408, name: "CrossDeviceService.exe", ram_mb: 200.6, vram_mb: 0.0, vram_shared_mb: 0.0, cpu_pct: 0.0 },
      { pid: 22190, name: "RGBFusion.exe", ram_mb: 91.2, vram_mb: 7.9, vram_shared_mb: 5.5, cpu_pct: 0.1 },
      { pid: 8820, name: "chrome.exe", ram_mb: 920.0, vram_mb: 112.4, vram_shared_mb: 18.0, cpu_pct: 1.6 },
    ],
    alerts: [
      {
        kind: "info",
        title: "Check-in Manhã (08:00)",
        msg: "PC ocioso em Alto desempenho; Equilibrado recomendado para economia.",
      },
    ],
    recs: ["PC ocioso em Alto desempenho; Equilibrado reduz consumo e clock mínimo."],
  },
  gaming: {
    label: "Em Jogo",
    hwSubtitle: "AMD Ryzen 5 5600 · Radeon RX 6600",
    health: "saudavel",
    cpuUtil: 54.2,
    cpuMhz: 4420,
    cpuTemp: 64,
    gpuUtil: 97,
    gpuTemp: 69,
    gpuHot: 81,
    gpuFan: 1890,
    gpuFanPct: 58,
    gpuCore: 2410,
    gpuMem: 1750,
    gpuWatts: 118,
    gpuVolt: 1150,
    vramUsed: 6140,
    vramTotal: 8176,
    ramPct: 79.5,
    ramUsed: 12.7,
    ramTotal: 15.9,
    disks: [{ mount: "C:", total_gb: 480, used_gb: 372, percent: 77.5, free_gb: 107 }],
    plan: "Alto desempenho",
    availablePlans: [],
    procs: [
      { pid: 22104, name: "CyberGameDX12.exe", ram_mb: 4850.0, vram_mb: 4680.0, vram_shared_mb: 210.0, cpu_pct: 41.2 },
      { pid: 1848, name: "dwm.exe", ram_mb: 0.0, vram_mb: 510.2, vram_shared_mb: 130.0, cpu_pct: 2.1 },
      { pid: 13492, name: "Discord.exe", ram_mb: 790.0, vram_mb: 142.0, vram_shared_mb: 24.0, cpu_pct: 2.4 },
      { pid: 8820, name: "chrome.exe", ram_mb: 1420.0, vram_mb: 185.0, vram_shared_mb: 22.0, cpu_pct: 3.1 },
    ],
    alerts: [
      {
        kind: "info",
        title: "Carga 3D detectada",
        msg: "RX 6600 em 97% com temperatura saudável (69 °C).",
      },
    ],
    recs: ["Ventilação e clocks estáveis durante carga 3D."],
  },
  stress: {
    label: "Estresse 100W",
    hwSubtitle: "AMD Ryzen 5 5600 · Radeon RX 6600",
    health: "atencao",
    cpuUtil: 69.9,
    cpuMhz: 4380,
    cpuTemp: 76,
    gpuUtil: 99,
    gpuTemp: 61,
    gpuHot: 98,
    gpuFan: 2080,
    gpuFanPct: 66,
    gpuCore: 2383,
    gpuMem: 1740,
    gpuWatts: 100,
    gpuVolt: 1125,
    vramUsed: 3250,
    vramTotal: 8176,
    ramPct: 89.0,
    ramUsed: 14.3,
    ramTotal: 15.9,
    disks: [{ mount: "C:", total_gb: 480, used_gb: 372, percent: 77.5, free_gb: 107 }],
    plan: "Alto desempenho",
    availablePlans: [],
    procs: [
      { pid: 24500, name: "AMDRadeonStress.exe", ram_mb: 3420.0, vram_mb: 2240.0, vram_shared_mb: 195.0, cpu_pct: 52.8 },
      { pid: 1848, name: "dwm.exe", ram_mb: 0.0, vram_mb: 480.0, vram_shared_mb: 120.0, cpu_pct: 1.9 },
      { pid: 13492, name: "Discord.exe", ram_mb: 820.0, vram_mb: 92.0, vram_shared_mb: 18.0, cpu_pct: 1.8 },
    ],
    alerts: [
      {
        kind: "alert",
        title: "Delta Edge/Hotspot elevado (37 °C)",
        msg: "Edge em 61 °C, mas Hotspot atingiu 98 °C sob estresse de 100 W.",
      },
      {
        kind: "alert",
        title: "RAM perto do limite",
        msg: "Memória em 89.0% (14.3 / 15.9 GB).",
      },
    ],
    recs: ["Ficar atento ao Hotspot (98 °C) em jogos longos; pasta térmica pode reduzir esse delta."],
  },
  hot: {
    label: "Alerta",
    hwSubtitle: "AMD Ryzen 5 5600 · Radeon RX 6600",
    health: "critico",
    cpuUtil: 86.0,
    cpuMhz: 4350,
    cpuTemp: 84,
    gpuUtil: 92,
    gpuTemp: 86,
    gpuHot: 99,
    gpuFan: 0,
    gpuFanPct: 0,
    gpuCore: 1920,
    gpuMem: 1750,
    gpuWatts: 125,
    gpuVolt: 1150,
    vramUsed: 6820,
    vramTotal: 8176,
    ramPct: 91.2,
    ramUsed: 14.5,
    ramTotal: 15.9,
    disks: [{ mount: "C:", total_gb: 480, used_gb: 372, percent: 77.5, free_gb: 107 }],
    plan: "Alto desempenho",
    availablePlans: [],
    procs: [
      { pid: 31020, name: "HeavyRenderDX12.exe", ram_mb: 5640.0, vram_mb: 5820.0, vram_shared_mb: 340.0, cpu_pct: 68.5 },
      { pid: 1848, name: "dwm.exe", ram_mb: 0.0, vram_mb: 530.0, vram_shared_mb: 145.0, cpu_pct: 2.5 },
      { pid: 8820, name: "chrome.exe", ram_mb: 1840.0, vram_mb: 210.0, vram_shared_mb: 28.0, cpu_pct: 3.4 },
    ],
    alerts: [
      {
        kind: "alert",
        title: "Fan da GPU parada sob carga",
        msg: "GPU em 86 °C com 0 RPM sustentado.",
      },
    ],
    recs: ["Verifique obstrução na fan da RX 6600 imediatamente."],
  },
};

export const PROTECTED_PROCS = new Set([
  "system", "registry", "memory compression", "smss.exe", "csrss.exe", "wininit.exe",
  "winlogon.exe", "services.exe", "lsass.exe", "lsm.exe", "svchost.exe", "dwm.exe",
  "explorer.exe", "fontdrvhost.exe", "sihost.exe", "taskhostw.exe", "ctfmon.exe",
  "runtimebroker.exe", "startmenuexperiencehost.exe", "searchhost.exe", "searchindexer.exe",
  "shellexperiencehost.exe", "textinputhost.exe", "tabtip.exe", "audiodg.exe", "spoolsv.exe",
  "wmiprvse.exe", "securityhealthservice.exe", "securityhealthsystray.exe", "msmpeng.exe",
  "nissrv.exe", "conhost.exe", "taskmgr.exe", "amdrsserv.exe", "amdrssrcext.exe",
  "radeonsoftware.exe", "atiesrxx.exe", "atieclxx.exe", "antigravity.exe",
  "language_server.exe", "language_server_windows_x64.exe", "uvicorn.exe",
  "python.exe", "pythonw.exe", "cmd.exe", "powershell.exe", "pwsh.exe",
]);

export const OPTIONAL_BG_HINTS: Record<string, string> = {
  "phoneexperiencehost.exe": "Vincular ao Celular (Windows)",
  "crossdeviceservice.exe": "Serviço Vínculo com Celular",
  "pad.console.host.exe": "Power Automate Desktop",
  "blitz.exe": "Overlay de jogos Blitz",
  "rgbfusion.exe": "Gigabyte RGB Fusion",
  "onedrive.exe": "Microsoft OneDrive Sync",
  "gamebar.exe": "Xbox Game Bar",
  "steam.exe": "Cliente Steam",
  "spotify.exe": "Spotify",
  "discord.exe": "Discord",
  "teams.exe": "Microsoft Teams",
};

export function formatMb(mb: number): string {
  const v = Number(mb || 0);
  if (v >= 1024) return `${(v / 1024).toFixed(2)} GB`;
  return `${Math.round(v)} MB`;
}

export function classifyProcessClient(name: string, pid: number | null) {
  const low = String(name || "").trim().toLowerCase();
  if ((pid !== null && pid <= 4) || PROTECTED_PROCS.has(low)) {
    return { category: "protected" as const, reason: "Essencial do sistema / ambiente ativo", canClose: false };
  }
  if (OPTIONAL_BG_HINTS[low]) {
    return { category: "optional" as const, reason: OPTIONAL_BG_HINTS[low], canClose: true };
  }
  return { category: "app" as const, reason: "Aplicativo de usuário", canClose: true };
}

export function snapshotToViewState(
  snap: MonitorTelemetrySnapshot,
  events: MonitorWatcherAlert[],
  briefing: MonitorBriefing | null
): MonitorViewState {
  const g = snap.gpu;
  const planName = snap.power_plan?.name || "--";
  const recs: string[] = [];
  if (planName.toLowerCase().includes("alto") && (g.utilization_pct ?? 0) < 15 && snap.cpu.utilization_pct < 30) {
    recs.push("PC ocioso em Alto desempenho; Equilibrado reduz consumo e clock mínimo.");
  }
  snap.notes.forEach((n) => recs.push(n));
  if (briefing?.recommendations?.length) {
    recs.splice(0, recs.length, ...briefing.recommendations);
  }

  const formattedEvents: MonitorAlertView[] = events.length
    ? events.map((e) => ({
        kind: e.severity === "info" ? "info" : "alert",
        title: e.title,
        msg: e.message,
      }))
    : [{ kind: "info", title: "Leitura Ao Vivo", msg: "Conectado em 127.0.0.1:8765" }];

  const cpuShort = (snap.cpu.name || "AMD Ryzen 5 5600").replace(/\s+6-Core Processor/i, "");
  const gpuShort = (g.name || "Radeon RX 6600").replace(/^AMD\s+/i, "");

  return {
    hwSubtitle: `${cpuShort} · ${gpuShort}`,
    health:
      briefing?.health_status ||
      ((g.temp_edge_c ?? 0) >= 82 || (g.temp_hotspot_c ?? 0) >= 95 ? "critico" : "saudavel"),
    cpuUtil: snap.cpu.utilization_pct,
    cpuMhz: snap.cpu.current_mhz || 0,
    cpuTemp: snap.cpu.temp_c ?? null,
    gpuUtil: g.utilization_pct ?? 0,
    gpuTemp: g.temp_edge_c ?? 0,
    gpuHot: g.temp_hotspot_c ?? 0,
    gpuFan: g.fan_rpm ?? 0,
    gpuFanPct: g.fan_pct ?? 0,
    gpuCore: g.core_clock_mhz ?? 0,
    gpuMem: g.mem_clock_mhz ?? 0,
    gpuWatts: g.power_watts ?? 0,
    gpuVolt: g.voltage_mv ?? 0,
    vramUsed: g.vram_used_mb ?? 0,
    vramTotal: g.vram_total_mb ?? 8176,
    ramPct: snap.memory.percent,
    ramUsed: snap.memory.used_gb,
    ramTotal: snap.memory.total_gb,
    disks: snap.disks?.length ? snap.disks : [{ mount: "C:", total_gb: 0, used_gb: 0, percent: 0, free_gb: 0 }],
    plan: planName,
    availablePlans: snap.power_plan?.available_plans || [],
    procs: snap.top_processes || [],
    alerts: formattedEvents,
    recs: recs.length ? recs : ["Hardware operando dentro dos parâmetros normais."],
  };
}
