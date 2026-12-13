const CIRC = 276.46;
const MONITOR_TOKEN =
  document.querySelector('meta[name="monitor-token"]')?.getAttribute("content") || "";
const isLocalOrigin =
  (location.protocol === "http:" || location.protocol === "https:") &&
  (location.hostname === "127.0.0.1" || location.hostname === "localhost");
const API_BASE = isLocalOrigin ? location.origin : "http://127.0.0.1:8765";
const WS_URL = `${API_BASE.replace(/^http/, "ws")}/ws/telemetry${
  MONITOR_TOKEN ? `?token=${encodeURIComponent(MONITOR_TOKEN)}` : ""
}`;

function monitorFetch(url, options = {}) {
  const headers = new Headers(options.headers || {});
  if (MONITOR_TOKEN && !headers.has("X-Monitor-Token")) {
    headers.set("X-Monitor-Token", MONITOR_TOKEN);
  }
  return fetch(url, { ...options, headers });
}

const SCENARIOS = {
  idle: {
    label: "Repouso",
    health: "saudavel",
    cpuUtil: 8.4,
    cpuMhz: 3501,
    cpuTemp: null,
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
    disks: [{ mount: "C:", percent: 77.5, free_gb: 107 }],
    plan: "Alto desempenho",
    procs: [
      { pid: 1848, name: "dwm.exe", ram_mb: 0.0, vram_mb: 489.9, vram_shared_mb: 125.1, cpu_pct: 1.4 },
      { pid: 14004, name: "Antigravity.exe", ram_mb: 1180.0, vram_mb: 179.7, vram_shared_mb: 13.7, cpu_pct: 2.3 },
      { pid: 9412, name: "Antigravity.exe", ram_mb: 485.0, vram_mb: 0.0, vram_shared_mb: 0.0, cpu_pct: 0.8 },
      { pid: 13492, name: "Discord.exe", ram_mb: 751.1, vram_mb: 85.0, vram_shared_mb: 21.1, cpu_pct: 1.1 },
      { pid: 17020, name: "PhoneExperienceHost.exe", ram_mb: 320.0, vram_mb: 95.6, vram_shared_mb: 2.5, cpu_pct: 0.2 },
      { pid: 21408, name: "CrossDeviceService.exe", ram_mb: 200.6, vram_mb: 0.0, vram_shared_mb: 0.0, cpu_pct: 0.0 },
      { pid: 18910, name: "PAD.Console.Host.exe", ram_mb: 398.3, vram_mb: 4.7, vram_shared_mb: 6.1, cpu_pct: 0.1 },
      { pid: 19344, name: "Blitz.exe", ram_mb: 389.7, vram_mb: 9.4, vram_shared_mb: 12.7, cpu_pct: 0.3 },
      { pid: 22190, name: "RGBFusion.exe", ram_mb: 91.2, vram_mb: 7.9, vram_shared_mb: 5.5, cpu_pct: 0.1 },
      { pid: 23004, name: "OneDrive.exe", ram_mb: 127.5, vram_mb: 0.0, vram_shared_mb: 0.0, cpu_pct: 0.1 },
      { pid: 12576, name: "explorer.exe", ram_mb: 426.8, vram_mb: 79.7, vram_shared_mb: 4.3, cpu_pct: 0.5 },
      { pid: 8820, name: "chrome.exe", ram_mb: 920.0, vram_mb: 112.4, vram_shared_mb: 18.0, cpu_pct: 1.6 }
    ],
    alerts: [
      {
        kind: "info",
        title: "Check-in Manha (08:00)",
        msg: "PC ocioso em Alto desempenho; Equilibrado recomendado para economia."
      }
    ],
    recs: ["PC ocioso em Alto desempenho; Equilibrado reduz consumo."]
  },
  gaming: {
    label: "Em Jogo",
    health: "saudavel",
    cpuUtil: 54.2,
    cpuMhz: 4420,
    cpuTemp: null,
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
    disks: [{ mount: "C:", percent: 77.5, free_gb: 107 }],
    plan: "Alto desempenho",
    procs: [
      { pid: 22104, name: "CyberGameDX12.exe", ram_mb: 4850.0, vram_mb: 4680.0, vram_shared_mb: 210.0, cpu_pct: 41.2 },
      { pid: 1848, name: "dwm.exe", ram_mb: 0.0, vram_mb: 510.2, vram_shared_mb: 130.0, cpu_pct: 2.1 },
      { pid: 13492, name: "Discord.exe", ram_mb: 790.0, vram_mb: 142.0, vram_shared_mb: 24.0, cpu_pct: 2.4 },
      { pid: 8820, name: "chrome.exe", ram_mb: 1420.0, vram_mb: 185.0, vram_shared_mb: 22.0, cpu_pct: 3.1 },
      { pid: 12576, name: "explorer.exe", ram_mb: 410.0, vram_mb: 75.0, vram_shared_mb: 4.0, cpu_pct: 0.6 }
    ],
    alerts: [
      {
        kind: "info",
        title: "Carga 3D detectada",
        msg: "RX 6600 em 97% com temperatura saudavel (69 °C)."
      }
    ],
    recs: ["Ventilacao e clocks estaveis durante carga 3D."]
  },
  stress: {
    label: "Estresse 100W",
    health: "atencao",
    cpuUtil: 69.9,
    cpuMhz: 4380,
    cpuTemp: null,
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
    disks: [{ mount: "C:", percent: 77.5, free_gb: 107 }],
    plan: "Alto desempenho",
    procs: [
      { pid: 24500, name: "AMDRadeonStress.exe", ram_mb: 3420.0, vram_mb: 2240.0, vram_shared_mb: 195.0, cpu_pct: 52.8 },
      { pid: 1848, name: "dwm.exe", ram_mb: 0.0, vram_mb: 480.0, vram_shared_mb: 120.0, cpu_pct: 1.9 },
      { pid: 14004, name: "Antigravity.exe", ram_mb: 1620.0, vram_mb: 190.0, vram_shared_mb: 15.0, cpu_pct: 4.5 },
      { pid: 13492, name: "Discord.exe", ram_mb: 820.0, vram_mb: 92.0, vram_shared_mb: 18.0, cpu_pct: 1.8 }
    ],
    alerts: [
      {
        kind: "alert",
        title: "Delta Edge/Hotspot elevado (37°C)",
        msg: "Edge em 61 °C, mas Hotspot atingiu 98 °C sob estresse de 100 W."
      },
      {
        kind: "alert",
        title: "RAM perto do limite",
        msg: "Memoria em 89.0% (14.3 / 15.9 GB)."
      }
    ],
    recs: [
      "Ficar atento ao Hotspot (98 °C) em jogos longos; pasta termica pode reduzir esse delta."
    ]
  },
  hot: {
    label: "Alerta",
    health: "critico",
    cpuUtil: 86.0,
    cpuMhz: 4350,
    cpuTemp: null,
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
    disks: [{ mount: "C:", percent: 77.5, free_gb: 107 }],
    plan: "Alto desempenho",
    procs: [
      { pid: 31020, name: "HeavyRenderDX12.exe", ram_mb: 5640.0, vram_mb: 5820.0, vram_shared_mb: 340.0, cpu_pct: 68.5 },
      { pid: 1848, name: "dwm.exe", ram_mb: 0.0, vram_mb: 530.0, vram_shared_mb: 145.0, cpu_pct: 2.5 },
      { pid: 8820, name: "chrome.exe", ram_mb: 1840.0, vram_mb: 210.0, vram_shared_mb: 28.0, cpu_pct: 3.4 }
    ],
    alerts: [
      {
        kind: "alert",
        title: "Fan da GPU parada sob carga",
        msg: "GPU em 86 °C com 0 RPM sustentado."
      }
    ],
    recs: ["Verifique obstrucao na fan da RX 6600 imediatamente."]
  }
};

let currentScen = "idle";
let currentSlot = "sob_demanda";
let isLive = true;
let manualLab = false;
let pollMs = 1800;
let simTimer = null;
let liveTimer = null;
let ws = null;
let wsConnected = false;
let scanPhase = 0;
let hoverIdx = null;
let evFilter = "all";
let lastSpeech = "";
let lastLiveState = null;
let activeBriefing = null;
let briefingTimer = null;

let lastFanBucket = "";
let lastEventsHash = "";
let lastRecsHash = "";
let lastBreakdownHash = "";
let lastHeadlineHash = "";
let lastHudOptsKey = "";
let lastMemHash = "";
let memResource = "all";
let memSort = "ram";
let memMinMb = 0;
let memQuery = "";
let memGroup = true;
let memFreeze = false;
let lastStateRendered = SCENARIOS.idle;
let pendingCloseKey = "";
let pendingCloseTimer = null;
let pendingBatchConfirm = false;
let pendingBatchTimer = null;
const previewDismissedKeys = new Set();

