import type { PersonaMode } from "@/context/PersonaThemeContext";

export type ComplexityLevel = "LOW" | "NORMAL" | "MEDIUM" | "CRITICAL";

export interface AuthMeResponse {
  username: string;
  role: string;
  authEnabled?: boolean;
}

export interface HealthResponse {
  ok: boolean;
}

export interface ExecutedAction {
  tool: string;
  status: string;
  detail: string;
  data?: Record<string, unknown>;
}

export interface AskRequest {
  persona: PersonaMode;
  message: string;
  complexity: ComplexityLevel;
  sensitive: boolean;
  conversationId?: number | null;
  allowPersonaHandoff?: boolean;
  useRag?: boolean | null;
}

export interface AskResponse {
  conversationId: number;
  persona: PersonaMode;
  provider: string;
  reply: string;
  tokensIn: number;
  tokensOut: number;
  latencyMs: number;
  burnRateAlert: boolean;
  warning: string | null;
  actionsExecuted?: ExecutedAction[];
}

export interface ConversationSummary {
  id: number;
  title: string | null;
  persona: PersonaMode;
  compressedSummary?: string | null;
  compressedUpToMessageId?: number | null;
  containsSensitive?: boolean;
  createdAt: string;
}

export interface MessageSummary {
  id: number;
  role: "user" | "assistant";
  persona: string | null;
  content: string;
  tokensIn: number | null;
  tokensOut: number | null;
  createdAt: string;
}

export interface CompressionResult {
  conversationId: number;
  totalMessages: number;
  compressedMessagesCount: number;
  compressedUpToMessageId: number | null;
  compressedSummary: string;
  containsSensitive: boolean;
  mode: string;
}

export interface NodeStatus {
  nodeName: string;
  state: string;
  online: boolean;
  lastSeen: string;
}

export interface QuotaSummary {
  providerName: string;
  tier: "LOCAL" | "FREE_POOL" | "PAID";
  dailyTokenLimit: number | null;
  dailyTokenLimitInformed: boolean;
  tokensUsedToday: number;
  dailyRequestLimit: number | null;
  requestsUsedToday: number;
  rpmLimit: number | null;
  tpmLimit: number | null;
  status: "ACTIVE" | "COOLDOWN" | "DISABLED";
  resetAt: string;
  utilizationRatio: number;
  burnRateAlert: boolean;
}

export interface FinOpsProviderUsage {
  providerName: string;
  calls: number;
  tokensIn: number;
  tokensOut: number;
  rateLimited429: number;
  avgLatencyMs: number;
}

export interface FinOpsWindowSummary {
  since: string;
  until: string;
  totalCalls: number;
  totalTokensIn: number;
  totalTokensOut: number;
  total429: number;
  byProvider: FinOpsProviderUsage[];
}

export interface QuotasResponse {
  localOnline: boolean;
  nodes: NodeStatus[];
  serverTimeCuiaba: string;
  providers: QuotaSummary[];
  ledger24h?: FinOpsWindowSummary;
  ledger7d?: FinOpsWindowSummary;
}

export interface AudioTranscriptionResult {
  provider: string;
  model: string;
  text: string;
  latencyMs: number;
  burnRateAlert: boolean;
  warning: string | null;
}

export interface WorkerShortcutResult {
  ok: boolean;
  action: string;
  target: string;
  detail: string;
  state: string;
}

export interface WorkerTaskView {
  id: number;
  taskType: "FILE_JANITOR" | "CODE_FACTORY" | "RAG_INDEX" | string;
  payload: Record<string, unknown> | null;
  result: Record<string, unknown> | null;
  status: "PENDING" | "RUNNING" | "DONE" | "FAILED" | string;
  createdAt: string;
  completedAt: string | null;
}

export interface ObsidianWriteResult {
  ok: boolean;
  action: string;
  relativePath: string;
  fullPath: string;
  bytesWritten: number;
  created: boolean;
  state: string;
}

export class CoreOfflineError extends Error {
  constructor(message = "Núcleo offline: 01-cloud-core inacessível no momento.") {
    super(message);
    this.name = "CoreOfflineError";
  }
}

export class UnauthorizedError extends Error {
  constructor(
    message = "O núcleo exigiu autenticação (401). Execute .\\scripts\\modo-jogo.ps1 -Mode Trabalho para atualizar o 01-cloud-core sem login."
  ) {
    super(message);
    this.name = "UnauthorizedError";
  }
}

export class RateLimitError extends Error {
  readonly retryAfterSeconds: number;
  constructor(message: string, retryAfterSeconds: number) {
    super(message);
    this.name = "RateLimitError";
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

const LEGACY_SESSION_KEY = "ultron_hud_session_v1";

export function clearStoredSession(): void {
  try {
    window.sessionStorage.removeItem(LEGACY_SESSION_KEY);
  } catch {
    // noop
  }
  try {
    window.localStorage.removeItem(LEGACY_SESSION_KEY);
  } catch {
    // noop
  }
}

function getApiBaseUrl(): string {
  const raw = (import.meta.env.VITE_API_URL as string | undefined) || "";
  return raw.trim().replace(/\/+$/, "");
}

export function buildApiUrl(path: string): string {
  const base = getApiBaseUrl();
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return base ? `${base}${normalizedPath}` : normalizedPath;
}

type RequestOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  allowEmpty?: boolean;
  signal?: AbortSignal;
};

async function parseJsonSafe(res: Response): Promise<unknown> {
  const contentType = res.headers.get("content-type") || "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return null;
  }
  try {
    return await res.json();
  } catch {
    return null;
  }
}

