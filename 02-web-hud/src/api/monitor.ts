export interface MonitorCpuMetrics {
  name: string;
  logical_cores: number;
  utilization_pct: number;
  current_mhz: number | null;
  max_mhz: number | null;
  temp_c: number | null;
  temp_source: string;
  power_watts: number | null;
}

export interface MonitorGpuMetrics {
  available: boolean;
  source: string;
  name: string;
  memory_type: string | null;
  vram_total_mb: number | null;
  vram_used_mb: number | null;
  vram_percent: number | null;
  utilization_pct: number | null;
  memory_activity_pct: number | null;
  temp_edge_c: number | null;
  temp_hotspot_c: number | null;
  fan_rpm: number | null;
  fan_pct: number | null;
  core_clock_mhz: number | null;
  mem_clock_mhz: number | null;
  voltage_mv: number | null;
  power_watts: number | null;
}

export interface MonitorMemoryMetrics {
  total_gb: number;
  used_gb: number;
  available_gb: number;
  percent: number;
}

export interface MonitorDiskMetrics {
  mount: string;
  total_gb: number;
  used_gb: number;
  free_gb: number;
  percent: number;
}

export interface MonitorPowerPlanInfo {
  guid: string;
  name: string;
  available_plans: Array<{ guid: string; name: string }>;
}

export interface MonitorRawProcess {
  pid: number;
  name: string;
  ram_mb: number;
  vram_mb: number;
  vram_shared_mb: number;
  cpu_pct: number;
}

export interface MonitorTelemetrySnapshot {
  timestamp: string;
  uptime_seconds: number;
  cpu: MonitorCpuMetrics;
  gpu: MonitorGpuMetrics;
  memory: MonitorMemoryMetrics;
  disks: MonitorDiskMetrics[];
  chassis_fans: Array<{ name: string; rpm: number }>;
  power_plan: MonitorPowerPlanInfo;
  top_processes?: MonitorRawProcess[];
  lhm_connected: boolean;
  notes: string[];
}

export interface MonitorProcessItem {
  key: string;
  name: string;
  pids: number[];
  process_count: number;
  ram_mb: number;
  vram_mb: number;
  vram_shared_mb: number;
  cpu_pct: number;
  category: "optional" | "app" | "protected";
  category_reason: string;
  can_close: boolean;
}

export interface MonitorProcessesResponse {
  total_ram_gb: number;
  used_ram_gb: number;
  vram_total_mb: number | null;
  vram_used_mb: number | null;
  filtered_ram_mb: number;
  filtered_vram_mb: number;
  optional_count: number;
  optional_ram_mb: number;
  items: MonitorProcessItem[];
}

export interface MonitorWatcherAlert {
  id: string;
  timestamp: string;
  severity: "info" | "warning" | "critical";
  code: string;
  title: string;
  message: string;
  acknowledged: boolean;
}

export interface MonitorBriefing {
  slot: "manha" | "tarde" | "noite" | "sob_demanda";
  generated_at: string;
  health_status: "saudavel" | "atencao" | "critico";
  headline: string;
  speech_summary: string;
  recommendations: string[];
}

export interface MonitorCloseResult {
  closed_pids: number[];
  closed_names: string[];
  skipped: string[];
  freed_ram_mb: number;
  freed_vram_mb: number;
  message: string;
}

export class MonitorOfflineError extends Error {
  constructor(
    message = "jarvis-pc-monitor offline em 127.0.0.1:8765. Execute jarvis-pc-monitor\\iniciar_monitor.bat para telemetria ao vivo."
  ) {
    super(message);
    this.name = "MonitorOfflineError";
  }
}

let cachedMonitorToken: string | null = null;
let monitorTokenPromise: Promise<string> | null = null;