const PROTECTED_PROCS = new Set([
  "system", "registry", "memory compression", "smss.exe", "csrss.exe", "wininit.exe",
  "winlogon.exe", "services.exe", "lsass.exe", "lsm.exe", "svchost.exe", "dwm.exe",
  "explorer.exe", "fontdrvhost.exe", "sihost.exe", "taskhostw.exe", "ctfmon.exe",
  "runtimebroker.exe", "startmenuexperiencehost.exe", "searchhost.exe", "searchindexer.exe",
  "shellexperiencehost.exe", "textinputhost.exe", "tabtip.exe", "audiodg.exe", "spoolsv.exe",
  "wmiprvse.exe", "securityhealthservice.exe", "securityhealthsystray.exe", "msmpeng.exe",
  "nissrv.exe", "conhost.exe", "taskmgr.exe", "amdrsserv.exe", "amdrssrcext.exe",
  "radeonsoftware.exe", "atiesrxx.exe", "atieclxx.exe", "antigravity.exe",
  "language_server.exe", "language_server_windows_x64.exe", "uvicorn.exe",
  "python.exe", "pythonw.exe", "cmd.exe", "powershell.exe", "pwsh.exe"
]);

const OPTIONAL_BG_HINTS = {
  "phoneexperiencehost.exe": "Vincular ao Celular (Windows)",
  "crossdeviceservice.exe": "Servico Vinculo com Celular",
  "yourphone.exe": "Vincular ao Celular (legado)",
  "pad.console.host.exe": "Power Automate Desktop",
  "pad.automationserver.exe": "Servico Power Automate",
  "blitz.exe": "Overlay de jogos Blitz",
  "rgbfusion.exe": "Gigabyte RGB Fusion",
  "apcent.exe": "Gigabyte APP Center",
  "onedrive.exe": "Microsoft OneDrive Sync",
  "widgetservice.exe": "Widgets do Windows",
  "widgets.exe": "Painel de Widgets",
  "gamebar.exe": "Xbox Game Bar",
  "gamebarpresencewriter.exe": "Xbox Game Bar Helper",
  "cortana.exe": "Cortana em 2º plano",
  "copilot.exe": "Windows Copilot",
  "steam.exe": "Cliente Steam",
  "steamwebhelper.exe": "Steam Web Helper",
  "epicgameslauncher.exe": "Epic Games Launcher",
  "epicwebhelper.exe": "Epic Web Helper",
  "battle.net.exe": "Battle.net Launcher",
  "riotclientservices.exe": "Riot Client Services",
  "riotclientux.exe": "Riot Client UI",
  "overwolf.exe": "Overlay Overwolf",
  "adobeipcbroker.exe": "Adobe Background Broker",
  "ccxprocess.exe": "Adobe Creative Cloud Helper",
  "creative cloud.exe": "Adobe Creative Cloud",
  "acrotray.exe": "Adobe Acrobat Tray",
  "spotify.exe": "Spotify",
  "teams.exe": "Microsoft Teams",
  "ms-teams.exe": "Microsoft Teams"
};

function classifyProcessClient(name, pid) {
  const low = String(name || "").trim().toLowerCase();
  if ((pid != null && pid <= 4) || PROTECTED_PROCS.has(low)) {
    return { category: "protected", reason: "Essencial do sistema / ambiente ativo", canClose: false };
  }
  if (OPTIONAL_BG_HINTS[low]) {
    return { category: "optional", reason: OPTIONAL_BG_HINTS[low], canClose: true };
  }
  return { category: "app", reason: "Aplicativo de usuario", canClose: true };
}

const activeSeries = new Set(["g", "t", "c", "r"]);
const series = Array.from({ length: 20 }, (_, i) => ({
  g: 4 + (i % 5),
  t: 40 + (i % 2),
  c: 8 + (i % 6),
  r: 68
}));

function escapeHtml(text) {
  return String(text ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function formatMb(mb) {
  const v = Number(mb || 0);
  if (v >= 1024) return `${(v / 1024).toFixed(2)} GB`;
  return `${Math.round(v)} MB`;
}

function filterProcessesClient(procs) {
  const activeProcs = isLocalOrigin && isLive
    ? (procs || [])
    : (procs || []).filter((p) => !previewDismissedKeys.has(String(p.name || "").toLowerCase()) && !previewDismissedKeys.has(`pid:${p.pid}`));

  let items = [];
  if (memGroup) {
    const map = new Map();
    for (const p of activeProcs) {
      const key = String(p.name || "").toLowerCase();
      const prev = map.get(key);
      if (!prev) {
        map.set(key, {
          key,
          name: p.name,
          pids: [p.pid],
          process_count: 1,
          ram_mb: Number(p.ram_mb || 0),
          vram_mb: Number(p.vram_mb || 0),
          vram_shared_mb: Number(p.vram_shared_mb || 0),
          cpu_pct: Number(p.cpu_pct || 0)
        });
      } else {
        prev.pids.push(p.pid);
        prev.process_count += 1;
        prev.ram_mb += Number(p.ram_mb || 0);
        prev.vram_mb += Number(p.vram_mb || 0);
        prev.vram_shared_mb += Number(p.vram_shared_mb || 0);
        prev.cpu_pct += Number(p.cpu_pct || 0);
      }
    }
    items = Array.from(map.values());
  } else {
    items = activeProcs.map((p) => ({
      key: `${String(p.name || "").toLowerCase()}#${p.pid}`,
      name: p.name,
      pids: [p.pid],
      process_count: 1,
      ram_mb: Number(p.ram_mb || 0),
      vram_mb: Number(p.vram_mb || 0),
      vram_shared_mb: Number(p.vram_shared_mb || 0),
      cpu_pct: Number(p.cpu_pct || 0)
    }));
  }

  for (const it of items) {
    const cls = classifyProcessClient(it.name, it.pids.length === 1 ? it.pids[0] : null);
    it.category = cls.category;
    it.category_reason = cls.reason;
    it.canClose = cls.canClose;
  }

  const needle = memQuery.trim().toLowerCase();
  const filtered = items.filter((it) => {
    if (needle) {
      const pidMatch = it.pids.some((pid) => String(pid).includes(needle));
      if (!String(it.name || "").toLowerCase().includes(needle) && !pidMatch) return false;
    }
    if (memResource === "optional") {
      if (it.category !== "optional") return false;
      if (memMinMb > 0 && it.ram_mb < memMinMb && it.vram_mb < memMinMb) return false;
    } else if (memResource === "vram") {
      if (it.vram_mb + it.vram_shared_mb <= 0) return false;
      if (memMinMb > 0 && it.vram_mb < memMinMb) return false;
    } else if (memResource === "ram") {
      if (it.ram_mb <= 0 || (memMinMb > 0 && it.ram_mb < memMinMb)) return false;
    } else if (memMinMb > 0 && it.ram_mb < memMinMb && it.vram_mb < memMinMb) {
      return false;
    }
    return true;
  });

  filtered.sort((a, b) => {
    if (memSort === "vram") return b.vram_mb - a.vram_mb || b.vram_shared_mb - a.vram_shared_mb || b.ram_mb - a.ram_mb;
    if (memSort === "cpu") return b.cpu_pct - a.cpu_pct || b.ram_mb - a.ram_mb;
    if (memSort === "total") return b.ram_mb + b.vram_mb - (a.ram_mb + a.vram_mb) || b.cpu_pct - a.cpu_pct;
    return b.ram_mb - a.ram_mb || b.vram_mb - a.vram_mb || b.cpu_pct - a.cpu_pct;
  });
  return filtered;
}

function getAllOptionalGrouped(procs) {
  const saved = { memGroup, memResource, memMinMb, memQuery, memSort };
  memGroup = true;
  memResource = "optional";
  memMinMb = 0;
  memQuery = "";
  memSort = "total";
  const opt = filterProcessesClient(procs || []);
  memGroup = saved.memGroup;
  memResource = saved.memResource;
  memMinMb = saved.memMinMb;
  memQuery = saved.memQuery;
  memSort = saved.memSort;
  return opt;
}

function showCloseFeedback(msg, isError = false) {
  const el = document.getElementById("mem-close-feedback");
  if (!el) return;
  el.textContent = msg;
  el.style.color = isError ? "var(--error)" : "var(--success)";
  el.classList.remove("hidden");
  setTimeout(() => el.classList.add("hidden"), 7000);
}

async function closeTargetsSafe(targets) {
  if (!targets || !targets.length) return;
  const totalRam = targets.reduce((a, t) => a + Number(t.ram_mb || 0), 0);
  const totalVram = targets.reduce((a, t) => a + Number(t.vram_mb || 0), 0);

  if (!isLive || !isLocalOrigin) {
    targets.forEach((t) => {
      previewDismissedKeys.add(memGroup ? String(t.name || "").toLowerCase() : `pid:${t.pids[0]}`);
    });
    showCloseFeedback(
      `Simulacao Preview: ${targets.length} item(ns) (~${formatMb(totalRam)} RAM, ~${formatMb(totalVram)} VRAM). Abra :8765 para fechar no Windows.`
    );
    renderMemoryInspector(lastStateRendered, true);
    return;
  }

  let closedCount = 0;
  let freedRam = 0;
  let freedVram = 0;
  let lastMsg = "";
  for (const t of targets) {
    try {
      const res = await monitorFetch(`${API_BASE}/api/processes/close`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ app_name: t.name, pids: t.pids })
      });
      const data = await res.json();
      if (!res.ok) {
        lastMsg = data.detail || "Falha ao encerrar";
        continue;
      }
      closedCount += (data.closed_pids || []).length;
      freedRam += Number(data.freed_ram_mb || 0);
      freedVram += Number(data.freed_vram_mb || 0);
      lastMsg = data.message;
    } catch (_err) {
      lastMsg = "Erro de conexao com servidor local";
    }
  }

  if (closedCount > 0) {
    showCloseFeedback(`Fechado (${closedCount} PIDs): ~${formatMb(freedRam)} RAM e ~${formatMb(freedVram)} VRAM liberados`);
    await tryLive();
  } else if (lastMsg) {
    showCloseFeedback(lastMsg, true);
  }
}