async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, allowEmpty = false, signal } = opts;
  const headers: Record<string, string> = {
    Accept: "application/json",
  };

  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;
  if (body !== undefined && !isFormData) {
    headers["Content-Type"] = "application/json";
  }

  let response: Response;
  try {
    response = await fetch(buildApiUrl(path), {
      method,
      headers,
      body: body === undefined ? undefined : isFormData ? (body as FormData) : JSON.stringify(body),
      signal,
    });
  } catch {
    throw new CoreOfflineError();
  }

  const parsed = await parseJsonSafe(response);

  if (response.ok) {
    if (allowEmpty && (response.status === 204 || parsed === null)) {
      return undefined as T;
    }
    if (parsed === null) {
      throw new CoreOfflineError("Resposta inválida do proxy ou núcleo offline.");
    }
    return parsed as T;
  }

  const backendError =
    parsed && typeof parsed === "object" && "error" in parsed && typeof (parsed as { error?: unknown }).error === "string"
      ? (parsed as { error: string }).error
      : null;

  if (parsed === null && (response.status >= 500 || response.status === 0)) {
    throw new CoreOfflineError();
  }

  if (response.status === 401) {
    clearStoredSession();
    throw new UnauthorizedError();
  }

  if (response.status === 429) {
    const retryHeader = Number(response.headers.get("Retry-After") || "30");
    const retrySeconds = Number.isFinite(retryHeader) && retryHeader > 0 ? retryHeader : 30;
    const msg =
      backendError === "Circuit Breaker Open"
        ? "Circuit breaker aberto (limite de 30 chamadas em 10 min). Aguarde alguns minutos."
        : `Muitas tentativas. Aguarde ${retrySeconds}s antes de tentar novamente.`;
    throw new RateLimitError(msg, retrySeconds);
  }

  if (response.status === 503) {
    throw new ApiError(
      503,
      "Serviço indisponível (503). Se 'Local (Ollama)' estiver ativo, o worker local precisa estar online (IDLE/WORK/ACTIVE)."
    );
  }

  if (response.status === 504) {
    throw new ApiError(504, "Tempo limite excedido (504) ao consultar o provedor de IA.");
  }

  throw new ApiError(response.status, backendError || `Erro HTTP ${response.status}`);
}

export const hudApi = {
  async checkHealth(signal?: AbortSignal): Promise<HealthResponse> {
    try {
      const data = await request<HealthResponse>("/api/health", { signal });
      if (!data || data.ok !== true) {
        throw new CoreOfflineError();
      }
      return data;
    } catch (err) {
      if (err instanceof CoreOfflineError) {
        throw err;
      }
      throw new CoreOfflineError();
    }
  },

  me(signal?: AbortSignal): Promise<AuthMeResponse> {
    return request<AuthMeResponse>("/api/auth/me", { signal });
  },

  ask(payload: AskRequest): Promise<AskResponse> {
    return request<AskResponse>("/api/ask", { method: "POST", body: payload });
  },

  listConversations(signal?: AbortSignal): Promise<ConversationSummary[]> {
    return request<ConversationSummary[]>("/api/conversations", { signal });
  },

  listMessages(conversationId: number, signal?: AbortSignal): Promise<MessageSummary[]> {
    return request<MessageSummary[]>(`/api/conversations/${conversationId}/messages`, { signal });
  },

  compressConversation(conversationId: number): Promise<CompressionResult> {
    return request<CompressionResult>(`/api/conversations/${conversationId}/compress`, {
      method: "POST",
    });
  },

  getQuotas(signal?: AbortSignal): Promise<QuotasResponse> {
    return request<QuotasResponse>("/api/quotas", { signal });
  },

  transcribeAudio(
    file: Blob | File,
    opts?: { language?: string; sensitive?: boolean }
  ): Promise<AudioTranscriptionResult> {
    const form = new FormData();
    const filename = file instanceof File ? file.name : "audio.webm";
    form.append("file", file, filename);
    if (opts?.language) {
      form.append("language", opts.language);
    }
    if (opts?.sensitive !== undefined) {
      form.append("sensitive", String(opts.sensitive));
    }
    return request<AudioTranscriptionResult>("/api/audio/transcribe", {
      method: "POST",
      body: form,
    });
  },

  runWorkerShortcut(action: string, target: string): Promise<WorkerShortcutResult> {
    return request<WorkerShortcutResult>("/api/worker/shortcuts/run", {
      method: "POST",
      body: { action, target },
    });
  },

  enqueueWorkerTask(
    taskType: "FILE_JANITOR" | "CODE_FACTORY" | "RAG_INDEX",
    payload?: Record<string, unknown>
  ): Promise<WorkerTaskView> {
    return request<WorkerTaskView>("/api/worker/tasks", {
      method: "POST",
      body: { taskType, payload },
    });
  },

  writeObsidianNote(payload: {
    folder: string;
    filename: string;
    title?: string;
    content: string;
    tags?: string[];
    wikilinks?: string[];
    mode?: string;
    sectionHeading?: string;
    source?: string;
  }): Promise<ObsidianWriteResult> {
    return request<ObsidianWriteResult>("/api/obsidian/note", {
      method: "POST",
      body: payload,
    });
  },

  appendObsidianDaily(payload: {
    heading?: string;
    content: string;
    date?: string;
    tags?: string[];
    source?: string;
  }): Promise<ObsidianWriteResult> {
    return request<ObsidianWriteResult>("/api/obsidian/daily/append", {
      method: "POST",
      body: payload,
    });
  },
};
