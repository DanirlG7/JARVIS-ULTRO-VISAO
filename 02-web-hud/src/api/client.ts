import type { PersonaMode } from "../context/PersonaThemeContext";

const API_URL_STORAGE_KEY = "ultron_api_base_url";
const TOKEN_SESSION_KEY = "ultron_jwt_token";
const TOKEN_PERSIST_KEY = "ultron_jwt_token_persisted";
const USER_STORAGE_KEY = "ultron_hud_user";
const CACHED_QUOTAS_KEY = "ultron_cached_quotas";
const CACHED_BRIEFINGS_KEY = "ultron_cached_briefings";

export type ComplexityLevel = "LOW" | "NORMAL" | "MEDIUM" | "CRITICAL";

export interface LoginResponse {
  token: string;
  tokenType: string;
  expiresInSeconds: number;
  username: string;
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

export interface NodeStatusSummary {
  nodeName: string;
  state: string;
  online: boolean;
  lastSeen: string;
}

export interface QuotasResponse {
  localOnline: boolean;
  nodes: NodeStatusSummary[];
  serverTimeCuiaba: string;
  providers: QuotaSummary[];
}

export interface BriefingView {
  id: number;
  type: "MORNING" | "CLOSING";
  briefingDate: string;
  catchUp: boolean;
  summary: string;
  generatedAt: string | null;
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
  priority: string;
  acknowledged: boolean;
}

export interface OverrideRecord {
  id: number;
  topic: string;
  jarvisAdvice: string | null;
  ultronWarning: string | null;
  userChoice: string;
  failedLater: boolean;
  createdAt: string;
}

export interface ConversationSummary {
  id: number;
  title: string | null;
  persona: PersonaMode;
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

export class HudApiError extends Error {
  readonly status: number;
  readonly offline: boolean;
  readonly retryAfterSeconds?: number;

  constructor(message: string, status: number, offline: boolean, retryAfterSeconds?: number) {
    super(message);
    this.name = "HudApiError";
    this.status = status;
    this.offline = offline;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export function normalizeBaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, "");
  if (!trimmed) {
    return "";
  }
  if (!/^https?:\/\/.+/i.test(trimmed)) {
    throw new Error("URL do nucleo deve iniciar com http:// ou https://");
  }
  return trimmed;
}

export function getDefaultApiUrl(): string {
  const envUrl = import.meta.env?.VITE_API_URL ?? "";
  try {
    return normalizeBaseUrl(envUrl);
  } catch {
    return "";
  }
}

export function getStoredApiUrl(): string {
  try {
    const saved = localStorage.getItem(API_URL_STORAGE_KEY);
    if (saved !== null) {
      return normalizeBaseUrl(saved);
    }
  } catch {
    // ignore storage errors
  }
  return getDefaultApiUrl();
}

export function setStoredApiUrl(rawUrl: string): string {
  const normalized = normalizeBaseUrl(rawUrl);
  try {
    if (!normalized) {
      localStorage.removeItem(API_URL_STORAGE_KEY);
    } else {
      localStorage.setItem(API_URL_STORAGE_KEY, normalized);
    }
  } catch {
    // ignore storage errors
  }
  return normalized;
}

export function getStoredToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_SESSION_KEY) ?? localStorage.getItem(TOKEN_PERSIST_KEY);
  } catch {
    return null;
  }
}