function renderMemoryInspector(s, force = false) {
  if ((memFreeze || pendingCloseKey || pendingBatchConfirm) && !force) return;
  const totalRamMb = Math.max(1024, (s.ramTotal || 15.9) * 1024);
  const vramTotal = s.vramTotal || 8176;

  const vramPctLabel = Math.min(100, Math.max(0, (s.vramUsed / vramTotal) * 100)).toFixed(1);
  document.getElementById("mem-total-ram").textContent = `${s.ramUsed.toFixed(1)} / ${(s.ramTotal || 15.9).toFixed(1)} GB (${s.ramPct}%)`;
  document.getElementById("mem-total-vram").textContent = `${s.vramUsed} / ${vramTotal} MB (${vramPctLabel}%)`;

  const allGrouped = (() => {
    const prevGroup = memGroup;
    const prevRes = memResource;
    const prevMin = memMinMb;
    const prevQ = memQuery;
    const prevSort = memSort;
    memGroup = true;
    memResource = "all";
    memMinMb = 0;
    memQuery = "";
    memSort = "ram";
    const byRam = filterProcessesClient(s.procs || []);
    memSort = "vram";
    const byVram = filterProcessesClient(s.procs || []);
    memGroup = prevGroup;
    memResource = prevRes;
    memMinMb = prevMin;
    memQuery = prevQ;
    memSort = prevSort;
    return { topRam: byRam[0], topVram: byVram[0] };
  })();

  document.getElementById("mem-top-ram").textContent = allGrouped.topRam
    ? `Maior: ${allGrouped.topRam.name} (${formatMb(allGrouped.topRam.ram_mb)})`
    : "Maior: --";
  document.getElementById("mem-top-vram").textContent =
    allGrouped.topVram && allGrouped.topVram.vram_mb > 0
      ? `Maior: ${allGrouped.topVram.name} (${formatMb(allGrouped.topVram.vram_mb)})`
      : "Maior: nenhum consumidor VRAM";

  const optionalList = getAllOptionalGrouped(s.procs || []);
  document.getElementById("mem-opt-count").textContent = String(optionalList.length);
  const optBanner = document.getElementById("mem-opt-banner");
  const optBtn = document.getElementById("mem-close-all-opt");
  if (optionalList.length > 0) {
    const optRam = optionalList.reduce((a, r) => a + r.ram_mb, 0);
    const optVram = optionalList.reduce((a, r) => a + r.vram_mb, 0);
    const names = optionalList.slice(0, 4).map((o) => o.name.replace(/\.exe$/i, "")).join(", ");
    document.getElementById("mem-opt-text").textContent =
      `${optionalList.length} app(s) consumindo ~${formatMb(optRam)} RAM + ~${formatMb(optVram)} VRAM (${names}${optionalList.length > 4 ? "..." : ""})`;
    optBtn.textContent = pendingBatchConfirm
      ? `Confirmar fechar ${optionalList.length} apps?`
      : `Fechar ${optionalList.length} Opcionais`;
    optBtn.style.borderColor = pendingBatchConfirm ? "var(--error)" : "var(--warning)";
    optBtn.style.color = pendingBatchConfirm ? "var(--error)" : "var(--foreground)";
    optBanner.classList.remove("hidden");
    optBanner.classList.add("flex");
  } else {
    optBanner.classList.add("hidden");
    optBanner.classList.remove("flex");
  }

  const rows = filterProcessesClient(s.procs || []);
  const sumRamMb = rows.reduce((acc, r) => acc + r.ram_mb, 0);
  const sumVramMb = rows.reduce((acc, r) => acc + r.vram_mb, 0);

  document.getElementById("mem-filter-summary").textContent = `${rows.length} ${rows.length === 1 ? "item" : "itens"}`;
  document.getElementById("mem-filter-totals").textContent = `Soma filtrada: ${formatMb(sumRamMb)} RAM · ${formatMb(sumVramMb)} VRAM`;

  const listEl = document.getElementById("mem-process-list");
  const hash = JSON.stringify(rows.slice(0, 40)) + `|${memGroup}|${pendingCloseKey}`;
  if (hash === lastMemHash && !force) return;
  lastMemHash = hash;

  if (!rows.length) {
    listEl.innerHTML = `<div class="p-4 rounded-xl border border-[var(--border)] bg-[var(--content)] text-[var(--muted-foreground)]">Nenhum processo encontrado com o filtro atual.</div>`;
    return;
  }

  listEl.innerHTML = rows
    .slice(0, 40)
    .map((it) => {
      const ramRestricted = it.ram_mb <= 0 && (it.vram_mb > 0 || it.vram_shared_mb > 0);
      const ramPctBar = ramRestricted ? 0 : Math.max(3, Math.min(100, (it.ram_mb / totalRamMb) * 100 * 2.5));
      const vramPctBar = it.vram_mb > 0 ? Math.max(3, Math.min(100, (it.vram_mb / vramTotal) * 100 * 2.5)) : 0;
      const pidBadge =
        it.process_count > 1
          ? `<button type="button" data-drill="${escapeHtml(it.name)}" class="px-1.5 py-0.5 rounded bg-[var(--card)] border border-[var(--border)] hover:border-[var(--primary)] text-[var(--primary)] cursor-pointer shrink-0" title="Clique para filtrar os ${it.process_count} PIDs separados">${it.process_count}x PIDs</button>`
          : `<span class="text-[var(--muted-foreground)] shrink-0">PID ${it.pids[0]}</span>`;
      const catBadge =
        it.category === "optional"
          ? `<span class="px-1.5 py-0.5 rounded border border-[var(--warning)] text-[var(--warning)] shrink-0" title="${escapeHtml(it.category_reason)}">2º Plano</span>`
          : it.category === "protected"
          ? `<span class="px-1.5 py-0.5 rounded border border-[var(--border)] text-[var(--muted-foreground)] shrink-0" title="${escapeHtml(it.category_reason)}">Sistema</span>`
          : "";
      const sharedHint = it.vram_shared_mb > 0.5 ? ` <span class="text-[var(--muted-foreground)]">(+${Math.round(it.vram_shared_mb)} comp)</span>` : "";
      const isConfirming = pendingCloseKey === it.key;
      const actionHtml = !it.canClose
        ? `<span class="text-[var(--muted-foreground)] block text-right">Protegido</span>`
        : `<button type="button" data-close-key="${escapeHtml(it.key)}" class="px-2.5 py-1 rounded-lg border ${
            isConfirming
              ? "border-[var(--error)] text-[var(--error)] font-bold bg-[var(--card)]"
              : "border-[var(--border)] bg-[var(--card)] hover:border-[var(--error)] text-[var(--foreground)]"
          } cursor-pointer whitespace-nowrap">${isConfirming ? "Confirmar?" : "Fechar"}</button>`;

      return `<div class="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_145px_185px_64px_112px] gap-3 items-center px-3 py-2.5 rounded-xl bg-[var(--content)] border border-[var(--border)]">
        <div class="flex items-center gap-2 min-w-0">
          <strong class="truncate text-[var(--foreground)]" title="${escapeHtml(it.category_reason)}">${escapeHtml(it.name)}</strong>
          ${catBadge}
          ${pidBadge}
        </div>
        <div class="min-w-0">
          <div class="flex justify-between gap-2 text-xs">
            <span class="md:hidden text-[var(--muted-foreground)]">RAM</span>
            <strong class="${ramRestricted ? "text-[var(--muted-foreground)]" : "text-[var(--chart-4)]"}">${ramRestricted ? "Protegida (Adm)" : formatMb(it.ram_mb)}</strong>
          </div>
          <div class="h-1.5 rounded-full bg-[var(--card)] mt-1 overflow-hidden">
            <div class="h-full rounded-full bg-[var(--chart-4)] transition-all duration-300" style="width:${ramPctBar}%"></div>
          </div>
        </div>
        <div class="min-w-0">
          <div class="flex justify-between gap-1 text-xs whitespace-nowrap">
            <span class="md:hidden text-[var(--muted-foreground)]">VRAM</span>
            <span><strong class="${it.vram_mb > 150 ? "text-[var(--chart-2)]" : "text-[var(--chart-1)]"}">${formatMb(it.vram_mb)}</strong>${sharedHint}</span>
          </div>
          <div class="h-1.5 rounded-full bg-[var(--card)] mt-1 overflow-hidden">
            <div class="h-full rounded-full transition-all duration-300" style="width:${vramPctBar}%;background:${it.vram_mb > 250 ? "var(--chart-2)" : "var(--chart-1)"}"></div>
          </div>
        </div>
        <div class="text-right font-semibold ${it.cpu_pct > 25 ? "text-[var(--chart-2)]" : "text-[var(--foreground)]"}">${it.cpu_pct.toFixed(1)}%</div>
        <div class="text-right">${actionHtml}</div>
      </div>`;
    })
    .join("");
}

