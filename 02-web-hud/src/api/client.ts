import type { PersonaMode } from "../context/PersonaThemeContext";

export type ComplexityLevel = "LOW" | "NORMAL" | "MEDIUM" | "CRITICAL";

export interface LoginResponse {
  token: string;
  tokenType: string;
  expiresInSeconds: number;
  username: string;
}

export interface AuthMeResponse {
  username: string;
  role: string;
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

export interface DebateRequest {
  idea: string;
  pastOverrides?: string | null;
  complexity: ComplexityLevel;
  sensitive: boolean;
}

export interface DebateResponse {
  optionA: string;
  optionB: string;
  synthesis: string;
  callsCount: number;
  providersUsed: string[];
  totalTokensIn: number;
  totalTokensOut: number;
  burnRateAlert: boolean;
  warnings: string[];
}

export interface OverrideItem {
  id: number;
  topic: string;
  jarvisAdvice: string | null;
  ultronWarning: string | null;
  userChoice: string;
  failedLater: boolean;
  createdAt: string;
}

export interface CreateOverrideRequest {
  topic: string;
  jarvisAdvice?: string | null;
  ultronWarning?: string | null;
  userChoice: string;
  failedLater?: boolean;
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

export interface RadarAlert {
  id: string;
  category: string;
  severity: "CRITICAL" | "HIGH" | "WARNING";
  title: string;
  summary: string;
  targetRoute: string;
  resourceId: number | null;
  dueAt: string | null;
}

export interface RadarSnapshot {
  generatedAt: string;
  criticalCount: number;
  highCount: number;
  warningCount: number;
  pcOnline: boolean;
  pcState: string;
  alerts: RadarAlert[];
}

export interface AudioTranscriptionResult {
  provider: string;
  model: string;
  text: string;
  latencyMs: number;
  burnRateAlert: boolean;
  warning: string | null;
}

export interface UserPreferenceItem {
  id: number;
  prefKey: string;
  category: string;
  prefValue: string;
  source: "MANUAL" | "LEARNED" | "OVERRIDE" | "INFERRED";
  confidence: number;
  reinforcementCount: number;
  sensitive: boolean;
  active: boolean;
  lastUsedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SavePreferenceRequest {
  prefKey: string;
  category?: string;
  prefValue: string;
  source?: "MANUAL" | "LEARNED" | "OVERRIDE" | "INFERRED";
  confidence?: number;
  sensitive?: boolean;
  active?: boolean;
}

export interface RagStatusSnapshot {
  baseDir: string;
  dirExists: boolean;
  postgresVectorEnabled: boolean;
  totalChunks: number;
  distinctFiles: number;
  pillars: string[];
}

export interface RagChunkMatch {
  id: number;
  pillar: string;
  filePath: string;
  chunkIndex: number;
  contentChunk: string;
  similarity: number;
}

export interface RagSearchResponse {
  query: string;
  vectorUsed: boolean;
  matches: RagChunkMatch[];
}

export interface RagIndexResult {
  scannedFiles: number;
  indexedChunks: number;
  skippedUnchangedChunks: number;
  failedChunks: number;
  mode: string;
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

export interface GmailStatusSnapshot {
  enabled: boolean;
  configured: boolean;
  query: string;
  lastSyncAt: string | null;
  lastError: string | null;
  lastTriagedCount: number;
  totalTriaged: number;
}

export interface TriagedEmailItem {
  gmailMessageId: string;
  category: string;
  priority: string;
  relevant: boolean;
  inboxEventId: number | null;
  summary: string;
}

export interface GmailTriageRunResult {
  fetchedCount: number;
  newlyTriagedCount: number;
  createdInboxCount: number;
  items: TriagedEmailItem[];
}

export interface WorkerFileEntry {
  name: string;
  path: string;
  isDir: boolean;
  sizeBytes: number;
  modifiedAt: string;
  ext: string;
}

export interface WorkerFileListResult {
  path: string;
  entries: WorkerFileEntry[];
  truncated: boolean;
  state: string;
}

export interface WorkerFileReadResult {
  path: string;
  name: string;
  ext: string;
  sizeBytes: number;
  truncated: boolean;
  content: string;
  state: string;
}

export interface WorkerShortcutResult {
  ok: boolean;
  action: string;
  target: string;
  detail: string;
  state: string;
}

export interface ObsidianVaultInfo {
  name: string;
  path: string;
  noteCount: number;
  isWriteRoot: boolean;
}

export interface ObsidianCombinedStatus {
  workerOnline: boolean;
  workerState: string;
  writeRoot: string;
  vaults: ObsidianVaultInfo[];
  rag: RagStatusSnapshot;
}

export interface ObsidianNoteMatch {
  vault: string;
  title: string;
  relativePath: string;
  fullPath: string;
  tags: string[];
  wikilinks: string[];
  snippet: string;
  modifiedAt: string;
  score: number;
}

export interface ObsidianCombinedSearchResult {
  query: string;
  workerOnline: boolean;
  workerError: string | null;
  totalScanned: number;
  liveMatches: ObsidianNoteMatch[];
  vectorUsed: boolean;
  semanticMatches: RagChunkMatch[];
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

export interface ObsidianReindexResult {
  taskId: number;
  taskType: string;
  status: string;
  mode: string;
}

export interface ObsidianBrainSyncResult {
  preferencesExported: number;
  compressedMemoriesExported: number;
  projectReportsExported: number;
  writtenFiles: string[];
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

export interface ProjectReportView {
  id: number;
  projectName: string;
  originalPrompt: string;
  architectureSummary: string | null;
  futureImprovements: string | null;
  createdAt: string;
}

export interface BriefingView {
  id: number;
  type: "MORNING" | "CLOSING";
  briefingDate: string;
  catchUp: boolean;
  summary: string;
  generatedAt: string;
  acknowledged: boolean;
}

export interface BriefingsResponse {
  briefings: BriefingView[];
  latest: BriefingView | null;
  serverTimeCuiaba: string;
}

export interface InboxItem {
  id: number;
  source: string;
  category: string;
  summary: string;
  dueDate: string | null;
  priority: "LOW" | "NORMAL" | "HIGH";
  acknowledged: boolean;
}

export interface CreateInboxItemRequest {
  category: string;
  summary: string;
  priority: "LOW" | "NORMAL" | "HIGH";
  dueDate?: string | null;
}

export interface TelegramStatusSnapshot {
  enabled: boolean;
  configured: boolean;
  pollingEnabled: boolean;
  pollingActive: boolean;
  lastPollSuccessAt: string | null;
  lastError: string | null;
}

export type AccentTheme = "CYAN" | "CRIMSON" | "AMBER";
export type VerbosityLevel = "CONCISE" | "BALANCED" | "DETAILED";
export type SarcasmLevel = "NONE" | "SURGICAL" | "HIGH";

export interface PersonaProfile {
  id: number;
  slug: string;
  personaCode: PersonaMode;
  displayName: string;
  subtitle: string;
  accentTheme: AccentTheme;
  systemPrompt: string;
  temperature: number;
  maxOutputTokens: number;
  defaultComplexity: ComplexityLevel;
  sensitiveByDefault: boolean;
  tone: string;
  verbosity: VerbosityLevel;
  sarcasmLevel: SarcasmLevel;
  addressing: string;
  userContext: string;
  active: boolean;
  updatedAt: string;
}

export interface UpdatePersonaProfileRequest {
  displayName: string;
  subtitle: string;
  accentTheme: AccentTheme;
  systemPrompt: string;
  temperature: number;
  maxOutputTokens: number;
  defaultComplexity: ComplexityLevel;
  sensitiveByDefault: boolean;
  tone: string;
  verbosity: VerbosityLevel;
  sarcasmLevel: SarcasmLevel;
  addressing: string;
  userContext: string;
  active?: boolean;
}

export type RoutineScheduleType = "DAILY" | "WEEKLY" | "MONTHLY" | "ONCE";
export type RoutinePriority = "LOW" | "NORMAL" | "HIGH";

export interface DailyRoutine {
  id: number;
  title: string;
  category: string;
  scheduleType: RoutineScheduleType;
  daysOfWeek: string | null;
  dayOfMonth: number | null;
  targetDate: string | null;
  targetTime: string | null;
  priority: RoutinePriority;
  active: boolean;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SaveRoutineRequest {
  title: string;
  category: string;
  scheduleType: RoutineScheduleType;
  daysOfWeek?: string | null;
  dayOfMonth?: number | null;
  targetDate?: string | null;
  targetTime?: string | null;
  priority: RoutinePriority;
  active?: boolean;
  notes?: string | null;
}

export interface TodayRoutinesResponse {
  dateCuiaba: string;
  routines: DailyRoutine[];
}

export interface BackupHistoryItem {
  id: number;
  backupDate: string;
  fileName: string;
  sizeBytes: number;
  remoteSynced: boolean;
  verifiedRestore: boolean;
  status: "SUCCESS" | "LOCAL_ONLY" | "FAILED";
  details: string | null;
  createdAt: string;
}

export class CoreOfflineError extends Error {
  constructor(message = "Nucleo offline: 01-cloud-core inacessivel no momento.") {
    super(message);
    this.name = "CoreOfflineError";
  }
}

export class UnauthorizedError extends Error {
  constructor(message = "Sessao expirada ou credenciais invalidas.") {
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

const SESSION_KEY = "ultron_hud_session_v1";

export interface StoredSession {
  token: string;
  username: string;
  expiresAtMs: number;
}

let inMemorySession: StoredSession | null = null;

function readValidSessionFrom(storage: Storage | undefined): StoredSession | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    if (
      typeof parsed.token === "string" &&
      parsed.token.length > 0 &&
      typeof parsed.username === "string" &&
      typeof parsed.expiresAtMs === "number" &&
      Date.now() < parsed.expiresAtMs
    ) {
      return {
        token: parsed.token,
        username: parsed.username,
        expiresAtMs: parsed.expiresAtMs,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function getStoredSession(): StoredSession | null {
  if (inMemorySession) {
    if (Date.now() < inMemorySession.expiresAtMs) {
      return inMemorySession;
    }
    clearStoredSession();
    return null;
  }

  const fromSession =
    typeof window !== "undefined" ? readValidSessionFrom(window.sessionStorage) : null;
  if (fromSession) {
    inMemorySession = fromSession;
    return fromSession;
  }

  const fromLocal =
    typeof window !== "undefined" ? readValidSessionFrom(window.localStorage) : null;
  if (fromLocal) {
    inMemorySession = fromLocal;
    return fromLocal;
  }

  clearStoredSession();
  return null;
}

export function setStoredSession(login: LoginResponse, rememberMe = true): StoredSession {
  const ttlMs = Math.max(60, login.expiresInSeconds || 3600) * 1000;
  const session: StoredSession = {
    token: login.token,
    username: login.username,
    expiresAtMs: Date.now() + ttlMs,
  };
  inMemorySession = session;
  const serialized = JSON.stringify(session);
  try {
    if (rememberMe) {
      window.localStorage?.setItem(SESSION_KEY, serialized);
      window.sessionStorage?.removeItem(SESSION_KEY);
    } else {
      window.sessionStorage?.setItem(SESSION_KEY, serialized);
      window.localStorage?.removeItem(SESSION_KEY);
    }
  } catch {
    // fallback silencioso se storage estiver restrito; token segue em memoria
  }
  return session;
}

export function clearStoredSession(): void {
  inMemorySession = null;
  try {
    window.sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // noop
  }
  try {
    window.localStorage.removeItem(SESSION_KEY);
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
  auth?: boolean;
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
  const { method = "GET", body, auth = true, allowEmpty = false, signal } = opts;
  const headers: Record<string, string> = {
    Accept: "application/json",
  };

  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;
  if (body !== undefined && !isFormData) {
    headers["Content-Type"] = "application/json";
  }

  if (auth) {
    const session = getStoredSession();
    if (!session) {
      throw new UnauthorizedError("Sessao nao autenticada.");
    }
    headers["Authorization"] = `Bearer ${session.token}`;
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
      throw new CoreOfflineError("Resposta invalida do proxy ou nucleo offline.");
    }
    return parsed as T;
  }

  const backendError =
    parsed && typeof parsed === "object" && "error" in parsed && typeof (parsed as { error?: unknown }).error === "string"
      ? (parsed as { error: string }).error
      : null;

  // Quando o proxy Vite nao encontra o 01-cloud-core em 127.0.0.1:8080, devolve 500/502/504 sem JSON do UniformErrorHandler
  if (parsed === null && (response.status >= 500 || response.status === 0)) {
    throw new CoreOfflineError();
  }

  if (response.status === 401) {
    if (auth) {
      clearStoredSession();
    }
    throw new UnauthorizedError(
      auth ? "Sessao expirada ou nao autorizada. Faca login novamente." : "Usuario ou senha invalidos."
    );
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
      "Servico indisponivel (503). Se 'Dado sensivel' estiver ativo, o worker/Ollama local precisa estar online (IDLE/WORK/ACTIVE)."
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
      const data = await request<HealthResponse>("/api/health", { auth: false, signal });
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

  async login(username: string, password: string, rememberMe = true): Promise<StoredSession> {
    const data = await request<LoginResponse>("/api/auth/login", {
      method: "POST",
      auth: false,
      body: { username, password },
    });
    return setStoredSession(data, rememberMe);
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

  debate(payload: DebateRequest): Promise<DebateResponse> {
    return request<DebateResponse>("/api/debate", { method: "POST", body: payload });
  },

  listOverrides(signal?: AbortSignal): Promise<OverrideItem[]> {
    return request<OverrideItem[]>("/api/overrides", { signal });
  },

  createOverride(payload: CreateOverrideRequest): Promise<OverrideItem> {
    return request<OverrideItem>("/api/overrides", { method: "POST", body: payload });
  },

  markOverrideFailed(id: number): Promise<OverrideItem> {
    return request<OverrideItem>(`/api/overrides/${id}/failed`, { method: "POST" });
  },

  getQuotas(signal?: AbortSignal): Promise<QuotasResponse> {
    return request<QuotasResponse>("/api/quotas", { signal });
  },

  getBriefings(signal?: AbortSignal): Promise<BriefingsResponse> {
    return request<BriefingsResponse>("/api/briefings", { signal });
  },

  runBriefing(type: "MORNING" | "CLOSING", force = false): Promise<BriefingView> {
    return request<BriefingView>("/api/briefings/run", {
      method: "POST",
      body: { type, force },
    });
  },

  ackBriefing(id: number): Promise<BriefingView> {
    return request<BriefingView>(`/api/briefings/${id}/ack`, { method: "POST" });
  },

  listInbox(signal?: AbortSignal): Promise<InboxItem[]> {
    return request<InboxItem[]>("/api/inbox", { signal });
  },

  createInboxItem(payload: CreateInboxItemRequest): Promise<InboxItem> {
    return request<InboxItem>("/api/inbox", { method: "POST", body: payload });
  },

  ackInboxItem(id: number): Promise<InboxItem> {
    return request<InboxItem>(`/api/inbox/${id}/ack`, { method: "POST" });
  },

  getTelegramStatus(signal?: AbortSignal): Promise<TelegramStatusSnapshot> {
    return request<TelegramStatusSnapshot>("/api/integrations/telegram/status", { signal });
  },

  listPersonas(signal?: AbortSignal): Promise<PersonaProfile[]> {
    return request<PersonaProfile[]>("/api/personas", { signal });
  },

  getPersona(slug: string, signal?: AbortSignal): Promise<PersonaProfile> {
    return request<PersonaProfile>(`/api/personas/${encodeURIComponent(slug)}`, { signal });
  },

  updatePersona(slug: string, payload: UpdatePersonaProfileRequest): Promise<PersonaProfile> {
    return request<PersonaProfile>(`/api/personas/${encodeURIComponent(slug)}`, {
      method: "PUT",
      body: payload,
    });
  },

  resetPersona(slug: string): Promise<PersonaProfile> {
    return request<PersonaProfile>(`/api/personas/${encodeURIComponent(slug)}/reset`, {
      method: "POST",
    });
  },

  listRoutines(signal?: AbortSignal): Promise<DailyRoutine[]> {
    return request<DailyRoutine[]>("/api/routines", { signal });
  },

  listTodayRoutines(signal?: AbortSignal): Promise<TodayRoutinesResponse> {
    return request<TodayRoutinesResponse>("/api/routines/today", { signal });
  },

  createRoutine(payload: SaveRoutineRequest): Promise<DailyRoutine> {
    return request<DailyRoutine>("/api/routines", { method: "POST", body: payload });
  },

  updateRoutine(id: number, payload: SaveRoutineRequest): Promise<DailyRoutine> {
    return request<DailyRoutine>(`/api/routines/${id}`, { method: "PUT", body: payload });
  },

  deleteRoutine(id: number): Promise<void> {
    return request<void>(`/api/routines/${id}`, { method: "DELETE", allowEmpty: true });
  },

  listBackups(signal?: AbortSignal): Promise<BackupHistoryItem[]> {
    return request<BackupHistoryItem[]>("/api/backups", { signal });
  },

  transcribeAudio(
    file: Blob | File,
    opts?: { language?: string; sensitive?: boolean }
  ): Promise<AudioTranscriptionResult> {
    const form = new FormData();
    const filename = file instanceof File && file.name ? file.name : "gravacao.webm";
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

  getRadar(signal?: AbortSignal): Promise<RadarSnapshot> {
    return request<RadarSnapshot>("/api/radar", { signal });
  },

  listPreferences(signal?: AbortSignal): Promise<UserPreferenceItem[]> {
    return request<UserPreferenceItem[]>("/api/preferences", { signal });
  },

  savePreference(payload: SavePreferenceRequest): Promise<UserPreferenceItem> {
    return request<UserPreferenceItem>("/api/preferences", { method: "POST", body: payload });
  },

  togglePreference(id: number, active: boolean): Promise<UserPreferenceItem> {
    return request<UserPreferenceItem>(`/api/preferences/${id}/active`, {
      method: "PATCH",
      body: { active },
    });
  },

  deletePreference(id: number): Promise<void> {
    return request<void>(`/api/preferences/${id}`, { method: "DELETE", allowEmpty: true });
  },

  getRagStatus(signal?: AbortSignal): Promise<RagStatusSnapshot> {
    return request<RagStatusSnapshot>("/api/rag/status", { signal });
  },

  reindexRag(): Promise<RagIndexResult> {
    return request<RagIndexResult>("/api/rag/index", { method: "POST" });
  },

  searchRag(query: string, topK = 4): Promise<RagSearchResponse> {
    const q = encodeURIComponent(query);
    return request<RagSearchResponse>(`/api/rag/search?q=${q}&topK=${topK}`);
  },

  compressConversation(conversationId: number): Promise<CompressionResult> {
    return request<CompressionResult>(`/api/conversations/${conversationId}/compress`, {
      method: "POST",
    });
  },

  getGmailStatus(signal?: AbortSignal): Promise<GmailStatusSnapshot> {
    return request<GmailStatusSnapshot>("/api/integrations/gmail/status", { signal });
  },

  runGmailTriage(maxResults?: number, query?: string): Promise<GmailTriageRunResult> {
    return request<GmailTriageRunResult>("/api/integrations/gmail/triage", {
      method: "POST",
      body: { maxResults, query },
    });
  },

  listWorkerFiles(path: string, maxEntries = 50): Promise<WorkerFileListResult> {
    return request<WorkerFileListResult>("/api/worker/files/list", {
      method: "POST",
      body: { path, maxEntries },
    });
  },

  readWorkerFile(path: string, maxBytes?: number): Promise<WorkerFileReadResult> {
    return request<WorkerFileReadResult>("/api/worker/files/read", {
      method: "POST",
      body: { path, maxBytes },
    });
  },

  runWorkerShortcut(action: string, target: string): Promise<WorkerShortcutResult> {
    return request<WorkerShortcutResult>("/api/worker/shortcuts/run", {
      method: "POST",
      body: { action, target },
    });
  },

  listWorkerTasks(signal?: AbortSignal): Promise<WorkerTaskView[]> {
    return request<WorkerTaskView[]>("/api/worker/tasks", { signal });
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

  listProjectReports(signal?: AbortSignal): Promise<ProjectReportView[]> {
    return request<ProjectReportView[]>("/api/projects/reports", { signal });
  },

  getObsidianStatus(signal?: AbortSignal): Promise<ObsidianCombinedStatus> {
    return request<ObsidianCombinedStatus>("/api/obsidian/status", { signal });
  },

  searchObsidian(query: string, limit = 8, vault?: string): Promise<ObsidianCombinedSearchResult> {
    const params = new URLSearchParams({ q: query, limit: String(limit) });
    if (vault && vault.trim()) {
      params.set("vault", vault.trim());
    }
    return request<ObsidianCombinedSearchResult>(`/api/obsidian/search?${params.toString()}`);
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

  reindexObsidianAll(): Promise<ObsidianReindexResult> {
    return request<ObsidianReindexResult>("/api/obsidian/reindex", { method: "POST" });
  },

  syncObsidianBrain(): Promise<ObsidianBrainSyncResult> {
    return request<ObsidianBrainSyncResult>("/api/obsidian/sync-brain", { method: "POST" });
  },
};