export function getStoredUsername(): string | null {
  try {
    return sessionStorage.getItem(USER_STORAGE_KEY) ?? localStorage.getItem(USER_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function saveAuthSession(token: string, username: string, persistDevice: boolean): void {
  try {
    sessionStorage.setItem(TOKEN_SESSION_KEY, token);
    sessionStorage.setItem(USER_STORAGE_KEY, username);
    if (persistDevice) {
      localStorage.setItem(TOKEN_PERSIST_KEY, token);
      localStorage.setItem(USER_STORAGE_KEY, username);
    } else {
      localStorage.removeItem(TOKEN_PERSIST_KEY);
      localStorage.removeItem(USER_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function clearAuthSession(): void {
  try {
    sessionStorage.removeItem(TOKEN_SESSION_KEY);
    sessionStorage.removeItem(USER_STORAGE_KEY);
    localStorage.removeItem(TOKEN_PERSIST_KEY);
    localStorage.removeItem(USER_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function readCachedSnapshot<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeCachedSnapshot(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

export const CACHE_KEYS = {
  quotas: CACHED_QUOTAS_KEY,
  briefings: CACHED_BRIEFINGS_KEY,
};

async function requestJson<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    auth?: boolean;
    timeoutMs?: number;
    baseUrlOverride?: string;
  } = {},
): Promise<T> {
  const baseUrl = options.baseUrlOverride !== undefined
    ? normalizeBaseUrl(options.baseUrlOverride)
    : getStoredApiUrl();

  const headers: Record<string, string> = {
    Accept: "application/json",
  };
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (options.auth !== false) {
    const token = getStoredToken();
    if (!token) {
      throw new HudApiError("Sessao nao autenticada", 401, false);
    }
    headers["Authorization"] = `Bearer ${token}`;
  }

  const controller = new AbortController();
  const timeoutMs = options.timeoutMs ?? 15000;
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      method: options.method ?? "GET",
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });
  } catch {
    throw new HudApiError("Nucleo offline ou inacessivel nesta rede", 0, true);
  } finally {
    clearTimeout(timer);
  }

  const text = await response.text();
  let parsed: Record<string, unknown> | null = null;
  if (text) {
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    const retryAfterHeader = response.headers.get("Retry-After");
    const retryAfterSeconds = retryAfterHeader ? Number.parseInt(retryAfterHeader, 10) : undefined;
    const serverMsg = typeof parsed?.error === "string" ? parsed.error : `Erro HTTP ${response.status}`;

    // 502/503/504 em proxy de borda ou health check indica nucleo offline ou upstream indisponivel
    const gatewayDown = response.status === 502 || response.status === 504;
    if (response.status === 401 && options.auth !== false) {
      clearAuthSession();
    }
    throw new HudApiError(
      gatewayDown ? "Nucleo offline ou temporariamente inacessivel" : serverMsg,
      response.status,
      gatewayDown,
      Number.isFinite(retryAfterSeconds) ? retryAfterSeconds : undefined,
    );
  }

  return (parsed as unknown as T) ?? ({} as T);
}

export async function checkHealth(baseUrlOverride?: string): Promise<boolean> {
  try {
    const res = await requestJson<{ ok: boolean }>("/api/health", {
      auth: false,
      timeoutMs: 4000,
      baseUrlOverride,
    });
    return Boolean(res.ok);
  } catch (err) {
    if (err instanceof HudApiError && !err.offline && err.status >= 400 && err.status < 500) {
      return false;
    }
    return false;
  }
}

export async function login(
  username: string,
  password: string,
  persistDevice: boolean,
  baseUrlOverride?: string,
): Promise<LoginResponse> {
  if (baseUrlOverride !== undefined) {
    setStoredApiUrl(baseUrlOverride);
  }
  const data = await requestJson<LoginResponse>("/api/auth/login", {
    method: "POST",
    auth: false,
    body: { username, password },
    baseUrlOverride,
  });
  saveAuthSession(data.token, data.username, persistDevice);
  return data;
}

export async function askPersona(payload: {
  persona: PersonaMode;
  message: string;
  complexity: ComplexityLevel;
  sensitive: boolean;
  conversationId?: number | null;
}): Promise<AskResponse> {
  return requestJson<AskResponse>("/api/ask", {
    method: "POST",
    timeoutMs: 35000,
    body: payload,
  });
}

export async function runDebate(payload: {
  idea: string;
  pastOverrides?: string;
  complexity: ComplexityLevel;
  sensitive: boolean;
}): Promise<DebateResponse> {
  return requestJson<DebateResponse>("/api/debate", {
    method: "POST",
    timeoutMs: 45000,
    body: payload,
  });
}

export async function fetchQuotas(): Promise<QuotasResponse> {
  const data = await requestJson<QuotasResponse>("/api/quotas");
  writeCachedSnapshot(CACHE_KEYS.quotas, data);
  return data;
}

export async function fetchBriefings(): Promise<BriefingsResponse> {
  const data = await requestJson<BriefingsResponse>("/api/briefings");
  writeCachedSnapshot(CACHE_KEYS.briefings, data);
  return data;
}

export async function triggerBriefing(type: "MORNING" | "CLOSING"): Promise<BriefingView> {
  return requestJson<BriefingView>("/api/briefings/run", {
    method: "POST",
    timeoutMs: 35000,
    body: { type },
  });
}

export async function acknowledgeBriefing(id: number): Promise<BriefingView> {
  return requestJson<BriefingView>(`/api/briefings/${id}/ack`, { method: "POST" });
}

export async function fetchInbox(): Promise<InboxItem[]> {
  return requestJson<InboxItem[]>("/api/inbox");
}

export async function createInboxItem(payload: {
  category: string;
  summary: string;
  priority: "LOW" | "NORMAL" | "HIGH";
}): Promise<InboxItem> {
  return requestJson<InboxItem>("/api/inbox", {
    method: "POST",
    body: payload,
  });
}

export async function acknowledgeInboxItem(id: number): Promise<InboxItem> {
  return requestJson<InboxItem>(`/api/inbox/${id}/ack`, { method: "POST" });
}

export async function fetchOverrides(): Promise<OverrideRecord[]> {
  return requestJson<OverrideRecord[]>("/api/overrides");
}

export async function createOverride(payload: {
  topic: string;
  jarvisAdvice: string | null;
  ultronWarning: string | null;
  userChoice: string;
  failedLater?: boolean;
}): Promise<OverrideRecord> {
  return requestJson<OverrideRecord>("/api/overrides", {
    method: "POST",
    body: payload,
  });
}

export async function markOverrideFailed(id: number): Promise<OverrideRecord> {
  return requestJson<OverrideRecord>(`/api/overrides/${id}/failed`, { method: "POST" });
}

export async function fetchConversations(): Promise<ConversationSummary[]> {
  return requestJson<ConversationSummary[]>("/api/conversations");
}

export async function fetchConversationMessages(id: number): Promise<MessageSummary[]> {
  return requestJson<MessageSummary[]>(`/api/conversations/${id}/messages`);
}