function setArc(id, pct) {
  const el = document.getElementById(id);
  if (!el) return;
  el.style.strokeDashoffset = (
    CIRC *
    (1 - Math.max(0, Math.min(100, pct || 0)) / 100)
  ).toFixed(2);
}

function upsertMeterGrid(containerId, items) {
  const container = document.getElementById(containerId);
  if (!container) return;
  const keys = items.map((it) => it.label).join("|");
  if (container.dataset.keys !== keys || container.children.length !== items.length) {
    container.dataset.keys = keys;
    container.innerHTML = items
      .map((it) => {
        const clamped = Math.max(4, Math.min(100, it.pct || 0));
        return `<div class="p-2.5 rounded-lg bg-[var(--content)] border border-[var(--border)] min-w-0">
          <div class="flex justify-between gap-2 text-[var(--muted-foreground)] min-w-0">
            <span class="truncate">${escapeHtml(it.label)}</span>
            <strong data-mv class="text-[var(--foreground)] shrink-0 whitespace-nowrap">${escapeHtml(it.value)}</strong>
          </div>
          <div class="h-1.5 rounded-full bg-[var(--card)] mt-1.5 overflow-hidden">
            <div data-mb class="h-full rounded-full transition-all duration-300" style="width:${clamped}%;background:${it.color}"></div>
          </div>
        </div>`;
      })
      .join("");
    return;
  }

  for (let i = 0; i < items.length; i++) {
    const tile = container.children[i];
    const item = items[i];
    const valNode = tile.querySelector("[data-mv]");
    const barNode = tile.querySelector("[data-mb]");
    if (valNode && valNode.textContent !== item.value) {
      valNode.textContent = item.value;
    }
    if (barNode) {
      const clamped = Math.max(4, Math.min(100, item.pct || 0));
      barNode.style.width = `${clamped}%`;
      barNode.style.background = item.color;
    }
  }
}

function renderThreadsEq(cpuPct) {
  const box = document.getElementById("threads-eq");
  if (!box) return;
  if (box.children.length !== 12) {
    box.innerHTML = Array.from(
      { length: 12 },
      (_, i) =>
        `<div title="Thread ${i}" class="thread-bar rounded-t-sm w-full" style="height:10%;background:var(--chart-3)"></div>`
    ).join("");
  }
  let peak = 0;
  for (let i = 0; i < 12; i++) {
    const wave = Math.sin(performance.now() / 450 + i * 0.7) * 14;
    const val = Math.max(6, Math.min(100, Math.round(cpuPct + wave)));
    if (val > peak) peak = val;
    const bar = box.children[i];
    bar.style.height = `${val}%`;
    bar.style.background =
      val > 80 ? "var(--chart-1)" : val > 50 ? "var(--chart-2)" : "var(--chart-3)";
    bar.title = `Thread ${i}: ${val}%`;
  }
  document.getElementById("thread-peak").textContent = `Pico Thread: ${String(peak).padStart(
    2,
    "0"
  )}%`;
}

function syncHudPreview(s, bucketDur) {
  const host = document.getElementById("hud-preview");
  if (!host) return;
  const opts = new Set(
    Array.from(document.querySelectorAll(".ov-chk:checked")).map((c) => c.value)
  );
  const hud = [];
  if (opts.has("gpu")) hud.push(["gpu", "GPU", `${s.gpuUtil}% · ${s.gpuTemp}°C`, s.gpuUtil]);
  if (opts.has("fan")) hud.push(["fan", "FAN / W", `${s.gpuFan} RPM · ${s.gpuWatts}W`, s.gpuFanPct]);
  if (opts.has("cpu")) hud.push(["cpu", "CPU", `${s.cpuUtil}% · ${s.cpuMhz} MHz`, s.cpuUtil]);
  if (opts.has("ram")) hud.push(["ram", "RAM", `${s.ramPct}%`, s.ramPct]);

  const optsKey = Array.from(opts).sort().join(",");
  if (optsKey !== lastHudOptsKey) {
    lastHudOptsKey = optsKey;
    const badgeHtml = `<div class="flex items-center gap-2 pr-3 border-r border-[var(--border)] shrink-0">
      <span class="pulse-dot"></span>
      <div id="hud-fan-rotor" class="fan-rotor sm" style="--fan-dur:${bucketDur}"><span class="blade b1"></span><span class="blade b2"></span><span class="blade b3"></span></div>
      <span class="font-bold text-[var(--primary)]">J.A.R.V.I.S.</span>
    </div>`;
    const tilesHtml = hud
      .map(
        ([key, label, val, pct]) => `
        <div class="w-[120px] shrink-0">
          <div class="text-[var(--muted-foreground)]">${label}</div>
          <strong data-hud-val="${key}" class="block truncate">${val}</strong>
          <div class="h-1 rounded-full bg-[var(--content)] mt-1 overflow-hidden"><div data-hud-bar="${key}" class="h-full rounded-full bg-[var(--primary)] transition-all duration-300" style="width:${Math.max(
            6,
            Math.min(100, pct)
          )}%"></div></div>
        </div>`
      )
      .join("");
    const sparkHtml = opts.has("spark")
      ? `<div id="hud-spark" class="flex items-end gap-0.5 h-6 pl-2 border-l border-[var(--border)] shrink-0">${Array.from(
          { length: 10 },
          () => `<span class="w-1.5 rounded-t-sm bg-[var(--primary)]" style="height:20%"></span>`
        ).join("")}</div>`
      : "";
    host.innerHTML = badgeHtml + tilesHtml + sparkHtml;
  }

  const miniFan = document.getElementById("hud-fan-rotor");
  if (miniFan && miniFan.style.getPropertyValue("--fan-dur") !== bucketDur) {
    miniFan.style.setProperty("--fan-dur", bucketDur);
  }

  hud.forEach(([key, _label, val, pct]) => {
    const vEl = host.querySelector(`[data-hud-val="${key}"]`);
    const bEl = host.querySelector(`[data-hud-bar="${key}"]`);
    if (vEl && vEl.textContent !== val) vEl.textContent = val;
    if (bEl) bEl.style.width = `${Math.max(6, Math.min(100, pct))}%`;
  });

  const spark = document.getElementById("hud-spark");
  if (spark) {
    const tail = series.slice(-10);
    for (let i = 0; i < spark.children.length; i++) {
      const pt = tail[i];
      spark.children[i].style.height = `${Math.max(18, pt ? pt.g : 18)}%`;
    }
  }
}

