export interface OrganizerConfig {
  allowed_roots: string[];
  state: string;
  in_place_onedrive: boolean;
  cloud_mode: "in_place" | "protect_skip" | string;
  include_empty: boolean;
}

export interface OrganizerPlannedMove {
  source: string;
  destination: string;
  category: string;
  size_bytes: number;
  origin: "local" | "cloud" | string;
  reason: string;
  sha256?: string | null;
  duplicate_of?: string | null;
}

export interface OrganizerCategorySummary {
  category: string;
  count: number;
  total_bytes: number;
  sample_files?: string[];
}

export interface OrganizerGroupFile {
  name: string;
  source: string;
  destination?: string;
  origin: string;
  size_bytes: number;
}

export interface OrganizerGroupSummary {
  group_name: string;
  category: string;
  count: number;
  total_bytes: number;
  files: OrganizerGroupFile[];
}

export interface OrganizerBeforeFile {
  name: string;
  source: string;
  category: string;
  origin: string;
  size_bytes: number;
}

export interface OrganizerDuplicateGroup {
  sha256: string;
  size_bytes: number;
  keeper: string;
  duplicates: string[];
  reclaimable_bytes: number;
}

export interface OrganizerNearDuplicateGroup {
  group_key: string;
  category: string;
  normalized_name: string;
  files: string[];
  total_bytes: number;
}

export interface OrganizerEmptyFile {
  path: string;
  name: string;
  origin: string;
  size_bytes: number;
}

export interface OrganizerProtectedItem {
  path: string;
  name: string;
  reason: string;
  category_tag: string;
}

export interface OrganizerPreviewSummary {
  organizable_count?: number;
  local_count?: number;
  cloud_count?: number;
  duplicate_count?: number;
  duplicate_bytes?: number;
  near_duplicate_groups_count?: number;
  empty_count?: number;
  protected_count?: number;
  total_organizable_bytes?: number;
}

export interface OrganizerPreviewResult {
  roots_scanned: string[];
  destination_dirs: Record<string, string>;
  in_place_onedrive: boolean;
  include_empty: boolean;
  truncated: boolean;
  state: string;
  planned_moves: OrganizerPlannedMove[];
  before_top_files?: OrganizerBeforeFile[];
  groups?: OrganizerGroupSummary[];
  exact_duplicates: OrganizerDuplicateGroup[];
  near_duplicate_groups: OrganizerNearDuplicateGroup[];
  empty_files: OrganizerEmptyFile[];
  protected_items: OrganizerProtectedItem[];
  categories: OrganizerCategorySummary[];
  summary: OrganizerPreviewSummary;
}

export interface OrganizerApplyResult {
  batch_id: string | null;
  moved_count: number;
  total_bytes_moved: number;
  state?: string;
}

export interface OrganizerUndoResult {
  batch_id: string | null;
  reverted_count: number;
  state?: string;
}

export interface OrganizerTrashResult {
  trashed_count: number;
  state?: string;
}

export interface OrganizerHistoryBatch {
  batch_id: string;
  created_at: string;
  status: string;
  moved_count: number;
  reverted_count: number;
  pending_undo_count: number;
  total_bytes: number;
}

export interface OrganizerHistoryResponse {
  batches: OrganizerHistoryBatch[];
  count: number;
}

export interface OrganizerDiskTelemetry {
  drive: string;
  total_gb: number;
  used_gb: number;
  free_gb: number;
  used_pct: number;
  free_pct: number;
  ideal_ceiling_pct: number;
  ideal_ceiling_gb: number;
  headroom_gb: number;
  zone: string;
  alert_80: boolean;
  message: string;
}

export interface OrganizerXraySection {
  section: string;
  size_bytes: number;
  count: number;
  top_items?: string[];
}

export interface OrganizerXrayItem {
  name: string;
  path: string;
  section: string;
  size_bytes: number;
  safety_policy?: string;
}