async function fetchMonitorToken(forceRefresh = false): Promise<string> {
  if (cachedMonitorToken && !forceRefresh) {
    return cachedMonitorToken;
  }
  if (monitorTokenPromise && !forceRefresh) {
    return monitorTokenPromise;
  }

  monitorTokenPromise = (async () => {
    let res: Response;
    try {
      res = await fetch("/monitor/", { headers: { Accept: "text/html" } });
    } catch {
      throw new MonitorOfflineError();
    }

    if (!res.ok) {
      throw new MonitorOfflineError();
    }

    const html = await res.text();
    const match = html.match(/<meta\s+name="monitor-token"\s+content="([^"]+)"/i);
    if (!match || !match[1]) {
      throw new MonitorOfflineError("Token de sessão do jarvis-pc-monitor não encontrado.");
    }
    cachedMonitorToken = match[1];
    return cachedMonitorToken;
  })();

  try {
    return await monitorTokenPromise;
  } finally {
    monitorTokenPromise = null;
  }
}

async function monitorRequest<T>(
  path: string,
  opts: { method?: "GET" | "POST"; body?: unknown } = {},
  retried = false
): Promise<T> {
  const token = await fetchMonitorToken(retried);
  const headers: Record<string, string> = {
    Accept: "application/json",
    "X-Monitor-Token": token,
  };
  if (opts.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  let res: Response;
  try {
    res = await fetch(`/monitor${path}`, {
      method: opts.method || "GET",
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    cachedMonitorToken = null;
    throw new MonitorOfflineError();
  }

  if (res.status === 401 && !retried) {
    cachedMonitorToken = null;
    return monitorRequest<T>(path, opts, true);
  }

  if (res.status >= 500 || res.status === 0) {
    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) {
      cachedMonitorToken = null;
      throw new MonitorOfflineError();
    }
  }

  const data = (await res.json().catch(() => null)) as T | { detail?: string } | null;
  if (!res.ok) {
    const detail =
      data && typeof data === "object" && "detail" in data && typeof data.detail === "string"
        ? data.detail
        : `Erro HTTP ${res.status} no monitor`;
    throw new Error(detail);
  }
  if (data === null) {
    throw new MonitorOfflineError();
  }
  return data as T;
}

export const monitorApi = {
  getStatus(): Promise<MonitorTelemetrySnapshot> {
    return monitorRequest<MonitorTelemetrySnapshot>("/api/status");
  },

  getHistory(minutes = 5): Promise<MonitorTelemetrySnapshot[]> {
    return monitorRequest<MonitorTelemetrySnapshot[]>(`/api/history?minutes=${minutes}`);
  },

  getProcesses(
    resource: "all" | "ram" | "vram" | "optional" = "all",
    sortBy: "ram" | "vram" | "cpu" | "total" = "ram",
    limit = 60
  ): Promise<MonitorProcessesResponse> {
    return monitorRequest<MonitorProcessesResponse>(
      `/api/processes?resource=${resource}&sort_by=${sortBy}&limit=${limit}`
    );
  },

  getEvents(): Promise<MonitorWatcherAlert[]> {
    return monitorRequest<MonitorWatcherAlert[]>("/api/events?limit=25");
  },

  ackEvents(): Promise<{ acknowledged: number }> {
    return monitorRequest<{ acknowledged: number }>("/api/events/ack", { method: "POST" });
  },

  getBriefing(slot: "sob_demanda" | "manha" | "tarde" | "noite" = "sob_demanda"): Promise<MonitorBriefing> {
    return monitorRequest<MonitorBriefing>(`/api/jarvis/briefing?slot=${slot}`);
  },

  simulateCheck(slot: "manha" | "tarde" | "noite"): Promise<MonitorBriefing> {
    return monitorRequest<MonitorBriefing>(`/api/jarvis/simulate-check/${slot}`, { method: "POST" });
  },

  closeApp(appName: string): Promise<MonitorCloseResult> {
    return monitorRequest<MonitorCloseResult>("/api/processes/close", {
      method: "POST",
      body: { app_name: appName },
    });
  },

  changePowerPlan(plan: string): Promise<{ ok: boolean; message: string }> {
    return monitorRequest<{ ok: boolean; message: string }>("/api/actions/power-plan", {
      method: "POST",
      body: { plan },
    });
  },
};