function applyState(s, pushSeries = true) {
  lastStateRendered = s;
  const hwTitle = s.hwSubtitle || "AMD Ryzen 5 5600 · Radeon RX 6600";
  const hwEl = document.getElementById("hw-subtitle");
  if (hwEl && hwEl.textContent !== hwTitle) hwEl.textContent = hwTitle;

  const primaryDisk = s.disks && s.disks[0] ? s.disks[0] : { mount: "C:", percent: 0, free_gb: 0 };
  const diskPct = primaryDisk.percent ?? 0;
  const diskFree = Math.round(primaryDisk.free_gb ?? 0);
  const diskMount = primaryDisk.mount || "C:";

  setArc("arc-gpu", s.gpuUtil);
  document.getElementById("g-util").textContent = `${s.gpuUtil}%`;
  document.getElementById("g-pwr").textContent = `${s.gpuWatts} W`;
  document.getElementById("g-core").textContent = `${s.gpuCore} MHz`;
  document.getElementById("g-mem").textContent = `${s.gpuMem} MHz`;

  document.getElementById("g-temp").textContent = `${s.gpuTemp}°C`;
  document.getElementById("g-fanpct").textContent = `${s.gpuFanPct}%`;
  document.getElementById("g-hot").textContent = `${s.gpuHot}°C`;
  document.getElementById("g-fan").textContent = `${s.gpuFan} RPM`;
  document.getElementById("g-delta").textContent = `${Math.max(0, s.gpuHot - s.gpuTemp)}°C`;

  const rawDur = s.gpuFan > 0 ? Math.max(0.25, Math.min(2.2, 1600 / s.gpuFan)) : 0;
  const bucketDur = rawDur === 0 ? "0s" : `${(Math.round(rawDur * 5) / 5).toFixed(2)}s`;
  if (bucketDur !== lastFanBucket) {
    lastFanBucket = bucketDur;
    ["fan-rotor", "card-fan-1", "card-fan-2", "iso-fan-1", "iso-fan-2"].forEach((id) => {
      const node = document.getElementById(id);
      if (node) node.style.setProperty("--fan-dur", bucketDur);
    });
  }

  setArc("arc-cpu", s.cpuUtil);
  document.getElementById("c-util").textContent = `${s.cpuUtil}%`;
  document.getElementById("c-mhz").textContent = `${s.cpuMhz} MHz`;
  document.getElementById("p-plan").textContent = s.plan;

  setArc("arc-ram", s.ramPct);
  document.getElementById("r-pct").textContent = `${s.ramPct}%`;
  document.getElementById("r-gb").textContent = `${s.ramUsed.toFixed(1)} GB`;
  document.getElementById("g-vram").textContent = `${s.vramUsed} MB`;
  document.getElementById("d-mount").textContent = diskMount;
  document.getElementById("d-free").textContent = `${diskFree} GB`;

  document.getElementById("iso-cpu").textContent =
    s.cpuTemp != null
      ? `${s.cpuUtil}% · ${s.cpuMhz} MHz · ${s.cpuTemp.toFixed(1)}°C`
      : `${s.cpuUtil}% · ${s.cpuMhz} MHz`;
  document.getElementById("iso-gpu").textContent = `${s.gpuTemp}°C / ${s.gpuHot}°C · ${s.gpuWatts} W`;

  document.getElementById("storage-mount").textContent = diskMount;
  document.getElementById("disk-badge").textContent = `${diskPct}% usado · ${diskFree} GB livres`;
  document.getElementById("disk-fill").style.width = `${Math.min(100, Math.max(0, diskPct))}%`;

  const vramTotal = s.vramTotal || 8176;
  const vramPct = Math.min(100, Math.max(0, (s.vramUsed / vramTotal) * 100));
  upsertMeterGrid("amd-front", [
    { label: "Uso GPU", value: `${s.gpuUtil}%`, pct: s.gpuUtil, color: "var(--chart-1)" },
    { label: "Temp Edge", value: `${s.gpuTemp}°C`, pct: (s.gpuTemp / 95) * 100, color: "var(--chart-2)" },
    { label: "VRAM", value: `${s.vramUsed} MB`, pct: vramPct, color: "var(--chart-3)" },
    { label: "Fan / W", value: `${s.gpuFan} · ${s.gpuWatts}W`, pct: s.gpuFanPct, color: "var(--chart-4)" }
  ]);

  upsertMeterGrid("amd-back", [
    { label: "Core Clock", value: `${s.gpuCore} MHz`, pct: (s.gpuCore / 2500) * 100, color: "var(--chart-1)" },
    { label: "Mem Clock", value: `${s.gpuMem} MHz`, pct: (s.gpuMem / 1800) * 100, color: "var(--chart-3)" },
    { label: "Hotspot", value: `${s.gpuHot}°C`, pct: (s.gpuHot / 105) * 100, color: "var(--chart-2)" },
    { label: "Tensao", value: `${s.gpuVolt} mV`, pct: (s.gpuVolt / 1200) * 100, color: "var(--chart-4)" }
  ]);

  upsertMeterGrid("cpu-front", [
    { label: "Uso CPU", value: `${s.cpuUtil}%`, pct: s.cpuUtil, color: "var(--chart-3)" },
    { label: "Clock", value: `${s.cpuMhz} MHz`, pct: (s.cpuMhz / 4450) * 100, color: "var(--chart-4)" },
    { label: "RAM", value: `${s.ramUsed.toFixed(1)} GB`, pct: s.ramPct, color: "var(--chart-4)" },
    {
      label: "Temp CPU",
      value: s.cpuTemp != null ? `${s.cpuTemp.toFixed(1)}°C` : "N/D (LHM)",
      pct: s.cpuTemp != null ? (s.cpuTemp / 95) * 100 : 20,
      color: s.cpuTemp != null ? "var(--chart-2)" : "var(--muted-foreground)"
    }
  ]);

  const diskItems = (s.disks && s.disks.length ? s.disks : [primaryDisk]).map((d) => ({
    label: `Unidade ${d.mount}`,
    value: `${Math.round(d.free_gb)} GB livres (${d.percent}%)`,
    pct: d.percent,
    color: d.percent >= 90 ? "var(--chart-1)" : d.percent >= 80 ? "var(--chart-2)" : "var(--chart-3)"
  }));
  upsertMeterGrid("disks-list", diskItems);

  const procItems =
    s.procs && s.procs.length
      ? s.procs.slice(0, 4).map((p) => ({
          label: `${p.name} (${p.pid})`,
          value: `${p.ram_mb > 0 ? formatMb(p.ram_mb) : "Sist."} · VRAM ${Math.round(p.vram_mb || 0)}M`,
          pct: Math.max(8, ((p.ram_mb + (p.vram_mb || 0) * 2) / totalRamOrDefault(s)) * 100),
          color: (p.vram_mb || 0) > 100 ? "var(--chart-1)" : "var(--chart-3)"
        }))
      : [
          { label: "Carga de Aplicacao", value: `${s.cpuUtil}% CPU`, pct: s.cpuUtil, color: "var(--chart-3)" },
          { label: "Memoria em Uso", value: `${s.ramUsed.toFixed(1)} GB`, pct: s.ramPct, color: "var(--chart-4)" }
        ];
  upsertMeterGrid("proc-preview", procItems);
  renderMemoryInspector(s);

  const greetings = {
    sob_demanda: "Status J.A.R.V.I.S.:",
    manha: "Bom dia, chefe (Manha):",
    tarde: "Boa tarde, chefe (Tarde):",
    noite: "Boa noite, chefe (Noite):"
  };
  const slotTitles = {
    sob_demanda: "Leitura Ao Vivo",
    manha: "Check-in Manha (08h)",
    tarde: "Check-in Tarde (14h)",
    noite: "Check-in Noite (21h)"
  };

  const healthValue = activeBriefing && isLive ? activeBriefing.health_status : s.health;
  const tag = document.getElementById("health-tag");
  tag.textContent = healthValue.toUpperCase();
  tag.style.background =
    healthValue === "critico"
      ? "color-mix(in srgb, var(--error) 20%, transparent)"
      : healthValue === "atencao"
      ? "color-mix(in srgb, var(--warning) 20%, transparent)"
      : "color-mix(in srgb, var(--success) 20%, transparent)";
  tag.style.color =
    healthValue === "critico"
      ? "var(--error)"
      : healthValue === "atencao"
      ? "var(--warning)"
      : "var(--success)";

  document.getElementById("j-slot-label").textContent = slotTitles[currentSlot] || "Resumo";

  const hlHash = `${s.cpuUtil}|${s.gpuTemp}|${s.gpuUtil}|${s.ramPct}`;
  if (hlHash !== lastHeadlineHash) {
    lastHeadlineHash = hlHash;
    document.getElementById("j-headline").innerHTML = [
      `<span class="px-2 py-0.5 rounded bg-[var(--card)] border border-[var(--border)] whitespace-nowrap">CPU ${s.cpuUtil}%</span>`,
      `<span class="px-2 py-0.5 rounded bg-[var(--card)] border border-[var(--border)] whitespace-nowrap">GPU ${s.gpuTemp}°C (${s.gpuUtil}%)</span>`,
      `<span class="px-2 py-0.5 rounded bg-[var(--card)] border border-[var(--border)] whitespace-nowrap">RAM ${s.ramPct}%</span>`
    ].join("");
  }

  const bdHash = `${s.cpuUtil}|${s.cpuMhz}|${s.gpuTemp}|${s.gpuHot}|${s.gpuFan}|${s.gpuWatts}|${diskFree}|${s.plan}`;
  if (bdHash !== lastBreakdownHash) {
    lastBreakdownHash = bdHash;
    document.getElementById("j-breakdown").innerHTML = [
      `<div class="flex items-center justify-between gap-2 p-2 rounded-lg bg-[var(--card)] border border-[var(--border)] min-w-0"><span class="text-[var(--muted-foreground)] f-hud shrink-0">Processador</span><strong class="f-mono text-right truncate flex-1 min-w-0">R5 5600 · ${s.cpuUtil}% · ${s.cpuMhz} MHz</strong></div>`,
      `<div class="flex items-center justify-between gap-2 p-2 rounded-lg bg-[var(--card)] border border-[var(--border)] min-w-0"><span class="text-[var(--muted-foreground)] f-hud shrink-0">Placa de Video</span><strong class="f-mono text-right truncate flex-1 min-w-0">${s.gpuTemp}°C (Hot ${s.gpuHot}°C) · ${s.gpuFan} RPM · ${s.gpuWatts} W</strong></div>`,
      `<div class="flex items-center justify-between gap-2 p-2 rounded-lg bg-[var(--card)] border border-[var(--border)] min-w-0"><span class="text-[var(--muted-foreground)] f-hud shrink-0">Sistema</span><strong class="f-mono text-right truncate flex-1 min-w-0">${escapeHtml(diskMount)} ${diskFree} GB livres · ${escapeHtml(s.plan)}</strong></div>`
    ].join("");
  }

  lastSpeech =
    activeBriefing && isLive
      ? activeBriefing.speech_summary
      : `${greetings[currentSlot]} Ryzen 5 5600 em ${s.cpuUtil}% a ${s.cpuMhz} MHz. RX 6600 em ${s.gpuUtil}%, ${s.gpuTemp} °C (hotspot ${s.gpuHot} °C), fan ${s.gpuFan} RPM e ${s.gpuWatts} W.`;
  const speechNode = document.getElementById("j-speech");
  if (speechNode.textContent !== lastSpeech) speechNode.textContent = lastSpeech;

  const recsList = activeBriefing && isLive ? activeBriefing.recommendations : s.recs;
  const recsHash = JSON.stringify(recsList);
  if (recsHash !== lastRecsHash) {
    lastRecsHash = recsHash;
    document.getElementById("j-recs").innerHTML = (recsList || [])
      .map(
        (r) => `
      <div class="flex items-start gap-2 p-2.5 rounded-lg border border-[var(--warning)] bg-[var(--card)] text-xs f-ui">
        <span class="px-1.5 py-0.5 rounded text-xs f-hud font-bold uppercase shrink-0" style="background:color-mix(in srgb, var(--warning) 18%, transparent);color:var(--warning);">Dica</span>
        <span class="leading-snug">${escapeHtml(r)}</span>
      </div>`
      )
      .join("");
  }

  const filteredAlerts = (s.alerts || []).filter((a) => evFilter === "all" || a.kind === evFilter);
  const evHash = JSON.stringify(filteredAlerts);
  if (evHash !== lastEventsHash) {
    lastEventsHash = evHash;
    document.getElementById("events-preview").innerHTML = filteredAlerts.length
      ? filteredAlerts
          .map(
            (a) =>
              `<div class="p-3 rounded-xl bg-[var(--content)] border border-[var(--border)]"><strong>${escapeHtml(a.title)}</strong><div class="text-[var(--muted-foreground)] mt-0.5">${escapeHtml(a.msg)}</div></div>`
          )
          .join("")
      : `<div class="text-[var(--muted-foreground)]">Nenhum item nesse filtro.</div>`;
  }

  if (pushSeries) {
    series.push({ g: s.gpuUtil, t: s.gpuTemp, c: s.cpuUtil, r: s.ramPct });
    if (series.length > 44) series.shift();
  }

  syncHudPreview(s, bucketDur);
  renderThreadsEq(s.cpuUtil);
}