export interface OrganizerXrayResponse {
  drive?: string;
  scanning: boolean;
  needs_scan?: boolean;
  cached?: boolean;
  scanned_at?: string | null;
  mapped_bytes?: number;
  disk_total_bytes?: number;
  last_error?: string | null;
  sections: OrganizerXraySection[];
  items: OrganizerXrayItem[];
}

export interface OrganizerAppItem {
  name: string;
  publisher: string;
  version?: string;
  category: string;
  app_source?: string;
  size_source?: string;
  estimated_size_mb: number;
}

export interface OrganizerAppsResponse {
  total_count: number;
  categories: Array<{ category: string; count: number }>;
  apps: OrganizerAppItem[];
}

export interface OrganizerEnvAudit {
  onedrive_running: boolean;
  cloud_mode: string;
  in_place_onedrive: boolean;
  total_cloud_placeholders: number;
  shortcut_targets_protected: number;
}

export interface OrganizerWatcherStatus {
  running: boolean;
  paused_by_governor?: string | null;
  cycles: number;
  auto_moved_count: number;
  logs: string[];
}

export interface OrganizerActionPayload {
  paths: string[];
  in_place_onedrive: boolean;
  cloud_mode: string;
  include_empty: boolean;
  confirmed?: boolean;
}

export class OrganizerOfflineError extends Error {
  constructor(message = "Organizador local (127.0.0.1:8775) inacessivel. Inicie o servico jarvis-organizador.") {
    super(message);
    this.name = "OrganizerOfflineError";
  }
}

export class OrganizerGovernorError extends Error {
  state: string;
  retryAfter: number;
  constructor(state: string, retryAfter: number) {
    super(`Operacao pausada pelo governador (${state}). Tente novamente em ${retryAfter}s.`);
    this.name = "OrganizerGovernorError";
    this.state = state;
    this.retryAfter = retryAfter;
  }
}

export class OrganizerApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "OrganizerApiError";
    this.status = status;
  }
}

const ORGANIZER_BASE = (import.meta.env.VITE_ORGANIZER_BASE || "/organizer").replace(/\/$/, "");

let cachedUiToken: string | null = null;
let tokenPromise: Promise<string> | null = null;

/**
 * Busca o meta tag `organizer-token` emitido pelo FastAPI standalone em GET /.
 * Mantem a sessao autenticada via proxy `/organizer` sem expor segredos em codigo.
 */