function snapshotToState(snap, events) {
  const g = snap.gpu || {};
  const planName = snap.power_plan ? snap.power_plan.name || "--" : "--";
  const recs = [];
  if (
    planName.toLowerCase().includes("alto") &&
    (g.utilization_pct ?? 0) < 15 &&
    snap.cpu.utilization_pct < 30
  ) {
    recs.push("PC ocioso em Alto desempenho; Equilibrado reduz consumo e clock minimo.");
  }
  (snap.notes || []).forEach((n) => recs.push(n));

  const formattedEvents = (events || []).map((e) => ({
    kind: e.severity === "info" ? "info" : "alert",
    title: e.title,
    msg: e.message
  }));

  const cpuShort = (snap.cpu.name || "AMD Ryzen 5 5600").replace(/\s+6-Core Processor/i, "");
  const gpuShort = (g.name || "Radeon RX 6600").replace(/^AMD\s+/i, "");

  return {
    hwSubtitle: `${cpuShort} · ${gpuShort}`,
    health:
      (g.temp_edge_c ?? 0) >= 82 || (g.temp_hotspot_c ?? 0) >= 95 ? "critico" : "saudavel",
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
    disks: snap.disks && snap.disks.length ? snap.disks : [{ mount: "C:", percent: 0, free_gb: 0 }],
    plan: planName,
    procs: snap.top_processes || [],
    alerts: formattedEvents.length
      ? formattedEvents
      : [{ kind: "info", title: "Leitura Ao Vivo", msg: `Conectado em ${API_BASE}` }],
    recs: recs.length ? recs : ["Hardware operando dentro dos parametros normais."]
  };
}

function drawHoloChart() {
  const canvas = document.getElementById("proto-chart");
  const ctx = canvas.getContext("2d");
  const css = getComputedStyle(document.documentElement);
  const borderCol = css.getPropertyValue("--border").trim() || "#1e293b";
  const mutedCol = css.getPropertyValue("--muted-foreground").trim() || "#94a3b8";
  const primaryCol = css.getPropertyValue("--primary").trim() || "#3b82f6";
  const colors = {
    g: css.getPropertyValue("--chart-1").trim() || "#60a5fa",
    t: css.getPropertyValue("--chart-2").trim() || "#f59e0b",
    c: css.getPropertyValue("--chart-3").trim() || "#22d3ee",
    r: css.getPropertyValue("--chart-4").trim() || "#34d399"
  };
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  ctx.strokeStyle = borderCol;
  ctx.fillStyle = mutedCol;
  ctx.font = "12px 'JetBrains Mono', monospace";
  [25, 50, 75].forEach((v) => {
    const y = h - (v / 100) * (h - 24) - 12;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
    ctx.fillText(String(v), 6, y - 4);
  });

  scanPhase = (scanPhase + 0.006) % 1;
  const bx = scanPhase * w;
  const grad = ctx.createLinearGradient(bx - 60, 0, bx + 10, 0);
  grad.addColorStop(0, "transparent");
  grad.addColorStop(1, "color-mix(in srgb, " + primaryCol + " 20%, transparent)");
  ctx.fillStyle = grad;
  ctx.fillRect(bx - 60, 0, 70, h);

  if (series.length >= 2) {
    ["r", "c", "t", "g"].forEach((k) => {
      if (!activeSeries.has(k)) return;
      const pts = series.map((p, idx) => ({
        x: (idx / Math.max(1, series.length - 1)) * (w - 30) + 15,
        y: h - (Math.min(100, p[k]) / 100) * (h - 24) - 12
      }));
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) {
        const xc = (pts[i - 1].x + pts[i].x) / 2;
        const yc = (pts[i - 1].y + pts[i].y) / 2;
        ctx.quadraticCurveTo(pts[i - 1].x, pts[i - 1].y, xc, yc);
      }
      const last = pts[pts.length - 1];
      ctx.lineTo(last.x, last.y);
      ctx.shadowColor = colors[k];
      ctx.shadowBlur = 9;
      ctx.strokeStyle = colors[k];
      ctx.lineWidth = 2.4;
      ctx.stroke();

      ctx.shadowBlur = 0;
      ctx.lineTo(last.x, h - 12);
      ctx.lineTo(pts[0].x, h - 12);
      ctx.closePath();
      ctx.globalAlpha = 0.14;
      ctx.fillStyle = colors[k];
      ctx.fill();
      ctx.globalAlpha = 1;

      const pulse = 4 + Math.sin(performance.now() / 220) * 1.6;
      ctx.beginPath();
      ctx.arc(last.x, last.y, pulse, 0, Math.PI * 2);
      ctx.globalAlpha = 0.3;
      ctx.fillStyle = colors[k];
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(last.x, last.y, 3, 0, Math.PI * 2);
      ctx.fillStyle = colors[k];
      ctx.fill();
      ctx.restore();
    });
  }

  if (hoverIdx !== null && series[hoverIdx]) {
    const pt = series[hoverIdx];
    const hx = (hoverIdx / Math.max(1, series.length - 1)) * (w - 30) + 15;
    ctx.strokeStyle = primaryCol;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(hx, 8);
    ctx.lineTo(hx, h - 8);
    ctx.stroke();
    ctx.setLineDash([]);
    const tip = document.getElementById("chart-tip");
    tip.classList.remove("hidden");
    tip.textContent = `GPU ${pt.g}% · ${pt.t}°C · CPU ${pt.c}% · RAM ${pt.r}%`;
  }
  requestAnimationFrame(drawHoloChart);
}

function applyManualLab() {
  manualLab = true;
  isLive = false;
  activeBriefing = null;
  const g = Number(document.getElementById("lab-gpu").value);
  const t = Number(document.getElementById("lab-temp").value);
  const c = Number(document.getElementById("lab-cpu").value);
  document.getElementById("lab-gpu-val").textContent = `${g}%`;
  document.getElementById("lab-temp-val").textContent = `${t}°C`;
  document.getElementById("lab-cpu-val").textContent = `${c}%`;
  document.getElementById("mode-badge").textContent = "SIMULADOR MANUAL";
  const hot = Math.min(106, Math.round(t + (g > 70 ? 28 : 10)));
  applyState({
    ...SCENARIOS.gaming,
    health: t >= 82 || hot >= 98 ? "critico" : t >= 70 ? "atencao" : "saudavel",
    gpuUtil: g,
    gpuTemp: t,
    gpuHot: hot,
    gpuFan: t < 50 ? 0 : Math.round(900 + t * 18),
    gpuFanPct: t < 50 ? 0 : Math.min(100, Math.round(t * 0.9)),
    gpuCore: Math.round(180 + g * 22),
    gpuWatts: Math.round(12 + g * 1.05),
    cpuUtil: c,
    cpuMhz: Math.round(3200 + c * 12),
    alerts: [
      {
        kind: t >= 82 ? "alert" : "info",
        title: "Carga Manual",
        msg: `GPU ${g}% a ${t}°C (Hotspot ${hot}°C) e CPU ${c}%.`
      }
    ],
    recs: [
      t >= 82
        ? "Temperatura alta simulada: alerta termico dispararia apos 14s."
        : "Parametros dentro da faixa segura."
    ]
  });
}

function restartSimTimer() {
  if (simTimer) clearInterval(simTimer);
  if (pollMs <= 0) return;
  simTimer = setInterval(() => {
    if (isLive || manualLab) return;
    const b = SCENARIOS[currentScen];
    const j = (n, s) => Math.max(0, Math.round(n + (Math.random() - 0.5) * s));
    applyState({
      ...b,
      cpuUtil: Number(
        Math.max(1, Math.min(99, b.cpuUtil + (Math.random() - 0.5) * 4)).toFixed(1)
      ),
      gpuUtil: Math.min(100, j(b.gpuUtil, 4)),
      gpuTemp: j(b.gpuTemp, 2),
      gpuHot: j(b.gpuHot, 2)
    });
  }, pollMs);
}

function totalRamOrDefault(s) {
  return Math.max(1024, (s.ramTotal || 15.9) * 1024);
}

function syncModeButtons() {
  const liveBtn = document.getElementById("btn-live");
  liveBtn.style.background = isLive ? "var(--primary)" : "transparent";
  liveBtn.style.color = isLive ? "var(--primary-foreground)" : "var(--foreground)";
  document.querySelectorAll(".scen-btn").forEach((b) => {
    const active = !isLive && !manualLab && b.dataset.scen === currentScen;
    b.style.background = active ? "var(--primary)" : "transparent";
    b.style.color = active ? "var(--primary-foreground)" : "var(--foreground)";
  });
}

async function hydrateHistory() {
  if (!MONITOR_TOKEN) return;
  try {
    const res = await monitorFetch(`${API_BASE}/api/history?minutes=5`);
    if (!res.ok) return;
    const rows = await res.json();
    if (!Array.isArray(rows) || rows.length < 2) return;
    series.length = 0;
    rows.slice(-44).forEach((r) => {
      series.push({
        g: r.gpu?.utilization_pct ?? 0,
        t: r.gpu?.temp_edge_c ?? 0,
        c: r.cpu?.utilization_pct ?? 0,
        r: r.memory?.percent ?? 0
      });
    });
  } catch (_e) {}
}

async function tryLive() {
  if (!MONITOR_TOKEN) {
    isLive = false;
    syncModeButtons();
    return false;
  }
  try {
    const [statusRes, evRes] = await Promise.all([
      monitorFetch(`${API_BASE}/api/status`),
      monitorFetch(`${API_BASE}/api/events?limit=8`).catch(() => null)
    ]);
    if (!statusRes.ok) throw new Error("status failed");
    const snap = await statusRes.json();
    const events = evRes && evRes.ok ? await evRes.json() : [];

    isLive = true;
    manualLab = false;
    syncModeButtons();

    const badge = document.getElementById("mode-badge");
    badge.textContent = wsConnected ? "AO VIVO · WS (:8765)" : "AO VIVO · PC (:8765)";
    badge.title = `Conectado em ${API_BASE}`;

    lastLiveState = snapshotToState(snap, events);
    applyState(lastLiveState);
    return true;
  } catch (_e) {
    if (!wsConnected) {
      isLive = false;
      syncModeButtons();
      const badge = document.getElementById("mode-badge");
      badge.textContent = `PREVIEW · ${SCENARIOS[currentScen].label.toUpperCase()}`;
      badge.title = "Servidor :8765 indisponivel; exibindo preview visual.";
    }
    return false;
  }
}

function connectWs() {
  if (!MONITOR_TOKEN) return;
  if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) return;
  try {
    ws = new WebSocket(WS_URL);
    ws.onopen = () => {
      wsConnected = true;
      if (isLive) {
        const badge = document.getElementById("mode-badge");
        badge.textContent = "AO VIVO · WS (:8765)";
        badge.title = `WebSocket ativo em ${WS_URL}`;
      }
    };
    ws.onmessage = (ev) => {
      try {
        const payload = JSON.parse(ev.data);
        if (!payload.snapshot) return;
        lastLiveState = snapshotToState(payload.snapshot, payload.events || []);
        if (isLive && !manualLab && pollMs > 0) {
          applyState(lastLiveState);
        }
      } catch (_err) {}
    };
    ws.onclose = () => {
      wsConnected = false;
      setTimeout(() => {
        if (isLive) connectWs();
      }, 3000);
    };
  } catch (_e) {
    wsConnected = false;
  }
}

function startLiveLoop() {
  isLive = true;
  manualLab = false;
  activeBriefing = null;
  syncModeButtons();
  if (lastLiveState) applyState(lastLiveState, false);
  connectWs();
  tryLive();
  if (liveTimer) clearInterval(liveTimer);
  liveTimer = setInterval(() => {
    if (isLive && !wsConnected && pollMs > 0) tryLive();
  }, Math.max(900, pollMs || 1800));
}

async function triggerSlotBriefing(slot) {
  currentSlot = slot;
  if (!isLive) {
    applyState(SCENARIOS[currentScen], false);
    return;
  }
  try {
    let res = null;
    if (isLocalOrigin) {
      res = await monitorFetch(`${API_BASE}/api/jarvis/simulate-check/${slot}`, { method: "POST" });
    } else {
      res = await monitorFetch(`${API_BASE}/api/jarvis/briefing?slot=${slot}`);
    }
    if (res && res.ok) {
      activeBriefing = await res.json();
      if (briefingTimer) clearTimeout(briefingTimer);
      briefingTimer = setTimeout(() => {
        activeBriefing = null;
        currentSlot = "sob_demanda";
      }, 15000);
      await tryLive();
    }
  } catch (_e) {
    tryLive();
  }
}

document.querySelectorAll(".tilt-surface").forEach((el) => {
  el.addEventListener("mousemove", (e) => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / Math.max(1, r.width);
    const py = (e.clientY - r.top) / Math.max(1, r.height);
    el.style.transform = `perspective(950px) rotateX(${((0.5 - py) * 7).toFixed(
      2
    )}deg) rotateY(${((px - 0.5) * 9).toFixed(2)}deg) translateZ(6px)`;
    el.style.setProperty("--gx", `${(px * 100).toFixed(1)}%`);
    el.style.setProperty("--gy", `${(py * 100).toFixed(1)}%`);
    el.style.setProperty("--glare-op", "1");
  });
  el.addEventListener("mouseleave", () => {
    el.style.transform = "";
    el.style.setProperty("--glare-op", "0");
  });
});

document.querySelectorAll(".flip-scene").forEach((scene) => {
  const card = scene.querySelector(".flip-card");
  scene.addEventListener("click", () => card && card.classList.toggle("flipped"));
  scene.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      card && card.classList.toggle("flipped");
    }
  });
});

function switchTab(name) {
  document.querySelectorAll(".tab-view").forEach((v) => {
    const on = v.id === `tab-${name}`;
    v.classList.toggle("hidden", !on);
    v.classList.remove("anim-enter");
    if (on) {
      void v.offsetWidth;
      v.classList.add("anim-enter");
    }
  });
  document.querySelectorAll(".tab-btn").forEach((b) => {
    const on = b.dataset.tab === name;
    b.style.background = on ? "var(--primary)" : "var(--card)";
    b.style.color = on ? "var(--primary-foreground)" : "var(--foreground)";
    b.style.borderColor = on ? "var(--primary)" : "var(--border)";
  });
}