async function resolveUiToken(forceRefresh = false): Promise<string> {
  if (cachedUiToken && !forceRefresh) return cachedUiToken;
  if (tokenPromise && !forceRefresh) return tokenPromise;

  tokenPromise = (async () => {
    try {
      const resp = await fetch(`${ORGANIZER_BASE}/`, {
        method: "GET",
        cache: "no-store",
      });
      if (!resp.ok) {
        return "";
      }
      const html = await resp.text();
      const match = html.match(/<meta\s+name=["']organizer-token["']\s+content=["']([^"']+)["']/i);
      cachedUiToken = match?.[1] || "";
      return cachedUiToken;
    } catch {
      return "";
    } finally {
      tokenPromise = null;
    }
  })();

  return tokenPromise;
}

export function resetOrganizerTokenCache(): void {
  cachedUiToken = null;
  tokenPromise = null;
}

async function organizerRequest<T>(path: string, init: RequestInit = {}, retried = false): Promise<T> {
  const token = await resolveUiToken();
  const headers = new Headers(init.headers || {});
  if (token && !headers.has("X-Organizer-Token")) {
    headers.set("X-Organizer-Token", token);
  }
  if (init.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  let resp: Response;
  try {
    resp = await fetch(`${ORGANIZER_BASE}${path}`, { ...init, headers });
  } catch {
    throw new OrganizerOfflineError();
  }

  if (resp.status === 401 && !retried) {
    cachedUiToken = null;
    await resolveUiToken(true);
    return organizerRequest<T>(path, init, true);
  }

  let data: Record<string, unknown> | null = null;
  try {
    data = (await resp.json()) as Record<string, unknown>;
  } catch {
    data = null;
  }

  if (
    resp.status === 502 ||
    resp.status === 504 ||
    (data === null && (resp.status >= 500 || resp.status === 0))
  ) {
    throw new OrganizerOfflineError();
  }

  if (resp.status === 503) {
    const govState = String(data?.state || "GAMING/ECO");
    const retryAfter = Number(resp.headers.get("Retry-After") || "60") || 60;
    throw new OrganizerGovernorError(govState, retryAfter);
  }

  if (!resp.ok) {
    let detail = `Erro HTTP ${resp.status}`;
    if (typeof data?.detail === "string" && data.detail.trim()) {
      detail = data.detail;
    } else if (Array.isArray(data?.detail)) {
      const messages = data.detail
        .map((item) =>
          item && typeof item === "object" && "msg" in item
            ? String((item as { msg?: unknown }).msg ?? "")
            : "",
        )
        .filter(Boolean);
      if (messages.length > 0) detail = messages.join(" · ");
    }
    throw new OrganizerApiError(resp.status, detail);
  }

  return data as unknown as T;
}

export const organizerApi = {
  getConfig: () => organizerRequest<OrganizerConfig>("/api/config"),
  preview: (payload: OrganizerActionPayload) =>
    organizerRequest<OrganizerPreviewResult>("/api/organizer/preview", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  apply: (payload: OrganizerActionPayload) =>
    organizerRequest<OrganizerApplyResult>("/api/organizer/apply", {
      method: "POST",
      body: JSON.stringify({ ...payload, confirmed: true }),
    }),
  undo: (batchId: string | null) =>
    organizerRequest<OrganizerUndoResult>("/api/organizer/undo", {
      method: "POST",
      body: JSON.stringify({ batch_id: batchId, confirmed: true }),
    }),
  trash: (paths: string[]) =>
    organizerRequest<OrganizerTrashResult>("/api/organizer/trash", {
      method: "POST",
      body: JSON.stringify({ paths, confirmed: true }),
    }),
  setCloudMode: (mode: "in_place" | "protect_skip") =>
    organizerRequest<{ cloud_mode: string; in_place_onedrive: boolean; env_audit: OrganizerEnvAudit }>(
      "/api/organizer/cloud-mode",
      {
        method: "POST",
        body: JSON.stringify({ mode }),
      },
    ),
  getWatcherStatus: () => organizerRequest<OrganizerWatcherStatus>("/api/organizer/watcher/status"),
  startWatcher: (payload: OrganizerActionPayload) =>
    organizerRequest<OrganizerWatcherStatus>("/api/organizer/watcher/start", {
      method: "POST",
      body: JSON.stringify({ ...payload, confirmed: true }),
    }),
  stopWatcher: () =>
    organizerRequest<OrganizerWatcherStatus>("/api/organizer/watcher/stop", {
      method: "POST",
    }),
  getHistory: (limit = 25) => organizerRequest<OrganizerHistoryResponse>(`/api/organizer/history?limit=${limit}`),
  getDisk: (drive = "C:\\") =>
    organizerRequest<OrganizerDiskTelemetry>(`/api/telemetry/disk?drive=${encodeURIComponent(drive)}`),
  getApps: (limit = 200) => organizerRequest<OrganizerAppsResponse>(`/api/telemetry/apps?limit=${limit}`),
  getEnvironment: () => organizerRequest<OrganizerEnvAudit>("/api/telemetry/environment"),
  getDiskXray: (drive = "C:\\") =>
    organizerRequest<OrganizerXrayResponse>(`/api/telemetry/disk-xray?drive=${encodeURIComponent(drive)}`),
  scanDiskXray: () =>
    organizerRequest<{ started?: boolean; scanning: boolean }>("/api/telemetry/disk-xray/scan", {
      method: "POST",
    }),
};