document.querySelectorAll(".series-chip").forEach((ch) =>
  ch.addEventListener("click", () => {
    const k = ch.dataset.s;
    if (activeSeries.has(k) && activeSeries.size > 1) activeSeries.delete(k);
    else activeSeries.add(k);
    ch.style.opacity = activeSeries.has(k) ? "1" : "0.4";
  })
);

const pCanvas = document.getElementById("proto-chart");
pCanvas.addEventListener("mousemove", (e) => {
  const r = pCanvas.getBoundingClientRect();
  const frac = Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width)));
  hoverIdx = Math.min(series.length - 1, Math.round(frac * (series.length - 1)));
});
pCanvas.addEventListener("mouseleave", () => {
  hoverIdx = null;
  document.getElementById("chart-tip").classList.add("hidden");
});

document.querySelectorAll(".ov-pos").forEach((btn) =>
  btn.addEventListener("click", () => {
    const stage = document.getElementById("ov-stage");
    const pos = btn.dataset.pos;
    stage.className =
      "min-h-[250px] p-6 rounded-2xl border border-dashed border-[var(--border)] bg-[var(--content)] flex transition-all duration-300 " +
      (pos === "center"
        ? "items-center justify-center"
        : pos === "top"
        ? "items-start justify-center"
        : "items-end justify-end");
    document
      .querySelectorAll(".ov-pos")
      .forEach((b) => (b.style.borderColor = b === btn ? "var(--primary)" : "var(--border)"));
  })
);

document.querySelectorAll(".ev-filter").forEach((btn) =>
  btn.addEventListener("click", () => {
    evFilter = btn.dataset.ev;
    document
      .querySelectorAll(".ev-filter")
      .forEach((b) => (b.style.borderColor = b === btn ? "var(--primary)" : "var(--border)"));
    applyState(isLive && lastLiveState ? lastLiveState : SCENARIOS[currentScen], false);
  })
);

document.querySelectorAll(".tab-btn").forEach((b) =>
  b.addEventListener("click", () => switchTab(b.dataset.tab))
);

document.querySelectorAll(".jump-tab").forEach((b) =>
  b.addEventListener("click", () => switchTab(b.dataset.jumpTab))
);

function syncMemFilterButtons() {
  document.querySelectorAll(".mem-res-btn").forEach((b) => {
    const active = b.dataset.res === memResource;
    b.style.background = active ? "var(--primary)" : "transparent";
    b.style.color = active ? "var(--primary-foreground)" : "var(--foreground)";
  });
}

document.querySelectorAll(".mem-res-btn").forEach((b) =>
  b.addEventListener("click", () => {
    memResource = b.dataset.res;
    if (memResource === "vram" && memSort === "ram") {
      memSort = "vram";
      document.getElementById("mem-sort").value = "vram";
    } else if (memResource === "ram" && memSort === "vram") {
      memSort = "ram";
      document.getElementById("mem-sort").value = "ram";
    }
    syncMemFilterButtons();
    renderMemoryInspector(lastStateRendered, true);
  })
);

document.getElementById("mem-search").addEventListener("input", (e) => {
  memQuery = e.target.value;
  renderMemoryInspector(lastStateRendered, true);
});

document.getElementById("mem-sort").addEventListener("change", (e) => {
  memSort = e.target.value;
  renderMemoryInspector(lastStateRendered, true);
});

document.getElementById("mem-min").addEventListener("change", (e) => {
  memMinMb = Number(e.target.value || 0);
  renderMemoryInspector(lastStateRendered, true);
});

document.getElementById("mem-group").addEventListener("change", (e) => {
  memGroup = e.target.checked;
  renderMemoryInspector(lastStateRendered, true);
});

document.getElementById("mem-freeze").addEventListener("change", (e) => {
  memFreeze = e.target.checked;
  if (!memFreeze) renderMemoryInspector(lastStateRendered, true);
});

document.getElementById("mem-clear").addEventListener("click", () => {
  memResource = "all";
  memSort = "ram";
  memMinMb = 0;
  memQuery = "";
  memGroup = true;
  memFreeze = false;
  pendingCloseKey = "";
  pendingBatchConfirm = false;
  previewDismissedKeys.clear();
  document.getElementById("mem-search").value = "";
  document.getElementById("mem-sort").value = "ram";
  document.getElementById("mem-min").value = "0";
  document.getElementById("mem-group").checked = true;
  document.getElementById("mem-freeze").checked = false;
  syncMemFilterButtons();
  renderMemoryInspector(lastStateRendered, true);
});

document.getElementById("mem-close-all-opt").addEventListener("click", () => {
  const targets = getAllOptionalGrouped(lastStateRendered.procs || []);
  if (!targets.length) return;
  if (!pendingBatchConfirm) {
    pendingBatchConfirm = true;
    renderMemoryInspector(lastStateRendered, true);
    if (pendingBatchTimer) clearTimeout(pendingBatchTimer);
    pendingBatchTimer = setTimeout(() => {
      pendingBatchConfirm = false;
      renderMemoryInspector(lastStateRendered, true);
    }, 5000);
    return;
  }
  pendingBatchConfirm = false;
  if (pendingBatchTimer) clearTimeout(pendingBatchTimer);
  closeTargetsSafe(targets);
});

document.getElementById("mem-process-list").addEventListener("click", (e) => {
  const drillBtn = e.target.closest("[data-drill]");
  if (drillBtn) {
    memQuery = drillBtn.dataset.drill;
    memGroup = false;
    document.getElementById("mem-search").value = memQuery;
    document.getElementById("mem-group").checked = false;
    renderMemoryInspector(lastStateRendered, true);
    return;
  }

  const closeBtn = e.target.closest("[data-close-key]");
  if (!closeBtn) return;
  const key = closeBtn.dataset.closeKey;
  if (pendingCloseKey !== key) {
    pendingCloseKey = key;
    renderMemoryInspector(lastStateRendered, true);
    if (pendingCloseTimer) clearTimeout(pendingCloseTimer);
    pendingCloseTimer = setTimeout(() => {
      pendingCloseKey = "";
      renderMemoryInspector(lastStateRendered, true);
    }, 5000);
    return;
  }

  pendingCloseKey = "";
  if (pendingCloseTimer) clearTimeout(pendingCloseTimer);
  const currentRows = filterProcessesClient(lastStateRendered.procs || []);
  const target = currentRows.find((r) => r.key === key);
  if (target) closeTargetsSafe([target]);
});

document.querySelectorAll(".scen-btn").forEach((b) =>
  b.addEventListener("click", () => {
    isLive = false;
    manualLab = false;
    activeBriefing = null;
    currentScen = b.dataset.scen;
    syncModeButtons();
    const badge = document.getElementById("mode-badge");
    badge.textContent = `PREVIEW · ${SCENARIOS[currentScen].label.toUpperCase()}`;
    badge.title = "Modo visual de simulacao (nao altera configuracoes do Windows).";
    applyState(SCENARIOS[currentScen]);
  })
);

document
  .querySelectorAll(".slot-btn")
  .forEach((b) => b.addEventListener("click", () => triggerSlotBriefing(b.dataset.slot)));

document.querySelectorAll(".ov-chk").forEach((c) =>
  c.addEventListener("change", () =>
    applyState(isLive && lastLiveState ? lastLiveState : SCENARIOS[currentScen], false)
  )
);

document.getElementById("btn-live").addEventListener("click", startLiveLoop);
document
  .getElementById("toggle-lab")
  .addEventListener("click", () => document.getElementById("stress-lab").classList.toggle("hidden"));
document.getElementById("reset-lab").addEventListener("click", () => {
  manualLab = false;
  startLiveLoop();
});
["lab-gpu", "lab-temp", "lab-cpu"].forEach((id) =>
  document.getElementById(id).addEventListener("input", () => {
    applyManualLab();
    syncModeButtons();
  })
);

document.getElementById("poll-rate").addEventListener("change", (e) => {
  pollMs = Number(e.target.value);
  restartSimTimer();
  if (isLive && pollMs > 0) startLiveLoop();
});

document.getElementById("speak-btn").addEventListener("click", () => {
  if (!("speechSynthesis" in window) || !lastSpeech) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(lastSpeech);
  u.lang = "pt-BR";
  u.rate = 1.04;
  window.speechSynthesis.speak(u);
});

document.getElementById("toggle-iso-angle").addEventListener("click", (e) => {
  const board = document.getElementById("iso-board");
  const angled = board.classList.toggle("iso-angled");
  e.currentTarget.textContent = angled ? "Vista Frontal" : "Vista 3D Suave";
});

switchTab("overview");
syncMemFilterButtons();
applyState(SCENARIOS[currentScen], false);
syncModeButtons();
requestAnimationFrame(drawHoloChart);
restartSimTimer();
hydrateHistory().then(startLiveLoop);
